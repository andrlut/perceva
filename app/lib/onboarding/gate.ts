import { useQueryClient } from '@tanstack/react-query';
import type { Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { isTerminal } from '@/lib/tour/constants';
import { useTourStore } from '@/lib/tour/store';

import { isSaveable } from './core/draft';
import { decideOnbGate, passesNow, type OnbGateInput } from './core/gate';
import { countOnb } from './counter';
import { devOverrides } from './devOverrides';
import { useOnbDevice } from './device';
import { useOnbDraft } from './draft';
import { flushOnbQueue } from './events';
import { ONBOARDING_V2_ENABLED, ONB_FRESH_ACCOUNT_MS } from './flags';
import { isDeferredStale, retryDeferredSave, useOnbSaveSession } from './save';

/**
 * The gate of the new first-run flow ("começo"): the one onboarding file the
 * root layout imports. `AuthGate` stays an effect that redirects; this hook
 * tells it whether this launch belongs to the flow and whether the old tour
 * must be held back. The decision itself is the pure `decideOnbGate`.
 *
 * With ONBOARDING_V2_ENABLED off the hook answers
 * `{ ready: true, target: 'none', holdOldTour: false }` on the first render
 * and `AuthGate` behaves as before this work. Three things still run in the
 * background then: a device that signs in is remembered as "had an account"
 * (so the flow is never offered signed out there again), every account that
 * reaches the normal app is remembered in `device.passed` (so it is never
 * pulled into the flow later, however long its first session lasts), and an
 * account the flow already saved gets its tour stamp.
 */

/**
 * First segment of the flow's routes. Typed as a plain string so comparing it
 * with a route segment never depends on the generated typed-routes file.
 */
export const ONB_SEGMENT: string = 'comeco';

/** Leaves whatever is on top (login, forgot-password) and opens the resolver. */
export function enterOnboarding(router: {
  canDismiss(): boolean;
  dismissAll(): void;
  replace(h: Href): void;
}): void {
  // Same dismiss-then-go as exitTourToHome: when the session appears on the
  // login screen, login sits on top of the flow. Dismissing first leaves a
  // single `comeco` entry, which the replace turns into the resolver.
  if (router.canDismiss()) router.dismissAll();
  router.replace('/comeco' as Href);
}

/**
 * Called before the old tour is opened from the login, recovery or flow
 * screens: with the flow on, the welcome screen (and the login it pushed) may
 * sit underneath, and would come back under the tour and then under the
 * tabs. With the flag off it does nothing, so the old path is untouched.
 */
export function dropOnboardingBelow(router: { canDismiss(): boolean; dismissAll(): void }): void {
  if (ONBOARDING_V2_ENABLED && router.canDismiss()) router.dismissAll();
}

export interface UseOnbGateInput {
  isLoading: boolean;
  isAuthenticated: boolean;
  userId: string | null;
  userCreatedAt: string | null;
  userLastSignInAt: string | null;
  tourReady: boolean;
  segments: readonly string[];
}

export interface OnbGate {
  /** False while the device record and the draft are still being read (only with the flag on). */
  ready: boolean;
  target: 'flow' | 'none';
  /** Saved by the new flow, tour modules not stamped yet: never the old intro. */
  holdOldTour: boolean;
}

/**
 * True when this session is the account's first: both stamps are written by
 * the server, so the phone's clock plays no part. False when either is missing.
 */
export function isFreshAccount(createdAt: string | null, lastSignInAt: string | null): boolean {
  if (!createdAt || !lastSignInAt) return false;
  return Math.abs(Date.parse(lastSignInAt) - Date.parse(createdAt)) < ONB_FRESH_ACCOUNT_MS;
}

/**
 * Stands in for the device record until it is read: a returning device, no
 * flow, nothing saved. Only ever used with the flag off (with it on, `ready`
 * waits for the record).
 */
const UNREAD_DEVICE: OnbGateInput['device'] = {
  variant: null,
  hadSession: true,
  passed: [],
  saved: null,
  post: null,
};

/** The silent retry of a deferred save waits this long after the session is known, or after the app comes back. */
const DEFERRED_RETRY_DELAY_MS = 4000;
/** At most one silent retry in this long, and never two at a time. */
const DEFERRED_RETRY_MIN_GAP_MS = 60_000;
let deferredRetryLastAt = 0;
let deferredRetryBusy = false;

/** Once per launch. */
let launchFlushStarted = false;

export function useOnboardingGate(input: UseOnbGateInput): OnbGate {
  const queryClient = useQueryClient();
  const deviceStatus = useOnbDevice((s) => s.status);
  const device = useOnbDevice((s) => s.device);
  const draftStatus = useOnbDraft((s) => s.status);
  const draft = useOnbDraft((s) => s.draft);
  const deferredThisLaunch = useOnbSaveSession((s) => s.deferredThisLaunch);
  const [launchMs] = useState(() => Date.now());

  const { isLoading, isAuthenticated, userId, tourReady } = input;

  // Both loads are idempotent and never reject; the draft load deletes an expired draft.
  useEffect(() => {
    void useOnbDevice.getState().load();
    void useOnbDraft.getState().load();
  }, []);

  // Dev only: the dev panel (/comeco/dev, /comeco/dev-components) keeps the gate
  // inside the flow for the rest of the JS session. Computed while rendering, so
  // the redirect effect of the same pass already sees it.
  const second = input.segments[1];
  const onDevRoute = input.segments[0] === ONB_SEGMENT && typeof second === 'string' && second.startsWith('dev');
  const devForce = __DEV__ && (devOverrides.force || onDevRoute);
  useEffect(() => {
    if (__DEV__ && onDevRoute) devOverrides.force = true;
  }, [onDevRoute]);

  const flowOn = ONBOARDING_V2_ENABLED || devForce;
  const storesReady = deviceStatus === 'ready' && draftStatus === 'ready';

  // Variant: drawn once, lazily, the first time an eligible install is seen
  // with the flag on (an install that first ran with the flag off can still
  // get the flow later). A device that ever had a session is never assigned.
  const needsVariant =
    ONBOARDING_V2_ENABLED &&
    storesReady &&
    !isLoading &&
    !isAuthenticated &&
    !!device &&
    !device.hadSession &&
    device.variant === null;
  useEffect(() => {
    if (!needsVariant) return;
    void useOnbDevice
      .getState()
      .assignVariant()
      .then(() => countOnb('start'));
  }, [needsVariant]);

  // Never waits for the install referrer: the resolver screen does.
  const ready = !flowOn || (storesReady && !isLoading && !needsVariant);

  // The first session ever seen on this device. Runs with the flag off too.
  // `account_done` is counted for both variants (and for none: an install
  // without a variant counts nothing).
  const firstSession = !!device && !device.hadSession && !isLoading && isAuthenticated;
  useEffect(() => {
    if (!firstSession) return;
    countOnb('account_done');
    void useOnbDevice.getState().markHadSession();
  }, [firstSession]);

  const deferredStale = !deferredThisLaunch && isDeferredStale(draft, launchMs);
  const gateInput: OnbGateInput = {
    flagOn: ONBOARDING_V2_ENABLED,
    device: device ?? UNREAD_DEVICE,
    draft,
    isAuthenticated,
    userId,
    freshAccount: isFreshAccount(input.userCreatedAt, input.userLastSignInAt),
    draftSaveable: !!draft && isSaveable(draft),
    deferredStale,
    devForce,
  };
  const decision = decideOnbGate(gateInput);

  // Every account the gate lets through to the normal app is remembered on
  // the device, and the decision never adopts it afterwards: an account that
  // did the old intro and pack while the flag was off, or beside another
  // account's draft, stays out of the flow when the flag comes back or that
  // draft expires. Runs with the flag off too, hence `storesReady` and not
  // `ready` (which is true then before the record is read).
  const passedNow = storesReady && !isLoading && !!device && passesNow(gateInput, decision);
  useEffect(() => {
    if (passedNow && userId) void useOnbDevice.getState().markPassed(userId);
  }, [passedNow, userId]);

  // Older account, answers too incomplete to save: the login screen said so.
  const discardDraft = ready && decision.discardDraft;
  useEffect(() => {
    if (discardDraft) void useOnbDraft.getState().reset();
  }, [discardDraft]);

  // The first time the gate sees this account, the draft becomes its own
  // (an empty one is created when there is none), whatever the account's age
  // later. A draft already bound is never rebound here.
  const adoptDraft = ready && decision.adoptDraft;
  useEffect(() => {
    if (!adoptDraft || !userId) return;
    void (async () => {
      const store = useOnbDraft.getState();
      await store.start();
      await store.patch((d) =>
        d.account.uid === null ? { ...d, account: { ...d.account, uid: userId, pendingEmail: null } } : d,
      );
    })();
  }, [adoptDraft, userId]);

  // Stamping the old tour's modules once the flow ended, so the old intro and
  // pack never open for an account the flow saved. Only when the tour store
  // is hydrated for THIS account, and never by hydrating it here: a hydrate
  // that finishes later would replace the stamp in memory.
  const saved = device?.saved ?? null;
  const postPending = !!device?.post && device.post.uid === userId;
  useEffect(() => {
    if (!saved || saved.tourStamped) return;
    if (!isAuthenticated || saved.uid !== userId) return;
    if (!tourReady) return;
    // Flow not finished: stamp when it ends. With the flag off it never will, so stamp at once.
    if (flowOn && postPending) return;
    let cancelled = false;
    void (async () => {
      const tour = useTourStore.getState();
      if (tour.status !== 'ready' || tour.characterId !== userId) return;
      const done = saved.outcome === 'kept' || saved.outcome === 'deferred' ? 'skipped' : 'completed';
      // Modules already answered are left alone. A terminal `pack` queues the Ajustes tip by itself.
      if (!isTerminal(useTourStore.getState().modules.intro?.status)) await tour.setStatus('intro', done);
      if (!isTerminal(useTourStore.getState().modules.pack?.status)) await tour.setStatus('pack', done);
      if (!isTerminal(useTourStore.getState().modules.M1?.status)) {
        await tour.setStatus('M1', saved.voted ? 'completed' : 'skipped');
      }
      if (!cancelled) await useOnbDevice.getState().markTourStamped();
    })();
    return () => {
      cancelled = true;
    };
  }, [saved, postPending, flowOn, isAuthenticated, userId, tourReady]);

  // Flag switched off between the save and the end: the last screens will not
  // be shown, so they are forgotten once the stamp is written. Switching the
  // flag back on then does not send a finished account to the mood screen.
  const dropPost = !flowOn && postPending && !!saved && saved.uid === userId && saved.tourStamped;
  useEffect(() => {
    if (dropPost) void useOnbDevice.getState().finish();
  }, [dropPost]);

  // A save the person deferred ("later"): a silent retry after the launch and
  // after each return to the foreground (the note under "later" says "the next
  // time you open the app", and a phone keeps the app in memory for days),
  // only for the account the draft is bound to. Past the maximum age the gate
  // shows the save step instead (`deferredStale`), so nothing is retried here.
  const retryDeferred =
    ONBOARDING_V2_ENABLED &&
    storesReady &&
    isAuthenticated &&
    userId !== null &&
    !!draft &&
    draft.save.deferred &&
    draft.account.uid === userId &&
    !isDeferredStale(draft, launchMs);
  useEffect(() => {
    if (!retryDeferred) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const arm = () => {
      if (timer !== null || deferredRetryBusy) return;
      if (deferredRetryLastAt !== 0 && Date.now() - deferredRetryLastAt < DEFERRED_RETRY_MIN_GAP_MS) return;
      timer = setTimeout(() => {
        timer = null;
        if (deferredRetryBusy) return;
        deferredRetryBusy = true;
        deferredRetryLastAt = Date.now();
        void retryDeferredSave(queryClient)
          .catch(() => {})
          .finally(() => {
            deferredRetryBusy = false;
          });
      }, DEFERRED_RETRY_DELAY_MS);
    };
    arm();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') arm();
    });
    return () => {
      if (timer !== null) clearTimeout(timer);
      sub.remove();
    };
  }, [retryDeferred, queryClient]);

  // Funnel events a failed flush left on the phone: tried again once per
  // launch, only under the account that saved.
  const flushLeftovers = storesReady && isAuthenticated && userId !== null && saved?.uid === userId;
  useEffect(() => {
    if (!flushLeftovers || launchFlushStarted) return;
    launchFlushStarted = true;
    void flushOnbQueue();
  }, [flushLeftovers]);

  return { ready, target: decision.target, holdOldTour: decision.holdOldTour };
}
