import type { Location } from './equipment';
import type { Focus } from './generator';

export type Muscle =
  | 'abdominals'
  | 'abductors'
  | 'adductors'
  | 'biceps'
  | 'calves'
  | 'chest'
  | 'forearms'
  | 'glutes'
  | 'hamstrings'
  | 'lats'
  | 'lower back'
  | 'middle back'
  | 'neck'
  | 'quadriceps'
  | 'shoulders'
  | 'traps'
  | 'triceps';

/** An exercise from the bundled database, the wger API, or made by the user. */
export type Exercise = {
  id: string;
  name: string;
  force: string | null;
  level: string;
  mechanic: 'compound' | 'isolation' | string | null;
  equipment: string | null;
  primary: Muscle[];
  secondary: Muscle[];
  category: string;
  instructions: string[];
  /** Number of photos in the Free Exercise DB (0 for others). */
  images: number;
  /** Where it came from. Bundled DB entries have no source. */
  source?: 'wger' | 'custom';
  /** Full image URLs for wger exercises. */
  imageUrls?: string[];
  /** Link back to the source page. */
  url?: string | null;
  /** Bundled dataset it came from (main database if absent). */
  origin?: 'everkinetic' | 'yoga' | 'app';
  /** Done one side at a time (stretches/poses), if known. */
  sides?: 1 | 2;
};

export type RoutineExercise = {
  id: string;
  exerciseId: string;
  /** Name as written in the routine (may differ from the database name). */
  name: string;
  sets: number;
  /** Rep range; null = use the goal's default. */
  repMin: number | null;
  repMax: number | null;
  /** Rest between sets in seconds; null = goal default. */
  restSec: number | null;
  note: string;
  /** Swaps offered when starting ("or Hammer Curl"). Exercise ids. */
  alternatives: string[];
  /** Exercises sharing a group letter are done as a superset. */
  group: string | null;
};

export type Routine = {
  id: string;
  name: string;
  exercises: RoutineExercise[];
  notes: string;
  /** Saved stretch routine to warm up / cool down with (undefined = suggest one). 'none' = skip. */
  warmupId?: string | null;
  cooldownId?: string | null;
  createdAt: number;
  updatedAt: number;
};

export type SetLog = {
  id: string;
  /** kg, per dumbbell for dumbbell exercises; null for bodyweight. */
  weight: number | null;
  reps: number | null;
  done: boolean;
  warmup?: boolean;
  /** Suggested target when the workout started. */
  target?: { weight: number | null; reps: number } | null;
};

export type ExerciseLog = {
  id: string;
  exerciseId: string;
  name: string;
  sets: SetLog[];
  repMin: number;
  repMax: number;
  restSec: number;
  note: string;
  group: string | null;
  /** Why these targets were suggested. */
  advice?: string | null;
  /** How it felt, instead of typing numbers: shapes next time's targets. */
  feel?: Feel | null;
};

export type Feel = 'easy' | 'right' | 'hard';

export type Workout = {
  id: string;
  routineId: string | null;
  name: string;
  /** "YYYY-MM-DD" it was started. */
  date: string;
  startedAt: number;
  /** null while it's in progress. */
  endedAt: number | null;
  exercises: ExerciseLog[];
  notes: string;
  /** Average heart rate from a watch, if entered (improves calorie estimate). */
  avgHr?: number | null;
  kcal?: number | null;
  /** How hard it felt, 1-10. */
  effort?: number | null;
  /** Minutes you said you had ("Train now"), and the cool-down length planned for it. */
  plannedMin?: number | null;
  cooldownMin?: number | null;
  /** Calories sent to the Recipe Book app. */
  sentToRecipeBook?: boolean;
};

export type Goal = 'fat_loss' | 'muscle' | 'strength' | 'maintain' | 'endurance';
export type Experience = 'beginner' | 'intermediate' | 'advanced';

export type Profile = {
  name: string;
  sex: 'male' | 'female';
  birthYear: number | null;
  heightCm: number | null;
  weightKg: number | null;
  bodyFatPct: number | null;
  restingHr: number | null;
  goal: Goal;
  experience: Experience;
  /** Workouts per week you're aiming for. */
  daysPerWeek: number;
  units: 'imperial' | 'metric';
  /** Resting burn measured by a body scan (kcal/day); used instead of a formula when set. */
  measuredBmr?: number | null;
  /** Things to keep in mind (injuries etc.). Shown on the home screen; not used in maths. */
  healthNotes: string;
};

export type BodyEntry = { date: string; weightKg: number };

export type Settings = {
  themeMode: 'system' | 'light' | 'dark';
  restTimer: boolean;
  /** Places you train and the equipment there. */
  locations: Location[];
  /** Where you are now (null = no equipment limits). */
  locationId: string | null;
  /** Workout builder preferences. */
  genCount: number;
  genFocus: Focus;
  /**
   * Habit coach: time-boxed sessions, streaks and milestones, the starter plan,
   * feel buttons and "never miss twice" nudges. Off = a plain routine tracker
   * that still recommends what to train.
   */
  coach: boolean;
  /** Your own demo video per exercise/stretch id (a YouTube link). */
  videos: Record<string, string>;
  /** Your YouTube Data API key, to find demo videos automatically. Kept out of backups. */
  youtubeKey?: string;
  /** Built workouts avoid exercises done in this many past days (0 = off). */
  mixUpDays: number;
  /** Built workouts pair non-competing exercises as supersets (fits more into short sessions). */
  supersets: boolean;
  /** Suggest lighter warm-up sets before the working weight. */
  warmupSets: boolean;
  /** First-run questions answered. */
  onboarded: boolean;
  /** Minutes you usually have ("Train now"); 0 = a routine's full length. */
  sessionMinutes: number;
  /** Days you plan to train, 0 = Sunday … 6 = Saturday. */
  planDays: number[];
  /** Workout reminders on planned days, at "HH:MM". */
  reminders: boolean;
  reminderTime: string;
  /** A short daily stretch reminder. */
  stretchReminder: boolean;
  stretchTime: string;
  /** When the plan started (days before it don't count as missed). */
  planSince: string | null;
  /** Health Connect: read weight/heart rate, save workouts. */
  health: boolean;
  /** Offer to send workout calories to the Recipe Book app. */
  recipeBook: boolean;
  /** The 4-week starter path, if you're on it. */
  starter: { startedOn: string } | null;
};

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
