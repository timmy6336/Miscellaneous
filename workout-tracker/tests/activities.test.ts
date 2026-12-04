import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Activity, activityCalories, activityLoad, kindFromHealthType, parseGpx } from '../src/activities';
import { DEFAULT_LOCATIONS } from '../src/equipment';
import { BUNDLED } from '../src/exercises';
import { generateWorkout } from '../src/generator';
import { activeDays } from '../src/habits';
import { muscleRecovery } from '../src/training';

const lib = new Map(BUNDLED.map((e) => [e.id, e]));
const today = '2026-12-04';
const now = Date.parse('2026-12-04T09:00:00');
const hike = (km: number, up: number, hoursAgo: number, hours = 4): Activity => ({
  id: 'h', date: '2026-12-03', startedAt: now - (hoursAgo + hours) * 3.6e6, endedAt: now - hoursAgo * 3.6e6, kind: 'hike', name: 'Mt. Si',
  distanceKm: km, elevationM: up, kcal: null, avgHr: null, steps: null, effort: null, notes: '', source: 'manual', externalId: null, app: null,
});

test('reads a recorded GPX track', () => {
  const pts = [
    [47.4875, -121.7232, 150, '2026-12-03T08:00:00Z'], [47.4900, -121.7200, 300, '2026-12-03T08:30:00Z'], [47.4950, -121.7150, 302, '2026-12-03T09:00:00Z'],
    [47.5000, -121.7100, 600, '2026-12-03T10:00:00Z'], [47.5050, -121.7050, 598, '2026-12-03T10:30:00Z'], [47.4875, -121.7232, 150, '2026-12-03T12:00:00Z'],
  ];
  const gpx = `<?xml version="1.0"?><gpx version="1.1" creator="AllTrails"><metadata><name>Mt. Si Trail</name></metadata><trk><name>Mt. Si Trail</name><trkseg>${pts.map(([la, lo, e, t]) => `<trkpt lat="${la}" lon="${lo}"><ele>${e}</ele><time>${t}</time></trkpt>`).join('')}</trkseg></trk></gpx>`;
  const tr = parseGpx(gpx);
  assert.equal(tr.name, 'Mt. Si Trail');
  assert.ok(tr.distanceKm > 4 && tr.distanceKm < 6, String(tr.distanceKm));
  // 150 -> 300 -> 600: 450 m climbed; the 2 m wobble doesn't count.
  assert.equal(tr.elevationM, 450);
  assert.equal((tr.endedAt! - tr.startedAt!) / 3.6e6, 4);
  assert.throws(() => parseGpx('<gpx></gpx>'), /No track/);
});

test('a hike tires the legs in proportion to distance and climbing', () => {
  const big = activityLoad(hike(14, 1000, 12));
  const easy = activityLoad(hike(5, 100, 12, 1.5));
  // About as much as a solid leg day (10 hard sets).
  assert.ok(big.quadriceps! >= 9 && big.quadriceps! <= 12, String(big.quadriceps));
  assert.ok(easy.quadriceps! < 4, String(easy.quadriceps));
  assert.ok(!big.chest && !big.lats);
  assert.ok(big.calves! > 0 && big.glutes! > 0);
  // The morning after a big hike, legs are well down; upper body is fresh.
  const r = muscleRecovery([], lib, now, [hike(14, 1000, 14)]);
  assert.ok(r.quadriceps < 0.35, String(r.quadriceps));
  assert.equal(r.chest, 1);
  // Three days later it has mostly faded.
  assert.ok(muscleRecovery([], lib, now + 3 * 864e5, [hike(14, 1000, 14)]).quadriceps > 0.65); // ~70% three days later, like after a hard leg day
  // A swim works the upper back and shoulders instead.
  const swim = activityLoad({ ...hike(2, 0, 2, 1), kind: 'swim' });
  assert.ok(swim.lats! > 0 && !swim.quadriceps);
});

test('workouts built the day after a big hike go easy on the legs', () => {
  const g = generateWorkout({ count: 5, focus: 'auto', location: DEFAULT_LOCATIONS[0], goal: 'muscle', experience: 'intermediate', seed: 1 }, { library: BUNDLED, byId: lib, workouts: [], routines: [], today, now, activities: [hike(14, 1000, 14)] });
  const legs = g.exercises.filter((x) => x.exercise.primary.some((m) => ['quadriceps', 'glutes', 'hamstrings', 'calves'].includes(m)));
  assert.equal(legs.length, 0, legs.map((x) => x.exercise.name).join());
  assert.ok(g.resting.includes('quadriceps'));
});

test('calories, Health Connect types and showing up', () => {
  const kcal = activityCalories(hike(14, 1000, 12, 5), { weightKg: 80 })!;
  assert.ok(kcal > 1900 && kcal < 3000, String(kcal));
  assert.equal(activityCalories({ ...hike(5, 0, 1), kcal: 412 }, null), 412);
  assert.equal(kindFromHealthType(37), 'hike');
  assert.equal(kindFromHealthType(56), 'run');
  assert.equal(kindFromHealthType(70), null); // lifting is logged in Rep Log itself
  // Activities aren't workouts: they don't count towards the weekly plan or streak.
  assert.equal(activeDays([], []).get('2026-12-03'), undefined);
});

test('same-type activities on a day are shown as one', async () => {
  const { groupActivities } = await import('../src/activities');
  const walk = (id: string, startH: number, min: number, km: number, kcal: number): Activity => ({ ...hike(km, 0, 0), id, kind: 'walk', name: '', date: '2026-12-03', startedAt: Date.parse('2026-12-03T00:00:00') + startH * 3.6e6, endedAt: Date.parse('2026-12-03T00:00:00') + startH * 3.6e6 + min * 60000, elevationM: null, kcal, app: 'Samsung Health' });
  const g = groupActivities([walk('a', 8, 13, 0.64, 41), walk('b', 12, 16, 1.13, 43), walk('c', 17, 29, 1.93, 84), { ...hike(10, 500, 30), date: '2026-12-03' }]);
  assert.equal(g.length, 2);
  const walks = g.find((x) => x.kind === 'walk')!;
  assert.equal(walks.items.length, 3);
  assert.equal(walks.label, '3 walks');
  assert.equal(walks.total.kcal, 168);
  assert.equal(Math.round(walks.total.distanceKm! * 100) / 100, 3.7);
  assert.equal((walks.total.endedAt - walks.total.startedAt) / 60000, 58); // moving time, not the 9-hour span
  assert.equal(walks.total.app, 'Samsung Health');
  assert.equal(g.find((x) => x.kind === 'hike')!.items.length, 1);
});
