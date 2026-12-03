import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bmr, cmToFtIn, formatRate, ftInToCm, makePlan, measuredTdee, Profile, proteinReferenceKg, weeklyRate, weightTrend } from '../src/body';
import { dailyTips, progressTips, proteinFoods } from '../src/coach';
import { addDays } from '../src/dates';
import { macrosFor, parseProduct } from '../src/foodfacts';
import { quickEntry } from '../src/log';

const today = '2026-11-30';
const base: Profile = { sex: 'male', birthYear: 1996, heightCm: 180, weightKg: 85, activity: 'moderate', goal: 'maintain', units: 'metric', autoGoals: true };

test('BMR and maintenance (Mifflin-St Jeor)', () => {
  // 10*85 + 6.25*180 - 5*30 + 5 = 1830
  assert.equal(bmr(base, 85, today), 1830);
  const p = makePlan(base, [], [], today);
  assert.equal(Math.round(p.maintenance), Math.round(1830 * 1.55));
  assert.equal(p.goals.kcal, 2840);
  assert.equal(Math.round(bmr({ ...base, sex: 'female' }, 85, today)), 1664);
});

test('goal changes calories and protein', () => {
  const maintain = makePlan(base, [], [], today);
  const cut = makePlan({ ...base, goal: 'cut' }, [], [], today);
  const bulk = makePlan({ ...base, goal: 'leanbulk' }, [], [], today);
  const recomp = makePlan({ ...base, goal: 'recomp' }, [], [], today);
  assert.ok(cut.goals.kcal < maintain.goals.kcal - 400);
  assert.ok(bulk.goals.kcal > maintain.goals.kcal + 200);
  assert.ok(recomp.goals.kcal < maintain.goals.kcal && recomp.goals.kcal > cut.goals.kcal);
  assert.ok(cut.goals.protein > maintain.goals.protein);
  assert.ok(recomp.goals.protein >= 2 * 80);
  assert.ok(cut.plannedRate < 0 && bulk.plannedRate > 0);
  // Macros add back up to the calories (within rounding).
  for (const p of [maintain, cut, bulk, recomp]) {
    const k = p.goals.protein * 4 + p.goals.carbs * 4 + p.goals.fat * 9;
    assert.ok(Math.abs(k - p.goals.kcal) < 40, `${k} vs ${p.goals.kcal}`);
  }
});

test('goal weight by a date sets the pace, with safety limits', () => {
  const p = makePlan({ ...base, goal: 'lose', targetKg: 80, targetDate: addDays(today, 70) }, [], [], today);
  // 5 kg in 10 weeks = 0.5 kg/week = 550 kcal/day deficit
  assert.ok(Math.abs(p.plannedRate + 0.5) < 0.01, String(p.plannedRate));
  assert.equal(p.capped, false);
  assert.equal(p.projectedDate, addDays(today, 70));

  const crash = makePlan({ ...base, goal: 'lose', targetKg: 70, targetDate: addDays(today, 21) }, [], [], today);
  assert.equal(crash.capped, true);
  assert.ok(crash.plannedRate >= -0.85 - 1e-9, String(crash.plannedRate)); // max 1% of 85 kg per week
  assert.ok(crash.projectedDate! > addDays(today, 21));
  assert.ok(crash.notes.some((n) => /safer pace/.test(n)));

  const small: Profile = { ...base, sex: 'female', heightCm: 155, weightKg: 55, birthYear: 1960, activity: 'sedentary', goal: 'lose', targetKg: 50, targetDate: addDays(today, 30) };
  assert.equal(makePlan(small, [], [], today).goals.kcal, 1200);

  const wrong = makePlan({ ...base, goal: 'cut', targetKg: 90, targetDate: addDays(today, 60) }, [], [], today);
  assert.ok(wrong.notes.some((n) => /doesn't match/.test(n)));
});

test('protein uses a healthy reference weight for heavy people', () => {
  assert.equal(Math.round(proteinReferenceKg(180, 120)), 81);
  assert.equal(proteinReferenceKg(180, 70), 70);
});

test('weight trend ignores day-to-day noise', () => {
  // True loss of 0.5 kg/week with ±1 kg noise.
  const noise = [0.8, -0.9, 0.3, -0.4, 1.0, -0.7, 0.2, 0.6, -1.0, 0.1, 0.5, -0.6, 0.9, -0.2, 0.4, -0.8, 0.7, -0.3, 0.0, 0.6, -0.5];
  const entries = noise.map((n, i) => ({ date: addDays(today, i - 20), kg: 90 - (0.5 / 7) * i + n }));
  const trend = weightTrend(entries);
  const swings = entries.slice(1).map((e, i) => Math.abs(e.kg - entries[i].kg));
  const trendSwings = trend.slice(1).map((p, i) => Math.abs(p.trend - trend[i].trend));
  assert.ok(Math.max(...trendSwings) < Math.max(...swings) / 5);
  const rate = weeklyRate(trend, today)!;
  assert.ok(rate < -0.2 && rate > -0.8, String(rate));
  assert.equal(weeklyRate(trend.slice(0, 2), today), null);
});

test('maintenance measured from logs and trend', () => {
  // Eating 2500/day while the trend drops 0.5 kg/week -> maintenance ~ 3050.
  const entries = Array.from({ length: 29 }, (_, i) => ({ date: addDays(today, i - 28), kg: 90 - (0.5 / 7) * i }));
  const noisy = entries.map((e, i) => ({ ...e, kg: e.kg + [0.8, -0.6, 0.2, -0.9, 0.5][i % 5] }));
  const trend = weightTrend(noisy);
  const log = Array.from({ length: 28 }, (_, i) => quickEntry('day', { kcal: 2500, protein: 150, carbs: 250, fat: 80 }, 'dinner', addDays(today, i - 28)));
  const m = measuredTdee(log, trend, today, 2500)!;
  assert.ok(Math.abs(m.kcal - 3050) < 120, String(m.kcal));
  // Too few logged days -> nothing.
  assert.equal(measuredTdee(log.slice(0, 5), trend, today, 2500), null);
  // Plan blends toward it.
  const p = makePlan({ ...base, goal: 'maintain' }, noisy, log, today);
  assert.ok(p.measured && p.dataWeight > 0.5);
  assert.ok(p.maintenance > p.formula);
});

test('units', () => {
  assert.deepEqual(cmToFtIn(180), { ft: 5, inch: 11 });
  assert.equal(Math.round(ftInToCm(6, 0)), 183);
  assert.equal(formatRate(-0.5, 'metric'), '−0.5 kg/week');
  assert.equal(formatRate(0.25, 'imperial'), '+0.55 lb/week');
});

test('Open Food Facts product parsing', () => {
  const nutella = parseProduct('3017624010701', {
    status: 1,
    product: { product_name: 'Nutella', brands: 'Ferrero,Nutella', serving_size: '15 g', serving_quantity: 15, quantity: '400 g', nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 } },
  })!;
  assert.equal(nutella.name, 'Nutella');
  assert.equal(nutella.brand, 'Ferrero');
  assert.equal(nutella.servingG, 15);
  assert.equal(nutella.unit, 'g');
  assert.equal(Math.round(macrosFor(nutella, 15).kcal), 81);
  // kJ only, serving from the label text, a drink.
  const drink = parseProduct('123456789', { status: 1, product: { product_name: 'Juice', serving_size: '250 ml', nutriments: { energy_100g: 188, proteins_100g: '0.5', carbohydrates_100g: 10, fat_100g: 0 } } })!;
  assert.equal(Math.round(drink.per100.kcal), 45);
  assert.equal(drink.servingG, 250);
  assert.equal(drink.unit, 'ml');
  assert.equal(parseProduct('1', { status: 0, status_verbose: 'product not found' }), null);
  assert.equal(parseProduct('1', { status: 1, product: { product_name: 'Mystery', nutriments: {} } }), null);
});

test('daily tips and protein suggestions', () => {
  const foods = proteinFoods();
  assert.ok(foods.length >= 6, JSON.stringify(foods));
  const goals = { kcal: 2400, protein: 180, carbs: 230, fat: 70 };
  const profile = { ...base, goal: 'cut' as const };
  const low = dailyTips({ totals: { kcal: 1500, protein: 50, carbs: 200, fat: 50 }, goals, profile, recipes: [], hour: 18 });
  const t = low.find((x) => x.id === 'protein')!;
  assert.match(t.title, /130 g protein/);
  assert.match(t.body, /Cut works best/);
  assert.ok(dailyTips({ totals: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, goals, profile, recipes: [], hour: 8 }).some((x) => x.id === 'start'));
  assert.ok(dailyTips({ totals: { kcal: 2000, protein: 185, carbs: 150, fat: 60 }, goals, profile, recipes: [], hour: 18 }).some((x) => x.id === 'protein-done'));
  const bulk = dailyTips({ totals: { kcal: 1800, protein: 170, carbs: 200, fat: 60 }, goals: { ...goals, kcal: 3200 }, profile: { ...base, goal: 'bulk' }, recipes: [], hour: 19 });
  assert.ok(bulk.some((x) => x.id === 'bulk-short'));
});

test('progress tips compare trend with plan', () => {
  const profile = { ...base, goal: 'lose' as const };
  const plan = makePlan(profile, [], [], today);
  assert.equal(progressTips(plan, profile, null, 1)[0].id, 'weigh');
  assert.equal(progressTips(plan, profile, plan.plannedRate + 0.05, 10)[0].id, 'on-track');
  assert.equal(progressTips(plan, profile, -1.5, 10)[0].id, 'faster-down');
  assert.equal(progressTips(plan, profile, 0.1, 10)[0].id, 'slower-down');
});

test('trend follows steady loss or gain without lagging behind', () => {
  for (const rate of [0, -0.5, -1, 0.3]) {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 1.6 - 0.8;
    const e = Array.from({ length: 70 }, (_, d) => ({ date: addDays('2026-01-01', d), truth: 90 + (rate / 7) * d })).map((x) => ({ date: x.date, truth: x.truth, kg: x.truth + rnd() }));
    const tr = weightTrend(e);
    let err = 0;
    for (let k = 14; k < 70; k++) err += Math.abs(tr[k].trend - e[k].truth);
    assert.ok(err / 56 < 0.3, `rate ${rate}: mean error ${err / 56}`);
  }
});

test('scanned products whose numbers don\'t add up are flagged and fixable', async () => {
  const { checkProduct, parseProduct } = await import('../src/foodfacts');
  // Core Power chocolate as stored: right calories/carbs/fat, protein ~4x too high.
  const raw = { status: 1, product: { product_name: 'Core Power High Protein Milk Shake Chocolate', brands: 'fairlife', serving_size: '1 bottle (414 ml)', serving_quantity: 414, nutriments: { 'energy-kcal_100g': 41, proteins_100g: 23.9, carbohydrates_100g: 1.93, fat_100g: 1.09 } } };
  const p = parseProduct('1', raw)!;
  const c = checkProduct(p)!;
  assert.match(c.message, /99 g protein would be 396 kcal on its own, but it has 170 kcal/);
  assert.equal(c.fix!.field, 'protein');
  const perBottle = (c.fix!.per100 * 414) / 100;
  assert.ok(perBottle > 22 && perBottle < 27, String(perBottle)); // label: 26 g (fibre makes it inexact)
  // Per-serving values that do add up are used instead.
  const both = parseProduct('1', { ...raw, product: { ...raw.product, nutriments: { ...raw.product.nutriments, 'energy-kcal_serving': 170, proteins_serving: 26, carbohydrates_serving: 8, fat_serving: 4.5 } } })!;
  assert.ok(Math.abs((both.per100.protein * 414) / 100 - 26) < 0.01);
  assert.equal(checkProduct(both), null);
  // Normal products pass.
  const nutella = parseProduct('2', { status: 1, product: { product_name: 'Nutella', nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 } } })!;
  assert.equal(checkProduct(nutella), null);
});
