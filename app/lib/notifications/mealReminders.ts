import { dateKeyFromLocal } from '@/lib/api/history';
import {
  type MealRating,
  type MealReminderSource,
  type MealSlotKey,
  MEAL_RATINGS,
  MEAL_SLOT_KEYS,
  planMealReminders,
} from '@/lib/meals/rules';

import type { NotificationLocale, NotificationMessage } from './constants';

/**
 * Comer bem — the meal reminders, PURE half (no expo-notifications here).
 * The plan comes from lib/meals/rules.ts (`planMealReminders`); this file
 * names the notifications, says what they carry and how they read.
 *
 * One DATED notification per (practice, meal, day), a few minutes after the
 * meal's time, for the next days. Today's is left out once that meal has a
 * note or the practice is closed today. Every open re-plans
 * (lib/notifications/index.ts), the same "unknown touches nothing" rule as
 * the practice reminders.
 *
 * It carries three buttons (Bem · Mais ou menos · Mal): a tap on one opens
 * the app and notes the meal with that answer, no sheet in between.
 */

/** `perceva-meal-<taskId>-<slot>-<YYYY-MM-DD>` in `content.data.id`. */
export const MEAL_REMINDER_PREFIX = 'perceva-meal-';

/** The "Testar (10 s)" one, never touched by the planner. Its buttons only
 *  confirm that it works: a test never writes a note nor leaves the form. */
export const MEAL_TEST_ID = 'perceva-meal-teste';
export const MEAL_TEST_SECONDS = 10;

/** Android channel of HIGH importance: it drops over the app in use, with
 *  its buttons in reach. */
export const MEAL_CHANNEL_ID = 'perceva-meal';

/** The notification category that carries the three buttons. */
export const MEAL_CATEGORY_ID = 'perceva-meal';

export const MEAL_REMINDER_ROUTE = '/(tabs)';

export function mealReminderId(taskId: string, slot: MealSlotKey, dateKey: string): string {
  return `${MEAL_REMINDER_PREFIX}${taskId}-${slot}-${dateKey}`;
}

/** The `content.data` a meal reminder carries. */
export interface MealReminderData {
  id: string;
  taskId?: string;
  slot?: string;
  /** Local day of the meal. */
  day?: string;
  /** Fire time, ms. */
  at?: number;
  /** The "Testar (10 s)" one. */
  test?: boolean;
}

export function isMealTestData(data: MealReminderData): boolean {
  return data.id === MEAL_TEST_ID || data.test === true;
}

/** Is this payload a meal reminder? The ONE definition: the scheduler and
 *  the tap handler both ask here. */
export function isMealReminderData(data: unknown): data is MealReminderData {
  const id = (data as { id?: unknown } | null | undefined)?.id;
  return typeof id === 'string' && id.startsWith(MEAL_REMINDER_PREFIX);
}

export function asSlotKey(v: unknown): MealSlotKey | null {
  return (MEAL_SLOT_KEYS as readonly unknown[]).includes(v) ? (v as MealSlotKey) : null;
}

/** A button's identifier is the rating it notes. */
export function ratingOfAction(actionId: string): MealRating | null {
  return (MEAL_RATINGS as readonly string[]).includes(actionId) ? (actionId as MealRating) : null;
}

const QUESTION: Record<NotificationLocale, Record<MealSlotKey, string>> = {
  'pt-BR': {
    cafe: 'Como foi o café?',
    lanche_manha: 'Como foi o lanche da manhã?',
    almoco: 'Como foi o almoço?',
    lanche: 'Como foi o lanche?',
    jantar: 'Como foi o jantar?',
  },
  'en-US': {
    cafe: 'How was breakfast?',
    lanche_manha: 'How was your morning snack?',
    almoco: 'How was lunch?',
    lanche: 'How was your snack?',
    jantar: 'How was dinner?',
  },
};

const CUSTOM_QUESTION: Record<NotificationLocale, (name: string) => string> = {
  'pt-BR': (name) => `${name}: como foi?`,
  'en-US': (name) => `${name}: how was it?`,
};

const BODY: Record<NotificationLocale, string> = {
  'pt-BR': 'Um toque pra anotar. Pulou? Anote também.',
  'en-US': 'One tap to note it. Skipped it? Note that too.',
};

export const MEAL_ACTION_TITLES: Record<NotificationLocale, Record<MealRating, string>> = {
  'pt-BR': { good: 'Bem', ok: 'Mais ou menos', bad: 'Mal' },
  'en-US': { good: 'Good', ok: 'So-so', bad: 'Bad' },
};

export const MEAL_CHANNEL_NAME: Record<NotificationLocale, string> = {
  'pt-BR': 'Refeições',
  'en-US': 'Meals',
};

export function mealReminderMessage(
  locale: NotificationLocale,
  slot: MealSlotKey,
  customName: string | null,
): NotificationMessage {
  return {
    title: customName ? CUSTOM_QUESTION[locale](customName) : QUESTION[locale][slot],
    body: BODY[locale],
  };
}

/**
 * What the meal reminders should be. `known: false` = the meals or the
 * day's list have not loaded: nothing is touched (the ones armed on the last
 * good open keep ringing). An empty list is a known answer: every meal
 * reminder goes.
 */
export type MealReminderInput =
  | { known: false }
  | {
      known: true;
      sources: readonly MealReminderSource[];
      /** The local day `notedToday` / `closedToday` were read for. */
      dayKey: string;
    };

export interface ArmedMealReminder {
  id: string;
  taskId: string;
  slot: MealSlotKey;
  dateKey: string;
  fireAt: Date;
  title: string;
  body: string;
}

/** The plan from `now`, named and worded. When the day the input was read
 *  for is gone (the app stayed open past midnight), a new day starts with
 *  every meal open. */
export function armMealReminders(
  input: MealReminderInput & { known: true },
  locale: NotificationLocale,
  now: Date,
): ArmedMealReminder[] {
  const today = dateKeyFromLocal(now);
  const sources =
    input.dayKey === today
      ? input.sources
      : input.sources.map((s) => ({ ...s, notedToday: new Set<MealSlotKey>(), closedToday: false }));
  const names = new Map(
    sources.map((s) => [s.taskId, new Map(s.config.slots.map((sl) => [sl.key, sl.name]))]),
  );
  return planMealReminders(sources, now, today).map((p) => {
    const msg = mealReminderMessage(locale, p.slot, names.get(p.taskId)?.get(p.slot) ?? null);
    return {
      id: mealReminderId(p.taskId, p.slot, p.dateKey),
      taskId: p.taskId,
      slot: p.slot,
      dateKey: p.dateKey,
      fireAt: p.fireAt,
      title: msg.title,
      body: msg.body,
    };
  });
}
