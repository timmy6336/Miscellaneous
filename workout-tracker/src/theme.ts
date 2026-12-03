import { ACCENTS, NEUTRAL, STATUS } from './suite';

// Colours come from the shared app-family tokens (suite.ts); indigo is Rep Log's own.
const make = (mode: 'light' | 'dark') => {
  const n = NEUTRAL[mode];
  const s = STATUS[mode];
  const a = ACCENTS.replog;
  return {
    scheme: mode as 'light' | 'dark',
    ...n,
    accent: mode === 'light' ? a.light : a.dark,
    accentSoft: mode === 'light' ? a.softLight : a.softDark,
    onAccent: '#FFFFFF',
    energy: mode === 'light' ? '#F97316' : '#FB923C',
    energySoft: mode === 'light' ? '#FFEDDC' : '#3A2414',
    good: s.good,
    goodSoft: s.goodSoft,
    warn: s.warn,
    warnSoft: s.warnSoft,
    bad: s.bad,
    badSoft: s.badSoft,
    error: s.bad,
  };
};

const light = make('light');
const dark: typeof light = make('dark');

export type Theme = typeof light;
export type ThemeMode = 'system' | 'light' | 'dark';

export function resolveTheme(mode: ThemeMode, system: 'light' | 'dark' | null | undefined): Theme {
  const scheme = mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;
  return scheme === 'dark' ? dark : light;
}

export const shadow = (t: Theme, level = 1) => ({
  shadowColor: t.shadow,
  shadowOpacity: t.scheme === 'dark' ? 0.35 : 0.07 * level,
  shadowRadius: 6 * level,
  shadowOffset: { width: 0, height: 2 * level },
  elevation: t.scheme === 'dark' ? 0 : 2 * level,
});

/** Colour for a recovery value 0..1. */
export const recoveryColor = (t: Theme, v: number) => (v >= 0.8 ? t.good : v >= 0.5 ? t.warn : t.bad);
export const recoverySoft = (t: Theme, v: number) => (v >= 0.8 ? t.goodSoft : v >= 0.5 ? t.warnSoft : t.badSoft);

/** A stable colour per routine name, for calendar dots and cards. */
const ROUTINE_COLORS = ['#4F46E5', '#F97316', '#0EA5E9', '#16A34A', '#DB2777', '#9333EA', '#CA8A04', '#0D9488'];
export function routineColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return ROUTINE_COLORS[Math.abs(h) % ROUTINE_COLORS.length];
}
