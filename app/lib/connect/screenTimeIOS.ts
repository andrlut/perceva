// STUB — replaced by the iOS Screen Time implementation (modules/perceva-screen-time).
import type { ScreenTimeIOSProvider } from './types';

export const screenTimeIOS: ScreenTimeIOSProvider = {
  availability: async () => 'notInBuild',
  requestAccess: async () => 'unknown',
  hasAccess: async () => false,
  pickApps: async () => 0,
  pickedCount: async () => 0,
};
