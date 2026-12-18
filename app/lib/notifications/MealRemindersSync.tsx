import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { dateKeyFromLocal } from '@/lib/api/history';
import { homeBucketsQueryOptions, useActiveTasks } from '@/lib/api/tasks';
import { useAuthUser } from '@/lib/auth/user-id';
import { soNoPercevaDev } from '@/lib/devGate';
import { useT } from '@/lib/i18n';
import { MEALS_ENABLED } from '@/lib/meals/flags';
import type { MealReminderSource, MealSlotKey } from '@/lib/meals/rules';
import { dayKeyOf, useMeals } from '@/lib/meals/store';
import { useLoadedSettings, useSettingsStore } from '@/lib/settings';

import { setMealReminders } from './index';
import type { MealReminderInput } from './mealReminders';

const UNKNOWN: MealReminderInput = { known: false };

/**
 * Keeps the "Comer bem" meal reminders in line (lib/notifications/
 * mealReminders.ts): armed a few days ahead, today's dropped as soon as that
 * meal is noted or the practice is closed. Same shape as AvisoSync, and it
 * reads the SAME cache entry as Práticas › Hoje. Mounted once inside the
 * QueryClientProvider.
 *
 * Unknown (settings, session, the meals on this phone, the practice list or
 * today's list still loading) touches nothing: the reminders armed on the
 * last good open keep ringing.
 */
export function MealRemindersSync() {
  if (Platform.OS === 'web' || !soNoPercevaDev()) return null;
  return <MealRemindersSyncInner />;
}

function MealRemindersSyncInner() {
  const { locale } = useT();
  const settings = useLoadedSettings();
  const settingsReady = useSettingsStore((s) => s.status) === 'ready';
  const { userId, ready: authReady, since } = useAuthUser();
  const meals = useMeals();

  const [dayKey, setDayKey] = useState(() => dateKeyFromLocal(new Date()));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setDayKey(dateKeyFromLocal(new Date()));
    });
    return () => sub.remove();
  }, []);

  const on = MEALS_ENABLED && settings.notificationsEnabled;
  const hasMeals = Object.keys(meals.state.configs).length > 0;
  const want = settingsReady && on && userId != null && hasMeals;

  const active = useActiveTasks();
  const buckets = useQuery({
    ...homeBucketsQueryOptions(settings.weekStart, dayKey),
    enabled: want,
  });
  const fresh = <T,>(q: { data?: T; dataUpdatedAt: number }) =>
    q.data && q.dataUpdatedAt >= since ? q.data : undefined;
  const tasks = fresh(active);
  const openToday = fresh(buckets)?.today;

  const input = useMemo<MealReminderInput>(() => {
    if (!settingsReady || !authReady) return UNKNOWN;
    const none: MealReminderInput = { known: true, sources: [], dayKey };
    if (!on || userId == null) return none;
    if (!meals.ready) return UNKNOWN;
    if (!hasMeals) return none;
    if (!tasks || !openToday) return UNKNOWN;
    const open = new Set(openToday.map((t) => t.id));
    const sources: MealReminderSource[] = [];
    for (const task of tasks) {
      const config = meals.state.configs[task.id];
      if (!config) continue;
      const entries = meals.state.diary[dayKeyOf(task.id, dayKey)] ?? {};
      sources.push({
        taskId: task.id,
        recurrence: task.recurrence,
        config,
        notedToday: new Set(Object.keys(entries) as MealSlotKey[]),
        closedToday: !open.has(task.id),
      });
    }
    return { known: true, sources, dayKey };
  }, [settingsReady, authReady, on, userId, meals.ready, meals.state, hasMeals, tasks, openToday, dayKey]);

  const osLocale = locale === 'en' ? 'en-US' : 'pt-BR';
  useEffect(() => {
    void setMealReminders(input, osLocale).catch(() => {});
  }, [input, osLocale]);

  return null;
}
