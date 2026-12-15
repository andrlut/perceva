import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBottomSafeClearance } from '@/components/BottomNavBar';
import { PrivacyFooter, openConnectPrivacy } from '@/components/connect/ConnectParts';
import { HealthCard } from '@/components/connect/HealthCard';
import { ScreenTimeCard } from '@/components/connect/ScreenTimeCard';
import { ScreenInfoButton } from '@/components/guide/ScreenInfoButton';
import { ConnectGuide, useConnectGuidePrompt } from '@/components/guide/screens/ConnectGuide';
import { InfoSheet } from '@/components/InfoSheet';
import { ScreenBackground } from '@/components/ScreenBackground';
import { requestAutoFill } from '@/lib/autofill/AutoFillSync';
import { autoFillLiberado } from '@/lib/autofill/flags';
import { useConnectRefresh, useRefreshConnectOnFocus, useTodayKey } from '@/lib/connect/hooks';
import { useT } from '@/lib/i18n';
import { useRequireModule } from '@/lib/modules';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { tokens } from '@/theme';

/**
 * Conectividades (module `conectividades`, the first FREE module) — sleep,
 * exercise and steps from Health Connect / Apple Saúde, and screen time,
 * read on this phone and shown here. Nothing read goes to the server: the
 * only server write of the module is the consent receipt.
 *
 * One card per source (components/connect/HealthCard, ScreenTimeCard), each
 * walking its own states; connecting goes through /conectividades-conectar
 * (the LGPD consent, before any OS sheet). Pull to refresh re-reads both.
 */
export default function ConectividadesScreen() {
  const router = useRouter();
  const { t } = useT();
  const on = useRequireModule('conectividades');
  const today = useTodayKey();
  const bottomClearance = useBottomSafeClearance();
  const [helpOpen, setHelpOpen] = useState(false);
  const guidePrompt = useConnectGuidePrompt();
  const refresh = useConnectRefresh();
  const pull = usePullToRefresh(refresh);
  useRefreshConnectOnFocus();
  // Prática automática (Perceva Dev): opening the screen also fills the
  // automatic practices from what it reads (lib/autofill/AutoFillSync).
  useFocusEffect(
    useCallback(() => {
      if (autoFillLiberado()) requestAutoFill();
    }, []),
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenBackground>
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.6 }]}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
          >
            <Ionicons name="chevron-back" size={22} color={tokens.text.hi} />
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={styles.headerEyebrow}>{t('conectividades.eyebrow')}</Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {t('conectividades.title')}
            </Text>
          </View>
          <ScreenInfoButton
            onPress={() => setHelpOpen(true)}
            a11yLabel={t('conectividades.help.a11y')}
          />
        </View>

        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: bottomClearance + tokens.space[6] }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={pull.refreshing}
              onRefresh={pull.onRefresh}
              tintColor={tokens.text.mid}
            />
          }
        >
          {!on ? (
            <ActivityIndicator color={tokens.semantic.coin} style={styles.loading} />
          ) : (
            <>
              <HealthCard on={on} today={today} />
              <ScreenTimeCard on={on} today={today} />
              <PrivacyFooter
                text={t('conectividades.footer')}
                policyLabel={t('conectividades.privacy')}
                onPolicy={openConnectPrivacy}
              />
            </>
          )}
        </ScrollView>
      </ScreenBackground>

      <InfoSheet
        visible={helpOpen}
        onClose={() => setHelpOpen(false)}
        title={t('conectividades.help.title')}
        aiPrompt={guidePrompt}
      >
        <ConnectGuide />
      </InfoSheet>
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
    paddingTop: tokens.space[3],
    gap: tokens.space[4],
  },
  loading: { marginTop: tokens.space[8] },
});
