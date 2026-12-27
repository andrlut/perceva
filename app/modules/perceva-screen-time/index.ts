import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { ComponentType } from 'react';
import { Platform, type ViewProps } from 'react-native';

/**
 * JS face of the local module `PercevaScreenTime` (iOS only, ios/).
 *
 * Every iOS binary carries the module, but what it compiles depends on the
 * build switch PERCEVA_SCREEN_TIME_IOS (see ios/PercevaScreenTime.podspec):
 * without it the native side is a stub with `isEnabled === false`. Expo Go,
 * Android, the web build and binaries older than the one that added the
 * module have no module at all. Both cases read as "not in this build", and
 * nothing here throws at import time (same guard as lib/speech.ts).
 *
 * Only counts and statuses cross the bridge. The minutes of Screen Time are
 * drawn by Apple's DeviceActivityReport extension (app/targets/
 * screen-time-report) inside the native view below and never reach JS.
 */

export type ScreenTimeAuthStatus = 'notDetermined' | 'denied' | 'approved' | 'unavailable';

export interface PercevaScreenTimeNative {
  /** true only in a build made with PERCEVA_SCREEN_TIME_IOS=1. */
  readonly isEnabled: boolean;
  /** iOS 16+ (DeviceActivityReport + individual authorization). */
  readonly osSupported: boolean;
  authorizationStatus(): Promise<ScreenTimeAuthStatus>;
  /** System sheet (Face ID / passcode the first time); resolves with the status after it. */
  requestAuthorization(): Promise<ScreenTimeAuthStatus>;
  /** Apple's FamilyActivityPicker; resolves with how many apps + categories are picked. */
  pickApps(lang: 'pt' | 'en'): Promise<number>;
  pickedCount(): Promise<number>;
  /** Forgets the picked apps (stays authorized; revoking is in iOS Settings). */
  clearSelection(): Promise<number>;
}

let cachedModule: PercevaScreenTimeNative | null | undefined;

/** The native module, or null where it isn't compiled in. Never throws. */
export function getScreenTimeModule(): PercevaScreenTimeNative | null {
  if (cachedModule !== undefined) return cachedModule;
  if (Platform.OS !== 'ios') {
    cachedModule = null;
    return cachedModule;
  }
  try {
    cachedModule = requireOptionalNativeModule<PercevaScreenTimeNative>('PercevaScreenTime');
  } catch {
    cachedModule = null;
  }
  return cachedModule;
}

/** true when this binary has the real implementation (not the stub). */
export function screenTimeCompiledIn(): boolean {
  return getScreenTimeModule()?.isEnabled === true;
}

export interface ScreenTimeReportNativeProps extends ViewProps {
  /** Language of the few words the extension draws. */
  lang: 'pt' | 'en';
  /** Local day to draw, 'YYYY-MM-DD'. */
  dayKey: string;
}

let cachedView: ComponentType<ScreenTimeReportNativeProps> | null | undefined;

/**
 * The native host of DeviceActivityReport, or null where it can't exist
 * (stub build, iOS < 16, no module). Resolved once: requireNativeView
 * registers a host component and must not run on a module without the view.
 */
export function getScreenTimeReportNativeView(): ComponentType<ScreenTimeReportNativeProps> | null {
  if (cachedView !== undefined) return cachedView;
  const mod = getScreenTimeModule();
  if (mod?.isEnabled !== true || mod.osSupported !== true) {
    cachedView = null;
    return cachedView;
  }
  try {
    cachedView = requireNativeView<ScreenTimeReportNativeProps>('PercevaScreenTime');
  } catch {
    cachedView = null;
  }
  return cachedView;
}
