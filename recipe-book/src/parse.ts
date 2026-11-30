// Turns text into structured recipes: single ingredient lines ("2 Tbsp honey or
// maple syrup (adjust to taste)"), pasted lists, step lists and whole recipes.

import { Ingredient, newId, Step } from './types';
import { matchQty, matchUnit, UNITS } from './units';

const BULLET = /^\s*(?:[-–—•*·▪▢□☐✓✔>]+|\d+\s*[.)](?=\s)|step\s*\d+\s*[:.)-]?)\s*/i;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** Parses one ingredient line. Returns null for blank lines. */
export function parseIngredient(line: string, group: string | null = null): Ingredient | null {
  let s = clean(line.replace(/^\s*(?:[-–—•*·▪▢□☐✓✔]+)\s*/, ''));
  if (!s) return null;
  let optional = false;
  const notes: string[] = [];

  // "Optional: …" / "Optional heat boost: …"
  const opt = /^optional\b\s*([^:]{0,40}):\s*/i.exec(s);
  if (opt) {
    optional = true;
    if (opt[1].trim()) notes.push(opt[1].trim());
    s = s.slice(opt[0].length);
  }

  // Amount and unit.
  let qty: Ingredient['qty'] = null;
  let unit: string | null = null;
  const q = matchQty(s);
  if (q) {
    let rest = s.slice(q.length).replace(/^\s*(?:x\s+)?/i, '');
    const u = matchUnit(rest);
    const isArticle = /^(a|an)$/i.test(s.slice(0, q.length).trim());
    if (u) {
      qty = q.qty;
      unit = u.unit;
      rest = rest.slice(u.length);
    } else if (!isArticle) {
      qty = q.qty;
    } else {
      rest = s; // "a little salt": no real amount
    }
    s = rest.replace(/^\s*(?:of\s+)?/i, '');
  }

  // Parentheticals become notes; "(optional)" marks it optional.
  s = s.replace(/\(([^)]*)\)/g, (_, inner: string) => {
    const parts = inner.split(/[,;]\s*/).map((p) => p.trim()).filter(Boolean);
    for (const p of parts) {
      if (/^optional$/i.test(p)) optional = true;
      else notes.push(p);
    }
    return ' ';
  });
  if (/,\s*optional\s*$/i.test(s) || /\boptional\s*$/i.test(s)) {
    optional = true;
    s = s.replace(/,?\s*optional\s*$/i, '');
  }

  // "garlic, minced" -> name + prep note.
  let name = clean(s);
  const comma = name.indexOf(',');
  if (comma > 0) {
    notes.unshift(clean(name.slice(comma + 1)));
    name = clean(name.slice(0, comma));
  }

  // "4 garlic cloves" -> 4 clove(s) of garlic.
  if (qty && !unit) {
    const m = /^(.*?)\s+(cloves?|stalks?|sprigs?|slices?|heads?|cans?|sticks?)$/i.exec(name);
    if (m && m[1]) {
      const u = Object.entries(UNITS).find(([, info]) => info.aliases.includes(m[2].toLowerCase()));
      if (u) {
        unit = u[0];
        name = m[1];
      }
    }
  }

  name = name.replace(/[.;:]+$/, '').trim();
  if (!name) return null;
  return {
    id: newId(),
    qty,
    unit,
    name,
    note: notes.filter(Boolean).join('; ') || null,
    optional,
    group,
  };
}

/** A line that's a sub-heading inside a list, like "For the sauce:". */
const isGroupHeading = (line: string) => /^[^\d½⅓¼¾][^:]{0,40}:$/.test(line.trim()) && !/^optional\b/i.test(line.trim());

/** Parses a pasted ingredient list, one ingredient per line. */
export function parseIngredientList(text: string): Ingredient[] {
  const out: Ingredient[] = [];
  let group: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (isGroupHeading(line)) {
      group = capitalize(line.replace(/:$/, '').trim());
      continue;
    }
    const ing = parseIngredient(line, group);
    if (ing) out.push(ing);
  }
  return out;
}

/** Parses pasted instructions: one step per line (numbering and bullets removed). */
export function parseSteps(text: string): Step[] {
  let lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // A single paragraph like "1. Mix. 2. Bake." -> split on the numbers.
  if (lines.length === 1 && /\s\d+[.)]\s/.test(lines[0])) lines = lines[0].split(/\s(?=\d+[.)]\s)/);
  return lines
    .map((l) => clean(l.replace(BULLET, '')))
    .filter(Boolean)
    .map((text) => ({ id: newId(), text }));
}

export type ParsedRecipe = {
  name: string;
  description: string;
  yieldNote: string;
  servings: number | null;
  ingredients: Ingredient[];
  steps: Step[];
  notes: string;
  prepMinutes: number | null;
  cookMinutes: number | null;
};

/** "10 minutes", "1 hr 15 min", "1.5 hours" -> minutes. */
export function parseDuration(s: string): number | null {
  let total = 0;
  let found = false;
  const re = /(\d+(?:[.,]\d+)?)\s*(h|hrs?|hours?|m|mins?|minutes?)\b/gi;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    const n = parseFloat(m[1].replace(',', '.'));
    total += /^h/i.test(m[2]) ? n * 60 : n;
    found = true;
  }
  return found ? Math.round(total) : null;
}

type Section = 'intro' | 'ingredients' | 'steps' | 'notes';

const HEADINGS: [Section, RegExp][] = [
  ['ingredients', /^(?:#+\s*)?\**\s*(?:ingredients?|what you(?:'|’)ll need|you(?:'|’)ll need|shopping list)\s*\**\s*:?\s*\**$/i],
  ['steps', /^(?:#+\s*)?\**\s*(?:instructions?|directions?|method|steps?|preparation|how to (?:make|cook) it?)\s*\**\s*:?\s*\**$/i],
  ['notes', /^(?:#+\s*)?\**\s*(?:notes?|additional notes|tips?|cook(?:'|’)s notes?|variations?)\s*\**\s*:?\s*\**$/i],
];

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);

/**
 * Parses a whole pasted recipe: a name, a description, then sections headed
 * "Ingredients", "Instructions" and "Notes" (any of them may be missing).
 */
export function parseRecipe(text: string): ParsedRecipe {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const sections: Record<Section, string[]> = { intro: [], ingredients: [], steps: [], notes: [] };
  let current: Section = 'intro';
  let sawHeading = false;
  for (const line of lines) {
    const heading = HEADINGS.find(([, re]) => re.test(line));
    if (heading) {
      current = heading[0];
      sawHeading = true;
      continue;
    }
    sections[current].push(line);
  }

  // No headings at all: lines with amounts are ingredients, the rest are steps.
  if (!sawHeading) {
    const [first, ...rest] = sections.intro.filter(Boolean);
    sections.intro = first ? [first] : [];
    for (const l of rest) (/^\s*(?:[-•*]\s*)?(?:\d|[½⅓¼¾⅛])/.test(l) && !/^\d+[.)]\s/.test(l) ? sections.ingredients : sections.steps).push(l);
  }

  // Intro: the name, then description lines; pick out a yield/servings line
  // and skip a sub-title that just repeats the name.
  const intro = sections.intro.filter(Boolean);
  const name = clean((intro.shift() ?? '').replace(/^#+\s*|\*+/g, '').replace(/^recipe:\s*/i, ''));
  const nameWords = new Set(words(name));
  let servings: number | null = null;
  let yieldNote = '';
  const description: string[] = [];
  const extraNotes: string[] = [];
  let prepMinutes: number | null = null;
  let cookMinutes: number | null = null;
  for (const line of intro) {
    const serves = /\b(?:serves|servings?|makes|yields?)\b\s*:?\s*(\d+)(?:\s*(?:–|-|to)\s*(\d+))?/i.exec(line);
    if (serves && line.length < 60) {
      servings = +serves[1];
      continue;
    }
    if (/^\(?\s*(?:for|makes|yields?|enough for)\b/i.test(line) && line.length < 120) {
      yieldNote = capitalize(line.replace(/^\(|\)$/g, '').trim());
      continue;
    }
    const time = /^(prep|cook|bake|total|active|marinate|rest)\s*(?:ing)?\s*time\b\s*:?\s*(.*)$/i.exec(line);
    if (time) {
      const mins = parseDuration(time[2]);
      const kind = time[1].toLowerCase();
      if (mins != null && kind === 'prep') prepMinutes = mins;
      else if (mins != null && (kind === 'cook' || kind === 'bake')) cookMinutes = mins;
      else extraNotes.push(line);
      continue;
    }
    const w = words(line);
    if (w.length && w.length <= 6 && w.every((x) => nameWords.has(x))) continue; // repeated sub-title
    description.push(line);
  }

  // Lines in the steps section starting with "Note:" belong in notes.
  const steps: string[] = [];
  for (const l of sections.steps) {
    if (/^(?:notes?|tip)\s*:/i.test(l)) extraNotes.push(l.replace(/^(?:notes?|tip)\s*:\s*/i, ''));
    else steps.push(l);
  }

  return {
    name,
    description: description.join('\n').trim(),
    yieldNote,
    servings,
    ingredients: parseIngredientList(sections.ingredients.join('\n')),
    steps: parseSteps(steps.join('\n')),
    notes: [...sections.notes, ...extraNotes].map((l) => l.replace(BULLET, '').trim()).filter(Boolean).join('\n'),
    prepMinutes,
    cookMinutes,
  };
}
