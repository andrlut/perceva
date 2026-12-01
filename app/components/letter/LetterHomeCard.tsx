import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { trackOnce } from '@/lib/analytics';
import { useYearLetter } from '@/lib/api/yearLetter';
import { useT } from '@/lib/i18n';
import { LETTER_YEAR, letterDoors, letterInviteWindow } from '@/lib/letter';
import { tokens } from '@/theme';

import { LetterSeal } from './LetterSeal';

/** Once-ever stamp per campaign: the person closed the card. The Módulos tab
 *  keeps the standing door, so closing it here loses nothing. */
const DISMISSED_KEY = `@perceva/letter_card_dismissed:${LETTER_YEAR}`;

/**
 * The campaign's invitation on Práticas — the top of Hoje, while the window
 * is open and the person has not written a letter (lib/letter.ts decides).
 * One tap opens /carta; the X puts it away for good.
 *
 * `enabled` false keeps it out while a tour owns the screen: the first-run
 * steps point at things on this same list.
 */
export function LetterHomeCard({ enabled = true }: { enabled?: boolean }) {
  const { t } = useT();
  const router = useRouter();
  // Only looked for while the invitation can show at all.
  const letter = useYearLetter(LETTER_YEAR, letterInviteWindow());
  const hasLetter = letter.data === undefined ? null : letter.data != null;
  const invite = letterDoors(hasLetter).invite;
  // null = the stamp has not been read yet: draw nothing until it is.
  const [dismissed, setDismissed] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(DISMISSED_KEY)
      .then((v) => {
        if (alive) setDismissed(v != null);
      })
      .catch(() => {
        if (alive) setDismissed(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const show = enabled && invite && dismissed === false;

  useEffect(() => {
    if (show) void trackOnce(`letter.card.${LETTER_YEAR}`, 'letter_card_seen', { year: LETTER_YEAR });
  }, [show]);

  if (!show) return null;

  const open = () => {
    Haptics.selectionAsync().catch(() => {});
    router.push({ pathname: '/carta', params: { source: 'home' } });
  };

  const dismiss = () => {
    setDismissed(true);
    AsyncStorage.setItem(DISMISSED_KEY, '1').catch(() => {
      // best effort; worst case the card shows again next session
    });
  };

  return (
    <View style={styles.card}>
      <LinearGradient
        colors={tokens.gradient.bankCard}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {/* Two siblings, not a button inside a button: a screen reader reaches
          the X on its own. */}
      <Pressable
        onPress={open}
        style={({ pressed }) => [styles.main, pressed && { opacity: 0.8 }]}
        accessibilityRole="button"
        accessibilityLabel={`${t('letter.home.title')}. ${t('letter.home.line')}`}
      >
        <LetterSeal size={46} />
        <View style={styles.col}>
          <Text style={styles.eyebrow} numberOfLines={1}>
            {t('letter.home.eyebrow')}
          </Text>
          <Text style={styles.title} numberOfLines={1}>
            {t('letter.home.title')}
          </Text>
          <Text style={styles.line} numberOfLines={2}>
            {t('letter.home.line')}
          </Text>
        </View>
      </Pressable>
      <Pressable
        onPress={dismiss}
        // 28px box + 8px hitSlop all around = 44px effective target.
        hitSlop={8}
        style={({ pressed }) => [styles.dismiss, pressed && { opacity: 0.6 }]}
        accessibilityRole="button"
        accessibilityLabel={t('letter.home.dismissA11y')}
      >
        <Ionicons name="close" size={16} color={tokens.text.mid} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  // Same footprint as the other cards at the top of Hoje: space[4] gutters,
  // radius 16.
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
    marginHorizontal: tokens.space[4],
    marginTop: tokens.space[3],
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: tokens.semantic.coinRim,
    backgroundColor: tokens.bg.surface,
    overflow: 'hidden',
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: tokens.space[3] },
  col: { flex: 1, minWidth: 0 },
  eyebrow: {
    ...tokens.type.eyebrow,
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: tokens.semantic.coinLight,
  },
  title: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 16,
    lineHeight: 21,
    color: tokens.text.hi,
    marginTop: 2,
  },
  line: {
    ...tokens.type.caption,
    fontFamily: 'Manrope_500Medium',
    color: tokens.text.mid,
    marginTop: 1,
  },
  dismiss: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
});
