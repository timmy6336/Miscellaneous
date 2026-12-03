import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays } from '../src/dates';
import { DEFAULT_LOCATIONS, Location } from '../src/equipment';
import { BUNDLED } from '../src/exercises';
import { generateWorkout, toRoutine } from '../src/generator';
import { activeDays, consistency, defaultPlanDays, effectivePlanDays, fitRoutine, routineMinutes, sessionPlan, starterStage, upcomingReminders, variations, weekPlan } from '../src/habits';
import { parseRoutines, toRoutine as fromParsed } from '../src/routineText';
import { exerciseHistory, schemeFor, suggest } from '../src/training';
import { Workout } from '../src/types';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const lib = new Map(BUNDLED.map((e) => [e.id, e]));
const ex = (id: string) => lib.get(id)!;
const home: Location = DEFAULT_LOCATIONS[0];
const bodyweight: Location = { id: 'bw', name: 'Hotel', equipment: [], maxDumbbellKg: null, maxKettlebellKg: null };
// A Thursday.
const today = '2026-12-03';

const done = (date: string): Workout => ({ id: date, routineId: null, name: 'W', date, startedAt: Date.parse(date + 'T10:00:00'), endedAt: Date.parse(date + 'T11:00:00'), exercises: [], notes: '' });

test('sessions fit the minutes you have', () => {
  for (const goal of ['muscle', 'strength', 'fat_loss', 'maintain', 'endurance'] as const) {
    let prev = 0;
    for (const m of [10, 20, 30, 45, 60]) {
      const p = sessionPlan(m, goal);
      assert.ok(p.count >= 2 && p.count >= prev, `${goal} ${m}: ${p.count}`);
      prev = p.count;
      const g = generateWorkout({ count: p.count, focus: 'auto', location: home, goal, experience: 'beginner', sets: p.sets, restSec: p.restSec }, { library: BUNDLED, byId: lib, workouts: [], routines: [], today, now: Date.now() });
      const total = g.minutes - 5 + p.warmMin + p.coolMin;
      assert.ok(total <= m * 1.25 + 2, `${goal} ${m} min came out at ${total}`);
      const r = toRoutine(g);
      assert.ok(r.exercises.every((e) => e.sets === p.sets && e.restSec != null && e.restSec <= p.restSec));
    }
  }
  assert.equal(sessionPlan(10, 'muscle').sets, 2);
});

test('routines shrink to fit when you are short on time', () => {
  const text = readFileSync(join(__dirname, 'fixtures/upper-lower.txt'), 'utf8');
  const routines = parseRoutines(text, BUNDLED).routines;
  const upper = fromParsed(routines[0]);
  const full = routineMinutes(upper, 'muscle', lib);
  assert.ok(full > 35, `full ${full}`);
  const mid = fitRoutine(upper, 20, 'muscle', lib);
  assert.ok(routineMinutes(mid, 'muscle', lib) <= 20 + 5, `20 min came out at ${routineMinutes(mid, 'muscle', lib)}`);
  assert.ok(mid.exercises.every((e) => e.sets === 2));
  const short = fitRoutine(upper, 10, 'muscle', lib);
  assert.equal(short.id, upper.id);
  assert.ok(short.exercises.length >= 2 && short.exercises.length < upper.exercises.length);
  // Order is kept and compound lifts survive.
  const idx = short.exercises.map((e) => upper.exercises.findIndex((x) => x.id === e.id));
  assert.deepEqual(idx, [...idx].sort((a, b) => a - b));
  assert.ok(short.exercises.some((e) => ex(e.exerciseId)?.mechanic === 'compound'));
  // Long enough already: unchanged.
  assert.equal(fitRoutine(upper, 90, 'muscle', lib), upper);
});

test('a missed day moves to a free day instead of failing the week', () => {
  // Plan Mon/Wed/Fri; trained Monday, missed Wednesday (today is Thursday).
  const active = activeDays([done('2026-11-30')], []);
  const w = weekPlan([1, 3, 5], active, today);
  const st = Object.fromEntries(w.days.map((d) => [d.date, d.status]));
  assert.equal(st['2026-11-30'], 'done');
  assert.equal(st['2026-12-02'], 'missed');
  assert.equal(st['2026-12-04'], 'planned');
  assert.equal(w.remaining, 2);
  // The owed session goes to a free day, away from Friday's session if possible: Sunday.
  const moved = w.days.filter((d) => d.status === 'moved').map((d) => d.date);
  assert.deepEqual(moved, ['2026-12-06']);
  assert.equal(w.todayIsTraining, false);
  // Missed both Monday and Wednesday: today and Sunday take them.
  const w2 = weekPlan([1, 3, 5], new Map(), today);
  assert.deepEqual(w2.days.filter((d) => d.status === 'moved').map((d) => d.date), ['2026-12-03', '2026-12-06']);
  assert.ok(w2.todayIsTraining);
  // Already done enough: nothing moves.
  const w3 = weekPlan([1, 3, 5], activeDays([done('2026-11-30'), done('2026-12-01'), done('2026-12-03')], []), today);
  assert.equal(w3.days.filter((d) => d.status === 'moved').length, 0);
  assert.equal(w3.remaining, 0);
});

test('streaks count showing up, stretches included', () => {
  const ws: Workout[] = [];
  // Three sessions a week for the previous 3 weeks.
  for (let wk = 1; wk <= 3; wk++) for (const d of [0, 2, 4]) ws.push(done(addDays('2026-11-30', -7 * wk + d)));
  const c = consistency(activeDays(ws, []), 3, today);
  assert.equal(c.streak, 3);
  assert.equal(c.days, 9);
  // This week: Monday workout + a stretch on Tuesday + today's workout completes the week.
  const c2 = consistency(activeDays([...ws, done('2026-11-30'), done(today)], [{ date: '2026-12-01', completed: 4 }]), 3, today);
  assert.equal(c2.streak, 4);
  assert.equal(c2.thisWeek, 3);
  assert.match(c2.today ?? '', /4 weeks/);
  // A gap week breaks it.
  const c3 = consistency(activeDays(ws.filter((w) => w.date >= '2026-11-16'), []), 3, today);
  assert.equal(c3.streak, 2);
  assert.ok(c3.best >= 2);
  assert.match(consistency(activeDays([done(today)], []), 3, today).today ?? '', /first/);
});

test('starter path ramps up and thins the plan', () => {
  const s = { startedOn: '2026-11-20' };
  const st = starterStage(s, today)!;
  assert.equal(st.week, 2);
  assert.equal(st.sessions, 2);
  assert.deepEqual(effectivePlanDays({ planDays: [1, 3, 5], starter: s }, today), [1, 5]);
  assert.ok(starterStage(s, '2026-12-25')!.finished);
  assert.deepEqual(effectivePlanDays({ planDays: [1, 3, 5], starter: null }, today), [1, 3, 5]);
  assert.deepEqual(defaultPlanDays(3), [1, 3, 5]);
});

test('reminders skip days already trained and nudge after a miss', () => {
  const settings = { planDays: [1, 3, 5], starter: null, reminders: true, reminderTime: '18:00', stretchReminder: true, stretchTime: '21:00', sessionMinutes: 20 };
  const now = new Date(2026, 11, 3, 9, 0);
  const active = activeDays([done('2026-11-30')], []);
  const r = upcomingReminders({ settings, active, today, now, days: 7 });
  const train = r.filter((x) => x.action === 'train');
  // Friday is planned, Sunday has the moved session, Saturday gets a "never miss twice" catch-up for Friday.
  assert.ok(train.some((x) => x.id === 'train-2026-12-04'));
  assert.ok(train.some((x) => x.id === 'train-2026-12-06'));
  assert.ok(train.some((x) => x.id === 'catchup-2026-12-05'));
  assert.ok(!train.some((x) => x.id === 'train-2026-12-03'));
  assert.equal(r.filter((x) => x.action === 'stretch').length, 7);
  // Trained today: no stretch nag today either.
  const r2 = upcomingReminders({ settings, active: activeDays([done('2026-11-30'), done(today)], []), today, now, days: 2 });
  assert.ok(!r2.some((x) => x.id === 'stretch-2026-12-03'));
  // Wednesday was missed, so Thursday's (today's) message is gentle if today were a training day.
  const r3 = upcomingReminders({ settings: { ...settings, planDays: [1, 3, 4] }, active, today, now, days: 1 });
  assert.match(r3[0].body, /No problem/);
  assert.equal(upcomingReminders({ settings: { ...settings, reminders: false, stretchReminder: false }, active, today, now }).length, 0);
});

test('feel buttons shape next time', () => {
  const ds = ex('Dumbbell_Bench_Press');
  const scheme = schemeFor(null, ds, 'muscle');
  const w = (feel: 'easy' | 'right' | 'hard', reps: number) => [
    { ...done('2026-12-01'), exercises: [{ id: 'a', exerciseId: ds.id, name: ds.name, repMin: 6, repMax: 10, restSec: 90, note: '', group: null, feel, sets: [1, 2, 3].map((i) => ({ id: String(i), weight: 20, reps, done: true })) }] },
  ];
  const easy = suggest(exerciseHistory(w('easy', 8), ds.id), ds, scheme, 'metric', today);
  assert.equal(easy.kind, 'increase');
  assert.ok(easy.targets[0].weight! > 20);
  const right = suggest(exerciseHistory(w('right', 8), ds.id), ds, scheme, 'metric', today);
  assert.equal(right.kind, 'more-reps');
  const hardTop = suggest(exerciseHistory(w('hard', 10), ds.id), ds, scheme, 'metric', today);
  assert.equal(hardTop.kind, 'repeat');
  assert.equal(hardTop.targets[0].weight, 20);
  const hardLow = suggest(exerciseHistory(w('hard', 5), ds.id), ds, scheme, 'metric', today);
  assert.equal(hardLow.kind, 'deload');
});

test('easier and harder versions', () => {
  const names = (l: { name: string }[]) => l.map((e) => e.name);
  const easier = variations(ex('Pushups'), 'easier', BUNDLED, home);
  const harder = variations(ex('Pushups'), 'harder', BUNDLED, home);
  assert.ok(easier.some((e) => /incline/i.test(e.name)), names(easier).join());
  assert.ok(harder.some((e) => /decline|elevated/i.test(e.name)), names(harder).join());
  for (const e of [...easier, ...harder]) assert.ok(e.primary.includes('chest'));
  const sq = variations(ex('Bodyweight_Squat'), 'harder', BUNDLED, home);
  assert.ok(sq.length > 0, 'squat has a harder version');
});

test('links with Recipe Book', async () => {
  const { parseProfileLink, workoutLink } = await import('../src/link');
  assert.deepEqual(parseProfileLink('replog://profile?sex=male&birthYear=1996&heightCm=180.3&weightKg=84.3&units=imperial'), { sex: 'male', birthYear: 1996, heightCm: 180.3, weightKg: 84.3, units: 'imperial' });
  assert.equal(parseProfileLink('replog://profile?sex=male&birthYear=1996&heightCm=18&weightKg=84'), null);
  assert.equal(parseProfileLink('replog://train'), null);
  const w = { ...done(today), name: 'Upper A', kcal: 312.6 };
  assert.equal(workoutLink(w), `recipebook://workout?id=${today}&date=${today}&name=Upper%20A&kcal=313&min=60`);
  assert.equal(workoutLink({ ...w, kcal: null }), null);
});

test('with the habit coach off, no "never miss twice" nudges', () => {
  const settings = { planDays: [1, 3, 5], starter: null, reminders: true, reminderTime: '18:00', stretchReminder: false, stretchTime: '21:00', sessionMinutes: 0, coach: false };
  const r = upcomingReminders({ settings, active: activeDays([done('2026-11-30')], []), today, now: new Date(2026, 11, 3, 9, 0), days: 7 });
  assert.ok(r.length > 0 && r.every((x) => !x.id.startsWith('catchup-')));
  const r2 = upcomingReminders({ settings: { ...settings, planDays: [1, 3, 4] }, active: activeDays([done('2026-11-30')], []), today, now: new Date(2026, 11, 3, 9, 0), days: 1 });
  assert.doesNotMatch(r2[0].body, /No problem/);
});
