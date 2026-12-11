import AsyncStorage from '@react-native-async-storage/async-storage';
import { dateKey } from './dates';
import { defaultPlanDays } from './habits';
import type { Activity } from './activities';
import type { BodyScan } from './bodyScan';
import { DEFAULT_LOCATIONS } from './equipment';
import { StretchLog, StretchRoutine } from './stretching';
import { BodyEntry, Exercise, Profile, Routine, Settings, Workout } from './types';

export const KEYS = {
  routines: 'replog/routines/v1',
  workouts: 'replog/workouts/v1',
  exercises: 'replog/exercises/v1',
  profile: 'replog/profile/v1',
  body: 'replog/body/v1',
  settings: 'replog/settings/v1',
  stretches: 'replog/stretches/v1',
  stretchLogs: 'replog/stretch-logs/v1',
  activities: 'replog/activities/v1',
  scans: 'replog/body-scans/v1',
};

export const DEFAULT_SETTINGS: Settings = { themeMode: 'system', restTimer: true, locations: DEFAULT_LOCATIONS, locationId: 'home', genCount: 5,
  genFocus: 'auto',
  coach: true,
  mixUpDays: 14,
  supersets: true,
  warmupSets: true,
  videos: {},
  onboarded: false,
  sessionMinutes: 30,
  planDays: [1, 3, 5],
  reminders: false,
  reminderTime: '18:00',
  stretchReminder: false,
  stretchTime: '21:00',
  planSince: null,
  recipeBook: false,
  health: false,
  starter: null,
};

export const DEFAULT_PROFILE: Profile = {
  name: '',
  sex: 'male',
  birthYear: null,
  heightCm: null,
  weightKg: null,
  bodyFatPct: null,
  restingHr: null,
  goal: 'muscle',
  experience: 'beginner',
  daysPerWeek: 4,
  units: 'imperial',
  healthNotes: '',
};

export type AppData = {
  routines: Routine[];
  workouts: Workout[];
  /** Your own and online-looked-up exercises (the bundled ones aren't stored). */
  exercises: Exercise[];
  profile: Profile;
  body: BodyEntry[];
  settings: Settings;
  /** Saved stretch routines. */
  stretches: StretchRoutine[];
  /** Stretch sessions you've done. */
  stretchLogs: StretchLog[];
  /** Hikes, runs, rides… (logged, imported or synced). */
  activities: Activity[];
  /** Body composition scans (smart scale reports). */
  scans: BodyScan[];
};

async function load<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export const save = (key: string, value: unknown): Promise<void> => AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});

export async function loadAll(): Promise<AppData> {
  const [routines, workouts, exercises, profile, body, settings, stretches, stretchLogs, activities, scans] = await Promise.all([
    load<Routine[]>(KEYS.routines, []),
    load<Workout[]>(KEYS.workouts, []),
    load<Exercise[]>(KEYS.exercises, []),
    load<Partial<Profile>>(KEYS.profile, {}),
    load<BodyEntry[]>(KEYS.body, []),
    load<Partial<Settings>>(KEYS.settings, {}),
    load<StretchRoutine[]>(KEYS.stretches, []),
    load<StretchLog[]>(KEYS.stretchLogs, []),
    load<Activity[]>(KEYS.activities, []),
    load<BodyScan[]>(KEYS.scans, []),
  ]);
  const s: Settings = { ...DEFAULT_SETTINGS, ...settings };
  // People who were using the app before the first-run questions existed skip them.
  if (settings.onboarded === undefined && (routines.length || workouts.length)) {
    s.onboarded = true;
    // ...and keep getting their routines at full length.
    if (settings.sessionMinutes === undefined && routines.length) s.sessionMinutes = 0;
    // Only beginners get the habit coach switched on for them.
    if (settings.coach === undefined) s.coach = profile.experience === 'beginner';
  }
  // Plan days from the old "workouts per week" number, starting now.
  if (settings.planDays === undefined && profile.daysPerWeek) s.planDays = defaultPlanDays(profile.daysPerWeek);
  if (settings.planSince === undefined && s.onboarded) s.planSince = dateKey(new Date());
  return { routines, workouts, exercises, profile: { ...DEFAULT_PROFILE, ...profile }, body, settings: s, stretches, stretchLogs, activities, scans };
}

export const BACKUP_KIND = 'replog-backup';

/** The backup text. Your API key stays on the phone. */
export const makeBackup = (d: AppData) => {
  const { youtubeKey: _key, ...settings } = d.settings;
  return JSON.stringify({ kind: BACKUP_KIND, version: 1, exportedAt: new Date().toISOString(), ...d, settings });
};

export function readBackup(text: string): AppData {
  let o: any;
  try {
    o = JSON.parse(text.trim());
  } catch {
    throw new Error("That isn't a Rep Log backup (not valid JSON).");
  }
  if (o?.kind !== BACKUP_KIND || !Array.isArray(o.workouts)) throw new Error("That isn't a Rep Log backup.");
  return {
    routines: o.routines ?? [],
    workouts: o.workouts ?? [],
    exercises: o.exercises ?? [],
    profile: { ...DEFAULT_PROFILE, ...o.profile },
    body: o.body ?? [],
    settings: { ...DEFAULT_SETTINGS, ...o.settings, youtubeKey: undefined },
    stretches: o.stretches ?? [],
    stretchLogs: o.stretchLogs ?? [],
    activities: o.activities ?? [],
    scans: o.scans ?? [],
  };
}
