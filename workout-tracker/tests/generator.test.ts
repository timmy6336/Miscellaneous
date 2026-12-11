import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays } from '../src/dates';
import { DEFAULT_LOCATIONS, isAvailable, Location, missingFor, substitutes, weightLimit } from '../src/equipment';
import { BUNDLED } from '../src/exercises';
import { generateWorkout, toRoutine } from '../src/generator';
import { sessionPlan } from '../src/habits';
const sessionPlan30 = () => sessionPlan(30, 'muscle', true);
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
  const c = { workouts: [curls], goal: 'muscle' as const, units: 'imperial' as const, today, warmups: false };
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

test('mixes up exercises done in the last two weeks', async () => {
  const { recentExercises, RECENT_DAYS } = await import('../src/generator');
  const opts = { count: 5, focus: 'upper' as const, location: home, goal: 'muscle' as const, experience: 'intermediate' as const, seed: 1 };
  const first = generateWorkout(opts, ctx());
  const log = (date: string): Workout => {
    const t0 = Date.parse(date + 'T08:00:00');
    return { id: date, routineId: null, name: 'U', date, startedAt: t0, endedAt: t0 + 3e6, notes: '', exercises: first.exercises.map((x, i) => ({ id: String(i), exerciseId: x.exercise.id, name: x.exercise.name, repMin: 8, repMax: 12, restSec: 90, note: '', group: null, sets: [{ id: 'a', weight: 10, reps: 10, done: true }] })) };
  };
  // Done 4 days ago: most of it changes, triceps included.
  const recent = [log(addDays(today, -4))];
  assert.equal(recentExercises(recent, today).get(first.exercises[0].exercise.id), 4);
  const next = generateWorkout(opts, { ...ctx(), workouts: recent, now: now + 4 * 864e5 });
  const before = new Set(first.exercises.map((x) => x.exercise.id));
  const repeats = next.exercises.filter((x) => before.has(x.exercise.id));
  assert.ok(repeats.length <= 1, `repeated: ${repeats.map((x) => x.exercise.name)}`);
  const tri = (g: typeof first) => g.exercises.find((x) => x.exercise.primary.includes('triceps'))?.exercise.id;
  if (tri(first) && tri(next)) assert.notEqual(tri(next), tri(first));
  assert.ok(next.exercises.some((x) => /a change from/.test(x.why)));
  // Turned off: the same workout as with no history at all.
  const off = generateWorkout({ ...opts, mixUpDays: 0 }, { ...ctx(), workouts: recent, now: now + 4 * 864e5 });
  assert.ok(off.exercises.filter((x) => before.has(x.exercise.id)).length > repeats.length);
  assert.ok(!off.exercises.some((x) => /a change from/.test(x.why)));
  // A shorter window: 4 days ago is outside a 3-day look-back.
  assert.equal(recentExercises(recent, today, 3).size, 0);
  // Older than two weeks: no longer counts as recent.
  assert.equal(recentExercises([log(addDays(today, -(RECENT_DAYS + 1)))], today).size, 0);
});

test('rotates muscle groups: Friday’s muscles step back on Monday even when rested', async () => {
  const { lastSessionMuscles } = await import('../src/generator');
  const monday = '2026-12-07';
  const mondayNow = Date.parse(monday + 'T09:00:00');
  const session = (date: string, ids: string[]): Workout => {
    const t0 = Date.parse(date + 'T17:00:00');
    return { id: date, routineId: null, name: 'W', date, startedAt: t0, endedAt: t0 + 3e6, notes: '', exercises: ids.map((id, i) => ({ id: String(i), exerciseId: id, name: id, repMin: 8, repMax: 12, restSec: 90, note: '', group: null, sets: [1, 2, 3].map((n) => ({ id: String(n), weight: 20, reps: 10, done: true })) })) };
  };
  const friday = session('2026-12-04', ['Dumbbell_Bench_Press', 'Dumbbell_Shoulder_Press', 'One-Arm_Dumbbell_Row', 'Dumbbell_Bicep_Curl', 'Pushups']);
  const c = { library: BUNDLED, byId: lib, workouts: [friday], routines: [], today: monday, now: mondayNow };
  const opts = { count: 5, focus: 'auto' as const, location: home, goal: 'muscle' as const, experience: 'intermediate' as const, seed: 1 };
  const g = generateWorkout(opts, c);
  const lower = ['quadriceps', 'hamstrings', 'glutes', 'calves', 'lower back', 'adductors', 'abductors', 'abdominals'];
  const lowerCount = g.exercises.filter((x) => x.exercise.primary.some((m) => lower.includes(m))).length;
  // Still a balanced session (legs lead), but Friday's chest gets the day off.
  assert.ok(lowerCount >= 2, g.exercises.map((x) => x.exercise.name).join(', '));
  assert.ok(!g.exercises.some((x) => x.exercise.primary.includes('chest')), g.exercises.map((x) => x.exercise.name).join(', '));
  assert.match(g.note ?? '', /Mixing it up: your last workout focused on .*chest/);
  // Muscles are rested (this isn't the recovery rule at work).
  assert.ok(!g.resting.includes('chest'));
  // Mix-up off: chest is fair game again.
  const off = generateWorkout({ ...opts, mixUpDays: 0 }, c);
  assert.ok(off.exercises.some((x) => x.exercise.primary.includes('chest') || x.exercise.primary.includes('shoulders')), off.exercises.map((x) => x.exercise.name).join(', '));
  // A chosen focus is respected as-is.
  const upper = generateWorkout({ ...opts, focus: 'upper' }, c);
  assert.ok(upper.exercises.some((x) => x.exercise.primary.includes('chest')));
  // The session before last counts less; over a week ago, not at all.
  const legs = session('2026-12-02', ['Goblet_Squat', 'Romanian_Deadlift']);
  const m = lastSessionMuscles([friday, legs], lib, monday);
  assert.equal(m.get('chest'), 0.3);
  assert.equal(m.get('quadriceps'), 0.65);
  assert.equal(lastSessionMuscles([session('2026-11-28', ['Dumbbell_Bench_Press'])], lib, monday).size, 0);
});

test('short sessions: lower, push and pull template, supersets, timing', async () => {
  const { pairSupersets, liftMinutes } = await import('../src/generator');
  const p = sessionPlan(30, 'muscle', true);
  assert.ok(p.count >= 5, `count ${p.count}`);
  assert.ok(sessionPlan(30, 'muscle').count < p.count);
  const g = generateWorkout({ count: p.count, focus: 'auto', location: home, goal: 'muscle', experience: 'intermediate', seed: 1, sets: p.sets, restSec: p.restSec, supersets: true }, ctx());
  const names = g.exercises.map((x) => x.exercise.name).join(', ');
  assert.ok(g.exercises.some((x) => x.exercise.primary.some((m) => ['quadriceps', 'hamstrings', 'glutes'].includes(m))), names);
  assert.ok(g.exercises.some((x) => x.exercise.force === 'push' && x.exercise.primary.some((m) => ['chest', 'shoulders', 'triceps'].includes(m))), names);
  assert.ok(g.exercises.some((x) => x.exercise.force === 'pull' && x.exercise.primary.some((m) => ['lats', 'middle back', 'biceps'].includes(m))), names);
  assert.ok(g.minutes <= 32, `${g.minutes} min`);
  // Pairs share a letter, sit together, and never share main muscles or pair two leg moves.
  const groups = new Map<string, typeof g.exercises>();
  g.exercises.forEach((x) => x.group && groups.set(x.group, [...(groups.get(x.group) ?? []), x]));
  assert.ok(groups.size >= 2, names);
  for (const [, pair] of groups) {
    assert.equal(pair.length, 2);
    assert.ok(!pair[0].exercise.primary.some((m) => pair[1].exercise.primary.includes(m)));
    assert.ok(g.exercises.indexOf(pair[1]) === g.exercises.indexOf(pair[0]) + 1);
  }
  assert.ok(toRoutine(g).exercises.filter((e) => e.group).length >= 4);
  // Supersets save time: two exercises share each rest.
  const single = g.exercises.map((x) => ({ ...x, group: null }));
  assert.ok(liftMinutes(g.exercises, 90) < liftMinutes(single, 90) - 3);
  assert.equal(pairSupersets([]).length, 0);
});

test('four or five short sessions a week hit every main group at least twice', () => {
  const plan = sessionPlan30();
  for (const days of [[0, 1, 3, 4], [0, 1, 3, 4, 5]]) {
    let ws: Workout[] = [];
    const start = '2026-12-07';
    const hits = (wk: number) => {
      const groups: Record<string, string[]> = { chest: ['chest'], back: ['lats', 'middle back'], shoulders: ['shoulders'], quads: ['quadriceps'], posterior: ['hamstrings', 'glutes'] };
      const out: Record<string, number> = {};
      for (const w of ws.filter((w) => w.date >= addDays(start, wk * 7) && w.date < addDays(start, wk * 7 + 7)))
        for (const [k, ms] of Object.entries(groups)) if (w.exercises.some((e) => lib.get(e.exerciseId)!.primary.some((m) => ms.includes(m)))) out[k] = (out[k] ?? 0) + 1;
      return out;
    };
    for (let wk = 0; wk < 3; wk++)
      for (const d of days) {
        const day = addDays(start, wk * 7 + d);
        const t0 = Date.parse(day + 'T17:00:00');
        const g = generateWorkout({ count: plan.count, focus: 'auto', location: home, goal: 'muscle', experience: 'intermediate', seed: wk * 7 + d + 1, sets: plan.sets, restSec: plan.restSec, supersets: true }, { ...ctx(ws), today: day, now: t0 });
        assert.equal(g.exercises.length, plan.count, day);
        ws = [...ws, { id: day, routineId: null, name: 'W', date: day, startedAt: t0, endedAt: t0 + 18e5, notes: '', exercises: g.exercises.map((x, i) => ({ id: String(i), exerciseId: x.exercise.id, name: x.exercise.name, repMin: 8, repMax: 12, restSec: 90, note: '', group: null, sets: Array.from({ length: x.sets }, (_, n) => ({ id: String(n), weight: 20, reps: 10, done: true })) })) }];
      }
    for (const wk of [1, 2]) {
      const h = hits(wk);
      for (const k of ['chest', 'back', 'shoulders', 'quads', 'posterior']) assert.ok((h[k] ?? 0) >= 2, `${days.length} days, week ${wk + 1}: ${k} ${h[k] ?? 0}x`);
    }
  }
});
