const light = {
  scheme: 'light' as 'light' | 'dark',
  bg: '#F5F6FB',
  card: '#FFFFFF',
  elevated: '#FFFFFF',
  text: '#14152B',
  muted: '#676A85',
  faint: '#AEB1C7',
  border: '#E6E8F2',
  accent: '#4F46E5',
  accentSoft: '#E8E7FD',
  onAccent: '#FFFFFF',
  energy: '#F97316',
  energySoft: '#FFEDDC',
  good: '#16A34A',
  goodSoft: '#DCF5E5',
  warn: '#D97706',
  warnSoft: '#FDF0D5',
  bad: '#DC2626',
  badSoft: '#FDE2E2',
  error: '#DC2626',
  overlay: 'rgba(10,12,30,0.4)',
  inputBg: '#EEF0F7',
  shadow: '#1E1B4B',
};

const dark: typeof light = {
  scheme: 'dark',
  bg: '#0D0E1A',
  card: '#171829',
  elevated: '#1F2035',
  text: '#EEEFFA',
  muted: '#9C9FBA',
  faint: '#555872',
  border: '#26283E',
  accent: '#8B85FF',
  accentSoft: '#26244D',
  onAccent: '#FFFFFF',
  energy: '#FB923C',
  energySoft: '#3A2414',
  good: '#4ADE80',
  goodSoft: '#14301F',
  warn: '#FBBF24',
  warnSoft: '#33280F',
  bad: '#F87171',
  badSoft: '#3A1818',
  error: '#F87171',
  overlay: 'rgba(0,0,0,0.6)',
  inputBg: '#20223A',
  shadow: '#000000',
};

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
