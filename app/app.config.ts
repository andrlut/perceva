import type { ConfigContext, ExpoConfig } from 'expo/config';
import { AndroidConfig, withAndroidManifest } from 'expo/config-plugins';

/**
 * Variantes do app por ambiente. `app.json` continua sendo a config inteira
 * (é o que a Play e a App Store recebem, e é de onde o `promote-production`
 * lê a versão); este arquivo só a ESTENDE.
 *
 * - sem `APP_VARIANT`: devolve o `app.json` intacto → `perceva.app`.
 *   Builds `preview`/`production`, `eas update` e o Metro caem aqui.
 * - `APP_VARIANT=development` (perfis `development` e `dev-standalone` do
 *   eas.json): o "Perceva Dev", com pacote PRÓPRIO e ícone próprio, que
 *   instala AO LADO do app da Play em vez de exigir desinstalá-lo.
 *   `development` é o dev client (precisa do Metro); `dev-standalone` é um
 *   APK de release com o JS dentro, que roda sozinho longe do PC e recebe
 *   OTA pelo canal `dev-standalone`.
 *
 * O que muda no Dev por causa do pacote está anotado na PR que criou isto:
 * login com Google precisa de um client OAuth Android próprio, compras do
 * RevenueCat não carregam fora da loja, e o deep link `rpgtasks://` é o
 * mesmo dos dois apps (o Android pergunta qual abrir).
 *
 * NUNCA mexa no ramo de produção daqui: o pacote `perceva.app` tem que
 * casar com o Play Console.
 *
 * As outras extensões, todas logo abaixo:
 * - a chave PERCEVA_SCREEN_TIME_IOS: desligada, ela só acrescenta
 *   `extra.screenTimeIOS: false`;
 * - o Google no iPhone e o arquivo do Firebase (GOOGLE_IOS_URL_SCHEME,
 *   GOOGLE_SERVICES_JSON): sem as variáveis, nada muda;
 * - a meta-data que desliga o auto-init do FCM no manifesto do Android
 *   (sempre; sem o arquivo do Firebase ela não faz nada).
 */
const IS_DEV_VARIANT = process.env.APP_VARIANT === 'development';

/**
 * Google login on iPhone + the Firebase file (build 1.5.0). Both come from
 * EAS environment variables, never from this public repo:
 *
 * - GOOGLE_IOS_URL_SCHEME: the REVERSED client id of the Google OAuth iOS
 *   client (`com.googleusercontent.apps.<id>`). It is a public value (it ends
 *   up in Info.plist), so it may also live in the eas.json profile env. Without
 *   it the google-signin plugin runs with no options, as in 1.4.0: the button
 *   works on Android and Google login does NOT work on iPhone. The JS side
 *   (`iosClientId` in lib/auth/google.ts, and showing the button on iPhone)
 *   comes later by OTA, once the client exists.
 *   Apple rule 4.8: Google on iPhone needs Sign in with Apple next to it —
 *   expo-apple-authentication is in app.json for that.
 * - GOOGLE_SERVICES_JSON: an EAS "file" variable holding google-services.json
 *   (Firebase project with perceva.app AND perceva.app.dev). It is the base
 *   for remote push on Android; 1.5.0 ships no token code. Without it the
 *   build has no Firebase at all.
 */
const GOOGLE_IOS_URL_SCHEME = process.env.GOOGLE_IOS_URL_SCHEME?.trim() || null;
const GOOGLE_SERVICES_JSON = process.env.GOOGLE_SERVICES_JSON?.trim() || null;
const GOOGLE_SIGNIN_PLUGIN = '@react-native-google-signin/google-signin';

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

  // Ícone próprio (fundo verde-petróleo + etiqueta DEV), pra nunca confundir
  // com o app oficial quando os dois estão instalados. A versão monocromática
  // (ícones temáticos do Android) segue a mesma.
  return {
    ...base,
    name: 'Perceva Dev',
    icon: './assets/images/dev/icon.png',
    ios: { ...base.ios, bundleIdentifier: 'perceva.app.dev' },
    android: {
      ...base.android,
      package: 'perceva.app.dev',
      adaptiveIcon: {
        ...base.android?.adaptiveIcon,
        foregroundImage: './assets/images/dev/android-icon-foreground.png',
        backgroundImage: './assets/images/dev/android-icon-background.png',
      },
    },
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

function withGoogle(config: ExpoConfig): ExpoConfig {
  let next = config;
  if (GOOGLE_IOS_URL_SCHEME) {
    if (!GOOGLE_IOS_URL_SCHEME.startsWith('com.googleusercontent.apps.')) {
      throw new Error('GOOGLE_IOS_URL_SCHEME must be the reversed iOS client id (com.googleusercontent.apps.…).');
    }
    next = {
      ...next,
      plugins: (next.plugins ?? []).map((p) =>
        p === GOOGLE_SIGNIN_PLUGIN ? [GOOGLE_SIGNIN_PLUGIN, { iosUrlScheme: GOOGLE_IOS_URL_SCHEME }] : p,
      ),
    };
  }
  if (GOOGLE_SERVICES_JSON) {
    next = { ...next, android: { ...next.android, googleServicesFile: GOOGLE_SERVICES_JSON } };
  }
  return next;
}

/**
 * With google-services.json in the build, the Firebase Messaging SDK (pulled
 * in by expo-notifications) would create a token and an installation id on
 * its own at startup, before the person ever accepts push — and the stores'
 * data forms would have to declare a device id. This keeps it off until the
 * app asks for a token on purpose. Harmless without the Firebase file.
 */
function withFcmAutoInitOff(config: ExpoConfig): ExpoConfig {
  return withAndroidManifest(config, (c) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(
      app,
      'firebase_messaging_auto_init_enabled',
      'false',
    );
    return c;
  });
}

export default ({ config }: ConfigContext): ExpoConfig =>
  withFcmAutoInitOff(withGoogle(withScreenTimeIOS(withVariant(config as ExpoConfig))));
