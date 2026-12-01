import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tokens } from '@/theme';

/**
 * The one card of the Módulos tab. Every tile on the screen is this
 * component — Recompensas, Sua IA, Juntos and each module — so siblings
 * share one anatomy by construction:
 *
 *   ┌───────────────────────┐
 *   │ icon            (tag) │   icon: same corner, same size
 *   │ Name                  │
 *   │ one line of state     │   a live number, or what it does
 *   └───────────────────────┘
 *
 * What varies is carried by three small things, never by layout:
 *   tone    the domain colour of the glyph and the rim (gold = coins and
 *           rewards, violet = the brand and its modules, neutral = locked)
 *   tag     the state pill in the corner ("ligado", "ligar", "Premium",
 *           "1 de 3", "Em breve")
 *   dashed  a dashed rim for what is not on yet (a module to switch on);
 *           `ghost` also drops the fill, for what does not exist yet
 *
 * `line` undefined draws a placeholder bar: the card keeps its size while
 * its number loads. Without `onPress` the card is inert (a guide's replica,
 * or the "em breve" card, which reports itself as disabled).
 */

export type HubTone = 'gold' | 'violet' | 'neutral';
export type HubTagTone = 'on' | 'gold' | 'neutral';

type IconName = keyof typeof Ionicons.glyphMap;

const TONE_COLOR: Record<HubTone, string> = {
  gold: tokens.semantic.coin,
  violet: tokens.brand.violet2,
  neutral: tokens.text.mid,
};

const TAG_BG: Record<HubTagTone, string> = {
  on: 'rgba(61, 214, 140, 0.20)',
  gold: 'rgba(255, 200, 61, 0.18)',
  neutral: 'rgba(255, 255, 255, 0.08)',
};

const TAG_INK: Record<HubTagTone, string> = {
  on: tokens.semantic.xp,
  // coinLight is the app's gold INK; coin2 is a fill and washes out on the
  // light theme.
  gold: tokens.semantic.coinLight,
  neutral: tokens.text.mid,
};

/** The state pill. Exported for the module preview sheet's header. */
export function HubTag({ label, tone }: { label: string; tone: HubTagTone }) {
  return (
    <View style={[styles.tag, { backgroundColor: TAG_BG[tone] }]}>
      <Text style={[styles.tagText, { color: TAG_INK[tone] }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export interface HubCardProps {
  icon: IconName;
  tone?: HubTone;
  name: string;
  /** The state line. Undefined = still loading (placeholder bar). */
  line?: string;
  tag?: { label: string; tone: HubTagTone };
  dashed?: boolean;
  ghost?: boolean;
  onPress?: () => void;
  /** Inert AND announced as unavailable (the "em breve" card). */
  disabled?: boolean;
  /** What the tap does, for screen readers ("Liga Missões"). */
  a11yHint?: string;
}

export function HubCard({
  icon,
  tone = 'violet',
  name,
  line,
  tag,
  dashed = false,
  ghost = false,
  onPress,
  disabled = false,
  a11yHint,
}: HubCardProps) {
  const loading = line === undefined;
  const muted = dashed || ghost;
  const a11yLabel = [name, tag?.label, line].filter(Boolean).join('. ');

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityHint={a11yHint}
      accessibilityState={{ disabled, busy: loading }}
      style={({ pressed }) => [
        styles.card,
        tone === 'gold' && !muted && styles.cardGold,
        dashed && styles.cardDashed,
        ghost && styles.cardGhost,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.top}>
        <Ionicons name={icon} size={22} color={muted ? tokens.text.mid : TONE_COLOR[tone]} />
        {tag ? <HubTag label={tag.label} tone={tag.tone} /> : null}
      </View>
      <Text style={[styles.name, ghost && styles.nameGhost]} numberOfLines={2}>
        {name}
      </Text>
      {loading ? (
        <View style={styles.lineBar} />
      ) : (
        <Text style={styles.line} numberOfLines={2}>
          {line}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // flexGrow (not flex: 1): inside a grid cell the card fills the row's
  // height, so two neighbours always match; alone in a guide it keeps its
  // content height.
  card: {
    flexGrow: 1,
    minHeight: 104,
    padding: tokens.space[3],
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
  },
  cardGold: { borderColor: tokens.semantic.coinRim },
  cardDashed: { borderStyle: 'dashed' },
  cardGhost: { borderStyle: 'dashed', backgroundColor: 'transparent' },
  pressed: { opacity: 0.85 },
  // A fixed-height row, so the glyph sits in the same place with or
  // without a tag beside it.
  top: {
    height: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.space[2],
    marginBottom: tokens.space[2],
  },
  tag: {
    flexShrink: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: tokens.radius.pill,
  },
  tagText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.2,
  },
  name: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 14,
    lineHeight: 18,
    color: tokens.text.hi,
  },
  nameGhost: { color: tokens.text.mid },
  line: {
    ...tokens.type.caption,
    fontFamily: 'Manrope_500Medium',
    color: tokens.text.mid,
    marginTop: 2,
  },
  // Stands in for one line of text (12/16) while the number loads.
  lineBar: {
    width: '70%',
    height: 8,
    marginTop: 6,
    marginBottom: 4,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.border.strong,
  },
});
