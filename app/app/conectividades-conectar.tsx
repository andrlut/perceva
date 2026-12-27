import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConnectConsent } from '@/components/connect/ConnectConsent';
import { ConnectNote, openConnectPrivacy } from '@/components/connect/ConnectParts';
import { DEFAULT_PICKED_PACKAGES } from '@/components/connect/suggestedApps';
import { ScreenBackground } from '@/components/ScreenBackground';
import { useGrantConnectConsent, type ConnectScope } from '@/lib/api/connectConsent';
import { healthProvider } from '@/lib/connect/health';
import {
  CONNECT_PLATFORM,
  connectKeys,
  trackConnect,
  useHealthSource,
  useScreenTimeSource,
} from '@/lib/connect/hooks';
import { screenTimeAndroid } from '@/lib/connect/screenTimeAndroid';
import { screenTimeIOS } from '@/lib/connect/screenTimeIOS';
import { useConnectPrefs, type ConnectPrefs } from '@/lib/connect/store';
import { useT } from '@/lib/i18n';
import { useRequireModule } from '@/lib/modules';
import { showInfo } from '@/lib/util/confirm';
import { tokens } from '@/theme';

/**
 * /conectividades-conectar?fonte=saude|tela — the LGPD consent of one
 * source, specific and prominent, BEFORE any OS sheet (art. 11 I; and on
 * Android the in-app disclosure the Play policy asks for ahead of
 * Settings › Acesso ao uso).
 *
 * "Concordo e conectar" records the receipt on the server first
 * (connect_consent_grant). If that fails nothing is switched on and nothing
 * is asked of the OS. Then:
 *   saúde       the system permission sheet (Health Connect / HealthKit)
 *   tela, Android  first connection pre-picks the big social apps that are
 *                  installed, then Settings › Acesso ao uso (the card
 *                  re-checks when the person comes back)
 *   tela, iPhone   the Screen Time authorization (Face ID sheet)
 * Closing or "Agora não" records nothing.
 */
export default function ConectividadesConectarScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const { t } = useT();
  const params = useLocalSearchParams<{ fonte?: string }>();
  const isHealth = params.fonte !== 'tela';
  const scope: ConnectScope = isHealth ? 'health' : 'screen_time';

  const on = useRequireModule('conectividades');
  const health = useHealthSource(on && isHealth);
  const screen = useScreenTimeSource(on && !isHealth);
  const src = isHealth ? health : screen;
  const { ready: prefsReady, prefs, update } = useConnectPrefs();
  const grant = useGrantConnectConsent();
  const [busy, setBusy] = useState(false);

  const C = 'conectividades.consent';
  const available = src.availability === 'ready';
  const unavailable = src.availability != null && !available;
  const canAccept = on && available && prefsReady && !busy;

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/conectividades' as Href);
  };

  const connectHealth = async () => {
    await update({ health: true });
    trackConnect('on', 'health');
    try {
      await healthProvider.requestAccess();
    } catch {
      // the sheet failed to open; the card shows "Dar permissão"
    }
    await qc.invalidateQueries({ queryKey: connectKeys.health() });
    leave();
  };

  const connectScreenAndroid = async () => {
    const patch: Partial<ConnectPrefs> = { screenTime: true };
    if (!prefs.appsChosen) {
      // First connection: start with the usual time sinks that are
      // installed, so the card has something to show on day one.
      try {
        const installed = new Set(
          (await screenTimeAndroid.listLaunchableApps()).map((a) => a.packageName),
        );
        patch.apps = DEFAULT_PICKED_PACKAGES.filter((p) => installed.has(p));
        patch.appsChosen = true;
      } catch {
        // no list: the picker fills it later
      }
    }
    await update(patch);
    trackConnect('on', 'screen_time');
    let hasAccess = false;
    try {
      hasAccess = await screenTimeAndroid.hasAccess();
    } catch {
      // unknown = ask for it
    }
    leave();
    // Settings opens over the app; coming back re-checks the card
    // (refetchOnWindowFocus on the access query).
    if (!hasAccess) screenTimeAndroid.openAccessSettings().catch(() => {});
  };

  const connectScreenIOS = async () => {
    await update({ screenTime: true });
    trackConnect('on', 'screen_time');
    try {
      await screenTimeIOS.requestAccess();
    } catch {
      // declined: the card offers "Permitir"
    }
    await qc.invalidateQueries({ queryKey: connectKeys.screen() });
    leave();
  };

  const accept = async () => {
    if (!canAccept) return;
    setBusy(true);
    // 1. The receipt. Without it, nothing is switched on or asked.
    try {
      const res = await grant.mutateAsync(scope);
      if (!res.ok) throw new Error('consent_refused');
    } catch (e) {
      setBusy(false);
      // 54000 = the migration's cap of 20 consent changes in 24 h.
      const limit = (e as { code?: string } | null)?.code === '54000';
      await showInfo(t(`${C}.failTitle`), t(limit ? `${C}.failLimitBody` : `${C}.failBody`));
      return;
    }
    // 2. Switch on here, then the OS.
    try {
      if (isHealth) await connectHealth();
      else if (CONNECT_PLATFORM === 'android') await connectScreenAndroid();
      else await connectScreenIOS();
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenBackground>
        <View style={styles.header}>
          <Pressable
            onPress={leave}
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.6 }]}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
          >
            <Ionicons name="chevron-back" size={22} color={tokens.text.hi} />
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={styles.headerEyebrow}>{t('conectividades.title')}</Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {t(`${C}.headerTitle`)}
            </Text>
          </View>
          <View style={styles.iconBtn} />
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <ConnectConsent
            source={isHealth ? 'health' : 'screen'}
            platform={CONNECT_PLATFORM}
            onPolicy={openConnectPrivacy}
          />
          {unavailable ? <ConnectNote text={t(`${C}.unavailable`)} /> : null}
          {src.availabilityFailed ? <ConnectNote text={t('conectividades.readFailed')} /> : null}
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            onPress={leave}
            disabled={busy}
            style={({ pressed }) => [styles.btn, styles.btnGhost, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
          >
            <Text style={styles.btnGhostText}>{t(`${C}.decline`)}</Text>
          </Pressable>
          <Pressable
            onPress={accept}
            disabled={!canAccept}
            style={({ pressed }) => [
              styles.btn,
              styles.btnGold,
              !canAccept && { opacity: 0.5 },
              pressed && { opacity: 0.85 },
            ]}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canAccept, busy }}
          >
            {busy ? (
              <ActivityIndicator color={tokens.semantic.coinInk} />
            ) : (
              <Text style={styles.btnGoldText}>{t(`${C}.accept`)}</Text>
            )}
          </Pressable>
        </View>
      </ScreenBackground>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[3],
    paddingBottom: tokens.space[2],
    gap: tokens.space[3],
  },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerEyebrow: {
    ...tokens.type.eyebrow,
    color: tokens.text.dim,
    textTransform: 'uppercase',
    letterSpacing: 1.4,
  },
  headerTitle: { ...tokens.type.h2, color: tokens.text.hi },
  content: {
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[2],
    paddingBottom: tokens.space[6],
    gap: tokens.space[3],
  },
  // The pinned pair of day-voice's consent: decline + the gold primary.
  footer: {
    flexDirection: 'row',
    gap: tokens.space[2],
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[2],
    paddingBottom: tokens.space[3],
  },
  btn: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    height: 52,
    borderRadius: tokens.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnGold: { backgroundColor: tokens.semantic.coin },
  btnGoldText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 15,
    color: tokens.semantic.coinInk,
  },
  btnGhost: { borderWidth: 1, borderColor: tokens.border.strong },
  btnGhostText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 15,
    color: tokens.text.hi,
  },
});
