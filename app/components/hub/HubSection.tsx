import { Children, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { tokens } from '@/theme';

/**
 * A titled block of the Módulos tab: the small uppercase label (with an
 * optional seal beside it, e.g. Premium on "Seus módulos") over a grid of
 * HubCards.
 */
export function HubSection({
  title,
  badge,
  children,
}: {
  title: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {badge}
      </View>
      {children}
    </View>
  );
}

/**
 * Two columns, laid out as explicit rows of two. Each row stretches its
 * cells, so neighbours end up the same height whatever their text; an odd
 * last card keeps its half (an empty cell holds the other), instead of
 * growing to the full width and reading as a different kind of card.
 */
export function HubGrid({ children }: { children: ReactNode }) {
  const cells = Children.toArray(children);
  const rows: ReactNode[][] = [];
  for (let i = 0; i < cells.length; i += 2) rows.push(cells.slice(i, i + 2));

  return (
    <View style={styles.grid}>
      {rows.map((row, i) => (
        <View key={i} style={styles.row}>
          <View style={styles.cell}>{row[0]}</View>
          <View style={styles.cell}>{row[1] ?? null}</View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: tokens.space[3] },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
    minHeight: 20,
  },
  // The tabs' section label (learning.tsx "Por dimensão").
  title: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: tokens.text.mid,
  },
  grid: { gap: tokens.space[3] },
  row: { flexDirection: 'row', gap: tokens.space[3] },
  cell: { flex: 1, minWidth: 0 },
});
