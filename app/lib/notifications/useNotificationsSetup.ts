import type { QueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus, Platform } from 'react-native';

import { track } from '@/lib/analytics/track';
import { useT } from '@/lib/i18n';
import { useLoadedSettings, useSettingsStore } from '@/lib/settings';

import { type NotificationLocale, TASK_REMINDER_PREFIX } from './constants';
import {
  configureNotificationHandler,
  refreshTaskReminders,
  registerAppOpen,
  scheduleCheckpoint,
  setTaskReminders,
  setupNotifications,
  cancelAllNotifications,
} from './index';
import { requestNotificationPermissions } from './permissions';
import { useReminderFocusStore } from './reminderFocus';
import { localDayKey } from './taskReminders';
import { useLetterReturns } from './useLetterReturns';
import { useTaskReminders } from './useTaskReminders';

/**
 * `expo-notifications` has no web shim — calling any schedule/cancel
 * helper crashes the JS bundle with a "method not available on web"
 * error. We're a mobile-first app; the web target exists only for
 * local Metro debugging, where notifications are out of scope anyway.
 * Short-circuit the whole hook there.
 */
const NOTIFICATIONS_SUPPORTED = Platform.OS !== 'web';

/** Guards cold-start notification-response replay to once per app process. */
let coldStartResponseConsumed = false;

/**
 * Boots the Perceva notification system.
 *
 *   1. Installs the global handler exactly once per app lifetime.
 *   2. When the user's notification master-switch is ON (in settings),
 *      requests OS permission, runs `setupNotifications` for the
 *      current locale, and registers today's open. When it flips OFF,
 *      cancels everything pending.
 *   3. Watches AppState — every time the app comes back to foreground,
 *      re-stamps today's open and re-arms tomorrow's 12:30 checkpoint
 *      (pushing the "no open today" nudge one more day ahead).
 *   5. Keeps the practice reminders in line with the practices: armed for
 *      the next days, silenced for a practice already done or skipped today.
 *
 * Call from RootLayout so it lives for the app's lifetime. No-op when
 * settings are still hydrating.
 *
 * RootLayout renders the QueryClientProvider itself, so this hook runs
 * ABOVE it: the one query it reads takes the client as an argument.
 */
export function useNotificationsSetup(queryClient: QueryClient) {
  const { locale } = useT();
  const settings = useLoadedSettings();
  const settingsStatus = useSettingsStore((s) => s.status);
  const handlerInstalled = useRef(false);
  // "Carta pra 2027": whoever kept a letter gets its returns armed with the
  // rest. Read here so keeping or deleting the letter re-runs the setup.
  const letterReturns = useLetterReturns(queryClient);
  // Lembrete por prática: what should be armed, or "not known yet".
  const taskReminders = useTaskReminders(
    queryClient,
    settings.weekStart,
    settingsStatus === 'ready' ? settings.notificationsEnabled : null,
  );

  // Map our app locale ('pt'/'en') to the OS-friendly variants the
  // notification module expects.
  const osLocale: NotificationLocale = locale === 'en' ? 'en-US' : 'pt-BR';

  // ── 1. Install the foreground handler once ─────────────────────────
  useEffect(() => {
    if (!NOTIFICATIONS_SUPPORTED) return;
    if (handlerInstalled.current) return;
    configureNotificationHandler();
    handlerInstalled.current = true;
  }, []);

  // ── 2. React to the master-switch and locale ───────────────────────
  useEffect(() => {
    if (!NOTIFICATIONS_SUPPORTED) return;
    if (settingsStatus !== 'ready') return;
    // A run wipes everything first: it must not start while it is still
    // unknown whether this account's letter has returns to re-arm.
    if (!letterReturns.resolved) return;
    let cancelled = false;

    (async () => {
      if (!settings.notificationsEnabled) {
        await cancelAllNotifications();
        return;
      }
      const granted = await requestNotificationPermissions();
      if (cancelled || !granted) return;
      await setupNotifications(osLocale, {
        dailyReminder: settings.dailyReminder,
        moodCheckin: settings.moodCheckinPrompt,
        weeklySummary: settings.weeklySummary,
        brief: { hour: settings.briefHour, minute: settings.briefMinute },
        dayEnd: { hour: settings.dayEndHour, minute: settings.dayEndMinute },
        letterReturns: letterReturns.armed,
      });
    })();

    return () => {
      cancelled = true;
    };
    // The four time values are load-bearing deps, not decoration: without
    // them Settings saves the new hour, the store updates, and the OS
    // notification never moves — a feature that looks like it worked.
  }, [
    settingsStatus,
    settings.notificationsEnabled,
    settings.dailyReminder,
    settings.moodCheckinPrompt,
    settings.weeklySummary,
    settings.briefHour,
    settings.briefMinute,
    settings.dayEndHour,
    settings.dayEndMinute,
    osLocale,
    letterReturns.resolved,
    letterReturns.armed,
  ]);

  // ── 3. AppState — foreground = register open + re-arm checkpoint ───
  useEffect(() => {
    if (!NOTIFICATIONS_SUPPORTED) return;
    const onChange = async (state: AppStateStatus) => {
      if (state !== 'active') return;
      await registerAppOpen();
      // Re-arm the checkpoint only when daily reminders are on; otherwise the
      // foreground handler would resurrect a notification the user disabled.
      if (settings.notificationsEnabled && settings.dailyReminder) {
        await scheduleCheckpoint(osLocale);
      }
      // Practice reminders reach 7 days ahead: every return to the app moves
      // that window forward, even when no practice changed.
      void refreshTaskReminders().catch(() => {});
    };
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, [osLocale, settings.notificationsEnabled, settings.dailyReminder]);

  // ── 4. Deep-link a tapped notification to its target screen ────────────
  // The app had no notification-response handling at all — a tap just cold-
  // opened the default route. We read `content.data.route` (set by the
  // nightly check-in) and push it. Warm taps always route; the cold-start
  // launch response is consumed once so a later unrelated cold start doesn't
  // replay a stale response.
  useEffect(() => {
    if (!NOTIFICATIONS_SUPPORTED) return;
    const routeFromResponse = (
      resp: Notifications.NotificationResponse | null,
    ) => {
      const data = resp?.notification.request.content.data as
        | { route?: string; id?: string; taskId?: string; at?: number }
        | null
        | undefined;
      if (typeof data?.id === 'string' && data.id.startsWith(TASK_REMINDER_PREFIX)) {
        // A practice reminder goes to Práticas › Hoje, which may already be
        // on screen or sit under other screens — so it is not a plain push.
        // Hoje scrolls to the practice and highlights it (reminderFocus).
        // Only the fact of the tap is counted: no title, no practice id.
        track('task_reminder_open');
        // Only TODAY's reminder points at a practice: one tapped the morning
        // after (or a launch response replayed by the OS) just opens Hoje.
        const firedToday =
          localDayKey(new Date(Number(data.at))) === localDayKey(new Date());
        if (typeof data.taskId === 'string' && firedToday) {
          useReminderFocusStore.getState().focus(data.taskId);
        }
        setTimeout(() => {
          if (router.canDismiss()) router.dismissAll();
          router.navigate('/(tabs)');
        }, 300);
        return;
      }
      const route = data?.route;
      if (typeof route === 'string' && route.length > 0) {
        // Small delay so the initial AuthGate redirect settles before we push.
        setTimeout(() => router.push(route as never), 300);
      }
    };

    const sub =
      Notifications.addNotificationResponseReceivedListener(routeFromResponse);

    if (!coldStartResponseConsumed) {
      coldStartResponseConsumed = true;
      Notifications.getLastNotificationResponseAsync()
        .then(routeFromResponse)
        .catch(() => {});
    }

    return () => sub.remove();
  }, []);

  // ── 5. Practice reminders follow the practices ─────────────────────────
  // Its own effect on purpose: completing a practice changes this input and
  // must cancel ONE reminder, not re-run the whole setup above (which would
  // re-draw the Daily Brief's message every time). Both go through the same
  // chain, and the setup ends by applying this same input, so a first run
  // that had to wait for the permission prompt still arms them.
  useEffect(() => {
    if (!NOTIFICATIONS_SUPPORTED) return;
    void setTaskReminders(taskReminders, osLocale).catch(() => {});
  }, [taskReminders, osLocale]);
}
