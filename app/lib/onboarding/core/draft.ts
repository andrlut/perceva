/**
 * Rules over the draft (the answers kept on the phone until an account exists).
 * Pure: no storage, no clock. The store that persists it is `../draft.ts`.
 */
import { daysBetweenKeys } from './dates';
import type { AreaId, CountId, OnbDraft, ScreenId } from './types';
import { AREA_ORDER, FLOW, SUBS_BY_AREA } from './types';

const DAY_MS = 86_400_000;

/** Longest sentence ending of screen 7 (the server rejects more). */
export const ONB_WANT_MAX = 140;

/**
 * A first vote this many days old is still sent. The server pays a vote whose
 * day is at most 7 days before the save; the client stops one day earlier.
 */
export const ONB_VOTE_MAX_AGE_DAYS = 6;

type Ratings = Partial<Record<AreaId, number>>;

export function emptyDraft(nowIso: string): OnbDraft {
  return {
    v: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
    screen: 'welcome',
    fromSite: false,
    motive: null,
    ratings: {},
    closer: null,
    norte: { areas: [], targets: {}, want: {} },
    rhythm: null,
    count: null,
    plan: null,
    vote: null,
    notify: null,
    account: { reached: false, method: null, pendingEmail: null, uid: null },
    save: { failures: 0, deferred: false, existing: false },
  };
}

function allRated(ratings: Ratings): boolean {
  return AREA_ORDER.every((a) => typeof ratings[a] === 'number');
}

/** The six areas all have a rating. */
export function ratingsComplete(d: Pick<OnbDraft, 'ratings'>): boolean {
  return allRated(d.ratings);
}

/** The six areas are rated and share one value (there is no "lowest area" then). */
export function allEqual(ratings: Ratings): boolean {
  if (!allRated(ratings)) return false;
  const first = ratings.health;
  return AREA_ORDER.every((a) => ratings[a] === first);
}

/** The rated areas at the minimum, in AREA_ORDER. Empty when nothing is rated. */
export function lowestAreas(ratings: Ratings): AreaId[] {
  const rated = AREA_ORDER.filter((a) => typeof ratings[a] === 'number');
  if (rated.length === 0) return [];
  const min = Math.min(...rated.map((a) => ratings[a] as number));
  return rated.filter((a) => ratings[a] === min);
}

/** The area screen 5 asks about: the first of the lowest ones. */
export function closerArea(ratings: Ratings): AreaId {
  return lowestAreas(ratings)[0] ?? 'health';
}

/**
 * The first screen whose answer the save still needs, or null when the draft
 * can be saved. The save step and the resolver both use it, so they can never
 * send a draft back and forth between them.
 */
export function firstIncomplete(d: OnbDraft): Extract<ScreenId, 'ratings' | 'areas' | 'rhythm' | 'result'> | null {
  if (!ratingsComplete(d)) return 'ratings';
  const areas = d.norte.areas;
  if (areas.length < 1 || areas.length > 2 || areas.some((a) => typeof d.norte.targets[a] !== 'number')) {
    return 'areas';
  }
  if (d.rhythm === null || d.count === null) return 'rhythm';
  if (d.plan === null) return 'result';
  return null;
}

/** The draft has everything `apply_onboarding` needs. */
export function isSaveable(d: OnbDraft): boolean {
  return firstIncomplete(d) === null;
}

/** Created more than `maxAgeDays` ago. A draft whose date cannot be read counts as expired. */
export function isExpired(d: Pick<OnbDraft, 'createdAt'>, nowMs: number, maxAgeDays: number): boolean {
  const created = Date.parse(d.createdAt);
  if (Number.isNaN(created)) return true;
  return nowMs - created > maxAgeDays * DAY_MS;
}

function snap(v: number): number {
  return Math.min(5, Math.max(0, Math.round(v * 2) / 2));
}

function cleanRatings(ratings: Ratings): Ratings {
  const out: Ratings = {};
  for (const a of AREA_ORDER) {
    const v = ratings[a];
    if (typeof v === 'number' && Number.isFinite(v)) out[a] = snap(v);
  }
  return out;
}

function samePlan(a: OnbDraft['plan'], b: OnbDraft['plan']): boolean {
  if (a === null || b === null) return a === b;
  return a.offered.join('|') === b.offered.join('|') && a.ticked.join('|') === b.ticked.join('|');
}

function sameAreaSet(a: readonly AreaId[], b: readonly AreaId[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}

/**
 * Keeps a draft free of answers that contradict each other. Applied on every
 * write (`patch`) and when a stored draft is read back.
 *
 * Always enforced, whatever changed:
 * - ratings and targets sit on the 0.5 grid between 0 and 5;
 * - `closer` exists only for the current lowest area, never with six equal ratings;
 * - at most two chosen areas; targets and sentences only for chosen areas; a
 *   chosen area without a target gets today's rating + 1 (capped at 5); a
 *   target is never below today's rating;
 * - `plan.ticked` is a subset of `plan.offered`, in the list's order;
 * - a first vote exists only for a practice that is still ticked.
 *
 * Only when `prev` (the draft before this write) is given: the suggested list
 * is thrown away when an answer it was built from changed (ratings, the closer
 * look, the chosen areas, the number of practices) and the same write did not
 * bring a new list. Time of day does not reset it. And a draft whose ratings
 * came from the site is marked `siteEdited` once one of them changes, so no
 * screen goes on saying they are the ratings given on the site.
 */
export function normalizeDraft(d: OnbDraft, prev?: OnbDraft | null): OnbDraft {
  const ratings = cleanRatings(d.ratings);

  let closer = d.closer;
  if (closer) {
    const subs: readonly string[] | undefined = SUBS_BY_AREA[closer.area];
    const choiceOk = !!subs && (closer.choice === 'both' || subs.includes(closer.choice));
    if (!choiceOk || !allRated(ratings) || allEqual(ratings) || closer.area !== closerArea(ratings)) {
      closer = null;
    }
  }

  const areas: AreaId[] = [];
  for (const a of d.norte.areas) {
    if (AREA_ORDER.includes(a) && !areas.includes(a) && areas.length < 2) areas.push(a);
  }
  const targets: Partial<Record<AreaId, number>> = {};
  const want: Partial<Record<AreaId, string>> = {};
  for (const a of areas) {
    const today = ratings[a];
    const target = d.norte.targets[a];
    if (typeof target === 'number' && Number.isFinite(target)) {
      targets[a] = today === undefined ? snap(target) : Math.max(today, snap(target));
    } else if (today !== undefined) {
      targets[a] = Math.min(5, today + 1);
    }
    const sentence = d.norte.want[a];
    const text = typeof sentence === 'string' ? sentence.trim().slice(0, ONB_WANT_MAX) : '';
    if (text.length > 0) want[a] = text;
  }

  const count: CountId | null = d.count === 1 || d.count === 3 || d.count === 5 ? d.count : null;

  let plan = d.plan;
  if (plan) {
    const given = plan;
    const offered: string[] = [];
    for (const id of given.offered) {
      if (typeof id === 'string' && !offered.includes(id)) offered.push(id);
    }
    plan = { offered, ticked: offered.filter((id) => given.ticked.includes(id)) };
  }
  if (plan && prev && samePlan(plan, prev.plan)) {
    const inputsChanged =
      AREA_ORDER.some((a) => prev.ratings[a] !== ratings[a]) ||
      prev.closer?.area !== closer?.area ||
      prev.closer?.choice !== closer?.choice ||
      !sameAreaSet(prev.norte.areas, areas) ||
      prev.count !== count;
    if (inputsChanged) plan = null;
  }

  let vote = d.vote;
  if (vote && vote.outcome === 'done') {
    const id = vote.templateId;
    if (!plan || !plan.ticked.includes(id)) vote = null;
  }

  const siteEdited =
    d.siteEdited === true || (d.fromSite && !!prev && AREA_ORDER.some((a) => prev.ratings[a] !== ratings[a]));

  return {
    ...d,
    ratings,
    closer,
    norte: { areas, targets, want },
    count,
    plan,
    vote,
    ...(siteEdited ? { siteEdited: true } : null),
  };
}

/**
 * Drops a first vote the server would no longer pay (its day is more than
 * ONB_VOTE_MAX_AGE_DAYS before `todayKey`), so the app never keeps saying it
 * was counted.
 *
 * Signed out: the vote is cleared and the person is sent back to the vote
 * screen (when they were at or past it) to mark a practice again, today.
 * Signed in (save step, deferred retry): the vote is cleared, the payload goes
 * without it, and `voteDropped` tells the closing screen to say so.
 *
 * Returns the same draft object when nothing changes.
 */
export function freshenVote(
  d: OnbDraft,
  todayKey: string,
  signedIn: boolean,
): { draft: OnbDraft; voteDropped: boolean } {
  const vote = d.vote;
  if (!vote || vote.outcome !== 'done') return { draft: d, voteDropped: false };
  const age = daysBetweenKeys(vote.localDate, todayKey);
  if (age <= ONB_VOTE_MAX_AGE_DAYS) return { draft: d, voteDropped: false };
  if (signedIn) return { draft: { ...d, vote: null }, voteDropped: true };
  const backToVote = FLOW.indexOf(d.screen) >= FLOW.indexOf('vote');
  return { draft: { ...d, vote: null, screen: backToVote ? 'vote' : d.screen }, voteDropped: false };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Turns a value read from storage back into a draft, or null when it is not a
 * version 1 draft (the caller deletes it then).
 */
export function reviveDraft(value: unknown): OnbDraft | null {
  if (!isObj(value) || value.v !== 1) return null;
  if (typeof value.createdAt !== 'string' || typeof value.updatedAt !== 'string') return null;
  if (typeof value.screen !== 'string' || !(FLOW as readonly string[]).includes(value.screen)) return null;
  const norte = value.norte;
  if (!isObj(value.ratings) || !isObj(norte)) return null;
  if (!Array.isArray(norte.areas) || !isObj(norte.targets) || !isObj(norte.want)) return null;
  if (!isObj(value.account) || !isObj(value.save)) return null;
  return normalizeDraft(value as unknown as OnbDraft);
}
