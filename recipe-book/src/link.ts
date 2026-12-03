// Linking with Rep Log (the workout app) on the same phone, via app links:
//  - Rep Log sends finished workouts: recipebook://workout?id=…&date=…&name=…&kcal=…&min=…
//  - Rep Log asks for your profile (recipebook://profile-request) and we answer
//    with replog://profile?sex=…&birthYear=…&heightCm=…&weightKg=…

import { Profile } from './body';

export type Workout = { id: string; date: string; name: string; kcal: number; minutes: number | null; createdAt: number };

export type Link = { kind: 'workout'; workout: Workout } | { kind: 'profile-request' } | null;

function query(url: string): Record<string, string> {
  const q = url.split('?')[1] ?? '';
  const out: Record<string, string> = {};
  for (const part of q.split('&')) {
    if (!part) continue;
    const [k, v = ''] = part.split('=');
    try {
      out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export function parseLink(url: string | null | undefined, now = Date.now()): Link {
  if (!url) return null;
  const m = url.match(/^recipebook:\/\/+([a-z-]+)/i);
  if (!m) return null;
  const path = m[1].toLowerCase();
  if (path === 'profile-request') return { kind: 'profile-request' };
  if (path === 'workout') {
    const q = query(url);
    const kcal = Math.round(Number(q.kcal));
    if (!q.id || !/^\d{4}-\d{2}-\d{2}$/.test(q.date ?? '') || !Number.isFinite(kcal) || kcal <= 0 || kcal > 5000) return null;
    const min = Number(q.min);
    return { kind: 'workout', workout: { id: q.id, date: q.date, name: (q.name || 'Workout').slice(0, 80), kcal, minutes: Number.isFinite(min) && min > 0 ? Math.round(min) : null, createdAt: now } };
  }
  return null;
}

/** The link that sends your body stats to Rep Log. */
export function profileLink(p: Profile, weightKg: number): string {
  const q = { sex: p.sex, birthYear: String(p.birthYear), heightCm: String(Math.round(p.heightCm * 10) / 10), weightKg: String(Math.round(weightKg * 10) / 10), units: p.units };
  return 'replog://profile?' + Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
}

/** How much of a workout's burn to add to the day's calorie goal. */
export const CREDIT_OPTIONS: { value: 0 | 0.5 | 1; label: string; detail: string }[] = [
  { value: 0, label: 'Don’t add', detail: 'Your activity level already counts your training (recommended)' },
  { value: 0.5, label: 'Add half', detail: 'A safe middle ground: burn estimates run high' },
  { value: 1, label: 'Add all', detail: 'Only if your activity level is set to Sedentary' },
];
