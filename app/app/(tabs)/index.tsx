import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useIsFocused } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBottomNavClearance } from '@/components/BottomNavBar';
import { CompleteTaskSheet } from '@/components/CompleteTaskSheet';
import { useMeasureCards } from '@/components/practices/useMeasureCards';
import { AutoFillBanner } from '@/components/autofill/AutoFillBanner';
import { useAutoCards } from '@/components/autofill/useAutoCards';
import { MealBackfillCard } from '@/components/meals/MealBackfillCard';
import { MealsTodayCard } from '@/components/meals/MealsTodayCard';
import { useMealCards } from '@/components/meals/useMealCards';
import { ScreenUseCard } from '@/components/aviso/ScreenUseCard';
import { DayClearedCelebration } from '@/components/DayClearedCelebration';
import { DaySeal } from '@/components/DaySeal';
import { LaterPracticesLabel } from '@/components/LaterPracticesLabel';
import { MoodCheckinPrompt } from '@/components/MoodCheckinPrompt';
import { MoodDayDetail } from '@/components/mood/MoodDayDetail';
import { MoodHubStrip } from '@/components/mood/MoodHubStrip';
import {
  CompletedBucket,
  completionsToItems,
  type CompletedItem,
} from '@/components/CompletedBucket';
import { NotificationOptInCard } from '@/components/NotificationOptInCard';
import { QuestChipsStrip } from '@/components/QuestChipsStrip';
import { StoreUpdateCard } from '@/components/StoreUpdateCard';
import { TaskActionSheet } from '@/components/TaskActionSheet';
import { TaskCard } from '@/components/TaskCard';
import { useReminderHighlight } from '@/lib/notifications/reminderFocus';
import { WeekStrip } from '@/components/WeekStrip';
import { BucketTabsV2 } from '@/components/BucketTabsV2';
import { FabStack, fabStackClearance } from '@/components/FabStack';
import { AllPracticesBody } from '@/components/practices/AllPracticesBody';
import { TodayAmbient } from '@/components/TodayAmbient';
import { DayRedemptionsCard } from '@/components/DayRedemptionsCard';
import { DaySwipeZone } from '@/components/DaySwipeZone';
import { InfoSheet } from '@/components/InfoSheet';
import {
  PracticesGuide,
  usePracticesGuidePrompt,
} from '@/components/guide/screens/PracticesGuide';
import { RewardsPill } from '@/components/RewardsPill';
import { TodayHeader } from '@/components/TodayHeader';
import { LetterHomeCard } from '@/components/letter/LetterHomeCard';
import { DayBoxDoor } from '@/components/presence/DayBoxDoor';
import { DayBoxModal } from '@/components/presence/DayBoxModal';
import { FlameMilestoneModal, usePendingMilestone } from '@/components/presence/FlameMilestoneModal';
import { PresenceStrip } from '@/components/presence/PresenceStrip';
import { boxWaiting, usePresenceStatus } from '@/lib/api/presence';
import { useAuthUserId } from '@/lib/auth';
import { RecantoCard } from '@/components/unlock/RecantoCard';
import { useIsFirstDay } from '@/lib/unlock/useFirstDay';
import { XPCoinFloat } from '@/components/XPCoinFloat';
import { useCharacter } from '@/lib/api/character';
import {
  dateKeyFromLocal,
  taskFromCompletionSnapshot,
  useDayDetail,
} from '@/lib/api/history';
import { todayDateKey, useMoodForDay } from '@/lib/api/mood';
import { useT } from '@/lib/i18n';
import { useLoadedSettings } from '@/lib/settings';
import { TourModule } from '@/components/tour/TourModule';
import { TourTarget } from '@/components/tour/TourTarget';
import { emitTourEvent } from '@/lib/tour/eventBus';
import { remeasureActiveTourTarget } from '@/lib/tour/targets';
import { buildM1Steps, M1_EVENTS, M1_TARGETS } from '@/lib/tour/m1Steps';
import { buildSettingsSteps } from '@/lib/tour/settingsSteps';
import {
  useActiveTourStep,
  useActiveTourStepStore,
  useIsCurrentTourModule,
  useTourFinished,
  useTourStore,
} from '@/lib/tour/store';
import {
  type CompleteTaskResult,
  useActiveTasks,
  useCompleteTask,
  useHomeBuckets,
  useSkipTaskToday,
  useSkipTasksBulk,
  useUndoCompletion,
  useUnskipTaskToday,
} from '@/lib/api/tasks';
import { confirmAction } from '@/lib/util/confirm';
import { useQuests } from '@/lib/api/quests';
import { useModuleEnabled } from '@/lib/modules';
import { useMealsCardHiddenId, useMealsListHiddenId } from '@/lib/meals/module';
import { NAV_V2_ENABLED } from '@/lib/nav';
import type { CoinMultiplier, TaskSub, TaskWithSubs } from '@/lib/db/types';
import { isDueOn } from '@/lib/recurrence';
import { formatHeroDate } from '@/lib/time';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { rewardForTaskSubs } from '@/lib/xp';
import { tokens } from '@/theme';

interface FloatItem {
  id: number;
  xp: number;
  coins: number;
}

/** AsyncStorage day-stamp — "day-cleared celebration already fired today".
 *  Same pattern as MoodCheckinPrompt's `@perceva/mood_prompt_shown`. */
const DAY_CLEARED_KEY = '@perceva/day_cleared';

/** The one floating button: "+" → the add/organize screen (/tasks). */
const HOME_FAB_CLEARANCE = fabStackClearance(['lg']);
/** The classic layout's stack: calendar (md) over "Todas as práticas" (lg). */
const CLASSIC_FAB_CLEARANCE = fabStackClearance(['md', 'lg']);

type HomeView = 'today' | 'all';

interface DayClearedStats {
  done: number;
  skipped: number;
  xp: number;
  /** Set only for a RETRO close (the user arrowed back and finished a past
   *  day). Prepends the date to the stats row and switches the body copy. */
  dateLabel?: string;
}

/**
 * Practices home — V3 "Today Hub" layout.
 *
 *   ┌──────────────────────────────────────────────┐
 *   │  ambient (violet halo + Topo Iris glyph)     │  absolute, z 0
 *   │                                              │
 *   │  SUN · MAY 24 · DECO      [📅] [⚔] [⚙]      │
 *   │                                              │
 *   │  Sunday, May 24                  [ring 6]    │
 *   │                                              │
 *   │  XP card  ──────  290/500   LV 3             │
 *   │                                              │
 *   │  [⚔ Sem açúcar 1/3] [+ Browse]               │
 *   │                                              │
 *   │  HOJE — schedule-driven single list          │
 *   │  ┌── TaskCard list (gradient + sub tile) ─┐ │
 *   │  │ 🧘 Meditar 10 min       [✓]            │ │
 *   │  └────────────────────────────────────────┘ │
 *   └──────────────────────────────────────────────┘
 *
 * Three principles preserved from the user's brief:
 *   1. XP and tracked-reward bars stay visually independent — two
 *      separate cards, not one combined stats card.
 *   2. The summary line ("1 task to close the day") is gone — the
 *      ring is sufficient.
 *   3. Quest cards collapsed into discrete gold pill chips.
 */
export default function HomeScreen() {
  const router = useRouter();
  const { t } = useT();
  // The (i)'s AI prompt: built from the same item list the guide renders.
  const guidePrompt = usePracticesGuidePrompt();
  const settings = useLoadedSettings();
  const character = useCharacter();
  const buckets = useHomeBuckets(settings.weekStart);
  const allActiveTasks = useActiveTasks();
  // Comer bem's practice (module on): out of the "Todas" count; and on the
  // days its own card can note (mealCardHiddenToday / mealCardHiddenDay
  // below), not a card in the day's list either, though it keeps the day
  // open until its meals close it (lib/meals/module.ts).
  const mealTaskId = useMealsListHiddenId();
  const mealsModuleOn = useModuleEnabled('refeicoes');
  // Home only holds this query for pull-to-refresh — QuestChipsStrip shares
  // the key. With both quest modules off there is nothing to keep fresh, so
  // the fetch is gated too.
  const missoesOn = useModuleEnabled('missoes');
  const metasOn = useModuleEnabled('metas');
  const questsEnabled = missoesOn || metasOn;
  const quests = useQuests({ enabled: questsEnabled });
  const completeTask = useCompleteTask();
  const skipTask = useSkipTaskToday();
  const skipTasksBulk = useSkipTasksBulk();
  const unskipTask = useUnskipTaskToday();
  const undoCompletion = useUndoCompletion();

  // Selected day for the whole screen — defaults to today (local midnight).
  // The header's prev/next arrows move it; the day's tasks, XP hero and
  // completed drawer all follow. Past days are the retro-logging surface
  // ("I always forget to mark something yesterday").
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  // Hoje | Todas — the tab's two inner pages (Onboarding simples, 2026-11):
  // tabs under the header, swipe on the header strip, one "+" for both.
  const [viewState, setView] = useState<HomeView>('today');
  // Ajustes › "Aba Práticas": the classic layout has no pages — the header
  // swipe steps days and the two floating buttons come back.
  const classic = settings.practicesLayout === 'classic';
  const view: HomeView = classic ? 'today' : viewState;
  const todayKey = dateKeyFromLocal(new Date());
  const selectedKey = dateKeyFromLocal(selectedDate);
  // For callbacks that land after an await (a meal completion): the day on
  // screen when they land, not when they started.
  const selectedKeyRef = useRef(selectedKey);
  useEffect(() => {
    selectedKeyRef.current = selectedKey;
  }, [selectedKey]);
  const isToday = selectedKey === todayKey;
  // On a day the Comer bem card can't note (before its meals started, past
  // the diary), the practice is an ordinary card again.
  const mealCardHiddenToday = useMealsCardHiddenId(todayKey);
  const mealCardHiddenDay = useMealsCardHiddenId(selectedKey);
  // The selected day's detail — completions (with undo), still-open tasks
  // for retro logging, skips, and the day's XP total. Drives the past-day
  // view AND the XP hero for every day (today included).
  const dayDetail = useDayDetail(selectedDate, settings.weekStart);

  const [floats, setFloats] = useState<FloatItem[]>([]);
  const [actionTask, setActionTask] = useState<TaskWithSubs | null>(null);
  const [sheetTask, setSheetTask] = useState<TaskWithSubs | null>(null);
  // Optimistic-hide set for RETRO actions on a past day (mirrors
  // all-practices' pendingDone). Past-day lists come from dayDetail, which
  // has no optimistic layer, so without this the card sits in place for a
  // full round-trip — a window where a second tap logs a DUPLICATE
  // completion, and where a swipe-skip reads as "nothing happened".
  // Holds ids hidden by BOTH retro completions and retro skips; the prune
  // effect clears an id once the server confirms it either way.
  const [retroHidden, setRetroHidden] = useState<Set<string>>(new Set());
  const hideRetro = (taskId: string) =>
    setRetroHidden((prev) => new Set(prev).add(taskId));
  const unhideRetro = (taskId: string) =>
    setRetroHidden((prev) => {
      const next = new Set(prev);
      next.delete(taskId);
      return next;
    });
  const navClearance = useBottomNavClearance();
  // Home is a tab screen: it stays MOUNTED (effects running) while
  // /all-practices or /history are pushed on top. Both act on the same day
  // and invalidate historyKeys, which would satisfy the celebration's guards
  // while the user is looking at another screen entirely.
  const isFocused = useIsFocused();
  // While a bottom-positioned tour tooltip is visible, the Home scroll
  // needs extra room so content can be lifted above the overlay — exactly
  // enough that the spotlighted element settles in the open space JUST
  // above the tooltip card (see the M1 auto-scroll below).
  const activeTourStep = useActiveTourStep();
  // Whole-tour gate for the mood prompt: `!activeTourStep` alone only
  // covers inline spotlight steps — during the full-screen intro / pack
  // routes there is no active step, and the prompt's Modal would pop OVER
  // the onboarding on first open.
  const tourFinished = useTourFinished();
  // Day one is for the first practice: the mood strip and the evening prompt
  // join Hoje from day 2 (progressive-unlock accounts only).
  const firstDay = useIsFirstDay();
  // Floor at the historical constant, but grow with the REAL measured card
  // height (reported by TourStep on layout) so restyles that make the card
  // taller can't silently eat the gap the target settles into.
  const tourCardHeight = useActiveTourStepStore((s) => s.cardHeight);
  const tourBottomBump =
    activeTourStep?.position === 'bottom'
      ? Math.max(160, (tourCardHeight ?? 0) + 24)
      : 0;
  // The scroll must end ABOVE the floating stack, or its last card (the mood
  // check-in) sits under the buttons. `max`, not sum: every bottom tooltip
  // gap (160+) already clears the 128px stack.
  const bottomClearance =
    navClearance +
    Math.max(tourBottomBump, classic ? CLASSIC_FAB_CLEARANCE : HOME_FAB_CLEARANCE);
  const isSettingsCurrent = useIsCurrentTourModule('settings');
  const isM1Current = useIsCurrentTourModule('M1');

  const scrollRef = useRef<ScrollView>(null);
  // Scroll geometry for the M1 auto-scroll — kept in refs, read only when a
  // step asks to be brought into view. Offsets are tracked at scroll END
  // (plus our own programmatic scrolls), never per frame.
  const contentTopRef = useRef<View>(null);
  const scrollYRef = useRef(0);
  const viewportHRef = useRef(0);
  const contentHRef = useRef(0);
  const firstCardRef = useRef<View>(null);
  // Menu v2: the help module's first step spotlights the gear in this
  // screen's header, which scrolls with the content (the Ajustes tab it used
  // to point at sat in the fixed bar). Whenever that step shows here, bring
  // the top back into view, so it never opens with nothing lit — a replay
  // started from Ajustes returns to wherever the Home was left. `isFocused`
  // keeps it off while steps 2–3 run on the Ajustes screen.
  const gearStepHere =
    NAV_V2_ENABLED && isFocused && activeTourStep?.module === 'settings';
  useEffect(() => {
    if (!gearStepHere) return;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    scrollYRef.current = 0;
    const id = setTimeout(remeasureActiveTourTarget, 120);
    return () => clearTimeout(id);
  }, [gearStepHere]);

  const handleScrollSettled = (e: { nativeEvent: { contentOffset: { y: number } } }) => {
    scrollYRef.current = e.nativeEvent.contentOffset.y;
    // Manual scrolls move spotlighted targets — refresh the measured rect
    // (no-op outside the tour).
    remeasureActiveTourTarget();
  };

  // ── Mutation handlers ─────────────────────────────────────────────────
  const fireCompletion = (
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

    completeTask.mutate(
      { task, subs, coinMultiplier, times, coinStars },
      {
        onSuccess: () => {
          emitTourEvent(M1_EVENTS.TASK_COMPLETED);
        },
        onError: (err) => {
          const e = err as { message?: string; code?: string; details?: string };
          console.error('[complete_task] failed', e);
          Alert.alert(
            t('home.actionErrors.complete'),
            [e.message, e.code, e.details].filter(Boolean).join('\n') ||
              t('home.actionErrors.unknown'),
          );
        },
      },
    );
  };

  // Complete for the currently-selected day. Today → live path (optimistic
  // + M1 tour event; M1 runs on today only). Past day → retro completion
  // filed under that local
  // date ("I forgot to mark it yesterday"); no optimistic removal (the day
  // view refetches on settle), but still float the XP for feedback.
  const completeForSelectedDay = (
    task: TaskWithSubs,
    subs: TaskSub[],
    coinMultiplier?: CoinMultiplier,
    times = 1,
    coinStars?: number,
  ) => {
    if (isToday) {
      fireCompletion(task, subs, coinMultiplier, times, coinStars);
      return;
    }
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
    // File the completion at noon of the selected day so completed_at sits
    // squarely inside that local date; completedLocalDate is what the day
    // buckets / History key off.
    const at = new Date(selectedDate);
    at.setHours(12, 0, 0, 0);
    // Optimistic hide — the past-day list comes from dayDetail (no
    // optimistic removal), so without this the card lingers until the
    // refetch lands, a window where a second tap logs a DUPLICATE
    // completion. Hide now; the prune effect drops it once the server
    // confirms; restore on error.
    hideRetro(task.id);
    actedOnDaysRef.current.add(selectedKey);
    completeTask.mutate(
      {
        task,
        subs,
        coinMultiplier,
        completedAt: at.toISOString(),
        completedLocalDate: selectedKey,
        times,
        coinStars,
      },
      {
        onError: (err) => {
          unhideRetro(task.id);
          const e = err as { message?: string; code?: string; details?: string };
          console.error('[complete_task retro] failed', e);
          Alert.alert(
            t('home.actionErrors.complete'),
            [e.message, e.code, e.details].filter(Boolean).join('\n') ||
              t('home.actionErrors.unknown'),
          );
        },
      },
    );
  };

  // `subs` is supplied by the drawer's "+1", which repeats the stars of the
  // row it sits on ("do it again, same as this one"). Without it, undoing a
  // custom-starred rep and pressing "+1" would silently re-log the task's
  // DEFAULT stars — not a round-trip. The same goes for the coins: "+1"
  // repeats the row's coin choice; the plain check uses the practice's.
  const handleQuickComplete = (
    task: TaskWithSubs,
    subs?: TaskSub[],
    coinMultiplier?: CoinMultiplier,
    coinStars?: number,
  ) => {
    completeForSelectedDay(task, subs ?? task.subs, coinMultiplier, 1, coinStars);
  };

  const handleLongPress = (task: TaskWithSubs) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setActionTask(task);
  };

  const handleSheetConfirm = (
    subs: TaskSub[],
    coinMultiplier: CoinMultiplier,
    times: number,
    coinStars?: number,
  ) => {
    if (!sheetTask) return;
    const task = sheetTask;
    setSheetTask(null);
    completeForSelectedDay(task, subs, coinMultiplier, times, coinStars);
  };

  const handleActionAdjust = () => {
    if (!actionTask) return;
    const task = actionTask;
    setActionTask(null);
    setSheetTask(task);
  };

  // Shared by the swipe and the long-press sheet. On a past day the skip is
  // dated (useSkipTaskToday deliberately skips its optimistic pass for those,
  // since today's buckets must not change) — so the hide has to happen here
  // or the card sits still until the refetch and the swipe reads as broken.
  const skipForSelectedDay = (task: TaskWithSubs) => {
    const dated = !isToday;
    const dayKey = selectedKey;
    actedOnDaysRef.current.add(dayKey);
    if (dated) hideRetro(task.id);
    // mutateAsync, NOT mutate: all skips share one mutation observer, and
    // firing a second skip before the first settles detaches the observer
    // from it — the first call's `onError` then never runs. On a past day
    // that would strand the id in retroHidden (the server has no skip row,
    // so the prune never clears it) and the practice would stay invisible
    // for the rest of the session, with no error shown. The promise from
    // mutateAsync rejects regardless of observer removal.
    skipTask
      .mutateAsync({ taskId: task.id, date: dated ? dayKey : undefined })
      .catch((err: unknown) => {
        if (dated) unhideRetro(task.id);
        const e = err as { message?: string };
        Alert.alert(
          t('home.actionErrors.skip'),
          e.message ?? t('home.actionErrors.unknown'),
        );
      });
  };

  const handleActionSkip = () => {
    if (!actionTask) return;
    const task = actionTask;
    setActionTask(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    skipForSelectedDay(task);
  };

  // TaskCard.fireSkip already fires a Medium haptic on the swipe.
  const handleSwipeSkip = (task: TaskWithSubs) => skipForSelectedDay(task);

  const handleActionEdit = () => {
    if (!actionTask) return;
    const task = actionTask;
    setActionTask(null);
    router.push({ pathname: '/task-form', params: { id: task.id } });
  };

  const handleUndo = (completionId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    undoCompletion.mutate(completionId, {
      onError: (err) => {
        const e = err as { message?: string };
        Alert.alert(
          t('home.actionErrors.undo'),
          e.message ?? t('home.actionErrors.unknown'),
        );
      },
    });
  };

  const handleUnskip = (taskId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    // Drop any optimistic hide so the card returns to the open list in the
    // same frame instead of waiting for the refetch.
    unhideRetro(taskId);
    unskipTask.mutate(
      { taskId, date: isToday ? undefined : selectedKey },
      {
        onError: (err) => {
          const e = err as { message?: string };
          Alert.alert(
            t('home.actionErrors.unskip'),
            e.message ?? t('home.actionErrors.unknown'),
          );
        },
      },
    );
  };

  // ── Day navigation ────────────────────────────────────────────────────
  const stepDay = (deltaDays: number) => {
    setSelectedDate((prev) => {
      const d = new Date(prev);
      d.setDate(d.getDate() + deltaDays);
      d.setHours(0, 0, 0, 0);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      // Never navigate into the future — there's no contract to act on.
      if (d.getTime() > today.getTime()) return prev;
      return d;
    });
  };
  // The header strip's swipe: pages (Hoje ↔ Todas) — or days, classic.
  const swipePrev = () => (classic ? stepDay(-1) : setView('today'));
  const swipeNext = () => (classic ? stepDay(1) : setView('all'));
  const swipeCanNext = classic ? !isToday : view === 'today';
  // Classic: "Todas as práticas" is a pushed screen, for the selected day.
  const openAllPractices = () => {
    Haptics.selectionAsync().catch(() => {});
    router.push(
      isToday ? '/all-practices' : { pathname: '/all-practices', params: { date: selectedKey } },
    );
  };
  // The header's (i): how the screen works — swipes and the hold, which
  // nothing on screen reveals.
  const [helpOpen, setHelpOpen] = useState(false);
  // The day's mood for the header's shortcut face (same query key the mood
  // surfaces write through, so a check-in lights it up).
  const dayMood = useMoodForDay(selectedKey);
  const goToToday = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    setSelectedDate(d);
  };

  // dayDetail is gated on EVERY day, not just past ones: the completed
  // drawer and the day's XP now read from it on today too, so without this
  // a cold load paints a finished-looking screen that says "Feitas hoje · 0"
  // with no XP and an untappable drawer while the query is still in flight.
  // Same reason it belongs in hasError — a failed dayDetail used to be
  // invisible on today.
  const isLoading =
    character.isLoading || buckets.isLoading || dayDetail.isLoading;
  const hasError = character.error || buckets.error || dayDetail.error;

  const handleRefresh = async () => {
    await Promise.all([
      character.refetch(),
      buckets.refetch(),
      allActiveTasks.refetch(),
      // The selected day's detail drives the past-day view + the XP hero.
      dayDetail.refetch(),
      // QuestChipsStrip renders right below and shares this query key —
      // without this, pulling to refresh visibly updated the task buckets
      // while the quest chips above them kept a stale count. refetch()
      // bypasses `enabled`, so it must be guarded by the module gate.
      ...(questsEnabled ? [quests.refetch()] : []),
    ]);
  };
  // Pull indicator is local state — the queries' isRefetching also flips on
  // every background refetch (mutations, app foreground), which would show
  // the spinner without a pull.
  const { refreshing: isRefreshing, onRefresh: onPullRefresh } =
    usePullToRefresh(handleRefresh);

  const data = buckets.data;

  // ── "Hoje" model lists ────────────────────────────────────────────────
  // ONE schedule-driven today list (buckets.today). The query layer
  // already excludes acted-today weekly/monthly promotions;
  // filterActedToday additionally drops multi-target dailies after their
  // FIRST completion of the day (extras happen via the completed drawer).
  const lists = useMemo(() => {
    if (!data) {
      return { today: [] as TaskWithSubs[], open: [] as TaskWithSubs[] };
    }
    const completedTodayIds = new Set(
      data.todayActivity.completed.map((c) => c.task.id),
    );
    const skippedTodayIds = new Set(
      data.todayActivity.skipped.map((t) => t.id),
    );
    const filterActedToday = (t: TaskWithSubs) =>
      !completedTodayIds.has(t.id) && !skippedTodayIds.has(t.id);

    // `open` is what keeps the day open; `today` is what renders as a card.
    // They differ only by Comer bem's practice, whose door is its own card
    // on top (lib/meals/module.ts).
    const open = data.today.filter(filterActedToday);
    const today = open.filter((t) => t.id !== mealCardHiddenToday);
    return { today, open };
  }, [data, mealCardHiddenToday]);

  const skippedTodayItems = useMemo<CompletedItem[]>(
    () =>
      (data?.todayActivity.skipped ?? []).map((task) => ({ task })),
    [data?.todayActivity.skipped],
  );

  // ── Selected-day view model ───────────────────────────────────────────
  // Unifies today (buckets) and any past day (dayDetail) into one shape the
  // render consumes. Today keeps its polished buckets-driven behavior
  // (ring, celebration, skip, "Fechar o dia"); past days are the read +
  // retro-log surface. The XP hero reads dayDetail.totalXp for EVERY day.
  const xpOfDay = dayDetail.data?.totalXp ?? 0;

  const tasksById = useMemo(
    () => new Map((allActiveTasks.data ?? []).map((tk) => [tk.id, tk])),
    [allActiveTasks.data],
  );

  // Past-day open list: daily + scheduled-on-that-day recurring.
  // dayDetail.openTasks already drops what was completed/skipped that day
  // (the schedule + completed + skipped rules all live in useDayDetail,
  // isOpenOnDay); all that is left here is the retro optimistic hide.
  const pastOpenAll = useMemo<TaskWithSubs[]>(() => {
    if (isToday || !dayDetail.data) return [];
    return dayDetail.data.openTasks.filter((task) => !retroHidden.has(task.id));
  }, [isToday, dayDetail.data, retroHidden]);
  // The cards of that day (Comer bem's practice is noted on its own card).
  const pastOpen = useMemo(
    () => pastOpenAll.filter((task) => task.id !== mealCardHiddenDay),
    [pastOpenAll, mealCardHiddenDay],
  );

  // Practices created after the selected day: loggable on it, never open —
  // they live in their own block under the list and stay out of DaySeal, so
  // creating a practice today does not reopen every closed past day.
  const pastLater = useMemo<TaskWithSubs[]>(() => {
    if (isToday || !dayDetail.data) return [];
    return dayDetail.data.laterTasks.filter(
      (task) => !retroHidden.has(task.id) && task.id !== mealCardHiddenDay,
    );
  }, [isToday, dayDetail.data, retroHidden, mealCardHiddenDay]);

  // Every completion the day's XP hero counts must also appear here, so the
  // drawer and the hero never disagree. When the live task is gone from the
  // active list (archived, or deleted), rebuild a minimal row from the
  // completion snapshot instead of dropping it — undo stays wired via the
  // completionId; the "+1" pill is suppressed on those rows (see orphaned).
  // ── Completion drawer ─────────────────────────────────────────────────
  // ONE row per completion, on EVERY day — today included. useDayDetail
  // already runs for today (it feeds the XP hero), so sourcing the drawer
  // from it too costs nothing and buys three things: the exact per-rep XP
  // (the user can adjust stars, so reps of the same practice differ), an
  // undo button that removes precisely the rep shown next to it, and a
  // header total that can no longer disagree with the hero above it.
  const dayCompletedItems = useMemo<CompletedItem[]>(
    () =>
      completionsToItems(
        dayDetail.data?.completions ?? [],
        (id) => tasksById.get(id),
        taskFromCompletionSnapshot,
      ),
    [dayDetail.data, tasksById],
  );

  const pastSkippedItems = useMemo<CompletedItem[]>(() => {
    if (isToday || !dayDetail.data) return [];
    return dayDetail.data.skipped.map((task) => ({ task }));
  }, [isToday, dayDetail.data]);

  // What the render consumes, resolved by which day is selected. `dayOpen`
  // is the cards; `dayOpenAll` adds Comer bem's practice while its meals are
  // still open, and is what says whether the day is still open: the seal,
  // the celebration, the day's box, the tab's count and the M1 net.
  const dayOpen = isToday ? lists.today : pastOpen;
  const dayOpenAll = isToday ? lists.open : pastOpenAll;

  // Prática medida: on those cards the button adds a step, and the server
  // completes the practice when the day's sum reaches the target.
  // Prática automática (Perceva Dev): the ⚡ line with the day's value.
  const autoCard = useAutoCards(selectedKey);
  const onPracticeAutoComplete = (done: CompleteTaskResult) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    emitTourEvent(M1_EVENTS.TASK_COMPLETED);
    setFloats((prev) => [
      ...prev,
      { id: Date.now(), xp: done.xp_granted, coins: done.coins_granted },
    ]);
  };
  const measure = useMeasureCards({
    dateKey: selectedKey,
    tasks: dayOpen,
    onAutoComplete: onPracticeAutoComplete,
  });
  // Comer bem (module `refeicoes`, Perceva Dev): its card on top, the meal
  // sheet, and the tapped meal reminders (this tab answers them while in
  // front and the module is on).
  // Days the Comer bem card just completed, until the day's detail shows the
  // completion: in between, the card would offer "Concluir o dia" for a day
  // that is already done.
  const [mealClosed, setMealClosed] = useState<ReadonlySet<string>>(() => new Set());
  const meal = useMealCards({
    dateKey: selectedKey,
    onAutoComplete: (done, at) => {
      setMealClosed((prev) => new Set(prev).add(`${at.taskId}|${at.dateKey}`));
      // A past day closed through its meals is a retro completion like a tap
      // on the check: the day counts as acted on, and the card hides until
      // the day's list agrees (see completeRetro).
      if (at.dateKey !== todayKey) {
        actedOnDaysRef.current.add(at.dateKey);
        // The day on screen NOW: the person may have moved to another day
        // while the completion ran.
        if (at.dateKey === selectedKeyRef.current) hideRetro(at.taskId);
      }
      onPracticeAutoComplete(done);
    },
    focusActive: isFocused && mealsModuleOn,
  });
  /** Whether a practice is completed or skipped on the day on screen; null
   *  while that day's detail is not loaded. */
  const doneOnDay = (taskId: string): boolean | null => {
    if (mealClosed.has(`${taskId}|${selectedKey}`)) return true;
    const d = dayDetail.data;
    if (!d || d.dateKey !== selectedKey) return null;
    return d.completions.some((c) => c.taskId === taskId) || d.skipped.some((x) => x.id === taskId);
  };
  // Once the day's detail has it, the server is the truth again (a later
  // undo from the drawer brings "Concluir o dia" back).
  useEffect(() => {
    const d = dayDetail.data;
    if (!d || mealClosed.size === 0) return;
    const settled = [...mealClosed].filter((k) => {
      const [taskId, dateKey] = k.split('|');
      return dateKey === d.dateKey && d.completions.some((c) => c.taskId === taskId);
    });
    if (settled.length === 0) return;
    setMealClosed((prev) => {
      const next = new Set(prev);
      settled.forEach((k) => next.delete(k));
      return next;
    });
  }, [dayDetail.data, mealClosed]);

  // ── Lembrete por prática: a tapped reminder asks for ONE practice ──────
  // The tap handler brings this tab to the front and hands over the
  // practice's id (useReminderHighlight). Here: back to today's open list,
  // scroll to the practice, and ring it for a few seconds. It never opens
  // the complete sheet — the reminder is an invitation, the tap on the
  // check stays the person's own.
  const highlightId = useReminderHighlight(isFocused, () => {
    goToToday();
    setView('today');
  });
  const highlightRef = useRef<View>(null);
  const highlightShown =
    highlightId != null && isToday && view === 'today' && dayOpen.some((x) => x.id === highlightId);
  useEffect(() => {
    if (!highlightShown) return;
    let cancelled = false;
    // After layout: the card was just wrapped by the highlight view.
    const timer = setTimeout(() => {
      const node = highlightRef.current;
      const top = contentTopRef.current;
      if (!node || !top) return;
      top.measureInWindow((_tx, topY) => {
        node.measureInWindow((_nx, nodeY, _nw, nodeH) => {
          if (cancelled || nodeH <= 0) return;
          const range = Math.max(0, contentHRef.current - viewportHRef.current);
          const next = Math.min(
            range,
            Math.max(0, nodeY - topY - viewportHRef.current / 3),
          );
          scrollRef.current?.scrollTo({ y: next, animated: true });
          scrollYRef.current = next;
        });
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [highlightShown, highlightId]);
  const daySkippedItems = isToday ? skippedTodayItems : pastSkippedItems;

  // Reset the retro optimistic-hide set when the selected day changes — a
  // pending hide from one day must not carry over and hide the same task on
  // another day.
  useEffect(() => {
    setRetroHidden(new Set());
  }, [selectedKey]);

  // Prune the retro hide once the server reflects the action — dayDetail
  // then excludes the task from openTasks on its own, and dropping it here
  // is what lets an undo (or an unskip) bring the card back.
  //
  // Prune against completions ∪ skipped, not completions alone: a skipped
  // task never enters `completions`, so a completions-only prune would
  // strand its id forever and no unskip could restore the card.
  useEffect(() => {
    const settled = new Set<string>([
      ...(dayDetail.data?.completions ?? []).map((c) => c.taskId),
      ...(dayDetail.data?.skipped ?? []).map((t) => t.id),
    ]);
    setRetroHidden((prev) => {
      if (prev.size === 0) return prev;
      const next = new Set([...prev].filter((id) => !settled.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [dayDetail.data]);

  // ── Ring math + headline ──────────────────────────────────────────────
  // The ring tracks the day's recurring contract: done = recurring items
  // that were DUE today and got acted on (completed or skipped); total =
  // done + whatever is still waiting in the Hoje list. One-shots never
  // count — they would permanently block "day cleared".
  const ringDone = useMemo(() => {
    if (!data) return 0;
    const now = new Date();

    // Mirrors the fetchHomeBuckets promotion rules: dailies and
    // unscheduled recurring are due every day; scheduled recurring are
    // due ONLY on their scheduled days (schedule = contract — no
    // last-day or missed-day catch-ups).
    const wasDueToday = (task: TaskWithSubs): boolean => {
      const rec = task.recurrence;
      if (rec.type === 'daily') return true;
      // Unscheduled recurring (no weekday / no day-of-month marked) no
      // longer promotes to Hoje (see fetchHomeBuckets), so it must not
      // count toward the day's contract either — otherwise completing one
      // from another surface inflates ringDone with no matching card and
      // misfires the day-cleared celebration. isDueOn returns false for
      // weekly/monthly with no schedule, so this stays in lockstep.
      return isDueOn(rec, now);
    };

    // Dedupe across the two lists: a task that was skipped AND later
    // completed the same day (skip on Home, quick-complete from /tasks)
    // counts once — otherwise the ring reads e.g. 3/3 where the day's
    // contract was 2.
    const completedIds = new Set(
      data.todayActivity.completed.map((c) => c.task.id),
    );
    return (
      data.todayActivity.completed.filter((c) => wasDueToday(c.task)).length +
      data.todayActivity.skipped.filter(
        (task) => !completedIds.has(task.id) && wasDueToday(task),
      ).length
    );
  }, [data]);

  // "Fechar o dia" — skip everything still waiting in the Hoje list in one
  // deliberate act (confirm first). Scoped to lists.today. The optimistic
  // bulk-skip empties the list
  // → the EXISTING day-cleared celebration fires (remaining → 0); because
  // the skipped tasks were due today, ringDone increments so the muted
  // all-skipped variant (not the gold fanfare) is what a zero-done clear
  // shows. No new celebration path.
  const handleClearDay = async () => {
    // dayOpen === lists.today when isToday, so this is unchanged on today
    // and correctly closes the SELECTED day when the user is browsing back.
    // Comer bem's practice is left alone: its meals close it.
    const ids = dayOpen.map((task) => task.id);
    if (ids.length === 0 || skipTasksBulk.isPending) return;
    const ok = await confirmAction(
      isToday
        ? t('home.clearDay.confirmTitle')
        : t('home.clearDay.confirmTitleDay', { date: hero.monthDay }),
      t(
        ids.length === 1
          ? 'home.clearDay.confirmBody.one'
          : 'home.clearDay.confirmBody.other',
        { count: ids.length },
      ),
      {
        okText: t('home.clearDay.confirmOk'),
        cancelText: t('common.cancel'),
      },
    );
    if (!ok) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    // A dated bulk skip gets no optimistic pass in the mutation (it must not
    // touch today's buckets), so hide the cards here or they all freeze for
    // the whole round-trip.
    actedOnDaysRef.current.add(selectedKey);
    if (!isToday) ids.forEach(hideRetro);
    skipTasksBulk.mutate(
      { taskIds: ids, date: isToday ? undefined : selectedKey },
      {
        onError: (err) => {
          if (!isToday) ids.forEach(unhideRetro);
          const e = err as { message?: string };
          Alert.alert(
            t('home.actionErrors.skip'),
            e.message ?? t('home.actionErrors.unknown'),
          );
        },
      },
    );
  };

  // ── Day-cleared celebration ───────────────────────────────────────────
  // Fires once per day when the remaining "Hoje" list reaches 0 through
  // user action (complete or skip). Guards:
  //   - buckets loaded (no false fire on the transient empty pre-fetch)
  //   - ringDone > 0 (an empty schedule never celebrates)
  //   - the list was seen >0 this session (a day that LOADS empty stays
  //     quiet). A latch ref instead of a strict >0→0 transition check:
  //     useCompleteTask's optimistic update (prefix-matched over the
  //     [...pending, weekStart] cache keys) empties `today` for live
  //     single-target completes while todayActivity (→ ringDone) is
  //     still stale, so the transition frame can fail the ringDone
  //     guard and only the refetch frame — where remaining is ALREADY
  //     0 — has the real numbers. Multi-target and retro completes
  //     skip the optimistic path entirely and only ever empty `today`
  //     on the refetch frame.
  //   - once-per-day AsyncStorage stamp, written BEFORE showing, so an
  //     undo + re-complete while (or after) the modal is up can't re-fire
  //   - no active tour step (tour owns the overlay layer)
  const [dayClearedStats, setDayClearedStats] =
    useState<DayClearedStats | null>(null);
  // Presença (Perceva Dev): a faixa da Chama, a caixa do dia e os marcos.
  // usePresenceStatus é null fora do Perceva Dev e pra conta sem acesso.
  const presence = usePresenceStatus();
  const presenceUid = useAuthUserId();
  const [boxSheet, setBoxSheet] = useState<{ ready: boolean } | null>(null);
  const flameMilestone = usePendingMilestone(presence, presenceUid);
  // O marco espera a lista do dia assentar: a conclusão que acende o marco
  // pode ser a mesma que fecha o dia, e a comemoração do dia vem primeiro
  // (depois dela, a caixa; o marco por último). Depois de aparecer ele fica
  // até fechar: uma leitura nova da lista não o faz piscar.
  const [milestoneShown, setMilestoneShown] = useState<number | null>(null);
  const milestoneReady =
    isFocused &&
    !activeTourStep &&
    !buckets.isFetching &&
    dayClearedStats === null &&
    boxSheet === null;
  useEffect(() => {
    if (milestoneShown == null && milestoneReady && flameMilestone.milestone != null) {
      setMilestoneShown(flameMilestone.milestone);
    }
  }, [milestoneShown, milestoneReady, flameMilestone.milestone]);
  // A caixa que fechou abrindo: o prêmio chegou depois, a folha reabre
  // quando nada mais estiver na frente.
  const [boxLate, setBoxLate] = useState(false);
  useEffect(() => {
    if (boxLate && isFocused && !activeTourStep && boxSheet === null && dayClearedStats === null && milestoneShown === null) {
      setBoxLate(false);
      setBoxSheet({ ready: true });
    }
  }, [boxLate, isFocused, activeTourStep, boxSheet, dayClearedStats, milestoneShown]);
  // Days we've SEEN open work on this session. A Set, not a single slot: the
  // window between "list empties" and "modal fires" is a whole round-trip, so
  // a slot would be overwritten by any day the user arrows to meanwhile — and
  // the day they just closed could then never fire, since on return it LOADS
  // empty and never re-latches.
  const sawOpenDaysRef = useRef<Set<string>>(new Set());
  // Days the user ACTED on from this screen (completed / skipped / bulk
  // closed). "The list went to zero" is NOT proof the user closed the day:
  // archiving a practice, or editing its recurrence off that weekday, empties
  // it just as well — and would otherwise pop a gold "Dia fechado!" with
  // done=0, skipped=0 for a day nothing happened on.
  const actedOnDaysRef = useRef<Set<string>>(new Set());
  const dayClearedFiringRef = useRef(false);

  // Declared ABOVE the effect on purpose: a dependency array is evaluated
  // eagerly during render, so referencing `hero` from one while it is
  // declared further down would throw a TDZ ReferenceError on every render.
  const hero = formatHeroDate(selectedDate);

  useEffect(() => {
    // Today reads the buckets (ring + todayActivity); any other day reads
    // dayDetail. Both must be settled before we trust the numbers.
    if (isToday) {
      if (!buckets.isSuccess || !data) return;
    } else {
      // The belt for a day-switch race: dayDetail may still hold the
      // PREVIOUS day's payload for a frame after selectedKey changes.
      if (!dayDetail.isSuccess || dayDetail.data?.dateKey !== selectedKey) return;
    }

    if (dayOpenAll.length > 0) {
      sawOpenDaysRef.current.add(selectedKey);
      return;
    }
    // Observation happens above the tour guard, the FIRE below it: the tour
    // owns the overlay layer, but Home stays mounted under the tour screens,
    // so gating observation too would freeze the latch while the tour runs
    // and silence any day cleared during it.
    if (activeTourStep) return;
    // The modal is a native window that draws over EVERYTHING. Home stays
    // mounted under /all-practices and /history, and both act on the same day
    // and invalidate historyKeys — so without this the celebration pops over
    // whichever screen the user is actually looking at.
    if (!isFocused) return;
    // Never fire for a day we only ever saw empty — that is browsing.
    if (!sawOpenDaysRef.current.has(selectedKey)) return;
    // Proof the user closed the day, rather than the day merely becoming
    // empty. Today has server truth for this (ringDone counts the day's
    // activity); a past day uses what this screen actually did.
    if (isToday ? ringDone <= 0 : !actedOnDaysRef.current.has(selectedKey)) {
      return;
    }

    // Fire only on SETTLED data. An optimistic complete/skip empties the
    // list a full network round-trip before the stats catch up. Firing on
    // that frame shows wrong counts, and an action that then FAILS would pop
    // a false celebration AND burn the once-per-day stamp.
    //
    // retroHidden is the past-day equivalent of the isFetching guard: retro
    // mutations get no optimistic cache pass, so those ids are hidden purely
    // client-side until the server agrees. Empty ⟺ screen and server match.
    // On today it is always empty, so this costs the shared path nothing.
    if (
      completeTask.isPending ||
      skipTask.isPending ||
      skipTasksBulk.isPending ||
      // The last meal of a day completes through its own mutation.
      meal.busy ||
      buckets.isFetching ||
      retroHidden.size > 0 ||
      (!isToday && dayDetail.isFetching)
    ) {
      return;
    }

    // No cleanup cancellation: the stamp is written BEFORE showing, so
    // aborting between the two (e.g. a refetch re-running the effect)
    // would burn the day without the celebration. The ref just prevents
    // two overlapping runs from double-firing the haptic.
    if (dayClearedFiringRef.current) return;
    dayClearedFiringRef.current = true;
    const dayKey = selectedKey;
    const retro = !isToday;
    (async () => {
      try {
        // Per-day slot. The old single slot held one date string, so
        // stamping a past day would burn today's stamp and vice-versa.
        const slot = `${DAY_CLEARED_KEY}:${dayKey}`;
        const stamped = await AsyncStorage.getItem(slot);
        if (stamped) return;
        // Legacy single-slot read, one release only: users who already
        // cleared TODAY under the old scheme must not see it fire again.
        if (!retro) {
          const legacy = await AsyncStorage.getItem(DAY_CLEARED_KEY);
          if (legacy === todayDateKey()) return;
        }
        // Stamp first — never twice for the same day, even if an undo
        // resurrects practices while the modal is up.
        await AsyncStorage.setItem(slot, '1');

        if (retro) {
          const d = dayDetail.data;
          setDayClearedStats({
            // dayDetail.completions is one row PER COMPLETION while
            // todayActivity.completed is one entry PER TASK — dedupe by task
            // so "{{count}} práticas feitas" means the same thing on both.
            done: new Set((d?.completions ?? []).map((c) => c.taskId)).size,
            skipped: d?.skipped.length ?? 0,
            xp: d?.totalXp ?? 0,
            dateLabel: hero.monthDay,
          });
        } else {
          const completed = data!.todayActivity.completed;
          setDayClearedStats({
            done: completed.length,
            skipped: data!.todayActivity.skipped.length,
            xp: completed.reduce((sum, c) => sum + c.totalXp, 0),
          });
        }
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => {});
      } finally {
        dayClearedFiringRef.current = false;
      }
    })();
  }, [
    isToday,
    selectedKey,
    buckets.isSuccess,
    buckets.isFetching,
    data,
    dayDetail.isSuccess,
    dayDetail.isFetching,
    dayDetail.data,
    dayOpenAll.length,
    retroHidden.size,
    ringDone,
    activeTourStep,
    completeTask.isPending,
    skipTask.isPending,
    skipTasksBulk.isPending,
    meal.busy,
    isFocused,
    hero.monthDay,
  ]);

  // ── Post-login tour: M1, the one guided step ──────────────────────────
  // "Mark this one as done" on today's first open card. Runs on today only:
  // arrowing to a past day hides it, coming back restores it.
  const m1Steps = buildM1Steps(t);

  // Safety net for a day with no open card (all done, all skipped, only
  // weekly practices…): nothing to practise on, so M1 ends — completed when
  // something was done today, skipped otherwise. Acts on SETTLED data only:
  // an optimistic complete empties the list a full round-trip before the
  // server agrees, and acting on that frame would end M1 under a user who
  // just did exactly what the step asked.
  const setTourStatus = useTourStore((s) => s.setStatus);
  const setTourStepIndex = useTourStore((s) => s.setStepIndex);
  const doneToday = (data?.todayActivity.completed.length ?? 0) > 0;
  useEffect(() => {
    if (!isM1Current || !isToday || !isFocused) return;
    if (!buckets.isSuccess || buckets.isFetching) return;
    if (completeTask.isPending || skipTask.isPending || skipTasksBulk.isPending) return;
    // Closing the day through its last meal: wait for that completion, or
    // M1 would end as skipped a moment before doneToday turns true.
    if (meal.busy) return;
    if (dayOpenAll.length > 0) return;
    void setTourStatus('M1', doneToday ? 'completed' : 'skipped');
    setTourStepIndex('M1', 0);
  }, [
    isM1Current,
    isToday,
    isFocused,
    doneToday,
    buckets.isSuccess,
    buckets.isFetching,
    completeTask.isPending,
    skipTask.isPending,
    skipTasksBulk.isPending,
    meal.busy,
    dayOpenAll.length,
    setTourStatus,
    setTourStepIndex,
  ]);

  // Bring the spotlighted card into the open band above the tooltip. Scrolls
  // only when the card is not already fully in that band. Content Y comes
  // from the window-coordinate difference against the content-top marker
  // (independent of how measureLayout treats scroll views on each
  // architecture).
  const m1CardActive = activeTourStep?.module === 'M1';
  useEffect(() => {
    if (!m1CardActive) return;
    let cancelled = false;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(() => {
      const node = firstCardRef.current;
      const top = contentTopRef.current;
      if (!node || !top) return;
      top.measureInWindow((_tx, topY) => {
        node.measureInWindow((_nx, nodeY, _nw, nodeH) => {
          if (cancelled || nodeH <= 0) return;
          const y = nodeY - topY;
          const cardH = useActiveTourStepStore.getState().cardHeight ?? 260;
          // The tooltip card floats navClearance + 8 above the screen
          // bottom, which is also the scroll viewport's bottom.
          const room = viewportHRef.current - (navClearance + tokens.space[2] + cardH);
          const margin = tokens.space[3];
          const from = scrollYRef.current;
          if (y >= from + margin && y + nodeH <= from + room - margin) return;
          const range = Math.max(0, contentHRef.current - viewportHRef.current);
          const next = Math.min(
            range,
            Math.max(0, y - Math.max(margin, (room - nodeH) / 2)),
          );
          scrollRef.current?.scrollTo({ y: next, animated: true });
          scrollYRef.current = next;
          settle = setTimeout(remeasureActiveTourTarget, 450);
        });
      });
    }, 160);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (settle) clearTimeout(settle);
    };
  }, [m1CardActive, navClearance]);

  // M1 renders only when its surface is really there: today, data loaded,
  // and a card to point at (the safety net above ends it meanwhile; this
  // keeps the tooltip from flashing).
  const m1Enabled =
    isM1Current &&
    isToday &&
    view === 'today' &&
    !isLoading &&
    !hasError &&
    dayOpen.length > 0;

  // "Todas": the practices the lists show (Comer bem's has its own card).
  const allListedCount = allActiveTasks.data
    ? allActiveTasks.data.filter((x) => x.id !== mealTaskId).length
    : null;

  // Comer bem's card: on today among the cards on top, on a past day above
  // the list (the card itself shows nothing on days it can't note).
  const mealsCard = (
    <MealsTodayCard
      enabled={!activeTourStep}
      dateKey={selectedKey}
      doneOnDay={doneOnDay}
      busy={meal.busy}
      onQuick={meal.quick}
      onOpenMeal={meal.openMeal}
      onCloseDay={meal.closeDay}
    />
  );

  // First rendered card (the first Hoje item) carries the M1 tour anchor.
  const renderTaskCard = (task: TaskWithSubs, isTourAnchor: boolean) => {
    const plainCard = (
      <TaskCard
        task={task}
        onComplete={() => handleQuickComplete(task)}
        onLongPress={() => handleLongPress(task)}
        onSkip={() => handleSwipeSkip(task)}
        onSwipeComplete={() => setSheetTask(task)}
        onEdit={() =>
          router.push({ pathname: '/task-form', params: { id: task.id } })
        }
        measure={measure.cardMeasure(task)}
        auto={autoCard(task)}
      />
    );
    // A tapped reminder rings its practice (see reminderFocus above).
    const card =
      task.id === highlightId ? (
        <View ref={highlightRef} collapsable={false} style={styles.reminderHighlight}>
          {plainCard}
        </View>
      ) : (
        plainCard
      );
    // M1's card steps spotlight the first card — wrapping only the anchor
    // keeps the gap flow identical for the rest. Tour is today-only. The
    // outer View is the scroll anchor the M1 auto-scroll measures.
    return isTourAnchor && isToday ? (
      <View key={task.id} ref={firstCardRef} collapsable={false}>
        <TourTarget id={M1_TARGETS.CARD} radius={20}>
          {card}
        </TourTarget>
      </View>
    ) : (
      <Fragment key={task.id}>{card}</Fragment>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <TodayAmbient />

      <ScrollView
        ref={scrollRef}
        onScrollEndDrag={handleScrollSettled}
        onMomentumScrollEnd={handleScrollSettled}
        onLayout={(e) => {
          viewportHRef.current = e.nativeEvent.layout.height;
        }}
        onContentSizeChange={(_w, h) => {
          contentHRef.current = h;
        }}
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomClearance }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onPullRefresh}
            tintColor={tokens.brand.violet2}
            colors={[tokens.brand.violet2]}
          />
        }
      >
        {/* Zero-height content-top marker: the M1 auto-scroll measures
            anchors against it to get their content Y. */}
        <View ref={contentTopRef} collapsable={false} />
        {/* The top of the screen flips Hoje ↔ Todas on a horizontal swipe
            (days step with the arrows) — only what sits ABOVE the first
            practice, so it never competes with a TaskCard's own swipe. */}
        <DaySwipeZone onPrev={swipePrev} onNext={swipeNext} canNext={swipeCanNext}>
          <View>
            <TodayHeader
              weekdayLabel={hero.weekday}
              monthDayLabel={hero.monthDay}
              // XP earned that day is now a standalone glowing stat inside the
              // header (no band, no ring). null until the day's detail lands so
              // it never flashes a grey "+0" before the real value (guarding on
              // isLoading missed today, where dayDetail loads separately).
              xpOfDay={dayDetail.data ? xpOfDay : null}
              isToday={isToday}
              canGoNext={!isToday}
              onPrevDay={() => stepDay(-1)}
              onNextDay={() => stepDay(1)}
              onResetToday={isToday ? undefined : goToToday}
              onDate={() => {
                Haptics.selectionAsync().catch(() => {});
                // Classic: tapping the date on a past day jumps back to today
                // (the calendar has its own floating button there).
                if (classic && !isToday) goToToday();
                else router.push('/history');
              }}
              onInfo={() => setHelpOpen(true)}
              coinsOfDay={dayDetail.data ? dayDetail.data.totalCoins : null}
              pill={
                NAV_V2_ENABLED ? (
                  <RewardsPill
                    coinsOfDay={dayDetail.data ? dayDetail.data.totalCoins : null}
                  />
                ) : undefined
              }
              mood={dayMood.data?.mood ?? null}
              onMood={() => {
                Haptics.selectionAsync().catch(() => {});
                router.push(
                  isToday
                    ? '/mood-checkin'
                    : { pathname: '/mood-checkin', params: { date: selectedKey } },
                );
              }}
            />
            {isToday && presence ? <PresenceStrip status={presence} /> : null}
          </View>
        </DaySwipeZone>

        {!classic && (
        <DaySwipeZone onPrev={swipePrev} onNext={swipeNext} canNext={swipeCanNext}>
          <View>
            <BucketTabsV2<HomeView>
              tabs={[
                { value: 'today', label: t('home.views.today'), count: dayOpenAll.length },
                { value: 'all', label: t('home.views.all'), count: allListedCount ?? 0 },
              ]}
              value={view}
              onChange={setView}
            />
          </View>
        </DaySwipeZone>
        )}

        {isLoading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={tokens.brand.violet2} />
          </View>
        ) : hasError ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={32} color={tokens.semantic.danger} />
            <Text style={styles.errorText}>{t('home.error')}</Text>
          </View>
        ) : view === 'all' ? (
          <View style={styles.allPage}>
            <AllPracticesBody key={selectedKey} selectedDate={selectedDate} />
          </View>
        ) : (
          <>
            {/* Today-only context: quests + the notification opt-in. On a
                past day the screen is purely "see + retro-log what you
                forgot", so these stay hidden. */}
            {/* Comer bem on a past day: the same card, so a day with meals
                still open can be noted from here (on today it sits among
                the cards above the list). */}
            {!isToday && (
              <DaySwipeZone onPrev={swipePrev} onNext={swipeNext} canNext={swipeCanNext}>
                <View>{mealsCard}</View>
              </DaySwipeZone>
            )}
            {isToday && (
              <>
                {/* A newer native build in the store (Play or App Store) —
                    the one update an OTA can't deliver; renders only when
                    truly outdated. */}
                <DaySwipeZone onPrev={swipePrev} onNext={swipeNext} canNext={swipeCanNext}>
                  <View>
                    <StoreUpdateCard />
                  </View>
                </DaySwipeZone>
                {/* Outside the swipe zone: the chips scroll sideways. */}
                <QuestChipsStrip />
                <DaySwipeZone onPrev={swipePrev} onNext={swipeNext} canNext={swipeCanNext}>
                  <View>
                    {/* Carta pra 2027 — the year-end campaign's invitation;
                        renders only while its window is open and the person
                        has not written (lib/letter.ts). Out of the way while
                        a tour step owns the screen. */}
                    {mealsCard}
                    <LetterHomeCard enabled={!activeTourStep && tourFinished} />
                    <AutoFillBanner enabled={!activeTourStep} />
                    <MealBackfillCard
                      enabled={!activeTourStep && isToday}
                      onAutoComplete={onPracticeAutoComplete}
                    />
                    <ScreenUseCard enabled={!activeTourStep && isToday} />
                    <NotificationOptInCard enabled={!activeTourStep} />
                    {/* Minha Semana — module-gated; renders nothing when off. */}
                    <WeekStrip />
                  </View>
                </DaySwipeZone>
              </>
            )}

            <View style={styles.taskList}>
              {dayOpenAll.length === 0 ? (
                // key={selectedKey} is load-bearing and is the ONLY allowed
                // key: it replays the entrance once per day as the user
                // arrows across cleared days, while keeping the panel mounted
                // (and still) through refetches, undo and pull-to-refresh.
                // Keying on anything data-derived would re-animate on every
                // one of those.
                <DaySeal
                  key={selectedKey}
                  completions={dayDetail.data?.completions ?? []}
                  skippedCount={daySkippedItems.length}
                  isToday={isToday}
                  // Same settled-data test the celebration uses: the mode is
                  // read from caches with no optimistic pass, so it must not
                  // be trusted while an action is still in flight.
                  settled={
                    dayDetail.isSuccess &&
                    dayDetail.data?.dateKey === selectedKey &&
                    !dayDetail.isFetching &&
                    !buckets.isFetching &&
                    !completeTask.isPending &&
                    !skipTask.isPending &&
                    !skipTasksBulk.isPending &&
                    // The last meal of a day completes through its own
                    // mutation (the celebration waits for it too).
                    !meal.busy &&
                    retroHidden.size === 0
                  }
                />
              ) : (
                // Only Comer bem open: no card here, its own card on top.
                dayOpen.map((task, idx) => renderTaskCard(task, idx === 0))
              )}

              {/* A caixa do dia: abre com o dia fechado (Perceva Dev). */}
              {isToday && dayOpenAll.length === 0 && presence && boxWaiting(presence) ? (
                <DayBoxDoor onPress={() => setBoxSheet({ ready: true })} />
              ) : null}

              {/* "Fechar o dia" — today only; bulk-skip everything still
                  waiting. Only when ≥2 remain (a single card is one swipe). */}
              {dayOpen.length >= 2 && (
                <Pressable
                  onPress={handleClearDay}
                  disabled={skipTasksBulk.isPending}
                  style={({ pressed }) => [
                    styles.clearDayBtn,
                    pressed && { opacity: 0.55 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={t('home.clearDay.a11y')}
                >
                  <Ionicons
                    name="checkmark-done-outline"
                    size={16}
                    color={tokens.brand.violet2}
                  />
                  <Text style={styles.clearDayText}>
                    {t('home.clearDay.cta')}
                  </Text>
                </Pressable>
              )}

              {pastLater.length > 0 && (
                <>
                  <LaterPracticesLabel />
                  {pastLater.map((task) => renderTaskCard(task, false))}
                </>
              )}

              {/* Classic layout: the "Todas as práticas" row under the list,
                  styled like the drawers below it (first users did not read
                  the floating button as a way in). */}
              {classic && (
                <Pressable
                  onPress={openAllPractices}
                  style={({ pressed }) => [styles.allRow, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                  accessibilityLabel={t('home.allPracticesRow.a11y')}
                >
                  <Ionicons name="albums-outline" size={16} color={tokens.brand.violet2} />
                  <Text style={styles.allRowTitle}>{t('home.allPracticesRow.title')}</Text>
                  {allListedCount != null ? (
                    <View style={styles.allRowCount}>
                      <Text style={styles.allRowCountText}>{allListedCount}</Text>
                    </View>
                  ) : null}
                  <View style={{ flex: 1 }} />
                  <Ionicons name="chevron-forward" size={16} color={tokens.text.dim} />
                </Pressable>
              )}

              {/* Completed drawer. On today it always renders — "Feitas
                  hoje · 0" growing into the day's tally is the day's arc in
                  one line. A past day shows it only when there is something
                  to show. */}
              {isToday ? (
                <CompletedBucket
                  items={dayCompletedItems}
                  title={t('home.completedBucket.today')}
                  showWhenEmpty
                  onUndo={handleUndo}
                  onExtra={handleQuickComplete}
                />
              ) : (
                <CompletedBucket
                  items={dayCompletedItems}
                  title={t('home.completedBucket.day')}
                  onUndo={handleUndo}
                  onExtra={handleQuickComplete}
                />
              )}

              {daySkippedItems.length > 0 && (
                <CompletedBucket
                  items={daySkippedItems}
                  title={
                    isToday
                      ? t('home.skippedBucket.today')
                      : t('home.skippedBucket.day')
                  }
                  variant="skipped"
                  onUnskip={handleUnskip}
                />
              )}

              {/* The Recanto's fixed idea — the lure into Aprender while that
                  tab is locked; renders nothing once the tab was opened. */}
              {isToday && <RecantoCard />}
            </View>

            {/* Journal. Today: the quick 5-face strip (the "close the day"
                ritual). Any past day: the same card the Calendar day view
                uses — the same faces (one tap logs THAT date) and the same big
                button into the check-in scoped to it — so the two surfaces
                cannot disagree about the same day.
                Deliberately OUTSIDE the `dayOpen.length === 0` branch: a past
                day with open cards must still be loggable, and DaySeal is a
                statement about what was trained, not a place for a control. */}
            {isToday ? (
              firstDay ? null : <MoodHubStrip />
            ) : (
              <View style={styles.moodDayWrap}>
                <MoodDayDetail dateKey={selectedKey} />
              </View>
            )}

            {/* Where the day's coins went — the Vault's side of the day. */}
            <DayRedemptionsCard
              date={selectedDate}
              dayLabel={`${hero.weekday} ${hero.monthDay}`}
            />
          </>
        )}
      </ScrollView>

      {/* The one floating button: "+" opens the add/organize screen (create
          your own, pick a suggested one, reorder). The calendar moved to the
          date in the header. Gold, like every primary floating button in the
          app (the classic layout's "Todas as práticas" too); the calendar
          stays a neutral utility. RAW navClearance (not the tour-bumped
          value) so it doesn't leap up under a bottom tour tooltip. */}
      <FabStack
        bottomOffset={navClearance}
        actions={classic ? [
          {
            key: 'calendar',
            icon: 'calendar-outline',
            onPress: () => router.push('/history'),
            accessibilityLabel: t('tabs.history'),
            size: 'md',
            tone: 'neutral',
          },
          {
            key: 'see-all',
            icon: 'albums-outline',
            onPress: openAllPractices,
            accessibilityLabel: t('allPractices.title'),
            size: 'lg',
            tone: 'gold',
          },
        ] : [
          {
            key: 'add',
            icon: 'add',
            onPress: () => {
              Haptics.selectionAsync().catch(() => {});
              router.push('/tasks');
            },
            accessibilityLabel: t('tasksHub.title'),
            size: 'lg',
            tone: 'gold',
            iconSize: 28,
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

      {measure.sheet}
      {meal.sheet}

      <CompleteTaskSheet
        visible={sheetTask !== null}
        task={sheetTask}
        onCancel={() => setSheetTask(null)}
        onConfirm={handleSheetConfirm}
      />

      {/* The tab's guide (docs/informativo-de-tela.md). */}
      <InfoSheet
        visible={helpOpen}
        onClose={() => setHelpOpen(false)}
        title={t('home.help.title')}
        aiPrompt={guidePrompt}
        video="practices"
      >
        <PracticesGuide />
      </InfoSheet>

      <TaskActionSheet
        visible={actionTask !== null}
        taskTitle={actionTask?.title ?? ''}
        dateLabel={isToday ? undefined : hero.monthDay}
        onCancel={() => setActionTask(null)}
        onAdjustStars={handleActionAdjust}
        onSkipToday={handleActionSkip}
        onEdit={handleActionEdit}
      />

      <DayClearedCelebration
        visible={dayClearedStats !== null}
        doneCount={dayClearedStats?.done ?? 0}
        skippedCount={dayClearedStats?.skipped ?? 0}
        xpToday={dayClearedStats?.xp ?? 0}
        dateLabel={dayClearedStats?.dateLabel}
        onClose={() => {
          // Fechou o dia de hoje: a caixa do dia vem logo em seguida.
          const todayCleared = dayClearedStats != null && dayClearedStats.dateLabel == null;
          setDayClearedStats(null);
          if (todayCleared && presence && boxWaiting(presence)) setBoxSheet({ ready: true });
        }}
      />

      <DayBoxModal
        visible={boxSheet !== null}
        status={presence}
        ready={boxSheet?.ready ?? false}
        onClose={() => setBoxSheet(null)}
        onLatePrize={() => setBoxLate(true)}
      />

      <FlameMilestoneModal
        milestone={isFocused ? milestoneShown : null}
        onClose={() => {
          flameMilestone.markSeen(milestoneShown);
          setMilestoneShown(null);
        }}
      />

      <MoodCheckinPrompt enabled={tourFinished && !activeTourStep && isFocused && !firstDay} />

      {/* Help module step 1 (mandatory, first after the starter pack): the
         Ajustes tab. Reaching the tab fires SETTINGS_NAVIGATED there; "Ir
         para lá" switches to it ourselves. No skip links (required). */}
      <TourModule
        module="settings"
        steps={buildSettingsSteps(t)}
        enabled={isSettingsCurrent}
        required
        rewindOnFocus
        onAdvanceToNextScreen={() => router.navigate('/(tabs)/profile')}
      />

      {/* Post-login tour — M1, the one step, on today's first card. Gated
         on the current-module check like every mount, plus m1Enabled. */}
      <TourModule module="M1" steps={m1Steps} enabled={m1Enabled} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // Drawn outside the card's box (negative margin = the border's width), so
  // ringing a practice does not nudge the list by two pixels.
  reminderHighlight: {
    margin: -2,
    borderWidth: 2,
    borderColor: tokens.brand.violet2,
    borderRadius: tokens.radius.md + 2,
  },
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  scroll: { flex: 1 },
  scrollContent: {},
  loadingBox: {
    paddingVertical: tokens.space[10],
    alignItems: 'center',
  },
  errorBox: {
    paddingVertical: tokens.space[8],
    alignItems: 'center',
    gap: tokens.space[3],
  },
  errorText: {
    ...tokens.type.body,
    color: tokens.text.mid,
    textAlign: 'center',
    paddingHorizontal: tokens.space[5],
  },
  // The column every block of the Hoje page lives in. Its padding IS the
  // page's edge: practice cards, "Fechar o dia", the drawers and the Recanto
  // card all span it with no margin of their own, and the blocks outside it
  // (mood, Resgates do dia) take the same space[4] — one width, one radius
  // (radius.md, the TaskCard's) from the first card to the last.
  taskList: {
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[2],
    gap: tokens.space[2],
  },
  allPage: { paddingTop: tokens.space[3] },
  // Classic layout only — same chassis as CompletedBucket's header.
  allRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
    minHeight: 48,
    marginTop: tokens.space[2],
    paddingHorizontal: tokens.space[3],
    paddingVertical: tokens.space[3],
    backgroundColor: tokens.bg.surface,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  allRowTitle: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 12,
    color: tokens.text.mid,
  },
  allRowCount: {
    backgroundColor: tokens.bg.surface2,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  allRowCountText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 10,
    color: tokens.brand.violet2,
  },
  // MoodDayDetail's own card carries no horizontal margin (it relies on its
  // History container), so this matches MoodHubStrip's outer box.
  moodDayWrap: {
    marginHorizontal: tokens.space[4],
    marginTop: tokens.space[3],
  },
  // "Fechar o dia" — a real button now (it read as dead text): the violet
  // outline of the app's secondary actions, the full taskList width like the
  // cards above and the drawers under it (it used to sit 12px further in,
  // with a rounder corner, and read as a different kind of box).
  clearDayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    marginTop: tokens.space[2],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: 'rgba(155, 130, 255, 0.45)',
    backgroundColor: 'rgba(123, 92, 255, 0.12)',
  },
  clearDayText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 13,
    color: tokens.brand.violet2,
    letterSpacing: 0.2,
  },
});
