/**
 * Validator of the install referrer the website sends through Google Play.
 *
 * Before URL encoding: `utm_source=site&utm_medium=comece&pv=1.<notes>.<day>.<src>.<chk>`
 * - `<notes>`: 6 symbols of `0123456789a`, one per area in AREA_ORDER, each the rating x 2;
 * - `<day>`: days since 2026-01-01 UTC, base 36;
 * - `<src>`: `[a-z0-9]{1,12}`; checked and thrown away, never stored or sent;
 * - `<chk>`: one base-36 symbol, `(sum of charCode(c_i) * (i + 1)) mod 36` over `1.<notes>.<day>.<src>`.
 *
 * The encoding belongs to the website: do not adjust the formula here.
 */
import { daysSinceEpoch2026Utc } from './dates';
import type { AreaId } from './types';
import { AREA_ORDER } from './types';

export type ReferrerResult =
  | { ok: true; ratings: Record<AreaId, number> }
  | { ok: false; why: 'absent' | 'format' | 'checksum' | 'future' | 'expired' };

const RE = /^1\.([0-9a]{6})\.([0-9a-z]{2,3})\.([a-z0-9]{1,12})\.([0-9a-z])$/;
const SYMBOLS = '0123456789a';

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export function parseReferrer(raw: string, today: Date, maxAgeDays: number): ReferrerResult {
  let pv: string | null = null;
  // Tolerant of extra keys and of any order.
  for (const part of raw.split('&')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq) === 'pv') {
      pv = safeDecode(part.slice(eq + 1));
      break;
    }
  }
  if (pv === null) return { ok: false, why: 'absent' };
  const m = RE.exec(pv);
  if (!m) return { ok: false, why: 'format' };
  const notes = m[1] as string;
  // "1.<notes>.<day>.<src>"
  const body = pv.slice(0, pv.lastIndexOf('.'));
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += body.charCodeAt(i) * (i + 1);
  if ((sum % 36).toString(36) !== m[4]) return { ok: false, why: 'checksum' };
  const day = parseInt(m[2] as string, 36);
  const now = daysSinceEpoch2026Utc(today);
  // One day of tolerance for time zones.
  if (day > now + 1) return { ok: false, why: 'future' };
  if (now - day > maxAgeDays) return { ok: false, why: 'expired' };
  const ratings = {} as Record<AreaId, number>;
  AREA_ORDER.forEach((a, i) => {
    ratings[a] = SYMBOLS.indexOf(notes.charAt(i)) / 2;
  });
  return { ok: true, ratings };
}
