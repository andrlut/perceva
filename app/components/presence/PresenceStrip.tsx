import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { boxWaiting, type PresenceStatus } from '@/lib/api/presence';
import { useT } from '@/lib/i18n';
import { tokens } from '@/theme';

import { P } from './presenceTheme';

/**
 * A faixa da presença no topo de Hoje: a Chama, as folgas, o saldo de
 * presença e a caixa do dia. Tocar em qualquer parte abre a tela da Chama;
 * a caixa abre a caixa.
 *
 * O zero nunca aparece em destaque: sem chama, o chip diz "Acenda hoje" (ou
 * quantos dias faltam pra reacender), nunca "0".
 *
 * A caixa só fica pronta com o dia fechado (`dayClosed`) e um registro feito
 * hoje. Antes disso ela aparece trancada, pequena: é o lembrete de fechar o
 * dia, e tocar mostra as chances.
 */
export function PresenceStrip({
  status,
  dayClosed,
  onBox,
}: {
  status: PresenceStatus;
  dayClosed: boolean;
  /** abre a caixa (pronta) ou as chances (trancada) */
  onBox: (ready: boolean) => void;
}) {
  const { t } = useT();
  const router = useRouter();
  const reduceMotion = useReducedMotion();

  const opened = status.boxes.some((b) => b.day === status.today_calendar);
  const ready = dayClosed && boxWaiting(status);
  const showBox = !opened;

  const pulse = useSharedValue(1);
  useEffect(() => {
    if (ready && !reduceMotion) {
      pulse.value = withRepeat(
        withSequence(withTiming(1.08, { duration: 520 }), withTiming(1, { duration: 520 })),
        -1,
        false,
      );
    } else {
      pulse.value = withTiming(1, { duration: 150 });
    }
  }, [ready, reduceMotion, pulse]);
  const boxStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  const openChama = () => {
    Haptics.selectionAsync().catch(() => {});
    router.push('/chama');
  };

  const lit = status.flame > 0;
  const flameLabel = lit
    ? String(status.flame)
    : status.relight
      ? t('presence.strip.relight', { count: status.relight.need })
      : t('presence.strip.light');
  const flameA11y = lit
    ? t('presence.strip.flameA11y', { count: status.flame })
    : t('presence.strip.lightA11y');

  return (
    <View style={styles.row}>
      <Pressable
        onPress={openChama}
        style={({ pressed }) => [
          styles.chip,
          lit ? styles.flameChip : styles.flameChipDim,
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel={flameA11y}
      >
        <Ionicons
          name={lit ? 'flame' : 'flame-outline'}
          size={16}
          color={lit && status.today_lit ? P.flame : lit ? P.flameCore : tokens.text.mid}
        />
        <Text style={[styles.flameText, !lit && styles.flameTextDim]} numberOfLines={1}>
          {flameLabel}
        </Text>
      </Pressable>

      <Pressable
        onPress={openChama}
        style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={t('presence.strip.folgas', { count: status.folgas })}
      >
        <View style={styles.diamonds}>
          {Array.from({ length: status.folgas_max }, (_, i) => (
            <Ionicons
              key={i}
              name={i < status.folgas ? 'diamond' : 'diamond-outline'}
              size={10}
              color={i < status.folgas ? P.folga : tokens.text.faint}
            />
          ))}
        </View>
        <Text style={styles.chipText} numberOfLines={1}>
          {t('presence.strip.folgas', { count: status.folgas })}
        </Text>
      </Pressable>

      <Pressable
        onPress={openChama}
        style={({ pressed }) => [styles.chip, styles.presenceChip, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={t('presence.strip.balanceA11y', { count: status.balance })}
      >
        <View style={styles.presenceDot} />
        <Text style={[styles.chipText, styles.presenceText]} numberOfLines={1}>
          {t('presence.strip.balance', { count: status.balance })}
        </Text>
      </Pressable>

      {showBox ? (
        <Animated.View style={boxStyle}>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onBox(ready);
            }}
            style={({ pressed }) => [
              styles.chip,
              ready ? styles.boxReady : styles.boxLocked,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel={t('presence.strip.boxA11y')}
          >
            {/* Só o ícone: pronta ela pulsa dourada, e a porta com o nome
                fica sob o selo do dia. Assim a faixa cabe numa linha. */}
            <Ionicons name="gift" size={15} color={ready ? P.flameCore : tokens.text.dim} />
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[1],
    paddingBottom: tokens.space[2],
  },
  chip: {
    height: 30,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    borderRadius: tokens.radius.pill,
    backgroundColor: P.chipBg,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  pressed: { opacity: 0.6 },
  flameChip: { backgroundColor: P.flameBg, borderColor: P.flameRim },
  flameChipDim: {},
  flameText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 14,
    color: P.flameCore,
  },
  flameTextDim: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.text.base,
  },
  diamonds: { flexDirection: 'row', gap: 2 },
  chipText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.text.base,
  },
  presenceChip: { backgroundColor: P.presenceBg, borderColor: P.presenceRim },
  presenceDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: P.presence,
  },
  presenceText: { color: tokens.text.hi },
  boxReady: { backgroundColor: 'rgba(255, 176, 46, 0.22)', borderColor: P.flame, paddingHorizontal: 9 },
  boxLocked: { paddingHorizontal: 9 },
});
