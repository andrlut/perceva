/**
 * One sound at a time between the app's own player (AudioPane) and the one
 * the Android home-screen widget starts (lib/widget/audio): whoever starts
 * playing silences the other.
 *
 * A leaf with no imports on purpose: the widget's code is loaded before the
 * app's theme is chosen and may only reach style-free modules (index.js).
 */

let stopWidget: (() => void) | null = null;
let pauseApp: (() => void) | null = null;

/** The widget's player says how to stop it (null: it is not playing). */
export function setWidgetAudioStopper(stop: (() => void) | null): void {
  stopWidget = stop;
}

/** Called by the app's player as it starts. */
export function stopWidgetAudio(): void {
  try {
    stopWidget?.();
  } catch {
    // The other side is already gone.
  }
}

/** The app's player says how to pause it (null: nothing of the app's is
 *  playing). */
export function setAppAudioPauser(pause: (() => void) | null): void {
  pauseApp = pause;
}

/** Called by the widget's player as it starts. */
export function pauseAppAudio(): void {
  try {
    pauseApp?.();
  } catch {
    // Its screen is gone and the player with it.
  }
}
