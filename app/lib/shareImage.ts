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
 * Draws the view behind `ref` into a temporary PNG and opens the share
 * sheet with it. Resolves 'shared' once the sheet has shown and closed
 * (both platforms only resolve after presenting it), 'failed' when the
 * capture or the sheet could not happen. Never throws.
 *
 * The temporary file is left for view-shot to sweep on a later start: the
 * app that received it may still be reading it when the sheet closes.
 */
export async function shareViewAsImage(
  ref: RefObject<View | null>,
  options: { dialogTitle?: string } = {},
): Promise<'shared' | 'failed'> {
  const lib = loadLibs();
  if (!lib || !ref.current) return 'failed';
  try {
    const uri = await lib.shot.captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
    // iOS answers a bare path; expo-sharing only reads it as a file:// URL.
    const url = uri.startsWith('/') ? `file://${uri}` : uri;
    await lib.sharing.shareAsync(url, {
      mimeType: 'image/png',
      UTI: 'public.png',
      dialogTitle: options.dialogTitle,
    });
    return 'shared';
  } catch {
    return 'failed';
  }
}
