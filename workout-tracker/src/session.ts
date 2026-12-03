// Starting a workout: each exercise gets today's targets from your history and goal.

import { Location, weightLimit } from './equipment';
import { exerciseHistory, schemeFor, suggest, Suggestion } from './training';
import { Exercise, ExerciseLog, Goal, newId, Routine, RoutineExercise, Workout } from './types';
import { formatWeightUnit, Units } from './units';

/**
 * Your heaviest dumbbell caps the suggestion. Past it, progress comes from
 * more reps and harder reps (slower lowering, pauses) at that weight.
 */
export function capToEquipment(s: Suggestion, limitKg: number | null, repMax: number, units: Units): Suggestion {
  if (limitKg == null || !s.targets.some((t) => t.weight != null && t.weight > limitKg + 0.01)) return s;
  const max = formatWeightUnit(limitKg, units);
  return {
    ...s,
    targets: s.targets.map((t) => (t.weight != null && t.weight > limitKg + 0.01 ? { weight: limitKg, reps: Math.max(t.reps, repMax) } : t)),
    advice: `${s.last ? `Last time: ${s.last}. ` : ''}You've outgrown your heaviest dumbbells (${max}). Stay at ${max} and keep progressing: push past ${repMax} reps, lower for 3 seconds, pause at the bottom, or switch to a one-arm/one-leg version.`,
    last: null,
    kind: 'repeat',
  };
}

type Ctx = { workouts: Workout[]; goal: Goal; units: Units; today: string; name?: string; location?: Location | null };

export function exerciseLog(re: RoutineExercise | null, ex: Exercise, ctx: Ctx): ExerciseLog {
  const scheme = schemeFor(re, ex, ctx.goal);
  const s = capToEquipment(suggest(exerciseHistory(ctx.workouts, ex.id), ex, scheme, ctx.units, ctx.today), weightLimit(ex, ctx.location ?? null), scheme.repMax, ctx.units);
  return {
    id: newId(),
    exerciseId: ex.id,
    name: ctx.name ?? re?.name ?? ex.name,
    // Pre-fill each set with the target so you can just tick it off.
    sets: s.targets.map((tg) => ({ id: newId(), weight: tg.weight, reps: tg.reps, done: false, target: tg })),
    repMin: scheme.repMin,
    repMax: scheme.repMax,
    restSec: scheme.restSec,
    note: re?.note ?? '',
    group: re?.group ?? null,
    advice: [s.last ? `Last time: ${s.last}.` : null, s.advice].filter(Boolean).join(' '),
  };
}

export function startWorkout(routine: Routine | null, byId: Map<string, Exercise>, ctx: Ctx & { now?: number }): Workout {
  const exercises = (routine?.exercises ?? [])
    .map((re) => {
      const ex = byId.get(re.exerciseId);
      return ex ? exerciseLog(re, ex, ctx) : null;
    })
    .filter((x): x is ExerciseLog => !!x);
  return {
    id: newId(),
    routineId: routine?.id || null,
    name: routine?.name ?? 'Workout',
    date: ctx.today,
    startedAt: ctx.now ?? Date.now(),
    endedAt: null,
    exercises,
    notes: '',
  };
}

/** Swaps an exercise in a running workout for another (e.g. an alternative), with fresh targets. */
export function swapExercise(w: Workout, logId: string, ex: Exercise, ctx: Ctx): Workout {
  return {
    ...w,
    exercises: w.exercises.map((e) =>
      e.id !== logId ? e : { ...exerciseLog({ id: '', exerciseId: ex.id, name: ex.name, sets: e.sets.length, repMin: e.repMin, repMax: e.repMax, restSec: e.restSec, note: e.note, alternatives: [], group: e.group }, ex, ctx), id: e.id },
    ),
  };
}

/** e1RM per session for charts (oldest first). */
export function progressSeries(workouts: Workout[], exerciseId: string): { date: string; best: number; volume: number; topWeight: number | null; topReps: number }[] {
  return workouts
    .filter((w) => w.endedAt)
    .sort((a, b) => a.startedAt - b.startedAt)
    .flatMap((w) =>
      w.exercises
        .filter((e) => e.exerciseId === exerciseId)
        .map((e) => {
          const sets = e.sets.filter((s) => s.done && !s.warmup && s.reps);
          if (!sets.length) return null;
          const scored = sets.map((s) => ({ s, v: s.weight ? s.weight * (1 + (s.reps ?? 0) / 30) : s.reps ?? 0 }));
          const top = scored.sort((a, b) => b.v - a.v)[0];
          return { date: w.date, best: top.v, volume: sets.reduce((a, s) => a + (s.weight ?? 0) * (s.reps ?? 0), 0), topWeight: top.s.weight, topReps: top.s.reps ?? 0 };
        })
        .filter((x): x is NonNullable<typeof x> => !!x),
    );
}
