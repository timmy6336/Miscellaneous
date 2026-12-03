import { ACCENTS, MACROS, NEUTRAL, STATUS } from './suite';

// Colours come from the shared app-family tokens (suite.ts); orange is Recipe Book's own.
const make = (mode: 'light' | 'dark') => {
  const n = NEUTRAL[mode];
  const s = STATUS[mode];
  const a = ACCENTS.recipebook;
  return {
    scheme: mode as 'light' | 'dark',
    ...n,
    accent: mode === 'light' ? a.light : a.dark,
    accentSoft: mode === 'light' ? a.softLight : a.softDark,
    onAccent: '#FFFFFF',
    sage: s.good,
    sageSoft: s.goodSoft,
    made: s.good,
    madeSoft: s.goodSoft,
    planned: s.info,
    plannedSoft: s.infoSoft,
    error: s.bad,
    ...MACROS[mode],
    star: mode === 'light' ? '#F2B01E' : '#F6C343',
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

/** Soft drop shadow for cards (Android elevation + iOS shadow). */
export const shadow = (t: Theme, level = 1) => ({
  shadowColor: t.shadow,
  shadowOpacity: t.scheme === 'dark' ? 0.35 : 0.08 * level,
  shadowRadius: 6 * level,
  shadowOffset: { width: 0, height: 2 * level },
  elevation: t.scheme === 'dark' ? 0 : 2 * level,
});

// Cover art for recipes without a photo: a warm gradient and an emoji.
const COVERS: [string, string][] = [
  ['#FF9A62', '#EC5B2C'],
  ['#F7C873', '#E58E26'],
  ['#8FD3A8', '#3E8E6E'],
  ['#86B6F6', '#3A6FD8'],
  ['#F59CB3', '#D9547B'],
  ['#C3A6F5', '#7C5BD6'],
  ['#7FD6D0', '#2C9A93'],
  ['#E7B38D', '#A8653A'],
];

const CATEGORY_EMOJI: Record<string, string> = {
  breakfast: '🍳',
  lunch: '🥪',
  dinner: '🍽️',
  soup: '🍲',
  salad: '🥗',
  marinade: '🍗',
  sauce: '🥫',
  side: '🥔',
  snack: '🥨',
  dessert: '🍰',
  baking: '🍞',
  drink: '🥤',
  'meal prep': '🍱',
};

const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};

export function coverFor(name: string, categories: string[]): { colors: [string, string]; emoji: string } {
  const emoji = categories.map((c) => CATEGORY_EMOJI[c.toLowerCase()]).find(Boolean) ?? '🍴';
  return { colors: COVERS[hash(name || 'recipe') % COVERS.length], emoji };
}
