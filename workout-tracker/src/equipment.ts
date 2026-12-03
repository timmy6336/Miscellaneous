// What equipment an exercise needs, and whether you have it where you're training.

import { Exercise, Muscle } from './types';

export type Equipment =
  | 'dumbbells'
  | 'bench'
  | 'barbell'
  | 'rack'
  | 'ez_bar'
  | 'kettlebells'
  | 'bands'
  | 'pullup_bar'
  | 'dip_station'
  | 'cable'
  | 'machines'
  | 'smith'
  | 'medicine_ball'
  | 'exercise_ball'
  | 'box';

export const EQUIPMENT: { key: Equipment; label: string; icon: string; detail?: string }[] = [
  { key: 'dumbbells', label: 'Dumbbells', icon: '🏋️' },
  { key: 'bench', label: 'Bench', icon: '🛋️', detail: 'Flat or adjustable' },
  { key: 'barbell', label: 'Barbell & plates', icon: '🏋️‍♂️' },
  { key: 'rack', label: 'Squat rack', icon: '🏗️' },
  { key: 'ez_bar', label: 'EZ curl bar', icon: '〰️' },
  { key: 'kettlebells', label: 'Kettlebells', icon: '🔔' },
  { key: 'bands', label: 'Resistance bands', icon: '🎗️' },
  { key: 'pullup_bar', label: 'Pull-up bar', icon: '🚪' },
  { key: 'dip_station', label: 'Dip bars', icon: '⏸️' },
  { key: 'cable', label: 'Cable machine', icon: '🔗' },
  { key: 'machines', label: 'Weight machines', icon: '⚙️', detail: 'Leg press, chest press, leg curl…' },
  { key: 'smith', label: 'Smith machine', icon: '🧱' },
  { key: 'medicine_ball', label: 'Medicine ball', icon: '⚽' },
  { key: 'exercise_ball', label: 'Exercise ball', icon: '🔵' },
  { key: 'box', label: 'Plyo box / step', icon: '📦' },
];

export type Location = {
  id: string;
  name: string;
  equipment: Equipment[];
  /** Heaviest dumbbell / kettlebell you have, in kg (null = no limit). */
  maxDumbbellKg: number | null;
  maxKettlebellKg: number | null;
};

const LB = 0.45359237;
export const DEFAULT_LOCATIONS: Location[] = [
  { id: 'home', name: 'Home', equipment: ['dumbbells', 'bench'], maxDumbbellKg: 50 * LB, maxKettlebellKg: null },
  {
    id: 'gym',
    name: 'Gym',
    equipment: ['dumbbells', 'bench', 'barbell', 'rack', 'ez_bar', 'kettlebells', 'bands', 'pullup_bar', 'dip_station', 'cable', 'machines', 'smith', 'medicine_ball', 'exercise_ball', 'box'],
    maxDumbbellKg: null,
    maxKettlebellKg: null,
  },
];

const cache = new Map<string, Equipment[] | null>();

/**
 * Everything an exercise needs (bodyweight-only exercises need nothing).
 * Null means it needs something the app doesn't know about (sleds, chains,
 * atlas stones…), so it's never suggested.
 */
export function requirements(e: Exercise): Equipment[] | null {
  const hit = cache.get(e.id);
  if (hit !== undefined) return hit;
  const name = e.name.toLowerCase();
  const text = `${name} ${e.instructions.join(' ').toLowerCase()}`;
  const need = new Set<Equipment>();
  let unknown = false;

  switch (e.equipment) {
    case 'dumbbell':
      need.add('dumbbells');
      break;
    case 'barbell':
      need.add('barbell');
      if (/squat|bench press|shoulder press|military|overhead press|good morning|lunge|jm press|floor press with chains|rack/.test(name)) need.add('rack');
      break;
    case 'e-z curl bar':
      need.add('ez_bar');
      break;
    case 'kettlebells':
      need.add('kettlebells');
      break;
    case 'bands':
      need.add('bands');
      break;
    case 'cable':
      need.add('cable');
      break;
    case 'machine':
      need.add(/smith/.test(name) ? 'smith' : 'machines');
      break;
    case 'medicine ball':
      need.add('medicine_ball');
      break;
    case 'exercise ball':
      need.add('exercise_ball');
      break;
    case 'foam roll':
      unknown = true;
      break;
    case 'body only':
    case null:
      break;
    case 'other':
      // Only "other" exercises we can recognise.
      if (/pull-?ups?|chin-?ups?|chins\b|hanging|muscle.?up/.test(name)) need.add('pullup_bar');
      else if (/\bdips?\b/.test(name)) need.add('dip_station');
      else if (/push-?up|plank|crunch|sit-?up|glute bridge|hip bridge|butt lift|hyperextensions with no/.test(name)) break;
      else unknown = true;
      break;
  }

  if (/chains?\b|sled|tire|atlas|yoke|keg|log lift|car deadlift|axle|landmine|t-bar|rickshaw|conan|circus|battling ropes|prowler|trap bar|ab roller|valslide|bosu|suspension|straps|rings?\b|harness|hammer strength|leverage/.test(name)) unknown = true;
  if (/\bbands?\b|band\b/.test(name) && e.equipment !== 'bands') need.add('bands');
  if (/pull-?ups?|chin-?ups?|hanging|muscle.?up/.test(name)) need.add('pullup_bar');
  if (/\bdips?\b/.test(name) && !/bench dip/.test(name) && !/\bdip squat/.test(name)) need.add('dip_station');
  if (/\bbox\b|step-?ups?|\bstep ups?\b/.test(name) && !need.has('dumbbells')) need.add('box');
  // A bench, by name or by the instructions ("sit on a flat bench").
  if (/bench|incline|decline|preacher|seated .*(press|curl|extension|raise)/.test(name) || /\b(flat|incline|decline|adjustable|exercise|utility) bench\b|on (?:a|the) bench|bench (?:press|seat)/.test(text)) {
    if (!/bench press/.test(name) || e.equipment !== 'machine') need.add('bench');
  }
  // Step-ups onto a bench count as having a bench.
  if (/step-?ups?|step ups?/.test(name) && need.has('dumbbells')) need.add('bench');

  const out = unknown ? null : [...need];
  cache.set(e.id, out);
  return out;
}

/** Listed with a barbell or kettlebell, but commonly done holding dumbbells instead. */
const DUMBBELL_OK = new Set([
  'Goblet_Squat',
  'Kettlebell_One-Legged_Deadlift',
  'One-Arm_Kettlebell_Swings',
  'Romanian_Deadlift',
  'Barbell_Hip_Thrust',
  'Barbell_Glute_Bridge',
  'Front_Squats_With_Two_Kettlebells',
  'Kettlebell_Thruster',
  'Alternating_Kettlebell_Row',
  'Kettlebell_Sumo_High_Pull',
]);

/** What's still needed here (empty = you can do it). Null = needs something we don't know about. */
export function missingFor(e: Exercise, loc: Location | null): Equipment[] | null {
  if (!loc || e.source === 'custom') return []; // custom: we can't know; trust the user
  const req = requirements(e);
  if (!req) return null;
  const has = new Set(loc.equipment);
  if (DUMBBELL_OK.has(e.id) && has.has('dumbbells')) {
    has.add('barbell');
    has.add('kettlebells');
  }
  return req.filter((r) => !has.has(r));
}

export const isAvailable = (e: Exercise, loc: Location | null) => missingFor(e, loc)?.length === 0;

/** "50 lb dumbbells" style limit for this exercise here, in kg (null = none). */
export function weightLimit(e: Exercise, loc: Location | null): number | null {
  if (!loc) return null;
  const req = requirements(e) ?? [];
  if (req.includes('dumbbells') || (DUMBBELL_OK.has(e.id) && loc.equipment.includes('dumbbells') && !loc.equipment.includes(req.includes('barbell') ? 'barbell' : 'kettlebells'))) return loc.maxDumbbellKg;
  if (req.includes('kettlebells')) return loc.maxKettlebellKg;
  return null;
}

export const equipmentLabel = (k: Equipment) => EQUIPMENT.find((x) => x.key === k)?.label ?? k;

/** Common, well-known exercises preferred when building workouts. */
export const STAPLES = new Set(
  `Dumbbell_Bench_Press Incline_Dumbbell_Press Dumbbell_Flyes Dumbbell_Floor_Press Pushups One-Arm_Dumbbell_Row Bent_Over_Two-Dumbbell_Row Dumbbell_Shoulder_Press Standing_Dumbbell_Press Arnold_Dumbbell_Press Side_Lateral_Raise Reverse_Flyes Dumbbell_Bicep_Curl Hammer_Curls Incline_Dumbbell_Curl Concentration_Curls Standing_Dumbbell_Triceps_Extension Lying_Dumbbell_Tricep_Extension Tricep_Dumbbell_Kickback Bench_Dips Goblet_Squat Dumbbell_Lunges Dumbbell_Rear_Lunge Split_Squat_with_Dumbbells Stiff-Legged_Dumbbell_Deadlift Romanian_Deadlift Dumbbell_Step_Ups Single_Leg_Glute_Bridge Butt_Lift_Bridge Barbell_Hip_Thrust Plie_Dumbbell_Squat Dumbbell_Shrug Plank Crunches Russian_Twist Dumbbell_Side_Bend Barbell_Squat Barbell_Deadlift Barbell_Bench_Press_-_Medium_Grip Bent_Over_Barbell_Row Barbell_Shoulder_Press Pullups Chin-Up Wide-Grip_Lat_Pulldown Seated_Cable_Rows Leg_Press Lying_Leg_Curls Leg_Extensions Standing_Calf_Raises Cable_Crossover Triceps_Pushdown Face_Pull Dips_-_Triceps_Version Hanging_Leg_Raise One-Arm_Kettlebell_Swings Seated_Dumbbell_Press Alternate_Hammer_Curl Kettlebell_One-Legged_Deadlift Dumbbell_Incline_Row Standing_Dumbbell_Calf_Raise Decline_Dumbbell_Bench_Press Seated_Bent-Over_Rear_Delt_Raise Mountain_Climbers Cable_Crunch Barbell_Curl Close-Grip_Barbell_Bench_Press Incline_Push-Up Push-Ups_With_Feet_Elevated Reverse_Crunch Dead_Bug Superman Hyperextensions_Back_Extensions Inverted_Row Band_Pull_Apart Seated_Calf_Raise Smith_Machine_Squat Seated_Leg_Curl Flat_Bench_Lying_Leg_Raise Dumbbell_Squat`.split(/\s+/),
);

/**
 * Exercises you can do here that work the same main muscles (for swapping
 * something you can't do), best match first.
 */
export function substitutes(e: Exercise, library: Exercise[], loc: Location | null, limit = 4): Exercise[] {
  const prim = new Set<Muscle>(e.primary);
  const sec = new Set<Muscle>(e.secondary);
  return library
    .filter((x) => x.id !== e.id && x.category !== 'stretching' && x.primary.some((m) => prim.has(m)) && isAvailable(x, loc))
    .map((x) => {
      let s = x.primary.filter((m) => prim.has(m)).length * 2 + x.secondary.filter((m) => sec.has(m)).length * 0.5;
      if (x.mechanic === e.mechanic) s += 1;
      if (x.force && x.force === e.force) s += 1;
      if (STAPLES.has(x.id)) s += 1.5;
      if (x.level === 'expert') s -= 1;
      return { x, s };
    })
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((v) => v.x);
}
