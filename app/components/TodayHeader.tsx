import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { CoinIcon } from '@/components/CoinIcon';
import { ScreenGearButton } from '@/components/guide/ScreenGearButton';
import { ScreenInfoButton } from '@/components/guide/ScreenInfoButton';
import { MoodFace } from '@/components/mood/MoodFace';
import { useT } from '@/lib/i18n';
import { NAV_V2_ENABLED } from '@/lib/nav';
import { tokens } from '@/theme';

interface Props {
  /** Big headline: weekday word, e.g. "Sunday,". */
  weekdayLabel: string;
  /** Big headline: month + day, e.g. "May 24". Drawn in violet with a glow. */
  monthDayLabel: string;
  /** XP earned on the selected day. `null` = still loading — the stat row is
   *  hidden so it never flashes "+0". */
  xpOfDay: number | null;
  /** Only used to pick the a11y wording ("today" vs "on this day"). */
  isToday: boolean;
  /** Step to the previous day. */
  onPrevDay: () => void;
  /** Step to the next day (no-op past today). */
  onNextDay: () => void;
  /** False when the selected day IS today — the next arrow greys out. */
  canGoNext: boolean;
  /** Provided only when a past day is selected → the "Hoje" pill next to
   *  the arrows jumps straight back to today. */
  onResetToday?: () => void;
  /** Tapping the date opens the calendar (History). */
  onDate: () => void;
  /** Coins earned on the selected day; `null` while loading (like xpOfDay). */
  coinsOfDay: number | null;
  /** The day's mood (1..5), or null when not logged yet. */
  mood: 1 | 2 | 3 | 4 | 5 | null;
  /** The mood shortcut on the right of the stat row — opens the check-in. */
  onMood: () => void;
  /** The (i) in the top-right corner — how the screen works. */
  onInfo: () => void;
  /** Menu v2: the gold Recompensas pill, pinned to the right end of the stat
   *  row. It carries the coin balance and the day's gain, so the bare coin
   *  figure is not drawn beside it (two gold numbers read as one twice). */
  pill?: ReactNode;
}

/**
 * Header for the V3 Tasks home / day-view.
 *
 *   Row 1: ‹ Segunda, Jul 27 ›                              (i)
 *   Row 2: ⚡ 240   🪙 240   ☺
 *
 * Menu v2 (lib/nav.ts) adds the gear beside the (i) and the Recompensas
 * pill at the right end of row 2, in place of the bare coin figure:
 *
 *   Row 1: ‹ Segunda, Jul 27 ›                          (i) (gear)
 *   Row 2: ⚡ 240   ☺                              [🎁 142 +20 ›]
 *
 * Row 2 is the day's three marks, always in view, one after the other from
 * the left edge (XP, coins, mood) with a roomy fixed gap — spread across
 * the width they read too far apart (owner, 2026-10-03). Glyph + bare
 * number, no "+" and no unit;
 * every glyph and figure is centered on one line (includeFontPadding off,
 * so Android's font padding does not drop the number below its icon). The
 * mood third is always the level-4 face: dashed grey until the day is
 * logged, then that day's own face in color. Tapping it opens the check-in
 * for the selected day.
 *
 * The date is the day selector: the arrows hug the date string (the next
 * arrow sits right after it, not at the screen edge), and the back arrow's
 * glyph lines up with the left edge of everything below it. Tapping the
 * date opens the calendar (Onboarding simples, 2026-11: the calendar lost
 * its floating button); on a past day a small "Hoje" pill after the arrows
 * jumps back to today. The freed top-right corner holds the screen's (i),
 * the same 40px chip as the other screens. Swiping the top of the screen
 * flips Hoje ↔ Todas (the host owns that gesture).
 */
export function TodayHeader({
  weekdayLabel,
  monthDayLabel,
  xpOfDay,
  isToday,
  onPrevDay,
  onNextDay,
  canGoNext,
  onResetToday,
  onDate,
  coinsOfDay,
  mood,
  onMood,
  onInfo,
  pill,
}: Props) {
  const { t } = useT();
  const { width } = useWindowDimensions();

  // Menu v2, past day on a narrow phone: the "Hoje" pill and the gear share
  // this row and the date keeps ~149px of a 360dp screen. "Segunda, 30 de
  // nov" needs ~225px, so even at the 80% floor it still cut the day number
  // ("Segunda, 3…"). There the weekday goes to its first three letters
  // ("Seg, 30 de nov"), which fits once shrunk. Today's row (no pill) always
  // fitted. Slicing is safe for both languages: every pt and en weekday
  // abbreviates to its first three.
  //
  // Why 410: measured with the header's own font over every date from 2026
  // to 2032, in both languages, at the 80% floor. The short form never cuts
  // from 360dp up. The full form still cuts below 410: a few pt dates at
  // 392/393 ("Domingo, 30 de mar") and the en "Wednesday, …" ones up to
  // ~404 (the en "Today" pill is wider too). From 410 up nothing cuts. It
  // is arithmetic, not a device test, and assumes the system font at its
  // normal size.
  const shortWeekday = NAV_V2_ENABLED && onResetToday != null && width < 410;
  const weekday = shortWeekday
    ? `${weekdayLabel.replace(/,$/, '').slice(0, 3)},`
    : weekdayLabel;

  return (
    <View style={styles.wrap}>
      <View style={styles.dateRow}>
        <Pressable
          onPress={onPrevDay}
          hitSlop={10}
          style={({ pressed }) => [styles.arrowBtn, styles.arrowPrev, pressed && { opacity: 0.5 }]}
          accessibilityRole="button"
          accessibilityLabel={t('home.dayNav.prev')}
        >
          <Ionicons name="chevron-back" size={22} color={tokens.text.hi} />
        </Pressable>

        <Pressable
          onPress={onDate}
          style={styles.headlineWrap}
          accessibilityRole="button"
          // The full date for a screen reader, whatever the row had room for.
          accessibilityLabel={`${weekdayLabel} ${monthDayLabel}`}
          accessibilityHint={t('home.dayNav.calendarA11y')}
        >
          {/* Menu v2: the gear took 32px from this row. On a 360dp phone the
              longest dates ("Segunda, 30 de nov") no longer fit, and on a
              past day the "Hoje" pill squeezed the day number out — the date
              shrinks (down to 80%) before it ever truncates. */}
          <Text
            style={styles.headline}
            numberOfLines={1}
            adjustsFontSizeToFit={NAV_V2_ENABLED}
            minimumFontScale={0.8}
          >
            {weekday}{' '}
            <Text style={styles.headlineNum}>{monthDayLabel}</Text>
          </Text>
        </Pressable>

        <Pressable
          onPress={onNextDay}
          disabled={!canGoNext}
          hitSlop={10}
          style={({ pressed }) => [
            styles.arrowBtn,
            pressed && canGoNext && { opacity: 0.5 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={t('home.dayNav.next')}
        >
          <Ionicons
            name="chevron-forward"
            size={22}
            color={canGoNext ? tokens.text.hi : tokens.text.faint}
          />
        </Pressable>

        {onResetToday ? (
          <Pressable
            onPress={onResetToday}
            hitSlop={8}
            style={({ pressed }) => [styles.todayPill, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={t('home.dayNav.backToTodayA11y')}
          >
            <Text style={styles.todayPillText}>{t('home.dayNav.today')}</Text>
          </Pressable>
        ) : null}

        <View style={styles.spacer} />

        {/* Just the glyph, no chip around it (owner, 2026-10-03) — the
            same ScreenInfoButton every main tab uses. */}
        <ScreenInfoButton onPress={onInfo} a11yLabel={t('home.help.a11y')} />
        {/* Menu v2: Ajustes left the bar — its door is this gear, and the
            mandatory help module's first step spotlights it here. Renders
            nothing while v2 is off. */}
        <ScreenGearButton tourTarget />
      </View>

      <View style={styles.statsRow}>
        <View
          style={styles.third}
          accessible
          accessibilityRole="text"
          accessibilityLabel={`${xpOfDay ?? 0} XP ${
            isToday ? t('home.xpHero.today') : t('home.xpHero.thatDay')
          }`}
        >
          {xpOfDay !== null && (
            <>
              <Ionicons
                name="flash"
                size={GLYPH}
                color={xpOfDay > 0 ? tokens.semantic.xp : tokens.text.dim}
              />
              <Text style={[styles.num, styles.xpNum, xpOfDay === 0 && styles.zero]}>
                {xpOfDay}
              </Text>
            </>
          )}
        </View>

        {pill == null && (
          <View
            style={styles.third}
            accessible
            accessibilityRole="text"
            accessibilityLabel={t('home.coinsOfDayA11y', { count: coinsOfDay ?? 0 })}
          >
            {coinsOfDay !== null && (
              <>
                <CoinIcon size={GLYPH} />
                <Text style={[styles.num, styles.coinNum, coinsOfDay === 0 && styles.zero]}>
                  {coinsOfDay}
                </Text>
              </>
            )}
          </View>
        )}

        <View style={styles.third}>
          <Pressable
            onPress={onMood}
            hitSlop={10}
            style={({ pressed }) => [styles.moodBtn, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={
              mood ? t('home.moodShortcut.editA11y') : t('home.moodShortcut.logA11y')
            }
          >
            {mood ? (
              <MoodFace value={mood} size={FACE} active />
            ) : (
              <MoodFace value={4} size={FACE} ghost />
            )}
          </Pressable>
        </View>

        {pill != null && (
          <>
            <View style={styles.pillSpacer} />
            {pill}
          </>
        )}
      </View>
    </View>
  );
}

/** Icon size of the XP and coin thirds; the face is drawn a touch larger so
 *  its disc reads the same height as glyph + figure. */
const GLYPH = 22;
const FACE = 28;

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[2],
    paddingBottom: tokens.space[2],
    gap: 10,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  arrowBtn: {
    width: 28,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The chevron's stroke starts ~6px inside its 22px box: pull the button
  // left by that much so the glyph lines up with the content edge below.
  arrowPrev: {
    alignItems: 'flex-start',
    marginLeft: -6,
  },
  headlineWrap: {
    flexShrink: 1,
  },
  headline: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 24,
    lineHeight: 28,
    color: tokens.text.hi,
    letterSpacing: -0.3,
  },
  headlineNum: {
    color: tokens.brand.violet2,
    textShadowColor: 'rgba(155,130,255,0.35)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 12,
  },
  spacer: {
    flex: 1,
    minWidth: tokens.space[2],
  },
  todayPill: {
    marginLeft: tokens.space[2],
    paddingHorizontal: 10,
    height: 26,
    justifyContent: 'center',
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(155, 130, 255, 0.45)',
    backgroundColor: 'rgba(123, 92, 255, 0.14)',
  },
  todayPillText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 12,
    color: tokens.brand.violet2,
  },
  // Glyph only — a 40px target, no fill.
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 32,
    gap: tokens.space[6],
  },
  third: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  num: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: -0.4,
    includeFontPadding: false,
    textAlignVertical: 'center',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 12,
  },
  xpNum: {
    color: tokens.semantic.xp,
    textShadowColor: tokens.semantic.xpGlow,
  },
  coinNum: {
    color: tokens.semantic.coinLight,
    textShadowColor: tokens.semantic.coinGlow,
  },
  zero: {
    color: tokens.text.dim,
    textShadowColor: 'transparent',
    textShadowRadius: 0,
  },
  moodBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Pushes the pill to the row's right end; the marks stay left-packed.
  pillSpacer: { flex: 1 },
});
