import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { create } from 'zustand';

import { useCharacter } from '@/lib/api/character';

/**
 * Conectividades — the person's local switches, per character, on this
 * device (AsyncStorage, same design as lib/unlock/store.ts).
 *
 * A source is CONNECTED when two things hold: the LGPD consent of its scope
 * is on file (lib/api/connectConsent.ts, the server receipt) AND it is
 * switched on here. The OS permission is never cached: it is asked of the
 * provider live, every time the screen reads (lib/connect/hooks.ts), so a
 * permission pulled in Settings shows up at once.
 *
 * Why local and not in profile.modules: the data is read on THIS phone, so
 * "connected" is a fact about this phone. A second phone of the same person
 * starts disconnected, which is right — it has granted nothing yet.
 *
 * Only preferences live here — never a number read from a source (no
 * minutes, no sleep, no steps). `apps` holds the Android package names the
 * person picked for the screen-time card; it stays on the device.
 */

export interface ConnectPrefs {
  /** Health (Health Connect / Apple Saúde) switched on here. */
  health: boolean;
  /** Screen time switched on here. */
  screenTime: boolean;
  /** Android package names shown on the screen-time card, in pick order. */
  apps: string[];
  /** The app list was set at least once (the first-connection suggestion or
   *  the person's own pick), so an empty `apps` is a choice, not a blank. */
  appsChosen: boolean;
}

export const DEFAULT_CONNECT_PREFS: ConnectPrefs = {
  health: false,
  screenTime: false,
  apps: [],
  appsChosen: false,
};

interface ConnectStoreState {
  /** Whose prefs are loaded (character id); null before the first hydrate. */
  owner: string | null;
  status: 'unknown' | 'ready';
  prefs: ConnectPrefs;
  hydrate: (owner: string) => Promise<void>;
  /** Merge and persist. Applies in memory at once (reads stop or start on
   *  the same render), then writes to disk best effort. */
  update: (patch: Partial<ConnectPrefs>) => Promise<void>;
}

const KEY_PREFIX = 'perceva.connect.v1.';
const storageKey = (owner: string) => `${KEY_PREFIX}${owner}`;

/** Accepts only the known shape; anything else falls back field by field. */
function sanitize(raw: unknown): ConnectPrefs {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const apps = Array.isArray(o.apps)
    ? o.apps.filter((p): p is string => typeof p === 'string' && p.length > 0)
    : [];
  return {
    health: o.health === true,
    screenTime: o.screenTime === true,
    apps: [...new Set(apps)],
    appsChosen: o.appsChosen === true,
  };
}

export const useConnectStore = create<ConnectStoreState>((set, get) => ({
  owner: null,
  status: 'unknown',
  prefs: DEFAULT_CONNECT_PREFS,

  hydrate: async (owner) => {
    const cur = get();
    if (cur.owner === owner && cur.status === 'ready') return;
    // Another account's switches must never show while this one loads.
    if (cur.owner !== owner) set({ owner, status: 'unknown', prefs: DEFAULT_CONNECT_PREFS });
    let prefs = DEFAULT_CONNECT_PREFS;
    try {
      const raw = await AsyncStorage.getItem(storageKey(owner));
      if (raw) prefs = sanitize(JSON.parse(raw));
    } catch {
      // unreadable = start disconnected; the person connects again
    }
    // A newer hydrate (account switch) won the race: drop this result.
    if (get().owner !== owner) return;
    set({ status: 'ready', prefs });
  },

  update: async (patch) => {
    const { owner, prefs, status } = get();
    // Before the stored prefs load, a write would land the defaults over them.
    if (!owner || status !== 'ready') return;
    const next = sanitize({ ...prefs, ...patch });
    set({ prefs: next });
    try {
      await AsyncStorage.setItem(storageKey(owner), JSON.stringify(next));
    } catch {
      // best effort — memory already holds the change for this session
    }
  },
}));

/**
 * The prefs of whoever is signed in, hydrated on first use. `ready` is false
 * until this person's prefs are loaded: callers treat that as "not
 * connected" (fail closed — nothing is read before the switch is known).
 */
export function useConnectPrefs(): {
  ready: boolean;
  prefs: ConnectPrefs;
  update: (patch: Partial<ConnectPrefs>) => Promise<void>;
} {
  const ownerId = useCharacter().data?.character.id;
  const owner = useConnectStore((s) => s.owner);
  const status = useConnectStore((s) => s.status);
  const prefs = useConnectStore((s) => s.prefs);
  const update = useConnectStore((s) => s.update);
  const hydrate = useConnectStore((s) => s.hydrate);

  useEffect(() => {
    if (ownerId) void hydrate(ownerId);
  }, [ownerId, hydrate]);

  const ready = ownerId != null && owner === ownerId && status === 'ready';
  return { ready, prefs: ready ? prefs : DEFAULT_CONNECT_PREFS, update };
}
