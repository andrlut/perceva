/**
 * Which practices the result screen offers, in which order and why, and which
 * of them can be the first vote today. The list is never changed behind the
 * person's back: these functions only read answers.
 */
import type { OnbPractice } from './catalog';
import { otherOfArea, practiceById, practicesOfArea } from './catalog';
import { allEqual, lowestAreas } from './draft';
import type { AreaId, SubId } from './types';
import { AREA_ORDER } from './types';

export interface SuggestInput {
  ratings: Record<AreaId, number>;
  closer: { area: AreaId; choice: SubId | 'both' } | null;
  /** 1 or 2. */
  norteAreas: AreaId[];
  count: 1 | 3 | 5;
}

/** Keys of `onboarding.result.reason.*`. */
export type ReasonKey =
  | 'closerSub'
  | 'closerBoth'
  | 'chosenArea'
  | 'chosenOnly'
  | 'lowestArea'
  | 'lowestTied'
  | 'filler';

export interface Suggested {
  id: string;
  reason: ReasonKey;
}

/** By rating ascending, ties by AREA_ORDER. */
function byRating(areas: readonly AreaId[], ratings: Record<AreaId, number>): AreaId[] {
  return [...areas].sort(
    (a, b) => ratings[a] - ratings[b] || AREA_ORDER.indexOf(a) - AREA_ORDER.indexOf(b),
  );
}

/**
 * The offered list.
 * 1. Areas: the chosen Norte areas first (lower rating first), then the rest
 *    (lower rating first). Ties follow AREA_ORDER.
 * 2. Inside an area: the practice of the sub-area picked on screen 5 first;
 *    otherwise the smaller one first. This is why the romance practice is
 *    never offered by default: it shows only for someone who picked "romance"
 *    or "both", or who swaps it in.
 * 3. Each area gives its first practice. The area of screen 5 gives both when
 *    the answer was "both", `count` is 3 or 5 and a slot is still free.
 */
export function suggest(i: SuggestInput): Suggested[] {
  const chosen = AREA_ORDER.filter((a) => i.norteAreas.includes(a));
  const rest = AREA_ORDER.filter((a) => !i.norteAreas.includes(a));
  const order = [...byRating(chosen, i.ratings), ...byRating(rest, i.ratings)];

  const ids: string[] = [];
  for (const area of order) {
    if (ids.length >= i.count) break;
    const list = practicesOfArea(area);
    const closerHere = i.closer !== null && i.closer.area === area ? i.closer : null;
    if (closerHere && closerHere.choice !== 'both') {
      const sub = closerHere.choice;
      list.sort((a, b) => Number(b.sub === sub) - Number(a.sub === sub));
    }
    const first = list[0];
    if (first) ids.push(first.id);
    const second = list[1];
    if (second && closerHere && closerHere.choice === 'both' && i.count >= 3 && ids.length < i.count) {
      ids.push(second.id);
    }
  }
  return ids.map((id) => ({ id, reason: reasonFor(id, i) }));
}

/**
 * The reason line of a card, first rule that applies. Also used for a
 * practice swapped in by hand. An unknown id reads as `filler`.
 */
export function reasonFor(id: string, i: Pick<SuggestInput, 'ratings' | 'closer' | 'norteAreas'>): ReasonKey {
  const p = practiceById(id);
  if (!p) return 'filler';
  if (i.closer && i.closer.choice !== 'both' && i.closer.choice === p.sub) return 'closerSub';
  if (i.closer && i.closer.choice === 'both' && i.closer.area === p.area) return 'closerBoth';
  if (i.norteAreas.includes(p.area)) return i.norteAreas.length === 1 ? 'chosenOnly' : 'chosenArea';
  // Six equal ratings have no lowest area: the mirror has just said that none stands out.
  const lowest = allEqual(i.ratings) ? [] : lowestAreas(i.ratings);
  if (lowest.includes(p.area)) return lowest.length === 1 ? 'lowestArea' : 'lowestTied';
  return 'filler';
}

/** The practice a card can be swapped for: the other one of its area, unless it is already offered. */
export function swapTarget(id: string, offered: readonly string[]): string | null {
  const other = otherOfArea(id);
  if (!other || offered.includes(other.id)) return null;
  return other.id;
}

/**
 * Can this practice be the first vote on this weekday (0 = Sunday)? A practice
 * with fixed weekdays only on its days; the once-a-week and once-a-month ones
 * on any day of their period.
 */
export function canMarkToday(p: OnbPractice, weekday: number): boolean {
  if (p.recurrence.type === 'daily' || p.recurrence.type === 'monthly') return true;
  return p.recurrence.days ? p.recurrence.days.includes(weekday) : true;
}

/**
 * Is this practice on the Today page tomorrow? No sentence that names a
 * practice may say "tomorrow" unless this is true for it.
 */
export function opensTomorrow(p: OnbPractice, weekdayTomorrow: number): boolean {
  if (p.recurrence.type === 'daily') return true;
  return p.recurrence.type === 'weekly' && !!p.recurrence.days && p.recurrence.days.includes(weekdayTomorrow);
}

/** The id with the lowest size rank among those that can be marked today, or null when none can. */
export function smallestMarkable(ids: readonly string[], weekday: number): string | null {
  let best: OnbPractice | null = null;
  for (const id of ids) {
    const p = practiceById(id);
    if (!p || !canMarkToday(p, weekday)) continue;
    if (!best || p.sizeRank < best.sizeRank) best = p;
  }
  return best ? best.id : null;
}
