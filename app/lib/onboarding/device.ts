import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import { supabase } from '@/lib/supabase';

import type { OnbDevice } from './core/types';
import { ONBOARDING_V2_SHARE } from './flags';

/**
 * The device record of the new onboarding: which flow this install belongs
 * to, whether an account was ever seen here, what was already counted and
 * what was saved. Device-level (there is no account yet) and never deleted
 * by the app, so sign-out and account deletion always land on the login
 * screen instead of the first-run flow.
 *
 * Every setter writes memory first, then storage, and never throws.
 */

/** The three device-level keys of the onboarding. */
export const ONB_DEVICE_KEY = 'perceva.onboarding.v1.device';
export const ONB_DRAFT_KEY = 'perceva.onboarding.v1.draft';
export const ONB_EVENTS_KEY = 'perceva.onboarding.v1.events';

type Saved = NonNullable<OnbDevice['saved']>;

interface OnbDeviceState {
  status: 'unknown' | 'ready';
  device: OnbDevice | null;
  /** Reads the record, creating it on the first run of this bundle. Idempotent; never rejects. */
  load: () => Promise<void>;
  /** Draws the flow of this install, once. A device that ever had a session is never assigned. */
  assignVariant: () => Promise<void>;
  markHadSession: () => Promise<void>;
  /** Remembers an account the gate let through to the normal app: it is never adopted into the flow later. */
  markPassed: (uid: string) => Promise<void>;
  /** Remembers a funnel dedupe key. */
  markSeen: (key: string) => Promise<void>;
  setReferrer: (referrer: OnbDevice['referrer']) => Promise<void>;
  /** `at` is stamped here. */
  setSaved: (saved: Omit<Saved, 'at'>) => Promise<void>;
  setPost: (post: OnbDevice['post']) => Promise<void>;
  /** The flow ended: clears `post`, stamps `finishedAt`. */
  finish: () => Promise<void>;
  markTourStamped: () => Promise<void>;
}

/**
 * Per-account keys the app writes for any account that got past the login
 * screen. They survive sign-out and account deletion, so finding one means
 * this device already had an account before the record existed.
 */
const ACCOUNT_KEY_PREFIXES = ['rpgtasks.unlock.v1.', 'rpgtasks.analytics.v1.once.', 'perceva.connect.v1.'];
const TOUR_KEY_PREFIX = 'rpgtasks.tour.v1.';
/** The tour store's keys for "no account loaded": they do not prove an account. */
const TOUR_ANONYMOUS_KEYS = ['rpgtasks.tour.v1.anonymous', 'rpgtasks.tour.v1.after.anonymous'];

function provesAccount(key: string): boolean {
  if (ACCOUNT_KEY_PREFIXES.some((p) => key.startsWith(p))) return true;
  return key.startsWith(TOUR_KEY_PREFIX) && !TOUR_ANONYMOUS_KEYS.includes(key);
}

function blank(hadSession: boolean): OnbDevice {
  return {
    v: 1,
    variant: null,
    assignedAt: null,
    hadSession,
    passed: [],
    seen: [],
    referrer: null,
    saved: null,
    post: null,
    finishedAt: null,
  };
}

function isRecord(value: unknown): value is OnbDevice {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<OnbDevice>;
  return v.v === 1 && typeof v.hadSession === 'boolean' && Array.isArray(v.seen);
}

/**
 * False when the record could not be read from storage: the app then runs on
 * a record held in memory only (returning device, no flow) and writes nothing,
 * so a storage failure can never mark a real first install as "returning".
 */
let durable = true;
let loading: Promise<void> | null = null;
let writes: Promise<void> = Promise.resolve();

export const useOnbDevice = create<OnbDeviceState>((set, get) => {
  /** One write at a time, each with the newest record. */
  const persist = (): Promise<void> => {
    writes = writes.then(async () => {
      const device = get().device;
      if (!durable || !device) return;
      try {
        await AsyncStorage.setItem(ONB_DEVICE_KEY, JSON.stringify(device));
      } catch {
        // best effort: memory already has it, the next setter writes everything again
      }
    });
    return writes;
  };

  const update = async (fn: (d: OnbDevice) => OnbDevice): Promise<void> => {
    // A setter called before the record was read waits for it; otherwise
    // memory is written at once, before anything is awaited.
    if (!get().device) await get().load();
    const device = get().device;
    if (!device) return;
    const next = fn(device);
    if (next === device) return;
    set({ device: next });
    await persist();
  };

  return {
    status: 'unknown',
    device: null,

    load: () => {
      if (loading) return loading;
      loading = (async () => {
        try {
          const raw = await AsyncStorage.getItem(ONB_DEVICE_KEY);
          if (raw) {
            let parsed: unknown = null;
            try {
              parsed = JSON.parse(raw);
            } catch {
              parsed = null;
            }
            if (isRecord(parsed)) {
              set({ status: 'ready', device: { ...blank(false), ...parsed } });
              return;
            }
          }
          // First run of this bundle on this device (or an unreadable record):
          // tell a first install from a device that already had an account.
          const keys = await AsyncStorage.getAllKeys();
          const { data } = await supabase.auth.getSession();
          const hadSession = !!data.session || keys.some(provesAccount);
          set({ status: 'ready', device: blank(hadSession) });
          await persist();
        } catch {
          durable = false;
          set({ status: 'ready', device: blank(true) });
        }
      })();
      return loading;
    },

    assignVariant: () =>
      update((d) =>
        d.variant !== null || d.hadSession
          ? d
          : {
              ...d,
              variant: Math.random() < ONBOARDING_V2_SHARE ? 'new' : 'old',
              assignedAt: new Date().toISOString(),
            },
      ),

    markHadSession: () => update((d) => (d.hadSession ? d : { ...d, hadSession: true })),

    markPassed: (uid) => update((d) => (d.passed.includes(uid) ? d : { ...d, passed: [...d.passed, uid] })),

    markSeen: (key) => update((d) => (d.seen.includes(key) ? d : { ...d, seen: [...d.seen, key] })),

    setReferrer: (referrer) => update((d) => ({ ...d, referrer })),

    setSaved: (saved) => update((d) => ({ ...d, saved: { ...saved, at: new Date().toISOString() } })),

    setPost: (post) => update((d) => ({ ...d, post })),

    finish: () => update((d) => ({ ...d, post: null, finishedAt: new Date().toISOString() })),

    markTourStamped: () =>
      update((d) => (d.saved && !d.saved.tourStamped ? { ...d, saved: { ...d.saved, tourStamped: true } } : d)),
  };
});
