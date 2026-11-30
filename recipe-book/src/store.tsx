// App-wide state: everything persisted to the phone, plus the theme and "today".

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, useColorScheme } from 'react-native';
import { makePlan, Plan, Profile, WeightEntry } from './body';
import { dateKey } from './dates';
import { Product } from './foodfacts';
import { addCategory, normalizeCategory } from './recipes';
import { AppData, loadAll, saveCategories, saveFoods, saveLog, saveProfile, saveRecipes, saveSettings, saveShopping, saveWeights } from './storage';
import { resolveTheme, Theme } from './theme';
import { LogEntry, Macros, Recipe, Settings, ShoppingItem } from './types';

type Store = AppData & {
  t: Theme;
  today: string;
  setRecipes: (v: Recipe[]) => void;
  upsertRecipe: (r: Recipe) => void;
  deleteRecipe: (id: string) => void;
  setCategories: (v: string[]) => void;
  /** Adds a category if new; returns the stored name. */
  createCategory: (name: string) => string | null;
  updateSettings: (patch: Partial<Settings>) => void;
  setLog: (v: LogEntry[]) => void;
  addLog: (e: LogEntry) => void;
  removeLog: (id: string) => void;
  setShopping: (v: ShoppingItem[]) => void;
  setProfile: (p: Profile | null) => void;
  /** Records a weigh-in (replaces any for the same day). */
  logWeight: (date: string, kg: number) => void;
  removeWeight: (date: string) => void;
  /** Remembers a scanned product (most recent first). */
  rememberFood: (p: Product) => void;
  replaceAll: (d: AppData) => void;
  /** The plan from the profile, if there is one. */
  plan: Plan | null;
  /** Daily goals in effect: from the plan when the profile sets them, else the user's own. */
  goals: Macros;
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

  // Keep "today" right if the app stays open past midnight.
  useEffect(() => {
    const refresh = () => setToday(dateKey(new Date()));
    const tick = setInterval(refresh, 60_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      clearInterval(tick);
      sub.remove();
    };
  }, []);

  const set = useCallback(<K extends keyof AppData>(key: K, value: AppData[K], save: (v: AppData[K]) => void) => {
    if (!ref.current) return;
    ref.current = { ...ref.current, [key]: value };
    setData(ref.current);
    save(value);
  }, []);

  const actions = useMemo(() => {
    const cur = () => ref.current!;
    const setRecipes = (v: Recipe[]) => set('recipes', v, saveRecipes);
    const setCategories = (v: string[]) => set('categories', v, saveCategories);
    const setLog = (v: LogEntry[]) => set('log', v, saveLog);
    const setShopping = (v: ShoppingItem[]) => set('shopping', v, saveShopping);
    const setWeights = (v: WeightEntry[]) => set('weights', [...v].sort((a, b) => a.date.localeCompare(b.date)), saveWeights);
    return {
      setRecipes,
      upsertRecipe: (r: Recipe) => {
        const list = cur().recipes;
        setRecipes(list.some((x) => x.id === r.id) ? list.map((x) => (x.id === r.id ? r : x)) : [r, ...list]);
      },
      deleteRecipe: (id: string) => setRecipes(cur().recipes.filter((r) => r.id !== id)),
      setCategories,
      createCategory: (name: string) => {
        const n = normalizeCategory(name);
        if (!n) return null;
        const existing = cur().categories.find((c) => c.toLowerCase() === n.toLowerCase());
        if (existing) return existing;
        setCategories(addCategory(cur().categories, n));
        return n;
      },
      updateSettings: (patch: Partial<Settings>) => set('settings', { ...cur().settings, ...patch }, saveSettings),
      setLog,
      addLog: (e: LogEntry) => setLog([...cur().log, e]),
      removeLog: (id: string) => setLog(cur().log.filter((e) => e.id !== id)),
      setShopping,
      setProfile: (p: Profile | null) => set('profile', p, saveProfile),
      logWeight: (date: string, kg: number) => setWeights([...cur().weights.filter((w) => w.date !== date), { date, kg }]),
      removeWeight: (date: string) => setWeights(cur().weights.filter((w) => w.date !== date)),
      rememberFood: (p: Product) => set('foods', [p, ...cur().foods.filter((f) => f.barcode !== p.barcode)].slice(0, 60), saveFoods),
      replaceAll: (d: AppData) => {
        setRecipes(d.recipes);
        setCategories(d.categories);
        set('settings', d.settings, saveSettings);
        setLog(d.log);
        setShopping(d.shopping);
        set('profile', d.profile, saveProfile);
        setWeights(d.weights);
        set('foods', d.foods, saveFoods);
      },
    };
  }, [set]);

  const t = resolveTheme(data?.settings.themeMode ?? 'system', system);
  const plan = useMemo(() => (data?.profile ? makePlan(data.profile, data.weights, data.log, today) : null), [data?.profile, data?.weights, data?.log, today]);
  const value = useMemo(() => {
    if (!data) return null;
    const goals = plan && data.profile?.autoGoals ? plan.goals : data.settings.goals;
    return { ...data, ...actions, t, today, plan, goals };
  }, [data, actions, t, today, plan]);
  if (!value) return <>{fallback(t)}</>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
