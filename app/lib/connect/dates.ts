import { dateKeyFromLocal } from '@/lib/api/history';

/**
 * Local-day helpers shared by every Conectividades source. A day is the
 * person's calendar day in the device's time zone, keyed 'YYYY-MM-DD'.
 */

export function todayKey(now: Date = new Date()): string {
  return dateKeyFromLocal(now);
}

/** Local midnight that starts `key`. */
export function dayStart(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

/** Local midnight that ends `key` (= start of the next day). */
export function dayEnd(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d + 1, 0, 0, 0, 0);
}

/** `key` shifted by `n` days (negative = back). DST-safe: works on calendar fields. */
export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dateKeyFromLocal(new Date(y, m - 1, d + n, 12, 0, 0, 0));
}

/** Every key from `from` to `to`, inclusive, oldest first. Empty when from > to. */
export function rangeKeys(from: string, to: string): string[] {
  const out: string[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) {
    out.push(k);
    if (out.length > 400) break; // guard against a malformed range
  }
  return out;
}
