import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packageSize } from '../src/foodfacts';
import { recipeEntry } from '../src/log';
import { productGramsPerUnit, recipeNutrition, resolveNutrition } from '../src/nutrition';
import { parseIngredientList } from '../src/parse';
import { addBatch, currentBatch, emptyRecipe, makeBatch } from '../src/recipes';
import { ProductRef } from '../src/types';

const ref = (over: Partial<ProductRef>): ProductRef => ({ barcode: '1', name: 'X', brand: null, per100: { kcal: 100, protein: 10, carbs: 10, fat: 1 }, unit: 'g', servingG: null, packageG: null, ...over });

test('package sizes from labels', () => {
  assert.equal(packageSize(null, '400 g'), 400);
  assert.equal(packageSize(undefined, '1 L'), 1000);
  assert.equal(Math.round(packageSize(null, '16 oz')!), 454);
  assert.equal(Math.round(packageSize(null, '14 fl oz')!), 414);
  assert.equal(packageSize('425', '15 oz'), 425);
  assert.equal(packageSize(null, 'a jar'), null);
});

test('amount of a scanned product in an ingredient', () => {
  const [can, cup, grams, scoop, count, tbsp] = parseIngredientList('1 can coconut milk\n1 cup greek yogurt\n200 g chicken breast\n1 scoop protein powder\n2 tortillas\n2 tbsp milk');
  assert.equal(productGramsPerUnit(can, ref({ packageG: 400, servingG: 80 })), 400);
  assert.ok(Math.abs(productGramsPerUnit(cup, ref({}))! - 236.6 * 1.03) < 15); // yogurt density from the table
  assert.equal(productGramsPerUnit(cup, ref({ unit: 'ml' })), 236.6);
  assert.equal(productGramsPerUnit(grams, ref({})), 1);
  assert.equal(productGramsPerUnit(scoop, ref({ servingG: 31 })), 31);
  assert.equal(productGramsPerUnit(count, ref({ servingG: 45 })), 45);
  assert.ok(Math.abs(productGramsPerUnit(tbsp, ref({ unit: 'ml' }))! - 14.79) < 0.01);
  // Scanned product beats the table; batch product beats both; manual values still win over the recipe's product.
  const chicken = { ...grams, product: ref({ per100: { kcal: 120, protein: 25, carbs: 0, fat: 2 } }) };
  assert.equal(resolveNutrition(chicken)!.source, 'product');
  assert.equal(resolveNutrition(chicken)!.n.protein.min, 50);
  assert.equal(resolveNutrition(chicken, ref({ per100: { kcal: 165, protein: 31, carbs: 0, fat: 3.6 } }))!.n.protein.min, 62);
  assert.equal(resolveNutrition({ ...chicken, manual: { protein: 40 } })!.n.protein.min, 40);
  // Can't convert ("1 can" with no package size) -> falls back to the table.
  assert.equal(resolveNutrition({ ...can, product: ref({}) })!.source, 'auto');
});

test('batches record what you actually used', () => {
  let r = { ...emptyRecipe(), name: 'Overnight oats', servings: 2, ingredients: parseIngredientList('1 cup rolled oats\n1 cup greek yogurt\n1 scoop protein powder') };
  const estimate = recipeNutrition(r.ingredients, r.servings);
  const whey = ref({ name: 'Gold Standard', per100: { kcal: 387, protein: 77, carbs: 10, fat: 4 }, servingG: 31 });
  const b = makeBatch(r, { date: '2026-12-01', servings: 3, products: { [r.ingredients[2].id]: whey } });
  assert.equal(b.servings, 3);
  assert.ok(Math.abs(b.perServing.protein * 3 - b.total.protein) < 1e-9);
  const proteinFromWhey = (77 * 31) / 100;
  const n = recipeNutrition(r.ingredients, 3, b.products);
  assert.equal(n.scanned, 1);
  assert.ok(b.total.protein > proteinFromWhey);
  assert.notEqual(Math.round(b.total.kcal), Math.round((estimate.total.kcal.min + estimate.total.kcal.max) / 2));
  r = addBatch(r, b);
  assert.deepEqual(r.made, ['2026-12-01']);
  assert.equal(currentBatch(r, '2026-12-03')!.id, b.id);
  assert.equal(currentBatch(r, '2026-12-30'), null);
  const e = recipeEntry(r, 1, 'lunch', '2026-12-03', 0, currentBatch(r, '2026-12-03'));
  assert.equal(e.macros.protein, b.perServing.protein);
  assert.match(e.detail!, /12\/01 batch/);
});
