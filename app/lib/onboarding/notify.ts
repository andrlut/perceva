import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { hasNotificationPermission, requestNotificationPermissions } from '@/lib/notifications/permissions';
import { useSettingsStore, type AppSettings } from '@/lib/settings';

/**
 * The reminder question of the first-vote screen, on top of what the 1.5.0
 * binary can already schedule. Everything goes through the device settings:
 * the root hook (`useNotificationsSetup`) reacts to them and schedules. The
 * only reminder that exists is the morning brief, which always comes with the
 * 12:30 nudge, so a "yes" leaves exactly those two on.
 *
 * No other onboarding file calls `expo-notifications`.
 */

/** The key `components/NotificationOptInCard.tsx` reads to show its one-time card on Hoje. */
const HOME_OPTIN_KEY = '@perceva/notif_optin';

/** `setMany` persists the store as it stands, so the stored settings must be in memory first. */
async function writeSettings(partial: Partial<AppSettings>): Promise<void> {
  const store = useSettingsStore.getState();
  if (store.status === 'unknown') await store.load();
  await useSettingsStore.getState().setMany(partial);
}

/** The question is asked only on a phone whose master switch is still off. */
export function canAskNotifications(): boolean {
  return Platform.OS !== 'web' && !useSettingsStore.getState().settings.notificationsEnabled;
}

/**
 * Will a "yes" be followed by the system's own prompt? Not on Android 12 and
 * lower (permission exists from install), and not when it was already granted.
 */
export async function willShowSystemPrompt(): Promise<boolean> {
  if (Platform.OS === 'android' && (Platform.Version as number) < 33) return false;
  try {
    return !(await hasNotificationPermission());
  } catch {
    return false;
  }
}

/**
 * "Yes": asks the system first, so the screen knows the answer, then writes
 * ONE settings update. Granted: the morning brief at the chosen time and the
 * 12:30 nudge stay on; the evening mood notice and the weekly summary go off,
 * which the screen says. The in-app evening mood question stays: only its
 * push is switched off (`moodCheckinPush`), not `moodCheckinPrompt`. Refused: only the time is remembered; the master switch stays off, so
 * Ajustes never reads "on" while the system blocks everything.
 */
export async function armReminder(hour: number, minute: number): Promise<'granted' | 'denied'> {
  let granted = false;
  try {
    granted = await requestNotificationPermissions();
  } catch {
    granted = false;
  }
  try {
    if (!granted) {
      await writeSettings({ briefHour: hour, briefMinute: minute });
      return 'denied';
    }
    await writeSettings({
      notificationsEnabled: true,
      dailyReminder: true,
      briefHour: hour,
      briefMinute: minute,
      moodCheckinPush: false,
      weeklySummary: false,
    });
    return 'granted';
  } catch {
    // Nothing was confirmed as armed: never report a reminder that may not exist.
    return 'denied';
  }
}

/**
 * Question not shown, or answered "not now": keep the person's time of day,
 * so switching notifications on later in Ajustes starts from it. Does nothing
 * when notifications are already on (the time then belongs to a reminder the
 * person set, and changing it would reschedule it).
 */
export async function rememberReminderTime(hour: number, minute: number): Promise<void> {
  try {
    const store = useSettingsStore.getState();
    if (store.status === 'unknown') await store.load();
    if (useSettingsStore.getState().settings.notificationsEnabled) return;
    await writeSettings({ briefHour: hour, briefMinute: minute });
  } catch {
    // best effort
  }
}

/**
 * Only after a "yes" (whatever the system then answered): the one-time
 * reminder card of Hoje is not shown again. Never after "not now", so that
 * card may still offer the reminder later.
 */
export async function markHomeOptInSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(HOME_OPTIN_KEY, '1');
  } catch {
    // best effort
  }
}
