// Testa a página do boneco do APP (out/b3d-editor-app/index.html, de app.mjs) num Chrome sem janela e sem placa,
// com um app de mentira: `window.__PERCEVA_BONECO__` antes de carregar e um `ReactNativeWebView` que guarda o que a
// página manda. Confere o contrato (protocolo.ts), as Premium (cadeado, paywall, a regra de quando a assinatura
// acaba), Salvar (o look e a foto do rosto), o voltar, o vivo, a chave das Premium, o inglês e que nada sai pra rede.
// Tira as fotos de 390×844 em out/b3d-editor-app/teste/ (olhe pra elas).
// Uso (de tools/video): node src/b3d-editor/app.mjs && node src/b3d-editor/teste/app.mjs [porta]
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inflateSync } from 'node:zlib';
import { SEM_PLACA, abreChrome } from '../../b3d-orbita/teste/chrome.mjs';
import { espera, placar } from './comum.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const OUT = join(AQUI, '..', '..', '..', 'out', 'b3d-editor-app');
const FOTOS = join(OUT, 'teste');
const PAGINA = pathToFileURL(join(OUT, 'index.html')).href;
const PORTA = Number(process.argv[2] ?? 9351);
mkdirSync(FOTOS, { recursive: true });
const P = placar();

// ---- o Chrome (o de b3d-orbita/teste/chrome.mjs), com um ouvido na rede: pega o WebSocket que ele abre
const WS = globalThis.WebSocket;
let sock = null;
globalThis.WebSocket = class extends WS {
  constructor(...a) {
    super(...a);
    sock = this;
  }
};
const c = await abreChrome(PORTA, SEM_PLACA);
globalThis.WebSocket = WS;
const pedidos = [];
sock.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.method === 'Network.requestWillBeSent') pedidos.push({ url: m.params.request.url, tipo: m.params.type, doc: m.params.documentURL });
});
const { cdp, js, erros } = c;
await cdp('Network.enable');
await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

const ate = async (expr, limite = 60000) => {
  const fim = Date.now() + limite;
  for (;;) {
    const v = await js(expr);
    if (v) return v;
    if (Date.now() > fim) throw new Error(`não aconteceu em ${limite} ms: ${expr}`);
    await espera(60);
  }
};
const msgs = () => js('window.__msgs');
/** espera a mensagem `t` (a partir da posição `desde`) e devolve ela */
const chega = async (t, desde = 0, limite = 60000) => {
  await ate(`(window.__msgs || []).slice(${desde}).some((m) => m.t === ${JSON.stringify(t)})`, limite);
  return (await msgs()).slice(desde).find((m) => m.t === t);
};
const quantas = async () => (await msgs()).length;
const recebe = (m) => js(`window.__percevaBoneco.recebe(${JSON.stringify(m)}), 1`);

const TEMA_ESCURO = { fundo: '#0A0E26', superficie: '#151A3D', tinta: '#EEEAFB', tintaFraca: '#B4B1D8', destaque: '#B3A3FF', escuro: true };
const TEMA_CLARO = { fundo: '#FFFFFF', superficie: '#F3F1FA', tinta: '#1B1836', tintaFraca: '#5D5A78', destaque: '#6F51F0', escuro: false };
const ABRE = { protocolo: 1, modo: 'editor', look: null, premium: false, premiumLiberado: true, lang: 'pt', tema: TEMA_ESCURO, rascunho: 'boneco-rascunho-teste' };

let roteiro = null;
/**
 * abre a página como o app abriria (`cfg` = o __PERCEVA_BONECO__; undefined = o app não entregou nada). `antes` roda
 * antes da página, como a injeção do app (pra pôr um rascunho no localStorage, ou entregar o cfg atrasado).
 */
async function abre(cfg, antes = '') {
  if (roteiro) await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: roteiro });
  const fonte = `window.__msgs = []; window.ReactNativeWebView = { postMessage: (s) => window.__msgs.push(JSON.parse(s)) }; ${cfg === undefined ? '' : `window.__PERCEVA_BONECO__ = ${JSON.stringify(cfg)};`} ${antes}`;
  roteiro = (await cdp('Page.addScriptToEvaluateOnNewDocument', { source: fonte })).identifier;
  await cdp('Page.navigate', { url: 'about:blank' });
  await cdp('Page.navigate', { url: PAGINA });
  await ate(`document.readyState === 'complete' && Array.isArray(window.__msgs)`);
}
/** a página ignora os toques por 0,7 s depois que a tela muda (o toque duplo): espera como uma pessoa */
const livre = () => ate(`!document.getElementById('app') || document.getElementById('app').dataset.toque !== 'espera'`, 5000);
async function toca(sel) {
  await livre();
  if (sel === '#salvar') await ate(`document.getElementById('salvar').getAttribute('aria-disabled') !== 'true'`, 30000);
  await js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) throw new Error('não achei ${sel}'); e.click(); return 1; })()`);
  await espera(120);
}
/** um toque de verdade (o mouse do Chrome: pointerdown, click com detail 1) no meio do elemento */
async function tocaDeVerdade(sel) {
  const [x, y] = await js(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
}
/** uma tecla de verdade (`key` como no KeyboardEvent; ' ' é o Espaço) */
async function tecla(key) {
  const k = key === ' ' ? { key: ' ', code: 'Space', windowsVirtualKeyCode: 32 } : { key, code: key, windowsVirtualKeyCode: { ArrowRight: 39, ArrowLeft: 37, ArrowDown: 40, ArrowUp: 38 }[key] };
  await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...k });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
}
/** as mensagens do tipo `t` a partir de `desde` */
const doTipo = async (t, desde = 0) => (await msgs()).slice(desde).filter((m) => m.t === t);
/** o roteiro que põe um rascunho no localStorage antes de a página ler */
const comRascunho = (chave, edicao) => `try { if (location.protocol === 'file:') localStorage.setItem(${JSON.stringify(chave)}, ${JSON.stringify(JSON.stringify(edicao))}); } catch {}`;
const marcado = (grupo) => js(`document.querySelector('input[name="g-${grupo}"]:checked')?.value ?? null`);
const folhaAberta = () => js(`document.getElementById('folha')?.open ?? false`);
async function foto(nome) {
  const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(FOTOS, nome + '.png'), Buffer.from(data, 'base64'));
  return lePng(Buffer.from(data, 'base64'));
}
/** rola a lista de opções até o grupo (pra foto) */
const rolaAte = (id) => js(`(() => { const g = document.getElementById('grupo-${id}'), o = document.getElementById('opcoes'); o.scrollTop = g.offsetTop - 8; return o.scrollTop; })()`);

async function rodada(nome, f) {
  console.log('\n' + nome);
  try {
    await f();
  } catch (e) {
    P.ok(false, nome + ': ' + String(e.message ?? e).split('\n')[0]);
  }
}

await js(`localStorage.clear(), 1`).catch(() => {});
let gravado = null;

// ------------------------------------------------------------------ 1. editor sem boneco, sem Premium
await rodada('editor, sem boneco, sem Premium (pt)', async () => {
  await abre(ABRE);
  await js(`localStorage.removeItem('boneco-rascunho-teste'), 1`);
  const pronto = await chega('pronto');
  P.ok(pronto?.protocolo === 1, "'pronto' com o protocolo", JSON.stringify(pronto));
  P.ok(await js(`!document.getElementById('inicio').hidden && document.querySelectorAll('#gente .pessoa').length === 9`), 'abre na escolha das 9 pessoas');
  P.ok(await js(`document.documentElement.lang`) === 'pt-BR', '<html lang> = pt-BR');
  P.ok(await js(`!document.getElementById('volta').hidden`), 'o voltar aparece');
  await foto('editor-pt-inicio');

  await toca('#pessoa-caio');
  await toca('#continuar');
  await ate(`!document.getElementById('editor').hidden && document.getElementById('sem3d').hidden`);
  P.ok(true, 'escolheu o Caio e o editor abriu com o boneco');
  P.ok((await js(`[...document.querySelectorAll('#abas button')].map((b) => b.textContent).join(',')`)) === 'Rosto,Roupa,Extras,Corpo', 'quatro abas', await js(`[...document.querySelectorAll('#abas button')].map((b) => b.textContent).join(',')`));

  await toca('#aba-roupa');
  await toca('#cima-camiseta');
  P.ok((await marcado('cima')) === 'camiseta', 'uma peça grátis (camiseta) entra');

  // uma Premium sem a assinatura
  await toca('#aba-rosto');
  const antes = await quantas();
  P.ok((await js(`document.querySelector('#chapeu-bone').getAttribute('aria-label')`)) === 'Boné, Premium, com cadeado', 'o rótulo da Premium fala do cadeado', await js(`document.querySelector('#chapeu-bone').getAttribute('aria-label')`));
  await toca('#chapeu-bone');
  const pw = await chega('paywall', antes, 5000);
  P.ok(pw?.peca === 'chapeu:bone', "tocar no Boné sem Premium → 'paywall' chapeu:bone", JSON.stringify(pw));
  P.ok((await marcado('chapeu')) === 'nada', 'e o Boné NÃO entra');
  P.ok((await js(`document.querySelector('#chapeu-bone').closest('label').querySelector('.selo').dataset.estado`)) === 'fechada', 'o selo é o cadeado');

  // a foto de um grupo com cadeados
  await toca('#aba-extras');
  await rolaAte('colar');
  await espera(300);
  await foto('editor-pt-extras-cadeados');
  await toca('#aba-rosto');
  await rolaAte('chapeu');
  await espera(300);
  await foto('editor-pt-rosto-chapeus');

  // a assinatura chegou: o Boné (que ela tinha tocado) entra
  await recebe({ t: 'premium', premium: true });
  await ate(`document.querySelector('input[name="g-chapeu"]:checked')?.value === 'bone'`, 5000);
  P.ok(true, "com 'premium':true, o Boné entra");
  P.ok((await js(`document.querySelector('#chapeu-bone').closest('label').querySelector('.selo').dataset.estado`)) === 'aberta', 'o selo vira a estrela');
  await espera(400);
  await foto('editor-pt-com-bone');

  // salvar
  const antes2 = await quantas();
  await toca('#salvar');
  const g = await chega('grava', antes2, 20000);
  gravado = g;
  P.ok(g?.look?.v === 3 && g.look.cabeca?.chapeu === 'bone' && g.look.corpo?.cima === 'camiseta' && g.look.corpo?.de === 'caio', "'grava' com o look (v3, Boné, camiseta, corpo do Caio)", JSON.stringify(g?.look?.cabeca));
  P.ok(Array.isArray(g?.premium) && g.premium.length === 1 && g.premium[0] === 'bone', "'premium' = ['bone']", JSON.stringify(g?.premium));
  P.ok(typeof g?.em === 'string' && !Number.isNaN(Date.parse(g.em)), "'em' é uma data ISO", g?.em);
  const ok = typeof g?.foto === 'string' && g.foto.startsWith('data:image/png;base64,') && g.foto.length < 600000;
  P.ok(ok, 'a foto é um PNG em data URL (< 600 000 caracteres, o limite de leMensagem)', `${g?.foto?.length} caracteres`);
  if (ok) {
    const png = lePng(Buffer.from(g.foto.split(',')[1], 'base64'));
    writeFileSync(join(FOTOS, 'foto-do-rosto.png'), Buffer.from(g.foto.split(',')[1], 'base64'));
    P.ok(png.w === png.h && png.w <= 320, 'a foto é quadrada e ≤ 320 px', `${png.w}×${png.h}`);
    const { cheios, cores } = conta(png);
    P.ok(cheios > 0.08 && cores > 40, 'a foto não está em branco', `${(cheios * 100).toFixed(0)}% de pixels com cor, ${cores} cores`);
  }
  const fecha = await chega('fecha', antes2, 5000);
  P.ok(fecha?.salvo === true, "depois de salvar, 'fecha' {salvo:true}", JSON.stringify(fecha));
  await espera(500);
  P.ok((await doTipo('grava', antes2)).length === 1 && (await doTipo('fecha', antes2)).length === 1, "um 'grava' e um 'fecha' só", JSON.stringify((await msgs()).slice(antes2).map((m) => m.t)));

  // a assinatura acabou (o app fechou a tela no 'fecha'; abre de novo, e ela acaba com a tela aberta): o que está
  // vestido fica, outra Premium pede de novo, a grátis funciona
  await abre({ ...ABRE, look: gravado.look, premium: true });
  await chega('pronto');
  await recebe({ t: 'premium', premium: false });
  await espera(200);
  P.ok((await marcado('chapeu')) === 'bone', 'sem a assinatura, o Boné vestido continua');
  const antes3 = await quantas();
  await toca('#chapeu-gorro');
  const pw2 = await chega('paywall', antes3, 5000);
  P.ok(pw2?.peca === 'chapeu:gorro' && (await marcado('chapeu')) === 'bone', "outra Premium (Gorro) → 'paywall' e não entra", JSON.stringify(pw2));
  await toca('#chapeu-nada');
  P.ok((await marcado('chapeu')) === 'nada', 'tirar o Boné é livre');
  await toca('#oculos-redondo');
  P.ok((await marcado('oculos')) === 'redondo', 'uma grátis (óculos redondo) entra');
  const antes4 = await quantas();
  await toca('#chapeu-bone');
  P.ok((await marcado('chapeu')) === 'bone' && !(await msgs()).slice(antes4).some((m) => m.t === 'paywall'), 'o Boné que já era dele volta sem pedir Premium');
});

// ------------------------------------------------------------------ 2. abrir de novo com o boneco salvo
await rodada('abrir de novo com o boneco salvo', async () => {
  if (!gravado) throw new Error('não gravou na rodada 1');
  await abre({ ...ABRE, look: gravado.look });
  await chega('pronto');
  P.ok(await js(`!document.getElementById('editor').hidden && document.getElementById('inicio').hidden`), 'com boneco salvo, abre direto no editor');
  const certos = await js(`(() => { const L = ${JSON.stringify(gravado.look)}; const ruins = []; for (const i of document.querySelectorAll('#opcoes input[type=radio]:checked')) { const g = i.name.slice(2); const parte = g in L.cabeca ? L.cabeca : L.corpo; if (parte[g] !== i.value) ruins.push(g + '=' + i.value); } return { n: document.querySelectorAll('#opcoes input[type=radio]:checked').length, ruins }; })()`);
  P.ok(certos.n >= 20 && certos.ruins.length === 0, 'o mesmo estado (cada grupo marcado igual ao look salvo)', `${certos.n} grupos; diferentes: ${certos.ruins.join(', ') || 'nenhum'}`);
  P.ok((await marcado('chapeu')) === 'bone' && (await js(`document.querySelector('#chapeu-bone').closest('label').querySelector('.selo').dataset.estado`)) === 'aberta', 'o Boné salvo vale mesmo sem a assinatura');

  // voltar com uma folha aberta fecha a folha
  await toca('#aba-corpo');
  await toca('#bracoD-robotico');
  P.ok(await folhaAberta(), 'o braço robótico abre a folha do aceite');
  const antes = await quantas();
  await recebe({ t: 'voltar' });
  await espera(250);
  P.ok(!(await folhaAberta()) && (await marcado('bracoD')) === 'sem' && !(await msgs()).slice(antes).some((m) => m.t === 'fecha'), "'voltar' com a folha aberta fecha a folha (sem 'fecha', sem o braço)");

  // voltar com mudança pergunta; voltar de novo fecha a pergunta; "Sair sem salvar" manda 'fecha' {salvo:false}
  await toca('#aba-roupa');
  await toca('#cima-jaqueta');
  await recebe({ t: 'voltar' });
  await ate(`document.getElementById('folha').open`, 5000);
  P.ok((await js(`document.getElementById('f-titulo').textContent`)) === 'Sair sem salvar?', "'voltar' com mudança pergunta \"Sair sem salvar?\"");
  await recebe({ t: 'voltar' });
  await espera(250);
  P.ok(!(await folhaAberta()) && !(await js(`document.getElementById('editor').hidden`)), "'voltar' de novo fecha a pergunta e fica no editor");
  await recebe({ t: 'voltar' });
  await ate(`document.getElementById('folha').open`, 5000);
  await toca('#f-outro');
  const f = await chega('fecha', antes, 5000);
  P.ok(f?.salvo === false, "\"Sair sem salvar\" → 'fecha' {salvo:false}", JSON.stringify(f));
});

// ------------------------------------------------------------------ 3. o vivo
await rodada('modo vivo', async () => {
  await abre({ ...ABRE, modo: 'vivo', look: gravado?.look ?? null });
  const p = await chega('pronto');
  P.ok(p?.protocolo === 1, "o vivo manda 'pronto'");
  P.ok(await js(`!document.getElementById('app') && !document.querySelector('button, input') && !!document.querySelector('#vivo canvas')`), 'só o palco, sem nenhum controle');
  await espera(300);
  await foto('vivo');
  const [x, y] = [195, 420];
  const antes = await quantas();
  for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  const t = await chega('toque', antes, 5000);
  P.ok(t?.t === 'toque', "um toque no boneco → 'toque'");
  await recebe({ t: 'pausa' });
  await recebe({ t: 'segue' });
  await espera(200);
  P.ok(!(await msgs()).some((m) => m.t === 'sem3d' || m.t === 'erro'), "'pausa' e 'segue' sem erro");
});

// ------------------------------------------------------------------ 4. a chave das Premium desligada
await rodada('premiumLiberado: false', async () => {
  await abre({ ...ABRE, premiumLiberado: false });
  await chega('pronto');
  await toca('#pessoa-bia');
  await toca('#continuar');
  await ate(`!document.getElementById('editor').hidden`);
  const r = await js(`({ premium: document.querySelectorAll('.op.premium, .selo').length, ids: ['chapeu-bone','oculos-sol','cima-regata','mao-garrafa','pes-tenis','baixo-short'].filter((id) => document.getElementById(id)).length, extras: !!document.getElementById('aba-extras'), chapeu: !!document.getElementById('grupo-chapeu'), abas: [...document.querySelectorAll('#abas button')].map((b) => b.textContent).join(',') })`);
  P.ok(r.premium === 0 && r.ids === 0, 'nenhuma opção Premium no DOM', JSON.stringify(r));
  P.ok(!r.extras && !r.chapeu, 'sem a aba Extras e sem o grupo dos chapéus (ficariam só com o "sem nada")', r.abas);
});

// ------------------------------------------------------------------ 5. em inglês (e no tema claro)
await rodada('lang en (tema claro)', async () => {
  await abre({ ...ABRE, lang: 'en', tema: TEMA_CLARO });
  await chega('pronto');
  P.ok(await js(`document.documentElement.lang`) === 'en', '<html lang> = en');
  const PT = /(Comece|Depois|Continuar|Voltar|Meu boneco|Rosto|Roupa|Corpo|Salvar|Desfazer|Cabelo|Pele|Olhos|Óculos|Brincos|Barba|Peça|Calçado|Cor\b|Sem |Arraste|Abrindo|Procurando|pra |você|não|boneco|Camiseta|Calça|Tênis|Boné|Mãos|Na mão|No pescoço|No pulso|Bolsa|Na cintura|Braço|Perna|direit|esquerd|com cadeado)/;
  const textos = [];
  textos.push(await js('document.body.innerText'));
  await toca('#pessoa-rafa');
  await toca('#continuar');
  await ate(`!document.getElementById('editor').hidden`);
  for (const a of ['rosto', 'roupa', 'extras', 'corpo']) {
    await toca('#aba-' + a);
    textos.push(await js('document.body.innerText'));
  }
  textos.push(await js(`[...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' | ')`));
  textos.push(await js(`[...document.querySelectorAll('[aria-valuetext]')].map((e) => e.getAttribute('aria-valuetext')).join(' | ')`));
  await toca('#bracoE-robotico');
  await ate(`document.getElementById('folha').open`, 5000);
  textos.push(await js(`document.getElementById('folha').innerText`));
  await toca('#f-outro');
  await toca('#aba-roupa');
  await toca('#cima-moletom');
  await recebe({ t: 'voltar' });
  await ate(`document.getElementById('folha').open`, 5000);
  textos.push(await js(`document.getElementById('folha').innerText`));
  await recebe({ t: 'voltar' });
  const tudo = textos.join('\n');
  const achado = tudo.match(PT);
  P.ok(!achado, 'nenhum português no texto visível, nos rótulos e nas folhas', achado ? `achei "${achado[0]}" em: …${tudo.slice(Math.max(0, achado.index - 40), achado.index + 40).replace(/\n/g, ' ')}…` : `${tudo.length} caracteres conferidos`);
  await toca('#aba-extras');
  await espera(300);
  await foto('editor-en-claro-extras');
});

// ------------------------------------------------------------------ 6. os chapéus cabem (na foto e no palco)
await rodada('os chapéus cabem na foto do rosto e no palco', async () => {
  if (!gravado) throw new Error('não gravou na rodada 1');
  // o cabelo mais largo (Black power) e um curto, com os três chapéus mais altos
  for (const cabelo of ['curto', 'black']) {
    const look = { ...gravado.look, cabeca: { ...gravado.look.cabeca, cabelo, chapeu: 'nada' } };
    for (const chapeu of ['gorro', 'chapeu', 'fone']) {
      // (depois do 'fecha' o app fecha a tela: cada chapéu é uma visita)
      await abre({ ...ABRE, look, premium: true });
      await chega('pronto');
      await toca('#chapeu-' + chapeu);
      await espera(250);
      const antes = await quantas();
      await toca('#salvar');
      const g = await chega('grava', antes, 20000);
      const png = lePng(Buffer.from(g.foto.split(',')[1], 'base64'));
      const b = bordas(png);
      writeFileSync(join(FOTOS, `foto-${cabelo}-${chapeu}.png`), Buffer.from(g.foto.split(',')[1], 'base64'));
      P.ok(b.cima === 0 && b.lados === 0, `foto: ${cabelo} + ${chapeu} não encosta em cima nem dos lados`, `pixels na borda: cima ${b.cima}, lados ${b.lados}`);
      if (chapeu === 'gorro') await foto(`palco-${cabelo}-gorro`);
      await chega('fecha', antes, 5000);
    }
  }
});

// ------------------------------------------------------------------ 7. protocolo errado
await rodada('protocolo errado', async () => {
  await abre({ ...ABRE, protocolo: 99 });
  const s = await chega('sem3d', 0, 10000);
  P.ok(s?.motivo === 'protocolo', "protocolo diferente → 'sem3d' {motivo:'protocolo'}", JSON.stringify(s));
  // o app que espera o 'fecha' no voltar ainda consegue sair (e um 'fecha' só, mesmo com dois voltar)
  await recebe({ t: 'voltar' });
  await recebe({ t: 'voltar' });
  await espera(200);
  const f = await doTipo('fecha');
  P.ok(f.length === 1 && f[0].salvo === false, "e o 'voltar' ainda responde 'fecha' {salvo:false}, uma vez", JSON.stringify(f));
});

// ------------------------------------------------------------------ 8. o app não entregou o __PERCEVA_BONECO__
await rodada('dentro do app, sem o __PERCEVA_BONECO__', async () => {
  await abre(undefined);
  const s = await chega('sem3d', 0, 6000);
  P.ok(s?.motivo === 'protocolo', "sem o que o app entrega → 'sem3d' {motivo:'protocolo'} (não o editor padrão)", JSON.stringify(s));
  P.ok(!(await doTipo('pronto')).length && (await js(`document.getElementById('app').hidden`)), "sem 'pronto' e sem tela");
  await recebe({ t: 'voltar' });
  await recebe({ t: 'voltar' });
  await espera(200);
  const f = await doTipo('fecha');
  P.ok(f.length === 1 && f[0].salvo === false, "o 'voltar' responde 'fecha' {salvo:false}, uma vez", JSON.stringify(f));

  // o voltar enquanto a página ainda espera: sai, e a página não abre mais
  await abre(undefined);
  await recebe({ t: 'voltar' });
  await espera(2200);
  const m = (await msgs()).map((x) => x.t);
  P.ok(m.join() === 'fecha', "voltar durante a espera → só 'fecha' (nem 'sem3d', nem 'pronto')", JSON.stringify(m));

  // a injeção chegou atrasada (o Android pode rodar o "antes da página" depois do script dela): a página espera
  const tardio = { ...ABRE, lang: 'en' };
  await abre(undefined, `(() => { const cfg = ${JSON.stringify(tardio)}; let primeira = 0; window.__leituras = 0; Object.defineProperty(window, '__PERCEVA_BONECO__', { configurable: true, get() { window.__leituras++; const agora = performance.now(); if (!primeira) primeira = agora; return agora - primeira >= 300 ? cfg : undefined; } }); })();`);
  await chega('pronto', 0, 20000);
  P.ok((await js('window.__leituras')) >= 2 && (await js('document.documentElement.lang')) === 'en' && !(await js(`document.getElementById('app').hidden`)), 'chegou 300 ms depois: a página esperou e abriu com ele (em inglês)', `leituras: ${await js('window.__leituras')}`);
  P.ok(!(await doTipo('sem3d')).length, "e sem 'sem3d'");
});

// ------------------------------------------------------------------ 9. a saída: um 'grava' e um 'fecha' só
await rodada("salvar: toque duplo, voltar e uma opção logo depois", async () => {
  if (!gravado) throw new Error('não gravou na rodada 1');
  await abre({ ...ABRE, look: gravado.look, premium: true, rascunho: 'r-saida' });
  await chega('pronto');
  await toca('#oculos-quadrado');
  await livre();
  await ate(`document.getElementById('salvar').getAttribute('aria-disabled') !== 'true'`, 30000);
  const antes = await quantas();
  await tocaDeVerdade('#salvar');
  await espera(120);
  await tocaDeVerdade('#salvar');
  await chega('grava', antes, 20000);
  P.ok((await js(`document.getElementById('salvar').getAttribute('aria-disabled')`)) === 'true' && (await js(`document.getElementById('salvar').textContent`)) === 'Salvo', 'depois de salvar, o botão fica em "Salvo", desligado');
  // uma opção e o voltar dentro dos 650 ms do "Salvo"
  await js(`document.querySelector('#oculos-redondo').click(), 1`);
  await recebe({ t: 'voltar' });
  await espera(1200);
  const g = await doTipo('grava', antes),
    f = await doTipo('fecha', antes);
  P.ok(g.length === 1, "toque duplo em Salvar → um 'grava' só", `${g.length} 'grava'`);
  P.ok(f.length === 1 && f[0].salvo === true, "voltar logo depois de salvar → um 'fecha' só, {salvo:true}", JSON.stringify(f));
  P.ok((await marcado('oculos')) === 'quadrado' && g[0]?.look?.cabeca?.oculos === 'quadrado', 'a opção tocada depois de salvar não entra (o que saiu é o que foi salvo)', `marcado: ${await marcado('oculos')}`);
});

// ------------------------------------------------------------------ 10. a assinatura acabou: o rascunho e o Desfazer
await rodada('sem a assinatura, o rascunho e o Desfazer não vestem Premium que não é dela', async () => {
  // A: montou com o Premium (Gorro + óculos redondo, grátis), saiu sem salvar; volta sem a assinatura
  await abre({ ...ABRE, premium: true, rascunho: 'r-a' });
  await js(`localStorage.removeItem('r-a'), 1`);
  await chega('pronto');
  await toca('#pessoa-caio');
  await toca('#continuar');
  await ate(`!document.getElementById('editor').hidden && document.getElementById('sem3d').hidden`);
  await toca('#chapeu-gorro');
  await toca('#oculos-redondo');
  const rascunho = JSON.parse(await js(`localStorage.getItem('r-a')`));
  P.ok(rascunho?.atual?.cabeca?.chapeu === 'gorro' && rascunho.atual.cabeca.oculos === 'redondo', 'o rascunho tem o Gorro e os óculos');
  await abre({ ...ABRE, premium: false, rascunho: 'r-a' });
  await chega('pronto');
  await toca('#r-retoma-inicio button');
  await ate(`!document.getElementById('editor').hidden`);
  P.ok((await marcado('chapeu')) === 'nada' && (await marcado('oculos')) === 'redondo', 'retomar sem a assinatura: o Gorro sai, os óculos (grátis) ficam', `chapeu=${await marcado('chapeu')}, oculos=${await marcado('oculos')}`);
  P.ok((await js(`document.querySelector('#chapeu-gorro').closest('label').querySelector('.selo').dataset.estado`)) === 'fechada', 'o Gorro segue com cadeado');
  let antes = await quantas();
  await toca('#salvar');
  let g = await chega('grava', antes, 20000);
  P.ok(g.look.cabeca.chapeu === 'nada' && g.premium.length === 0, "e Salvar grava sem Premium", JSON.stringify(g.premium));
  // um rascunho que só mudava o Gorro: sem a assinatura, não tem o que retomar
  await abre({ ...ABRE, premium: false, rascunho: 'r-a2' }, comRascunho('r-a2', { ...rascunho, atual: { ...rascunho.atual, cabeca: { ...rascunho.atual.cabeca, oculos: rascunho.aoAbrir.cabeca.oculos } } }));
  await chega('pronto');
  await espera(300);
  P.ok(await js(`document.getElementById('r-retoma-inicio').hidden`), 'um rascunho que só tinha o Gorro nem oferece retomar');

  // B: com o Premium, Chapéu e depois Gorro; a assinatura acaba; Desfazer
  await abre({ ...ABRE, premium: true, rascunho: 'r-b' });
  await js(`localStorage.removeItem('r-b'), 1`);
  await chega('pronto');
  await toca('#pessoa-bia');
  await toca('#continuar');
  await ate(`!document.getElementById('editor').hidden && document.getElementById('sem3d').hidden`);
  await toca('#chapeu-chapeu');
  await toca('#chapeu-gorro');
  await recebe({ t: 'premium', premium: false });
  await espera(200);
  await toca('#desfazer');
  P.ok((await marcado('chapeu')) === 'nada', 'Desfazer não traz de volta o Chapéu (Premium que ela não vestia quando a assinatura acabou)', `chapeu=${await marcado('chapeu')}`);
  antes = await quantas();
  await toca('#chapeu-gorro');
  P.ok((await marcado('chapeu')) === 'gorro' && !(await doTipo('paywall', antes)).length, 'o Gorro (vestido quando acabou) volta sem pedir Premium');
  await toca('#chapeu-chapeu');
  P.ok((await marcado('chapeu')) === 'gorro' && (await doTipo('paywall', antes)).length === 1, "o Chapéu pede o Premium ('paywall')");
  antes = await quantas();
  await toca('#salvar');
  g = await chega('grava', antes, 20000);
  P.ok(JSON.stringify(g.premium) === '["gorro"]', "Salvar grava só o Gorro", JSON.stringify(g.premium));
});

// ------------------------------------------------------------------ 11. as setas do teclado num grupo com Premium
await rodada('teclado: as setas passam pelas Premium sem pedir o Premium', async () => {
  await abre({ ...ABRE, rascunho: 'r-setas' });
  await js(`localStorage.removeItem('r-setas'), 1`);
  await chega('pronto');
  await toca('#pessoa-caio');
  await toca('#continuar');
  await ate(`!document.getElementById('editor').hidden && document.getElementById('sem3d').hidden`);
  await livre();
  await js(`document.querySelector('#chapeu-nada').focus(), 1`);
  const antes = await quantas();
  await tecla('ArrowRight');
  await espera(100);
  await tecla('ArrowRight');
  await espera(200);
  const foco = await js('document.activeElement?.id');
  P.ok(!(await doTipo('paywall', antes)).length && (await marcado('chapeu')) === 'nada', "duas setas por cima de Premium: nenhum 'paywall', o boneco não muda", `foco em ${foco}`);
  await tecla(' ');
  await espera(200);
  const pw = await doTipo('paywall', antes);
  P.ok(pw.length === 1 && pw[0].peca === `chapeu:${foco.replace('chapeu-', '')}` && (await marcado('chapeu')) === 'nada', "o Espaço na Premium em foco pede o Premium ('paywall')", JSON.stringify(pw));
});

// ------------------------------------------------------------------ 12. a chave das Premium desligada, com Premium vestida
await rodada('premiumLiberado: false com Boné e garrafa vestidos', async () => {
  if (!gravado) throw new Error('não gravou na rodada 1');
  const look = { ...gravado.look, cabeca: { ...gravado.look.cabeca, chapeu: 'bone' }, corpo: { ...gravado.look.corpo, mao: 'garrafa' } };
  await abre({ ...ABRE, look, premiumLiberado: false, rascunho: 'r-chave' });
  await chega('pronto');
  const r = await js(`({ chapeu: [...document.querySelectorAll('input[name="g-chapeu"]')].map((i) => i.value).join(), mao: [...document.querySelectorAll('input[name="g-mao"]')].map((i) => i.value).join(), extras: !!document.getElementById('aba-extras'), selos: document.querySelectorAll('.selo').length })`);
  P.ok(r.chapeu === 'nada,bone' && r.mao === 'nada,garrafa' && r.extras && r.selos === 2, 'os grupos ficam com o "sem nada" e a peça vestida (só ela, das Premium)', JSON.stringify(r));
  const antes = await quantas();
  await toca('#chapeu-nada');
  P.ok((await marcado('chapeu')) === 'nada', 'tirar o Boné é livre');
  await toca('#chapeu-bone');
  P.ok((await marcado('chapeu')) === 'bone' && !(await doTipo('paywall', antes)).length, 'e ele volta sem pedir nada');
  await toca('#chapeu-nada');
  await toca('#aba-extras');
  await toca('#mao-nada');
  P.ok((await marcado('mao')) === 'nada', 'a garrafa sai (aba Extras)');
  const antes2 = await quantas();
  await toca('#salvar');
  const g = await chega('grava', antes2, 20000);
  P.ok(g.premium.length === 0 && g.look.cabeca.chapeu === 'nada' && g.look.corpo.mao === 'nada' && !(await doTipo('paywall', antes)).length, "Salvar grava sem as duas, e nenhum 'paywall'", JSON.stringify(g.premium));
});

// ------------------------------------------------------------------ 13. o vivo com um boneco que não abre
await rodada('vivo: boneco que esta página não abre', async () => {
  if (!gravado) throw new Error('não gravou na rodada 1');
  for (const [nome, look] of [
    ['de uma versão mais nova (v4)', { ...gravado.look, v: 4 }],
    ['estranho', { v: 3, cabeca: 'x', corpo: 1 }],
    ['nenhum', null],
  ]) {
    await abre({ ...ABRE, modo: 'vivo', look });
    const s = await chega('sem3d', 0, 10000);
    await espera(300);
    P.ok(s?.motivo === 'erro' && !(await doTipo('pronto')).length && !(await js(`!!document.querySelector('canvas')`)), `${nome} → 'sem3d' {motivo:'erro'}, sem desenhar outra pessoa`, JSON.stringify(await msgs()));
  }
  // ajustado (uma parte não existe aqui) ainda é o boneco dela: desenha
  await abre({ ...ABRE, modo: 'vivo', look: { ...gravado.look, cabeca: { ...gravado.look.cabeca, cabelo: 'moicano-de-2027' } } });
  await chega('pronto', 0, 20000);
  P.ok(!(await doTipo('sem3d')).length, "ajustado desenha ('pronto')");
});

// ------------------------------------------------------------------ 14. em inglês, a pergunta de trocar o boneco salvo
await rodada('lang en: "trocar o boneco salvo?" sem português', async () => {
  if (!gravado) throw new Error('não gravou na rodada 1');
  // o salvo no app (Y) mudou fora desta página depois que o rascunho começou em cima de X
  const X = { ...gravado.look, cabeca: { ...gravado.look.cabeca, chapeu: 'nada', oculos: 'nada' } };
  const Y = { ...X, corpo: { ...X.corpo, cima: 'jaqueta' } };
  const Z = { ...X, cabeca: { ...X.cabeca, oculos: 'redondo' } };
  await abre({ ...ABRE, lang: 'en', look: Y, rascunho: 'r-en' }, comRascunho('r-en', { atual: Z, aoAbrir: X, origem: 'aparece', aceitou: false }));
  await chega('pronto');
  await toca('#r-editor button');
  P.ok((await marcado('oculos')) === 'redondo', 'retomou o rascunho');
  await toca('#salvar');
  await ate(`document.getElementById('folha').open`, 5000);
  const texto = await js(`document.getElementById('folha').innerText`);
  const PT = /(você|não|boneco|salvo|lugar|Agora|Salvar|outro)/;
  P.ok(!PT.test(texto) && /Replace your saved avatar\?/.test(texto), 'a pergunta sai em inglês', texto.replace(/\n+/g, ' | '));
  await toca('#f-outro');
  const g = await chega('grava', 0, 20000);
  P.ok(g?.look?.cabeca?.oculos === 'redondo', '"Save over it" grava o rascunho');
});

// ------------------------------------------------------------------ a rede e os erros
console.log('\nrede e erros');
const fora = pedidos.filter((p) => !/^(data|about|blob):/.test(p.url) && !(p.url === PAGINA && p.tipo === 'Document'));
P.ok(fora.length === 0, 'nenhum pedido de rede além de data:/about: (fora a própria página, que o app passa como texto)', fora.length ? fora.map((p) => p.url.slice(0, 90)).join(', ') : `${pedidos.length} pedidos vistos, todos data:/about: ou o documento`);
const errosReais = erros.filter((e) => !/GPU stall due to ReadPixels|WebGL.*performance/i.test(e));
P.ok(errosReais.length === 0, 'nenhum erro no console nem exceção', errosReais.slice(0, 3).join(' | ').slice(0, 300));
const todas = await msgs().catch(() => []);
P.ok(!todas.some((m) => m.t === 'erro'), "nenhuma mensagem 'erro' (última página)");

await c.fecha();
P.fim();

// ------------------------------------------------------------------ PNG
/** quantos pixels com cor tocam a linha de cima e as colunas dos lados */
function bordas(png) {
  const cheio = (x, y) => png.px[(y * png.w + x) * png.canais + 3] > 24;
  let cima = 0,
    lados = 0;
  for (let x = 0; x < png.w; x++) cima += cheio(x, 0) ? 1 : 0;
  // (embaixo o corpo continua: só a metade de cima conta nos lados)
  for (let y = 0; y < png.h / 2; y++) lados += (cheio(0, y) ? 1 : 0) + (cheio(png.w - 1, y) ? 1 : 0);
  return { cima, lados };
}
/** quanto da imagem tem cor (alfa > 0) e quantas cores diferentes (de 4 em 4 níveis) */
function conta(png) {
  let cheios = 0;
  const cores = new Set();
  for (let i = 0; i < png.px.length; i += png.canais) {
    if (png.canais === 4 && png.px[i + 3] < 16) continue;
    cheios++;
    cores.add(((png.px[i] >> 2) << 12) | ((png.px[i + 1] >> 2) << 6) | (png.px[i + 2] >> 2));
  }
  return { cheios: cheios / (png.w * png.h), cores: cores.size };
}
/** lê um PNG de 8 bits sem entrelaçar (o que o Chrome e o canvas mandam) */
function lePng(b) {
  let p = 8,
    w = 0,
    h = 0,
    canais = 4;
  const partes = [];
  while (p < b.length) {
    const n = b.readUInt32BE(p),
      tipo = b.toString('latin1', p + 4, p + 8);
    if (tipo === 'IHDR') {
      w = b.readUInt32BE(p + 8);
      h = b.readUInt32BE(p + 12);
      canais = { 2: 3, 6: 4 }[b[p + 17]];
      if (!canais || b[p + 16] !== 8 || b[p + 20]) throw new Error('PNG de um tipo inesperado');
    } else if (tipo === 'IDAT') partes.push(b.subarray(p + 8, p + 8 + n));
    p += n + 12;
  }
  const cru = inflateSync(Buffer.concat(partes));
  const linha = w * canais;
  const px = new Uint8Array(linha * h);
  for (let y = 0; y < h; y++) {
    const f = cru[y * (linha + 1)];
    for (let x = 0; x < linha; x++) {
      const i = y * linha + x;
      const a = x >= canais ? px[i - canais] : 0,
        c2 = y ? px[i - linha] : 0,
        d = x >= canais && y ? px[i - linha - canais] : 0;
      let soma = 0;
      if (f === 1) soma = a;
      else if (f === 2) soma = c2;
      else if (f === 3) soma = (a + c2) >> 1;
      else if (f === 4) {
        const q = a + c2 - d,
          pa = Math.abs(q - a),
          pc = Math.abs(q - c2),
          pd = Math.abs(q - d);
        soma = pa <= pc && pa <= pd ? a : pc <= pd ? c2 : d;
      }
      px[i] = (cru[y * (linha + 1) + 1 + x] + soma) & 255;
    }
  }
  return { w, h, canais, px };
}
