import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_CATEGORIES } from './recipes';
import { Recipe } from './types';

const KEY = 'recipe-book/recipes/v1';
const CATEGORIES_KEY = 'recipe-book/categories/v1';

export async function loadRecipes(): Promise<Recipe[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const list: Recipe[] = raw ? JSON.parse(raw) : [];
    // Recipes saved before categories existed.
    return list.map((r) => ({ ...r, categories: r.categories ?? [] }));
  } catch {
    return [];
  }
}

/** The user's category list (the defaults until they change it). */
export async function loadCategories(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(CATEGORIES_KEY);
    return raw ? JSON.parse(raw) : DEFAULT_CATEGORIES;
  } catch {
    return DEFAULT_CATEGORIES;
  }
}

export function saveCategories(list: string[]): Promise<void> {
  return AsyncStorage.setItem(CATEGORIES_KEY, JSON.stringify(list)).catch(() => {});
}

export function saveRecipes(recipes: Recipe[]): Promise<void> {
  return AsyncStorage.setItem(KEY, JSON.stringify(recipes)).catch(() => {});
}
