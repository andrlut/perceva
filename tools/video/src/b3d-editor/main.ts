// O editor do boneco (01/12; no app desde 14/12): as telas, a gravação e o parecer. O que é salvo mora em
// catalogo.ts; a imagem, em converte.ts e palco.ts. O HTML fixo está em molde.html.
//  - No protótipo do claude.ai (`__APP__` falso): o banco da página (banco.ts), a tela "Como ele aparece" e o parecer.
//  - No app (`__APP__` verdadeiro, app.ts carrega este módulo depois de pôr a língua e o tema): o boneco salvo vem
//    do app (ambiente.ts), e Salvar manda o look e a foto do rosto pro app ('grava'); sair manda 'fecha'. As peças
//    Premium aparecem com cadeado e, sem a assinatura, tocar numa pede o Premium ('paywall').
// Texto que vem de fora só entra com `textContent` (ou `value`), nunca como HTML.
import type { DB } from './banco';
import { PESSOAS, confere, iguais, nomeDe, partida, premiumVestidas, temInclusao, type Boneco, type Conferido, type Pessoa } from './catalogo';
import { posicao } from './celulas';
import { paraCfg } from './converte';
import { doApp } from './ambiente';
import { ABAS, GRUPOS, type Aba, type Grupo } from './grupos';
import { criaPalco, doisQuadros, type EstadoPalco } from './palco';
import { pecaPremium } from './pecas';
import { envia, ouve } from './ponte';
import { linguaAtual, t } from './textos';

/** o que o app entregou (null no protótipo) */
const APP = __APP__ ? doApp() : null;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
function cria<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...filhos: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...filhos);
  return e;
}
const todos = <T extends HTMLElement>(seletor: string) => Array.from(document.querySelectorAll<T>(seletor));
const certo = () => {
  const s = cria('span', { className: 'certo' });
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<svg class="traco" viewBox="0 0 24 24"><use href="#s-certo"/></svg>';
  return s;
};
const poeTexto = (el: HTMLElement, t: string) => {
  if (el.textContent !== t) el.textContent = t;
};

const DOC_BONECO = 'boneco/meu';
const DOC_PARECER = 'parecer/editor-v1';
/** quanto a tela inicial espera pelo que está salvo antes de mostrar as nove pessoas */
const ESPERA_INICIO = 4000;
/** com o banco aberto, quanto Salvar espera pela primeira leitura antes de perguntar */
const ESPERA_LER = 3000;

// ------------------------------------------------------------------ o estado

type Tela = 'inicio' | 'editor' | 'aparece';
type Origem = 'inicio' | 'aparece';
let tela: Tela = 'inicio';
let escolhida: Pessoa | null = null;
/** o boneco que está sendo montado, e como ele estava ao abrir o editor */
let atual: Boneco = partida('bia');
let aoAbrir: Boneco = atual;
/** o boneco da tela "Como ele aparece" */
let pronto: Boneco = atual;
/** de onde o editor foi aberto (é pra onde o Voltar leva) */
let origem: Origem = 'inicio';
/** a versão salva que a pessoa está mudando (null = começou por alguém): trocar outra pergunta antes */
let base: Boneco | null = null;
let historico: Boneco[] = [];
let aba: Aba = 'rosto';
/** a pessoa já aceitou a folha da inclusão (ou o boneco salvo já tinha uma dessas peças) */
let aceitou = false;
/** escolheu "Começar de novo": o que está salvo não puxa mais a tela */
let recomecou = false;

let db: DB | null = null;
/** o que se sabe do que está salvo no banco */
let leitura: 'lendo' | 'certa' | 'demorou' | 'erro' | 'sem-banco' = 'lendo';
let guardado: Conferido['estado'] = 'vazio';
let salvo: Boneco | null = null;
/** a última versão que esta página mandou gravar */
let enviado: Boneco | null = null;
/** um boneco salvo que não é a `base` (chegou depois, ou de outro lugar): a pessoa escolhe entre os dois */
let outro: Boneco | null = null;
/** chegou, no meio da edição, um salvo que esta página não sabe abrir */
let chegouFechado: '' | 'mais-nova' | 'estranho' = '';
/** 'esperando' o banco abrir ou responder · 'gravando' */
let ocupado: '' | 'esperando' | 'gravando' = '';
/** 'erro' = a gravação falhou · 'mudou' = salvou, mas a pessoa mudou mais uma coisa enquanto isso */
let falha: '' | 'erro' | 'mudou' = '';
/** a hora da última gravação confirmada, e as que ficaram sem resposta (elas ainda podem chegar, fora de ordem) */
let gravadoEm = '';
const semResposta = new Set<string>();
/** uma delas chegou depois e ficou no lugar da mais nova */
let atrasada = false;
let esperouInicio = false;

const mexeu = () => !iguais(atual, aoAbrir);

// ---- as peças Premium
// No artefato (o protótipo aprovado) elas não aparecem: ele continua só com as 18 grátis, como foi aprovado.
// No app, o app diz se aparecem (premiumLiberado) e se a assinatura está ativa (premium).
/** a assinatura está ativa */
let premium = APP ? APP.premium : false;
/** as 35 aparecem (a chave de desligar do app) */
const premiumAparece = APP ? APP.premiumLiberado : false;
/**
 * As peças Premium que o boneco já tinha ou está vestindo quando a assinatura acaba: essas continuam valendo
 * (a regra do André: o boneco fica com o que estava vestindo; tirar é livre; vestir OUTRA Premium pede o Premium).
 */
const liberadas = new Set<string>();
const libera = (b: Boneco | null) => b && premiumVestidas(b, true).forEach((p) => liberadas.add(p));
/** a peça Premium que a pessoa tocou sem a assinatura: entra sozinha se o Premium chegar (outra escolha esquece) */
let pendente: { g: Grupo; id: string } | null = null;
const pecaDe = (g: Grupo, id: string) => pecaPremium(g.parte, g.campo, id);
/**
 * Esta opção NÃO pode ser vestida agora? (uma Premium que não é dela, sem a assinatura; com a chave das Premium
 * desligada, nem com ela: as 35 não aparecem, só as que o boneco salvo já veste)
 */
const trancada = (g: Grupo, id: string) => {
  const p = pecaDe(g, id);
  return !!p && !liberadas.has(p) && !(premium && premiumAparece);
};
/** o valor seguro de cada campo (todos grátis): é pra ele que uma Premium trancada volta, se nada melhor servir */
const SEGURO = confere(null).boneco;
/**
 * Um boneco que entra inteiro (o rascunho retomado, o Desfazer) não veste o que está trancado: cada peça trancada
 * volta pra do primeiro de `fontes` que ela possa vestir, ou pro básico grátis. Só no app: o protótipo não tem
 * Premium. (A regra do André: o que o boneco já veste fica; vestir OUTRA Premium pede o Premium.)
 */
function semTrancadas(b: Boneco, fontes: (Boneco | null)[] = [aoAbrir, salvo]): Boneco {
  if (!APP || (premium && premiumAparece)) return b;
  let r = b;
  for (const g of GRUPOS) {
    if (!trancada(g, g.le(r))) continue;
    const troca = [...fontes, SEGURO].map((f) => (f ? g.le(f) : '')).find((id) => id && !trancada(g, id));
    r = g.poe(r, troca ?? g.le(SEGURO));
  }
  return r;
}
/** o app já recebeu um 'grava' nesta visita */
let gravouNoApp = false;
/**
 * No app, depois de salvar (o 'fecha' sai em seguida) ou de sair: a tela não muda mais o boneco nem grava de novo.
 * Um segundo Salvar ou um voltar nesse meio mandaria outro 'grava' e outro 'fecha'.
 */
let saindo = false;
let tempoDeSair = 0;

// ------------------------------------------------------------------ o toque duplo

/**
 * Quando a tela muda (ou uma pergunta abre ou fecha), um botão novo aparece embaixo do dedo, e o segundo toque de
 * um toque duplo salvaria, sairia ou aceitaria sem a pessoa ler. Por isso, o que foi tocado até 0,7 s depois da
 * mudança não vale. A hora é a do TOQUE, não a de quando a página conseguiu atender: o que ficou na fila enquanto
 * o 3D abria também não vale, nem o toque que começou na tela de antes e terminou nesta.
 */
const ESCUDO = 700;
let livreEm = 0;
let fimDoEscudo = 0;
let comecoDoToque = 0;
function horaDe(e: Event): number {
  const agora = performance.now();
  return e.timeStamp > agora + 50 || e.timeStamp < agora - 30000 ? agora : e.timeStamp;
}
/** quando o toque começou (o teclado e o leitor de tela não têm um toque antes: `detail` é 0) */
const horaDoToque = (e: MouseEvent) => (e.detail ? Math.min(horaDe(e), comecoDoToque) : horaDe(e));
function protege() {
  livreEm = performance.now() + ESCUDO;
  $('app').dataset.toque = 'espera';
  clearTimeout(fimDoEscudo);
  fimDoEscudo = window.setTimeout(() => ($('app').dataset.toque = ''), ESCUDO);
}
document.addEventListener('pointerdown', (e) => (comecoDoToque = horaDe(e)), true);
document.addEventListener(
  'click',
  (e) => {
    // (no app, depois de salvar ou de sair, nada mais vale)
    if (!saindo && horaDoToque(e) >= livreEm) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  },
  true,
);

// ------------------------------------------------------------------ a folha (perguntas)

/** o botão dourado é sempre o que não perde nada; `firme` = tocar fora não fecha (o Esc fecha) */
type Pergunta = { titulo: string; texto: string; etiqueta?: string; ouro: string; outro: string; firme?: boolean };
/** 'fechou' = Esc, toque fora ou outra coisa no lugar: nunca vale como escolha */
type Resposta = 'ouro' | 'outro' | 'fechou';
const folha = $<HTMLDialogElement>('folha');
let respondeFolha: ((r: Resposta) => void) | null = null;
let folhaFirme = false;
const depoisDaFolha: (() => void)[] = [];
/**
 * Fecha e responde NA HORA. Esperar o evento `close` (que só vem na tarefa seguinte) deixava um toque rápido
 * noutra opção passar na frente da resposta, e a peça aceita se perdia.
 */
function fechaFolha(r: Resposta) {
  const responde = respondeFolha;
  respondeFolha = null;
  if (folha.open) folha.close();
  if (responde) protege();
  responde?.(r);
  // só na tarefa seguinte: antes, quem perguntou faz o que a resposta pediu
  if (depoisDaFolha.length)
    window.setTimeout(() => {
      if (!folha.open) for (const faz of depoisDaFolha.splice(0)) faz();
    }, 0);
}
/** faz agora ou, com uma pergunta na tela, só depois da resposta: a tela nunca muda por baixo da folha */
function semFolha(faz: () => void) {
  if (folha.open) depoisDaFolha.push(faz);
  else faz();
}
function pergunta(p: Pergunta): Promise<Resposta> {
  fechaFolha('fechou');
  $('f-titulo').textContent = p.titulo;
  $('f-texto').textContent = p.texto;
  // (a etiqueta de texto provisório é do protótipo: no app ela não aparece)
  $('f-etiqueta').textContent = APP ? '' : (p.etiqueta ?? '');
  $('f-etiqueta').hidden = !!APP || !p.etiqueta;
  $('f-ouro').textContent = p.ouro;
  $('f-outro').textContent = p.outro;
  folhaFirme = !!p.firme;
  folha.showModal();
  folha.scrollTop = 0;
  protege();
  return new Promise((ok) => (respondeFolha = ok));
}
$('f-ouro').addEventListener('click', () => fechaFolha('ouro'));
$('f-outro').addEventListener('click', () => fechaFolha('outro'));
// o Esc e o voltar do aparelho (se outra folha já abriu, este aviso é da anterior)
folha.addEventListener('close', () => {
  if (!folha.open) fechaFolha('fechou');
});
folha.addEventListener('click', (e) => {
  if (e.target !== folha || folhaFirme) return;
  const c = folha.getBoundingClientRect();
  if (e.clientY < c.top || e.clientX < c.left || e.clientX > c.right) fechaFolha('fechou');
});

// ------------------------------------------------------------------ recados

type Recado = { texto: string; erro?: boolean; botao?: string; faz?: () => void };
const acoes = new Map<string, () => void>();
function recado(id: string, r: Recado | null) {
  const caixa = $(id);
  caixa.hidden = !r;
  if (!r) return;
  caixa.dataset.tom = r.erro ? 'erro' : '';
  poeTexto(caixa.querySelector('span')!, r.texto);
  const b = caixa.querySelector('button')!;
  b.hidden = !r.botao;
  poeTexto(b, r.botao ?? '');
  acoes.set(id, r.faz ?? (() => {}));
}
for (const id of ['r-inicio', 'r-retoma-inicio', 'r-editor', 'r-aparece', 'r-retoma-aparece']) $(id)?.querySelector('button')!.addEventListener('click', () => acoes.get(id)?.());

const SEM_BANCO = 'Aqui o boneco não fica salvo. Dá pra montar e ver como fica.';
const MAIS_NOVA = 'Seu boneco foi salvo numa versão mais nova desta página e continua guardado. Recarregue a página pra abrir.';
function recadoInicio(): Recado | null {
  if (APP) return guardado === 'mais-nova' ? { texto: t('maisNovaApp') } : guardado === 'estranho' ? { texto: t('estranhoInicio') } : null;
  // a pessoa já estava escolhendo: a tela fica onde está, e ela abre o salvo quando quiser
  if (salvo && !recomecou) return { texto: 'Seu boneco salvo apareceu.', botao: 'Abrir', faz: () => salvo && mostraPronto(salvo) };
  if (leitura === 'sem-banco') return { texto: SEM_BANCO };
  if (leitura === 'erro') return { texto: 'Não consegui ver se você já tem um boneco salvo. Dá pra montar assim mesmo.' };
  if (leitura === 'demorou') return { texto: 'Ainda não consegui ver se você já tem um boneco salvo. Se ele aparecer, eu mostro.' };
  if (guardado === 'mais-nova') return { texto: MAIS_NOVA };
  if (guardado === 'estranho') return { texto: 'Não consegui abrir o que estava salvo, e não mexi nele. Dá pra montar outro.' };
  return null;
}
function recadoEditor(): Recado | null {
  if (APP) {
    if (guardado === 'mais-nova' && !mexeu()) return { texto: t('maisNovaApp') };
    if (guardado === 'ajustado' && origem === 'aparece' && !mexeu()) return { texto: t('ajustadoEditor') };
    const r = rascunho;
    // (sem a assinatura, o rascunho volta sem as Premium que não são dela: se só isso mudava, não há o que retomar)
    if (r && !mexeu() && !iguais(retomado(r).atual, atual)) return { texto: t('retoma'), botao: t('retomaBotao'), faz: () => retoma(r) };
    return null;
  }
  if (falha === 'erro') return { texto: outro ? 'Não consegui salvar, e chegou outro boneco seu. Suas escolhas continuam aqui.' : 'Não consegui salvar. Suas escolhas continuam aqui.', erro: true, botao: 'Tentar de novo', faz: () => void salvar() };
  if (outro) {
    const o = outro;
    return { texto: base ? 'Seu boneco foi salvo em outro lugar. Se você salvar aqui, este fica no lugar dele.' : 'Você já tem um boneco salvo. Se você salvar este, ele fica no lugar do outro.', botao: 'Usar o salvo', faz: () => adota(o, true) };
  }
  if (atrasada) return { texto: 'Uma gravação antiga entrou no lugar da última. Salve de novo pra guardar este.' };
  if (falha === 'mudou') return { texto: 'Salvei, mas você mudou mais uma coisa. Salve de novo pra guardar.' };
  if (leitura === 'sem-banco') return { texto: SEM_BANCO };
  if (chegouFechado === 'mais-nova') return { texto: 'Seu boneco foi salvo numa versão mais nova desta página. O que você está montando continua aqui.' };
  if (chegouFechado === 'estranho') return { texto: 'O que estava salvo mudou, e não consegui abrir. O que você está montando continua aqui.' };
  if (guardado === 'ajustado' && origem === 'aparece' && !mexeu()) return { texto: 'Uma parte do que está salvo não existe aqui e voltou pro básico.' };
  return null;
}
function recadoAparece(): Recado | null {
  if (leitura === 'sem-banco') return { texto: 'Ele não ficou salvo. Se você fechar a página, ele pode se perder.' };
  if (guardado === 'mais-nova') return { texto: MAIS_NOVA };
  if (atrasada) return { texto: 'Uma gravação antiga entrou no lugar deste boneco.', botao: 'Salvar este de novo', faz: salvaDeNovo };
  if (!salvo || !iguais(salvo, pronto)) return { texto: guardado === 'estranho' ? 'O que estava salvo mudou, e não consegui abrir. Este boneco não está mais salvo.' : 'Este boneco não está mais salvo.', botao: 'Abrir pra salvar', faz: () => abreEditor(pronto, 'aparece') };
  if (guardado === 'ajustado') return { texto: 'Uma parte do que está salvo não existe aqui. Este é o boneco sem ela.' };
  return null;
}

// ------------------------------------------------------------------ o rascunho

/**
 * A edição que ainda não foi salva fica neste aparelho, pra não se perder se a página recarregar (o celular pode
 * fechá-la enquanto a pessoa responde no chat). Nada vai pro banco, e ela só volta se a pessoa quiser. Prótese e
 * robótico só chegam aqui depois do sim na folha, porque só então entram no boneco.
 */
type Edicao = { atual: Boneco; aoAbrir: Boneco; origem: Origem; aceitou: boolean };
/** no app, uma chave por conta (o app manda): outra conta no mesmo aparelho não herda um boneco pela metade */
const CHAVE_RASCUNHO = APP ? APP.rascunho : 'perceva-editor-rascunho';
/** confere uma edição guardada; null = não dá pra continuar dela */
function edicaoDe(x: unknown): Edicao | null {
  const d = x as Record<string, unknown> | null | undefined;
  const era = confere(d?.atual);
  if (!d || era.estado !== 'ok' || (temInclusao(era.boneco) && d.aceitou !== true)) return null;
  return { atual: era.boneco, aoAbrir: confere(d.aoAbrir).boneco, origem: d.origem === 'aparece' ? 'aparece' : 'inicio', aceitou: d.aceitou === true };
}
let rascunho: Edicao | null = null;
try {
  rascunho = edicaoDe(JSON.parse(localStorage.getItem(CHAVE_RASCUNHO) ?? 'null'));
} catch {}
function poeRascunho(r: Edicao | null) {
  rascunho = r;
  try {
    if (r) localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(r));
    else localStorage.removeItem(CHAVE_RASCUNHO);
  } catch {}
}
const guardaRascunho = () => poeRascunho(mexeu() ? { atual, aoAbrir, origem, aceitou } : null);
/**
 * Como o rascunho volta. No app, sem a assinatura, ele pode ter sido montado com Premium que não são dela (a
 * assinatura acabou, ou o app fechou antes de salvar): essas voltam pro que ela pode vestir.
 */
function retomado(e: Edicao) {
  const ao = semTrancadas(e.aoAbrir, [salvo]);
  return { ao, atual: semTrancadas(e.atual, [ao, salvo]) };
}
function retoma(e: Edicao) {
  aceitou = e.aceitou;
  const v = retomado(e);
  abreEditor(v.ao, e.origem, e.origem === 'aparece' ? e.aoAbrir : null);
  muda(v.atual);
}
function recadoRetoma(): Recado | null {
  const r = rascunho;
  if (!r || (tela === 'aparece' && iguais(r.atual, pronto))) return null;
  // (no app, sem a assinatura: um rascunho que só mudava Premium que não são dela não tem o que retomar)
  const v = retomado(r);
  if (APP && iguais(v.atual, v.ao)) return null;
  return { texto: t('retoma'), botao: t('retomaBotao'), faz: () => retoma(r) };
}

// ------------------------------------------------------------------ as telas

/** (no app não existe a tela "Como ele aparece": depois de salvar, quem fecha é o app) */
const telas = Object.fromEntries((['inicio', 'editor', 'aparece'] as const).map((id) => [id, $(id)]).filter(([, el]) => el)) as Record<string, HTMLElement>;
const palco = criaPalco($('giro'), mudouPalco);

function vaiPara(t: Tela) {
  if (folha.open) fechaFolha('fechou');
  tela = t;
  if (t !== 'editor') falha = '';
  $('app').dataset.tela = t;
  for (const [id, el] of Object.entries(telas)) el.hidden = id !== t;
  window.scrollTo(0, 0);
  palco.liga(t === 'editor');
  pinta();
  protege();
  contaDica();
  // o leitor de tela (e o teclado) começa pelo título da tela nova; no editor, pela aba aberta
  (t === 'editor' ? botoesAba.get(aba)! : $('t-' + t))?.focus({ preventScroll: true });
}

function abreEditor(veio: Boneco, de: Origem, sobre: Boneco | null = de === 'aparece' ? salvo : null) {
  // (o salvo e as nove pessoas não têm nada trancado: isto só muda o rascunho retomado)
  const b = semTrancadas(veio, [salvo]);
  atual = aoAbrir = b;
  origem = de;
  base = sobre;
  historico = [];
  falha = '';
  chegouFechado = '';
  outro = salvo && !recomecou && !iguais(salvo, b) && !(base && iguais(base, salvo)) ? salvo : null;
  if (temInclusao(b)) aceitou = true;
  poeAba('rosto');
  void palco.abre(paraCfg(atual));
  palco.arruma();
  vaiPara('editor');
  $('opcoes').scrollTop = 0;
}
/** passa a montar em cima da versão salva; `pelaPessoa` = foi escolha dela, e Desfazer traz de volta o que ela tinha */
function adota(b: Boneco, pelaPessoa = false) {
  historico = pelaPessoa ? [...historico, atual] : [];
  atual = aoAbrir = base = b;
  origem = 'aparece';
  falha = '';
  outro = null;
  recomecou = false;
  if (temInclusao(b)) aceitou = true;
  palco.mostra(paraCfg(b), false);
  guardaRascunho();
  pinta();
}
function mostraPronto(b: Boneco) {
  pronto = b;
  if (temInclusao(b)) aceitou = true;
  vaiPara('aparece');
  void fazFotos();
}
/** chegou outra versão com a tela já aberta: troca só o boneco, sem rolar nem tirar o foco de quem está escrevendo */
function trocaPronto(b: Boneco) {
  pronto = b;
  if (temInclusao(b)) aceitou = true;
  pinta();
  void fazFotos(false);
}
/** grava de novo o boneco da tela (se der erro, fica no editor, com o "Tentar de novo") */
function salvaDeNovo() {
  abreEditor(pronto, 'aparece');
  void salvar();
}

/**
 * No app: sair do editor (o app fecha a tela). `salvo` = esta visita já mandou um 'grava' (o contrato); a ponte só
 * deixa sair um 'fecha' por página, e daqui pra frente a tela não muda mais nada.
 */
function fecha() {
  if (!APP) return;
  saindo = true;
  clearTimeout(tempoDeSair);
  envia({ t: 'fecha', salvo: gravouNoApp });
}
async function volta() {
  // salvou e está saindo: o voltar só adianta a saída
  if (saindo) return fecha();
  if (ocupado || folha.open) return;
  if (APP) {
    if (tela === 'editor' && mexeu()) {
      if ((await pergunta({ titulo: t('sairTitulo'), texto: t('sairTexto'), ouro: t('sairFica'), outro: t('sairSai') })) !== 'outro') return;
      poeRascunho(null);
    }
    // quem começou por alguém volta pra escolher; o resto sai
    if (tela === 'editor' && origem === 'inicio' && !gravouNoApp) return vaiPara('inicio');
    return fecha();
  }
  if (tela === 'inicio') {
    if (!salvo) return;
    recomecou = false;
    return mostraPronto(salvo);
  }
  if (mexeu()) {
    // só o botão de sair sai: com Esc, toque fora e o resto, a pessoa continua no editor
    if ((await pergunta({ titulo: t('sairTitulo'), texto: t('sairTexto'), ouro: t('sairFica'), outro: t('sairSai') })) !== 'outro') return;
    poeRascunho(null);
  }
  if (origem === 'aparece') return mostraPronto(atrasada || !salvo ? aoAbrir : salvo);
  vaiPara('inicio');
}
$('volta').addEventListener('click', () => void volta());

// ---- começar

PESSOAS.forEach((p, i) => {
  const foto = cria('i', {}, cria('u'));
  foto.style.setProperty('--i', String(i));
  const radio = cria('input', { type: 'radio', name: 'pessoa', id: 'pessoa-' + p.id, value: p.id });
  radio.addEventListener('change', () => {
    escolhida = p.id;
    pinta();
  });
  $('gente').append(cria('label', { className: 'pessoa' }, radio, foto, certo(), cria('span', { textContent: linguaAtual() === 'en' ? p.en : p.nome })));
});
$('continuar').addEventListener('click', () => {
  if (escolhida) abreEditor(partida(escolhida), 'inicio');
});

// ---- as abas e as opções

const botoesAba = new Map<Aba, HTMLButtonElement>();
const paineis = new Map<Aba, HTMLElement>();
/**
 * As opções que aparecem num grupo: sem a chave das Premium, elas saem da tela, MENOS as que o boneco salvo veste:
 * essas ficam (com a estrela), pra dar pra tirar e pôr de volta (tirar é livre). O grupo que ficaria só com o
 * "sem nada" também sai, e a aba sem grupo. (No protótipo não há app nem Premium: as 35 nunca aparecem.)
 */
const VESTIDAS_NO_SALVO = new Set(APP ? premiumVestidas(confere(APP.look).boneco, true) : []);
const opcoesDe = (g: Grupo) => g.opcoes.filter((o) => premiumAparece || !o.premium || VESTIDAS_NO_SALVO.has(pecaDe(g, o.id)));
const GRUPOS_VISTOS = GRUPOS.filter((g) => g.opcoes.length < 2 || opcoesDe(g).length > 1);
const ABAS_VISTAS = ABAS.filter((a) => GRUPOS_VISTOS.some((g) => g.aba === a.id));
for (const a of ABAS_VISTAS) {
  const b = cria('button', { type: 'button', id: 'aba-' + a.id, textContent: a.nome });
  b.setAttribute('role', 'tab');
  b.setAttribute('aria-controls', 'painel-' + a.id);
  b.dataset.aba = a.id;
  b.addEventListener('click', () => {
    if (aba === a.id) return;
    poeAba(a.id);
    $('opcoes').scrollTop = 0;
  });
  const painel = cria('div', { className: 'aba', id: 'painel-' + a.id });
  painel.setAttribute('role', 'tabpanel');
  painel.setAttribute('aria-labelledby', b.id);
  botoesAba.set(a.id, b);
  paineis.set(a.id, painel);
  $('abas').append(b);
  $('opcoes').append(painel);
}
$('abas').style.setProperty('--n', String(ABAS_VISTAS.length));
$('abas').addEventListener('keydown', (e) => {
  const i = ABAS_VISTAS.findIndex((a) => a.id === aba),
    n = ABAS_VISTAS.length;
  const vai: Record<string, number> = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 };
  const j = vai[e.key];
  if (j === undefined) return;
  e.preventDefault();
  poeAba(ABAS_VISTAS[j].id);
  $('opcoes').scrollTop = 0;
  botoesAba.get(aba)!.focus();
});
function poeAba(a: Aba) {
  aba = a;
  for (const { id } of ABAS_VISTAS) {
    botoesAba.get(id)!.setAttribute('aria-selected', String(id === a));
    botoesAba.get(id)!.tabIndex = id === a ? 0 : -1;
    paineis.get(id)!.hidden = id !== a;
  }
  palco.modo(a === 'rosto' ? 'rosto' : 'corpo');
  if (a === 'rosto') palco.deFrente(60);
  mostraDica();
}
/** a dica de girar só aparece no Rosto (no corpo ela cobriria o boneco) e some no giro, na 1ª escolha ou em 6 s */
let dicaVista = false;
function mostraDica() {
  $('dica').hidden = dicaVista || aba !== 'rosto';
}
function viuDica() {
  dicaVista = true;
  mostraDica();
}
let fimDaDica = 0;
function contaDica() {
  if (!fimDaDica && tela === 'editor' && palco.estado() === 'pronto') fimDaDica = window.setTimeout(viuDica, 6000);
}

/** o cadeado (sem a assinatura) e a estrela (com ela) das Premium: o leitor de tela ouve isso no rótulo da opção */
const SELO_FECHADO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><rect x="5" y="10" width="14" height="10.5" rx="2.6" fill="currentColor"/></svg>';
const SELO_ABERTO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.5 5.3 5.7.7-4.2 3.9 1.1 5.7L12 16.4l-5.1 2.8 1.1-5.7-4.2-3.9 5.7-.7z" fill="currentColor"/></svg>';
const nomeNaLingua = (o: { nome: string; en: string }) => (linguaAtual() === 'en' ? o.en : o.nome);

const pintados = GRUPOS_VISTOS.map((g) => {
  const nome = cria('span');
  const visiveis = opcoesDe(g);
  const opcoes = cria('div', { className: g.cores ? 'bolas' : g.emPe ? 'minis em-pe' : 'minis' });
  opcoes.setAttribute('role', 'radiogroup');
  opcoes.setAttribute('aria-label', g.rotulo ?? g.titulo);
  opcoes.style.setProperty('--n', String(g.cores ? visiveis.length : (g.colunas ?? 4)));
  opcoes.dataset.n = String(visiveis.length);
  const selos: { radio: HTMLInputElement; selo: HTMLElement; o: (typeof visiveis)[number] }[] = [];
  const radios = visiveis.map((o) => {
    const radio = cria('input', { type: 'radio', name: 'g-' + g.id, id: `${g.id}-${o.id}`, value: o.id });
    radio.setAttribute('aria-label', nomeNaLingua(o));
    radio.addEventListener('change', () => void escolhe(g, o.id));
    const figura = cria('span', { className: g.cores ? 'bola' : g.espelho ? 'mini espelho' : 'mini' });
    if (g.cores) figura.style.setProperty('--c', g.cores[o.id]);
    else {
      const u = cria('u');
      u.style.backgroundPosition = posicao(`${g.minis}:${o.id}`);
      figura.append(u);
    }
    const rotulo = cria('label', { className: g.cores ? 'cor' : 'op' }, radio, figura, certo());
    if (o.premium) {
      const selo = cria('span', { className: 'selo' });
      selo.setAttribute('aria-hidden', 'true');
      rotulo.append(selo);
      rotulo.classList.add('premium');
      selos.push({ radio, selo, o });
    }
    if (g.comNomes) {
      // (o leitor de tela já lê o nome no botão)
      const legenda = cria('span', { className: 'legenda', textContent: nomeNaLingua(o) });
      legenda.setAttribute('aria-hidden', 'true');
      rotulo.append(legenda);
    }
    opcoes.append(rotulo);
    return radio;
  });
  const aviso = cria('p', { hidden: true });
  const caixa = cria('div', { className: g.segue ? 'grupo segue' : 'grupo', id: 'grupo-' + g.id }, cria('h3', {}, g.titulo, nome), opcoes, aviso);
  paineis.get(g.aba)!.append(caixa);
  return { g, caixa, nome, opcoes, aviso, radios, selos };
});
/** pinta os selos das Premium: cadeado (vestir pede o Premium) ou estrela (pode vestir) */
function pintaSelos() {
  for (const p of pintados)
    for (const { radio, selo, o } of p.selos) {
      const fechada = trancada(p.g, o.id);
      const estado = fechada ? 'fechada' : 'aberta';
      if (selo.dataset.estado === estado) continue;
      selo.dataset.estado = estado;
      selo.innerHTML = fechada ? SELO_FECHADO : SELO_ABERTO;
      radio.setAttribute('aria-label', t(fechada ? 'premiumTrancada' : 'premiumAberta', { nome: nomeNaLingua(o) }));
    }
}

/**
 * Num grupo de rádios, a seta MARCA a opção ao lado (o navegador manda o mesmo clique e o mesmo `change` de um
 * toque). Passar por uma Premium com as setas não é escolher: só um toque, ou o Espaço nela, pede o Premium.
 */
let pelaSeta = false;
document.addEventListener(
  'keydown',
  (e) => {
    if (!e.key.startsWith('Arrow') || !(e.target instanceof HTMLInputElement) || e.target.type !== 'radio') return;
    pelaSeta = true;
    window.setTimeout(() => (pelaSeta = false), 0);
  },
  true,
);

async function escolhe(g: Grupo, id: string) {
  // (salvou e está saindo: a marca volta pro que está no boneco)
  if (saindo) return pinta();
  if (trancada(g, id)) {
    // a escolha de antes continua marcada e o boneco não muda; sem a assinatura, um toque nela abre o Premium
    // (com a chave das Premium desligada, a trancada nem aparece)
    if (pelaSeta || !premiumAparece) return pinta();
    pendente = { g, id };
    pinta();
    if (APP) envia({ t: 'paywall', peca: `${g.id}:${id}` });
    return;
  }
  pendente = null;
  if (g.inclusao && id !== 'sem' && !aceitou) {
    // até a pessoa aceitar, a escolha de antes continua marcada e o boneco não muda
    pinta();
    const r = await pergunta({
      titulo: `${g.titulo}: ${nomeDe(g.opcoes, id, linguaAtual()).toLowerCase()}`,
      texto: t('inclusaoTexto'),
      etiqueta: 'Texto provisório: espera o Artur (privacidade)',
      ouro: t('inclusaoSim'),
      outro: t('agoraNao'),
      firme: true,
    });
    if (r !== 'ouro') return;
    aceitou = true;
  }
  viuDica();
  muda(g.poe(atual, id));
  // de costas, o que mudou no rosto nem apareceria; e o rabo de cavalo só se vê por trás
  if (g.ateGraus) palco.deFrente(g.ateGraus);
  if ((g.id === 'cabelo' && id === 'rabo') || g.deCostas?.includes(id)) palco.espia();
}
function muda(veio: Boneco) {
  const novo = semTrancadas(veio);
  if (iguais(novo, atual)) return pinta();
  historico.push(atual);
  if (historico.length > 200) historico.shift();
  mostraAtual(novo);
}
/** põe um boneco inteiro na tela (no app, sem o que estiver trancado: ver semTrancadas) */
function mostraAtual(b: Boneco) {
  atual = semTrancadas(b);
  salvoAgora = false;
  if (falha === 'mudou') falha = '';
  palco.mostra(paraCfg(atual));
  guardaRascunho();
  pinta();
}
$('desfazer').addEventListener('click', () => {
  if (saindo) return;
  // o Desfazer pode trazer uma Premium que ela vestiu com a assinatura e que não é dela: essa volta pro que ela
  // pode vestir (semTrancadas). No app, um passo que por isso não muda mais nada é pulado.
  let de = historico.pop();
  while (APP && de && iguais(semTrancadas(de), atual)) de = historico.pop();
  if (de) mostraAtual(de);
  else pinta();
});

// ------------------------------------------------------------------ pintar a tela a partir do estado

/** desligado sem perder o foco (com `disabled`, quem usa o teclado voltava pro começo da página) */
const desliga = (id: string, sim: boolean) => $(id).setAttribute('aria-disabled', String(sim));
function pinta() {
  $('volta').hidden = APP ? false : tela === 'aparece' || (tela === 'inicio' && !salvo);
  desliga('volta', !!ocupado);

  if (tela === 'inicio') {
    const espera = leitura === 'lendo' && !esperouInicio && !recomecou;
    $('procurando').hidden = !espera;
    $('gente').hidden = espera;
    $('pe-inicio').hidden = espera;
    for (const r of todos<HTMLInputElement>('input[name="pessoa"]')) r.checked = r.value === escolhida;
    $<HTMLButtonElement>('continuar').disabled = !escolhida;
    recado('r-inicio', espera ? null : recadoInicio());
    recado('r-retoma-inicio', espera ? null : recadoRetoma());
  }

  if (tela === 'editor') {
    for (const p of pintados) {
      const vale = p.g.vale?.(atual) ?? true;
      const id = p.g.le(atual);
      const aviso = p.g.recado?.(atual) ?? '';
      p.caixa.hidden = !vale && !aviso;
      p.opcoes.hidden = !vale;
      p.aviso.hidden = !aviso;
      poeTexto(p.aviso, aviso);
      poeTexto(p.nome, vale ? (p.g.dito?.[id] ?? nomeDe(p.g.opcoes, id, linguaAtual())) : '');
      for (const r of p.radios) r.checked = r.value === id;
    }
    pintaSelos();
    desliga('desfazer', !historico.length || saindo);
    desliga('salvar', !!ocupado || saindo || performance.now() < salvarEm);
    poeTexto($('salvar'), ocupado ? t('salvando') : APP && salvoAgora ? t('salvo') : leitura === 'sem-banco' ? 'Ver como fica' : t('salvar'));
    recado('r-editor', recadoEditor());
  }

  if (!__APP__ && tela === 'aparece') {
    const aviso = recadoAparece();
    $('situacao').hidden = !!aviso;
    poeTexto($('situacao').querySelector('span')!, 'Boneco salvo');
    recado('r-aparece', aviso);
    recado('r-retoma-aparece', recadoRetoma());
    const t = palco.tempos();
    const seg = (x: number) => `${(x / 1000).toFixed(2).replace('.', ',')} s`;
    poeTexto($('detalhes'), t.n ? `${t.n === 1 ? '1 troca' : `${t.n} trocas`} nesta visita, do toque à imagem nova. Mediana: ${seg(t.mediana)}. A mais lenta: ${seg(t.maior)}.` : 'Nenhuma troca nesta visita.');
    const semBanco = leitura === 'sem-banco';
    $('r-parecer').hidden = !semBanco;
    $('parecer').hidden = semBanco;
  }
}

// ------------------------------------------------------------------ o palco

palco.aoGirar((g, pelaPessoa) => {
  if (pelaPessoa && !dicaVista) viuDica();
  const giro = $('giro');
  giro.setAttribute('aria-valuenow', String(g));
  giro.setAttribute('aria-valuetext', Math.abs(g) < 10 ? t('deFrente') : Math.abs(g) > 170 ? t('deCostas') : t('graus', { n: Math.abs(g) }));
});
/**
 * Salvar fica no mesmo lugar do Continuar, e a tela pode travar enquanto o boneco abre. Por isso, ele só vale pra
 * um toque dado depois que o boneco aparece (ou que a página diz que ele não abriu).
 */
let salvarEm = 0;
/** no app: o 'pronto' sai uma vez, no primeiro quadro; o 'sem3d', a cada vez que o 3D para */
let avisouPronto = false;
function mudouPalco(e: EstadoPalco) {
  if (APP && e === 'pronto' && !avisouPronto) {
    avisouPronto = true;
    envia({ t: 'pronto', protocolo: 1 });
  }
  if (APP && (e === 'falhou' || e === 'perdido')) envia({ t: 'sem3d', motivo: palco.motivo() });
  if (e === 'abrindo') salvarEm = Infinity;
  else if (salvarEm === Infinity) {
    salvarEm = performance.now() + ESCUDO;
    window.setTimeout(pinta, ESCUDO + 30);
  }
  if (tela === 'editor') pinta();
  contaDica();
  const ruim = e === 'falhou' || e === 'perdido';
  const tinhaFoco = document.activeElement === $('de-novo-3d');
  $('sem3d').hidden = e === 'pronto';
  $('sem3d').querySelector<HTMLElement>('.roda')!.hidden = ruim;
  poeTexto($('sem3d-t'), e === 'falhou' ? t('naoAbriu') : e === 'perdido' ? t('parou') : t('abrindo'));
  $('de-novo-3d').hidden = !ruim;
  if (tinhaFoco && e === 'pronto') $('giro').focus();
}
$('de-novo-3d').addEventListener('click', () => void palco.abre(paraCfg(atual)));

// ------------------------------------------------------------------ as fotos da tela "Como ele aparece"

let vezFoto = 0;
function poeFotos(f: { rosto: string; pulo: string } | null, semPulo: string) {
  for (const img of todos<HTMLImageElement>('[data-foto]')) {
    const url = f?.[img.dataset.foto as 'rosto' | 'pulo'];
    img.hidden = !url;
    if (url) img.src = url;
    else img.removeAttribute('src');
  }
  for (const s of todos('[data-sem]')) s.hidden = !!f;
  poeTexto(document.querySelector<HTMLElement>('[data-sem="pulo"]')!, semPulo);
}
/** `limpa` = tira já as fotos de antes (elas são de outro boneco) */
async function fazFotos(limpa = true) {
  const vez = ++vezFoto;
  const vale = () => vez === vezFoto && tela === 'aparece';
  if (limpa) poeFotos(null, 'Tirando a foto…');
  $('r-foto').hidden = true;
  // a tela nova aparece antes da conta pesada
  await doisQuadros();
  if (!vale()) return;
  const abriu = await palco.abre(paraCfg(pronto));
  if (!vale()) return;
  const fotos = abriu ? palco.fotografa() : null;
  poeFotos(fotos, 'Sem foto');
  $('r-foto').hidden = !!fotos;
}
if (!__APP__) $('de-novo-foto').addEventListener('click', () => void fazFotos());

if (!__APP__) $('mudar').addEventListener('click', () => abreEditor(pronto, 'aparece'));
if (!__APP__) $('recomecar').addEventListener('click', async () => {
  const texto = salvo ? 'O boneco salvo só muda quando você salvar outro.' : 'Este boneco se perde.';
  if ((await pergunta({ titulo: 'Começar de novo?', texto, ouro: 'Ficar com este', outro: 'Começar de novo' })) !== 'outro') return;
  recomecou = true;
  aceitou = false;
  escolhida = null;
  poeRascunho(null);
  vaiPara('inicio');
});

// ------------------------------------------------------------------ salvar

type Grava = (d: Record<string, unknown>) => Promise<void>;
let gravaBoneco: Grava | null = null;
let gravaParecer: Grava | null = null;

/** quando salvar pode apagar algo que a pessoa não está vendo, pergunta antes */
function antesDeSalvar(): Pergunta | null {
  const p = { titulo: t('trocarTitulo'), ouro: t('agoraNao'), outro: t('salvarPorCima') };
  if (guardado === 'mais-nova') return { ...p, texto: APP ? t('trocaMaisNova') : 'Ele foi feito numa versão mais nova desta página. Se você salvar agora, ele se perde.' };
  if (guardado === 'estranho') return { ...p, texto: t('trocaEstranho') };
  if (guardado === 'ajustado') return { ...p, texto: t('trocaAjustado') };
  if (salvo && !iguais(salvo, atual) && !(base && iguais(base, salvo))) return { ...p, texto: t(base ? 'trocaOutro' : 'trocaJaTem') };
  // (só no protótipo: no app a leitura é sempre 'certa', o boneco salvo vem junto com a página)
  if (leitura !== 'certa') return { ...p, titulo: 'Salvar mesmo assim?', texto: salvo ? 'Pode existir uma versão mais nova do seu boneco. Se existir, este entra no lugar dela.' : 'Não consegui ver se você já tem um boneco salvo. Se tiver, este entra no lugar dele.', outro: 'Salvar' };
  return null;
}
/** a leitura respondeu (ou já se sabe que não vai responder) */
let leu = () => {};
const primeiraLeitura = new Promise<void>((ok) => (leu = ok));
/** o que chegou do banco enquanto esta página gravava */
let adiado: { dado: Record<string, unknown> | undefined; confirmado: boolean } | null = null;
async function salvar() {
  if (ocupado || folha.open || saindo) return;
  if (leitura === 'lendo') {
    // o banco ainda está abrindo ou respondendo: espera por ele, com o botão em "Salvando…"
    ocupado = 'esperando';
    pinta();
    await ligacao;
    if (leitura === 'lendo') await Promise.race([primeiraLeitura, new Promise((ok) => window.setTimeout(ok, ESPERA_LER))]);
    // se a pessoa abriu a folha de uma peça enquanto isso, primeiro ela responde
    await new Promise<void>(semFolha);
    ocupado = '';
    pinta();
  }
  if (!gravaBoneco) return mostraPronto(atual);
  const duvida = antesDeSalvar();
  if (duvida && (await pergunta(duvida)) !== 'outro') return;
  const meu = (enviado = atual);
  const em = new Date().toISOString();
  ocupado = 'gravando';
  falha = '';
  pinta();
  const certo = await gravaBoneco(APP ? { ...meu, em } : { ...meu, em, trocas: palco.tempos() }).then(
    () => true,
    () => false,
  );
  ocupado = '';
  if (certo) {
    ficouSalvo(meu, em);
    mostraSalvo(meu);
  } else {
    semResposta.add(em);
    falha = 'erro';
    pinta();
  }
  const a = adiado;
  adiado = null;
  if (a && (!certo || String(a.dado?.em ?? '') > em)) chegouBoneco(a.dado, a.confirmado);
}
function ficouSalvo(b: Boneco, em: string) {
  salvo = base = b;
  guardado = 'ok';
  leitura = 'certa';
  outro = null;
  chegouFechado = '';
  falha = '';
  atrasada = false;
  recomecou = false;
  semResposta.delete(em);
  if (em > gravadoEm) gravadoEm = em;
  if (tela !== 'editor') return;
  // daqui pra frente, "mudou" é em relação ao que está salvo, e é pra ele que Voltar leva
  aoAbrir = b;
  origem = 'aparece';
  guardaRascunho();
}
/** no app: o "Salvo" fica um instante no botão, e então o app fecha a tela */
let salvoAgora = false;
/** depois de salvar, mostra como ele aparece; com a folha de uma peça aberta, espera a resposta */
function mostraSalvo(b: Boneco) {
  if (APP) {
    // daqui até o app fechar, nada mais muda (um segundo toque em Salvar, uma opção, o voltar só adianta o 'fecha')
    saindo = true;
    salvoAgora = true;
    pinta();
    tempoDeSair = window.setTimeout(fecha, 650);
    return;
  }
  pinta();
  semFolha(() => {
    if (tela === 'editor' && iguais(atual, b)) return mostraPronto(b);
    if (tela === 'editor' && !falha) falha = 'mudou';
    pinta();
  });
}
$('salvar').addEventListener('click', (e) => {
  if (horaDoToque(e) >= salvarEm) void salvar();
});

// ------------------------------------------------------------------ o que chega do banco

function chegouBoneco(dado: Record<string, unknown> | undefined, confirmado: boolean) {
  const c = confere(dado);
  const novo = c.estado === 'ok' || c.estado === 'ajustado' ? c.boneco : null;
  const em = typeof dado?.em === 'string' ? dado.em : '';
  if (confirmado) leitura = 'certa';
  // enquanto esta página grava, o que vale é a resposta da gravação; o que chegar fica pra depois dela
  if (ocupado === 'gravando') {
    adiado = { dado, confirmado };
    return;
  }
  guardado = c.estado;

  if (novo && falha === 'erro' && enviado && iguais(novo, enviado)) {
    // a gravação que tinha passado do prazo chegou: está salva
    ficouSalvo(novo, em);
    return mostraSalvo(novo);
  }
  const jaConhecia = novo && salvo && iguais(novo, salvo);
  if (jaConhecia) return pinta();
  // uma gravação velha DESTA página passou na frente da última: o que está na tela continua valendo
  atrasada = !!novo && semResposta.has(em) && em < gravadoEm;
  salvo = novo;
  if (!novo) {
    outro = null;
    if (tela === 'editor' && (c.estado === 'mais-nova' || c.estado === 'estranho')) chegouFechado = c.estado;
    return pinta();
  }
  chegouFechado = '';
  if (atrasada) {
    base = novo;
    outro = null;
    return pinta();
  }

  if (tela === 'inicio') {
    // quem recomeçou ou já escolheu alguém não é tirado do lugar
    if (!recomecou && !escolhida) return mostraPronto(novo);
  } else if (tela === 'aparece') return trocaPronto(novo);
  else if (iguais(novo, atual) || (base && iguais(novo, base))) outro = null;
  else if (mexeu() || origem === 'inicio') outro = novo;
  else return adota(novo);
  pinta();
}

// ------------------------------------------------------------------ o parecer (só no protótipo)

let chegouParecer: (dado: Record<string, unknown> | undefined) => void = () => {};
if (!__APP__) chegouParecer = ligaParecer();
function ligaParecer() {
const textoParecer = $<HTMLTextAreaElement>('p-texto');
const respostas = todos<HTMLInputElement>('input[name="resposta"]');
/** a pessoa mexeu e ainda não enviou: o que chega do banco não apaga */
let parecerMexido = false;
let enviandoParecer = false;
const mexeuNoParecer = () => {
  parecerMexido = true;
  estadoParecer('');
};
for (const r of respostas) r.addEventListener('change', mexeuNoParecer);
textoParecer.addEventListener('input', mexeuNoParecer);

/** `mostra` = rola até a resposta de um envio; sem isso, ela podia ficar abaixo da tela e parecer que nada aconteceu */
function estadoParecer(t: string, tom: '' | 'erro' | 'certo' = '', mostra = false) {
  $('p-estado').dataset.tom = tom;
  poeTexto($('p-estado'), t);
  if (mostra) $('p-estado').scrollIntoView({ block: 'nearest' });
}
function enviada(iso: unknown): string {
  const d = new Date(typeof iso === 'string' ? iso : NaN);
  const quando = Number.isNaN(d.getTime()) ? '' : ' em ' + d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return `Resposta enviada${quando}. Nada foi publicado.`;
}
function chegou(dado: Record<string, unknown> | undefined) {
  if (!dado || parecerMexido || enviandoParecer) return;
  const r = respostas.find((x) => x.value === dado.resposta);
  if (!r) return;
  r.checked = true;
  textoParecer.value = typeof dado.texto === 'string' ? dado.texto.slice(0, 2000) : '';
  estadoParecer(enviada(dado.em), 'certo');
}
$<HTMLFormElement>('parecer').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (enviandoParecer) return;
  if (!gravaParecer) return estadoParecer('Ainda não dá pra enviar. Tente de novo daqui a pouco.', 'erro', true);
  const r = respostas.find((x) => x.checked);
  if (!r) {
    estadoParecer('Escolha uma das duas respostas.', 'erro');
    respostas[0].focus();
    return;
  }
  const dado = { resposta: r.value, texto: textoParecer.value.trim().slice(0, 2000), em: new Date().toISOString() };
  enviandoParecer = true;
  parecerMexido = false;
  desliga('p-enviar', true);
  poeTexto($('p-enviar'), 'Enviando…');
  estadoParecer('');
  try {
    await gravaParecer(dado);
    // se a pessoa continuou escrevendo enquanto enviava, o aviso conta
    estadoParecer(parecerMexido ? 'Enviei o que estava escrito antes. Envie de novo pra guardar o resto.' : enviada(dado.em), 'certo', true);
  } catch {
    parecerMexido = true;
    estadoParecer('Não consegui enviar. O que você escreveu continua aqui. Tente de novo ou responda no chat.', 'erro', true);
  }
  enviandoParecer = false;
  desliga('p-enviar', false);
  poeTexto($('p-enviar'), 'Enviar resposta');
});
return chegou;
}

// ------------------------------------------------------------------ ligar

/**
 * Se esta página for publicada de novo com o editor aberto, o claude.ai troca a página sozinho: o que a pessoa
 * estava montando vai junto, e passa pela mesma conferência do rascunho. Fora do claude.ai, `hot` não existe.
 */
type Hot = { snapshot?(f: () => unknown): void; ready?(f: (d: unknown) => void): void; data?: unknown };
function seguraEdicao() {
  const chegou = (x: unknown) => {
    const e = edicaoDe((x as { editor?: unknown } | null | undefined)?.editor);
    if (e && tela !== 'editor') retoma(e);
  };
  try {
    const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot;
    hot?.snapshot?.(() => (tela === 'editor' && mexeu() ? { editor: { atual, aoAbrir, origem, aceitou } } : {}));
    if (hot?.ready) hot.ready(chegou);
    else chegou(hot?.data);
  } catch (e) {
    console.warn('sem retomar a edição', e);
  }
}

async function liga() {
  window.setTimeout(() => {
    esperouInicio = true;
    pinta();
  }, ESPERA_INICIO);
  // (carregado só aqui: no app, o esbuild tira o banco do pacote)
  const { abreBanco, acompanha, gravador } = await import('./banco');
  db = await abreBanco();
  if (!db) {
    leitura = 'sem-banco';
    return pinta();
  }
  gravaBoneco = gravador(db, DOC_BONECO);
  gravaParecer = gravador(db, DOC_PARECER);
  acompanha(db, DOC_BONECO, {
    chegou(dado, confirmado) {
      chegouBoneco(dado, confirmado);
      if (confirmado) leu();
    },
    demorou() {
      if (leitura === 'lendo') leitura = 'demorou';
      leu();
      pinta();
    },
    falhou() {
      leitura = 'erro';
      leu();
      pinta();
    },
  });
  acompanha(db, DOC_PARECER, { chegou: chegouParecer, demorou() {}, falhou() {} });
}

// ------------------------------------------------------------------ no app

/** a foto do rosto pro app (quadrada, ≤ 320 px); null se o 3D não estiver de pé */
function fotoDoRosto(): string | null {
  const f = palco.fotografa({ soRosto: true });
  return f?.rosto?.startsWith('data:image/png;base64,') ? f.rosto : null;
}
function ligaApp(a: NonNullable<typeof APP>): Promise<void> {
  const c = confere(a.look);
  guardado = c.estado;
  leitura = 'certa';
  esperouInicio = true;
  salvo = c.estado === 'ok' || c.estado === 'ajustado' ? c.boneco : null;
  libera(salvo);
  // gravar é mandar pro app: quem guarda é ele (por conta, no aparelho, até existir a tabela)
  gravaBoneco = async (d) => {
    const { v, cabeca, corpo } = d as Boneco;
    const look = { v, cabeca, corpo } as Boneco;
    envia({ t: 'grava', look, premium: premiumVestidas(look), foto: fotoDoRosto(), em: String(d.em) });
    gravouNoApp = true;
    libera(look);
  };
  ouve((m) => {
    if (m.t === 'premium') {
      if (!m.premium && premium) libera(atual);
      premium = m.premium;
      // voltou do /premium com a assinatura: a peça que ela tinha tocado entra
      const p = pendente;
      if (premium && p && tela === 'editor' && !folha.open && !ocupado) void escolhe(p.g, p.id);
      else pinta();
    } else if (m.t === 'voltar') {
      if (folha.open) fechaFolha('fechou');
      else void volta();
    } else if (m.t === 'pausa') palco.liga(false);
    else if (m.t === 'segue') palco.liga(tela === 'editor');
  });
  if (salvo) abreEditor(salvo, 'aparece');
  else {
    // o 3D já abre por trás da escolha da pessoa: o 'pronto' sai no primeiro quadro, e o editor abre sem espera
    void palco.abre(paraCfg(partida('bia')));
    vaiPara('inicio');
  }
  return Promise.resolve();
}

poeAba(ABAS_VISTAS[0].id);
mudouPalco('fechado');
pinta();
// (com `__APP__` constante, o esbuild tira do app o banco, o parecer e o recarregar do claude.ai)
if (!__APP__) seguraEdicao();
const ligacao = __APP__ ? ligaApp(APP!) : liga();
