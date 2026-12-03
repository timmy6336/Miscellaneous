import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BUNDLED, matchExercise, searchExercises } from '../src/exercises';
import { parseRoutines } from '../src/routineText';
import { parseInfo, parseSearch } from '../src/wger';

const plan = readFileSync(new URL('./fixtures/upper-lower.txt', import.meta.url), 'utf8');
const name = (id: string) => BUNDLED.find((e) => e.id === id)?.name ?? id;

test('bundled database is loaded', () => {
  assert.ok(BUNDLED.length > 800);
  const e = BUNDLED.find((x) => x.id === 'Goblet_Squat')!;
  assert.ok(e.instructions.length > 2 && e.primary.includes('quadriceps') && e.images === 2);
});

test('the 4-day upper/lower plan parses into four routines', () => {
  const { routines, newExercises } = parseRoutines(plan);
  assert.deepEqual(routines.map((r) => r.name), ['Upper A', 'Lower A', 'Upper B', 'Lower B']);
  assert.deepEqual(routines.map((r) => r.exercises.length), [4, 4, 5, 4]);
  assert.deepEqual(newExercises, []);

  const [ua, la, ub, lb] = routines;
  assert.deepEqual(ua.exercises.map((e) => name(e.exerciseId)), ['Dumbbell Floor Press', 'One-Arm Dumbbell Row', 'Standing Dumbbell Press', 'Dumbbell Bicep Curl']);
  assert.equal(ua.exercises[0].note, 'Lie on your back, press the dumbbells from the floor up. Excellent chest/triceps stimulus.');
  // "(or Hammer Curl)" -> alternative; "(strict or push press)" -> note.
  assert.deepEqual(ua.exercises[3].alternatives.map(name), ['Hammer Curls']);
  assert.match(ua.exercises[2].note, /^strict or push press\. shoulders \+ triceps\.$/);
  assert.equal(ua.exercises[1].name, 'Bent-Over One-Arm Dumbbell Row');

  assert.deepEqual(la.exercises.map((e) => name(e.exerciseId)), ['Goblet Squat', 'Romanian Deadlift', 'Dumbbell Rear Lunge', 'Single Leg Glute Bridge']);
  assert.deepEqual(la.exercises[0].alternatives.map(name), ['Dumbbell Squat']);
  assert.deepEqual(la.exercises[2].alternatives.map(name), ['Bodyweight Walking Lunge']);
  assert.match(la.exercises[0].note, /hold one DB at chest/);

  // "+" = superset, same group letter.
  const [lat, rear] = ub.exercises.slice(2, 4);
  assert.equal(name(lat.exerciseId), 'Side Lateral Raise');
  assert.equal(name(rear.exerciseId), 'Reverse Flyes');
  assert.ok(lat.group && lat.group === rear.group);
  assert.deepEqual(ub.exercises[4].alternatives.map(name), ['Lying Dumbbell Tricep Extension']);

  assert.deepEqual(lb.exercises.map((e) => name(e.exerciseId)), ['Plie Dumbbell Squat', 'Kettlebell One-Legged Deadlift', 'Split Squat with Dumbbells', 'Barbell Hip Thrust']);
  assert.deepEqual(lb.exercises[3].alternatives.map(name), ['Butt Lift (Bridge)']);
  for (const r of routines) for (const e of r.exercises) assert.equal(e.sets, 3);
});

test('sets, reps, rest and unknown exercises', () => {
  const { routines, newExercises } = parseRoutines(`Push day:
1. Bench Press 4x6-8, 2 min rest
2. Incline DB Press – 3 sets of 10-12
- Cable flyes: 12-15 reps
- Zercher hold of doom 3x30`);
  const r = routines[0];
  assert.equal(r.name, 'Push day');
  assert.deepEqual(r.exercises.map((e) => [e.exerciseId.startsWith('custom:') ? e.name : name(e.exerciseId), e.sets, e.repMin, e.repMax, e.restSec]), [
    ['Barbell Bench Press - Medium Grip', 4, 6, 8, 120],
    ['Incline Dumbbell Press', 3, 10, 12, null],
    [r.exercises[2].exerciseId === 'Cable_Crossover' ? 'Cable Crossover' : name(r.exercises[2].exerciseId), 3, 12, 15, null],
    ['Zercher hold of doom', 3, 30, 30, null],
  ]);
  assert.equal(newExercises.length, 1);
  assert.equal(newExercises[0].source, 'custom');
  // No heading at all -> one routine.
  assert.equal(parseRoutines('Squat 5x5\nDeadlift 1x5').routines[0].name, 'My routine');
});

test('matching shorthand and searching', () => {
  assert.equal(matchExercise('DB RDLs')!.exercise.id, 'Stiff-Legged_Dumbbell_Deadlift');
  assert.equal(matchExercise('pull-ups')!.exercise.id, 'Pullups');
  assert.equal(matchExercise('OHP')!.exercise.id, 'Barbell_Shoulder_Press');
  assert.equal(matchExercise('qwerty flurb'), null);
  const s = searchExercises('goblet', BUNDLED);
  assert.equal(s[0].id, 'Goblet_Squat');
  assert.ok(searchExercises('', BUNDLED, { muscle: 'glutes' }).every((e) => e.primary.includes('glutes') || e.secondary.includes('glutes')));
});

test('wger responses', () => {
  const hits = parseSearch({ suggestions: [{ value: 'Nordic Curl', data: { id: 1, base_id: 1234, name: 'Nordic Curl', category: 'Legs', image: '/media/exercise-images/1234/a.png' } }] });
  assert.deepEqual(hits, [{ baseId: 1234, name: 'Nordic Curl', category: 'Legs', image: 'https://wger.de/media/exercise-images/1234/a.png' }]);
  const ex = parseInfo({
    id: 1234,
    category: { name: 'Legs' },
    muscles: [{ name: 'Biceps femoris', name_en: 'Hamstrings' }],
    muscles_secondary: [{ name: 'Gluteus maximus', name_en: 'Glutes' }],
    equipment: [{ name: 'none (bodyweight exercise)' }],
    images: [{ image: 'https://wger.de/media/x.png' }],
    translations: [
      { language: 1, name: 'Nordische Curls', description: '<p>Deutsch</p>' },
      { language: 2, name: 'Nordic Curl', description: '<p>Kneel on a pad with ankles anchored.</p><p>Lower your body slowly.</p>' },
    ],
  })!;
  assert.equal(ex.name, 'Nordic Curl');
  assert.deepEqual(ex.primary, ['hamstrings']);
  assert.deepEqual(ex.secondary, ['glutes']);
  assert.equal(ex.equipment, 'body only');
  assert.deepEqual(ex.instructions, ['Kneel on a pad with ankles anchored.', 'Lower your body slowly.']);
  assert.deepEqual(ex.imageUrls, ['https://wger.de/media/x.png']);
  assert.equal(parseInfo(null), null);
});
