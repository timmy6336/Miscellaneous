// Reading a nutrition label from a photo's text (on-device OCR). Handles US/
// Canadian "Nutrition Facts" panels (per serving) and EU/UK/AU tables
// (per 100 g, often with a per-serving column too). Everything is shown to
// the user to check before it's saved, so this aims for "mostly right".

import { Macros } from './types';
import { Product } from './foodfacts';

export type LabelRead = {
  /** What the numbers are for: one serving, or 100 g/ml. */
  basis: 'serving' | '100';
  kcal: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  servingG: number | null;
  /** The label's wording, e.g. "2/3 cup (55g)". */
  servingLabel: string | null;
  unit: 'g' | 'ml';
  /** How many of kcal/protein/carbs/fat were read. */
  found: number;
};

const NUM = '(\\d{1,4}(?:[.,]\\d{1,2})?)';

/** Common OCR slips on labels: "Og" for 0g, "8 q" for 8 g, "<1g". */
function clean(raw: string): string {
  return raw
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/(^|[\s(/])[Oo](?=\s?(?:g|mg|kcal)\b)/gm, '$10')
    .replace(/(\d)\s?q\b/g, '$1g')
    .replace(/(\d)\s?(?:9r|gr)\b/g, '$1g')
    .replace(/(?:less than|<)\s*(\d)/gi, '$1');
}

const toNum = (s: string) => Number(s.replace(',', '.'));

/**
 * The first gram amount after a label on the same line (or the next line, as
 * OCR sometimes splits rows), skipping % daily values.
 */
function gramsAfter(text: string, label: RegExp, which: 0 | 1 = 0): number | null {
  const re = new RegExp(label.source, 'gim');
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const start = m.index + m[0].length;
    const rest = text.slice(start);
    const line = rest.split('\n')[0];
    const nextLines = rest.split('\n').slice(0, 2).join('\n');
    for (const chunk of [line, nextLines]) {
      const vals: number[] = [];
      for (const n of chunk.matchAll(new RegExp(`${NUM}\\s?(mg|g)\\b(?!\\s*%)`, 'g'))) {
        vals.push(n[2] === 'mg' ? toNum(n[1]) / 1000 : toNum(n[1]));
      }
      if (vals.length > which) return vals[which];
    }
  }
  return null;
}

/** Calories: "Calories 230", "Calories\n230", "Energy 1550 kJ / 370 kcal". */
function caloriesIn(text: string, which: 0 | 1): number | null {
  // kcal written out (EU tables, some US).
  const kcal = [...text.matchAll(new RegExp(`${NUM}\\s?kcal\\b`, 'gi'))].map((m) => toNum(m[1]));
  if (kcal.length > which) return kcal[which];
  // "Calories 230" (US): the number after "Calories", not "Calories from fat".
  const re = /\bcalories\b(?!\s*from)(?!\s*per)[:\s]*/gi;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 40);
    const n = /^(?:[^\d\n]{0,12}\n?)?(\d{1,4})(?![\d.,]|[ \t]?(?:g|mg|kj)\b)/i.exec(after);
    if (n) {
      const v = Number(n[1]);
      // "Calories 2,000" is the daily-value footnote.
      if (v <= 1500 && !/^\s*\d?,\d{3}/.test(after)) return v;
    }
  }
  // Only kJ given: convert.
  const kj = [...text.matchAll(new RegExp(`${NUM}\\s?kj\\b`, 'gi'))].map((m) => toNum(m[1]));
  if (kj.length > which) return Math.round(kj[which] / 4.184);
  return null;
}

export function parseNutritionLabel(raw: string): LabelRead {
  const text = clean(raw);
  // EU-style tables give "per 100 g" first; US labels never do.
  const per100Header = /\bper\s?100\s?(g|ml)\b|\b100\s?(g|ml)\s+(?:contain|provide|per\b)|\/\s?100\s?(g|ml)\b|\bpro\s?100\s?g\b/i.exec(text);
  const basis: 'serving' | '100' = per100Header ? '100' : 'serving';
  const unit: 'g' | 'ml' = per100Header ? (/ml/i.test(per100Header[0]) ? 'ml' : 'g') : /serving size[^\n]*\d\s?ml\b|\bper\s[^\n]*\(\s?\d+\s?ml\)/i.test(text) ? 'ml' : 'g';

  // Serving size.
  let servingLabel: string | null = null;
  let servingG: number | null = null;
  const sv = /serving size\s*:?\s*([^\n]{1,40})(?:\n([^\n]{1,30}))?/i.exec(text) ?? /\bper (?:serving|portion)\s*:?\s*\(?([^\n)]{1,30})\)?/i.exec(text) ?? /\bserving\s*\(\s*([^\n)]{1,25})\)/i.exec(text);
  if (sv) {
    let label = sv[1].trim();
    // OCR may push "(55g)" to the next line.
    if (!/\d\s?(g|ml)\b/i.test(label) && sv[2] && /\d\s?(g|ml)\b/i.test(sv[2])) label = `${label} ${sv[2].trim()}`;
    const g = /(\d{1,4}(?:[.,]\d)?)\s?(g|ml)\b/i.exec(label);
    if (g) servingG = toNum(g[1]);
    servingLabel = label.replace(/\s*(?:amount|calories)\b.*$/i, '').trim() || null;
  } else {
    // Canadian "Per 1 cup (250 mL)".
    const ca = /\bper\s+([^\n]{1,25}\(\s?(\d{1,4})\s?(g|ml)\s?\))/i.exec(text);
    if (ca) {
      servingLabel = ca[1].trim();
      servingG = Number(ca[2]);
    }
  }
  if (servingG != null && (servingG <= 0 || servingG > 2000)) servingG = null;

  // Per-100 tables list the 100 g column first.
  const col: 0 | 1 = 0;
  const kcal = caloriesIn(text, col);
  const fat = gramsAfter(text, /(?:^|\n|\b)total fat\b|^\s*fat\b(?!\s*,)|\bfat\s*\/\s*lipides\b|\bfett\b/, col) ?? gramsAfter(text, /\bfat\b(?!\s*(?:\d+\s?%|calories))/, col);
  const carbs =
    gramsAfter(text, /\btotal carb(?:ohydrates?|s|\.)?\b|^\s*carbohydrates?\b|\bcarbohydrate\s*\/\s*glucides\b|\bkohlenhydrate\b/, col) ??
    gramsAfter(text, /\bcarbohydrates?\b|\bcarbs\b|\bcarb\.?\b/, col);
  const protein = gramsAfter(text, /\bproteins?\b|\bprotéines|\beiwei(?:ß|ss)/, col);

  const out: LabelRead = { basis, kcal, protein, carbs, fat, servingG, servingLabel, unit, found: 0 };
  // Tables sometimes come out of OCR as a column of names then a column of values.
  // When that layout is clearly there, it wins (the line-by-line read would pair the wrong values).
  const cols = columns(text);
  const strong = Object.keys(cols).length >= 3;
  for (const k of ['kcal', 'protein', 'carbs', 'fat'] as const) if (cols[k] != null && (strong || out[k] == null)) out[k] = cols[k]!;
  out.found = [out.kcal, out.protein, out.carbs, out.fat].filter((v) => v != null).length;
  return out;
}

type Key = 'kcal' | 'protein' | 'carbs' | 'fat' | 'other';
function keyOf(line: string): Key | null {
  const l = line.trim().toLowerCase();
  if (!l || /\d/.test(l) || l.length > 40) return null;
  if (/^(?:energy|calories|energie)\b/.test(l)) return 'kcal';
  if (/^(?:total )?fat\b|^fett\b|^lipides\b/.test(l)) return 'fat';
  if (/^(?:total )?carb|^kohlenhydrate|^glucides/.test(l)) return 'carbs';
  if (/^protein|^eiwei|^protéines/.test(l)) return 'protein';
  if (/^(?:of which|saturat|trans|sugars?|fib(?:re|er)|salt|sodium|cholesterol|polyols|starch|mono|poly|includes|added|dietary)\b/.test(l)) return 'other';
  return null;
}

/** Zips a run of label-only lines with the value-only lines that follow them. */
function columns(text: string): Partial<Record<Exclude<Key, 'other'>, number>> {
  const lines = text.split('\n');
  const out: Partial<Record<Exclude<Key, 'other'>, number>> = {};
  for (let i = 0; i < lines.length; i++) {
    const keys: Key[] = [];
    let j = i;
    while (j < lines.length && keyOf(lines[j])) keys.push(keyOf(lines[j++])!);
    if (keys.length < 3) continue;
    const vals: string[] = [];
    for (let k = j; k < lines.length && vals.length < keys.length; k++) {
      const v = lines[k].trim();
      if (/^\d[\d.,]*\s?(?:g|mg|kj|kcal)\b/i.test(v) || /^\d[\d.,]*\s?kj\s?\/\s?\d/i.test(v)) vals.push(v);
      else if (vals.length) break;
    }
    if (vals.length === keys.length) {
      keys.forEach((key, n) => {
        if (key === 'other' || out[key] != null) return;
        const v = vals[n];
        if (key === 'kcal') {
          const kc = new RegExp(`${NUM}\\s?kcal`, 'i').exec(v);
          const kj = new RegExp(`${NUM}\\s?kj`, 'i').exec(v);
          if (kc) out.kcal = toNum(kc[1]);
          else if (kj) out.kcal = Math.round(toNum(kj[1]) / 4.184);
        } else {
          const g = new RegExp(`${NUM}\\s?(mg|g)`, 'i').exec(v);
          if (g) out[key] = g[2].toLowerCase() === 'mg' ? toNum(g[1]) / 1000 : toNum(g[1]);
        }
      });
      return out;
    }
    i = j;
  }
  return out;
}

/** A saved food from a label read (after the user checked it). Values are per `basis`. */
export function productFromLabel(opts: {
  id: string;
  name: string;
  basis: 'serving' | '100';
  servingG: number | null;
  servingLabel: string | null;
  unit: 'g' | 'ml';
  values: Macros;
  /** Barcode, if this was a scan the database didn't know. */
  barcode?: string | null;
  brand?: string | null;
  now?: number;
}): Product {
  const base = opts.basis === 'serving' && opts.servingG ? opts.servingG : 100;
  const f = 100 / base;
  const v = opts.values;
  return {
    barcode: opts.barcode || `label-${opts.id}`,
    name: opts.name.trim() || 'Food from a label',
    brand: opts.brand ?? null,
    per100: { kcal: v.kcal * f, protein: v.protein * f, carbs: v.carbs * f, fat: v.fat * f },
    servingG: opts.servingG,
    servingLabel: opts.servingLabel,
    unit: opts.unit,
    fetchedAt: opts.now ?? Date.now(),
    edited: true,
  };
}
