// c) As larguras (340, 390 e 430 px) e alturas (640 e 844 px), a tela com o teclado aberto e o computador.
// Em cada tela: sem rolagem lateral, nada cortado, todo toque com 44 px ou mais, e o boneco, as abas e o
// Salvar sempre alcançáveis. Uso (de tools/video, depois do build): node src/b3d-editor/teste/larguras.mjs
import { abreTeste, placar } from './comum.mjs';

const { ok, fim } = placar();
const c = await abreTeste(9363);
const { js, ate, tela, abre, toca, quadros, vivo, comeca } = c;

/** o que está errado na tela que está aberta agora */
const MEDE = `(() => {
  const W = innerWidth, H = innerHeight, r = { lateral: document.documentElement.scrollWidth - W, pequenos: [], cortados: [], fora: [] };
  const visivel = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const raiz = document.getElementById('folha').open ? document.getElementById('folha') : document.getElementById('app');
  const nome = (e) => (e.id || e.getAttribute('aria-label') || e.textContent || e.className || e.tagName).toString().trim().slice(0, 30);
  for (const e of raiz.querySelectorAll('button, label, summary, textarea, [role="slider"]')) {
    if (!visivel(e)) continue;
    const b = e.getBoundingClientRect();
    if (b.width < 43.99 || b.height < 43.99) r.pequenos.push(nome(e) + ' ' + b.width.toFixed(1) + '×' + b.height.toFixed(1));
  }
  // os alvos vizinhos não podem se sobrepor
  const alvos = [...raiz.querySelectorAll('label')].filter(visivel).map((e) => [e, e.getBoundingClientRect()]);
  for (let i = 1; i < alvos.length; i++) { const a = alvos[i - 1][1], b = alvos[i][1]; if (a.right > b.left + 1 && a.left < b.right - 1 && a.bottom > b.top + 1 && a.top < b.bottom - 1) r.pequenos.push('se sobrepõem: ' + nome(alvos[i][0])); }
  for (const e of raiz.querySelectorAll('*')) {
    if (!visivel(e) || e.closest('svg, canvas, .mini, .certo, .so-leitor') || ['CANVAS', 'SVG', 'INPUT'].includes(e.tagName)) continue;
    const b = e.getBoundingClientRect();
    if (b.right > W + 0.6 || b.left < -0.6) r.fora.push(nome(e));
    const s = getComputedStyle(e);
    const temTexto = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (temTexto && e.tagName !== 'TEXTAREA' && ((e.scrollWidth > e.clientWidth + 1 && s.display !== 'inline') || (s.overflow === 'hidden' && e.scrollHeight > e.clientHeight + 1))) r.cortados.push(nome(e));
    if (temTexto && parseFloat(s.fontSize) < 11.4) r.cortados.push('letra pequena: ' + nome(e) + ' ' + s.fontSize);
  }
  return r;
})()`;
async function confere(onde) {
  const r = await js(MEDE);
  ok(r.lateral <= 0 && !r.fora.length && !r.pequenos.length && !r.cortados.length, onde, [r.lateral > 0 && `rolagem lateral de ${r.lateral} px`, r.fora.length && 'fora: ' + r.fora.slice(0, 4).join(', '), r.pequenos.length && 'pequenos: ' + r.pequenos.slice(0, 5).join(', '), r.cortados.length && 'cortados: ' + r.cortados.slice(0, 4).join(', ')].filter(Boolean).join(' | '));
}
/** o editor cabe na tela: topo, boneco, abas, opções que rolam e os botões, nessa ordem e sem um cobrir o outro */
async function cabe(onde, minimoPalco, minimoOpcoes) {
  const m = await js(`(() => { const q = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }; const o = document.getElementById('opcoes'); return { H: innerHeight, pagina: document.documentElement.scrollHeight - innerHeight, topo: q('.topo'), palco: q('#palco'), abas: q('#abas'), opcoes: q('#opcoes'), rodape: q('#rodape'), salvar: q('#salvar'), rola: o.scrollHeight - o.clientHeight }; })()`);
  const emOrdem = m.topo[1] <= m.palco[0] + 1 && m.palco[1] <= m.abas[0] && m.abas[1] <= m.opcoes[0] + 1 && m.opcoes[1] <= m.rodape[0] + 1 && m.salvar[1] <= m.H;
  ok(emOrdem && m.pagina <= 0 && m.palco[1] - m.palco[0] >= minimoPalco && m.opcoes[1] - m.opcoes[0] >= minimoOpcoes && m.rola > 0, `${onde}: boneco, abas e Salvar à vista, e só as opções rolam`, `boneco ${m.palco[1] - m.palco[0]} px, opções ${m.opcoes[1] - m.opcoes[0]} px${m.pagina > 0 ? `, a página rola ${m.pagina} px` : ''}`);
  await js(`(document.getElementById('opcoes').scrollTop = 1e6)`);
  const fimRola = await js(`(() => { const o = document.getElementById('opcoes'), g = [...o.querySelectorAll('.grupo')].filter((x) => x.getClientRects().length).pop().getBoundingClientRect(); return o.getBoundingClientRect().bottom - g.bottom; })()`);
  ok(fimRola >= 0, `${onde}: a última opção aparece inteira`, `sobram ${Math.round(fimRola)} px`);
  await js(`(document.getElementById('opcoes').scrollTop = 0)`);
}

try {
  for (const [w, h] of [[340, 640], [340, 844], [390, 640], [390, 844], [430, 640], [430, 844], [384, 832], [383, 700]]) {
    const t = `${w}×${h}`;
    console.log(t);
    await tela(w, h);
    await abre();
    await ate(`!document.getElementById('gente').hidden`);
    await toca('#pessoa-celia');
    await confere(`${t} começo`);
    const cabeTudo = await js(`[document.querySelector('.pessoa:last-child').getBoundingClientRect().bottom, document.getElementById('continuar').getBoundingClientRect().top]`);
    ok(cabeTudo[0] <= cabeTudo[1], `${t}: as nove pessoas e Continuar cabem juntos`, cabeTudo.map(Math.round).join(' ≤ '));
    // a parte da foto que aparece, de cima pra baixo: numa tela alta é o corpo inteiro; numa baixa, para abaixo das mãos
    const corta = await js(`(() => { const i = document.querySelector('.pessoa i'), u = i.querySelector('u'); return [i.clientHeight / u.clientHeight, u.clientWidth / u.clientHeight / (320 / 528), i.clientWidth, u.clientWidth]; })()`);
    ok((h >= 832 ? corta[0] > 0.99 : corta[0] > 0.68) && Math.abs(corta[1] - 1) < 0.02 && corta[2] > corta[3] * 0.85, `${t}: as pessoas aparecem ${h >= 832 ? 'de corpo inteiro' : 'até abaixo das mãos'}, sem esticar`, `${Math.round(corta[0] * 100)}% da foto`);
    await comeca('celia');
    await js(`(document.getElementById('dica').hidden = false)`);
    await cabe(`${t} Rosto`, 150, 170);
    for (const a of ['rosto', 'roupa', 'corpo']) {
      await toca('#aba-' + a);
      await quadros();
      await confere(`${t} ${a}`);
    }
    await cabe(`${t} Corpo`, 150, 170);
    if (h >= 832) {
      const braco = await js(`[document.querySelector('#grupo-bracoD h3').getBoundingClientRect().bottom, document.getElementById('opcoes').getBoundingClientRect().bottom]`);
      ok(braco[0] <= braco[1], `${t}: sem rolar, já dá pra ver que existe "Braço direito"`, braco.map(Math.round).join(' ≤ '));
    }
    // miniaturas parecidas são grandes: cabelo e peça de cima em 3 colunas
    const minis = await js(`(() => { const l = (id) => { document.getElementById('painel-rosto').hidden = document.getElementById('painel-roupa').hidden = false; const w = document.getElementById(id).parentElement.getBoundingClientRect().width; return Math.round(w); }; const r = [l('cabelo-curto'), l('cima-blusa')]; return r; })()`);
    ok(minis.every((x) => x >= 95), `${t}: miniaturas de cabelo e peça de cima com 95 px ou mais`, minis.join(', '));
    await toca('#aba-rosto');
    await toca('#aba-corpo');
    await toca('#pernaE-robotica');
    await ate(`document.getElementById('folha').open`);
    await confere(`${t} folha da inclusão`);
    const f = await js(`(() => { const d = document.getElementById('folha').getBoundingClientRect(), b = document.getElementById('f-outro').getBoundingClientRect(); return [d.top, d.bottom, b.bottom, innerHeight]; })()`);
    ok(f[0] >= 0 && Math.abs(f[1] - f[3]) < 1 && f[2] < f[3], `${t}: a folha cabe e encosta embaixo`);
    await toca('#f-ouro');
    await toca('#pernaD-robotica');
    await toca('#aba-roupa');
    await toca('#cima-vestido');
    await quadros();
    await confere(`${t} vestido e pernas robóticas (os dois avisos)`);
    await js(`(__m.falha = true)`);
    await toca('#salvar');
    await ate(`document.getElementById('r-editor').dataset.tom === 'erro'`);
    await confere(`${t} erro ao salvar`);
    await cabe(`${t} com o aviso de erro`, 150, 90);
    await js(`(__m.falha = false)`);
    await toca('#salvar');
    await ate(`!document.querySelector('[data-foto="pulo"]').hidden && !document.getElementById('aparece').hidden`, 30000);
    await js(`(document.querySelector('details').open = true)`);
    await confere(`${t} como ele aparece e parecer`);
  }

  console.log('tela inicial com um recado');
  for (const [w, h] of [[390, 844], [360, 780], [430, 932]]) {
    await tela(w, h);
    await abre({ docs: {}, modo: 'sem' });
    await ate(`!document.getElementById('r-inicio').hidden`);
    await toca('#pessoa-celia');
    await confere(`${w}×${h} com o recado`);
    const r = await js(`[document.querySelector('.pessoa:last-child').getBoundingClientRect().bottom, document.getElementById('continuar').getBoundingClientRect().top]`);
    ok(r[0] <= r[1], `${w}×${h}: com um recado, as nove e Continuar ainda cabem juntos`, r.map(Math.round).join(' ≤ '));
  }

  console.log('teclado aberto (a tela encolhe)');
  await tela(390, 400);
  await abre();
  await comeca('bia');
  await cabe('390×400 editor', 100, 90);
  await confere('390×400 editor');
  await toca('#salvar');
  await ate(`!document.querySelector('[data-foto="pulo"]').hidden && !document.getElementById('aparece').hidden`, 30000);
  await js(`document.getElementById('p-texto').focus()`);
  await js(`document.getElementById('p-texto').scrollIntoView({ block: 'nearest' })`);
  const campo = await js(`(() => { const r = document.getElementById('p-texto').getBoundingClientRect(); return [r.top, r.bottom, innerHeight]; })()`);
  ok(campo[0] >= -1 && campo[1] <= campo[2] + 1, 'o campo do parecer fica inteiro à vista', campo.map(Math.round).join(', '));
  await js(`document.getElementById('p-enviar').scrollIntoView({ block: 'end' })`);
  const enviar = await js(`(() => { const r = document.getElementById('p-enviar').getBoundingClientRect(); return [r.top, r.bottom, innerHeight, document.elementFromPoint(innerWidth / 2, (r.top + r.bottom) / 2)?.id]; })()`);
  ok(enviar[0] >= 0 && enviar[1] <= enviar[2] + 1 && enviar[3] === 'p-enviar', 'e dá pra chegar no Enviar, sem nada por cima');
  await tela(340, 360);
  await abre();
  await comeca('bia');
  await js(`document.getElementById('salvar').scrollIntoView({ block: 'end' })`);
  ok(await js(`(() => { const r = document.getElementById('salvar').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top >= 0; })()`), '340×360: a tela minúscula rola até o Salvar');

  console.log('letra do sistema aumentada');
  await tela(390, 844);
  await abre();
  await comeca('antonio');
  await js(`(document.documentElement.style.fontSize = '20px')`);
  for (const a of ['rosto', 'roupa', 'corpo']) {
    await toca('#aba-' + a);
    const r = await js(MEDE);
    ok(r.lateral <= 0 && !r.fora.length, `letra a 125%, ${a}: sem rolagem lateral`, r.fora.slice(0, 3).join(', '));
  }

  console.log('computador');
  await tela(1440, 900, { mobile: false });
  await abre();
  await comeca('rafa');
  const pc = await js(`(() => { const r = document.getElementById('app').getBoundingClientRect(); return [r.width, r.left, innerWidth - r.right, r.top, r.bottom, innerHeight, document.documentElement.scrollWidth - innerWidth]; })()`);
  ok(pc[0] <= 430 && Math.abs(pc[1] - pc[2]) < 2 && pc[3] >= 0 && pc[4] <= pc[5] && pc[6] <= 0, 'uma coluna de largura de celular, no meio', pc.map(Math.round).join(', '));
  await tela(1440, 1300, { mobile: false });
  const alto = await js(`(() => { const r = document.getElementById('app').getBoundingClientRect(); return [r.height, r.top, innerHeight - r.bottom]; })()`);
  ok(alto[0] <= 900 && Math.abs(alto[1] - alto[2]) < 2, 'numa tela alta, não estica: fica no meio', alto.map(Math.round).join(', '));

  console.log('pra quem usa leitor de tela ou teclado');
  await tela(390, 844);
  await abre();
  await comeca('bia');
  const nomes = await js(`(() => { const ruins = []; for (const e of document.querySelectorAll('button, input, textarea, [role="slider"], [role="radiogroup"], dialog, fieldset')) { const id = e.getAttribute('aria-labelledby'); const n = e.getAttribute('aria-label') || (id && document.getElementById(id)?.textContent) || (e.labels && [...e.labels].map((l) => l.textContent).join('')) || e.textContent; if (!n.trim() && !e.closest('[hidden]') && !e.closest('dialog')) ruins.push(e.id || e.outerHTML.slice(0, 80)); } const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); return { ruins, repetidos: ids.filter((x, i) => ids.indexOf(x) !== i) }; })()`);
  ok(!nomes.ruins.length && !nomes.repetidos.length, 'todo controle tem nome, e nenhum id se repete', [...nomes.ruins, ...nomes.repetidos].slice(0, 4).join(' | '));
  const foco = await js(`(() => { const i = document.getElementById('cabelo-trancas'); i.focus({ focusVisible: true }); const s = getComputedStyle(i.nextElementSibling); const b = document.getElementById('salvar'); const antes = s.boxShadow; b.focus({ focusVisible: true }); return [antes, getComputedStyle(b).outlineStyle]; })()`);
  ok(foco[0] !== 'none' && foco[1] === 'solid', 'o foco do teclado aparece nas miniaturas e nos botões');
  const sinal = await js(`(() => { const s = document.getElementById('cabelo-trancas').parentElement.querySelector('.certo'); const o = document.getElementById('cabelo-curto').parentElement.querySelector('.certo'); return [getComputedStyle(s).display, getComputedStyle(o).display]; })()`);
  ok(sinal[0] !== 'none' && sinal[1] === 'none', 'o escolhido tem um sinal de certo, não só a cor');
  // contraste dos textos contra o fundo chapado de cada um
  const contraste = await js(`(() => { const num = (c) => c.match(/[\\d.]+/g).map(Number); const L = ([r, g, b]) => { const f = (x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); }; const ruins = []; for (const t of ['inicio', 'editor', 'aparece']) document.getElementById(t).hidden = false; for (const e of document.querySelectorAll('#app *')) { if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || e.closest('#palco, .pulo, [hidden]') || e.disabled) continue; let f = e, bg = null; while (f && !bg) { const c = num(getComputedStyle(f).backgroundColor); if (c.length === 3 || c[3] === 1) bg = c; f = f.parentElement; } const a = L(num(getComputedStyle(e).color)), b = L(bg ?? [10, 14, 38]); const k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (k < 4.5) ruins.push(e.textContent.trim().slice(0, 20) + ' ' + k.toFixed(2)); } return ruins; })()`);
  ok(!contraste.length, 'todo texto tem contraste de 4,5 ou mais', contraste.slice(0, 4).join(' | '));
  ok(!c.erros.length, 'nenhum erro no console', c.erros.slice(0, 3).join(' | '));
} catch (e) {
  ok(false, 'parou no meio', e.message);
} finally {
  await c.fecha();
}
fim();
