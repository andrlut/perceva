import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Variantes do app por ambiente. `app.json` continua sendo a config inteira
 * (é o que a Play e a App Store recebem, e é de onde o `promote-production`
 * lê a versão); este arquivo só a ESTENDE.
 *
 * - sem `APP_VARIANT`: devolve o `app.json` intacto → `perceva.app`.
 *   Builds `preview`/`production`, `eas update` e o Metro caem aqui.
 * - `APP_VARIANT=development` (perfil `development` do eas.json): o
 *   "Perceva Dev", um build de desenvolvimento com pacote PRÓPRIO, que
 *   instala AO LADO do app da Play em vez de exigir desinstalá-lo.
 *
 * O que muda no Dev por causa do pacote está anotado na PR que criou isto:
 * login com Google precisa de um client OAuth Android próprio, compras do
 * RevenueCat não carregam fora da loja, e o deep link `rpgtasks://` é o
 * mesmo dos dois apps (o Android pergunta qual abrir).
 *
 * NUNCA mexa no ramo de produção daqui: o pacote `perceva.app` tem que
 * casar com o Play Console.
 *
 * (A única outra extensão é a chave PERCEVA_SCREEN_TIME_IOS, logo abaixo;
 * desligada, ela só acrescenta `extra.screenTimeIOS: false`.)
 */
const IS_DEV_VARIANT = process.env.APP_VARIANT === 'development';

/**
 * Screen Time on iPhone (Conectividades) — OFF unless PERCEVA_SCREEN_TIME_IOS=1.
 *
 * ON adds, and only then:
 *   - the @bacons/apple-targets plugin, which builds the DeviceActivityReport
 *     extension in app/targets/screen-time-report (bundle id
 *     `<app>.ScreenTimeReport`);
 *   - the `com.apple.developer.family-controls` entitlement on the app;
 *   - the App Group `group.<app bundle id>` (app + extension share the
 *     picked apps there), also written to Info.plist as `PercevaAppGroup`.
 * The local module modules/perceva-screen-time reads the SAME variable in its
 * podspec and compiles a stub without it, so an OFF build has no Screen Time
 * code, no extension and no entitlement — nothing Apple has to approve.
 *
 * How to turn it on: `"env": { "PERCEVA_SCREEN_TIME_IOS": "1" }` in the eas.json
 * build profile (EAS uses the profile env both when eas-cli reads this config
 * to sync capabilities/credentials and on the build machine's `pod install`).
 * Never just export it in a shell for `eas update`: OTA can't add the
 * extension, and the JS already gates on the native module.
 *
 * Before turning it on for any build that installs on a device (dev client,
 * preview, TestFlight, App Store), the Account Holder of team 32XULDYA45 must
 * get "Family Controls (Distribution)" marked Assigned for EACH bundle id:
 *   perceva.app, perceva.app.ScreenTimeReport
 *   (+ perceva.app.dev, perceva.app.dev.ScreenTimeReport for the Perceva Dev)
 * at https://developer.apple.com/contact/request/family-controls-distribution
 * Without it the ad hoc / App Store profiles can't carry the entitlement and
 * the build fails at signing.
 *
 * `extra.screenTimeIOS` mirrors the switch for whoever reads the config. The
 * runtime truth is the native module (`isEnabled`): an OTA update carries the
 * config of the machine that published it, not of the binary.
 */
const SCREEN_TIME_IOS = process.env.PERCEVA_SCREEN_TIME_IOS === '1';
const APPLE_TEAM_ID = '32XULDYA45';

function withVariant(base: ExpoConfig): ExpoConfig {
  if (!IS_DEV_VARIANT) return base;

  return {
    ...base,
    name: 'Perceva Dev',
    ios: { ...base.ios, bundleIdentifier: 'perceva.app.dev' },
    android: { ...base.android, package: 'perceva.app.dev' },
  };
}

function withScreenTimeIOS(config: ExpoConfig): ExpoConfig {
  if (!SCREEN_TIME_IOS) {
    return { ...config, extra: { ...config.extra, screenTimeIOS: false } };
  }

  const bundleId = config.ios?.bundleIdentifier;
  if (!bundleId) {
    throw new Error('PERCEVA_SCREEN_TIME_IOS=1 needs ios.bundleIdentifier to derive the App Group.');
  }
  const appGroup = `group.${bundleId}`;
  const currentGroups: unknown = config.ios?.entitlements?.['com.apple.security.application-groups'];
  const appGroups = Array.isArray(currentGroups)
    ? Array.from(new Set([...(currentGroups as string[]), appGroup]))
    : [appGroup];
  const appleTargets: [string, { appleTeamId: string }] = [
    '@bacons/apple-targets',
    { appleTeamId: APPLE_TEAM_ID },
  ];

  return {
    ...config,
    ios: {
      ...config.ios,
      entitlements: {
        ...config.ios?.entitlements,
        'com.apple.developer.family-controls': true,
        'com.apple.security.application-groups': appGroups,
      },
      infoPlist: { ...config.ios?.infoPlist, PercevaAppGroup: appGroup },
    },
    plugins: [...(config.plugins ?? []), appleTargets],
    extra: { ...config.extra, screenTimeIOS: true },
  };
}

export default ({ config }: ConfigContext): ExpoConfig =>
  withScreenTimeIOS(withVariant(config as ExpoConfig));
