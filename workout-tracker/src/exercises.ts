// The exercise library (bundled Free Exercise DB + your own) and matching typed names to it.

import { APP_STRETCHES } from './data/appStretches';
import DB from './data/exercises.json';
import EXTRA from './data/extra.json';
import { Exercise, Muscle } from './types';

/** Free Exercise DB first (it's what routine names are matched against), then everkinetic, yoga poses and the app's own moves. */
export const MAIN_DB: Exercise[] = DB as Exercise[];
export const BUNDLED: Exercise[] = [...MAIN_DB, ...(EXTRA as Exercise[]), ...APP_STRETCHES];
const BY_ID = new Map(BUNDLED.map((e) => [e.id, e]));

const IMG_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';

export function imageUrls(e: Exercise): string[] {
  if (e.imageUrls?.length) return e.imageUrls;
  return Array.from({ length: e.images }, (_, i) => `${IMG_BASE}${encodeURIComponent(e.id)}/${i}.jpg`);
}

export const MUSCLE_LABEL: Record<Muscle, string> = {
  abdominals: 'Abs',
  abductors: 'Abductors',
  adductors: 'Adductors',
  biceps: 'Biceps',
  calves: 'Calves',
  chest: 'Chest',
  forearms: 'Forearms',
  glutes: 'Glutes',
  hamstrings: 'Hamstrings',
  lats: 'Lats',
  'lower back': 'Lower back',
  'middle back': 'Mid back',
  neck: 'Neck',
  quadriceps: 'Quads',
  shoulders: 'Shoulders',
  traps: 'Traps',
  triceps: 'Triceps',
};

/** Muscles shown in the recovery view, roughly head to toe. */
export const MAIN_MUSCLES: Muscle[] = ['shoulders', 'chest', 'lats', 'middle back', 'traps', 'biceps', 'triceps', 'forearms', 'abdominals', 'lower back', 'glutes', 'quadriceps', 'hamstrings', 'adductors', 'calves'];

export const MUSCLE_GROUPS: { label: string; muscles: Muscle[] }[] = [
  { label: 'Chest', muscles: ['chest'] },
  { label: 'Back', muscles: ['lats', 'middle back', 'lower back', 'traps'] },
  { label: 'Shoulders', muscles: ['shoulders'] },
  { label: 'Arms', muscles: ['biceps', 'triceps', 'forearms'] },
  { label: 'Core', muscles: ['abdominals'] },
  { label: 'Legs', muscles: ['quadriceps', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'] },
];

// ---------------------------------------------------------------------------
// Matching names

/** Normalises gym shorthand and plurals so "DB RDLs" and "Dumbbell Romanian Deadlift" compare equal. */
export function normalize(s: string): string {
  let n = ` ${s.toLowerCase()} `
    .replace(/[’']/g, '')
    .replace(/[()[\],.;:!?"]/g, ' ')
    .replace(/[–—/+&]/g, ' ')
    .replace(/-/g, ' ');
  const subs: [RegExp, string][] = [
    [/\bdbs?\b/g, 'dumbbell'],
    [/\bdumbbells\b/g, 'dumbbell'],
    [/\bbbs?\b/g, 'barbell'],
    [/\bkbs?\b/g, 'kettlebell'],
    [/\bkettlebells\b/g, 'kettlebell'],
    [/\bsl\s+rdl\b/g, 'one leg romanian deadlift'],
    [/\brdls?\b/g, 'romanian deadlift'],
    [/\bsldl\b/g, 'stiff legged deadlift'],
    [/\bohp\b/g, 'overhead press'],
    [/\bbss\b/g, 'bulgarian split squat'],
    [/\b(single|one)\s+arm(ed)?\b/g, 'one arm'],
    [/\b(single|one)\s+leg(ged)?\b/g, 'one leg'],
    [/\b(two|double)\s+arm(ed)?\b/g, 'two arm'],
    [/\bpull\s?ups?\b/g, 'pullup'],
    [/\bchin\s?ups?\b/g, 'chinup'],
    [/\bpush\s?ups?\b/g, 'pushup'],
    [/\bsit\s?ups?\b/g, 'situp'],
    [/\bstep\s?ups?\b/g, 'stepup'],
    [/\bskull\s?crushers?\b/g, 'skullcrusher'],
    [/\btriceps\b/g, 'tricep'],
    [/\bbiceps\b/g, 'bicep'],
    [/\b(flyes|flys|flies|flye)\b/g, 'fly'],
    [/\bdelts?\b/g, 'delt'],
    [/\braises\b/g, 'raise'],
    [/\bcurls\b/g, 'curl'],
    [/\brows\b/g, 'row'],
    [/\bpresses\b/g, 'press'],
    [/\bsquats\b/g, 'squat'],
    [/\blunges\b/g, 'lunge'],
    [/\bdeadlifts\b/g, 'deadlift'],
    [/\bdead\s?lifts?\b/g, 'deadlift'],
    [/\bpull\s?downs?\b/g, 'pulldown'],
    [/\bpush\s?downs?\b/g, 'pushdown'],
    [/\bsupermans\b/g, 'superman'],
    [/\bhyperextensions\b/g, 'hyperextension'],
    [/\bextensions\b/g, 'extension'],
    [/\bbridges\b/g, 'bridge'],
    [/\bthrusts\b/g, 'thrust'],
    [/\bpumps\b/g, 'pump'],
    [/\bshrugs\b/g, 'shrug'],
    [/\bdips\b/g, 'dip'],
    [/\bcrunches\b/g, 'crunch'],
    [/\bplanks\b/g, 'plank'],
    [/\bbent\s+over\b/g, 'bentover'],
  ];
  for (const [re, to] of subs) n = n.replace(re, to);
  return n.replace(/\s+/g, ' ').trim();
}

const STOP = new Set(['the', 'a', 'an', 'with', 'to', 'of', 'on', 'for', 'and', 'or', 'your', 'strict', 'standing', 'variation', 'version', 'style']);
const EQUIPMENT_WORDS: Record<string, string> = { dumbbell: 'dumbbell', barbell: 'barbell', kettlebell: 'kettlebells', cable: 'cable', machine: 'machine', band: 'bands', bands: 'bands', smith: 'machine' };

const tokens = (s: string) => normalize(s).split(' ').filter((w) => w && !STOP.has(w));

/** Common gym names -> best exercise in the database (normalised name -> id). */
const ALIASES: Record<string, string> = {
  'dumbbell floor press': 'Dumbbell_Floor_Press',
  'floor press': 'Dumbbell_Floor_Press',
  'bentover one arm dumbbell row': 'One-Arm_Dumbbell_Row',
  'one arm dumbbell row': 'One-Arm_Dumbbell_Row',
  'dumbbell row': 'One-Arm_Dumbbell_Row',
  'renegade row': 'Alternating_Renegade_Row',
  'dumbbell overhead press': 'Standing_Dumbbell_Press',
  'standing dumbbell overhead press': 'Standing_Dumbbell_Press',
  'dumbbell shoulder press': 'Dumbbell_Shoulder_Press',
  'overhead press': 'Barbell_Shoulder_Press',
  'military press': 'Barbell_Shoulder_Press',
  'push press': 'Push_Press',
  'dumbbell push press': 'Standing_Dumbbell_Press',
  'bicep curl': 'Dumbbell_Bicep_Curl',
  'dumbbell bicep curl': 'Dumbbell_Bicep_Curl',
  'dumbbell curl': 'Dumbbell_Bicep_Curl',
  'hammer curl': 'Hammer_Curls',
  'overhead tricep extension': 'Standing_Dumbbell_Triceps_Extension',
  'dumbbell overhead tricep extension': 'Standing_Dumbbell_Triceps_Extension',
  'tricep extension': 'Standing_Dumbbell_Triceps_Extension',
  skullcrusher: 'Lying_Dumbbell_Tricep_Extension',
  'dumbbell skullcrusher': 'Lying_Dumbbell_Tricep_Extension',
  'floor skullcrusher': 'Lying_Dumbbell_Tricep_Extension',
  'tricep kickback': 'Tricep_Dumbbell_Kickback',
  'goblet squat': 'Goblet_Squat',
  'dumbbell front squat': 'Dumbbell_Squat',
  'dumbbell squat': 'Dumbbell_Squat',
  'sumo goblet squat': 'Plie_Dumbbell_Squat',
  'wide stance goblet squat': 'Plie_Dumbbell_Squat',
  'sumo squat': 'Plie_Dumbbell_Squat',
  'plie squat': 'Plie_Dumbbell_Squat',
  'romanian deadlift': 'Romanian_Deadlift',
  'dumbbell romanian deadlift': 'Stiff-Legged_Dumbbell_Deadlift',
  'one leg romanian deadlift': 'Kettlebell_One-Legged_Deadlift',
  'one leg deadlift': 'Kettlebell_One-Legged_Deadlift',
  'stiff legged deadlift': 'Stiff-Legged_Barbell_Deadlift',
  'reverse lunge': 'Dumbbell_Rear_Lunge',
  'rear lunge': 'Dumbbell_Rear_Lunge',
  'walking lunge': 'Bodyweight_Walking_Lunge',
  'dumbbell walking lunge': 'Bodyweight_Walking_Lunge',
  lunge: 'Dumbbell_Lunges',
  'dumbbell lunge': 'Dumbbell_Lunges',
  'bulgarian split squat': 'Split_Squat_with_Dumbbells',
  'split squat': 'Split_Squats',
  'one leg glute bridge': 'Single_Leg_Glute_Bridge',
  'glute bridge': 'Butt_Lift_Bridge',
  'hip bridge': 'Butt_Lift_Bridge',
  'floor hip thrust': 'Barbell_Hip_Thrust',
  'hip thrust': 'Barbell_Hip_Thrust',
  'dumbbell hip thrust': 'Barbell_Hip_Thrust',
  'frog pump': 'Butt_Lift_Bridge',
  'lateral raise': 'Side_Lateral_Raise',
  'side lateral raise': 'Side_Lateral_Raise',
  'dumbbell lateral raise': 'Side_Lateral_Raise',
  'rear delt fly': 'Reverse_Flyes',
  'bentover rear delt fly': 'Reverse_Flyes',
  'reverse fly': 'Reverse_Flyes',
  'rear delt raise': 'Seated_Bent-Over_Rear_Delt_Raise',
  'front raise': 'Front_Dumbbell_Raise',
  'bentover two arm dumbbell row': 'Bent_Over_Two-Dumbbell_Row',
  'two arm dumbbell row': 'Bent_Over_Two-Dumbbell_Row',
  'bentover dumbbell row': 'Bent_Over_Two-Dumbbell_Row',
  'bentover row': 'Bent_Over_Barbell_Row',
  'barbell row': 'Bent_Over_Barbell_Row',
  'bench press': 'Barbell_Bench_Press_-_Medium_Grip',
  'barbell bench press': 'Barbell_Bench_Press_-_Medium_Grip',
  'dumbbell bench press': 'Dumbbell_Bench_Press',
  'incline dumbbell press': 'Incline_Dumbbell_Press',
  'incline bench press': 'Barbell_Incline_Bench_Press_-_Medium_Grip',
  squat: 'Barbell_Squat',
  'back squat': 'Barbell_Squat',
  'barbell squat': 'Barbell_Squat',
  'front squat': 'Front_Squat_Clean_Grip',
  deadlift: 'Barbell_Deadlift',
  'barbell deadlift': 'Barbell_Deadlift',
  'sumo deadlift': 'Sumo_Deadlift',
  pullup: 'Pullups',
  chinup: 'Chin-Up',
  pushup: 'Pushups',
  dip: 'Dips_-_Triceps_Version',
  'chest dip': 'Dips_-_Chest_Version',
  'cable row': 'Seated_Cable_Rows',
  'seated cable row': 'Seated_Cable_Rows',
  'lat pulldown': 'Wide-Grip_Lat_Pulldown',
  'leg press': 'Leg_Press',
  'leg curl': 'Lying_Leg_Curls',
  'leg extension': 'Leg_Extensions',
  'calf raise': 'Standing_Calf_Raises',
  'dumbbell calf raise': 'Calf_Raise_On_A_Dumbbell',
  plank: 'Plank',
  'side plank': 'Push_Up_to_Side_Plank',
  crunch: 'Crunches',
  situp: 'Sit-Up',
  'russian twist': 'Russian_Twist',
  'mountain climber': 'Mountain_Climbers',
  'farmers walk': 'Farmers_Walk',
  'farmer carry': 'Farmers_Walk',
  'kettlebell swing': 'One-Arm_Kettlebell_Swings',
  'dumbbell shrug': 'Dumbbell_Shrug',
  shrug: 'Dumbbell_Shrug',
  'arnold press': 'Arnold_Dumbbell_Press',
  stepup: 'Dumbbell_Step_Ups',
  'dumbbell stepup': 'Dumbbell_Step_Ups',
  'face pull': 'Face_Pull',
  'cable fly': 'Cable_Crossover',
  'dumbbell fly': 'Dumbbell_Flyes',
  'chest fly': 'Dumbbell_Flyes',
};
const ALIAS_KEYS = Object.keys(ALIASES)
  .map((k) => ({ key: normalize(k), id: ALIASES[k] }))
  .sort((a, b) => b.key.length - a.key.length);

export type Match = { exercise: Exercise; score: number; via: 'exact' | 'alias' | 'fuzzy' };

function fuzzyScore(q: string[], e: Exercise, qNorm: string): number {
  const c = tokens(e.name);
  if (!q.length || !c.length) return 0;
  const cs = new Set(c);
  const qs = new Set(q);
  let hit = 0;
  for (const w of qs) if (cs.has(w)) hit++;
  let score = (2 * hit) / (qs.size + cs.size);
  // Equipment named in the query should match the exercise's equipment.
  for (const w of qs) {
    const eq = EQUIPMENT_WORDS[w];
    if (eq) score += e.equipment === eq ? 0.12 : -0.15;
  }
  if (normalize(e.name).includes(qNorm)) score += 0.15;
  // Prefer strength exercises over stretches with similar names.
  if (e.category === 'stretching' && !qs.has('stretch')) score -= 0.2;
  return score;
}

/**
 * Finds the database exercise for a typed name. Tries an exact name, then the
 * alias table (longest alias contained in the name, with equipment words
 * respected), then fuzzy word overlap.
 */
export function matchExercise(name: string, library: Exercise[] = MAIN_DB): Match | null {
  const qNorm = normalize(name);
  if (!qNorm) return null;
  const exact = library.find((e) => normalize(e.name) === qNorm);
  if (exact) return { exercise: exact, score: 1, via: 'exact' };
  const q = tokens(name);
  const lib = new Map(library.map((e) => [e.id, e]));
  for (const { key, id } of ALIAS_KEYS) {
    if (!(` ${qNorm} `.includes(` ${key} `) || q.join(' ') === key)) continue;
    const e = lib.get(id) ?? BY_ID.get(id);
    if (!e) continue;
    // An alias without an equipment word shouldn't override one the user named
    // (e.g. "kettlebell squat" isn't "Barbell Squat").
    const named = q.map((w) => EQUIPMENT_WORDS[w]).filter(Boolean);
    if (named.length && e.equipment && !named.includes(e.equipment) && !key.split(' ').some((w) => EQUIPMENT_WORDS[w])) continue;
    // "Single leg squat with barbell" contains "squat" but is a different exercise:
    // with 2+ extra meaningful words, a strong word-for-word match wins.
    const extra = q.filter((w) => !key.split(' ').includes(w) && !EQUIPMENT_WORDS[w]).length;
    if (extra >= 2) {
      let fz: Match | null = null;
      for (const c of library) {
        const sc = fuzzyScore(q, c, qNorm);
        if (!fz || sc > fz.score) fz = { exercise: c, score: sc, via: 'fuzzy' };
      }
      if (fz && fz.score >= 0.75) return fz;
    }
    return { exercise: e, score: 0.9, via: 'alias' };
  }
  let best: Match | null = null;
  for (const e of library) {
    const s = fuzzyScore(q, e, qNorm);
    if (!best || s > best.score) best = { exercise: e, score: s, via: 'fuzzy' };
  }
  return best && best.score >= 0.55 ? best : null;
}

/** Library search for the picker: name/muscle/equipment words, best first. */
export function searchExercises(query: string, library: Exercise[], filter?: { muscle?: Muscle | null; equipment?: string | null }): Exercise[] {
  const q = tokens(query);
  const qNorm = normalize(query);
  const pool = library.filter(
    (e) => (!filter?.muscle || e.primary.includes(filter.muscle) || e.secondary.includes(filter.muscle)) && (!filter?.equipment || e.equipment === filter.equipment),
  );
  if (!q.length) return pool.filter((e) => e.category !== 'stretching').slice(0, 80);
  const scored = pool
    .map((e) => {
      const n = normalize(e.name);
      let s = n.includes(qNorm) ? 1 + (n.startsWith(qNorm) ? 0.2 : 0) : fuzzyScore(q, e, qNorm);
      // Words matching muscles or equipment count too.
      const extra = `${e.primary.join(' ')} ${e.equipment ?? ''}`;
      for (const w of q) if (extra.includes(w)) s += 0.1;
      if (e.source) s += 0.05; // your own first
      return { e, s };
    })
    .filter((x) => x.s >= 0.4)
    .sort((a, b) => b.s - a.s || a.e.name.localeCompare(b.e.name));
  const alias = matchExercise(query, library);
  const out = scored.map((x) => x.e);
  if (alias && !out.slice(0, 3).includes(alias.exercise)) out.unshift(alias.exercise);
  return [...new Set(out)].slice(0, 80);
}

/** A user-made exercise with whatever is known. */
export function customExercise(name: string, primary: Muscle[] = [], equipment: string | null = null): Exercise {
  return {
    id: `custom:${normalize(name).replace(/\s+/g, '-')}-${Date.now().toString(36)}`,
    name: name.trim(),
    force: null,
    level: 'beginner',
    mechanic: primary.length > 1 ? 'compound' : 'isolation',
    equipment,
    primary,
    secondary: [],
    category: 'strength',
    instructions: [],
    images: 0,
    source: 'custom',
  };
}

export const isBodyweight = (e: Exercise | undefined) => !!e && (e.equipment === 'body only' || e.equipment == null) && !/weighted/i.test(e.name);
