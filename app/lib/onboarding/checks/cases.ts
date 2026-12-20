/**
 * Table of cases for the onboarding core. Typed against the real functions,
 * so `npx tsc --noEmit` checks their shape with the rest of the app;
 * `run.ts` executes them. Never imported by the app.
 *
 * Expected values are written by hand from the specification, not computed.
 */
import type { OnbGateDecision, OnbGateInput } from '../core/gate';
import type { FlowCtx, OnbProgress } from '../core/machine';
import type { MirrorLine } from '../core/mirror';
import type { ReferrerResult } from '../core/referrerParse';
import type { ReasonKey, SuggestInput } from '../core/suggest';
import type { AreaId, OnbBestTime, OnbDraft, OnbPayloadV1, RhythmId, ScreenId } from '../core/types';

type Ratings = Record<AreaId, number>;

function R(health: number, body: number, mind: number, wealth: number, bonds: number, craft: number): Ratings {
  return { health, body, mind, wealth, bonds, craft };
}

/** The deck's first worked example. Lowest: bonds. Highest: craft. */
const MIXED = R(4, 3, 2.5, 3, 1.5, 4.5);
const EQUAL = R(3, 3, 3, 3, 3, 3);

const OUT: FlowCtx = { platform: 'ios', hasSession: false, appleEnabled: true, googleEnabled: false };
const IN: FlowCtx = { ...OUT, hasSession: true };

const PLAN_2 = {
  offered: ['contemplate_meditate_10', 'circle_meet_in_person', 'dexterity_balance'],
  ticked: ['contemplate_meditate_10', 'circle_meet_in_person'],
};
const PLAN_0 = { offered: ['contemplate_meditate_10', 'circle_meet_in_person', 'dexterity_balance'], ticked: [] };

/** Everything the save needs, one chosen area. */
const ANSWERED: Partial<OnbDraft> = {
  motive: 'plan',
  ratings: MIXED,
  norte: { areas: ['mind'], targets: { mind: 3.5 }, want: {} },
  rhythm: 'early',
  count: 3,
  plan: PLAN_2,
};

/* ------------------------------------------------------------------ machine */

export interface MachineCase {
  name: string;
  draft: Partial<OnbDraft>;
  ctx: FlowCtx;
  from: ScreenId;
  next: ScreenId | null;
  prev: ScreenId | null;
}

export const MACHINE_CASES: MachineCase[] = [
  { name: '1 empty draft', draft: {}, ctx: OUT, from: 'welcome', next: 'motive', prev: null },
  { name: '2 motive plan', draft: { motive: 'plan' }, ctx: OUT, from: 'motive', next: 'ratings', prev: 'welcome' },
  {
    name: '3 site ratings: screen 3 skipped',
    draft: { fromSite: true, motive: 'plan', ratings: MIXED },
    ctx: OUT,
    from: 'motive',
    next: 'mirror',
    prev: 'welcome',
  },
  {
    name: '4 site ratings: mirror goes back to motive',
    draft: { fromSite: true, motive: 'plan', ratings: MIXED },
    ctx: OUT,
    from: 'mirror',
    next: 'closer',
    prev: 'motive',
  },
  { name: '5 six equal ratings skip closer', draft: { motive: 'plan', ratings: EQUAL }, ctx: OUT, from: 'mirror', next: 'areas', prev: 'ratings' },
  { name: '6 looking skips closer', draft: { motive: 'looking', ratings: MIXED }, ctx: OUT, from: 'mirror', next: 'areas', prev: 'ratings' },
  { name: '7 plan, mixed ratings', draft: { motive: 'plan', ratings: MIXED }, ctx: OUT, from: 'mirror', next: 'closer', prev: 'ratings' },
  { name: '8 looking skips want', draft: { motive: 'looking', ratings: MIXED }, ctx: OUT, from: 'areas', next: 'why', prev: 'mirror' },
  { name: '9 plan: want after areas', draft: { motive: 'plan', ratings: MIXED }, ctx: OUT, from: 'areas', next: 'want', prev: 'closer' },
  { name: '10 plan, six equal', draft: { motive: 'plan', ratings: EQUAL }, ctx: OUT, from: 'areas', next: 'want', prev: 'mirror' },
  { name: '11 nothing ticked skips the vote', draft: { ...ANSWERED, plan: PLAN_0 }, ctx: OUT, from: 'result', next: 'account', prev: 'rhythm' },
  { name: '12 two ticked', draft: ANSWERED, ctx: OUT, from: 'result', next: 'vote', prev: 'rhythm' },
  { name: '13 two ticked, session: no account screen', draft: ANSWERED, ctx: IN, from: 'vote', next: 'save', prev: 'result' },
  { name: '14 nothing ticked, session', draft: { ...ANSWERED, plan: PLAN_0 }, ctx: IN, from: 'result', next: 'save', prev: 'rhythm' },
  { name: '15 save', draft: ANSWERED, ctx: IN, from: 'save', next: 'mood', prev: null },
  { name: '16 mood', draft: ANSWERED, ctx: IN, from: 'mood', next: 'closing', prev: null },
  { name: '17 closing', draft: ANSWERED, ctx: IN, from: 'closing', next: null, prev: 'mood' },
  { name: 'account goes back to the vote', draft: ANSWERED, ctx: OUT, from: 'account', next: 'save', prev: 'vote' },
  { name: 'account goes back to the result when nothing is ticked', draft: { ...ANSWERED, plan: PLAN_0 }, ctx: OUT, from: 'account', next: 'save', prev: 'result' },
  { name: 'site path: ratings (opened by the edit link) goes back to motive', draft: { fromSite: true, motive: 'plan', ratings: MIXED }, ctx: OUT, from: 'ratings', next: 'mirror', prev: 'motive' },
];

export interface ResumeCase {
  name: string;
  draft: Partial<OnbDraft> | null;
  ctx: FlowCtx;
  post: 'mood' | 'closing' | null;
  resume: ScreenId;
}

export const RESUME_CASES: ResumeCase[] = [
  { name: '18 saved screen no longer applies (want, motive now looking)', draft: { screen: 'want', motive: 'looking', ratings: MIXED }, ctx: OUT, post: null, resume: 'why' },
  { name: '19 saved screen is save, no session', draft: { ...ANSWERED, screen: 'save' }, ctx: OUT, post: null, resume: 'account' },
  { name: '20 session before the account step', draft: { ...ANSWERED, plan: null, screen: 'rhythm' }, ctx: IN, post: null, resume: 'rhythm' },
  { name: '21 post closing', draft: null, ctx: IN, post: 'closing', resume: 'closing' },
  { name: 'post mood wins over a draft', draft: { ...ANSWERED, screen: 'vote' }, ctx: IN, post: 'mood', resume: 'mood' },
  { name: 'no draft', draft: null, ctx: OUT, post: null, resume: 'welcome' },
  { name: 'plain resume at the saved screen', draft: { motive: 'plan', ratings: MIXED, screen: 'closer' }, ctx: OUT, post: null, resume: 'closer' },
  {
    name: 'FL-B1 session, account reached, plan missing: result, never save',
    draft: { ...ANSWERED, plan: null, screen: 'account', account: { reached: true, method: 'google', pendingEmail: null, uid: null } },
    ctx: IN,
    post: null,
    resume: 'result',
  },
  {
    name: 'session, account reached, complete: save',
    draft: { ...ANSWERED, screen: 'account', account: { reached: true, method: 'email', pendingEmail: null, uid: null } },
    ctx: IN,
    post: null,
    resume: 'save',
  },
  { name: 'session, saved screen is save, complete: save', draft: { ...ANSWERED, screen: 'save' }, ctx: IN, post: null, resume: 'save' },
  { name: 'session, saved screen is account (not applicable with a session): save', draft: { ...ANSWERED, screen: 'account' }, ctx: IN, post: null, resume: 'save' },
  { name: 'session, saved screen is save, ratings missing: ratings', draft: { motive: 'plan', screen: 'save' }, ctx: IN, post: null, resume: 'ratings' },
];

export interface ButtonsCase {
  name: string;
  ctx: FlowCtx;
  buttons: ('apple' | 'google' | 'email')[];
}

export const BUTTONS_CASES: ButtonsCase[] = [
  { name: 'iOS, Apple on', ctx: { platform: 'ios', hasSession: false, appleEnabled: true, googleEnabled: true }, buttons: ['apple', 'email'] },
  { name: 'iOS, Apple off', ctx: { platform: 'ios', hasSession: false, appleEnabled: false, googleEnabled: true }, buttons: ['email'] },
  { name: 'Android, Google available', ctx: { platform: 'android', hasSession: false, appleEnabled: false, googleEnabled: true }, buttons: ['google', 'email'] },
  { name: 'Android without the Google client id', ctx: { platform: 'android', hasSession: false, appleEnabled: false, googleEnabled: false }, buttons: ['email'] },
  { name: 'web', ctx: { platform: 'web', hasSession: false, appleEnabled: true, googleEnabled: true }, buttons: ['email'] },
];

export interface ProgressCase {
  name: string;
  draft: Partial<OnbDraft> | null;
  ctx: FlowCtx;
  screen: ScreenId;
  progress: OnbProgress | null;
}

export const PROGRESS_CASES: ProgressCase[] = [
  { name: 'no bar on welcome', draft: {}, ctx: OUT, screen: 'welcome', progress: null },
  { name: 'full path on mirror', draft: { motive: 'plan', ratings: MIXED }, ctx: OUT, screen: 'mirror', progress: { act: 'see', actNumber: 1, step: 3, steps: 4 } },
  { name: 'short path on mirror', draft: { motive: 'looking', ratings: MIXED }, ctx: OUT, screen: 'mirror', progress: { act: 'see', actNumber: 1, step: 3, steps: 3 } },
  { name: 'site path on mirror', draft: { fromSite: true, motive: 'plan', ratings: MIXED }, ctx: OUT, screen: 'mirror', progress: { act: 'see', actNumber: 1, step: 2, steps: 3 } },
  { name: 'site path, ratings opened by the edit link still counts itself', draft: { fromSite: true, motive: 'plan', ratings: MIXED }, ctx: OUT, screen: 'ratings', progress: { act: 'see', actNumber: 1, step: 2, steps: 4 } },
  { name: 'full path on result', draft: ANSWERED, ctx: OUT, screen: 'result', progress: { act: 'choose', actNumber: 2, step: 5, steps: 5 } },
  { name: 'short path on result', draft: { ...ANSWERED, motive: 'looking' }, ctx: OUT, screen: 'result', progress: { act: 'choose', actNumber: 2, step: 4, steps: 4 } },
  { name: 'account, signed out, two ticked', draft: ANSWERED, ctx: OUT, screen: 'account', progress: { act: 'practice', actNumber: 3, step: 2, steps: 5 } },
  { name: 'account, nothing ticked', draft: { ...ANSWERED, plan: PLAN_0 }, ctx: OUT, screen: 'account', progress: { act: 'practice', actNumber: 3, step: 1, steps: 4 } },
  { name: 'after the save there is no draft: mood with a session', draft: null, ctx: IN, screen: 'mood', progress: { act: 'practice', actNumber: 3, step: 3, steps: 4 } },
  { name: 'after the save there is no draft: closing with a session', draft: null, ctx: IN, screen: 'closing', progress: { act: 'practice', actNumber: 3, step: 4, steps: 4 } },
];

/* ------------------------------------------------------------------ suggest */

export interface SuggestCase {
  name: string;
  input: SuggestInput;
  ids: string[];
  reasons?: ReasonKey[];
}

const MEDITATE = 'contemplate_meditate_10';
const CIRCLE = 'circle_meet_in_person';
const ROMANCE = 'romance_intentional_date';
const BALANCE = 'dexterity_balance';
const CAREER = 'career_skill_30min';
const SLEEP = 'sleep_no_phone_22';
const BUILD = 'build_30min_project';

const ROMANCE_SUB = { area: 'bonds', choice: 'romance' } as const;
const BOTH = { area: 'bonds', choice: 'both' } as const;

/**
 * MIXED = health 4, body 3, mind 2.5, wealth 3, bonds 1.5, craft 4.5.
 * One chosen area (mind): mind, then the rest by rating: bonds, body, wealth, health, craft.
 * Two chosen areas (mind, bonds): bonds, mind, then body, wealth, health, craft.
 */
export const SUGGEST_CASES: SuggestCase[] = [
  // One chosen area × closer null, a sub-area, "both" × count 1, 3, 5.
  { name: 'one area, no closer, 1', input: { ratings: MIXED, closer: null, norteAreas: ['mind'], count: 1 }, ids: [MEDITATE], reasons: ['chosenOnly'] },
  { name: 'one area, no closer, 3', input: { ratings: MIXED, closer: null, norteAreas: ['mind'], count: 3 }, ids: [MEDITATE, CIRCLE, BALANCE], reasons: ['chosenOnly', 'lowestArea', 'filler'] },
  { name: 'one area, no closer, 5', input: { ratings: MIXED, closer: null, norteAreas: ['mind'], count: 5 }, ids: [MEDITATE, CIRCLE, BALANCE, CAREER, SLEEP], reasons: ['chosenOnly', 'lowestArea', 'filler', 'filler', 'filler'] },
  { name: 'one area, closer romance, 1', input: { ratings: MIXED, closer: ROMANCE_SUB, norteAreas: ['mind'], count: 1 }, ids: [MEDITATE] },
  { name: 'one area, closer romance, 3', input: { ratings: MIXED, closer: ROMANCE_SUB, norteAreas: ['mind'], count: 3 }, ids: [MEDITATE, ROMANCE, BALANCE], reasons: ['chosenOnly', 'closerSub', 'filler'] },
  { name: 'one area, closer romance, 5', input: { ratings: MIXED, closer: ROMANCE_SUB, norteAreas: ['mind'], count: 5 }, ids: [MEDITATE, ROMANCE, BALANCE, CAREER, SLEEP] },
  { name: 'one area, closer both, 1', input: { ratings: MIXED, closer: BOTH, norteAreas: ['mind'], count: 1 }, ids: [MEDITATE] },
  { name: 'one area, closer both, 3', input: { ratings: MIXED, closer: BOTH, norteAreas: ['mind'], count: 3 }, ids: [MEDITATE, CIRCLE, ROMANCE], reasons: ['chosenOnly', 'closerBoth', 'closerBoth'] },
  { name: 'one area, closer both, 5', input: { ratings: MIXED, closer: BOTH, norteAreas: ['mind'], count: 5 }, ids: [MEDITATE, CIRCLE, ROMANCE, BALANCE, CAREER] },
  // Two chosen areas.
  { name: 'two areas, no closer, 1', input: { ratings: MIXED, closer: null, norteAreas: ['mind', 'bonds'], count: 1 }, ids: [CIRCLE], reasons: ['chosenArea'] },
  { name: 'two areas, no closer, 3', input: { ratings: MIXED, closer: null, norteAreas: ['mind', 'bonds'], count: 3 }, ids: [CIRCLE, MEDITATE, BALANCE], reasons: ['chosenArea', 'chosenArea', 'filler'] },
  { name: 'two areas, no closer, 5', input: { ratings: MIXED, closer: null, norteAreas: ['mind', 'bonds'], count: 5 }, ids: [CIRCLE, MEDITATE, BALANCE, CAREER, SLEEP] },
  { name: 'two areas, closer romance, 1', input: { ratings: MIXED, closer: ROMANCE_SUB, norteAreas: ['mind', 'bonds'], count: 1 }, ids: [ROMANCE], reasons: ['closerSub'] },
  { name: 'two areas, closer romance, 3', input: { ratings: MIXED, closer: ROMANCE_SUB, norteAreas: ['mind', 'bonds'], count: 3 }, ids: [ROMANCE, MEDITATE, BALANCE] },
  { name: 'two areas, closer romance, 5', input: { ratings: MIXED, closer: ROMANCE_SUB, norteAreas: ['mind', 'bonds'], count: 5 }, ids: [ROMANCE, MEDITATE, BALANCE, CAREER, SLEEP] },
  { name: 'two areas, closer both, 1 (one slot: no second practice)', input: { ratings: MIXED, closer: BOTH, norteAreas: ['mind', 'bonds'], count: 1 }, ids: [CIRCLE], reasons: ['closerBoth'] },
  { name: 'two areas, closer both, 3', input: { ratings: MIXED, closer: BOTH, norteAreas: ['mind', 'bonds'], count: 3 }, ids: [CIRCLE, ROMANCE, MEDITATE], reasons: ['closerBoth', 'closerBoth', 'chosenArea'] },
  { name: 'two areas, closer both, 5', input: { ratings: MIXED, closer: BOTH, norteAreas: ['mind', 'bonds'], count: 5 }, ids: [CIRCLE, ROMANCE, MEDITATE, BALANCE, CAREER] },
  // Romance is never offered by default, even when bonds is the one chosen area and five are asked for.
  { name: 'bonds chosen, no closer, 5: romance absent', input: { ratings: MIXED, closer: null, norteAreas: ['bonds'], count: 5 }, ids: [CIRCLE, MEDITATE, BALANCE, CAREER, SLEEP], reasons: ['chosenOnly', 'filler', 'filler', 'filler', 'filler'] },
  { name: 'bonds chosen, closer circle, 5: romance absent', input: { ratings: MIXED, closer: { area: 'bonds', choice: 'circle' }, norteAreas: ['bonds'], count: 5 }, ids: [CIRCLE, MEDITATE, BALANCE, CAREER, SLEEP], reasons: ['closerSub', 'filler', 'filler', 'filler', 'filler'] },
  // "Both" with no slot left for the second practice.
  { name: 'closer both, the closer area takes the last slot', input: { ratings: MIXED, closer: BOTH, norteAreas: ['mind', 'craft'], count: 3 }, ids: [MEDITATE, BUILD, CIRCLE], reasons: ['chosenArea', 'chosenArea', 'closerBoth'] },
  // Ties follow the area order; tied lowest areas give "lowestTied", except when all six are tied (S10-2):
  // there is no lowest area then, and "among your lowest ratings" would contradict the mirror.
  { name: 'tied chosen areas keep the area order', input: { ratings: EQUAL, closer: null, norteAreas: ['craft', 'body'], count: 3 }, ids: [BALANCE, BUILD, SLEEP], reasons: ['chosenArea', 'chosenArea', 'filler'] },
  { name: 'six equal ratings, one area, 5: no card speaks of a lowest rating', input: { ratings: R(5, 5, 5, 5, 5, 5), closer: null, norteAreas: ['health'], count: 5 }, ids: [SLEEP, BALANCE, MEDITATE, CAREER, CIRCLE], reasons: ['chosenOnly', 'filler', 'filler', 'filler', 'filler'] },
  { name: 'three lowest areas tied (not all six) keep lowestTied', input: { ratings: R(2, 2, 2, 4, 4, 4), closer: null, norteAreas: ['wealth'], count: 3 }, ids: [CAREER, SLEEP, BALANCE], reasons: ['chosenOnly', 'lowestTied', 'lowestTied'] },
  { name: 'two lowest areas tied', input: { ratings: R(2, 2, 3, 4, 4, 5), closer: null, norteAreas: ['mind'], count: 3 }, ids: [MEDITATE, SLEEP, BALANCE], reasons: ['chosenOnly', 'lowestTied', 'lowestTied'] },
  // The sub-area picked on screen 5 comes first inside its area, whatever the size.
  { name: 'closer nutrition puts the larger practice first', input: { ratings: R(1, 3, 3, 3, 3, 3), closer: { area: 'health', choice: 'nutrition' }, norteAreas: ['health'], count: 1 }, ids: ['nutrition_no_ultraprocessed'], reasons: ['closerSub'] },
];

export interface SwapCase {
  name: string;
  id: string;
  offered: string[];
  target: string | null;
}

export const SWAP_CASES: SwapCase[] = [
  { name: 'the other practice of the area', id: CIRCLE, offered: [CIRCLE, MEDITATE], target: ROMANCE },
  { name: 'already offered: no swap', id: CIRCLE, offered: [CIRCLE, ROMANCE, MEDITATE], target: null },
  { name: 'swap back', id: ROMANCE, offered: [ROMANCE, MEDITATE], target: CIRCLE },
  { name: 'unknown id', id: 'nope', offered: [], target: null },
];

/** Reason of a practice swapped in by hand: recomputed, it is no longer "closerSub". */
export const REASON_CASES: { name: string; id: string; input: Pick<SuggestInput, 'ratings' | 'closer' | 'norteAreas'>; reason: ReasonKey }[] = [
  { name: 'circle swapped in after closer romance, bonds not chosen', id: CIRCLE, input: { ratings: MIXED, closer: ROMANCE_SUB, norteAreas: ['mind'] }, reason: 'lowestArea' },
  { name: 'romance swapped in, no closer, bonds chosen with another', id: ROMANCE, input: { ratings: MIXED, closer: null, norteAreas: ['mind', 'bonds'] }, reason: 'chosenArea' },
  { name: 'unknown id', id: 'nope', input: { ratings: MIXED, closer: null, norteAreas: ['mind'] }, reason: 'filler' },
];

const ALL = [true, true, true, true, true, true, true];
const NEVER = [false, false, false, false, false, false, false];
/** Index = weekday, 0 = Sunday. */
const MON_WED_FRI = [false, true, false, true, false, true, false];
const WED_SAT = [false, false, false, true, false, false, true];

/** All 12 practices × 7 weekdays: `mark[w]` = can be the first vote on weekday w; `tomorrow[w]` = on Today when tomorrow is weekday w. */
export const WEEKDAY_TABLE: { id: string; mark: boolean[]; tomorrow: boolean[] }[] = [
  { id: 'sleep_no_phone_22', mark: ALL, tomorrow: ALL },
  { id: 'movement_strength_3x', mark: MON_WED_FRI, tomorrow: MON_WED_FRI },
  { id: 'contemplate_meditate_10', mark: ALL, tomorrow: ALL },
  { id: 'learn_read_20min', mark: ALL, tomorrow: ALL },
  { id: 'nutrition_no_ultraprocessed', mark: ALL, tomorrow: NEVER },
  { id: 'circle_meet_in_person', mark: ALL, tomorrow: NEVER },
  { id: 'career_skill_30min', mark: ALL, tomorrow: ALL },
  { id: 'dexterity_balance', mark: ALL, tomorrow: ALL },
  { id: 'money_review_budget', mark: ALL, tomorrow: NEVER },
  { id: 'romance_intentional_date', mark: ALL, tomorrow: NEVER },
  { id: 'build_30min_project', mark: ALL, tomorrow: ALL },
  { id: 'play_sport_1h', mark: WED_SAT, tomorrow: WED_SAT },
];

export const SMALLEST_CASES: { name: string; ids: string[]; weekday: number; id: string | null }[] = [
  { name: 'the lowest rank wins', ids: [SLEEP, 'movement_strength_3x', MEDITATE], weekday: 1, id: MEDITATE },
  { name: 'a fixed-weekday practice on another day cannot be marked', ids: ['movement_strength_3x'], weekday: 2, id: null },
  { name: 'the same practice on its day', ids: ['movement_strength_3x'], weekday: 1, id: 'movement_strength_3x' },
  { name: 'the unmarkable row is skipped', ids: ['movement_strength_3x', 'nutrition_no_ultraprocessed'], weekday: 2, id: 'nutrition_no_ultraprocessed' },
  { name: 'two fixed-weekday practices on Wednesday', ids: ['movement_strength_3x', 'play_sport_1h'], weekday: 3, id: 'play_sport_1h' },
  { name: 'empty list', ids: [], weekday: 0, id: null },
];

/** Inside an area the default order is ascending size rank. */
export const AREA_ORDER_CASES: { area: AreaId; ids: [string, string] }[] = [
  { area: 'health', ids: ['sleep_no_phone_22', 'nutrition_no_ultraprocessed'] },
  { area: 'body', ids: ['dexterity_balance', 'movement_strength_3x'] },
  { area: 'mind', ids: ['contemplate_meditate_10', 'learn_read_20min'] },
  { area: 'wealth', ids: ['career_skill_30min', 'money_review_budget'] },
  { area: 'bonds', ids: ['circle_meet_in_person', 'romance_intentional_date'] },
  { area: 'craft', ids: ['build_30min_project', 'play_sport_1h'] },
];

/* ------------------------------------------------------------------- mirror */

export interface MirrorCase {
  name: string;
  ratings: Ratings;
  lines: MirrorLine[];
}

/** The nine worked examples of the copy deck, section 3.5, in its order. */
export const MIRROR_CASES: MirrorCase[] = [
  { name: '1 two highest (top + second), one lowest', ratings: R(4, 3, 2.5, 3, 1.5, 4.5), lines: [{ key: 'topTwo', params: { a: 'health', b: 'craft' } }, { key: 'lowOne', params: { a: 'bonds' } }, { key: 'tail.mixed' }] },
  { name: '2 all equal', ratings: R(3, 3, 3, 3, 3, 3), lines: [{ key: 'allEqual', params: { score: 3 } }, { key: 'tail.equal' }] },
  { name: '3 all zero', ratings: R(0, 0, 0, 0, 0, 0), lines: [{ key: 'allZero' }, { key: 'tail.zero' }] },
  { name: '4 low overall', ratings: R(2, 1, 1.5, 1, 0.5, 2), lines: [{ key: 'topTwo', params: { a: 'health', b: 'craft' } }, { key: 'lowOne', params: { a: 'bonds' } }, { key: 'tail.low' }] },
  { name: '5 high overall, two lowest tied', ratings: R(5, 4.5, 4, 4, 4.5, 5), lines: [{ key: 'topTwo', params: { a: 'health', b: 'craft' } }, { key: 'lowTwo', params: { a: 'mind', b: 'wealth', score: 4 } }, { key: 'tail.high' }] },
  { name: '6 one area above five equal', ratings: R(4, 2, 2, 2, 2, 2), lines: [{ key: 'topOne', params: { a: 'health' } }, { key: 'othersEqual', params: { score: 2 } }, { key: 'tail.mixed' }] },
  { name: '7 one zero below five equal', ratings: R(4, 4, 4, 4, 0, 4), lines: [{ key: 'zeroOne', params: { a: 'bonds' } }, { key: 'othersEqual', params: { score: 4 } }, { key: 'tail.mixed' }] },
  { name: '8 single high area, two lowest tied', ratings: R(4.5, 3, 3, 3, 1, 1), lines: [{ key: 'topOne', params: { a: 'health' } }, { key: 'lowTwo', params: { a: 'bonds', b: 'craft', score: 1 } }, { key: 'tail.mixed' }] },
  { name: '9 three at the top, three zeros', ratings: R(3, 3, 3, 0, 0, 0), lines: [{ key: 'topMany', params: { n: 3, score: 3 } }, { key: 'zeroMany', params: { n: 3 } }, { key: 'tail.mixed' }] },
];

/** The branches the nine examples do not reach. */
export const MIRROR_EXTRA_CASES: MirrorCase[] = [
  { name: 'M3 with zeros: one area above five zeros', ratings: R(0, 0, 3, 0, 0, 0), lines: [{ key: 'topOne', params: { a: 'mind' } }, { key: 'othersZero' }, { key: 'tail.mixed' }] },
  { name: 'M4 without zero: one area below five equal', ratings: R(5, 5, 5, 4, 5, 5), lines: [{ key: 'lowOne', params: { a: 'wealth' } }, { key: 'othersEqual', params: { score: 5 } }, { key: 'tail.high' }] },
  { name: 'two zeros', ratings: R(0, 3, 4, 5, 0, 2), lines: [{ key: 'topTwo', params: { a: 'mind', b: 'wealth' } }, { key: 'zeroTwo', params: { a: 'health', b: 'bonds' } }, { key: 'tail.mixed' }] },
  { name: 'many lowest, not zero', ratings: R(1, 1, 1, 2, 2, 1), lines: [{ key: 'topTwo', params: { a: 'wealth', b: 'bonds' } }, { key: 'lowMany', params: { n: 4, score: 1 } }, { key: 'tail.low' }] },
  { name: 'two at the top by a tie', ratings: R(2, 5, 3, 5, 1, 4), lines: [{ key: 'topTwo', params: { a: 'body', b: 'wealth' } }, { key: 'lowOne', params: { a: 'bonds' } }, { key: 'tail.mixed' }] },
  { name: 'a missing rating gives nothing', ratings: { health: 3, body: 3, mind: 3, wealth: 3, bonds: 3 } as Ratings, lines: [] },
];

/* ----------------------------------------------------------------- referrer */

export interface ReferrerCase {
  name: string;
  raw: string;
  /** ISO moment standing for "today". */
  today: string;
  maxAgeDays: number;
  result: ReferrerResult;
}

/** Map 06's example: ratings 2.5, 1.5, 3.5, 2, 5, 1; day 356 = 2026-12-23. */
const PV = '1.5374a2.9w.yt07.k';
const PV_RATINGS = R(2.5, 1.5, 3.5, 2, 5, 1);

export const REFERRER_CASES: ReferrerCase[] = [
  { name: "map 06's example on its day", raw: `utm_source=site&utm_medium=comece&pv=${PV}`, today: '2026-12-23T12:00:00Z', maxAgeDays: 7, result: { ok: true, ratings: PV_RATINGS } },
  { name: '7 days old is still valid', raw: `utm_source=site&utm_medium=comece&pv=${PV}`, today: '2026-12-30T12:00:00Z', maxAgeDays: 7, result: { ok: true, ratings: PV_RATINGS } },
  { name: '8 days old is expired', raw: `utm_source=site&utm_medium=comece&pv=${PV}`, today: '2026-12-31T12:00:00Z', maxAgeDays: 7, result: { ok: false, why: 'expired' } },
  { name: 'one day ahead is tolerated (time zones)', raw: `pv=${PV}`, today: '2026-12-22T23:00:00Z', maxAgeDays: 7, result: { ok: true, ratings: PV_RATINGS } },
  { name: 'a future day', raw: `pv=${PV}`, today: '2026-12-21T12:00:00Z', maxAgeDays: 7, result: { ok: false, why: 'future' } },
  { name: 'wrong checksum', raw: 'utm_source=site&utm_medium=comece&pv=1.5374a2.9w.yt07.j', today: '2026-12-23T12:00:00Z', maxAgeDays: 7, result: { ok: false, why: 'checksum' } },
  { name: 'one rating altered, checksum kept', raw: 'pv=1.5474a2.9w.yt07.k', today: '2026-12-23T12:00:00Z', maxAgeDays: 7, result: { ok: false, why: 'checksum' } },
  { name: 'extra keys, pv first', raw: `pv=${PV}&utm_medium=comece&utm_source=site&gclid=abc123`, today: '2026-12-23T12:00:00Z', maxAgeDays: 7, result: { ok: true, ratings: PV_RATINGS } },
  { name: 'extra keys, pv in the middle', raw: `foo=bar&utm_source=site&pv=${PV}&utm_campaign=x`, today: '2026-12-23T12:00:00Z', maxAgeDays: 7, result: { ok: true, ratings: PV_RATINGS } },
  { name: 'value still URL-encoded', raw: 'utm_source=site&pv=1%2E5374a2%2E9w%2Eyt07%2Ek', today: '2026-12-23T12:00:00Z', maxAgeDays: 7, result: { ok: true, ratings: PV_RATINGS } },
  { name: 'organic install', raw: 'utm_source=google-play&utm_medium=organic', today: '2026-12-23T12:00:00Z', maxAgeDays: 7, result: { ok: false, why: 'absent' } },
  { name: 'empty string', raw: '', today: '2026-12-23T12:00:00Z', maxAgeDays: 7, result: { ok: false, why: 'absent' } },
  { name: 'a key that only ends in pv', raw: `xpv=${PV}`, today: '2026-12-23T12:00:00Z', maxAgeDays: 7, result: { ok: false, why: 'absent' } },
  { name: 'unknown version', raw: 'pv=2.5374a2.9w.yt07.k', today: '2026-12-23T12:00:00Z', maxAgeDays: 7, result: { ok: false, why: 'format' } },
  { name: 'a symbol outside the rating alphabet', raw: 'pv=1.5374b2.9w.yt07.k', today: '2026-12-23T12:00:00Z', maxAgeDays: 7, result: { ok: false, why: 'format' } },
  { name: 'empty value', raw: 'pv=', today: '2026-12-23T12:00:00Z', maxAgeDays: 7, result: { ok: false, why: 'format' } },
  { name: 'all zeros', raw: 'pv=1.000000.a4.a.m', today: '2026-12-31T12:00:00Z', maxAgeDays: 7, result: { ok: true, ratings: R(0, 0, 0, 0, 0, 0) } },
  { name: 'all fives', raw: 'pv=1.aaaaaa.14.site.r', today: '2026-02-10T12:00:00Z', maxAgeDays: 7, result: { ok: true, ratings: R(5, 5, 5, 5, 5, 5) } },
];

/* --------------------------------------------------------------------- gate */

export interface GateCase {
  name: string;
  input: OnbGateInput;
  decision: OnbGateDecision;
}

const U = 'user-a';
const OTHER = 'user-b';

const NEW_INSTALL: OnbGateInput['device'] = { variant: 'new', hadSession: false, passed: [], saved: null, post: null };
/** A new-flow device after its first session. */
const SEEN: OnbGateInput['device'] = { variant: 'new', hadSession: true, passed: [], saved: null, post: null };
const RETURNING: OnbGateInput['device'] = { variant: null, hadSession: true, passed: [], saved: null, post: null };
/** A new-flow device where the gate already let account U through to the normal app. */
const PASSED: OnbGateInput['device'] = { ...SEEN, passed: [U] };

function savedAs(outcome: 'applied' | 'updated' | 'kept' | 'deferred', tourStamped: boolean, uid: string = U): NonNullable<OnbGateInput['device']['saved']> {
  return { uid, outcome, voted: outcome === 'applied', tourStamped, at: '2026-12-23T12:00:00.000Z' };
}

function draftAt(over: { reached?: boolean; uid?: string | null; deferred?: boolean }): NonNullable<OnbGateInput['draft']> {
  return {
    account: { reached: over.reached ?? false, method: null, pendingEmail: null, uid: over.uid ?? null },
    save: { failures: over.deferred ? 2 : 0, deferred: over.deferred ?? false, existing: false },
  };
}

function signedOut(over: Partial<OnbGateInput>): OnbGateInput {
  return { flagOn: true, device: NEW_INSTALL, draft: null, isAuthenticated: false, userId: null, freshAccount: false, draftSaveable: false, deferredStale: false, devForce: false, ...over };
}

function signedIn(over: Partial<OnbGateInput>): OnbGateInput {
  return { flagOn: true, device: SEEN, draft: null, isAuthenticated: true, userId: U, freshAccount: false, draftSaveable: false, deferredStale: false, devForce: false, ...over };
}

function decision(target: 'flow' | 'none', over?: Partial<OnbGateDecision>): OnbGateDecision {
  return { target, holdOldTour: false, discardDraft: false, adoptDraft: false, ...over };
}

/** Every row of truth table 2.6 that the pure function decides. */
export const GATE_CASES: GateCase[] = [
  { name: 'row 1: first install, flag on, variant new', input: signedOut({}), decision: decision('flow') },
  { name: 'row 2: returning device, no session', input: signedOut({ device: RETURNING }), decision: decision('none') },
  { name: 'row 3: no session, draft in progress', input: signedOut({ draft: draftAt({}) }), decision: decision('flow') },
  { name: 'rows 4, 4b: login pushed from the flow, still signed out', input: signedOut({ draft: draftAt({ reached: true }) }), decision: decision('flow') },
  { name: 'row 5: session appears, draft at the account step', input: signedIn({ draft: draftAt({ reached: true }), draftSaveable: true }), decision: decision('flow') },
  { name: 'row 5: the same on a brand-new account', input: signedIn({ draft: draftAt({ reached: true }), draftSaveable: true, freshAccount: true }), decision: decision('flow') },
  { name: 'row 5b: fresh account before the account step: adopt', input: signedIn({ draft: draftAt({}), freshAccount: true }), decision: decision('flow', { adoptDraft: true }) },
  { name: 'row 5b later: adopted draft stays in the flow when the account is no longer fresh', input: signedIn({ draft: draftAt({ uid: U }) }), decision: decision('flow') },
  { name: 'row 5d: fresh account, no draft, new-flow device: adopt', input: signedIn({ freshAccount: true }), decision: decision('flow', { adoptDraft: true }) },
  { name: 'row 5d does not apply to an old-variant device', input: signedIn({ freshAccount: true, device: { ...SEEN, variant: 'old' } }), decision: decision('none') },
  { name: 'row 5d does not apply to a device that was never assigned', input: signedIn({ freshAccount: true, device: RETURNING }), decision: decision('none') },
  { name: 'row 5d does not apply once something was saved here', input: signedIn({ freshAccount: true, device: { ...SEEN, saved: savedAs('applied', true) } }), decision: decision('none') },
  { name: 'row 5c: older account, incomplete draft: discard', input: signedIn({ draft: draftAt({}) }), decision: decision('none', { discardDraft: true }) },
  { name: 'row 5e: older account, complete draft: save step, adopt', input: signedIn({ draft: draftAt({}), draftSaveable: true }), decision: decision('flow', { adoptDraft: true }) },
  { name: 'row 6: mood or closing pending', input: signedIn({ device: { ...SEEN, saved: savedAs('applied', false), post: { uid: U, screen: 'mood', motive: 'plan', voted: true, kept: null, area: 'mind', opensTomorrow: true, voteDropped: false } } }), decision: decision('flow', { holdOldTour: true }) },
  { name: "row 6 does not apply to another account's post", input: signedIn({ userId: OTHER, device: { ...SEEN, saved: savedAs('applied', false), post: { uid: U, screen: 'closing', motive: null, voted: false, kept: null, area: 'mind', opensTomorrow: false, voteDropped: false } } }), decision: decision('none') },
  { name: 'row 7: flow finished, tour not stamped yet: hold', input: signedIn({ device: { ...SEEN, saved: savedAs('applied', false) } }), decision: decision('none', { holdOldTour: true }) },
  { name: 'row 7 after the stamp', input: signedIn({ device: { ...SEEN, saved: savedAs('applied', true) } }), decision: decision('none') },
  { name: 'row 8: session without draft, old tour as today', input: signedIn({ device: RETURNING }), decision: decision('none') },
  { name: 'row 9: flag off, signed out', input: signedOut({ flagOn: false }), decision: decision('none') },
  { name: 'row 9: share assigned old', input: signedOut({ device: { ...NEW_INSTALL, variant: 'old' } }), decision: decision('none') },
  { name: 'row 9: flag off, fresh account', input: signedIn({ flagOn: false, freshAccount: true }), decision: decision('none') },
  { name: 'row 9b: flag switched off mid-flow, signed out', input: signedOut({ flagOn: false, draft: draftAt({}) }), decision: decision('none') },
  { name: 'flag off, account created, save not acknowledged: old flow', input: signedIn({ flagOn: false, draft: draftAt({ reached: true }), draftSaveable: true }), decision: decision('none') },
  { name: 'row 9c: flag off after the save: hold until the stamp', input: signedIn({ flagOn: false, device: { ...SEEN, saved: savedAs('applied', false), post: { uid: U, screen: 'mood', motive: null, voted: false, kept: null, area: 'mind', opensTomorrow: false, voteDropped: false } } }), decision: decision('none', { holdOldTour: true }) },
  { name: 'rows 10, 11: sign-out or deletion on a finished device', input: signedOut({ device: { ...SEEN, saved: savedAs('applied', true) } }), decision: decision('none') },
  { name: 'row 15: deferred save, same account: silent retry, tour held', input: signedIn({ draft: draftAt({ reached: true, uid: U, deferred: true }), draftSaveable: true, device: { ...SEEN, saved: savedAs('deferred', false) } }), decision: decision('none', { holdOldTour: true }) },
  { name: 'row 15 after the stamp', input: signedIn({ draft: draftAt({ reached: true, uid: U, deferred: true }), draftSaveable: true, device: { ...SEEN, saved: savedAs('deferred', true) } }), decision: decision('none') },
  { name: 'row 15b: deferred for more than 14 days: the save step again', input: signedIn({ draft: draftAt({ reached: true, uid: U, deferred: true }), draftSaveable: true, deferredStale: true, device: { ...SEEN, saved: savedAs('deferred', true) } }), decision: decision('flow') },
  { name: "row 16: another account's deferred draft: nothing, no discard", input: signedIn({ userId: OTHER, draft: draftAt({ reached: true, uid: U, deferred: true }), draftSaveable: true, device: { ...SEEN, saved: savedAs('deferred', true) } }), decision: decision('none') },
  { name: 'row 16: the same when stale', input: signedIn({ userId: OTHER, draft: draftAt({ reached: true, uid: U, deferred: true }), draftSaveable: true, deferredStale: true, device: { ...SEEN, saved: savedAs('deferred', true) } }), decision: decision('none') },
  { name: 'row 16: draft bound to another account, incomplete: not discarded', input: signedIn({ userId: OTHER, draft: draftAt({ uid: U }) }), decision: decision('none') },
  { name: 'row 16: draft bound to another account, at the account step, fresh account: not adopted', input: signedIn({ userId: OTHER, freshAccount: true, draft: draftAt({ reached: true, uid: U }), draftSaveable: true }), decision: decision('none') },
  { name: 'row 17: signed out after "use another account"', input: signedOut({ device: SEEN, draft: draftAt({ uid: U }) }), decision: decision('none') },
  // SAVE-2: "use another account" on a kept draft past its maximum age leaves it unbound and deferred again.
  { name: 'row 17 later: unbound deferred draft past 14 days, the next account: the save step', input: signedIn({ userId: OTHER, draft: draftAt({ reached: true, deferred: true }), draftSaveable: true, deferredStale: true, device: { ...SEEN, passed: [OTHER], saved: savedAs('deferred', true) } }), decision: decision('flow') },
  { name: 'a hold never applies to another account', input: signedIn({ userId: OTHER, device: { ...SEEN, saved: savedAs('applied', false) } }), decision: decision('none') },
  { name: 'signed out never holds', input: signedOut({ device: { ...NEW_INSTALL, saved: savedAs('applied', false) } }), decision: decision('flow') },
  { name: 'dev panel forces the flow with the flag off', input: signedOut({ flagOn: false, device: RETURNING, devForce: true }), decision: decision('flow') },
  // GATE-1: an account the gate already let through to the normal app is never adopted, however long its first session lasts.
  { name: 'passed: first session still open, no draft, new-flow device: not adopted (row 5d does not apply)', input: signedIn({ freshAccount: true, device: PASSED }), decision: decision('none') },
  { name: 'passed: first session still open, a draft nobody owns: not adopted, not discarded (row 5b does not apply)', input: signedIn({ freshAccount: true, draft: draftAt({}), device: PASSED }), decision: decision('none') },
  { name: 'passed: older session, complete draft nobody owns: no save step, not discarded (row 5e does not apply)', input: signedIn({ draft: draftAt({}), draftSaveable: true, device: PASSED }), decision: decision('none') },
  { name: 'passed: older session, incomplete draft nobody owns: left to expire (row 5c without the discard)', input: signedIn({ draft: draftAt({}), device: PASSED }), decision: decision('none') },
  { name: "passed is per account: another account's entry does not stop row 5d", input: signedIn({ freshAccount: true, device: { ...SEEN, passed: [OTHER] } }), decision: decision('flow', { adoptDraft: true }) },
  { name: "passed is per account: another account's entry does not stop row 5b", input: signedIn({ freshAccount: true, draft: draftAt({}), device: { ...SEEN, passed: [OTHER] } }), decision: decision('flow', { adoptDraft: true }) },
  // The rows above the rule are untouched by it.
  { name: 'passed does not hide a draft at the account step: save step (row 5)', input: signedIn({ draft: draftAt({ reached: true }), draftSaveable: true, device: PASSED }), decision: decision('flow') },
  { name: "passed does not hide the account's own draft (row 5b later)", input: signedIn({ draft: draftAt({ uid: U }), device: PASSED }), decision: decision('flow') },
  { name: 'passed does not hide the last screens (row 6)', input: signedIn({ device: { ...PASSED, saved: savedAs('applied', false), post: { uid: U, screen: 'closing', motive: null, voted: false, kept: null, area: 'mind', opensTomorrow: false, voteDropped: false } } }), decision: decision('flow', { holdOldTour: true }) },
  { name: 'passed (as every deferred account is): row 15 unchanged', input: signedIn({ draft: draftAt({ reached: true, uid: U, deferred: true }), draftSaveable: true, device: { ...PASSED, saved: savedAs('deferred', true) } }), decision: decision('none') },
  { name: 'passed (as every deferred account is): row 15b still opens the save step', input: signedIn({ draft: draftAt({ uid: U, deferred: true }), draftSaveable: true, deferredStale: true, device: { ...PASSED, saved: savedAs('deferred', true) } }), decision: decision('flow') },
  { name: 'passed changes nothing signed out (row 2 by hadSession)', input: signedOut({ device: PASSED }), decision: decision('none') },
];

/**
 * Whether a decision lets the account through to the normal app for the first
 * time on this device (the hook then records it in `device.passed`).
 */
export const PASSES_CASES: { name: string; input: OnbGateInput; passes: boolean }[] = [
  { name: 'flag off, signed in: recorded', input: signedIn({ flagOn: false, freshAccount: true }), passes: true },
  { name: 'flag off, signed out: nobody to record', input: signedOut({ flagOn: false }), passes: false },
  { name: 'row 8: older account, no draft: recorded', input: signedIn({ device: RETURNING }), passes: true },
  { name: "row 16: beside another account's draft: recorded", input: signedIn({ userId: OTHER, freshAccount: true, draft: draftAt({ uid: U }) }), passes: true },
  { name: 'row 7: flow finished: recorded', input: signedIn({ device: { ...SEEN, saved: savedAs('applied', false) } }), passes: true },
  { name: 'row 15: deferred: recorded', input: signedIn({ draft: draftAt({ reached: true, uid: U, deferred: true }), draftSaveable: true, device: { ...SEEN, saved: savedAs('deferred', false) } }), passes: true },
  { name: 'row 5c: the render that discards the draft records nothing', input: signedIn({ draft: draftAt({}) }), passes: false },
  { name: 'row 5c: the next render, without the draft, records', input: signedIn({}), passes: true },
  { name: 'row 5d: adopted into the flow: not recorded', input: signedIn({ freshAccount: true }), passes: false },
  { name: 'row 5b: adopted into the flow: not recorded', input: signedIn({ freshAccount: true, draft: draftAt({}) }), passes: false },
  { name: 'row 5e: sent to the save step: not recorded', input: signedIn({ draft: draftAt({}), draftSaveable: true }), passes: false },
  { name: 'row 5: at the save step: not recorded', input: signedIn({ draft: draftAt({ reached: true }), draftSaveable: true }), passes: false },
  { name: 'row 6: last screens pending: not recorded', input: signedIn({ device: { ...SEEN, saved: savedAs('applied', false), post: { uid: U, screen: 'mood', motive: null, voted: false, kept: null, area: 'mind', opensTomorrow: false, voteDropped: false } } }), passes: false },
  { name: 'already recorded: nothing to write', input: signedIn({ device: PASSED }), passes: false },
  { name: 'dev panel forcing the flow: not recorded', input: signedIn({ flagOn: false, devForce: true }), passes: false },
];

/**
 * One launch (or one change of state) as the gate sees it. The runner carries
 * `device.passed` from step to step, so the value written here is not used.
 */
export interface GateStep {
  note: string;
  input: OnbGateInput;
  target: 'flow' | 'none';
  adoptDraft?: boolean;
}

function step(note: string, input: OnbGateInput, target: 'flow' | 'none', adoptDraft?: boolean): GateStep {
  return { note, input, target, adoptDraft };
}

/**
 * The two paths of GATE-1, launch by launch. Each one ended with an account
 * that had done the old intro and pack being adopted into the flow.
 */
export const GATE_SEQUENCES: { name: string; steps: GateStep[] }[] = [
  {
    name: 'GATE-1 path 1: flag on, off (sign-up and old tour), on again',
    steps: [
      step('flag on, first install: welcome, the person leaves', signedOut({}), 'flow'),
      step('flag off: login screen', signedOut({ flagOn: false }), 'none'),
      step('flag off: signs up, old intro and pack', signedIn({ flagOn: false, freshAccount: true }), 'none'),
      step('flag on again, same first session: stays in the app', signedIn({ freshAccount: true }), 'none'),
      step('and on every later launch', signedIn({ freshAccount: true }), 'none'),
    ],
  },
  {
    name: 'GATE-1 path 1 with the draft started before the flag went off',
    steps: [
      step('flag on: the person answers two screens and leaves', signedOut({ draft: draftAt({}) }), 'flow'),
      step('flag off: signs up, old intro and pack', signedIn({ flagOn: false, freshAccount: true, draft: draftAt({}) }), 'none'),
      step('flag on again: the leftover draft does not pull the account in', signedIn({ freshAccount: true, draft: draftAt({}) }), 'none'),
      step('the draft expired: still nothing', signedIn({ freshAccount: true }), 'none'),
    ],
  },
  {
    name: "GATE-1 path 2: B signs up beside A's bound draft, which then expires",
    steps: [
      step('A, made by accident under "Já tenho conta" before "Começar": adopted (row 5d)', signedIn({ freshAccount: true }), 'flow', true),
      step('A in the flow, draft bound', signedIn({ freshAccount: true, draft: draftAt({ uid: U }) }), 'flow'),
      step('"Usar outra conta": signed out, login screen (row 17)', signedOut({ device: SEEN, draft: draftAt({ uid: U }) }), 'none'),
      step('B signs up on the login screen: normal app, old tour (row 16)', signedIn({ userId: OTHER, freshAccount: true, draft: draftAt({ uid: U }) }), 'none'),
      step("14 days later A's draft is gone, B never signed in again: stays in the app", signedIn({ userId: OTHER, freshAccount: true }), 'none'),
      step('A comes back to this phone in a new session: older account, normal app', signedIn({}), 'none'),
    ],
  },
  {
    name: 'row 5d still works for a brand-new account on the same device afterwards',
    steps: [
      step('B was let through (flag off)', signedIn({ userId: OTHER, flagOn: false, freshAccount: true }), 'none'),
      step('a third account, brand-new, flag on: adopted', signedIn({ userId: 'user-c', freshAccount: true }), 'flow', true),
    ],
  },
];

/* ------------------------------------------------------------------ payload */

export interface PayloadCase {
  name: string;
  draft: Partial<OnbDraft>;
  mode: 'new' | 'update';
  localDate: string;
  payload: OnbPayloadV1;
}

const WANT_BONDS = 'almoçar sem pressa com quem eu gosto';

export const PAYLOAD_FULL: Partial<OnbDraft> = {
  screen: 'save',
  motive: 'behind',
  ratings: MIXED,
  closer: { area: 'bonds', choice: 'romance' },
  // Chosen in this order; the payload follows the area order.
  norte: { areas: ['bonds', 'mind'], targets: { bonds: 2.5, mind: 3.5 }, want: { bonds: WANT_BONDS } },
  rhythm: 'lateAfternoon',
  count: 3,
  plan: { offered: [ROMANCE, MEDITATE, BALANCE], ticked: [ROMANCE, MEDITATE] },
  vote: { outcome: 'done', templateId: MEDITATE, completedAt: '2026-12-22T21:15:00.000Z', localDate: '2026-12-22' },
  notify: { answer: 'yes', granted: true, hour: 8, minute: 0 },
  account: { reached: true, method: 'email', pendingEmail: null, uid: U },
};

export const PAYLOAD_CASES: PayloadCase[] = [
  {
    name: 'full draft',
    draft: PAYLOAD_FULL,
    mode: 'new',
    localDate: '2026-12-23',
    payload: {
      v: 1,
      local_date: '2026-12-23',
      ratings: MIXED,
      lower_sub: 'romance',
      norte: { areas: ['mind', 'bonds'], targets: { mind: 3.5, bonds: 2.5 }, want: { bonds: WANT_BONDS } },
      best_time: 'afternoon',
      practices: [ROMANCE, MEDITATE],
      first_vote: { template_id: MEDITATE, completed_at: '2026-12-22T21:15:00.000Z', local_date: '2026-12-22' },
      mood: null,
      mode: 'new',
    },
  },
  {
    name: 'smallest draft: both, varies, nothing ticked, no vote',
    draft: {
      motive: 'looking',
      ratings: MIXED,
      closer: { area: 'bonds', choice: 'both' },
      norte: { areas: ['craft'], targets: { craft: 5 }, want: {} },
      rhythm: 'varies',
      count: 1,
      plan: { offered: [BUILD], ticked: [] },
      vote: null,
    },
    mode: 'update',
    localDate: '2026-12-24',
    payload: {
      v: 1,
      local_date: '2026-12-24',
      ratings: MIXED,
      lower_sub: null,
      norte: { areas: ['craft'], targets: { craft: 5 }, want: {} },
      best_time: null,
      practices: [],
      first_vote: null,
      mood: null,
      mode: 'update',
    },
  },
  {
    name: '"none today" sends no first vote',
    draft: { ...PAYLOAD_FULL, closer: null, vote: { outcome: 'none' } },
    mode: 'new',
    localDate: '2026-12-23',
    payload: {
      v: 1,
      local_date: '2026-12-23',
      ratings: MIXED,
      lower_sub: null,
      norte: { areas: ['mind', 'bonds'], targets: { mind: 3.5, bonds: 2.5 }, want: { bonds: WANT_BONDS } },
      best_time: 'afternoon',
      practices: [ROMANCE, MEDITATE],
      first_vote: null,
      mood: null,
      mode: 'new',
    },
  },
];

/** The ten top-level keys the server requires, in the order the payload is built. */
export const PAYLOAD_KEYS: (keyof OnbPayloadV1)[] = ['v', 'local_date', 'ratings', 'lower_sub', 'norte', 'best_time', 'practices', 'first_vote', 'mood', 'mode'];

export const RHYTHM_CASES: { rhythm: RhythmId | null; reminder: { hour: number; minute: number }; bestTime: OnbBestTime | null }[] = [
  { rhythm: 'early', reminder: { hour: 7, minute: 0 }, bestTime: 'morning' },
  { rhythm: 'lunch', reminder: { hour: 12, minute: 0 }, bestTime: 'afternoon' },
  { rhythm: 'lateAfternoon', reminder: { hour: 8, minute: 0 }, bestTime: 'afternoon' },
  { rhythm: 'night', reminder: { hour: 8, minute: 0 }, bestTime: 'evening' },
  { rhythm: 'varies', reminder: { hour: 8, minute: 0 }, bestTime: null },
  { rhythm: null, reminder: { hour: 8, minute: 0 }, bestTime: null },
];

/* -------------------------------------------------------------------- draft */

export interface IncompleteCase {
  name: string;
  draft: Partial<OnbDraft>;
  first: ScreenId | null;
}

export const INCOMPLETE_CASES: IncompleteCase[] = [
  { name: 'empty', draft: {}, first: 'ratings' },
  { name: 'five ratings', draft: { ratings: { health: 3, body: 3, mind: 3, wealth: 3, bonds: 3 } }, first: 'ratings' },
  { name: 'ratings only', draft: { ratings: MIXED }, first: 'areas' },
  { name: 'a chosen area without a target', draft: { ratings: MIXED, norte: { areas: ['mind', 'bonds'], targets: { mind: 3.5 }, want: {} } }, first: 'areas' },
  { name: 'areas done', draft: { ratings: MIXED, norte: { areas: ['mind'], targets: { mind: 3.5 }, want: {} } }, first: 'rhythm' },
  { name: 'time of day without the count', draft: { ratings: MIXED, norte: { areas: ['mind'], targets: { mind: 3.5 }, want: {} }, rhythm: 'early' }, first: 'rhythm' },
  { name: 'count without the time of day', draft: { ratings: MIXED, norte: { areas: ['mind'], targets: { mind: 3.5 }, want: {} }, count: 3 }, first: 'rhythm' },
  { name: 'FL-B1 everything but the plan', draft: { ...ANSWERED, plan: null, account: { reached: true, method: null, pendingEmail: null, uid: null } }, first: 'result' },
  { name: 'complete', draft: ANSWERED, first: null },
  { name: 'complete with nothing ticked', draft: { ...ANSWERED, plan: PLAN_0 }, first: null },
];

export interface NormalizeCase {
  name: string;
  /** The draft before the write. */
  base: Partial<OnbDraft>;
  /** What the write changes. */
  change: Partial<OnbDraft>;
  /** Fields of the result that must match. */
  expect: Partial<OnbDraft>;
}

const VOTED: Partial<OnbDraft> = {
  ...ANSWERED,
  closer: { area: 'bonds', choice: 'romance' },
  norte: { areas: ['mind'], targets: { mind: 3.5 }, want: { mind: 'ler sem pegar o celular' } },
  vote: { outcome: 'done', templateId: MEDITATE, completedAt: '2026-12-23T10:00:00.000Z', localDate: '2026-12-23' },
};

export const NORMALIZE_CASES: NormalizeCase[] = [
  { name: 'ratings: another area becomes the lowest', base: VOTED, change: { ratings: { ...MIXED, bonds: 5 } }, expect: { closer: null, plan: null, vote: null } },
  { name: 'ratings: same lowest area keeps the closer, drops the list', base: VOTED, change: { ratings: { ...MIXED, health: 3.5 } }, expect: { closer: { area: 'bonds', choice: 'romance' }, plan: null, vote: null } },
  { name: 'ratings: six equal leave no closer', base: VOTED, change: { ratings: EQUAL }, expect: { closer: null, plan: null } },
  { name: 'ratings: a target below the new rating is raised', base: VOTED, change: { ratings: { ...MIXED, mind: 4.5 } }, expect: { norte: { areas: ['mind'], targets: { mind: 4.5 }, want: { mind: 'ler sem pegar o celular' } }, plan: null } },
  { name: 'ratings: off-grid and out-of-range values are snapped', base: {}, change: { ratings: { health: 2.74, body: 7, mind: -1 } }, expect: { ratings: { health: 2.5, body: 5, mind: 0 } } },
  { name: 'closer changed', base: VOTED, change: { closer: { area: 'bonds', choice: 'both' } }, expect: { closer: { area: 'bonds', choice: 'both' }, plan: null, vote: null } },
  { name: 'closer for an area that is not the lowest is refused', base: { ratings: MIXED }, change: { closer: { area: 'mind', choice: 'learn' } }, expect: { closer: null } },
  { name: 'closer with a sub-area of another area is refused', base: { ratings: MIXED }, change: { closer: { area: 'bonds', choice: 'sleep' } }, expect: { closer: null } },
  { name: 'areas: a new area gets today + 1', base: VOTED, change: { norte: { areas: ['mind', 'bonds'], targets: { mind: 3.5 }, want: { mind: 'ler sem pegar o celular' } } }, expect: { norte: { areas: ['mind', 'bonds'], targets: { mind: 3.5, bonds: 2.5 }, want: { mind: 'ler sem pegar o celular' } }, plan: null, vote: null } },
  { name: 'areas: today + 1 is capped at 5', base: { ratings: MIXED }, change: { norte: { areas: ['craft'], targets: {}, want: {} } }, expect: { norte: { areas: ['craft'], targets: { craft: 5 }, want: {} } } },
  { name: 'areas: targets and sentences of an unchosen area are dropped', base: VOTED, change: { norte: { areas: ['bonds'], targets: { mind: 3.5, bonds: 3 }, want: { mind: 'ler sem pegar o celular' } } }, expect: { norte: { areas: ['bonds'], targets: { bonds: 3 }, want: {} }, plan: null } },
  { name: 'areas: a third area is ignored', base: { ratings: MIXED }, change: { norte: { areas: ['mind', 'bonds', 'craft'], targets: {}, want: {} } }, expect: { norte: { areas: ['mind', 'bonds'], targets: { mind: 3.5, bonds: 2.5 }, want: {} } } },
  { name: 'areas: the same two in another order keep the list', base: { ...VOTED, norte: { areas: ['mind', 'bonds'], targets: { mind: 3.5, bonds: 2.5 }, want: {} } }, change: { norte: { areas: ['bonds', 'mind'], targets: { mind: 3.5, bonds: 2.5 }, want: {} } }, expect: { plan: PLAN_2 } },
  { name: 'target below today is raised to today', base: { ratings: MIXED }, change: { norte: { areas: ['mind'], targets: { mind: 1 }, want: {} } }, expect: { norte: { areas: ['mind'], targets: { mind: 2.5 }, want: {} } } },
  { name: 'target change alone keeps the list and the vote', base: VOTED, change: { norte: { areas: ['mind'], targets: { mind: 5 }, want: {} } }, expect: { plan: PLAN_2, vote: VOTED.vote ?? null } },
  { name: 'sentences are trimmed, capped at 140 and dropped when empty', base: { ratings: MIXED }, change: { norte: { areas: ['mind', 'bonds'], targets: {}, want: { mind: `  ${'a'.repeat(150)}  `, bonds: '   ' } } }, expect: { norte: { areas: ['mind', 'bonds'], targets: { mind: 3.5, bonds: 2.5 }, want: { mind: 'a'.repeat(140) } } } },
  { name: 'count changed', base: VOTED, change: { count: 5 }, expect: { plan: null, vote: null } },
  { name: 'a count outside 1, 3, 5 is refused', base: {}, change: { count: 2 as unknown as 1 }, expect: { count: null } },
  { name: 'time of day does not reset the list', base: VOTED, change: { rhythm: 'night' }, expect: { plan: PLAN_2, vote: VOTED.vote ?? null } },
  { name: 'motive to looking deletes nothing', base: VOTED, change: { motive: 'looking' }, expect: { closer: { area: 'bonds', choice: 'romance' }, plan: PLAN_2, norte: { areas: ['mind'], targets: { mind: 3.5 }, want: { mind: 'ler sem pegar o celular' } } } },
  { name: 'unticking the voted practice clears the vote', base: VOTED, change: { plan: { offered: PLAN_2.offered, ticked: [CIRCLE] } }, expect: { plan: { offered: PLAN_2.offered, ticked: [CIRCLE] }, vote: null } },
  { name: 'unticking another practice keeps the vote', base: VOTED, change: { plan: { offered: PLAN_2.offered, ticked: [MEDITATE] } }, expect: { vote: VOTED.vote ?? null } },
  { name: 'swapping the voted practice out clears the vote', base: VOTED, change: { plan: { offered: ['learn_read_20min', CIRCLE, BALANCE], ticked: ['learn_read_20min', CIRCLE] } }, expect: { vote: null } },
  { name: '"none today" survives a list change', base: { ...VOTED, vote: { outcome: 'none' } }, change: { count: 1 }, expect: { plan: null, vote: { outcome: 'none' } } },
  { name: 'ticked follows the order of the list and drops strangers', base: ANSWERED, change: { plan: { offered: [MEDITATE, CIRCLE, BALANCE, MEDITATE], ticked: [BALANCE, 'nope', MEDITATE] } }, expect: { plan: { offered: [MEDITATE, CIRCLE, BALANCE], ticked: [MEDITATE, BALANCE] } } },
  { name: 'a list written together with its answers is kept (dev presets, first result)', base: {}, change: VOTED, expect: { plan: PLAN_2, vote: VOTED.vote ?? null, closer: { area: 'bonds', choice: 'romance' } } },
  { name: 'the first list after the answers is kept', base: { ...ANSWERED, plan: null }, change: { plan: PLAN_2 }, expect: { plan: PLAN_2 } },
  // S10-1: the mirror says "the ratings you gave on the site" only while they are untouched.
  { name: 'site ratings: changing one marks the draft as edited', base: { fromSite: true, ratings: MIXED }, change: { ratings: { ...MIXED, health: 2 } }, expect: { fromSite: true, siteEdited: true } },
  { name: 'site ratings: the mark survives later writes', base: { fromSite: true, siteEdited: true, ratings: MIXED }, change: { motive: 'plan' }, expect: { fromSite: true, siteEdited: true } },
  { name: 'site ratings: writing the same values marks nothing', base: { fromSite: true, ratings: MIXED }, change: { ratings: { ...MIXED }, motive: 'plan' }, expect: { fromSite: true, siteEdited: undefined } },
  { name: 'ratings given in the app are never marked', base: { ratings: MIXED }, change: { ratings: { ...MIXED, health: 2 } }, expect: { fromSite: false, siteEdited: undefined } },
];

export interface FreshenCase {
  name: string;
  draft: Partial<OnbDraft>;
  today: string;
  signedIn: boolean;
  /** null = the draft comes back untouched (same object). */
  expect: Partial<OnbDraft> | null;
  voteDropped: boolean;
}

const VOTE_17: OnbDraft['vote'] = { outcome: 'done', templateId: MEDITATE, completedAt: '2026-12-17T10:00:00.000Z', localDate: '2026-12-17' };
const NOTIFY: OnbDraft['notify'] = { answer: 'yes', granted: true, hour: 7, minute: 0 };

export const FRESHEN_CASES: FreshenCase[] = [
  { name: 'vote 6 days old, signed out: kept', draft: { ...ANSWERED, screen: 'account', vote: VOTE_17, notify: NOTIFY }, today: '2026-12-23', signedIn: false, expect: null, voteDropped: false },
  { name: 'vote 6 days old, signed in: kept', draft: { ...ANSWERED, screen: 'save', vote: VOTE_17 }, today: '2026-12-23', signedIn: true, expect: null, voteDropped: false },
  { name: 'vote 7 days old, signed out: cleared, back to the vote screen, reminder answer kept', draft: { ...ANSWERED, screen: 'account', vote: VOTE_17, notify: NOTIFY }, today: '2026-12-24', signedIn: false, expect: { vote: null, screen: 'vote', notify: NOTIFY }, voteDropped: false },
  { name: 'vote 7 days old, signed out, person had gone back before the vote: screen kept', draft: { ...ANSWERED, screen: 'rhythm', vote: VOTE_17 }, today: '2026-12-24', signedIn: false, expect: { vote: null, screen: 'rhythm' }, voteDropped: false },
  { name: 'vote 7 days old, signed in: cleared, closing says so', draft: { ...ANSWERED, screen: 'save', vote: VOTE_17 }, today: '2026-12-24', signedIn: true, expect: { vote: null, screen: 'save' }, voteDropped: true },
  { name: 'vote across the year end, 7 days', draft: { ...ANSWERED, screen: 'account', vote: { outcome: 'done', templateId: MEDITATE, completedAt: '2026-12-28T10:00:00.000Z', localDate: '2026-12-28' } }, today: '2027-01-04', signedIn: false, expect: { vote: null, screen: 'vote' }, voteDropped: false },
  { name: 'a vote dated tomorrow is left to the server', draft: { ...ANSWERED, screen: 'save', vote: VOTE_17 }, today: '2026-12-16', signedIn: true, expect: null, voteDropped: false },
  { name: '"none today" is not a vote', draft: { ...ANSWERED, screen: 'account', vote: { outcome: 'none' } }, today: '2027-03-01', signedIn: false, expect: null, voteDropped: false },
  { name: 'no vote', draft: { ...ANSWERED, screen: 'account' }, today: '2027-03-01', signedIn: true, expect: null, voteDropped: false },
];

export const EXPIRE_CASES: { name: string; createdAt: string; now: string; maxAgeDays: number; expired: boolean }[] = [
  { name: 'exactly 14 days', createdAt: '2026-12-01T00:00:00.000Z', now: '2026-12-15T00:00:00.000Z', maxAgeDays: 14, expired: false },
  { name: 'one millisecond more', createdAt: '2026-12-01T00:00:00.000Z', now: '2026-12-15T00:00:00.001Z', maxAgeDays: 14, expired: true },
  { name: 'fresh', createdAt: '2026-12-23T09:00:00.000Z', now: '2026-12-23T09:30:00.000Z', maxAgeDays: 14, expired: false },
  { name: 'unreadable date', createdAt: 'yesterday', now: '2026-12-23T09:30:00.000Z', maxAgeDays: 14, expired: true },
];

/** Values read back from storage: what is accepted as a version 1 draft. */
export const REVIVE_CASES: { name: string; value: unknown; ok: boolean }[] = [
  { name: 'null', value: null, ok: false },
  { name: 'a string', value: 'draft', ok: false },
  { name: 'another version', value: { v: 2 }, ok: false },
  { name: 'version 1 without its fields', value: { v: 1 }, ok: false },
  { name: 'an unknown screen', value: { v: 1, createdAt: 'x', updatedAt: 'x', screen: 'nowhere', ratings: {}, norte: { areas: [], targets: {}, want: {} }, account: {}, save: {} }, ok: false },
];
