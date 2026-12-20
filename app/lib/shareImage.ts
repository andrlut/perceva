import { requireOptionalNativeModule } from 'expo';
import type { RefObject } from 'react';
import { Platform, TurboModuleRegistry, type View } from 'react-native';

/**
 * Hand a piece of the screen out as a picture: react-native-view-shot draws
 * ONE view (and only what is inside it) into a PNG, and expo-sharing opens
 * the phone's share sheet with that file. First user: the Letter's card
 * (app/carta-cartao.tsx).
 *
 * GUARDED like lib/speech.ts. Both packages reach their native side at
 * import time and THROW where it is missing: expo-sharing through
 * requireNativeModule('ExpoSharing'), view-shot through
 * TurboModuleRegistry.getEnforcing('RNViewShot'). The store binaries before
 * 1.5.0 do not carry them and still run this bundle, so the two packages are
 * only required after both native modules are found, and only on the first
 * share. Without them `imageShareAvailable` is false and the screen keeps
 * its screenshot path, unchanged. Both are on Expo's bundled list, so Expo
 * Go should show the button too.
 *
 * iPhone: a PNG in the share sheet offers "Save Image", and saving to Photos
 * needs NSPhotoLibraryAddUsageDescription in Info.plist, or iOS kills the
 * app. It lives in app.json (ios.infoPlist) + app/languages/*.json, so only
 * a binary built with it is safe. Expo Go has its own, so test that path in
 * the Perceva Dev or TestFlight, never in Expo Go.
 */

type SharingLib = typeof import('expo-sharing');
type ViewShotLib = typeof import('react-native-view-shot');

/** True when this binary carries both native modules (never on the web). */
export const imageShareAvailable: boolean = (() => {
  if (Platform.OS === 'web') return false;
  try {
    return (
      requireOptionalNativeModule('ExpoSharing') != null &&
      TurboModuleRegistry.get('RNViewShot') != null
    );
  } catch {
    return false;
  }
})();

let libs: { sharing: SharingLib; shot: ViewShotLib } | null | undefined;

function loadLibs(): { sharing: SharingLib; shot: ViewShotLib } | null {
  if (libs !== undefined) return libs;
  if (!imageShareAvailable) return (libs = null);
  try {
    libs = {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      sharing: require('expo-sharing') as SharingLib,
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      shot: require('react-native-view-shot') as ViewShotLib,
    };
  } catch {
    libs = null;
  }
  return libs;
}

/**
 * How long the sheet has to refuse before it counts as open. expo-sharing
 * refuses BEFORE presenting on both platforms (unreadable file, no screen
 * to present on, another share still pending on Android), so a refusal
 * lands in milliseconds; this only has to outlast that.
 */
const SHEET_OPEN_MS = 600;

/**
 * Draws the view behind `ref` into a temporary PNG and opens the share
 * sheet with it. Resolves 'opened' once the sheet is up (or already came
 * and went), 'failed' when the capture or the sheet could not happen.
 * Never throws.
 *
 * It does NOT wait for the sheet to close. On iOS, expo-sharing 14 (SDK 54)
 * only settles its promise when the person shares, or closes the sheet
 * without picking anything; pick a target and cancel inside it (Print,
 * Messages) and it may never settle. A caller holding a busy state on it
 * would stay stuck, so the wait is capped at SHEET_OPEN_MS.
 *
 * The temporary file is left for view-shot to sweep on a later start: the
 * app that received it may still be reading it when the sheet closes.
 */
export async function shareViewAsImage(
  ref: RefObject<View | null>,
  options: { dialogTitle?: string } = {},
): Promise<'opened' | 'failed'> {
  const lib = loadLibs();
  if (!lib || !ref.current) return 'failed';
  let sheet: Promise<'closed' | 'failed'>;
  try {
    const uri = await lib.shot.captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
    // iOS answers a bare path; expo-sharing only reads it as a file:// URL.
    const url = uri.startsWith('/') ? `file://${uri}` : uri;
    sheet = lib.sharing
      .shareAsync(url, {
        mimeType: 'image/png',
        UTI: 'public.png',
        dialogTitle: options.dialogTitle,
      })
      .then(
        () => 'closed' as const,
        () => 'failed' as const,
      );
  } catch {
    return 'failed';
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const opened = new Promise<'opened'>((resolve) => {
    timer = setTimeout(() => resolve('opened'), SHEET_OPEN_MS);
  });
  const first = await Promise.race([sheet, opened]);
  clearTimeout(timer);
  return first === 'failed' ? 'failed' : 'opened';
}
