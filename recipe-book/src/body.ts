// Body maths: energy needs, calorie/macro targets for a goal, and a smoothed weight trend.
//
// - BMR: Mifflin-St Jeor. Maintenance (TDEE) = BMR x activity factor.
// - 1 kg of body weight ~ 7700 kcal.
// - Daily scale weight swings 1-2 kg with water and food, so progress is
//   judged on a trend (an exponentially smoothed average), not single days.
// - Once there's enough data, the maintenance estimate is corrected using what
//   you actually ate and how your trend weight actually moved.

import { addDays, daysBetween } from './dates';
import { LogEntry, Macros } from './types';

export type Sex = 'male' | 'female';
export type Activity = 'sedentary' | 'light' | 'moderate' | 'active' | 'very';
export type Goal = 'lose' | 'cut' | 'maintain' | 'recomp' | 'leanbulk' | 'bulk';

export type Profile = {
  sex: Sex;
  birthYear: number;
  heightCm: number;
  /** Weight when the profile was saved; logged weights take over once there are some. */
  weightKg: number;
  activity: Activity;
  goal: Goal;
  /** Optional goal weight and the day to reach it. */
  targetKg?: number | null;
  targetDate?: string | null;
  /** How to show and enter weight/height. */
  units: 'metric' | 'imperial';
  /** Set the daily goals from this profile (otherwise the user's own numbers are kept). */
  autoGoals: boolean;
};

export type WeightEntry = { date: string; kg: number };

export const KCAL_PER_KG = 7700;

export const ACTIVITY: Record<Activity, { label: string; detail: string; factor: number }> = {
  sedentary: { label: 'Sedentary', detail: 'Desk job, little exercise', factor: 1.2 },
  light: { label: 'Lightly active', detail: 'Exercise 1–3 days a week', factor: 1.375 },
  moderate: { label: 'Moderately active', detail: 'Exercise 3–5 days a week', factor: 1.55 },
  active: { label: 'Very active', detail: 'Hard exercise 6–7 days a week', factor: 1.725 },
  very: { label: 'Athlete', detail: 'Physical job plus training', factor: 1.9 },
};

export const GOALS: Record<
  Goal,
  {
    label: string;
    emoji: string;
    detail: string;
    /** Calorie change from maintenance when no goal date is set, as a fraction. */
    adjust: number;
    /** Protein in g per kg of (reference) body weight. */
    proteinPerKg: number;
    /** Share of calories from fat. */
    fatShare: number;
  }
> = {
  lose: { label: 'Lose weight', emoji: '📉', detail: 'Steady fat loss at a comfortable pace', adjust: -0.2, proteinPerKg: 1.6, fatShare: 0.3 },
  cut: { label: 'Cut', emoji: '🔪', detail: 'Lose fat while keeping muscle, high protein', adjust: -0.2, proteinPerKg: 2.2, fatShare: 0.25 },
  maintain: { label: 'Maintain', emoji: '⚖️', detail: 'Stay where you are', adjust: 0, proteinPerKg: 1.6, fatShare: 0.3 },
  recomp: { label: 'Body recomp', emoji: '🔄', detail: 'Build muscle and lose fat slowly, near maintenance', adjust: -0.05, proteinPerKg: 2.2, fatShare: 0.25 },
  leanbulk: { label: 'Lean bulk', emoji: '💪', detail: 'Small surplus, build muscle with little fat', adjust: 0.1, proteinPerKg: 2.0, fatShare: 0.25 },
  bulk: { label: 'Bulk', emoji: '🏋️', detail: 'Bigger surplus, gain faster', adjust: 0.18, proteinPerKg: 1.8, fatShare: 0.25 },
};

export const ageOf = (p: Pick<Profile, 'birthYear'>, today: string) => Number(today.slice(0, 4)) - p.birthYear;

/** Resting energy (kcal/day), Mifflin-St Jeor. */
export function bmr(p: Pick<Profile, 'sex' | 'birthYear' | 'heightCm'>, kg: number, today: string): number {
  return 10 * kg + 6.25 * p.heightCm - 5 * ageOf(p, today) + (p.sex === 'male' ? 5 : -161);
}

export const formulaTdee = (p: Profile, kg: number, today: string) => bmr(p, kg, today) * ACTIVITY[p.activity].factor;

/** Lowest daily calories we'll suggest without medical supervision. */
export const calorieFloor = (sex: Sex) => (sex === 'male' ? 1500 : 1200);

/**
 * Body weight used for protein: actual weight, but capped at a BMI of 25 for
 * your height, because protein needs follow lean mass, not fat mass.
 */
export function proteinReferenceKg(heightCm: number, kg: number): number {
  const m = heightCm / 100;
  return Math.min(kg, 25 * m * m);
}

export const bmi = (heightCm: number, kg: number) => kg / (heightCm / 100) ** 2;

// ---------------------------------------------------------------------------
// Weight trend

export type TrendPoint = { date: string; kg: number; trend: number };

/**
 * Smoothed weight trend (Holt's double exponential smoothing, day by day).
 * It tracks both the level and the rate of change, so a steady loss or gain
 * doesn't make the trend lag behind, while single heavy or light days barely
 * move it. Days without a weigh-in carry the trend forward.
 */
export function weightTrend(entries: WeightEntry[], alpha = 0.2, beta = 0.05): TrendPoint[] {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const out: TrendPoint[] = [];
  if (!sorted.length) return out;
  const byDate = new Map(sorted.map((e) => [e.date, e.kg]));
  let level = sorted[0].kg;
  let slopePerDay = 0;
  out.push({ date: sorted[0].date, kg: sorted[0].kg, trend: level });
  const last = sorted[sorted.length - 1].date;
  for (let d = addDays(sorted[0].date, 1); d <= last; d = addDays(d, 1)) {
    const predicted = level + slopePerDay;
    const kg = byDate.get(d);
    if (kg == null) {
      level = predicted;
      continue;
    }
    const next = alpha * kg + (1 - alpha) * predicted;
    slopePerDay = beta * (next - level) + (1 - beta) * slopePerDay;
    // No body changes faster than ~1.5 kg a week for long; keep noise from running away.
    slopePerDay = Math.max(-0.2, Math.min(0.2, slopePerDay));
    level = next;
    out.push({ date: d, kg, trend: level });
  }
  return out;
}

/** Least-squares slope (kg per day) of points' trend values. */
function slope(points: { x: number; y: number }[]): number | null {
  if (points.length < 2) return null;
  const n = points.length;
  const mx = points.reduce((a, p) => a + p.x, 0) / n;
  const my = points.reduce((a, p) => a + p.y, 0) / n;
  const den = points.reduce((a, p) => a + (p.x - mx) ** 2, 0);
  if (!den) return null;
  return points.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / den;
}

/** Trend change in kg per week over the last `days` days (null without ~a week of data). */
export function weeklyRate(trend: TrendPoint[], today: string, days = 21): number | null {
  const recent = trend.filter((p) => daysBetween(p.date, today) <= days && p.date <= today);
  if (recent.length < 3 || daysBetween(recent[0].date, recent[recent.length - 1].date) < 6) return null;
  const s = slope(recent.map((p) => ({ x: daysBetween(recent[0].date, p.date), y: p.trend })));
  return s == null ? null : s * 7;
}

export const latestTrend = (trend: TrendPoint[]) => (trend.length ? trend[trend.length - 1].trend : null);


// ---------------------------------------------------------------------------
// Maintenance from your own data

export type MeasuredTdee = { kcal: number; days: number; loggedDays: number; avgIntake: number; trendChange: number };

/**
 * Maintenance calories implied by what you logged and how your weight actually
 * moved: average intake minus the energy stored or lost (weight change x
 * 7700 / days). The weight change comes from a straight line fitted through
 * all weigh-ins in the window, which cancels out day-to-day noise. Needs two
 * weeks and at least 8 weigh-ins, and 10 well-logged days; days where the log
 * looks incomplete (under 60% of the calorie goal) are left out.
 */
export function measuredTdee(log: LogEntry[], trend: TrendPoint[], today: string, kcalGoal: number, windowDays = 28): MeasuredTdee | null {
  const end = addDays(today, -1); // today isn't finished
  const start = addDays(end, -(windowDays - 1));
  const pts = trend.filter((p) => p.date >= start && p.date <= end);
  if (pts.length < 8) return null;
  const span = daysBetween(pts[0].date, pts[pts.length - 1].date);
  if (span < 14) return null;
  const perDay = slope(pts.map((p) => ({ x: daysBetween(start, p.date), y: p.kg })));
  if (perDay == null) return null;
  const byDay = new Map<string, number>();
  for (const e of log) if (e.date >= start && e.date <= end) byDay.set(e.date, (byDay.get(e.date) ?? 0) + e.macros.kcal);
  const good = [...byDay.values()].filter((k) => k >= kcalGoal * 0.6);
  if (good.length < 10) return null;
  const avgIntake = good.reduce((a, b) => a + b, 0) / good.length;
  return { kcal: avgIntake - perDay * KCAL_PER_KG, days: span, loggedDays: good.length, avgIntake, trendChange: perDay * span };
}

// ---------------------------------------------------------------------------
// The plan

export type Plan = {
  /** Weight the plan is based on (trend, else latest, else profile). */
  currentKg: number;
  formula: number;
  measured: MeasuredTdee | null;
  /** Maintenance used: the formula, blended toward your data as it builds up. */
  maintenance: number;
  /** How much of `maintenance` comes from your data (0..1). */
  dataWeight: number;
  /** Daily calories and macros to aim for. */
  goals: Macros;
  /** Planned change in kg per week (negative = losing). */
  plannedRate: number;
  /** Rate needed to hit the target on time, before safety limits. */
  neededRate: number | null;
  /** The target date is too aggressive, so the plan was slowed down. */
  capped: boolean;
  /** When the target is reached at the planned rate. */
  projectedDate: string | null;
  notes: string[];
};

const round = (n: number, step = 1) => Math.round(n / step) * step;

export function makePlan(p: Profile, weights: WeightEntry[], log: LogEntry[], today: string): Plan {
  const trend = weightTrend(weights);
  const currentKg = latestTrend(trend) ?? p.weightKg;
  const formula = formulaTdee(p, currentKg, today);
  const g = GOALS[p.goal];
  const notes: string[] = [];

  // Blend toward measured maintenance as data builds up (up to 80% after ~6 weeks).
  const measured = measuredTdee(log, trend, today, formula * (1 + g.adjust));
  const dataWeight = measured ? Math.min(0.8, 0.3 + (measured.loggedDays - 10) / 40) : 0;
  const maintenance = measured ? formula * (1 - dataWeight) + measured.kcal * dataWeight : formula;

  // Daily calorie change: from the goal date if there is one, else the goal's default.
  const losing = p.goal === 'lose' || p.goal === 'cut' || p.goal === 'recomp';
  const gaining = p.goal === 'leanbulk' || p.goal === 'bulk';
  let delta = maintenance * g.adjust;
  let neededRate: number | null = null;
  let capped = false;
  const target = p.targetKg && p.goal !== 'maintain' ? p.targetKg : null;
  const toGo = target != null ? target - currentKg : null;
  const wrongWay = toGo != null && ((losing && toGo > 0.2) || (gaining && toGo < -0.2));
  if (wrongWay) notes.push(`Your goal weight is ${toGo! > 0 ? 'above' : 'below'} your current weight, which doesn't match “${g.label}”, so it's ignored.`);
  if (target != null && !wrongWay && Math.abs(toGo!) < 0.3) notes.push('You’re at your goal weight. Consider switching to Maintain.');
  if (target != null && !wrongWay && Math.abs(toGo!) >= 0.3 && p.targetDate && p.targetDate > today) {
    const days = daysBetween(today, p.targetDate);
    neededRate = (toGo! / days) * 7;
    delta = (toGo! * KCAL_PER_KG) / days;
  }

  // Safety limits: lose at most 1% of body weight a week, gain at most 0.5%,
  // and never below the calorie floor.
  const maxLoss = -0.01 * currentKg * (KCAL_PER_KG / 7);
  const maxGain = 0.005 * currentKg * (KCAL_PER_KG / 7);
  if (delta < maxLoss) {
    delta = maxLoss;
    capped = true;
  }
  if (delta > maxGain) {
    delta = maxGain;
    capped = true;
  }
  let kcal = maintenance + delta;
  const floor = calorieFloor(p.sex);
  if (kcal < floor) {
    kcal = floor;
    capped = true;
  }
  if (capped && neededRate != null) notes.push('Reaching your goal by that date would mean losing or gaining faster than is healthy, so the plan uses a safer pace. See the projected date.');
  else if (capped) notes.push(`Calories are kept at or above ${floor} kcal a day.`);
  const plannedRate = ((kcal - maintenance) / KCAL_PER_KG) * 7;

  let projectedDate: string | null = null;
  if (target != null && !wrongWay && Math.abs(toGo!) >= 0.3 && Math.abs(plannedRate) > 0.02 && Math.sign(plannedRate) === Math.sign(toGo!)) {
    projectedDate = addDays(today, Math.ceil((toGo! / plannedRate) * 7));
  }

  // Macros: protein by reference weight, fat as a share (at least 0.6 g/kg), carbs the rest.
  const refKg = proteinReferenceKg(p.heightCm, currentKg);
  const protein = round(g.proteinPerKg * refKg, 5);
  const fat = round(Math.max((kcal * g.fatShare) / 9, 0.6 * currentKg), 1);
  const carbs = Math.max(0, round((kcal - protein * 4 - fat * 9) / 4, 5));
  if (refKg < currentKg - 1) notes.push(`Protein is based on ${refKg.toFixed(0)} kg (a healthy weight for your height), since protein needs follow muscle, not total weight.`);

  return {
    currentKg,
    formula,
    measured,
    maintenance,
    dataWeight,
    goals: { kcal: round(kcal, 10), protein, carbs, fat },
    plannedRate,
    neededRate,
    capped,
    projectedDate,
    notes,
  };
}

// ---------------------------------------------------------------------------
// Units

export const KG_PER_LB = 0.45359237;
export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const lbToKg = (lb: number) => lb * KG_PER_LB;
export const cmToFtIn = (cm: number) => {
  const totalIn = cm / 2.54;
  let ft = Math.floor(totalIn / 12);
  let inch = Math.round(totalIn - ft * 12);
  if (inch === 12) {
    ft++;
    inch = 0;
  }
  return { ft, inch };
};
export const ftInToCm = (ft: number, inch: number) => (ft * 12 + inch) * 2.54;

export const formatWeight = (kg: number, units: Profile['units'], digits = 1) =>
  units === 'imperial' ? `${kgToLb(kg).toFixed(digits)} lb` : `${kg.toFixed(digits)} kg`;

/** "-0.5 kg/week" style. */
export const formatRate = (kgPerWeek: number, units: Profile['units']) => {
  const v = units === 'imperial' ? kgToLb(kgPerWeek) : kgPerWeek;
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2).replace(/0$/, '')} ${units === 'imperial' ? 'lb' : 'kg'}/week`;
};
