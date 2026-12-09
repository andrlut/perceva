import { useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { ScreenTimeReportView } from '@/components/connect/ScreenTimeReportView';
import {
  CONNECT_PLATFORM,
  connectKeys,
  useDisconnectSource,
  useIOSPickedCount,
  useLaunchableApps,
  useScreenTimeDay,
  useScreenTimeSource,
  useScreenTimeTotals,
} from '@/lib/connect/hooks';
import { screenTimeAndroid } from '@/lib/connect/screenTimeAndroid';
import { screenTimeIOS, screenTimeShownHere } from '@/lib/connect/screenTimeIOS';
import { useConnectPrefs } from '@/lib/connect/store';
import { useT } from '@/lib/i18n';
import { confirmAction } from '@/lib/util/confirm';
import { tokens } from '@/theme';

import {
  ConnectBlock,
  ConnectButton,
  ConnectCard,
  ConnectLine,
  ConnectLink,
  ConnectNote,
  WeekBars,
} from './ConnectParts';
import { formatMinutes, weekdayInitial } from './format';
import { AppUsageList, ScreenTotal, type AppUsageRowData } from './ScreenTimeParts';

/** Height of Apple's report view: the day's total and the picked apps fit. */
const IOS_REPORT_HEIGHT = 380;

/**
 * The screen-time card of /conectividades.
 *
 * Android: today's total (vs. the mean of the 7 days before), the picked
 * apps and the last 7 days, all read by the local UsageStats module. The
 * special access ("Acesso ao uso") lives in Settings, so a connected card
 * without it shows the way there; coming back re-checks by itself.
 *
 * iPhone: the numbers never reach JS (Apple's DeviceActivityReport runs
 * sandboxed), so the card hosts Apple's own report view and the picker.
 * A binary without the Screen Time module shows no card at all
 * (screenTimeShownHere — App Review reads a "later version" note as
 * placeholder content); one that has it walks the states below.
 */
export function ScreenTimeCard(props: { on: boolean; today: string }) {
  if (!screenTimeShownHere()) return null;
  return <ScreenTimeCardBody {...props} />;
}

function ScreenTimeCardBody({ on, today }: { on: boolean; today: string }) {
  const { t, locale } = useT();
  const router = useRouter();
  const qc = useQueryClient();
  const src = useScreenTimeSource(on);
  const { prefs } = useConnectPrefs();
  const { disconnect, retryRevoke } = useDisconnectSource();
  const [busy, setBusy] = useState<'access' | 'pick' | 'off' | null>(null);

  const android = CONNECT_PLATFORM === 'android';
  const ios = CONNECT_PLATFORM === 'ios';
  const readAndroid = android && src.canRead;
  const dayQ = useScreenTimeDay(today, readAndroid);
  const totals = useScreenTimeTotals(today, readAndroid);
  const launchable = useLaunchableApps(readAndroid && prefs.apps.length > 0);
  const picked = useIOSPickedCount(ios && src.canRead);

  const P = 'conectividades.screen';
  const initials = t('conectividades.weekInitials');

  const refresh = () => qc.invalidateQueries({ queryKey: connectKeys.screen() });

  const openAccess = async () => {
    setBusy('access');
    try {
      await screenTimeAndroid.openAccessSettings();
    } catch {
      // Settings did not open; the button stays
    } finally {
      setBusy(null);
    }
  };

  const allowIOS = async () => {
    setBusy('access');
    try {
      await screenTimeIOS.requestAccess();
    } catch {
      // declined or failed: the card keeps saying what is missing
    } finally {
      setBusy(null);
      void refresh();
    }
  };

  const pickIOS = async () => {
    setBusy('pick');
    try {
      await screenTimeIOS.pickApps();
    } catch {
      // picker dismissed
    } finally {
      setBusy(null);
      void qc.invalidateQueries({ queryKey: connectKeys.iosPicked() });
    }
  };

  const confirmDisconnect = async () => {
    const ok = await confirmAction(t(`${P}.offTitle`), t('conectividades.offBody'), {
      okText: t('conectividades.disconnect'),
      cancelText: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    setBusy('off');
    let { revoked } = await disconnect('screen_time');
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
      revoked = await retryRevoke('screen_time');
    }
    // Android: the special access is only removed in Settings — offer it.
    if (android && src.availability === 'ready') {
      const open = await confirmAction(t(`${P}.usageOffTitle`), t(`${P}.usageOffBody`), {
        okText: t(`${P}.openSettings`),
        cancelText: t('conectividades.notNow'),
      });
      if (open) screenTimeAndroid.openAccessSettings().catch(() => {});
    }
  };

  const loading = <ActivityIndicator color={tokens.text.mid} style={styles.loading} />;
  const readFailed = <ConnectNote text={t('conectividades.readFailed')} />;

  /** The picked apps with today's minutes, most used first. An app that is
   *  no longer installed (in neither list) is left out. */
  const appRows = (): AppUsageRowData[] => {
    const used = new Map((dayQ.data?.apps ?? []).map((a) => [a.packageName, a]));
    const installed = new Map((launchable.data ?? []).map((a) => [a.packageName, a]));
    const rows: AppUsageRowData[] = [];
    for (const pkg of prefs.apps) {
      const usage = used.get(pkg);
      const info = usage ?? installed.get(pkg);
      if (!info) continue;
      rows.push({
        packageName: pkg,
        label: info.label,
        iconUri: info.iconUri,
        minutes: usage?.minutes ?? 0,
      });
    }
    return rows.sort((a, b) => b.minutes - a.minutes);
  };

  const notConnected = (
    <>
      <ConnectLine>{t(`${P}.pitch`)}</ConnectLine>
      <ConnectButton
        kind="primary"
        label={t('conectividades.connect')}
        onPress={() => router.push('/conectividades-conectar?fonte=tela' as Href)}
      />
    </>
  );

  const androidBody = (): ReactNode => {
    if (!src.loaded) return loading;
    if (!src.connected && src.consentFailed && src.switchedOn) return readFailed;
    if (!src.connected) return notConnected;
    if (src.accessFailed) return readFailed;
    if (src.access === undefined) return loading;
    if (!src.access) {
      return (
        <>
          <ConnectNote title={t(`${P}.noAccess`)} text={t(`${P}.noAccessHint`)} />
          <ConnectButton
            label={t(`${P}.openSettings`)}
            icon="settings-outline"
            busy={busy === 'access'}
            onPress={openAccess}
          />
        </>
      );
    }
    // ERR_USER_LOCKED = not unlocked since boot: no data yet, not a failure.
    const locked = (dayQ.error as { code?: string } | null)?.code === 'ERR_USER_LOCKED';
    if (dayQ.isError && !locked) return <ConnectNote text={t('conectividades.readFailed')} />;
    if (!locked && !dayQ.data) return loading;
    const dayKnown = !locked && dayQ.data?.known === true;

    const rows = appRows();
    const week = totals.data?.week ?? [];
    return (
      <>
        <ConnectBlock label={t(`${P}.todayTitle`)}>
          {dayKnown && dayQ.data ? (
            <ScreenTotal
              minutes={dayQ.data.totalMinutes}
              previousAverage={totals.data?.previousAverage ?? null}
            />
          ) : (
            <ConnectNote title={t(`${P}.noDataYet`)} text={t(`${P}.noDataYetHint`)} />
          )}
        </ConnectBlock>

        <ConnectBlock label={t(`${P}.appsTitle`)}>
          {/* A day with no data lists no app (a 0 there would be invented). */}
          {!dayKnown ? null : rows.length > 0 ? (
            <AppUsageList rows={rows} />
          ) : (
            <ConnectNote title={t(`${P}.appsEmpty`)} text={t(`${P}.appsEmptyHint`)} />
          )}
          <ConnectButton
            label={t(`${P}.chooseApps`)}
            icon="apps-outline"
            onPress={() => router.push('/conectividades-apps' as Href)}
          />
        </ConnectBlock>

        {week.some((d) => d.totalMinutes != null) ? (
          <ConnectBlock label={t(`${P}.weekTitle`)}>
            <WeekBars
              tone="screen"
              today={today}
              initialOf={(d) => weekdayInitial(d, initials)}
              days={week.map((d) => ({ date: d.date, value: d.totalMinutes }))}
              a11yLabel={week
                .map((d) =>
                  `${weekdayInitial(d.date, initials)} ${
                    d.totalMinutes != null ? formatMinutes(d.totalMinutes, locale) : '—'
                  }`,
                )
                .join(', ')}
            />
          </ConnectBlock>
        ) : null}
      </>
    );
  };

  const iosBody = (): ReactNode => {
    if (!src.loaded) return loading;
    if (!src.connected && src.consentFailed && src.switchedOn) return readFailed;
    if (!src.connected) return notConnected;
    if (src.accessFailed) return readFailed;
    if (src.access === undefined) return loading;
    if (!src.access) {
      return (
        <>
          <ConnectNote title={t(`${P}.noAccessIos`)} text={t(`${P}.noAccessIosHint`)} />
          <ConnectButton
            label={t(`${P}.allow`)}
            icon="key-outline"
            busy={busy === 'access'}
            onPress={allowIOS}
          />
        </>
      );
    }
    const count = picked.data;
    return (
      <>
        <ConnectBlock label={t(`${P}.todayTitle`)}>
          <ScreenTimeReportView dayKey={today} style={styles.report} />
        </ConnectBlock>
        <ConnectBlock label={t(`${P}.appsTitle`)}>
          {count != null ? (
            <ConnectLine dim>
              {count > 0 ? t(`${P}.iosPicked`, { count }) : t(`${P}.iosNonePicked`)}
            </ConnectLine>
          ) : null}
          <ConnectButton
            label={t(`${P}.chooseApps`)}
            icon="apps-outline"
            busy={busy === 'pick'}
            onPress={pickIOS}
          />
        </ConnectBlock>
      </>
    );
  };

  const body = (): ReactNode => {
    if (!src.availability) {
      return src.availabilityFailed ? <ConnectNote text={t('conectividades.readFailed')} /> : loading;
    }
    // iPhone with the Screen Time module but not ready here (kill switch,
    // iOS < 16): "coming in a later version". A binary without the module
    // never gets this far (ScreenTimeCard renders nothing there).
    if (ios && src.availability !== 'ready') return <ConnectNote text={t(`${P}.iosLater`)} />;
    switch (src.availability) {
      case 'disabled':
        return <ConnectNote text={t(`${P}.disabled`)} />;
      case 'notInBuild':
        return <ConnectNote title={t('conectividades.notInBuild')} text={t(`${P}.pitch`)} />;
      case 'unsupported':
      case 'needsInstall':
        return <ConnectNote text={t(`${P}.unsupported`)} />;
      case 'ready':
        break;
    }
    return ios ? iosBody() : androidBody();
  };

  return (
    <ConnectCard
      icon="phone-portrait-outline"
      tone="screen"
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
  report: { height: IOS_REPORT_HEIGHT, width: '100%' },
});
