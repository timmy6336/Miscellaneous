/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { estimateCalories, findFood, formatCalories, recipeCalories } from '../src/nutrition';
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
