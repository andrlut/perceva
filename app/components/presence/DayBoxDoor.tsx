import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useT } from '@/lib/i18n';
import { tokens } from '@/theme';

import { P } from './presenceTheme';

/**
 * A porta da caixa do dia, logo abaixo do selo do dia fechado. É a ÚNICA
 * porta da caixa em Hoje (a faixa da Chama não tem presente): está onde a
 * pessoa olha quando fecha o dia, com nome e "Grátis". Só aparece quando a
 * caixa está pronta (dia fechado + registro feito hoje + ainda não aberta);
 * quem decide isso é a tela de Hoje. As chances ficam na tela da Chama.
 */
export function DayBoxDoor({ onPress }: { onPress: () => void }) {
  const { t } = useT();
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [styles.door, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
      accessibilityLabel={t('presence.strip.boxA11y')}
    >
      <View style={styles.icon}>
        <Ionicons name="gift" size={22} color={P.flameCore} />
      </View>
      <View style={styles.texts}>
        <Text style={styles.title}>{t('presence.screen.boxOpen')}</Text>
        <Text style={styles.sub}>{t('presence.box.free')}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={P.flameCore} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  door: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    marginTop: tokens.space[3],
    padding: tokens.space[3],
    borderRadius: tokens.radius.lg,
    backgroundColor: 'rgba(255, 176, 46, 0.12)',
    borderWidth: 1,
    borderColor: P.flameRim,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 176, 46, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1, gap: 2 },
  title: { fontFamily: 'Manrope_800ExtraBold', fontSize: 15, color: tokens.text.hi },
  sub: { ...tokens.type.caption, color: tokens.text.mid },
});
