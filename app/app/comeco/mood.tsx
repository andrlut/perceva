import { Redirect, type ErrorBoundaryProps } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text, View } from 'react-native';

import { MoodFaceRow } from '@/components/mood/MoodFaceRow';
import { OnbErrorBoundary } from '@/components/onboarding/OnbErrorBoundary';
import { OnbFooter } from '@/components/onboarding/OnbFooter';
import { OnbScreen } from '@/components/onboarding/OnbScreen';
import { useLogMood } from '@/lib/api/mood';
import { useAuthUser } from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { useDevOverride } from '@/lib/onboarding/devOverrides';
import { useOnbDevice } from '@/lib/onboarding/device';
import { onbAnswer, onbStep } from '@/lib/onboarding/events';
import { ONB_RESOLVER_HREF, useOnbNav } from '@/lib/onboarding/nav';
import { tokens } from '@/theme';

type MoodValue = NonNullable<ComponentProps<typeof MoodFaceRow>['value']>;

/** Reply keys for the values 1 to 5 (the ids of `mood.levels`). */
const REPLY_KEYS = ['terrible', 'bad', 'ok', 'good', 'great'] as const;

/**
 * /comeco/mood: the optional mood check-in, right after the save. It is the
 * only place to log mood on the account's first day (the Today page hides its
 * mood strip that day). No way back: the previous screen is the save.
 */
export default function MoodScreen() {
  const { t } = useT();
  const nav = useOnbNav('mood');
  const { userId, ready: authReady } = useAuthUser();
  const deviceStatus = useOnbDevice((s) => s.status);
  const device = useOnbDevice((s) => s.device);
  const forced = useDevOverride('post');
  const logMood = useLogMood();

  const [value, setValue] = useState<MoodValue | null>(null);
  /** The save failed once: the line stays for the rest of the screen and the next press moves on. */
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  // The draft is gone by now: what these last screens need is on the device record.
  const post = forced ?? (device?.post && device.post.uid === userId ? device.post : null);
  const real = post !== null && forced === null;

  useEffect(() => {
    if (real) onbStep('mood');
  }, [real]);

  const reply = value !== null ? t(`onboarding.mood.reply.${REPLY_KEYS[value - 1]}`) : '';
  const saveError = failed ? t('onboarding.mood.saveError') : '';

  // Both lines appear without the screen moving: say them to screen readers.
  useEffect(() => {
    if (Platform.OS !== 'web' && reply !== '') AccessibilityInfo.announceForAccessibility(reply);
  }, [reply]);
  useEffect(() => {
    if (Platform.OS !== 'web' && saveError !== '') AccessibilityInfo.announceForAccessibility(saveError);
  }, [saveError]);

  const moveOn = async () => {
    if (real && post) await useOnbDevice.getState().setPost({ ...post, screen: 'closing' });
    nav.next();
    setBusy(false);
  };

  const onContinue = async () => {
    if (value === null || busy) return;
    setBusy(true);
    if (!failed) {
      let saved = false;
      // Without a session (the dev panel's forced record) there is no account to save to.
      if (userId !== null) {
        try {
          await logMood.mutateAsync({ mood: value });
          saved = true;
        } catch {
          saved = false;
        }
      }
      if (!saved) {
        setFailed(true);
        setBusy(false);
        return;
      }
    }
    if (real) onbAnswer('mood', 'answered');
    await moveOn();
  };

  const onSkip = async () => {
    if (busy) return;
    setBusy(true);
    if (real) onbAnswer('mood', 'skipped');
    await moveOn();
  };

  if (!forced && (!authReady || deviceStatus !== 'ready')) return <View style={styles.blank} />;
  if (!post) return <Redirect href={ONB_RESOLVER_HREF} />;

  return (
    <OnbScreen
      screen="mood"
      title={t('onboarding.mood.title')}
      lead={t('onboarding.mood.lead')}
      onBack={null}
      footer={
        <OnbFooter
          primary={{
            label: t('onboarding.shared.continue'),
            onPress: () => void onContinue(),
            disabled: value === null,
            busy,
          }}
          link={{ label: t('onboarding.shared.skip'), onPress: () => void onSkip() }}
        />
      }
    >
      <View
        style={styles.group}
        accessibilityRole="radiogroup"
        accessibilityLabel={t('onboarding.a11y.moodGroup')}
      >
        {/* Two lines: "Mais ou menos" is wider than a fifth of the row on most phones and would be cut. */}
        <MoodFaceRow value={value} onSelect={setValue} size="lg" labelLines={2} />
      </View>
      {/* Always mounted, so the reply is announced as a change on web. */}
      <Text style={styles.reply} {...(Platform.OS === 'web' ? { 'aria-live': 'polite' as const } : null)}>
        {reply}
      </Text>
      {failed ? (
        <View style={styles.notice} accessibilityRole="alert">
          <Text style={styles.noticeText}>{saveError}</Text>
        </View>
      ) : null}
    </OnbScreen>
  );
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <OnbErrorBoundary screen="mood" {...props} />;
}

const REPLY_LINE = 22;

const styles = StyleSheet.create({
  blank: {
    flex: 1,
    backgroundColor: tokens.bg.base,
  },
  group: {
    alignSelf: 'stretch',
  },
  reply: {
    alignSelf: 'stretch',
    // Room for the longest reply at the default text size, so the faces do not jump.
    minHeight: REPLY_LINE * 3,
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 16,
    lineHeight: REPLY_LINE,
    color: tokens.text.base,
    textAlign: 'center',
  },
  notice: {
    alignSelf: 'stretch',
    padding: tokens.space[4],
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.semantic.warn,
    backgroundColor: tokens.bg.glass,
  },
  noticeText: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 14,
    lineHeight: 20,
    color: tokens.text.hi,
  },
});
