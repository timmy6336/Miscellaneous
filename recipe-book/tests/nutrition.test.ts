/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { estimateCalories, estimateNutrition, findFood, formatCalories, formatGrams, macroSplit, missingMacros, recipeCalories, recipeNutrition } from '../src/nutrition';
import { parseIngredient, parseRecipe } from '../src/parse';

const kcal = (line: string) => {
  const e = estimateCalories(parseIngredient(line)!);
  return e && formatCalories(e);
};

test('common ingredients get sensible estimates', () => {
  assert.equal(kcal('1 cup all-purpose flour'), '455');
  assert.equal(kcal('1 stick butter'), '810');
  assert.equal(kcal('2 Tbsp honey'), '130');
  assert.equal(kcal('1 Tbsp olive oil'), '120');
  assert.equal(kcal('2 large eggs'), '145');
  assert.equal(kcal('1 lb ground beef'), '1150');
  assert.equal(kcal('4 garlic cloves, minced'), '18');
  assert.equal(kcal('3–4 Tbsp gochujang paste'), '125–170');
});

test('the longest food name wins', () => {
  assert.equal(findFood('ground ginger')?.name, 'ground ginger');
  assert.equal(findFood('fresh ginger')?.name, 'fresh ginger');
  assert.equal(findFood('toasted sesame oil')?.name, 'toasted sesame oil');
  assert.equal(findFood('peanut butter')?.name, 'peanut butter');
  assert.equal(findFood('low-sodium soy sauce or coconut aminos')?.name, 'soy sauce'); // first option
  assert.equal(findFood('chicken broth')?.name, 'chicken broth');
  assert.equal(findFood('mystery spice blend'), null);
});

test('recipe totals skip optional and unknown items', () => {
  const r = parseRecipe(readFileSync(new URL('./fixtures/gochujang.txt', import.meta.url), 'utf8'));
  const c = recipeCalories(r.ingredients, 6);
  assert.equal(formatCalories(c.total), '420–485');
  assert.equal(formatCalories(c.perServing), '70–81');
  assert.equal(formatCalories(c.optional), '140–160');
  assert.deepEqual(c.unknown, []);
  assert.equal(c.counted, 8);

  const odd = recipeCalories([parseIngredient('2 cups mystery mix')!, parseIngredient('salt, to taste')!], 2);
  assert.deepEqual(odd.unknown, ['mystery mix']); // "to taste" isn't flagged
});

test('every food has macros', () => {
  assert.deepEqual(missingMacros(), []);
});

test('macro estimates', () => {
  const n = (line: string) => {
    const e = estimateNutrition(parseIngredient(line)!)!;
    return [formatGrams(e.protein), formatGrams(e.carbs), formatGrams(e.fat)];
  };
  assert.deepEqual(n('1 lb chicken breast'), ['102', '0', '12']);
  assert.deepEqual(n('1 cup cooked rice'), ['5.1', '53', '0.6']);
  assert.deepEqual(n('2 large eggs'), ['13', '0.7', '9.5']);
  assert.deepEqual(n('1 Tbsp olive oil'), ['0', '0', '13']);
  assert.deepEqual(n('2 Tbsp honey'), ['0.1', '34', '0']);
});

test('recipe macros for the gochujang example', () => {
  const r = parseRecipe(readFileSync(new URL('./fixtures/gochujang.txt', import.meta.url), 'utf8'));
  const n = recipeNutrition(r.ingredients, 6);
  assert.equal(formatCalories(n.total.kcal), '420–485');
  assert.equal(formatGrams(n.total.protein), '6.2–8.6');
  assert.equal(formatGrams(n.total.carbs), '69–80');
  assert.equal(formatGrams(n.total.fat), '15');
  assert.equal(formatGrams(n.perServing.carbs), '11–13');
  const split = macroSplit(n.total);
  assert.ok(Math.abs(split.protein + split.carbs + split.fat - 1) < 1e-9);
  assert.ok(split.carbs > 0.6 && split.carbs < 0.7); // honey + gochujang
  // 4/4/9 kcal per gram should land near the calorie estimate.
  const mid = (e: { min: number; max: number }) => (e.min + e.max) / 2;
  const fromMacros = 4 * mid(n.total.protein) + 4 * mid(n.total.carbs) + 9 * mid(n.total.fat);
  assert.ok(Math.abs(fromMacros - mid(n.total.kcal)) / mid(n.total.kcal) < 0.1);
});
