import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo } from 'react';
import { create } from 'zustand';

import { parseClock } from '@/lib/api/aboutMe';
import { useCharacter } from '@/lib/api/character';
import { addDays, todayKey } from '@/lib/connect/dates';

import {
  DISH_NAME_MAX,
  DISHES_MAX,
  type DayEntries,
  type Dish,
  fillDay,
  isMealCount,
  MEAL_NAME_MAX,
  MEAL_RATINGS,
  MEAL_REMIND_AFTER_DEFAULT,
  MEAL_REMIND_AFTER_OPTIONS,
  MEAL_SLOT_KEYS,
  MEAL_DEFAULT_TIME,
  type MealConfig,
  type MealEntry,
  type MealRating,
  type MealSlot,
  type MealSlotKey,
  type MealStatus,
  sanitizeMacros,
} from './rules';

/**
 * Comer bem — what this phone keeps, per character (AsyncStorage, the same
 * design as lib/autofill/store.ts). Nothing here ever reaches the server.
 *
 *   configs    which practice is "Refeições" and its meals, reminders and
 *              macro goal. A fact about this phone: a second phone (or a
 *              reinstall) shows the practice as a plain one.
 *   diary      `taskId|YYYY-MM-DD` → the notes of that day, per meal.
 *   dishes     "pratos de sempre", with their macros.
 *   dismissed  the days the person answered "Agora não" to "marcar por cima".
 *
 * The identifier other features use (the Missões "Comer bem" mission):
 * `useMealPractices().taskIds`. A complete day is one ordinary
 * `task_completion` of that task.
 */

export interface MealsState {
  configs: Record<string, MealConfig>;
  diary: Record<string, DayEntries>;
  dishes: Dish[];
  dismissed: Record<string, string>;
}

const EMPTY: MealsState = { configs: {}, diary: {}, dishes: [], dismissed: {} };

/** The diary keeps this many days; older notes are dropped. */
const DIARY_KEEP_DAYS = 120;
/** A dismissed day leaves the window long before this. */
const DISMISS_KEEP_DAYS = 14;

// Read OUTSIDE this file too: the Missões "Comer bem" mission reads this key
// and the `configs` map (taskId → config) on its own
// (app/lib/quests/practiceKinds.ts). Renaming either breaks it silently:
// change both together.
const KEY_PREFIX = 'perceva.meals.v1.';
const storageKey = (owner: string) => `${KEY_PREFIX}${owner}`;

export function dayKeyOf(taskId: string, dateKey: string): string {
  return `${taskId}|${dateKey}`;
}

function dateOfDayKey(k: string): string {
  return k.slice(k.lastIndexOf('|') + 1);
}

const isStatus = (v: unknown): v is MealStatus =>
  v === 'skipped' || (MEAL_RATINGS as readonly unknown[]).includes(v);
const isSlotKey = (v: unknown): v is MealSlotKey =>
  (MEAL_SLOT_KEYS as readonly unknown[]).includes(v);

function sanitizeSlot(raw: unknown): MealSlot | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (!isSlotKey(o.key)) return null;
  const name =
    typeof o.name === 'string' && o.name.trim() !== ''
      ? o.name.trim().slice(0, MEAL_NAME_MAX)
      : null;
  const time =
    typeof o.time === 'string' && parseClock(o.time) ? o.time.slice(0, 5) : MEAL_DEFAULT_TIME[o.key];
  return { key: o.key, name, time, remind: o.remind !== false };
}

export function sanitizeConfig(raw: unknown): MealConfig | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (!Array.isArray(o.slots)) return null;
  const seen = new Set<MealSlotKey>();
  const slots: MealSlot[] = [];
  for (const r of o.slots) {
    const s = sanitizeSlot(r);
    if (s && !seen.has(s.key)) {
      seen.add(s.key);
      slots.push(s);
    }
  }
  if (!isMealCount(slots.length)) return null;
  const after = Number(o.remindAfter);
  const since = typeof o.since === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.since) ? o.since : todayKey();
  return {
    // Always in the order of the day.
    slots: MEAL_SLOT_KEYS.flatMap((k) => slots.filter((s) => s.key === k)),
    remindAfter: (MEAL_REMIND_AFTER_OPTIONS as readonly number[]).includes(after)
      ? after
      : MEAL_REMIND_AFTER_DEFAULT,
    numbers: o.numbers === true,
    goal: sanitizeMacros(o.goal),
    since,
  };
}

function sanitizeEntry(raw: unknown): MealEntry | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (!isStatus(o.status)) return null;
  return {
    status: o.status,
    dishId: typeof o.dishId === 'string' ? o.dishId : null,
    macros: o.status === 'skipped' ? null : sanitizeMacros(o.macros),
    at: typeof o.at === 'number' ? o.at : 0,
    filled: o.filled === true,
  };
}

function sanitizeDish(raw: unknown): Dish | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (typeof o.id !== 'string' || typeof o.name !== 'string') return null;
  const name = o.name.trim().slice(0, DISH_NAME_MAX);
  if (!name) return null;
  return { id: o.id, name, macros: sanitizeMacros(o.macros) };
}

function sanitize(raw: unknown): MealsState {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const configs: Record<string, MealConfig> = {};
  if (o.configs && typeof o.configs === 'object') {
    for (const [id, c] of Object.entries(o.configs as Record<string, unknown>)) {
      const cfg = sanitizeConfig(c);
      if (cfg) configs[id] = cfg;
    }
  }
  const today = todayKey();
  const oldestNote = addDays(today, -DIARY_KEEP_DAYS);
  const diary: Record<string, DayEntries> = {};
  if (o.diary && typeof o.diary === 'object') {
    for (const [k, day] of Object.entries(o.diary as Record<string, unknown>)) {
      if (dateOfDayKey(k) < oldestNote || !day || typeof day !== 'object') continue;
      const entries: DayEntries = {};
      for (const [slot, e] of Object.entries(day as Record<string, unknown>)) {
        const entry = sanitizeEntry(e);
        if (isSlotKey(slot) && entry) entries[slot] = entry;
      }
      if (Object.keys(entries).length > 0) diary[k] = entries;
    }
  }
  const dishes = (Array.isArray(o.dishes) ? o.dishes : [])
    .map(sanitizeDish)
    .filter((d): d is Dish => d != null)
    .slice(0, DISHES_MAX);
  const oldestDismiss = addDays(today, -DISMISS_KEEP_DAYS);
  const dismissed: Record<string, string> = {};
  if (o.dismissed && typeof o.dismissed === 'object') {
    for (const [k, d] of Object.entries(o.dismissed as Record<string, unknown>)) {
      if (typeof d === 'string' && d >= oldestDismiss) dismissed[k] = d;
    }
  }
  return { configs, diary, dishes, dismissed };
}

interface Store {
  owner: string | null;
  status: 'unknown' | 'ready';
  state: MealsState;
  hydrate: (owner: string) => Promise<void>;
  update: (fn: (s: MealsState) => MealsState) => Promise<void>;
}

export const useMealsStore = create<Store>((set, get) => ({
  owner: null,
  status: 'unknown',
  state: EMPTY,

  hydrate: async (owner) => {
    const cur = get();
    if (cur.owner === owner && cur.status === 'ready') return;
    // Another account's meals must never show while this one loads.
    if (cur.owner !== owner) set({ owner, status: 'unknown', state: EMPTY });
    let state = EMPTY;
    try {
      const raw = await AsyncStorage.getItem(storageKey(owner));
      if (raw) state = sanitize(JSON.parse(raw));
    } catch {
      // unreadable = nothing set up; the person sets it up again
    }
    if (get().owner !== owner) return;
    set({ status: 'ready', state });
  },

  update: async (fn) => {
    const { owner, status, state } = get();
    // Before the stored state loads, a write would land the empty one over it.
    if (!owner || status !== 'ready') return;
    const next = sanitize(fn(state));
    set({ state: next });
    try {
      await AsyncStorage.setItem(storageKey(owner), JSON.stringify(next));
    } catch {
      // best effort — memory holds it for this session
    }
  },
}));

export type MealsUpdate = (fn: (s: MealsState) => MealsState) => Promise<void>;

/** The state of whoever is signed in, hydrated on first use. `ready` is
 *  false until this person's state is loaded: "not known yet" is never
 *  read as "no meals". */
export function useMeals(): { ready: boolean; state: MealsState; update: MealsUpdate } {
  const ownerId = useCharacter().data?.character.id;
  const owner = useMealsStore((s) => s.owner);
  const status = useMealsStore((s) => s.status);
  const state = useMealsStore((s) => s.state);
  const update = useMealsStore((s) => s.update);
  const hydrate = useMealsStore((s) => s.hydrate);

  useEffect(() => {
    if (ownerId) void hydrate(ownerId);
  }, [ownerId, hydrate]);

  const ready = ownerId != null && owner === ownerId && status === 'ready';
  return { ready, state: ready ? state : EMPTY, update };
}

export function isMealTask(state: MealsState, taskId: string): boolean {
  return state.configs[taskId] != null;
}

/** The practices that are "Refeições" on this phone. While `ready` is
 *  false nothing is known yet — never read that as "none". */
export function useMealPractices(): { ready: boolean; taskIds: string[] } {
  const { ready, state } = useMeals();
  const sig = Object.keys(state.configs).sort().join(',');
  const taskIds = useMemo(() => (sig ? sig.split(',') : []), [sig]);
  return { ready, taskIds };
}

// ─── Writes ───────────────────────────────────────────────────────────────

export function setMealConfig(
  update: MealsUpdate,
  taskId: string,
  config: MealConfig | null,
): Promise<void> {
  return update((s) => {
    const configs = { ...s.configs };
    if (config) configs[taskId] = config;
    else delete configs[taskId];
    return { ...s, configs };
  });
}

export function noteMeal(
  update: MealsUpdate,
  taskId: string,
  dateKey: string,
  slot: MealSlotKey,
  entry: MealEntry,
): Promise<void> {
  const k = dayKeyOf(taskId, dateKey);
  return update((s) => ({
    ...s,
    diary: { ...s.diary, [k]: { ...(s.diary[k] ?? {}), [slot]: entry } },
  }));
}

export function fillMealDay(
  update: MealsUpdate,
  taskId: string,
  dateKey: string,
  rating: MealRating,
): Promise<void> {
  const k = dayKeyOf(taskId, dateKey);
  return update((s) => {
    const config = s.configs[taskId];
    if (!config) return s;
    return { ...s, diary: { ...s.diary, [k]: fillDay(config, s.diary[k], rating, Date.now()) } };
  });
}

export function dismissMealDay(update: MealsUpdate, taskId: string, dateKey: string): Promise<void> {
  return update((s) => ({
    ...s,
    dismissed: { ...s.dismissed, [dayKeyOf(taskId, dateKey)]: dateKey },
  }));
}

export function newDishId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function saveDish(update: MealsUpdate, dish: Dish): Promise<void> {
  return update((s) => {
    const rest = s.dishes.filter((d) => d.id !== dish.id);
    return { ...s, dishes: [dish, ...rest] };
  });
}

export function removeDish(update: MealsUpdate, dishId: string): Promise<void> {
  return update((s) => ({ ...s, dishes: s.dishes.filter((d) => d.id !== dishId) }));
}
