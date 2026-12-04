// App-wide state, persisted to the phone.

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, useColorScheme } from 'react-native';
import { dateKey } from './dates';
import { Activity } from './activities';
import { BodyScan } from './bodyScan';
import { Location } from './equipment';
import { StretchLog, StretchRoutine } from './stretching';
import { BUNDLED } from './exercises';
import { AppData, KEYS, loadAll, save } from './storage';
import { resolveTheme, Theme } from './theme';
import { Exercise, Profile, Routine, Settings, Workout } from './types';

type Store = AppData & {
  t: Theme;
  today: string;
  /** Bundled + your own exercises. */
  library: Exercise[];
  byId: Map<string, Exercise>;
  active: Workout | null;
  /** Where you're training now (equipment limits), or null. */
  location: Location | null;
  setRoutines: (v: Routine[]) => void;
  upsertRoutine: (r: Routine) => void;
  deleteRoutine: (id: string) => void;
  addExercises: (e: Exercise[]) => void;
  upsertWorkout: (w: Workout) => void;
  deleteWorkout: (id: string) => void;
  setProfile: (p: Profile) => void;
  logBodyWeight: (date: string, kg: number) => void;
  updateSettings: (p: Partial<Settings>) => void;
  replaceAll: (d: AppData) => void;
  upsertStretch: (r: StretchRoutine) => void;
  deleteStretch: (id: string) => void;
  addStretchLog: (l: StretchLog) => void;
  deleteStretchLog: (id: string) => void;
  /** Adds or updates activities (matched by id, or by Health Connect id). Returns how many were new. */
  saveActivities: (list: Activity[]) => number;
  deleteActivity: (id: string) => void;
  /** Saves a body scan; the newest one updates your weight and body fat. */
  saveScan: (s: BodyScan) => void;
  deleteScan: (id: string) => void;
};

const Ctx = createContext<Store | null>(null);

export const useStore = (): Store => {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
};

export function StoreProvider({ children, fallback }: { children: ReactNode; fallback: (t: Theme) => ReactNode }) {
  const system = useColorScheme();
  const [data, setData] = useState<AppData | null>(null);
  const ref = useRef<AppData | null>(null);
  const [today, setToday] = useState(() => dateKey(new Date()));

  useEffect(() => {
    loadAll().then((d) => {
      ref.current = d;
      setData(d);
    });
  }, []);

  useEffect(() => {
    const refresh = () => setToday(dateKey(new Date()));
    const tick = setInterval(refresh, 60_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      clearInterval(tick);
      sub.remove();
    };
  }, []);

  const set = useCallback(<K extends keyof AppData>(key: K, value: AppData[K]) => {
    if (!ref.current) return;
    ref.current = { ...ref.current, [key]: value };
    setData(ref.current);
    save(KEYS[key], value);
  }, []);

  const actions = useMemo(() => {
    const cur = () => ref.current!;
    return {
      setRoutines: (v: Routine[]) => set('routines', v),
      upsertRoutine: (r: Routine) => {
        const list = cur().routines;
        set('routines', list.some((x) => x.id === r.id) ? list.map((x) => (x.id === r.id ? r : x)) : [...list, r]);
      },
      deleteRoutine: (id: string) => set('routines', cur().routines.filter((r) => r.id !== id)),
      addExercises: (e: Exercise[]) => set('exercises', [...cur().exercises.filter((x) => !e.some((y) => y.id === x.id)), ...e]),
      upsertWorkout: (w: Workout) => {
        const list = cur().workouts;
        set('workouts', list.some((x) => x.id === w.id) ? list.map((x) => (x.id === w.id ? w : x)) : [...list, w]);
      },
      deleteWorkout: (id: string) => set('workouts', cur().workouts.filter((w) => w.id !== id)),
      setProfile: (p: Profile) => set('profile', p),
      logBodyWeight: (date: string, kg: number) => set('body', [...cur().body.filter((b) => b.date !== date), { date, weightKg: kg }].sort((a, b) => a.date.localeCompare(b.date))),
      updateSettings: (p: Partial<Settings>) => set('settings', { ...cur().settings, ...p }),
      upsertStretch: (r: StretchRoutine) => {
        const list = cur().stretches;
        set('stretches', list.some((x) => x.id === r.id) ? list.map((x) => (x.id === r.id ? r : x)) : [...list, r]);
      },
      deleteStretch: (id: string) => set('stretches', cur().stretches.filter((x) => x.id !== id)),
      addStretchLog: (l: StretchLog) => set('stretchLogs', [...cur().stretchLogs, l]),
      deleteStretchLog: (id: string) => set('stretchLogs', cur().stretchLogs.filter((x) => x.id !== id)),
      saveActivities: (list: Activity[]) => {
        const all = [...cur().activities];
        let added = 0;
        for (const a of list) {
          const i = all.findIndex((x) => x.id === a.id || (a.externalId && x.externalId === a.externalId));
          if (i >= 0) all[i] = { ...a, id: all[i].id, effort: all[i].effort ?? a.effort, notes: all[i].notes || a.notes };
          else {
            all.push(a);
            added++;
          }
        }
        set('activities', all.sort((a, b) => a.startedAt - b.startedAt));
        return added;
      },
      deleteActivity: (id: string) => set('activities', cur().activities.filter((x) => x.id !== id)),
      saveScan: (sc: BodyScan) => {
        const list = [...cur().scans.filter((x) => x.id !== sc.id), sc].sort((a, b) => a.date.localeCompare(b.date));
        set('scans', list);
        // The newest scan keeps your profile current (weight, body fat for calorie maths).
        if (list[list.length - 1].id === sc.id) {
          const p = cur().profile;
          set('profile', { ...p, ...(sc.weightKg ? { weightKg: sc.weightKg } : {}), ...(sc.bodyFatPct ? { bodyFatPct: sc.bodyFatPct } : {}), ...(sc.bmr ? { measuredBmr: sc.bmr } : {}) });
          if (sc.weightKg) set('body', [...cur().body.filter((b) => b.date !== sc.date), { date: sc.date, weightKg: sc.weightKg }].sort((a, b) => a.date.localeCompare(b.date)));
        }
      },
      deleteScan: (id: string) => set('scans', cur().scans.filter((x) => x.id !== id)),
      replaceAll: (d: AppData) => (Object.keys(d) as (keyof AppData)[]).forEach((k) => set(k, d[k] as never)),
    };
  }, [set]);

  const t = resolveTheme(data?.settings.themeMode ?? 'system', system);
  const library = useMemo(() => [...(data?.exercises ?? []), ...BUNDLED], [data?.exercises]);
  const byId = useMemo(() => new Map(library.map((e) => [e.id, e])), [library]);
  const value = useMemo(() => {
    if (!data) return null;
    const active = data.workouts.find((w) => !w.endedAt) ?? null;
    const location = data.settings.locations.find((l) => l.id === data.settings.locationId) ?? null;
    return { ...data, ...actions, t, today, library, byId, active, location };
  }, [data, actions, t, today, library, byId]);
  if (!value) return <>{fallback(t)}</>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
