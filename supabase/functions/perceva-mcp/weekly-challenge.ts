// ============================================================================
// Pure logic of the weekly challenge in the connector (0.10.0): the block
// get_quests shows and the two-step set_weekly_challenge. No network, no
// database — index.ts reads mcp_get_weekly_challenge (20261219000002) under
// the user's token and hands the result here.
//
// The rules live in SQL: which days a challenge covers comes from the server
// (weekly_challenge_plan), never from here. What stays on this side is the one
// thing the server does not know — how many of those days the practice is
// scheduled on — and the wording handed to the model.
// ============================================================================

/** profile.modules key the app flips in Módulos › Desafio da semana. */
export const CHALLENGE_FLAG = 'desafio';
export const CHALLENGE_TITLE_MAX = 120;
export const CHALLENGE_MIN_DAYS = 3;
export const CHALLENGE_MAX_DAYS = 7;
/** A practice done every day is asked for 5 of every 7 days left (app: DAILY_TARGET). */
const DAILY_TARGET = 5;

type Kind = 'free' | 'practice';

/** What every weekly_challenge row says about itself. */
type ChallengeBase = {
  week_start: string;
  week_end: string;
  kind: Kind;
  title: string;
  target_days: number | null;
  source: 'app' | 'mcp';
};

/** An earlier week, as mcp_get_weekly_challenge lists it. */
export type EarlierChallenge = ChallengeBase & { claimed: boolean };

/** weekly_challenge_view(row): the current challenge with its progress. */
export type ChallengeView = ChallengeBase & {
  id: string;
  task_id: string | null;
  counts_from: string;
  done_days: string[];
  met: boolean;
  reward_coins: number;
  completed_at: string | null;
};

/** weekly_challenge_plan: the days a challenge set today would cover. */
export type ChallengePlan =
  | { week_start: string; week_end: string; days_left: number }
  | { next_start: string };

/** mcp_get_weekly_challenge for a user who has the challenge switched on. */
export type ChallengeState = {
  bonus_coins: number;
  current: ChallengeView | null;
  plan: ChallengePlan;
  earlier: EarlierChallenge[];
};

/**
 * How many days a practice challenge can ask for, from the practice's
 * scheduled days between today and the end of the window (the server ignores
 * what was done before the challenge was set). `max` is all of them;
 * `suggested` is the app's own rule (propose.ts practiceTargetDays):
 * every-day practices leave slack, 5 of every 7 days left; practices with set
 * weekdays ask for all of them. Null when fewer than 3 days fit.
 */
export function practiceTargets(
  scheduledLeft: number,
  everyDay: boolean,
): { max: number | null; suggested: number | null } {
  const max = Math.min(scheduledLeft, CHALLENGE_MAX_DAYS);
  if (max < CHALLENGE_MIN_DAYS) return { max: null, suggested: null };
  const suggested = everyDay ? Math.round((scheduledLeft * DAILY_TARGET) / 7) : max;
  return { max, suggested: suggested >= CHALLENGE_MIN_DAYS ? suggested : null };
}

/** "«Meditar» em 4 dias" — how the app's card words a practice challenge. */
export function challengeText(kind: Kind, title: string, targetDays: number | null): string {
  return kind === 'practice' ? `«${title}» em ${targetDays} dias` : title;
}

/** The part every listing of a challenge shares. */
export function challengeSummary(c: ChallengeBase) {
  return {
    text: challengeText(c.kind, c.title, c.target_days),
    kind: c.kind,
    proposed_by: c.source === 'mcp' ? 'claude' : 'app',
    week_start: c.week_start,
    week_end: c.week_end,
  };
}

/**
 * The current challenge, worded for the model. A free challenge is always
 * "met" on the server (the person marks it done); for the model it is simply
 * open until they say they did it — and claiming is in the app.
 */
export function challengeOut(c: ChallengeView, daysLeft: number) {
  const practice = c.kind === 'practice';
  const status: 'claimed' | 'ready_to_claim' | 'open' = c.completed_at
    ? 'claimed'
    : practice && c.met
    ? 'ready_to_claim'
    : 'open';
  return {
    ...challengeSummary(c),
    days_left: daysLeft,
    bonus_coins: c.reward_coins,
    status,
    ...(practice
      ? {
          practice: {
            task_id: c.task_id,
            title: c.title,
            target_days: c.target_days,
            done_days: c.done_days,
            counts_from: c.counts_from,
          },
        }
      : {}),
  };
}
