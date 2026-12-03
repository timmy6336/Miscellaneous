import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays } from '../src/dates';
import { DEFAULT_LOCATIONS, isAvailable, Location, missingFor, substitutes, weightLimit } from '../src/equipment';
import { BUNDLED } from '../src/exercises';
import { generateWorkout, toRoutine } from '../src/generator';
import { exerciseLog, startWorkout } from '../src/session';
import { Workout } from '../src/types';
import { lbToKg } from '../src/units';

const lib = new Map(BUNDLED.map((e) => [e.id, e]));
const ex = (id: string) => lib.get(id)!;
const home: Location = DEFAULT_LOCATIONS[0];
const gym: Location = DEFAULT_LOCATIONS[1];
const bodyweight: Location = { id: 'bw', name: 'Hotel', equipment: [], maxDumbbellKg: null, maxKettlebellKg: null };
const today = '2026-12-03';
const now = Date.parse(today + 'T09:00:00');
const ctx = (workouts: Workout[] = []) => ({ library: BUNDLED, byId: lib, workouts, routines: [], today, now });

test('equipment requirements', () => {
  assert.ok(isAvailable(ex('Dumbbell_Bench_Press'), home));
  assert.deepEqual(missingFor(ex('Dumbbell_Bench_Press'), { ...home, equipment: ['dumbbells'] }), ['bench']);
  assert.ok(isAvailable(ex('Goblet_Squat'), home)); // listed as kettlebell, fine with a dumbbell
  assert.ok(!isAvailable(ex('Barbell_Squat'), home));
  assert.ok(!isAvailable(ex('Pullups'), home));
  assert.ok(isAvailable(ex('Pullups'), gym));
  assert.ok(!isAvailable(ex('Leg_Press'), home));
  assert.ok(isAvailable(ex('Pushups'), bodyweight));
  assert.ok(!isAvailable(ex('Atlas_Stones'), gym)); // unknown equipment never suggested
  assert.ok(isAvailable(ex('Dumbbell_Bench_Press'), null)); // no location = no limits
  assert.equal(Math.round(weightLimit(ex('Hammer_Curls'), home)! / 0.45359237), 50);
  assert.equal(weightLimit(ex('Pushups'), home), null);
  const subs = substitutes(ex('Barbell_Squat'), BUNDLED, home);
  assert.ok(subs.length && subs.every((s) => isAvailable(s, home) && s.primary.includes('quadriceps')), subs.map((s) => s.name).join());
});

test('generated workouts only use what you have', () => {
  for (const loc of [home, bodyweight, gym])
    for (const focus of ['auto', 'upper', 'lower', 'push', 'pull', 'arms', 'core', 'full'] as const) {
      const g = generateWorkout({ count: 5, focus, location: loc, goal: 'muscle', experience: 'intermediate', seed: 3 }, ctx());
      assert.ok(g.exercises.length >= (loc === bodyweight ? 1 : 3), `${loc.name} ${focus}: ${g.exercises.length}`);
      if (g.exercises.length < 5) assert.match(g.note ?? '', /Only found/);
      for (const x of g.exercises) assert.ok(isAvailable(x.exercise, loc), `${x.exercise.name} @ ${loc.name}`);
      assert.equal(new Set(g.exercises.map((x) => x.exercise.id)).size, g.exercises.length);
    }
});

test('count, compounds first, push/pull balance, seeds', () => {
  const g = generateWorkout({ count: 6, focus: 'upper', location: home, goal: 'muscle', experience: 'intermediate', seed: 1 }, ctx());
  assert.equal(g.exercises.length, 6);
  const mech = g.exercises.map((x) => x.exercise.mechanic);
  assert.ok(mech.lastIndexOf('compound') < mech.indexOf('isolation') || mech.indexOf('isolation') < 0);
  assert.ok(g.exercises.some((x) => x.exercise.force === 'push' && x.exercise.primary.some((m) => m === 'chest' || m === 'shoulders')));
  assert.ok(g.exercises.some((x) => x.exercise.force === 'pull' && x.exercise.primary.some((m) => m === 'lats' || m === 'middle back')));
  assert.ok(g.minutes > 20 && g.minutes < 90);
  const other = generateWorkout({ count: 6, focus: 'upper', location: home, goal: 'muscle', experience: 'intermediate', seed: 99 }, ctx());
  assert.notDeepEqual(other.exercises.map((x) => x.exercise.id), g.exercises.map((x) => x.exercise.id));
  const r = toRoutine(g);
  assert.equal(r.exercises.length, 6);
  assert.equal(r.exercises[0].repMin, null);
});

test('recovering muscles are left out', () => {
  // A hard leg session last night.
  const legs: Workout = {
    id: 'l', routineId: null, name: 'Legs', date: addDays(today, -1), startedAt: now - 15 * 3600e3, endedAt: now - 14 * 3600e3, notes: '',
    exercises: ['Goblet_Squat', 'Romanian_Deadlift', 'Dumbbell_Lunges', 'Barbell_Hip_Thrust'].map((id, i) => ({
      id: String(i), exerciseId: id, name: id, repMin: 8, repMax: 12, restSec: 90, note: '', group: null,
      sets: [1, 2, 3, 4].map((n) => ({ id: String(n), weight: 20, reps: 10, done: true })),
    })),
  };
  const g = generateWorkout({ count: 5, focus: 'auto', location: home, goal: 'muscle', experience: 'intermediate', seed: 1 }, ctx([legs]));
  assert.ok(g.resting.includes('quadriceps') && g.resting.includes('glutes'));
  for (const x of g.exercises) assert.ok(!x.exercise.primary.some((m) => ['quadriceps', 'glutes', 'hamstrings'].includes(m)), x.exercise.name);
  const lower = generateWorkout({ count: 5, focus: 'lower', location: home, goal: 'muscle', experience: 'intermediate', seed: 1 }, ctx([legs]));
  assert.match(lower.note ?? '', /still recovering/);
});

test('suggestions stop at your heaviest dumbbell', () => {
  const curls: Workout = {
    id: 'c', routineId: null, name: 'Arms', date: addDays(today, -3), startedAt: now - 72 * 3600e3, endedAt: now - 71 * 3600e3, notes: '',
    exercises: [{ id: '1', exerciseId: 'Dumbbell_Floor_Press', name: 'Floor press', repMin: 6, repMax: 10, restSec: 90, note: '', group: null, sets: [1, 2, 3].map((n) => ({ id: String(n), weight: lbToKg(50), reps: 10, done: true })) }],
  };
  const c = { workouts: [curls], goal: 'muscle' as const, units: 'imperial' as const, today };
  const free = exerciseLog(null, ex('Dumbbell_Floor_Press'), c);
  assert.equal(Math.round(free.sets[0].weight! / 0.45359237), 55);
  const capped = exerciseLog(null, ex('Dumbbell_Floor_Press'), { ...c, location: home });
  assert.equal(Math.round(capped.sets[0].weight! / 0.45359237), 50);
  assert.equal(capped.sets[0].reps, 10);
  assert.match(capped.advice!, /outgrown your heaviest dumbbells \(50 lb\)/);
  const w = startWorkout(null, lib, { ...c, location: home });
  assert.equal(w.exercises.length, 0);
});

test('hanging and odd "other" exercises need real equipment', () => {
  assert.ok(!isAvailable(ex('London_Bridges'), home));
  assert.ok(isAvailable(ex('Butt_Lift_Bridge'), bodyweight));
});
