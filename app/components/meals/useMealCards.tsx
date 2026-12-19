import * as Haptics from 'expo-haptics';
import { type ReactNode, useState } from 'react';
import { Alert } from 'react-native';

import { type CompleteTaskResult, useActiveTasks } from '@/lib/api/tasks';
import { addDays, todayKey } from '@/lib/connect/dates';
import type { TaskWithSubs } from '@/lib/db/types';
import { useT } from '@/lib/i18n';
import { mealsLiberado } from '@/lib/meals/flags';
import { useMealFocus } from '@/lib/meals/focus';
import { useMealsListHiddenId } from '@/lib/meals/module';
import {
  dayStatus,
  type MealSlotKey,
  type MealStatus,
  mealsByTime,
  nextMeal,
} from '@/lib/meals/rules';
import {
  DIARY_KEEP_DAYS,
  dayKeyOf,
  newDishId,
  removeDish,
  saveDish,
  useMeals,
} from '@/lib/meals/store';
import { MealCloseError, useMealDay } from '@/lib/meals/useMealDay';

import { MealLogSheet } from './MealLogSheet';

/** What a Refeições practice hands its TaskCard (the card's `meal` prop). */
export interface CardMeal {
  slots: { key: MealSlotKey; label: string; status: MealStatus | null }[];
  /** The button, or a swipe right: the meal that is due. A pill: that meal. */
  onOpen: (slot?: MealSlotKey) => void;
}

interface Options {
  /** The local day the screen is showing. */
  dateKey: string;
  /** The last meal of a day closed the practice (of `at.taskId`, on
   *  `at.dateKey`, which can be a past day). */
  onAutoComplete: (completion: CompleteTaskResult, at: { taskId: string; dateKey: string }) => void;
  /** This host answers a tapped meal reminder (Práticas › Hoje, while in
   *  front). Only one host may. */
  focusActive?: boolean;
}

/**
 * "Comer bem" on a screen: the meal sheet, the notes, and the day's
 * completion. Hoje uses it for its Comer bem card (`quick`, `openMeal`);
 * the calendar's day uses it on the practice's TaskCard:
 *
 *   - under the meta row, one pill per meal, colored by its note;
 *   - the card's button (or a swipe right) opens the sheet on the meal that
 *     is due; a pill opens it on that meal;
 *   - the last note of a day completes the practice for that day.
 *
 * `cardMeal(task)` is the card's `meal` prop (undefined for any other
 * practice); `sheet` is rendered once by the host.
 */
export function useMealCards({ dateKey, onAutoComplete, focusActive = false }: Options): {
  cardMeal: (task: TaskWithSubs) => CardMeal | undefined;
  sheet: ReactNode;
  /** A note (and maybe the day's completion) is being written. Hosts that
   *  celebrate a cleared day wait for it, like for their own check. */
  busy: boolean;
  /** The quick note of the Comer bem card: one meal, one tap. A meal
   *  already noted keeps its dish and numbers when it gets a rating. */
  quick: (task: TaskWithSubs, dateKey: string, slot: MealSlotKey, status: MealStatus) => void;
  /** Opens the sheet on that meal (dish, numbers, or a change of note). */
  openMeal: (task: TaskWithSubs, dateKey: string, slot: MealSlotKey) => void;
  /** Every meal noted but the practice still open: completes the day. */
  closeDay: (task: TaskWithSubs, dateKey: string) => void;
} {
  const { t } = useT();
  const available = mealsLiberado();
  // Only the Comer bem module's practice is Refeições (lib/meals/module.ts):
  // an older practice with a config is a plain card.
  const moduleTaskId = useMealsListHiddenId();
  const meals = useMeals();
  const mealDay = useMealDay();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<{ task: TaskWithSubs; dateKey: string; slot: MealSlotKey } | null>(
    null,
  );
  // A tapped reminder may point at a practice the screen no longer lists
  // (already closed today): it is looked up among every active practice.
  const active = useActiveTasks();

  const write = async (
    at: { taskId: string; dateKey: string; closeOnly?: boolean },
    run: () => Promise<CompleteTaskResult | null>,
  ) => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await run();
      if (result) onAutoComplete(result, at);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setOpen(null);
    } catch (err) {
      if (err instanceof MealCloseError) {
        // The note is kept; only the completion is missing. A past day's card
        // may not be on this screen (a reminder answered from Hoje): say where
        // it can be completed instead.
        setOpen(null);
        if (at.closeOnly) {
          Alert.alert(t('meals.errors.closeOnlyTitle'), t('meals.errors.closeOnlyBody'));
        } else {
          Alert.alert(
            t('meals.errors.closeTitle'),
            t(at.dateKey === todayKey() ? 'meals.errors.closeBody' : 'meals.errors.closeBodyPast'),
          );
        }
      } else {
        Alert.alert(
          t('meals.errors.note'),
          err instanceof Error ? err.message : t('common.unknownError'),
        );
      }
    } finally {
      setBusy(false);
    }
  };

  useMealFocus(
    available && focusActive && moduleTaskId != null && meals.ready && active.data != null,
    (f) => {
      if (f.taskId !== moduleTaskId) return;
      const task = active.data?.find((x) => x.id === f.taskId);
      const config = meals.state.configs[f.taskId];
      if (!task || !config || !config.slots.some((s) => s.key === f.slot)) return;
      if (f.rating) {
        const rating = f.rating;
        // A meal already noted keeps its dish and numbers.
        void write({ taskId: task.id, dateKey: f.dateKey }, () =>
          mealDay.rate(task, f.dateKey, f.slot, rating),
        );
        return;
      }
      setOpen({ task, dateKey: f.dateKey, slot: f.slot });
    },
  );

  const quick = (task: TaskWithSubs, day: string, slot: MealSlotKey, status: MealStatus) => {
    if (status === 'skipped') {
      void write({ taskId: task.id, dateKey: day }, () =>
        mealDay.note(task, day, slot, {
          status: 'skipped',
          dishId: null,
          macros: null,
          at: Date.now(),
          filled: false,
        }),
      );
      return;
    }
    void write({ taskId: task.id, dateKey: day }, () => mealDay.rate(task, day, slot, status));
  };

  const closeDay = (task: TaskWithSubs, day: string) => {
    void write({ taskId: task.id, dateKey: day, closeOnly: true }, () =>
      mealDay.close(task, day, 'close'),
    );
  };

  const cardMeal = (task: TaskWithSubs): CardMeal | undefined => {
    if (!available || task.id !== moduleTaskId) return undefined;
    const config = meals.state.configs[task.id];
    if (!config) return undefined;
    // Days the diary can't hold (or before the practice became Refeições)
    // keep the plain check: a note there would be dropped on the spot.
    const today = todayKey();
    if (dateKey > today || dateKey < config.since || dateKey < addDays(today, -DIARY_KEEP_DAYS)) {
      return undefined;
    }
    const entries = meals.state.diary[dayKeyOf(task.id, dateKey)];
    return {
      slots: mealsByTime(config.slots).map((s) => ({
        key: s.key,
        label: s.name?.trim() || t(`meals.slot.${s.key}`),
        status: entries?.[s.key]?.status ?? null,
      })),
      onOpen: (slot) => {
        // Every meal noted but the practice still open (its completion
        // failed, or the person undid it): the button closes the day.
        if (!slot && dayStatus(config, entries).complete) {
          closeDay(task, dateKey);
          return;
        }
        const target = slot ?? nextMeal(config, entries, dateKey, new Date()) ?? config.slots[0]!.key;
        setOpen({ task, dateKey, slot: target });
      },
    };
  };

  const config = open ? meals.state.configs[open.task.id] ?? null : null;
  const sheet = (
    <MealLogSheet
      open={open && { title: open.task.title, dateKey: open.dateKey, slot: open.slot }}
      config={config}
      entries={open ? meals.state.diary[dayKeyOf(open.task.id, open.dateKey)] : undefined}
      dishes={meals.state.dishes}
      busy={busy}
      onNote={(slot, entry) =>
        open &&
        void write({ taskId: open.task.id, dateKey: open.dateKey }, () =>
          mealDay.note(open.task, open.dateKey, slot, entry),
        )
      }
      onSaveDish={(dish) => void saveDish(meals.update, { ...dish, id: newDishId() })}
      onRemoveDish={(id) => void removeDish(meals.update, id)}
      onClose={() => setOpen(null)}
    />
  );

  return {
    cardMeal,
    sheet,
    busy,
    quick,
    openMeal: (task, day, slot) => setOpen({ task, dateKey: day, slot }),
    closeDay,
  };
}
