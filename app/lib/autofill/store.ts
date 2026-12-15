import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { create } from 'zustand';

import { useCharacter } from '@/lib/api/character';
import { addDays, todayKey } from '@/lib/connect/dates';

import {
  AUTO_METRICS,
  type AutoFillItem,
  type AutoMetric,
  type AutoRule,
  isValidTarget,
} from './rules';

/**
 * Prática automática — what this phone keeps, per character (AsyncStorage,
 * same design as lib/connect/store.ts).
 *
 *   rules      which practice is bound to which source, and its goal. On the
 *              phone, like the Conectividades switches: the data is read
 *              HERE, so the binding is a fact about this phone. A second
 *              phone (or a reinstall) shows the practice as a plain one.
 *   marked     the (practice, day) this phone already completed, so a day is
 *              never completed twice — and never again after the person
 *              undid it.
 *   lastBatch  what the last run completed, for the card on Hoje.
 *   consented  the person accepted, on this phone, that the app marks
 *              practices with the Conectividades data. Local while the
 *              feature is only in the Perceva Dev: the server consent scope
 *              is a pending decision (docs in the PR).
 *
 * Never a value read from a source: no hours, steps or minutes are stored.
 */

export interface AutoFillState {
  rules: Record<string, AutoRule>;
  /** `taskId|YYYY-MM-DD` → the day (for pruning). */
  marked: Record<string, string>;
  lastBatch: { at: number; items: AutoFillItem[] } | null;
  consented: boolean;
}

const EMPTY: AutoFillState = { rules: {}, marked: {}, lastBatch: null, consented: false };

/** Marks older than this are forgotten: the window never reaches them. */
const MARK_KEEP_DAYS = 40;

const KEY_PREFIX = 'perceva.autofill.v1.';
const storageKey = (owner: string) => `${KEY_PREFIX}${owner}`;

function sanitizeRule(raw: unknown): AutoRule | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const metric = o.metric as AutoMetric;
  if (!AUTO_METRICS.includes(metric)) return null;
  const target = Number(o.target);
  if (!isValidTarget(metric, target)) return null;
  const apps = Array.isArray(o.apps)
    ? o.apps.filter((p): p is string => typeof p === 'string' && p.length > 0)
    : [];
  return { metric, target, apps: metric === 'screen' ? [...new Set(apps)] : [] };
}

function sanitize(raw: unknown): AutoFillState {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rules: Record<string, AutoRule> = {};
  if (o.rules && typeof o.rules === 'object') {
    for (const [id, r] of Object.entries(o.rules as Record<string, unknown>)) {
      const rule = sanitizeRule(r);
      if (rule) rules[id] = rule;
    }
  }
  const oldest = addDays(todayKey(), -MARK_KEEP_DAYS);
  const marked: Record<string, string> = {};
  if (o.marked && typeof o.marked === 'object') {
    for (const [k, d] of Object.entries(o.marked as Record<string, unknown>)) {
      if (typeof d === 'string' && d >= oldest) marked[k] = d;
    }
  }
  const lb = o.lastBatch as AutoFillState['lastBatch'];
  const lastBatch =
    lb && typeof lb.at === 'number' && Array.isArray(lb.items)
      ? {
          at: lb.at,
          items: lb.items.filter(
            (i) =>
              i &&
              typeof i.taskId === 'string' &&
              typeof i.dateKey === 'string' &&
              typeof i.title === 'string',
          ),
        }
      : null;
  return { rules, marked, lastBatch, consented: o.consented === true };
}

interface Store {
  owner: string | null;
  status: 'unknown' | 'ready';
  state: AutoFillState;
  hydrate: (owner: string) => Promise<void>;
  update: (fn: (s: AutoFillState) => AutoFillState) => Promise<void>;
}

export const useAutoFillStore = create<Store>((set, get) => ({
  owner: null,
  status: 'unknown',
  state: EMPTY,

  hydrate: async (owner) => {
    const cur = get();
    if (cur.owner === owner && cur.status === 'ready') return;
    // Another account's bindings must never show while this one loads.
    if (cur.owner !== owner) set({ owner, status: 'unknown', state: EMPTY });
    let state = EMPTY;
    try {
      const raw = await AsyncStorage.getItem(storageKey(owner));
      if (raw) state = sanitize(JSON.parse(raw));
    } catch {
      // unreadable = nothing bound; the person binds again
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

/** The state of whoever is signed in, hydrated on first use. `ready` is
 *  false until this person's state is loaded (fail closed: nothing runs). */
export function useAutoFill(): {
  ready: boolean;
  state: AutoFillState;
  update: (fn: (s: AutoFillState) => AutoFillState) => Promise<void>;
} {
  const ownerId = useCharacter().data?.character.id;
  const owner = useAutoFillStore((s) => s.owner);
  const status = useAutoFillStore((s) => s.status);
  const state = useAutoFillStore((s) => s.state);
  const update = useAutoFillStore((s) => s.update);
  const hydrate = useAutoFillStore((s) => s.hydrate);

  useEffect(() => {
    if (ownerId) void hydrate(ownerId);
  }, [ownerId, hydrate]);

  const ready = ownerId != null && owner === ownerId && status === 'ready';
  return { ready, state: ready ? state : EMPTY, update };
}

/** Bind (or unbind, with null) a practice to a source. */
export function setRule(
  update: (fn: (s: AutoFillState) => AutoFillState) => Promise<void>,
  taskId: string,
  rule: AutoRule | null,
): Promise<void> {
  return update((s) => {
    const rules = { ...s.rules };
    if (rule) rules[taskId] = rule;
    else delete rules[taskId];
    return { ...s, rules };
  });
}
