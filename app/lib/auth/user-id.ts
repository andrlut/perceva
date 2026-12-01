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
 */
const useAuthUserIdStore = create<{ userId: string | null }>(() => ({ userId: null }));

let started = false;

function start(): void {
  if (started) return;
  started = true;
  void supabase.auth
    .getSession()
    .then(({ data }) => {
      useAuthUserIdStore.setState({ userId: data.session?.user.id ?? null });
    })
    .catch(() => {
      // no session to read: stays null, and the listener below still fires
    });
  supabase.auth.onAuthStateChange((_event, session) => {
    useAuthUserIdStore.setState({ userId: session?.user.id ?? null });
  });
}

/** The current user's id, or null when signed out (or not known yet). */
export function useAuthUserId(): string | null {
  useEffect(start, []);
  return useAuthUserIdStore((s) => s.userId);
}
