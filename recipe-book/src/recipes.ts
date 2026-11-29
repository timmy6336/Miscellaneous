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

export function sortRecipes(recipes: Recipe[], mode: SortMode, query: string): Recipe[] {
  const q = query.trim().toLowerCase();
  const filtered = q
    ? recipes.filter((r) => r.name.toLowerCase().includes(q) || r.ingredients.some((i) => i.name.toLowerCase().includes(q)))
    : recipes;
  const byName = (a: Recipe, b: Recipe) => a.name.localeCompare(b.name);
  return [...filtered].sort((a, b) => {
    if (mode === 'name') return byName(a, b);
    if (mode === 'lastMade') return (lastMade(b) ?? '').localeCompare(lastMade(a) ?? '') || byName(a, b);
    return b.updatedAt - a.updatedAt;
  });
}
