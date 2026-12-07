import type { Ionicons } from '@expo/vector-icons';

/**
 * "Em cartaz" — the one wide card on top of the Módulos tab: what is worth
 * opening right now. A pure choice over a few facts, so a campaign enters
 * with ONE line: write its candidate and put it first in CANDIDATES (plus
 * its destination in the screen's `openSpotlight`).
 *
 * v1 (2026-12), in priority order:
 *   letter      the "Carta pra 2027" window is open and the person has not
 *               written theirs (lib/letter.ts decides) → /carta
 *   partner     a partner campaign is live and the person still has a coupon
 *               within reach to take → Recompensas, on the Parcerias page
 *   assessment  the Perfil tab is still locked (no Avaliação yet) → the
 *               Avaliação, which is what opens it
 *   week        the account is at least a week old → the Resumo da semana
 *   tutorial    a brand-new account has no closed week to read (the week
 *               screen would open on the week before it existed, all
 *               zeros) → Tutorial e vídeos
 */

export type SpotlightId = 'letter' | 'partner' | 'assessment' | 'week' | 'tutorial';

export interface Spotlight {
  id: SpotlightId;
  icon: keyof typeof Ionicons.glyphMap;
  /** i18n keys, read with `params`. */
  titleKey: string;
  lineKey: string;
  params?: Record<string, string | number>;
  /** What the tap records as `dest` (lib/nav trackNav). */
  dest: string;
}

/** The facts the choice reads. Add a field when a new candidate needs one. */
export interface SpotlightInput {
  /** The year-end letter's invitation is up (lib/letter.ts letterDoors). */
  letterInvite: boolean;
  /** The live partner campaign's brand, or null without a campaign. */
  partnerName: string | null;
  /** Coupons of that campaign the person can take right now. */
  openCoupons: number;
  /** The Perfil tab's progressive lock still holds (no Avaliação yet). */
  profileLocked: boolean;
  /** Whole days since the account was created; null while unknown. */
  accountDays: number | null;
}

type Candidate = (input: SpotlightInput) => Spotlight | null;

const letter: Candidate = ({ letterInvite }) =>
  letterInvite
    ? {
        id: 'letter',
        icon: 'mail-outline',
        titleKey: 'letter.spotlight.title',
        lineKey: 'letter.spotlight.line',
        dest: 'carta',
      }
    : null;

const partner: Candidate = ({ partnerName, openCoupons }) =>
  partnerName && openCoupons > 0
    ? {
        id: 'partner',
        icon: 'ribbon-outline',
        titleKey: 'hub.spotlight.partner.title',
        lineKey: 'hub.spotlight.partner.line',
        params: { partner: partnerName },
        dest: 'rewards',
      }
    : null;

const WEEK: Spotlight = {
  id: 'week',
  icon: 'newspaper-outline',
  titleKey: 'hub.spotlight.week.title',
  lineKey: 'hub.spotlight.week.line',
  dest: 'week',
};

const assessment: Candidate = ({ profileLocked }) =>
  profileLocked
    ? {
        id: 'assessment',
        icon: 'compass-outline',
        titleKey: 'hub.spotlight.assessment.title',
        lineKey: 'hub.spotlight.assessment.line',
        dest: 'self-assessment',
      }
    : null;

/** An unknown age reads as an old account: the week is the standing default. */
const week: Candidate = ({ accountDays }) =>
  accountDays == null || accountDays >= 7 ? WEEK : null;

const TUTORIAL: Spotlight = {
  id: 'tutorial',
  icon: 'play-circle-outline',
  titleKey: 'hub.spotlight.tutorial.title',
  lineKey: 'hub.spotlight.tutorial.line',
  dest: 'tour-replay',
};

/** In priority order; the first that applies wins. The last always does. */
const CANDIDATES: readonly Candidate[] = [letter, partner, assessment, week, () => TUTORIAL];

export function pickSpotlight(input: SpotlightInput): Spotlight {
  for (const candidate of CANDIDATES) {
    const spotlight = candidate(input);
    if (spotlight) return spotlight;
  }
  return TUTORIAL;
}
