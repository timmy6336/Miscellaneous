import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { convertAmount, findTimers, formatClock } from '../src/cooking';
import { averageOfLogged, dayTotals, goalsFromSplit, ingredientEntry, mealForTime, quickEntry, recipeEntry, streak, weekSummary } from '../src/log';
import { parseIngredientList, parseRecipe } from '../src/parse';
import { applyParsed, duplicateRecipe, emptyRecipe, FAVORITES, pickRecipe, recipeToText, sortRecipes } from '../src/recipes';
import { addIngredients, addLine, aisleFor, groupByAisle, shareText } from '../src/shopping';
import { formatQty } from '../src/units';

const gochujang = applyParsed(emptyRecipe(), parseRecipe(readFileSync(new URL('./fixtures/gochujang.txt', import.meta.url), 'utf8')));

test('timers are found in step text', () => {
  assert.deepEqual(findTimers('Bake for 25–30 minutes until golden.').map((t) => [t.label, t.seconds, t.minSeconds]), [['25–30 minutes', 1800, 1500]]);
  assert.equal(findTimers('Marinate for at least 1 hour.')[0].seconds, 3600);
  assert.equal(findTimers('Simmer 1 and a half hours')[0].seconds, 5400);
  assert.equal(findTimers('Rest five minutes, then sear 30 sec per side').length, 2);
  assert.deepEqual(findTimers('Preheat the oven to 400°F. Whisk everything.'), []);
  assert.equal(formatClock(65), '1:05');
  assert.equal(formatClock(3725), '1:02:05');
});

test('unit conversion', () => {
  const cup = convertAmount({ min: 1, max: 1 }, 'cup', 'metric');
  assert.deepEqual(cup, { qty: { min: 235, max: 235 }, unit: 'ml' });
  assert.deepEqual(convertAmount({ min: 1, max: 1 }, 'lb', 'metric'), { qty: { min: 455, max: 455 }, unit: 'g' });
  assert.deepEqual(convertAmount({ min: 2, max: 2 }, 'tbsp', 'metric'), { qty: { min: 2, max: 2 }, unit: 'tbsp' });
  assert.deepEqual(convertAmount({ min: 250, max: 250 }, 'ml', 'us'), { qty: { min: 1, max: 1 }, unit: 'cup' });
  assert.deepEqual(convertAmount({ min: 200, max: 200 }, 'g', 'us'), { qty: { min: 7, max: 7 }, unit: 'oz' });
  assert.deepEqual(convertAmount({ min: 3, max: 3 }, 'clove', 'metric'), { qty: { min: 3, max: 3 }, unit: 'clove' });
});

test('food log totals and week', () => {
  const r = { ...gochujang, servings: 4 };
  const e = recipeEntry(r, 2, 'dinner', '2026-11-30');
  assert.equal(e.recipeId, r.id);
  assert.ok(e.macros.kcal > 50);
  const q = quickEntry('Coffee', { kcal: 80, protein: 4, carbs: 8, fat: 3 }, 'breakfast', '2026-11-30');
  const banana = ingredientEntry('1 banana', 'snack', '2026-11-29');
  assert.ok(banana && banana.macros.kcal > 80 && banana.macros.kcal < 130, String(banana?.macros.kcal));
  assert.equal(ingredientEntry('3 zorblax', 'snack', '2026-11-29'), null);
  const log = [e, q, banana!];
  assert.equal(Math.round(dayTotals(log, '2026-11-30').kcal), Math.round(e.macros.kcal + 80));
  const week = weekSummary(log, '2026-11-30');
  assert.equal(week.length, 7);
  assert.equal(week[6].date, '2026-11-30');
  assert.equal(week[5].entries, 1);
  assert.equal(averageOfLogged(week)!.kcal, (e.macros.kcal + 80 + banana!.macros.kcal) / 2);
  assert.equal(streak(log, '2026-11-30'), 2);
  assert.equal(streak(log, '2026-12-01'), 2);
  assert.equal(streak(log, '2026-12-02'), 0);
  assert.equal(mealForTime(new Date(2026, 0, 1, 8)), 'breakfast');
  assert.equal(mealForTime(new Date(2026, 0, 1, 19)), 'dinner');
  assert.deepEqual(goalsFromSplit(2000, { protein: 25, carbs: 45, fat: 30 }), { kcal: 2000, protein: 125, carbs: 225, fat: 67 });
});

test('shopping list merges and groups by aisle', () => {
  assert.equal(aisleFor('garlic'), 'Produce');
  assert.equal(aisleFor('coconut milk'), 'Pantry');
  assert.equal(aisleFor('whole milk'), 'Dairy & eggs');
  assert.equal(aisleFor('soy sauce or tamari'), 'Spices & sauces');
  assert.equal(aisleFor('chicken thighs'), 'Meat & fish');
  assert.equal(aisleFor('chicken broth'), 'Pantry');
  assert.equal(aisleFor('red pepper flakes'), 'Spices & sauces');

  let list = addIngredients([], parseIngredientList('2 garlic cloves\n1 cup milk\n1 tbsp sesame oil (optional)'), { scale: 2, source: 'A' });
  assert.equal(list.length, 2); // optional skipped
  list = addIngredients(list, parseIngredientList('3 cloves garlic, minced\n½ cup milk'), { source: 'B' });
  const garlic = list.find((i) => i.name.includes('garlic'))!;
  assert.equal(formatQty(garlic.qty), '7');
  assert.deepEqual(garlic.sources, ['A', 'B']);
  assert.equal(formatQty(list.find((i) => i.name === 'milk')!.qty), '2½');
  list = addLine(list, '2 lemons');
  assert.deepEqual(groupByAisle(list).map((g) => g.aisle), ['Produce', 'Dairy & eggs']);
  assert.match(shareText(list), /PRODUCE\n☐ 7 cloves garlic/);
  // Checked items aren't merged into.
  list = list.map((i) => (i.name === 'milk' ? { ...i, checked: true } : i));
  list = addLine(list, '1 cup milk');
  assert.equal(list.filter((i) => i.name === 'milk').length, 2);
});

test('recipe text round-trips through the parser', () => {
  const r = { ...gochujang, prepMinutes: 10, cookMinutes: 25 };
  const back = parseRecipe(recipeToText(r));
  assert.equal(back.name, r.name);
  assert.equal(back.servings, r.servings);
  assert.equal(back.prepMinutes, 10);
  assert.equal(back.cookMinutes, 25);
  assert.deepEqual(back.ingredients.map((i) => [i.name, i.unit, i.optional, i.qty]), r.ingredients.map((i) => [i.name, i.unit, i.optional, i.qty]));
  assert.deepEqual(back.steps.map((s) => s.text), r.steps.map((s) => s.text));
});

test('duplicate, favourites, rating sort and random pick', () => {
  const a = { ...emptyRecipe(), name: 'A', favorite: true, rating: 3 };
  const b = { ...emptyRecipe(), name: 'B', rating: 5, made: ['2026-11-01'] };
  const copy = duplicateRecipe(b);
  assert.notEqual(copy.id, b.id);
  assert.equal(copy.name, 'B (copy)');
  assert.deepEqual(copy.made, []);
  assert.deepEqual(sortRecipes([a, b], 'rating', '').map((r) => r.name), ['B', 'A']);
  assert.deepEqual(sortRecipes([a, b], 'name', '', FAVORITES).map((r) => r.name), ['A']);
  assert.equal(pickRecipe([a, b], '2026-11-30', () => 0)!.name, 'A');
  assert.equal(pickRecipe([a, b], '2026-11-30', () => 0.999)!.name, 'B');
  assert.equal(pickRecipe([], '2026-11-30'), null);
});

test('backup round-trips and merges', async () => {
  const { makeBackup, readBackup, mergeBackup, DEFAULT_SETTINGS } = await import('../src/storage');
  const data = { recipes: [{ ...gochujang, photo: 'file:///x.jpg' }], categories: ['Marinade'], settings: DEFAULT_SETTINGS, log: [], shopping: [], profile: null, weights: [], foods: [], workouts: [] };
  const back = readBackup(makeBackup(data));
  assert.equal(back.recipes[0].name, gochujang.name);
  assert.equal(back.recipes[0].photo, undefined);
  assert.throws(() => readBackup('hello'), /isn't/);
  assert.throws(() => readBackup('{"a":1}'), /isn't a Recipe Book backup/);
  const merged = mergeBackup({ ...data, categories: ['Soup'] }, back);
  assert.equal(merged.recipes.length, 1);
  assert.equal(merged.recipes[0].photo, 'file:///x.jpg');
  assert.deepEqual(merged.categories, ['Soup', 'Marinade']);
});

test('links with Rep Log', async () => {
  const { parseLink, profileLink } = await import('../src/link');
  const l = parseLink('recipebook://workout?id=abc&date=2026-12-03&name=Upper%20A&kcal=312.4&min=45', 1);
  assert.deepEqual(l, { kind: 'workout', workout: { id: 'abc', date: '2026-12-03', name: 'Upper A', kcal: 312, minutes: 45, createdAt: 1 } });
  assert.equal(parseLink('recipebook://workout?id=abc&date=bad&kcal=300'), null);
  assert.equal(parseLink('recipebook://workout?id=abc&date=2026-12-03&kcal=-5'), null);
  assert.equal(parseLink('https://example.com'), null);
  assert.deepEqual(parseLink('recipebook://profile-request'), { kind: 'profile-request' });
  const url = profileLink({ sex: 'male', birthYear: 1996, heightCm: 180.34, weightKg: 85, activity: 'moderate', goal: 'cut', units: 'imperial', autoGoals: true }, 84.26);
  assert.equal(url, 'replog://profile?sex=male&birthYear=1996&heightCm=180.3&weightKg=84.3&units=imperial');
});
