/**
 * The DeviceActivityReport extension of Screen Time on iPhone (Conectividades).
 *
 * Read by @bacons/apple-targets, which app/app.config.ts only adds to the
 * plugins when PERCEVA_SCREEN_TIME_IOS=1. Without the switch this folder is
 * ignored: no extension target, no entitlement, nothing to sign.
 *
 * `device-activity-report` is not in apple-targets 4.0.7: it comes from our
 * patch (patches/@bacons__apple-targets@4.0.7.patch, a copy of upstream PR
 * #208 plus the ExtensionKit product fixed to ".appex"). When the app moves
 * to SDK 55+ use the apple-targets release that ships the type and drop the
 * patch.
 *
 * Bundle id: <app>.ScreenTimeReport, i.e. perceva.app.ScreenTimeReport and,
 * in the Perceva Dev variant, perceva.app.dev.ScreenTimeReport. Apple grants
 * "Family Controls (Distribution)" per bundle id, so these names are FIXED:
 * renaming means asking Apple again.
 *
 * The App Group is the same `group.<app bundle id>` the app gets in
 * app.config.ts: the app writes the picked apps there and this extension only
 * reads them (Apple's sandbox makes it read-only and offline).
 *
 * @type {import('@bacons/apple-targets/build/config').ConfigFunction}
 */
module.exports = (config) => {
  const appBundleId = config.ios && config.ios.bundleIdentifier;
  if (!appBundleId) {
    throw new Error('[screen-time-report] ios.bundleIdentifier is required to derive the App Group.');
  }
  return {
    type: 'device-activity-report',
    name: 'ScreenTimeReport',
    displayName: 'Perceva',
    bundleIdentifier: '.ScreenTimeReport',
    // DeviceActivityReportExtension exists from iOS 16; the app keeps 15.1 and
    // simply doesn't show the card below 16.
    deploymentTarget: '16.0',
    // DeviceActivity + SwiftUI come from the target type; Label(token) needs
    // FamilyControls and the tokens are ManagedSettings types.
    frameworks: ['FamilyControls', 'ManagedSettings'],
    entitlements: {
      'com.apple.developer.family-controls': true,
      'com.apple.security.application-groups': [`group.${appBundleId}`],
    },
  };
};
