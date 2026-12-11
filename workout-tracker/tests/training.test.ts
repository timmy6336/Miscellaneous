import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { addDays } from '../src/dates';
import { BUNDLED } from '../src/exercises';
import { parseRoutines, toRoutine } from '../src/routineText';
import { e1rm, exerciseHistory, muscleRecovery, newRecords, recommend, restingKcal, schemeFor, suggest, workoutCalories } from '../src/training';
import { Profile, SetLog, Workout } from '../src/types';
import { lbToKg, roundLoad } from '../src/units';

const today = '2026-12-03';
const lib = new Map(BUNDLED.map((e) => [e.id, e]));
const ex = (id: string) => lib.get(id)!;
const sets = (weightLb: number | null, reps: number[]): SetLog[] => reps.map((r, i) => ({ id: String(i), weight: weightLb == null ? null : lbToKg(weightLb), reps: r, done: true }));
const lb = (kg: number | null) => (kg == null ? null : Math.round(kg / 0.45359237));
const workout = (date: string, exerciseId: string, s: SetLog[], extra: Partial<Workout> = {}): Workout => {
  const start = Date.parse(date + 'T18:00:00');
  return { id: date + exerciseId, routineId: null, name: 'W', date, startedAt: start, endedAt: start + 45 * 60000, exercises: [{ id: 'x', exerciseId, name: '', sets: s, repMin: 8, repMax: 12, restSec: 90, note: '', group: null }], notes: '', ...extra };
};

test('rep schemes follow the goal', () => {
  assert.deepEqual(schemeFor(null, ex('Goblet_Squat'), 'strength'), { sets: 4, repMin: 4, repMax: 6, restSec: 150 });
  assert.deepEqual(schemeFor(null, ex('Side_Lateral_Raise'), 'muscle'), { sets: 3, repMin: 10, repMax: 15, restSec: 68 });
  assert.equal(schemeFor({ sets: 5, repMin: 5, repMax: 5, restSec: null }, ex('Goblet_Squat'), 'muscle').repMax, 5);
});

test('double progression suggestions', () => {
  const s = { sets: 3, repMin: 8, repMax: 12, restSec: 90 };
  const goblet = ex('Goblet_Squat');
  const first = suggest([], goblet, s, 'imperial', today);
  assert.equal(first.kind, 'first');
  assert.match(first.advice, /about 14 times/);

  const h = (date: string, w: number, reps: number[]) => exerciseHistory([workout(date, 'Goblet_Squat', sets(w, reps))], 'Goblet_Squat');
  const up = suggest(h(addDays(today, -3), 40, [12, 12, 12]), goblet, s, 'imperial', today);
  assert.equal(up.kind, 'increase');
  assert.equal(lb(up.targets[0].weight), 45);
  assert.equal(up.targets[0].reps, 8);
  assert.match(up.last!, /3 sets × 12, 12, 12 @ 40 lb/);

  const more = suggest(h(addDays(today, -3), 40, [12, 10, 9]), goblet, s, 'imperial', today);
  assert.equal(more.kind, 'more-reps');
  assert.deepEqual(more.targets.map((t) => [lb(t.weight), t.reps]), [[40, 12], [40, 11], [40, 10]]);

  const stay = suggest(h(addDays(today, -3), 40, [8, 7, 6]), goblet, s, 'imperial', today);
  assert.equal(stay.kind, 'repeat');

  const twoBad = exerciseHistory([workout(addDays(today, -3), 'Goblet_Squat', sets(40, [7, 6, 6])), workout(addDays(today, -7), 'Goblet_Squat', sets(40, [7, 7, 6]))], 'Goblet_Squat');
  const deload = suggest(twoBad, goblet, s, 'imperial', today);
  assert.equal(deload.kind, 'deload');
  assert.equal(lb(deload.targets[0].weight), 35);

  const back = suggest(h(addDays(today, -30), 40, [12, 12, 12]), goblet, s, 'imperial', today);
  assert.equal(back.kind, 'comeback');
  assert.equal(lb(back.targets[0].weight), 35);

  // Metric dumbbells go up 2 kg.
  const kg = exerciseHistory([{ ...workout(addDays(today, -2), 'Goblet_Squat', [12, 12, 12].map((r, i) => ({ id: String(i), weight: 20, reps: r, done: true }))) }], 'Goblet_Squat');
  assert.equal(suggest(kg, goblet, s, 'metric', today).targets[0].weight, 22);

  // Bodyweight: add reps.
  const push = exerciseHistory([workout(addDays(today, -2), 'Pushups', sets(null, [15, 13, 12]))], 'Pushups');
  const bw = suggest(push, ex('Pushups'), s, 'imperial', today);
  assert.equal(bw.kind, 'bodyweight');
  assert.deepEqual(bw.targets.map((x) => x.reps), [16, 14, 13]);
});

test('rounding to real dumbbell sizes', () => {
  assert.equal(lb(roundLoad(lbToKg(42), 'dumbbell', 'imperial')), 40);
  assert.equal(roundLoad(21.3, 'barbell', 'metric'), 22.5);
});

test('muscle recovery and which routine to do', () => {
  const { routines } = parseRoutines(readFileSync(new URL('./fixtures/upper-lower.txt', import.meta.url), 'utf8'));
  const rs = routines.map((r) => toRoutine(r));
  const [ua, la, ub] = rs;
  const now = Date.parse(today + 'T08:00:00');
  // Upper A yesterday evening: upper body tired, legs fresh.
  const done: Workout = {
    id: 'w1', routineId: ua.id, name: 'Upper A', date: addDays(today, -1), startedAt: now - 14 * 3600e3, endedAt: now - 13 * 3600e3, notes: '',
    exercises: ua.exercises.map((e) => ({ id: e.id, exerciseId: e.exerciseId, name: e.name, sets: sets(30, [10, 10, 10]), repMin: 8, repMax: 12, restSec: 90, note: '', group: null })),
  };
  const rec = muscleRecovery([done], lib, now);
  assert.ok(rec.shoulders < 0.5 && rec.triceps < 0.6 && rec.biceps < 0.6, JSON.stringify(rec));
  assert.ok(rec.quadriceps > 0.95 && rec.hamstrings > 0.95);
  const r = recommend(rs, [done], lib, today, now);
  assert.equal(r.routine?.name, 'Lower A'); // fresh legs + next in order
  assert.ok(r.ranked.find((x) => x.routine.id === ub.id)!.readiness < 0.75);
  assert.match(r.headline, /Lower A/);
  // Trained today -> rest.
  const today1 = { ...done, id: 'w2', routineId: la.id, date: today, startedAt: now - 3600e3, endedAt: now - 1800e3 };
  assert.equal(recommend(rs, [done, today1], lib, today, now).rest, true);
  // Three days in a row on a 4-day plan -> rest.
  const streak = [1, 2, 3].map((d) => ({ ...done, id: 's' + d, date: addDays(today, -d), startedAt: now - d * 86400e3 - 3600e3, endedAt: now - d * 86400e3 }));
  assert.equal(recommend(rs, streak, lib, today, now + 5 * 86400e3 * 0).rest, true);
});

test('calories burned', () => {
  const p: Profile = { name: '', sex: 'male', birthYear: 1996, heightCm: 180, weightKg: 85, bodyFatPct: null, restingHr: null, goal: 'muscle', experience: 'intermediate', daysPerWeek: 4, units: 'imperial', healthNotes: '' };
  assert.equal(Math.round(restingKcal(p, today)!), 1830);
  assert.equal(Math.round(restingKcal({ ...p, bodyFatPct: 20 }, today)!), Math.round(370 + 21.6 * 68));
  const w = workout(today, 'Goblet_Squat', sets(40, Array(15).fill(10))); // 15 sets in 45 min = moderate
  const c = workoutCalories(w, p, today)!;
  assert.equal(c.kcal, Math.round(5 * (1830 / 1440) * 45));
  const hr = workoutCalories({ ...w, avgHr: 130 }, p, today)!;
  assert.equal(hr.method, 'heart rate');
  assert.ok(hr.kcal > 400 && hr.kcal < 650, String(hr.kcal));
  assert.ok(workoutCalories(w, null, today)!.kcal > 0);
});

test('personal records', () => {
  const a = workout(addDays(today, -7), 'Goblet_Squat', sets(40, [10, 10, 10]));
  const b = workout(today, 'Goblet_Squat', sets(45, [10, 9, 8]));
  const prs = newRecords(b, [a]);
  assert.equal(prs.length, 1);
  assert.ok(Math.abs(prs[0].value - e1rm(lbToKg(45), 10)) < 1e-9);
  assert.equal(newRecords(a, []).length, 0);
});

test('starting a routine pre-fills targets', async () => {
  const { startWorkout } = await import('../src/session');
  const { routines } = parseRoutines(readFileSync(new URL('./fixtures/upper-lower.txt', import.meta.url), 'utf8'));
  const ua = toRoutine(routines[0]);
  const history = [workout(addDays(today, -4), ua.exercises[0].exerciseId, sets(40, [10, 10, 10]))];
  const w = startWorkout(ua, lib, { workouts: history, goal: 'muscle', units: 'imperial', today });
  assert.equal(w.name, 'Upper A');
  assert.equal(w.exercises.length, 4);
  assert.equal(w.endedAt, null);
  const press = { ...w.exercises[0], sets: w.exercises[0].sets.filter((s) => !s.warmup) };
  assert.equal(press.sets.length, 3);
  assert.equal(lb(press.sets[0].weight), 45); // 10 reps = top of 6-10 for compounds -> heavier
  assert.equal(press.sets[0].reps, 6);
  assert.ok(w.exercises[0].sets[0].warmup); // ramp sets come first
  assert.match(press.advice!, /Last time: 3 sets × 10, 10, 10 @ 40 lb/);
  assert.equal(w.exercises[1].sets[0].weight, null); // never done -> blank weight
  assert.match(w.exercises[1].advice!, /First time/);
});

test('warm-up sets ramp up to the working weight', async () => {
  const { warmupSets } = await import('../src/training');
  const shown = (r: { weight: number; reps: number }[]) => r.map((x) => `${lb(x.weight)}x${x.reps}`).join(' ');
  // Heavy barbell squat: empty bar, then three ramp sets, all below 225 lb.
  assert.equal(shown(warmupSets(lbToKg(225), lib.get('Barbell_Squat'), 'imperial')), '45x10 100x5 145x3 190x2');
  // Moderate barbell lift: bar + two.
  assert.equal(shown(warmupSets(lbToKg(135), lib.get('Barbell_Bench_Press_-_Medium_Grip'), 'imperial')), '45x10 70x5 100x3');
  // Already warm from an earlier exercise: just the top ramp set.
  assert.equal(shown(warmupSets(lbToKg(135), lib.get('Barbell_Bench_Press_-_Medium_Grip'), 'imperial', { warm: true })), '100x3');
  // Close to the empty bar: nothing to ramp.
  assert.equal(warmupSets(lbToKg(55), lib.get('Barbell_Squat'), 'imperial').length, 0);
  // Dumbbells: one or two sets by weight; light ones get none.
  assert.equal(shown(warmupSets(lbToKg(30), lib.get('Dumbbell_Bench_Press'), 'imperial')), '20x8');
  assert.equal(shown(warmupSets(lbToKg(60), lib.get('Dumbbell_Bench_Press'), 'imperial')), '30x8 45x4');
  assert.equal(warmupSets(lbToKg(15), lib.get('Dumbbell_Bench_Press'), 'imperial').length, 0);
  // Isolation: one light set when cold, none once warm.
  assert.equal(shown(warmupSets(lbToKg(25), lib.get('Dumbbell_Bicep_Curl'), 'imperial')), '15x10');
  assert.equal(warmupSets(lbToKg(25), lib.get('Dumbbell_Bicep_Curl'), 'imperial', { warm: true }).length, 0);
  // Metric rounding, bodyweight and unknown weight.
  assert.ok(warmupSets(100, lib.get('Barbell_Squat'), 'metric').every((x) => x.weight % 2.5 === 0 && x.weight < 100));
  assert.equal(warmupSets(null, lib.get('Barbell_Squat'), 'imperial').length, 0);
  assert.equal(warmupSets(lbToKg(50), lib.get('Pushups'), 'imperial').length, 0);
});

test('starting a workout adds warm-up sets before the working sets', async () => {
  const { startWorkout } = await import('../src/session');
  const r = { id: 'r', name: 'Legs', notes: '', createdAt: 0, updatedAt: 0, exercises: ['Barbell_Squat', 'Romanian_Deadlift', 'Leg_Extensions'].map((id) => ({ id, exerciseId: id, name: id, sets: 3, repMin: 6, repMax: 10, restSec: 120, note: '', alternatives: [], group: null })) };
  const history = [
    workout(addDays(today, -5), 'Barbell_Squat', sets(225, [8, 8, 8])),
    workout(addDays(today, -5), 'Romanian_Deadlift', sets(185, [8, 8, 8])),
    workout(addDays(today, -5), 'Leg_Extensions', sets(100, [10, 10, 10])),
  ];
  const w = startWorkout(r, lib, { workouts: history, goal: 'muscle', units: 'imperial', today });
  const [squat, rdl, ext] = w.exercises;
  const warm = squat.sets.filter((s) => s.warmup);
  assert.ok(warm.length >= 3, `${warm.length}`);
  assert.deepEqual(squat.sets.map((s) => !!s.warmup), [...warm.map(() => true), false, false, false]);
  assert.ok(warm.every((s) => s.weight! < squat.sets[warm.length].weight!));
  assert.match(squat.advice!, /Warm up with the \d light W sets first/);
  // Hamstrings/glutes already warm from squats: fewer ramp sets; leg extensions none.
  assert.ok(rdl.sets.filter((s) => s.warmup).length < warm.length);
  assert.equal(ext.sets.filter((s) => s.warmup).length, 0);
  // Turned off.
  const off = startWorkout(r, lib, { workouts: history, goal: 'muscle', units: 'imperial', today, warmups: false });
  assert.ok(off.exercises.every((e) => e.sets.every((s) => !s.warmup)));
});
