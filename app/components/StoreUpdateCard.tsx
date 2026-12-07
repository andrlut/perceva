import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  BINARY_VERSION,
  STORE_PLATFORM,
  deviceCanInstall,
  isVersionNewer,
  openStorePage,
  useStoreRelease,
} from '@/lib/api/appConfig';
import { useT } from '@/lib/i18n';
import { tokens } from '@/theme';

/**
 * "There's a newer build in the store" — the one update an OTA can never
 * deliver. Compares the BINARY's runtime (Updates.runtimeVersion == native
 * app version under the appVersion policy; null in Expo Go, which correctly
 * hides the card) against this store's row in app_config (android_release /
 * ios_release), kept current by the release ritual. A phone below the new
 * build's minimum system (`min_os`) is not told about an update it cannot
 * install. Dismissible per version — a notice, not a nag; the store button is
 * always one tap away.
 */
const DISMISS_KEY = '@perceva/store_update_dismissed';

export function StoreUpdateCard() {
  const { t } = useT();
  const release = useStoreRelease();
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const latest = release.data?.version ?? null;
  const outdated =
    STORE_PLATFORM != null &&
    latest != null &&
    isVersionNewer(latest, BINARY_VERSION) &&
    deviceCanInstall(release.data);

  useEffect(() => {
    if (!outdated || latest == null) return;
    let alive = true;
    AsyncStorage.getItem(`${DISMISS_KEY}:${latest}`)
      .then((v) => {
        if (alive) {
          setDismissed(v);
          setHydrated(true);
        }
      })
      .catch(() => {
        if (alive) setHydrated(true);
      });
    return () => {
      alive = false;
    };
  }, [outdated, latest]);

  if (!outdated || !hydrated || dismissed != null || latest == null) return null;

  const openStore = () => openStorePage(release.data);
  const title = t(
    STORE_PLATFORM === 'ios' ? 'home.storeUpdate.titleIos' : 'home.storeUpdate.title',
  );

  const dismiss = () => {
    setDismissed('1');
    AsyncStorage.setItem(`${DISMISS_KEY}:${latest}`, '1').catch(() => {});
  };

  return (
    <View style={styles.card}>
      <View style={styles.icon}>
        <Ionicons name="arrow-up-circle" size={17} color={tokens.brand.violet2} />
      </View>
      <Pressable
        onPress={openStore}
        style={({ pressed }) => [styles.body, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={title}
      >
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.sub}>{t('home.storeUpdate.sub')}</Text>
      </Pressable>
      <Pressable
        onPress={dismiss}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Ionicons name="close" size={15} color={tokens.text.dim} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    marginHorizontal: tokens.space[4],
    marginTop: tokens.space[3],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: 'rgba(155, 130, 255, 0.4)',
    backgroundColor: 'rgba(123, 92, 255, 0.10)',
    paddingVertical: tokens.space[3],
    paddingHorizontal: tokens.space[3],
  },
  pressed: {
    opacity: 0.75,
  },
  icon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(123, 92, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
  },
  title: {
    fontFamily: tokens.font.familyBold,
    fontSize: 13,
    color: tokens.text.hi,
  },
  sub: {
    fontFamily: tokens.font.family,
    fontSize: 11,
    color: tokens.text.mid,
    marginTop: 1,
  },
});
