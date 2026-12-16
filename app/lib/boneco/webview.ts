import { Platform, TurboModuleRegistry } from 'react-native';

/**
 * react-native-webview, loaded only where its native side exists.
 *
 * GUARDED like lib/connect/healthAndroid.ts and lib/shareImage.ts. Metro
 * bundles the package's TypeScript source, whose WebView.android/ios files
 * import NativeRNCWebViewModule, and that module runs
 * TurboModuleRegistry.getEnforcing('RNCWebViewModule') at import time: it
 * THROWS on the web and on any binary without the native module. So nothing
 * may `import` the package statically; the one place that renders a WebView
 * (components/boneco/BonecoWeb.tsx) asks this file, and this file requires
 * the package only after the module is found.
 */

type WebViewLib = typeof import('react-native-webview');

/** True when this binary carries react-native-webview (never on the web). */
export const bonecoWebViewAvailable: boolean = (() => {
  if (Platform.OS === 'web') return false;
  try {
    return TurboModuleRegistry.get('RNCWebViewModule') != null;
  } catch {
    return false;
  }
})();

let lib: WebViewLib | null | undefined;

/** The package, or null where it is missing or failed to load. Cached. */
export function loadWebView(): WebViewLib | null {
  if (lib !== undefined) return lib;
  if (!bonecoWebViewAvailable) return (lib = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    lib = require('react-native-webview') as WebViewLib;
  } catch {
    lib = null;
  }
  return lib;
}
