import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tokens } from '@/theme';

/**
 * "Em cartaz" — the wide gold card on top of the Módulos tab. Which content
 * it shows is decided by `pickSpotlight` (components/hub/spotlight.ts); this
 * is only the drawing: a gold badge, the small "EM CARTAZ" eyebrow, a title,
 * one line, and the chevron.
 *
 * `loading` keeps the card's place with two placeholder bars while the
 * choice is still open (the partner queries have not answered), so the
 * content never swaps under the person's thumb. Without `onPress` it is
 * inert (the guide's replica).
 */
export function HubSpotlight({
  eyebrow,
  icon,
  title,
  line,
  loading = false,
  onPress,
}: {
  eyebrow: string;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  line: string;
  loading?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={loading || !onPress}
      accessibilityRole="button"
      accessibilityLabel={loading ? eyebrow : `${eyebrow}. ${title}. ${line}`}
      accessibilityState={{ busy: loading }}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
    >
      <LinearGradient
        colors={tokens.gradient.bankCard}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.badge}>
        <Ionicons name={icon} size={20} color={tokens.semantic.coin} />
      </View>
      <View style={styles.col}>
        <Text style={styles.eyebrow} numberOfLines={1}>
          {eyebrow}
        </Text>
        {loading ? (
          <>
            <View style={[styles.bar, styles.barTitle]} />
            <View style={[styles.bar, styles.barLine]} />
          </>
        ) : (
          <>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            <Text style={styles.line} numberOfLines={2}>
              {line}
            </Text>
          </>
        )}
      </View>
      {loading ? null : (
        <Ionicons name="chevron-forward" size={18} color={tokens.semantic.coin} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    minHeight: 84,
    padding: tokens.space[3],
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: tokens.semantic.coinRim,
    backgroundColor: tokens.bg.surface,
    overflow: 'hidden',
  },
  badge: {
    width: 40,
    height: 40,
    borderRadius: tokens.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 200, 61, 0.16)',
  },
  col: { flex: 1, minWidth: 0 },
  eyebrow: {
    ...tokens.type.eyebrow,
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: tokens.semantic.coinLight,
  },
  title: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 16,
    lineHeight: 21,
    color: tokens.text.hi,
    marginTop: 2,
  },
  line: {
    ...tokens.type.caption,
    fontFamily: 'Manrope_500Medium',
    color: tokens.text.mid,
    marginTop: 1,
  },
  // Stand in for the title (16/21) and the line (12/16).
  bar: {
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.border.strong,
  },
  barTitle: { width: '62%', height: 11, marginTop: 7, marginBottom: 5 },
  barLine: { width: '44%', height: 8, marginTop: 5, marginBottom: 4 },
});
