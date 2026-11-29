/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarMarks, emptyRecipe, lastMade, markMade, nextPlanned, plan, sortRecipes, unmarkMade, unplan } from '../src/recipes';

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
