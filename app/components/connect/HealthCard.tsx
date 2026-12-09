import { useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import {
  CONNECT_PLATFORM,
  connectKeys,
  useDisconnectSource,
  useHealthDay,
  useHealthSource,
  useSleepNights,
} from '@/lib/connect/hooks';
import { healthProvider } from '@/lib/connect/health';
import { useT } from '@/lib/i18n';
import { confirmAction } from '@/lib/util/confirm';
import { tokens } from '@/theme';

import {
  BigStat,
  ConnectBlock,
  ConnectButton,
  ConnectCard,
  ConnectLine,
  ConnectLink,
  ConnectNote,
  WeekBars,
} from './ConnectParts';
import { formatCount, formatMinutes, weekdayInitial } from './format';
import { ExerciseList, SleepNight } from './HealthParts';

/**
 * The health card of /conectividades — sleep, exercise and steps from
 * Health Connect (Android) or Apple Saúde (iOS). Every state of the source
 * is one branch of `body()`, top to bottom: not in this build, needs the
 * Health Connect app, unsupported, paused, not connected, connected without
 * the OS permission, and connected.
 *
 * iPhone honesty: HealthKit never says whether reading was denied — a
 * denied read just looks empty. So nothing here is ever drawn as "0" on iOS;
 * an empty block says "Nada registrado ainda" and the card ends with where
 * to check the permissions.
 */
export function HealthCard({ on, today }: { on: boolean; today: string }) {
  const { t, locale } = useT();
  const router = useRouter();
  const qc = useQueryClient();
  const src = useHealthSource(on);
  const day = useHealthDay(today, src.canRead);
  const nights = useSleepNights(today, src.canRead);
  const { disconnect, retryRevoke } = useDisconnectSource();
  const [busy, setBusy] = useState<'grant' | 'install' | 'off' | null>(null);

  const ios = CONNECT_PLATFORM === 'ios';
  const P = 'conectividades.health';
  const initials = t('conectividades.weekInitials');

  const refresh = () => qc.invalidateQueries({ queryKey: connectKeys.health() });

  const install = async () => {
    setBusy('install');
    try {
      await healthProvider.openInstall();
    } catch {
      // the store did not open; the button stays for another try
    } finally {
      setBusy(null);
    }
  };

  const grant = async () => {
    setBusy('grant');
    try {
      await healthProvider.requestAccess();
    } catch {
      // the sheet did not open; the state below still tells what is missing
    } finally {
      setBusy(null);
      void refresh();
    }
  };

  const openSource = () => {
    healthProvider.openSettings().catch(() => {});
  };

  const confirmDisconnect = async () => {
    const ok = await confirmAction(t(`${P}.offTitle`), t('conectividades.offBody'), {
      okText: t('conectividades.disconnect'),
      cancelText: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    setBusy('off');
    let { revoked } = await disconnect('health');
    setBusy(null);
    // Reading already stopped; only the receipt is behind. Offer to record
    // the revocation again until it lands or the person lets it be.
    while (!revoked) {
      const again = await confirmAction(
        t('conectividades.revokeFailTitle'),
        t('conectividades.revokeFailBody'),
        { okText: t('conectividades.retry'), cancelText: t('conectividades.notNow') },
      );
      // Letting it be still leads to the OS step below.
      if (!again) break;
      revoked = await retryRevoke('health');
    }
    // iOS has no API to give the permission back: say where it lives.
    if (ios) {
      const open = await confirmAction(t(`${P}.offIosTitle`), t(`${P}.offIosBody`), {
        okText: t(`${P}.openSourceIos`),
        cancelText: t('conectividades.notNow'),
      });
      if (open) openSource();
    }
  };

  const loading = <ActivityIndicator color={tokens.text.mid} style={styles.loading} />;
  const nothing = <ConnectNote title={t('conectividades.nothing')} />;

  const body = (): ReactNode => {
    if (!src.availability) {
      return src.availabilityFailed ? <ConnectNote text={t('conectividades.readFailed')} /> : loading;
    }
    switch (src.availability) {
      case 'disabled':
        return <ConnectNote text={t(`${P}.disabled`)} />;
      case 'notInBuild':
        return <ConnectNote title={t('conectividades.notInBuild')} text={t(`${P}.pitch`)} />;
      case 'unsupported':
        return <ConnectNote text={t(ios ? `${P}.unsupportedIos` : `${P}.unsupportedAndroid`)} />;
      case 'needsInstall':
        return (
          <>
            <ConnectLine>{t(`${P}.needsInstall`)}</ConnectLine>
            <ConnectButton
              label={t(`${P}.install`)}
              icon="download-outline"
              busy={busy === 'install'}
              onPress={install}
            />
          </>
        );
      case 'ready':
        break;
    }
    if (!src.loaded) return loading;
    if (!src.connected && src.consentFailed && src.switchedOn) {
      return <ConnectNote text={t('conectividades.readFailed')} />;
    }
    if (!src.connected) {
      return (
        <>
          <ConnectLine>{t(`${P}.pitch`)}</ConnectLine>
          <ConnectButton
            kind="primary"
            label={t('conectividades.connect')}
            onPress={() => router.push('/conectividades-conectar?fonte=saude' as Href)}
          />
        </>
      );
    }
    if (src.accessFailed) return <ConnectNote text={t('conectividades.readFailed')} />;
    if (src.access === undefined) return loading;
    if (src.access === false) {
      return (
        <>
          <ConnectNote
            title={t(`${P}.noAccess`)}
            text={t(ios ? `${P}.noAccessHintIos` : `${P}.noAccessHint`)}
          />
          <ConnectButton
            label={t(`${P}.grant`)}
            icon="key-outline"
            busy={busy === 'grant'}
            onPress={grant}
          />
          {/* After two refusals Health Connect stops showing the sheet: only
              its own settings can grant from then on. */}
          {ios ? null : (
            <ConnectButton
              label={t(`${P}.openSourceAndroid`)}
              icon="open-outline"
              onPress={openSource}
            />
          )}
        </>
      );
    }

    if (day.isError) return <ConnectNote text={t('conectividades.readFailed')} />;
    if (!day.data) return loading;

    const { sleep, exercises } = day.data;
    // iOS: a zero is indistinguishable from a denied read — never draw it.
    const steps = day.data.steps != null && !(ios && day.data.steps === 0) ? day.data.steps : null;
    const nightsWithSleep = (nights.data ?? []).some((n) => n.asleepMinutes != null);
    const somethingMissing = !sleep || exercises.length === 0 || steps == null;

    return (
      <>
        <ConnectBlock label={t(`${P}.sleepTitle`)}>
          {sleep ? <SleepNight sleep={sleep} /> : nothing}
        </ConnectBlock>

        {nights.data && nightsWithSleep ? (
          <ConnectBlock label={t(`${P}.sleepWeek`)}>
            <WeekBars
              tone="health"
              today={today}
              initialOf={(d) => weekdayInitial(d, initials)}
              days={nights.data.map((n) => ({ date: n.date, value: n.asleepMinutes }))}
              a11yLabel={nights.data
                .map((n) =>
                  `${weekdayInitial(n.date, initials)} ${
                    n.asleepMinutes != null ? formatMinutes(n.asleepMinutes, locale) : '—'
                  }`,
                )
                .join(', ')}
            />
          </ConnectBlock>
        ) : null}

        <ConnectBlock label={t(`${P}.exerciseTitle`)}>
          {exercises.length > 0 ? <ExerciseList exercises={exercises} /> : nothing}
        </ConnectBlock>

        <ConnectBlock label={t(`${P}.stepsTitle`)}>
          {steps != null ? (
            <BigStat value={formatCount(steps, locale)} unit={t(`${P}.stepsUnit`, { count: steps })} />
          ) : (
            nothing
          )}
        </ConnectBlock>

        {somethingMissing ? (
          <View style={styles.hint}>
            <ConnectLine dim>{t(ios ? `${P}.hintIos` : `${P}.hintAndroid`)}</ConnectLine>
            <ConnectButton
              label={t(ios ? `${P}.openSourceIos` : `${P}.openSourceAndroid`)}
              icon="open-outline"
              onPress={openSource}
            />
          </View>
        ) : null}
      </>
    );
  };

  return (
    <ConnectCard
      icon="heart-outline"
      tone="health"
      title={t(`${P}.title`)}
      source={t(ios ? `${P}.sourceIos` : `${P}.sourceAndroid`)}
      footer={
        src.canDisconnect ? (
          <ConnectLink
            label={t('conectividades.disconnect')}
            tone="danger"
            disabled={busy === 'off'}
            onPress={confirmDisconnect}
          />
        ) : undefined
      }
    >
      {body()}
    </ConnectCard>
  );
}

const styles = StyleSheet.create({
  loading: { alignSelf: 'flex-start', paddingVertical: tokens.space[2] },
  hint: { gap: tokens.space[2] },
});
