// Runs in the background when Android asks for the widget to be drawn.

import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { dateKey } from '../dates';
import { loadWidgetData } from './data';
import { TodayWidget } from './TodayWidget';

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  if (props.widgetAction === 'WIDGET_DELETED' || props.widgetAction === 'WIDGET_CLICK') return;
  const d = await loadWidgetData();
  props.renderWidget(<TodayWidget d={d} today={dateKey(new Date())} />);
}
