import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { dateKeyFromLocal, historyKeys } from '@/lib/api/history';
import { type CompleteTaskResult, useActiveTasks } from '@/lib/api/tasks';
import { addDays } from '@/lib/connect/dates';
import { useTodayKey } from '@/lib/connect/hooks';
import { useT } from '@/lib/i18n';
import { mealsLiberado } from '@/lib/meals/flags';
import { useMealsListHiddenId } from '@/lib/meals/module';
import { useModuleEnabled } from '@/lib/modules';
import { MEAL_FILL_DAYS, MEAL_RATINGS, type MealRating, missedMealDays } from '@/lib/meals/rules';
import { dismissMealDay, notedMealDays, useMeals } from '@/lib/meals/store';
import { MealCloseError, useMealDay } from '@/lib/meals/useMealDay';
import { supabase } from '@/lib/supabase';
import { formatDateKey } from '@/lib/time';
import { tokens } from '@/theme';

import { MEAL_RATING_EMOJI } from './MealLogSheet';

/** Completions and skips of the meal practices over the window: which
 *  days are already closed. Under `historyKeys.all`, so every completion,
 *  skip or undo refreshes it. */
function useClosedMealDays(taskIds: readonly string[], fromKey: string) {
  return useQuery({
    queryKey: [...historyKeys.all, 'meal-closed', taskIds.join(','), fromKey] as const,
    enabled: taskIds.length > 0,
    queryFn: async () => {
      const [done, skipped] = await Promise.all([
        supabase
          .from('task_completion')
          .select('task_id, completed_local_date')
          .in('task_id', taskIds)
          .gte('completed_local_date', fromKey),
        supabase
          .from('task_skip')
          .select('task_id, skipped_for')
          .in('task_id', taskIds)
          .gte('skipped_for', fromKey),
      ]);
      if (done.error) throw done.error;
      if (skipped.error) throw skipped.error;
      return {
        done: (done.data ?? []).map((r) => `${r.task_id}|${r.completed_local_date}`),
        skipped: (skipped.data ?? []).map((r) => `${r.task_id}|${r.skipped_for}`),
      };
    },
  });
}

/**
 * "Marcar por cima" — on top of Hoje, when one of the last 7 days of a
 * Refeições practice was left without notes: one answer covers every meal
 * of that day that has none, and the practice is completed for that day
 * (at its local noon), so the streak is not lost. "Agora não" hides that
 * day for good. One day at a time, the most recent first.
 */
export function MealBackfillCard({
  enabled = true,
  onAutoComplete,
}: {
  enabled?: boolean;
  onAutoComplete: (completion: CompleteTaskResult) => void;
}) {
  const { t, locale } = useT();
  const today = useTodayKey();
  const meals = useMeals();
  const mealDay = useMealDay();
  const active = useActiveTasks();
  // While this card writes, it keeps showing the day it was answered for:
  // the notes land before the server does, and in between the same day
  // would read as "already noted, complete it?".
  const [pending, setPending] = useState<{ taskId: string; dateKey: string; noted: boolean } | null>(
    null,
  );
  const busy = pending != null;
  // Part of the Comer bem module: off, it is invisible like the rest.
  const moduleOn = useModuleEnabled('refeicoes');
  const on = mealsLiberado() && moduleOn && enabled;

  // Only the module's practice (an older practice with a config is plain).
  const moduleTaskId = useMealsListHiddenId();
  const tasks =
    on && meals.ready
      ? (active.data ?? []).filter((x) => x.id === moduleTaskId && meals.state.configs[x.id])
      : [];
  const fromKey = addDays(today, -MEAL_FILL_DAYS);
  const closed = useClosedMealDays(
    tasks.map((x) => x.id),
    fromKey,
  );
  if (!on || tasks.length === 0 || !closed.data) return null;

  const done = new Set(closed.data.done);
  const skipped = new Set(closed.data.skipped);
  const dismissed = new Set(Object.keys(meals.state.dismissed));
  // `taskId|YYYY-MM-DD` keys → the days of one practice.
  const daysOf = (keys: ReadonlySet<string>, taskId: string) =>
    new Set(
      [...keys].filter((k) => k.startsWith(`${taskId}|`)).map((k) => k.slice(taskId.length + 1)),
    );
  let pick: { task: (typeof tasks)[number]; dateKey: string; noted: boolean } | null = null;
  for (const task of tasks) {
    const first = missedMealDays({
      todayKey: today,
      config: meals.state.configs[task.id]!,
      recurrence: task.recurrence,
      createdKey: dateKeyFromLocal(new Date(task.created_at)),
      done: daysOf(done, task.id),
      skipped: daysOf(skipped, task.id),
      dismissed: daysOf(dismissed, task.id),
    })[0];
    if (first && (!pick || first > pick.dateKey)) {
      pick = { task, dateKey: first, noted: notedMealDays(meals.state, task.id).has(first) };
    }
  }
  if (pending) {
    const frozen = tasks.find((x) => x.id === pending.taskId);
    if (frozen) pick = { task: frozen, dateKey: pending.dateKey, noted: pending.noted };
  }
  if (!pick) return null;
  const { task, dateKey, noted } = pick;

  // A day already noted meal by meal but still open (its completion failed,
  // or the person undid it) is offered to complete, never to note again.
  const yesterday = dateKey === addDays(today, -1);
  const day =
    locale === 'pt' ? formatDateKey(dateKey, locale).toLowerCase() : formatDateKey(dateKey, locale);
  const question = noted
    ? yesterday
      ? t('meals.fill.notedQuestionYesterday')
      : t('meals.fill.notedQuestion', { day })
    : yesterday
      ? t('meals.fill.questionYesterday')
      : t('meals.fill.question', { day });

  const run = async (write: () => Promise<CompleteTaskResult | null>) => {
    if (busy) return;
    setPending({ taskId: task.id, dateKey, noted });
    try {
      const result = await write();
      if (result) onAutoComplete(result);
      await closed.refetch();
    } catch (err) {
      if (err instanceof MealCloseError) {
        // The notes are kept; this card stays to complete the day later.
        if (noted) Alert.alert(t('meals.errors.closeOnlyTitle'), t('meals.errors.closeOnlyBody'));
        else Alert.alert(t('meals.errors.closeTitle'), t('meals.fill.closeFailed'));
      } else {
        Alert.alert(
          t('meals.errors.note'),
          err instanceof Error ? err.message : t('common.unknownError'),
        );
      }
    } finally {
      setPending(null);
    }
  };
  const fill = (rating: MealRating) => run(() => mealDay.fill(task, dateKey, rating));
  const close = () => run(() => mealDay.close(task, dateKey, 'close'));

  return (
    <View style={styles.card} accessibilityRole="summary">
      <View style={styles.head}>
        <Ionicons name="restaurant-outline" size={16} color={tokens.brand.violet2} />
        <Text style={styles.eyebrow} numberOfLines={1}>
          {task.title}
        </Text>
      </View>
      <Text style={styles.title}>{question}</Text>
      {noted ? (
        <Pressable
          onPress={() => void close()}
          disabled={busy}
          style={({ pressed }) => [styles.close, (pressed || busy) && { opacity: 0.6 }]}
          accessibilityRole="button"
        >
          <Ionicons name="checkmark" size={18} color={tokens.text.hi} />
          <Text style={styles.closeText}>{t('meals.fill.close')}</Text>
        </Pressable>
      ) : (
        <View style={styles.ratings}>
          {MEAL_RATINGS.map((r) => (
            <Pressable
              key={r}
              onPress={() => void fill(r)}
              disabled={busy}
              style={({ pressed }) => [styles.rating, (pressed || busy) && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityLabel={t(`meals.rating.${r}`)}
            >
              <Text style={styles.emoji}>{MEAL_RATING_EMOJI[r]}</Text>
              <Text style={styles.ratingText}>{t(`meals.rating.${r}`)}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <View style={styles.actions}>
        {busy ? (
          <ActivityIndicator size="small" color={tokens.brand.violet2} />
        ) : (
          <Pressable
            onPress={() => void dismissMealDay(meals.update, task.id, dateKey)}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={styles.later}>{t('meals.fill.later')}</Text>
          </Pressable>
        )}
        <Text style={styles.hint}>{t(noted ? 'meals.fill.notedHint' : 'meals.fill.hint')}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    // The same frame as the other cards on top of Hoje (LetterHomeCard).
    marginHorizontal: tokens.space[4],
    marginTop: tokens.space[3],
    padding: tokens.space[3],
    borderRadius: tokens.radius.lg,
    backgroundColor: 'rgba(123, 92, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(164, 140, 255, 0.45)',
    gap: tokens.space[2],
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eyebrow: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 11,
    letterSpacing: 1,
    color: tokens.brand.violet2,
    textTransform: 'uppercase',
    flex: 1,
  },
  title: { ...tokens.type.h3, fontSize: 15, color: tokens.text.hi },
  ratings: { flexDirection: 'row', gap: tokens.space[2] },
  rating: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: tokens.space[2],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.base,
    backgroundColor: tokens.bg.surface,
  },
  emoji: { fontSize: 22 },
  close: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: tokens.space[2],
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.brand.violet,
  },
  closeText: { fontFamily: 'Manrope_800ExtraBold', fontSize: 14, color: tokens.text.hi },
  ratingText: { fontFamily: 'Manrope_700Bold', fontSize: 12, color: tokens.text.mid },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.space[2],
  },
  later: { ...tokens.type.body, fontFamily: 'Manrope_800ExtraBold', color: tokens.brand.violet2 },
  hint: { ...tokens.type.caption, color: tokens.text.dim, flexShrink: 1, textAlign: 'right' },
});
