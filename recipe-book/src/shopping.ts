// Shopping list: add recipe ingredients (scaled), merge duplicates, group by aisle.

import { parseIngredient } from './parse';
import { Aisle, Ingredient, newId, ShoppingItem } from './types';
import { formatQty, unitLabel } from './units';

export const AISLES: Aisle[] = ['Produce', 'Meat & fish', 'Dairy & eggs', 'Bakery', 'Pantry', 'Spices & sauces', 'Frozen', 'Drinks', 'Other'];

const AISLE_WORDS: [Aisle, string[]][] = [
  ['Frozen', ['frozen', 'ice cream']],
  ['Spices & sauces', [
    'pepper flakes', 'black pepper', 'salt', 'paprika', 'cumin', 'cinnamon', 'nutmeg', 'turmeric', 'oregano', 'thyme', 'rosemary', 'bay leaf', 'cayenne',
    'chili powder', 'curry powder', 'garam masala', 'seasoning', 'spice', 'gochugaru', 'garlic powder', 'onion powder', 'ground ginger', 'coriander',
    'soy sauce', 'tamari', 'coconut aminos', 'fish sauce', 'oyster sauce', 'hoisin', 'worcestershire', 'sriracha', 'hot sauce', 'ketchup', 'mustard',
    'mayonnaise', 'mayo', 'bbq sauce', 'barbecue sauce', 'gochujang', 'miso', 'vinegar', 'vanilla', 'sesame seeds', 'pesto', 'harissa', 'curry paste', 'salsa', 'tahini',
  ]],
  ['Meat & fish', ['chicken', 'beef', 'steak', 'pork', 'bacon', 'sausage', 'ham', 'turkey', 'lamb', 'salmon', 'shrimp', 'prawn', 'tuna', 'cod', 'fish', 'mince']],
  ['Dairy & eggs', ['milk', 'cream', 'butter', 'ghee', 'cheese', 'cheddar', 'parmesan', 'mozzarella', 'feta', 'ricotta', 'yogurt', 'yoghurt', 'egg', 'buttermilk', 'half and half']],
  ['Bakery', ['bread', 'tortilla', 'bun', 'roll', 'bagel', 'pita', 'naan', 'croissant']],
  ['Drinks', ['wine', 'beer', 'juice', 'soda', 'sparkling', 'coffee', 'tea', 'sake']],
  ['Produce', [
    'garlic', 'ginger', 'onion', 'shallot', 'scallion', 'leek', 'pepper', 'jalape', 'chile', 'chili', 'tomato', 'carrot', 'celery', 'potato', 'broccoli',
    'cauliflower', 'spinach', 'kale', 'lettuce', 'romaine', 'cabbage', 'mushroom', 'zucchini', 'courgette', 'eggplant', 'cucumber', 'corn', 'peas', 'beans',
    'avocado', 'lemon', 'lime', 'orange', 'apple', 'banana', 'berries', 'berry', 'basil', 'parsley', 'cilantro', 'mint', 'dill', 'chives', 'herb', 'kimchi', 'fruit', 'squash',
  ]],
  ['Pantry', [
    'oil', 'flour', 'sugar', 'honey', 'syrup', 'agave', 'molasses', 'rice', 'pasta', 'noodle', 'spaghetti', 'quinoa', 'lentil', 'chickpea', 'oats', 'cornstarch', 'baking',
    'yeast', 'cocoa', 'chocolate', 'breadcrumb', 'panko', 'broth', 'stock', 'coconut milk', 'canned', 'tomato paste', 'tomato sauce', 'peanut butter', 'nuts', 'almond',
    'walnut', 'cashew', 'peanut', 'raisin', 'mirin', 'protein powder', 'chicken broth', 'chicken stock', 'beef broth', 'beef stock', 'bone broth', 'vegetable broth', 'fish stock',
  ]],
];

/** Which aisle an ingredient is usually in. */
export function aisleFor(name: string): Aisle {
  const n = name.toLowerCase();
  // Longest keyword wins, so "coconut milk" (Pantry) beats "milk" (Dairy).
  let best: { aisle: Aisle; len: number } | null = null;
  for (const [aisle, words] of AISLE_WORDS) {
    for (const w of words) if (n.includes(w) && (!best || w.length > best.len)) best = { aisle, len: w.length };
  }
  return best?.aisle ?? 'Other';
}

/** Key used to merge the same thing from different recipes ("garlic" + "Garlic cloves"). */
const mergeKey = (name: string, unit: string | null) =>
  `${name.toLowerCase().split(/\s+or\s+/)[0].replace(/[^a-z ]/g, '').replace(/\b(fresh|large|small|medium|chopped|minced|diced|sliced)\b/g, '').replace(/\s+/g, ' ').trim().replace(/(es|s)$/, '')}|${unit ?? ''}`;

/**
 * Adds ingredients (scaled by `scale`) to the list. The same ingredient in
 * the same unit is merged by adding the amounts. Optional ingredients are
 * skipped unless `includeOptional`.
 */
export function addIngredients(
  list: ShoppingItem[],
  ingredients: Ingredient[],
  { scale = 1, source, includeOptional = false, now = Date.now() }: { scale?: number; source?: string; includeOptional?: boolean; now?: number } = {},
): ShoppingItem[] {
  const next = list.map((i) => ({ ...i }));
  for (const ing of ingredients) {
    if (ing.optional && !includeOptional) continue;
    const qty = ing.qty ? { min: ing.qty.min * scale, max: ing.qty.max * scale } : null;
    const key = mergeKey(ing.name, ing.unit);
    const existing = next.find((i) => !i.checked && mergeKey(i.name, i.unit) === key);
    if (existing) {
      if (existing.qty && qty) existing.qty = { min: existing.qty.min + qty.min, max: existing.qty.max + qty.max };
      else existing.qty = existing.qty ?? qty;
      if (source && !existing.sources.includes(source)) existing.sources.push(source);
      continue;
    }
    next.push({
      id: newId(),
      name: ing.name,
      qty,
      unit: ing.unit,
      note: null,
      checked: false,
      aisle: aisleFor(ing.name),
      sources: source ? [source] : [],
      createdAt: now,
    });
  }
  return next;
}

/** Adds a typed line like "2 lemons" to the list. */
export function addLine(list: ShoppingItem[], line: string): ShoppingItem[] {
  const ing = parseIngredient(line);
  return ing ? addIngredients(list, [{ ...ing, optional: false }]) : list;
}

export const formatItem = (i: ShoppingItem) => [formatQty(i.qty), unitLabel(i.unit, i.qty?.max ?? 1), i.name].filter(Boolean).join(' ');

/** Unchecked items grouped by aisle (in store order), then checked ones. */
export function groupByAisle(list: ShoppingItem[]): { aisle: Aisle; items: ShoppingItem[] }[] {
  return AISLES.map((aisle) => ({
    aisle,
    items: list.filter((i) => i.aisle === aisle && !i.checked).sort((a, b) => a.name.localeCompare(b.name)),
  })).filter((g) => g.items.length);
}

export function shareText(list: ShoppingItem[]): string {
  const groups = groupByAisle(list);
  if (!groups.length) return 'Shopping list is empty.';
  return ['🛒 Shopping list', ...groups.flatMap((g) => ['', g.aisle.toUpperCase(), ...g.items.map((i) => `☐ ${formatItem(i)}`)])].join('\n');
}
