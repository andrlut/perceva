import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Alert } from 'react-native';
import { create } from 'zustand';

import { track } from '@/lib/analytics/track';
import { addDays, todayKey } from '@/lib/connect/dates';
import { translate } from '@/lib/i18n';
import {
  asSlotKey,
  isMealTestData,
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

/**
 * The answers already handled, by `responseKey` (notification + button +
 * the time it was delivered). On Android, a button that cold-starts the app
 * leaves its answer in expo-notifications' native list, which is handed to
 * JS again after every reload of the bundle (an OTA restart, a theme flip):
 * without this, the same "Mal" of 13:00 would be noted again that evening,
 * over whatever the person changed since. Kept on the phone so a reload
 * still knows; the memory set closes the gap while the write is pending.
 */
const HANDLED_KEY = 'perceva.meals.handled.v1';
const HANDLED_MAX = 40;
const handledNow = new Set<string>();

async function seenBefore(responseKey: string): Promise<boolean> {
  if (handledNow.has(responseKey)) return true;
  handledNow.add(responseKey);
  try {
    const raw = await AsyncStorage.getItem(HANDLED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
    if (list.includes(responseKey)) return true;
    await AsyncStorage.setItem(HANDLED_KEY, JSON.stringify([responseKey, ...list].slice(0, HANDLED_MAX)));
  } catch {
    // the memory set still guards this run of the bundle
  }
  return false;
}

/** A meal reminder was tapped (or one of its buttons). `responseKey` names
 *  this answer, so a replay of it is ignored. */
export async function openMealReminder(
  data: MealReminderData,
  actionId: string,
  responseKey: string,
): Promise<void> {
  if (await seenBefore(responseKey)) return;
  // The "Testar (10 s)" one only shows that it works: no note, and the form
  // the person left open stays where it is.
  if (isMealTestData(data)) {
    Alert.alert(translate('meals.form.testDoneTitle'), translate('meals.form.testDoneBody'));
    return;
  }
  const rating = ratingOfAction(actionId);
  // Only the fact of the tap is counted: no meal, no practice.
  track('meal_reminder_open', { how: rating != null ? 'button' : 'tap' });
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
