import * as Haptics from 'expo-haptics';
import { type ReactNode, useState } from 'react';
import { Alert } from 'react-native';

import { type CompleteTaskResult, useActiveTasks } from '@/lib/api/tasks';
import type { TaskWithSubs } from '@/lib/db/types';
import { useT } from '@/lib/i18n';
import { mealsLiberado } from '@/lib/meals/flags';
import { useMealFocus } from '@/lib/meals/focus';
import { type MealSlotKey, type MealStatus, nextMeal } from '@/lib/meals/rules';
import { dayKeyOf, newDishId, removeDish, saveDish, useMeals } from '@/lib/meals/store';
import { useMealDay } from '@/lib/meals/useMealDay';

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
  /** The last meal of a day closed the practice. */
  onAutoComplete: (completion: CompleteTaskResult) => void;
  /** This host answers a tapped meal reminder (Práticas › Hoje, while in
   *  front). Only one host may. */
  focusActive?: boolean;
}

/**
 * "Comer bem" on a list of TaskCards — the same behaviour on every screen
 * that lists practices (Hoje, the calendar's day, Todas as práticas):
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
} {
  const { t } = useT();
  const available = mealsLiberado();
  const meals = useMeals();
  const mealDay = useMealDay();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<{ task: TaskWithSubs; dateKey: string; slot: MealSlotKey } | null>(
    null,
  );
  // A tapped reminder may point at a practice the screen no longer lists
  // (already closed today): it is looked up among every active practice.
  const active = useActiveTasks();

  const write = async (run: () => Promise<CompleteTaskResult | null>) => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await run();
      if (result) onAutoComplete(result);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setOpen(null);
    } catch (err) {
      Alert.alert(
        t('meals.errors.note'),
        err instanceof Error ? err.message : t('common.unknownError'),
      );
    } finally {
      setBusy(false);
    }
  };

  useMealFocus(available && focusActive && meals.ready && active.data != null, (f) => {
    const task = active.data?.find((x) => x.id === f.taskId);
    const config = meals.state.configs[f.taskId];
    if (!task || !config || !config.slots.some((s) => s.key === f.slot)) return;
    if (f.rating) {
      const rating = f.rating;
      void write(() =>
        mealDay.note(task, f.dateKey, f.slot, {
          status: rating,
          dishId: null,
          macros: null,
          at: Date.now(),
          filled: false,
        }),
      );
      return;
    }
    setOpen({ task, dateKey: f.dateKey, slot: f.slot });
  });

  const cardMeal = (task: TaskWithSubs): CardMeal | undefined => {
    if (!available) return undefined;
    const config = meals.state.configs[task.id];
    if (!config) return undefined;
    const entries = meals.state.diary[dayKeyOf(task.id, dateKey)];
    return {
      slots: config.slots.map((s) => ({
        key: s.key,
        label: s.name?.trim() || t(`meals.slot.${s.key}`),
        status: entries?.[s.key]?.status ?? null,
      })),
      onOpen: (slot) => {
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
        open && void write(() => mealDay.note(open.task, open.dateKey, slot, entry))
      }
      onSaveDish={(dish) => void saveDish(meals.update, { ...dish, id: newDishId() })}
      onRemoveDish={(id) => void removeDish(meals.update, id)}
      onClose={() => setOpen(null)}
    />
  );

  return { cardMeal, sheet };
}
