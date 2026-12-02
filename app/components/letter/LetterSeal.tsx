import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { LETTER_YEAR } from '@/lib/letter';
import { tokens } from '@/theme';

/**
 * The letter's wax seal: a gold coin with the year's two digits. The one
 * image of the campaign — it stands for "kept, and closed" on the sealed
 * screen and on the card the person sends. Decorative: callers label the
 * state in words next to it.
 */
export function LetterSeal({ size = 96 }: { size?: number }) {
  const ring = Math.round(size * 0.78);
  return (
    <View
      style={[styles.halo, { width: size, height: size, borderRadius: size / 2 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <LinearGradient
        colors={tokens.gradient.coinBtn}
        locations={tokens.gradient.coinBtnLocations}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]}
      />
      <View style={[styles.ring, { width: ring, height: ring, borderRadius: ring / 2 }]}>
        <Text style={[styles.year, { fontSize: size * 0.36, lineHeight: size * 0.42 }]}>
          {String(LETTER_YEAR).slice(-2)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  halo: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: tokens.semantic.coin,
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  ring: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(61, 42, 0, 0.35)',
  },
  year: {
    fontFamily: 'Manrope_800ExtraBold',
    color: tokens.semantic.coinInk,
    letterSpacing: -1,
  },
});
