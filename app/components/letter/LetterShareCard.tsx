import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { PercevaGlyph } from '@/components/PercevaGlyph';
import type { DimensionId } from '@/lib/db/types';
import { LETTER_URL_LABEL, LETTER_YEAR } from '@/lib/letter';
import { tokens } from '@/theme';
import { DIMENSION_META } from '@/theme/dimensions';

/**
 * The card the person shows a witness — a 9:16 story-shaped picture made to
 * be screenshotted, and, in a binary with view-shot (1.5.0 on), captured as
 * a PNG exactly as drawn here (app/carta-cartao.tsx, lib/shareImage.ts).
 *
 * It follows the campaign's first rule (lib/letter.ts): it shows the seal,
 * the AREAS of the wishes and the first step, never a wish's text. The step
 * arrives here already as the catalog practice's own title.
 *
 * Fixed dark artwork on purpose, like a printed card: it does not follow the
 * app theme, so the same picture leaves every phone. Every measure scales
 * with `width`, so the card keeps its proportions on any screen.
 */
export function LetterShareCard({
  width,
  title,
  areas,
  sealedLabel,
  stepLabel,
  step,
  ask,
}: {
  width: number;
  /** "Guardei 3 desejos". */
  title: string;
  /** One row per wish: its area's id and name. */
  areas: { dim: DimensionId; label: string }[];
  /** "lacrado até 31/12/2027", under each area. */
  sealedLabel: string;
  /** "MEU PRIMEIRO PASSO". */
  stepLabel: string;
  /** The first step (catalog title + cadence), or null when none was chosen. */
  step: { title: string; cadence: string } | null;
  /** "Me cobra em fevereiro?". */
  ask: string;
}) {
  const u = width / 320; // the mock was drawn on a 320-wide card
  const height = (width * 16) / 9;

  return (
    <View style={[styles.card, { width, height, borderRadius: 22 * u, padding: 22 * u }]}>
      <LinearGradient
        colors={['#2B1F73', '#17123D', '#0A0E26']}
        locations={[0, 0.55, 1]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {/* A faint engraved glyph, bottom right, like the Vault cards. */}
      <View style={[styles.engraving, { right: -60 * u, bottom: -50 * u }]}>
        <PercevaGlyph size={260 * u} idSuffix="letter-card-bg" />
      </View>

      <Text style={[styles.year, { fontSize: 84 * u, lineHeight: 88 * u }]}>{LETTER_YEAR}</Text>
      <Text style={[styles.title, { fontSize: 23 * u, lineHeight: 29 * u, marginTop: 4 * u }]}>
        {title}
      </Text>

      <View style={{ gap: 10 * u, marginTop: 22 * u }}>
        {areas.map((area, i) => (
          <View
            key={`${area.dim}-${i}`}
            style={[styles.area, { gap: 10 * u, padding: 11 * u, borderRadius: 14 * u }]}
          >
            <View
              style={[
                styles.lock,
                {
                  width: 30 * u,
                  height: 30 * u,
                  borderRadius: 15 * u,
                  backgroundColor: DIMENSION_META[area.dim].bg,
                },
              ]}
            >
              <Ionicons name="lock-closed" size={14 * u} color={DIMENSION_META[area.dim].color} />
            </View>
            <View style={styles.areaCol}>
              <Text style={[styles.areaName, { fontSize: 15 * u, lineHeight: 19 * u }]} numberOfLines={1}>
                {area.label}
              </Text>
              <Text style={[styles.areaSeal, { fontSize: 11 * u, lineHeight: 15 * u }]} numberOfLines={1}>
                {sealedLabel}
              </Text>
            </View>
          </View>
        ))}
      </View>

      {step ? (
        <View style={[styles.step, { marginTop: 16 * u, padding: 13 * u, borderRadius: 14 * u, gap: 3 * u }]}>
          <Text style={[styles.stepLabel, { fontSize: 10.5 * u, lineHeight: 14 * u }]}>{stepLabel}</Text>
          <Text style={[styles.stepTitle, { fontSize: 16 * u, lineHeight: 21 * u }]}>{step.title}</Text>
          <Text style={[styles.stepCadence, { fontSize: 12 * u, lineHeight: 16 * u }]}>{step.cadence}</Text>
        </View>
      ) : null}

      <View style={styles.spacer} />

      <View style={[styles.foot, { gap: 10 * u }]}>
        <View style={styles.footCol}>
          <Text style={[styles.ask, { fontSize: 17 * u, lineHeight: 22 * u }]}>{ask}</Text>
          <Text style={[styles.url, { fontSize: 14 * u, lineHeight: 19 * u }]}>{LETTER_URL_LABEL}</Text>
        </View>
        <PercevaGlyph size={40 * u} bare={false} palette="gilded" idSuffix="letter-card-mark" />
      </View>
    </View>
  );
}

const GOLD = tokens.semantic.coin;
const INK = '#F4F5FF';
const INK_MID = '#B4B9E6';

const styles = StyleSheet.create({
  card: { overflow: 'hidden', backgroundColor: '#0A0E26' },
  engraving: { position: 'absolute', opacity: 0.07 },
  year: { fontFamily: 'Manrope_800ExtraBold', color: GOLD, letterSpacing: -3 },
  title: { fontFamily: 'Manrope_800ExtraBold', color: INK },
  area: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
  },
  lock: { alignItems: 'center', justifyContent: 'center' },
  areaCol: { flex: 1, minWidth: 0 },
  areaName: { fontFamily: 'Manrope_800ExtraBold', color: INK },
  areaSeal: { fontFamily: 'Manrope_600SemiBold', color: INK_MID },
  step: {
    backgroundColor: 'rgba(255, 200, 61, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 200, 61, 0.5)',
  },
  stepLabel: {
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: tokens.semantic.coin2,
  },
  stepTitle: { fontFamily: 'Manrope_800ExtraBold', color: INK },
  stepCadence: { fontFamily: 'Manrope_600SemiBold', color: INK_MID },
  spacer: { flex: 1 },
  foot: { flexDirection: 'row', alignItems: 'flex-end' },
  footCol: { flex: 1, minWidth: 0 },
  ask: { fontFamily: 'Manrope_800ExtraBold', color: INK },
  url: { fontFamily: 'Manrope_800ExtraBold', color: tokens.semantic.coin2 },
});
