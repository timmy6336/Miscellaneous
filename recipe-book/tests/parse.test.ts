/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseIngredient, parseIngredientList, parseRecipe, parseSteps } from '../src/parse';
import { formatNumber, formatQty, matchQty, parseNumber } from '../src/units';

const example = readFileSync(new URL('./fixtures/gochujang.txt', import.meta.url), 'utf8');
const ing = (s: string) => {
  const i = parseIngredient(s)!;
  return { qty: i.qty && formatQty(i.qty), unit: i.unit, name: i.name, note: i.note, optional: i.optional };
};

test('the gochujang example becomes a full recipe', () => {
  const r = parseRecipe(example);
  assert.equal(r.name, 'Gochujang (Korean Chili Paste) Marinade');
  assert.equal(r.description, 'This is a bold, savory-spicy marinade with sweet and umami notes. It’s very different from the previous ones you’ve used.');
  assert.equal(r.yieldNote, 'For 2.5–3 lbs / 1.1–1.4 kg chicken breasts or thighs');
  assert.equal(r.ingredients.length, 11);
  assert.equal(r.steps.length, 7);
  assert.equal(r.notes, '');
  assert.deepEqual(
    r.ingredients.map((i) => [formatQty(i.qty), i.unit, i.name, i.note, i.optional]),
    [
      ['3–4', 'tbsp', 'gochujang paste', null, false],
      ['2–3', 'tbsp', 'low-sodium soy sauce or coconut aminos', null, false],
      ['2', 'tbsp', 'honey or maple syrup', 'adjust to taste', false],
      ['1–2', 'tbsp', 'rice vinegar or apple cider vinegar', null, false],
      ['1', 'tbsp', 'sesame oil', null, false],
      ['4', 'clove', 'garlic', 'minced', false],
      ['1–2', 'tbsp', 'fresh ginger', 'grated; or 1–1½ tsp ground', false],
      ['1', 'tbsp', 'olive oil or avocado oil', 'helps with cooking', true],
      ['½–1', 'tsp', 'black pepper', null, false],
      ['1–2', 'tsp', 'toasted sesame seeds', null, true],
      ['½–1', 'tsp', 'gochugaru or a pinch of cayenne', 'heat boost; Korean chili flakes', true],
    ],
  );
  assert.match(r.steps[0].text, /^Whisk all ingredients together/);
  assert.equal(r.steps[5].text, 'You can also air-fry or grill it.');
  assert.match(r.steps[6].text, /^Optional: Simmer the reserved marinade/);
});

test('numbers, fractions and ranges', () => {
  assert.equal(parseNumber('1½'), 1.5);
  assert.equal(parseNumber('1 1/2'), 1.5);
  assert.equal(parseNumber('3/4'), 0.75);
  assert.equal(parseNumber('⅓'), 1 / 3);
  assert.deepEqual(matchQty('1–1½ tsp')?.qty, { min: 1, max: 1.5 });
  assert.deepEqual(matchQty('2 to 3 cups')?.qty, { min: 2, max: 3 });
  assert.equal(formatNumber(1.5), '1½');
  assert.equal(formatNumber(0.333), '⅓');
  assert.equal(formatNumber(2.4), '2.4');
  assert.equal(formatQty({ min: 0.5, max: 1 }, 2), '1–2');
});

test('single ingredient lines', () => {
  assert.deepEqual(ing('2 cups all-purpose flour'), { qty: '2', unit: 'cup', name: 'all-purpose flour', note: null, optional: false });
  assert.deepEqual(ing('1/2 onion, diced'), { qty: '½', unit: null, name: 'onion', note: 'diced', optional: false });
  assert.deepEqual(ing('200g spaghetti'), { qty: '200', unit: 'g', name: 'spaghetti', note: null, optional: false });
  assert.deepEqual(ing('1 (14 oz) can coconut milk'), { qty: '1', unit: null, name: 'can coconut milk', note: '14 oz', optional: false });
  assert.deepEqual(ing('a pinch of salt'), { qty: '1', unit: 'pinch', name: 'salt', note: null, optional: false });
  assert.deepEqual(ing('salt and pepper, to taste'), { qty: null, unit: null, name: 'salt and pepper', note: 'to taste', optional: false });
  assert.deepEqual(ing('- 3 large eggs'), { qty: '3', unit: null, name: 'large eggs', note: null, optional: false });
  assert.deepEqual(ing('2 T butter'), { qty: '2', unit: 'tbsp', name: 'butter', note: null, optional: false });
  assert.deepEqual(ing('1 t vanilla'), { qty: '1', unit: 'tsp', name: 'vanilla', note: null, optional: false });
  assert.deepEqual(ing('fresh cilantro (optional)'), { qty: null, unit: null, name: 'fresh cilantro', note: null, optional: true });
  assert.deepEqual(ing('2 scoops vanilla protein powder'), { qty: '2', unit: 'scoop', name: 'vanilla protein powder', note: null, optional: false });
  assert.equal(ing('2 garlic cloves').unit, 'clove');
  assert.equal(ing('2 garlic cloves').name, 'garlic');
});

test('pasted ingredient lists with sub-headings', () => {
  const list = parseIngredientList('For the sauce:\n2 Tbsp soy sauce\n\n1 tsp honey\nFor the bowl:\n1 cup cooked rice');
  assert.deepEqual(list.map((i) => [i.group, i.name]), [
    ['For the sauce', 'soy sauce'],
    ['For the sauce', 'honey'],
    ['For the bowl', 'cooked rice'],
  ]);
});

test('pasted steps lose their numbering', () => {
  assert.deepEqual(parseSteps('1. Mix it.\n2) Bake it.\n- Eat it.\nStep 4: Smile.').map((s) => s.text), ['Mix it.', 'Bake it.', 'Eat it.', 'Smile.']);
  assert.deepEqual(parseSteps('1. Mix it. 2. Bake it. 3. Eat it.').map((s) => s.text), ['Mix it.', 'Bake it.', 'Eat it.']);
});

test('other recipe layouts', () => {
  const r = parseRecipe(`# Simple Pancakes
Serves 4
Prep time: 10 minutes

## Ingredients
- 1 1/2 cups flour
- 2 tbsp sugar
- 1 1/4 cups milk
- 1 egg

## Directions
1. Whisk the dry ingredients.
2. Add milk and egg; stir.
Note: don't overmix.
3. Cook on a hot griddle.

Notes:
Freezes well.`);
  assert.equal(r.name, 'Simple Pancakes');
  assert.equal(r.servings, 4);
  assert.deepEqual(r.ingredients.map((i) => i.name), ['flour', 'sugar', 'milk', 'egg']);
  assert.deepEqual(r.steps.map((s) => s.text), ['Whisk the dry ingredients.', 'Add milk and egg; stir.', 'Cook on a hot griddle.']);
  assert.equal(r.notes, "Freezes well.\ndon't overmix.");
  assert.equal(r.prepMinutes, 10);

  // No headings: amounts are ingredients, the rest are steps.
  const bare = parseRecipe('Toast\n2 slices bread\n1 Tbsp butter\nToast the bread.\nSpread the butter.');
  assert.equal(bare.name, 'Toast');
  assert.equal(bare.ingredients.length, 2);
  assert.equal(bare.steps.length, 2);
});
