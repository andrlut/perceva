import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { invalidateCompletionSurfaces } from '@/lib/api/tasks';
import { useAuthUser } from '@/lib/auth/user-id';
import { useHealthSource, useScreenTimeSource } from '@/lib/connect/hooks';
import { useModuleEnabled } from '@/lib/modules';

import { autoFillLiberado } from './flags';
import { dayKeyOf, type AutoFillItem } from './rules';
import { runAutoFill } from './run';
import { useAutoFill, useAutoFillStore } from './store';

/**
 * Keeps the automatic practices filled: runs lib/autofill/run.ts when the
 * app opens, when it comes back to the front, when a binding changes, when a
 * source becomes readable, and when a screen asks (requestAutoFill — the
 * Conectividades screen does on open). Renders nothing; mounted once INSIDE
 * the QueryClientProvider (app/_layout.tsx), next to TaskRemindersSync.
 *
 * Only in the Perceva Dev (autoFillLiberado), and only with the
 * Conectividades module on, the person's consent on this phone, at least one
 * bound practice and its source readable. Everything else: no read at all.
 */

/** Runs triggered by the app coming back are spaced; asked ones are not. */
const MIN_GAP_MS = 30_000;

const useTrigger = create<{ nonce: number }>(() => ({ nonce: 0 }));

/** Ask for a run now (e.g. the Conectividades screen opened). */
export function requestAutoFill(): void {
  useTrigger.setState((s) => ({ nonce: s.nonce + 1 }));
}

let inFlight: Promise<void> | null = null;
let lastRunAt = 0;

function mergeBatch(
  prev: { at: number; items: AutoFillItem[] } | null,
  added: AutoFillItem[],
): { at: number; items: AutoFillItem[] } {
  const seen = new Set((prev?.items ?? []).map((i) => dayKeyOf(i.taskId, i.dateKey)));
  const items = [...(prev?.items ?? [])];
  for (const i of added) if (!seen.has(dayKeyOf(i.taskId, i.dateKey))) items.push(i);
  return { at: Date.now(), items };
}

export function AutoFillSync() {
  // A constant of the binary + OTA: the hooks below never mount elsewhere.
  if (!autoFillLiberado()) return null;
  return <AutoFillSignedIn />;
}

/** Mounted above the AuthGate: the reads below (character, consents) only
 *  start once someone is signed in, and restart clean on an account switch. */
function AutoFillSignedIn() {
  const { userId } = useAuthUser();
  return userId ? <AutoFillSyncInner key={userId} /> : null;
}

function AutoFillSyncInner() {
  const queryClient = useQueryClient();
  const on = useModuleEnabled('conectividades');
  const health = useHealthSource(on);
  const screen = useScreenTimeSource(on);
  const { ready, state, update } = useAutoFill();
  const nonce = useTrigger((s) => s.nonce);
  const [activeTick, setActiveTick] = useState(0);
  // Bumped when a run ends: an ask that arrived DURING it (a rule saved
  // while the app-open run was reading) is then picked up, not dropped.
  const [doneTick, setDoneTick] = useState(0);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setActiveTick((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  const rulesSig = JSON.stringify(state.rules);
  const canRun =
    ready &&
    on &&
    state.consented &&
    rulesSig !== '{}' &&
    (health.canRead || screen.canRead);

  // Only a return to the front is spaced out; anything else (a binding saved,
  // a source that became readable, a screen asking) runs at once.
  const sig = `${rulesSig}|${health.canRead}|${screen.canRead}|${nonce}`;
  const lastSig = useRef<string | null>(null);

  useEffect(() => {
    if (!canRun || inFlight) return;
    const forced = sig !== lastSig.current;
    if (!forced && Date.now() - lastRunAt < MIN_GAP_MS) return;
    lastSig.current = sig;
    lastRunAt = Date.now();
    inFlight = (async () => {
      try {
        // The latest marks, not this render's: a run that just finished
        // must not be repeated by one that started from a stale copy.
        const current = useAutoFillStore.getState().state;
        const result = await runAutoFill({
          rules: current.rules,
          marked: new Set(Object.keys(current.marked)),
          canReadHealth: health.canRead,
          canReadScreen: screen.canRead,
        });
        if (result.completed.length > 0) {
          await update((s) => {
            const marked = { ...s.marked };
            for (const i of result.completed) marked[dayKeyOf(i.taskId, i.dateKey)] = i.dateKey;
            return { ...s, marked, lastBatch: mergeBatch(s.lastBatch, result.completed) };
          });
          invalidateCompletionSurfaces(queryClient);
        }
      } catch {
        // offline or a read that failed: the next open tries again
      } finally {
        inFlight = null;
        setDoneTick((n) => n + 1);
      }
    })();
    // `sig` stands for the rules, the two sources and the asks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canRun, sig, activeTick, doneTick, queryClient, update]);

  return null;
}
