import { type QueryClient, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { homeBucketsQueryOptions } from '@/lib/api/tasks';
import { useAuthUser } from '@/lib/auth/user-id';
import type { WeekStart } from '@/lib/settings';

import type { TaskReminderInput } from './index';
import { localDayKey } from './taskReminders';

const UNKNOWN: TaskReminderInput = { known: false };

/**
 * What the practice reminders should be, for the notification setup.
 *
 * It reads the SAME cache entry as Práticas › Hoje (`useHomeBuckets`), so a
 * completion or a skip — optimistic included — changes the answer in the
 * same frame, and no second fetch is paid for it. The setup runs above the
 * QueryClientProvider, hence the client as an argument (as useLetterReturns).
 *
 * Three answers, and the difference between the last two is the whole point:
 *   - a list (possibly empty) that came from the server for THIS account;
 *   - "none", known: signed out, or the master switch is off;
 *   - unknown: no answer yet (opened with no network, session still loading).
 *     Unknown touches nothing — the reminders armed on the last good open
 *     keep ringing.
 *
 * `masterSwitch` = the notifications master switch, or null while the
 * settings are still loading (which is one more "unknown", not an "off").
 */
export function useTaskReminders(
  queryClient: QueryClient,
  weekStart: WeekStart,
  masterSwitch: boolean | null,
): TaskReminderInput {
  const { userId, ready, since } = useAuthUser();

  // The buckets key carries the local day. This hook lives for the whole app
  // run, so the day is re-read when the app comes back to the front: without
  // it, an app left open overnight would keep reading yesterday's list.
  const [dayKey, setDayKey] = useState(() => localDayKey(new Date()));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setDayKey(localDayKey(new Date()));
    });
    return () => sub.remove();
  }, []);

  const query = useQuery(
    {
      ...homeBucketsQueryOptions(weekStart),
      enabled: masterSwitch === true && userId != null,
    },
    queryClient,
  );

  // The key has no owner in it, so right after an account switch the cache
  // can still hold the previous person's practices. Only what was written
  // after this person became the current one counts as theirs.
  const data = query.data && query.dataUpdatedAt >= since ? query.data : undefined;

  return useMemo<TaskReminderInput>(() => {
    if (!ready || masterSwitch == null) return UNKNOWN;
    if (!masterSwitch || userId == null) {
      return { known: true, sources: [], openDayKey: dayKey, openTodayIds: [] };
    }
    if (!data) return UNKNOWN;
    return {
      known: true,
      sources: data.reminderTasks.map((t) => ({
        id: t.id,
        title: t.title,
        recurrence: t.recurrence,
        reminder_time: t.reminder_time,
      })),
      openDayKey: dayKey,
      openTodayIds: data.today.map((t) => t.id),
    };
  }, [ready, masterSwitch, userId, data, dayKey]);
}
