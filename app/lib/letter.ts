import Constants from 'expo-constants';

import { dateKeyFromLocal } from '@/lib/api/history';
import type { YearWish } from '@/lib/api/yearLetter';
import type { DimensionId, TaskTemplateWithSubs } from '@/lib/db/types';

/**
 * "Carta pra 2027" — the year-end campaign (owner's call, 2026-12-01): the
 * person keeps up to three wishes for next year, each one gets a first step
 * (a catalog practice, adopted for real) and the letter stays "sealed" until
 * 31/12/2027. One person is invited as a witness, by text and link.
 *
 * Three rules shape everything here:
 *   1. Other people see the ACTION, never the wish. The wish text is private
 *      (lib/api/yearLetter); what the card and the invitation show is the
 *      seal, the areas and the first step — and the step only as the catalog
 *      practice's own title, never text the person typed.
 *   2. Free for everyone while the window is open.
 *   3. One witness, not an audience: the share is a message to one person.
 *
 * The calendar (all dates are LOCAL day keys):
 *   until 19/12    nothing shows in the store app; the route /carta already
 *                  works, so the owner writes his own first (a development
 *                  build and the Perceva Dev show the doors early)
 *   20/12 – 31/01  the doors are up: the card on Práticas, "em cartaz" and
 *                  the card on Módulos
 *   from 01/02     writing is closed; whoever has a letter keeps the Módulos
 *                  card, to read it, call the witness or delete it
 */

/** OTA kill-switch: false hides every door of the campaign. A letter that
 *  was already kept stays readable on its route. */
export const LETTER_ENABLED: boolean = true;

/**
 * Builds that open the letter ahead of its calendar: a development build and
 * the Perceva Dev (perceva.app.dev), the owner's test app that runs on its
 * own, away from the PC. The store app (perceva.app) never does.
 */
const OPENS_EARLY: boolean =
  __DEV__ ||
  Constants.expoConfig?.android?.package === 'perceva.app.dev' ||
  Constants.expoConfig?.ios?.bundleIdentifier === 'perceva.app.dev';

/** The year the letter wishes for. */
export const LETTER_YEAR = 2027;

/** First local day the doors show in the store app. */
export const LETTER_OPENS_ON = '2026-12-20';

/** Last local day to write or rewrite a letter. */
export const LETTER_WRITE_UNTIL = '2027-01-31';

/** The campaign's page, as sent to the witness and printed on the card. */
export const LETTER_URL = 'https://perceva.app/2027';
export const LETTER_URL_LABEL = 'perceva.app/2027';

export type LetterPhase = 'before' | 'open' | 'closed';

export function letterPhase(todayKey: string = dateKeyFromLocal(new Date())): LetterPhase {
  if (todayKey < LETTER_OPENS_ON) return 'before';
  return todayKey <= LETTER_WRITE_UNTIL ? 'open' : 'closed';
}

/** Whether a letter can still be written or rewritten. True before the
 *  opening day too: the route is how the owner tests ahead of the launch. */
export function letterWritable(todayKey?: string): boolean {
  return letterPhase(todayKey) !== 'closed';
}

/** Last local day one of the letter's returns is still ahead. */
export const LETTER_LAST_RETURN = '2027-12-31';

/**
 * The invitation (the card on Práticas, "em cartaz") can only show in this
 * window, so a letter is only looked for there while it holds. A
 * development build and the Perceva Dev open it ahead of the calendar.
 */
export function letterInviteWindow(todayKey?: string): boolean {
  if (!LETTER_ENABLED) return false;
  const phase = letterPhase(todayKey);
  return phase === 'open' || (phase === 'before' && OPENS_EARLY);
}

/**
 * Whether the app START looks for a letter — it does so only to arm the
 * letter's returns, so: not before the opening day in the store app (nobody
 * out there has a letter yet), and not after the last return.
 */
export function letterReturnsWindow(todayKey: string = dateKeyFromLocal(new Date())): boolean {
  if (!LETTER_ENABLED) return false;
  if (letterPhase(todayKey) === 'before' && !OPENS_EARLY) return false;
  return todayKey <= LETTER_LAST_RETURN;
}

export interface LetterDoors {
  /** The standing card on the Módulos tab. */
  hubCard: boolean;
  /** The invitation: the card on Práticas and "em cartaz". */
  invite: boolean;
}

/**
 * Which doors show. `hasLetter` is null while the answer is on its way: no
 * invitation is drawn until it is known (it would flash at someone who has
 * already written).
 */
export function letterDoors(hasLetter: boolean | null, todayKey?: string): LetterDoors {
  if (!LETTER_ENABLED) return { hubCard: false, invite: false };
  if (letterInviteWindow(todayKey)) return { hubCard: true, invite: hasLetter === false };
  // Before the opening (store app) or after the window: only a letter that
  // exists has a door.
  return { hubCard: hasLetter === true, invite: false };
}

/**
 * When the app comes back to the letter — one local notification each, at
 * 09:00, each with its own id (lib/notifications). `month` is 0-based.
 */
export const LETTER_RETURNS = [
  { id: 'jan', year: 2027, month: 0, day: 1 },
  { id: 'feb', year: 2027, month: 1, day: 1 },
  { id: 'jul', year: 2027, month: 6, day: 1 },
  { id: 'dec', year: 2027, month: 11, day: 31 },
] as const;

export type LetterReturnId = (typeof LETTER_RETURNS)[number]['id'];

export const LETTER_RETURN_HOUR = 9;

// ─── The first step ────────────────────────────────────────────────────────

/** The catalog practices of an area, in catalog order: the choices for a
 *  wish of that area. */
export function stepOptions(
  templates: readonly TaskTemplateWithSubs[],
  dim: DimensionId,
): TaskTemplateWithSubs[] {
  return templates.filter((tpl) => tpl.primary_dimension_id === dim);
}

/**
 * The step a wish starts with: the first practice of its area the person
 * does not already have (a first step should be new), else the first one.
 * Wishes of one letter sit in different areas, so two never compete for the
 * same practice.
 */
export function suggestedStep(
  options: readonly TaskTemplateWithSubs[],
  adopted: ReadonlySet<string>,
): string | null {
  return (options.find((tpl) => !adopted.has(tpl.id)) ?? options[0])?.id ?? null;
}

/**
 * The one step the card and the invitation show: the first wish that has a
 * catalog practice still in the catalog. Its title is the catalog's text.
 */
export function publicStep(
  wishes: readonly YearWish[],
  templates: readonly TaskTemplateWithSubs[] | undefined,
): TaskTemplateWithSubs | null {
  if (!templates) return null;
  for (const wish of wishes) {
    if (!wish.templateId) continue;
    const tpl = templates.find((x) => x.id === wish.templateId);
    if (tpl) return tpl;
  }
  return null;
}
