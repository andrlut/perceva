import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { useT } from '@/lib/i18n';
import type { DayCell } from '@/lib/quests/days';
import { tokens } from '@/theme';

/**
 * The day mission's window, one dot per day: filled = done, ring = today,
 * dim = a day gone by, faint = still ahead. Up to a week shows the weekday
 * under each dot; longer windows wrap in rows of 7 without letters.
 */
export function DayDots({ cells, color }: { cells: DayCell[]; color: string }) {
  const { t } = useT();
  const week = cells.length <= 7;
  const size = week ? 24 : cells.length <= 14 ? 18 : 14;
  const letters = String(t('quests.days.weekdayLetters')).split(',');

  return (
    <View
      style={[styles.row, !week && styles.wrap]}
      accessibilityRole="image"
      accessibilityLabel={t('quests.days.dotsA11y', {
        done: cells.filter((c) => c.state === 'done').length,
        count: cells.length,
      })}
    >
      {cells.map((c) => (
        <View key={c.key} style={[styles.col, !week && { width: size + 6 }]}>
          <View
            style={[
              styles.dot,
              { width: size, height: size, borderRadius: size / 2 },
              c.state === 'done' && { backgroundColor: color, borderColor: color },
              c.state === 'today' && { borderColor: color, borderWidth: 2 },
              c.state === 'missed' && styles.missed,
            ]}
          >
            {c.state === 'done' && size >= 18 && (
              <Ionicons name="checkmark" size={size * 0.6} color={tokens.bg.deep} />
            )}
          </View>
          {week && (
            <Text style={[styles.letter, c.state === 'today' && { color: tokens.text.hi }]}>
              {letters[weekdayOf(c.key)] ?? ''}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

/** 0 = Sunday, from the calendar fields of 'YYYY-MM-DD' (no time zone). */
function weekdayOf(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
  },
  wrap: {
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    rowGap: 6,
  },
  col: {
    alignItems: 'center',
    gap: 3,
  },
  dot: {
    borderWidth: 1,
    borderColor: tokens.border.strong,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  missed: {
    backgroundColor: tokens.bg.surface2,
    borderColor: tokens.bg.surface2,
  },
  letter: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 9,
    color: tokens.text.faint,
  },
});
