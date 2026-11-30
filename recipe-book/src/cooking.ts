// Cooking helpers: timers found in step text, and converting amounts between US and metric.

import { Qty } from './types';
import { UNITS } from './units';

export type StepTimer = {
  /** Text it was found from, e.g. "10–12 minutes". */
  label: string;
  /** Seconds to count down (the upper end of a range). */
  seconds: number;
  minSeconds: number;
};

const NUM = String.raw`\d+(?:[.,]\d+)?|½|a half|an?|one|two|three|four|five|six|ten|fifteen|twenty|thirty|forty|forty-five`;
const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, '½': 0.5, 'a half': 0.5 };
const num = (s: string) => WORDS[s.toLowerCase()] ?? parseFloat(s.replace(',', '.'));

const TIMER_RE = new RegExp(
  String.raw`\b(${NUM})(?:\s*(?:–|—|-|to)\s*(${NUM}))?\s*(?:(?:and\s+(?:a\s+)?half|½)\s+)?(seconds?|secs?|minutes?|mins?|hours?|hrs?)\b`,
  'gi',
);

/** Finds durations like "10–12 minutes", "1 hour", "30 sec" in a step. Temperatures and "overnight" are ignored. */
export function findTimers(text: string): StepTimer[] {
  const out: StepTimer[] = [];
  for (let m = TIMER_RE.exec(text); m; m = TIMER_RE.exec(text)) {
    const unit = m[3].toLowerCase();
    const mult = unit.startsWith('h') ? 3600 : unit.startsWith('s') ? 1 : 60;
    const half = /and\s+(?:a\s+)?half|½/i.test(m[0].slice(m[1].length)) ? 0.5 : 0;
    const a = num(m[1]) + half;
    const b = m[2] ? num(m[2]) + half : a;
    if (!Number.isFinite(a) || a <= 0) continue;
    // "at least 1 hour" is fine; skip absurd values.
    if (b * mult > 48 * 3600) continue;
    out.push({ label: m[0].trim(), seconds: Math.round(Math.max(a, b) * mult), minSeconds: Math.round(Math.min(a, b) * mult) });
  }
  return out;
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

// ---------------------------------------------------------------------------
// Unit conversion

export type UnitSystem = 'original' | 'metric' | 'us';

const US_VOLUME = ['tsp', 'tbsp', 'cup', 'floz', 'pint', 'quart'];
const METRIC_VOLUME = ['ml', 'l'];
const US_WEIGHT = ['oz', 'lb'];
const METRIC_WEIGHT = ['g', 'kg'];

/** Nicely rounded metric number. */
const roundMetric = (n: number) => (n >= 100 ? Math.round(n / 5) * 5 : n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);

/**
 * Converts an amount to the chosen system. Spoon measures stay as spoons in
 * metric (they're used everywhere); cups, fl oz, oz and lb become ml / g and
 * back. Units with no conversion (cloves, cans…) are returned unchanged.
 */
export function convertAmount(qty: Qty | null, unit: string | null, system: UnitSystem): { qty: Qty | null; unit: string | null } {
  if (!qty || !unit || system === 'original') return { qty, unit };
  const u = UNITS[unit];
  if (!u) return { qty, unit };
  if (system === 'metric') {
    if (US_VOLUME.includes(unit) && unit !== 'tsp' && unit !== 'tbsp') {
      const ml = (x: number) => x * u.ml!;
      const big = ml(qty.max) >= 1000;
      const f = (x: number) => (big ? Math.round((ml(x) / 1000) * 100) / 100 : roundMetric(ml(x)));
      return { qty: { min: f(qty.min), max: f(qty.max) }, unit: big ? 'l' : 'ml' };
    }
    if (US_WEIGHT.includes(unit)) {
      const g = (x: number) => x * u.g!;
      const big = g(qty.max) >= 1000;
      const f = (x: number) => (big ? Math.round((g(x) / 1000) * 100) / 100 : roundMetric(g(x)));
      return { qty: { min: f(qty.min), max: f(qty.max) }, unit: big ? 'kg' : 'g' };
    }
    return { qty, unit };
  }
  // US
  if (METRIC_VOLUME.includes(unit)) {
    const ml = qty.max * u.ml!;
    const target = ml < 15 ? 'tsp' : ml < 60 ? 'tbsp' : 'cup';
    const f = (x: number) => snap((x * u.ml!) / UNITS[target].ml!);
    return { qty: { min: f(qty.min), max: f(qty.max) }, unit: target };
  }
  if (METRIC_WEIGHT.includes(unit)) {
    const g = qty.max * u.g!;
    const target = g >= 454 ? 'lb' : 'oz';
    const f = (x: number) => snap((x * u.g!) / UNITS[target].g!);
    return { qty: { min: f(qty.min), max: f(qty.max) }, unit: target };
  }
  return { qty, unit };
}

/** Rounds to the nearest ⅛ (or whole numbers above 10) so it formats as a fraction. */
const snap = (n: number) => (n >= 10 ? Math.round(n) : Math.max(0.125, Math.round(n * 8) / 8));
