import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { PresenceStatus } from '@/lib/api/presence';
import { useT } from '@/lib/i18n';
import { tokens } from '@/theme';

import { P } from './presenceTheme';

/**
 * A faixa da presença no topo de Hoje: UMA pílula, que abre a tela da
 * Chama. Dentro dela, o fogo com os dias e as folgas como losangos.
 *
 * Um destino, um toque: o saldo de presença e a explicação moram na tela da
 * Chama (ao lado já fica a pílula dourada de Recompensas, e duas moedas
 * lado a lado confundem). A caixa do dia tem a sua porta própria, sob o selo
 * do dia fechado (`DayBoxDoor`), e não aparece aqui.
 *
 * O zero nunca aparece em destaque: sem chama, a pílula diz "Acenda hoje"
 * (ou quantos dias faltam pra reacender), nunca "0".
 */
export function PresenceStrip({ status }: { status: PresenceStatus }) {
  const { t } = useT();
  const router = useRouter();

  const lit = status.flame > 0;
  const flameLabel = lit
    ? String(status.flame)
    : status.relight
      ? t('presence.strip.relight', { count: status.relight.need })
      : t('presence.strip.light');
  const flameA11y = lit
    ? t('presence.strip.flameA11y', { count: status.flame })
    : status.relight
      ? t('presence.strip.relightA11y', { count: status.relight.need })
      : t('presence.strip.lightA11y');
  const a11y = `${flameA11y}, ${t('presence.strip.folgas', { count: status.folgas })}`;

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          router.push('/chama');
        }}
        hitSlop={6}
        style={({ pressed }) => [styles.pill, lit && styles.pillLit, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        accessibilityHint={t('presence.strip.openHint')}
      >
        <Ionicons
          name={lit ? 'flame' : 'flame-outline'}
          size={17}
          color={lit && status.today_lit ? P.flame : lit ? P.flameCore : tokens.text.mid}
        />
        <Text
          style={[styles.flameText, !lit && styles.flameTextDim]}
          numberOfLines={1}
          importantForAccessibility="no"
        >
          {flameLabel}
        </Text>
        <View style={styles.divider} />
        <View style={styles.diamonds} importantForAccessibility="no-hide-descendants">
          {Array.from({ length: status.folgas_max }, (_, i) => (
            <Ionicons
              key={i}
              name={i < status.folgas ? 'diamond' : 'diamond-outline'}
              size={12}
              color={i < status.folgas ? P.folga : tokens.text.faint}
            />
          ))}
        </View>
        <Ionicons name="chevron-forward" size={14} color={tokens.text.dim} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[1],
    paddingBottom: tokens.space[2],
  },
  pill: {
    height: 32,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 11,
    paddingRight: 8,
    borderRadius: tokens.radius.pill,
    backgroundColor: P.chipBg,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  pillLit: { backgroundColor: P.flameBg, borderColor: P.flameRim },
  pressed: { opacity: 0.6 },
  flameText: {
    flexShrink: 1,
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 15,
    color: P.flameCore,
  },
  flameTextDim: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.text.base,
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 14,
    marginHorizontal: 2,
    backgroundColor: tokens.border.base,
  },
  diamonds: { flexDirection: 'row', gap: 3 },
});
