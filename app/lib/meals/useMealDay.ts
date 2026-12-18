import { track } from '@/lib/analytics/track';
import { type CompleteTaskResult, useCompleteTask } from '@/lib/api/tasks';
import { todayKey } from '@/lib/connect/dates';
import type { TaskWithSubs } from '@/lib/db/types';
import { supabase } from '@/lib/supabase';
import { noonOfDateKey } from '@/lib/time';

import { dayStatus, type MealEntry, type MealRating, type MealSlotKey } from './rules';
import { dayKeyOf, fillMealDay, noteMeal, rateMeal, useMeals, useMealsStore } from './store';

/** The note was kept, but the day could not be completed (offline, say).
 *  Noting again, or the card's button, tries again. */
export class MealCloseError extends Error {
  constructor(readonly cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = 'MealCloseError';
  }
}

/** Shared by every screen (Hoje, Todas, the calendar, "marcar por cima"):
 *  two of them closing the same day at once must not both find it open on
 *  the server and pay it twice. */
const closing = new Set<string>();

/**
 * Writing a meal's note, and closing the day when it was the last one.
 *
 * The note is written on the phone first (lib/meals/store.ts). Then, when
 * every meal of that day has a note, the practice is completed for that day
 * through the same `complete_task` a tap on the check calls: today at the
 * current time, a past day at its local noon (like every retro completion).
 * That completion is the ONLY thing that reaches the server.
 *
 * A day already completed (on this phone or another) or skipped is never
 * completed again: the server is asked first. Nothing here ever undoes a
 * completion, so a day the person undid stays undone until they note again.
 */
export function useMealDay(): {
  ready: boolean;
  note: (
    task: TaskWithSubs,
    dateKey: string,
    slot: MealSlotKey,
    entry: MealEntry,
  ) => Promise<CompleteTaskResult | null>;
  /** A reminder's button: only the rating of that meal changes. */
  rate: (
    task: TaskWithSubs,
    dateKey: string,
    slot: MealSlotKey,
    rating: MealRating,
  ) => Promise<CompleteTaskResult | null>;
  fill: (task: TaskWithSubs, dateKey: string, rating: MealRating) => Promise<CompleteTaskResult | null>;
  /** A day already noted meal by meal that is still open (its completion
   *  failed, or the person undid it): completes it now. `via` is 'close'
   *  when the person asked for exactly that (a "Concluir" button). */
  close: (
    task: TaskWithSubs,
    dateKey: string,
    via?: 'note' | 'close',
  ) => Promise<CompleteTaskResult | null>;
} {
  const { ready, update } = useMeals();
  const complete = useCompleteTask();

  const closeIfComplete = async (
    task: TaskWithSubs,
    dateKey: string,
    via: 'note' | 'fill' | 'close',
  ): Promise<CompleteTaskResult | null> => {
    const latest = useMealsStore.getState().state;
    const config = latest.configs[task.id];
    if (!config) return null;
    if (!dayStatus(config, latest.diary[dayKeyOf(task.id, dateKey)]).complete) return null;
    const k = dayKeyOf(task.id, dateKey);
    if (closing.has(k)) return null;
    closing.add(k);
    try {
      const [done, skipped] = await Promise.all([
        supabase
          .from('task_completion')
          .select('id', { count: 'exact', head: true })
          .eq('task_id', task.id)
          .eq('completed_local_date', dateKey),
        supabase
          .from('task_skip')
          .select('task_id', { count: 'exact', head: true })
          .eq('task_id', task.id)
          .eq('skipped_for', dateKey),
      ]);
      if (done.error) throw done.error;
      if (skipped.error) throw skipped.error;
      if ((done.count ?? 0) > 0 || (skipped.count ?? 0) > 0) return null;
      const isToday = dateKey === todayKey();
      const result = await complete.mutateAsync({
        task,
        subs: task.subs,
        completedLocalDate: dateKey,
        ...(isToday ? {} : { completedAt: noonOfDateKey(dateKey).toISOString() }),
      });
      track('meal_day_done', { via });
      return result;
    } catch (err) {
      throw new MealCloseError(err);
    } finally {
      closing.delete(k);
    }
  };

  return {
    ready,
    note: async (task, dateKey, slot, entry) => {
      await noteMeal(update, task.id, dateKey, slot, entry);
      return closeIfComplete(task, dateKey, 'note');
    },
    rate: async (task, dateKey, slot, rating) => {
      await rateMeal(update, task.id, dateKey, slot, rating);
      return closeIfComplete(task, dateKey, 'note');
    },
    fill: async (task, dateKey, rating) => {
      await fillMealDay(update, task.id, dateKey, rating);
      return closeIfComplete(task, dateKey, 'fill');
    },
    close: (task, dateKey, via = 'note') => closeIfComplete(task, dateKey, via),
  };
}
