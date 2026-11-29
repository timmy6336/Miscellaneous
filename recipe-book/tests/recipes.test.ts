/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addCategory, calendarMarks, categoryCounts, DEFAULT_CATEGORIES, emptyRecipe, lastMade, markMade, nextPlanned, plan, removeCategory, sortRecipes, suggestCategories, unmarkMade, unplan } from '../src/recipes';

test('made-it log and planning', () => {
  let r = { ...emptyRecipe(), name: 'Tacos' };
  r = plan(r, '2026-12-05');
  r = plan(r, '2026-12-01');
  assert.deepEqual(r.planned, ['2026-12-01', '2026-12-05']);
  assert.equal(nextPlanned(r, '2026-11-29'), '2026-12-01');
  r = markMade(r, '2026-12-01'); // made a planned day -> no longer planned
  r = markMade(r, '2026-11-20');
  r = markMade(r, '2026-12-01'); // no duplicates
  assert.deepEqual(r.made, ['2026-12-01', '2026-11-20']);
  assert.deepEqual(r.planned, ['2026-12-05']);
  assert.equal(lastMade(r), '2026-12-01');
  r = unmarkMade(unplan(r, '2026-12-05'), '2026-12-01');
  assert.deepEqual([r.made, r.planned], [['2026-11-20'], []]);
});

test('calendar dots and sorting', () => {
  const a = markMade(plan({ ...emptyRecipe(), name: 'B soup' }, '2026-12-02'), '2026-11-28');
  const b = markMade({ ...emptyRecipe(), name: 'A salad', updatedAt: 0 }, '2026-11-28');
  assert.deepEqual(calendarMarks([a, b]), { '2026-11-28': { made: 2, planned: 0 }, '2026-12-02': { made: 0, planned: 1 } });
  assert.deepEqual(sortRecipes([a, b], 'name', '').map((r) => r.name), ['A salad', 'B soup']);
  assert.deepEqual(sortRecipes([a, b], 'recent', 'soup').map((r) => r.name), ['B soup']);
});

test('categories: suggest, add, remove, filter', () => {
  assert.deepEqual(suggestCategories('Gochujang (Korean Chili Paste) Marinade', DEFAULT_CATEGORIES), ['Marinade']);
  assert.deepEqual(suggestCategories('Simple Pancakes', DEFAULT_CATEGORIES), ['Breakfast']);
  assert.deepEqual(suggestCategories('Beef Stew', DEFAULT_CATEGORIES), ['Soup']);
  assert.deepEqual(suggestCategories('Banana Bread', DEFAULT_CATEGORIES), ['Baking']);
  assert.deepEqual(suggestCategories('Chili Lime Chicken', DEFAULT_CATEGORIES), []);
  assert.deepEqual(suggestCategories('Meal Prep Bowls', [...DEFAULT_CATEGORIES, 'Meal prep']), ['Meal prep']); // custom names match too

  assert.deepEqual(addCategory(['Dinner'], '  meal   prep '), ['Dinner', 'Meal prep']);
  assert.deepEqual(addCategory(['Dinner'], 'DINNER'), ['Dinner']);
  assert.deepEqual(addCategory(['Dinner'], '   '), ['Dinner']);

  const soup = { ...emptyRecipe(), name: 'Tomato soup', categories: ['Soup', 'Lunch'] };
  const toast = { ...emptyRecipe(), name: 'Toast', categories: ['Breakfast'] };
  assert.deepEqual(categoryCounts([soup, toast]), { Soup: 1, Lunch: 1, Breakfast: 1 });
  assert.deepEqual(sortRecipes([soup, toast], 'name', '', 'Soup').map((r) => r.name), ['Tomato soup']);
  assert.deepEqual(sortRecipes([soup, toast], 'name', 'breakf').map((r) => r.name), ['Toast']); // search matches categories

  const out = removeCategory(['Soup', 'Lunch', 'Breakfast'], [soup, toast], 'Soup');
  assert.deepEqual(out.list, ['Lunch', 'Breakfast']);
  assert.deepEqual(out.recipes.map((r) => r.categories), [['Lunch'], ['Breakfast']]);
});
