import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  findNodeHandle,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBottomSafeClearance } from '@/components/BottomNavBar';
import { BuyConfirmModal } from '@/components/BuyConfirmModal';
import { CalendarActiveFilters } from '@/components/calendar/CalendarActiveFilters';
import { CalendarDayPanel } from '@/components/calendar/CalendarDayPanel';
import { CalendarDayPeek, type PeekState } from '@/components/calendar/CalendarDayPeek';
import { CalendarFilterSheet } from '@/components/calendar/CalendarFilterSheet';
import { CalendarGrid } from '@/components/calendar/CalendarGrid';
import { CalendarListView } from '@/components/calendar/CalendarListView';
import { CalendarSummary } from '@/components/calendar/CalendarSummary';
import { CompleteTaskSheet } from '@/components/CompleteTaskSheet';
import { useMeasureCards } from '@/components/practices/useMeasureCards';
import { useMealCards } from '@/components/meals/useMealCards';
import { FabStack, fabStackClearance, type FabSize } from '@/components/FabStack';
import { RedeemPickerSheet } from '@/components/RedeemPickerSheet';
import { ScreenBackground } from '@/components/ScreenBackground';
import { ScreenTip } from '@/components/guide/ScreenTip';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TaskActionSheet } from '@/components/TaskActionSheet';
import { UndoRedemptionModal } from '@/components/UndoRedemptionModal';
import { XPCoinFloat } from '@/components/XPCoinFloat';
import {
  endOfMonth,
  startOfMonth,
  useCalendarMonth,
  useCalendarRange,
} from '@/lib/api/calendar';
import { useCharacter } from '@/lib/api/character';
import { dateKeyFromLocal, historyKeys, useDayDetail } from '@/lib/api/history';
import { useMoodTags } from '@/lib/api/mood';
import {
  useOwnedOneShotIds,
  useRedeemRewardN,
  useRewards,
  useUndoRedemption,
} from '@/lib/api/rewards';
import {
  type CompleteTaskResult,
  useCompleteTask,
  useSkipTaskToday,
  useUndoCompletion,
  useUnskipTaskToday,
} from '@/lib/api/tasks';
import { openDayTarget, type DayPanelTarget } from '@/lib/calendar/dayLines';
import {
  activeFacetCount,
  dayMatchesFilter,
  EMPTY_FILTER,
  hasXpScope,
  isFilterActive,
  scopedXp,
  scopedXpByDim,
  summarize,
  xpScopeLabel,
  type CalendarDay,
  type CalendarRedemption,
} from '@/lib/calendar/filters';
import { intensityReference, SCOPED_REFERENCE_FLOOR } from '@/lib/calendar/intensity';
import { applyFilterSeed, useCalendarStore, type CalendarFront, type CalendarView } from '@/lib/calendar/store';
import type {
  CoinMultiplier,
  DimensionId,
  Reward,
  SubId,
  TaskSub,
  TaskWithSubs,
} from '@/lib/db/types';
import { useT } from '@/lib/i18n';
import { useMetaLookup } from '@/lib/i18n/meta';
import { useLoadedSettings } from '@/lib/settings';
import { formatHeroDate } from '@/lib/time';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { confirmAction, showInfo } from '@/lib/util/confirm';
import { rewardForTaskSubs } from '@/lib/xp';
import { tokens } from '@/theme';
import { DIMENSION_ORDER, SUB_META } from '@/theme/dimensions';

/**
 * The calendar. One grid, three fronts, one filter.
 *
 * This screen replaces what used to be three: Rotina (this route), Dedicação
 * (`/dedicacao-history`) and Insights (`/insights`). They were three screens
 * because each owned a different reading of the same days; they are now three
 * *fronts* over one grid, because the days never differed — only the question
 * did. Both old routes survive as thin redirects that translate their params
 * into this screen's filter.
 *
 * The architecture is three orthogonal axes, each with exactly one home:
 *
 *   front  — what the grid paints        (the segmented control)
 *   filter — which days count            (the floating funnel; see lib/calendar/filters.ts)
 *   period — where you are               (the month arrows)
 *
 * Keeping period out of the filter is what stops the calendar from having two
 * competing notions of "when", which is exactly the collision the old
 * Dedicação filters would have caused with a per-practice filter here.
 */

const EMPTY_DAYS: Map<string, CalendarDay> = new Map();

function addMonths(d: Date, delta: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + delta, 1);
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function addDays(d: Date, days: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

function isSameMonth(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

const VALID_DIMS = new Set<string>(DIMENSION_ORDER);
const VALID_SUBS = new Set<string>(Object.keys(SUB_META));

/** The filter FAB's size. The scroll reserves exactly its height
 *  (fabStackClearance = 72 for one lg) — this screen had that `+ 72` by hand
 *  long before the helper existed, and was the only one that got it right. */
const FILTER_FAB_SIZE: FabSize = 'lg';
const HISTORY_FAB_CLEARANCE = fabStackClearance([FILTER_FAB_SIZE]);

/** How far below the top of the viewport "Abrir o dia completo" lands a
 *  target that does not fit under the day nav — leaving what comes before it
 *  (the day's last open practices, say) in view above it. */
const REVEAL_CONTEXT = 160;
/** A target counts as fitting under the day nav when this much of it would
 *  show: its header and a first row or two. The reveal then stops at the day
 *  nav, and the date he opened stays on screen. */
const MIN_TARGET_VISIBLE = 200;
/** How long a reveal keeps following its block after the tap — see `reaim`. */
const REVEAL_SETTLE_MS = 4000;

export default function CalendarScreen() {
  const { t, locale } = useT();
  const router = useRouter();
  const queryClient = useQueryClient();
  const settings = useLoadedSettings();
  const bottomClearance = useBottomSafeClearance();

  const front = useCalendarStore((s) => s.front);
  const setFront = useCalendarStore((s) => s.setFront);
  const view = useCalendarStore((s) => s.view);
  const setView = useCalendarStore((s) => s.setView);
  const filter = useCalendarStore((s) => s.filter);
  // Label captured when a practice was picked — the fallback name for a
  // practice not logged in the visible range (same chain as the filter chips).
  const taskLabels = useCalendarStore((s) => s.taskLabels);
  const doneOpen = useCalendarStore((s) => s.doneOpen);
  const setDoneOpen = useCalendarStore((s) => s.setDoneOpen);
  const meta = useMetaLookup();
  const reduceMotion = useReducedMotion();

  const [selected, setSelected] = useState<Date>(() => startOfDay(new Date()));
  const [visibleMonth, setVisibleMonth] = useState<Date>(() => startOfMonth(new Date()));
  const [filterOpen, setFilterOpen] = useState(false);
  const [sheetTask, setSheetTask] = useState<TaskWithSubs | null>(null);
  const [actionTask, setActionTask] = useState<TaskWithSubs | null>(null);
  const [floats, setFloats] = useState<{ id: number; xp: number; coins: number }[]>([]);

  // --- "Abrir o dia completo" plumbing (see `reveal` and `reaim` below) -----
  const scrollRef = useRef<ScrollView>(null);
  // The day nav's content y (a direct child of the scroll content, so its
  // layout y IS a content offset) and the viewport's height.
  const dayNavY = useRef<number | null>(null);
  const viewportH = useRef(0);
  const moodAnchor = useRef<View>(null);
  const practicesAnchor = useRef<View>(null);
  const doneAnchor = useRef<View>(null);
  const rewardsAnchor = useRef<View>(null);
  const panelTargets = useMemo<Record<DayPanelTarget, RefObject<View | null>>>(
    () => ({
      mood: moodAnchor,
      practices: practicesAnchor,
      done: doneAnchor,
      rewards: rewardsAnchor,
    }),
    [],
  );
  // The block a reveal is following, until when.
  const pendingReveal = useRef<{ target: DayPanelTarget; until: number } | null>(null);
  // Whether the settle window has a way to end early (see `openDay`).
  const screenReader = useRef(false);
  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled()
      .then((on) => {
        screenReader.current = on;
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', (on) => {
      screenReader.current = on;
    });
    return () => sub.remove();
  }, []);

  // --- deep-link seed ------------------------------------------------------
  // `/dedicacao-history` redirects here with its old params. Seed once: a link
  // is a destination, and re-applying it on every render would fight the user.
  const params = useLocalSearchParams<{
    dims?: string;
    subs?: string;
    minXp?: string;
    front?: string;
    view?: string;
  }>();
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current) return;
    seeded.current = true;
    // Front and view travel in the URL so a deep link is self-describing.
    // Without this a link promising "this dimension's dedication" would land on
    // whatever front and view the session-scoped store happened to hold — the
    // Vault quarter map, say, with no XP anywhere on screen.
    if (params.front === 'rotina' || params.front === 'humor' || params.front === 'vault') {
      setFront(params.front);
    }
    if (params.view === 'month' || params.view === 'list') {
      setView(params.view);
    }
    const dims = (params.dims ?? '')
      .split(',')
      .map((v) => v.trim())
      .filter((v) => VALID_DIMS.has(v)) as DimensionId[];
    const subs = (params.subs ?? '')
      .split(',')
      .map((v) => v.trim())
      .filter((v) => VALID_SUBS.has(v)) as SubId[];
    const minXp = Math.max(0, Number.parseInt(params.minXp ?? '', 10) || 0);
    if (dims.length > 0 || subs.length > 0 || minXp > 0) {
      applyFilterSeed({ dims, subs, minXp });
    }
    // `setFront`/`setView` are stable Zustand actions; the effect is a one-shot
    // guarded by `seeded`, so only the params belong in the dependency list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.dims, params.subs, params.minXp, params.front, params.view]);

  // --- data ----------------------------------------------------------------
  const monthQuery = useCalendarMonth(visibleMonth);
  // The list reaches back three months so scrolling it is worth doing. Gated on
  // the view: the month is the default and should never pay for a range it is
  // not showing.
  const listQuery = useCalendarRange(
    addMonths(visibleMonth, -2),
    endOfMonth(visibleMonth),
    view === 'list',
  );

  const source = view === 'month' ? monthQuery : listQuery;
  const days = source.data?.days ?? EMPTY_DAYS;
  const reference = source.data?.reference ?? 100;

  const moodTags = useMoodTags();
  const tagEmojis = useMemo(() => {
    const map = new Map<string, string>();
    for (const tag of moodTags.data ?? []) if (tag.emoji) map.set(tag.slug, tag.emoji);
    return map;
  }, [moodTags.data]);
  const tagLabels = useMemo(() => {
    const map = new Map<string, string>();
    for (const tag of moodTags.data ?? []) {
      map.set(tag.slug, locale === 'pt' ? tag.label_pt : tag.label_en);
    }
    return map;
  }, [moodTags.data, locale]);

  /**
   * Practices seen in the loaded range, most-logged first — the filter's menu.
   * The count is not shown any more (it made every row longer to say something
   * the ordering already says) but it still decides that ordering.
   */
  const practices = useMemo(() => {
    const counts = new Map<
      string,
      { taskId: string; title: string; count: number; dim: DimensionId | null }
    >();
    for (const day of days.values()) {
      for (const p of day.practices) {
        if (!p.title) continue;
        const seen = counts.get(p.taskId);
        if (seen) seen.count += p.count;
        else {
          counts.set(p.taskId, {
            taskId: p.taskId,
            title: p.title,
            count: p.count,
            dim: p.dims[0] ?? null,
          });
        }
      }
    }
    return [...counts.values()].sort(
      (a, b) => b.count - a.count || a.title.localeCompare(b.title),
    );
  }, [days]);

  const taskTitles = useMemo(
    () => new Map(practices.map((p) => [p.taskId, p.title])),
    [practices],
  );

  /** Rewards seen in the loaded range, most-redeemed first. */
  const rewards = useMemo(() => {
    const counts = new Map<
      string,
      { rewardId: string; title: string; icon: string | null; count: number }
    >();
    for (const day of days.values()) {
      for (const r of day.redemptions) {
        if (!r.title) continue;
        const weight = 1;
        const seen = counts.get(r.rewardId);
        if (seen) seen.count += weight;
        else {
          counts.set(r.rewardId, {
            rewardId: r.rewardId,
            title: r.title,
            icon: r.icon,
            count: weight,
          });
        }
      }
    }
    return [...counts.values()].sort(
      (a, b) => b.count - a.count || a.title.localeCompare(b.title),
    );
  }, [days]);

  const rewardTitles = useMemo(
    () => new Map(rewards.map((r) => [r.rewardId, r.title])),
    [rewards],
  );

  const totals = useMemo(() => summarize(days.values(), filter), [days, filter]);

  // Only the three XP-scope facets, so toggling a mood or a tag can never
  // re-tint the month or re-label a number. The facet arrays keep their
  // identity across other toggles (store.ts), so this memo is stable too.
  const scopeFilter = useMemo(
    () => ({ ...EMPTY_FILTER, taskIds: filter.taskIds, dims: filter.dims, subs: filter.subs }),
    [filter.taskIds, filter.dims, filter.subs],
  );

  // The tint measures the number printed on the cell, so with an XP scope the
  // reference is recomputed over the SCOPED days, with a lower floor (one area
  // yields a fraction of a day — see SCOPED_REFERENCE_FLOOR). Without a scope
  // it is the feed's own reference, untouched.
  const scopedReference = useMemo(
    () =>
      hasXpScope(scopeFilter)
        ? intensityReference(
            [...days.values()].map((d) => scopedXp(d, scopeFilter)),
            SCOPED_REFERENCE_FLOOR,
          )
        : reference,
    [days, reference, scopeFilter],
  );

  // "Saúde", "Sono", "Treino · Saúde" — every scoped figure names its scope:
  // a number that changes meaning with the filter has to say so.
  const scopeLabel = useMemo(
    () =>
      xpScopeLabel(scopeFilter, {
        practice: (id) =>
          taskTitles.get(id) ?? taskLabels[id] ?? t('calendar.filter.practiceUnknown'),
        dim: (d) => meta.dim(d).label,
        sub: (s) => meta.sub(s).label,
      }),
    [scopeFilter, taskTitles, taskLabels, meta, t],
  );

  const dimXp = useMemo(() => {
    const acc = Object.fromEntries(DIMENSION_ORDER.map((d) => [d, 0])) as Record<
      DimensionId,
      number
    >;
    for (const day of days.values()) {
      if (!dayMatchesFilter(day, filter)) continue;
      // Scoped, so the breakdown cards add up to the headline instead of
      // listing the other dimensions of the same days.
      const byDim = scopedXpByDim(day, filter);
      for (const dim of DIMENSION_ORDER) acc[dim] += byDim[dim] ?? 0;
    }
    return acc;
  }, [days, filter]);

  const listDays = useMemo(
    () => [...days.values()].sort((a, b) => b.dateKey.localeCompare(a.dateKey)),
    [days],
  );

  // The day query, mounted here purely so pull-to-refresh and the spinner can
  // see it. `CalendarDayPanel` asks for the same key, so React Query dedupes:
  // no extra request, and no prop drilling of a refetch handle.
  const dayQuery = useDayDetail(selected, settings.weekStart);
  // Pull indicator is local state — the queries' isRefetching also flips on
  // every background refetch (writes on the day, app foreground).
  const pull = usePullToRefresh(() => Promise.all([source.refetch(), dayQuery.refetch()]));

  // Invalidating `historyKeys.all` rather than `calendarKeys.all`: the latter is
  // a child of the former, so it would miss the day query
  // (`['history','day',…]`) — which is what left the open list stale after
  // coming back from /task-form or a mood check-in.
  useFocusEffect(
    useCallback(() => {
      queryClient.invalidateQueries({ queryKey: historyKeys.all });
    }, [queryClient]),
  );

  // --- mutations -----------------------------------------------------------
  const completeTask = useCompleteTask();
  const skipTask = useSkipTaskToday();
  const unskipTask = useUnskipTaskToday();
  const undoCompletion = useUndoCompletion();
  // Rewards follow the practices pattern here: log one on the selected day,
  // or take one back. The Vault only ever logs today.
  const redeemReward = useRedeemRewardN();
  const undoRedemption = useUndoRedemption();
  const character = useCharacter();
  const activeRewards = useRewards();
  const ownedOneShots = useOwnedOneShotIds();
  const [redeemPickerOpen, setRedeemPickerOpen] = useState(false);
  /** Reward picked in the sheet, waiting on the quantity / cost confirm. */
  const [retroReward, setRetroReward] = useState<Reward | null>(null);
  const [undoingRedemption, setUndoingRedemption] = useState<CalendarRedemption | null>(null);

  const dayKey = dateKeyFromLocal(selected);
  const isToday = dayKey === dateKeyFromLocal(new Date());

  // Prática medida: on those cards the button adds a step, and the server
  // completes the practice when the day's sum reaches the target.
  const onAutoComplete = (done: CompleteTaskResult) =>
    setFloats((prev) => [
      ...prev,
      { id: Date.now(), xp: done.xp_granted, coins: done.coins_granted },
    ]);
  const measure = useMeasureCards({
    dateKey: dayKey,
    tasks: dayQuery.data && [...dayQuery.data.openTasks, ...dayQuery.data.laterTasks],
    onAutoComplete,
  });
  // Comer bem (Perceva Dev): meal pills and the meal sheet, on the chosen day.
  const meal = useMealCards({ dateKey: dayKey, onAutoComplete });

  const fireRetroCompletion = (
    task: TaskWithSubs,
    subs: TaskSub[],
    coinMultiplier?: CoinMultiplier,
    times = 1,
    coinStars?: number,
  ) => {
    if (completeTask.isPending) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

    const reward = rewardForTaskSubs(
      subs,
      coinMultiplier ?? task.coin_multiplier,
      coinStars ?? task.coin_stars,
    );
    const fid = Date.now();
    setFloats((prev) => [
      ...prev,
      { id: fid, xp: reward.total.xp * times, coins: reward.total.coins * times },
    ]);

    const stamp = new Date(selected);
    stamp.setHours(12, 0, 0, 0); // noon local — sidesteps day-boundary timezone wobble.
    completeTask.mutate(
      {
        task,
        subs,
        coinMultiplier,
        completedAt: stamp.toISOString(),
        completedLocalDate: dayKey,
        times,
        coinStars,
      },
      {
        onError: (err) => {
          const e = err as { message?: string };
          showInfo(t('historyScreen.errLog'), e.message ?? t('common.unknownError'));
        },
      },
    );
  };

  const handleRetroComplete = (
    task: TaskWithSubs,
    subs?: TaskSub[],
    coinMultiplier?: CoinMultiplier,
    coinStars?: number,
  ) => {
    fireRetroCompletion(task, subs ?? task.subs, coinMultiplier, 1, coinStars);
  };

  const handleUndo = async (completionId: string, title: string, xp: number, coins: number) => {
    const ok = await confirmAction(
      t('calendar.day.undoTitle'),
      t('calendar.day.undoBody', { title, xp, coins }),
      {
        okText: t('calendar.day.undoConfirm'),
        cancelText: t('calendar.day.undoCancel'),
        destructive: true,
      },
    );
    if (!ok) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    undoCompletion.mutate(completionId, {
      onError: (err) => {
        const e = err as { message?: string };
        showInfo(t('historyScreen.errUndo'), e.message ?? t('common.unknownError'));
      },
    });
  };

  // --- rewards: log a day that passed, or take one back --------------------
  const coins = character.data?.character.coins ?? 0;
  // A one-shot already bought is out of the Vault; out of the retro-log too.
  const redeemableRewards = useMemo(() => {
    const owned = ownedOneShots.data;
    return (activeRewards.data ?? []).filter((r) => !(r.is_one_shot && owned?.has(r.id)));
  }, [activeRewards.data, ownedOneShots.data]);

  const handleRetroRedeemConfirm = async (reward: Reward, qty: number) => {
    setRetroReward(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    // Noon local on a past day (same stamp as a retro completion); today logs
    // now, so the ledger keeps its real order.
    const stamp = new Date(selected);
    stamp.setHours(12, 0, 0, 0);
    try {
      await redeemReward.mutateAsync({
        rewardId: reward.id,
        cost: reward.cost,
        qty,
        at: isToday ? undefined : stamp.toISOString(),
      });
    } catch (err) {
      const e = err as { message?: string };
      showInfo(t('reward.shop.buyFail'), e.message ?? t('common.unknownError'));
    }
  };

  const handleUndoRedemptionConfirm = async (r: CalendarRedemption) => {
    setUndoingRedemption(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      await undoRedemption.mutateAsync(r.id);
    } catch (err) {
      const e = err as { message?: string };
      showInfo(t('rewards.undoConfirm.failTitle'), e.message ?? t('common.unknownError'));
    }
  };

  const handleSkip = (task: TaskWithSubs) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    skipTask.mutate(
      { taskId: task.id, date: dayKey },
      {
        onError: (err) => {
          const e = err as { message?: string };
          showInfo(t('historyScreen.errSkip'), e.message ?? t('common.unknownError'));
        },
      },
    );
  };

  const handleUnskip = (taskId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    unskipTask.mutate(
      { taskId, date: dayKey },
      {
        onError: (err) => {
          const e = err as { message?: string };
          showInfo(t('historyScreen.errUnskip'), e.message ?? t('common.unknownError'));
        },
      },
    );
  };

  // --- navigation ----------------------------------------------------------
  const today = new Date();
  const canGoNextMonth =
    visibleMonth.getFullYear() < today.getFullYear() ||
    (visibleMonth.getFullYear() === today.getFullYear() &&
      visibleMonth.getMonth() < today.getMonth());

  const handleSelectDay = (d: Date) => {
    setSelected(d);
    if (!isSameMonth(d, visibleMonth)) setVisibleMonth(startOfMonth(d));
  };

  /**
   * Move the visible month AND carry the selection with it.
   *
   * The two have to stay in the same month. The day panel's rewards come from
   * the month feed, so a selection left behind in August while the grid shows
   * July reads that day out of July's map, finds nothing, and reports "no
   * redemptions" for a day that has some — while the panel's own day query
   * keeps showing August's practices and header. The grid also loses its
   * selection ring, because no visible cell matches the selected key.
   *
   * Landing day: the last day of the target month, or today when that month is
   * the current one. Keeping the day-of-month instead would routinely land on a
   * future date (Aug 31 → stepping into a month still in progress), which the
   * grid itself refuses to select.
   */
  const goToMonth = (month: Date) => {
    const first = startOfMonth(month);
    setVisibleMonth(first);
    if (isSameMonth(selected, first)) return;
    const lastOfMonth = startOfDay(new Date(first.getFullYear(), first.getMonth() + 1, 0));
    const todayStart = startOfDay(new Date());
    setSelected(lastOfMonth.getTime() > todayStart.getTime() ? todayStart : lastOfMonth);
  };

  const goToToday = () => {
    const now = startOfDay(new Date());
    setSelected(now);
    setVisibleMonth(startOfMonth(now));
  };

  const stepDay = (delta: number) => {
    const next = addDays(selected, delta);
    if (delta > 0 && next.getTime() > Date.now()) return;
    setSelected(next);
    if (!isSameMonth(next, visibleMonth)) setVisibleMonth(startOfMonth(next));
  };

  const toggleView = (target: CalendarView) => {
    Haptics.selectionAsync().catch(() => {});
    setView(view === target ? 'month' : target);
  };

  const facets = activeFacetCount(filter);
  const filtering = isFilterActive(filter);
  const selectedDay = monthQuery.data?.days.get(dayKey);

  // --- the day peek and "Abrir o dia completo" -----------------------------
  // Not `isSuccess`: under TanStack v5 a failed BACKGROUND refetch flips the
  // status to 'error' but keeps the data, and the grid keeps painting it. And
  // placeholder data (keepPreviousData on a month step) is the PREVIOUS month:
  // the peek must not read a carried-over day out of it.
  const peekState: PeekState =
    monthQuery.data !== undefined && !monthQuery.isPlaceholderData
      ? 'ready'
      : monthQuery.isError
        ? 'error'
        : 'loading';

  // Another day or another front is another question: a reveal still
  // following the previous one's block must not fire under the new one.
  useEffect(() => {
    pendingReveal.current = null;
  }, [dayKey, front]);

  /**
   * Scroll to a block of the day panel. When the block fits under the day nav
   * (MIN_TARGET_VISIBLE of it showing), stop at the day nav, so the date he
   * opened stays on screen; otherwise land it REVEAL_CONTEXT below the top,
   * with what precedes it still in view. Measured against the scroll view
   * itself, as AvaliacaoPanel does: on Fabric `measureLayout` needs a native
   * component ref, and nested onLayout values go stale whenever something
   * above them moves. Returns false when the anchor is not mounted yet.
   */
  const reveal = (target: DayPanelTarget): boolean => {
    const node = panelTargets[target].current;
    const sv = scrollRef.current;
    const navY = dayNavY.current;
    if (!node || !sv || navY === null) return false;
    const top = navY - tokens.space[2];
    const landAt = (y: number) => sv.scrollTo({ y, animated: !reduceMotion });
    if (Platform.OS === 'web') {
      // No measureLayout there; the day nav is still a sensible place to land.
      landAt(top);
      return true;
    }
    const host =
      (sv as unknown as { getNativeScrollRef?: () => unknown }).getNativeScrollRef?.() ??
      findNodeHandle(sv);
    if (host == null) return false;
    (
      node as unknown as {
        measureLayout: (
          rel: never,
          cb: (x: number, y: number) => void,
          err: () => void,
        ) => void;
      }
    ).measureLayout(
      host as never,
      (_x, y) => {
        const fits = viewportH.current > 0 && y - top + MIN_TARGET_VISIBLE <= viewportH.current;
        landAt(fits ? top : Math.max(top, y - REVEAL_CONTEXT));
      },
      () => landAt(top),
    );
    return true;
  };

  /**
   * Re-aim the armed reveal. What sits above a target can still be landing
   * after the tap — the practices spinner turning into TaskCards, the mood
   * card, Concluídas opening (which also lifts the scroll's clamp) — and each
   * of those grows the content or moves the anchor. So for REVEAL_SETTLE_MS
   * the reveal follows its block. Any touch in the scroll, another day or
   * another front disarms it, and so does the window closing.
   */
  const reaim = () => {
    const armed = pendingReveal.current;
    if (!armed) return;
    if (Date.now() > armed.until) {
      pendingReveal.current = null;
      return;
    }
    // Uncached day: the drawer's anchor sits behind the panel's spinner, so
    // head for the Práticas header until it mounts.
    if (!reveal(armed.target) && armed.target === 'done') reveal('practices');
  };

  const openDay = () => {
    const target = openDayTarget(front, selectedDay);
    Haptics.selectionAsync().catch(() => {});
    // Opened here, not by the drawer: the peek's lines are the reading, the
    // drawer is where undo and +1 live — and on Rotina, asking for "the full
    // day" is asking for that list.
    if (target === 'done') setDoneOpen(true);
    // One shot wherever nothing can close the settle window early: on web a
    // wheel or a mouse drag never fires onTouchStart, and with a screen reader
    // on, the page must not keep moving under a focus driven by gesture.
    if (Platform.OS === 'web' || screenReader.current) {
      if (!reveal(target) && target === 'done') reveal('practices');
      return;
    }
    pendingReveal.current = { target, until: Date.now() + REVEAL_SETTLE_MS };
    reaim();
  };

  const handlePanelTargetLayout = (target: DayPanelTarget) => {
    if (pendingReveal.current?.target === target) reaim();
  };

  const dayLabel = useMemo(() => {
    const intlTag = locale === 'pt' ? 'pt-BR' : 'en-US';
    const raw = selected.toLocaleDateString(intlTag, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, [selected, locale]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScreenBackground>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[styles.content, { paddingBottom: bottomClearance + HISTORY_FAB_CLEARANCE }]}
          showsVerticalScrollIndicator={false}
          onLayout={(e) => {
            viewportH.current = e.nativeEvent.layout.height;
          }}
          // The content grew or shrank — a block above the reveal's target
          // landed, or Concluídas opened: follow the target (see `reaim`).
          onContentSizeChange={reaim}
          // Any touch in the scroll — a drag, a tap on a practice — disarms a
          // reveal still settling: his hand wins, and a write can never
          // re-trigger the scroll. The footer's own press arms it after this.
          onTouchStart={() => {
            pendingReveal.current = null;
          }}
          refreshControl={
            <RefreshControl
              refreshing={pull.refreshing}
              onRefresh={pull.onRefresh}
              tintColor={tokens.brand.violet2}
            />
          }
        >
          <View style={styles.header}>
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('common.back')}
            >
              <Ionicons name="chevron-back" size={22} color={tokens.text.hi} />
            </Pressable>
            <View style={styles.headerText}>
              <Text style={styles.eyebrow}>{t('calendar.eyebrow')}</Text>
              <Text style={styles.title}>{t('historyScreen.title')}</Text>
            </View>
            <Pressable
              onPress={() => toggleView('list')}
              style={({ pressed }) => [
                styles.iconBtn,
                view === 'list' && styles.iconBtnActive,
                pressed && { opacity: 0.7 },
              ]}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityState={{ selected: view === 'list' }}
              accessibilityLabel={t('calendar.views.list')}
            >
              <Ionicons
                name="list-outline"
                size={19}
                color={view === 'list' ? tokens.brand.violet2 : tokens.text.hi}
              />
            </Pressable>
          </View>

          <View style={styles.fronts}>
            <SegmentedControl<CalendarFront>
              options={[
                { value: 'rotina', label: t('calendar.fronts.rotina') },
                { value: 'humor', label: t('calendar.fronts.humor') },
                { value: 'vault', label: t('calendar.fronts.vault') },
              ]}
              value={front}
              onChange={(next) => {
                Haptics.selectionAsync().catch(() => {});
                setFront(next);
              }}
            />
          </View>

          <ScreenTip id="history" style={styles.tip} />

          <CalendarActiveFilters
            filter={filter}
            taskTitles={taskTitles}
            tagLabels={tagLabels}
            rewardTitles={rewardTitles}
            scopeLabel={scopeLabel}
          />

          {source.isLoading ? (
            <View style={styles.loading}>
              <ActivityIndicator color={tokens.brand.violet2} />
            </View>
          ) : view === 'month' ? (
            <>
              <View style={styles.card}>
                <CalendarGrid
                  monthDate={visibleMonth}
                  days={days}
                  reference={scopedReference}
                  front={front}
                  filter={filter}
                  selectedKey={dayKey}
                  onSelectDay={handleSelectDay}
                  onPrevMonth={() => goToMonth(addMonths(visibleMonth, -1))}
                  onNextMonth={() => goToMonth(addMonths(visibleMonth, 1))}
                  canGoNext={canGoNextMonth}
                  weekStart={settings.weekStart}
                  tagEmojis={tagEmojis}
                  scopeLabel={scopeLabel}
                />
                <CalendarDayPeek
                  date={selected}
                  isToday={isToday}
                  day={selectedDay}
                  state={peekState}
                  front={front}
                  filter={filter}
                  scopeLabel={scopeLabel}
                  tagLabels={tagLabels}
                  tagEmojis={tagEmojis}
                  onOpenDay={openDay}
                  onRetry={() => monthQuery.refetch()}
                  dateKey={dayKey}
                  onRedeem={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setRedeemPickerOpen(true);
                  }}
                  onLogMood={() => {
                    Haptics.selectionAsync().catch(() => {});
                    router.push({ pathname: '/mood-checkin', params: { date: dayKey } });
                  }}
                />
                <CalendarSummary
                  totals={totals}
                  front={front}
                  filtering={filtering}
                  dimXp={dimXp}
                  locale={locale}
                  scopeLabel={scopeLabel}
                  // The same range the totals were summed over — this summary
                  // only renders in the month view, so it is the month.
                  period={{
                    from: dateKeyFromLocal(visibleMonth),
                    to: dateKeyFromLocal(endOfMonth(visibleMonth)),
                  }}
                />
              </View>

              <View
                style={styles.dayNav}
                onLayout={(e) => {
                  dayNavY.current = e.nativeEvent.layout.y;
                  // Fabric dispatches onContentSizeChange BEFORE this in the
                  // same commit, so a reveal that fired from there computed its
                  // `top` from the PREVIOUS nav position — off by the height of
                  // whatever appeared above (the filter chips, the peek's status
                  // row). Re-aim now that the number is current; no-op when
                  // nothing is armed.
                  reaim();
                }}
              >
                <Pressable
                  onPress={() => stepDay(-1)}
                  style={({ pressed }) => [styles.navBtn, pressed && { opacity: 0.6 }]}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={t('home.dayNav.prev')}
                >
                  <Ionicons name="chevron-back" size={20} color={tokens.text.hi} />
                </Pressable>
                <View style={styles.dayLabelWrap}>
                  <Text style={styles.dayLabel}>{dayLabel}</Text>
                  {!isToday && (
                    <Pressable onPress={goToToday} hitSlop={8}>
                      <Text style={styles.todayLink}>{t('common.today')}</Text>
                    </Pressable>
                  )}
                </View>
                <Pressable
                  onPress={() => stepDay(1)}
                  disabled={isToday}
                  style={({ pressed }) => [
                    styles.navBtn,
                    isToday && styles.navBtnDisabled,
                    pressed && !isToday && { opacity: 0.6 },
                  ]}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={t('home.dayNav.next')}
                >
                  <Ionicons
                    name="chevron-forward"
                    size={20}
                    color={isToday ? tokens.text.faint : tokens.text.hi}
                  />
                </Pressable>
              </View>

              <CalendarDayPanel
                date={selected}
                front={front}
                redemptions={selectedDay?.redemptions ?? []}
                weekStart={settings.weekStart}
                isMutating={completeTask.isPending || skipTask.isPending}
                onRetroComplete={handleRetroComplete}
                onSwipeComplete={setSheetTask}
                cardMeasure={measure.cardMeasure}
                cardMeal={meal.cardMeal}
                onSkip={handleSkip}
                onUnskip={handleUnskip}
                onLongPress={setActionTask}
                onEdit={(task) =>
                  router.push({ pathname: '/task-form', params: { id: task.id } })
                }
                onUndo={handleUndo}
                onUndoRedemption={setUndoingRedemption}
                onRetroRedeem={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setRedeemPickerOpen(true);
                }}
                scoped={
                  scopeLabel
                    ? { xp: selectedDay ? scopedXp(selectedDay, filter) : 0, label: scopeLabel }
                    : undefined
                }
                feedXp={peekState === 'ready' ? (selectedDay?.xp ?? 0) : null}
                doneOpen={doneOpen}
                onDoneToggle={setDoneOpen}
                targets={panelTargets}
                onTargetLayout={handlePanelTargetLayout}
              />
            </>
          ) : (
            <CalendarListView
              days={listDays}
              front={front}
              filter={filter}
              onSelectDay={(key) => {
                const [y, m, d] = key.split('-').map(Number);
                const date = new Date(y, m - 1, d);
                setVisibleMonth(startOfMonth(date));
                setSelected(date);
                setView('month');
              }}
              locale={locale}
              scopeLabel={scopeLabel}
            />
          )}
        </ScrollView>
      </ScreenBackground>

      <FabStack
        bottomOffset={bottomClearance}
        actions={[
          {
            key: 'filter',
            icon: 'options-outline',
            onPress: () => {
              Haptics.selectionAsync().catch(() => {});
              setFilterOpen(true);
            },
            accessibilityLabel: t('calendar.filter.open'),
            size: FILTER_FAB_SIZE,
            // Gold, like every primary floating button in the app.
            tone: 'gold',
            wrap: (node) => (
              <View>
                {node}
                {facets > 0 && (
                  <View style={styles.badge} pointerEvents="none">
                    <Text style={styles.badgeText}>{facets}</Text>
                  </View>
                )}
              </View>
            ),
          },
        ]}
      />

      {floats.map((f) => (
        <XPCoinFloat
          key={f.id}
          xp={f.xp}
          coins={f.coins}
          onDone={() => setFloats((prev) => prev.filter((x) => x.id !== f.id))}
        />
      ))}

      <CalendarFilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        practices={practices}
        rewards={rewards}
        scopeLabel={scopeLabel}
      />

      {measure.sheet}
      {meal.sheet}

      <CompleteTaskSheet
        visible={sheetTask !== null}
        task={sheetTask}
        onCancel={() => setSheetTask(null)}
        onConfirm={(subs, coinMultiplier, times, coinStars) => {
          const task = sheetTask;
          setSheetTask(null);
          if (task) fireRetroCompletion(task, subs, coinMultiplier, times, coinStars);
        }}
      />

      <TaskActionSheet
        visible={actionTask !== null}
        taskTitle={actionTask?.title ?? ''}
        dateLabel={isToday ? undefined : formatHeroDate(selected).monthDay}
        onCancel={() => setActionTask(null)}
        onAdjustStars={() => {
          const task = actionTask;
          setActionTask(null);
          setSheetTask(task);
        }}
        onSkipToday={() => {
          const task = actionTask;
          setActionTask(null);
          if (task) handleSkip(task);
        }}
        onEdit={() => {
          const task = actionTask;
          setActionTask(null);
          if (task) router.push({ pathname: '/task-form', params: { id: task.id } });
        }}
      />

      {/* Retro-log for the Vault: pick a reward, confirm quantity and cost,
          and it lands on the selected day — paid with today's coins. */}
      <RedeemPickerSheet
        visible={redeemPickerOpen}
        onClose={() => setRedeemPickerOpen(false)}
        rewards={redeemableRewards}
        coins={coins}
        dayLabel={dayLabel}
        onPick={setRetroReward}
      />

      <BuyConfirmModal
        visible={retroReward !== null}
        reward={retroReward}
        coins={coins}
        onCancel={() => setRetroReward(null)}
        onConfirm={(qty) => {
          const r = retroReward;
          if (r) void handleRetroRedeemConfirm(r, qty);
        }}
      />

      <UndoRedemptionModal
        visible={undoingRedemption !== null}
        rewardTitle={undoingRedemption?.title ?? ''}
        rewardIcon={undoingRedemption?.icon ?? 'gift'}
        category={
          activeRewards.data?.find((r) => r.id === undoingRedemption?.rewardId)?.category ?? null
        }
        refund={undoingRedemption?.cost ?? 0}
        onCancel={() => setUndoingRedemption(null)}
        onConfirm={() => {
          const r = undoingRedemption;
          if (r) void handleUndoRedemptionConfirm(r);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  content: { padding: tokens.space[4] },
  tip: { marginTop: tokens.space[3], marginBottom: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: tokens.space[2],
    paddingTop: tokens.space[2],
    paddingBottom: tokens.space[4],
  },
  headerText: { flex: 1, minWidth: 0 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.border.base,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnActive: {
    borderColor: tokens.brand.violet2,
    backgroundColor: 'rgba(123, 92, 255, 0.16)',
  },
  eyebrow: {
    ...tokens.type.eyebrow,
    color: tokens.text.dim,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  title: { ...tokens.type.h1, color: tokens.text.hi, marginTop: 2 },
  fronts: { marginBottom: tokens.space[3] },
  card: {
    backgroundColor: tokens.bg.surface,
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: tokens.border.base,
    padding: tokens.space[4],
  },
  loading: { paddingVertical: tokens.space[8], alignItems: 'center' },
  dayNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: tokens.space[5],
  },
  navBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.border.base,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBtnDisabled: { opacity: 0.4 },
  dayLabelWrap: { flex: 1, alignItems: 'center', gap: 2 },
  dayLabel: { ...tokens.type.h3, color: tokens.text.hi, textAlign: 'center' },
  todayLink: {
    ...tokens.type.caption,
    color: tokens.brand.violet2,
    fontFamily: 'Manrope_700Bold',
  },
  // The active-filter count on the gold filter button. Gold on gold would
  // vanish, so it flips to the deep violet (the same in both themes) with
  // white digits: ~8:1, AA at 11px.
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokens.brand.violetDeep,
    borderWidth: 2,
    borderColor: tokens.bg.deep,
  },
  badgeText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 11,
    color: '#FFFFFF',
  },
});
