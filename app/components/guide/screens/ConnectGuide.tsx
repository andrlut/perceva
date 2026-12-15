import { Ionicons } from '@expo/vector-icons';
import { useMemo, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import {
  BigStat,
  ConnectButton,
  ConnectCard,
  ConnectLine,
  ConnectLink,
  PrivacyFooter,
  WeekBars,
} from '@/components/connect/ConnectParts';
import { formatCount, weekdayInitial } from '@/components/connect/format';
import { ExerciseList, SleepNight } from '@/components/connect/HealthParts';
import { AppUsageList, ScreenTotal } from '@/components/connect/ScreenTimeParts';
import { GuideFit } from '@/components/guide/GuideFit';
import { GuideLabel, GuideStep } from '@/components/guide/GuideStep';
import { autoFillLiberado } from '@/lib/autofill/flags';
import { addDays } from '@/lib/connect/dates';
import { CONNECT_PLATFORM, useScreenTimeSource, useTodayKey } from '@/lib/connect/hooks';
import { screenTimeShownHere } from '@/lib/connect/screenTimeIOS';
import type { HealthExercise, HealthSleep } from '@/lib/connect/types';
import { buildGuidePrompt, guideItems } from '@/lib/guide';
import { useT } from '@/lib/i18n';
import { useModuleEnabled } from '@/lib/modules';
import { tokens } from '@/theme';

/**
 * The (i) of Conectividades (/conectividades) — docs/informativo-de-tela.md.
 * No gesture on the screen, so no playground: one step per option, top to
 * bottom, each replica drawn with the screen's own pieces
 * (components/connect/*Parts) on SAMPLE data — never the person's numbers.
 * One ordered key list feeds the sheet and the AI prompt alike.
 *
 * Platform gate: on the iPhone the screen-time numbers live in Apple's own
 * view, so the 7-day strip is Android-only. An iPhone binary without the
 * Screen Time module shows no screen-time card (screenTimeShownHere), so
 * every screen-time step, "connect" included, leaves the sheet AND the
 * prompt, and the prompt's purpose names health only. A binary with the
 * module that is not ready here keeps "connect" alone (its card says it
 * comes in a later version).
 */

const PREFIX = 'conectividades.help';

export const CONNECT_GUIDE_ITEMS = [
  'connectHealth',
  'sleep',
  'exercise',
  'steps',
  'connectScreen',
  'total',
  'apps',
  'chooseApps',
  'week',
  'autofill',
  'disconnect',
  'privacy',
] as const;

type Key = (typeof CONNECT_GUIDE_ITEMS)[number];

const IOS_SCREEN_TIME_STEPS: readonly Key[] = ['total', 'apps', 'chooseApps', 'week'];

/** The options this person has on screen (see the platform note above). */
function useConnectGuideKeys(): readonly Key[] {
  const on = useModuleEnabled('conectividades');
  const screen = useScreenTimeSource(on);
  const iosReady = screen.availability === 'ready';
  return useMemo(() => {
    // Prática automática exists only in the Perceva Dev (lib/autofill/flags).
    const all = autoFillLiberado()
      ? CONNECT_GUIDE_ITEMS
      : CONNECT_GUIDE_ITEMS.filter((k) => k !== 'autofill');
    if (CONNECT_PLATFORM !== 'ios') return all;
    if (!screenTimeShownHere()) {
      return all.filter(
        (k) => k !== 'connectScreen' && !IOS_SCREEN_TIME_STEPS.includes(k),
      );
    }
    return all.filter((k) =>
      iosReady ? k !== 'week' : !IOS_SCREEN_TIME_STEPS.includes(k),
    );
  }, [iosReady]);
}

/** The AI door's prompt — every option on screen, with its mechanics. */
export function useConnectGuidePrompt(): string {
  const { t } = useT();
  const keys = useConnectGuideKeys();
  return useMemo(
    () =>
      buildGuidePrompt(t, {
        screen: t(`${PREFIX}.screenName`),
        // health only where this phone shows no screen time
        purpose: t(screenTimeShownHere() ? `${PREFIX}.purpose` : `${PREFIX}.purposeIos`),
        examples: t(`${PREFIX}.examples`),
        items: guideItems(t, PREFIX, keys),
      }),
    [t, keys],
  );
}

/** A night from 23:40 to 07:05, local time, on a fixed sample date. */
function sampleSleep(): HealthSleep {
  return {
    start: new Date(2026, 0, 1, 23, 40).toISOString(),
    end: new Date(2026, 0, 2, 7, 5).toISOString(),
    asleepMinutes: 412,
    stages: { deep: 78, light: 236, rem: 98, awake: 33 },
  };
}

function sampleExercises(): HealthExercise[] {
  return [
    { start: '2026-01-02T07:30:00Z', end: '2026-01-02T08:05:00Z', minutes: 35, kind: 'walking' },
    { start: '2026-01-02T18:00:00Z', end: '2026-01-02T18:40:00Z', minutes: 40, kind: 'strength' },
  ];
}

const SAMPLE_NIGHTS = [395, 430, null, 380, 452, 401, 412];
const SAMPLE_SCREEN = [215, 188, 240, 205, 176, 228, 192];

export function ConnectGuide() {
  const { t, locale } = useT();
  const keys = useConnectGuideKeys();
  const naturalWidth = useWindowDimensions().width - tokens.space[4] * 2;
  const ios = CONNECT_PLATFORM === 'ios';
  const today = useTodayKey();
  const initials = t('conectividades.weekInitials');
  const k = (key: Key, leaf: 'title' | 'body') => t(`${PREFIX}.items.${key}.${leaf}`);

  const week = (values: (number | null)[], tone: 'health' | 'screen') => (
    <WeekBars
      tone={tone}
      today={today}
      initialOf={(d) => weekdayInitial(d, initials)}
      days={values.map((value, i) => ({ date: addDays(today, i - (values.length - 1)), value }))}
      a11yLabel=""
    />
  );

  const notConnected = (tone: 'health' | 'screen') => (
    <GuideFit naturalWidth={naturalWidth}>
      <ConnectCard
        icon={tone === 'health' ? 'heart-outline' : 'phone-portrait-outline'}
        tone={tone}
        title={t(tone === 'health' ? 'conectividades.health.title' : 'conectividades.screen.title')}
        source={t(
          tone === 'health'
            ? ios
              ? 'conectividades.health.sourceIos'
              : 'conectividades.health.sourceAndroid'
            : ios
              ? 'conectividades.screen.sourceIos'
              : 'conectividades.screen.sourceAndroid',
        )}
      >
        <ConnectLine>
          {t(tone === 'health' ? 'conectividades.health.pitch' : 'conectividades.screen.pitch')}
        </ConnectLine>
        <ConnectButton kind="primary" label={t('conectividades.connect')} />
      </ConnectCard>
    </GuideFit>
  );

  const steps: Record<Key, { icon: keyof typeof Ionicons.glyphMap; replica?: ReactNode }> = {
    connectHealth: { icon: 'heart-outline', replica: notConnected('health') },
    sleep: {
      icon: 'moon-outline',
      replica: (
        <View style={styles.col}>
          <SleepNight sleep={sampleSleep()} />
          {week(SAMPLE_NIGHTS, 'health')}
        </View>
      ),
    },
    exercise: { icon: 'barbell-outline', replica: <ExerciseList exercises={sampleExercises()} /> },
    steps: {
      icon: 'footsteps-outline',
      replica: (
        <BigStat
          value={formatCount(8240, locale)}
          unit={t('conectividades.health.stepsUnit', { count: 8240 })}
        />
      ),
    },
    connectScreen: { icon: 'phone-portrait-outline', replica: notConnected('screen') },
    total: { icon: 'hourglass-outline', replica: <ScreenTotal minutes={192} previousAverage={232} /> },
    apps: {
      icon: 'apps-outline',
      replica: (
        <AppUsageList
          rows={[
            { packageName: 'a', label: t(`${PREFIX}.sampleApp1`), minutes: 74 },
            { packageName: 'b', label: t(`${PREFIX}.sampleApp2`), minutes: 41 },
            { packageName: 'c', label: t(`${PREFIX}.sampleApp3`), minutes: 12 },
          ]}
        />
      ),
    },
    chooseApps: {
      icon: 'checkmark-circle-outline',
      replica: <ConnectButton label={t('conectividades.screen.chooseApps')} icon="apps-outline" />,
    },
    week: { icon: 'bar-chart-outline', replica: week(SAMPLE_SCREEN, 'screen') },
    autofill: { icon: 'flash-outline' },
    disconnect: {
      icon: 'power-outline',
      replica: <ConnectLink label={t('conectividades.disconnect')} tone="danger" />,
    },
    privacy: {
      icon: 'lock-closed-outline',
      replica: (
        <PrivacyFooter
          text={t('conectividades.footer')}
          policyLabel={t('conectividades.privacy')}
        />
      ),
    },
  };

  return (
    <View style={styles.wrap}>
      <GuideLabel>{t(`${PREFIX}.screenLabel`)}</GuideLabel>
      {keys.map((key) => (
        <GuideStep key={key} icon={steps[key].icon} title={k(key, 'title')} body={k(key, 'body')}>
          {steps[key].replica}
        </GuideStep>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: tokens.space[4] },
  col: { gap: tokens.space[3] },
});
