import { useIsFocused } from '@react-navigation/native';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { WebView as WebViewInstance, WebViewMessageEvent } from 'react-native-webview';

import { trackOnce } from '@/lib/analytics';
import { useAuthUserId } from '@/lib/auth';
import {
  PROTOCOLO,
  leMensagem,
  type BonecoAbre,
  type BonecoLook,
  type BonecoModo,
  type DaPagina,
  type ParaPagina,
} from '@/lib/boneco/protocolo';
import { useInventarioDoBoneco } from '@/lib/boneco/inventario';
import { useBoneco } from '@/lib/boneco/store';
import { loadWebView } from '@/lib/boneco/webview';
import { useT } from '@/lib/i18n';
import { PREMIUM_AVATAR_ENABLED, useIsPremium } from '@/lib/premium';
import { ACTIVE_THEME, tokens } from '@/theme';

/**
 * The boneco page (three.js, lib/boneco/pagina.gen.ts) inside a WebView —
 * the ONLY file that touches react-native-webview. Everything between the
 * app and the page follows lib/boneco/protocolo.ts:
 *
 *   - before the page loads, BonecoAbre lands in window.__PERCEVA_BONECO__
 *     (injectedJavaScriptBeforeContentLoaded), frozen at mount — and the
 *     same assignment also rides INSIDE the document, as the first script
 *     of its <head> (withAbre). On Android the prop is not a document-start
 *     script: react-native-webview 13.15 runs it with evaluateJavascript
 *     from onPageStarted (RNCWebViewClient.java, RNCWebView.java), which
 *     races the page's own inline script — and the page reads the global
 *     synchronously at boot. The inline copy is what makes "before the
 *     page loads" true on both platforms; the prop stays as the contract
 *     names it (assigning the same value twice is harmless);
 *   - app → page goes through injectJavaScript (`send`, exposed on the ref);
 *   - page → app arrives in onMessage and is checked by leMensagem.
 *
 * The document gets its own https origin (BONECO_BASE_URL, a reserved
 * .invalid host that never resolves) instead of about:blank: an opaque
 * origin has no localStorage, and BonecoAbre.rascunho is a localStorage
 * key the page writes the unsaved draft under.
 *
 * The page is a sealed, offline document: nothing navigates once it loaded,
 * no window opens, no file or cookie crosses. When it cannot run (no
 * WebView in this binary, no WebGL2, a protocol mismatch, no 'pronto'
 * within 12 s, or the renderer died) the caller's `fallback` draws instead,
 * and the reason is counted once per account (never with text).
 */

/** Why the page is not on screen — also the analytics `reason`. */
export type BonecoUnavailableReason =
  | 'no_webview'
  | 'webgl'
  | 'context_lost'
  | 'page_error'
  | 'protocol'
  | 'timeout'
  | 'process_gone';

type Grava = Extract<DaPagina, { t: 'grava' }>;
type Sem3dMotivo = Extract<DaPagina, { t: 'sem3d' }>['motivo'];

const REASON_OF_SEM3D: Record<Sem3dMotivo, BonecoUnavailableReason> = {
  webgl: 'webgl',
  perdido: 'context_lost',
  erro: 'page_error',
  protocolo: 'protocol',
};

/** No first frame by then = this device will not draw the boneco. */
const PRONTO_TIMEOUT_MS = 12_000;

/**
 * The page's origin. `.invalid` is reserved (RFC 2606): nothing can ever
 * answer there, so the offline page cannot reach out through it either. It
 * only exists so the document has a real origin, and with it localStorage.
 */
const BONECO_BASE_URL = 'https://boneco.perceva.invalid/';

/**
 * A page message that navigates ('toque' opens the editor, 'paywall' the
 * paywall) is acted on once per this window, and only while the screen is
 * in front: a double tap on the stage would otherwise push two editors.
 */
const NAV_COOLDOWN_MS = 1_000;

/**
 * Every origin passes the library's whitelist ON PURPOSE: a URL that fails
 * it is not refused but handed to Linking.openURL (react-native-webview
 * src/WebViewShared.tsx, createOnShouldStartLoadWithRequest), i.e. the
 * system browser. Letting all through makes `onShouldStartLoadWithRequest`
 * below the single gate, and it refuses everything after the first load.
 */
const ORIGIN_WHITELIST = ['*'];

export type BonecoWebHandle = {
  /** app → page (lib/boneco/protocolo.ts ParaPagina). No-op before load. */
  send: (msg: ParaPagina) => void;
};

type Props = {
  modo: BonecoModo;
  style?: StyleProp<ViewStyle>;
  /** Drawn over the page until its first frame (the page stays mounted under it). */
  loading?: ReactNode;
  /** Drawn instead of the page when it cannot run. */
  fallback: (reason: BonecoUnavailableReason) => ReactNode;
  onPronto?: () => void;
  onUnavailable?: (reason: BonecoUnavailableReason) => void;
  onGrava?: (msg: Grava) => void;
  onPaywall?: (peca: string) => void;
  onFecha?: (salvo: boolean) => void;
  onToque?: () => void;
  /** Every valid message from the page, before the specific callback (a
   *  sign of life: app/boneco.tsx uses it for its back-button escape). */
  onMensagem?: (msg: DaPagina) => void;
};

/**
 * Waits for this account's saved boneco to load (the look goes into
 * BonecoAbre, which is fixed once the page boots), then mounts the page.
 * The editor also waits for the account's copy to be checked against the
 * device's (lib/boneco/store.ts, esperaContaSempre): its Salvar goes
 * straight to the account, so it must start from the newest look. And it
 * waits for the account's earned pieces (lib/boneco/inventario.ts): the page
 * draws its options once, so a piece that arrives later could not show up.
 */
export const BonecoWeb = forwardRef<BonecoWebHandle, Props>(function BonecoWeb(props, ref) {
  const uid = useAuthUserId();
  const editor = props.modo === 'editor';
  const { ready, guardado } = useBoneco({ esperaContaSempre: editor });
  const { itens, caixa, pronto } = useInventarioDoBoneco();
  if (!ready || !uid || (editor && !pronto)) {
    return <View style={[styles.box, props.style]}>{props.loading}</View>;
  }
  return <BonecoPagina {...props} ref={ref} uid={uid} look={guardado?.look ?? null} itens={itens} caixa={caixa} />;
});

/** The page itself, mounted with everything BonecoAbre needs already known. */
const BonecoPagina = forwardRef<
  BonecoWebHandle,
  Props & { uid: string; look: BonecoLook | null; itens: string[]; caixa: boolean }
>(
  function BonecoPagina(
    { modo, style, loading, fallback, uid, look, itens, caixa, ...callbacks },
    ref,
  ) {
    const { locale } = useT();
    const premium = useIsPremium();

    // The package and the ~1.7 MB page (pure ASCII, so Hermes keeps it at 1 byte per char) are required here, on first mount, and
    // never at app boot (lib/boneco/webview.ts explains the guard).
    const [web] = useState(() => loadWebView());
    const [pagina] = useState(() => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('@/lib/boneco/pagina.gen') as typeof import('@/lib/boneco/pagina.gen');
      } catch {
        return null;
      }
    });
    // BonecoAbre is fixed for the life of the page: later changes travel as
    // messages ('premium'), never as a re-injection.
    const [abre] = useState<BonecoAbre>(() => ({
      protocolo: PROTOCOLO,
      modo,
      look,
      premium,
      premiumLiberado: PREMIUM_AVATAR_ENABLED,
      itens,
      caixa,
      lang: locale,
      tema: {
        fundo: tokens.bg.deep,
        superficie: tokens.bg.surface,
        tinta: tokens.text.hi,
        tintaFraca: tokens.text.mid,
        destaque: tokens.brand.violet,
        escuro: ACTIVE_THEME === 'dark',
      },
      rascunho: `rpgtasks.boneco.rascunho.${uid}`,
    }));
    const [injected] = useState(() => injectScript(abre));
    const [source] = useState(() =>
      pagina ? { html: withAbre(pagina.BONECO_HTML, abre), baseUrl: BONECO_BASE_URL } : null,
    );

    const [failure, setFailure] = useState<BonecoUnavailableReason | null>(() =>
      !web || !source
        ? 'no_webview'
        : pagina?.BONECO_PAGINA_PROTOCOLO !== PROTOCOLO
          ? 'protocol'
          : null,
    );
    const [pronto, setPronto] = useState(false);

    const webRef = useRef<WebViewInstance>(null);
    const loadedRef = useRef(false);

    // Latest callbacks, so onMessage stays stable for the native view.
    const cbs = useRef(callbacks);
    useEffect(() => {
      cbs.current = callbacks;
    });

    const send = useCallback((msg: ParaPagina) => {
      webRef.current?.injectJavaScript(
        `window.__percevaBoneco&&window.__percevaBoneco.recebe(${safeJson(msg)});true`,
      );
    }, []);
    useImperativeHandle(ref, () => ({ send }), [send]);

    // Fallback: tell the caller and count it once per account and reason.
    useEffect(() => {
      if (!failure) return;
      cbs.current.onUnavailable?.(failure);
      void trackOnce(`boneco.unavailable.${failure}`, 'avatar_live_unavailable', {
        reason: failure,
      });
    }, [failure]);

    // Pause the drawing while the screen is covered or the app is away.
    const focused = useIsFocused();
    const [appActive, setAppActive] = useState(AppState.currentState === 'active');
    useEffect(() => {
      const sub = AppState.addEventListener('change', (s) => setAppActive(s === 'active'));
      return () => sub.remove();
    }, []);
    const running = focused && appActive;

    // Read by onMessage, which stays stable for the native view.
    const focusedRef = useRef(focused);
    useEffect(() => {
      focusedRef.current = focused;
    }, [focused]);
    const lastNavAt = useRef(0);

    // No first frame in time = give up on this device for this mount. The
    // clock only runs while the screen is up: a page boots slowly, or not at
    // all, behind another screen or with the app away.
    useEffect(() => {
      if (failure || pronto || !running) return;
      const id = setTimeout(() => setFailure('timeout'), PRONTO_TIMEOUT_MS);
      return () => clearTimeout(id);
    }, [failure, pronto, running]);

    // A newer inventory while the page is up (re-read after 60 s, or after a
    // refusal) travels as a message; what the page already has never goes. The
    // page only unlocks options it drew when it opened (a locked box piece):
    // one it never drew shows up the next time the editor opens.
    const sentItens = useRef(abre.itens);
    useEffect(() => {
      if (!pronto || failure || sentItens.current === itens) return;
      sentItens.current = itens;
      send({ t: 'itens', itens });
    }, [itens, pronto, failure, send]);

    const sentRunning = useRef(true); // the page starts drawing
    useEffect(() => {
      if (!pronto || failure || sentRunning.current === running) return;
      sentRunning.current = running;
      send({ t: running ? 'segue' : 'pausa' });
    }, [running, pronto, failure, send]);

    const onMessage = useCallback((e: WebViewMessageEvent) => {
      const msg = leMensagem(e.nativeEvent.data);
      if (!msg) return;
      const cb = cbs.current;
      cb.onMensagem?.(msg);
      // Navigating messages: only from the screen in front, once per window
      // (NAV_COOLDOWN_MS) — a double tap must not stack two screens.
      if (msg.t === 'toque' || msg.t === 'paywall') {
        const now = Date.now();
        if (!focusedRef.current || now - lastNavAt.current < NAV_COOLDOWN_MS) return;
        lastNavAt.current = now;
      }
      switch (msg.t) {
        case 'pronto':
          if (msg.protocolo !== PROTOCOLO) {
            setFailure('protocol');
            return;
          }
          setPronto(true);
          cb.onPronto?.();
          return;
        case 'sem3d':
          setFailure(REASON_OF_SEM3D[msg.motivo]);
          return;
        case 'grava':
          cb.onGrava?.(msg);
          return;
        case 'paywall':
          cb.onPaywall?.(msg.peca);
          return;
        case 'fecha':
          cb.onFecha?.(msg.salvo);
          return;
        case 'toque':
          cb.onToque?.();
          return;
        case 'erro':
          // Log only — never analytics, the text comes from the page.
          if (__DEV__) console.warn('[boneco]', msg.msg);
          return;
      }
    }, []);

    // The inline document is the only load ever allowed (iOS asks for it
    // at its base URL; Android never asks for loadDataWithBaseURL).
    const onShouldStart = useCallback(
      (req: { url: string }) => !loadedRef.current && isOwnDocument(req.url),
      [],
    );
    const onLoadEnd = useCallback(() => {
      loadedRef.current = true;
    }, []);
    const onProcessGone = useCallback(() => setFailure('process_gone'), []);

    if (failure || !web || !source) {
      return <View style={[styles.box, style]}>{fallback(failure ?? 'no_webview')}</View>;
    }

    const WebView = web.WebView;
    return (
      <View style={[styles.box, style]}>
        <WebView
          ref={webRef}
          source={source}
          originWhitelist={ORIGIN_WHITELIST}
          onShouldStartLoadWithRequest={onShouldStart}
          injectedJavaScriptBeforeContentLoaded={injected}
          onMessage={onMessage}
          onLoadEnd={onLoadEnd}
          onRenderProcessGone={onProcessGone}
          onContentProcessDidTerminate={onProcessGone}
          setSupportMultipleWindows={false}
          javaScriptCanOpenWindowsAutomatically={false}
          allowFileAccess={false}
          allowFileAccessFromFileURLs={false}
          allowUniversalAccessFromFileURLs={false}
          domStorageEnabled
          thirdPartyCookiesEnabled={false}
          sharedCookiesEnabled={false}
          geolocationEnabled={false}
          mixedContentMode="never"
          allowsLinkPreview={false}
          allowsBackForwardNavigationGestures={false}
          bounces={false}
          scrollEnabled={false}
          overScrollMode="never"
          setBuiltInZoomControls={false}
          textZoom={100}
          webviewDebuggingEnabled={__DEV__}
          style={styles.web}
          containerStyle={styles.web}
        />
        {/* Over the page, not instead of it: a WebView that is not drawn
            may never produce the first frame that ends the loading. */}
        {!pronto && loading ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {loading}
          </View>
        ) : null}
      </View>
    );
  },
);

/**
 * JSON that is also safe as JavaScript source, including inside an HTML
 * <script>: every `<` is escaped, so no string in it (the look comes back
 * from the page) can close the tag or open a comment that hides the close.
 * `<` only ever occurs inside JSON strings, where `<` reads the same.
 */
function safeJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function injectScript(abre: BonecoAbre): string {
  return `window.__PERCEVA_BONECO__ = ${safeJson(abre)};true;`;
}

/**
 * The page with BonecoAbre assigned by the FIRST script of its <head>, so
 * the page's own scripts always find it (see the header comment for why the
 * injected prop alone is not enough on Android). Falls back to right after
 * the doctype, never before it (that would drop the page into quirks mode).
 */
function withAbre(html: string, abre: BonecoAbre): string {
  const tag = `<script>window.__PERCEVA_BONECO__=${safeJson(abre)};</script>`;
  const head = /<head(?:\s[^>]*)?>/i.exec(html);
  const doctype = head ? null : /^\s*<!doctype[^>]*>/i.exec(html);
  const at = head ? head.index + head[0].length : doctype ? doctype[0].length : 0;
  return html.slice(0, at) + tag + html.slice(at);
}

/** The first load: the inline document at its base URL (iOS asks for it;
 *  WebKit may or may not keep the trailing slash). */
function isOwnDocument(url: string): boolean {
  return (
    url === BONECO_BASE_URL ||
    url === BONECO_BASE_URL.slice(0, -1) ||
    url.startsWith('about:') ||
    url.startsWith('data:')
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden' },
  web: { flex: 1, backgroundColor: 'transparent' },
});
