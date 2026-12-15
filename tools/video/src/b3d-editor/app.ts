// A entrada da página do boneco no app (14/12). Lê o que o app entregou (`window.__PERCEVA_BONECO__`), confere o
// protocolo, põe a língua e as cores do tema e só então carrega o modo pedido: o editor (main.ts) ou o boneco vivo
// (vivo.ts). Os dois ficam no mesmo arquivo, mas cada um só roda se for chamado.
// Sem o app (abrir o index.html num navegador comum), vale o padrão: editor, sem boneco, sem Premium, em português.
// Dentro do app sem o que ele entrega, a página NÃO segue com o padrão (seria o editor inteiro no lugar do vivo, o
// boneco salvo ignorado e um rascunho sem conta): espera um pouco e, se não chegar, avisa o app ('sem3d').
import { poeAbre } from './ambiente';
import { TEMA_PADRAO, dentroDoApp, envia, leAbre, ligaRecebe, ouve, protocoloCerto } from './ponte';
import { PROTOCOLO, type BonecoAbre, type BonecoModo } from './protocolo';
import { poeTema } from './tema';
import { aplicaTextos, poeLingua } from './textos';

type Lido = NonNullable<ReturnType<typeof leAbre>>;
/**
 * Dentro do app e sem o `__PERCEVA_BONECO__`: quanto esperar por ele. No Android, o que o app injeta "antes da
 * página" pode chegar depois deste script; passou disso, a página desiste e o app volta pro Emblema.
 */
const ESPERA_ABRE = 1500;

/** um erro sem tela vai pro app (só a mensagem, curta) */
const erro = (msg: unknown) => envia({ t: 'erro', msg: String(msg ?? '').slice(0, 300) });
window.addEventListener('error', (e) => erro(e.message));
window.addEventListener('unhandledrejection', (e) => erro((e.reason as Error)?.message ?? e.reason));

ligaRecebe();
const responde = (m: { t: string }) => m.t === 'voltar' && envia({ t: 'fecha', salvo: false });

/**
 * Sem tela: o app volta pro Emblema. O editor que não abriu ainda responde ao voltar do Android com
 * { t: 'fecha', salvo: false }, senão o app que espera o 'fecha' não sairia mais da tela (o vivo não tem voltar).
 */
function desiste(motivo: 'protocolo' | 'erro', modo: BonecoModo | null) {
  document.getElementById('app')?.setAttribute('hidden', '');
  if (modo !== 'vivo') ouve(responde);
  envia({ t: 'sem3d', motivo });
}

function comeca(lido: Lido | null) {
  const abre: BonecoAbre = lido
    ? { ...lido, protocolo: PROTOCOLO }
    : { protocolo: PROTOCOLO, modo: 'editor', look: null, premium: false, premiumLiberado: true, lang: 'pt', tema: TEMA_PADRAO, rascunho: 'perceva-boneco-rascunho' };
  poeLingua(abre.lang);
  document.documentElement.lang = abre.lang === 'en' ? 'en' : 'pt-BR';
  poeTema(abre.tema);
  aplicaTextos();
  // o app e a página não combinam: nada de tela pela metade
  if (lido && !protocoloCerto(lido.protocolo)) return desiste('protocolo', abre.modo);
  document.getElementById('app')?.removeAttribute('hidden');
  const falhou = (e: unknown) => {
    erro((e as Error)?.message ?? e);
    desiste('erro', abre.modo);
  };
  if (abre.modo === 'vivo') void import('./vivo').then((m) => m.vivo(abre)).catch(falhou);
  else {
    poeAbre(abre);
    void import('./main').catch(falhou);
  }
}

const deCara = leAbre();
if (deCara || !dentroDoApp()) comeca(deCara);
else {
  // no app, e o que ele entrega ainda não chegou: a tela fica escondida enquanto espera
  document.getElementById('app')?.setAttribute('hidden', '');
  const ate = performance.now() + ESPERA_ABRE;
  let esperando = true;
  // a pessoa voltou antes de a página abrir: sai, e a página não abre mais
  ouve((m) => {
    if (!esperando || m.t !== 'voltar') return;
    esperando = false;
    responde(m);
  });
  const tenta = () => {
    if (!esperando) return;
    const lido = leAbre();
    if (lido || performance.now() >= ate) esperando = false;
    if (lido) comeca(lido);
    else if (!esperando) desiste('protocolo', null);
    else window.setTimeout(tenta, 25);
  };
  window.setTimeout(tenta, 25);
}
