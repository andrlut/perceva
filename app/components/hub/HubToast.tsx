import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, useReducedMotion } from 'react-native-reanimated';

import { tokens } from '@/theme';

/**
 * The floating notice of the Módulos tab — "Módulo Missões ligado" with
 * "Desfazer" — sitting just above the bottom bar. Switching a module on is
 * one tap with no confirmation, so the way back has to be right there for
 * the few seconds the notice lives (the screen owns the timer).
 *
 * `tone: 'error'` is the same strip without the action: the switch did not
 * go through (no network) and the card already went back to "ligar".
 *
 * The parent mounts it only while there is something to say; it fades in
 * and out by itself (no motion under reduced motion). Announced politely to
 * screen readers. The strip never blocks the screen: only itself takes
 * touches.
 */
export function HubToast({
  message,
  tone = 'ok',
  actionLabel,
  onAction,
  bottom,
}: {
  message: string;
  tone?: 'ok' | 'error';
  actionLabel?: string;
  onAction?: () => void;
  /** Distance from the screen's bottom edge (the bar's clearance). */
  bottom: number;
}) {
  const reduce = useReducedMotion();
  const ok = tone === 'ok';
  // accessibilityLiveRegion is Android-only: on iOS the notice is announced
  // by hand (announcing on Android too would say it twice).
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    AccessibilityInfo.announceForAccessibility(
      actionLabel ? `${message}. ${actionLabel}` : message,
    );
  }, [message, actionLabel]);
  return (
    <View style={[styles.wrap, { bottom }]}>
      <Animated.View
        entering={reduce ? undefined : FadeInDown.duration(tokens.motion.dur)}
        exiting={reduce ? undefined : FadeOutDown.duration(tokens.motion.durFast)}
        style={styles.toast}
        accessibilityLiveRegion="polite"
      >
        <Ionicons
          name={ok ? 'checkmark-circle' : 'alert-circle'}
          size={18}
          color={ok ? tokens.semantic.xp : tokens.semantic.warn}
        />
        <Text style={styles.message} numberOfLines={2}>
          {message}
        </Text>
        {actionLabel && onAction ? (
          <Pressable
            onPress={onAction}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.actionText}>{actionLabel}</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // box-none: the gutters around the strip let touches through.
  wrap: {
    position: 'absolute',
    left: tokens.space[4],
    right: tokens.space[4],
    pointerEvents: 'box-none',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
    minHeight: 48,
    paddingLeft: tokens.space[3],
    paddingRight: tokens.space[1],
    paddingVertical: tokens.space[1],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.surface2,
    ...tokens.shadow.deep,
  },
  message: {
    flex: 1,
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.hi,
    paddingVertical: tokens.space[2],
  },
  action: {
    minHeight: 40,
    minWidth: 40,
    paddingHorizontal: tokens.space[3],
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 13,
    color: tokens.brand.violet2,
  },
});
