import { dayStart } from '@/lib/connect/dates';
import type { LanguageCode } from '@/lib/settings';
import { formatClock } from '@/lib/time';

/**
 * Number formatting of the Conectividades screens. Hand-rolled instead of
 * Intl so the output is the same on every engine (Hermes builds differ in
 * what toLocaleString knows), and short enough for a big number.
 */

/** "7h20" · "7h" · "45 min" (pt) — "7h 20m" · "7h" · "45 min" (en). */
export function formatMinutes(total: number, locale: LanguageCode): string {
  const m = Math.max(0, Math.round(total));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (rest === 0) return `${h}h`;
  return locale === 'en' ? `${h}h ${rest}m` : `${h}h${String(rest).padStart(2, '0')}`;
}

/** 8240 → "8.240" (pt) / "8,240" (en). */
export function formatCount(n: number, locale: LanguageCode): string {
  const sep = locale === 'en' ? ',' : '.';
  return String(Math.max(0, Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

/** The local clock time of an ISO timestamp ("23:40" / "11:40 PM"). */
export function formatIsoClock(iso: string, locale: LanguageCode): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return formatClock(d.getHours(), d.getMinutes(), locale);
}

/** The weekday initial of a local day key, from a 7-letter string that
 *  starts on Sunday (i18n `conectividades.weekInitials`). */
export function weekdayInitial(key: string, initials: string): string {
  const i = dayStart(key).getDay();
  return initials.charAt(i) || '';
}
