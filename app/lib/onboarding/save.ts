import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import type { QueryClient } from '@tanstack/react-query';
import { create } from 'zustand';

import { supabase } from '@/lib/supabase';
import { useUnlockStore } from '@/lib/unlock/store';

import { practiceById } from './core/catalog';
import { addDays, localDateKey } from './core/dates';
import { freshenVote, isExpired, isSaveable } from './core/draft';
import { buildPayload, rhythmToReminder } from './core/payload';
import { opensTomorrow } from './core/suggest';
import type { ApplyResult, OnbDraft } from './core/types';
import { AREA_ORDER } from './core/types';
import { useOnbDevice } from './device';
import { useOnbDraft } from './draft';
import { flushOnbQueue, onbSave } from './events';
import { ONB_DRAFT_MAX_AGE_DAYS, ONB_SAVE_TIMEOUT_MS } from './flags';
import { rememberReminderTime } from './notify';

/**
 * The save step: the one server call that turns the answers kept on the
 * phone into the account's data, all or nothing, and what the phone records
 * afterwards.
 *
 * One draft, one account. A draft is bound to the first account it is sent
 * for (`draft.account.uid`) and is never sent, shown or deleted under another
 * session. Everything here checks that before acting.
 */

export type SaveOutcome =
  /**
   * `status` is `applied` or `already_applied`. `sentVote`: the payload carried
   * a first vote. `voteDropped`: the draft had one too old to be paid, and it
   * was left out (the closing screen says so).
   */
  | { kind: 'ok'; result: ApplyResult; sentVote: boolean; voteDropped: boolean }
  /** The account already has data: nothing was written; the person chooses keep or update. */
  | { kind: 'existing' }
  /** No connection, or the request timed out. */
  | { kind: 'offline' }
  /** Anything else. A code starting with `onb_client_` means the call was never made. */
  | { kind: 'error'; code: string | null };

interface SessionUser {
  id: string;
  createdAt: string | null;
}

interface SessionRead {
  user: SessionUser | null;
  /**
   * No user, but not signed out: the access token is expired and the server
   * could not be reached to renew it. The client keeps the session in that
   * case and only answers "none" for now.
   */
  unreachable: boolean;
}

/**
 * An unreachable read waits for the client's own renewal attempts (about 25 s).
 * The bookkeeping that follows a failed call reuses the answer for this long
 * instead of waiting a second time.
 */
const UNREACHABLE_REUSE_MS = 60_000;
let unreachableAt = 0;

async function readSession(): Promise<SessionRead> {
  try {
    const { data, error } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (user) {
      unreachableAt = 0;
      return { user: { id: user.id, createdAt: user.created_at ?? null }, unreachable: false };
    }
    const unreachable = isAuthRetryableFetchError(error);
    unreachableAt = unreachable ? Date.now() : 0;
    return { user: null, unreachable };
  } catch {
    unreachableAt = 0;
    return { user: null, unreachable: false };
  }
}

async function sessionUser(): Promise<SessionUser | null> {
  return (await readSession()).user;
}

function isNetworkError(error: { message?: string } | null, aborted: boolean): boolean {
  if (aborted) return true;
  const message = error?.message ?? '';
  return (
    message.includes('AbortError') ||
    message.includes('Network request failed') ||
    message.includes('Failed to fetch')
  );
}

/**
 * Sends the draft. The first call of a draft is always `mode: 'new'`;
 * `'update'` is only ever the person's own choice on the existing-account
 * screen (a failed update is retried as update). Safe to repeat: the server
 * recognises a payload it already applied, and the payload of one draft only
 * changes in `mode`, `local_date` and a first vote that grew too old (sent as
 * null) between attempts; the server keeps all three out of its fingerprint.
 *
 * Bind the draft first (`bindDraftTo`). A first vote the server would no
 * longer pay is left out here and reported as `voteDropped`; the draft itself
 * is not changed, so every retry reports the same.
 */
export async function applyOnboarding(draft: OnbDraft, mode: 'new' | 'update'): Promise<SaveOutcome> {
  const read = await readSession();
  const user = read.user;
  if (!user) {
    // Still signed in, token expired, no way to renew it: that is "no connection"
    // for a draft that already has its account, and it counts as a failed attempt.
    if (read.unreachable && draft.account.uid !== null) return { kind: 'offline' };
    return { kind: 'error', code: 'onb_client_no_session' };
  }
  if (draft.account.uid !== null && draft.account.uid !== user.id) {
    return { kind: 'error', code: 'onb_client_other_account' };
  }
  if (!isSaveable(draft)) return { kind: 'error', code: 'onb_client_incomplete' };

  const today = localDateKey(new Date());
  const fresh = freshenVote(draft, today, true);
  const payload = buildPayload(fresh.draft, mode, today);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ONB_SAVE_TIMEOUT_MS);
  try {
    const { data, error } = await supabase
      .rpc('apply_onboarding', { p_payload: payload })
      .abortSignal(ctl.signal);
    if (error) {
      if (isNetworkError(error, ctl.signal.aborted)) return { kind: 'offline' };
      // An `onb_*` error means a wrong payload: a bug, not something a retry fixes.
      if (__DEV__) console.warn('[onboarding] apply_onboarding:', error.code, error.message, error.details);
      return { kind: 'error', code: error.code ?? null };
    }
    const result = data as ApplyResult;
    if (result.status === 'existing_account') return { kind: 'existing' };
    // A resend of a draft already applied carries the first answer's pay: when that
    // answer credited the vote, a vote left out of this attempt was not dropped.
    return {
      kind: 'ok',
      result,
      sentVote: payload.first_vote !== null,
      voteDropped: fresh.voteDropped && result.completion === null,
    };
  } catch {
    return { kind: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

/** What the save screen says about the first vote's pay. The server alone decides the amounts. */
export function savePay(outcome: Extract<SaveOutcome, { kind: 'ok' }>): 'credited' | 'notCredited' | 'none' {
  if (outcome.result.completion !== null) return 'credited';
  return outcome.sentVote ? 'notCredited' : 'none';
}

/**
 * Binds the draft to this account, the first time the save step runs with a
 * session and before any server call. False when there is no draft or it
 * belongs to another account (the caller then leaves the flow; the draft is
 * neither sent nor deleted).
 */
export async function bindDraftTo(userId: string): Promise<boolean> {
  const store = useOnbDraft.getState();
  const draft = store.draft;
  if (!draft) return false;
  if (draft.account.uid === userId) return true;
  if (draft.account.uid !== null) return false;
  // The address of a sign-up that waited for its code is of no use once the account exists.
  await store.patch((d) => ({ ...d, account: { ...d.account, uid: userId, pendingEmail: null } }));
  return useOnbDraft.getState().draft?.account.uid === userId;
}

/**
 * "Usar outra conta" on the existing-account choice: the one place a draft is
 * unbound, and only by the person's own tap. Nothing was written to that
 * account; the answers stay on the phone and the next sign-in comes back to
 * the save step. `reached` is what guarantees that for every account: a
 * draft that got here without the account screen (signed in early) would
 * otherwise be invisible to an account this device already let through.
 *
 * A draft whose save was deferred is never expired in silence, unbound or
 * not. Past its maximum age, one whose silent retry was answered "this
 * account already has data" only survived because the device record remembers
 * the deferral for this account; unbound, that link is lost, so the draft
 * gets its `deferred` mark back. The next account that signs in is then shown
 * the save step (try again, or later) instead of finding nothing.
 */
export async function leaveForAnotherAccount(): Promise<void> {
  const saved = useOnbDevice.getState().device?.saved ?? null;
  await useOnbDraft.getState().patch((d) => {
    const wasDeferred = saved !== null && saved.outcome === 'deferred' && saved.uid === d.account.uid;
    const deferred = d.save.deferred || (wasDeferred && isExpired(d, Date.now(), ONB_DRAFT_MAX_AGE_DAYS));
    return {
      ...d,
      account: { ...d.account, uid: null, reached: true },
      save: { ...d.save, existing: false, deferred },
    };
  });
  try {
    await supabase.auth.signOut();
  } catch {
    // The draft is unbound either way; the person can sign out from the welcome screen.
  }
}

// ── "Later", once per launch ─────────────────────────────────────────────────

/**
 * True once "later" was chosen in this run of the app. The gate reads it so a
 * deferred draft past its 14 days opens the save step once per launch, not
 * again right after the person said "later" a second time.
 */
export const useOnbSaveSession = create<{ deferredThisLaunch: boolean }>(() => ({ deferredThisLaunch: false }));

/** A deferred draft older than the maximum age: the save step is shown again instead of a silent retry. */
export function isDeferredStale(draft: Pick<OnbDraft, 'createdAt' | 'save'> | null, nowMs: number): boolean {
  return !!draft && draft.save.deferred && isExpired(draft, nowMs, ONB_DRAFT_MAX_AGE_DAYS);
}

// ── After the server answered ────────────────────────────────────────────────

export type FinalizeInput =
  /** The first call, or the person's "update", answered `applied` / `already_applied`. */
  | { kind: 'ok'; mode: 'new' | 'update'; outcome: Extract<SaveOutcome, { kind: 'ok' }> }
  /** The first call answered `existing_account`. */
  | { kind: 'existing' }
  /** "Keep what I have", confirmed. Nothing is sent to the server. */
  | { kind: 'keep' }
  /** "Later", offered from the second failure on. */
  | { kind: 'later' }
  /** A call ended `offline` or `error`. */
  | { kind: 'failed' };

/**
 * The Perfil tab opens when some self score is 1 or more as a whole number.
 * Ratings that are all 0 or 0.5 would leave it locked while the closing
 * screen sends the person there, so it is opened by hand. The unlock store
 * is only hydrated by the tabs, which are not mounted during the flow: an
 * unlock written before that would be lost, hence the hydrate first.
 */
async function openPerfilIfAllBelowOne(draft: OnbDraft, user: SessionUser): Promise<void> {
  const top = Math.max(...AREA_ORDER.map((a) => draft.ratings[a] ?? 0));
  if (top >= 1) return;
  try {
    await useUnlockStore.getState().hydrate(user.id, user.createdAt);
    await useUnlockStore.getState().unlock('me', 'manual');
  } catch {
    // best effort: the tab also opens when the person rates again
  }
}

function tourStampedFor(uid: string): boolean {
  const saved = useOnbDevice.getState().device?.saved ?? null;
  return saved !== null && saved.uid === uid && saved.tourStamped;
}

/**
 * The account now holds the draft's answers. The device record is written
 * BEFORE the draft is deleted, so an app killed in between is left with the
 * record (the gate then opens the last screens), never with nothing.
 */
async function recordApplied(
  draft: OnbDraft,
  user: SessionUser,
  result: ApplyResult,
  mode: 'new' | 'update',
  voteDropped: boolean,
  withLastScreens: boolean,
  queryClient: QueryClient,
): Promise<void> {
  const device = useOnbDevice.getState();
  // What the account really has, not "the draft had a vote".
  const voted = result.completion !== null;
  await device.setSaved({
    uid: user.id,
    outcome: mode === 'update' ? 'updated' : 'applied',
    voted,
    tourStamped: tourStampedFor(user.id),
  });
  if (withLastScreens) {
    const weekdayTomorrow = addDays(new Date(), 1).getDay();
    const ticked = draft.plan?.ticked ?? [];
    await device.setPost({
      uid: user.id,
      screen: 'mood',
      motive: draft.motive,
      voted,
      kept: mode === 'update' ? false : null,
      area: AREA_ORDER.find((a) => draft.norte.areas.includes(a)) ?? null,
      opensTomorrow: ticked.some((id) => {
        const p = practiceById(id);
        return !!p && opensTomorrow(p, weekdayTomorrow);
      }),
      voteDropped,
    });
    // The reminder question was never answered: keep the person's time of day for later.
    if (!draft.notify || draft.notify.answer === null) {
      const time = draft.notify ?? rhythmToReminder(draft.rhythm);
      await rememberReminderTime(time.hour, time.minute);
    }
  }
  await openPerfilIfAllBelowOne(draft, user);
  await useOnbDraft.getState().reset();
  void queryClient.invalidateQueries();
  void flushOnbQueue();
}

/**
 * Records one outcome of the save step: the device record, the draft and the
 * funnel. Call it once per outcome, after `bindDraftTo`. Does nothing when
 * the draft is gone or the session is not the account the draft is bound to.
 *
 * `failed` and `later` write only to the phone. When the session cannot be
 * read because the token is expired and the server is out of reach (never
 * after a real sign-out), they are recorded for the account the draft is
 * bound to: a failure must count and "later" must work without a connection.
 */
export async function finalizeSave(input: FinalizeInput, queryClient: QueryClient): Promise<void> {
  const draftStore = useOnbDraft.getState();
  const draft = draftStore.draft;
  if (!draft) return;
  const localOnly = input.kind === 'failed' || input.kind === 'later';
  const read: SessionRead =
    localOnly && Date.now() - unreachableAt < UNREACHABLE_REUSE_MS
      ? { user: null, unreachable: true }
      : await readSession();
  const user: SessionUser | null =
    read.user ??
    (localOnly && read.unreachable && draft.account.uid !== null
      ? { id: draft.account.uid, createdAt: null }
      : null);
  if (!user || draft.account.uid !== user.id) return;
  const device = useOnbDevice.getState();

  switch (input.kind) {
    case 'ok': {
      onbSave(input.outcome.result.status === 'already_applied' ? 'already_applied' : 'applied', input.mode);
      await recordApplied(draft, user, input.outcome.result, input.mode, input.outcome.voteDropped, true, queryClient);
      return;
    }
    case 'existing': {
      onbSave('existing_account', 'new');
      await draftStore.patch((d) => ({ ...d, save: { ...d.save, existing: true } }));
      return;
    }
    case 'keep': {
      await device.setSaved({ uid: user.id, outcome: 'kept', voted: false, tourStamped: tourStampedFor(user.id) });
      await device.setPost({
        uid: user.id,
        screen: 'mood',
        motive: draft.motive,
        voted: false,
        kept: true,
        area: null,
        opensTomorrow: false,
        voteDropped: false,
      });
      await draftStore.reset();
      void queryClient.invalidateQueries();
      void flushOnbQueue();
      return;
    }
    case 'later': {
      // Set first: the gate re-reads it on the store updates that follow.
      useOnbSaveSession.setState({ deferredThisLaunch: true });
      // The record before the draft: once the draft says "deferred" the gate lets the
      // app open, and without the record it would open the old intro. No `post`:
      // the gate stamps the old tour as skipped and opens Home.
      await device.setSaved({ uid: user.id, outcome: 'deferred', voted: false, tourStamped: tourStampedFor(user.id) });
      await draftStore.patch((d) => ({ ...d, save: { ...d.save, deferred: true } }));
      return;
    }
    case 'failed': {
      await draftStore.patch((d) => ({ ...d, save: { ...d.save, failures: d.save.failures + 1 } }));
      return;
    }
  }
}

/**
 * The silent retry of a deferred save, run by the gate after each launch and
 * each return to the foreground (at most once a minute, never two at a time).
 * Sent as `new`, only for the account the draft is bound to. Success shows
 * nothing: the practices simply appear. One exception: when a first vote too
 * old to be paid was left out, the last two screens open, because the
 * closing screen is where that is said. If the person created something in
 * the meantime the server answers `existing_account`, and the gate then
 * opens the save step on the keep-or-update choice (`deferred` stays behind
 * in the device record, so that draft is still never expired in silence). A
 * failure changes nothing; the next launch or return tries again.
 */
export async function retryDeferredSave(queryClient: QueryClient): Promise<void> {
  const draft = useOnbDraft.getState().draft;
  if (!draft || !draft.save.deferred) return;
  const user = await sessionUser();
  if (!user || draft.account.uid !== user.id) return;

  const outcome = await applyOnboarding(draft, 'new');

  // The request took time: act only if the same deferred draft is still this account's.
  const now = useOnbDraft.getState().draft;
  const still = await sessionUser();
  if (!now || !now.save.deferred || !still || still.id !== user.id || now.account.uid !== user.id) return;

  if (outcome.kind === 'ok') {
    onbSave(outcome.result.status === 'already_applied' ? 'already_applied' : 'applied', 'new');
    // The vote screen promised the pay at the save: a vote that was dropped is never dropped in silence.
    await recordApplied(now, user, outcome.result, 'new', outcome.voteDropped, outcome.voteDropped, queryClient);
  } else if (outcome.kind === 'existing') {
    onbSave('existing_account', 'new');
    await useOnbDraft
      .getState()
      .patch((d) => ({ ...d, save: { ...d.save, deferred: false, existing: true } }));
  }
}
