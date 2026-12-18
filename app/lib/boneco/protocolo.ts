/**
 * O contrato entre o app e a página do boneco (14/12).
 *
 * O boneco 3D é uma página HTML (three.js) que roda dentro de um WebView. A página nasce em
 * tools/video (o editor e o motor do boneco) e chega aqui já montada, como texto, em `pagina.gen.ts`.
 * Este arquivo é a única coisa que os dois lados combinam: o que o app entrega antes de a página
 * carregar, o que ele manda depois e o que a página devolve. Mudou algo aqui → sobe o PROTOCOLO e
 * a página nova recusa o app velho (e vice-versa) em vez de errar em silêncio.
 *
 * Dois modos, uma página só:
 *  - 'editor': a tela de montar o boneco inteira (pessoa, pele, cabelo, roupa, peças Premium com cadeado).
 *    Ao salvar, a página devolve o look e uma FOTO do rosto (PNG), que o app guarda e mostra no topo da
 *    aba Perfil e no ícone da barra.
 *  - 'vivo': só o palco, o boneco parado respirando, sem nenhum controle, pro topo do Perfil completo.
 *    Um toque nele avisa o app (que abre o editor).
 *
 * Regras de produto (do André, 01/12 e 14/12):
 *  - 18 peças grátis; as 35 guardadas são Premium: aparecem pra todos com um cadeado dourado e, sem a
 *    assinatura, tocar numa delas pede o Premium (a página avisa o app, que abre /premium?source=boneco).
 *  - Se a assinatura acabar, o boneco continua com o que estava vestindo, mas só troca por peças grátis
 *    (a peça Premium já vestida fica; tirar é livre; vestir outra Premium pede o Premium de novo).
 *  - A foto é a do último Salvar e não muda sozinha.
 *  - Prótese e braço e perna robóticos são peças como as outras (18/12: sem a folha de aceite). Ficam só
 *    no aparelho (a conta guarda 'sem' no lugar) e nada disso vai pra analytics.
 *  - (18/12) As peças GANHAS (fantasias e peças de evento ou parceria) não são Premium: veste quem tem o
 *    item no inventário (avatar_owned). O app manda o que a pessoa tem (`itens`); sem o item, a página
 *    mostra de onde ele vem e não deixa vestir. Quem garante é o servidor (set_avatar confere o inventário).
 *    A peça que ela não tem só aparece (trancada) se vier da Caixa do dia e a caixa existir pra esta conta
 *    (`caixa`); as de evento e de parceria só aparecem pra quem tem. Uma Premium no inventário é dela:
 *    abre sem a assinatura.
 *    Uma peça ganha é dita pelo lugar dela no catálogo, como no inventário: `parte.campo:valor`
 *    (ex.: 'corpo.fantasia:vaca', 'cabeca.chapeu:natal').
 */

/** sobe a cada mudança deste arquivo (2 = os itens ganhos, 18/12) */
export const PROTOCOLO = 2;

export type BonecoModo = 'editor' | 'vivo';

/** O look salvo. O app não abre o objeto: só guarda e devolve. Quem confere e corrige é a página
 *  (`confere()` do editor nunca lança: o que ela não conhece vira o padrão seguro). `v` é a versão do
 *  catálogo da página que gravou. */
export type BonecoLook = { v: number } & Record<string, unknown>;

/** O que o app entrega ANTES de a página carregar, em `window.__PERCEVA_BONECO__`
 *  (via `injectedJavaScriptBeforeContentLoaded`). */
export type BonecoAbre = {
  protocolo: typeof PROTOCOLO;
  modo: BonecoModo;
  /** o último look salvo nesta conta, ou null (nunca montou) */
  look: BonecoLook | null;
  /** assinatura ativa agora (useIsPremium) */
  premium: boolean;
  /** chave de desligar as peças Premium por OTA: false = as 35 nem aparecem */
  premiumLiberado: boolean;
  /** as peças GANHAS que a pessoa tem, `parte.campo:valor` (as linhas de avatar_owned). [] = nenhuma */
  itens: string[];
  /** a Caixa do dia existe pra esta conta: as peças que saem nela aparecem trancadas pra quem não tem.
   *  false = só aparecem as ganhas que ela tem */
  caixa: boolean;
  lang: 'pt' | 'en';
  /** cores do tema do app (claro ou escuro), já que a página não lê os tokens */
  tema: { fundo: string; superficie: string; tinta: string; tintaFraca: string; destaque: string; escuro: boolean };
  /** chave do rascunho no localStorage da página: uma por conta, pra outra conta no mesmo aparelho não
   *  herdar um boneco pela metade */
  rascunho: string;
};

/** app → página. O app chama `window.__percevaBoneco && window.__percevaBoneco.recebe(<msg>)` pelo
 *  `injectJavaScript` (mais firme que postMessage pra dentro do WebView no Android). */
export type ParaPagina =
  /** a assinatura mudou (voltou do /premium) */
  | { t: 'premium'; premium: boolean }
  /** o inventário mudou com a tela aberta (ganhou uma peça): a lista inteira de novo */
  | { t: 'itens'; itens: string[] }
  /** o botão voltar do Android: a página fecha a folha aberta, ou pergunta "sair sem salvar?", ou
   *  responde { t: 'fecha', salvo: false } */
  | { t: 'voltar' }
  /** a tela saiu de vista / voltou (pausa o desenho pra não gastar bateria) */
  | { t: 'pausa' }
  | { t: 'segue' };

/** página → app, sempre `window.ReactNativeWebView.postMessage(JSON.stringify(msg))`. */
export type DaPagina =
  /** o palco desenhou o primeiro quadro */
  | { t: 'pronto'; protocolo: number }
  /** sem 3D neste aparelho (sem WebGL2, contexto perdido, erro): o app volta pro Emblema */
  | { t: 'sem3d'; motivo: 'webgl' | 'perdido' | 'erro' | 'protocolo' }
  /** Salvar no editor. `premium` = ids das peças Premium vestidas (pra o app saber, sem abrir o look);
   *  `itens` = as peças ganhas vestidas (`parte.campo:valor`);
   *  `foto` = data:image/png;base64 do rosto, quadrado, ≤ 320 px (null se a foto falhou: o app guarda o
   *  look e mantém a foto anterior) */
  | { t: 'grava'; look: BonecoLook; premium: string[]; itens: string[]; foto: string | null; em: string }
  /** tocou numa peça Premium sem a assinatura: o app abre /premium?source=boneco */
  | { t: 'paywall'; peca: string }
  /** a pessoa saiu do editor (salvo = já mandou 'grava' antes) */
  | { t: 'fecha'; salvo: boolean }
  /** modo 'vivo': tocou no boneco */
  | { t: 'toque' }
  /** erro sem tela (vai pro log, nunca pra analytics com texto) */
  | { t: 'erro'; msg: string };

/** O que o app guarda no aparelho, por conta (até existir a tabela no servidor). */
export type BonecoGuardado = {
  protocolo: number;
  look: BonecoLook;
  premium: string[];
  /** data:image/png;base64 */
  foto: string | null;
  /** ISO, do Salvar */
  em: string;
};

/** confere uma mensagem que veio da página (texto de fora: nunca confie no formato) */
export function leMensagem(raw: string): DaPagina | null {
  let x: unknown;
  try {
    x = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!x || typeof x !== 'object') return null;
  const m = x as Record<string, unknown>;
  switch (m.t) {
    case 'pronto':
      return { t: 'pronto', protocolo: typeof m.protocolo === 'number' ? m.protocolo : 0 };
    case 'sem3d':
      return { t: 'sem3d', motivo: m.motivo === 'webgl' || m.motivo === 'perdido' || m.motivo === 'protocolo' ? m.motivo : 'erro' };
    case 'grava': {
      const look = m.look as BonecoLook | undefined;
      if (!look || typeof look !== 'object' || typeof look.v !== 'number') return null;
      const foto = typeof m.foto === 'string' && m.foto.startsWith('data:image/png;base64,') && m.foto.length < 600_000 ? m.foto : null;
      const premium = Array.isArray(m.premium) ? m.premium.filter((p): p is string => typeof p === 'string').slice(0, 64) : [];
      const itens = Array.isArray(m.itens) ? m.itens.filter((p): p is string => typeof p === 'string').slice(0, 64) : [];
      return { t: 'grava', look, premium, itens, foto, em: typeof m.em === 'string' ? m.em : new Date().toISOString() };
    }
    case 'paywall':
      return { t: 'paywall', peca: typeof m.peca === 'string' ? m.peca.slice(0, 64) : '' };
    case 'fecha':
      return { t: 'fecha', salvo: m.salvo === true };
    case 'toque':
      return { t: 'toque' };
    case 'erro':
      return { t: 'erro', msg: typeof m.msg === 'string' ? m.msg.slice(0, 300) : '' };
    default:
      return null;
  }
}
