// Builds a workout for today from what's rested, what's been neglected over
// the last 7 days, your goal, and the equipment where you are.
//
// Short sessions (the 20–30 minute, 4–5 days a week pattern) are built to a
// template: one lower-body move, one push and one pull, then extras. Each
// pick favours muscles hit less than twice in the last 7 days, and the
// muscles your last session focused on step back, so every major group comes
// round about twice a week. Non-competing moves can be paired as supersets to
// fit more work into the time.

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
  /** Pair non-competing exercises as supersets (rest after each pair). */
  supersets?: boolean;
};

export type GenExercise = { exercise: Exercise; sets: number; why: string; /** Superset letter, shared with its partner. */ group?: string | null };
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

/**
 * The last 7 days (today included): hard sets per muscle (main muscles full,
 * helpers half), on how many days each muscle was a main target (2+ hard
 * sets), and days since it last was.
 */
export function rollingStats(workouts: Workout[], byId: Map<string, Exercise>, today: string) {
  const since = addDays(today, -6);
  const sets: Partial<Record<Muscle, number>> = {};
  const days: Partial<Record<Muscle, Set<string>>> = {};
  const lastDay: Partial<Record<Muscle, string>> = {};
  for (const w of workouts) {
    if (!w.endedAt || w.date < since || w.date > today) continue;
    const direct: Partial<Record<Muscle, number>> = {};
    for (const e of w.exercises) {
      const ex = byId.get(e.exerciseId);
      const n = e.sets.filter((x) => x.done && !x.warmup).length;
      if (!ex || !n) continue;
      for (const m of ex.primary) {
        sets[m] = (sets[m] ?? 0) + n;
        direct[m] = (direct[m] ?? 0) + n;
      }
      for (const m of ex.secondary) sets[m] = (sets[m] ?? 0) + n * 0.5;
    }
    for (const [m, n] of Object.entries(direct) as [Muscle, number][]) {
      if (n < 2) continue;
      (days[m] ??= new Set()).add(w.date);
      if (!lastDay[m] || w.date > lastDay[m]!) lastDay[m] = w.date;
    }
  }
  const hits = {} as Record<Muscle, number>;
  const ago = {} as Record<Muscle, number | null>;
  for (const m of Object.keys(IMPORTANCE) as Muscle[]) {
    hits[m] = days[m]?.size ?? 0;
    ago[m] = lastDay[m] ? daysBetween(lastDay[m]!, today) : null;
  }
  return { sets, hits, ago };
}

/** Main muscle groups for the twice-a-week aim. */
const MAJOR: Muscle[] = ['chest', 'lats', 'middle back', 'shoulders', 'quadriceps', 'hamstrings', 'glutes'];
/** "Back" counts once whether it was lats or mid-back. */
const groupOf = (m: Muscle): string => (m === 'lats' || m === 'middle back' ? 'back' : m === 'hamstrings' || m === 'glutes' ? 'posterior' : m);

/** Template slots for short full-body sessions. */
type Slot = 'lower' | 'push' | 'pull';
const LOWER: Muscle[] = ['quadriceps', 'hamstrings', 'glutes'];
/** Picks that look odd in a short session (gymnastics moves, oddities). */
const ODD = /\b(iron cross|kipping|muscle up|side bend|plie|butt lift|windmill|clean|snatch|jerk|turkish|good morning|across face|middle back shrug|halo|stability ball|bosu)\b|\b(lunge|squat|deadlift|step ?up)s?\b.*\bwith\b.*\b(curl|press|raise|row)/i;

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
  const stats = rollingStats(ctx.workouts, ctx.byId, ctx.today);
  const week = stats.sets;
  const focusMuscles = FOCUS.find((f) => f.key === focus)?.muscles ?? null;
  const target = WEEKLY_SETS[goal];
  const free = focus === 'auto' || focus === 'full';
  const short = count <= 6;

  // Need per muscle: 0 if still recovering, more if behind on the last 7 days'
  // sets, and much more for a main group hit fewer than twice in that time.
  const need = {} as Record<Muscle, number>;
  const resting: Muscle[] = [];
  // Back and posterior chain count as one group each for "how often".
  const groupHits = new Map<string, number>();
  for (const m of MAJOR) groupHits.set(groupOf(m), Math.max(groupHits.get(groupOf(m)) ?? 0, stats.hits[m]));
  const freqFactor = (m: Muscle) => {
    // Arms, core and the rest get plenty from the big moves; only main groups are chased.
    if (!MAJOR.includes(m)) return 1;
    const h = groupHits.get(groupOf(m))!;
    return h === 0 ? 2 : h === 1 ? 1.5 : h === 2 ? 0.8 : 0.5;
  };
  for (const m of Object.keys(IMPORTANCE) as Muscle[]) {
    const r = recovery[m];
    const behind = Math.max(0, (target - (week[m] ?? 0)) / target);
    let n = IMPORTANCE[m] * (0.5 + behind) * freqFactor(m) * (r < 0.55 ? 0 : r);
    if (focusMuscles && !focusMuscles.includes(m)) n = 0;
    if (r < 0.55 && IMPORTANCE[m] >= 0.6) resting.push(m);
    need[m] = n;
  }
  // Rotate: when choosing freely, muscles your last workout or two focused on
  // step back even if they've recovered (Friday's chest day shouldn't come
  // straight back on Monday), so the week covers everything.
  const rotated: Muscle[] = [];
  if (free && (opts.mixUpDays ?? RECENT_DAYS) > 0) {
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

  const whyFor = (hit: Muscle[]) => {
    const majors = hit.filter((m) => MAJOR.includes(m));
    const h = majors.length ? Math.min(...majors.map((m) => groupHits.get(groupOf(m))!)) : null;
    if (h === 0) return 'not trained in the last 7 days';
    if (h === 1) return 'once in the last 7 days, aiming for twice';
    if (hit.some((m) => (week[m] ?? 0) < target / 2)) return 'behind on sets this week';
    return 'rested and ready';
  };
  const chosen: Exercise[] = [];
  const whys: string[] = [];
  const PATTERNS = ['row', 'press', 'curl', 'raise', 'fly', 'extension', 'squat', 'lunge', 'deadlift', 'bridge', 'thrust', 'crunch', 'pullover', 'pullup', 'pushup', 'kickback', 'dip', 'shrug', 'swing', 'plank'];
  const pattern = (e: Exercise) => PATTERNS.find((p) => normalize(e.name).split(' ').includes(p)) ?? null;
  const upperPush = (e: Exercise) => e.force === 'push' && e.primary.some((m) => ['chest', 'shoulders', 'triceps'].includes(m));
  const upperPull = (e: Exercise) => e.force === 'pull' && e.primary.some((m) => ['lats', 'middle back', 'biceps'].includes(m));
  const wantsPushPull = !focusMuscles || (focusMuscles.includes('chest') && focusMuscles.includes('lats'));
  const stems = (e: Exercise) => new Set(normalize(e.name).split(' ').filter((w) => !['dumbbell', 'barbell', 'one', 'arm', 'leg', 'two', 'standing', 'seated', 'alternate', 'alternating', 'with', 'kettlebell'].includes(w)));
  const slotOf = (e: Exercise): Slot | null =>
    e.primary.some((m) => LOWER.includes(m)) ? 'lower' : upperPush(e) ? 'push' : upperPull(e) ? 'pull' : null;
  // Short free sessions: a lower, a push and a pull first (each only if something there is rested).
  let open: Slot[] = free && short && count >= 3 ? ['lower', 'push', 'pull'] : [];
  const slotsFilled: Slot[] = [];
  for (let i = 0; i < count; i++) {
    const compoundSlot = i < Math.ceil(count * 0.6);
    let best: { e: Exercise; s: number } | null = null;
    for (let pass = 0; pass < 3 && !best; pass++) {
    // First pass: only the open template slots; then anything; then (so a
    // session isn't cut short) anything rested, even if it isn't due.
    if (pass === 0 && !open.length) continue;
    for (const e of pool) {
      if (chosen.includes(e)) continue;
      if (pass === 0 && !open.includes(slotOf(e) as Slot)) continue;
      let s = 0;
      for (const m of e.primary) s += need[m] ?? 0;
      // Must mainly work something we actually want today (not just a small helper muscle).
      if (pass < 2 ? s < 0.25 || !e.primary.some((m) => IMPORTANCE[m] >= 0.4 && need[m] > 0) : !e.primary.some((m) => IMPORTANCE[m] >= 0.4 && recovery[m] >= 0.55 && (!focusMuscles || focusMuscles.includes(m)))) continue;
      for (const m of e.secondary) s += (need[m] ?? 0) * 0.25;
      // Don't hammer a recovering muscle, even as a helper.
      for (const m of e.primary) if (recovery[m] < 0.55) s -= 1.5;
      for (const m of e.secondary) if (recovery[m] < 0.4) s -= 0.3;
      // Short sessions lean on proven basics.
      if (STAPLES.has(e.id)) s += short ? 1.2 : 0.6;
      else if (short) s -= 0.3;
      if (ODD.test(e.name)) {
        // Short sessions skip oddities unless there's truly nothing else.
        if (short && pass < 2) continue;
        s -= short ? 3 : 0.6;
      }
      // Extras after the template: not a second move for a slot already done.
      if (free && short) {
        const sl = slotOf(e);
        const same = sl ? chosen.filter((c) => slotOf(c) === sl).length : 0;
        if (same) s -= same === 1 ? 0.9 : 2;
        // One move per main muscle is plenty in a short session.
        if (chosen.some((c) => c.primary.some((m) => MAJOR.includes(m) && e.primary.includes(m)))) s -= 0.6;
      }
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
    }
    if (!best) break;
    const e = best.e;
    chosen.push(e);
    const sl = slotOf(e);
    if (sl && open.includes(sl)) {
      open = open.filter((x) => x !== sl);
      slotsFilled.push(sl);
    } else if (open.length && i >= 2) open = [];
    const hit = e.primary.filter((m) => need[m] > 0);
    // Name what it's replacing, if this muscle was trained with something else recently.
    const swappedFor = recent.get(e.id) == null ? [...recent.keys()].map((id) => ctx.byId.get(id)).find((x) => x && x.primary[0] === e.primary[0] && x.id !== e.id) : null;
    whys.push(
      (hit.length
        ? `${hit.map((m) => MUSCLE_LABEL[m]).join(' & ')}: ${whyFor(hit)}`
        : 'Rounds out the session') + (swappedFor ? ` · a change from ${swappedFor.name}` : ''),
    );
    for (const m of e.primary) need[m] = (need[m] ?? 0) * 0.4;
    for (const m of e.secondary) need[m] = (need[m] ?? 0) * 0.8;
  }

  // Big lifts first, then isolation.
  const order = chosen.map((e, i) => ({ e, why: whys[i], k: e.mechanic === 'compound' ? 0 : 1, i })).sort((a, b) => a.k - b.k || a.i - b.i);
  const g = GOALS[goal];
  let exercises: GenExercise[] = order.map(({ e, why }) => ({ exercise: e, sets: opts.sets ?? g.sets, why, group: null }));
  if (opts.supersets) exercises = pairSupersets(exercises);

  const counts = new Map<Muscle, number>();
  for (const { exercise } of exercises) for (const m of exercise.primary) counts.set(m, (counts.get(m) ?? 0) + 1);
  const targets = [...counts.entries()].sort((a, b) => b[1] * IMPORTANCE[b[0]] - a[1] * IMPORTANCE[a[0]]).map(([m]) => m);
  const upper = targets.filter((m) => FOCUS[2].muscles!.includes(m)).length;
  const lower = targets.filter((m) => FOCUS[3].muscles!.includes(m)).length;
  const label = focus !== 'auto' ? FOCUS.find((f) => f.key === focus)!.label : upper && lower ? 'Full body' : lower ? 'Lower body' : upper ? 'Upper body' : 'Workout';
  const minutes = Math.round(5 + liftMinutes(exercises, opts.restSec ?? g.rest));
  const sore = resting.filter((m) => !focusMuscles || focusMuscles.includes(m));
  const notes: string[] = [];
  if (focus !== 'auto' && sore.length && sore.reduce((a, m) => a + IMPORTANCE[m], 0) >= (focusMuscles ?? []).reduce((a, m) => a + IMPORTANCE[m], 0) / 3)
    notes.push(`${sore.map((m) => MUSCLE_LABEL[m]).join(', ')} ${sore.length > 1 ? 'are' : 'is'} still recovering, so ${sore.length > 1 ? 'they’re' : 'it’s'} left out. “Whatever’s rested” may suit today better.`);
  const gaveBreak = rotated.filter((m) => !targets.includes(m));
  if (gaveBreak.length) notes.push(`Mixing it up: your last workout focused on ${listOf(gaveBreak.map((m) => MUSCLE_LABEL[m].toLowerCase()))}, so today leans on other muscles.`);
  if (exercises.length < count) notes.push(`Only found ${exercises.length} good exercise${exercises.length === 1 ? '' : 's'} for this with your equipment.`);
  const note = notes.length ? notes.join(' ') : null;
  return { exercises, targets, resting, minutes, title: `${label}${location ? ` · ${location.name}` : ''}`, note, restSec: opts.restSec ?? null };
}

/**
 * Pairs exercises that don't share main muscles (push with pull, legs with
 * an upper-body or core move) as supersets, partners next to each other.
 * Two heavy lower-body moves aren't paired. Leftovers stay single.
 */
export function pairSupersets(list: GenExercise[]): GenExercise[] {
  const lower = (x: GenExercise) => x.exercise.primary.some((m) => LOWER.includes(m));
  const clash = (a: GenExercise, b: GenExercise) => a.exercise.primary.some((m) => b.exercise.primary.includes(m)) || (lower(a) && lower(b));
  const left = [...list];
  const out: GenExercise[] = [];
  const letters = 'ABCDEFGH';
  let n = 0;
  while (left.length) {
    const a = left.shift()!;
    // Best partner: an opposite (push↔pull) first, then anything that doesn't clash.
    const opposite = (b: GenExercise) => (a.exercise.force === 'push' && b.exercise.force === 'pull') || (a.exercise.force === 'pull' && b.exercise.force === 'push');
    const j = [left.findIndex((b) => !clash(a, b) && opposite(b)), left.findIndex((b) => !clash(a, b))].find((k) => k >= 0) ?? -1;
    if (j < 0) {
      out.push({ ...a, group: null });
      continue;
    }
    const b = left.splice(j, 1)[0];
    const g = letters[n++] ?? 'Z';
    out.push({ ...a, group: g }, { ...b, group: g });
  }
  return out;
}

/** Lifting time: ~45 s a set; supersets rest once per round, with a short walk between. */
export function liftMinutes(list: { sets: number; group?: string | null }[], restSec: number): number {
  let sec = 0;
  const seen = new Set<string>();
  for (const x of list) {
    if (x.group) {
      if (seen.has(x.group)) continue;
      seen.add(x.group);
      const mates = list.filter((y) => y.group === x.group);
      const rounds = Math.max(...mates.map((y) => y.sets));
      sec += mates.reduce((a, y) => a + y.sets * 45, 0) + rounds * (restSec + 15 * (mates.length - 1));
    } else sec += x.sets * (45 + restSec);
  }
  return sec / 60;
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
      ({ exercise, sets, group }): RoutineExercise => ({
        id: newId(),
        exerciseId: exercise.id,
        name: exercise.name,
        sets,
        repMin: null,
        repMax: null,
        restSec: g.restSec ? (exercise.mechanic === 'isolation' ? Math.round(g.restSec * 0.75) : g.restSec) : null,
        note: '',
        alternatives: [],
        group: group ?? null,
      }),
    ),
  };
}
