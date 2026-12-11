import { parseClock } from '@/lib/api/aboutMe';
import { dateKeyFromLocal } from '@/lib/api/history';
import type { Recurrence } from '@/lib/db/types';
import { isScheduledOn } from '@/lib/recurrence';

import {
  TASK_REMINDER_DAYS_AHEAD,
  TASK_REMINDER_PREFIX,
  TASK_REMINDER_SAFETY_MARGIN,
} from './constants';

/**
 * Lembrete por prática — the PURE half: which notifications should exist.
 * No expo-notifications in here, so the rule can be read (and run) on its
 * own; the scheduler applies the result (scheduler.ts `syncTaskReminders`).
 *
 * The rule, in one place:
 *   - a practice is reminded only on the days it is SCHEDULED (the same
 *     `isScheduledOn` that puts it in Hoje) — a weekly practice with no day
 *     picked, or a monthly one with no day, is never reminded;
 *   - TODAY's reminder exists only while the practice is still open today:
 *     done or skipped, it does not ring (that is the whole difference between
 *     a gentle reminder and a nagging one);
 *   - a time already past is not armed;
 *   - nothing here repeats: one notification per (practice, day).
 */

/** What the planner needs of a practice. */
export interface TaskReminderSource {
  id: string;
  title: string;
  recurrence: Recurrence;
  /** Local "HH:MM". */
  reminder_time: string | null;
}

/** One notification that should be pending. */
export interface PlannedTaskReminder {
  /** `perceva-task-<taskId>-<YYYY-MM-DD>` — the tag in `content.data.id`. */
  id: string;
  taskId: string;
  title: string;
  /** Local fire time. */
  fireAt: Date;
}

export function taskReminderId(taskId: string, day: Date): string {
  return `${TASK_REMINDER_PREFIX}${taskId}-${dateKeyFromLocal(day)}`;
}

/** The `content.data` a practice reminder carries. */
export interface TaskReminderData {
  id: string;
  taskId?: string;
  /** Fire time, ms. */
  at?: number;
}

/** Is this notification payload a practice reminder? The ONE definition:
 *  the scheduler and the tap handler both ask here. */
export function isTaskReminderData(data: unknown): data is TaskReminderData {
  const id = (data as { id?: unknown } | null | undefined)?.id;
  return typeof id === 'string' && id.startsWith(TASK_REMINDER_PREFIX);
}

/**
 * Can this recurrence be reminded at all? False for a weekly practice with no
 * weekday and a monthly one with no day: they never reach Hoje, so there is
 * no day to ring on. The form disables the switch on the same answer.
 */
export function canHaveReminder(rec: Recurrence): boolean {
  switch (rec.type) {
    case 'daily':
      return true;
    case 'weekly':
      return Array.isArray(rec.days) && rec.days.length > 0;
    case 'monthly':
      return typeof rec.day === 'number';
  }
}

/**
 * Every reminder that should be pending from `now` on, soonest first.
 *
 * `openTodayIds` = the practices still open today (Hoje's own list). A
 * practice missing from it was done or skipped today, so today's reminder is
 * left out; the following days are planned regardless. `null` = the list on
 * hand is from another day (the app stayed open past midnight): a new day
 * starts with every scheduled practice open.
 */
export function planTaskReminders(
  sources: readonly TaskReminderSource[],
  openTodayIds: ReadonlySet<string> | null,
  now: Date,
): PlannedTaskReminder[] {
  const out: PlannedTaskReminder[] = [];
  for (const task of sources) {
    const time = parseClock(task.reminder_time);
    if (!time) continue;
    for (let offset = 0; offset < TASK_REMINDER_DAYS_AHEAD; offset += 1) {
      // Built from local components, so a DST change never shifts the hour.
      const fireAt = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + offset,
        time.h,
        time.m,
        0,
        0,
      );
      if (fireAt.getTime() <= now.getTime()) continue;
      if (!isScheduledOn(task.recurrence, fireAt)) continue;
      if (offset === 0 && openTodayIds && !openTodayIds.has(task.id)) continue;
      out.push({
        id: taskReminderId(task.id, fireAt),
        taskId: task.id,
        title: task.title,
        fireAt,
      });
    }
  }
  return out.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime());
}

/**
 * Fit the plan (soonest first) under the OS limit. `hardRoom` is how many
 * pending notifications the OS still takes; the plan stops a safety margin
 * short of it. A cut simply reaches fewer days ahead, and the next open
 * re-arms from there. The floor is today and tomorrow: those two days may
 * eat into the margin, never past the hard limit.
 */
export function fitTaskReminders(
  plan: readonly PlannedTaskReminder[],
  hardRoom: number,
  now: Date = new Date(),
): PlannedTaskReminder[] {
  const room = hardRoom - TASK_REMINDER_SAFETY_MARGIN;
  const endOfTomorrow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 2,
  ).getTime();
  const floor = plan.filter((p) => p.fireAt.getTime() < endOfTomorrow).length;
  const take = Math.max(room, Math.min(floor, hardRoom));
  return plan.slice(0, Math.max(0, take));
}
