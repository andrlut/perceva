import { Redirect, useFocusEffect, type ErrorBoundaryProps } from 'expo-router';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { OnbErrorBoundary } from '@/components/onboarding/OnbErrorBoundary';
import { OnbFooter } from '@/components/onboarding/OnbFooter';
import { OnbNotifyQuestion } from '@/components/onboarding/OnbNotifyQuestion';
import { OnbScreen } from '@/components/onboarding/OnbScreen';
import { OnbVoteRow } from '@/components/onboarding/OnbVoteRow';
import { useT } from '@/lib/i18n';
import { practiceById, type OnbPractice } from '@/lib/onboarding/core/catalog';
import { localDateKey } from '@/lib/onboarding/core/dates';
import { rhythmToReminder } from '@/lib/onboarding/core/payload';
import { canMarkToday, smallestMarkable } from '@/lib/onboarding/core/suggest';
import { useDevOverride } from '@/lib/onboarding/devOverrides';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { onbAnswer, onbStep } from '@/lib/onboarding/events';
import { areaLabel } from '@/lib/onboarding/format';
import { ARRIVAL_GUARD_MS, ONB_RESOLVER_HREF, onbHaptic, useOnbNav } from '@/lib/onboarding/nav';
import { canAskNotifications } from '@/lib/onboarding/notify';
import { useSettingsStore } from '@/lib/settings';
import { tokens } from '@/theme';

const FADE_MS = 250;

/** Asked once, on a phone, and only while the reminder switch is still off. */
function shouldAskNotifications(): boolean {
  return canAskNotifications() && (useOnbDraft.getState().draft?.notify?.answer ?? null) === null;
}

/**
 * /comeco/vote — the first vote. The practices picked on the result screen,
 * each with an empty box; marking one is the first vote, kept on the phone
 * until an account exists (no practice is completed anywhere yet, and what it
 * pays is only previewed). Three states on one route: the list, the
 * celebration after a mark (left only by "undo"), and "none today".
 */
export default function VoteScreen() {
  const { t } = useT();
  const reduceMotion = useReducedMotion();
  const ticked = useOnbDraft((s) => s.draft?.plan?.ticked ?? null);
  const vote = useOnbDraft((s) => s.draft?.vote ?? null);
  const motive = useOnbDraft((s) => s.draft?.motive ?? null);
  const rhythm = useOnbDraft((s) => s.draft?.rhythm ?? null);
  const notifyAnswer = useOnbDraft((s) => s.draft?.notify?.answer ?? null);
  const settingsReady = useSettingsStore((s) => s.status !== 'unknown');
  const forcedDay = useDevOverride('today');
  const forcedNotify = useDevOverride('notify');
  const [, redraw] = useReducer((n: number) => n + 1, 0);

  const practices = useMemo(
    () => (ticked ?? []).map(practiceById).filter((p): p is OnbPractice => p !== null),
    [ticked],
  );
  const hasList = practices.length > 0;
  const voted = vote?.outcome === 'done' ? (practices.find((p) => p.id === vote.templateId) ?? null) : null;
  const phase: 'list' | 'done' | 'none' = voted ? 'done' : vote?.outcome === 'none' ? 'none' : 'list';
  const celebrating = phase === 'done';

  // The weekday as the screen is drawn; the dev panel can force the day.
  const forcedWeekday = forcedDay ? new Date(`${forcedDay}T12:00:00`).getDay() : null;
  const weekday = forcedWeekday ?? new Date().getDay();
  const smallest = smallestMarkable(
    practices.map((p) => p.id),
    weekday,
  );

  // Decided when the celebration opens and kept while it stays, so the outcome
  // line remains after the answer is stored (a granted "yes" also turns the
  // switch on, which alone would hide the question).
  const [ask, setAsk] = useState(() => celebrating && settingsReady && shouldAskNotifications());
  const [answered, setAnswered] = useState(false);
  const askDecided = useRef(settingsReady);
  useEffect(() => {
    // Opened straight into the celebration before the stored settings were read.
    if (askDecided.current || !settingsReady) return;
    askDecided.current = true;
    if (celebrating && shouldAskNotifications()) setAsk(true);
  }, [settingsReady, celebrating]);

  // The rows sit where the previous screen's button may have been: a press
  // this soon after arriving is the tail of a double tap, not a vote.
  const focusedAt = useRef(0);
  useFocusEffect(
    useCallback(() => {
      focusedAt.current = Date.now();
    }, []),
  );

  const backToList = useCallback(() => {
    // Arriving at the list again: the second tap of a double tap must not land on it.
    focusedAt.current = Date.now();
    setAsk(false);
    setAnswered(false);
    // A reminder answer already given stays in the draft and is not asked again.
    void useOnbDraft.getState().patch((d) => ({ ...d, vote: null }));
  }, []);

  const onBack = useCallback(() => {
    // The celebration is the result of an action: only "undo" leaves it.
    if (phase === 'done') return true;
    if (phase === 'none') {
      backToList();
      return true;
    }
    return false;
  }, [phase, backToList]);
  const nav = useOnbNav('vote', { onBack });

  useEffect(() => {
    if (hasList) onbStep('vote');
  }, [hasList]);

  const fade = useSharedValue(celebrating ? 1 : 0);
  useEffect(() => {
    if (!celebrating) {
      fade.value = 0;
      return;
    }
    fade.value = reduceMotion ? 1 : withTiming(1, { duration: FADE_MS });
  }, [celebrating, reduceMotion, fade]);
  const fadeIn = useAnimatedStyle(() => ({ opacity: fade.value }));
  // With reduced motion the block is simply there.
  const fadeStyle = reduceMotion ? null : fadeIn;

  const mark = (practice: OnbPractice) => {
    if (Date.now() - focusedAt.current < ARRIVAL_GUARD_MS) return;
    const now = new Date();
    // Midnight may have passed since the list was drawn.
    if (!canMarkToday(practice, forcedWeekday ?? now.getDay())) {
      redraw();
      return;
    }
    onbHaptic();
    setAsk(shouldAskNotifications());
    setAnswered(false);
    // Only one practice is the first vote, and its moment is written once.
    void useOnbDraft.getState().patch((d) =>
      d.vote?.outcome === 'done' && practiceById(d.vote.templateId) !== null
        ? d
        : {
            ...d,
            vote: {
              outcome: 'done',
              templateId: practice.id,
              completedAt: now.toISOString(),
              localDate: localDateKey(now),
            },
          },
    );
    onbAnswer('vote', 'answered');
  };

  const noneToday = () => {
    if (Date.now() - focusedAt.current < ARRIVAL_GUARD_MS) return;
    // A mark made in the same instant wins.
    void useOnbDraft.getState().patch((d) =>
      d.vote?.outcome === 'done' && practiceById(d.vote.templateId) !== null
        ? d
        : { ...d, vote: { outcome: 'none' } },
    );
    onbAnswer('vote', 'skipped');
  };

  // Deep URL on web, or a stale resume: the resolver knows where this person belongs.
  if (!hasList) return <Redirect href={ONB_RESOLVER_HREF} />;

  if (phase === 'none') {
    return (
      <OnbScreen
        screen="vote"
        title={t('onboarding.vote.skipped.title')}
        onBack={nav.back}
        footer={
          <OnbFooter
            primary={{ label: t('onboarding.shared.continue'), onPress: nav.next }}
            link={{ label: t('onboarding.shared.back'), onPress: backToList }}
          />
        }
      >
        <View style={styles.texts}>
          <Text style={styles.body}>{t('onboarding.vote.skipped.where')}</Text>
          {practices.some((p) => p.everyDay) ? (
            <Text style={styles.body}>{t('onboarding.vote.skipped.daily')}</Text>
          ) : null}
          {practices.some((p) => p.whereKey === 'weekdays') ? (
            <Text style={styles.body}>{t('onboarding.vote.skipped.weekdays')}</Text>
          ) : null}
          {practices.some((p) => p.whereKey === 'all') ? (
            <Text style={styles.body}>{t('onboarding.vote.skipped.all')}</Text>
          ) : null}
        </View>
      </OnbScreen>
    );
  }

  // The dev panel's switch draws the question (or an outcome line) even on web.
  const showQuestion = celebrating && (ask || forcedNotify !== null);
  const canContinue =
    !showQuestion ||
    answered ||
    notifyAnswer !== null ||
    (forcedNotify !== null && forcedNotify !== 'ask');

  // List and celebration share one tree, so the marked row stays mounted and
  // its box fills under the finger.
  return (
    <OnbScreen
      screen="vote"
      title={
        voted
          ? t('onboarding.vote.done.title')
          : t(practices.length === 1 ? 'onboarding.vote.titleOne' : 'onboarding.vote.title')
      }
      lead={voted ? undefined : t('onboarding.vote.lead')}
      onBack={voted ? null : nav.back}
      footer={
        voted ? (
          <OnbFooter
            primary={{
              label: t('onboarding.shared.continue'),
              onPress: nav.next,
              disabled: !canContinue,
            }}
          />
        ) : null
      }
    >
      {voted ? (
        <Animated.View style={[styles.texts, fadeStyle]}>
          <Text style={styles.body}>{t('onboarding.vote.done.pay', { xp: voted.xp })}</Text>
          {motive ? (
            <Text style={styles.body}>
              {t(`onboarding.vote.done.line.${motive}`, { area: areaLabel(t, voted.area) })}
            </Text>
          ) : null}
        </Animated.View>
      ) : null}

      <View style={styles.rows}>
        {practices.map((p) => (
          <OnbVoteRow
            key={p.id}
            practice={p}
            state={p.id === voted?.id ? 'done' : canMarkToday(p, weekday) ? 'open' : 'notToday'}
            smallest={!voted && p.id === smallest}
            inert={celebrating}
            onPress={() => mark(p)}
          />
        ))}
      </View>

      {voted ? (
        <Animated.View style={[styles.after, fadeStyle]}>
          <TextButton label={t('onboarding.vote.done.undo')} onPress={backToList} />
          {showQuestion ? (
            <OnbNotifyQuestion initial={rhythmToReminder(rhythm)} onDone={() => setAnswered(true)} />
          ) : null}
        </Animated.View>
      ) : (
        <TextButton label={t('onboarding.vote.none')} onPress={noneToday} />
      )}
    </OnbScreen>
  );
}

/** A way out with no chrome; the label wraps instead of clipping with large text. */
function TextButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.textBtn, pressed && styles.pressed]}
    >
      <Text style={styles.textBtnText}>{label}</Text>
    </Pressable>
  );
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <OnbErrorBoundary screen="vote" {...props} />;
}

const styles = StyleSheet.create({
  texts: {
    alignSelf: 'stretch',
    gap: tokens.space[2],
  },
  body: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 16,
    lineHeight: 22,
    color: tokens.text.base,
    textAlign: 'center',
  },
  rows: {
    alignSelf: 'stretch',
    gap: tokens.space[2],
  },
  after: {
    alignSelf: 'stretch',
    gap: tokens.space[3],
  },
  textBtn: {
    alignSelf: 'center',
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: tokens.space[2],
    paddingHorizontal: tokens.space[4],
  },
  textBtnText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 15,
    lineHeight: 20,
    color: tokens.text.mid,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
});
