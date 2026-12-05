// Builds a workout for today from what's rested, what's been neglected this
// week, your goal, and the equipment where you are.

import type { Activity } from './activities';
import { addDays, daysBetween, fromKey } from './dates';
import { isAvailable, Location, STAPLES } from './equipment';
import { MUSCLE_LABEL, normalize } from './exercises';
import { GOALS, muscleRecovery } from './training';
import { Exercise, Experience, Goal, Muscle, newId, Routine, RoutineExercise, Workout } from './types';

export type Focus = 'auto' | 'full' | 'upper' | 'lower' | 'push' | 'pull' | 'legs' | 'arms' | 'core';

export const FOCUS: { key: Focus; label: string; muscles: Muscle[] | null }[] = [
  { key: 'auto', label: 'Whatever’s rested', muscles: null },
  { key: 'full', label: 'Full body', muscles: null },
  { key: 'upper', label: 'Upper body', muscles: ['chest', 'lats', 'middle back', 'shoulders', 'biceps', 'triceps', 'traps', 'forearms'] },
  { key: 'lower', label: 'Lower body', muscles: ['quadriceps', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors', 'lower back'] },
  { key: 'push', label: 'Push', muscles: ['chest', 'shoulders', 'triceps'] },
  { key: 'pull', label: 'Pull', muscles: ['lats', 'middle back', 'biceps', 'traps', 'forearms'] },
  { key: 'arms', label: 'Arms', muscles: ['biceps', 'triceps', 'forearms'] },
  { key: 'core', label: 'Core', muscles: ['abdominals', 'lower back'] },
];

/** How much each muscle matters when choosing (small muscles get worked by compounds anyway). */
const IMPORTANCE: Record<Muscle, number> = {
  chest: 1, lats: 1, 'middle back': 0.9, shoulders: 1, quadriceps: 1, hamstrings: 1, glutes: 1,
  biceps: 0.6, triceps: 0.6, abdominals: 0.6, calves: 0.45, 'lower back': 0.45, traps: 0.35,
  forearms: 0.25, adductors: 0.25, abductors: 0.25, neck: 0,
};

/** Hard sets per muscle per week worth aiming for. */
const WEEKLY_SETS: Record<Goal, number> = { muscle: 12, strength: 9, fat_loss: 10, maintain: 6, endurance: 9 };

export type GenOptions = {
  count: number;
  focus: Focus;
  location: Location | null;
  goal: Goal;
  experience: Experience;
  /** Different seeds give different (equally sensible) picks. */
  seed?: number;
  /** Keep these exercise ids out (e.g. ones you just swapped away). */
  exclude?: string[];
  /** Sets per exercise and rest (seconds) instead of the goal's defaults (time-boxed sessions). */
  sets?: number;
  restSec?: number;
  /** Avoid exercises done in this many past days (0 = off; default two weeks). */
  mixUpDays?: number;
};

export type GenExercise = { exercise: Exercise; sets: number; why: string };
export type Generated = {
  exercises: GenExercise[];
  /** Muscles this workout is aimed at, most important first. */
  targets: Muscle[];
  /** Muscles deliberately avoided because they're still recovering. */
  resting: Muscle[];
  minutes: number;
  title: string;
  note: string | null;
  /** Rest override for the routine (time-boxed sessions). */
  restSec?: number | null;
};

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hard sets per muscle this week (Monday on), main muscles full, helpers half. */
export function weeklySets(workouts: Workout[], byId: Map<string, Exercise>, today: string): Partial<Record<Muscle, number>> {
  const start = addDays(today, -((fromKey(today).getDay() + 6) % 7));
  const out: Partial<Record<Muscle, number>> = {};
  for (const w of workouts) {
    if (!w.endedAt || w.date < start || w.date > today) continue;
    for (const e of w.exercises) {
      const ex = byId.get(e.exerciseId);
      const n = e.sets.filter((s) => s.done && !s.warmup).length;
      if (!ex || !n) continue;
      for (const m of ex.primary) out[m] = (out[m] ?? 0) + n;
      for (const m of ex.secondary) out[m] = (out[m] ?? 0) + n * 0.5;
    }
  }
  return out;
}

const LEVEL = { beginner: 0, intermediate: 1, expert: 2 } as Record<string, number>;
const EXP = { beginner: 0, intermediate: 1, advanced: 2 } as Record<Experience, number>;

/**
 * Picks `count` exercises one at a time. Each pick scores every available
 * exercise by how much its muscles are needed (rested, under this week's
 * target, inside the focus), preferring big compound moves first, staples you
 * know, and variety; muscles already hit get less "need" for the next pick.
 */
export function generateWorkout(opts: GenOptions, ctx: { library: Exercise[]; byId: Map<string, Exercise>; workouts: Workout[]; routines: Routine[]; today: string; now: number; activities?: Activity[] }): Generated {
  const { count, focus, location, goal, experience } = opts;
  const rand = rng(opts.seed ?? 1);
  const recovery = muscleRecovery(ctx.workouts.filter((w) => w.endedAt), ctx.byId, ctx.now, ctx.activities ?? []);
  const week = weeklySets(ctx.workouts, ctx.byId, ctx.today);
  const focusMuscles = FOCUS.find((f) => f.key === focus)?.muscles ?? null;
  const target = WEEKLY_SETS[goal];

  // Need per muscle: 0 if still recovering, more if behind on this week's sets.
  const need = {} as Record<Muscle, number>;
  const resting: Muscle[] = [];
  for (const m of Object.keys(IMPORTANCE) as Muscle[]) {
    const r = recovery[m];
    const behind = Math.max(0, (target - (week[m] ?? 0)) / target);
    let n = IMPORTANCE[m] * (0.5 + behind) * (r < 0.55 ? 0 : r);
    if (focusMuscles && !focusMuscles.includes(m)) n = 0;
    if (r < 0.55 && IMPORTANCE[m] >= 0.6) resting.push(m);
    need[m] = n;
  }
  // Rotate: when choosing freely, muscles your last workout or two focused on
  // step back even if they've recovered (Friday's chest day shouldn't come
  // straight back on Monday), so the week covers everything.
  const rotated: Muscle[] = [];
  if (focus === 'auto' && (opts.mixUpDays ?? RECENT_DAYS) > 0) {
    const last = lastSessionMuscles(ctx.workouts, ctx.byId, ctx.today);
    for (const [m, f] of last) {
      if (need[m] > 0 && f < 1) {
        need[m] *= f;
        if (f <= 0.5 && IMPORTANCE[m] >= 0.6) rotated.push(m);
      }
    }
  }
  // Full body: make sure legs and upper both get a look-in.
  if (focus === 'full') for (const m of ['quadriceps', 'chest', 'lats', 'hamstrings', 'shoulders'] as Muscle[]) if (recovery[m] >= 0.55) need[m] = Math.max(need[m], IMPORTANCE[m]);

  const familiar = new Set(ctx.workouts.flatMap((w) => w.exercises.map((e) => e.exerciseId)));
  // Mix it up: exercises done in the last two weeks (days ago, most recent) are avoided when there's another option.
  const mixUp = opts.mixUpDays ?? RECENT_DAYS;
  const recent = mixUp > 0 ? recentExercises(ctx.workouts, ctx.today, mixUp) : new Map<string, number>();
  const inRoutines = new Set(ctx.routines.flatMap((r) => r.exercises.flatMap((e) => [e.exerciseId, ...e.alternatives])));
  const exclude = new Set(opts.exclude ?? []);
  const pool = ctx.library.filter(
    (e) =>
      !exclude.has(e.id) &&
      e.primary.length > 0 &&
      ['strength', 'powerlifting', 'plyometrics'].includes(e.category) &&
      (e.category !== 'plyometrics' || goal === 'endurance' || goal === 'fat_loss') &&
      (LEVEL[e.level] ?? 1) <= EXP[experience] + 1 &&
      isAvailable(e, location),
  );

  const chosen: Exercise[] = [];
  const whys: string[] = [];
  const PATTERNS = ['row', 'press', 'curl', 'raise', 'fly', 'extension', 'squat', 'lunge', 'deadlift', 'bridge', 'thrust', 'crunch', 'pullover', 'pullup', 'pushup', 'kickback', 'dip', 'shrug', 'swing', 'plank'];
  const pattern = (e: Exercise) => PATTERNS.find((p) => normalize(e.name).split(' ').includes(p)) ?? null;
  const upperPush = (e: Exercise) => e.force === 'push' && e.primary.some((m) => ['chest', 'shoulders', 'triceps'].includes(m));
  const upperPull = (e: Exercise) => e.force === 'pull' && e.primary.some((m) => ['lats', 'middle back', 'biceps'].includes(m));
  const wantsPushPull = !focusMuscles || (focusMuscles.includes('chest') && focusMuscles.includes('lats'));
  const stems = (e: Exercise) => new Set(normalize(e.name).split(' ').filter((w) => !['dumbbell', 'barbell', 'one', 'arm', 'leg', 'two', 'standing', 'seated', 'alternate', 'alternating', 'with', 'kettlebell'].includes(w)));
  for (let i = 0; i < count; i++) {
    const compoundSlot = i < Math.ceil(count * 0.6);
    let best: { e: Exercise; s: number } | null = null;
    for (const e of pool) {
      if (chosen.includes(e)) continue;
      let s = 0;
      for (const m of e.primary) s += need[m] ?? 0;
      // Must mainly work something we actually want today (not just a small helper muscle).
      if (s < 0.25 || !e.primary.some((m) => IMPORTANCE[m] >= 0.4 && need[m] > 0)) continue;
      for (const m of e.secondary) s += (need[m] ?? 0) * 0.25;
      // Don't hammer a recovering muscle, even as a helper.
      for (const m of e.primary) if (recovery[m] < 0.55) s -= 1.5;
      for (const m of e.secondary) if (recovery[m] < 0.4) s -= 0.3;
      if (STAPLES.has(e.id)) s += 0.6;
      const ago = recent.get(e.id);
      if (ago != null) s -= RECENT_PENALTY * (0.4 + 0.6 * (1 - ago / mixUp));
      else if (familiar.has(e.id)) s += 0.25;
      if (inRoutines.has(e.id)) s += 0.2;
      if (e.mechanic === 'compound') s += compoundSlot ? 0.45 : 0;
      else if (!compoundSlot) s += 0.2;
      if ((LEVEL[e.level] ?? 1) > EXP[experience]) s -= 0.4;
      if (experience !== 'advanced' && /\b(clean|snatch|jerk)\b/i.test(e.name)) s -= 1.5;
      // Balance pushing and pulling for the upper body.
      if (wantsPushPull) {
        const pushes = chosen.filter(upperPush).length;
        const pulls = chosen.filter(upperPull).length;
        if (upperPush(e)) s += 0.5 * (pulls - pushes);
        if (upperPull(e)) s += 0.5 * (pushes - pulls);
      }
      const pat = pattern(e);
      if (pat && chosen.some((c) => pattern(c) === pat)) s -= 0.7;
      // Variety: avoid near-duplicates ("Dumbbell Bench Press" + "Incline Dumbbell Press" is fine, two curls in a row isn't ideal).
      const st = stems(e);
      for (const c of chosen) {
        const cs = stems(c);
        const shared = [...st].filter((w) => cs.has(w)).length;
        if (shared / Math.max(1, Math.min(st.size, cs.size)) >= 0.6) s -= 1.2;
        if (c.primary.some((m) => e.primary.includes(m))) s -= 0.15;
      }
      s += rand() * 0.45;
      if (!best || s > best.s) best = { e, s };
    }
    if (!best) break;
    const e = best.e;
    chosen.push(e);
    const hit = e.primary.filter((m) => need[m] > 0);
    // Name what it's replacing, if this muscle was trained with something else recently.
    const swappedFor = recent.get(e.id) == null ? [...recent.keys()].map((id) => ctx.byId.get(id)).find((x) => x && x.primary[0] === e.primary[0] && x.id !== e.id) : null;
    whys.push(
      (hit.length
        ? `${hit.map((m) => MUSCLE_LABEL[m]).join(' & ')}: ${hit.some((m) => (week[m] ?? 0) < target / 2) ? 'behind on sets this week' : 'rested and ready'}`
        : 'Rounds out the session') + (swappedFor ? ` · a change from ${swappedFor.name}` : ''),
    );
    for (const m of e.primary) need[m] = (need[m] ?? 0) * 0.4;
    for (const m of e.secondary) need[m] = (need[m] ?? 0) * 0.8;
  }

  // Big lifts first, then isolation.
  const order = chosen.map((e, i) => ({ e, why: whys[i], k: e.mechanic === 'compound' ? 0 : 1, i })).sort((a, b) => a.k - b.k || a.i - b.i);
  const g = GOALS[goal];
  const exercises = order.map(({ e, why }) => ({ exercise: e, sets: opts.sets ?? g.sets, why }));

  const counts = new Map<Muscle, number>();
  for (const { exercise } of exercises) for (const m of exercise.primary) counts.set(m, (counts.get(m) ?? 0) + 1);
  const targets = [...counts.entries()].sort((a, b) => b[1] * IMPORTANCE[b[0]] - a[1] * IMPORTANCE[a[0]]).map(([m]) => m);
  const upper = targets.filter((m) => FOCUS[2].muscles!.includes(m)).length;
  const lower = targets.filter((m) => FOCUS[3].muscles!.includes(m)).length;
  const label = focus !== 'auto' ? FOCUS.find((f) => f.key === focus)!.label : upper && lower ? 'Full body' : lower ? 'Lower body' : upper ? 'Upper body' : 'Workout';
  // ~45 s per set plus rest, plus 5 min to warm up.
  const sets = exercises.reduce((a, x) => a + x.sets, 0);
  const minutes = Math.round(5 + (sets * (45 + (opts.restSec ?? g.rest))) / 60);
  const sore = resting.filter((m) => !focusMuscles || focusMuscles.includes(m));
  const notes: string[] = [];
  if (focus !== 'auto' && sore.length && sore.reduce((a, m) => a + IMPORTANCE[m], 0) >= (focusMuscles ?? []).reduce((a, m) => a + IMPORTANCE[m], 0) / 3)
    notes.push(`${sore.map((m) => MUSCLE_LABEL[m]).join(', ')} ${sore.length > 1 ? 'are' : 'is'} still recovering, so ${sore.length > 1 ? 'they’re' : 'it’s'} left out. “Whatever’s rested” may suit today better.`);
  const gaveBreak = rotated.filter((m) => !targets.includes(m));
  if (gaveBreak.length) notes.push(`Mixing it up: your last workout focused on ${listOf(gaveBreak.map((m) => MUSCLE_LABEL[m].toLowerCase()))}, so today works something else.`);
  if (exercises.length < count) notes.push(`Only found ${exercises.length} good exercise${exercises.length === 1 ? '' : 's'} for this with your equipment.`);
  const note = notes.length ? notes.join(' ') : null;
  return { exercises, targets, resting, minutes, title: `${label}${location ? ` · ${location.name}` : ''}`, note, restSec: opts.restSec ?? null };
}

const listOf = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/**
 * Muscles your recent sessions (last 7 days) focused on, with how much to
 * scale down their need: the latest session's main muscles 0.3, the one
 * before 0.65. A muscle only counts as a session's focus if it got a real
 * share of the work (at least 2 hard sets as a main muscle).
 */
export function lastSessionMuscles(workouts: Workout[], byId: Map<string, Exercise>, today: string): Map<Muscle, number> {
  const since = addDays(today, -7);
  const recent = workouts
    .filter((w) => w.endedAt && w.date >= since && w.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.endedAt ?? 0) - (a.endedAt ?? 0));
  const out = new Map<Muscle, number>();
  const sessions: Workout[][] = [];
  // Workouts on the same day count as one session.
  for (const w of recent) {
    const s = sessions[sessions.length - 1];
    if (s && s[0].date === w.date) s.push(w);
    else if (sessions.length < 2) sessions.push([w]);
    else break;
  }
  sessions.forEach((ws, i) => {
    const sets = new Map<Muscle, number>();
    for (const w of ws)
      for (const e of w.exercises) {
        const ex = byId.get(e.exerciseId);
        const n = e.sets.filter((x) => x.done && !x.warmup).length;
        if (ex && n) for (const m of ex.primary) sets.set(m, (sets.get(m) ?? 0) + n);
      }
    const f = i === 0 ? 0.3 : 0.65;
    for (const [m, n] of sets) if (n >= 2 && !out.has(m)) out.set(m, f);
  });
  return out;
}

/** How far back "recently done" looks, and how strongly a repeat is avoided. */
export const RECENT_DAYS = 14;
const RECENT_PENALTY = 1.6;

/** Exercises done in the last `days` (two weeks by default): id -> days since you last did it. */
export function recentExercises(workouts: Workout[], today: string, days = RECENT_DAYS): Map<string, number> {
  const since = addDays(today, -days);
  const out = new Map<string, number>();
  for (const w of workouts) {
    if (!w.endedAt || w.date < since || w.date > today) continue;
    const ago = daysBetween(w.date, today);
    for (const e of w.exercises) {
      if (!e.sets.some((s) => s.done)) continue;
      const prev = out.get(e.exerciseId);
      if (prev == null || ago < prev) out.set(e.exerciseId, ago);
    }
  }
  return out;
}

/** Turns a generated workout into a routine (to start now or save). */
export function toRoutine(g: Generated, name = g.title, now = Date.now()): Routine {
  return {
    id: newId(),
    name,
    notes: '',
    createdAt: now,
    updatedAt: now,
    exercises: g.exercises.map(
      ({ exercise, sets }): RoutineExercise => ({
        id: newId(),
        exerciseId: exercise.id,
        name: exercise.name,
        sets,
        repMin: null,
        repMax: null,
        restSec: g.restSec ? (exercise.mechanic === 'isolation' ? Math.round(g.restSec * 0.75) : g.restSec) : null,
        note: '',
        alternatives: [],
        group: null,
      }),
    ),
  };
}
