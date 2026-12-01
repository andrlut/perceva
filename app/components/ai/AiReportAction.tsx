import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AiAction } from '@/components/ai/AiAction';
import { useSheetBottomInset } from '@/components/useSheetBottomInset';
import { AI_REPORT_REASONS, useReportAi, type AiReportReason, type AiReportTarget } from '@/lib/api/ai';
import { useT } from '@/lib/i18n';
import { tokens } from '@/theme';

/**
 * "Denunciar" on AI content, without leaving the app (Google Play's
 * AI-generated content policy). The sheet has NO text field and sends NO
 * text, only one of four reasons and what identifies the request; it says so
 * before Enviar. The copy must match what ai_report_create stores: change
 * one, change the other, the privacy policy and the store forms.
 *
 * Sending and its failures stay inside the sheet: an app dialog on top of a
 * Modal that is closing can get lost on iOS.
 *
 * Give it a `key` per target, so a new draft or week starts unreported.
 */
export function AiReportAction({ target }: { target: AiReportTarget }) {
  const { t } = useT();
  const sheetBottom = useSheetBottomInset();
  const report = useReportAi();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<AiReportReason | null>(null);
  // `true` = stored; `false` = the server refused it (the content is gone).
  const reported = report.data === true;

  const close = () => {
    if (report.isPending) return;
    setOpen(false);
    setReason(null);
    if (!reported) report.reset();
  };

  return (
    <>
      <AiAction
        icon={reported ? 'checkmark' : 'flag-outline'}
        label={t(reported ? 'aiReport.reported' : 'aiReport.action')}
        onPress={() => setOpen(true)}
        disabled={reported}
      />

      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.wrap}>
          {/* A sibling behind the sheet, never its parent: a Pressable parent
              takes the touch and kills the scroll. */}
          <Pressable
            style={styles.scrim}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
          />
          <View style={[styles.sheet, { paddingBottom: sheetBottom }]} accessibilityViewIsModal>
            <View style={styles.handle} />
            {reported ? (
              <>
                <View style={styles.sent} accessibilityLiveRegion="polite">
                  <Ionicons name="checkmark-circle" size={22} color={tokens.semantic.xp} />
                  <Text style={styles.sentText}>{t('aiReport.sent')}</Text>
                </View>
                <View style={styles.buttons}>
                  <Pressable
                    onPress={close}
                    style={({ pressed }) => [styles.btn, styles.btnGhost, pressed && { opacity: 0.7 }]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.btnGhostText}>{t('common.close')}</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
                  <Text style={styles.title} accessibilityRole="header">
                    {t('aiReport.title')}
                  </Text>
                  <View style={styles.options} accessibilityRole="radiogroup">
                    {AI_REPORT_REASONS.map((r) => (
                      <Pressable
                        key={r}
                        onPress={() => setReason(r)}
                        disabled={report.isPending}
                        style={({ pressed }) => [styles.option, pressed && { opacity: 0.8 }]}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: reason === r, disabled: report.isPending }}
                      >
                        <Ionicons
                          name={reason === r ? 'radio-button-on' : 'radio-button-off'}
                          size={20}
                          color={reason === r ? tokens.semantic.coin : tokens.text.mid}
                        />
                        <Text style={styles.optionText}>{t(`aiReport.reasons.${r}`)}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={styles.box}>
                    <Text style={styles.boxText}>{t('aiReport.goes')}</Text>
                    <Text style={styles.boxText}>{t('aiReport.notCopied')}</Text>
                    <Text style={styles.boxText}>{t('aiReport.linked')}</Text>
                    <Text style={styles.boxText}>{t('aiReport.kept')}</Text>
                  </View>
                  {report.isError || report.data === false ? (
                    <Text style={styles.error} accessibilityLiveRegion="polite">
                      {t('aiReport.fail')}
                      {report.isError ? ` ${t('aiReport.failNetwork')}` : ''}
                    </Text>
                  ) : null}
                </ScrollView>
                <View style={styles.buttons}>
                  <Pressable
                    onPress={close}
                    disabled={report.isPending}
                    style={({ pressed }) => [styles.btn, styles.btnGhost, pressed && { opacity: 0.7 }]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.btnGhostText}>{t('common.cancel')}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => reason && report.mutate({ reason, target })}
                    disabled={!reason || report.isPending}
                    style={({ pressed }) => [
                      styles.btn,
                      styles.btnGold,
                      (!reason || report.isPending) && { opacity: 0.5 },
                      pressed && { opacity: 0.85 },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !reason || report.isPending }}
                  >
                    {report.isPending ? (
                      <ActivityIndicator color={tokens.semantic.coinInk} />
                    ) : (
                      <Text style={styles.btnGoldText}>{t('aiReport.send')}</Text>
                    )}
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    maxHeight: '90%',
    gap: tokens.space[3],
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[3],
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: tokens.bg.surface,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    backgroundColor: tokens.border.strong,
  },
  body: { gap: tokens.space[3] },
  title: { ...tokens.type.h3, color: tokens.text.hi },
  options: { gap: tokens.space[2] },
  option: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    paddingHorizontal: tokens.space[3],
    paddingVertical: tokens.space[2],
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.bg.surface2,
  },
  optionText: { flex: 1, fontFamily: 'Manrope_700Bold', fontSize: 14, lineHeight: 19, color: tokens.text.hi },
  box: {
    gap: 6,
    padding: tokens.space[3],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.strong,
  },
  boxText: { fontFamily: 'Manrope_500Medium', fontSize: 12.5, lineHeight: 18, color: tokens.text.mid },
  error: { fontFamily: 'Manrope_600SemiBold', fontSize: 13, lineHeight: 18, color: tokens.semantic.warn },
  sent: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
  },
  sentText: { flex: 1, fontFamily: 'Manrope_700Bold', fontSize: 15, lineHeight: 21, color: tokens.text.hi },
  buttons: { flexDirection: 'row', gap: tokens.space[2] },
  btn: {
    flex: 1,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.radius.md,
  },
  btnGhost: { borderWidth: 1, borderColor: tokens.border.strong },
  btnGhostText: { fontFamily: 'Manrope_800ExtraBold', fontSize: 15, color: tokens.text.hi },
  btnGold: { backgroundColor: tokens.semantic.coin },
  btnGoldText: { fontFamily: 'Manrope_800ExtraBold', fontSize: 15, color: tokens.semantic.coinInk },
});
