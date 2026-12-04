import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Workout } from './link';
import { Profile, WeightEntry } from './body';
import { Product } from './foodfacts';
import { DEFAULT_GOALS } from './log';
import { DEFAULT_CATEGORIES } from './recipes';
import { LogEntry, Recipe, Settings, ShoppingItem } from './types';

export const KEYS = {
  recipes: 'recipe-book/recipes/v1',
  categories: 'recipe-book/categories/v1',
  settings: 'recipe-book/settings/v1',
  log: 'recipe-book/log/v1',
  shopping: 'recipe-book/shopping/v1',
  profile: 'recipe-book/profile/v1',
  weights: 'recipe-book/weights/v1',
  foods: 'recipe-book/foods/v1',
  workouts: 'recipe-book/workouts/v1',
};

export const DEFAULT_SETTINGS: Settings = { themeMode: 'system', goals: DEFAULT_GOALS, units: 'original', exerciseCredit: 0, tracking: null, spoonacularKey: '' };

async function load<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

const save = (key: string, value: unknown): Promise<void> => AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});

/** Fills in fields added in later versions. */
export const normalizeRecipe = (r: Recipe): Recipe => ({ ...r, categories: r.categories ?? [], made: r.made ?? [], planned: r.planned ?? [] });

export type AppData = {
  recipes: Recipe[];
  categories: string[];
  settings: Settings;
  log: LogEntry[];
  shopping: ShoppingItem[];
  profile: Profile | null;
  weights: WeightEntry[];
  /** Scanned products, most recent first. */
  foods: Product[];
  /** Workouts sent over from Rep Log. */
  workouts: Workout[];
};

export async function loadAll(): Promise<AppData> {
  const [recipes, categories, settings, log, shopping, profile, weights, foods, workouts] = await Promise.all([
    load<Recipe[]>(KEYS.recipes, []),
    load<string[]>(KEYS.categories, DEFAULT_CATEGORIES),
    load<Partial<Settings>>(KEYS.settings, {}),
    load<LogEntry[]>(KEYS.log, []),
    load<ShoppingItem[]>(KEYS.shopping, []),
    load<Profile | null>(KEYS.profile, null),
    load<WeightEntry[]>(KEYS.weights, []),
    load<Product[]>(KEYS.foods, []),
    load<Workout[]>(KEYS.workouts, []),
  ]);
  const s: Settings = { ...DEFAULT_SETTINGS, ...settings, goals: { ...DEFAULT_GOALS, ...settings.goals } };
  // Already logging food or set up a profile: keep tracking on without asking.
  if (settings.tracking === undefined && (log.length || profile)) s.tracking = true;
  return {
    recipes: recipes.map(normalizeRecipe),
    categories,
    settings: s,
    log,
    shopping,
    profile,
    weights,
    foods,
    workouts,
  };
}

export const saveRecipes = (v: Recipe[]) => save(KEYS.recipes, v);
export const saveCategories = (v: string[]) => save(KEYS.categories, v);
export const saveSettings = (v: Settings) => save(KEYS.settings, v);
export const saveLog = (v: LogEntry[]) => save(KEYS.log, v);
export const saveShopping = (v: ShoppingItem[]) => save(KEYS.shopping, v);
export const saveProfile = (v: Profile | null) => save(KEYS.profile, v);
export const saveWeights = (v: WeightEntry[]) => save(KEYS.weights, v);
export const saveFoods = (v: Product[]) => save(KEYS.foods, v);
export const saveWorkouts = (v: Workout[]) => save(KEYS.workouts, v);

// ---------------------------------------------------------------------------
// Backup

export const BACKUP_KIND = 'recipe-book-backup';

export function makeBackup(data: AppData, now = new Date()): string {
  // Photos are files on this phone; they aren't included.
  const recipes = data.recipes.map(({ photo, ...r }) => r);
  // Your API key stays on this phone.
  const settings = { ...data.settings, spoonacularKey: '' };
  return JSON.stringify({ kind: BACKUP_KIND, version: 1, exportedAt: now.toISOString(), ...data, settings, recipes });
}

/** Reads a backup. Throws a readable error if it isn't one. */
export function readBackup(text: string): AppData {
  let obj: any;
  try {
    obj = JSON.parse(text.trim());
  } catch {
    throw new Error("That isn't a Recipe Book backup (it isn't valid JSON).");
  }
  if (!obj || obj.kind !== BACKUP_KIND || !Array.isArray(obj.recipes)) throw new Error("That isn't a Recipe Book backup.");
  return {
    recipes: obj.recipes.map(normalizeRecipe),
    categories: Array.isArray(obj.categories) ? obj.categories : DEFAULT_CATEGORIES,
    settings: { ...DEFAULT_SETTINGS, ...obj.settings, goals: { ...DEFAULT_GOALS, ...obj.settings?.goals } },
    log: Array.isArray(obj.log) ? obj.log : [],
    shopping: Array.isArray(obj.shopping) ? obj.shopping : [],
    profile: obj.profile ?? null,
    weights: Array.isArray(obj.weights) ? obj.weights : [],
    foods: Array.isArray(obj.foods) ? obj.foods : [],
    workouts: Array.isArray(obj.workouts) ? obj.workouts : [],
  };
}

/** Merges a backup into current data: recipes and log entries by id (backup wins), categories unioned. */
export function mergeBackup(current: AppData, backup: AppData): AppData {
  const byId = <T extends { id: string }>(a: T[], b: T[]) => [...b, ...a.filter((x) => !b.some((y) => y.id === x.id))];
  return {
    recipes: byId(current.recipes, backup.recipes.map((r) => ({ ...r, photo: current.recipes.find((c) => c.id === r.id)?.photo ?? null }))),
    categories: [...current.categories, ...backup.categories.filter((c) => !current.categories.includes(c))],
    settings: current.settings,
    log: byId(current.log, backup.log),
    shopping: byId(current.shopping, backup.shopping),
    profile: current.profile ?? backup.profile,
    weights: [...backup.weights, ...current.weights.filter((w) => !backup.weights.some((b) => b.date === w.date))].sort((a, b) => a.date.localeCompare(b.date)),
    foods: [...backup.foods, ...current.foods.filter((f) => !backup.foods.some((b) => b.barcode === f.barcode))],
    workouts: byId(current.workouts, backup.workouts),
  };
}
