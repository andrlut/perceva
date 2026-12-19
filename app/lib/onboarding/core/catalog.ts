/**
 * The 12 practices the flow can suggest, bundled so they exist before any
 * account does. Ids, sub-areas, stars and recurrence mirror `task_template`
 * (the starter pack); the server spec carries a query that compares them with
 * the live catalog. Titles and descriptions are i18n:
 * `onboarding.practices.<id>.title` / `.desc`.
 */
import type { AreaId, SubId } from './types';

export type OnbRecurrence =
  | { type: 'daily' }
  /** 0 = Sunday, as Date.getDay(). No `days` = once in the week, any day. */
  | { type: 'weekly'; days?: readonly number[] }
  | { type: 'monthly' };

export interface OnbPractice {
  /** task_template.id */
  id: string;
  sub: SubId;
  area: AreaId;
  stars: 2 | 3;
  /** Preview only: stars * 10. The server decides what a practice pays. */
  xp: number;
  recurrence: OnbRecurrence;
  /** Open on the Today page every day. */
  everyDay: boolean;
  /** onboarding.result.cadence.<key> */
  cadenceKey: 'daily' | 'monWedFri' | 'wedSat' | 'weeklyOnce' | 'monthly';
  /** onboarding.result.where.<key> */
  whereKey: 'weekdays' | 'all' | null;
  /** onboarding.vote.days.<key> */
  daysKey: 'monWedFri' | 'wedSat' | null;
  /**
   * 1 = smallest effort. Daily practices first (stars, then stated minutes),
   * then the ones with fixed weekdays, then the ones with no slot on Today.
   */
  sizeRank: number;
}

const DAILY = { type: 'daily' } as const;
const WEEKLY_ONCE = { type: 'weekly' } as const;

function daily(id: string, sub: SubId, area: AreaId, stars: 2 | 3, sizeRank: number): OnbPractice {
  return {
    id,
    sub,
    area,
    stars,
    xp: stars * 10,
    recurrence: DAILY,
    everyDay: true,
    cadenceKey: 'daily',
    whereKey: null,
    daysKey: null,
    sizeRank,
  };
}

function weeklyOnce(id: string, sub: SubId, area: AreaId, stars: 2 | 3, sizeRank: number): OnbPractice {
  return {
    id,
    sub,
    area,
    stars,
    xp: stars * 10,
    recurrence: WEEKLY_ONCE,
    everyDay: false,
    cadenceKey: 'weeklyOnce',
    whereKey: 'all',
    daysKey: null,
    sizeRank,
  };
}

/** Same order as STARTER_PACK in `@/lib/tour/starterPack`. */
export const CATALOG: readonly OnbPractice[] = [
  daily('sleep_no_phone_22', 'sleep', 'health', 3, 6),
  {
    id: 'movement_strength_3x',
    sub: 'strength',
    area: 'body',
    stars: 3,
    xp: 30,
    recurrence: { type: 'weekly', days: [1, 3, 5] },
    everyDay: false,
    cadenceKey: 'monWedFri',
    whereKey: 'weekdays',
    daysKey: 'monWedFri',
    sizeRank: 8,
  },
  daily('contemplate_meditate_10', 'contemplate', 'mind', 2, 1),
  daily('learn_read_20min', 'learn', 'mind', 2, 2),
  weeklyOnce('nutrition_no_ultraprocessed', 'nutrition', 'health', 3, 11),
  weeklyOnce('circle_meet_in_person', 'circle', 'bonds', 2, 9),
  daily('career_skill_30min', 'career', 'wealth', 2, 4),
  daily('dexterity_balance', 'dexterity', 'body', 2, 3),
  {
    id: 'money_review_budget',
    sub: 'money',
    area: 'wealth',
    stars: 2,
    xp: 20,
    recurrence: { type: 'monthly' },
    everyDay: false,
    cadenceKey: 'monthly',
    whereKey: 'all',
    daysKey: null,
    sizeRank: 10,
  },
  weeklyOnce('romance_intentional_date', 'romance', 'bonds', 3, 12),
  daily('build_30min_project', 'build', 'craft', 2, 5),
  {
    id: 'play_sport_1h',
    sub: 'play',
    area: 'craft',
    stars: 2,
    xp: 20,
    recurrence: { type: 'weekly', days: [3, 6] },
    everyDay: false,
    cadenceKey: 'wedSat',
    whereKey: 'weekdays',
    daysKey: 'wedSat',
    sizeRank: 7,
  },
];

export function practiceById(id: string): OnbPractice | null {
  return CATALOG.find((p) => p.id === id) ?? null;
}

/** The two practices of an area, smallest effort first. */
export function practicesOfArea(area: AreaId): OnbPractice[] {
  return CATALOG.filter((p) => p.area === area).sort((a, b) => a.sizeRank - b.sizeRank);
}

/** The other practice of the same area (each area has exactly two), or null for an unknown id. */
export function otherOfArea(id: string): OnbPractice | null {
  const p = practiceById(id);
  if (!p) return null;
  return CATALOG.find((x) => x.area === p.area && x.id !== p.id) ?? null;
}
