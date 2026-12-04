// Body composition scans (smart scales like Fit Profile, InBody, gym scanners):
// read from a report's text (OCR) or typed in, then used for progress over
// time, more accurate calories (measured BMR and body fat), and muscle balance.

import { Profile } from './types';

export const LB = 0.45359237;

export type Segments = { armL: number | null; armR: number | null; trunk: number | null; legL: number | null; legR: number | null };

export type BodyScan = {
  id: string;
  date: string;
  /** kg throughout. */
  weightKg: number | null;
  bodyFatPct: number | null;
  fatMassKg: number | null;
  skeletalMuscleKg: number | null;
  leanMassKg: number | null;
  bmr: number | null;
  visceralFat: number | null;
  waterPct: number | null;
  metabolicAge: number | null;
  waistHip: number | null;
  /** Lean (muscle) mass per segment, kg. */
  lean: Segments | null;
  source: 'report' | 'manual' | 'health';
  /** App or device it came from ("Fit Profile"). */
  from: string | null;
};

export const SCAN_FIELDS: { key: keyof BodyScan; label: string; unit: 'mass' | '%' | 'kcal' | '' ; min: number; max: number }[] = [
  { key: 'weightKg', label: 'Weight', unit: 'mass', min: 30, max: 300 },
  { key: 'bodyFatPct', label: 'Body fat', unit: '%', min: 3, max: 65 },
  { key: 'skeletalMuscleKg', label: 'Skeletal muscle', unit: 'mass', min: 10, max: 100 },
  { key: 'fatMassKg', label: 'Fat mass', unit: 'mass', min: 1, max: 150 },
  { key: 'leanMassKg', label: 'Lean mass', unit: 'mass', min: 20, max: 160 },
  { key: 'bmr', label: 'BMR', unit: 'kcal', min: 800, max: 4000 },
  { key: 'visceralFat', label: 'Visceral fat', unit: '', min: 1, max: 30 },
  { key: 'waterPct', label: 'Body water', unit: '%', min: 30, max: 80 },
  { key: 'metabolicAge', label: 'Metabolic age', unit: '', min: 10, max: 100 },
  { key: 'waistHip', label: 'Waist–hip ratio', unit: '', min: 0.5, max: 1.5 },
];

// ---------------------------------------------------------------------------
// Reading a report's text

/**
 * The number after a label that falls inside a plausible range. Tables come
 * out of OCR in odd orders, so we look a little way past the label, skip
 * "normal range" pairs (71.2~87) and, for measurements that are printed with
 * decimals, skip whole numbers (those are chart axis ticks: 55 85 115…).
 */
function after(text: string, label: RegExp, min: number, max: number, opts: { window?: number; decimals?: boolean } = {}): number | null {
  const window = opts.window ?? 140;
  const re = new RegExp(label.source, 'gi');
  let fallback: number | null = null;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const start = m.index + m[0].length;
    const chunk = text.slice(start, start + window);
    for (const n of chunk.matchAll(/(\d{1,4}(?:[.,]\d{1,2})?)/g)) {
      const i = n.index ?? 0;
      const before = chunk.slice(Math.max(0, i - 2), i);
      const tail = chunk.slice(i + n[0].length, i + n[0].length + 3);
      if (/[~～]\s*$/.test(before) || /^\s*[~～]/.test(tail) || /^\d/.test(tail) || /[\d.]$/.test(before)) continue;
      const v = Number(n[1].replace(',', '.'));
      if (v < min || v > max) continue;
      if (/[.,]/.test(n[1]) || !opts.decimals) return v;
      fallback ??= v;
    }
  }
  return opts.decimals ? null : fallback;
}

/** Values from a body composition report's text (Fit Profile, InBody-style labels). Mass in kg. */
export function parseScanText(raw: string): { scan: Partial<BodyScan>; found: number; date: string | null; from: string | null } {
  // OCR often reads "lb" as "Ib", "1b" or "\b".
  const text = raw
    .replace(/\r/g, '')
    .replace(/(\d)\s*(?:Ib|1b|\\b|lbs)\b/g, '$1lb')
    .replace(/\(\s*(?:Ib|1b)\s*\)/g, '(lb)')
    .replace(/[ \t]+/g, ' ');
  const kgUnits = /\(\s*kg\s*\)|\dkg\b/i.test(text) && !/\(\s*lb\s*\)|\dlb\b/i.test(text);
  const toKg = (v: number | null) => (v == null ? null : Math.round((kgUnits ? v : v * LB) * 100) / 100);
  const mass = (minKg: number, maxKg: number): [number, number] => (kgUnits ? [minKg, maxKg] : [minKg / LB, maxKg / LB]);

  const s: Partial<BodyScan> = {};
  s.weightKg = toKg(after(text, /\bweight\b(?!\s*control)/, ...mass(30, 300), { decimals: true }));
  s.bodyFatPct = after(text, /\b(?:PBF|body fat percentage|percent body fat)/, 3, 65, { decimals: true });
  s.fatMassKg = toKg(after(text, /\bbody fat mass\b(?!\s*control)/, ...mass(1, 150), { decimals: true }));
  // "Skeletal … Muscle" can be split across a table cell.
  s.skeletalMuscleKg = toKg(after(text, /\bskeletal\s+(?:[^\s%]+\s+){0,4}?muscle\b(?!\s*\(\s*%)(?!\s*%)/, ...mass(10, 100), { decimals: true }));
  s.leanMassKg = toKg(after(text, /\b(?:LBM|fat[- ]free (?:body )?(?:weight|mass)|lean body mass)\b/, ...mass(20, 160)));
  s.bmr = after(text, /\bBMR\b|basal metabolic rate/, 800, 4000);
  s.visceralFat = after(text, /\bvisceral fat\b(?:\s*(?:level|rating))?/, 1, 30, { window: 60 });
  s.waterPct = after(text, /\bbody water percentage\b|\bbody water %|\bTBW %/, 30, 80);
  s.metabolicAge = after(text, /\bmetabolic age\b/, 10, 100, { window: 40 });
  s.waistHip = after(text, /\bwaist[- ]hip ratio\b|\bWHR\b/, 0.5, 1.5, { window: 40, decimals: true });
  // Fat-free mass = weight − fat, so either gives the other.
  if (s.fatMassKg == null && s.bodyFatPct == null && s.weightKg && s.leanMassKg && s.leanMassKg < s.weightKg) s.fatMassKg = Math.round((s.weightKg - s.leanMassKg) * 100) / 100;
  // Fill body fat % and fat mass from each other when only one was readable.
  if (s.bodyFatPct == null && s.fatMassKg && s.weightKg) s.bodyFatPct = Math.round((s.fatMassKg / s.weightKg) * 1000) / 10;
  if (s.fatMassKg == null && s.bodyFatPct && s.weightKg) s.fatMassKg = Math.round(s.weightKg * s.bodyFatPct) / 100;

  // Segmental lean mass: after "Muscle Balance", arms come first; the trunk is
  // the biggest value and the legs the next two (fat values mixed in by OCR are smaller).
  const mb = /muscle\s*balance|segmental lean/i.exec(text);
  if (mb) {
    const chunk = text.slice(mb.index, mb.index + 900).split(/weight control|normal weight/i)[0];
    const vals = [...chunk.matchAll(/(\d{1,3}(?:[.,]\d)?)\s*(?:lb|kg)\b/gi)].map((m) => Number(m[1].replace(',', '.')));
    if (vals.length >= 5) {
      const trunk = Math.max(...vals);
      const ti = vals.indexOf(trunk);
      const close = (a: number, b: number) => Math.abs(a - b) / Math.max(a, b) < 0.12;
      // Legs: the biggest pair of near-equal values (left and right), in reading order.
      let legVals: number[] = [];
      for (let i = 2; i < vals.length; i++)
        for (let j = i + 1; j < vals.length; j++)
          if (i !== ti && j !== ti && close(vals[i], vals[j]) && vals[i] + vals[j] > (legVals[0] ?? 0) + (legVals[1] ?? 0) && vals[i] < trunk) legVals = [vals[i], vals[j]];
      const [armL, armR] = vals.slice(0, 2);
      if (legVals.length === 2 && armL < legVals[0] && Math.abs(armL - armR) / Math.max(armL, armR) < 0.3 && Math.abs(legVals[0] - legVals[1]) / Math.max(...legVals) < 0.3)
        s.lean = { armL: toKg(armL), armR: toKg(armR), trunk: toKg(trunk), legL: toKg(legVals[0]), legR: toKg(legVals[1]) };
    }
  }

  const d = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(text) ?? /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  let date: string | null = null;
  if (d) date = d[0].includes('/') ? `${d[3]}-${d[1].padStart(2, '0')}-${d[2].padStart(2, '0')}` : `${d[1]}-${d[2]}-${d[3]}`;
  const from = /fit ?profile/i.test(text) ? 'Fit Profile' : /inbody/i.test(text) ? 'InBody' : /renpho/i.test(text) ? 'RENPHO' : /eufy/i.test(text) ? 'eufy' : null;
  const found = Object.entries(s).filter(([, v]) => v != null).length;
  return { scan: s, found, date, from };
}

// ---------------------------------------------------------------------------
// Using scans

/** Change between the latest scan and an earlier one (kg / points). */
export function scanChange(scans: BodyScan[], since: 'previous' | 'first' = 'previous') {
  const sorted = [...scans].sort((a, b) => a.date.localeCompare(b.date));
  const last = sorted[sorted.length - 1];
  const base = since === 'first' ? sorted[0] : sorted[sorted.length - 2];
  if (!last || !base || base === last) return null;
  const d = (k: 'weightKg' | 'bodyFatPct' | 'skeletalMuscleKg' | 'fatMassKg' | 'leanMassKg') => (last[k] != null && base[k] != null ? Math.round((last[k]! - base[k]!) * 10) / 10 : null);
  return { from: base.date, to: last.date, weight: d('weightKg'), bodyFat: d('bodyFatPct'), muscle: d('skeletalMuscleKg'), fat: d('fatMassKg'), lean: d('leanMassKg') };
}

/** Left/right differences worth acting on (over 5%), as plain advice. */
export function balanceNotes(s: BodyScan | null): string[] {
  if (!s?.lean) return [];
  const out: string[] = [];
  const check = (l: number | null, r: number | null, part: string) => {
    if (!l || !r) return;
    const diff = Math.abs(l - r) / Math.max(l, r);
    if (diff >= 0.05) out.push(`Your ${l < r ? 'left' : 'right'} ${part} has ${Math.round(diff * 100)}% less muscle. Single-arm/single-leg exercises, starting with the weaker side, help even it out.`);
  };
  check(s.lean.armL, s.lean.armR, 'arm');
  check(s.lean.legL, s.lean.legR, 'leg');
  return out;
}

/** The latest scan from the last 90 days, for calorie maths. */
export function recentScan(scans: BodyScan[], today: string): BodyScan | null {
  const cutoff = new Date(today);
  cutoff.setDate(cutoff.getDate() - 90);
  const c = cutoff.toISOString().slice(0, 10);
  return [...scans].filter((s) => s.date >= c && s.date <= today).sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
}

/** Profile fields a new scan should update (newest wins). */
export function profileFromScan(p: Profile, s: BodyScan): Partial<Profile> {
  const out: Partial<Profile> = {};
  if (s.weightKg) out.weightKg = s.weightKg;
  if (s.bodyFatPct) out.bodyFatPct = s.bodyFatPct;
  return out;
}
