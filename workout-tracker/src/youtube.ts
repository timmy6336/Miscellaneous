// Finding demo videos automatically with the YouTube Data API (your own free
// key, pasted in Settings; it never leaves this phone except to YouTube).
// Each exercise is searched once and the results are kept, so a free key's
// ~100 searches a day goes a long way.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { demoQuery } from './data/formGuide';
import { Exercise } from './types';

export type FoundVideo = { id: string; title: string; channel: string };
type Found = { videos: FoundVideo[]; at: number; used?: number };

const CACHE_KEY = 'replog/auto-videos/v1';
/** Search again after this long (videos get removed or better ones appear). */
export const REFRESH_DAYS = 60;
/** Forget exercises you haven't opened in this long, and keep at most this many. */
export const FORGET_DAYS = 120;
export const MAX_SAVED = 300;
/** Results kept per exercise. */
const KEEP = 5;
const DAY_MS = 864e5;

let cache: Record<string, Found> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

async function load(): Promise<Record<string, Found>> {
  if (cache) return cache;
  try {
    cache = JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) ?? '{}') ?? {};
  } catch {
    cache = {};
  }
  return cache!;
}

/**
 * Drops entries not opened in FORGET_DAYS, then the least recently opened
 * beyond MAX_SAVED. Only video ids and titles are stored (well under 1 KB per
 * exercise), never the videos themselves.
 */
export function prune(c: Record<string, Found>, now = Date.now()): Record<string, Found> {
  const live = Object.entries(c).filter(([, f]) => now - (f.used ?? f.at) < FORGET_DAYS * DAY_MS);
  live.sort((a, b) => (b[1].used ?? b[1].at) - (a[1].used ?? a[1].at));
  return Object.fromEntries(live.slice(0, MAX_SAVED));
}

function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (!cache) return;
    cache = prune(cache);
    AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cache)).catch(() => {});
  }, 1500);
}

const decode = (s: string) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

const STOP = new Set(['the', 'a', 'with', 'and', 'on', 'to', 'of', 'dumbbell', 'barbell', 'machine', 'cable', 'exercise', 'stretch', 'pose']);
const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(' ')
    .filter((w) => w.length > 2 && !STOP.has(w));

/**
 * Videos from a search response, best match first: titles that name the
 * exercise beat ones that don't (YouTube's own order breaks ties).
 */
export function parseSearch(json: any, exerciseName: string): FoundVideo[] {
  const items: any[] = Array.isArray(json?.items) ? json.items : [];
  const want = words(exerciseName.replace(/_/g, ' '));
  const list = items
    .filter((it) => it?.id?.videoId && it.snippet?.liveBroadcastContent !== 'live')
    .map((it, i) => {
      const title = decode(String(it.snippet?.title ?? ''));
      const have = new Set(words(title));
      const score = want.length ? want.filter((w) => have.has(w) || have.has(w.replace(/s$/, '')) || have.has(`${w}s`)).length / want.length : 0;
      return { v: { id: String(it.id.videoId), title, channel: decode(String(it.snippet?.channelTitle ?? '')) }, score, i };
    });
  return list.sort((a, b) => b.score - a.score || a.i - b.i).map((x) => x.v);
}

export class YouTubeError extends Error {
  constructor(message: string, public quota = false) {
    super(message);
  }
}

async function search(q: string, key: string, short: boolean): Promise<any> {
  const params = new URLSearchParams({ part: 'snippet', type: 'video', videoEmbeddable: 'true', safeSearch: 'strict', relevanceLanguage: 'en', maxResults: '8', q });
  if (short) params.set('videoDuration', 'short'); // under 4 minutes: demos, not whole workouts
  const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`, { headers: { 'X-goog-api-key': key } });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const reason = json?.error?.errors?.[0]?.reason ?? json?.error?.status ?? '';
    if (/quota|rateLimit|dailyLimit/i.test(reason)) throw new YouTubeError('Today’s free YouTube searches are used up. It resets at midnight Pacific time.', true);
    if (res.status === 400 || res.status === 403) throw new YouTubeError(json?.error?.message?.replace(/<[^>]+>/g, '') || 'YouTube didn’t accept that key.');
    throw new YouTubeError(`YouTube search failed (${res.status}).`);
  }
  return json;
}

/**
 * Demo videos for an exercise: saved results if they're recent, otherwise one
 * search (with a key). Old results are still used if there's no key or the
 * search fails. Null when there's nothing to show.
 */
export async function videosFor(e: Exercise, key?: string | null, now = Date.now()): Promise<FoundVideo[] | null> {
  const c = await load();
  const entry = c[e.id];
  if (entry) {
    entry.used = now;
    persist();
  }
  const fresh = entry && now - entry.at < REFRESH_DAYS * DAY_MS;
  if (fresh || !key) return entry?.videos.length ? entry.videos : null;
  try {
    const q = demoQuery(e);
    let videos = parseSearch(await search(q, key, true), e.name);
    if (videos.length < 2) videos = parseSearch(await search(q, key, false), e.name);
    c[e.id] = { videos: videos.slice(0, KEEP), at: now, used: now };
    persist();
    return videos.length ? c[e.id].videos : null;
  } catch (err) {
    if (entry?.videos.length) return entry.videos;
    throw err;
  }
}

/** Checks a key with one search (costs one of the day's ~100). */
export async function checkYouTubeKey(key: string): Promise<void> {
  const json = await search('push up proper form', key, true);
  if (!Array.isArray(json?.items)) throw new YouTubeError('Unexpected reply from YouTube.');
}
