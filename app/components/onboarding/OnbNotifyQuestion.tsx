import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { TimePickerSheet } from '@/components/TimePickerSheet';
import { useT } from '@/lib/i18n';
import { useDevOverride } from '@/lib/onboarding/devOverrides';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { onbNotif } from '@/lib/onboarding/events';
import { fmtTime } from '@/lib/onboarding/format';
import {
  armReminder,
  markHomeOptInSeen,
  rememberReminderTime,
  willShowSystemPrompt,
} from '@/lib/onboarding/notify';
import { tokens } from '@/theme';

/** The Daily Brief row of Ajustes accepts 04:00 to 13:45; the same limits here, so the time can be set back there. */
const MIN_HOUR = 4;
const MAX_HOUR = 13;

type Outcome = 'on' | 'declined' | 'refusedIos' | 'refusedAndroid';

interface Props {
  /** Suggested time, from the time of day the person gave. */
  initial: { hour: number; minute: number };
  /** The person answered (whatever the phone's own prompt then said). */
  onDone: () => void;
}

/**
 * The reminder question of the first vote, and the one line that says what
 * came of it. Asked in the app first; only a "yes" brings the phone's own
 * prompt. The answer is stored in the draft so it is never asked twice, and a
 * "yes" only after the reminder was armed (or refused): an app closed while
 * the phone's prompt is open asks again.
 */
export function OnbNotifyQuestion({ initial, onDone }: Props) {
  const { t, locale } = useT();
  const forced = useDevOverride('notify');
  const rhythm = useOnbDraft((s) => s.draft?.rhythm ?? null);
  const [time, setTime] = useState(initial);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [systemNext, setSystemNext] = useState(false);
  const alive = useRef(true);

  // The dev panel shows an outcome line without asking anything.
  const shown: Outcome | null = forced && forced !== 'ask' ? forced : outcome;
  const real = forced === null;
  const asking = shown === null;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!asking) return;
    let current = true;
    void willShowSystemPrompt().then((will) => {
      if (current) setSystemNext(will);
    });
    return () => {
      current = false;
    };
  }, [asking]);

  // Counted once per install by the funnel itself.
  useEffect(() => {
    if (asking && real) onbNotif('ask');
  }, [asking, real]);

  const clock = fmtTime(time.hour, time.minute, locale);
  const lines: string[] =
    shown === null
      ? []
      : shown === 'on'
        ? [t('onboarding.notify.on', { time: clock }), t('onboarding.notify.onOthers')]
        : [t(`onboarding.notify.${shown}`)];
  const outcomeText = lines.join(' ');

  // The outcome replaces the question under the reader's focus: say it (the web has a live region instead).
  useEffect(() => {
    if (Platform.OS !== 'web' && outcomeText) AccessibilityInfo.announceForAccessibility(outcomeText);
  }, [outcomeText]);

  const store = (answer: 'yes' | 'no', granted: boolean | null) =>
    useOnbDraft
      .getState()
      .patch((d) => ({ ...d, notify: { answer, granted, hour: time.hour, minute: time.minute } }));

  const finish = (next: Outcome) => {
    if (!alive.current) return;
    setBusy(false);
    setOutcome(next);
    onDone();
  };

  const sayYes = async () => {
    if (busy) return;
    setBusy(true);
    if (real) onbNotif('yes');
    const result = await armReminder(time.hour, time.minute);
    // Written even if the celebration was left meanwhile: the reminder is armed either way.
    await store('yes', result === 'granted');
    void markHomeOptInSeen();
    if (real) onbNotif(result);
    finish(result === 'granted' ? 'on' : Platform.OS === 'ios' ? 'refusedIos' : 'refusedAndroid');
  };

  const sayNo = async () => {
    if (busy) return;
    setBusy(true);
    if (real) onbNotif('no');
    await store('no', null);
    // Switching notifications on later in Ajustes starts from the person's time of day.
    void rememberReminderTime(time.hour, time.minute);
    finish('declined');
  };

  if (shown !== null) {
    return (
      <View style={styles.outcome} {...(Platform.OS === 'web' ? { 'aria-live': 'polite' as const } : null)}>
        {lines.map((line) => (
          <Text key={line} style={styles.outcomeText}>
            {line}
          </Text>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        {t('onboarding.notify.title')}
      </Text>
      <Text style={styles.body}>{t('onboarding.notify.bodyWithCheckpoint', { time: clock })}</Text>
      {rhythm === 'lateAfternoon' || rhythm === 'night' ? (
        <Text style={styles.body}>{t('onboarding.notify.morningOnly')}</Text>
      ) : null}
      <Text style={styles.small}>{t('onboarding.notify.off')}</Text>
      {systemNext ? <Text style={styles.small}>{t('onboarding.notify.systemNext')}</Text> : null}

      <Pressable
        onPress={() => setPickerOpen(true)}
        disabled={busy}
        accessibilityRole="button"
        style={({ pressed }) => [styles.link, pressed && styles.pressed]}
      >
        <Text style={styles.linkText}>{t('onboarding.notify.changeTime')}</Text>
      </Pressable>

      <View style={styles.buttons}>
        <Pressable
          onPress={() => void sayYes()}
          disabled={busy}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy, busy }}
          style={({ pressed }) => [styles.yes, pressed && styles.pressed]}
        >
          {busy ? <ActivityIndicator color={tokens.text.hi} /> : null}
          <Text style={styles.yesText}>{t('onboarding.notify.yes')}</Text>
        </Pressable>
        <Pressable
          onPress={() => void sayNo()}
          disabled={busy}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          style={({ pressed }) => [styles.no, pressed && styles.pressed, busy && styles.dim]}
        >
          <Text style={styles.noText}>{t('onboarding.notify.no')}</Text>
        </Pressable>
      </View>

      {/* Same sheet, texts and limits as the Daily Brief row of Ajustes: it is that reminder's time. */}
      <TimePickerSheet
        visible={pickerOpen}
        eyebrow={t('profile.sections.notifications')}
        title={t('profile.notifications.daily')}
        description={t('profile.notifications.dailyTimeHelp')}
        hour={time.hour}
        minute={time.minute}
        minHour={MIN_HOUR}
        maxHour={MAX_HOUR}
        onCancel={() => setPickerOpen(false)}
        onConfirm={(hour, minute) => {
          setTime({ hour, minute });
          setPickerOpen(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    gap: tokens.space[2],
    padding: tokens.space[4],
    borderRadius: tokens.radius.lg,
    borderWidth: 1.5,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
  },
  title: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 20,
    lineHeight: 26,
    color: tokens.text.hi,
  },
  body: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 16,
    lineHeight: 22,
    color: tokens.text.base,
  },
  small: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 14,
    lineHeight: 19,
    color: tokens.text.mid,
  },
  link: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
  },
  linkText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 15,
    lineHeight: 20,
    color: tokens.brand.violet2,
    textDecorationLine: 'underline',
  },
  buttons: {
    gap: tokens.space[2],
  },
  yes: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space[2],
    paddingVertical: tokens.space[2],
    paddingHorizontal: tokens.space[4],
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.brand.violet,
    backgroundColor: `${tokens.brand.violet}1F`,
  },
  yesText: {
    flexShrink: 1,
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 16,
    lineHeight: 20,
    color: tokens.text.hi,
    textAlign: 'center',
  },
  no: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: tokens.space[2],
    paddingHorizontal: tokens.space[4],
  },
  noText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 15,
    lineHeight: 20,
    color: tokens.text.mid,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  dim: {
    opacity: 0.55,
  },
  outcome: {
    alignSelf: 'stretch',
    gap: tokens.space[1],
  },
  outcomeText: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 16,
    lineHeight: 22,
    color: tokens.text.base,
    textAlign: 'center',
  },
});
