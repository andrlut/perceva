import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

/**
 * JS face of the local Android module "PercevaConnect"
 * (android/src/main/java/expo/modules/percevaconnect). Android only: the
 * expo-module.config.json lists no other platform, so iOS and web never see it.
 *
 * Reached ONLY through getPercevaConnect(), which uses
 * requireOptionalNativeModule: Expo Go, the web build and every binary older
 * than the one that compiled this module get null instead of a crash at import
 * (they still receive this bundle by OTA; same guard as lib/speech.ts).
 *
 * Callers go through lib/connect/screenTimeAndroid.ts, not here.
 */

/** One app's foreground time in the day, in milliseconds. */
export interface NativeAppUsage {
  packageName: string;
  ms: number;
}

export interface NativeDayUsage {
  date: string;
  /** Union of foreground time, launchers / System UI / "android" excluded. */
  totalMs: number;
  /** Most used first; the excluded packages are not here. */
  apps: NativeAppUsage[];
  /** The day is over: the numbers won't change any more. */
  complete: boolean;
  /**
   * false = the system no longer keeps that day's events (or keeps only part
   * of them) and the on-device cache doesn't have it. Totals are 0 then and
   * mean "no data", never "zero minutes". Today is always known.
   */
  known: boolean;
}

export interface NativeAppInfo {
  packageName: string;
  /** null when the app is gone or hidden by package visibility. */
  label: string | null;
  /** Small PNG (80 px), base64 without the data: prefix. */
  icon: string | null;
}

export interface NativeLaunchableApp {
  packageName: string;
  label: string;
}

/**
 * Error codes the promises reject with (`(e as { code?: string }).code`):
 *   ERR_NO_USAGE_ACCESS  "Acesso ao uso" is off
 *   ERR_USER_LOCKED      the phone wasn't unlocked since boot (no events yet)
 *   ERR_BAD_DATE         the date isn't 'YYYY-MM-DD'
 */
export interface PercevaConnectNative {
  hasUsageAccess(): Promise<boolean>;
  /** false only when no settings page could be opened at all. */
  openUsageAccessSettings(): Promise<boolean>;
  /** date = local 'YYYY-MM-DD'. Past finished days come from the on-device cache when present. */
  getDayUsage(date: string): Promise<NativeDayUsage>;
  /** Up to 200 packages per call; order follows the input (duplicates dropped). */
  getAppsInfo(packages: string[]): Promise<NativeAppInfo[]>;
  /** Apps with a drawer icon, without Perceva and launchers. Labels only (icons via getAppsInfo). */
  listLaunchableApps(): Promise<NativeLaunchableApp[]>;
  /** Deletes the cached past days (disconnect / consent revoked). */
  clearUsageCache(): Promise<void>;
}

let cached: PercevaConnectNative | null | undefined;

/** The native module, or null where this binary/platform doesn't carry it. */
export function getPercevaConnect(): PercevaConnectNative | null {
  if (cached !== undefined) return cached;
  if (Platform.OS !== 'android') {
    cached = null;
    return cached;
  }
  try {
    cached = requireOptionalNativeModule<PercevaConnectNative>('PercevaConnect');
  } catch {
    cached = null;
  }
  return cached;
}
