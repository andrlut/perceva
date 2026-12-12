import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { homeBucketsQueryOptions } from '@/lib/api/tasks';
import { useAuthUser } from '@/lib/auth/user-id';
import { useLoadedSettings } from '@/lib/settings';

import { refreshTodayWidget, widgetAvailable } from './gate';

/**
 * Keeps the home-screen widget in step with the app: redrawn whenever Hoje's
 * own data changes (a practice completed, undone, skipped, created, edited,
 * the account switched) and when the app goes to the background — the moment
 * the person can see the widget again.
 *
 * A component that renders nothing, mounted once inside the
 * QueryClientProvider (app/_layout.tsx), next to TaskRemindersSync: it reads
 * the same cache entry as Hoje and adds no fetch of its own. On a binary
 * without the widget's native module it does nothing at all.
 */
export function TodayWidgetSync() {
  const enabled = widgetAvailable();
  const { userId } = useAuthUser();
  const settings = useLoadedSettings();
  const { dataUpdatedAt } = useQuery({
    ...homeBucketsQueryOptions(settings.weekStart),
    enabled: enabled && userId != null,
  });

  useEffect(() => {
    if (!enabled) return;
    // Debounced: a completion updates the cache twice (optimistic, settled).
    const id = setTimeout(refreshTodayWidget, 800);
    return () => clearTimeout(id);
  }, [enabled, userId, dataUpdatedAt, settings.language]);

  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') refreshTodayWidget();
    });
    return () => sub.remove();
  }, [enabled]);

  return null;
}
