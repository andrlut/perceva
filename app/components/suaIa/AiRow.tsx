import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tokens } from '@/theme';

/**
 * One row of the Sua IA screen (app/sua-ia.tsx). Every row is the same card
 * with the same anatomy, so the list reads as siblings:
 *
 *   icon (38, violet) · name over ONE caption · trailing control
 *
 * The trailing control is the chevron for a door (the row itself is the
 * button) or whatever `trailing` passes — the switch of "IA no app", in
 * which case the row is a plain View and the switch is the only control.
 *
 * Same badge as the Conector rows and the guides' steps (GuideStep).
 */
export function AiRow({
  icon,
  title,
  sub,
  onPress,
  disabled = false,
  trailing,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  /** The row's one line of state. */
  sub: string;
  /** A door. Omitted = the control is `trailing`. */
  onPress?: () => void;
  /** A door that cannot open right now: dimmed and inert. */
  disabled?: boolean;
  /** Replaces the chevron. */
  trailing?: React.ReactNode;
}) {
  const body = (
    <>
      <View style={styles.icon}>
        <Ionicons name={icon} size={18} color={disabled ? tokens.text.dim : tokens.brand.violet2} />
      </View>
      <View style={styles.text}>
        <Text style={[styles.title, disabled && styles.titleOff]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.sub} numberOfLines={2}>
          {sub}
        </Text>
      </View>
      {trailing ?? <Ionicons name="chevron-forward" size={18} color={tokens.text.dim} />}
    </>
  );

  if (!onPress) return <View style={styles.row}>{body}</View>;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.row, disabled && styles.rowOff, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      accessibilityState={{ disabled }}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    minHeight: 64,
    paddingVertical: tokens.space[3],
    paddingHorizontal: tokens.space[4],
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: tokens.border.base,
    backgroundColor: tokens.bg.surface,
  },
  // A disabled Pressable never reports `pressed`: without a dimmed state the
  // row would look live and read as broken.
  rowOff: { opacity: 0.55 },
  icon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(123, 92, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(155, 130, 255, 0.35)',
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 15,
    lineHeight: 20,
    color: tokens.text.hi,
  },
  titleOff: { color: tokens.text.mid },
  sub: {
    ...tokens.type.caption,
    color: tokens.text.mid,
  },
});
