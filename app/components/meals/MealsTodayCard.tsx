import { Ionicons } from '@expo/vector-icons';
import { type Href, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { parseClock } from '@/lib/api/aboutMe';
import { addDays, todayKey } from '@/lib/connect/dates';
import type { TaskWithSubs } from '@/lib/db/types';
import { useT } from '@/lib/i18n';
import { useMealsModule } from '@/lib/meals/module';
import {
  dayStatus,
  MEAL_RATINGS,
  type MealSlotKey,
  type MealStatus,
  mealsByTime,
  mealTimeOn,
  nextMeal,
} from '@/lib/meals/rules';
import { DIARY_KEEP_DAYS, dayKeyOf, useMeals } from '@/lib/meals/store';
import { formatClock } from '@/lib/time';
import { tokens } from '@/theme';

import { MEAL_RATING_EMOJI, mealStatusColor } from './MealLogSheet';

interface Props {
  enabled: boolean;
  /** The local day Hoje is showing. */
  dateKey: string;
  /** Whether the practice is completed (or skipped) on that day; null while
   *  the day's list is loading. */
  doneOnDay: (taskId: string) => boolean | null;
  busy: boolean;
  onQuick: (task: TaskWithSubs, dateKey: string, slot: MealSlotKey, status: MealStatus) => void;
  onOpenMeal: (task: TaskWithSubs, dateKey: string, slot: MealSlotKey) => void;
  onCloseDay: (task: TaskWithSubs, dateKey: string) => void;
}

const QUICK: readonly MealStatus[] = [...MEAL_RATINGS, 'skipped'];

/**
 * Comer bem on top of Hoje (module `refeicoes`, lib/meals/module.ts) — the
 * door to the meals, since the practice under it is not in the lists:
 *
 *   - the meal that is due, with the quick note: bem / mais ou menos / mal /
 *     pulei (one tap; the last one of the day completes the practice).
 *     Before its time it only says which meal is next (a meal that has not
 *     happened is not asked about; its pill still takes an early note);
 *   - one pill per meal, colored by its note: a tap opens that meal's sheet
 *     (dish, numbers, or a change of note);
 *   - every meal noted but the practice still open (its completion failed,
 *     or the person undid it): "Concluir o dia".
 *
 * Follows the day Hoje shows. Days the diary can't hold, days before the
 * meals started and days ahead show nothing. With the module on and no
 * practice yet (archived, or setup left halfway): an invitation to set it up.
 */
export function MealsTodayCard({
  enabled,
  dateKey,
  doneOnDay,
  busy,
  onQuick,
  onOpenMeal,
  onCloseDay,
}: Props) {
  const router = useRouter();
  const { t, locale } = useT();
  const mod = useMealsModule();
  const meals = useMeals();
  if (!enabled || !mod.on || !mod.known) return null;

  const openSetup = () => router.push('/refeicoes' as Href);

  if (!mod.task || !mod.config) {
    if (dateKey !== todayKey()) return null;
    return (
      <Pressable
        onPress={openSetup}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
      >
        <View style={styles.head}>
          <Ionicons name="restaurant-outline" size={16} color={tokens.brand.violet2} />
          <Text style={styles.eyebrow}>{t('meals.module.eyebrow')}</Text>
          <Ionicons name="chevron-forward" size={16} color={tokens.brand.violet2} />
        </View>
        <Text style={styles.title}>{t('meals.module.cardSetup')}</Text>
      </Pressable>
    );
  }

  const task = mod.task;
  const config = mod.config;
  const today = todayKey();
  if (dateKey > today || dateKey < config.since || dateKey < addDays(today, -DIARY_KEEP_DAYS)) {
    return null;
  }

  const entries = meals.state.diary[dayKeyOf(task.id, dateKey)];
  const status = dayStatus(config, entries);
  const now = new Date();
  const due = nextMeal(config, entries, dateKey, now);
  const dueSlot = due ? config.slots.find((s) => s.key === due) : undefined;
  const upcoming = dueSlot != null && mealTimeOn(dateKey, dueSlot.time).getTime() > now.getTime();
  const name = (key: MealSlotKey) =>
    config.slots.find((s) => s.key === key)?.name?.trim() || t(`meals.slot.${key}`);
  const clock = (time: string) => {
    const c = parseClock(time);
    return c ? formatClock(c.h, c.m, locale) : time;
  };
  const done = doneOnDay(task.id);

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Ionicons name="restaurant-outline" size={16} color={tokens.brand.violet2} />
        <Text style={styles.eyebrow}>{t('meals.module.eyebrow')}</Text>
        <Text style={styles.count}>
          {status.complete
            ? t('meals.module.allNoted')
            : t('meals.module.noted', { noted: status.noted, total: status.total })}
        </Text>
        <Pressable
          onPress={openSetup}
          hitSlop={10}
          style={({ pressed }) => [styles.gear, pressed && { opacity: 0.6 }]}
          accessibilityRole="button"
          accessibilityLabel={t('meals.module.settingsA11y')}
        >
          <Ionicons name="settings-outline" size={16} color={tokens.text.mid} />
        </Pressable>
      </View>

      {dueSlot && upcoming && (
        <Text style={styles.title}>
          {t('meals.module.next', { meal: name(dueSlot.key), time: clock(dueSlot.time) })}
        </Text>
      )}

      {dueSlot && !upcoming && (
        <>
          <Text style={styles.title}>
            {t('meals.module.ask', { meal: name(dueSlot.key), time: clock(dueSlot.time) })}
          </Text>
          {busy ? (
            <View style={styles.busy}>
              <ActivityIndicator color={tokens.brand.violet2} />
            </View>
          ) : (
            <View style={styles.ratings}>
              {QUICK.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => onQuick(task, dateKey, dueSlot.key, s)}
                  style={({ pressed }) => [styles.rating, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                  accessibilityLabel={t('meals.module.quickA11y', {
                    meal: name(dueSlot.key),
                    status: s === 'skipped' ? t('meals.sheet.skip') : t(`meals.rating.${s}`),
                  })}
                >
                  <Text style={styles.emoji}>
                    {s === 'skipped' ? '⏭️' : MEAL_RATING_EMOJI[s]}
                  </Text>
                  <Text style={styles.ratingText} numberOfLines={2}>
                    {s === 'skipped' ? t('meals.sheet.skip') : t(`meals.rating.${s}`)}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}

      {status.complete && done === false && (
        <Pressable
          onPress={() => !busy && onCloseDay(task, dateKey)}
          disabled={busy}
          style={({ pressed }) => [styles.close, (pressed || busy) && { opacity: 0.7 }]}
          accessibilityRole="button"
        >
          {busy ? (
            <ActivityIndicator color={tokens.text.hi} />
          ) : (
            <>
              <Ionicons name="checkmark-done" size={18} color={tokens.text.hi} />
              <Text style={styles.closeText}>{t('meals.fill.close')}</Text>
            </>
          )}
        </Pressable>
      )}

      <View style={styles.pills}>
        {mealsByTime(config.slots).map((s) => {
          const st = entries?.[s.key]?.status ?? null;
          return (
            <Pressable
              key={s.key}
              onPress={() => !busy && onOpenMeal(task, dateKey, s.key)}
              style={({ pressed }) => [
                styles.pill,
                { borderColor: mealStatusColor(st) },
                pressed && { opacity: 0.7 },
              ]}
              accessibilityRole="button"
              accessibilityLabel={t('meals.card.pillA11y', {
                meal: name(s.key),
                status: t(st ? `meals.status.${st}` : 'meals.status.open'),
              })}
            >
              <View style={[styles.dot, { backgroundColor: mealStatusColor(st) }]} />
              <Text
                style={[styles.pillText, st === 'skipped' && styles.pillTextSkipped]}
                numberOfLines={1}
              >
                {name(s.key)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.hint}>
        {status.complete && done !== false
          ? t('meals.module.doneHint', { title: task.title })
          : t('meals.module.hint')}
      </Text>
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
  count: { fontFamily: 'Manrope_700Bold', fontSize: 12, color: tokens.text.mid },
  gear: { paddingLeft: tokens.space[2] },
  title: { ...tokens.type.h3, fontSize: 15, color: tokens.text.hi },
  busy: { paddingVertical: tokens.space[3], alignItems: 'center' },
  ratings: { flexDirection: 'row', gap: tokens.space[2] },
  rating: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: tokens.space[2],
    paddingHorizontal: 2,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.base,
    backgroundColor: tokens.bg.surface,
  },
  emoji: { fontSize: 20 },
  ratingText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
    color: tokens.text.mid,
    textAlign: 'center',
  },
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
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    maxWidth: 160,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { fontFamily: 'Manrope_700Bold', fontSize: 12, color: tokens.text.mid, flexShrink: 1 },
  pillTextSkipped: { textDecorationLine: 'line-through', color: tokens.text.dim },
  hint: { ...tokens.type.caption, color: tokens.text.dim },
});
