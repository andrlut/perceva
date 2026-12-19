import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useT } from '@/lib/i18n';
import type { ScreenId } from '@/lib/onboarding/core/types';
import { tokens } from '@/theme';

/**
 * Error boundary of the new onboarding's routes.
 *
 * Unlike the tour's boundary it stamps nothing and goes nowhere: the answers
 * live in the draft on the phone, and leaving the flow from here would lose
 * the person's place. It only offers to draw the screen again. Built from
 * plain views on purpose, so it does not depend on what may have failed.
 */
export function OnbErrorBoundary({
  screen,
  error,
  retry,
}: ErrorBoundaryProps & { screen: ScreenId }) {
  const { t } = useT();

  useEffect(() => {
    console.warn(`[onboarding] ${screen} screen failed:`, error);
  }, [screen, error]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.body}>
        <Text style={styles.title} accessibilityRole="header">
          {t('tour.errors.screenTitle')}
        </Text>
        <Pressable
          onPress={() => {
            void retry();
          }}
          style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.btnText}>{t('common.retry')}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space[5],
    paddingHorizontal: tokens.space[6],
  },
  title: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 20,
    color: tokens.text.hi,
    textAlign: 'center',
  },
  btn: {
    minHeight: 50,
    paddingHorizontal: tokens.space[6],
    justifyContent: 'center',
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.semantic.coin,
  },
  pressed: {
    opacity: 0.85,
  },
  btnText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 15,
    color: tokens.semantic.coinInk,
  },
});
