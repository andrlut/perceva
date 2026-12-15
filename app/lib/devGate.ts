import * as Updates from 'expo-updates';

/**
 * Who sees a feature that is still being tried by the owner: development
 * builds and the Perceva Dev standalone (OTA channel 'dev-standalone'). The
 * store channels (production, preview) see nothing until an OTA widens the
 * feature's own line.
 *
 * Keyed on Updates.channel because it comes from the BINARY; under OTA,
 * Constants.expoConfig is the publisher's config (app.config.ts), so a
 * package-based check could read the wrong app. The channel is null in Expo
 * Go and dev clients, hence __DEV__. Same rule as the boneco's gate.
 */
export function soNoPercevaDev(): boolean {
  return __DEV__ || Updates.channel === 'dev-standalone';
}
