import { Platform } from 'react-native';

import {
  getPercevaConnect,
  type NativeAppInfo,
  type PercevaConnectNative,
} from '@/modules/perceva-connect';

import { rangeKeys } from './dates';
import { CONNECT_SCREEN_TIME_ENABLED } from './flags';
import type {
  AppInfo,
  AppUsage,
  ScreenTimeAndroidProvider,
  ScreenTimeDay,
  SourceAvailability,
} from './types';

/**
 * Screen time on Android, read on the device from UsageStats through the
 * local module modules/perceva-connect (the day's math, the cache of finished
 * days and the app icons all live in Kotlin).
 *
 * Nothing here persists: names and icons are memoized in memory for the
 * session only, and no value, minute or package name is ever logged or
 * tracked (the list of apps someone uses is sensitive personal data).
 *
 * Native rejections keep their `code` (ERR_NO_USAGE_ACCESS, ERR_USER_LOCKED,
 * ERR_BAD_DATE), so a screen can tell "access was turned off in Settings"
 * from a real failure.
 */

const MS_PER_MINUTE = 60_000;

/** Packages per getAppsInfo call: ~30 icons ≈ 100–250 KB across the bridge. */
const INFO_BATCH = 30;

/** Name + icon per package, for this session (icons are the costly part). */
const infoCache = new Map<string, AppInfo>();

function minutesOf(ms: number): number {
  return Math.round(ms / MS_PER_MINUTE);
}

function toAppInfo(raw: NativeAppInfo): AppInfo {
  const info: AppInfo = { packageName: raw.packageName, label: raw.label ?? raw.packageName };
  if (raw.icon) info.iconUri = `data:image/png;base64,${raw.icon}`;
  return info;
}

/** The module, or a throw when this source must not read (wrong platform, kill-switch, old binary). */
function readyModule(): PercevaConnectNative {
  const mod =
    Platform.OS === 'android' && CONNECT_SCREEN_TIME_ENABLED ? getPercevaConnect() : null;
  if (!mod) throw new Error('screen_time_unavailable');
  return mod;
}

/** Names and icons for `packages`, from the session memo or the OS in batches. */
async function appsInfo(
  mod: PercevaConnectNative,
  packages: string[],
): Promise<Map<string, AppInfo>> {
  const missing = Array.from(new Set(packages)).filter((p) => !infoCache.has(p));
  for (let i = 0; i < missing.length; i += INFO_BATCH) {
    const batch = await mod.getAppsInfo(missing.slice(i, i + INFO_BATCH));
    for (const raw of batch) infoCache.set(raw.packageName, toAppInfo(raw));
  }
  const out = new Map<string, AppInfo>();
  for (const p of packages) out.set(p, infoCache.get(p) ?? { packageName: p, label: p });
  return out;
}

let collator: Intl.Collator | null | undefined;

/** Alphabetical as a Brazilian reader expects ("Ábaco" next to "Abelha", case ignored). */
function compareLabels(a: AppInfo, b: AppInfo): number {
  if (collator === undefined) {
    try {
      collator = new Intl.Collator('pt-BR', { sensitivity: 'base' });
    } catch {
      collator = null;
    }
  }
  const byLabel = collator ? collator.compare(a.label, b.label) : a.label.localeCompare(b.label);
  if (byLabel !== 0) return byLabel;
  // Same name (two "Galeria" apps): keep a stable order between renders.
  if (a.packageName === b.packageName) return 0;
  return a.packageName < b.packageName ? -1 : 1;
}

export const screenTimeAndroid: ScreenTimeAndroidProvider = {
  async availability(): Promise<SourceAvailability> {
    if (Platform.OS !== 'android') return 'unsupported';
    if (!CONNECT_SCREEN_TIME_ENABLED) return 'disabled';
    return getPercevaConnect() ? 'ready' : 'notInBuild';
  },

  async hasAccess() {
    if (Platform.OS !== 'android' || !CONNECT_SCREEN_TIME_ENABLED) return false;
    const mod = getPercevaConnect();
    if (!mod) return false;
    try {
      return await mod.hasUsageAccess();
    } catch {
      return false;
    }
  },

  async openAccessSettings() {
    await readyModule().openUsageAccessSettings();
  },

  /** A day the system no longer keeps comes back with known=false (and 0 / []). */
  async readDay(date: string): Promise<ScreenTimeDay> {
    const mod = readyModule();
    const raw = await mod.getDayUsage(date);
    if (!raw.known) return { date, known: false, totalMinutes: 0, apps: [] };

    // Rounded minutes; an app that stayed under half a minute doesn't show.
    const used = raw.apps.filter((a) => minutesOf(a.ms) > 0).sort((a, b) => b.ms - a.ms);
    const infos = await appsInfo(mod, used.map((a) => a.packageName));
    const apps: AppUsage[] = used.map((a) => ({
      ...(infos.get(a.packageName) ?? { packageName: a.packageName, label: a.packageName }),
      minutes: minutesOf(a.ms),
    }));
    return { date, known: true, totalMinutes: minutesOf(raw.totalMs), apps };
  },

  async readRange(from: string, to: string) {
    const mod = readyModule();
    const keys = rangeKeys(from, to);
    // The native calls queue on one thread anyway; finished days are cache hits.
    const days = await Promise.all(keys.map((date) => mod.getDayUsage(date)));
    return days.map((d, i) => ({
      date: keys[i],
      totalMinutes: d.known ? minutesOf(d.totalMs) : null,
    }));
  },

  async listLaunchableApps(): Promise<AppInfo[]> {
    const mod = readyModule();
    const launchable = await mod.listLaunchableApps();
    const infos = await appsInfo(mod, launchable.map((a) => a.packageName));
    return launchable
      .map((a): AppInfo => {
        const info = infos.get(a.packageName);
        const out: AppInfo = { packageName: a.packageName, label: a.label };
        if (info?.iconUri) out.iconUri = info.iconUri;
        return out;
      })
      .sort(compareLabels);
  },
};

/**
 * Forget what this source kept on the phone: the native cache of finished
 * days and this session's names/icons. Call it when the person disconnects
 * screen time or revokes the consent. Works even with the kill-switch off.
 */
export async function clearScreenTimeData(): Promise<void> {
  infoCache.clear();
  const mod = getPercevaConnect();
  if (!mod) return;
  try {
    await mod.clearUsageCache();
  } catch {
    // Nothing stored or module gone: there is nothing left to clear.
  }
}
