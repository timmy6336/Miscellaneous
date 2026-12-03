// Saves the widget summary and redraws any widgets on the home screen.

import { Platform } from 'react-native';
import { WidgetData, saveWidgetData } from './data';

export async function updateWidget(d: WidgetData): Promise<void> {
  await saveWidgetData(d);
  if (Platform.OS !== 'android') return;
  try {
    const { requestWidgetUpdate } = await import('react-native-android-widget');
    const { TodayWidget } = await import('./TodayWidget');
    await requestWidgetUpdate({ widgetName: 'Today', renderWidget: () => <TodayWidget d={d} today={d.date} /> });
  } catch {
    // No widget support or none added; nothing to do.
  }
}
