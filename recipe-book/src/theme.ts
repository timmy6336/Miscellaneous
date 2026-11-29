import { useColorScheme } from 'react-native';

const light = {
  bg: '#FAF7F4',
  card: '#FFFFFF',
  text: '#1D1A17',
  muted: '#76706A',
  faint: '#B8B1AA',
  border: '#ECE6E0',
  accent: '#D9572B',
  accentSoft: '#FBE9E1',
  made: '#2F8F5B',
  madeSoft: '#E2F3E9',
  planned: '#3B6FD8',
  plannedSoft: '#E4ECFB',
  error: '#C8322F',
  overlay: 'rgba(0,0,0,0.35)',
  inputBg: '#F4EFEA',
};

const dark: typeof light = {
  bg: '#141210',
  card: '#1F1C19',
  text: '#F1ECE7',
  muted: '#A39C95',
  faint: '#5C5650',
  border: '#2E2A26',
  accent: '#FF7A4A',
  accentSoft: '#3A2219',
  made: '#55C487',
  madeSoft: '#18301F',
  planned: '#7FA2FF',
  plannedSoft: '#1D2640',
  error: '#FF6B6B',
  overlay: 'rgba(0,0,0,0.6)',
  inputBg: '#27231F',
};

export type Theme = typeof light;
export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);
