import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useT } from '@/lib/i18n';
import { moduleTextKey, type ModuleKey } from '@/lib/modules';
import { tokens } from '@/theme';

import { HubTag } from './HubCard';
import { MODULE_ICON } from './moduleMeta';

/**
 * What a module card opens on a FREE account: the module's name, what it
 * does (the long description Ajustes › Módulos already shows) and one gold
 * button to the paywall. Modules are Premium, so the card never opens the
 * module's own screen there — its route gate would bounce the person back
 * to Práticas with no explanation.
 *
 * InfoSheet's chassis (centered sheet, same scrim and rim) with a single
 * action. The scrim is an absoluteFill sibling behind a plain View sheet,
 * as everywhere in the app.
 */
export function ModulePreviewSheet({
  moduleKey,
  onClose,
  onSeePremium,
}: {
  /** The module to show; null = closed. */
  moduleKey: ModuleKey | null;
  onClose: () => void;
  onSeePremium: () => void;
}) {
  const { t } = useT();
  // The module on the sheet outlives `moduleKey`: closing sets it to null
  // at once, and the sheet must keep its content while the Modal fades out.
  const [shown, setShown] = useState<ModuleKey | null>(moduleKey);
  if (moduleKey != null && moduleKey !== shown) setShown(moduleKey);

  return (
    <Modal
      visible={moduleKey != null}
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
        {shown ? (
          <View style={styles.sheet}>
            <View style={styles.header}>
              <View style={styles.badge}>
                <Ionicons name={MODULE_ICON[shown]} size={20} color={tokens.semantic.coin} />
              </View>
              <View style={styles.headerCol}>
                <Text style={styles.title} numberOfLines={2} accessibilityRole="header">
                  {t(`profile.modules.${shown}`)}
                </Text>
                <View style={styles.tagRow}>
                  <HubTag label={t('hub.modules.state.premium')} tone="gold" />
                </View>
              </View>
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

            <Text style={styles.body}>{t(moduleTextKey(shown, `profile.modules.${shown}Desc`))}</Text>

            <Pressable
              onPress={onSeePremium}
              style={({ pressed }) => [styles.cta, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t('hub.preview.cta')}
            >
              <LinearGradient
                colors={tokens.gradient.coinBtn}
                locations={tokens.gradient.coinBtnLocations}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <Text style={styles.ctaText}>{t('hub.preview.cta')}</Text>
            </Pressable>
          </View>
        ) : null}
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
    backgroundColor: tokens.bg.surface,
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    padding: tokens.space[5],
    gap: tokens.space[4],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: tokens.space[3],
  },
  badge: {
    width: 40,
    height: 40,
    borderRadius: tokens.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 200, 61, 0.16)',
  },
  headerCol: { flex: 1, minWidth: 0, gap: 6 },
  title: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 18,
    lineHeight: 23,
    color: tokens.text.hi,
  },
  tagRow: { flexDirection: 'row' },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  body: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 14,
    lineHeight: 21,
    color: tokens.text.base,
  },
  // The app's gold button (BuyConfirmModal's primary).
  cta: {
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: tokens.space[3],
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    borderColor: tokens.semantic.coinRim,
    overflow: 'hidden',
  },
  ctaText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 14,
    letterSpacing: 0.4,
    color: tokens.semantic.coinInk,
  },
});
