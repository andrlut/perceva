import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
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
import { imageShareAvailable, shareViewAsImage } from '@/lib/shareImage';
import { tokens } from '@/theme';

/**
 * The letter's card, full screen — made to be screenshotted and sent to one
 * person.
 *
 * A tap on the card hides everything else (the close button, the hint and
 * the buttons), so the screenshot is the card alone; another tap brings it
 * back. Black around the card on purpose: it is a picture, not a themed
 * screen.
 *
 * A binary that carries view-shot and expo-sharing (1.5.0 on) also gets
 * "Compartilhar imagem": a PNG of the card's view ALONE (the buttons sit
 * outside it, so they never enter the picture) handed to the share sheet.
 * It draws the same card, so it carries the same public fields only
 * (useLetterPublic: areas and the catalog step, never a wish's text). Any
 * other binary keeps the screen exactly as it was (lib/shareImage.ts).
 */

/** Room kept for the close row above and the action row below the card. */
const CHROME_TOP = 52;
const CHROME_BOTTOM = 112;
/** One more button (50) and its gap (10), only where the image can be shared. */
const IMAGE_ROW = 60;
const SIDE = 20;
const chromeBottom = CHROME_BOTTOM + (imageShareAvailable ? IMAGE_ROW : 0);

export default function LetterCardScreen() {
  const router = useRouter();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const letter = useYearLetter(LETTER_YEAR);
  const shared = useLetterPublic(letter.data);
  const [bare, setBare] = useState(false);
  const cardRef = useRef<View>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    track('letter_card_opened', { year: LETTER_YEAR });
  }, []);

  // No letter (deleted elsewhere, or opened by hand): nothing to draw.
  const missing = letter.data === null;
  useEffect(() => {
    if (missing) router.replace('/carta');
  }, [missing, router]);

  // The widest 9:16 card that fits between the two chrome rows.
  const availH = winH - insets.top - insets.bottom - CHROME_TOP - chromeBottom;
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

  const shareImage = async () => {
    if (!shared?.ready || imageBusy) return;
    Haptics.selectionAsync().catch(() => {});
    setImageBusy(true);
    setImageFailed(false);
    // Settles once the sheet is up, never on its close (iOS may not report
    // it), so the button can't stay spinning (lib/shareImage.ts).
    const result = await shareViewAsImage(cardRef, {
      dialogTitle: t('letter.cardScreen.shareImage'),
    });
    setImageBusy(false);
    if (result === 'opened') track('letter_card_image_shared', { year: LETTER_YEAR });
    else setImageFailed(true);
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
            {/* What the image captures: this view and nothing outside it. */}
            <View ref={cardRef} collapsable={false} style={styles.capture}>
              <LetterShareCard
                width={width}
                title={t('letter.card.title', { count: shared.count })}
                areas={shared.areas}
                sealedLabel={t('letter.card.sealed')}
                stepLabel={t('letter.card.stepLabel')}
                step={shared.step}
                ask={t('letter.card.ask')}
              />
            </View>
          </Pressable>
        ) : (
          <ActivityIndicator color={tokens.semantic.coin} />
        )}
      </View>

      <View
        style={[styles.bottom, { height: chromeBottom }, bare && styles.hidden]}
        pointerEvents={bare ? 'none' : 'auto'}
      >
        {imageFailed ? (
          <Text style={[styles.hint, styles.fail]} accessibilityLiveRegion="polite">
            {t('letter.cardScreen.imageFailed')}
          </Text>
        ) : (
          <Text style={styles.hint}>{t('letter.cardScreen.hint')}</Text>
        )}
        <Pressable
          onPress={invite}
          style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          <Ionicons name="person-add-outline" size={18} color={tokens.semantic.coinInk} />
          <Text style={styles.btnText}>{t('letter.cardScreen.invite')}</Text>
        </Pressable>
        {imageShareAvailable ? (
          <Pressable
            onPress={shareImage}
            disabled={imageBusy}
            style={({ pressed }) => [styles.btnSecondary, pressed && { opacity: 0.8 }]}
            accessibilityRole="button"
            accessibilityState={{ busy: imageBusy }}
          >
            {imageBusy ? (
              <ActivityIndicator color={INK} />
            ) : (
              <>
                <Ionicons name="share-outline" size={18} color={INK} />
                <Text style={styles.btnSecondaryText}>{t('letter.cardScreen.shareImage')}</Text>
              </>
            )}
          </Pressable>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const INK = '#F4F5FF';

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000000' },
  // Black like the screen, so the picture's rounded corners match a screenshot.
  capture: { backgroundColor: '#000000' },
  top: { height: CHROME_TOP, justifyContent: 'center', paddingHorizontal: 12 },
  close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bottom: {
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
  fail: { color: tokens.semantic.danger },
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
  // The same pill, outlined: the second action, on the fixed dark artwork.
  btnSecondary: {
    height: 50,
    borderRadius: tokens.radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  btnSecondaryText: { fontFamily: 'Manrope_800ExtraBold', fontSize: 15, color: INK },
});
