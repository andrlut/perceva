import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useEffect } from 'react';

import { BonecoFoto } from '@/components/boneco/BonecoFoto';
import { TourTarget } from '@/components/tour/TourTarget';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { trackOnce } from '@/lib/analytics';
import { useBonecoFoto } from '@/lib/boneco/store';
import { useT } from '@/lib/i18n';
import { NAV_VISIBLE_TABS, navActiveTab } from '@/lib/nav';
import { TAB_FEATURE, UNLOCK_GATES_ENABLED, useUnlockStore } from '@/lib/unlock';
import { tokens } from '@/theme';

const TAB_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  index: 'list',
  rewards: 'gift',
  character: 'person',
  learning: 'book',
  profile: 'settings',
  modules: 'grid',
};

const TAB_LABEL_KEYS: Record<string, string> = {
  index: 'tabs.tasks',
  rewards: 'tabs.rewards',
  character: 'tabs.hero',
  learning: 'tabs.learning',
  profile: 'tabs.settings',
  modules: 'tabs.modules',
};

const BAR_HORIZONTAL_MARGIN = 12;
const BAR_HEIGHT = 64;
const INDICATOR_WIDTH = 32;
const INDICATOR_HEIGHT = 3;
/** The boneco's face on Perfil's item: the size of the glyph it replaces,
 *  so the labels of the bar stay on one line. */
const PHOTO_ICON = 22;

export const TAB_BAR_HEIGHT = BAR_HEIGHT;

/**
 * paddingBottom that any tab-screen ScrollView should reserve so its last
 * items don't hide behind the floating glass nav bar. Replicates the bar's
 * own `bottom` formula (`Math.max(insets.bottom, 8)`) and adds the bar
 * height plus 12px of visual breathing room.
 */
export function useBottomNavClearance(): number {
  const insets = useSafeAreaInsets();
  return TAB_BAR_HEIGHT + Math.max(insets.bottom, 8) + 12;
}

/**
 * Padding-bottom to apply on Stack-pushed screens that do NOT render the
 * BottomNavBar but still need breathing room above the Android gesture bar
 * (or iOS home indicator). Equals safe-area inset + a small visual buffer —
 * intentionally smaller than `useBottomNavClearance` because there is no
 * 64px bar to clear.
 *
 * Floor at 32 because Expo Go (and some edge-to-edge configs on Samsung
 * One UI) under-report `insets.bottom` even when the 3-button nav is on
 * screen. 32 is a safe Android 3-button-nav fallback.
 */
export function useBottomSafeClearance(): number {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom, 32) + tokens.space[4];
}

export function BottomNavBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { t } = useT();
  // The bar draws only the routes of the current menu (lib/nav.ts), in the
  // menu's own order — `state.routes` also holds the ones left out of the
  // drawing (v2: Recompensas and Ajustes, still real tab routes), so neither
  // the count nor the indicator can come from the raw route index.
  const visibleRoutes = NAV_VISIBLE_TABS.map((name) =>
    state.routes.find((r) => r.name === name),
  ).filter((r): r is (typeof state.routes)[number] => r != null);
  const focusedRoute = state.routes[state.index];
  // The item to light: the focused route itself, or — while a route left
  // out of the bar is focused — the item it lives under (none for Ajustes).
  const activeName = focusedRoute ? navActiveTab(focusedRoute.name) : null;
  const activeIndex = visibleRoutes.findIndex((r) => r.name === activeName);
  const tabCount = Math.max(visibleRoutes.length, 1);
  const barWidth = screenWidth - BAR_HORIZONTAL_MARGIN * 2;
  // Progressive locks: a locked tab stays in the bar (visible, tappable —
  // the screen itself says what opens it) with a small neutral padlock.
  const unlocked = useUnlockStore((s) => s.unlocked);
  const unlockReady = useUnlockStore((s) => s.status === 'ready');
  const isLockedTab = (name: string) => {
    const feature = TAB_FEATURE[name];
    return UNLOCK_GATES_ENABLED && unlockReady && feature != null && !unlocked[feature];
  };
  const tabWidth = (barWidth - 12) / tabCount; // 6px padding each side inside bar
  // Perfil's icon is the boneco's face once one was saved (null while the
  // boneco is off for this build): a round thumbnail in the glyph's slot.
  const bonecoFoto = useBonecoFoto();

  // Animated indicator position: shared value follows the active tab.
  const indicatorX = useSharedValue(0);

  useEffect(() => {
    // Nothing lit (Ajustes): the indicator stays where it was and fades out.
    if (activeIndex < 0) return;
    const target =
      6 + activeIndex * tabWidth + tabWidth / 2 - INDICATOR_WIDTH / 2;
    indicatorX.value = withSpring(target, { damping: 18, stiffness: 220 });
  }, [activeIndex, tabWidth, indicatorX]);

  const indicatorOpacity = useSharedValue(activeIndex < 0 ? 0 : 1);
  useEffect(() => {
    indicatorOpacity.value = withTiming(activeIndex < 0 ? 0 : 1, { duration: 140 });
  }, [activeIndex, indicatorOpacity]);

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: indicatorOpacity.value,
    transform: [{ translateX: indicatorX.value }],
  }));

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        { bottom: Math.max(insets.bottom, 8) },
      ]}
    >
      <View style={styles.bar}>
        <Animated.View style={[styles.indicator, indicatorStyle]} />

        {visibleRoutes.map((route) => {
          // Lit = this item stands for the focused route (itself, or the
          // hidden route that lives under it). Really focused = the route
          // on screen IS this one; only then is a tap a no-op, so tapping
          // Módulos from Recompensas still goes to Módulos.
          const isFocused = route.name === activeName;
          const isOnScreen = focusedRoute?.key === route.key;
          const iconName = TAB_ICONS[route.name] ?? 'ellipse';
          const labelKey = TAB_LABEL_KEYS[route.name];
          const label = labelKey ? t(labelKey) : route.name;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isOnScreen && !event.defaultPrevented) {
              navigation.navigate(route.name);
              void trackOnce(`tab.${route.name}`, 'tab_first_open', { tab: route.name });
            }
          };

          return (
            // Tour spotlight target — inert outside the tour. The ring
            // renders here (inside the bar) so it glows ABOVE the bar's
            // elevation, where a screen-level overlay couldn't reach.
            <TourTarget
              key={route.key}
              id={`tab.${route.name}`}
              style={styles.tab}
              radius={16}
            >
              <Pressable
                onPress={onPress}
                style={styles.tabInner}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityState={isFocused ? { selected: true } : {}}
                accessibilityLabel={label}
              >
                <View>
                  <BonecoFoto
                    foto={route.name === 'character' ? bonecoFoto : null}
                    size={PHOTO_ICON}
                    ringColor={isFocused ? tokens.brand.violet2 : tokens.text.dim}
                    ringWidth={1.5}
                  >
                    <Ionicons
                      name={iconName}
                      size={22}
                      color={isFocused ? tokens.brand.violet2 : tokens.text.dim}
                    />
                  </BonecoFoto>
                  {isLockedTab(route.name) ? (
                    <View style={styles.lockBadge}>
                      <Ionicons name="lock-closed" size={9} color={tokens.text.mid} />
                    </View>
                  ) : null}
                </View>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                  style={[
                    styles.label,
                    {
                      color: isFocused ? tokens.brand.violet2 : tokens.text.dim,
                      fontFamily: isFocused
                        ? 'Manrope_800ExtraBold'
                        : 'Manrope_600SemiBold',
                    },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            </TourTarget>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  lockBadge: {
    position: 'absolute',
    top: -4,
    right: -7,
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: tokens.bg.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wrap: {
    position: 'absolute',
    left: BAR_HORIZONTAL_MARGIN,
    right: BAR_HORIZONTAL_MARGIN,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: {
    flex: 1,
    height: BAR_HEIGHT,
    borderRadius: 22,
    backgroundColor: tokens.bg.glassStrong,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 16,
  },
  indicator: {
    position: 'absolute',
    top: 4,
    left: 0,
    width: INDICATOR_WIDTH,
    height: INDICATOR_HEIGHT,
    borderRadius: 2,
    backgroundColor: tokens.brand.violet,
    shadowColor: tokens.brand.violet,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 4,
  },
  tab: {
    // Layout shell for the TourTarget wrapper; the Pressable inside
    // (tabInner) fills it so the press area stays the full tab.
    flex: 1,
    height: 52,
  },
  tabInner: {
    flex: 1,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  label: {
    // width: 100% + textAlign center so the label centers inside the tab
    // regardless of how the per-state font weight (ExtraBold vs SemiBold)
    // measures the glyphs. Without this, "Recompensas" (11 chars) renders
    // at slightly different natural widths between states and looks
    // decentralized when toggling focus.
    // Explicit lineHeight too — Manrope_800ExtraBold and Manrope_600SemiBold
    // resolve to slightly different metrics, which shifts the baseline a
    // pixel or two between states.
    width: '100%',
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.2,
    textAlign: 'center',
    includeFontPadding: false,
  },
});
