import AsyncStorage from '@react-native-async-storage/async-storage';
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
};

export const DEFAULT_SETTINGS: Settings = { themeMode: 'system', restTimer: true, locations: DEFAULT_LOCATIONS, locationId: 'home', genCount: 5, genFocus: 'auto' };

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
  const [routines, workouts, exercises, profile, body, settings, stretches, stretchLogs] = await Promise.all([
    load<Routine[]>(KEYS.routines, []),
    load<Workout[]>(KEYS.workouts, []),
    load<Exercise[]>(KEYS.exercises, []),
    load<Partial<Profile>>(KEYS.profile, {}),
    load<BodyEntry[]>(KEYS.body, []),
    load<Partial<Settings>>(KEYS.settings, {}),
    load<StretchRoutine[]>(KEYS.stretches, []),
    load<StretchLog[]>(KEYS.stretchLogs, []),
  ]);
  return { routines, workouts, exercises, profile: { ...DEFAULT_PROFILE, ...profile }, body, settings: { ...DEFAULT_SETTINGS, ...settings }, stretches, stretchLogs };
}

export const BACKUP_KIND = 'replog-backup';

export const makeBackup = (d: AppData) => JSON.stringify({ kind: BACKUP_KIND, version: 1, exportedAt: new Date().toISOString(), ...d });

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
    settings: { ...DEFAULT_SETTINGS, ...o.settings },
    stretches: o.stretches ?? [],
    stretchLogs: o.stretchLogs ?? [],
  };
}
