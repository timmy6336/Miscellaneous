// What the home-screen widget shows: a small summary the app saves whenever
// anything changes, so the widget never has to work anything out itself.

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DayStatus } from '../habits';

export type WidgetData = {
  /** Day this was worked out for; a stale summary shows a generic prompt. */
  date: string;
  kicker: string;
  title: string;
  sub: string;
  trainedToday: boolean;
  streak: number;
  days: DayStatus[];
  todayIndex: number;
  dark: boolean;
};

const KEY = 'replog/widget/v1';

export const saveWidgetData = (d: WidgetData) => AsyncStorage.setItem(KEY, JSON.stringify(d)).catch(() => {});

export async function loadWidgetData(): Promise<WidgetData | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
