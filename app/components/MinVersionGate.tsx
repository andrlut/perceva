import { Ionicons } from '@expo/vector-icons';
import { usePathname } from 'expo-router';
import { BackHandler, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';

import {
  BINARY_VERSION,
  STORE_PLATFORM,
  lockApplies,
  openStorePage,
  useStoreRelease,
} from '@/lib/api/appConfig';
import { useSession } from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { tokens } from '@/theme';

/**
 * Local-only switch to SEE the screen in a dev build or on web (Metro): set it
 * to true on your machine, never commit it true. Release builds ignore it.
 */
const PREVIEW_IN_DEV = false;

/**
 * Minimum-version lock (2026-12-07, before the 1.5.0 cut). When this store's
 * app_config row carries `min_version` and THIS binary is older, the whole app
 * sits behind a full-screen "update in the store" page — for the day a server
 * change leaves an old binary unable to work. Nobody is locked by this code
 * alone: no row has `min_version` (rules in lib/api/appConfig.ts).
 *
 * Fails open everywhere: no session (app_config is signed-in only), the row
 * still loading or unreadable, no `min_version` or one above the store's own
 * version, a phone too old for the new build, Expo Go, dev clients and web —
 * all read as "not locked". Removing the key on the server unlocks on the next
 * read (a locked phone re-reads every minute); MIN_VERSION_GATE_ENABLED is the
 * OTA kill-switch.
 *
 * How it covers the app: Android uses a Modal (its own Dialog window, above
 * every screen); back closes the app instead of walking the hidden stack.
 * iPhone uses react-native-screens' FullWindowOverlay — a view on the key
 * window itself — because a Modal there is a presented view controller that
 * fails to present over a native modal screen and gets dismissed by the next
 * one. The overlay is re-added on top whenever the route changes (key), so a
 * screen pushed by a notification cannot stay above it.
 */
export function MinVersionGate() {
  const { isAuthenticated } = useSession();
  const pathname = usePathname();
  const release = useStoreRelease(isAuthenticated, true);
  const preview = __DEV__ && PREVIEW_IN_DEV;
  const locked = preview || (isAuthenticated && lockApplies(release.data));

  if (!locked) return null;

  const screen = <LockScreen onOpenStore={() => openStorePage(release.data)} />;

  if (Platform.OS === 'ios') {
    return (
      <FullWindowOverlay key={pathname} unstable_accessibilityContainerViewIsModal>
        <View style={StyleSheet.absoluteFill}>{screen}</View>
      </FullWindowOverlay>
    );
  }
  return (
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (Platform.OS === 'android') BackHandler.exitApp();
      }}
    >
      {screen}
    </Modal>
  );
}

function LockScreen({ onOpenStore }: { onOpenStore: () => void }) {
  const { t } = useT();
  const ios = STORE_PLATFORM === 'ios';
  return (
    <View style={styles.wrap}>
      <View style={styles.icon}>
        <Ionicons name="arrow-up-circle" size={34} color={tokens.brand.violet2} />
      </View>
      <Text style={styles.title} accessibilityRole="header">
        {t('minVersion.title')}
      </Text>
      <Text style={styles.body}>{t('minVersion.body')}</Text>
      <Pressable
        onPress={onOpenStore}
        style={({ pressed }) => [styles.cta, pressed && styles.pressed]}
        accessibilityRole="button"
      >
        <Text style={styles.ctaText}>{t(ios ? 'minVersion.ctaIos' : 'minVersion.cta')}</Text>
      </Pressable>
      {BINARY_VERSION != null && <Text style={styles.version}>{BINARY_VERSION}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space[4],
    backgroundColor: tokens.bg.deep,
    paddingHorizontal: tokens.space[6],
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(123, 92, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 20,
    color: tokens.text.hi,
    textAlign: 'center',
  },
  body: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 14,
    lineHeight: 20,
    color: tokens.text.mid,
    textAlign: 'center',
    maxWidth: 320,
  },
  cta: {
    marginTop: tokens.space[2],
    minHeight: 48,
    paddingHorizontal: tokens.space[6],
    borderRadius: 999,
    backgroundColor: tokens.semantic.coin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
  ctaText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 15,
    color: tokens.semantic.coinInk,
  },
  version: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 11,
    color: tokens.text.dim,
  },
});
