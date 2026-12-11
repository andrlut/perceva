import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ProgressBar } from '@/components/ProgressBar';
import { SheetKeyboardView } from '@/components/SheetKeyboardView';
import { useSheetBottomInset } from '@/components/useSheetBottomInset';
import {
  type LogMeasureResult,
  useDeleteMeasureLog,
  useLogMeasure,
  useMeasureLogs,
} from '@/lib/api/measure';
import type { TaskWithSubs } from '@/lib/db/types';
import { useT } from '@/lib/i18n';
import {
  formatAmount,
  formatMeasureProgress,
  formatMeasureStep,
  type Measured,
  measureStepOf,
  measureUnitLabel,
  parseAmount,
} from '@/lib/measure';
import { formatTimeOfDay } from '@/lib/time';
import { useKeyboardOverlap } from '@/lib/use-keyboard-height';
import { tokens } from '@/theme';

interface Props {
  /** The practice being logged; null = closed. */
  task: Measured<TaskWithSubs> | null;
  /** The local day the amounts go to. */
  dateKey: string;
  /** Set for a past day: a moment on it (see LogMeasureParams). */
  completedAt?: string;
  /** The day's sum so far, from the host's own data. */
  total: number;
  onClose: () => void;
  /** After a log went through (the host shows the reward when it completed). */
  onLogged?: (task: Measured<TaskWithSubs>, result: LogMeasureResult) => void;
}

/**
 * Log an exact amount on a measured practice, and undo any of the day's
 * logs. The card's "+" covers the usual step in one tap; this sheet is for
 * everything else ("I drank 700 ml", "that last one was a mistake").
 *
 * Nothing here completes the practice: the server does, when the sum reaches
 * the target (lib/api/measure.ts).
 */
export function MeasureLogSheet({ task, dateKey, completedAt, total, onClose, onLogged }: Props) {
  const { t, locale } = useT();
  const [text, setText] = useState('');
  const logs = useMeasureLogs(task?.id ?? null, dateKey);
  const logMeasure = useLogMeasure();
  const deleteLog = useDeleteMeasureLog();
  const bottomInset = useSheetBottomInset();
  const keyboardUp = useKeyboardOverlap() > 0;

  // A fresh field every time the sheet opens on a practice.
  const taskId = task?.id ?? null;
  useEffect(() => {
    setText('');
  }, [taskId]);

  if (!task) return null;

  const amount = parseAmount(text);
  const step = measureStepOf(task);
  const remaining = Math.round((task.measure_target - total) * 1000) / 1000;
  const unit = measureUnitLabel(task.measure_unit, t);
  const busy = logMeasure.isPending || deleteLog.isPending;

  const fail = (titleKey: string, err: unknown) => {
    const message = err instanceof Error ? err.message : t('common.unknownError');
    Alert.alert(t(titleKey), message);
  };

  const submit = (value: number | null) => {
    if (value == null || busy) return;
    logMeasure.mutate(
      {
        task,
        amount: value,
        ...(completedAt ? { localDate: dateKey, completedAt } : {}),
      },
      {
        onSuccess: (result) => {
          onLogged?.(task, result);
          onClose();
        },
        onError: (err) => fail('measure.errors.log', err),
      },
    );
  };

  // The quick amounts: the usual step, and what is left to reach the target
  // (when that is a different number).
  const quick = [step, ...(remaining > 0 && remaining !== step ? [remaining] : [])];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <SheetKeyboardView style={styles.wrap}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: keyboardUp ? tokens.space[4] : bottomInset }]}>
          <View style={styles.handle} />
          <Text style={styles.eyebrow}>{t('measure.sheet.eyebrow')}</Text>
          <Text style={styles.title} numberOfLines={2}>
            {task.title}
          </Text>

          <View style={styles.progress}>
            <Text style={styles.progressText}>
              {formatMeasureProgress(total, task, t, locale)}
            </Text>
            <ProgressBar value={total} max={task.measure_target} height={6} />
          </View>

          <View style={styles.inputRow}>
            <TextInput
              value={text}
              onChangeText={setText}
              keyboardType="decimal-pad"
              inputMode="decimal"
              placeholder={formatAmount(step, locale)}
              placeholderTextColor={tokens.text.faint}
              style={styles.input}
              maxLength={10}
              returnKeyType="done"
              onSubmitEditing={() => submit(amount)}
              accessibilityLabel={t('measure.sheet.amountA11y', { unit })}
            />
            <Text style={styles.unit}>{unit}</Text>
          </View>

          <View style={styles.quickRow}>
            {quick.map((q) => (
              <Pressable
                key={q}
                onPress={() => submit(q)}
                disabled={busy}
                style={({ pressed }) => [styles.chip, pressed && { opacity: 0.7 }]}
                accessibilityRole="button"
              >
                <Text style={styles.chipText}>
                  {formatMeasureStep(q, task.measure_unit, t, locale)}
                </Text>
              </Pressable>
            ))}
          </View>

          {(logs.data?.length ?? 0) > 0 && (
            <>
              <Text style={styles.subLabel}>{t('measure.sheet.logsLabel')}</Text>
              <ScrollView style={styles.logs} keyboardShouldPersistTaps="handled">
                {logs.data?.map((log) => (
                  <View key={log.id} style={styles.logRow}>
                    <Text style={styles.logAmount}>
                      {formatMeasureStep(log.amount, task.measure_unit, t, locale)}
                    </Text>
                    <Text style={styles.logTime}>
                      {formatTimeOfDay(new Date(log.logged_at), locale)}
                    </Text>
                    <Pressable
                      onPress={() =>
                        deleteLog.mutate(log.id, {
                          onError: (err) => fail('measure.errors.undo', err),
                        })
                      }
                      disabled={busy}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={t('measure.sheet.undoA11y')}
                    >
                      <Ionicons name="trash-outline" size={18} color={tokens.text.mid} />
                    </Pressable>
                  </View>
                ))}
              </ScrollView>
              <Text style={styles.note}>{t('measure.sheet.undoNote')}</Text>
            </>
          )}

          <View style={styles.footer}>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.ghostBtn, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
            >
              <Text style={styles.ghostText}>{t('common.cancel')}</Text>
            </Pressable>
            <Pressable
              onPress={() => submit(amount)}
              disabled={amount == null || busy}
              style={({ pressed }) => [
                styles.primaryBtn,
                (amount == null || busy) && { opacity: 0.5 },
                pressed && { opacity: 0.8 },
              ]}
              accessibilityRole="button"
              accessibilityState={{ disabled: amount == null || busy }}
            >
              {logMeasure.isPending ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.primaryText}>{t('measure.sheet.submit')}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </SheetKeyboardView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  sheet: {
    backgroundColor: tokens.bg.surface,
    borderTopLeftRadius: tokens.radius.lg,
    borderTopRightRadius: tokens.radius.lg,
    padding: tokens.space[5],
    gap: tokens.space[3],
    maxHeight: '85%',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: tokens.border.strong,
    alignSelf: 'center',
    marginBottom: tokens.space[2],
  },
  eyebrow: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 10,
    letterSpacing: 1.4,
    color: tokens.brand.violet2,
    textTransform: 'uppercase',
  },
  title: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 18,
    color: tokens.text.hi,
  },
  progress: { gap: tokens.space[2] },
  progressText: {
    ...tokens.type.numMd,
    color: tokens.text.hi,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
  },
  input: {
    flex: 1,
    backgroundColor: tokens.bg.surface2,
    borderWidth: 1,
    borderColor: tokens.border.base,
    borderRadius: tokens.radius.md,
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[3],
    fontFamily: 'Manrope_700Bold',
    fontSize: 20,
    color: tokens.text.hi,
  },
  unit: {
    ...tokens.type.bodyLg,
    color: tokens.text.mid,
    minWidth: 48,
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.space[2],
  },
  chip: {
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[2],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.base,
    backgroundColor: tokens.bg.surface2,
  },
  chipText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.text.hi,
  },
  subLabel: {
    ...tokens.type.caption,
    color: tokens.text.mid,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  logs: { flexGrow: 0, maxHeight: 148 },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    paddingVertical: tokens.space[2],
  },
  logAmount: {
    flex: 1,
    ...tokens.type.body,
    color: tokens.text.hi,
  },
  logTime: {
    ...tokens.type.caption,
    color: tokens.text.mid,
  },
  note: {
    ...tokens.type.caption,
    color: tokens.text.mid,
  },
  footer: {
    flexDirection: 'row',
    gap: tokens.space[3],
    marginTop: tokens.space[2],
  },
  ghostBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: tokens.space[3],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  ghostText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 14,
    color: tokens.text.mid,
  },
  primaryBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: tokens.space[3],
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.brand.violet,
  },
  primaryText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 14,
    color: '#fff',
  },
});
