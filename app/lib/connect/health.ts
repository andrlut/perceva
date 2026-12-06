// STUB — replaced by the health implementation (Health Connect / HealthKit).
import type { HealthProvider } from './types';

export const healthProvider: HealthProvider = {
  platformName: '',
  availability: async () => 'notInBuild',
  openInstall: async () => {},
  requestAccess: async () => 'unknown',
  hasAccess: async () => null,
  readDay: async (date) => ({ date, sleep: null, exercises: [], steps: null }),
  readSleepRange: async () => [],
  disconnect: async () => {},
  openSettings: async () => {},
};
