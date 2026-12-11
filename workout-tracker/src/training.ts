// Training logic: rep schemes per goal, next-session targets from history,
// muscle recovery, which routine to do next, and calories burned.

import { Activity, activityLoad } from './activities';
import { addDays, daysBetween, fromKey } from './dates';
import { isBodyweight, MAIN_MUSCLES, MUSCLE_LABEL } from './exercises';
import { Exercise, ExerciseLog, Feel, Goal, Muscle, Profile, Routine, RoutineExercise, SetLog, Workout } from './types';
import { formatWeightUnit, fromShown, roundLoad, step, Units } from './units';

// ---------------------------------------------------------------------------
// Goals

export const GOALS: Record<Goal, { label: string; emoji: string; detail: string; compound: [number, number]; isolation: [number, number]; sets: number; rest: number; why: string }> = {
  muscle: {
    label: 'Build muscle',
    emoji: '💪',
    detail: 'Moderate weights, 6–15 reps',
    compound: [6, 10],
    isolation: [10, 15],
    sets: 3,
    rest: 90,
    why: 'Muscle grows best from lots of hard sets in the 6–15 rep range, finishing 1–2 reps short of failure, with weight added over time.',
  },
  strength: {
    label: 'Get stronger',
    emoji: '🏋️',
    detail: 'Heavy, 4–6 reps, longer rest',
    compound: [4, 6],
    isolation: [8, 12],
    sets: 4,
    rest: 150,
    why: 'Strength comes from heavy, low-rep work on the big lifts with full rest between sets.',
  },
  fat_loss: {
    label: 'Lose fat',
    emoji: '🔥',
    detail: 'Keep lifting heavy, shorter rest',
    compound: [8, 12],
    isolation: [12, 15],
    sets: 3,
    rest: 60,
    why: 'Fat loss is mostly diet. Lifting reasonably heavy keeps your muscle while you’re in a calorie deficit; shorter rests burn a bit more.',
  },
  maintain: {
    label: 'Maintain',
    emoji: '⚖️',
    detail: 'Keep strength and muscle with less work',
    compound: [6, 10],
    isolation: [10, 15],
    sets: 2,
    rest: 90,
    why: 'Keeping muscle takes much less volume than building it: a couple of hard sets per exercise is enough.',
  },
  endurance: {
    label: 'Endurance & tone',
    emoji: '🏃',
    detail: 'Lighter weights, 15–20 reps, short rest',
    compound: [12, 15],
    isolation: [15, 20],
    sets: 3,
    rest: 45,
    why: 'Higher reps with short rest build muscular endurance and conditioning.',
  },
};

export type Scheme = { sets: number; repMin: number; repMax: number; restSec: number };

/** Sets, reps and rest for an exercise in a routine, from the routine or the goal. */
export function schemeFor(re: Pick<RoutineExercise, 'sets' | 'repMin' | 'repMax' | 'restSec'> | null, ex: Exercise | undefined, goal: Goal): Scheme {
  const g = GOALS[goal];
  const [lo, hi] = ex?.mechanic === 'isolation' ? g.isolation : g.compound;
  return {
    sets: re?.sets ?? g.sets,
    repMin: re?.repMin ?? lo,
    repMax: re?.repMax ?? hi,
    restSec: re?.restSec ?? (ex?.mechanic === 'isolation' ? Math.round(g.rest * 0.75) : g.rest),
  };
}

// ---------------------------------------------------------------------------
// History

export type Session = { date: string; sets: SetLog[]; repMin: number; repMax: number; feel?: Feel | null };

/** Past sessions of an exercise (finished workouts, newest first). */
export function exerciseHistory(workouts: Workout[], exerciseId: string): Session[] {
  return workouts
    .filter((w) => w.endedAt)
    .sort((a, b) => b.startedAt - a.startedAt)
    .flatMap((w) =>
      w.exercises
        .filter((e) => e.exerciseId === exerciseId)
        .map((e) => ({ date: w.date, sets: e.sets.filter((s) => s.done && !s.warmup && s.reps), repMin: e.repMin, repMax: e.repMax, feel: e.feel ?? null })),
    )
    .filter((s) => s.sets.length);
}

/** Estimated one-rep max (Epley). */
export const e1rm = (weight: number, reps: number) => (reps <= 1 ? weight : weight * (1 + reps / 30));

export function bestSet(sets: SetLog[]): SetLog | null {
  let best: SetLog | null = null;
  for (const s of sets) if (s.weight && s.reps && (!best || e1rm(s.weight, s.reps) > e1rm(best.weight!, best.reps!))) best = s;
  return best;
}

export const volumeOf = (sets: SetLog[]) => sets.reduce((a, s) => a + (s.done && !s.warmup ? (s.weight ?? 0) * (s.reps ?? 0) : 0), 0);

// ---------------------------------------------------------------------------
// Next targets (double progression)

export type Suggestion = {
  targets: { weight: number | null; reps: number }[];
  /** Short reason shown under the exercise. */
  advice: string;
  /** "Last time: 3 × 10 @ 25 lb". */
  last: string | null;
  kind: 'first' | 'increase' | 'repeat' | 'more-reps' | 'deload' | 'comeback' | 'bodyweight';
};

const summarize = (sets: SetLog[], u: Units) => {
  const ws = [...new Set(sets.map((s) => s.weight))];
  const reps = sets.map((s) => s.reps).join(', ');
  return ws.length === 1 ? `${sets.length} sets × ${reps} @ ${formatWeightUnit(ws[0], u)}` : sets.map((s) => `${s.reps} @ ${formatWeightUnit(s.weight, u)}`).join(', ');
};

/**
 * What to aim for today. Double progression: stay at a weight until every set
 * reaches the top of the rep range, then add the smallest jump and go back to
 * the bottom of the range. Missing the bottom of the range two sessions in a
 * row drops the weight ~10%. After two+ weeks off, start ~10% lighter.
 */
export function suggest(history: Session[], ex: Exercise | undefined, scheme: Scheme, units: Units, today: string): Suggestion {
  const { sets, repMin, repMax } = scheme;
  const equipment = ex?.equipment ?? null;
  const fill = (weight: number | null, reps: number) => Array.from({ length: sets }, () => ({ weight, reps }));
  const last = history[0];
  if (!last) {
    const bw = isBodyweight(ex);
    return {
      targets: fill(null, bw ? repMin : repMax),
      advice: bw
        ? `First time: do as many good reps as you can, up to ${repMax}, and we'll build from there.`
        : `First time: pick a weight you could lift about ${repMax + 2} times. Do ${repMin}–${repMax} reps, stopping with 1–2 left in the tank.${equipment === 'dumbbell' ? ' Log the weight of one dumbbell.' : ''}`,
      last: null,
      kind: 'first',
    };
  }
  const lastText = summarize(last.sets, units);
  const daysOff = daysBetween(last.date, today);

  // Bodyweight: progress reps, one more per set than last time.
  if (last.sets.every((s) => !s.weight)) {
    const reps = last.sets.map((s) => s.reps ?? 0);
    const allTop = reps.every((r) => r >= repMax);
    const add = last.feel === 'easy' ? 2 : last.feel === 'hard' ? 0 : 1;
    const targets = Array.from({ length: sets }, (_, i) => {
      const prev = reps[i] ?? reps[reps.length - 1] ?? repMin;
      return { weight: null, reps: daysOff > 14 ? Math.max(1, prev - 2) : Math.max(last.feel === 'hard' ? 1 : repMin, prev + add) };
    });
    return {
      targets,
      advice: daysOff > 14
        ? 'Back after a break: ease in a couple of reps under last time.'
        : last.feel === 'easy'
          ? 'Felt easy last time, so two more reps per set. Try the harder version (⋯ menu) when this gets easy too.'
          : last.feel === 'hard'
            ? 'Felt tough last time: match those reps with good form before adding more.'
            : allTop
          ? `You're past ${repMax} reps on every set. Keep adding reps, slow the lowering to 3 seconds, or hold a weight to make it harder.`
          : 'Beat last time by a rep on each set.',
      last: lastText,
      kind: 'bodyweight',
    };
  }

  // Working weight = heaviest weight used for most sets.
  const counts = new Map<number, number>();
  for (const s of last.sets) if (s.weight) counts.set(s.weight, (counts.get(s.weight) ?? 0) + 1);
  const w = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
  const atW = last.sets.filter((s) => s.weight === w);
  const minReps = Math.min(...atW.map((s) => s.reps ?? 0));
  const repsAtW = atW.map((s) => s.reps ?? 0);
  const enoughSets = atW.length >= Math.min(sets, 2);

  if (daysOff > 14) {
    const nw = roundLoad(w * 0.9, equipment, units);
    return { targets: fill(nw, repMin), advice: `${daysOff} days since last time, so start about 10% lighter and work back up.`, last: lastText, kind: 'comeback' };
  }
  if (enoughSets && minReps >= repMax && last.feel === 'hard') {
    return {
      targets: fill(w, repMax),
      advice: `You hit ${repMax} reps but it felt hard, so stay at ${formatWeightUnit(w, units)} until it feels solid. Then the weight goes up.`,
      last: lastText,
      kind: 'repeat',
    };
  }
  if ((enoughSets && minReps >= repMax) || (last.feel === 'easy' && minReps >= repMin)) {
    // The smallest jump available (one dumbbell size / plate pair).
    const jump = fromShown(step(equipment, units), units);
    let nw = roundLoad(w + jump, equipment, units);
    if (nw <= w + 0.01) nw = w + jump;
    return {
      targets: fill(nw, repMin),
      advice:
        minReps >= repMax
          ? `You got ${repMax} reps on every set last time, so go up to ${formatWeightUnit(nw, units)} and aim for ${repMin}+ reps.`
          : `Felt easy last time, so go up to ${formatWeightUnit(nw, units)} and aim for ${repMin}+ reps.`,
      last: lastText,
      kind: 'increase',
    };
  }
  if (minReps >= repMin) {
    // Aim one more rep on each set than last time, capped at the top of the range.
    const targets = Array.from({ length: sets }, (_, i) => ({ weight: w, reps: Math.min(repMax, (repsAtW[i] ?? repsAtW[repsAtW.length - 1] ?? repMin) + 1) }));
    return {
      targets,
      advice: `Same weight; beat last time by a rep per set. When every set reaches ${repMax}, the weight goes up.`,
      last: lastText,
      kind: 'more-reps',
    };
  }
  // Below the range. Twice in a row at this weight -> lighten.
  const prev = history[1];
  const prevStalled = last.feel === 'hard' || (!!prev && prev.sets.some((s) => s.weight === w) && Math.min(...prev.sets.filter((s) => s.weight === w).map((s) => s.reps ?? 0)) < repMin);
  if (prevStalled) {
    const nw = roundLoad(w * 0.9, equipment, units);
    return {
      targets: fill(nw, repMax),
      advice: `${last.feel === 'hard' ? 'Too hard last time' : 'Two sessions'} under ${repMin} reps at ${formatWeightUnit(w, units)}. Drop to ${formatWeightUnit(nw, units)}, own the full range, and build back up.`,
      last: lastText,
      kind: 'deload',
    };
  }
  return {
    targets: fill(w, repMin),
    advice: `Stay at ${formatWeightUnit(w, units)} and aim for at least ${repMin} reps on each set.`,
    last: lastText,
    kind: 'repeat',
  };
}

// ---------------------------------------------------------------------------
// Warm-up sets

export type WarmupSet = { weight: number; reps: number };

/**
 * Lighter ramp-up sets before the working weight, so the first real set isn't
 * a shock. More for heavy barbell lifts, fewer for dumbbells and machines,
 * none for light weights or bodyweight. `warm` = the same muscles were
 * already worked earlier in this session, so one feeler set (or none) is enough.
 * Weights are rounded to what you can actually load, in kg.
 */
export function warmupSets(workKg: number | null, ex: Exercise | undefined, units: Units, opts: { warm?: boolean } = {}): WarmupSet[] {
  if (!ex || workKg == null || workKg <= 0 || isBodyweight(ex)) return [];
  const eq = ex.equipment;
  const compound = ex.mechanic === 'compound';
  const warm = !!opts.warm;
  let plan: [number, number][] = []; // [fraction of working weight, reps]
  let bar: number | null = null;
  if (eq === 'barbell' && compound) {
    bar = units === 'imperial' ? fromShown(45, units) : 20;
    if (workKg <= bar * 1.3) return [];
    plan = workKg < 60 ? [[0, 10], [0.6, 5]] : workKg < 100 ? [[0, 10], [0.5, 5], [0.75, 3]] : [[0, 10], [0.45, 5], [0.65, 3], [0.85, 2]];
    // Already warm: just the top ramp set or two.
    if (warm) plan = plan.slice(workKg >= 100 ? -2 : -1);
  } else if (!compound) {
    // Isolation moves: one light set, only if these muscles are still cold.
    if (warm || workKg < 8) return [];
    plan = [[0.5, 10]];
  } else if (eq === 'dumbbell' || eq === 'kettlebells') {
    if (workKg < 8) return [];
    plan = workKg < 20 ? [[0.6, 8]] : [[0.5, 8], [0.75, 4]];
    if (warm) plan = workKg < 20 ? [] : [[0.75, 3]];
  } else {
    // Machines, cables and anything else loaded.
    if (workKg < 15) return [];
    plan = workKg < 60 ? [[0.5, 8]] : [[0.5, 8], [0.75, 4]];
    if (warm) plan = workKg < 60 ? [] : [[0.75, 3]];
  }
  const out: WarmupSet[] = [];
  for (const [f, reps] of plan) {
    const w = f === 0 && bar != null ? bar : Math.max(bar ?? 0, roundLoad(workKg * f, eq, units));
    // Skip ramp sets that round up to the working weight or repeat the previous one.
    if (w >= workKg - 0.01 || (out.length && w <= out[out.length - 1].weight + 0.01)) continue;
    out.push({ weight: w, reps });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Muscle recovery

/** Hours for fatigue from a set to fall by ~63%. Bigger muscles take longer. */
const RECOVERY_HOURS: Partial<Record<Muscle, number>> = { quadriceps: 40, hamstrings: 40, glutes: 36, 'lower back': 40, chest: 32, lats: 32, 'middle back': 30 };

/**
 * How recovered each muscle is (0 = just trained hard, 1 = fresh). Each hard
 * set adds fatigue (full for the main muscles, half for helpers), which fades
 * exponentially. Readiness = exp(-fatigue / 4.5): roughly 25% the day after
 * a 12-set leg day, ~50% after two days and ~70% after three.
 */
const FATIGUE_SCALE = 4.5;

export function muscleRecovery(workouts: Workout[], library: Map<string, Exercise>, now: number, activities: Activity[] = []): Record<Muscle, number> {
  const fatigue: Partial<Record<Muscle, number>> = {};
  // Hikes, runs, rides… add fatigue the same way, fading at the same rate.
  for (const a of activities) {
    const hours = (now - a.endedAt) / 3_600_000;
    if (hours > 24 * 7 || hours < -1) continue;
    for (const [m, load] of Object.entries(activityLoad(a)) as [Muscle, number][]) {
      const tau = RECOVERY_HOURS[m] ?? 26;
      fatigue[m] = (fatigue[m] ?? 0) + load * Math.exp(-Math.max(0, hours) / tau);
    }
  }
  for (const w of workouts) {
    const end = w.endedAt ?? now;
    const hours = (now - end) / 3_600_000;
    if (hours > 24 * 7 || hours < -1) continue;
    for (const e of w.exercises) {
      const ex = library.get(e.exerciseId);
      if (!ex) continue;
      const done = e.sets.filter((s) => s.done && !s.warmup).length;
      if (!done) continue;
      const add = (m: Muscle, f: number) => {
        const tau = RECOVERY_HOURS[m] ?? 26;
        fatigue[m] = (fatigue[m] ?? 0) + done * f * Math.exp(-Math.max(0, hours) / tau);
      };
      for (const m of ex.primary) add(m, 1);
      for (const m of ex.secondary) add(m, 0.4);
    }
  }
  const out = {} as Record<Muscle, number>;
  for (const m of Object.keys(MUSCLE_LABEL) as Muscle[]) out[m] = Math.exp(-(fatigue[m] ?? 0) / FATIGUE_SCALE);
  return out;
}

/** Muscles a routine works, weighted by sets (main muscles count fully, helpers 40%). */
export function routineMuscles(r: Routine, library: Map<string, Exercise>): Map<Muscle, number> {
  const m = new Map<Muscle, number>();
  for (const re of r.exercises) {
    const ex = library.get(re.exerciseId);
    if (!ex) continue;
    for (const p of ex.primary) m.set(p, (m.get(p) ?? 0) + re.sets);
    for (const s of ex.secondary) m.set(s, (m.get(s) ?? 0) + re.sets * 0.4);
  }
  return m;
}

export type Recommendation = {
  routine: Routine | null;
  /** Readiness of each routine 0..1, best first. */
  ranked: { routine: Routine; score: number; readiness: number; lastDone: string | null; reasons: string[] }[];
  rest: boolean;
  headline: string;
};

/**
 * Which routine to do today: the one whose muscles are most recovered, with a
 * nudge toward routines you haven't done for a while and toward the next one in
 * your usual order. Suggests a rest day when you've trained several days in a
 * row or everything is still sore.
 */
export function recommend(routines: Routine[], workouts: Workout[], library: Map<string, Exercise>, today: string, now: number, daysPerWeek = 4, activities: Activity[] = []): Recommendation {
  const finished = workouts.filter((w) => w.endedAt).sort((a, b) => b.startedAt - a.startedAt);
  const recovery = muscleRecovery(finished, library, now, activities);
  const doneToday = finished.some((w) => w.date === today);
  let streakDays = 0;
  for (let d = addDays(today, -1); finished.some((w) => w.date === d); d = addDays(d, -1)) streakDays++;

  // Usual order: the routine after the most recent one, in list order.
  const lastRoutine = finished.find((w) => w.routineId)?.routineId;
  const lastIdx = routines.findIndex((r) => r.id === lastRoutine);
  const nextInOrder = lastIdx >= 0 ? routines[(lastIdx + 1) % routines.length] : null;

  const ranked = routines
    .map((r) => {
      const muscles = routineMuscles(r, library);
      let total = 0;
      let weighted = 0;
      for (const [m, w] of muscles) {
        total += w;
        weighted += w * recovery[m];
      }
      const readiness = total ? weighted / total : 1;
      const lastDone = finished.find((w) => w.routineId === r.id)?.date ?? null;
      const days = lastDone ? daysBetween(lastDone, today) : 14;
      let score = readiness + Math.min(0.25, days * 0.04);
      if (nextInOrder?.id === r.id) score += 0.15;
      const reasons: string[] = [];
      const sore = [...muscles.entries()].filter(([m, w]) => w >= 2 && recovery[m] < 0.6).map(([m]) => MUSCLE_LABEL[m]);
      if (sore.length) reasons.push(`${sore.slice(0, 3).join(', ')} still recovering`);
      else reasons.push(`${Math.round(readiness * 100)}% recovered`);
      if (lastDone) reasons.push(`last done ${days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`}`);
      else reasons.push('not done yet');
      if (nextInOrder?.id === r.id) reasons.push('next in your rotation');
      return { routine: r, score, readiness, lastDone, reasons };
    })
    .sort((a, b) => b.score - a.score);

  const best = ranked[0];
  const maxStreak = daysPerWeek >= 6 ? 6 : daysPerWeek >= 5 ? 4 : 3;
  // Calendar week, Monday to Sunday.
  const weekStart = addDays(today, -((fromKey(today).getDay() + 6) % 7));
  const thisWeek = finished.filter((w) => w.date >= weekStart && w.date <= today).length;
  let rest = false;
  let headline = '';
  if (!routines.length) headline = 'Add a routine to get suggestions.';
  else if (doneToday) {
    rest = true;
    headline = 'You’ve trained today. Nice work. Recover, eat some protein, sleep well.';
  } else if (streakDays >= maxStreak) {
    rest = true;
    headline = `${streakDays} days in a row. A rest day helps you come back stronger.`;
  } else if (best && best.readiness < 0.45) {
    rest = true;
    headline = 'Your muscles are still recovering. Consider a rest day, a walk or mobility work.';
  } else if (thisWeek >= daysPerWeek) {
    headline = `You've hit your ${daysPerWeek} workouts this week. Anything more is a bonus. ${best.routine.name} is the freshest option.`;
  } else headline = `${best.routine.name} is your best bet today: ${best.reasons.join(', ')}.`;
  return { routine: rest || !best ? null : best.routine, ranked, rest, headline };
}

export const recoveryList = (r: Record<Muscle, number>) => MAIN_MUSCLES.map((m) => ({ muscle: m, label: MUSCLE_LABEL[m], value: r[m] }));

// ---------------------------------------------------------------------------
// Calories

/** Resting energy per day: Katch-McArdle with body fat, else Mifflin-St Jeor. */
export function restingKcal(p: Profile, today: string): number | null {
  if (p.measuredBmr) return p.measuredBmr;
  if (!p.weightKg) return null;
  if (p.bodyFatPct) return 370 + 21.6 * p.weightKg * (1 - p.bodyFatPct / 100);
  if (!p.heightCm || !p.birthYear) return null;
  const age = Number(today.slice(0, 4)) - p.birthYear;
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * age + (p.sex === 'male' ? 5 : -161);
}

export const activeMinutes = (w: Workout, now = Date.now()) => Math.max(1, Math.min(240, ((w.endedAt ?? now) - w.startedAt) / 60000));

/**
 * Estimated calories burned in a workout.
 *
 * - With an average heart rate (from a watch): Keytel et al. (2005) equation.
 * - Otherwise: METs for resistance training from the Compendium of Physical
 *   Activities (3.5 light / 5.0 moderate / 6.0 vigorous, picked from how
 *   densely you trained), scaled by your own resting metabolism when we know
 *   it ("corrected METs"), else by body weight.
 */
export function workoutCalories(w: Workout, p: Profile | null, today: string, now = Date.now()): { kcal: number; method: string } | null {
  const minutes = activeMinutes(w, now);
  const kg = p?.weightKg ?? null;
  const age = p?.birthYear ? Number(today.slice(0, 4)) - p.birthYear : null;
  if (w.avgHr && kg && age) {
    const hr = w.avgHr;
    const perMin =
      p!.sex === 'male' ? (-55.0969 + 0.6309 * hr + 0.1988 * kg + 0.2017 * age) / 4.184 : (-20.4022 + 0.4472 * hr - 0.1263 * kg + 0.074 * age) / 4.184;
    if (perMin > 0) return { kcal: Math.round(perMin * minutes), method: 'heart rate' };
  }
  const sets = w.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done && !s.warmup).length, 0);
  if (!sets) return null;
  const density = sets / minutes; // sets per minute
  const met = density >= 0.4 ? 6 : density >= 0.25 ? 5 : 3.5;
  const rmr = p ? restingKcal(p, today) : null;
  if (rmr) return { kcal: Math.round(met * (rmr / 1440) * minutes), method: `${met} METs × your resting rate` };
  if (kg) return { kcal: Math.round((met * 3.5 * kg * minutes) / 200), method: `${met} METs × body weight` };
  return { kcal: Math.round((met * 3.5 * 75 * minutes) / 200), method: `${met} METs (add your weight in Profile for accuracy)` };
}

// ---------------------------------------------------------------------------
// Personal records

export type PR = { exerciseId: string; kind: 'e1rm' | 'weight' | 'reps'; value: number; set: SetLog };

/** New records set in `w` compared with all earlier finished workouts. */
export function newRecords(w: Workout, earlier: Workout[]): PR[] {
  const out: PR[] = [];
  for (const e of w.exercises) {
    const prev = earlier.filter((x) => x.endedAt && x.startedAt < w.startedAt).flatMap((x) => x.exercises.filter((y) => y.exerciseId === e.exerciseId).flatMap((y) => y.sets.filter((s) => s.done && !s.warmup)));
    if (!prev.length) continue;
    const done = e.sets.filter((s) => s.done && !s.warmup && s.reps);
    const best = bestSet(done);
    const prevBest = bestSet(prev);
    if (best && prevBest && e1rm(best.weight!, best.reps!) > e1rm(prevBest.weight!, prevBest.reps!) + 0.01) out.push({ exerciseId: e.exerciseId, kind: 'e1rm', value: e1rm(best.weight!, best.reps!), set: best });
    else if (!best) {
      const reps = Math.max(0, ...done.map((s) => s.reps ?? 0));
      const prevReps = Math.max(0, ...prev.map((s) => s.reps ?? 0));
      if (reps > prevReps) out.push({ exerciseId: e.exerciseId, kind: 'reps', value: reps, set: done.find((s) => s.reps === reps)! });
    }
  }
  return out;
}

export type { ExerciseLog };
