import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IdeasMaterialScreen } from '@/components/learning/IdeasMaterialScreen';
import { MaterialMediaScreen } from '@/components/learning/MaterialMediaScreen';
import { ScreenBackground } from '@/components/ScreenBackground';
import { useLearningMaterial } from '@/lib/api/learning';
import { useT } from '@/lib/i18n';
import { sponsorOf } from '@/lib/learningSponsor';
import { useMaterialLock } from '@/lib/premium';
import { tokens } from '@/theme';

/**
 * Material detail route.
 *
 * EVERY material — with or without media attachments — renders through
 * MaterialMediaScreen, which owns the Texto | Áudio | Visual switcher. Formats
 * a material doesn't carry yet show up muted + "em breve" instead of being
 * hidden, so a text-only material still advertises the full shape (and reads
 * fine on the Texto tab). This route only owns the loading and not-found
 * states; MaterialMediaScreen is a superset of the old text screen (body,
 * takeaways, tracking, reward CTA, feedback, reading-progress tracking).
 *
 * Exception (Recanto em ideias): a material whose `ideas` is a non-empty
 * array renders IdeasMaterialScreen instead — the legacy screen stays
 * byte-identical for everything else.
 *
 * "Tap to listen" (`/material/<slug>?listen=1`, the home-screen widget):
 * the param is only handed down to the two screens, which open on the
 * audio and start it when the material has one. It never gets past the
 * states owned here — loading, not found and the lock all return before a
 * player exists, so a locked material shows the lock and stays silent.
 * Any other value of `listen` (or none) is the normal open.
 *
 * The same link tapped AGAIN while this material is already the open screen
 * changes no param, so nothing would happen; `listenNonce` counts those
 * arrivals and the screens treat each as a new request.
 */

/** Is `url` a "tap to listen" link for this material? */
function isListenLinkFor(url: string, slug: string): boolean {
  const match = /\/material\/([^/?#]+)\?([^#]*)/.exec(url);
  if (!match) return false;
  let linked = match[1];
  try {
    linked = decodeURIComponent(linked);
  } catch {
    // Not a valid escape: compare it as it came.
  }
  return linked === slug && match[2].split('&').includes('listen=1');
}

export default function MaterialDetailScreen() {
  const router = useRouter();
  const { t } = useT();
  const params = useLocalSearchParams<{ slug: string; listen?: string }>();
  const autoListen = params.listen === '1';
  const navigation = useNavigation();
  const [listenNonce, setListenNonce] = useState(0);
  useEffect(() => {
    const sub = Linking.addEventListener('url', ({ url }) => {
      // Only the screen in front: with another one on top, the link opens a
      // new screen of its own.
      if (navigation.isFocused() && isListenLinkFor(url, params.slug)) setListenNonce((n) => n + 1);
    });
    return () => sub.remove();
  }, [navigation, params.slug]);
  const material = useLearningMaterial(params.slug);
  const isLocked = useMaterialLock();

  if (material.isLoading) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScreenBackground>
          <Stack.Screen options={{ headerShown: false }} />
          <View style={styles.center}>
            <ActivityIndicator color={tokens.brand.violet2} />
          </View>
        </ScreenBackground>
      </SafeAreaView>
    );
  }

  if (!material.data) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScreenBackground>
          <Stack.Screen options={{ headerShown: false }} />
          <View style={styles.center}>
            <Text style={styles.errorTitle}>{t('learning.detail.notFound')}</Text>
            <Pressable style={styles.errorBtn} onPress={() => router.back()}>
              <Text style={styles.errorBtnText}>{t('common.back')}</Text>
            </Pressable>
          </View>
        </ScreenBackground>
      </SafeAreaView>
    );
  }

  // Gate do Recanto: free abre só os últimos 30 dias — material do acervo
  // vira a tela de tranca com o convite pro Premium. Cobre também deep links
  // e os CTAs antigos das redes sociais (post velho → tranca → conversão).
  // Material de parceiro nunca tranca (learnGate).
  if (isLocked(material.data.released_at, sponsorOf(material.data) != null)) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScreenBackground>
          <Stack.Screen options={{ headerShown: false }} />
          <View style={[styles.center, styles.lockPad]}>
            <View style={styles.lockBadge}>
              <Ionicons name="lock-closed" size={26} color={tokens.semantic.coin} />
            </View>
            <Text style={styles.errorTitle}>{t('premium.learnLock.title')}</Text>
            <Text style={styles.lockLine}>{t('premium.learnLock.line')}</Text>
            <Pressable
              style={styles.errorBtn}
              onPress={() => router.push('/premium?source=learn')}
              accessibilityRole="button"
            >
              <Text style={styles.errorBtnText}>{t('premium.learnLock.cta')}</Text>
            </Pressable>
            <Pressable onPress={() => router.back()} hitSlop={8} accessibilityRole="button">
              <Text style={styles.lockBack}>{t('premium.learnLock.back')}</Text>
            </Pressable>
          </View>
        </ScreenBackground>
      </SafeAreaView>
    );
  }

  // Keyed by slug, so one screen instance never carries a material's state
  // (its open mode, an audio player that already spent its one autoplay)
  // over to another. A link for the SAME material that arrives while it is
  // the focused route swaps the params in place; a link for another material
  // pushes a new screen on top — AudioPane makes sure only one of them plays.
  if (material.data.ideas && material.data.ideas.length > 0) {
    return (
      <IdeasMaterialScreen
        key={material.data.slug}
        detail={material.data}
        autoListen={autoListen}
        listenNonce={listenNonce}
      />
    );
  }
  return (
    <MaterialMediaScreen
      key={material.data.slug}
      detail={material.data}
      autoListen={autoListen}
      listenNonce={listenNonce}
    />
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  errorTitle: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 16,
    color: tokens.text.base,
  },
  errorBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: tokens.brand.violet,
  },
  errorBtnText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.text.hi,
  },
  lockPad: {
    paddingHorizontal: tokens.space[6],
  },
  lockBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.semantic.coinRim,
    marginBottom: tokens.space[1],
  },
  lockLine: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 14,
    lineHeight: 20,
    color: tokens.text.mid,
    textAlign: 'center',
    marginBottom: tokens.space[2],
  },
  lockBack: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.text.dim,
    padding: tokens.space[2],
  },
});
