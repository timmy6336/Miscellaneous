import AsyncStorage from '@react-native-async-storage/async-storage';
import { Recipe } from './types';

const KEY = 'recipe-book/recipes/v1';

export async function loadRecipes(): Promise<Recipe[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveRecipes(recipes: Recipe[]): Promise<void> {
  return AsyncStorage.setItem(KEY, JSON.stringify(recipes)).catch(() => {});
}
