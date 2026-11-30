// Barcode lookups via Open Food Facts (free, open database of packaged foods).

import { Macros } from './types';

export type Product = {
  barcode: string;
  name: string;
  brand: string | null;
  /** Nutrition per 100 g (or 100 ml). */
  per100: Macros;
  /** Grams (or ml) in one serving, if the label says. */
  servingG: number | null;
  /** The label's own wording, e.g. "1 bar (40 g)". */
  servingLabel: string | null;
  /** "ml" for drinks. */
  unit: 'g' | 'ml';
  fetchedAt: number;
};

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Turns an Open Food Facts API response into a Product, or null if it isn't a usable product. */
export function parseProduct(barcode: string, json: any, now = Date.now()): Product | null {
  const p = json?.product;
  if (!p || json.status === 0 || json.status === 'failure') return null;
  const n = p.nutriments ?? {};
  let kcal = num(n['energy-kcal_100g']);
  if (kcal == null && num(n['energy_100g']) != null && (n['energy_unit'] ?? 'kJ') !== 'kcal') kcal = num(n['energy_100g'])! / 4.184;
  if (kcal == null) kcal = num(n['energy_100g']);
  const protein = num(n['proteins_100g']);
  const carbs = num(n['carbohydrates_100g']);
  const fat = num(n['fat_100g']);
  if (kcal == null && protein == null && carbs == null && fat == null) return null;
  const per100: Macros = {
    kcal: kcal ?? (protein ?? 0) * 4 + (carbs ?? 0) * 4 + (fat ?? 0) * 9,
    protein: protein ?? 0,
    carbs: carbs ?? 0,
    fat: fat ?? 0,
  };
  const servingLabel = typeof p.serving_size === 'string' && p.serving_size.trim() ? p.serving_size.trim() : null;
  let servingG = num(p.serving_quantity);
  if (!servingG && servingLabel) {
    const m = /(\d+(?:[.,]\d+)?)\s*(g|ml)\b/i.exec(servingLabel);
    if (m) servingG = num(m[1]);
  }
  const unit = /\bml\b/i.test(servingLabel ?? '') || /\b(ml|cl|l)\b/i.test(p.quantity ?? '') ? 'ml' : 'g';
  const name = String(p.product_name || p.generic_name || p.product_name_en || '').trim() || 'Unnamed product';
  const brand = typeof p.brands === 'string' && p.brands.trim() ? p.brands.split(',')[0].trim() : null;
  return { barcode, name, brand, per100, servingG: servingG || null, servingLabel, unit, fetchedAt: now };
}

export const macrosFor = (p: Product, grams: number): Macros => ({
  kcal: (p.per100.kcal * grams) / 100,
  protein: (p.per100.protein * grams) / 100,
  carbs: (p.per100.carbs * grams) / 100,
  fat: (p.per100.fat * grams) / 100,
});

export const cleanBarcode = (s: string) => s.replace(/\D/g, '');

export class LookupError extends Error {}

/** Looks a barcode up online. Throws LookupError with a readable message on failure; returns null if not in the database. */
export async function lookupBarcode(barcode: string): Promise<Product | null> {
  const code = cleanBarcode(barcode);
  if (code.length < 6) throw new LookupError('That doesn’t look like a barcode.');
  const url = `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=code,product_name,product_name_en,generic_name,brands,nutriments,serving_size,serving_quantity,quantity`;
  let res: Response;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    res = await fetch(url, { headers: { 'User-Agent': 'RecipeBook/1.0 (Android app)' }, signal: ctrl.signal });
    clearTimeout(timer);
  } catch {
    throw new LookupError('Couldn’t reach the food database. Check your internet connection.');
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new LookupError(`The food database had a problem (${res.status}). Try again in a moment.`);
  return parseProduct(code, await res.json());
}
