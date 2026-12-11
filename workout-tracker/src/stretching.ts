// Stretching: dynamic warm-ups before training, static stretches after, and
// mobility sessions, built for the muscles you're about to work or just worked.

import { Location } from './equipment';
import { APP_STRETCHES } from './data/appStretches';
import { MUSCLE_LABEL } from './exercises';
import { Exercise, Muscle, newId, Workout } from './types';

export type StretchKind = 'pre' | 'post' | 'mobility';
export type StretchItem = { exerciseId: string; seconds: number; sides: 1 | 2 };
export type StretchRoutine = { id: string; name: string; kind: StretchKind; items: StretchItem[]; createdAt: number; updatedAt: number };
export type StretchLog = {
  id: string;
  date: string;
  kind: StretchKind;
  name: string;
  startedAt: number;
  endedAt: number;
  items: StretchItem[];
  /** How many items were finished (not skipped). */
  completed: number;
  workoutId?: string | null;
};

export const KIND_LABEL: Record<StretchKind, { label: string; short: string; emoji: string; detail: string }> = {
  pre: { label: 'Warm-up', short: 'Pre', emoji: '🔥', detail: 'Moving stretches to get warm and loose before lifting' },
  post: { label: 'Cool-down', short: 'Post', emoji: '🧘', detail: 'Held stretches for the muscles you just worked' },
  mobility: { label: 'Mobility', short: 'Mobility', emoji: '🌿', detail: 'A longer stretch session for rest days' },
};

// ---------------------------------------------------------------------------
// What counts as what

/** Moving warm-up exercises (from the database and the app's own). */
const DYNAMIC = new Set([
  'Arm_Circles', 'Shoulder_Circles', 'Elbow_Circles', 'Wrist_Circles', 'Ankle_Circles', 'Knee_Circles', 'Standing_Hip_Circles', 'Hip_Circles_prone',
  'Inchworm', 'Worlds_Greatest_Stretch', 'Windmills', 'Cat_Stretch', 'Dynamic_Back_Stretch', 'Dynamic_Chest_Stretch', 'Crossover_Reverse_Lunge',
  'Groiners', 'Bodyweight_Squat', 'Bodyweight_Walking_Lunge', 'Butt_Lift_Bridge', 'Band_Pull_Apart', 'Pelvic_Tilt_Into_Bridge',
  ...APP_STRETCHES.filter((e) => !['app:cross-body-shoulder', 'app:doorway-chest', 'app:pigeon', 'app:cobra'].includes(e.id)).map((e) => e.id),
]);
/** Raise the heart rate first. */
const RAISERS = ['app:jumping-jacks', 'app:high-knees'];
/** In the stretching category but not really stretches, or awkward alone. */
const SKIP = new Set(['Frog_Hops', 'Split_Squats', 'Sit_Squats', 'Stomach_Vacuum', 'Scissor_Kick', 'Superman', 'Toe_Touchers', 'Lower_Back_Curl', 'Neck-SMR', 'Foot-SMR', 'Anterior_Tibialis-SMR', 'Shoulder_Raise', 'Looking_At_Ceiling', 'Front_Leg_Raises', 'Side_Leg_Raises', 'Rear_Leg_Raises']);
/** Well-known, easy-to-follow stretches get a nudge. */
const FAVOURITES = new Set([
  'Worlds_Greatest_Stretch', 'Inchworm', 'Cat_Stretch', 'Arm_Circles', 'Standing_Hip_Circles', 'Bodyweight_Squat', 'Butt_Lift_Bridge',
  'Childs_Pose', 'Kneeling_Hip_Flexor', 'Seated_Floor_Hamstring_Stretch', 'Standing_Hip_Flexors', 'Triceps_Stretch', 'Shoulder_Stretch',
  'Calf_Stretch_Hands_Against_Wall', 'Knee_Across_The_Body', 'Ankle_On_The_Knee', 'Upper_Back_Stretch', 'Side_Lying_Groin_Stretch', 'Runners_Stretch',
  'app:leg-swings', 'app:open-books', 'app:cross-body-shoulder', 'app:doorway-chest', 'app:pigeon', 'app:cobra', 'app:bw-good-morning',
]);

export function stretchType(e: Exercise): 'dynamic' | 'static' | null {
  if (SKIP.has(e.id)) return null;
  if (DYNAMIC.has(e.id)) return 'dynamic';
  return e.category === 'stretching' ? 'static' : null;
}

/** Can you do this stretch here? No partners or foam rollers; bands/balls/bars only if you have them. */
export function stretchAvailable(e: Exercise, loc: Location | null): boolean {
  if (e.equipment === 'foam roll') return false;
  const text = `${e.name} ${e.instructions.join(' ')}`.toLowerCase();
  if (/partner/.test(text) || /-smr\b/i.test(e.id)) return false;
  const has = (k: string) => !loc || loc.equipment.includes(k as never);
  if (e.equipment === 'exercise ball' && !has('exercise_ball')) return false;
  if (e.equipment === 'bands' && !has('bands')) return false;
  if (/\b(band|rope)\b/.test(text) && e.equipment === 'other' && !has('bands')) return false;
  if (/\bbar\b/.test(text) && /hang/.test(text) && !has('pullup_bar')) return false;
  return true;
}

/** Done one side at a time? */
export function sidesOf(e: Exercise): 1 | 2 {
  if (e.sides) return e.sides;
  const text = `${e.name} ${e.instructions.join(' ')}`.toLowerCase();
  if (e.id === 'app:jumping-jacks' || e.id === 'app:high-knees' || e.id === 'app:torso-twists' || e.id === 'app:cossack-squat') return 1;
  return /other side|each side|switch (?:sides|legs|arms)|opposite (?:side|leg|arm)|other leg|other arm|repeat with|switch sides|then switch|\b(?:left|right) (?:arm|leg|hand|foot|knee|side|elbow|shoulder|hip)\b/.test(text) ? 2 : 1;
}

/** Seconds per side: dynamic moves 30–60 s, static holds 30 s (40 s for two-sided holds done once). */
export function defaultSeconds(e: Exercise, kind: StretchKind): number {
  if (RAISERS.includes(e.id)) return 60;
  if (stretchType(e) === 'dynamic') return sidesOf(e) === 2 ? 20 : 40;
  return kind === 'mobility' ? 45 : 30;
}

/** Seconds between items to get into position. */
export const TRANSITION = 5;
export const itemSeconds = (i: StretchItem) => i.seconds * i.sides + TRANSITION;
export const totalSeconds = (items: StretchItem[]) => items.reduce((a, i) => a + itemSeconds(i), 0);

// ---------------------------------------------------------------------------
// Which muscles to target

/** Muscles in a list of exercises, weighted by sets. */
export function musclesOf(list: { exerciseId: string; sets: number }[], byId: Map<string, Exercise>): Map<Muscle, number> {
  const m = new Map<Muscle, number>();
  for (const { exerciseId, sets } of list) {
    const ex = byId.get(exerciseId);
    if (!ex) continue;
    for (const p of ex.primary) m.set(p, (m.get(p) ?? 0) + sets);
    for (const s of ex.secondary) m.set(s, (m.get(s) ?? 0) + sets * 0.4);
  }
  return m;
}

/** Muscles a finished workout worked (done sets only). */
export const workoutMuscles = (w: Workout, byId: Map<string, Exercise>) =>
  musclesOf(w.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.filter((s) => s.done && !s.warmup).length || e.sets.filter((s) => !s.warmup).length })), byId);

const ORDER: Muscle[] = ['neck', 'shoulders', 'chest', 'traps', 'lats', 'middle back', 'triceps', 'biceps', 'forearms', 'abdominals', 'lower back', 'glutes', 'abductors', 'adductors', 'quadriceps', 'hamstrings', 'calves'];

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

const UPPER: Muscle[] = ['shoulders', 'chest', 'traps', 'lats', 'middle back', 'triceps', 'biceps', 'forearms', 'neck'];
const LOWER: Muscle[] = ['glutes', 'abductors', 'adductors', 'quadriceps', 'hamstrings', 'calves'];
/** Fraction of the (weighted) muscles that are in this group. */
function share(m: Map<Muscle, number>, group: Muscle[]): number {
  let inG = 0;
  let all = 0;
  for (const [k, v] of m) {
    all += v;
    if (group.includes(k)) inG += v;
  }
  return all ? inG / all : 1;
}

const GENERIC = new Set(['stretch', 'pose', 'the', 'a', 'side', 'standing', 'seated', 'lying', 'on', 'your', 'with', 'and', 'to', 'of', 'front', 'back', 'one', 'two', 'leg', 'arm', 'dynamic', 'stretches', 'body', 'over', 'up', 'down', 'half', 'extended', 'upper', 'lower', 'against', 'wall', 'hands', 'elbows', 'floor', 'knee', 'circles']);
/** Distinctive words of a name ("King Pigeon Pose (Eka…)" -> king, pigeon). */
const stems = (e: Exercise) => new Set(e.name.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !GENERIC.has(w)).map((w) => w.replace(/s$/, '')));

export type StretchPlan = { items: StretchItem[]; targets: Muscle[]; seconds: number; title: string };

/**
 * Builds a stretch session that fits `minutes`. Warm-ups start with a minute
 * of easy cardio, then moving stretches; cool-downs and mobility use held
 * stretches. Muscles are weighted by how much they're (about to be) worked,
 * with a little baseline for hips, hamstrings and upper back, which almost
 * everyone benefits from. Each pick lowers the weight of what it covers.
 */
export function planStretches(
  opts: { kind: StretchKind; muscles: Map<Muscle, number>; minutes: number; location: Location | null; seed?: number; exclude?: string[] },
  library: Exercise[],
): StretchPlan {
  const rand = rng(opts.seed ?? 1);
  const wantType = opts.kind === 'pre' ? 'dynamic' : 'static';
  const max = Math.max(1, ...opts.muscles.values());
  const w = new Map<Muscle, number>();
  for (const m of ORDER) w.set(m, (opts.muscles.get(m) ?? 0) / max);
  // A little baseline for muscles almost everyone benefits from loosening, but
  // only in the half of the body being trained (no hamstring stretches after arms).
  const targeted = opts.muscles.size > 0;
  const upperShare = targeted ? share(opts.muscles, UPPER) : 1;
  const lowerShare = targeted ? share(opts.muscles, LOWER) : 1;
  const base = opts.kind === 'post' && targeted ? 0.5 : 1;
  for (const [m, b] of [['hamstrings', 0.25], ['glutes', 0.2], ['middle back', 0.2], ['shoulders', 0.15], ['lower back', 0.15], ['quadriceps', 0.15], ['chest', 0.1]] as [Muscle, number][]) {
    const half = UPPER.includes(m) ? upperShare : LOWER.includes(m) ? lowerShare : 1;
    // Warm-ups still loosen the whole body a bit; cool-downs stick to what you worked.
    const regionFactor = opts.kind === 'pre' ? Math.max(0.6, Math.min(1, half * 2)) : Math.min(1, half * 2);
    w.set(m, Math.max(w.get(m)!, b * base * regionFactor));
  }
  w.set('neck', Math.min(w.get('neck')!, 0.1));
  const exclude = new Set(opts.exclude ?? []);
  const pool = library.filter(
    (e) => !exclude.has(e.id) && stretchType(e) === wantType && stretchAvailable(e, opts.location) && e.primary.length,
  );
  const budget = opts.minutes * 60;
  const items: StretchItem[] = [];
  const chosen: Exercise[] = [];
  const add = (e: Exercise) => {
    items.push({ exerciseId: e.id, seconds: defaultSeconds(e, opts.kind), sides: sidesOf(e) });
    chosen.push(e);
    // Covered muscles need less, but a big muscle worked hard can take a second stretch.
    for (const m of e.primary) w.set(m, w.get(m)! * (opts.kind === 'pre' ? 0.3 : 0.45));
    for (const m of e.secondary) w.set(m, w.get(m)! * 0.7);
  };
  if (opts.kind === 'pre') {
    const raiser = pool.find((e) => e.id === RAISERS[Math.floor(rand() * RAISERS.length)]) ?? pool.find((e) => RAISERS.includes(e.id));
    if (raiser) add(raiser);
  }
  while (totalSeconds(items) < budget - 15) {
    let best: { e: Exercise; s: number; relevance: number } | null = null;
    for (const e of pool) {
      if (chosen.includes(e) || RAISERS.includes(e.id)) continue;
      let s = 0;
      for (const m of e.primary) s += w.get(m) ?? 0;
      for (const m of e.secondary) s += (w.get(m) ?? 0) * 0.35;
      if (s < (targeted && opts.kind !== 'pre' ? 0.2 : 0.12)) continue;
      const relevance = s;
      // Well-known stretches get a nudge, but only in proportion to how relevant they are.
      if (FAVOURITES.has(e.id)) s += 0.3 * Math.min(1, relevance / 0.5);
      // Variety: not three pigeon poses in a row.
      const st = stems(e);
      if (chosen.some((c) => [...stems(c)].some((w) => st.has(w)))) s -= 0.6;
      if (e.level === 'expert') s -= 0.3;
      s += rand() * 0.25;
      if (!best || s > best.s) best = { e, s, relevance };
    }
    if (!best) break;
    // Better a slightly shorter session than padding it with stretches for muscles you didn't use.
    if (targeted && opts.kind !== 'pre' && items.length >= 4 && best.relevance < 0.2) break;
    const next = { exerciseId: best.e.id, seconds: defaultSeconds(best.e, opts.kind), sides: sidesOf(best.e) } as StretchItem;
    if (items.length >= 3 && totalSeconds([...items, next]) > budget + 45) break;
    add(best.e);
  }
  // Order: warm-ups keep the cardio first then big multi-muscle moves; held stretches go head to toe.
  const region = (id: string) => {
    const e = chosen.find((x) => x.id === id)!;
    return Math.min(...e.primary.map((m) => ORDER.indexOf(m)));
  };
  const head = opts.kind === 'pre' && items[0] && RAISERS.includes(items[0].exerciseId) ? [items[0]] : [];
  const rest = items.slice(head.length);
  rest.sort((a, b) => (opts.kind === 'pre' ? chosenSpread(b) - chosenSpread(a) || region(a.exerciseId) - region(b.exerciseId) : region(a.exerciseId) - region(b.exerciseId)));
  function chosenSpread(i: StretchItem) {
    const e = chosen.find((x) => x.id === i.exerciseId)!;
    return e.primary.length + e.secondary.length >= 3 ? 1 : 0;
  }
  const ordered = [...head, ...rest];
  const targets = [...opts.muscles.entries()].sort((a, b) => b[1] - a[1]).map(([m]) => m).filter((m) => m !== 'neck').slice(0, 5);
  const focus = targets.length ? targets.slice(0, 3).map((m) => MUSCLE_LABEL[m]).join(', ') : 'Full body';
  return { items: ordered, targets, seconds: totalSeconds(ordered), title: `${KIND_LABEL[opts.kind].label}: ${focus}` };
}

export const newStretchRoutine = (name: string, kind: StretchKind, items: StretchItem[], now = Date.now()): StretchRoutine => ({ id: newId(), name, kind, items, createdAt: now, updatedAt: now });

export const formatDuration = (sec: number) => (sec < 60 ? `${sec} s` : `${Math.round(sec / 60)} min`);

export { APP_STRETCHES };

// ---------------------------------------------------------------------------
// Ready-made sessions for a workout

/** Cool-downs get longer the more muscle groups you trained: 5-10 minutes. */
export function cooldownMinutes(muscles: Map<Muscle, number>): number {
  const main = [...muscles.entries()].filter(([, v]) => v >= 2).length;
  return Math.max(5, Math.min(10, 3 + main));
}

/** The warm-up for a set of exercises (a routine, a built workout, or one in progress). */
export function warmupFor(list: { exerciseId: string; sets: number }[], byId: Map<string, Exercise>, library: Exercise[], location: Location | null, minutes = 6) {
  const p = planStretches({ kind: 'pre', muscles: musclesOf(list, byId), minutes, location }, library);
  return { items: p.items, name: p.title, kind: 'pre' as const, seconds: p.seconds };
}

/** The cool-down for a finished workout (only the sets you did count). */
export function cooldownFor(w: Workout, byId: Map<string, Exercise>, library: Exercise[], location: Location | null) {
  const m = workoutMuscles(w, byId);
  const p = planStretches({ kind: 'post', muscles: m, minutes: w.cooldownMin ?? cooldownMinutes(m), location }, library);
  return { items: p.items, name: p.title, kind: 'post' as const, workoutId: w.id, seconds: p.seconds };
}
