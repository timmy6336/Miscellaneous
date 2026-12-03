// Shared design tokens for the app family (Rep Log, Recipe Book, Quick Scheduler).
// This file is identical in every app: same neutrals, status colours, macro
// colours, radii and type sizes. Each app only picks its own accent.
// Change it here, then copy it to the other apps.

export const NEUTRAL = {
  light: {
    bg: '#F6F5F3',
    card: '#FFFFFF',
    elevated: '#FFFFFF',
    text: '#1A1A22',
    muted: '#6B6B78',
    faint: '#B0AFB8',
    border: '#E8E6E3',
    inputBg: '#EFEEEB',
    overlay: 'rgba(15,15,25,0.4)',
    shadow: '#1F1D2B',
  },
  dark: {
    bg: '#0F0F14',
    card: '#1A1A21',
    elevated: '#23232C',
    text: '#F1F0F5',
    muted: '#A09FAD',
    faint: '#5A5966',
    border: '#2A2A33',
    inputBg: '#24242D',
    overlay: 'rgba(0,0,0,0.6)',
    shadow: '#000000',
  },
};

/** Status colours: same meaning in every app. */
export const STATUS = {
  light: { good: '#16A34A', goodSoft: '#DCF5E5', warn: '#D97706', warnSoft: '#FDF0D5', bad: '#DC2626', badSoft: '#FDE2E2', info: '#2563EB', infoSoft: '#E3EBFD' },
  dark: { good: '#4ADE80', goodSoft: '#14301F', warn: '#FBBF24', warnSoft: '#33280F', bad: '#F87171', badSoft: '#3A1818', info: '#7FA2FF', infoSoft: '#1D2640' },
};

/** Nutrition colours, wherever protein/carbs/fat appear. */
export const MACROS = {
  light: { protein: '#3B82F6', carbs: '#EAB308', fat: '#EC4899' },
  dark: { protein: '#6AA8F0', carbs: '#F2C14E', fat: '#F07FA0' },
};

/** Each app's own colour (light, dark, soft light, soft dark). */
export const ACCENTS = {
  replog: { light: '#4F46E5', dark: '#8B85FF', softLight: '#E8E7FD', softDark: '#26244D' },
  recipebook: { light: '#EA580C', dark: '#FF7A45', softLight: '#FDE9DC', softDark: '#3B2117' },
  scheduler: { light: '#0D9488', dark: '#2DD4BF', softLight: '#DDF4F1', softDark: '#123330' },
};

export const RADIUS = { chip: 12, input: 12, card: 18, hero: 24, sheet: 24 };
export const TYPE = { h1: 30, title: 20, cardTitle: 17, body: 15, small: 12.5, label: 12 };
