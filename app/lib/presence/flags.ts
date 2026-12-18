import * as Updates from 'expo-updates';

/**
 * Kill-switch of the presence economy (the Chama, folgas, moeda de presença,
 * caixa do dia and the Dedicação), shipped by OTA. Off = every surface hides
 * at once; nothing on the server is touched (it keeps its own switch in
 * app_config `presence`, which answers `{enabled:false}` to anyone outside it).
 */
export const PRESENCE_ENABLED: boolean = true;

/**
 * Who sees it today: development builds and the Perceva Dev standalone (OTA
 * channel 'dev-standalone'), like the boneco (lib/boneco/flags.ts). Keyed on
 * Updates.channel because it comes from the BINARY; null in Expo Go and dev
 * clients, hence __DEV__.
 */
export function presencaLiberada(): boolean {
  return PRESENCE_ENABLED && (__DEV__ || Updates.channel === 'dev-standalone');
}
