import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { balanceNotes, BodyScan, LB, parseScanText, scanChange } from '../src/bodyScan';
import { restingKcal } from '../src/training';
import { Profile } from '../src/types';

const kg = (lb: number) => Math.round(lb * LB * 100) / 100;

test('reads a body composition report from messy OCR text', () => {
  const r = parseScanText(readFileSync(join(__dirname, 'fixtures/scan-ocr.txt'), 'utf8'));
  const s = r.scan;
  assert.equal(r.date, '2026-03-14');
  assert.equal(r.from, 'Fit Profile');
  assert.equal(s.weightKg, kg(152.6)); // not the chart axis ticks (55 85 115…)
  assert.equal(s.skeletalMuscleKg, kg(61.3)); // label split across cells
  assert.equal(s.leanMassKg, kg(106));
  assert.equal(s.bmr, 1402);
  assert.equal(s.metabolicAge, 37);
  assert.equal(s.visceralFat, 5);
  assert.equal(s.waterPct, 52.1);
  assert.equal(s.waistHip, 0.84);
  // Fat mass from weight − lean mass, body fat % from that.
  assert.ok(Math.abs(s.fatMassKg! - kg(46.6)) < 0.3, String(s.fatMassKg));
  assert.ok(Math.abs(s.bodyFatPct! - 30.5) < 0.3, String(s.bodyFatPct));
  // Muscle by body part: arms first, trunk biggest, legs next (segmental fat values ignored).
  assert.deepEqual(s.lean, { armL: kg(5.4), armR: kg(5.0), trunk: kg(45.1), legL: kg(17.9), legR: kg(18.1) });
});

test('reports in kg and clean text', () => {
  const r = parseScanText('Weight (kg) 72.5\nPBF 18.2 %\nSkeletal Muscle Mass 33.1 kg\nBMR 1650 kcal\nVisceral Fat Level 7\n2026-05-02 InBody');
  assert.equal(r.scan.weightKg, 72.5);
  assert.equal(r.scan.bodyFatPct, 18.2);
  assert.equal(r.scan.skeletalMuscleKg, 33.1);
  assert.equal(r.scan.bmr, 1650);
  assert.equal(r.scan.visceralFat, 7);
  assert.equal(r.date, '2026-05-02');
  assert.equal(r.from, 'InBody');
  assert.equal(parseScanText('hello').found, 0);
});

const scan = (date: string, w: number, fat: number, muscle: number, lean: BodyScan['lean'] = null): BodyScan => ({
  id: date, date, weightKg: w, bodyFatPct: fat, fatMassKg: Math.round(w * fat) / 100, skeletalMuscleKg: muscle, leanMassKg: null, bmr: null, visceralFat: null, waterPct: null, metabolicAge: null, waistHip: null, lean, source: 'manual', from: null,
});

test('progress between scans, balance and measured BMR', () => {
  const list = [scan('2026-01-01', 84, 20, 40), scan('2026-02-01', 83, 18.5, 40.6), scan('2026-03-01', 82.5, 17, 41.2, { armL: 3.4, armR: 3.8, trunk: 28, legL: 10.7, legR: 10.8 })];
  const c = scanChange(list)!;
  assert.equal(c.from, '2026-02-01');
  assert.equal(c.muscle, 0.6);
  assert.equal(c.bodyFat, -1.5);
  const all = scanChange(list, 'first')!;
  assert.equal(all.muscle, 1.2);
  assert.ok(all.fat! < -2);
  assert.equal(scanChange([list[0]]), null);
  const notes = balanceNotes(list[2]);
  assert.equal(notes.length, 1);
  assert.match(notes[0], /left arm has 11% less muscle/);
  const p = { weightKg: 82.5, bodyFatPct: 17, heightCm: 185, birthYear: 1994, sex: 'male' } as Profile;
  assert.equal(restingKcal({ ...p, measuredBmr: 1838 }, '2026-12-04'), 1838);
  assert.ok(restingKcal(p, '2026-12-04')! > 1500);
});
