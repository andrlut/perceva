import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { addDays, dayStart } from '@/lib/connect/dates';
import { autoFillLiberado } from '@/lib/autofill/flags';
import { useAutoFill } from '@/lib/autofill/store';
import { useTodayKey } from '@/lib/connect/hooks';
import { useT } from '@/lib/i18n';
import { tokens } from '@/theme';

/** Lines shown before "+N". */
const MAX_LINES = 4;

/**
 * "Marcado sozinho" — the card on top of Hoje after the automatic practices
 * completed something (lib/autofill/AutoFillSync): which practice, which
 * days. It stays until the person closes it; a later run adds to it. The
 * completions themselves are ordinary ones: undone in the "Feitas" drawer or
 * the calendar, like any other (and then never redone by the app).
 */
export function AutoFillBanner({ enabled = true }: { enabled?: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const today = useTodayKey();
  const { ready, state, update } = useAutoFill();
  const batch = state.lastBatch;
  if (!autoFillLiberado() || !enabled || !ready || !batch || batch.items.length === 0) return null;

  const weekdays = t('recurrence.weekdaysShort').split(',');
  const dayLabel = (key: string) => {
    if (key === today) return t('autofill.banner.today');
    if (key === addDays(today, -1)) return t('autofill.banner.yesterday');
    return (weekdays[dayStart(key).getDay()] ?? key).toLowerCase();
  };

  // One line per practice, its days newest first.
  const byTask = new Map<string, { title: string; days: string[] }>();
  for (const i of batch.items) {
    const row = byTask.get(i.taskId) ?? { title: i.title, days: [] };
    row.days.push(i.dateKey);
    byTask.set(i.taskId, row);
  }
  const rows = [...byTask.entries()];
  const shown = rows.slice(0, MAX_LINES);
  const rest = rows.length - shown.length;

  const close = () => void update((s) => ({ ...s, lastBatch: null }));

  return (
    <View style={styles.card} accessibilityRole="summary">
      <View style={styles.head}>
        <Ionicons name="flash" size={16} color={tokens.semantic.coin} />
        <Text style={styles.title}>{t('autofill.banner.title')}</Text>
        <Pressable
          onPress={close}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t('autofill.banner.close')}
        >
          <Ionicons name="close" size={18} color={tokens.text.dim} />
        </Pressable>
      </View>
      {shown.map(([id, row]) => (
        <View key={id} style={styles.line}>
          <Text style={styles.practice} numberOfLines={1}>
            {row.title}
          </Text>
          <Text style={styles.days} numberOfLines={1}>
            {[...row.days].sort().reverse().map(dayLabel).join(', ')}
          </Text>
        </View>
      ))}
      {rest > 0 && <Text style={styles.more}>{t('autofill.banner.more', { count: rest })}</Text>}
      <View style={styles.actions}>
        <Pressable
          onPress={() => {
            close();
            router.push('/history');
          }}
          hitSlop={8}
          accessibilityRole="button"
        >
          <Text style={styles.action}>{t('autofill.banner.calendar')}</Text>
        </Pressable>
        <Text style={styles.hint}>{t('autofill.banner.undoHint')}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: tokens.space[3],
    padding: tokens.space[3],
    borderRadius: tokens.radius.lg,
    backgroundColor: 'rgba(123, 92, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(164, 140, 255, 0.45)',
    gap: 6,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { ...tokens.type.h3, fontSize: 15, color: tokens.text.hi, flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[2] },
  practice: { ...tokens.type.body, color: tokens.text.mid, flex: 1 },
  days: { ...tokens.type.body, fontFamily: 'Manrope_700Bold', color: tokens.text.hi },
  more: { ...tokens.type.caption, color: tokens.text.dim },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    gap: tokens.space[2],
  },
  action: { ...tokens.type.body, fontFamily: 'Manrope_800ExtraBold', color: tokens.brand.violet2 },
  hint: { ...tokens.type.caption, color: tokens.text.dim, flexShrink: 1, textAlign: 'right' },
});
