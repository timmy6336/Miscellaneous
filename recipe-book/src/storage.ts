import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_GOALS } from './log';
import { DEFAULT_CATEGORIES } from './recipes';
import { LogEntry, Recipe, Settings, ShoppingItem } from './types';

export const KEYS = {
  recipes: 'recipe-book/recipes/v1',
  categories: 'recipe-book/categories/v1',
  settings: 'recipe-book/settings/v1',
  log: 'recipe-book/log/v1',
  shopping: 'recipe-book/shopping/v1',
};

export const DEFAULT_SETTINGS: Settings = { themeMode: 'system', goals: DEFAULT_GOALS, units: 'original' };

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

export type AppData = { recipes: Recipe[]; categories: string[]; settings: Settings; log: LogEntry[]; shopping: ShoppingItem[] };

export async function loadAll(): Promise<AppData> {
  const [recipes, categories, settings, log, shopping] = await Promise.all([
    load<Recipe[]>(KEYS.recipes, []),
    load<string[]>(KEYS.categories, DEFAULT_CATEGORIES),
    load<Partial<Settings>>(KEYS.settings, {}),
    load<LogEntry[]>(KEYS.log, []),
    load<ShoppingItem[]>(KEYS.shopping, []),
  ]);
  return {
    recipes: recipes.map(normalizeRecipe),
    categories,
    settings: { ...DEFAULT_SETTINGS, ...settings, goals: { ...DEFAULT_GOALS, ...settings.goals } },
    log,
    shopping,
  };
}

export const saveRecipes = (v: Recipe[]) => save(KEYS.recipes, v);
export const saveCategories = (v: string[]) => save(KEYS.categories, v);
export const saveSettings = (v: Settings) => save(KEYS.settings, v);
export const saveLog = (v: LogEntry[]) => save(KEYS.log, v);
export const saveShopping = (v: ShoppingItem[]) => save(KEYS.shopping, v);

// ---------------------------------------------------------------------------
// Backup

export const BACKUP_KIND = 'recipe-book-backup';

export function makeBackup(data: AppData, now = new Date()): string {
  // Photos are files on this phone; they aren't included.
  const recipes = data.recipes.map(({ photo, ...r }) => r);
  return JSON.stringify({ kind: BACKUP_KIND, version: 1, exportedAt: now.toISOString(), ...data, recipes });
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
  };
}
