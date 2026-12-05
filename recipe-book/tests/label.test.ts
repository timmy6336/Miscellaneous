import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseNutritionLabel, productFromLabel } from '../src/nutritionLabel';

const US = `Nutrition Facts
8 servings per container
Serving size 2/3 cup (55g)
Amount per serving
Calories 230
% Daily Value*
Total Fat 8g 10%
Saturated Fat 1g 5%
Trans Fat Og
Cholesterol Omg 0%
Sodium 160mg 7%
Total Carbohydrate 37g 13%
Dietary Fiber 4g 14%
Total Sugars 12g
Includes 10g Added Sugars 20%
Protein 3g
Vitamin D 2mcg 10%
* The % Daily Value (DV) tells you how much a nutrient in a serving of food contributes to a daily diet. 2,000 calories a day is used for general nutrition advice.`;

test('US Nutrition Facts panel', () => {
  const r = parseNutritionLabel(US);
  assert.equal(r.basis, 'serving');
  assert.equal(r.kcal, 230);
  assert.equal(r.fat, 8);
  assert.equal(r.carbs, 37);
  assert.equal(r.protein, 3);
  assert.equal(r.servingG, 55);
  assert.equal(r.servingLabel, '2/3 cup (55g)');
  assert.equal(r.found, 4);
});

test('US panel with OCR splits and slips', () => {
  const r = parseNutritionLabel(`Nutrition Facts
Serving size 1 bar
(40g)
Calories
190
Total Fat 7 q 9%
Sat. Fat 3g 15%
Total Carb. 27g 10%
Protein 6g`);
  assert.equal(r.kcal, 190);
  assert.equal(r.fat, 7);
  assert.equal(r.carbs, 27);
  assert.equal(r.protein, 6);
  assert.equal(r.servingG, 40);
  assert.equal(r.servingLabel, '1 bar (40g)');
});

test('Zero values written as "Og"', () => {
  const r = parseNutritionLabel(`Serving size 1 can (355 mL)\nCalories 140\nTotal Fat Og 0%\nSodium 45mg 2%\nTotal Carbohydrate 39g 14%\nProtein Og`);
  assert.equal(r.fat, 0);
  assert.equal(r.protein, 0);
  assert.equal(r.carbs, 39);
  assert.equal(r.unit, 'ml');
  assert.equal(r.servingG, 355);
});

test('EU table: per 100 g column first', () => {
  const r = parseNutritionLabel(`NUTRITION
Typical values Per 100g Per serving (30g)
Energy 1550kJ/370kcal 465kJ/111kcal
Fat 8.0g 2.4g
of which saturates 1.2g 0.4g
Carbohydrate 60g 18g
of which sugars 22g 6.6g
Fibre 7.5g 2.3g
Protein 10g 3.0g
Salt 0.5g 0.15g`);
  assert.equal(r.basis, '100');
  assert.equal(r.kcal, 370);
  assert.equal(r.fat, 8);
  assert.equal(r.carbs, 60);
  assert.equal(r.protein, 10);
  assert.equal(r.servingG, 30);
});

test('Table read as a column of names then values', () => {
  const r = parseNutritionLabel(`Nutrition information
per 100 g
Energy
Fat
of which saturates
Carbohydrate
of which sugars
Protein
Salt
1980 kJ / 473 kcal
24 g
14 g
58 g
50 g
6.1 g
0.3 g`);
  assert.equal(r.basis, '100');
  assert.equal(r.kcal, 473);
  assert.equal(r.fat, 24);
  assert.equal(r.carbs, 58);
  assert.equal(r.protein, 6.1);
});

test('Canadian bilingual label', () => {
  const r = parseNutritionLabel(`Nutrition Facts
Valeur nutritive
Per 1 cup (250 mL)
pour 1 tasse (250 mL)
Calories 110 % Daily Value*
Fat / Lipides 0 g 0 %
Carbohydrate / Glucides 26 g
Sugars / Sucres 22 g 22 %
Protein / Protéines 2 g`);
  assert.equal(r.kcal, 110);
  assert.equal(r.fat, 0);
  assert.equal(r.carbs, 26);
  assert.equal(r.protein, 2);
  assert.equal(r.servingG, 250);
  assert.equal(r.unit, 'ml');
});

test('Nothing readable', () => {
  const r = parseNutritionLabel('INGREDIENTS: WHOLE GRAIN OATS, SUGAR, SALT.');
  assert.equal(r.found, 0);
});

test('Product from a per-serving label', () => {
  const p = productFromLabel({ id: 'x', name: ' Granola bar ', basis: 'serving', servingG: 40, servingLabel: '1 bar (40g)', unit: 'g', values: { kcal: 190, protein: 6, carbs: 27, fat: 7 }, now: 1 });
  assert.equal(p.barcode, 'label-x');
  assert.equal(p.name, 'Granola bar');
  assert.equal(Math.round(p.per100.kcal), 475);
  assert.equal(p.per100.protein, 15);
  assert.equal(p.edited, true);
  const q = productFromLabel({ id: 'y', name: '', basis: '100', servingG: 30, servingLabel: null, unit: 'g', values: { kcal: 370, protein: 10, carbs: 60, fat: 8 }, barcode: '5000159' });
  assert.equal(q.barcode, '5000159');
  assert.equal(q.per100.kcal, 370);
  assert.equal(q.name, 'Food from a label');
});
