import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { CONNECT_SCREEN_TIME_ENABLED } from '@/lib/connect/flags';
import { useT } from '@/lib/i18n';
import { getScreenTimeReportNativeView } from '@/modules/perceva-screen-time';

export interface ScreenTimeReportViewProps {
  /** The local day to draw ('YYYY-MM-DD'): pass useTodayKey()'s value, so it moves on after midnight. */
  dayKey: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * iPhone screen time of today, drawn by Apple's DeviceActivityReport through
 * our report extension (app/targets/screen-time-report): the total of the day
 * and the time of each app the person picked. The numbers live and die inside
 * the extension, so this component can't read, format or log them — it only
 * reserves the space and says which day and language to draw.
 *
 * Renders nothing where the native view isn't compiled in (Android, web, Expo
 * Go, any build without PERCEVA_SCREEN_TIME_IOS=1, iOS < 16) or when the
 * kill-switch is off. Show it only after screenTimeIOS.hasAccess(); without
 * the authorization Apple draws an empty report.
 *
 * The remote content can't tell RN its height, hence the fixed default
 * (override through `style`). Keep ONE per screen: the community reports the
 * extension crashing with three or more reports visible at once.
 */
const NativeReport = getScreenTimeReportNativeView();

export function ScreenTimeReportView({ dayKey, style }: ScreenTimeReportViewProps) {
  const { locale } = useT();
  if (!CONNECT_SCREEN_TIME_ENABLED || NativeReport == null) return null;
  return (
    <NativeReport
      lang={locale === 'en' ? 'en' : 'pt'}
      dayKey={dayKey}
      style={[styles.report, style]}
    />
  );
}

const styles = StyleSheet.create({
  report: {
    width: '100%',
    height: 260,
    backgroundColor: 'transparent',
  },
});
