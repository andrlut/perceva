import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { track } from '@/lib/analytics';
import { PresenceError, type PresenceStatus, usePresenceStatus, useStartDedication } from '@/lib/api/presence';
import { useT } from '@/lib/i18n';
import { confirmAction, showInfo } from '@/lib/util/confirm';
import { tokens } from '@/theme';

import { addDaysKey, P, shortDate } from './presenceTheme';

/**
 * A Dedicação: aposta moedas de presença e recebe o dobro com 7 dias de
 * registro feito no próprio dia. Folga e preencher depois não contam. Quem
 * decide e paga é o servidor (`dedication_start` + o fechamento no sync).
 *
 * Perder nunca vira texto de culpa: a Dedicação que não fechou "terminou".
 *
 * Mora na tela da Chama e entra no módulo Missões (`compact`). Sem presença
 * liberada pra conta, não desenha nada.
 */
export function DedicationCard({
  status: statusProp,
  compact = false,
}: {
  /** quem já leu o retrato passa; senão o cartão lê sozinho */
  status?: PresenceStatus | null;
  compact?: boolean;
}) {
  const own = usePresenceStatus();
  const status = statusProp === undefined ? own : statusProp;
  const { t, locale } = useT();
  const start = useStartDedication();

  if (!status) return null;
  const d = status.dedication;
  const active = d?.status === 'active';
  // Uma aposta feita agora conta a partir de hoje (se hoje já tem registro)
  // ou de amanhã: o servidor decide e o cartão diz antes de apostar.
  const startsOn = status.dedication_starts;
  const startsLine =
    startsOn === status.today
      ? t('presence.dedication.startsToday')
      : t('presence.dedication.startsOn', { date: shortDate(startsOn, locale) });

  const begin = async (stake: number) => {
    Haptics.selectionAsync().catch(() => {});
    if (status.balance < stake) {
      await showInfo(t('presence.dedication.low', { count: stake }));
      return;
    }
    const ok = await confirmAction(
      t('presence.dedication.confirmTitle'),
      t('presence.dedication.confirmBody', {
        stake,
        payout: stake * 2,
        from: shortDate(startsOn, locale),
        to: shortDate(addDaysKey(startsOn, 6), locale),
      }),
      { okText: t('presence.dedication.start'), cancelText: t('common.cancel') },
    );
    if (!ok) return;
    start.mutate(stake, {
      onSuccess: () => {
        track('presence_dedication_started', { stake });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      },
      onError: (e) => {
        const reason = e instanceof PresenceError ? e.reason : 'network';
        const key =
          reason === 'presence_low' || reason === 'dedication_active' ? reason : 'network';
        showInfo(t(`presence.errors.${key}`));
      },
    });
  };

  return (
    <View style={[styles.card, compact && styles.cardCompact]}>
      <View style={styles.head}>
        <View style={styles.iconWrap}>
          <Ionicons name="ribbon" size={18} color={P.presence} />
        </View>
        <Text style={styles.title} accessibilityRole="header">
          {active ? t('presence.dedication.active') : t('presence.dedication.title')}
        </Text>
      </View>

      {active && d ? (
        <>
          <View style={styles.days} accessibilityLabel={t('presence.dedication.progress', { done: d.days_live })}>
            {Array.from({ length: 7 }, (_, i) => {
              const key = addDaysKey(d.start_day, i);
              const done = d.live_days.includes(key);
              const isToday = key === status.today;
              return (
                <View
                  key={key}
                  style={[styles.day, done && styles.dayDone, !done && isToday && styles.dayToday]}
                >
                  {done ? <Ionicons name="checkmark" size={14} color={tokens.bg.deep} /> : null}
                </View>
              );
            })}
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.meta}>
              {d.start_day > status.today
                ? t('presence.dedication.startsOn', { date: shortDate(d.start_day, locale) })
                : t('presence.dedication.progress', { done: d.days_live })}
            </Text>
            <Text style={styles.meta}>
              {t('presence.dedication.endsOn', { date: shortDate(addDaysKey(d.start_day, 6), locale) })}
            </Text>
          </View>
          <Text style={styles.payout}>
            {t('presence.dedication.activePayout', { count: d.stake, payout: d.payout })}
          </Text>
          {!compact ? <Text style={styles.rule}>{t('presence.dedication.rule')}</Text> : null}
        </>
      ) : (
        <>
          {d?.status === 'won' ? (
            <Text style={styles.result}>{t('presence.dedication.won', { count: d.payout })}</Text>
          ) : d?.status === 'lost' ? (
            <Text style={styles.resultMuted}>{t('presence.dedication.lost')}</Text>
          ) : null}
          <Text style={styles.pitch}>{t('presence.dedication.pitch')}</Text>
          <Text style={styles.meta}>{startsLine}</Text>
          {!compact ? <Text style={styles.rule}>{t('presence.dedication.rule')}</Text> : null}
          <View style={styles.stakes}>
            {status.stakes.map((s) => {
              const can = status.balance >= s;
              return (
                <Pressable
                  key={s}
                  onPress={() => begin(s)}
                  disabled={start.isPending}
                  style={({ pressed }) => [
                    styles.stake,
                    !can && styles.stakeOff,
                    pressed && { opacity: 0.6 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={t('presence.dedication.stakeA11y', { count: s, payout: s * 2 })}
                >
                  <View style={styles.dot} />
                  <Text style={[styles.stakeText, !can && styles.stakeTextOff]}>
                    {t('presence.dedication.stake', { count: s, payout: s * 2 })}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: tokens.radius.lg,
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.border.base,
    padding: tokens.space[4],
    gap: tokens.space[2],
  },
  cardCompact: { padding: tokens.space[3] },
  head: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[2] },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: P.presenceBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: 'Manrope_800ExtraBold', fontSize: 16, color: tokens.text.hi, flexShrink: 1 },
  pitch: { ...tokens.type.body, color: tokens.text.base },
  rule: { ...tokens.type.caption, color: tokens.text.dim },
  result: { fontFamily: 'Manrope_700Bold', fontSize: 14, color: P.presence },
  resultMuted: { ...tokens.type.body, color: tokens.text.mid },
  stakes: { flexDirection: 'row', gap: tokens.space[2], marginTop: tokens.space[1] },
  stake: {
    flex: 1,
    height: 40,
    borderRadius: tokens.radius.pill,
    backgroundColor: P.presenceBg,
    borderWidth: 1,
    borderColor: P.presenceRim,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  stakeOff: { backgroundColor: 'transparent', borderColor: tokens.border.base },
  stakeText: { fontFamily: 'Manrope_700Bold', fontSize: 14, color: tokens.text.hi },
  stakeTextOff: { color: tokens.text.dim },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: P.presence },
  days: { flexDirection: 'row', justifyContent: 'space-between', marginTop: tokens.space[1] },
  day: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: tokens.border.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDone: { backgroundColor: P.presence, borderColor: P.presence },
  dayToday: { borderColor: P.presence, borderStyle: 'dashed' },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between' },
  meta: { ...tokens.type.caption, color: tokens.text.mid },
  payout: { fontFamily: 'Manrope_700Bold', fontSize: 14, color: P.presence },
});
