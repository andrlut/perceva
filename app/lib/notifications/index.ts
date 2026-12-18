/**
 * Public surface of the Perceva notification system. Callers should
 * import from `@/lib/notifications` — never reach into individual
 * sub-modules. Keeps the implementation refactor-safe.
 */

import { dateKeyFromLocal } from '@/lib/api/history';

import { hasNotificationPermission } from './permissions';
import { registerAppOpen } from './session';
import {
  cancelAllNotifications,
  cancelFixedNotifications,
  scheduleCheckpoint,
  scheduleDailyBrief,
  scheduleLetterReturns,
  scheduleNightlyCheckin,
  scheduleWeeklySummary,
  syncAvisos,
  pruneMealReminders,
  scheduleMealReminders,
  dismissPresentedMealReminders,
  syncTaskReminders,
} from './scheduler';
import type { NotificationLocale } from './constants';
import { avisoLiberado, planAvisos, type AvisoInput } from './aviso';
import {
  type ArmedMealReminder,
  armMealReminders,
  type MealReminderInput,
} from './mealReminders';
import { planTaskReminders, type TaskReminderSource } from './taskReminders';

export {
  hasNotificationPermission,
  requestNotificationPermissions,
} from './permissions';
export { hasOpenedToday, registerAppOpen } from './session';
export {
  cancelAllNotifications,
  cancelCheckpoint,
  configureNotificationHandler,
  cancelLetterReturns,
  scheduleCheckpoint,
  scheduleDailyBrief,
  scheduleLetterReturns,
  scheduleNightlyCheckin,
  scheduleWeeklySummary,
} from './scheduler';
export { NOTIFICATION_IDS, type NotificationLocale } from './constants';
export { canHaveReminder } from './taskReminders';
export { scheduleAvisoTest, scheduleMealTest } from './scheduler';
export type { MealReminderInput } from './mealReminders';

/** Per-type notification toggles + times from Settings (the master switch is
 *  handled separately). Each maps to a real scheduled notification. */
export interface NotificationToggles {
  /** Morning Daily Brief + the 12:30 "come back" checkpoint. */
  dailyReminder: boolean;
  /** Evening mood check-in, deep-links to /mood-checkin. */
  moodCheckin: boolean;
  /** Week in review, Monday 08:00, deep-links to /week. */
  weeklySummary: boolean;
  /** Daily Brief time, from AppSettings. */
  brief: { hour: number; minute: number };
  /** End-of-day check-in time, from AppSettings. */
  dayEnd: { hour: number; minute: number };
  /** "Carta pra 2027": the person kept a letter, so its four returns are
   *  armed (lib/letter.ts). Not a Settings toggle: it follows the letter. */
  letterReturns?: boolean;
}

/**
 * Run the setup the app needs after permissions are granted. Re-runs are
 * idempotent — it clears everything first, then schedules only the
 * notifications whose Settings toggle is on. Safe to call on boot and on
 * every Settings change.
 *
 *   - `dailyReminder` on → Daily Brief at the user's chosen time + the 12:30
 *     checkpoint armed for tomorrow (see scheduleCheckpoint).
 *   - `moodCheckin` on → the nightly mood check-in at the user's day-end time.
 *   - Today's open is always stamped so the checkpoint has correct semantics.
 */
/**
 * Serializes every run. Each run is `cancelAll` followed by up to three
 * schedules, and `cancelById` works off a snapshot of what exists at that
 * instant — so two interleaved runs each cancel only what the OTHER had
 * already scheduled, and both survive. That is how a user ends up with two
 * daily briefs, one of them at a time they never chose. Boot and a Settings
 * change can overlap exactly this way.
 */
let setupChain: Promise<void> = Promise.resolve();

/**
 * What the app knows about practice reminders right now.
 *
 * `known: false` = the practice list has not come from the server (no
 * network at open, session still loading). Then NOTHING is touched: the
 * reminders armed on the last good open keep ringing. "I don't know" must
 * never be read as "there are none".
 */
export type TaskReminderInput =
  | { known: false }
  | {
      known: true;
      /** Every practice with a reminder (empty = none, e.g. signed out). */
      sources: readonly TaskReminderSource[];
      /** The local day `openTodayIds` was built for. */
      openDayKey: string;
      /** Practices still open on that day: done/skipped ones do not ring. */
      openTodayIds: readonly string[];
    };

let taskReminderInput: TaskReminderInput = { known: false };
let taskReminderLocale: NotificationLocale = 'pt-BR';

/** Runs INSIDE the chain only. Plans from the clock at run time, so the
 *  7-day window moves forward on every run. `input` is passed when a run
 *  already read it (applyMealsThenTasks), so both of its steps see one
 *  value. */
async function applyTaskReminders(
  reserve = 0,
  input: TaskReminderInput = taskReminderInput,
): Promise<void> {
  if (!input.known) return;
  // Clearing needs no permission; arming without it is pointless.
  if (input.sources.length > 0 && !(await hasNotificationPermission())) return;
  const now = new Date();
  const openToday =
    input.openDayKey === dateKeyFromLocal(now) ? new Set(input.openTodayIds) : null;
  await syncTaskReminders(
    planTaskReminders(input.sources, openToday, now),
    taskReminderLocale,
    reserve,
  );
}

// ─── Aviso na tela (aviso.ts) — same "unknown touches nothing" rule ──────

let avisoInput: AvisoInput = { known: false };
let avisoLocale: NotificationLocale = 'pt-BR';

/** Runs INSIDE the chain only, BEFORE the practice reminders: they count
 *  what is already pending to size their room under the OS limit. */
async function applyAvisos(): Promise<void> {
  if (!avisoLiberado()) return;
  const input = avisoInput;
  if (!input.known) return;
  const plan = planAvisos(input, new Date());
  if (plan.length > 0 && !(await hasNotificationPermission())) return;
  await syncAvisos(plan, avisoLocale);
}

// ─── Comer bem (mealReminders.ts) — same "unknown touches nothing" rule ──

let mealInput: MealReminderInput = { known: false };
let mealLocale: NotificationLocale = 'pt-BR';

/**
 * Runs INSIDE the chain only, after the notices. The meals take their room
 * before the practice reminders, in three steps so the pending total never
 * passes the OS limit (iOS would drop the farthest, the letter's returns):
 * cancel the stale meal reminders, re-fit the practice reminders leaving
 * room for the new meal ones, then arm those.
 */
async function applyMealsThenTasks(): Promise<void> {
  // One reading of each input for the whole run: a setter that lands
  // between the steps waits for the next run, it can't split this one.
  const tasks = taskReminderInput;
  const meals = mealInput;
  const locale = mealLocale;
  const toArm = await pruneMeals(meals, locale, tasks.known);
  try {
    await applyTaskReminders(toArm.length, tasks);
  } finally {
    // The meals still ring when the practice step fails. A reminder whose
    // time passed while the steps ran is left out.
    const now = Date.now();
    const due = toArm.filter((p) => p.fireAt.getTime() > now);
    if (due.length > 0) await scheduleMealReminders(due, locale);
  }
}

/** Step 1 of applyMealsThenTasks: what is left to arm (none while the
 *  meals are unknown, or without permission to arm). */
async function pruneMeals(
  input: MealReminderInput,
  locale: NotificationLocale,
  tasksRefit: boolean,
): Promise<ArmedMealReminder[]> {
  if (!input.known) return [];
  const now = new Date();
  // Today's meals already noted (or the whole practice closed today) leave
  // the tray as well. Dismissing needs no permission.
  if (input.dayKey === dateKeyFromLocal(now)) {
    const byTask = new Map(input.sources.map((s) => [s.taskId, s]));
    await dismissPresentedMealReminders((d) => {
      const s = d.taskId ? byTask.get(d.taskId) : undefined;
      if (!s || d.day !== input.dayKey) return false;
      return s.closedToday || (typeof d.slot === 'string' && s.notedToday.has(d.slot as never));
    }).catch(() => {});
  }
  const plan = armMealReminders(input, locale, now);
  if (plan.length > 0 && !(await hasNotificationPermission())) return [];
  return pruneMealReminders(plan, tasksRefit);
}

/** Tell the notification system what the meal reminders should be. */
export function setMealReminders(
  input: MealReminderInput,
  locale: NotificationLocale,
): Promise<void> {
  mealInput = input;
  mealLocale = locale;
  return enqueue(applyMealsThenTasks);
}

/** Re-plan the meal reminders (back to the front: the window moves). */
export function refreshMealReminders(): Promise<void> {
  return enqueue(applyMealsThenTasks);
}

function enqueue(step: () => Promise<void>): Promise<void> {
  const run = setupChain.then(step);
  // Never let one failed run poison the chain for every later one.
  setupChain = run.catch(() => {});
  return run;
}

/**
 * Tell the notification system what the practice reminders should be, and
 * bring the pending ones in line. Queued on the same chain as the setup, so
 * the two can never interleave.
 */
export function setTaskReminders(
  input: TaskReminderInput,
  locale: NotificationLocale,
): Promise<void> {
  taskReminderInput = input;
  taskReminderLocale = locale;
  // Wrapped: a bare `.then(applyTaskReminders)` would hand the previous
  // run's value to it as `reserve`.
  return enqueue(() => applyTaskReminders());
}

/** Tell the notification system what the on-screen notices should be. */
export function setAvisos(input: AvisoInput, locale: NotificationLocale): Promise<void> {
  avisoInput = input;
  avisoLocale = locale;
  return enqueue(applyAvisos);
}

/** Re-plan the notices from what is known (back to the front: the 7-day
 *  window moves forward). */
export function refreshAvisos(): Promise<void> {
  // The store app never queues anything for the notice.
  if (!avisoLiberado()) return Promise.resolve();
  return enqueue(applyAvisos);
}

/** Re-plan from what is already known (the app came back to the front: the
 *  window moves forward even when no practice changed). */
export function refreshTaskReminders(): Promise<void> {
  // Wrapped: a bare `.then(applyTaskReminders)` would hand the previous
  // run's value to it as `reserve`.
  return enqueue(() => applyTaskReminders());
}

export function setupNotifications(
  locale: NotificationLocale,
  toggles: NotificationToggles,
): Promise<void> {
  return enqueue(async () => {
    // Clean slate so flipping a sub-toggle OFF actually removes its
    // notification. Kept in the same critical section as the schedules
    // below: aborting between them would leave NOTHING scheduled.
    // Practice reminders are left out of it: see cancelFixedNotifications.
    await cancelFixedNotifications();

    if (toggles.dailyReminder) {
      await scheduleDailyBrief(toggles.brief.hour, toggles.brief.minute, locale);
      await scheduleCheckpoint(locale);
    }
    if (toggles.moodCheckin) {
      await scheduleNightlyCheckin(toggles.dayEnd.hour, toggles.dayEnd.minute, locale);
    }
    if (toggles.weeklySummary) {
      await scheduleWeeklySummary(locale);
    }
    // In the same critical section as the rest: the clean slate above wiped
    // the letter's returns too, so they are re-armed here or not at all.
    if (toggles.letterReturns) {
      await scheduleLetterReturns(locale);
    }

    await registerAppOpen();

    // Last, and in the same critical section: the fixed ones above (and the
    // on-screen notices) are now counted in the room the practice reminders
    // have.
    await applyAvisos();
    await applyMealsThenTasks();
  });
}

/** Toggle handler for the Settings master switch. */
export async function setNotificationsEnabled(
  enabled: boolean,
  locale: NotificationLocale,
  toggles: NotificationToggles,
): Promise<void> {
  if (!enabled) {
    await cancelAllNotifications();
    return;
  }
  await setupNotifications(locale, toggles);
}
