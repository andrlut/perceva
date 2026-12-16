import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { GuideLabel, GuideStep } from '@/components/guide/GuideStep';
import { track } from '@/lib/analytics/track';
import { useT } from '@/lib/i18n';
import { requestPinTodayWidget } from '@/lib/widget/gate';
import { tokens } from '@/theme';

const SHEET = 'hub.widgetSheet';

/** Adding it by hand, in the order the phone asks for it. */
const STEPS = [
  { key: 'hold', icon: 'hand-left-outline' },
  { key: 'find', icon: 'apps-outline' },
  { key: 'add', icon: 'add-circle-outline' },
] as const satisfies readonly { key: string; icon: keyof typeof Ionicons.glyphMap }[];

/**
 * What came back from the launcher. `sent` remembers how many widgets were
 * on the home screen when the request left, so the notice can step aside
 * once the new one shows up in `count`.
 */
type Feedback = { kind: 'sent'; count: number } | { kind: 'manual' } | null;

/**
 * What the Widget card of the Módulos tab opens (Android only: the card is
 * not drawn where lib/widget/gate says there is no widget). Many people have
 * never added a widget, so the sheet says what one is before asking for
 * anything: a paragraph, the three steps to add it by hand, and one gold
 * button that asks the launcher to do it.
 *
 * The button is a shortcut, never the only way: some launchers cannot be
 * asked (requestPinTodayWidget answers false) and then the steps above are
 * the path, so the sheet stays open and says so. A `true` only means the
 * launcher is showing its own confirmation, not that the person accepted;
 * whether a widget is really there is `count`, which the screen reads again
 * when the app comes back from that window.
 *
 * ModulePreviewSheet's chassis (centered sheet, same scrim, rim and gold
 * button). The body scrolls when large text outgrows the screen, as in
 * InfoSheet: the sheet is a plain View with the scrim as an absoluteFill
 * sibling behind it, so the ScrollView keeps its native scroll.
 */
export function WidgetSheet({
  visible,
  onClose,
  count,
}: {
  visible: boolean;
  onClose: () => void;
  /** Widgets of ours on the home screen right now (0 = none, or unknown). */
  count: number;
}) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  // Each opening starts clean. Reset on the way IN (not on close), so the
  // notice does not vanish under the eye while the Modal fades out.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setFeedback(null);
  }

  const add = async () => {
    if (busy) return;
    Haptics.selectionAsync().catch(() => {});
    setBusy(true);
    // Never rejects: the gate answers false for anything that goes wrong.
    const accepted = await requestPinTodayWidget();
    track('widget_pin_requested', { accepted });
    setBusy(false);
    setFeedback(accepted ? { kind: 'sent', count } : { kind: 'manual' });
  };

  // "Confirme na janela…" only makes sense while the phone's own window is
  // up. Coming back from it ends the notice either way: added → the "já está
  // na sua tela inicial" line says so; cancelled → nothing left to confirm.
  const waiting = feedback?.kind === 'sent';
  useEffect(() => {
    if (!waiting) return;
    let left = AppState.currentState !== 'active';
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') left = true;
      else if (left) setFeedback(null);
    });
    return () => sub.remove();
  }, [waiting]);

  // …and it is over at once when the widget it asked for is there.
  const notice =
    feedback?.kind === 'sent' && count > feedback.count ? null : (feedback?.kind ?? null);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.badge}>
              <Ionicons name="phone-portrait-outline" size={20} color={tokens.brand.violet2} />
            </View>
            <Text style={styles.title} numberOfLines={2} accessibilityRole="header">
              {t(`${SHEET}.title`)}
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
            >
              <Ionicons name="close" size={20} color={tokens.text.mid} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.body}>{t(`${SHEET}.what`)}</Text>
            <Text style={styles.body}>{t(`${SHEET}.pages`)}</Text>

            <GuideLabel>{t(`${SHEET}.stepsLabel`)}</GuideLabel>
            {STEPS.map((step, i) => (
              <GuideStep
                key={step.key}
                icon={step.icon}
                title={`${i + 1}. ${t(`${SHEET}.steps.${step.key}.title`)}`}
                body={t(`${SHEET}.steps.${step.key}.body`)}
              />
            ))}
            <Text style={styles.note}>{t(`${SHEET}.resize`)}</Text>
          </ScrollView>

          {/* Out of the scroll: the state, the answer and the button stay in
              sight however long the text above gets. */}
          <View style={styles.footer}>
            {count > 0 ? (
              <View style={styles.row}>
                <Ionicons name="checkmark-circle" size={16} color={tokens.semantic.xp} />
                <Text style={[styles.rowText, styles.already]}>{t(`${SHEET}.already`)}</Text>
              </View>
            ) : null}

            {/* Announced as it appears, like HubToast (Android live region). */}
            {notice ? (
              <View style={styles.row} accessibilityLiveRegion="polite">
                <Ionicons
                  name={notice === 'sent' ? 'paper-plane-outline' : 'alert-circle'}
                  size={16}
                  color={notice === 'sent' ? tokens.brand.violet2 : tokens.semantic.warn}
                />
                <Text style={styles.rowText}>{t(`${SHEET}.${notice}`)}</Text>
              </View>
            ) : null}

            <Pressable
              onPress={add}
              disabled={busy}
              style={({ pressed }) => [
                styles.cta,
                pressed && { opacity: 0.85 },
                busy && { opacity: 0.6 },
              ]}
              accessibilityRole="button"
              accessibilityLabel={t(`${SHEET}.cta`)}
              accessibilityState={{ disabled: busy, busy }}
            >
              <LinearGradient
                colors={tokens.gradient.coinBtn}
                locations={tokens.gradient.coinBtnLocations}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <Text style={styles.ctaText}>{t(`${SHEET}.cta`)}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: tokens.space[5],
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '85%',
    backgroundColor: tokens.bg.surface,
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    padding: tokens.space[5],
    gap: tokens.space[4],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
  },
  // Violet, like the card that opens it (the preview sheet's gold badge is
  // the Premium one).
  badge: {
    width: 40,
    height: 40,
    borderRadius: tokens.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(123, 92, 255, 0.14)',
  },
  title: {
    flex: 1,
    minWidth: 0,
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 18,
    lineHeight: 23,
    color: tokens.text.hi,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  // Shrinks before the header and the button do (InfoSheet's body).
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  scrollContent: {
    gap: tokens.space[3],
    paddingBottom: tokens.space[1],
  },
  body: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 14,
    lineHeight: 21,
    color: tokens.text.base,
  },
  note: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 13,
    lineHeight: 19,
    color: tokens.text.mid,
  },
  footer: { gap: tokens.space[3] },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  rowText: {
    flex: 1,
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.hi,
  },
  already: { color: tokens.semantic.xp },
  // The app's gold button (BuyConfirmModal's primary).
  cta: {
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: tokens.space[3],
    paddingHorizontal: tokens.space[4],
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    borderColor: tokens.semantic.coinRim,
    overflow: 'hidden',
  },
  ctaText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 14,
    letterSpacing: 0.4,
    textAlign: 'center',
    color: tokens.semantic.coinInk,
  },
});
