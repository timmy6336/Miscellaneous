// Local reminders (no server): workouts on planned days, a daily stretch,
// and "never miss twice" nudges. Rescheduled whenever anything changes.

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { Reminder } from './habits';

const CHANNEL = 'reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

let channelReady = false;
async function channel() {
  if (channelReady || Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Workout & stretch reminders', importance: Notifications.AndroidImportance.DEFAULT });
  channelReady = true;
}

/** Asks for permission if needed (only call when the person turns reminders on). */
export async function askPermission(): Promise<boolean> {
  try {
    await channel();
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return true;
    if (!cur.canAskAgain) return false;
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Replaces all scheduled reminders with these. Never prompts. */
export async function scheduleReminders(list: Reminder[]): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!list.length || !(await Notifications.getPermissionsAsync()).granted) return;
    await channel();
    for (const r of list.slice(0, 40)) {
      await Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body, data: { action: r.action } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL },
      });
    }
  } catch {
    // Reminders are a convenience; never break the app over them.
  }
}

/** The reminder that opened the app (none on web, where notifications aren't available). */
export const useLastNotificationResponse: () => Notifications.NotificationResponse | null | undefined = Platform.OS === 'web' ? () => null : Notifications.useLastNotificationResponse;
export const clearLastResponse = () => Notifications.clearLastNotificationResponseAsync?.().catch(() => {});
