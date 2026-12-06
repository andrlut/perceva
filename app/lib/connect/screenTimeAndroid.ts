// STUB — replaced by the Android usage implementation (modules/perceva-connect).
import type { ScreenTimeAndroidProvider } from './types';

export const screenTimeAndroid: ScreenTimeAndroidProvider = {
  availability: async () => 'notInBuild',
  hasAccess: async () => false,
  openAccessSettings: async () => {},
  readDay: async (date) => ({ date, totalMinutes: 0, apps: [] }),
  readRange: async () => [],
  listLaunchableApps: async () => [],
};
