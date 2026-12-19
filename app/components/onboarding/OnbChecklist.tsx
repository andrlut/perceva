import { Ionicons } from '@expo/vector-icons';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { useT } from '@/lib/i18n';
import { tokens } from '@/theme';

export interface OnbChecklistRow {
  label: string;
  done: boolean;
}

interface Props {
  rows: readonly OnbChecklistRow[];
}

/**
 * The closing screen's list: what is already done and what comes next.
 * Information only: rows are not buttons. "Done" shows in the mark's shape
 * (a filled disc with a check, against an empty ring) and in a written tag,
 * never in colour alone. Rows grow with the text and never truncate.
 */
export function OnbChecklist({ rows }: Props) {
  const { t } = useT();
  const doneTag = t('onboarding.closing.doneTag');

  return (
    <View style={styles.list} role="list">
      {rows.map((row, index) => {
        const name = t(row.done ? 'onboarding.a11y.itemDone' : 'onboarding.a11y.itemOpen', {
          item: row.label,
        });
        const content = (
          <>
            <View style={[styles.mark, row.done && styles.markDone]}>
              {row.done ? <Ionicons name="checkmark" size={15} color={tokens.semantic.coinInk} /> : null}
            </View>
            <View style={styles.texts}>
              <Text style={styles.label}>{row.label}</Text>
              {row.done ? (
                <View style={styles.tag}>
                  <Text style={styles.tagText}>{doneTag}</Text>
                </View>
              ) : null}
            </View>
          </>
        );
        // One node per row, named with its state. On web the row is a list
        // item that carries the name, and its drawing is hidden from readers
        // (a "text" role does not exist there).
        return Platform.OS === 'web' ? (
          <View key={index} role="listitem" aria-label={name}>
            <View style={styles.row} aria-hidden>
              {content}
            </View>
          </View>
        ) : (
          <View key={index} style={styles.row} accessible accessibilityRole="text" accessibilityLabel={name}>
            {content}
          </View>
        );
      })}
    </View>
  );
}

const MARK = 24;

const styles = StyleSheet.create({
  list: {
    alignSelf: 'stretch',
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
    paddingVertical: tokens.space[2],
    paddingHorizontal: tokens.space[4],
  },
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: tokens.space[3],
    paddingVertical: tokens.space[3],
  },
  mark: {
    width: MARK,
    height: MARK,
    borderRadius: MARK / 2,
    borderWidth: 2,
    borderColor: tokens.text.dim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markDone: {
    borderColor: tokens.semantic.coin,
    backgroundColor: tokens.semantic.coin,
  },
  texts: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: tokens.space[2],
    rowGap: 4,
    // Lines the first line of text up with the mark.
    minHeight: MARK,
  },
  label: {
    flexShrink: 1,
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 15,
    lineHeight: 21,
    color: tokens.text.hi,
  },
  tag: {
    paddingHorizontal: tokens.space[2],
    paddingVertical: 2,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
  },
  tagText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
    lineHeight: 16,
    color: tokens.text.base,
  },
});
