import { Platform } from 'react-native';

import { rangeKeys } from './dates';
import { healthAndroid } from './healthAndroid';
import { healthIOS } from './healthIOS';
import type { HealthProvider } from './types';

/**
 * Where sleep, exercise and steps come from on this platform:
 *   Android → Health Connect (lib/connect/healthAndroid)
 *   iOS     → HealthKit, the Saúde app (lib/connect/healthIOS)
 *   web     → nothing to read
 * Both native providers guard their own module, so importing this file is
 * safe everywhere (Expo Go, web, binaries without the native code).
 */

const unsupportedHealth: HealthProvider = {
  platformName: '',
  availability: async () => 'unsupported',
  openInstall: async () => {},
  requestAccess: async () => 'denied',
  hasAccess: async () => false,
  readDay: async (date) => ({ date, sleep: null, exercises: [], steps: null }),
  readSleepRange: async (from, to) => rangeKeys(from, to).map((date) => ({ date, asleepMinutes: null })),
  disconnect: async () => {},
  openSettings: async () => {},
};

export const healthProvider: HealthProvider =
  Platform.OS === 'android' ? healthAndroid : Platform.OS === 'ios' ? healthIOS : unsupportedHealth;
