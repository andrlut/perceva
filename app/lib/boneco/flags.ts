import * as Updates from 'expo-updates';

/**
 * Kill-switch of the boneco (the 3D avatar), shipped by OTA (same pattern
 * as NAV_V2_ENABLED / CONNECT_HEALTH_ENABLED). Turning it off hides every
 * surface of it at once: the photo on the Perfil tab and its bar icon, the
 * live avatar in Perfil completo, the editor and its (i) item. Nothing saved
 * on the device is deleted; it just stops being read.
 */
export const BONECO_ENABLED: boolean = true;

/**
 * Who sees the boneco today: development builds and the Perceva Dev
 * standalone (OTA channel 'dev-standalone'). The store channels (production,
 * preview) see nothing until a later OTA widens this line.
 *
 * Keyed on Updates.channel because it comes from the BINARY; under OTA,
 * Constants.expoConfig is the publisher's config (app.config.ts), so a
 * package-based check could read the wrong app. The channel is null in Expo
 * Go and dev clients, hence __DEV__.
 */
export function bonecoLiberado(): boolean {
  return BONECO_ENABLED && (__DEV__ || Updates.channel === 'dev-standalone');
}
