import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { CompletedBucket, completionsToItems, type CompletedItem } from '@/components/CompletedBucket';
import { DaySeal } from '@/components/DaySeal';
import { LaterPracticesLabel } from '@/components/LaterPracticesLabel';
import { DayXpStat } from '@/components/DayXpStat';
import { MoodDayDetail } from '@/components/mood/MoodDayDetail';
import { TaskCard } from '@/components/TaskCard';
import {
  dateKeyFromLocal,
  taskFromCompletionSnapshot,
  useDayDetail,
} from '@/lib/api/history';
import { useActiveTasks } from '@/lib/api/tasks';
import type { DayPanelTarget } from '@/lib/calendar/dayLines';
import type { CalendarRedemption } from '@/lib/calendar/filters';
import type { CalendarFront } from '@/lib/calendar/store';
import type { CardMeal } from '@/components/meals/useMealCards';
import type { CardMeasure } from '@/components/practices/useMeasureCards';
import type { CoinMultiplier, TaskSub, TaskWithSubs } from '@/lib/db/types';
import { useT } from '@/lib/i18n';
import type { WeekStart } from '@/lib/settings';
import { tokens } from '@/theme';
import { useMemo, type RefObject } from 'react';

/**
 * The day panel — **the same three blocks on every front.**
 *
 * Switching fronts does not rebuild this: the practices, the mood and the
 * rewards are always all here, in a fixed order, and the active front only
 * moves the accent on the section headers. A day is one story; showing a third
 * of it because a chip is set would make the user tap around to reconstruct
 * something they already asked to see. It also means the retro-log — the thing
 * this screen is actually used for — is never more than a scroll away.
 *
 * The panel owns its own `useDayDetail` query on purpose. The month grid feeds
 * from `useCalendarRange` and is already cached when a chip flips; making the
 * (heavier, four-round-trip) day read a separate query keeps it off the
 * critical path of front and month navigation — the grid never waits for it.
 *
 * **The retro-log is never filtered.** The filter is an analytical instrument;
 * the list of practices still open on a day is an operational one. Hiding an
 * open practice because a chip is set would read as a missing task, not as a
 * filtered view.
 *
 * **Two things live outside this panel on purpose.** The Concluídas drawer's
 * open state belongs to the screen (`useCalendarStore.doneOpen`): this subtree
 * swaps its practices block for a spinner on every uncached day, which
 * unmounted the drawer and re-collapsed it on every day he stepped to. And the
 * big XP number takes the month feed's figure (`feedXp`) while this panel's own
 * read is in flight, so an uncached day shows its number on the same frame as
 * the tap; once the read lands it wins, because the Concluídas rows under the
 * number come from it — after an undo the two always agree.
 */

interface Props {
  date: Date;
  front: CalendarFront;
  /** Reward events for this day, already in hand from the month feed. */
  redemptions: CalendarRedemption[];
  weekStart: WeekStart;
  /** Blocks the DaySeal from asserting "nothing was scheduled" mid-write. */
  isMutating: boolean;
  onRetroComplete: (
    task: TaskWithSubs,
    subs?: TaskSub[],
    coinMultiplier?: CoinMultiplier,
    coinStars?: number,
  ) => void;
  onSwipeComplete: (task: TaskWithSubs) => void;
  /** Prática medida: the card's `measure` prop for a task
   *  (components/practices/useMeasureCards). */
  cardMeasure: (task: TaskWithSubs) => CardMeasure | undefined;
  /** Refeições: the card's `meal` prop (components/meals/useMealCards). */
  cardMeal?: (task: TaskWithSubs) => CardMeal | undefined;
  onSkip: (task: TaskWithSubs) => void;
  onUnskip: (taskId: string) => void;
  onLongPress: (task: TaskWithSubs) => void;
  onEdit: (task: TaskWithSubs) => void;
  onUndo: (completionId: string, title: string, xp: number, coins: number) => void;
  /** Take a redemption back — the screen confirms and refunds. */
  onUndoRedemption: (redemption: CalendarRedemption) => void;
  /** Log a reward on this day — the screen opens the picker. */
  onRetroRedeem: () => void;
  /**
   * The day's XP inside the calendar filter's scope, with the scope in words.
   * A labelled SECOND line under the total, never in its place: this panel is
   * the whole day (the completed list below adds up to the big number), and
   * DayXpStat is shared with the Home header.
   */
  scoped?: { xp: number; label: string };
  /**
   * The day's whole XP from the month feed (null while the feed is not ready)
   * — the stand-in while this panel's own read is in flight. See the note at
   * the top.
   */
  feedXp: number | null;
  /** Concluídas open or closed — owned by the screen, see the note at the top. */
  doneOpen: boolean;
  onDoneToggle: (open: boolean) => void;
  /**
   * Scroll anchors for the day peek's "Abrir o dia completo"; the screen
   * measures them at press time. `done` is the "Ver todas" button: Concluídas
   * always renders right below it, so the shared drawer never gets wrapped.
   */
  targets: Record<DayPanelTarget, RefObject<View | null>>;
  /** An anchor was laid out — lets a scroll that was waiting on it finish. */
  onTargetLayout: (target: DayPanelTarget) => void;
}

export function CalendarDayPanel({
  date,
  front,
  redemptions,
  weekStart,
  isMutating,
  onRetroComplete,
  onSwipeComplete,
  onSkip,
  onUnskip,
  onLongPress,
  onEdit,
  cardMeasure,
  cardMeal,
  onUndo,
  onUndoRedemption,
  onRetroRedeem,
  scoped,
  feedXp,
  doneOpen,
  onDoneToggle,
  targets,
  onTargetLayout,
}: Props) {
  const { t } = useT();
  const router = useRouter();
  const dayKey = dateKeyFromLocal(date);
  const todayKey = dateKeyFromLocal(new Date());
  const isToday = dayKey === todayKey;
  // Keys are YYYY-MM-DD, so string order is date order. The server refuses a
  // future stamp anyway; hiding the button says so before the tap.
  const isFuture = dayKey > todayKey;

  const day = useDayDetail(date, weekStart);
  const activeTasks = useActiveTasks();
  const activeById = useMemo(
    () => new Map((activeTasks.data ?? []).map((task) => [task.id, task])),
    [activeTasks.data],
  );

  // The day query wins once it has this day (no placeholder data, so `data` is
  // this day's or nothing): the number then adds up to the rows below it.
  const totalXp = day.data ? day.data.totalXp : (feedXp ?? 0);

  // A read that failed, or one paused offline (status 'pending' + fetchStatus
  // 'paused' → isLoading false, so no spinner), leaves `data` undefined with
  // nothing in flight. Without this the fallback above would stand the feed's
  // big XP number over a sealed, empty day the panel never actually read.
  const unread = !day.data && (day.isError || day.fetchStatus === 'paused');

  // useDayDetail already applies the shared isOpenOnDay rule.
  const open = day.data?.openTasks ?? [];
  // Created after this day: loggable here, never open (useDayDetail).
  const later = day.data?.laterTasks ?? [];
  const doneItems: CompletedItem[] = completionsToItems(
    day.data?.completions ?? [],
    (id) => activeById.get(id),
    taskFromCompletionSnapshot,
  );
  const skippedItems: CompletedItem[] = (day.data?.skipped ?? []).map((task) => ({ task }));

  return (
    <View>
      <View style={styles.xpWrap}>
        <DayXpStat xp={totalXp} isToday={isToday} />
        {scoped ? (
          <Text style={styles.scopedXp}>
            {t('calendar.scope.xpIn', { xp: scoped.xp, area: scoped.label })}
          </Text>
        ) : null}
      </View>

      <SectionHeader
        label={t('calendar.day.mood')}
        active={front === 'humor'}
        anchorRef={targets.mood}
        onLayout={() => onTargetLayout('mood')}
      />
      <MoodDayDetail dateKey={dayKey} />

      <SectionHeader
        label={
          totalXp > 0
            ? t('calendar.day.practicesXp', { xp: totalXp })
            : t('calendar.day.practices')
        }
        active={front === 'rotina'}
        anchorRef={targets.practices}
        onLayout={() => onTargetLayout('practices')}
      />
      {day.isLoading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={tokens.brand.violet2} />
        </View>
      ) : unread ? (
        <View style={styles.unread}>
          <Text style={styles.empty}>{t('calendar.day.loadFailed')}</Text>
          <Pressable
            onPress={() => day.refetch()}
            style={({ pressed }) => [styles.retry, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={t('common.retry')}
          >
            <Ionicons name="refresh" size={14} color={tokens.brand.violet2} />
            <Text style={styles.retryText}>{t('common.retry')}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.practices}>
          {open.length === 0 ? (
            <DaySeal
              key={dayKey}
              completions={day.data?.completions ?? []}
              skippedCount={skippedItems.length}
              isToday={isToday}
              // `isSuccess`, not `!isLoading`: a failed or paused query leaves
              // data undefined with isLoading false, and the seal would then
              // assert "nothing was scheduled" about a day it never read.
              settled={
                day.isSuccess && day.data?.dateKey === dayKey && !day.isFetching && !isMutating
              }
            />
          ) : (
            open.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                onComplete={() => onRetroComplete(task)}
                onSwipeComplete={() => onSwipeComplete(task)}
                onSkip={() => onSkip(task)}
                onLongPress={() => onLongPress(task)}
                onEdit={() => onEdit(task)}
                measure={cardMeasure(task)}
                meal={cardMeal?.(task)}
              />
            ))
          )}

          {later.length > 0 && (
            <>
              <LaterPracticesLabel />
              {later.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onComplete={() => onRetroComplete(task)}
                  onSwipeComplete={() => onSwipeComplete(task)}
                  onSkip={() => onSkip(task)}
                  onLongPress={() => onLongPress(task)}
                  onEdit={() => onEdit(task)}
                  measure={cardMeasure(task)}
                  meal={cardMeal?.(task)}
                />
              ))}
            </>
          )}

          <Pressable
            ref={targets.done}
            collapsable={false}
            onLayout={() => onTargetLayout('done')}
            onPress={() => router.push({ pathname: '/all-practices', params: { date: dayKey } })}
            style={({ pressed }) => [styles.seeAll, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
          >
            <Ionicons name="albums-outline" size={16} color={tokens.brand.violet2} />
            <Text style={styles.seeAllText}>{t('home.seeAllCta')}</Text>
          </Pressable>

          <CompletedBucket
            items={doneItems}
            title={isToday ? t('home.completedBucket.today') : t('home.completedBucket.day')}
            open={doneOpen}
            onToggle={onDoneToggle}
            onUndo={(completionId) => {
              const c = day.data?.completions.find((x) => x.id === completionId);
              onUndo(completionId, c?.taskTitle ?? '', c?.xpGranted ?? 0, c?.coinsGranted ?? 0);
            }}
            onExtra={onRetroComplete}
          />
          <CompletedBucket
            items={skippedItems}
            title={isToday ? t('home.skippedBucket.today') : t('home.skippedBucket.day')}
            variant="skipped"
            onUnskip={onUnskip}
          />
        </View>
      )}

      <SectionHeader
        label={t('calendar.day.rewards')}
        active={front === 'vault'}
        anchorRef={targets.rewards}
        onLayout={() => onTargetLayout('rewards')}
      />
      <View style={styles.rewards}>
        {redemptions.length === 0 ? (
          <Text style={styles.empty}>{t('calendar.day.noRewards')}</Text>
        ) : (
          redemptions.map((r) => (
            <View
              key={r.id}
              style={styles.rewardRow}
              accessible
              accessibilityLabel={`${t('calendar.day.redeemed', { title: r.title })}, ${t('rewards.coins', { count: r.cost })}`}
            >
              <View style={styles.rewardIcon}>
                <AppIcon name={r.icon ?? 'gift'} size={15} color={tokens.semantic.coin} />
              </View>
              <View style={styles.rewardText}>
                <Text style={styles.rewardTitle} numberOfLines={1}>
                  {t('calendar.day.redeemed', { title: r.title })}
                </Text>
              </View>
              <Text style={styles.rewardCost}>{`−${r.cost}`}</Text>
              {/* Undo lives on the row, like the Concluídas drawer's: the
                  screen confirms and refunds. */}
              <Pressable
                onPress={() => onUndoRedemption(r)}
                hitSlop={8}
                style={({ pressed }) => [styles.undoBtn, pressed && { opacity: 0.6 }]}
                accessibilityRole="button"
                accessibilityLabel={t('calendar.day.undoRedeemA11y', { title: r.title })}
              >
                <Ionicons name="arrow-undo" size={16} color={tokens.brand.violet2} />
              </Pressable>
            </View>
          ))
        )}
        {/* The Vault's retro-log — same slot Todas as práticas takes in the
            block above. Today included: it is one more door to the Vault. */}
        {!isFuture && (
          <Pressable
            onPress={onRetroRedeem}
            style={({ pressed }) => [styles.seeAll, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
          >
            <Ionicons name="gift-outline" size={16} color={tokens.semantic.coin} />
            <Text style={[styles.seeAllText, { color: tokens.semantic.coinLight }]}>
              {t('calendar.day.retroRedeem')}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/**
 * The only thing the active front changes down here. A rail or a tinted card
 * would nest a card inside a card — `MoodDayDetail` and `CompletedBucket` each
 * draw their own — so the accent lives on the header instead.
 *
 * It doubles as a scroll anchor for the day peek (`anchorRef`); collapsable is
 * off so Android keeps a native view there to measure.
 */
function SectionHeader({
  label,
  active,
  anchorRef,
  onLayout,
}: {
  label: string;
  active: boolean;
  anchorRef?: RefObject<View | null>;
  onLayout?: () => void;
}) {
  return (
    <View ref={anchorRef} collapsable={false} onLayout={onLayout} style={styles.sectionHeader}>
      {active && <View style={styles.activeDot} />}
      <Text style={[styles.sectionLabel, active && styles.sectionLabelActive]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scopedXp: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
    color: tokens.text.mid,
    marginTop: 4,
  },
  xpWrap: { marginBottom: tokens.space[2] },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: tokens.space[4],
    marginBottom: tokens.space[2],
  },
  activeDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: tokens.brand.violet2,
  },
  sectionLabel: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 10.5,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: tokens.text.dim,
  },
  sectionLabelActive: { color: tokens.brand.violet2 },
  loading: { paddingVertical: tokens.space[6], alignItems: 'center' },
  unread: { gap: 2 },
  retry: {
    minHeight: 44,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: tokens.space[3],
  },
  retryText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.brand.violet2,
  },
  practices: { gap: tokens.space[2] },
  seeAll: {
    flexDirection: 'row',
    alignSelf: 'center',
    alignItems: 'center',
    gap: 6,
    paddingVertical: tokens.space[2] + 2,
    paddingHorizontal: tokens.space[4],
    marginTop: tokens.space[1],
    borderRadius: tokens.radius.lg,
    backgroundColor: tokens.bg.surface2,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  seeAllText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.brand.violet2,
  },
  rewards: { gap: tokens.space[2] },
  empty: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 12,
    color: tokens.text.faint,
  },
  rewardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.border.base,
    borderRadius: tokens.radius.md,
    paddingVertical: 9,
    paddingHorizontal: 11,
  },
  rewardIcon: {
    width: 28,
    height: 28,
    borderRadius: tokens.radius.xs,
    backgroundColor: 'rgba(255, 200, 61, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rewardText: { flex: 1, minWidth: 0 },
  rewardTitle: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 12.5,
    color: tokens.semantic.coinLight,
  },
  rewardCost: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 12.5,
    color: tokens.semantic.coin,
  },
  undoBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
});
