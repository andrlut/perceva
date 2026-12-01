import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { LetterShareCard } from '@/components/letter/LetterShareCard';
import { useLetterPublic } from '@/components/letter/useLetterPublic';
import { track } from '@/lib/analytics';
import { useYearLetter } from '@/lib/api/yearLetter';
import { useT } from '@/lib/i18n';
import { LETTER_YEAR } from '@/lib/letter';
import { tokens } from '@/theme';

/**
 * The letter's card, full screen — made to be screenshotted and sent to one
 * person (the app hands out no image before the 1.5.0 build; lib/letter.ts).
 *
 * A tap on the card hides everything else (the close button, the hint and
 * the invitation button), so the screenshot is the card alone; another tap
 * brings it back. Black around the card on purpose: it is a picture, not a
 * themed screen.
 */

/** Room kept for the close row above and the action row below the card. */
const CHROME_TOP = 52;
const CHROME_BOTTOM = 112;
const SIDE = 20;

export default function LetterCardScreen() {
  const router = useRouter();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const letter = useYearLetter(LETTER_YEAR);
  const shared = useLetterPublic(letter.data);
  const [bare, setBare] = useState(false);

  useEffect(() => {
    track('letter_card_opened', { year: LETTER_YEAR });
  }, []);

  // No letter (deleted elsewhere, or opened by hand): nothing to draw.
  const missing = letter.isSuccess && letter.data == null;
  useEffect(() => {
    if (missing) router.replace('/carta');
  }, [missing, router]);

  // The widest 9:16 card that fits between the two chrome rows.
  const availH = winH - insets.top - insets.bottom - CHROME_TOP - CHROME_BOTTOM;
  const width = Math.max(200, Math.min(winW - SIDE * 2, (availH * 9) / 16, 420));

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/carta');
  };

  const invite = async () => {
    if (!shared?.ready) return;
    Haptics.selectionAsync().catch(() => {});
    try {
      const result = await Share.share({ message: shared.message });
      if (result.action !== Share.dismissedAction) {
        track('letter_shared', { year: LETTER_YEAR, step: shared.step != null });
      }
    } catch {
      // the share sheet could not open: nothing to undo
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={[styles.top, bare && styles.hidden]} pointerEvents={bare ? 'none' : 'auto'}>
        <Pressable
          onPress={close}
          hitSlop={10}
          style={({ pressed }) => [styles.close, pressed && { opacity: 0.6 }]}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        >
          <Ionicons name="close" size={22} color="#F4F5FF" />
        </Pressable>
      </View>

      <View style={styles.stage}>
        {shared?.ready ? (
          <Pressable
            onPress={() => setBare((b) => !b)}
            accessibilityRole="button"
            accessibilityLabel={t(bare ? 'letter.cardScreen.showA11y' : 'letter.cardScreen.hideA11y')}
          >
            <LetterShareCard
              width={width}
              title={t('letter.card.title', { count: shared.count })}
              areas={shared.areas}
              sealedLabel={t('letter.card.sealed')}
              stepLabel={t('letter.card.stepLabel')}
              step={shared.step}
              ask={t('letter.card.ask')}
            />
          </Pressable>
        ) : (
          <ActivityIndicator color={tokens.semantic.coin} />
        )}
      </View>

      <View style={[styles.bottom, bare && styles.hidden]} pointerEvents={bare ? 'none' : 'auto'}>
        <Text style={styles.hint}>{t('letter.cardScreen.hint')}</Text>
        <Pressable
          onPress={invite}
          style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          <Ionicons name="person-add-outline" size={18} color={tokens.semantic.coinInk} />
          <Text style={styles.btnText}>{t('letter.cardScreen.invite')}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000000' },
  top: { height: CHROME_TOP, justifyContent: 'center', paddingHorizontal: 12 },
  close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bottom: {
    height: CHROME_BOTTOM,
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: SIDE,
  },
  hidden: { opacity: 0 },
  hint: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 12.5,
    lineHeight: 17,
    color: '#B4B9E6',
    textAlign: 'center',
  },
  btn: {
    height: 50,
    borderRadius: tokens.radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: tokens.semantic.coin,
  },
  btnText: { fontFamily: 'Manrope_800ExtraBold', fontSize: 15, color: tokens.semantic.coinInk },
});
