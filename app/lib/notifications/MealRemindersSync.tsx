import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { useCharacter } from '@/lib/api/character';
import { dateKeyFromLocal } from '@/lib/api/history';
import { homeBucketsQueryOptions, useActiveTasks } from '@/lib/api/tasks';
import { useAuthUser } from '@/lib/auth/user-id';
import { soNoPercevaDev } from '@/lib/devGate';
import { useT } from '@/lib/i18n';
import { MEALS_ENABLED, mealsLiberado } from '@/lib/meals/flags';
import { useAdoptMealsModule, useMealsModule } from '@/lib/meals/module';
import type { MealReminderSource, MealSlotKey } from '@/lib/meals/rules';
import { dayKeyOf, useMeals } from '@/lib/meals/store';
import { useModuleEnabled } from '@/lib/modules';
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
 * Unknown (settings, session, the profile, the meals on this phone, the
 * practice list or today's list still loading) touches nothing: the
 * reminders armed on the last good open keep ringing. The Comer bem module
 * switched off rings none.
 *
 * Also mounts the one-time switch-on of the module for whoever already had a
 * Refeições practice (useAdoptMealsModule), on every platform.
 */
export function MealRemindersSync() {
  if (!mealsLiberado()) return null;
  return (
    <>
      <MealsModuleAdopt />
      {Platform.OS !== 'web' && soNoPercevaDev() && <MealRemindersSyncInner />}
    </>
  );
}

function MealsModuleAdopt() {
  useAdoptMealsModule();
  return null;
}

function MealRemindersSyncInner() {
  const { locale } = useT();
  const settings = useLoadedSettings();
  const settingsReady = useSettingsStore((s) => s.status) === 'ready';
  const { userId, ready: authReady, since } = useAuthUser();
  const meals = useMeals();
  const profileReady = useCharacter().data != null;
  const moduleOn = useModuleEnabled('refeicoes');
  // Only the module's practice rings (an older practice with a config is a
  // plain one now).
  const mod = useMealsModule();

  const [dayKey, setDayKey] = useState(() => dateKeyFromLocal(new Date()));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setDayKey(dateKeyFromLocal(new Date()));
    });
    return () => sub.remove();
  }, []);

  const on = MEALS_ENABLED && settings.notificationsEnabled;
  const hasMeals = Object.keys(meals.state.configs).length > 0;
  const want = settingsReady && on && moduleOn && userId != null && hasMeals;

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
    // useModules fails closed while the profile loads: only a loaded
    // profile's "off" is an off.
    if (!profileReady) return UNKNOWN;
    if (!moduleOn) return none;
    if (!meals.ready) return UNKNOWN;
    if (!hasMeals) return none;
    if (!mod.known || !tasks || !openToday) return UNKNOWN;
    const open = new Set(openToday.map((t) => t.id));
    const sources: MealReminderSource[] = [];
    for (const task of tasks) {
      if (task.id !== mod.taskId) continue;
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
  }, [
    settingsReady,
    authReady,
    on,
    userId,
    profileReady,
    moduleOn,
    meals.ready,
    meals.state,
    hasMeals,
    mod.known,
    mod.taskId,
    tasks,
    openToday,
    dayKey,
  ]);

  const osLocale = locale === 'en' ? 'en-US' : 'pt-BR';
  useEffect(() => {
    void setMealReminders(input, osLocale).catch(() => {});
  }, [input, osLocale]);

  return null;
}
