// Barcode lookups via Open Food Facts (free, open database of packaged foods).

import { Macros, ProductRef } from './types';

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
  /** Whole package size in g/ml ("400 g", "16 oz"), if known. */
  packageG?: number | null;
  fetchedAt: number;
  /** You corrected the values; used instead of the database's from now on. */
  edited?: boolean;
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
  // US labels are per serving and entries often have both. If the per-100
  // numbers don't add up but the per-serving ones do, trust the serving ones.
  if (servingG && !consistent(per100)) {
    const sv = {
      kcal: num(n['energy-kcal_serving']),
      protein: num(n['proteins_serving']),
      carbs: num(n['carbohydrates_serving']),
      fat: num(n['fat_serving']),
    };
    if (sv.kcal != null && sv.protein != null && sv.carbs != null && sv.fat != null) {
      const fromServing = { kcal: (sv.kcal * 100) / servingG, protein: (sv.protein * 100) / servingG, carbs: (sv.carbs * 100) / servingG, fat: (sv.fat * 100) / servingG };
      if (consistent(fromServing)) Object.assign(per100, fromServing);
    }
  }
  const unit = /\bml\b/i.test(servingLabel ?? '') || /\b(ml|cl|l)\b/i.test(p.quantity ?? '') ? 'ml' : 'g';
  const name = String(p.product_name || p.generic_name || p.product_name_en || '').trim() || 'Unnamed product';
  const brand = typeof p.brands === 'string' && p.brands.trim() ? p.brands.split(',')[0].trim() : null;
  return { barcode, name, brand, per100, servingG: servingG || null, servingLabel, unit, packageG: packageSize(p.product_quantity, p.quantity), fetchedAt: now };
}

/** Calories from macros (4/4/9) roughly match the stated calories. Fibre and alcohol make it inexact, so it's lenient. */
export function consistent(m: Macros): boolean {
  const fromMacros = m.protein * 4 + m.carbs * 4 + m.fat * 9;
  return fromMacros <= m.kcal * 1.25 + 15 && fromMacros >= m.kcal * 0.6 - 15;
}

export type Check = {
  /** Shown to the user, e.g. "26 g protein would be 396 kcal on its own…". */
  message: string;
  /** A likely correction: the one macro that can't be right, worked out from the calories. */
  fix: { field: 'protein' | 'carbs' | 'fat'; per100: number } | null;
};

/**
 * Checks a product's numbers add up. Database entries are typed in by
 * volunteers, and a wrong macro (say 24 g protein per 100 ml instead of 6)
 * shows up as macros that need far more calories than the label states.
 */
export function checkProduct(p: Product, grams = p.servingG ?? 100): Check | null {
  const m = p.per100;
  if (consistent(m)) return null;
  const at = macrosFor(p, grams);
  const fromMacros = at.protein * 4 + at.carbs * 4 + at.fat * 9;
  const per: Record<'protein' | 'carbs' | 'fat', number> = { protein: 4, carbs: 4, fat: 9 };
  if (fromMacros > at.kcal) {
    // One macro alone needs more calories than the whole thing has: that's the wrong one.
    const culprit = (['protein', 'carbs', 'fat'] as const).find((k) => at[k] * per[k] > at.kcal * 1.05 + 10);
    if (culprit) {
      const others = (['protein', 'carbs', 'fat'] as const).filter((k) => k !== culprit).reduce((a, k) => a + m[k] * per[k], 0);
      const fixed = Math.max(0, (m.kcal - others) / per[culprit]);
      return {
        message: `These numbers don't add up: ${Math.round(at[culprit])} g ${culprit} would be ${Math.round(at[culprit] * per[culprit])} kcal on its own, but it has ${Math.round(at.kcal)} kcal. The database entry is probably wrong; check the label.`,
        fix: { field: culprit, per100: fixed },
      };
    }
    return { message: `These numbers don't add up: the macros come to about ${Math.round(fromMacros)} kcal but it lists ${Math.round(at.kcal)} kcal. Check them against the label.`, fix: null };
  }
  return { message: `These numbers look low: the macros only account for ${Math.round(fromMacros)} of ${Math.round(at.kcal)} kcal. Check them against the label.`, fix: null };
}

/** "400 g", "1 L", "16 oz", "14 fl oz" -> grams/ml. */
export function packageSize(productQuantity: unknown, quantity: unknown): number | null {
  const pq = num(productQuantity);
  if (pq && pq > 0) return pq;
  if (typeof quantity !== 'string') return null;
  const m = /(\d+(?:[.,]\d+)?)\s*(kg|g|mg|l|ml|cl|fl\.?\s*oz|oz|lb|lbs)\b/i.exec(quantity);
  if (!m) return null;
  const v = parseFloat(m[1].replace(',', '.'));
  const u = m[2].toLowerCase().replace(/\s|\./g, '');
  const f: Record<string, number> = { kg: 1000, g: 1, mg: 0.001, l: 1000, ml: 1, cl: 10, floz: 29.57, oz: 28.35, lb: 453.6, lbs: 453.6 };
  return f[u] ? v * f[u] : null;
}

export const toRef = (p: Product): ProductRef => ({ barcode: p.barcode, name: p.name, brand: p.brand, per100: p.per100, unit: p.unit, servingG: p.servingG, packageG: p.packageG ?? null });

export const macrosFor = (p: Pick<Product, 'per100'>, grams: number): Macros => ({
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
  const url = `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=code,product_name,product_name_en,generic_name,brands,nutriments,serving_size,serving_quantity,quantity,product_quantity`;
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
