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
 */
interface AuthUserState {
  userId: string | null;
  ready: boolean;
}

const useAuthUserStore = create<AuthUserState>(() => ({ userId: null, ready: false }));

let started = false;

function start(): void {
  if (started) return;
  started = true;
  void supabase.auth
    .getSession()
    .then(({ data }) => {
      useAuthUserStore.setState({ userId: data.session?.user.id ?? null, ready: true });
    })
    .catch(() => {
      // no session could be read: that is "signed out", and it is known
      useAuthUserStore.setState({ ready: true });
    });
  supabase.auth.onAuthStateChange((_event, session) => {
    useAuthUserStore.setState({ userId: session?.user.id ?? null, ready: true });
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
  return { userId, ready };
}
