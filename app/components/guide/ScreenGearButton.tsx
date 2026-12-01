import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter, useSegments } from 'expo-router';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { TourTarget } from '@/components/tour/TourTarget';
import { useT } from '@/lib/i18n';
import { NAV_V2_ENABLED, rememberNavOrigin, trackNav } from '@/lib/nav';
import { tokens } from '@/theme';

/**
 * The gear beside a main screen's (i) — menu v2's door to Ajustes, which
 * left the bottom bar (lib/nav.ts). Same anatomy as `ScreenInfoButton`: a
 * bare 24px outline glyph in a 40px touch box, pulled 8px into the right
 * gutter, so the pair reads as one corner on every screen.
 *
 * `tourTarget` makes it the spotlight of the mandatory help module's first
 * step (the id the Ajustes tab used to publish from the bar) — pass it on
 * Práticas only, where that step runs.
 *
 * Renders nothing while menu v2 is off.
 */
export function ScreenGearButton({
  style,
  tourTarget = false,
}: {
  style?: StyleProp<ViewStyle>;
  tourTarget?: boolean;
}) {
  const router = useRouter();
  const segments = useSegments();
  const { t } = useT();
  if (!NAV_V2_ENABLED) return null;

  const button = (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        // Ajustes' own "back" returns to this tab. Inside `(tabs)` the last
        // segment is the tab's route name; Práticas, the index, has none.
        const tab = segments[0] === '(tabs)' ? ((segments as string[])[1] ?? 'index') : 'index';
        rememberNavOrigin('profile', tab);
        trackNav('profile', 'gear');
        router.navigate('/(tabs)/profile');
      }}
      // No slop to the left: the (i) sits 32px away, and a 10px slop there
      // would hand the right third of its glyph to this button.
      hitSlop={{ top: 10, bottom: 10, right: 10, left: 0 }}
      style={({ pressed }) => [
        styles.btn,
        !tourTarget && styles.gutter,
        !tourTarget && style,
        pressed && { opacity: 0.6 },
      ]}
      accessibilityRole="button"
      accessibilityLabel={t('tabs.settings')}
    >
      <Ionicons name="settings-outline" size={23} color={tokens.text.mid} />
    </Pressable>
  );

  if (!tourTarget) return button;
  return (
    // The gutter pull sits on the wrapper here, so the tour's ring is drawn
    // around the glyph's own box and not 8px to its left.
    <TourTarget id="tab.profile" style={[styles.gutter, style]} radius={20}>
      {button}
    </TourTarget>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gutter: { marginRight: -8 },
});
