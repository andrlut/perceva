import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { dateKeyFromLocal } from '@/lib/api/history';
import { homeBucketsQueryOptions } from '@/lib/api/tasks';
import { useAuthUser } from '@/lib/auth/user-id';
import type { WeekStart } from '@/lib/settings';

import type { TaskReminderInput } from './index';

const UNKNOWN: TaskReminderInput = { known: false };

/**
 * What the practice reminders should be.
 *
 * It reads the SAME cache entry as Práticas › Hoje (`useHomeBuckets`), so a
 * completion or a skip — optimistic included — changes the answer in the
 * same frame, and no second fetch is paid for it.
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
  weekStart: WeekStart,
  masterSwitch: boolean | null,
): TaskReminderInput {
  const { userId, ready, since } = useAuthUser();

  // The entry is keyed by the local day, and this hook lives for the whole
  // app run: the day is re-read when the app comes back to the front, or an
  // app left open overnight would keep reading yesterday's list.
  const [dayKey, setDayKey] = useState(() => dateKeyFromLocal(new Date()));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setDayKey(dateKeyFromLocal(new Date()));
    });
    return () => sub.remove();
  }, []);

  const query = useQuery({
    ...homeBucketsQueryOptions(weekStart, dayKey),
    enabled: masterSwitch === true && userId != null,
  });

  // The key has no owner in it, so right after an account switch the cache
  // can still hold the previous person's practices. Only what was written
  // after this person became the current one counts as theirs.
  const data = query.data && query.dataUpdatedAt >= since ? query.data : undefined;
  // The two lists, not the whole entry: a refetch that only changed what was
  // done today keeps both references (structural sharing), so it does not
  // look like a new answer.
  const sources = data?.reminderTasks;
  const openToday = data?.today;

  return useMemo<TaskReminderInput>(() => {
    if (!ready || masterSwitch == null) return UNKNOWN;
    if (!masterSwitch || userId == null) {
      return { known: true, sources: [], openDayKey: dayKey, openTodayIds: [] };
    }
    if (!sources || !openToday) return UNKNOWN;
    return {
      known: true,
      sources,
      openDayKey: dayKey,
      openTodayIds: openToday.map((t) => t.id),
    };
  }, [ready, masterSwitch, userId, sources, openToday, dayKey]);
}
