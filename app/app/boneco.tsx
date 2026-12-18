import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BonecoWeb, type BonecoWebHandle } from '@/components/boneco/BonecoWeb';
import { ScreenBackground } from '@/components/ScreenBackground';
import { track } from '@/lib/analytics';
import { useAvatarAccess, useSaveAvatar, type AvatarGravador } from '@/lib/api/avatar';
import { bonecoLiberado } from '@/lib/boneco/flags';
import type { DaPagina } from '@/lib/boneco/protocolo';
import { useBonecoStore } from '@/lib/boneco/store';
import { bonecoWebViewAvailable } from '@/lib/boneco/webview';
import { useT } from '@/lib/i18n';
import { useIsPremium } from '@/lib/premium';
import { tokens } from '@/theme';

/**
 * The boneco editor — the whole "build your boneco" screen is the 3D page
 * (components/boneco/BonecoWeb, modo 'editor'); this route only frames it
 * with a thin header and answers what the page asks:
 *
 *   - 'grava'   → kept on the device for this account (lib/boneco/store) and,
 *                 when the account keeps the boneco (avatar_access), on the
 *                 server too (the photo and the robotic arm/leg and
 *                 prosthesis pieces never leave the device). An
 *                 'item_required' (an earned piece outside the account's
 *                 inventory: the day its box gave it was undone) brings
 *                 back the account's look, if it has one, and an alert
 *                 says why, so the edit is never lost in silence. A
 *                 'premium_required' from the server opens the paywall, the
 *                 same place as the lock, but only AFTER the editor is gone:
 *                 the page answers 'fecha' ~650 ms after 'grava' (once per
 *                 page), and a paywall pushed before that would be the
 *                 screen that 'fecha' closes, leaving the editor with no way
 *                 out. So an early answer waits for `leave`, and a late one
 *                 (the save waited in the queue) only opens the paywall
 *                 within PAYWALL_LATE_MS of the Salvar;
 *   - 'paywall' → /premium?source=boneco, over this screen (a normal push,
 *                 so the paywall modal can open on top of it);
 *   - 'fecha'   → back.
 *
 * Leaving goes THROUGH the page: Android's back and the header's chevron
 * send 'voltar', and the page closes a sheet, asks "leave without saving?"
 * or answers 'fecha'. Until the page is up (or when it cannot run) they
 * just go back. One escape stays in the app: a page may answer 'voltar' in
 * silence (closing a sheet), so silence alone proves nothing — but
 * ESCAPE_PRESSES presses within ESCAPE_WINDOW_MS with no message from the
 * page in between is a person stuck on a hung page, and the app leaves on
 * its own (the page keeps the unsaved draft under BonecoAbre.rascunho).
 *
 * Off for this build (bonecoLiberado) or no WebView in this binary: the
 * route has nothing to show and goes straight back.
 */

type Grava = Extract<DaPagina, { t: 'grava' }>;
type PageState = 'loading' | 'ready' | 'failed';

/** The app-side way out of a hung page (see the header comment). */
const ESCAPE_PRESSES = 3;
const ESCAPE_WINDOW_MS = 4_000;

/**
 * A 'premium_required' that arrives after the editor left opens the paywall
 * only this soon after the Salvar; later, the person is somewhere else and
 * the look just goes back to the account's (lib/boneco/store.ts).
 */
const PAYWALL_LATE_MS = 3_000;
const PAYWALL_HREF = '/premium?source=boneco';

/** Where the editor was opened from — `avatar_editor_opened.source`. */
const SOURCES = ['perfil_cta', 'perfil_pill', 'perfil_live'] as const;
type EditorSource = (typeof SOURCES)[number] | 'direct';

function normalizeSource(raw: string | string[] | undefined): EditorSource {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (SOURCES as readonly string[]).includes(value ?? '') ? (value as EditorSource) : 'direct';
}

export default function BonecoScreen() {
  const allowed = bonecoLiberado() && bonecoWebViewAvailable;
  const router = useRouter();

  const leavingRef = useRef(false);
  // the server asked for Premium while the editor was still up (header comment)
  const paywallAfterLeave = useRef(false);
  const leave = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    if (router.canGoBack()) router.back();
    else router.replace('/');
    if (paywallAfterLeave.current) {
      paywallAfterLeave.current = false;
      router.push(PAYWALL_HREF);
    }
  }, [router]);

  const askPaywall = useCallback(
    (savedAt: number) => {
      if (!leavingRef.current) paywallAfterLeave.current = true;
      else if (Date.now() - savedAt < PAYWALL_LATE_MS) router.push(PAYWALL_HREF);
    },
    [router],
  );

  useEffect(() => {
    if (!allowed) leave();
  }, [allowed, leave]);

  if (!allowed) return <View style={styles.safe} />;
  return <BonecoEditor leave={leave} askPaywall={askPaywall} />;
}

function BonecoEditor({
  leave,
  askPaywall,
}: {
  leave: () => void;
  /** the server refused a Salvar made at `savedAt` for Premium */
  askPaywall: (savedAt: number) => void;
}) {
  const { t } = useT();
  const router = useRouter();
  const params = useLocalSearchParams<{ source?: string }>();
  const premium = useIsPremium();
  const webRef = useRef<BonecoWebHandle>(null);
  const [page, setPage] = useState<PageState>('loading');

  // Once per opening of the screen.
  const [source] = useState(() => normalizeSource(params.source));
  useEffect(() => {
    track('avatar_editor_opened', { source });
  }, [source]);

  // The subscription as of now, every time the editor is on screen (back
  // from the paywall) and whenever it changes (the tier lands after a
  // purchase, or the profile finishes loading).
  useFocusEffect(
    useCallback(() => {
      if (page === 'ready') webRef.current?.send({ t: 'premium', premium });
    }, [page, premium]),
  );

  // Leaving asks the page first, unless it has stopped answering (see the
  // header comment). Any message from the page clears the count.
  const unanswered = useRef<number[]>([]);
  const askPage = useCallback(() => {
    const now = Date.now();
    const recent = unanswered.current.filter((at) => now - at < ESCAPE_WINDOW_MS);
    recent.push(now);
    unanswered.current = recent;
    if (recent.length >= ESCAPE_PRESSES) leave();
    else webRef.current?.send({ t: 'voltar' });
  }, [leave]);
  const onMensagem = useCallback(() => {
    unanswered.current = [];
  }, []);

  const goBack = useCallback(() => {
    if (page === 'ready') askPage();
    else leave();
  }, [page, askPage, leave]);

  useFocusEffect(
    useCallback(() => {
      if (page !== 'ready') return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        askPage();
        return true;
      });
      return () => sub.remove();
    }, [page, askPage]),
  );

  // A conta guarda o boneco? Sem resposta ainda, o Salvar fica 'pendente' e a
  // conferência do useBoneco grava assim que a conta responder.
  const naConta = useAvatarAccess(true).data?.enabled === true;
  const { mutateAsync: gravaNaConta } = useSaveAvatar();
  const gravador = useCallback<AvatarGravador>(
    (uid, look, em) => gravaNaConta({ uid, look, em }),
    [gravaNaConta],
  );

  const onGrava = useCallback(
    async (msg: Grava) => {
      const savedAt = Date.now();
      const kept = await useBonecoStore.getState().salva(msg, naConta ? gravador : null);
      if (!kept) return;
      track('avatar_saved', { premium_pieces: msg.premium.length, first: kept.first });
      // Só a recusa do Premium e a da peça ganha pedem algo da pessoa (as
      // outras ficam no store, sem aviso), e só a do Salvar mais recente:
      // dois Salvar seguidos não abrem dois paywalls nem dois avisos.
      const res = await kept.envio;
      if (!res || res.ok || useBonecoStore.getState().guardado?.em !== msg.em) return;
      if (res.reason === 'premium_required') {
        askPaywall(savedAt);
      } else if (res.reason === 'item_required') {
        // sem isto, um look da conta que volta (ou um que fica recusado no aparelho,
        // quando a conta não tem nenhum) apagaria a edição sem dizer por quê
        Alert.alert(t('boneco.itemGone.title'), t('boneco.itemGone.body'));
      }
    },
    [naConta, gravador, askPaywall, t],
  );

  const onPaywall = useCallback(() => {
    // Never the piece's name: only that a locked piece was tapped.
    track('avatar_piece_locked_tapped');
    router.push(PAYWALL_HREF);
  }, [router]);

  const onUnavailable = useCallback(() => setPage('failed'), []);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScreenBackground>
        <Stack.Screen options={{ headerShown: false }} />

        <View style={styles.header}>
          <Pressable
            onPress={goBack}
            style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.6 }]}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
          >
            <Ionicons name="chevron-back" size={22} color={tokens.text.hi} />
          </Pressable>
          <Text style={styles.headerTitle} numberOfLines={1} accessibilityRole="header">
            {t('boneco.editor.title')}
          </Text>
          <View style={styles.backBtn} />
        </View>

        <BonecoWeb
          ref={webRef}
          modo="editor"
          style={styles.page}
          loading={
            <View style={styles.center}>
              <ActivityIndicator color={tokens.brand.violet2} />
            </View>
          }
          fallback={() => (
            <View style={styles.center}>
              <Ionicons name="cube-outline" size={32} color={tokens.text.dim} />
              <Text style={styles.unavailableTitle}>{t('boneco.unavailable.title')}</Text>
              <Text style={styles.unavailableBody}>{t('boneco.unavailable.body')}</Text>
              <Pressable
                onPress={leave}
                style={({ pressed }) => [styles.unavailableBtn, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
              >
                <Text style={styles.unavailableBtnText}>{t('common.back')}</Text>
              </Pressable>
            </View>
          )}
          onPronto={() => setPage('ready')}
          onUnavailable={onUnavailable}
          onGrava={onGrava}
          onPaywall={onPaywall}
          onFecha={leave}
          onMensagem={onMensagem}
        />
      </ScreenBackground>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[2],
    paddingBottom: tokens.space[2],
    gap: tokens.space[3],
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    ...tokens.type.h3,
    flex: 1,
    textAlign: 'center',
    color: tokens.text.hi,
  },
  page: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space[2],
    paddingHorizontal: tokens.space[6],
  },
  unavailableTitle: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 17,
    lineHeight: 22,
    color: tokens.text.hi,
    textAlign: 'center',
    marginTop: tokens.space[2],
  },
  unavailableBody: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 13,
    lineHeight: 19,
    color: tokens.text.mid,
    textAlign: 'center',
  },
  unavailableBtn: {
    marginTop: tokens.space[3],
    paddingVertical: tokens.space[2],
    paddingHorizontal: tokens.space[5],
    borderRadius: tokens.radius.sm,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.surface,
  },
  unavailableBtnText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.text.hi,
  },
});
