// Finding demo videos automatically with the YouTube Data API (your own free
// key, pasted in Settings; it never leaves this phone except to YouTube).
// Each exercise is searched once and the results are kept, so a free key's
// ~100 searches a day goes a long way.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { demoQuery } from './data/formGuide';
import { Exercise } from './types';

export type FoundVideo = { id: string; title: string; channel: string };
type Found = { videos: FoundVideo[]; at: number };

const CACHE_KEY = 'replog/auto-videos/v1';
let cache: Record<string, Found> | null = null;

async function load(): Promise<Record<string, Found>> {
  if (cache) return cache;
  try {
    cache = JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) ?? '{}') ?? {};
  } catch {
    cache = {};
  }
  return cache!;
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

/** Demo videos for an exercise: from the saved results, or one search. */
export async function findVideos(e: Exercise, key: string, opts: { refresh?: boolean } = {}): Promise<FoundVideo[]> {
  const c = await load();
  if (!opts.refresh && c[e.id]?.videos.length) return c[e.id].videos;
  const q = demoQuery(e);
  let videos = parseSearch(await search(q, key, true), e.name);
  if (videos.length < 2) videos = parseSearch(await search(q, key, false), e.name);
  c[e.id] = { videos, at: Date.now() };
  AsyncStorage.setItem(CACHE_KEY, JSON.stringify(c)).catch(() => {});
  return videos;
}

/** Saved results without searching (null if never searched). */
export async function savedVideos(id: string): Promise<FoundVideo[] | null> {
  return (await load())[id]?.videos ?? null;
}

/** Checks a key with one search (costs one of the day's ~100). */
export async function checkYouTubeKey(key: string): Promise<void> {
  const json = await search('push up proper form', key, true);
  if (!Array.isArray(json?.items)) throw new YouTubeError('Unexpected reply from YouTube.');
}
