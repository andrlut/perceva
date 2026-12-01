import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tokens } from '@/theme';

/** The quiet row at the foot of a card with AI content (Denunciar, Apagar). */
export function AiActionRow({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

/** One action of that row; siblings share this anatomy. */
export function AiAction({
  icon,
  label,
  a11y,
  onPress,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  a11y?: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.action, (pressed || disabled) && { opacity: 0.6 }]}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ disabled: !!disabled }}
    >
      <Ionicons name={icon} size={16} color={tokens.text.mid} />
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: tokens.space[4],
    paddingTop: tokens.space[1],
    borderTopWidth: 1,
    borderTopColor: tokens.border.divider,
  },
  action: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontFamily: 'Manrope_700Bold', fontSize: 13, color: tokens.text.mid },
});
