/**
 * The pure decision behind the gate: does this launch belong to the new flow,
 * must the old tour be held back, and what happens to the draft on the phone.
 * The hook that feeds it lives in `../gate.ts`.
 */
import type { OnbDevice, OnbDraft } from './types';

export interface OnbGateInput {
  flagOn: boolean;
  device: Pick<OnbDevice, 'variant' | 'hadSession' | 'passed' | 'saved' | 'post'>;
  draft: Pick<OnbDraft, 'account' | 'save'> | null;
  isAuthenticated: boolean;
  userId: string | null;
  /**
   * True when this session is the account's first: `user.last_sign_in_at - user.created_at`
   * is under ONB_FRESH_ACCOUNT_MS. Both stamps are written by the server, so the phone's
   * clock plays no part. False when either stamp is missing.
   */
  freshAccount: boolean;
  /** `isSaveable(draft)`: the draft has everything the save needs. */
  draftSaveable: boolean;
  /** A deferred draft older than ONB_DRAFT_MAX_AGE_DAYS: stop retrying in silence, show the save step again. */
  deferredStale: boolean;
  /** Dev panel only. */
  devForce: boolean;
}

export interface OnbGateDecision {
  target: 'flow' | 'none';
  holdOldTour: boolean;
  /** Delete the draft (older account, draft too incomplete to be saved; the login screen said so). */
  discardDraft: boolean;
  /** Bind the draft to this brand-new account (create an empty draft if there is none). */
  adoptDraft: boolean;
}

export function decideOnbGate(i: OnbGateInput): OnbGateDecision {
  const hold =
    i.isAuthenticated &&
    !!i.device.saved &&
    i.device.saved.uid === i.userId &&
    !i.device.saved.tourStamped;
  const out = (target: 'flow' | 'none', extra?: Partial<OnbGateDecision>): OnbGateDecision => ({
    target,
    holdOldTour: hold,
    discardDraft: false,
    adoptDraft: false,
    ...extra,
  });

  if (i.devForce) return out('flow');
  if (!i.flagOn) return out('none');

  if (!i.isAuthenticated) {
    const eligible = i.device.variant === 'new' && !i.device.hadSession;
    return out(eligible ? 'flow' : 'none', { holdOldTour: false });
  }

  // Signed in.
  // Mood or closing still to see.
  if (i.device.post && i.device.post.uid === i.userId) return out('flow');
  const fresh = i.freshAccount;
  // The gate already let this account through to the normal app on this device
  // (old intro and pack, or an older account): it is never adopted afterwards.
  // "Fresh" lasts as long as the first session does, so it cannot tell.
  const passed = i.userId !== null && i.device.passed.includes(i.userId);

  if (!i.draft) {
    // A brand-new account made on the login screen of a new-flow device, before "Começar".
    const adopt = fresh && !passed && i.device.variant === 'new' && !i.device.saved;
    return adopt ? out('flow', { adoptDraft: true }) : out('none');
  }
  // A draft bound to ANOTHER account is invisible to this one: no flow, no retry, no deletion.
  // It waits on the device for its own account (or expires).
  if (i.draft.account.uid !== null && i.draft.account.uid !== i.userId) return out('none');
  // Deferred: silent retry; after the maximum age, the save step again.
  if (i.draft.save.deferred) return out(i.deferredStale ? 'flow' : 'none');
  // Save step (it binds the draft).
  if (i.draft.account.reached) return out('flow');
  // Already adopted.
  if (i.draft.account.uid === i.userId) return out('flow');
  // Already in the normal app: a draft nobody owns is not this account's to continue.
  // Not deleted: it expires by itself.
  if (passed) return out('none');
  // Account made on the login screen mid-flow.
  if (fresh) return out('flow', { adoptDraft: true });
  // Older account, complete answers: save step, where the person chooses keep or update.
  if (i.draftSaveable) return out('flow', { adoptDraft: true });
  // Older account, answers too incomplete to save.
  return out('none', { discardDraft: true });
}

/**
 * True when this decision lets a signed-in account through to the normal app
 * and the device has not recorded it yet. The hook then writes the account
 * into `device.passed`, with the flag on or off. Never on the render that
 * discards a draft: the next one, without the draft, records it.
 */
export function passesNow(i: OnbGateInput, d: OnbGateDecision): boolean {
  return (
    i.isAuthenticated &&
    i.userId !== null &&
    d.target === 'none' &&
    !d.discardDraft &&
    !i.device.passed.includes(i.userId)
  );
}
