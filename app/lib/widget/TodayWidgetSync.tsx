import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { characterKeys } from '@/lib/api/character';
import { learningKeys } from '@/lib/api/learning';
import { rewardKeys } from '@/lib/api/rewards';
import { taskKeys } from '@/lib/api/tasks';
import { useAuthUser } from '@/lib/auth/user-id';
import { useLoadedSettings } from '@/lib/settings';

import { refreshTodayWidget, refreshTodayWidgetNow, widgetAvailable } from './gate';

/** What the widget's pages are made of: practices and their completions,
 *  the coin balance and level, the rewards, the materials read. */
const WATCHED = new Set<unknown>([taskKeys.all[0], characterKeys.all[0], rewardKeys.all[0], learningKeys.all[0]]);

/**
 * Keeps the home-screen widget in step with the app: redrawn whenever
 * something one of its pages shows changes in the app (a practice completed,
 * undone, skipped, created or edited; coins earned or spent; a reward
 * created, edited or redeemed; a material read; the account, the language or
 * the theme switched) and when the app goes to the background — the moment
 * the person can see the widget again — plus whatever still lands after
 * that.
 *
 * A component that renders nothing, mounted once inside the
 * QueryClientProvider (app/_layout.tsx), next to TaskRemindersSync. It only
 * listens to the query cache: no query of its own, so no fetch of its own.
 * On a binary without the widget's native module it does nothing at all.
 */
export function TodayWidgetSync() {
  const enabled = widgetAvailable();
  const queryClient = useQueryClient();
  const { userId } = useAuthUser();
  const settings = useLoadedSettings();

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Debounced: one action in the app updates several entries, some of
    // them twice (optimistic, then settled).
    //
    // Only while the app is in front. Android freezes JS timers when the app
    // is paused and releases them when a widget tap wakes the JS: a timer
    // left over from the app would fire in the middle of that tap and wipe
    // what the person just did on the widget (a reward armed, an undo on
    // offer). Leaving the app has its own refresh, below.
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (AppState.currentState === 'active') refreshTodayWidget();
      }, 800);
    };
    // A change that lands while the app is NOT in front — a write that was
    // still on its way when the person pressed Home. Its answer is only
    // delivered once something wakes the JS again, which away from the app
    // means a tap on the widget. No timer can be trusted then, so: one
    // refresh at a time, and one more when something else landed meanwhile.
    // It leaves what is pending on the widget alone: the person is using it
    // at this very moment.
    let alive = true;
    let late: 'idle' | 'running' | 'again' = 'idle';
    const refreshLate = () => {
      if (late !== 'idle') {
        late = 'again';
        return;
      }
      late = 'running';
      void refreshTodayWidgetNow({ keepUi: true }).then(() => {
        const again = late === 'again';
        late = 'idle';
        if (again && alive) refreshLate();
      });
    };
    // Also on mount and when the account, the language, the theme or what
    // the hexagons open on changes.
    schedule();
    // A fetch that brought back the same data (every refetch on focus or on
    // a screen mounting does) is not a change: React Query keeps the very
    // same object then.
    const seen = new Map<string, unknown>();
    const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'success') return;
      if (!WATCHED.has(event.query.queryKey[0])) return;
      const { queryHash } = event.query;
      const data: unknown = event.query.state.data;
      if (seen.has(queryHash) && seen.get(queryHash) === data) return;
      seen.set(queryHash, data);
      if (AppState.currentState === 'active') schedule();
      else refreshLate();
    });
    return () => {
      alive = false;
      unsubscribe();
      clearTimeout(timer);
    };
  }, [enabled, queryClient, userId, settings.language, settings.theme, settings.hexGrain]);

  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') refreshTodayWidget();
    });
    return () => sub.remove();
  }, [enabled]);

  return null;
}
