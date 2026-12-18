import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBottomSafeClearance } from '@/components/BottomNavBar';
import { DedicationCard } from '@/components/presence/DedicationCard';
import { P, shortDate } from '@/components/presence/presenceTheme';
import { ScreenBackground } from '@/components/ScreenBackground';
import { track } from '@/lib/analytics';
import {
  boxOf,
  oddsPercent,
  PresenceError,
  type PresenceSource,
  useBuyFolga,
  usePresence,
} from '@/lib/api/presence';
import { useT } from '@/lib/i18n';
import { presencaLiberada } from '@/lib/presence/flags';
import { showInfo } from '@/lib/util/confirm';
import { tokens } from '@/theme';

const SOURCES: PresenceSource[] = ['open', 'record', 'mood', 'recanto'];
const SOURCE_ICONS: Record<PresenceSource, keyof typeof Ionicons.glyphMap> = {
  open: 'phone-portrait-outline',
  record: 'checkmark-circle-outline',
  mood: 'happy-outline',
  recanto: 'bulb-outline',
};

/**
 * A Chama: o retrato inteiro da presença. A chama e os recordes, o reacender
 * (com o caminho pra preencher o que ficou pra trás), as folgas (e a troca de
 * presença por folga), a moeda de presença e de onde ela vem, a caixa do dia
 * com as chances, e a Dedicação.
 *
 * Tudo vem do servidor (`presence_sync`); a tela só desenha. O zero da chama
 * nunca é o destaque, e nenhum texto cobra.
 */
export default function ChamaScreen() {
  const router = useRouter();
  const { t, locale } = useT();
  const bottomClearance = useBottomSafeClearance();
  const q = usePresence();
  const buy = useBuyFolga();
  const s = q.data && q.data.enabled ? q.data : null;

  const tracked = useRef(false);
  useEffect(() => {
    if (s && !tracked.current) {
      tracked.current = true;
      track('presence_screen_opened', { flame: s.flame });
    }
  }, [s]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const buyFolga = () => {
    if (!s || buy.isPending) return;
    Haptics.selectionAsync().catch(() => {});
    buy.mutate(undefined, {
      onSuccess: () => {
        track('presence_folga_bought');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      },
      onError: (e) => {
        const reason = e instanceof PresenceError ? e.reason : 'network';
        const key = reason === 'presence_low' || reason === 'folga_full' ? reason : 'network';
        showInfo(t(`presence.errors.${key}`));
      },
    });
  };

  const header = (
    <View style={styles.header}>
      <Pressable
        onPress={goBack}
        hitSlop={10}
        style={({ pressed }) => [styles.back, pressed && { opacity: 0.6 }]}
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
      >
        <Ionicons name="chevron-back" size={24} color={tokens.text.hi} />
        <Text style={styles.headerTitle} numberOfLines={1}>
          {t('presence.screen.title')}
        </Text>
      </Pressable>
    </View>
  );

  if (!presencaLiberada() || (q.data && !q.data.enabled)) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Stack.Screen options={{ headerShown: false }} />
        <ScreenBackground>{header}</ScreenBackground>
      </SafeAreaView>
    );
  }

  const lit = (s?.flame ?? 0) > 0;
  const boxToday = s ? boxOf(s, s.today_calendar) : null;
  const priceOk = s ? s.balance >= s.price_folga : false;
  const folgasFull = s ? s.folgas >= s.folgas_max : true;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenBackground>
        {header}
        {!s ? (
          <View style={styles.loading}>
            <ActivityIndicator color={tokens.brand.violet2} />
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={[styles.content, { paddingBottom: bottomClearance }]}
            showsVerticalScrollIndicator={false}
          >
            {/* A chama */}
            <View style={styles.hero}>
              <View style={styles.heroIcon}>
                <View style={[styles.glowOuter, !lit && styles.glowOff]} />
                <View style={[styles.glowInner, !lit && styles.glowOff]} />
                <Ionicons name={lit ? 'flame' : 'flame-outline'} size={72} color={lit ? P.flame : tokens.text.dim} />
              </View>
              {lit ? (
                <View style={styles.heroNumberRow}>
                  <Text style={styles.heroNumber}>{s.flame}</Text>
                  <Text style={styles.heroUnit}>{t('presence.screen.days', { count: s.flame })}</Text>
                </View>
              ) : (
                <Text style={styles.heroLight}>{t('presence.strip.light')}</Text>
              )}
              <Text style={styles.heroLine}>
                {s.today_lit ? t('presence.screen.litToday') : t('presence.screen.unlitToday')}
              </Text>
            </View>

            {/* Reacender */}
            {s.relight ? (
              <View style={[styles.card, styles.relightCard]}>
                <Text style={styles.cardTitle}>{t('presence.screen.relightTitle')}</Text>
                <Text style={styles.cardBody}>
                  {t('presence.screen.relightBody', {
                    count: s.relight.need,
                    flame: s.relight.flame,
                    date: shortDate(s.relight.by, locale),
                  })}
                </Text>
                <Pressable
                  onPress={() => router.push('/history')}
                  style={({ pressed }) => [styles.outlineBtn, pressed && { opacity: 0.6 }]}
                  accessibilityRole="button"
                >
                  <Ionicons name="calendar-outline" size={16} color={tokens.text.hi} />
                  <Text style={styles.outlineBtnText}>{t('presence.screen.fillBack')}</Text>
                </Pressable>
              </View>
            ) : null}

            {/* Só com a chama acesa: "sua Chama seguiu" com ela apagada seria falso. */}
            {lit && s.folga_days.length > 0 ? (
              <View style={styles.notice}>
                <Ionicons name="diamond" size={13} color={P.folga} />
                <Text style={styles.noticeText}>
                  {t('presence.screen.folgasUsed', { count: s.folga_days.length })}
                </Text>
              </View>
            ) : null}

            {/* Recordes */}
            <Text style={styles.section}>{t('presence.screen.recordsTitle')}</Text>
            <View style={styles.grid}>
              <Stat label={t('presence.screen.bestFlame')} value={s.best_flame} icon="flame" color={P.flame} />
              <Stat label={t('presence.screen.monthDays')} value={s.month_days} icon="calendar" color={P.presence} />
              <Stat label={t('presence.screen.bestMonth')} value={s.best_month_days} icon="trophy" color={P.flameCore} />
              <Stat label={t('presence.screen.totalDays')} value={s.total_days} icon="sunny" color={P.folga} />
            </View>
            <Pressable onPress={() => router.push('/history')} style={styles.linkRow} accessibilityRole="button">
              <Text style={styles.linkHint}>{t('presence.screen.fillBackHint')}</Text>
              <Ionicons name="chevron-forward" size={14} color={tokens.text.mid} />
            </Pressable>

            {/* Folgas */}
            <Text style={styles.section}>{t('presence.screen.folgasTitle')}</Text>
            <View style={styles.card}>
              <View style={styles.folgaRow}>
                {Array.from({ length: s.folgas_max }, (_, i) => (
                  <Ionicons
                    key={i}
                    name={i < s.folgas ? 'diamond' : 'diamond-outline'}
                    size={26}
                    color={i < s.folgas ? P.folga : tokens.text.faint}
                  />
                ))}
                <Text style={styles.folgaCount}>{t('presence.strip.folgas', { count: s.folgas })}</Text>
              </View>
              <Text style={styles.cardBody}>{t('presence.screen.folgasBody')}</Text>
              <Pressable
                onPress={buyFolga}
                disabled={folgasFull || !priceOk || buy.isPending}
                style={({ pressed }) => [
                  styles.fillBtn,
                  (folgasFull || !priceOk) && styles.fillBtnOff,
                  pressed && { opacity: 0.7 },
                ]}
                accessibilityRole="button"
              >
                {buy.isPending ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={[styles.fillBtnText, (folgasFull || !priceOk) && styles.fillBtnTextOff]}>
                    {folgasFull
                      ? t('presence.screen.folgasFull')
                      : t('presence.screen.buyFolga', { price: s.price_folga })}
                  </Text>
                )}
              </Pressable>
            </View>

            {/* Moeda de presença */}
            <Text style={styles.section}>{t('presence.screen.presenceTitle')}</Text>
            <View style={styles.card}>
              <View style={styles.balanceRow}>
                <View style={styles.balanceDot} />
                <Text style={styles.balance}>{s.balance}</Text>
              </View>
              <Text style={styles.cardBody}>{t('presence.screen.presenceBody')}</Text>
              <View style={styles.sources}>
                {SOURCES.map((src) => {
                  const got = s.earned_today.includes(src);
                  return (
                    <View key={src} style={styles.sourceRow}>
                      <Ionicons name={SOURCE_ICONS[src]} size={18} color={got ? P.presence : tokens.text.dim} />
                      <Text style={[styles.sourceLabel, got && styles.sourceLabelGot]}>
                        {t(`presence.screen.sources.${src}`)}
                      </Text>
                      <Text style={[styles.sourceState, got && styles.sourceStateGot]}>
                        {got ? `+1 · ${t('presence.screen.earned')}` : t('presence.screen.pending')}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* Caixa do dia */}
            <Text style={styles.section}>{t('presence.screen.boxTitle')}</Text>
            <View style={styles.card}>
              <View style={styles.boxHead}>
                <Ionicons name="gift" size={22} color={boxToday ? tokens.text.dim : P.flameCore} />
                <Text style={styles.cardBody}>
                  {boxToday
                    ? t('presence.screen.boxDone')
                    : s.today_live
                      ? t('presence.screen.boxBody')
                      : t('presence.screen.boxLocked')}
                </Text>
              </View>
              <Text style={styles.oddsTitle}>{t('presence.screen.oddsTitle')}</Text>
              {oddsPercent(s.odds).map((o, i) => (
                <View key={`${o.kind}-${o.amount}-${i}`} style={styles.oddRow}>
                  <Text style={styles.oddLabel}>
                    {o.kind === 'coins'
                      ? t('presence.box.oddCoins', { amount: o.amount })
                      : o.kind === 'folga'
                        ? t('presence.box.oddFolga')
                        : t('presence.box.oddItem')}
                  </Text>
                  <Text style={styles.oddPct}>{o.pct}%</Text>
                </View>
              ))}
            </View>

            {/* Dedicação */}
            <Text style={styles.section}>{t('presence.dedication.title')}</Text>
            <DedicationCard status={s} />
          </ScrollView>
        )}
      </ScreenBackground>
    </SafeAreaView>
  );
}

function Stat({
  label,
  value,
  icon,
  color,
}: {
  label: string;
  value: number;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
}) {
  return (
    <View style={styles.stat}>
      <Ionicons name={icon} size={16} color={color} />
      {/* Recorde zerado não vira destaque: um traço no lugar do 0. */}
      <Text style={styles.statValue}>{value > 0 ? value : '–'}</Text>
      <Text style={styles.statLabel} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: tokens.space[2],
    paddingRight: tokens.space[4],
    paddingTop: tokens.space[2],
    paddingBottom: tokens.space[1],
  },
  back: { flexShrink: 1, height: 40, flexDirection: 'row', alignItems: 'center', gap: 2 },
  headerTitle: { flexShrink: 1, fontFamily: 'Manrope_800ExtraBold', fontSize: 17, color: tokens.text.hi },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: tokens.space[4], paddingTop: tokens.space[2], gap: tokens.space[2] },
  hero: { alignItems: 'center', paddingTop: tokens.space[2], paddingBottom: tokens.space[3] },
  heroIcon: { width: 132, height: 132, alignItems: 'center', justifyContent: 'center' },
  glowOuter: {
    position: 'absolute',
    width: 132,
    height: 132,
    borderRadius: 66,
    backgroundColor: 'rgba(255, 176, 46, 0.07)',
  },
  glowInner: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(255, 176, 46, 0.11)',
  },
  glowOff: { backgroundColor: 'rgba(155, 130, 255, 0.06)' },
  heroNumberRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 2 },
  heroNumber: { fontFamily: 'Manrope_800ExtraBold', fontSize: 56, lineHeight: 62, color: P.flameCore },
  heroUnit: { fontFamily: 'Manrope_700Bold', fontSize: 18, color: tokens.text.base },
  heroLight: { fontFamily: 'Manrope_800ExtraBold', fontSize: 26, color: tokens.text.hi, marginTop: tokens.space[2] },
  heroLine: { ...tokens.type.body, color: tokens.text.mid, textAlign: 'center', marginTop: tokens.space[1] },
  card: {
    borderRadius: tokens.radius.lg,
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.border.base,
    padding: tokens.space[4],
    gap: tokens.space[2],
  },
  relightCard: { borderColor: P.flameRim, backgroundColor: 'rgba(255, 176, 46, 0.08)' },
  cardTitle: { fontFamily: 'Manrope_800ExtraBold', fontSize: 16, color: tokens.text.hi },
  cardBody: { ...tokens.type.body, color: tokens.text.base, flexShrink: 1 },
  outlineBtn: {
    alignSelf: 'flex-start',
    height: 38,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: tokens.space[3],
  },
  outlineBtnText: { fontFamily: 'Manrope_700Bold', fontSize: 14, color: tokens.text.hi },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: tokens.space[1] },
  noticeText: { ...tokens.type.body, color: tokens.text.mid, flexShrink: 1 },
  section: {
    ...tokens.type.eyebrow,
    color: tokens.text.mid,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: tokens.space[4],
    paddingLeft: tokens.space[1],
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space[2] },
  stat: {
    flexBasis: '47%',
    flexGrow: 1,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.border.base,
    padding: tokens.space[3],
    gap: 2,
  },
  statValue: { fontFamily: 'Manrope_800ExtraBold', fontSize: 26, color: tokens.text.hi },
  statLabel: { ...tokens.type.caption, color: tokens.text.mid },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: tokens.space[1], paddingVertical: 6 },
  linkHint: { ...tokens.type.caption, color: tokens.text.mid, flexShrink: 1 },
  folgaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  folgaCount: { fontFamily: 'Manrope_700Bold', fontSize: 15, color: tokens.text.hi, marginLeft: 6 },
  fillBtn: {
    height: 44,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.brand.violet,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: tokens.space[1],
  },
  fillBtnOff: { backgroundColor: tokens.bg.surface2 },
  fillBtnText: { fontFamily: 'Manrope_700Bold', fontSize: 14, color: '#FFFFFF' },
  fillBtnTextOff: { color: tokens.text.dim },
  balanceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  balanceDot: { width: 16, height: 16, borderRadius: 8, backgroundColor: P.presence },
  balance: { fontFamily: 'Manrope_800ExtraBold', fontSize: 30, color: tokens.text.hi },
  sources: { gap: 2, marginTop: tokens.space[1] },
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[2], paddingVertical: 6 },
  sourceLabel: { ...tokens.type.body, color: tokens.text.mid, flex: 1 },
  sourceLabelGot: { color: tokens.text.hi },
  sourceState: { ...tokens.type.caption, color: tokens.text.dim },
  sourceStateGot: { color: P.presence },
  boxHead: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[2] },
  oddsTitle: {
    ...tokens.type.eyebrow,
    color: tokens.text.dim,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: tokens.space[1],
  },
  oddRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  oddLabel: { ...tokens.type.body, color: tokens.text.base },
  oddPct: { fontFamily: 'Manrope_700Bold', fontSize: 14, color: tokens.text.hi },
});
