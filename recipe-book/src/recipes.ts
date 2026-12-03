// Pure operations on recipes: creating, logging "made it", planning.

import { ParsedRecipe } from './parse';
import { Batch, Macros, newId, ProductRef, Recipe } from './types';
import { recipeNutrition } from './nutrition';
import { formatQty, unitLabel } from './units';

export function emptyRecipe(now = Date.now()): Recipe {
  return {
    id: newId(),
    name: '',
    description: '',
    yieldNote: '',
    servings: 4,
    ingredients: [],
    steps: [],
    notes: '',
    categories: [],
    made: [],
    planned: [],
    createdAt: now,
    updatedAt: now,
  };
}

/** Fills a recipe from pasted text, keeping its id and history. */
export function applyParsed(recipe: Recipe, parsed: ParsedRecipe): Recipe {
  return {
    ...recipe,
    name: parsed.name || recipe.name,
    description: parsed.description,
    yieldNote: parsed.yieldNote,
    servings: parsed.servings ?? recipe.servings,
    ingredients: parsed.ingredients,
    steps: parsed.steps,
    notes: parsed.notes,
    prepMinutes: parsed.prepMinutes ?? recipe.prepMinutes ?? null,
    cookMinutes: parsed.cookMinutes ?? recipe.cookMinutes ?? null,
  };
}

const desc = (a: string, b: string) => b.localeCompare(a);
const asc = (a: string, b: string) => a.localeCompare(b);

/** Logs that the recipe was made on `day`; that day is no longer "planned". */
export function markMade(r: Recipe, day: string): Recipe {
  return {
    ...r,
    made: [...new Set([...r.made, day])].sort(desc),
    planned: r.planned.filter((d) => d !== day),
    updatedAt: Date.now(),
  };
}

export const unmarkMade = (r: Recipe, day: string): Recipe => ({ ...r, made: r.made.filter((d) => d !== day), updatedAt: Date.now() });

export const plan = (r: Recipe, day: string): Recipe => ({ ...r, planned: [...new Set([...r.planned, day])].sort(asc), updatedAt: Date.now() });

export const unplan = (r: Recipe, day: string): Recipe => ({ ...r, planned: r.planned.filter((d) => d !== day), updatedAt: Date.now() });

export const lastMade = (r: Recipe): string | null => r.made[0] ?? null;

/** The next planned day from `today` on. */
export const nextPlanned = (r: Recipe, today: string): string | null => r.planned.find((d) => d >= today) ?? null;

/** Made/planned counts per day, for calendar dots. */
export function calendarMarks(recipes: Recipe[]): Record<string, { made: number; planned: number }> {
  const marks: Record<string, { made: number; planned: number }> = {};
  for (const r of recipes) {
    for (const d of r.made) (marks[d] ??= { made: 0, planned: 0 }).made++;
    for (const d of r.planned) (marks[d] ??= { made: 0, planned: 0 }).planned++;
  }
  return marks;
}

export type SortMode = 'recent' | 'name' | 'lastMade' | 'rating';

/** Special filter value for favourites. */
export const FAVORITES = '\u2665 Favorites';

/**
 * @param category only recipes in this category (or FAVORITES); null = all.
 */
export function sortRecipes(recipes: Recipe[], mode: SortMode, query: string, category: string | null = null): Recipe[] {
  const q = query.trim().toLowerCase();
  const filtered = recipes.filter(
    (r) =>
      (!category || (category === FAVORITES ? !!r.favorite : r.categories.includes(category))) &&
      (!q || r.name.toLowerCase().includes(q) || r.ingredients.some((i) => i.name.toLowerCase().includes(q)) || r.categories.some((c) => c.toLowerCase().includes(q))),
  );
  const byName = (a: Recipe, b: Recipe) => a.name.localeCompare(b.name);
  return [...filtered].sort((a, b) => {
    if (mode === 'name') return byName(a, b);
    if (mode === 'lastMade') return (lastMade(b) ?? '').localeCompare(lastMade(a) ?? '') || byName(a, b);
    if (mode === 'rating') return (b.rating ?? 0) - (a.rating ?? 0) || +!!b.favorite - +!!a.favorite || byName(a, b);
    return b.updatedAt - a.updatedAt;
  });
}

// ---------------------------------------------------------------------------
// Categories

export const DEFAULT_CATEGORIES = ['Breakfast', 'Lunch', 'Dinner', 'Soup', 'Salad', 'Marinade', 'Sauce', 'Side', 'Snack', 'Dessert', 'Baking', 'Drink'];

/** Extra words that point to a default category when they're in a recipe's name. */
const CATEGORY_HINTS: Record<string, string[]> = {
  Breakfast: ['pancake', 'waffle', 'omelet', 'omelette', 'oatmeal', 'porridge', 'granola', 'french toast', 'frittata', 'scramble', 'hash brown'],
  Soup: ['stew', 'chowder', 'bisque', 'broth', 'ramen', 'pho', 'gumbo'],
  Salad: ['slaw', 'coleslaw'],
  Marinade: ['marinated', 'brine', 'dry rub', 'rub'],
  Sauce: ['dressing', 'dip', 'gravy', 'salsa', 'pesto', 'aioli', 'vinaigrette', 'glaze'],
  Side: ['roasted vegetables', 'mashed potatoes', 'fries', 'pilaf'],
  Snack: ['energy balls', 'trail mix', 'popcorn', 'hummus'],
  Dessert: ['cake', 'cookie', 'cookies', 'brownie', 'brownies', 'pie', 'tart', 'pudding', 'ice cream', 'cheesecake', 'crumble', 'cobbler'],
  Baking: ['bread', 'muffin', 'muffins', 'scone', 'scones', 'biscuit', 'biscuits', 'loaf', 'rolls', 'focaccia'],
  Drink: ['smoothie', 'shake', 'cocktail', 'lemonade', 'latte', 'tea', 'juice'],
};

const hasWord = (text: string, word: string) => new RegExp(String.raw`\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\b`, 'i').test(text);

/** Categories (from the user's list) that a recipe's name suggests. */
export function suggestCategories(name: string, categories: string[]): string[] {
  return categories.filter((c) => hasWord(name, c) || (CATEGORY_HINTS[c] ?? []).some((w) => hasWord(name, w)));
}

/** Cleans up a typed category name: trimmed, single spaces, capitalised. Null if empty. */
export function normalizeCategory(name: string): string | null {
  const n = name.replace(/\s+/g, ' ').trim();
  return n ? n[0].toUpperCase() + n.slice(1) : null;
}

/** Adds a category to the list unless it's already there (ignoring case). */
export function addCategory(list: string[], name: string): string[] {
  const n = normalizeCategory(name);
  if (!n || list.some((c) => c.toLowerCase() === n.toLowerCase())) return list;
  return [...list, n];
}

/** Removes a category from the list and from every recipe. */
export function removeCategory(list: string[], recipes: Recipe[], name: string): { list: string[]; recipes: Recipe[] } {
  return {
    list: list.filter((c) => c !== name),
    recipes: recipes.map((r) => (r.categories.includes(name) ? { ...r, categories: r.categories.filter((c) => c !== name) } : r)),
  };
}

/** How many recipes are in each category. */
export function categoryCounts(recipes: Recipe[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of recipes) for (const c of r.categories) counts[c] = (counts[c] ?? 0) + 1;
  return counts;
}

// ---------------------------------------------------------------------------
// Copying, sharing, picking

/** A copy with a new id and no history. */
export function duplicateRecipe(r: Recipe, now = Date.now()): Recipe {
  return {
    ...r,
    id: newId(),
    name: `${r.name} (copy)`,
    ingredients: r.ingredients.map((i) => ({ ...i, id: newId() })),
    steps: r.steps.map((s) => ({ ...s, id: newId() })),
    made: [],
    planned: [],
    favorite: false,
    rating: null,
    createdAt: now,
    updatedAt: now,
  };
}

const ingredientLine = (i: Recipe['ingredients'][number]) => {
  const amount = [formatQty(i.qty), unitLabel(i.unit, i.qty?.max ?? 1)].filter(Boolean).join(' ');
  let line = [amount, i.name].filter(Boolean).join(' ');
  if (i.note) line += `, ${i.note}`;
  if (i.optional) line += ' (optional)';
  return line;
};

/** Plain text that reads well in a message and pastes back in as the same recipe. */
export function recipeToText(r: Recipe): string {
  const out: string[] = [r.name];
  if (r.description) out.push(r.description);
  if (r.yieldNote) out.push(`(${r.yieldNote})`);
  out.push(`Serves ${r.servings}`);
  if (r.prepMinutes) out.push(`Prep time: ${r.prepMinutes} minutes`);
  if (r.cookMinutes) out.push(`Cook time: ${r.cookMinutes} minutes`);
  out.push('', 'Ingredients');
  let group: string | null = null;
  for (const i of r.ingredients) {
    if (i.group !== group && i.group) out.push(`${i.group}:`);
    group = i.group;
    out.push(ingredientLine(i));
  }
  out.push('', 'Instructions', ...r.steps.map((s, n) => `${n + 1}. ${s.text}`));
  if (r.notes.trim()) out.push('', 'Notes', r.notes.trim());
  return out.join('\n');
}

/**
 * Something to cook: favours favourites, higher ratings and recipes not made
 * for a while. `rand` is injectable for tests.
 */
export function pickRecipe(recipes: Recipe[], today: string, rand = Math.random): Recipe | null {
  if (!recipes.length) return null;
  const weights = recipes.map((r) => {
    const last = lastMade(r);
    const daysSince = last ? Math.max(0, (Date.parse(today) - Date.parse(last)) / 86_400_000) : 30;
    return (1 + Math.min(daysSince, 60) / 10) * (r.favorite ? 2 : 1) * (1 + (r.rating ?? 3) / 5);
  });
  let x = rand() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < recipes.length; i++) if ((x -= weights[i]) < 0) return recipes[i];
  return recipes[recipes.length - 1];
}

export const formatMinutes = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);

// ---------------------------------------------------------------------------
// Batches: a time you made it, with the exact products scanned

const mid = (e: { min: number; max: number }) => (e.min + e.max) / 2;

export function makeBatch(r: Recipe, opts: { date: string; servings: number; products: Record<string, ProductRef> }, now = Date.now()): Batch {
  const n = recipeNutrition(r.ingredients, opts.servings, opts.products);
  const m = (x: typeof n.total): Macros => ({ kcal: mid(x.kcal), protein: mid(x.protein), carbs: mid(x.carbs), fat: mid(x.fat) });
  return { id: newId(), date: opts.date, servings: opts.servings, products: opts.products, total: m(n.total), perServing: m(n.perServing), unknown: n.unknown, createdAt: now };
}

/** Saves a batch (newest first) and marks the recipe made that day. */
export function addBatch(r: Recipe, b: Batch): Recipe {
  return markMade({ ...r, batches: [b, ...(r.batches ?? [])].sort((a, c) => c.date.localeCompare(a.date) || c.createdAt - a.createdAt) }, b.date);
}

export const removeBatch = (r: Recipe, id: string): Recipe => ({ ...r, batches: (r.batches ?? []).filter((b) => b.id !== id), updatedAt: Date.now() });

/** The most recent batch made on or before `today`, if it's recent enough that you're probably still eating it. */
export function currentBatch(r: Recipe, today: string, maxDays = 10): Batch | null {
  const b = (r.batches ?? []).find((x) => x.date <= today);
  if (!b) return null;
  const days = (Date.parse(today) - Date.parse(b.date)) / 86_400_000;
  return days <= maxDays ? b : null;
}
