/**
 * Date helpers of the onboarding core. Nothing here reads the clock: every
 * function takes the moment it works on.
 */

const DAY_MS = 86_400_000;
const EPOCH_2026_UTC = Date.UTC(2026, 0, 1);

function two(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/** `YYYY-MM-DD` from the local getters (the person's calendar day). */
export function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** A new Date `n` local calendar days after `d` (negative goes back). */
export function addDays(d: Date, n: number): Date {
  const out = new Date(d.getTime());
  out.setDate(out.getDate() + n);
  return out;
}

/** Whole days since 2026-01-01 UTC. The unit of the install referrer's `<day>`. */
export function daysSinceEpoch2026Utc(d: Date): number {
  return Math.floor((d.getTime() - EPOCH_2026_UTC) / DAY_MS);
}

/** Both are `YYYY-MM-DD`, which sorts as text. */
export function isOnOrBefore(dateKey: string, limitKey: string): boolean {
  return dateKey <= limitKey;
}

/**
 * Calendar days from `fromKey` to `toKey` (both `YYYY-MM-DD`); negative when
 * `toKey` is earlier. NaN when either key is not a date.
 */
export function daysBetweenKeys(fromKey: string, toKey: string): number {
  const a = keyToUtcMs(fromKey);
  const b = keyToUtcMs(toKey);
  return Math.round((b - a) / DAY_MS);
}

function keyToUtcMs(key: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}
