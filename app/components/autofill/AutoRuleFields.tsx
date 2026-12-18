import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  AUTO_METRICS,
  AUTO_TARGET_BOUNDS,
  type AutoMetric,
  type AutoRule,
  directionOf,
  isValidTarget,
  sourceOf,
} from '@/lib/autofill/rules';
import { useAutoFill } from '@/lib/autofill/store';
import { CONNECT_PLATFORM, useHealthSource, useLaunchableApps, useScreenTimeSource } from '@/lib/connect/hooks';
import { useOpenConectividades } from '@/lib/connect/useOpenConectividades';
import { useConnectPrefs } from '@/lib/connect/store';
import { useT } from '@/lib/i18n';
import { useModuleEnabled } from '@/lib/modules';
import { tokens } from '@/theme';

/** What the form holds while the type is "Automática". */
export interface AutoDraft {
  metric: AutoMetric;
  targetText: string;
  apps: string[];
}

export function autoDraftFrom(rule: AutoRule | undefined, format: (n: number) => string): AutoDraft {
  return rule
    ? { metric: rule.metric, targetText: format(rule.target), apps: rule.apps }
    : { metric: 'sleep', targetText: format(AUTO_TARGET_BOUNDS.sleep.fallback), apps: [] };
}

/** The draft as a rule, or null while it is not a valid one. */
export function ruleFromDraft(d: AutoDraft): AutoRule | null {
  const n = Number(d.targetText.trim().replace(',', '.'));
  if (!isValidTarget(d.metric, n)) return null;
  // Steps and minutes are whole; hours of sleep may be "7,5".
  const target = d.metric === 'sleep' ? Math.round(n * 4) / 4 : Math.round(n);
  return { metric: d.metric, target, apps: d.metric === 'screen' ? d.apps : [] };
}

interface Props {
  draft: AutoDraft;
  onChange: (d: AutoDraft) => void;
  /** The recurrence has days to be judged on (same rule as reminders). */
  schedulable: boolean;
  formatNumber: (n: number) => string;
}

/**
 * The "Automática" type of the practice form (Perceva Dev only): which
 * Conectividades source completes the practice, and the day's goal. The
 * direction comes from the source — screen time is a ceiling ("no máximo"),
 * the rest a floor ("pelo menos"). The binding is kept on this phone
 * (lib/autofill/store); the practice itself is saved as a plain one.
 *
 * The first time, the person accepts here that the app marks practices with
 * the Conectividades data (only the completion goes to the server).
 */
export function AutoRuleFields({ draft, onChange, schedulable, formatNumber }: Props) {
  const { t } = useT();
  const moduleOn = useModuleEnabled('conectividades');
  const openConectividades = useOpenConectividades();
  const health = useHealthSource(moduleOn);
  const screen = useScreenTimeSource(moduleOn && CONNECT_PLATFORM === 'android');
  const { ready, state, update } = useAutoFill();
  const { prefs } = useConnectPrefs();
  const launchable = useLaunchableApps(screen.canRead);
  const labelOf = (pkg: string) =>
    launchable.data?.find((a) => a.packageName === pkg)?.label ?? pkg;

  // Screen time on iPhone never reaches the app (Apple's rule): no chip there.
  const metrics = AUTO_METRICS.filter((m) => m !== 'screen' || CONNECT_PLATFORM === 'android');
  const readable = (m: AutoMetric) =>
    sourceOf(m) === 'health' ? health.connected : screen.connected;
  const anyConnected = metrics.some(readable);

  if (ready && !state.consented) {
    return (
      <View style={styles.consent}>
        <View style={styles.consentHead}>
          <Ionicons name="flash" size={16} color={tokens.semantic.coin} />
          <Text style={styles.consentTitle}>{t('autofill.form.consentTitle')}</Text>
        </View>
        <Text style={styles.consentBody}>{t('autofill.form.consentBody')}</Text>
        <Text style={styles.consentBody}>{t('autofill.form.consentPrivacy')}</Text>
        <Pressable
          onPress={() => void update((s) => ({ ...s, consented: true }))}
          style={({ pressed }) => [styles.consentBtn, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          <Text style={styles.consentBtnText}>{t('autofill.form.consentAccept')}</Text>
        </Pressable>
      </View>
    );
  }

  const unit = t(`autofill.unit.${draft.metric}`);
  const dir = t(`autofill.direction.${directionOf(draft.metric)}`);
  const rule = ruleFromDraft(draft);
  const bounds = AUTO_TARGET_BOUNDS[draft.metric];

  return (
    <View style={styles.wrap}>
      {!moduleOn || !anyConnected ? (
        <Pressable
          onPress={() => void openConectividades()}
          style={({ pressed }) => [styles.connect, pressed && { opacity: 0.8 }]}
          accessibilityRole="button"
        >
          <Ionicons name="link-outline" size={16} color={tokens.brand.violet2} />
          <Text style={styles.connectText}>{t('autofill.form.connectFirst')}</Text>
          <Ionicons name="chevron-forward" size={16} color={tokens.text.dim} />
        </Pressable>
      ) : null}

      <Text style={styles.label}>{t('autofill.form.source')}</Text>
      <View style={styles.chips}>
        {metrics.map((m) => {
          const on = draft.metric === m;
          return (
            <Pressable
              key={m}
              onPress={() =>
                onChange({
                  ...draft,
                  metric: m,
                  targetText: formatNumber(AUTO_TARGET_BOUNDS[m].fallback),
                  apps: m === 'screen' && draft.apps.length === 0 ? prefs.apps : draft.apps,
                })
              }
              style={[styles.chip, on && styles.chipOn, !readable(m) && styles.chipFaint]}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>
                {t(`autofill.metric.${m}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {!readable(draft.metric) && moduleOn && anyConnected && (
        <Text style={styles.hint}>{t('autofill.form.sourceOff')}</Text>
      )}

      <Text style={styles.label}>{t('autofill.form.goal')}</Text>
      <View style={styles.goal}>
        <Text style={styles.goalDir}>{dir}</Text>
        <TextInput
          value={draft.targetText}
          onChangeText={(v) => onChange({ ...draft, targetText: v })}
          keyboardType="decimal-pad"
          inputMode="decimal"
          style={styles.goalInput}
          maxLength={6}
          accessibilityLabel={t('autofill.form.goal')}
        />
        <Text style={styles.goalUnit}>{unit}</Text>
      </View>
      {!rule && (
        <Text style={[styles.hint, { color: tokens.semantic.danger }]}>
          {t('autofill.form.goalRange', {
            min: formatNumber(bounds.min),
            max: formatNumber(bounds.max),
          })}
        </Text>
      )}
      <Text style={styles.hint}>{t(`autofill.form.how.${draft.metric}`)}</Text>

      {draft.metric === 'screen' && (
        <>
          <Text style={styles.label}>{t('autofill.form.apps')}</Text>
          {prefs.apps.length === 0 ? (
            <Text style={styles.hint}>{t('autofill.form.appsNone')}</Text>
          ) : (
            <View style={styles.chips}>
              {prefs.apps.map((pkg) => {
                const on = draft.apps.includes(pkg);
                return (
                  <Pressable
                    key={pkg}
                    onPress={() =>
                      onChange({
                        ...draft,
                        apps: on ? draft.apps.filter((p) => p !== pkg) : [...draft.apps, pkg],
                      })
                    }
                    style={[styles.chip, on && styles.chipOn]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]} numberOfLines={1}>
                      {labelOf(pkg)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          <Text style={styles.hint}>
            {draft.apps.length === 0 ? t('autofill.form.appsAll') : t('autofill.form.appsHint')}
          </Text>
        </>
      )}

      {!schedulable && <Text style={styles.hint}>{t('autofill.form.needsDays')}</Text>}
      <Text style={styles.privacy}>{t('autofill.form.privacyNote')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: tokens.space[2] },
  label: { fontFamily: 'Manrope_700Bold', fontSize: 13, color: tokens.text.dim, marginTop: tokens.space[1] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space[2] },
  chip: {
    paddingHorizontal: tokens.space[3],
    paddingVertical: tokens.space[2],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.base,
    backgroundColor: tokens.bg.surface,
    maxWidth: '100%',
  },
  chipOn: { borderColor: tokens.brand.violet2, backgroundColor: 'rgba(123, 92, 255, 0.16)' },
  chipFaint: { opacity: 0.55 },
  chipText: { fontFamily: 'Manrope_700Bold', fontSize: 13, color: tokens.text.mid },
  chipTextOn: { color: tokens.text.hi },
  goal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.border.base,
    borderRadius: tokens.radius.md,
    paddingHorizontal: tokens.space[3],
  },
  goalDir: { fontFamily: 'Manrope_600SemiBold', fontSize: 14, color: tokens.text.dim },
  goalInput: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 20,
    color: tokens.text.hi,
    minWidth: 64,
    paddingVertical: tokens.space[2],
  },
  goalUnit: { fontFamily: 'Manrope_600SemiBold', fontSize: 14, color: tokens.text.dim, flexShrink: 1 },
  hint: { fontFamily: 'Manrope_500Medium', fontSize: 12.5, lineHeight: 17, color: tokens.text.dim },
  privacy: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 12.5,
    lineHeight: 17,
    color: tokens.text.dim,
    marginTop: tokens.space[1],
  },
  connect: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
    padding: tokens.space[3],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: 'rgba(164, 140, 255, 0.45)',
    backgroundColor: 'rgba(123, 92, 255, 0.10)',
  },
  connectText: { flex: 1, fontFamily: 'Manrope_700Bold', fontSize: 13.5, color: tokens.text.hi },
  consent: {
    gap: tokens.space[2],
    padding: tokens.space[3],
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(164, 140, 255, 0.45)',
    backgroundColor: 'rgba(123, 92, 255, 0.10)',
  },
  consentHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  consentTitle: { fontFamily: 'Manrope_800ExtraBold', fontSize: 15, color: tokens.text.hi },
  consentBody: { fontFamily: 'Manrope_500Medium', fontSize: 13.5, lineHeight: 19, color: tokens.text.mid },
  consentBtn: {
    marginTop: tokens.space[1],
    alignSelf: 'flex-start',
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[2],
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.brand.violet,
  },
  consentBtnText: { fontFamily: 'Manrope_800ExtraBold', fontSize: 14, color: '#fff' },
});
