import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatMinutes } from '@/components/connect/format';
import {
  CONNECT_PLATFORM,
  useScreenTimeSource,
  useScreenTimeTotals,
  useTodayKey,
} from '@/lib/connect/hooks';
import { useT } from '@/lib/i18n';
import { useModuleEnabled } from '@/lib/modules';
import { avisoLiberado } from '@/lib/notifications/aviso';
import { tokens } from '@/theme';

/** Below this the card never shows, whatever the average. */
export const SCREEN_USE_MIN = 60;
/** How far above the mean of the 7 days before counts as "muito". */
const ABOVE_AVERAGE_MIN = 15;
/** With no average yet (first days connected): an absolute bar. */
const NO_AVERAGE_MIN = 180;

const DISMISS_KEY = 'perceva.screenuse.dismissed.v1';

/**
 * Pure: should "Você já usou muito o celular hoje" show? Today's minutes
 * against the mean of the 7 days before (useScreenTimeTotals).
 */
export function screenUseIsHigh(today: number | null, previousAverage: number | null): boolean {
  if (today == null || today < SCREEN_USE_MIN) return false;
  if (previousAverage == null) return today >= NO_AVERAGE_MIN;
  return today >= previousAverage + Math.max(ABOVE_AVERAGE_MIN, previousAverage * 0.1);
}

/**
 * The OTA half of "Você já usou muito o celular hoje" (Perceva Dev only):
 * a card on top of Hoje when today's screen time is well above the person's
 * own week. It is read when the app is opened — the notice AT the moment it
 * happens, with the app closed, needs a background task (Android) or a
 * DeviceActivity monitor (iPhone), so it waits for build 1.6. Android only:
 * on iPhone the minutes never reach the app. Closed = gone until tomorrow.
 * Nothing of it leaves the phone.
 */
export function ScreenUseCard({ enabled = true }: { enabled?: boolean }) {
  const { t, locale } = useT();
  const router = useRouter();
  const today = useTodayKey();
  const liberado = avisoLiberado() && CONNECT_PLATFORM === 'android';
  const moduleOn = useModuleEnabled('conectividades');
  const screen = useScreenTimeSource(liberado && moduleOn);
  const totals = useScreenTimeTotals(today, liberado && enabled && screen.canRead);
  const [dismissed, setDismissed] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    if (!liberado) return;
    AsyncStorage.getItem(DISMISS_KEY)
      .then((v) => setDismissed(v))
      .catch(() => setDismissed(null));
  }, [liberado]);

  if (!liberado || !enabled || dismissed === undefined || dismissed === today) return null;
  const week = totals.data?.week;
  const todayMinutes = week?.[week.length - 1]?.totalMinutes ?? null;
  const average = totals.data?.previousAverage ?? null;
  if (!screenUseIsHigh(todayMinutes, average) || todayMinutes == null) return null;

  const close = () => {
    setDismissed(today);
    AsyncStorage.setItem(DISMISS_KEY, today).catch(() => {});
  };

  return (
    <View style={styles.card} accessibilityRole="summary">
      <View style={styles.head}>
        <Ionicons name="phone-portrait-outline" size={16} color={tokens.semantic.warn} />
        <Text style={styles.title}>
          {t('aviso.screenUse.title', { value: formatMinutes(todayMinutes, locale) })}
        </Text>
        <Pressable
          onPress={close}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t('aviso.screenUse.close')}
        >
          <Ionicons name="close" size={18} color={tokens.text.dim} />
        </Pressable>
      </View>
      <Text style={styles.body}>
        {average != null
          ? t('aviso.screenUse.above', {
              value: formatMinutes(todayMinutes - average, locale),
            })
          : t('aviso.screenUse.noAverage')}
      </Text>
      <Pressable
        onPress={() => router.push('/conectividades')}
        hitSlop={8}
        accessibilityRole="button"
      >
        <Text style={styles.action}>{t('aviso.screenUse.open')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: tokens.space[3],
    padding: tokens.space[3],
    borderRadius: tokens.radius.lg,
    backgroundColor: 'rgba(255, 159, 67, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 159, 67, 0.45)',
    gap: 6,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { ...tokens.type.h3, fontSize: 15, color: tokens.text.hi, flex: 1 },
  body: { ...tokens.type.body, color: tokens.text.mid },
  action: { ...tokens.type.body, fontFamily: 'Manrope_800ExtraBold', color: tokens.semantic.warn },
});
