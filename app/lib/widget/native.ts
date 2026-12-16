import { Platform, TurboModuleRegistry, type TurboModule } from 'react-native';

/**
 * What the widget's native side can do beyond the library as published —
 * added by our patch of it (patches/react-native-android-widget@*.patch), so
 * only a binary built with the patch has it. Everything here answers "not
 * there" on an older binary, and the callers fall back to the library's own
 * calls and to JS timers.
 *
 * No import from the app (see app/index.js: nothing styled may load here).
 */

/** How one drawing went on the native side, in ms (all optional: only the
 *  path that keeps unchanged rows says how its time was spent). */
export interface DrawTimings {
  /** Waiting behind earlier drawings. */
  queuedMs?: number;
  /** From asked to handed to the launcher. */
  totalMs?: number;
  drawMs?: number;
  /** Building the views of both themes. */
  buildMs?: number;
  /** Encoding and writing the two main pictures. */
  rootMs?: number;
  /** The list rows: building, encoding and writing the ones that changed. */
  rowsMs?: number;
  /** Putting it together and handing it to the launcher. */
  publishMs?: number;
  rows?: number;
  rowsKept?: number;
  rowCache?: boolean;
}

interface PatchedWidgetModule extends TurboModule {
  drawWidgetByIdAsync?: (
    config: object,
    widgetName: string,
    widgetId: number,
    options: { rowCache: boolean },
  ) => Promise<DrawTimings>;
  sleep?: (ms: number) => Promise<void>;
}

let looked = false;
let found: PatchedWidgetModule | null = null;

function patched(): PatchedWidgetModule | null {
  if (!looked) {
    looked = true;
    try {
      found = Platform.OS === 'android' ? (TurboModuleRegistry.get('AndroidWidget') as PatchedWidgetModule | null) : null;
    } catch {
      found = null;
    }
  }
  return found;
}

/** Draw one widget off the shared native thread and hear when it is out;
 *  null when the binary cannot (then: the library's own drawing). */
export function nativeDraw(): NonNullable<PatchedWidgetModule['drawWidgetByIdAsync']> | null {
  const m = patched();
  if (!m || typeof m.drawWidgetByIdAsync !== 'function') return null;
  return (config, widgetName, widgetId, options) => m.drawWidgetByIdAsync!(config, widgetName, widgetId, options);
}

/** Whether `wait` runs on the native timer (for the tap's telemetry). */
export function hasNativeTimer(): boolean {
  const m = patched();
  return !!m && typeof m.sleep === 'function';
}

/**
 * Resolve after `ms`. On a patched binary the timer is native and does not
 * depend on the screen; React Native's own timers stand still while the app
 * is paused and no headless task is counted as running — where the widget
 * does its work. Never rejects.
 */
export function wait(ms: number): Promise<void> {
  const delay = Math.max(0, Math.round(ms));
  const m = patched();
  if (m && typeof m.sleep === 'function') {
    try {
      return m.sleep(delay).then(
        () => {},
        () => {},
      );
    } catch {
      // Falls through to the JS timer.
    }
  }
  return new Promise((resolve) => setTimeout(resolve, delay));
}
