// Pure operations on recipes: creating, logging "made it", planning.

import { ParsedRecipe } from './parse';
import { newId, Recipe } from './types';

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

export type SortMode = 'recent' | 'name' | 'lastMade';

/**
 * @param category only recipes in this category; null = all.
 */
export function sortRecipes(recipes: Recipe[], mode: SortMode, query: string, category: string | null = null): Recipe[] {
  const q = query.trim().toLowerCase();
  const filtered = recipes.filter(
    (r) =>
      (!category || r.categories.includes(category)) &&
      (!q || r.name.toLowerCase().includes(q) || r.ingredients.some((i) => i.name.toLowerCase().includes(q)) || r.categories.some((c) => c.toLowerCase().includes(q))),
  );
  const byName = (a: Recipe, b: Recipe) => a.name.localeCompare(b.name);
  return [...filtered].sort((a, b) => {
    if (mode === 'name') return byName(a, b);
    if (mode === 'lastMade') return (lastMade(b) ?? '').localeCompare(lastMade(a) ?? '') || byName(a, b);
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
