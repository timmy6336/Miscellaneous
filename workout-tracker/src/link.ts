// Linking with Recipe Book (the food app) on the same phone, via app links:
//  - send a finished workout's calories: recipebook://workout?id=…&date=…&name=…&kcal=…&min=…
//  - ask for your body stats: recipebook://profile-request, answered with
//    replog://profile?sex=…&birthYear=…&heightCm=…&weightKg=…&units=…

import { activeMinutes } from './training';
import { Profile, Workout } from './types';

export function workoutLink(w: Workout): string | null {
  if (!w.endedAt || !w.kcal) return null;
  const q = { id: w.id, date: w.date, name: w.name, kcal: String(Math.round(w.kcal)), min: String(Math.round(activeMinutes(w))) };
  return 'recipebook://workout?' + Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
}

export type ProfileLink = { sex: Profile['sex']; birthYear: number; heightCm: number; weightKg: number; units: Profile['units'] | null };

/** Body stats sent from Recipe Book, checked for sense. */
export function parseProfileLink(url: string | null | undefined): ProfileLink | null {
  if (!url || !/^replog:\/\/+profile\b/i.test(url)) return null;
  const q: Record<string, string> = {};
  for (const part of (url.split('?')[1] ?? '').split('&')) {
    const [k, v = ''] = part.split('=');
    if (k) q[k] = decodeURIComponent(v);
  }
  const birthYear = Number(q.birthYear);
  const heightCm = Number(q.heightCm);
  const weightKg = Number(q.weightKg);
  if (!['male', 'female'].includes(q.sex) || !(birthYear > 1900 && birthYear < 2100) || !(heightCm >= 100 && heightCm <= 240) || !(weightKg >= 30 && weightKg <= 350)) return null;
  return { sex: q.sex as Profile['sex'], birthYear, heightCm, weightKg, units: q.units === 'metric' || q.units === 'imperial' ? q.units : null };
}
