import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import { useSettingsStore } from '@/lib/settings';
import { supabase } from '@/lib/supabase';
import { STARTER_PACK_IDS } from '@/lib/tour/starterPack';
import { DIMENSION_ORDER, SUBS_BY_DIM } from '@/theme/dimensions';

import { CATALOG } from './core/catalog';
import { localDateKey } from './core/dates';
import { emptyDraft, freshenVote, isExpired, normalizeDraft, reviveDraft } from './core/draft';
import type { AreaId, OnbDraft, ScreenId } from './core/types';
import { AREA_ORDER, SUBS_BY_AREA } from './core/types';
import { ONB_DRAFT_KEY, ONB_EVENTS_KEY, useOnbDevice } from './device';
import { ONB_DRAFT_MAX_AGE_DAYS } from './flags';

/**
 * The draft: every answer of the new onboarding, kept on the phone until an
 * account exists (and deleted once the server has it). Device-level on
 * purpose. `patch` is the only write path: it applies the change, runs the
 * reset rules (`normalizeDraft`), stamps `updatedAt` and persists the whole
 * draft.
 *
 * No password, token or typed code is ever stored here.
 */

interface OnbDraftState {
  status: 'unknown' | 'ready';
  draft: OnbDraft | null;
  /**
   * Reads the stored draft and deletes what must not survive: another
   * version, a draft older than ONB_DRAFT_MAX_AGE_DAYS that was not deferred,
   * a leftover of a save the device record already knows. Idempotent; never
   * rejects.
   */
  load: () => Promise<void>;
  /** Creates the draft when there is none (with the site's ratings, if any). Does nothing when one exists. */
  start: (fromSiteRatings?: Record<AreaId, number>) => Promise<void>;
  /** The only write path. Does nothing when there is no draft. */
  patch: (fn: (d: OnbDraft) => OnbDraft) => Promise<void>;
  setScreen: (screen: ScreenId) => Promise<void>;
  setPendingEmail: (email: string | null) => Promise<void>;
  /** Deletes the draft. */
  reset: () => Promise<void>;
}

let loading: Promise<void> | null = null;
let writes: Promise<void> = Promise.resolve();

/**
 * An expired draft is deleted on a device that never had an account: the
 * queued funnel events and the reminder the flow may have armed go with it,
 * so nobody keeps getting a daily notice about practices that exist nowhere.
 */
async function clearLeftovers(expired: OnbDraft): Promise<void> {
  try {
    await AsyncStorage.removeItem(ONB_EVENTS_KEY);
  } catch {
    // best effort
  }
  if (expired.notify?.granted !== true) return;
  try {
    // `setMany` persists the store as it stands: the stored settings must be in memory first.
    await useSettingsStore.getState().load();
    const settings = useSettingsStore.getState();
    if (settings.settings.notificationsEnabled) await settings.setMany({ notificationsEnabled: false });
  } catch {
    // best effort
  }
}

export const useOnbDraft = create<OnbDraftState>((set, get) => {
  /** One write at a time, each with the newest draft (or its removal). */
  const persist = (): Promise<void> => {
    writes = writes.then(async () => {
      const draft = get().draft;
      try {
        if (draft) await AsyncStorage.setItem(ONB_DRAFT_KEY, JSON.stringify(draft));
        else await AsyncStorage.removeItem(ONB_DRAFT_KEY);
      } catch {
        // best effort: memory already has it, the next write stores everything again
      }
    });
    return writes;
  };

  const read = async (): Promise<OnbDraft | null> => {
    const raw = await AsyncStorage.getItem(ONB_DRAFT_KEY);
    if (!raw) return null;
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
    const stored = reviveDraft(parsed);
    if (!stored) {
      await AsyncStorage.removeItem(ONB_DRAFT_KEY);
      return null;
    }

    await useOnbDevice.getState().load();
    const device = useOnbDevice.getState().device;

    // A backup restored months later must not be saved as "today's answers".
    // A deferred draft is never expired in silence: the gate shows the save step again.
    // The same holds once its silent retry was answered "this account already has
    // data": `deferred` is cleared then, but the device record still says the save
    // was deferred for this account, and the keep-or-update choice is what ends it.
    const awaitingChoice =
      stored.save.existing &&
      stored.account.uid !== null &&
      device?.saved?.outcome === 'deferred' &&
      device.saved.uid === stored.account.uid;
    if (isExpired(stored, Date.now(), ONB_DRAFT_MAX_AGE_DAYS) && !stored.save.deferred && !awaitingChoice) {
      await AsyncStorage.removeItem(ONB_DRAFT_KEY);
      if (device && !device.hadSession) await clearLeftovers(stored);
      return null;
    }

    // Killed between writing the device record and deleting the draft: the save
    // already happened for this account, so the leftover goes.
    const saved = device?.saved ?? null;
    if (saved && saved.outcome !== 'deferred' && stored.account.uid !== null && saved.uid === stored.account.uid) {
      await AsyncStorage.removeItem(ONB_DRAFT_KEY);
      return null;
    }

    // Unbound and signed out, a first vote too old to be paid is cleared so the
    // person marks a practice again. With a session, or once the draft has its
    // account, it is left for the save step, which must know the vote was
    // dropped to say so on the closing screen. A bound draft is never asked
    // about the session: on a launch without network and with an expired token
    // the answer would be "none" although the person is signed in.
    if (stored.account.uid === null) {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        const fresh = freshenVote(stored, localDateKey(new Date()), false).draft;
        if (fresh !== stored) {
          await AsyncStorage.setItem(ONB_DRAFT_KEY, JSON.stringify(fresh));
          return fresh;
        }
      }
    }
    return stored;
  };

  return {
    status: 'unknown',
    draft: null,

    load: () => {
      if (loading) return loading;
      loading = (async () => {
        let draft: OnbDraft | null = null;
        try {
          draft = await read();
        } catch {
          draft = null;
        }
        set({ status: 'ready', draft });
      })();
      return loading;
    },

    start: async (fromSiteRatings) => {
      if (get().status !== 'ready') await get().load();
      if (get().draft) return;
      const blank = emptyDraft(new Date().toISOString());
      const draft = fromSiteRatings
        ? normalizeDraft({ ...blank, ratings: { ...fromSiteRatings }, fromSite: true })
        : blank;
      set({ draft });
      await persist();
    },

    patch: async (fn) => {
      const prev = get().draft;
      if (!prev) return;
      const next = normalizeDraft(fn(prev), prev);
      set({ draft: { ...next, updatedAt: new Date().toISOString() } });
      await persist();
    },

    setScreen: (screen) => get().patch((d) => ({ ...d, screen })),

    setPendingEmail: (email) =>
      get().patch((d) => ({ ...d, account: { ...d.account, pendingEmail: email } })),

    reset: async () => {
      set({ draft: null });
      await persist();
    },
  };
});

/**
 * Account deletion: the draft bound to that account (a save the person
 * deferred, or one that never got an answer) goes with it, so its answers,
 * sentences and e-mail address do not outlive the account on the phone.
 * A draft of another account, or of nobody, is left alone. Never throws.
 */
export async function forgetDraftOfAccount(userId: string): Promise<void> {
  try {
    await useOnbDraft.getState().load();
    if (useOnbDraft.getState().draft?.account.uid === userId) await useOnbDraft.getState().reset();
  } catch {
    // best effort: the account is deleted either way
  }
}

if (__DEV__) {
  // The bundled tables must mirror the app's own. A mismatch is a bug in the bundle, not in the person's data.
  const sameAreas = AREA_ORDER.join() === DIMENSION_ORDER.join();
  const sameSubs = AREA_ORDER.every((a) => SUBS_BY_AREA[a].join() === (SUBS_BY_DIM[a] ?? []).join());
  const strangers = CATALOG.filter((p) => !STARTER_PACK_IDS.includes(p.id)).map((p) => p.id);
  if (!sameAreas) console.warn('[onboarding] AREA_ORDER differs from DIMENSION_ORDER');
  if (!sameSubs) console.warn('[onboarding] SUBS_BY_AREA differs from SUBS_BY_DIM');
  if (strangers.length > 0) console.warn('[onboarding] CATALOG ids missing from STARTER_PACK:', strangers.join(', '));
}
