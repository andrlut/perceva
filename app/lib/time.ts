import { getCurrentLocale, translate } from '@/lib/i18n';
import type { LanguageCode } from '@/lib/settings';

const LOCALE_MAP: Record<LanguageCode, string> = {
  en: 'en-US',
  pt: 'pt-BR',
};

/** BCP-47 tag for a language code ('pt' → 'pt-BR'), defaulting to the
 *  current app locale. The one home for this mapping — don't inline it. */
export function bcp47(locale?: LanguageCode): string {
  return LOCALE_MAP[locale ?? getCurrentLocale()];
}

/**
 * Locale-aware "Good morning," / "Bom dia," etc. The trailing comma is part of
 * the translation so PT and EN agree on the punctuation style.
 */
export function timeOfDayGreeting(date: Date = new Date()): string {
  const h = date.getHours();
  if (h < 5) return translate('home.greeting.night') + ',';
  if (h < 12) return translate('home.greeting.morning') + ',';
  if (h < 18) return translate('home.greeting.afternoon') + ',';
  return translate('home.greeting.evening') + ',';
}

export function formatLongDate(date: Date = new Date(), locale?: LanguageCode): string {
  return date.toLocaleDateString(bcp47(locale), {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Noon of a local YYYY-MM-DD day. Where a retro completion is stamped (it
 * sits squarely inside the day), and a safe Date to format the day from.
 */
export function noonOfDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 12);
}

/** "Sábado, 28 de novembro" / "Saturday, November 28" for a YYYY-MM-DD day. */
export function formatDateKey(dateKey: string, locale?: LanguageCode): string {
  const raw = noonOfDateKey(dateKey).toLocaleDateString(bcp47(locale), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/** "07:42" (pt-BR) / "7:42 AM" (en-US). hour12 is left to the locale. */
export function formatTimeOfDay(
  input: Date | string,
  locale?: LanguageCode,
): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  return d.toLocaleTimeString(bcp47(locale), {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * "21:00" (pt-BR) · "9:00 PM" (en-US). Formats a bare hour/minute pair.
 *
 * pt is built by hand rather than routed through toLocaleTimeString: under
 * `hour: 'numeric'` the zero-padding depends on how Hermes' ICU resolves the
 * pattern, and under `'2-digit'` en-US renders "09:00 PM", which reads broken.
 */
export function formatClock(
  hour: number,
  minute: number,
  locale?: LanguageCode,
): string {
  const lang = locale ?? getCurrentLocale();
  if (lang !== 'en') {
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/** Hour-only chip label: "21" (pt-BR) · "9 PM" (en-US). */
export function formatHourShort(hour: number, locale?: LanguageCode): string {
  const lang = locale ?? getCurrentLocale();
  if (lang !== 'en') return String(hour).padStart(2, '0');
  const d = new Date();
  d.setHours(hour, 0, 0, 0);
  return d.toLocaleTimeString('en-US', { hour: 'numeric' });
}

/** Compact uppercase format for dense headers — e.g. "SUN, MAY 3" / "DOM, 3 MAI". */
export function formatCompactDate(date: Date = new Date(), locale?: LanguageCode): string {
  const tag = bcp47(locale);
  const dow = date.toLocaleDateString(tag, { weekday: 'short' }).toUpperCase();
  const md = date.toLocaleDateString(tag, { month: 'short', day: 'numeric' }).toUpperCase();
  return `${dow}, ${md}`;
}

/** Uppercase short weekday for a 0=Sunday..6=Saturday index — "DOM" / "SUN".
 *  Derived from Intl over a fixed reference week (2024-01-07 was a Sunday),
 *  never from a locale catalog — day names are the locale's job. */
export function weekdayShortByIndex(day: number, locale?: LanguageCode): string {
  return new Date(2024, 0, 7 + day)
    .toLocaleDateString(bcp47(locale), { weekday: 'short' })
    .replace(/\.$/, '')
    .toUpperCase();
}

/** Big-headline date for the V3 home — split form so the caller can style
 *  the month/day fragment distinctly.
 *
 *  English: { weekday: "Sunday,", monthDay: "May 24" }
 *  Portuguese: { weekday: "Segunda,", monthDay: "24 de mai" }
 *
 *  - Capitalizes the weekday (Portuguese `toLocaleDateString` returns it
 *    lowercase).
 *  - Strips the trailing period that pt-BR adds to the abbreviated month
 *    (e.g. "mai." → "mai") — looks weird in a big headline.
 *  - Strips the "-feira" suffix from Portuguese weekdays
 *    (Mon-Fri come as "segunda-feira", "terça-feira", etc.) — Saturday
 *    and Sunday are already short ("sábado", "domingo") so they pass
 *    through untouched. The full form was wrapping / clipping next to
 *    the ring in 360-wide phones.
 */
export function formatHeroDate(
  date: Date = new Date(),
  locale?: LanguageCode,
): { weekday: string; monthDay: string } {
  const tag = bcp47(locale);
  const weekdayRaw = date.toLocaleDateString(tag, { weekday: 'long' });
  const trimmed = weekdayRaw.replace(/-feira$/i, '');
  const cap = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  const monthDay = date
    .toLocaleDateString(tag, { month: 'short', day: 'numeric' })
    .replace(/\.$/, '');
  return { weekday: `${cap},`, monthDay };
}

/**
 * Friendly relative time for past timestamps.
 *
 * "just now" / "agora" → "5m ago" / "5min" → "2h ago" / "2h" → "3d ago" / "3d" →
 * full short date if older than a week. Keeps strings short to fit in dense
 * lists.
 */
export function timeAgo(input: Date | string, now: Date = new Date(), locale?: LanguageCode): string {
  const past = typeof input === 'string' ? new Date(input) : input;
  const diffSec = Math.max(0, Math.floor((now.getTime() - past.getTime()) / 1000));
  const lang = locale ?? getCurrentLocale();
  if (diffSec < 45) return lang === 'pt' ? 'agora' : 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return lang === 'pt' ? `${diffMin}min` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return lang === 'pt' ? `${diffHr}h` : `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return lang === 'pt' ? `${diffDay}d` : `${diffDay}d ago`;
  return past.toLocaleDateString(bcp47(locale), { month: 'short', day: 'numeric' });
}

/**
 * Format a number with locale-appropriate thousands/decimal separators. Used
 * for XP, coin counts, skill values etc.
 */
export function formatNumber(value: number, locale?: LanguageCode): string {
  return new Intl.NumberFormat(bcp47(locale)).format(value);
}
