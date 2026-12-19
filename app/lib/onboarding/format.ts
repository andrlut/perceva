import { translate, type TranslateOptions } from '@/lib/i18n';
import type { LanguageCode } from '@/lib/settings';
import { formatScore } from '@/lib/util/formatScore';

import type { AreaId, SubId } from './core/types';

/** The `t` of `useT()`. */
type T = (key: string, options?: TranslateOptions) => string;

/**
 * A rating as the onboarding prints it: one decimal, trailing `.0` dropped,
 * with the decimal mark of the current language (pt `2,5`, en `2.5`, both `3`).
 * Call it from a component that also calls `useT()`, so it re-renders when the
 * language changes.
 */
export function fmtScore(value: number): string {
  return formatScore(value).replace('.', translate('onboarding.shared.decimal'));
}

/** A time of day: pt `07:00`, `17:30`; en `7:00 AM`, `5:30 PM`. */
export function fmtTime(hour: number, minute: number, locale: LanguageCode): string {
  const mm = minute < 10 ? `0${minute}` : `${minute}`;
  if (locale === 'pt') return `${hour < 10 ? `0${hour}` : hour}:${mm}`;
  return `${hour % 12 === 0 ? 12 : hour % 12}:${mm} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** Interpolate this for `{{terms}}` and `{{privacy}}` of `onboarding.account.consent`, then `splitConsent`. */
export const CONSENT_SENTINEL = '\u0000';

export type ConsentPart = { kind: 'text'; text: string } | { kind: 'link'; link: 'terms' | 'privacy' };

/**
 * Splits `t('onboarding.account.consent', { terms: CONSENT_SENTINEL, privacy: CONSENT_SENTINEL })`
 * into plain text and the two links, in reading order. Both languages name the
 * terms first and the privacy policy second; the link labels are
 * `onboarding.account.terms` and `onboarding.account.privacy`.
 */
export function splitConsent(text: string): ConsentPart[] {
  const links = ['terms', 'privacy'] as const;
  const parts: ConsentPart[] = [];
  text.split(CONSENT_SENTINEL).forEach((piece, i) => {
    if (i > 0) {
      const link = links[i - 1];
      if (link) parts.push({ kind: 'link', link });
    }
    if (piece.length > 0) parts.push({ kind: 'text', text: piece });
  });
  return parts;
}

/** The area's name: the existing `dimensions.<id>.label`. */
export function areaLabel(t: T, area: AreaId): string {
  return t(`dimensions.${area}.label`);
}

/** The sub-area's name: the existing `subs.<id>.label`. */
export function subLabel(t: T, sub: SubId): string {
  return t(`subs.${sub}.label`);
}
