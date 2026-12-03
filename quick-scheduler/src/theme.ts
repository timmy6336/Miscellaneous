import { useColorScheme } from 'react-native';

import { ACCENTS, NEUTRAL, STATUS } from './suite';

// Colours come from the shared app-family tokens (suite.ts); teal is Quick Scheduler's own.
const make = (mode: 'light' | 'dark') => {
  const n = NEUTRAL[mode];
  const s = STATUS[mode];
  const a = ACCENTS.scheduler;
  const light = mode === 'light';
  return {
    bg: n.bg,
    card: n.card,
    text: n.text,
    muted: n.muted,
    faint: n.faint,
    border: n.border,
    accent: light ? a.light : a.dark,
    accentSoft: light ? a.softLight : a.softDark,
    flexible: light ? '#5EBFB4' : '#1F8F84',
    busy: light ? '#C9C8CF' : '#4A4A55',
    busyBg: n.inputBg,
    now: s.bad,
    warn: s.warn,
    warnBg: s.warnSoft,
    error: s.bad,
    ok: s.good,
    overlay: n.overlay,
  };
};

const light = make('light');
const dark: typeof light = make('dark');

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}
