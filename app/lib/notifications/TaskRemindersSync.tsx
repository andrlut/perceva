import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useT } from '@/lib/i18n';
import { useLoadedSettings, useSettingsStore } from '@/lib/settings';

import { setTaskReminders } from './index';
import { useTaskReminders } from './useTaskReminders';

/**
 * Keeps the practice reminders in line with the practices: armed for the
 * next days, silenced for a practice already done or skipped today.
 *
 * A component that renders nothing, mounted once INSIDE the
 * QueryClientProvider (app/_layout.tsx). Not part of useNotificationsSetup
 * on purpose:
 *   - that hook runs above the provider, in the root layout — reading the
 *     practices there would re-render the whole navigator on every
 *     completion;
 *   - completing a practice must cancel ONE reminder, not re-run the whole
 *     setup (which would re-draw the Daily Brief's message every time).
 * Both go through the same chain (lib/notifications/index.ts), and the setup
 * ends by applying this same input, so a first run that had to wait for the
 * permission prompt still arms them.
 */
export function TaskRemindersSync() {
  const { locale } = useT();
  const settings = useLoadedSettings();
  const settingsStatus = useSettingsStore((s) => s.status);
  const input = useTaskReminders(
    settings.weekStart,
    settingsStatus === 'ready' ? settings.notificationsEnabled : null,
  );
  const osLocale = locale === 'en' ? 'en-US' : 'pt-BR';

  useEffect(() => {
    // expo-notifications has no web shim (see useNotificationsSetup).
    if (Platform.OS === 'web') return;
    void setTaskReminders(input, osLocale).catch(() => {});
  }, [input, osLocale]);

  return null;
}
