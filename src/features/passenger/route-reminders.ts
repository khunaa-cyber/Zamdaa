import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { reminderTriggers, routeTitle, type SavedRoute } from './saved-routes';

/**
 * Phone reminders for saved routes: local notifications, repeated weekly, so
 * they work in Expo Go without a push server. Web has none; there the app
 * shows a "leaving soon" card instead (upcomingRoute), as it does everywhere.
 */
export type ReminderResult = 'scheduled' | 'off' | 'denied' | 'unsupported';

const PREFIX = 'saved-route:';
export const supportsPhoneReminders = Platform.OS === 'ios' || Platform.OS === 'android';

let handlerSet = false;
function ensureHandler(): void {
  if (handlerSet) return;
  handlerSet = true;
  // Show the reminder even while the app is open.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

async function allowed(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

async function cancelFor(routeId: string): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled.filter((item) => item.identifier.startsWith(`${PREFIX}${routeId}:`)).map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)));
}

/** Replaces this route's reminders with ones matching its days, time and lead. */
export async function scheduleRouteReminders(route: SavedRoute): Promise<ReminderResult> {
  if (!supportsPhoneReminders) return 'unsupported';
  try {
    await cancelFor(route.id);
    const triggers = reminderTriggers(route);
    if (triggers.length === 0) return 'off';
    if (!(await allowed())) return 'denied';
    ensureHandler();
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('route-reminders', { name: 'Маршрутын сануулга', importance: AndroidImportance.HIGH });
    }
    await Promise.all(
      triggers.map((trigger, index) =>
        Notifications.scheduleNotificationAsync({
          identifier: `${PREFIX}${route.id}:${index}`,
          content: {
            title: `${route.remindMinutes} минутын дараа хөдлөх цаг`,
            body: `${routeTitle(route)} · ${route.time}. Жолооч хайх уу?`,
            data: { savedRouteId: route.id },
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, channelId: 'route-reminders', ...trigger },
        }),
      ),
    );
    return 'scheduled';
  } catch {
    return 'unsupported';
  }
}

export async function cancelRouteReminders(routeId: string): Promise<void> {
  if (!supportsPhoneReminders) return;
  await cancelFor(routeId).catch(() => undefined);
}

/** Calls `open` with the saved route id when the passenger taps a reminder (also the one that launched the app). */
export function listenForReminderTaps(open: (savedRouteId: string) => void): () => void {
  if (!supportsPhoneReminders) return () => undefined;
  const idOf = (response: Notifications.NotificationResponse | null) => {
    const value = response?.notification.request.content.data?.savedRouteId;
    return typeof value === 'string' ? value : null;
  };
  try {
    ensureHandler();
    const launched = idOf(Notifications.getLastNotificationResponse());
    if (launched) {
      open(launched);
      Notifications.clearLastNotificationResponse();
    }
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const id = idOf(response);
      if (id) open(id);
    });
    return () => subscription.remove();
  } catch {
    return () => undefined;
  }
}
