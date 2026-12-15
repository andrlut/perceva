// A ponte com o app (14/12): o que o app entregou antes de a página carregar (`window.__PERCEVA_BONECO__`), o que
// ele manda depois (`window.__percevaBoneco.recebe`) e o que a página devolve (`ReactNativeWebView.postMessage`).
// Os tipos e os nomes são os de protocolo.ts (cópia byte a byte do contrato: app.mjs confere). Sem o app (o
// protótipo do claude.ai, um navegador comum), `abre()` é null e nada daqui é usado.
import { PROTOCOLO, type BonecoAbre, type DaPagina, type ParaPagina } from './protocolo';

type Janela = Window & {
  __PERCEVA_BONECO__?: unknown;
  __percevaBoneco?: { recebe(msg: unknown): void };
  ReactNativeWebView?: { postMessage(s: string): void };
};
const w = window as Janela;

const objeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const texto = (x: unknown, padrao: string) => (typeof x === 'string' && x.length < 200 ? x : padrao);

/** o tema da noite do Perceva: vale quando o app não manda cores */
export const TEMA_PADRAO: BonecoAbre['tema'] = { fundo: '#0A0E26', superficie: '#151A3D', tinta: '#EEEAFB', tintaFraca: '#B4B1D8', destaque: '#B3A3FF', escuro: true };

/**
 * O que o app entregou, conferido campo a campo (texto de fora: nunca confie no formato). null = não tem app.
 * `protocolo` fica como veio: quem decide recusar é app.ts.
 */
export function leAbre(): (Omit<BonecoAbre, 'protocolo'> & { protocolo: unknown }) | null {
  const x = w.__PERCEVA_BONECO__;
  if (!objeto(x)) return null;
  const t = objeto(x.tema) ? x.tema : {};
  return {
    protocolo: x.protocolo,
    modo: x.modo === 'vivo' ? 'vivo' : 'editor',
    look: objeto(x.look) && typeof x.look.v === 'number' ? (x.look as BonecoAbre['look']) : null,
    premium: x.premium === true,
    premiumLiberado: x.premiumLiberado !== false,
    lang: x.lang === 'en' ? 'en' : 'pt',
    tema: {
      fundo: texto(t.fundo, TEMA_PADRAO.fundo),
      superficie: texto(t.superficie, TEMA_PADRAO.superficie),
      tinta: texto(t.tinta, TEMA_PADRAO.tinta),
      tintaFraca: texto(t.tintaFraca, TEMA_PADRAO.tintaFraca),
      destaque: texto(t.destaque, TEMA_PADRAO.destaque),
      escuro: typeof t.escuro === 'boolean' ? t.escuro : TEMA_PADRAO.escuro,
    },
    rascunho: texto(x.rascunho, 'perceva-boneco-rascunho'),
  };
}
export type Abre = BonecoAbre;
export const protocoloCerto = (p: unknown) => p === PROTOCOLO;
/**
 * A página está dentro do WebView do app (o `ReactNativeWebView` existe desde o começo da página, nas duas
 * plataformas). Serve pra separar "o app não entregou o `__PERCEVA_BONECO__`" de "é um navegador comum".
 */
export const dentroDoApp = () => !!w.ReactNativeWebView;

/** 'fecha' é a saída: sai uma vez só por página (um segundo faria o app voltar duas telas) */
let fechou = false;

/** manda uma mensagem pro app (sem o app, só no console: o teste e o navegador comum leem ali) */
export function envia(m: DaPagina) {
  if (m.t === 'fecha') {
    if (fechou) return;
    fechou = true;
  }
  const s = JSON.stringify(m);
  try {
    if (w.ReactNativeWebView?.postMessage) return w.ReactNativeWebView.postMessage(s);
  } catch (e) {
    console.warn('o app não recebeu', e);
  }
  console.info('[boneco]', s);
}

const ouvintes: ((m: ParaPagina) => void)[] = [];
/** o que o app manda; mensagem fora do contrato é ignorada */
export function ouve(f: (m: ParaPagina) => void) {
  ouvintes.push(f);
}
function le(x: unknown): ParaPagina | null {
  if (typeof x === 'string') {
    try {
      x = JSON.parse(x);
    } catch {
      return null;
    }
  }
  if (!objeto(x)) return null;
  if (x.t === 'premium' && typeof x.premium === 'boolean') return { t: 'premium', premium: x.premium };
  if (x.t === 'voltar' || x.t === 'pausa' || x.t === 'segue') return { t: x.t };
  return null;
}
/** liga o `recebe` (uma vez) */
export function ligaRecebe() {
  if (w.__percevaBoneco) return;
  w.__percevaBoneco = {
    recebe(msg: unknown) {
      const m = le(msg);
      if (!m) return;
      for (const f of ouvintes) {
        try {
          f(m);
        } catch (e) {
          envia({ t: 'erro', msg: 'recebe: ' + String((e as Error)?.message ?? e).slice(0, 200) });
        }
      }
    },
  };
}
