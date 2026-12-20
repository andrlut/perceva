import type { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  ONB_BTN_GAP,
  OnbPrimaryButton,
  OnbSecondaryButton,
  OnbTextButton,
} from '@/components/tour/OnboardingKit';
import { ARRIVAL_GUARD_MS } from '@/lib/onboarding/nav';
import { tokens } from '@/theme';

interface Props {
  primary: {
    label: string;
    onPress: () => void;
    disabled?: boolean;
    busy?: boolean;
    /** Defaults to the kit's forward arrow. */
    icon?: keyof typeof Ionicons.glyphMap;
  };
  secondary?: { label: string; onPress: () => void; disabled?: boolean; busy?: boolean };
  link?: { label: string; onPress: () => void };
  /** Small text right under the primary button. */
  note?: string;
  /** Small text right over the primary button. */
  noteAbove?: string;
}

/**
 * The buttons of a screen, stacked: primary, then the optional secondary,
 * then the optional text link. The buttons are the tour kit's, unstyled here
 * (they are shared with the unlock doors).
 */
export function OnbFooter({ primary, secondary, link, note, noteAbove }: Props) {
  const focusedAt = useRef(0);
  useFocusEffect(
    useCallback(() => {
      focusedAt.current = Date.now();
    }, []),
  );

  const { onPress, busy = false, disabled = false } = primary;
  // Every screen's primary button sits at the same place, so the second tap
  // of a double tap would land on the next screen's button: presses this soon
  // after the screen takes focus are dropped.
  const pressPrimary = useCallback(() => {
    if (Date.now() - focusedAt.current < ARRIVAL_GUARD_MS) return;
    onPress();
  }, [onPress]);

  return (
    <View style={styles.root}>
      {noteAbove ? <Text style={styles.note}>{noteAbove}</Text> : null}
      <OnbPrimaryButton
        label={primary.label}
        icon={primary.icon}
        onPress={pressPrimary}
        // A busy button must not fire twice; the kit only dims on `disabled`.
        disabled={disabled || busy}
        busy={busy}
      />
      {note ? <Text style={styles.note}>{note}</Text> : null}
      {secondary ? (
        <OnbSecondaryButton
          label={secondary.label}
          onPress={secondary.onPress}
          disabled={(secondary.disabled ?? false) || (secondary.busy ?? false)}
          busy={secondary.busy}
        />
      ) : null}
      {link ? <OnbTextButton label={link.label} onPress={link.onPress} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignSelf: 'stretch',
    gap: ONB_BTN_GAP,
  },
  note: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
    textAlign: 'center',
  },
});
