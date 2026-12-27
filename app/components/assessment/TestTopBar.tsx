import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';

import { ProgressBar } from '@/components/ProgressBar';
import { useT } from '@/lib/i18n';
import { confirmAction } from '@/lib/util/confirm';
import { tokens } from '@/theme';

interface Props {
  /** The person is on a question. Off it, the bar is only the back arrow. */
  answering: boolean;
  /** Zero-based question on screen. */
  index: number;
  total: number;
  /** How many answers would be lost by leaving now. */
  answered: number;
  onPrevious: () => void;
}

/**
 * Header shared by the Avaliação and the six tests: back arrow (previous
 * question), progress, and "Sair".
 *
 * Nothing is saved before the last answer, so every way out goes through the
 * same question: "Sair", the arrow on the first question and Android's back.
 * Android's back mirrors the arrow, and the iPhone swipe that closes a modal
 * is off while answering — both used to drop the answers without a word.
 * With nothing answered yet there is nothing to lose, so it just leaves.
 */
export function TestTopBar({ answering, index, total, answered, onPrevious }: Props) {
  const router = useRouter();
  const { t } = useT();
  const asking = useRef(false);

  const leave = useCallback(() => {
    // On the web a reload can leave this screen with nothing behind it.
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [router]);

  const askToLeave = useCallback(async () => {
    if (answered === 0) {
      leave();
      return;
    }
    if (asking.current) return;
    asking.current = true;
    const ok = await confirmAction(
      t('questionnaire.exit.title'),
      t('questionnaire.exit.body'),
      {
        okText: t('questionnaire.exit.leave'),
        cancelText: t('questionnaire.exit.stay'),
        destructive: true,
      },
    );
    asking.current = false;
    if (ok) leave();
  }, [answered, leave, t]);

  const goBack = useCallback(() => {
    if (!answering) leave();
    else if (index > 0) onPrevious();
    else void askToLeave();
  }, [answering, askToLeave, index, leave, onPrevious]);

  useFocusEffect(
    useCallback(() => {
      if (!answering) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        goBack();
        return true;
      });
      return () => sub.remove();
    }, [answering, goBack]),
  );

  return (
    <View style={styles.bar}>
      <Stack.Screen options={{ gestureEnabled: !answering }} />
      <Pressable
        onPress={goBack}
        style={({ pressed }) => [styles.side, pressed && styles.pressed]}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={
          answering && index > 0
            ? t('questionnaire.exit.previous')
            : t('questionnaire.exit.leave')
        }
      >
        <Ionicons name="chevron-back" size={22} color={tokens.text.hi} />
      </Pressable>
      {answering ? (
        <>
          <View style={styles.progress}>
            <ProgressBar
              value={index + 1}
              max={total}
              color={tokens.brand.violet2}
              height={4}
            />
            <Text style={styles.count}>
              {index + 1}/{total}
            </Text>
          </View>
          <Pressable
            onPress={() => void askToLeave()}
            style={({ pressed }) => [styles.side, pressed && styles.pressed]}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={styles.leaveText}>{t('questionnaire.exit.leave')}</Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[3],
    gap: tokens.space[3],
  },
  side: {
    minWidth: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
  progress: { flex: 1, gap: 4 },
  count: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 11,
    color: tokens.text.dim,
    textAlign: 'right',
  },
  leaveText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 14,
    color: tokens.text.base,
  },
});
