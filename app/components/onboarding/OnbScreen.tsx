import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenBackground } from '@/components/ScreenBackground';
import {
  ONB_PAGE_TOP,
  ONB_TOPBAR_H,
  OnbSubtitle,
  OnbTitle,
} from '@/components/tour/OnboardingKit';
import { useT } from '@/lib/i18n';
import type { ScreenId } from '@/lib/onboarding/core/types';
import { useKeyboardHeight } from '@/lib/use-keyboard-height';
import { tokens } from '@/theme';

import { OnbProgress } from './OnbProgress';

const BACK = 44;

interface Props {
  /** Decides the progress shown in the top bar (none on `welcome`). */
  screen: ScreenId;
  title?: string;
  /** The one line under the title. */
  lead?: string;
  /** Small line over the title, read before it. */
  eyebrow?: string;
  /** A function shows the back arrow; null or nothing hides it. */
  onBack?: (() => void) | null;
  /** Fixed under the content, usually an `OnbFooter`. null = no footer. */
  footer: ReactNode;
  /** Content scrolls (default). false = the screen lays out its own fixed content. */
  scroll?: boolean;
  /** The screen has a text field: the footer rides above the keyboard. */
  keyboard?: boolean;
  /** Soft gold halo at the top of the background. */
  halo?: boolean;
  children?: ReactNode;
}

/**
 * The skeleton every screen of the new onboarding is built on: top bar (back
 * arrow, progress), scrolling content that opens with the title, and a footer
 * that stays put.
 */
export function OnbScreen({
  screen,
  title,
  lead,
  eyebrow,
  onBack,
  footer,
  scroll = true,
  keyboard = false,
  halo = false,
  children,
}: Props) {
  const { t } = useT();
  // Under a bottom-edge SafeAreaView the raw height is the right lift (see the hook).
  const keyboardHeight = useKeyboardHeight();
  const lift = keyboard ? keyboardHeight : 0;

  const header =
    eyebrow || title || lead ? (
      <View style={styles.header}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        {title ? <OnbTitle>{title}</OnbTitle> : null}
        {lead ? <OnbSubtitle>{lead}</OnbSubtitle> : null}
      </View>
    ) : null;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScreenBackground withGoldHalo={halo}>
        <View style={styles.topBar}>
          <View style={styles.side}>
            {typeof onBack === 'function' ? (
              <Pressable
                onPress={onBack}
                accessibilityRole="button"
                accessibilityLabel={t('onboarding.shared.back')}
                style={({ pressed }) => [styles.back, pressed && styles.pressed]}
              >
                <Ionicons name="chevron-back" size={24} color={tokens.text.hi} />
              </Pressable>
            ) : null}
          </View>
          <View style={styles.middle}>
            <OnbProgress screen={screen} />
          </View>
          <View style={styles.side} />
        </View>

        <View style={[styles.body, lift > 0 ? { paddingBottom: lift } : null]}>
          {scroll ? (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {header}
              {children}
            </ScrollView>
          ) : (
            <View style={[styles.scroll, styles.content]}>
              {header}
              {children}
            </View>
          )}
          {footer != null && footer !== false ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </ScreenBackground>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: tokens.bg.deep,
  },
  topBar: {
    minHeight: ONB_TOPBAR_H,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: tokens.space[2],
  },
  side: {
    width: BACK,
  },
  back: {
    width: BACK,
    height: BACK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  middle: {
    flex: 1,
    paddingHorizontal: tokens.space[2],
  },
  body: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: tokens.space[5],
    paddingTop: ONB_PAGE_TOP,
    paddingBottom: tokens.space[6],
    gap: tokens.space[5],
  },
  header: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: tokens.space[2],
  },
  eyebrow: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    textAlign: 'center',
    color: tokens.brand.violet2,
  },
  footer: {
    paddingHorizontal: tokens.space[5],
    paddingTop: tokens.space[3],
    paddingBottom: tokens.space[3],
  },
});
