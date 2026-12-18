import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { LETTER_RETURN_HOUR, LETTER_RETURNS } from '@/lib/letter';
import type { MealSlotKey } from '@/lib/meals/rules';

import {
  fitTaskReminders,
  isTaskReminderData,
  type PlannedTaskReminder,
} from './taskReminders';
import {
  AVISO_CHANNEL_ID,
  AVISO_ROUTE,
  AVISO_TEST_ID,
  AVISO_TEST_SECONDS,
  avisoMessage,
  isAvisoData,
  type PlannedAviso,
} from './aviso';
import {
  type ArmedMealReminder,
  isMealReminderData,
  isMealTestData,
  MEAL_ACTION_TITLES,
  MEAL_CATEGORY_ID,
  MEAL_CHANNEL_ID,
  MEAL_CHANNEL_NAME,
  MEAL_REMINDER_ROUTE,
  MEAL_TEST_ID,
  MEAL_TEST_SECONDS,
  mealReminderMessage,
  type MealReminderData,
} from './mealReminders';

import {
  CHECKPOINT_HOUR,
  CHECKPOINT_MINUTE,
  LETTER_MESSAGES,
  LETTER_NOTIFICATION_PREFIX,
  LETTER_ROUTE,
  MESSAGES_EN,
  MESSAGES_PT,
  NIGHTLY_CHECKIN_ROUTE,
  NOTIFICATION_IDS,
  type NotificationLocale,
  OS_PENDING_NOTIFICATION_LIMIT,
  pickRandom,
  TASK_REMINDER_BODY,
  TASK_REMINDER_ROUTE,
  TASK_REMINDER_SAFETY_MARGIN,
  WEEKLY_SUMMARY_HOUR,
  WEEKLY_SUMMARY_MINUTE,
  WEEKLY_SUMMARY_ROUTE,
  WEEKLY_SUMMARY_WEEKDAY,
} from './constants';

/**
 * Install the global notification handler. Call ONCE at app boot
 * (before any scheduling) — controls how foreground notifications
 * render. Sound + badge are off by default; the alert is shown so
 * the user still gets feedback when the app is in the background.
 */
export function configureNotificationHandler(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

function getMessages(locale: NotificationLocale) {
  return locale === 'en-US' ? MESSAGES_EN : MESSAGES_PT;
}

/**
 * Cancel a scheduled notification by our custom `data.id` tag. Expo
 * gives each scheduled notification a randomly-generated identifier;
 * we tag ours in `content.data.id` so we can find them later without
 * juggling those random ids.
 */
async function cancelById(id: string): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of scheduled) {
    if ((n.content.data as { id?: string } | null)?.id === id) {
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
    }
  }
}

/**
 * Daily Brief — recurring trigger at hour:minute every day. Cancels
 * any previous Daily Brief first so it's idempotent (safe to call on
 * every app boot and on Settings save).
 */
export async function scheduleDailyBrief(
  hour: number,
  minute: number,
  locale: NotificationLocale = 'pt-BR',
): Promise<void> {
  await cancelById(NOTIFICATION_IDS.DAILY_BRIEF);

  const msg = pickRandom(getMessages(locale).dailyBrief);

  await Notifications.scheduleNotificationAsync({
    content: {
      title: msg.title,
      body: msg.body,
      data: { id: NOTIFICATION_IDS.DAILY_BRIEF },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
    },
  });
}

/**
 * Nightly mood check-in — a recurring DAILY trigger at 21:00. Unlike the
 * Checkpoint it needs no boot-order dance: a DAILY trigger fires at the next
 * occurrence automatically, so we never hand-arm "today at 21:00". Tapping it
 * deep-links to the mood check-in screen (see the response listener in
 * useNotificationsSetup). Cancel-first so it's idempotent.
 */
export async function scheduleNightlyCheckin(
  hour: number,
  minute: number,
  locale: NotificationLocale = 'pt-BR',
): Promise<void> {
  await cancelById(NOTIFICATION_IDS.NIGHTLY_CHECKIN);

  const msg = pickRandom(getMessages(locale).nightly);

  await Notifications.scheduleNotificationAsync({
    content: {
      title: msg.title,
      body: msg.body,
      data: {
        id: NOTIFICATION_IDS.NIGHTLY_CHECKIN,
        route: NIGHTLY_CHECKIN_ROUTE,
      },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
    },
  });
}

/**
 * Week in review — a recurring WEEKLY trigger, Monday 08:00, deep-linking to
 * /week (which opens on the week that just closed). Same shape as the Daily
 * Brief: cancel-first, so it is idempotent on every boot and Settings save.
 */
export async function scheduleWeeklySummary(
  locale: NotificationLocale = 'pt-BR',
): Promise<void> {
  await cancelById(NOTIFICATION_IDS.WEEKLY_SUMMARY);

  const msg = pickRandom(getMessages(locale).weekly);

  await Notifications.scheduleNotificationAsync({
    content: {
      title: msg.title,
      body: msg.body,
      data: {
        id: NOTIFICATION_IDS.WEEKLY_SUMMARY,
        route: WEEKLY_SUMMARY_ROUTE,
      },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday: WEEKLY_SUMMARY_WEEKDAY,
      hour: WEEKLY_SUMMARY_HOUR,
      minute: WEEKLY_SUMMARY_MINUTE,
    },
  });
}

/**
 * Checkpoint — the 12:30 "haven't seen you today?" nudge. Armed for the
 * NEXT day's 12:30 and re-armed on every app open (cancel-and-reschedule).
 *
 * Why tomorrow and not today: setup + every foreground run *because* the
 * user just opened the app, so today is already "covered". A checkpoint
 * for today would either be cancelled immediately (the old bug) or fire
 * despite the user having shown up. Arming tomorrow gives the correct
 * "no open today" semantics: if the user opens again before tomorrow
 * 12:30, that open pushes it to the day after; if they DON'T open
 * tomorrow, it fires at 12:30.
 */
export async function scheduleCheckpoint(
  locale: NotificationLocale = 'pt-BR',
): Promise<void> {
  await cancelById(NOTIFICATION_IDS.CHECKPOINT);

  const trigger = new Date();
  trigger.setDate(trigger.getDate() + 1);
  trigger.setHours(CHECKPOINT_HOUR, CHECKPOINT_MINUTE, 0, 0);

  const msg = pickRandom(getMessages(locale).checkpoint);

  await Notifications.scheduleNotificationAsync({
    content: {
      title: msg.title,
      body: msg.body,
      data: { id: NOTIFICATION_IDS.CHECKPOINT },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: trigger,
    },
  });
}

/** Drop the pending checkpoint. Called when the user opens the app —
 *  no point reminding them to open something they're already inside. */
export async function cancelCheckpoint(): Promise<void> {
  await cancelById(NOTIFICATION_IDS.CHECKPOINT);
}

/**
 * "Carta pra 2027" — arm the returns that are still ahead (lib/letter.ts
 * LETTER_RETURNS), one DATE trigger each, each under its own id. Cancel-first
 * per id, so it is idempotent: safe on every boot, after keeping the letter
 * and after the master switch rebuilt everything. A date already past is
 * simply not armed.
 */
export async function scheduleLetterReturns(
  locale: NotificationLocale = 'pt-BR',
): Promise<void> {
  const now = Date.now();
  for (const ret of LETTER_RETURNS) {
    const id = `${LETTER_NOTIFICATION_PREFIX}${ret.id}`;
    await cancelById(id);
    const date = new Date(ret.year, ret.month, ret.day, LETTER_RETURN_HOUR, 0, 0, 0);
    if (date.getTime() <= now) continue;
    const msg = LETTER_MESSAGES[locale][ret.id];
    await Notifications.scheduleNotificationAsync({
      content: {
        title: msg.title,
        body: msg.body,
        data: { id, route: LETTER_ROUTE },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date,
      },
    });
  }
}

/** Drop the letter's returns (the letter was deleted). */
export async function cancelLetterReturns(): Promise<void> {
  for (const ret of LETTER_RETURNS) {
    await cancelById(`${LETTER_NOTIFICATION_PREFIX}${ret.id}`);
  }
}

// ─── Lembrete por prática ────────────────────────────────────────────────

function isTaskReminder(n: Notifications.NotificationRequest): boolean {
  return isTaskReminderData(n.content.data);
}

/** What makes two reminders "the same notification": a renamed practice or
 *  a new time has the same id and must still be replaced. */
function reminderSignature(id: string, at: number, title: string, body: string): string {
  return [id, at, title, body].join('|');
}

/**
 * Clean slate for everything EXCEPT practice reminders. The setup used to
 * cancel all and re-arm; practice reminders cannot go through that, because
 * re-arming them needs the practice list, and an open with no network does
 * not have it ("I don't know" is not "there are none"). They are owned by
 * `syncTaskReminders` alone.
 */
export async function cancelFixedNotifications(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      // The on-screen notices (aviso.ts) and the meal reminders
      // (mealReminders.ts) follow the same rule as practice reminders: they
      // need the day's list, owned by syncAvisos / pruneMealReminders alone.
      .filter(
        (n) =>
          !isTaskReminder(n) &&
          !isAvisoData(n.content.data) &&
          !isMealReminderData(n.content.data),
      )
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

/**
 * Make the pending practice reminders match `plan`, touching only what
 * differs: a completion cancels ONE notification instead of re-arming forty.
 * Call it only from the setup chain (lib/notifications/index.ts) — it works
 * off a snapshot, exactly like `cancelById`.
 *
 * The plan is cut to what fits under the OS limit: whatever is not a practice
 * reminder is counted as it stands right now, so the letter's returns or a
 * future fixed notification shrink the room by themselves.
 */
export async function syncTaskReminders(
  plan: readonly PlannedTaskReminder[],
  locale: NotificationLocale,
  /** Slots kept free for notifications armed right after this run (the
   *  new meal reminders, see pruneMealReminders). */
  reserve = 0,
): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const mine = scheduled.filter(isTaskReminder);
  const hardRoom = OS_PENDING_NOTIFICATION_LIMIT - (scheduled.length - mine.length) - reserve;
  const body = TASK_REMINDER_BODY[locale];

  const wanted = new Map<string, PlannedTaskReminder>();
  for (const p of fitTaskReminders(plan, hardRoom)) {
    wanted.set(reminderSignature(p.id, p.fireAt.getTime(), p.title, body), p);
  }

  // Independent native calls inside ONE run of the chain: cancels together,
  // then arms together. Runs still never interleave with each other.
  const stale: string[] = [];
  for (const n of mine) {
    const data = n.content.data as { id: string; at?: unknown };
    const sig = reminderSignature(
      data.id,
      // A bridge that hands the number back as text must not make every
      // reminder look changed (and be re-armed on every sync).
      Number(data.at),
      n.content.title ?? '',
      n.content.body ?? '',
    );
    // Already pending exactly as wanted: keep it, nothing to arm. `delete`
    // also makes a second copy of the same reminder (should one ever exist)
    // fall into the cancel branch.
    if (wanted.delete(sig)) continue;
    stale.push(n.identifier);
  }
  await Promise.all(
    stale.map((identifier) => Notifications.cancelScheduledNotificationAsync(identifier)),
  );

  await Promise.all(
    [...wanted.values()].map((p) =>
      Notifications.scheduleNotificationAsync({
        content: {
          title: p.title,
          body,
          data: {
            id: p.id,
            route: TASK_REMINDER_ROUTE,
            taskId: p.taskId,
            at: p.fireAt.getTime(),
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: p.fireAt,
        },
      }),
    ),
  );
}

// ─── Aviso na tela ────────────────────────────────────────────────────────

const AVISO_CHANNEL_NAME: Record<NotificationLocale, string> = {
  'pt-BR': 'Aviso na tela',
  'en-US': 'On-screen notice',
};

/**
 * Android: the channel of HIGH importance that makes a notification drop
 * over the app in use (heads-up). Idempotent; the person may lower it in the
 * system settings, and the app never raises it back (Android does not let it).
 */
async function ensureAvisoChannel(locale: NotificationLocale): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(AVISO_CHANNEL_ID, {
    name: AVISO_CHANNEL_NAME[locale],
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 200, 250],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    sound: 'default',
  });
}

function avisoContent(id: string, msg: { title: string; body: string }, at?: number) {
  return {
    title: msg.title,
    body: msg.body,
    priority: Notifications.AndroidNotificationPriority.HIGH,
    data: { id, route: AVISO_ROUTE, ...(at != null ? { at } : {}) },
  };
}

/**
 * Make the pending on-screen notices match `plan`, touching only what
 * differs (same approach as syncTaskReminders). Only from the setup chain.
 * The "Testar agora" notice is left alone.
 */
export async function syncAvisos(
  plan: readonly PlannedAviso[],
  locale: NotificationLocale,
): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const mine = scheduled.filter(
    (n) =>
      isAvisoData(n.content.data) &&
      (n.content.data as { id?: string }).id !== AVISO_TEST_ID,
  );
  const wanted = new Map<string, PlannedAviso>();
  for (const p of plan) {
    const msg = avisoMessage(locale, p.fireAt);
    wanted.set(reminderSignature(p.id, p.fireAt.getTime(), msg.title, msg.body), p);
  }
  const stale: string[] = [];
  for (const n of mine) {
    const data = n.content.data as { id: string; at?: unknown };
    const sig = reminderSignature(
      data.id,
      Number(data.at),
      n.content.title ?? '',
      n.content.body ?? '',
    );
    if (wanted.delete(sig)) continue;
    stale.push(n.identifier);
  }
  await Promise.all(
    stale.map((identifier) => Notifications.cancelScheduledNotificationAsync(identifier)),
  );
  if (wanted.size === 0) return;
  await ensureAvisoChannel(locale);
  await Promise.all(
    [...wanted.values()].map((p) =>
      Notifications.scheduleNotificationAsync({
        content: avisoContent(p.id, avisoMessage(locale, p.fireAt), p.fireAt.getTime()),
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: p.fireAt,
          channelId: AVISO_CHANNEL_ID,
        },
      }),
    ),
  );
}

/** "Testar agora": one notice in a few seconds, so the person can switch to
 *  another app and watch it drop over it. */
export async function scheduleAvisoTest(locale: NotificationLocale): Promise<void> {
  await ensureAvisoChannel(locale);
  await cancelById(AVISO_TEST_ID);
  await Notifications.scheduleNotificationAsync({
    content: avisoContent(AVISO_TEST_ID, avisoMessage(locale, new Date())),
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: AVISO_TEST_SECONDS,
      channelId: AVISO_CHANNEL_ID,
    },
  });
}

// ─── Comer bem: lembrete depois da refeição ──────────────────────────────

/** Android: HIGH importance, so the reminder drops over the app in use with
 *  its three buttons in reach. Idempotent. */
async function ensureMealChannel(locale: NotificationLocale): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(MEAL_CHANNEL_ID, {
    name: MEAL_CHANNEL_NAME[locale],
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    sound: 'default',
  });
}

/** The three buttons (Bem · Mais ou menos · Mal). Each one opens the app,
 *  which notes the meal (useNotificationsSetup → lib/meals/focus). Set on
 *  every arm, so a language change re-labels them. */
async function ensureMealCategory(locale: NotificationLocale): Promise<void> {
  const titles = MEAL_ACTION_TITLES[locale];
  await Notifications.setNotificationCategoryAsync(
    MEAL_CATEGORY_ID,
    (['good', 'ok', 'bad'] as const).map((rating) => ({
      identifier: rating,
      buttonTitle: titles[rating],
      options: { opensAppToForeground: true },
    })),
  );
}

function mealContent(
  id: string,
  msg: { title: string; body: string },
  extra: { taskId?: string; slot?: string; day?: string; at?: number; test?: boolean },
) {
  return {
    title: msg.title,
    body: msg.body,
    categoryIdentifier: MEAL_CATEGORY_ID,
    priority: Notifications.AndroidNotificationPriority.HIGH,
    data: { id, route: MEAL_REMINDER_ROUTE, ...extra },
  };
}

/**
 * Meal reminders, step 1 of 2: make the pending ones match `plan` by
 * cancelling what no longer belongs, and return the ones still to arm
 * (nothing is armed here). Only from the setup chain (index.ts runs: this,
 * then the practice reminders with room reserved for what this returns,
 * then `scheduleMealReminders`), so the pending total never goes over the OS
 * limit even for a moment: iOS drops the farthest ones when it does, and
 * those are the letter's returns.
 *
 * The room is sized WITHOUT the practice reminders still pending when they
 * are re-fitted right after (`tasksRefit`), so a full set of practice
 * reminders can't leave the meals with none. Earliest first. The
 * "Testar (10 s)" one is left alone.
 */
export async function pruneMealReminders(
  plan: readonly ArmedMealReminder[],
  tasksRefit: boolean,
): Promise<ArmedMealReminder[]> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const mine = scheduled.filter(
    (n) =>
      isMealReminderData(n.content.data) &&
      (n.content.data as { id?: string }).id !== MEAL_TEST_ID,
  );
  const others = scheduled.filter(
    (n) =>
      !isMealReminderData(n.content.data) &&
      !(tasksRefit && isTaskReminderData(n.content.data)),
  ).length;
  const room = Math.max(0, OS_PENDING_NOTIFICATION_LIMIT - others - TASK_REMINDER_SAFETY_MARGIN);
  const wanted = new Map<string, ArmedMealReminder>();
  for (const p of plan.slice(0, room)) {
    wanted.set(reminderSignature(p.id, p.fireAt.getTime(), p.title, p.body), p);
  }
  const stale: string[] = [];
  for (const n of mine) {
    const data = n.content.data as { id: string; at?: unknown };
    const sig = reminderSignature(
      data.id,
      Number(data.at),
      n.content.title ?? '',
      n.content.body ?? '',
    );
    if (wanted.delete(sig)) continue;
    stale.push(n.identifier);
  }
  await Promise.all(
    stale.map((identifier) => Notifications.cancelScheduledNotificationAsync(identifier)),
  );
  return [...wanted.values()];
}

/** Meal reminders, step 2 of 2: arm what `pruneMealReminders` returned,
 *  once the practice reminders made room for them. */
export async function scheduleMealReminders(
  toArm: readonly ArmedMealReminder[],
  locale: NotificationLocale,
): Promise<void> {
  if (toArm.length === 0) return;
  await ensureMealChannel(locale);
  await ensureMealCategory(locale);
  await Promise.all(
    toArm.map((p) =>
      Notifications.scheduleNotificationAsync({
        content: mealContent(p.id, p, {
          taskId: p.taskId,
          slot: p.slot,
          day: p.dateKey,
          at: p.fireAt.getTime(),
        }),
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: p.fireAt,
          channelId: MEAL_CHANNEL_ID,
        },
      }),
    ),
  );
}

/**
 * A meal noted in the app takes its reminder out of the tray too: a button
 * pressed later on a stale one would answer a meal already answered.
 */
export async function dismissPresentedMealReminders(
  answered: (data: MealReminderData) => boolean,
): Promise<void> {
  const presented = await Notifications.getPresentedNotificationsAsync();
  await Promise.all(
    presented
      .filter((n) => {
        const data = n.request.content.data;
        return isMealReminderData(data) && !isMealTestData(data) && answered(data);
      })
      .map((n) => Notifications.dismissNotificationAsync(n.request.identifier)),
  );
}

/**
 * "Testar (10 s)": the reminder of one meal in a few seconds, buttons
 * included, so the person sees it without waiting for the meal. It carries
 * no practice: its buttons only confirm that they work.
 */
export async function scheduleMealTest(
  locale: NotificationLocale,
  test: { slot: MealSlotKey; name: string | null },
): Promise<void> {
  await ensureMealChannel(locale);
  await ensureMealCategory(locale);
  await cancelById(MEAL_TEST_ID);
  await Notifications.scheduleNotificationAsync({
    content: mealContent(MEAL_TEST_ID, mealReminderMessage(locale, test.slot, test.name), {
      test: true,
    }),
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: MEAL_TEST_SECONDS,
      channelId: MEAL_CHANNEL_ID,
    },
  });
}

/** Nuke every Perceva notification (and any other scheduled ones for
 *  this app). Used when the user toggles notifications OFF in Settings. */
export async function cancelAllNotifications(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

// getBriefTime/setBriefTime lived here with their own AsyncStorage keys and
// never had a single caller — the time was settable in code and unreachable
// from the UI. The value now lives in AppSettings alongside every other
// preference, so rescheduling happens reactively in useNotificationsSetup
// rather than needing the Settings screen to call the scheduler itself.
