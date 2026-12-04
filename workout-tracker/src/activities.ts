// Other kinds of exercise (hikes, runs, rides, swims, sports…): logged by hand,
// imported from a GPX file (AllTrails, Strava, Garmin… exports), or synced from
// Health Connect (AllTrails and most fitness apps write there). Each one adds
// muscle fatigue so workouts and recommendations account for it.

import { dateKey } from './dates';
import { Muscle, Profile } from './types';

export type ActivityKind = 'hike' | 'walk' | 'run' | 'cycle' | 'swim' | 'row' | 'climb' | 'ski' | 'sport' | 'hiit' | 'yoga' | 'other';

export type Activity = {
  id: string;
  /** "YYYY-MM-DD" it started. */
  date: string;
  startedAt: number;
  endedAt: number;
  kind: ActivityKind;
  name: string;
  distanceKm: number | null;
  /** Total climb, metres. */
  elevationM: number | null;
  kcal: number | null;
  avgHr: number | null;
  steps: number | null;
  /** How hard it felt, 1-10. */
  effort: number | null;
  notes: string;
  source: 'manual' | 'gpx' | 'health';
  /** Health Connect record id, so syncing again doesn't duplicate it. */
  externalId: string | null;
  /** App it came from ("AllTrails"). */
  app: string | null;
};

export const ACTIVITY_KINDS: Record<ActivityKind, { label: string; emoji: string; met: number; distance: boolean }> = {
  hike: { label: 'Hike', emoji: '🥾', met: 5.3, distance: true },
  walk: { label: 'Walk', emoji: '🚶', met: 3.5, distance: true },
  run: { label: 'Run', emoji: '🏃', met: 9.8, distance: true },
  cycle: { label: 'Ride', emoji: '🚴', met: 7.5, distance: true },
  swim: { label: 'Swim', emoji: '🏊', met: 7, distance: true },
  row: { label: 'Row', emoji: '🚣', met: 7, distance: true },
  climb: { label: 'Climb', emoji: '🧗', met: 8, distance: false },
  ski: { label: 'Ski', emoji: '⛷️', met: 7, distance: true },
  sport: { label: 'Sport', emoji: '⚽', met: 7, distance: false },
  hiit: { label: 'HIIT / class', emoji: '🔥', met: 8, distance: false },
  yoga: { label: 'Yoga / Pilates', emoji: '🧘', met: 3, distance: false },
  other: { label: 'Other', emoji: '✨', met: 5, distance: false },
};

export const hoursOf = (a: Pick<Activity, 'startedAt' | 'endedAt'>) => Math.max(0, (a.endedAt - a.startedAt) / 3_600_000);

/**
 * Muscle work from an activity, in "hard set" equivalents (the unit the
 * recovery model uses: a 12-set leg day leaves legs ~25% recovered the next
 * morning). Hikes count distance and especially climbing (and the descent's
 * braking work on the quads); runs count distance; rides count distance and
 * climbing more lightly; swims, rows and climbs count time. Effort scales it.
 */
export function activityLoad(a: Activity): Partial<Record<Muscle, number>> {
  const h = hoursOf(a);
  const km = a.distanceKm ?? 0;
  const up = a.elevationM ?? 0;
  const out: Partial<Record<Muscle, number>> = {};
  const add = (base: number, spread: Partial<Record<Muscle, number>>) => {
    for (const [m, f] of Object.entries(spread) as [Muscle, number][]) out[m] = (out[m] ?? 0) + base * f;
  };
  const legs = { quadriceps: 1, glutes: 0.9, calves: 0.7, hamstrings: 0.5 };
  switch (a.kind) {
    case 'hike':
      add((km ? km * 0.3 : h * 1.1) + (up / 100) * 0.6, { ...legs, 'lower back': 0.2 });
      break;
    case 'walk':
      add((km ? km * 0.15 : h * 0.6) + (up / 100) * 0.7, { quadriceps: 1, calves: 0.8, glutes: 0.7 });
      break;
    case 'run':
      add((km ? km * 0.8 : h * 7) + (up / 100) * 0.8, { quadriceps: 1, calves: 1, hamstrings: 0.8, glutes: 0.7 });
      break;
    case 'cycle':
      add((km ? km * 0.12 : h * 2.5) + (up / 100) * 0.6, { quadriceps: 1, glutes: 0.6, calves: 0.4, hamstrings: 0.3 });
      break;
    case 'ski':
      add(h * 3, { quadriceps: 1, glutes: 0.6, adductors: 0.4, abdominals: 0.3 });
      break;
    case 'swim':
      add(h * 6, { lats: 1, shoulders: 1, triceps: 0.5, chest: 0.4 });
      break;
    case 'row':
      add(h * 7, { lats: 1, 'middle back': 1, quadriceps: 0.6, hamstrings: 0.5, biceps: 0.4 });
      break;
    case 'climb':
      add(h * 6, { forearms: 1, lats: 1, biceps: 0.7, shoulders: 0.4, 'middle back': 0.4 });
      break;
    case 'sport':
    case 'hiit':
      add(h * 5, { quadriceps: 1, calves: 0.8, glutes: 0.6, shoulders: 0.3, abdominals: 0.3 });
      break;
    case 'yoga':
    case 'other':
      break;
  }
  const effort = a.effort ? 0.8 + a.effort / 25 : 1;
  for (const m of Object.keys(out) as Muscle[]) out[m] = Math.min(14, out[m]! * effort);
  return out;
}

/** Calories when the source didn't give any: MET × weight × hours (hikes harder with more climbing). */
export function activityCalories(a: Activity, p: Pick<Profile, 'weightKg'> | null): number | null {
  if (a.kcal) return Math.round(a.kcal);
  const h = hoursOf(a);
  const kg = p?.weightKg ?? 75;
  if (!h) return null;
  let met = ACTIVITY_KINDS[a.kind].met;
  if (a.kind === 'hike' && a.elevationM) met += Math.min(3, a.elevationM / h / 300);
  if (a.kind === 'run' && a.distanceKm) met = Math.max(6, Math.min(16, (a.distanceKm / h) * 1.0));
  if (a.effort) met *= 0.9 + a.effort / 50;
  return Math.round(met * kg * h);
}

// ---------------------------------------------------------------------------
// GPX files

export type Track = { name: string | null; distanceKm: number; elevationM: number | null; startedAt: number | null; endedAt: number | null; points: number };

const R = 6371;
const rad = (d: number) => (d * Math.PI) / 180;
const haversine = (a: [number, number], b: [number, number]) => {
  const dLat = rad(b[0] - a[0]);
  const dLon = rad(b[1] - a[1]);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

/** Reads a GPX track (or route): distance, climbing (with a little smoothing for GPS noise) and times. */
export function parseGpx(xml: string): Track {
  const pts: { lat: number; lon: number; ele: number | null; time: number | null }[] = [];
  const re = /<(trkpt|rtept)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/gi;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    const lat = Number(/lat\s*=\s*["']([-\d.]+)["']/.exec(m[2])?.[1]);
    const lon = Number(/lon\s*=\s*["']([-\d.]+)["']/.exec(m[2])?.[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const body = m[3] ?? '';
    const ele = /<ele>\s*([-\d.]+)\s*<\/ele>/i.exec(body)?.[1];
    const time = /<time>\s*([^<]+?)\s*<\/time>/i.exec(body)?.[1];
    const t = time ? Date.parse(time) : NaN;
    pts.push({ lat, lon, ele: ele != null ? Number(ele) : null, time: Number.isFinite(t) ? t : null });
  }
  if (pts.length < 2) throw new Error('No track found in that file. It should be a GPX file with a recorded track.');
  let km = 0;
  for (let i = 1; i < pts.length; i++) km += haversine([pts[i - 1].lat, pts[i - 1].lon], [pts[i].lat, pts[i].lon]);
  // Climb: only count rises once they exceed a few metres, so GPS jitter doesn't add up.
  let gain = 0;
  let base: number | null = null;
  const eles = pts.map((p) => p.ele).filter((e): e is number => e != null);
  for (const e of eles) {
    if (base == null) base = e;
    else if (e - base >= 3) {
      gain += e - base;
      base = e;
    } else if (e < base) base = e;
  }
  const times = pts.map((p) => p.time).filter((t): t is number => t != null);
  const name = /<(?:trk|rte|metadata)>[\s\S]*?<name>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/name>/i.exec(xml)?.[1]?.trim() || null;
  return {
    name: name ? name.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'") : null,
    distanceKm: Math.round(km * 100) / 100,
    elevationM: eles.length > 1 ? Math.round(gain) : null,
    startedAt: times.length ? Math.min(...times) : null,
    endedAt: times.length ? Math.max(...times) : null,
    points: pts.length,
  };
}

/** Health Connect exercise types -> ours (null = skip: lifting is logged here). */
export function kindFromHealthType(type: number): ActivityKind | null {
  const map: Record<number, ActivityKind | null> = {
    37: 'hike', 79: 'walk', 56: 'run', 57: 'run', 8: 'cycle', 9: 'cycle', 73: 'swim', 74: 'swim', 53: 'row', 54: 'row', 51: 'climb', 61: 'ski', 62: 'ski',
    5: 'sport', 64: 'sport', 76: 'sport', 75: 'sport', 36: 'hiit', 25: 'other', 68: 'hike', 69: 'other', 83: 'yoga', 48: 'yoga', 16: 'other',
    70: null, 81: null,
  };
  return type in map ? map[type] : 'other';
}

/** A friendly name for the app a record came from. */
export function appName(pkg: string | null | undefined): string | null {
  if (!pkg) return null;
  const known: Record<string, string> = {
    'com.alltrails.alltrails': 'AllTrails',
    'com.strava': 'Strava',
    'com.garmin.android.apps.connectmobile': 'Garmin Connect',
    'com.fitbit.FitbitMobile': 'Fitbit',
    'com.google.android.apps.fitness': 'Google Fit',
    'com.sec.android.app.shealth': 'Samsung Health',
    'com.samsung.android.wear.shealth': 'Samsung Health',
    'com.ouraring.oura': 'Oura',
    'com.komoot.android': 'Komoot',
    'com.nike.plusgps': 'Nike Run Club',
    'com.whoop.android': 'WHOOP',
  };
  return known[pkg] ?? null;
}

/** Days with an activity, for streaks and the calendar. */
export const activityDays = (list: Activity[]) => new Set(list.map((a) => a.date));

export const dateOf = (ms: number) => dateKey(new Date(ms));

/** "6.2 mi · 1,450 ft up · 2 h 10 min · ~620 kcal" */
export function activitySummary(a: Activity, units: Profile['units']): string {
  const imp = units === 'imperial';
  const min = Math.round((a.endedAt - a.startedAt) / 60000);
  const parts = [
    a.distanceKm ? `${Math.round((imp ? a.distanceKm / 1.609344 : a.distanceKm) * 10) / 10} ${imp ? 'mi' : 'km'}` : null,
    a.elevationM ? `${Math.round(imp ? a.elevationM / 0.3048 : a.elevationM).toLocaleString('en-US')} ${imp ? 'ft' : 'm'} up` : null,
    min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`,
    a.kcal ? `~${a.kcal} kcal` : null,
  ];
  return parts.filter(Boolean).join(' · ');
}

export type ActivityGroup = { key: string; date: string; kind: ActivityKind; items: Activity[]; total: Activity; label: string };

/**
 * Same-type activities on the same day shown as one ("3 walks · 2.3 mi"):
 * distances, climbs, calories, steps and moving time added up. The separate
 * records stay as they are underneath (so syncing never duplicates them).
 */
export function groupActivities(list: Activity[]): ActivityGroup[] {
  const by = new Map<string, Activity[]>();
  for (const a of list) {
    const k = `${a.date}|${a.kind}`;
    by.set(k, [...(by.get(k) ?? []), a]);
  }
  const sum = (xs: (number | null)[]) => (xs.some((x) => x != null) ? xs.reduce<number>((s, x) => s + (x ?? 0), 0) : null);
  return [...by.entries()]
    .map(([key, items]) => {
      items.sort((a, b) => a.startedAt - b.startedAt);
      const first = items[0];
      if (items.length === 1) return { key, date: first.date, kind: first.kind, items, total: first, label: first.name || ACTIVITY_KINDS[first.kind].label };
      const ms = items.reduce((s, a) => s + (a.endedAt - a.startedAt), 0);
      const names = [...new Set(items.map((a) => a.name).filter(Boolean))];
      const apps = [...new Set(items.map((a) => a.app).filter(Boolean))];
      const hr = items.filter((a) => a.avgHr);
      const total: Activity = {
        ...first,
        id: `group-${key}`,
        endedAt: first.startedAt + ms,
        name: names.length === 1 ? names[0] : '',
        distanceKm: sum(items.map((a) => a.distanceKm)),
        elevationM: sum(items.map((a) => a.elevationM)),
        kcal: sum(items.map((a) => a.kcal)),
        steps: sum(items.map((a) => a.steps)),
        avgHr: hr.length ? Math.round(hr.reduce((s, a) => s + a.avgHr! * (a.endedAt - a.startedAt), 0) / hr.reduce((s, a) => s + (a.endedAt - a.startedAt), 0)) : null,
        app: apps.length === 1 ? apps[0] : apps.length ? 'several apps' : null,
      };
      const plural = { walk: 'walks', hike: 'hikes', run: 'runs', cycle: 'rides', swim: 'swims', row: 'rows', climb: 'climbs', ski: 'ski sessions', sport: 'sport sessions', hiit: 'classes', yoga: 'yoga sessions', other: 'activities' }[first.kind];
      return { key, date: first.date, kind: first.kind, items, total, label: names.length === 1 ? `${names[0]} ×${items.length}` : `${items.length} ${plural}` };
    })
    .sort((a, b) => b.items[b.items.length - 1].startedAt - a.items[a.items.length - 1].startedAt);
}
