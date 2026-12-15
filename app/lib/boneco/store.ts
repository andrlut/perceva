import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { create } from 'zustand';

import { useAuthUserId } from '@/lib/auth';

import { bonecoLiberado } from './flags';
import { PROTOCOLO, type BonecoGuardado, type BonecoLook, type DaPagina } from './protocolo';

/**
 * The saved boneco, per account, on this device (AsyncStorage), until a
 * server table exists. Same design as lib/connect/store.ts, keyed by the
 * auth user id like ScreenTip, so a second account on the same phone never
 * inherits someone else's avatar.
 *
 * Holds exactly what the page handed over on its last Salvar
 * (BonecoGuardado): the look (opaque to the app — only the page reads it),
 * the ids of the Premium pieces worn, the face photo (a small PNG data URI)
 * and when. "Not hydrated yet" reads as "no avatar", so the Perfil tab shows
 * the Emblema until this account's record is known — never a stale one.
 */

type Grava = Extract<DaPagina, { t: 'grava' }>;

interface BonecoStoreState {
  /** Whose record is loaded (auth user id); null before the first hydrate. */
  owner: string | null;
  status: 'unknown' | 'ready';
  guardado: BonecoGuardado | null;
  hydrate: (owner: string) => Promise<void>;
  /** Signed out: forget the record in memory (the disk copy stays). */
  reset: () => void;
  /**
   * Keep a Salvar from the editor. A null photo (the capture failed) keeps
   * the previous one. Returns whether this was the account's first avatar,
   * or null when nothing was kept (no account loaded yet).
   */
  salva: (grava: Grava) => Promise<{ first: boolean } | null>;
}

const KEY_PREFIX = 'rpgtasks.boneco.v1.';
const storageKey = (owner: string) => `${KEY_PREFIX}${owner}`;

const PHOTO_PREFIX = 'data:image/png;base64,';
/** Same ceiling the protocol applies to a fresh photo (leMensagem). */
const PHOTO_MAX = 600_000;
const PREMIUM_MAX = 64;

/** Accepts only the known shape; anything else is "no avatar". */
function sanitize(raw: unknown): BonecoGuardado | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const look = o.look as BonecoLook | undefined;
  if (!look || typeof look !== 'object' || Array.isArray(look) || typeof look.v !== 'number') {
    return null;
  }
  const premium = Array.isArray(o.premium)
    ? o.premium.filter((p): p is string => typeof p === 'string').slice(0, PREMIUM_MAX)
    : [];
  const foto =
    typeof o.foto === 'string' && o.foto.startsWith(PHOTO_PREFIX) && o.foto.length < PHOTO_MAX
      ? o.foto
      : null;
  return {
    protocolo: typeof o.protocolo === 'number' ? o.protocolo : PROTOCOLO,
    look,
    premium,
    foto,
    em: typeof o.em === 'string' ? o.em : new Date(0).toISOString(),
  };
}

/** One read per account at a time: every surface calls hydrate on mount. */
let inflight: { owner: string; done: Promise<void> } | null = null;

export const useBonecoStore = create<BonecoStoreState>((set, get) => ({
  owner: null,
  status: 'unknown',
  guardado: null,

  hydrate: (owner) => {
    const cur = get();
    if (cur.owner === owner && cur.status === 'ready') return Promise.resolve();
    if (inflight?.owner === owner) return inflight.done;
    // Another account's avatar must never show while this one loads.
    if (cur.owner !== owner) set({ owner, status: 'unknown', guardado: null });
    const done = (async () => {
      let guardado: BonecoGuardado | null = null;
      try {
        const raw = await AsyncStorage.getItem(storageKey(owner));
        if (raw) guardado = sanitize(JSON.parse(raw));
      } catch {
        // unreadable = no avatar; the next Salvar writes a fresh record
      }
      // A newer hydrate (account switch) won the race: drop this result.
      if (get().owner !== owner) return;
      set({ status: 'ready', guardado });
    })();
    inflight = { owner, done };
    void done.finally(() => {
      if (inflight?.done === done) inflight = null;
    });
    return done;
  },

  reset: () => {
    inflight = null;
    set({ owner: null, status: 'unknown', guardado: null });
  },

  salva: async (grava) => {
    const { owner, status, guardado: prev } = get();
    // Before the stored record loads, a write would land over it blind.
    if (!owner || status !== 'ready') return null;
    const next = sanitize({
      protocolo: PROTOCOLO,
      look: grava.look,
      premium: grava.premium,
      foto: grava.foto ?? prev?.foto ?? null,
      em: grava.em,
    });
    if (!next) return null;
    set({ guardado: next });
    try {
      await AsyncStorage.setItem(storageKey(owner), JSON.stringify(next));
    } catch {
      // best effort: memory already holds it for this session
    }
    return { first: prev == null };
  },
}));

/**
 * The boneco of whoever is signed in, hydrated on first use. Nothing is read
 * while the boneco is off for this build (bonecoLiberado), so the store app
 * never touches the key. `guardado` is null until this account's record is
 * loaded, and null when there is none.
 */
export function useBoneco(): { ready: boolean; guardado: BonecoGuardado | null } {
  const on = bonecoLiberado();
  const uid = useAuthUserId();
  const owner = useBonecoStore((s) => s.owner);
  const status = useBonecoStore((s) => s.status);
  const guardado = useBonecoStore((s) => s.guardado);
  const hydrate = useBonecoStore((s) => s.hydrate);
  const reset = useBonecoStore((s) => s.reset);

  useEffect(() => {
    if (!on) return;
    if (uid) void hydrate(uid);
    else reset();
  }, [on, uid, hydrate, reset]);

  const ready = on && uid != null && owner === uid && status === 'ready';
  return { ready, guardado: ready ? guardado : null };
}

/** Only the face photo (the Perfil tab cover and its bar icon). */
export function useBonecoFoto(): string | null {
  return useBoneco().guardado?.foto ?? null;
}
