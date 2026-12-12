import { Platform } from 'react-native';

import { getCurrentLocale } from '@/lib/i18n';
import {
  getScreenTimeModule,
  screenTimeCompiledIn,
  type PercevaScreenTimeNative,
  type ScreenTimeAuthStatus,
} from '@/modules/perceva-screen-time';

import { CONNECT_SCREEN_TIME_ENABLED } from './flags';
import type { AccessResult, ScreenTimeIOSProvider, SourceAvailability } from './types';

/**
 * Screen time on iPhone (Apple's Screen Time API), through the local module
 * modules/perceva-screen-time.
 *
 * It only exists in a build made with PERCEVA_SCREEN_TIME_IOS=1, which waits
 * on Apple granting "Family Controls (Distribution)" to the app and to its
 * report extension (app/app.config.ts). Every other binary — and Expo Go, the
 * web, Android — gets 'notInBuild' / 'unsupported' and nothing is called.
 *
 * Unlike Android there is no readDay here: the minutes never leave Apple's
 * report extension, which draws them inside <ScreenTimeReportView />. What JS
 * learns is the authorization status and how many apps are picked.
 *
 * Store rules that shape the UI around this (not enforced here): guideline
 * 4.10 forbids charging for Screen Time APIs, so this card can't sit behind
 * Premium on iOS; DPLA 3.3.3(P) forbids moving the usage data off the device.
 */

/**
 * Whether this phone shows screen time anywhere in the app. Android (and the
 * web) always do. An iPhone does only when its binary carries the real
 * Screen Time module (PERCEVA_SCREEN_TIME_IOS — the stub reports
 * isEnabled === false): App Review reads "comes in a later version" as
 * placeholder content (guideline 2.1), so that iPhone build shows no
 * screen-time card, drops the screen-time steps from the (i) and names
 * health only in the module's copy (the `…Ios` twins in i18n). The day a
 * build has it, everything comes back as it was. Synchronous and cached
 * (getScreenTimeModule), so a render can branch on it.
 */
export function screenTimeShownHere(): boolean {
  return Platform.OS !== 'ios' || screenTimeCompiledIn();
}

/** iOS major version from Platform.Version ('17.4' on iOS). */
function iosMajor(): number {
  const raw = Platform.Version;
  const major = typeof raw === 'number' ? raw : parseInt(String(raw), 10);
  return Number.isFinite(major) ? major : 0;
}

function computeAvailability(): SourceAvailability {
  if (Platform.OS !== 'ios') return 'unsupported';
  if (!CONNECT_SCREEN_TIME_ENABLED) return 'disabled';
  const mod = getScreenTimeModule();
  if (mod == null || mod.isEnabled !== true) return 'notInBuild';
  const osSupported = typeof mod.osSupported === 'boolean' ? mod.osSupported : iosMajor() >= 16;
  if (!osSupported) return 'unsupported';
  return 'ready';
}

/** The module, only when the source can actually be used now. */
function readyModule(): PercevaScreenTimeNative | null {
  return computeAvailability() === 'ready' ? getScreenTimeModule() : null;
}

function toAccess(status: ScreenTimeAuthStatus): AccessResult {
  // FamilyControls does tell a refusal apart (unlike HealthKit reads), and a
  // cancelled sheet leaves it 'notDetermined': both mean "no access now".
  return status === 'approved' ? 'granted' : 'denied';
}

function appLang(): 'pt' | 'en' {
  return getCurrentLocale() === 'en' ? 'en' : 'pt';
}

async function hasAccess(): Promise<boolean> {
  const mod = readyModule();
  if (!mod) return false;
  try {
    return (await mod.authorizationStatus()) === 'approved';
  } catch {
    return false;
  }
}

async function requestAccess(): Promise<AccessResult> {
  const mod = readyModule();
  if (!mod) return 'denied';
  try {
    return toAccess(await mod.requestAuthorization());
  } catch {
    return 'denied';
  }
}

async function pickedCount(): Promise<number> {
  const mod = readyModule();
  if (!mod) return 0;
  try {
    return await mod.pickedCount();
  } catch {
    return 0;
  }
}

export const screenTimeIOS: ScreenTimeIOSProvider = {
  availability: async () => computeAvailability(),

  requestAccess,

  hasAccess,

  async pickApps() {
    const mod = readyModule();
    if (!mod) return 0;
    // Apple's picker lists nothing without the authorization, so ask first
    // (the system sheet only shows once; later calls return at once).
    if (!(await hasAccess()) && (await requestAccess()) !== 'granted') {
      return pickedCount();
    }
    try {
      return await mod.pickApps(appLang());
    } catch {
      return pickedCount();
    }
  },

  pickedCount,
};

/**
 * Forget the picked apps on this iPhone (the person switched the source off
 * in Perceva). Outside the provider contract on purpose: the authorization
 * itself can only be revoked by the person in iOS Settings › Screen Time.
 */
export async function clearScreenTimeIOSSelection(): Promise<void> {
  const mod = readyModule();
  if (!mod) return;
  try {
    await mod.clearSelection();
  } catch {
    // nothing to undo
  }
}
