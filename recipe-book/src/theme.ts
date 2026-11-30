const light = {
  scheme: 'light' as 'light' | 'dark',
  bg: '#FBF7F3',
  card: '#FFFFFF',
  elevated: '#FFFFFF',
  text: '#221A16',
  muted: '#7A6F68',
  faint: '#BDB3AB',
  border: '#EEE6DF',
  accent: '#EC5B2C',
  accentSoft: '#FDE9DF',
  onAccent: '#FFFFFF',
  sage: '#3E8E6E',
  sageSoft: '#E3F2EB',
  made: '#2E9461',
  madeSoft: '#E2F3E9',
  planned: '#3A6FD8',
  plannedSoft: '#E4ECFB',
  error: '#D0342C',
  overlay: 'rgba(20,12,8,0.38)',
  inputBg: '#F5EFE9',
  protein: '#3B82D6',
  carbs: '#E5A50A',
  fat: '#D9547B',
  star: '#F2B01E',
  shadow: '#5A3A2A',
};

const dark: typeof light = {
  scheme: 'dark',
  bg: '#141010',
  card: '#1F1917',
  elevated: '#28211E',
  text: '#F4EDE7',
  muted: '#A99E96',
  faint: '#5F5550',
  border: '#2F2724',
  accent: '#FF7A45',
  accentSoft: '#3B2117',
  onAccent: '#FFFFFF',
  sage: '#6CC39E',
  sageSoft: '#173026',
  made: '#55C487',
  madeSoft: '#18301F',
  planned: '#7FA2FF',
  plannedSoft: '#1D2640',
  error: '#FF6B6B',
  overlay: 'rgba(0,0,0,0.6)',
  inputBg: '#2A2320',
  protein: '#6AA8F0',
  carbs: '#F2C14E',
  fat: '#F07FA0',
  star: '#F6C343',
  shadow: '#000000',
};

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
