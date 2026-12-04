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

test('built workouts get matching warm-ups and cool-downs', async () => {
  const { generateWorkout, toRoutine: genRoutine } = await import('../src/generator');
  const { startWorkout } = await import('../src/session');
  const { warmupFor, cooldownFor, cooldownMinutes } = await import('../src/stretching');
  const today = '2026-12-03';
  const now = Date.parse(today + 'T17:00:00');
  const lower = ['quadriceps', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'];
  for (const focus of ['upper', 'push', 'pull', 'arms', 'lower'] as const) {
    const g = generateWorkout({ count: 5, focus, location: home, goal: 'muscle', experience: 'intermediate', seed: 1 }, { library: BUNDLED, byId: lib, workouts: [], routines: [], today, now });
    const w = startWorkout({ ...genRoutine(g), id: '' }, lib, { workouts: [], goal: 'muscle', units: 'imperial', today, now, location: home });
    assert.equal(w.routineId, null);
    const warm = warmupFor(w.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.length })), lib, BUNDLED, home);
    assert.ok(warm.seconds >= 4 * 60, `${focus} warm-up only ${warm.seconds}s`);
    assert.ok(warm.items.every((i) => stretchType(ex(i.exerciseId)) === 'dynamic'));
    // Finish having done only the first two exercises.
    w.exercises.forEach((e, k) => e.sets.forEach((s) => (s.done = k < 2)));
    w.endedAt = now + 3600e3;
    const cool = cooldownFor(w, lib, BUNDLED, home);
    const cools = cool.items.map((i) => ex(i.exerciseId));
    assert.ok(cools.length >= 3 && cools.every((e) => stretchType(e) === 'static'));
    const worked = new Set(w.exercises.slice(0, 2).flatMap((e) => [...ex(e.exerciseId).primary, ...ex(e.exerciseId).secondary]));
    const relevant = cools.filter((e) => e.primary.some((m) => worked.has(m)) || e.secondary.some((m) => worked.has(m))).length;
    assert.ok(relevant / cools.length >= 0.75, `${focus}: ${relevant}/${cools.length} relevant: ${cools.map((e) => e.name).join(', ')}`);
    if (focus !== 'lower') assert.ok(cools.every((e) => !e.primary.every((m) => lower.includes(m))), `${focus} cool-down has leg stretches: ${cools.map((e) => e.name).join(', ')}`);
  }
  assert.equal(cooldownMinutes(new Map([['biceps', 3]])), 5);
  assert.ok(cooldownMinutes(new Map([['chest', 6], ['lats', 6], ['quadriceps', 6], ['hamstrings', 6], ['shoulders', 6], ['glutes', 6]])) >= 8);
});

test('form guides, tips and demo links', async () => {
  const { guideFor, splitInstructions, youtubeId, youtubeStart, demoSearchUrl } = await import('../src/data/formGuide');
  const byId = new Map(BUNDLED.map((e) => [e.id, e]));
  assert.ok(guideFor(byId.get('Dumbbell_Bench_Press')!)!.cues.length >= 3);
  assert.equal(guideFor(byId.get('Dumbbell_Bench_Press')!)!.general, undefined);
  assert.equal(guideFor(byId.get('Decline_Dumbbell_Bench_Press')!)!.general, 'presses');
  assert.ok(guideFor(byId.get('Childs_Pose')!)!.breathe);
  const sp = splitInstructions(['Sit on the bench. Tip: Keep the elbows close.', 'Curl up.', 'Caution: go light at first.']);
  assert.deepEqual(sp.steps, ['Sit on the bench.', 'Curl up.']);
  assert.deepEqual(sp.tips, ['Tip: Keep the elbows close.', 'Caution: go light at first.']);
  assert.equal(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://youtu.be/dQw4w9WgXcQ?si=abc'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://example.com/video'), null);
  assert.equal(youtubeStart('https://youtu.be/dQw4w9WgXcQ?t=90'), 90);
  assert.equal(youtubeStart('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s'), 90);
  assert.match(demoSearchUrl(byId.get('Pushups')!), /search_query=Pushups%20proper%20form/);
});
