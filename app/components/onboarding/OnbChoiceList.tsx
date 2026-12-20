import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useT } from '@/lib/i18n';
import { tokens } from '@/theme';

export interface OnbChoiceOption<Id extends string = string> {
  id: Id;
  label: string;
  /** One line under the label. */
  note?: string;
  /** Short word next to the label ("sugerido"). Read as text, never colour alone. */
  tag?: string;
}

interface Props<Id extends string> {
  options: readonly OnbChoiceOption<Id>[];
  /** null = nothing chosen yet (nothing is ever pre-selected). */
  value: Id | null;
  onChange: (id: Id) => void;
  /** Name of the group, usually the question above it. */
  a11yLabel: string;
}

/**
 * Vertical list where exactly one row can be chosen. Rows grow with the
 * text (large type, narrow phones) and never truncate. The choice shows in
 * the dot's shape as well as in colour.
 */
export function OnbChoiceList<Id extends string = string>({
  options,
  value,
  onChange,
  a11yLabel,
}: Props<Id>) {
  const { t } = useT();
  const separator = t('format.listSeparator');

  return (
    <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={a11yLabel}>
      {options.map((option) => {
        const selected = option.id === value;
        return (
          <Pressable
            key={option.id}
            onPress={() => onChange(option.id)}
            accessibilityRole="radio"
            // react-native-web ignores accessibilityState; a web radio needs aria-checked.
            {...(Platform.OS === 'web'
              ? { 'aria-checked': selected }
              : { accessibilityState: { selected } })}
            accessibilityLabel={[option.label, option.tag, option.note]
              .filter(Boolean)
              .join(separator)}
            style={({ pressed }) => [
              styles.row,
              selected && styles.rowSelected,
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.dot, selected && styles.dotSelected]}>
              {selected ? <View style={styles.dotCore} /> : null}
            </View>
            <View style={styles.texts}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>{option.label}</Text>
                {option.tag ? (
                  <View style={styles.tag}>
                    <Text style={styles.tagText}>{option.tag}</Text>
                  </View>
                ) : null}
              </View>
              {option.note ? <Text style={styles.note}>{option.note}</Text> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const DOT = 22;

const styles = StyleSheet.create({
  list: {
    alignSelf: 'stretch',
    gap: tokens.space[2],
  },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    paddingVertical: tokens.space[3],
    paddingHorizontal: tokens.space[4],
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
  },
  rowSelected: {
    borderColor: tokens.brand.violet,
    backgroundColor: `${tokens.brand.violet}1F`,
  },
  pressed: {
    opacity: 0.85,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    borderWidth: 2,
    borderColor: tokens.text.dim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotSelected: {
    borderColor: tokens.brand.violet,
  },
  dotCore: {
    width: DOT - 12,
    height: DOT - 12,
    borderRadius: (DOT - 12) / 2,
    backgroundColor: tokens.brand.violet,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  labelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: tokens.space[2],
    rowGap: 4,
  },
  label: {
    flexShrink: 1,
    fontFamily: 'Manrope_700Bold',
    fontSize: 16,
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
  note: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 14,
    lineHeight: 19,
    color: tokens.text.mid,
  },
});
