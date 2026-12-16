import { useEffect } from 'react';
import { create } from 'zustand';

import { supabase } from '@/lib/supabase';

/**
 * The signed-in user's id, readable from anywhere — including above the
 * QueryClientProvider, where the notification setup runs.
 *
 * One subscription for the whole app (useSession opens one per caller and
 * keeps its answer in local state, so it is the wrong tool for a hook many
 * screens call). It starts with the first component that asks, never at
 * import time. Used to put the OWNER in the cache key of data that must
 * never be read back under another account.
 *
 * `ready` tells "signed out" from "not known yet": it turns true once the
 * stored session was read (or an auth event arrived), and never goes back.
 *
 * `since` is when the current `userId` became the current one (ms). Data in
 * a cache whose key does not carry the owner can be trusted as THIS person's
 * only if it was written after that (see useTaskReminders).
 */
interface AuthUserState {
  userId: string | null;
  ready: boolean;
  since: number;
}

const useAuthUserStore = create<AuthUserState>(() => ({ userId: null, ready: false, since: 0 }));

/** A token refresh re-announces the same person: `since` must not move. */
function setUser(userId: string | null): void {
  const prev = useAuthUserStore.getState();
  useAuthUserStore.setState({
    userId,
    ready: true,
    since: prev.ready && prev.userId === userId ? prev.since : Date.now(),
  });
}

let started = false;

function start(): void {
  if (started) return;
  started = true;
  void supabase.auth
    .getSession()
    .then(({ data }) => {
      setUser(data.session?.user.id ?? null);
    })
    .catch(() => {
      // no session could be read: that is "signed out", and it is known
      setUser(null);
    });
  supabase.auth.onAuthStateChange((_event, session) => {
    setUser(session?.user.id ?? null);
  });
}

/** The current user's id, or null when signed out (or not known yet). */
export function useAuthUserId(): string | null {
  useEffect(start, []);
  return useAuthUserStore((s) => s.userId);
}

/** The current user's id AND whether it is known yet. */
export function useAuthUser(): AuthUserState {
  useEffect(start, []);
  const userId = useAuthUserStore((s) => s.userId);
  const ready = useAuthUserStore((s) => s.ready);
  const since = useAuthUserStore((s) => s.since);
  return { userId, ready, since };
}
