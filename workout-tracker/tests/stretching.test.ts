import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DEFAULT_LOCATIONS } from '../src/equipment';
import { BUNDLED } from '../src/exercises';
import { parseRoutines, toRoutine } from '../src/routineText';
import { musclesOf, planStretches, sidesOf, stretchAvailable, stretchType, totalSeconds } from '../src/stretching';

const lib = new Map(BUNDLED.map((e) => [e.id, e]));
const ex = (id: string) => lib.get(id)!;
const home = DEFAULT_LOCATIONS[0];
const plan = readFileSync(new URL('./fixtures/upper-lower.txt', import.meta.url), 'utf8');
const [upperA, lowerA] = parseRoutines(plan).routines.map((r) => toRoutine(r));
const musclesFor = (r: typeof upperA) => musclesOf(r.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets })), lib);

test('extra datasets are bundled', () => {
  const yoga = BUNDLED.filter((e) => e.origin === 'yoga');
  const ek = BUNDLED.filter((e) => e.origin === 'everkinetic');
  assert.ok(yoga.length >= 40 && ek.length >= 40, `${yoga.length} yoga, ${ek.length} everkinetic`);
  assert.equal(new Set(BUNDLED.map((e) => e.id)).size, BUNDLED.length);
  const dog = yoga.find((e) => e.name.startsWith('Downward-Facing Dog'))!;
  assert.equal(stretchType(dog), 'static');
  assert.ok(dog.primary.includes('hamstrings') && dog.imageUrls!.length === 1);
  assert.equal(sidesOf(yoga.find((e) => e.name.startsWith('Warrior One'))!), 2);
  assert.equal(stretchType(yoga.find((e) => e.name.startsWith('Handstand'))!), null);
});

test('what counts as a warm-up or a stretch, and what you can do', () => {
  assert.equal(stretchType(ex('Arm_Circles')), 'dynamic');
  assert.equal(stretchType(ex('app:leg-swings')), 'dynamic');
  assert.equal(stretchType(ex('Childs_Pose')), 'static');
  assert.equal(stretchType(ex('app:pigeon')), 'static');
  assert.equal(stretchType(ex('Dumbbell_Bench_Press')), null);
  assert.ok(!stretchAvailable(ex('Seated_Biceps'), home)); // needs a partner
  assert.ok(!stretchAvailable(ex('Hamstring-SMR'), home)); // foam roller
  assert.ok(!stretchAvailable(ex('Chest_Stretch_on_Stability_Ball'), home));
  assert.ok(stretchAvailable(ex('Chest_Stretch_on_Stability_Ball'), DEFAULT_LOCATIONS[1]));
  assert.equal(sidesOf(ex('Kneeling_Hip_Flexor')), 2);
  assert.equal(sidesOf(ex('Childs_Pose')), 1);
});

test('warm-up for upper body: cardio first, moving stretches for the right muscles, fits the time', () => {
  const p = planStretches({ kind: 'pre', muscles: musclesFor(upperA), minutes: 6, location: home, seed: 2 }, BUNDLED);
  const items = p.items.map((i) => ex(i.exerciseId));
  assert.ok(['app:jumping-jacks', 'app:high-knees'].includes(items[0].id));
  assert.ok(items.every((e) => stretchType(e) === 'dynamic'), items.map((e) => e.name).join());
  assert.ok(items.some((e) => e.primary.some((m) => ['shoulders', 'chest', 'middle back', 'lats'].includes(m))));
  assert.ok(p.seconds >= 4 * 60 && p.seconds <= 8 * 60, String(p.seconds));
  assert.equal(p.seconds, totalSeconds(p.items));
  assert.match(p.title, /^Warm-up: /);
});

test('cool-down after legs: held stretches, mostly legs and hips, head-to-toe order', () => {
  const p = planStretches({ kind: 'post', muscles: musclesFor(lowerA), minutes: 8, location: home, seed: 1 }, BUNDLED);
  const items = p.items.map((i) => ex(i.exerciseId));
  assert.ok(items.length >= 5, items.map((e) => e.name).join());
  assert.ok(items.every((e) => stretchType(e) === 'static'));
  const legs = items.filter((e) => e.primary.some((m) => ['quadriceps', 'hamstrings', 'glutes', 'adductors', 'abductors', 'calves'].includes(m)));
  assert.ok(legs.length >= items.length / 2, items.map((e) => e.name).join());
  assert.ok(items.every((e) => stretchAvailable(e, home)));
  assert.ok(p.seconds <= 8 * 60 + 60);
  const different = planStretches({ kind: 'post', muscles: musclesFor(lowerA), minutes: 8, location: home, seed: 9 }, BUNDLED);
  assert.notDeepEqual(different.items.map((i) => i.exerciseId), p.items.map((i) => i.exerciseId));
});
