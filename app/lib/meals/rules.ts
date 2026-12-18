import { parseClock } from '@/lib/api/aboutMe';
import { addDays } from '@/lib/connect/dates';
import type { Recurrence } from '@/lib/db/types';
import { isScheduledOn } from '@/lib/recurrence';
import { noonOfDateKey } from '@/lib/time';

/**
 * Comer bem (prática Refeições) — the PURE half: the shapes, the presets and
 * every rule, with no React, storage or network in here.
 *
 * A practice of the "Refeições" type has 2 to 5 meals, each with a name, a
 * time and its own reminder. The person notes each meal in seconds (bem,
 * mais ou menos, mal, or "pulei"), optionally with a dish and its macros.
 *
 *   - The DAY is complete when every meal has a note. A skipped meal counts
 *     as noted: the owner's words, "a pessoa pode acabar não fazendo a
 *     refeição, mas isso marcaria como dia completo porque ela anotou".
 *   - A complete day completes the practice, an ordinary completion.
 *   - A day of the last 7 left without notes can be "marked over" with one
 *     answer for the whole day.
 *
 * Everything about food (ratings, dishes, macros) stays on the phone
 * (lib/meals/store.ts). Only the completion reaches the server.
 */

export type MealRating = 'good' | 'ok' | 'bad';
export const MEAL_RATINGS: readonly MealRating[] = ['good', 'ok', 'bad'];

/** What a meal's note says: a rating, or that it was skipped. */
export type MealStatus = MealRating | 'skipped';

/** Fixed keys: a custom name is a label, the key never changes, so a note
 *  keeps pointing at its meal when the count changes. */
export type MealSlotKey = 'cafe' | 'lanche_manha' | 'almoco' | 'lanche' | 'jantar';
export const MEAL_SLOT_KEYS: readonly MealSlotKey[] = [
  'cafe',
  'lanche_manha',
  'almoco',
  'lanche',
  'jantar',
];

export const MEAL_COUNTS = [2, 3, 4, 5] as const;
export type MealCount = (typeof MEAL_COUNTS)[number];

/** Which meals a count means, in the order of the day. */
export const MEAL_PRESETS: Record<MealCount, readonly MealSlotKey[]> = {
  2: ['almoco', 'jantar'],
  3: ['cafe', 'almoco', 'jantar'],
  4: ['cafe', 'almoco', 'lanche', 'jantar'],
  5: ['cafe', 'lanche_manha', 'almoco', 'lanche', 'jantar'],
};

export const MEAL_DEFAULT_TIME: Record<MealSlotKey, string> = {
  cafe: '07:30',
  lanche_manha: '10:00',
  almoco: '12:30',
  lanche: '16:00',
  jantar: '20:00',
};

/** Ionicons per meal (the card and the sheet). */
export const MEAL_ICON: Record<MealSlotKey, string> = {
  cafe: 'cafe-outline',
  lanche_manha: 'nutrition-outline',
  almoco: 'restaurant-outline',
  lanche: 'nutrition-outline',
  jantar: 'moon-outline',
};

/** Minutes after the meal's time when its reminder rings. */
export const MEAL_REMIND_AFTER_OPTIONS = [0, 15, 30, 45, 60] as const;
export const MEAL_REMIND_AFTER_DEFAULT = 30;

export const MEAL_NAME_MAX = 24;
export const DISH_NAME_MAX = 40;
export const DISHES_MAX = 30;

/** Grams per DAY (the goal) and per meal (a note): far above any real
 *  number, low enough that a typo is refused. */
export const MACRO_MAX: Macros = { protein: 600, carbs: 1500, fat: 500 };
export const MACRO_KEYS = ['protein', 'carbs', 'fat'] as const;
export type MacroKey = (typeof MACRO_KEYS)[number];

export interface Macros {
  protein: number;
  carbs: number;
  fat: number;
}

export interface MealSlot {
  key: MealSlotKey;
  /** The person's own name; null = the default name in the app language. */
  name: string | null;
  /** Local "HH:MM". */
  time: string;
  remind: boolean;
}

export interface MealConfig {
  slots: MealSlot[];
  /** Minutes after each meal's time. */
  remindAfter: number;
  /** "Modo números": dishes and notes carry protein, carbs and fat. */
  numbers: boolean;
  /** Day goal in grams ("pra ter uma noção"), or null. */
  goal: Macros | null;
  /** Local day the practice became Refeições: no day before it is ever
   *  offered for "marcar por cima". */
  since: string;
}

export interface MealEntry {
  status: MealStatus;
  dishId: string | null;
  /** Grams for this meal (numbers mode), or null. */
  macros: Macros | null;
  /** When it was noted (ms). */
  at: number;
  /** Written by "marcar por cima", not meal by meal. */
  filled: boolean;
}

export interface Dish {
  id: string;
  name: string;
  macros: Macros | null;
}

/** kcal from the macros: 4 per gram of protein and carbs, 9 of fat. */
export function kcalOf(m: Macros): number {
  return Math.round(m.protein * 4 + m.carbs * 4 + m.fat * 9);
}

export function sumMacros(list: readonly (Macros | null | undefined)[]): Macros {
  const out: Macros = { protein: 0, carbs: 0, fat: 0 };
  for (const m of list) {
    if (!m) continue;
    out.protein += m.protein;
    out.carbs += m.carbs;
    out.fat += m.fat;
  }
  return out;
}

/** A macro typed by the person: whole grams, 0..max, or null. */
export function parseGrams(text: string, max: number): number | null {
  const t = text.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n > max) return null;
  return Math.round(n);
}

/** Three typed fields → Macros, or null when all are blank. `false` = a
 *  field is not a valid number. */
export function macrosFromText(
  text: Record<MacroKey, string>,
  max: Macros = MACRO_MAX,
): Macros | null | false {
  if (MACRO_KEYS.every((k) => text[k].trim() === '')) return null;
  const out = { protein: 0, carbs: 0, fat: 0 } as Macros;
  for (const k of MACRO_KEYS) {
    if (text[k].trim() === '') continue;
    const g = parseGrams(text[k], max[k]);
    if (g == null) return false;
    out[k] = g;
  }
  return out;
}

export function sanitizeMacros(raw: unknown, max: Macros = MACRO_MAX): Macros | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const out = { protein: 0, carbs: 0, fat: 0 } as Macros;
  for (const k of MACRO_KEYS) {
    const n = Number(o[k]);
    if (!Number.isFinite(n) || n < 0 || n > max[k]) return null;
    out[k] = Math.round(n);
  }
  return out;
}

/** The meals a count means, keeping what the person already set on the
 *  meals that stay (their name, time and reminder). */
export function slotsForCount(count: MealCount, current: readonly MealSlot[] = []): MealSlot[] {
  return MEAL_PRESETS[count].map(
    (key) =>
      current.find((s) => s.key === key) ?? {
        key,
        name: null,
        time: MEAL_DEFAULT_TIME[key],
        remind: true,
      },
  );
}

export function newMealConfig(sinceKey: string): MealConfig {
  return {
    slots: slotsForCount(4),
    remindAfter: MEAL_REMIND_AFTER_DEFAULT,
    numbers: false,
    goal: null,
    since: sinceKey,
  };
}

/** Is this a count the presets know? */
export function isMealCount(n: number): n is MealCount {
  return (MEAL_COUNTS as readonly number[]).includes(n);
}

// ─── The day ──────────────────────────────────────────────────────────────

export type DayEntries = Partial<Record<MealSlotKey, MealEntry>>;

export interface MealDayStatus {
  /** Meals of the config with a note (skipped included). */
  noted: number;
  total: number;
  complete: boolean;
}

export function dayStatus(config: MealConfig, entries: DayEntries | undefined): MealDayStatus {
  const noted = config.slots.filter((s) => entries?.[s.key] != null).length;
  return { noted, total: config.slots.length, complete: noted === config.slots.length };
}

/**
 * The meal the card's button opens on: the latest one whose time already
 * came and still has no note; otherwise the first meal with no note; null
 * when the day is complete. For a past day `now` is past every meal, so it
 * is simply the last one missing.
 */
/** The meals in the order of the day's clock (the stored order is by slot,
 *  and a renamed meal can take any time). Ties keep the slot order. */
export function mealsByTime<T extends { time: string }>(slots: readonly T[]): T[] {
  return slots
    .map((s, i) => ({ s, i }))
    .sort((a, b) => (a.s.time === b.s.time ? a.i - b.i : a.s.time < b.s.time ? -1 : 1))
    .map(({ s }) => s);
}

export function nextMeal(
  config: MealConfig,
  entries: DayEntries | undefined,
  dateKey: string,
  now: Date,
): MealSlotKey | null {
  // By the clock, not by slot: a renamed meal can sit at any time.
  const open = mealsByTime(config.slots).filter((s) => entries?.[s.key] == null);
  if (open.length === 0) return null;
  const due = open.filter((s) => mealTimeOn(dateKey, s.time).getTime() <= now.getTime());
  return (due.length > 0 ? due[due.length - 1]! : open[0]!).key;
}

/** Local Date of a meal's time on a day. */
export function mealTimeOn(dateKey: string, time: string): Date {
  const c = parseClock(time) ?? { h: 12, m: 0 };
  const noon = noonOfDateKey(dateKey);
  return new Date(noon.getFullYear(), noon.getMonth(), noon.getDate(), c.h, c.m, 0, 0);
}

// ─── "Marcar por cima" ────────────────────────────────────────────────────

/** How far back a forgotten day is offered (the owner: "na mesma linha dos
 *  7 dias pra manter a sequência"). */
export const MEAL_FILL_DAYS = 7;

/**
 * The days that can still be marked over, most recent first: the last
 * MEAL_FILL_DAYS days before today on which the practice is scheduled, not
 * before it became Refeições (or was created), not already completed or
 * skipped, not dismissed with "Agora não", and not already noted meal by
 * meal (a day the person undid after noting it stays undone: the card's
 * button is how they close it again).
 */
export function missedMealDays(args: {
  todayKey: string;
  config: MealConfig;
  recurrence: Recurrence;
  /** Local day the task row was created. */
  createdKey: string;
  done: ReadonlySet<string>;
  skipped: ReadonlySet<string>;
  dismissed: ReadonlySet<string>;
  /** Days whose every meal already has a note on this phone. */
  noted: ReadonlySet<string>;
}): string[] {
  // Keys are YYYY-MM-DD, so the latest is the greatest string.
  const from = [args.config.since, args.createdKey].reduce(
    (a, b) => (b > a ? b : a),
    addDays(args.todayKey, -MEAL_FILL_DAYS),
  );
  const out: string[] = [];
  for (let k = addDays(args.todayKey, -1); k >= from; k = addDays(k, -1)) {
    if (!isScheduledOn(args.recurrence, noonOfDateKey(k))) continue;
    if (args.done.has(k) || args.skipped.has(k) || args.dismissed.has(k)) continue;
    if (args.noted.has(k)) continue;
    out.push(k);
  }
  return out;
}

/** The notes "marcar por cima" writes: one rating on every meal that has
 *  none. Meals already noted are left as they are. */
export function fillDay(
  config: MealConfig,
  entries: DayEntries | undefined,
  rating: MealRating,
  at: number,
): DayEntries {
  const next: DayEntries = { ...(entries ?? {}) };
  for (const s of config.slots) {
    if (next[s.key] == null) {
      next[s.key] = { status: rating, dishId: null, macros: null, at, filled: true };
    }
  }
  return next;
}

// ─── Reminders (planned here, armed by lib/notifications) ─────────────────

/** Days ahead meal reminders are armed. Short on purpose: every open moves
 *  the window, and whoever stays away stops being called. */
export const MEAL_REMINDER_DAYS_AHEAD = 3;

export interface MealReminderSource {
  taskId: string;
  recurrence: Recurrence;
  config: MealConfig;
  /** Meals already noted TODAY: their reminder no longer rings. */
  notedToday: ReadonlySet<MealSlotKey>;
  /** The practice is closed today (completed or skipped). */
  closedToday: boolean;
}

export interface PlannedMealReminder {
  taskId: string;
  slot: MealSlotKey;
  dateKey: string;
  fireAt: Date;
}

export function planMealReminders(
  sources: readonly MealReminderSource[],
  now: Date,
  todayKey: string,
): PlannedMealReminder[] {
  const out: PlannedMealReminder[] = [];
  for (const src of sources) {
    for (let offset = 0; offset < MEAL_REMINDER_DAYS_AHEAD; offset += 1) {
      const dateKey = addDays(todayKey, offset);
      if (!isScheduledOn(src.recurrence, noonOfDateKey(dateKey))) continue;
      if (offset === 0 && src.closedToday) continue;
      for (const slot of src.config.slots) {
        if (!slot.remind) continue;
        if (offset === 0 && src.notedToday.has(slot.key)) continue;
        const meal = mealTimeOn(dateKey, slot.time);
        const fireAt = new Date(meal.getTime() + src.config.remindAfter * 60_000);
        if (fireAt.getTime() <= now.getTime()) continue;
        out.push({ taskId: src.taskId, slot: slot.key, dateKey, fireAt });
      }
    }
  }
  return out.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime());
}
