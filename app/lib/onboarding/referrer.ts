import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import { parseReferrer } from './core/referrerParse';
import type { AreaId, OnbDevice } from './core/types';
import { useOnbDevice } from './device';
import { ONB_REFERRER_MAX_AGE_DAYS, ONB_REFERRER_TIMEOUT_MS } from './flags';

/**
 * The Play install referrer: how six ratings given on the website reach a
 * fresh Android install. iOS and web never read it.
 *
 * `expo-application` is not a dependency of the app; its native module is
 * reached by name and may be missing from the binary. Missing, slow or
 * failing all answer null, and the flow simply asks for the ratings.
 */

type AppModule = { getInstallReferrerAsync?: () => Promise<string> };

/** The raw referrer string, or null (not Android, no module, the timer won, or the call failed). */
export async function readInstallReferrer(timeoutMs: number): Promise<string | null> {
  if (Platform.OS !== 'android') return null;
  let mod: AppModule | null = null;
  try {
    mod = requireOptionalNativeModule<AppModule>('ExpoApplication');
  } catch {
    mod = null;
  }
  if (!mod || typeof mod.getInstallReferrerAsync !== 'function') return null;
  // The native call has no timeout of its own.
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      mod.getInstallReferrerAsync(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);
  } catch {
    return null;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

let checking: Promise<Record<AreaId, number> | null> | null = null;

/**
 * Reads and validates the referrer at most once per device record: Play keeps
 * returning the same string for 90 days, and a person who started over must
 * not get the site's ratings again after changing them.
 *
 * Returns the ratings only for a valid referrer. The outcome is written to
 * the device record whatever happened; nothing of the referrer's content is
 * stored or sent.
 */
export function checkReferrerOnce(): Promise<Record<AreaId, number> | null> {
  if (Platform.OS !== 'android') return Promise.resolve(null);
  if (checking) return checking;
  checking = (async () => {
    const store = useOnbDevice.getState();
    await store.load();
    const device = useOnbDevice.getState().device;
    if (!device || device.referrer !== null) return null;

    let outcome: NonNullable<OnbDevice['referrer']>['outcome'] = 'error';
    let ratings: Record<AreaId, number> | null = null;
    const raw = await readInstallReferrer(ONB_REFERRER_TIMEOUT_MS);
    if (raw !== null) {
      const parsed = parseReferrer(raw, new Date(), ONB_REFERRER_MAX_AGE_DAYS);
      if (parsed.ok) {
        outcome = 'used';
        ratings = parsed.ratings;
      } else {
        outcome = parsed.why === 'absent' ? 'none' : 'invalid';
      }
    }
    await store.setReferrer({ checkedAt: new Date().toISOString(), outcome });
    return ratings;
  })().finally(() => {
    // A later call must find the outcome in the device record, not this answer again.
    checking = null;
  });
  return checking;
}
