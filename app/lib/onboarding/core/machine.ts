/**
 * The flow machine: which screen comes next, which came before, where a
 * stored draft resumes, and where the progress bar stands. Every move inside
 * the flow is a `router.replace`, so the saved `screen` is the whole state.
 */
import { allEqual, firstIncomplete, ratingsComplete } from './draft';
import type { ActId, OnbDraft, ScreenId } from './types';
import { FLOW } from './types';

export interface FlowCtx {
  platform: 'ios' | 'android' | 'web';
  hasSession: boolean;
  /** isAppleSignInAvailable from `@/lib/auth`. */
  appleEnabled: boolean;
  /** isGoogleSignInAvailable from `@/lib/auth`. */
  googleEnabled: boolean;
}

export function isApplicable(s: ScreenId, d: OnbDraft, ctx: FlowCtx): boolean {
  switch (s) {
    case 'closer':
      return d.motive !== 'looking' && ratingsComplete(d) && !allEqual(d.ratings);
    case 'want':
      return d.motive !== 'looking';
    case 'vote':
      return (d.plan?.ticked.length ?? 0) > 0;
    case 'account':
      return !ctx.hasSession;
    default:
      return true;
  }
}

export function nextScreen(s: ScreenId, d: OnbDraft, ctx: FlowCtx): ScreenId | null {
  // Ratings came from the site: screen 3 is skipped.
  if (s === 'motive' && d.fromSite && ratingsComplete(d)) return 'mirror';
  for (const x of FLOW.slice(FLOW.indexOf(s) + 1)) {
    if (isApplicable(x, d, ctx)) return x;
  }
  // After closing: leave the flow.
  return null;
}

export function prevScreen(s: ScreenId, d: OnbDraft, ctx: FlowCtx): ScreenId | null {
  if (s === 'welcome' || s === 'save' || s === 'mood') return null;
  if (s === 'closing') return 'mood';
  if (s === 'mirror' && d.fromSite) return 'motive';
  const before = FLOW.slice(0, FLOW.indexOf(s));
  for (let i = before.length - 1; i >= 0; i--) {
    const x = before[i];
    if (x !== undefined && isApplicable(x, d, ctx)) return x;
  }
  return null;
}

export function resumeScreen(d: OnbDraft | null, ctx: FlowCtx, post: 'mood' | 'closing' | null): ScreenId {
  if (post) return post;
  if (!d) return 'welcome';
  const at = FLOW.indexOf(d.screen);
  if (ctx.hasSession) {
    // Never send to `save` a draft the save step would bounce back (it would loop):
    // go to the first screen whose answer is missing instead.
    if (d.account.reached || at >= FLOW.indexOf('account')) return firstIncomplete(d) ?? 'save';
    return isApplicable(d.screen, d, ctx)
      ? d.screen
      : (nextScreen(d.screen, d, ctx) ?? firstIncomplete(d) ?? 'save');
  }
  // Signed out after the account step.
  if (at > FLOW.indexOf('account')) return 'account';
  return isApplicable(d.screen, d, ctx) ? d.screen : (nextScreen(d.screen, d, ctx) ?? 'welcome');
}

const ACT_ORDER: readonly ActId[] = ['see', 'choose', 'practice'];

const ACTS: Record<ActId, readonly ScreenId[]> = {
  see: ['motive', 'ratings', 'mirror', 'closer'],
  choose: ['areas', 'want', 'why', 'rhythm', 'result'],
  practice: ['vote', 'account', 'save', 'mood', 'closing'],
};

export interface OnbProgress {
  act: ActId;
  actNumber: 1 | 2 | 3;
  /** Position inside the act, among the screens that apply to this person. */
  step: number;
  steps: number;
}

/**
 * Act and position inside the act. `d` is null after the save (the draft is
 * gone on `save` done, `mood` and `closing`); the act is then counted with
 * the context alone.
 */
export function progress(s: ScreenId, d: OnbDraft | null, ctx: FlowCtx): OnbProgress | null {
  // No bar on screen 1.
  if (s === 'welcome') return null;
  const act = ACT_ORDER.find((a) => ACTS[a].includes(s));
  if (!act) return null;
  const applies = (x: ScreenId): boolean => {
    if (!d) return x === 'account' ? !ctx.hasSession : true;
    return isApplicable(x, d, ctx) && !(x === 'ratings' && d.fromSite);
  };
  const list = ACTS[act].filter((x) => x === s || applies(x));
  return {
    act,
    actNumber: act === 'see' ? 1 : act === 'choose' ? 2 : 3,
    step: list.indexOf(s) + 1,
    steps: list.length,
  };
}

/** Sign-in buttons of the account screen, top to bottom. */
export function accountButtons(ctx: FlowCtx): ('apple' | 'google' | 'email')[] {
  if (ctx.platform === 'ios' && ctx.appleEnabled) return ['apple', 'email'];
  if (ctx.platform === 'android' && ctx.googleEnabled) return ['google', 'email'];
  return ['email'];
}
