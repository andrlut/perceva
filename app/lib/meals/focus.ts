import { router } from 'expo-router';
import { useEffect } from 'react';
import { create } from 'zustand';

import { track } from '@/lib/analytics/track';
import { addDays, todayKey } from '@/lib/connect/dates';
import {
  asSlotKey,
  MEAL_REMINDER_ROUTE,
  type MealReminderData,
  ratingOfAction,
} from '@/lib/notifications/mealReminders';

import { MEAL_FILL_DAYS, type MealRating, type MealSlotKey } from './rules';

/**
 * The meal a tapped reminder asked for. The tap handler lives above the
 * navigator (useNotificationsSetup); Práticas › Hoje reads this and either
 * notes the meal (a button: Bem · Mais ou menos · Mal) or opens the sheet on
 * it (a tap on the notification itself). A store and not a route param, for
 * the same reason as lib/notifications/reminderFocus.ts: Hoje may already be
 * on screen.
 */
export interface MealFocus {
  taskId: string;
  slot: MealSlotKey;
  dateKey: string;
  rating: MealRating | null;
}

interface MealFocusState {
  pending: MealFocus | null;
  set: (f: MealFocus | null) => void;
}

const useMealFocusStore = create<MealFocusState>((set) => ({
  pending: null,
  set: (pending) => set({ pending }),
}));

/** A meal reminder was tapped (or one of its buttons). */
export function openMealReminder(data: MealReminderData, actionId: string): void {
  const rating = ratingOfAction(actionId);
  // Only the fact of the tap is counted: no meal, no practice.
  track('meal_reminder_open', { button: rating != null });
  const slot = asSlotKey(data.slot);
  const day = typeof data.day === 'string' ? data.day : null;
  const today = todayKey();
  // A reminder from inside the "marcar por cima" window still points at its
  // meal; one older than that (or a replayed launch response) just opens Hoje.
  const inWindow = day != null && day <= today && day >= addDays(today, -MEAL_FILL_DAYS);
  if (typeof data.taskId === 'string' && slot && inWindow) {
    useMealFocusStore.getState().set({ taskId: data.taskId, slot, dateKey: day, rating });
  }
  setTimeout(() => {
    if (router.canDismiss()) router.dismissAll();
    router.navigate(MEAL_REMINDER_ROUTE);
  }, 300);
}

/**
 * For Práticas › Hoje: hands the pending meal to `onArrive` once the screen
 * is in front and able to act (`active`), then clears it.
 */
export function useMealFocus(active: boolean, onArrive: (f: MealFocus) => void): void {
  const pending = useMealFocusStore((s) => s.pending);
  useEffect(() => {
    if (!pending || !active) return;
    useMealFocusStore.getState().set(null);
    onArrive(pending);
    // onArrive is read at arrival time on purpose
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, active]);
}
