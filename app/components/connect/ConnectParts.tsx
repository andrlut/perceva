import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { tokens } from '@/theme';

/**
 * The chassis of the Conectividades screens (app/conectividades*.tsx) and of
 * their guide's replicas (components/guide/screens/ConnectGuide.tsx): one
 * card per source, the blocks inside it, the one button and the one link.
 * Siblings share one anatomy by construction — the health card and the
 * screen-time card are the same component with a different tone.
 *
 * Colour by domain: health wears the Saúde dimension's red, screen time the
 * Mente dimension's violet (attention). Gold is only the primary button.
 */

type IconName = keyof typeof Ionicons.glyphMap;

/** The policy the consent, the screen and the stores point to. Must be the
 *  same URL as the Play listing and the Health Connect rationale. */
export const CONNECT_PRIVACY_URL = 'https://perceva.app/privacy';

export function openConnectPrivacy(): void {
  Linking.openURL(CONNECT_PRIVACY_URL).catch(() => {});
}

export type ConnectTone = 'health' | 'screen';

export const CONNECT_TONE: Record<ConnectTone, { ink: string; bg: string }> = {
  health: { ink: tokens.dimension.health, bg: tokens.dimensionBg.health },
  screen: { ink: tokens.dimension.mind, bg: tokens.dimensionBg.mind },
};

/** One source: a badge, the name, where the data comes from, then blocks. */
export function ConnectCard({
  icon,
  tone,
  title,
  source,
  children,
  footer,
}: {
  icon: IconName;
  tone: ConnectTone;
  title: string;
  source: string;
  children?: ReactNode;
  /** Bottom row (Desconectar), under a divider. */
  footer?: ReactNode;
}) {
  const c = CONNECT_TONE[tone];
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={[styles.badge, { backgroundColor: c.bg }]}>
          <Ionicons name={icon} size={20} color={c.ink} />
        </View>
        <View style={styles.cardHeadText}>
          <Text style={styles.cardTitle} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.cardSource} numberOfLines={2}>
            {source}
          </Text>
        </View>
      </View>
      {children ? <View style={styles.cardBody}>{children}</View> : null}
      {footer ? (
        <>
          <View style={styles.divider} />
          <View style={styles.cardFooter}>{footer}</View>
        </>
      ) : null}
    </View>
  );
}

/** A block inside a card: the small label, then its content. */
export function ConnectBlock({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.block}>
      <Text style={styles.blockLabel}>{label}</Text>
      {children}
    </View>
  );
}

/**
 * The screen's one button. `primary` = the gold action of a state
 * (Conectar); `secondary` = the same pill, outlined, for what fixes a state
 * (install, permission, settings, pick apps).
 */
export function ConnectButton({
  label,
  onPress,
  kind = 'secondary',
  icon,
  busy = false,
  disabled = false,
}: {
  label: string;
  onPress?: () => void;
  kind?: 'primary' | 'secondary';
  icon?: IconName;
  busy?: boolean;
  disabled?: boolean;
}) {
  const primary = kind === 'primary';
  const ink = primary ? tokens.semantic.coinInk : tokens.text.hi;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy || !onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      style={({ pressed }) => [
        styles.btn,
        primary ? styles.btnPrimary : styles.btnSecondary,
        (disabled || busy) && { opacity: 0.55 },
        pressed && { opacity: 0.85 },
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={ink} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={16} color={ink} /> : null}
          <Text style={[styles.btnText, { color: ink }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

/** A quiet text action: "Desconectar", "Política de privacidade". */
export function ConnectLink({
  label,
  onPress,
  tone = 'mid',
  disabled = false,
}: {
  label: string;
  onPress?: () => void;
  tone?: 'mid' | 'danger' | 'violet';
  disabled?: boolean;
}) {
  const color =
    tone === 'danger' ? tokens.semantic.danger : tone === 'violet' ? tokens.brand.violet2 : tokens.text.mid;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      hitSlop={8}
      accessibilityRole={tone === 'violet' ? 'link' : 'button'}
      style={({ pressed }) => [styles.link, (pressed || disabled) && { opacity: 0.6 }]}
    >
      <Text style={[styles.linkText, { color }]}>{label}</Text>
    </Pressable>
  );
}

/** A big number with its unit word after it ("7h20", "8.240 passos"). */
export function BigStat({ value, unit }: { value: string; unit?: string }) {
  return (
    <View style={styles.bigRow}>
      <Text style={styles.bigValue}>{value}</Text>
      {unit ? <Text style={styles.bigUnit}>{unit}</Text> : null}
    </View>
  );
}

/** An honest state: what is missing and, optionally, where to look. */
export function ConnectNote({ title, text }: { title?: string; text?: string }) {
  return (
    <View style={styles.note}>
      {title ? <Text style={styles.noteTitle}>{title}</Text> : null}
      {text ? <Text style={styles.noteText}>{text}</Text> : null}
    </View>
  );
}

/** Plain muted line (the pitch of a source, a comparison, a time range). */
export function ConnectLine({ children, dim = false }: { children: ReactNode; dim?: boolean }) {
  return <Text style={[styles.line, dim && styles.lineDim]}>{children}</Text>;
}

export interface WeekBarDay {
  date: string;
  /** null = nothing recorded that day (drawn as a dot, never as a zero). */
  value: number | null;
}

/**
 * The "last 7" strip: one bar per day, height relative to the tallest, the
 * weekday initial under it, today in full colour. Used for the 7 nights of
 * sleep and the 7 days of screen time.
 */
export function WeekBars({
  days,
  tone,
  today,
  initialOf,
  a11yLabel,
}: {
  days: WeekBarDay[];
  tone: ConnectTone;
  today: string;
  initialOf: (date: string) => string;
  /** The whole strip read as one sentence (the bars are unlabelled). */
  a11yLabel: string;
}) {
  const ink = CONNECT_TONE[tone].ink;
  const max = Math.max(1, ...days.map((d) => d.value ?? 0));
  return (
    <View style={styles.week} accessible accessibilityLabel={a11yLabel}>
      {days.map((d) => {
        const isToday = d.date === today;
        const h = d.value != null && d.value > 0 ? Math.max(4, (d.value / max) * WEEK_BAR_H) : 0;
        return (
          <View key={d.date} style={styles.weekCol}>
            <View style={styles.weekTrack}>
              {h > 0 ? (
                <View
                  style={[
                    styles.weekBar,
                    { height: h, backgroundColor: ink, opacity: isToday ? 1 : 0.55 },
                  ]}
                />
              ) : (
                <View style={[styles.weekDot, { backgroundColor: tokens.border.strong }]} />
              )}
            </View>
            <Text style={[styles.weekInitial, isToday && { color: tokens.text.hi }]}>
              {initialOf(d.date)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const WEEK_BAR_H = 56;

/** The screen's last line: where the data stays + the policy link. */
export function PrivacyFooter({
  text,
  policyLabel,
  onPolicy,
}: {
  text: string;
  policyLabel: string;
  onPolicy?: () => void;
}) {
  return (
    <View style={styles.privacy}>
      <Ionicons name="lock-closed-outline" size={15} color={tokens.text.dim} />
      <View style={styles.privacyCol}>
        <Text style={styles.privacyText}>{text}</Text>
        <ConnectLink label={policyLabel} onPress={onPolicy} tone="violet" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
    padding: tokens.space[4],
    gap: tokens.space[4],
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[3] },
  badge: {
    width: 40,
    height: 40,
    borderRadius: tokens.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeadText: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 17,
    lineHeight: 21,
    color: tokens.text.hi,
  },
  cardSource: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 12.5,
    lineHeight: 17,
    color: tokens.text.mid,
  },
  cardBody: { gap: tokens.space[4] },
  divider: { height: 1, backgroundColor: tokens.border.divider },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: -tokens.space[2],
  },
  block: { gap: tokens.space[2] },
  blockLabel: {
    ...tokens.type.eyebrow,
    color: tokens.text.dim,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  btn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: tokens.radius.pill,
  },
  btnPrimary: { backgroundColor: tokens.semantic.coin },
  btnSecondary: { borderWidth: 1, borderColor: tokens.border.strong },
  btnText: { fontFamily: 'Manrope_800ExtraBold', fontSize: 13.5 },
  link: { paddingVertical: 6, alignSelf: 'flex-start' },
  linkText: { fontFamily: 'Manrope_700Bold', fontSize: 13 },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  bigValue: { ...tokens.type.numLg, color: tokens.text.hi },
  bigUnit: { fontFamily: 'Manrope_700Bold', fontSize: 14, color: tokens.text.mid },
  note: { gap: 3 },
  noteTitle: { fontFamily: 'Manrope_700Bold', fontSize: 14, lineHeight: 19, color: tokens.text.base },
  noteText: { fontFamily: 'Manrope_500Medium', fontSize: 12.5, lineHeight: 17, color: tokens.text.mid },
  line: { fontFamily: 'Manrope_500Medium', fontSize: 13, lineHeight: 18, color: tokens.text.base },
  lineDim: { fontSize: 12.5, color: tokens.text.mid },
  week: { flexDirection: 'row', alignItems: 'flex-end', gap: tokens.space[2] },
  weekCol: { flex: 1, alignItems: 'center', gap: 4 },
  weekTrack: { height: WEEK_BAR_H, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  weekBar: { width: '70%', maxWidth: 22, borderRadius: 4 },
  weekDot: { width: 5, height: 5, borderRadius: 3, marginBottom: 1 },
  weekInitial: { fontFamily: 'Manrope_700Bold', fontSize: 11, color: tokens.text.dim },
  privacy: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: tokens.space[2],
    paddingHorizontal: tokens.space[1],
  },
  privacyCol: { flex: 1, gap: 2 },
  privacyText: { fontFamily: 'Manrope_500Medium', fontSize: 12.5, lineHeight: 17, color: tokens.text.mid },
});
