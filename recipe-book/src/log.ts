// Food log: what was eaten each day, totals against goals, weekly summary.

import { addDays, daysBetween } from './dates';
import { Nutrition, recipeNutrition, resolveNutrition } from './nutrition';
import { parseIngredient } from './parse';
import { Batch, Ingredient, LogEntry, Macros, Meal, newId, Recipe } from './types';

export const DEFAULT_GOALS: Macros = { kcal: 2000, protein: 120, carbs: 220, fat: 67 };

export const MEALS: { key: Meal; label: string; emoji: string }[] = [
  { key: 'breakfast', label: 'Breakfast', emoji: '🌅' },
  { key: 'lunch', label: 'Lunch', emoji: '☀️' },
  { key: 'dinner', label: 'Dinner', emoji: '🌙' },
  { key: 'snack', label: 'Snacks', emoji: '🍎' },
];

export const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

const mid = (e: { min: number; max: number }) => (e.min + e.max) / 2;

/** Middle of each range, as plain numbers. */
export const toMacros = (n: Nutrition): Macros => ({ kcal: mid(n.kcal), protein: mid(n.protein), carbs: mid(n.carbs), fat: mid(n.fat) });

export const addMacros = (a: Macros, b: Macros): Macros => ({ kcal: a.kcal + b.kcal, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat });
export const scaleMacros = (a: Macros, f: number): Macros => ({ kcal: a.kcal * f, protein: a.protein * f, carbs: a.carbs * f, fat: a.fat * f });

/** A sensible meal for the time of day. */
export function mealForTime(d: Date): Meal {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h < 10.5) return 'breakfast';
  if (h < 14.5) return 'lunch';
  if (h >= 17 && h < 21.5) return 'dinner';
  return 'snack';
}

/** Per-serving nutrition of a recipe: from a batch if given, else the recipe estimate (middle of its ranges). */
export const recipeServingMacros = (r: Recipe, batch?: Batch | null): Macros => batch?.perServing ?? toMacros(recipeNutrition(r.ingredients, r.servings).perServing);

export function recipeEntry(r: Recipe, servings: number, meal: Meal, date: string, now = Date.now(), batch?: Batch | null): LogEntry {
  return {
    id: newId(),
    date,
    meal,
    name: r.name,
    recipeId: r.id,
    servings,
    detail: batch ? `from your ${batch.date.slice(5).replace('-', '/')} batch` : null,
    macros: scaleMacros(recipeServingMacros(r, batch), servings),
    createdAt: now,
  };
}

export function quickEntry(name: string, macros: Macros, meal: Meal, date: string, now = Date.now()): LogEntry {
  return { id: newId(), date, meal, name: name.trim() || 'Quick add', macros, createdAt: now };
}

/** "1 banana", "200g greek yogurt": estimated from the ingredient table. Null if unknown. */
export function ingredientEntry(line: string, meal: Meal, date: string, now = Date.now()): LogEntry | null {
  const ing = parseIngredient(line);
  if (!ing) return null;
  const r = resolveNutrition(ing as Ingredient);
  if (!r) return null;
  const name = ing.name[0].toUpperCase() + ing.name.slice(1);
  return { id: newId(), date, meal, name, detail: line.trim(), macros: toMacros(r.n), createdAt: now };
}

export function dayTotals(log: LogEntry[], date: string): Macros {
  return log.filter((e) => e.date === date).reduce((acc, e) => addMacros(acc, e.macros), ZERO);
}

export type DaySummary = { date: string; totals: Macros; entries: number };

/** The `days` days ending at `end` (oldest first). */
export function weekSummary(log: LogEntry[], end: string, days = 7): DaySummary[] {
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(end, i - days + 1);
    const entries = log.filter((e) => e.date === date);
    return { date, totals: entries.reduce((acc, e) => addMacros(acc, e.macros), ZERO), entries: entries.length };
  });
}

/** Average over the days that have anything logged. */
export function averageOfLogged(days: DaySummary[]): Macros | null {
  const logged = days.filter((d) => d.entries > 0);
  if (!logged.length) return null;
  return scaleMacros(logged.reduce((acc, d) => addMacros(acc, d.totals), ZERO), 1 / logged.length);
}

/** Days in a row with something logged, ending today (or yesterday if today is empty so far). */
export function streak(log: LogEntry[], today: string): number {
  const days = new Set(log.map((e) => e.date));
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** Grams of each macro for a calorie goal and a % split (protein/carbs/fat, summing to 100). */
export function goalsFromSplit(kcal: number, split: { protein: number; carbs: number; fat: number }): Macros {
  return {
    kcal,
    protein: Math.round((kcal * split.protein) / 100 / 4),
    carbs: Math.round((kcal * split.carbs) / 100 / 4),
    fat: Math.round((kcal * split.fat) / 100 / 9),
  };
}

export const GOAL_PRESETS: { label: string; split: { protein: number; carbs: number; fat: number } }[] = [
  { label: 'Balanced', split: { protein: 25, carbs: 45, fat: 30 } },
  { label: 'High protein', split: { protein: 35, carbs: 35, fat: 30 } },
  { label: 'Lower carb', split: { protein: 30, carbs: 25, fat: 45 } },
];

/** Recipes most often logged recently, for quick re-logging. */
export function frequentRecipes(log: LogEntry[], recipes: Recipe[], today: string, limit = 5): Recipe[] {
  const counts = new Map<string, number>();
  for (const e of log) {
    if (!e.recipeId || daysBetween(e.date, today) > 30) continue;
    counts.set(e.recipeId, (counts.get(e.recipeId) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => recipes.find((r) => r.id === id))
    .filter((r): r is Recipe => !!r)
    .slice(0, limit);
}

export const round = (n: number) => Math.round(n);
