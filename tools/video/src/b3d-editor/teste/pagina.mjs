// b) A página inteira num Chrome sem janela, com o banco imitado.
// Uso (de tools/video, depois do build): node src/b3d-editor/teste/pagina.mjs [parte do nome de uma seção]
import { abreTeste, diferenca, espera, placar } from './comum.mjs';

const filtro = process.argv[2] ?? '';
const { ok, fim } = placar();
const c = await abreTeste(9362);
const { js, ate, tela, abre, toca, dedo, livre, quadros, vivo, comeca, palco } = c;

const DOC = 'boneco/meu',
  PARECER = 'parecer/editor-v1';
const BOM = { v: 1, cabeca: { pele: 'tom-2', cabelo: 'longo', corCabelo: 'ruivo', olhos: 'verde', barba: 'nada', oculos: 'redondo', brinco: 'argola' }, corpo: { de: 'marina', pele: 'tom-2', cima: 'jaqueta', corCima: 'verde', baixo: 'saia', corBaixo: 'cinza', pes: 'bota', corPes: 'branco', bracoD: 'sem', bracoE: 'sem', pernaD: 'sem', pernaE: 'sem' } };
const OUTRA = { ...BOM, cabeca: { ...BOM.cabeca, cabelo: 'curto', corCabelo: 'loiro' } };
const naTela = (id) => js(`!document.getElementById('${id}').hidden`);
const texto = (sel) => js(`document.querySelector(${JSON.stringify(sel)}).textContent`);
const marcado = (grupo) => js(`document.querySelector('input[name="g-${grupo}"]:checked')?.value ?? null`);
const nome = (grupo) => texto(`#grupo-${grupo} h3 span`);
const m = (campo) => js(`JSON.parse(JSON.stringify(__m.${campo}))`);
const poe = async (...ids) => {
  for (const id of ids) {
    await toca('#' + id);
    await quadros();
  }
};
/** o botão dourado da folha (sempre o que não perde nada) e o outro */
const OURO = '#f-ouro',
  OUTRO = '#f-outro';
const desligado = (id) => js(`document.getElementById('${id}').getAttribute('aria-disabled') === 'true'`);
const giro = () => js(`Number(document.getElementById('giro').getAttribute('aria-valuenow'))`);
const recado = (id) => js(`(() => { const r = document.getElementById('${id}'), b = r.querySelector('button'); return r.hidden ? '' : r.querySelector('span').textContent + (b && !b.hidden ? ' [' + b.textContent + ']' : ''); })()`);
const salvoNoBanco = () => js(`JSON.parse(JSON.stringify(__m.docs['${DOC}'] ?? null))`);
const folhaAberta = () => js(`document.getElementById('folha').open`);
const aparece = async () => {
  await ate(`!document.getElementById('aparece').hidden`);
  await ate(`!document.querySelector('[data-foto="pulo"]').hidden`, 30000);
};
const salva = async () => {
  await toca('#salvar');
  await aparece();
};
const tecla = (key, code = key) => c.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: { Escape: 27, ArrowRight: 39, ArrowLeft: 37, Enter: 13 }[key] ?? 0 }).then(() => c.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code }));
const centro = (sel) => js(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
/** um dedo de verdade, arrastando */
const arrasta = async (x, y, dx, dy, passos = 12) => {
  await c.cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= passos; i++) {
    await c.cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / passos, y: y + (dy * i) / passos }] });
    await espera(16);
  }
  await c.cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await espera(350);
};
/** de que lado da tela (0 = esquerda, 1 = direita) as duas imagens mudam */
const lado = (a, b) => {
  let soma = 0,
    n = 0;
  for (let i = 0; i < a.px.length; i += a.canais)
    if (Math.abs(a.px[i] - b.px[i]) + Math.abs(a.px[i + 1] - b.px[i + 1]) + Math.abs(a.px[i + 2] - b.px[i + 2]) > 60) {
      soma += (i / a.canais) % a.w;
      n++;
    }
  return soma / n / a.w;
};

const SECOES = {
  'cada opção muda a imagem': async () => {
    for (const [quem, antes] of [['leo', ['cabelo-coque']], ['celia', ['cabelo-raspado', 'oculos-nada']]]) {
      await abre();
      await comeca(quem);
      await poe(...antes);
      const grupos = await js(`[...document.querySelectorAll('.grupo')].map((g) => ({ id: g.id.slice(6), aba: g.parentElement.id.slice(7) }))`);
      let abaAtual = 'rosto',
        total = 0,
        menor = [Infinity, ''];
      const iguais = [],
        sutis = [];
      for (const g of grupos) {
        if (g.aba !== abaAtual) {
          await poe('aba-' + g.aba);
          abaAtual = g.aba;
        }
        // a cor só existe nas peças que usam cor
        if (g.id === 'corBaixo') await poe('baixo-calca');
        if (g.id === 'corPes') await poe('pes-tenis-liso');
        if (g.id === 'corCima') await poe('cima-camiseta');
        const opcoes = await js(`[...document.querySelectorAll('#grupo-${g.id} input')].map((i) => i.value)`);
        const partida = await marcado(g.id);
        const fotos = [];
        for (const o of opcoes) {
          await toca(`#${g.id}-${o}`);
          if (await folhaAberta()) await toca(OURO);
          await quadros();
          if ((await marcado(g.id)) !== o) iguais.push(`${g.id} ${o} não ficou marcado`);
          fotos.push([o, await palco()]);
          total++;
        }
        for (let i = 0; i < fotos.length; i++)
          for (let j = i + 1; j < fotos.length; j++) {
            const d = diferenca(fotos[i][1], fotos[j][1]);
            if (d < menor[0]) menor = [d, `${g.id}: ${fotos[i][0]} × ${fotos[j][0]}`];
            // mudou pouco: conta o que passa de 8 níveis (quatro vezes o ruído da placa)
            if (d >= 12) continue;
            const pouco = diferenca(fotos[i][1], fotos[j][1], 8);
            (pouco < 12 ? iguais : sutis).push(`${g.id}: ${fotos[i][0]} × ${fotos[j][0]} (${pouco} pixels mudam mais de 8 níveis)`);
          }
        await poe(`${g.id}-${partida}`);
      }
      ok(!iguais.length, `${quem}: ${total} opções, toda imagem diferente das outras do mesmo grupo`, iguais.join(' | ') || `o par mais parecido muda ${menor[0]} pixels (${menor[1]})`);
      if (sutis.length) console.log('    mudanças sutis (nenhum ponto muda mais de 24 níveis): ' + sutis.join(' | '));
    }
  },

  'cabelo que cobre o brinco': async () => {
    await abre();
    await comeca('bia');
    for (const cab of ['black', 'cacheado', 'chanel', 'longo']) {
      await poe('cabelo-' + cab);
      ok((await js(`document.querySelector('#grupo-brinco .minis').hidden`)) && (await texto('#grupo-brinco p')).includes('cobre os brincos'), `${cab}: avisa que cobre os brincos`);
    }
    await poe('cabelo-cachinhos');
    ok((await marcado('brinco')) === 'argola' && !(await js(`document.querySelector('#grupo-brinco .minis').hidden`)), 'trocar de cabelo traz o brinco de volta');
    const semAviso = await js(`document.querySelector('#grupo-brinco p').hidden`);
    await poe('brinco-ponto');
    ok(semAviso && (await texto('#grupo-brinco p')).includes('cobre o ponto'), 'cachinhos com ponto: avisa que a argola aparece');
    // em Chanel e Longo a argola ficava presa no cabelo: agora a imagem é a mesma de quem está sem brinco, girando
    for (const cab of ['chanel', 'longo']) {
      const vistas = [];
      for (const br of ['nada', 'argola']) {
        await poe('cabelo-coque', 'brinco-' + br, 'cabelo-' + cab);
        const l = [];
        for (let i = 0; i < 4; i++) {
          l.push(await palco());
          await js(`(() => { for (let k = 0; k < 6; k++) document.getElementById('giro').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); return 1; })()`);
          await quadros();
        }
        vistas.push(l);
      }
      const d = vistas[0].map((v, i) => diferenca(v, vistas[1][i]));
      ok(d.every((x) => x === 0), `${cab}: a argola não aparece presa no cabelo, de nenhum dos 4 lados`, d.join(', '));
    }
  },

  'desfazer': async () => {
    await abre();
    await comeca('theo');
    const fotos = [await palco()];
    ok(await desligado('desfazer'), 'sem mudança, Desfazer fica desligado');
    for (const id of ['cabelo-rabo', 'pele-tom-1', 'oculos-quadrado', 'barba-bigode']) {
      await poe(id);
      fotos.push(await palco());
    }
    await poe('barba-bigode');
    const difs = [];
    for (let i = fotos.length - 2; i >= 0; i--) {
      await poe('desfazer');
      difs.push(diferenca(await palco(), fotos[i]));
    }
    ok(difs.every((d) => d === 0), 'cada Desfazer volta exatamente a imagem de antes (tocar no que já está marcado não conta)', difs.join(', '));
    ok((await desligado('desfazer')) && (await marcado('cabelo')) === 'ondulado' && (await marcado('pele')) === 'tom-3', 'no começo, desliga de novo e as escolhas voltaram');
  },

  'a folha da inclusão': async () => {
    await abre();
    await comeca('caio');
    await poe('aba-corpo');
    const antes = await palco();
    const recusa = async (como, faz) => {
      await toca('#pernaE-protese');
      ok(await folhaAberta(), `${como}: a folha abre`);
      const marcada = await marcado('pernaE');
      await faz();
      await ate(`!document.getElementById('folha').open`);
      await quadros();
      ok(marcada === 'sem' && (await marcado('pernaE')) === 'sem' && (await nome('pernaE')) === 'Sem peça' && diferenca(antes, await palco()) === 0 && (await desligado('desfazer')), `${como}: a peça não entra`);
    };
    await recusa('Agora não', () => toca(OUTRO));
    await recusa('Esc', () => tecla('Escape'));
    await toca('#pernaE-protese');
    ok((await texto('#f-titulo')) === 'Perna esquerda: prótese' && (await texto('#f-texto')).includes('pode dizer algo sobre você') && (await js(`localStorage.getItem('perceva-editor-rascunho')`)) === null, 'a folha diz qual é a peça e por que pergunta, e nada fica guardado antes do sim', await texto('#f-titulo'));
    ok((await texto('#f-etiqueta')).includes('Artur') && !(await js(`document.getElementById('f-etiqueta').hidden`)), 'a etiqueta avisa que o texto espera o Artur', await texto('#f-etiqueta'));
    ok(await js(`document.getElementById('folha').contains(document.activeElement)`), 'o foco entra na folha');
    await toca(OURO);
    await quadros();
    const com = await palco();
    ok((await marcado('pernaE')) === 'protese' && diferenca(antes, com) > 300, 'aceitar põe a peça', diferenca(antes, com));
    await poe('bracoD-robotico');
    ok(!(await folhaAberta()) && (await marcado('bracoD')) === 'robotico', 'da segunda peça em diante, sem folha');
    await poe('bracoD-sem', 'pernaE-sem');
    ok(diferenca(antes, await palco()) === 0, 'tirar a peça desfaz a escolha (a imagem volta igual)');
    await poe('pernaE-protese', 'desfazer');
    ok((await marcado('pernaE')) === 'sem' && diferenca(antes, await palco()) === 0, 'Desfazer também tira');
    // responder e tocar noutra peça na mesma hora (tudo na mesma tarefa do navegador): vale só a resposta
    for (const [como, botao, fica] of [['aceitar', 'f-ouro', 'protese'], ['recusar', 'f-outro', 'sem']]) {
      await abre();
      await comeca('caio');
      await toca('#pernaE-protese');
      await livre();
      await js(`(async () => { document.getElementById('${botao}').click(); await 0; document.getElementById('bracoD-robotico').click(); })()`);
      await quadros();
      ok(!(await folhaAberta()) && (await marcado('pernaE')) === fica && (await marcado('bracoD')) === 'sem', `${como} e já tocar noutra peça: vale só a resposta`);
      await toca('#bracoD-robotico');
      await quadros();
      ok((await folhaAberta()) === (fica === 'sem') && (await marcado('bracoD')) === (fica === 'sem' ? 'sem' : 'robotico'), fica === 'sem' ? 'e, no toque seguinte, a folha pergunta de novo' : 'e, no toque seguinte, a outra peça entra direto');
    }
  },

  'cada braço e cada perna': async () => {
    await abre();
    await comeca('rafa');
    await poe('aba-corpo');
    await js(`document.getElementById('giro').dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }))`);
    await quadros();
    const limpo = await palco();
    const vistas = {};
    for (const [g, o, ladoCerto] of [['bracoD', 'robotico', 'esquerda'], ['bracoE', 'robotico', 'direita'], ['pernaD', 'protese', 'esquerda'], ['pernaE', 'protese', 'direita'], ['pernaD', 'robotica', 'esquerda'], ['pernaE', 'robotica', 'direita']]) {
      await toca(`#${g}-${o}`);
      if (await folhaAberta()) await toca(OURO);
      await quadros();
      const com = (vistas[g + o] = await palco());
      const onde = lado(limpo, com);
      const outros = await Promise.all(['bracoD', 'bracoE', 'pernaD', 'pernaE'].filter((x) => x !== g).map(marcado));
      await poe(`${g}-sem`);
      ok((ladoCerto === 'esquerda' ? onde < 0.5 : onde > 0.5) && outros.every((x) => x === 'sem') && diferenca(limpo, await palco()) === 0, `${g} ${o}: muda só o lado ${ladoCerto} da tela (de frente) e volta`, `${diferenca(limpo, com)} pixels, centro em ${onde.toFixed(2)}`);
    }
    ok(diferenca(vistas.pernaDprotese, vistas.pernaErobotica) > 300, 'os dois lados juntos são imagens diferentes');
    // as quatro de uma vez, e o calçado que some e volta
    await poe('bracoD-robotico', 'bracoE-robotico', 'pernaD-robotica', 'pernaE-robotica', 'aba-roupa');
    ok((await js(`document.querySelector('#grupo-pes .minis').hidden && document.getElementById('grupo-corPes').hidden`)) && (await texto('#grupo-pes p')).includes('não usam calçado'), 'com as duas pernas robóticas, o calçado some com um aviso');
    await poe('aba-corpo', 'pernaE-protese', 'aba-roupa');
    ok(!(await js(`document.querySelector('#grupo-pes .minis').hidden`)) && (await marcado('pes')) === 'tenis-liso', 'com prótese de haste, o calçado volta como estava');
    const comTenis = await palco();
    await poe('corPes-coral');
    ok(diferenca(comTenis, await palco()) > 20, 'e a cor do tênis muda na prótese', diferenca(comTenis, await palco()));
  },

  'a prótese não muda com a roupa': async () => {
    await abre();
    await comeca('celia');
    await poe('aba-corpo');
    await toca('#pernaE-protese');
    await toca(OURO);
    await poe('bracoD-robotico', 'aba-roupa');
    await js(`document.getElementById('giro').dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }))`);
    await quadros();
    /** só a parte de baixo da perna da direita da tela: do encaixe ao pé */
    const perna = (v) => {
      const x0 = Math.floor(v.w * 0.5), x1 = Math.floor(v.w * 0.64), y0 = Math.floor(v.h * 0.83), y1 = Math.floor(v.h * 0.965);
      const px = new Uint8Array((x1 - x0) * (y1 - y0) * v.canais);
      for (let y = y0; y < y1; y++) px.set(v.px.subarray((y * v.w + x0) * v.canais, (y * v.w + x1) * v.canais), (y - y0) * (x1 - x0) * v.canais);
      return { w: x1 - x0, h: y1 - y0, canais: v.canais, px };
    };
    const inicio = perna(await palco());
    const difs = [];
    for (const b of ['jeans', 'legging', 'bermuda', 'saia', 'calca']) {
      await poe('baixo-' + b);
      difs.push([b, diferenca(inicio, perna(await palco()))]);
      const temPes = await js(`!document.querySelector('#grupo-pes .minis').hidden`);
      if (!temPes) difs.push([b + ' sem calçado', 1]);
    }
    for (const cor of ['coral', 'amarelo', 'branco', 'azul']) {
      await poe('corCima-' + cor);
      difs.push([cor, diferenca(inicio, perna(await palco()))]);
    }
    ok(difs.every(([, d]) => d === 0), 'do encaixe ao pé, a imagem é a mesma com as 5 peças de baixo e outras cores de cima', difs.map((d) => d.join(' ')).join(', '));
    const antes = perna(await palco());
    for (const pe of ['bota', 'chinelo', 'tenis-liso']) {
      await poe('pes-' + pe);
      ok(diferenca(antes, perna(await palco())) > 40, `e o calçado escolhido aparece nela (${pe})`, diferenca(antes, perna(await palco())));
    }
    await poe('baixo-bermuda');
    ok(!(await js(`document.querySelector('#grupo-pes .minis').hidden`)) && (await texto('#grupo-pes p')) === '', 'com bermuda, ela continua usando calçado');
    // os avisos do que a roupa não cobre
    ok((await texto('#grupo-cima p')).includes('a manga não aparece'), 'avisa que no braço robótico a manga não aparece', await texto('#grupo-cima p'));
    await poe('baixo-calca');
    ok((await texto('#grupo-baixo p')).includes('dobrada'), 'avisa que a calça fica dobrada do lado da prótese', await texto('#grupo-baixo p'));
    await poe('aba-corpo', 'pernaD-robotica', 'aba-roupa');
    ok((await texto('#grupo-baixo p')).includes('a peça não aparece') && (await texto('#grupo-pes p')).includes('A perna robótica não usa calçado'), 'e o que some na perna robótica', `${await texto('#grupo-baixo p')} / ${await texto('#grupo-pes p')}`);
  },

  'o amarelo de baixo': async () => {
    await abre();
    await comeca('marina');
    await poe('aba-roupa', 'baixo-calca', 'corBaixo-amarelo');
    ok((await texto('#grupo-corBaixo p')).includes('mostarda'), 'avisa quando a pele muda o amarelo da peça de baixo', await texto('#grupo-corBaixo p'));
    await poe('aba-rosto', 'pele-tom-5', 'aba-roupa');
    ok((await texto('#grupo-corBaixo p')).includes('creme'), 'e acompanha a pele', await texto('#grupo-corBaixo p'));
    await poe('corBaixo-coral');
    ok(await js(`document.querySelector('#grupo-corBaixo p').hidden`), 'com outra cor, o aviso some');
  },

  'o boneco olha pra frente': async () => {
    const vira = async (n) => {
      await js(`(() => { for (let k = 0; k < ${n}; k++) document.getElementById('giro').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); return 1; })()`);
      await quadros();
    };
    await abre();
    await comeca('lucia');
    for (const id of ['olhos-verde', 'oculos-quadrado', 'barba-cheia']) {
      await vira(11);
      const antes = await giro();
      await poe(id);
      ok(Math.abs(antes) > 90 && (await giro()) === 20, `${id}: de costas, ele volta pra frente`, `${antes}° → ${await giro()}°`);
    }
    await poe('cabelo-coque');
    await vira(5);
    const ladinho = await giro();
    await poe('brinco-argola');
    ok((await giro()) === ladinho, 'de lado, o brinco já aparece: ele fica onde está', ladinho + '°');
    await vira(7);
    await poe('cabelo-longo');
    const costas = await giro();
    ok(Math.abs(costas) > 120, 'no cabelo, o giro da pessoa continua (ver as costas ajuda)', costas + '°');
    await poe('aba-roupa');
    ok((await giro()) === costas, 'na Roupa também');
    await poe('aba-rosto');
    ok((await giro()) === 20, 'voltar pro Rosto vira ele de frente');
    // com movimento: um giro curto, e a espiada no rabo de cavalo
    await tela(390, 844, { calma: false });
    await abre();
    await comeca('lucia');
    await vira(11);
    await toca('#olhos-azul');
    await ate(`document.getElementById('giro').getAttribute('aria-valuenow') === '20'`, 3000);
    ok(true, 'com movimento, ele gira até a frente em menos de 3 s');
    const passos = [];
    await toca('#cabelo-rabo');
    const t0 = Date.now();
    let atras = null;
    while (Date.now() - t0 < 5000) {
      const a = await palco();
      passos.push(a);
      await espera(150);
      if (passos.length === 8) atras = a;
    }
    const inicio = passos[passos.length - 1];
    ok(diferenca(inicio, atras) > 3000 && (await giro()) === 20, 'escolher o rabo de cavalo mostra as costas por um instante e volta', `${diferenca(inicio, atras)} pixels`);
    // a mão da pessoa vale mais que o giro automático
    await toca('#cabelo-coque');
    await toca('#cabelo-rabo');
    await espera(300);
    await js(`document.getElementById('giro').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))`);
    const parado = await giro();
    await espera(2500);
    ok((await giro()) === parado, 'girar no meio da espiada fica onde a pessoa deixou', parado + '°');
    await tela(390, 844);
    await abre();
    await comeca('lucia');
    await poe('cabelo-rabo');
    ok((await giro()) === 20, 'com "reduzir movimento", não tem espiada');
  },

  'vestido e volta': async () => {
    await abre();
    await comeca('leo');
    await poe('aba-roupa', 'baixo-legging', 'corBaixo-coral');
    const antes = await palco();
    await poe('cima-vestido');
    ok((await js(`document.querySelector('#grupo-baixo .minis').hidden && document.getElementById('grupo-corBaixo').hidden`)) && (await texto('#grupo-baixo p')).includes('vestido') && (await nome('baixo')) === '', 'com vestido, a peça de baixo some com um aviso curto', await texto('#grupo-baixo p'));
    const vestido = await palco();
    ok(diferenca(antes, vestido) > 500, 'a imagem mostra o vestido');
    await poe('corCima-amarelo', 'corCima-verde');
    ok(diferenca(vestido, await palco()) === 0, 'a cor do vestido muda e volta');
    await poe('cima-camiseta');
    ok((await marcado('baixo')) === 'legging' && (await marcado('corBaixo')) === 'coral' && diferenca(antes, await palco()) === 0, 'sem o vestido, a peça de baixo e a cor voltam como estavam');
    await poe('baixo-jeans');
    ok((await js(`document.getElementById('grupo-corBaixo').hidden`)) && (await texto('#grupo-baixo p')).includes('jeans'), 'jeans tem a cor dele');
    await poe('baixo-calca');
    ok((await marcado('corBaixo')) === 'coral' && !(await js(`document.getElementById('grupo-corBaixo').hidden`)), 'e a cor guardada volta com a calça');
  },

  'salvar e recarregar': async () => {
    await abre();
    await comeca('lucia');
    await poe('cabelo-coque', 'corCabelo-grisalho', 'aba-corpo', 'de-antonio');
    await toca('#pernaD-protese');
    await toca(OURO);
    await quadros();
    await livre('#salvar');
    await js(`(() => { const b = document.getElementById('salvar'); b.click(); b.click(); b.click(); return 1; })()`);
    await aparece();
    const sets = await m('sets');
    const d = sets[0].d;
    ok(sets.length === 1 && sets[0].p === DOC && (await m('maxAoMesmoTempo')) === 1, 'três toques seguidos em Salvar gravam uma vez só', sets.length);
    ok(Object.keys(d).join() === 'v,cabeca,corpo,em,trocas' && d.v === 2 && d.cabeca.cabelo === 'coque' && d.cabeca.corCabelo === 'grisalho' && d.corpo.de === 'antonio' && d.corpo.pernaD === 'protese' && d.corpo.cima === 'vestido' && d.corpo.baixo === 'saia', 'gravou a cabeça e o corpo em partes separadas, só com nomes');
    ok(!Number.isNaN(Date.parse(d.em)) && Math.abs(Date.now() - Date.parse(d.em)) < 60000 && !/#[0-9a-f]{6}/i.test(JSON.stringify(d)), 'com a data e a hora, e nenhuma cor em hex', d.em);
    ok(d.trocas.n === 4 && d.trocas.mediana > 0 && d.trocas.maior >= d.trocas.mediana, 'e as trocas medidas: quantas, a mediana e a mais lenta', JSON.stringify(d.trocas));
    ok((await texto('#detalhes')).startsWith('4 trocas nesta visita'), 'Detalhes mostra o mesmo', await texto('#detalhes'));
    const fotos = await js(`Promise.all([...document.querySelectorAll('[data-foto]')].map((i) => i.decode().then(() => [i.src.slice(0, 22), i.naturalWidth, i.naturalHeight, i.hidden])))`);
    ok(fotos.length === 3 && fotos.every((f) => f[0] === 'data:image/png;base64,' && !f[3]) && fotos[0][1] === 288 && fotos[2][1] === 600 && fotos[2][2] === 760, 'as fotos saem do motor, em PNG: no topo, no ícone e o pulo', JSON.stringify(fotos.map((f) => f.slice(1, 3))));
    const cheia = await js(`(async () => { const r = []; for (const i of [document.querySelector('[data-foto="rosto"]'), document.querySelector('[data-foto="pulo"]')]) { const k = document.createElement('canvas'); k.width = i.naturalWidth; k.height = i.naturalHeight; const g = k.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, k.width, k.height).data; let n = 0; for (let j = 3; j < d.length; j += 4) if (d[j] > 200) n++; r.push(n / (d.length / 4), d[3]); } return r; })()`);
    ok(cheia[0] > 0.25 && cheia[2] > 0.08 && cheia[1] === 0 && cheia[3] === 0, 'as fotos têm o boneco, e o fundo é transparente', cheia.map((x) => x.toFixed(2)).join(', '));
    const proporcao = await js(`(() => { const i = document.querySelector('[data-foto="pulo"]'), r = i.getBoundingClientRect(); return r.width / r.height / (i.naturalWidth / i.naturalHeight); })()`);
    ok(Math.abs(proporcao - 1) < 0.02, 'a foto do pulo não fica esticada', proporcao.toFixed(3));
    const rosto = await js(`document.querySelector('[data-foto="rosto"]').src.length`);
    ok((await js(`localStorage.getItem('perceva-editor-rascunho')`)) === null, 'depois de salvar, não sobra rascunho no aparelho');
    await abre({});
    await aparece();
    ok((await naTela('aparece')) && (await texto('#situacao span')) === 'Boneco salvo' && Math.abs((await js(`document.querySelector('[data-foto="rosto"]').src.length`)) / rosto - 1) < 0.02, 'recarregar abre o boneco salvo, com a mesma foto');
    ok((await m('sets')).length === 0, 'e abrir não grava nada');
    await toca('#mudar');
    await vivo();
    ok((await marcado('cabelo')) === 'coque' && (await marcado('corCabelo')) === 'grisalho' && (await marcado('de')) === 'antonio' && (await marcado('pernaD')) === 'protese' && (await marcado('cima')) === 'vestido', 'Mudar de novo abre com tudo marcado');
    await poe('aba-corpo', 'bracoE-robotico');
    ok(!(await folhaAberta()) && (await marcado('bracoE')) === 'robotico', 'quem já tinha uma dessas peças não vê a folha de novo');
  },

  'voltar e começar de novo': async () => {
    await abre();
    await comeca('caio');
    await toca('#volta');
    ok((await naTela('inicio')) && !(await folhaAberta()) && (await js(`document.getElementById('pessoa-caio').checked`)), 'sem mudança, Voltar volta direto, com a pessoa marcada');
    await toca('#continuar');
    await vivo();
    await poe('cabelo-longo');
    await toca('#volta');
    ok(await folhaAberta(), 'com mudança, Voltar pergunta antes');
    await toca(OURO);
    await quadros();
    ok((await naTela('editor')) && (await marcado('cabelo')) === 'longo', 'Continuar montando mantém tudo');
    await salva();
    await toca('#mudar');
    await vivo();
    await poe('cabelo-black');
    await toca('#volta');
    await toca(OUTRO);
    await aparece();
    await toca('#mudar');
    ok((await marcado('cabelo')) === 'longo' && (await js(`localStorage.getItem('perceva-editor-rascunho')`)) === null, 'Sair sem salvar volta pro que estava salvo, e não sobra rascunho');
    await toca('#volta');
    await aparece();
    await toca('#recomecar');
    ok(await folhaAberta(), 'Começar de novo pede confirmação', await texto('#f-texto'));
    await toca(OURO);
    await quadros();
    ok(await naTela('aparece'), 'o dourado fica onde estava');
    await toca('#recomecar');
    await livre();
    await tecla('Escape');
    await quadros();
    ok((await naTela('aparece')) && !(await folhaAberta()), 'o Esc também');
    await toca('#recomecar');
    await toca(OUTRO);
    await ate(`!document.getElementById('inicio').hidden`);
    ok((await js(`!document.querySelector('input[name="pessoa"]:checked') && document.getElementById('continuar').disabled`)) && (await m('docs'))[DOC].cabeca.cabelo === 'longo', 'confirmar volta pro começo, sem apagar o que está salvo');
    await toca('#volta');
    await aparece();
    ok(await naTela('aparece'), 'e dá pra voltar pro boneco salvo');
    // quem começou de novo tem um boneco salvo: salvar por cima pergunta antes
    await toca('#recomecar');
    await toca(OUTRO);
    await comeca('leo');
    await toca('#salvar');
    ok((await folhaAberta()) && (await texto('#f-texto')).includes('já tem um boneco salvo') && (await texto(OURO)) === 'Agora não' && (await m('docs'))[DOC].cabeca.cabelo === 'longo', 'depois de Começar de novo, salvar por cima pergunta antes (e o dourado é o que não perde nada)', await texto('#f-texto'));
    await toca(OURO);
    ok((await naTela('editor')) && (await m('docs'))[DOC].cabeca.cabelo === 'longo', 'Agora não deixa tudo como está');
    await toca('#salvar');
    await toca(OUTRO);
    await aparece();
    ok((await m('docs'))[DOC].cabeca.cabelo === 'curto', 'e só troca com o sim');
    await toca('#mudar');
    await vivo();
    await poe('cabelo-fade');
    await salva();
    ok((await m('docs'))[DOC].cabeca.cabelo === 'fade', 'mudar o próprio boneco salvo não pergunta nada');
  },

  'o rascunho': async () => {
    const CHAVE = 'perceva-editor-rascunho';
    const guardado = () => js(`JSON.parse(localStorage.getItem('${CHAVE}'))`);
    await abre();
    await comeca('caio');
    ok((await guardado()) === null, 'sem mudança, não guarda nada');
    await poe('cabelo-longo', 'olhos-verde', 'aba-roupa', 'cima-jaqueta', 'corCima-coral');
    const g = await guardado();
    ok(g.atual.cabeca.cabelo === 'longo' && g.aoAbrir.cabeca.cabelo === 'fade' && !/#[0-9a-f]{6}/i.test(JSON.stringify(g)), 'cada mudança fica no aparelho, só com nomes');
    await abre({});
    await ate(`!document.getElementById('gente').hidden`);
    ok((await recado('r-retoma-inicio')).includes('[Continuar dele]') && (await naTela('inicio')) && (await m('sets')).length === 0, 'recarregar oferece continuar, sem abrir sozinho nem gravar', await recado('r-retoma-inicio'));
    await toca('#r-retoma-inicio button');
    await vivo();
    await quadros();
    ok((await marcado('cabelo')) === 'longo' && (await marcado('cima')) === 'jaqueta' && (await marcado('corCima')) === 'coral' && !(await desligado('desfazer')), 'continuar traz tudo de volta');
    await toca('#volta');
    ok(await folhaAberta(), 'e sair ainda pergunta');
    await toca(OURO);
    // a prótese só entra no rascunho depois do sim
    await poe('aba-corpo');
    await toca('#pernaE-protese');
    ok((await guardado()).atual.corpo.pernaE === 'sem' && (await guardado()).aceitou === false, 'com a folha aberta, a prótese ainda não está no rascunho');
    await toca(OURO);
    await quadros();
    ok((await guardado()).atual.corpo.pernaE === 'protese' && (await guardado()).aceitou === true, 'com o sim, ela entra');
    await abre({});
    await ate(`!document.getElementById('gente').hidden`);
    await toca('#r-retoma-inicio button');
    await vivo();
    await poe('aba-corpo', 'bracoD-robotico');
    ok(!(await folhaAberta()) && (await marcado('pernaE')) === 'protese' && (await marcado('bracoD')) === 'robotico', 'quem já tinha aceitado não vê a folha de novo');
    for (let i = 0; i < 12; i++) await js(`document.getElementById('desfazer').click()`);
    ok((await guardado()) === null, 'desfazer tudo apaga o rascunho');
    await poe('bracoD-robotico');
    await salva();
    ok((await guardado()) === null && (await m('docs'))[DOC].corpo.bracoD === 'robotico', 'salvar apaga o rascunho');
    // com boneco salvo
    await toca('#mudar');
    await vivo();
    await poe('cabelo-coque');
    await abre({});
    await aparece();
    ok((await recado('r-retoma-aparece')).includes('[Continuar dele]') && (await texto('#situacao span')) === 'Boneco salvo', 'com um boneco salvo, a oferta aparece na tela dele');
    await toca('#r-retoma-aparece button');
    await vivo();
    ok((await marcado('cabelo')) === 'coque' && (await marcado('bracoD')) === 'robotico' && (await recado('r-editor')) === '', 'e continua em cima dele, sem falar em outro boneco', await recado('r-editor'));
    await salva();
    ok((await m('docs'))[DOC].cabeca.cabelo === 'coque' && (await recado('r-retoma-aparece')) === '', 'salvar não pergunta, e a oferta some');
    await toca('#mudar');
    await vivo();
    await poe('cabelo-curto');
    await abre({});
    await aparece();
    await toca('#recomecar');
    await toca(OUTRO);
    ok((await guardado()) === null && (await recado('r-retoma-inicio')) === '', 'confirmar Começar de novo apaga o rascunho');
    // lixo, rascunho sem o sim e aparelho que não deixa guardar
    for (const [que, x] of [['lixo', '{"atual":{"v":1,"cabeca":{"cabelo":"x"}}}'], ['texto quebrado', '{{{'], ['de uma versão mais nova', JSON.stringify({ atual: { ...BOM, v: 3 }, aoAbrir: BOM })], ['com prótese e sem o sim', JSON.stringify({ atual: { ...BOM, corpo: { ...BOM.corpo, pernaE: 'protese' } }, aoAbrir: BOM, origem: 'inicio', aceitou: false })]]) {
      await js(`localStorage.setItem('${CHAVE}', ${JSON.stringify(x)})`);
      await abre({ modo: 'sem' });
      await ate(`!document.getElementById('gente').hidden`);
      ok((await recado('r-retoma-inicio')) === '', `${que}: não oferece nada`);
    }
    await js(`localStorage.removeItem('${CHAVE}')`);
    await abre({ docs: {} }, `Storage.prototype.setItem = new Proxy(Storage.prototype.setItem, { apply(f, t, a) { if (a[0] === '${CHAVE}') throw new Error('cheio'); return f.apply(t, a); } });`);
    await comeca('leo');
    await poe('cabelo-fade');
    await salva();
    ok((await m('docs'))[DOC].cabeca.cabelo === 'fade', 'se o aparelho não deixa guardar, montar e salvar continuam funcionando');
  },

  'sem banco': async () => {
    for (const modo of ['sem', 'sem-claude']) {
      await abre({ modo });
      await ate(`!document.getElementById('r-inicio').hidden`);
      ok((await texto('#r-inicio span')).includes('não fica salvo'), `${modo}: avisa no começo`);
      await comeca('theo');
      await poe('cabelo-fade');
      ok((await texto('#salvar')) === 'Ver como fica' && (await texto('#r-editor span')).includes('não fica salvo'), `${modo}: o botão não promete salvar`);
      await salva();
      ok((await texto('#r-aparece span')).includes('não ficou salvo') && (await js(`document.getElementById('situacao').hidden`)), `${modo}: mostra como fica e avisa que não salvou`);
      ok((await naTela('r-parecer')) && (await texto('#r-parecer span')).includes('Responda no chat') && (await js(`document.getElementById('parecer').offsetHeight === 0`)), `${modo}: o parecer pede a resposta no chat`);
      await toca('#mudar');
      await vivo();
      ok((await marcado('cabelo')) === 'fade', `${modo}: e dá pra continuar mudando`);
    }
  },

  'erro ao salvar': async () => {
    await abre();
    await comeca('bia');
    await poe('cabelo-curto', 'oculos-redondo');
    await js(`(__m.falha = true)`);
    await toca('#salvar');
    await ate(`document.getElementById('r-editor').dataset.tom === 'erro'`);
    ok((await naTela('editor')) && (await marcado('cabelo')) === 'curto' && (await marcado('oculos')) === 'redondo' && !(await desligado('salvar')), 'o erro mantém a tela e as escolhas');
    ok((await texto('#r-editor button')) === 'Tentar de novo' && (await js(`document.getElementById('r-editor').getBoundingClientRect().bottom <= innerHeight`)), 'e oferece tentar de novo', await texto('#r-editor span'));
    await poe('brinco-nada');
    await js(`(__m.falha = false)`);
    await toca('#r-editor button');
    await aparece();
    const d = (await m('docs'))[DOC];
    ok(d.cabeca.cabelo === 'curto' && d.cabeca.brinco === 'nada', 'tentar de novo grava com a última mudança');

    // sem internet, a gravação nem falha: fica esperando
    await toca('#mudar');
    await vivo();
    await poe('cabelo-longo');
    await js(`(__m.trava = true)`);
    await toca('#salvar');
    ok((await texto('#salvar')) === 'Salvando…' && (await desligado('salvar')) && (await desligado('volta')), 'enquanto salva, Salvar e Voltar ficam desligados');
    await toca('#volta');
    ok((await naTela('editor')) && !(await folhaAberta()), 'e Voltar não sai no meio');
    await poe('olhos-azul');
    await ate(`document.getElementById('r-editor').dataset.tom === 'erro'`, 16000);
    ok((await marcado('cabelo')) === 'longo' && (await marcado('olhos')) === 'azul', 'se passar do prazo, avisa e mantém tudo');
    await js(`(() => { __m.trava = false; __m.soltas.splice(0).forEach((r) => r()); return 1; })()`);
    await ate(`document.getElementById('r-editor').dataset.tom !== 'erro'`);
    ok((await texto('#r-editor span')).includes('mudou mais uma coisa') && (await naTela('editor')), 'se a gravação chega depois, conta que salvou e que falta a última mudança', await texto('#r-editor span'));
    await salva();
    ok((await m('docs'))[DOC].cabeca.olhos === 'azul' && (await m('maxAoMesmoTempo')) === 1, 'e salvar de novo guarda a última');
    // chega outra versão bem no meio de uma gravação que falha
    await toca('#mudar');
    await vivo();
    await poe('cabelo-fade');
    await livre('#salvar');
    await js(`(() => { __m.falha = true; __m.atraso = 400; document.getElementById('salvar').click(); __chega('${DOC}', ${JSON.stringify(OUTRA)}); return 1; })()`);
    await ate(`document.getElementById('r-editor').dataset.tom === 'erro'`);
    await ate(`document.querySelector('#r-editor span').textContent.includes('outro boneco')`);
    ok((await marcado('cabelo')) === 'fade', 'uma versão que chega durante a gravação que falhou não se perde nem apaga nada', await texto('#r-editor span'));
    await js(`(() => { __m.falha = false; __m.atraso = 60; return 1; })()`);
    await toca('#r-editor button');
    ok((await folhaAberta()) && (await texto('#f-texto')).includes('outro lugar'), 'e tentar de novo pergunta antes de trocar a outra', await texto('#f-texto'));
    await toca(OUTRO);
    await aparece();
    // mudar no meio de uma gravação que dá certo
    await toca('#mudar');
    await vivo();
    await js(`(__m.atraso = 700)`);
    await poe('cabelo-rabo');
    await toca('#salvar');
    await poe('cabelo-coque');
    await ate(`document.getElementById('salvar').getAttribute('aria-disabled') !== 'true'`);
    ok((await naTela('editor')) && (await marcado('cabelo')) === 'coque' && (await m('docs'))[DOC].cabeca.cabelo === 'rabo' && (await texto('#r-editor span')).includes('mudou mais uma coisa'), 'mudar enquanto salva não perde nada');
    await js(`(__m.atraso = 60)`);
    await toca('#volta');
    ok(await folhaAberta(), 'e sair daí pergunta antes');
    await toca(OUTRO);
    await aparece();
    ok((await texto('#situacao span')) === 'Boneco salvo' && !(await js(`document.getElementById('situacao').hidden`)), 'sair volta pro que ficou salvo');
  },

  'a folha aberta quando a gravação termina': async () => {
    for (const [como, botao, perna] of [['aceitar', OURO, 'protese'], ['recusar', OUTRO, 'sem']]) {
      await abre({ docs: {}, atraso: 2500 });
      await comeca('leo');
      await poe('cabelo-fade', 'aba-corpo');
      await toca('#salvar');
      await toca('#pernaD-protese');
      await ate(`!!__m.docs['${DOC}']`, 6000);
      await espera(400);
      ok((await naTela('editor')) && (await folhaAberta()), `${como}: a gravação termina, e a tela não muda por baixo da folha`);
      await toca(botao);
      if (perna === 'protese') {
        await ate(`!document.getElementById('r-editor').hidden`);
        ok((await naTela('editor')) && (await marcado('pernaD')) === 'protese' && (await recado('r-editor')).includes('mudou mais uma coisa') && (await salvoNoBanco()).corpo.pernaD === 'sem', 'aceitar põe a peça e avisa que falta salvar', await recado('r-editor'));
        await js(`(__m.atraso = 60)`);
        await salva();
        ok((await salvoNoBanco()).corpo.pernaD === 'protese', 'e salvar guarda a peça');
      } else {
        await aparece();
        ok((await salvoNoBanco()).corpo.pernaD === 'sem', 'recusar segue pra "Como ele aparece"');
      }
    }
  },

  'uma gravação velha que chega depois da nova': async () => {
    await abre();
    await comeca('bia');
    await poe('cabelo-longo');
    await js(`(__m.trava = true)`);
    await toca('#salvar');
    await ate(`document.getElementById('r-editor').dataset.tom === 'erro'`, 16000);
    await js(`(__m.trava = false)`);
    await poe('cabelo-black');
    await toca('#r-editor button');
    await aparece();
    ok((await salvoNoBanco()).cabeca.cabelo === 'black' && (await recado('r-aparece')) === '', 'a nova tentativa salvou');
    await js(`(() => { __m.soltas.shift()(); return 1; })()`);
    await ate(`!document.getElementById('r-aparece').hidden`);
    ok((await salvoNoBanco()).cabeca.cabelo === 'longo' && (await recado('r-aparece')) === 'Uma gravação antiga entrou no lugar deste boneco. [Salvar este de novo]' && (await js(`document.getElementById('situacao').hidden`)), 'a velha entrou no lugar: a tela avisa, sem dizer que está salvo', await recado('r-aparece'));
    await toca('#mudar');
    await vivo();
    ok((await marcado('cabelo')) === 'black' && (await recado('r-editor')).includes('gravação antiga'), 'Mudar de novo continua com o novo, e avisa', await recado('r-editor'));
    await toca('#volta');
    await aparece();
    ok((await recado('r-aparece')).includes('gravação antiga'), 'voltar não perde o novo');
    await toca('#r-aparece button');
    await ate(`__m.docs['${DOC}'].cabeca.cabelo === 'black'`);
    await aparece();
    ok((await recado('r-aparece')) === '' && (await texto('#situacao span')) === 'Boneco salvo' && !(await folhaAberta()), 'Salvar este de novo conserta, sem pergunta');
  },

  'Voltar e o banco que nunca responde': async () => {
    await abre({ modo: 'nunca' });
    await comeca('leo');
    await poe('cabelo-fade');
    const t0 = Date.now();
    await toca('#salvar');
    ok((await desligado('salvar')) && (await desligado('volta')), 'enquanto espera o banco, os botões ficam desligados');
    await ate(`!document.getElementById('aparece').hidden`, 13000);
    ok((await recado('r-aparece')).includes('não ficou salvo'), 'se o banco nunca responde, em até 11 s a página segue sem ele', `${((Date.now() - t0) / 1000).toFixed(1)} s depois do toque`);
    await toca('#mudar');
    await vivo();
    ok(!(await desligado('volta')) && (await texto('#salvar')) === 'Ver como fica', 'e os botões voltam');
  },

  'banco que demora pra abrir': async () => {
    await abre({ docs: {}, demoraUse: 7000 });
    await comeca('leo');
    await poe('cabelo-fade');
    await toca('#salvar');
    ok((await texto('#salvar')) === 'Salvando…' && (await desligado('salvar')), 'Salvar antes de o banco abrir não é um botão morto: ele espera');
    await ate(`!document.getElementById('aparece').hidden || document.getElementById('folha').open`, 12000);
    ok(!(await folhaAberta()), 'ele espera também a primeira leitura, então não pergunta à toa');
    await aparece();
    ok((await m('docs'))[DOC].cabeca.cabelo === 'fade' && (await m('sets')).length === 1, 'e grava quando ele abre');
    // a espera pela leitura tem limite, e descobrir um boneco salvo nela faz perguntar
    await abre({ modo: 'mudo', docs: {} });
    await ate(`!document.getElementById('gente').hidden`, 6000);
    await comeca('leo');
    await toca('#salvar');
    await ate(`document.getElementById('folha').open`, 5000);
    ok((await texto('#f-texto')).includes('Não consegui ver se você já tem'), 'se a leitura não vem em 3 s, pergunta', await texto('#f-texto'));
    await toca(OURO);
    await abre({ docs: { [DOC]: BOM }, demora: 5200 });
    await ate(`!document.getElementById('gente').hidden`, 6000);
    await comeca('leo');
    await toca('#salvar');
    await ate(`document.getElementById('folha').open`, 5000);
    ok((await texto('#f-texto')).includes('já tem um boneco salvo') && (await m('sets')).length === 0, 'se nessa espera aparece um boneco salvo, pergunta antes de trocar', await texto('#f-texto'));
    await abre({ modo: 'sem', demoraUse: 6000 });
    await comeca('leo');
    await toca('#salvar');
    await aparece();
    ok((await texto('#r-aparece span')).includes('não ficou salvo'), 'se no fim não tem banco, mostra como fica e avisa');
  },

  'toques rápidos': async () => {
    await abre();
    await comeca('marina');
    const CAB = ['raspado', 'fade', 'curto', 'calvo', 'cachinhos', 'black', 'ondulado', 'longo', 'cacheado', 'trancas', 'rabo', 'coque'];
    await poe('cabelo-coque');
    const certa = await palco();
    await poe('cabelo-raspado');
    await js(`(() => { for (const x of ${JSON.stringify(CAB)}) document.getElementById('cabelo-' + x).click(); return 1; })()`);
    await quadros();
    ok((await marcado('cabelo')) === 'coque' && diferenca(certa, await palco()) === 0, '12 toques de uma vez: fica o último');
    await js(`(async () => { for (let k = 0; k < 3; k++) for (const x of ${JSON.stringify(CAB)}) { document.getElementById('cabelo-' + x).click(); await new Promise((r) => setTimeout(r, 4)); } })()`);
    await quadros();
    ok((await marcado('cabelo')) === 'coque' && diferenca(certa, await palco()) === 0, '36 toques, um a cada 4 ms: fica o último');
    await js(`(() => { document.getElementById('cabelo-longo').click(); document.getElementById('desfazer').click(); document.getElementById('cabelo-black').click(); document.getElementById('desfazer').click(); return 1; })()`);
    await quadros();
    ok((await marcado('cabelo')) === 'coque' && diferenca(certa, await palco()) === 0, 'toque e Desfazer embolados: a imagem bate com o que está marcado');
    await salva();
    const n = (await m('sets'))[0].d.trocas.n;
    ok(n < 30 && n >= 4, 'as trocas velhas foram puladas, não enfileiradas (53 toques)', n + ' trocas feitas');
  },

  'girar e rolar': async () => {
    await abre();
    await comeca('bia');
    const temDica = await naTela('dica');
    const antes = await palco();
    await js(`(document.getElementById('dica').hidden = false)`);
    const [x, y] = await centro('#giro');
    const g0 = await js(`document.getElementById('giro').getAttribute('aria-valuenow')`);
    ok(temDica, 'a dica de girar aparece no Rosto');
    await arrasta(x, y, 110, 0);
    const g1 = await js(`document.getElementById('giro').getAttribute('aria-valuenow')`);
    ok(diferenca(antes, await palco()) > 2000 && g0 !== g1, 'arrastar de lado gira o boneco', `${g0}° → ${g1}°`);
    ok(await js(`document.getElementById('dica').hidden`), 'e a dica some');
    await arrasta(x, y, 0, -120);
    ok((await js(`document.getElementById('giro').getAttribute('aria-valuenow')`)) === g1 && (await js(`document.getElementById('opcoes').scrollTop`)) === 0, 'arrastar pra cima no boneco não gira nem rola as opções');
    const [ox, oy] = await centro('#opcoes');
    await arrasta(ox, oy, 0, -160);
    const rolou = await js(`document.getElementById('opcoes').scrollTop`);
    ok(rolou > 60 && (await js(`document.getElementById('giro').getAttribute('aria-valuenow')`)) === g1 && (await js('scrollY')) === 0, 'arrastar nas opções só rola as opções', rolou + ' px');
    const topo = await js(`document.getElementById('palco').getBoundingClientRect().top`);
    ok(topo > 0 && topo < 80 && (await marcado('cabelo')) === 'trancas', 'o boneco continua à vista, e rolar não escolhe nada');
    await js(`document.getElementById('giro').focus()`);
    await tecla('ArrowRight');
    ok((await js(`document.getElementById('giro').getAttribute('aria-valuenow')`)) !== g1, 'as setas do teclado também giram');
    // a aba muda o quadro
    await js(`document.getElementById('opcoes').scrollTop = 200`);
    await poe('aba-roupa');
    ok((await js(`document.getElementById('opcoes').scrollTop`)) === 0 && (await js(`document.getElementById('dica').hidden`)), 'trocar de aba volta as opções pro começo');
    await toca('#volta');
    await toca('#continuar');
    ok((await js('document.activeElement.id')) === 'aba-rosto', 'ao abrir o editor, o foco vai pra aba aberta');
    // a dica também some na primeira escolha, ou sozinha, e fica longe do rosto
    await abre();
    await comeca('lucia');
    const d = await js(`(() => { const d = document.getElementById('dica'), p = document.getElementById('palco').getBoundingClientRect(), r = d.getBoundingClientRect(); return [d.hidden, (r.top - p.top) / p.height]; })()`);
    ok(!d[0] && d[1] > 0.8, 'a dica fica embaixo, longe do cabelo e do rosto', d[1].toFixed(2));
    await poe('olhos-verde');
    ok(await js(`document.getElementById('dica').hidden`), 'some na primeira escolha');
    await abre();
    await comeca('lucia');
    await ate(`document.getElementById('dica').hidden`, 8000);
    ok(true, 'ou sozinha, em 6 s');
    await poe('aba-roupa');
    await js(`document.getElementById('aba-roupa').focus()`);
    await tecla('ArrowRight');
    ok((await js(`document.getElementById('aba-corpo').getAttribute('aria-selected') === 'true' && document.activeElement.id === 'aba-corpo'`)), 'as setas trocam de aba');
  },

  'a visita inteira com o dedo': async () => {
    await abre();
    await ate(`!document.getElementById('gente').hidden`);
    const aneis = [];
    const passo = async (sel) => {
      await dedo(sel);
      if (await js(`document.activeElement.matches(':focus-visible') && document.activeElement.tagName !== 'TEXTAREA'`)) aneis.push(sel);
    };
    await passo('#pessoa-caio');
    await passo('#continuar');
    await vivo();
    await passo('#cabelo-trancas');
    await passo('#corCabelo-ruivo');
    await passo('#oculos-redondo');
    await passo('#aba-roupa');
    await passo('#cima-jaqueta');
    await passo('#corCima-coral');
    await passo('#pes-chinelo');
    await passo('#aba-corpo');
    await passo('#de-leo');
    await passo('#pernaE-protese');
    ok(await folhaAberta(), 'o toque na prótese abre a folha');
    await passo(OURO);
    await passo('#bracoD-robotico');
    await passo('#desfazer');
    await passo('#salvar');
    await aparece();
    const d = (await m('docs'))[DOC];
    ok(d.cabeca.cabelo === 'trancas' && d.cabeca.corCabelo === 'ruivo' && d.cabeca.oculos === 'redondo' && d.corpo.cima === 'jaqueta' && d.corpo.corCima === 'coral' && d.corpo.pes === 'chinelo' && d.corpo.de === 'leo' && d.corpo.pernaE === 'protese' && d.corpo.bracoD === 'sem', 'cada toque acertou a opção certa, e o salvo bate com eles');
    await passo('#resp-pode');
    await passo('#p-enviar');
    await ate(`document.getElementById('p-estado').dataset.tom === 'certo'`);
    ok((await m('docs'))[PARECER].resposta === 'pode-ir', 'e o parecer foi enviado');
    await passo('#mudar');
    await vivo();
    ok(!aneis.length, 'em nenhum toque aparece o contorno do teclado (pareceria uma segunda escolha)', aneis.join(', '));
  },

  'perder a imagem 3D': async () => {
    await abre();
    await comeca('celia');
    await poe('cabelo-longo', 'oculos-quadrado');
    const certa = await palco();
    await poe('oculos-nada');
    const perde = () => js(`(() => { document.querySelector('#giro canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); return 1; })()`);
    await perde();
    await ate(`!document.getElementById('de-novo-3d').hidden`);
    ok((await naTela('sem3d')) && (await texto('#sem3d-t')).includes('Suas escolhas continuam aqui'), 'avisa que a imagem parou', await texto('#sem3d-t'));
    await poe('oculos-quadrado');
    ok((await marcado('cabelo')) === 'longo' && (await marcado('oculos')) === 'quadrado', 'dá pra continuar escolhendo');
    await toca('#de-novo-3d');
    await vivo();
    await quadros();
    ok(diferenca(certa, await palco()) === 0 && (await js(`document.querySelectorAll('#giro canvas').length`)) === 1, 'Tentar de novo traz o boneco com a última escolha');
    await poe('cabelo-curto', 'cabelo-longo');
    ok(diferenca(certa, await palco()) === 0, 'e as trocas continuam funcionando');
    await perde();
    await ate(`!document.getElementById('de-novo-3d').hidden`);
    await salva();
    ok((await m('docs'))[DOC].cabeca.oculos === 'quadrado', 'mesmo sem imagem, salvar grava, e as fotos recomeçam o 3D');

    // o 3D que não abre
    const TRAVA = `(() => { const g = HTMLCanvasElement.prototype.getContext; window.__sem3d = true; HTMLCanvasElement.prototype.getContext = function (t, ...r) { return t === 'webgl2' && window.__sem3d ? null : g.call(this, t, ...r); }; })();`;
    await abre({ docs: {} }, TRAVA);
    await ate(`!document.getElementById('gente').hidden`);
    await toca('#pessoa-celia');
    await toca('#continuar');
    await ate(`!document.getElementById('de-novo-3d').hidden`);
    ok((await texto('#sem3d-t')).includes('não abriu') && (await js(`document.getElementById('sem3d').getBoundingClientRect().height > 100`)), 'se o 3D não abre, mensagem clara no lugar do boneco', await texto('#sem3d-t'));
    await poe('cabelo-longo', 'oculos-quadrado');
    await toca('#de-novo-3d');
    await ate(`!document.getElementById('de-novo-3d').hidden`);
    ok((await marcado('cabelo')) === 'longo', 'tentar e falhar de novo não perde as escolhas');
    await js(`(window.__sem3d = false)`);
    await toca('#de-novo-3d');
    await vivo();
    await quadros();
    ok(diferenca(certa, await palco()) === 0, 'quando o 3D volta, aparece com as escolhas feitas sem imagem');
    await abre({ docs: { [DOC]: BOM } }, TRAVA);
    await ate(`!document.getElementById('r-foto').hidden`);
    ok((await naTela('aparece')) && (await texto('[data-sem="pulo"]')) === 'Sem foto' && !(await js(`document.querySelector('[data-sem="rosto"]').hidden`)), 'sem 3D, a tela de depois mostra a silhueta e o aviso');
    await js(`(window.__sem3d = false)`);
    await toca('#de-novo-foto');
    await aparece();
    ok((await js(`document.getElementById('r-foto').hidden`)), 'e Tentar de novo traz as fotos');
  },

  'parecer': async () => {
    const XSS = '<img src=x onerror="window.__furo=1">';
    await abre({ docs: { [DOC]: BOM } });
    await aparece();
    ok((await js(`document.getElementById('t-parecer').parentElement.textContent`)).includes('não publica nada'), 'deixa claro que não publica nada');
    await toca('#p-enviar');
    ok((await texto('#p-estado')).includes('Escolha') && (await m('sets')).length === 0, 'sem escolher, pede uma das duas respostas e não grava');
    await toca('#resp-mudar');
    const escreve = (t) => js(`(() => { const a = document.getElementById('p-texto'); a.value = ${JSON.stringify(t)}; a.dispatchEvent(new Event('input')); return 1; })()`);
    await escreve(XSS);
    await js(`(__m.falha = true)`);
    await toca('#p-enviar');
    await ate(`document.getElementById('p-estado').dataset.tom === 'erro'`);
    ok((await js(`document.getElementById('p-texto').value`)) === XSS && (await texto('#p-estado')).includes('chat') && !(await desligado('p-enviar')), 'o erro mantém o texto e oferece tentar de novo ou responder no chat');
    await js(`__chega('${PARECER}', { resposta: 'pode-ir', texto: 'outra', em: '2026-12-01T10:00:00.000Z' })`);
    ok((await js(`document.getElementById('p-texto').value`)) === XSS && (await js(`document.getElementById('resp-mudar').checked`)), 'o que chega do banco não apaga o que está sendo escrito');
    await js(`(__m.falha = false)`);
    await livre();
    await js(`(() => { const b = document.getElementById('p-enviar'); b.click(); b.click(); return 1; })()`);
    await ate(`document.getElementById('p-estado').dataset.tom === 'certo'`);
    const sets = (await m('sets')).filter((s) => s.p === PARECER);
    const d = (await m('docs'))[PARECER];
    ok(sets.length === 2 && d.resposta === 'quero-mudar' && d.texto === XSS && Math.abs(Date.now() - Date.parse(d.em)) < 60000, 'grava a resposta, o texto e a data (dois toques, uma gravação)', JSON.stringify(Object.keys(d)));
    ok((await texto('#p-estado')).includes('Nada foi publicado'), 'e confirma que nada foi publicado', await texto('#p-estado'));
    await abre({});
    await aparece();
    ok((await js(`document.getElementById('resp-mudar').checked`)) && (await js(`document.getElementById('p-texto').value`)) === XSS && !(await js('window.__furo')) && (await js(`document.querySelectorAll('img[src="x"]').length`)) === 0, 'recarregar mostra a resposta, e texto com HTML é só texto');
    await js(`__chega('${PARECER}', { resposta: ['x'], texto: { a: 1 }, em: 5 })`);
    await js(`__chega('${PARECER}', { resposta: 'pode-ir', texto: 12, em: 'ontem' })`);
    ok((await js(`document.getElementById('resp-pode').checked && document.getElementById('p-texto').value === ''`)) && (await texto('#p-estado')) === 'Resposta enviada. Nada foi publicado.', 'parecer estranho não quebra a tela');
  },

  'a resposta do envio fica à vista': async () => {
    for (const [w, h] of [[390, 844], [360, 640], [340, 640], [390, 508], [340, 350]]) {
      await tela(w, h);
      await abre({ docs: { [DOC]: BOM } });
      await aparece();
      const visivel = () => js(`(() => { const r = document.getElementById('p-estado').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), innerHeight, document.getElementById('p-estado').textContent !== '']; })()`);
      const dentro = (v) => v[3] && v[0] >= 0 && v[1] <= v[2];
      await js(`document.getElementById('resp-pode').scrollIntoView({ block: 'center' })`);
      await dedo('#resp-pode');
      const envia = async () => {
        await js(`document.getElementById('p-enviar').scrollIntoView({ block: 'end' })`);
        await dedo('#p-enviar');
        await ate(`document.getElementById('p-estado').textContent !== '' && document.getElementById('p-enviar').textContent === 'Enviar resposta'`);
        return visivel();
      };
      await js(`(__m.falha = true)`);
      const erro = await envia();
      await js(`(__m.falha = false)`);
      const certo = await envia();
      ok(dentro(erro) && dentro(certo) && (await js(`document.getElementById('p-estado').dataset.tom`)) === 'certo', `${w}×${h}: com o Enviar no fim da tela, o erro e a confirmação aparecem inteiros`, `erro ${erro.slice(0, 2).join('-')}, certo ${certo.slice(0, 2).join('-')} de ${certo[2]}`);
    }
    await tela(390, 844);
  },

  'só com o teclado, o foco não se perde': async () => {
    await tela(1280, 800, { mobile: false });
    const foco = () => js(`document.activeElement.id`);
    const enter = async () => {
      await livre();
      for (const type of ['rawKeyDown', 'char', 'keyUp']) await c.cdp('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', text: type === 'char' ? '\r' : undefined, windowsVirtualKeyCode: 13 });
      await espera(150);
    };
    await abre();
    await comeca('rafa');
    await poe('cabelo-fade');
    await js(`(__m.falha = true)`);
    await livre('#salvar');
    await js(`document.getElementById('salvar').focus()`);
    await enter();
    await ate(`document.getElementById('r-editor').dataset.tom === 'erro'`);
    ok((await foco()) === 'salvar', 'Salvar que dá erro: o foco continua nele', await foco());
    await js(`(__m.falha = false)`);
    await js(`document.getElementById('desfazer').focus()`);
    await enter();
    ok((await desligado('desfazer')) && (await marcado('cabelo')) === 'curto' && (await foco()) === 'desfazer', 'o último Desfazer: o foco continua nele', await foco());
    await enter();
    ok((await marcado('cabelo')) === 'curto' && (await naTela('editor')), 'e apertar de novo não faz nada');
    await salva();
    await js(`(() => { document.getElementById('resp-pode').checked = true; document.getElementById('p-enviar').focus(); return 1; })()`);
    await enter();
    await ate(`document.getElementById('p-estado').dataset.tom === 'certo'`);
    ok((await foco()) === 'p-enviar', 'Enviar resposta: o foco continua nele', await foco());
    await tela(390, 844);
  },

  'a tela de depois': async () => {
    for (const [w, h] of [[390, 844], [340, 640]]) {
      await tela(w, h);
      await abre({ docs: { [DOC]: BOM } });
      await ate(`!document.getElementById('aparece').hidden`);
      const y = () => js(`['mudar', 'recomecar', 't-parecer', 'p-enviar'].map((i) => Math.round(document.getElementById(i).getBoundingClientRect().top + scrollY))`);
      const antes = await y();
      await aparece();
      const depois = await y();
      ok(antes.join() === depois.join(), `${w}×${h}: quando a foto chega, nada muda de lugar`, `${antes.join(', ')} → ${depois.join(', ')}`);
      ok(depois[0] + 50 < h && depois[1] + 50 < h, `${w}×${h}: Mudar de novo e Começar de novo aparecem sem rolar`, depois.slice(0, 2).join(', '));
    }
    ok((await texto('#aparece .abre')).includes('diga se pode ir pro app') && (await js(`[...document.querySelectorAll('figcaption')].every((f) => f.textContent.startsWith('Exemplo'))`)), 'avisa no alto do parecer, e diz que as duas telas são exemplos');
    await tela(390, 844);
    // outra versão chega enquanto a pessoa escreve o parecer
    await abre({ docs: { [DOC]: BOM } });
    await aparece();
    await toca('#resp-mudar');
    await js(`(() => { const a = document.getElementById('p-texto'); a.focus(); a.scrollIntoView({ block: 'center' }); a.value = 'escrevendo'; a.dispatchEvent(new Event('input')); return 1; })()`);
    await espera(100);
    const rolado = await js('scrollY');
    const velha = await js(`document.querySelector('[data-foto="rosto"]').src`);
    await js(`__chega('${DOC}', ${JSON.stringify(OUTRA)})`);
    await ate(`document.querySelector('[data-foto="rosto"]').src !== ${JSON.stringify(velha)} && !document.querySelector('[data-foto="rosto"]').hidden`, 20000);
    ok(rolado > 100 && (await js('scrollY')) === rolado && (await js('document.activeElement.id')) === 'p-texto' && (await js(`document.getElementById('p-texto').value`)) === 'escrevendo', 'outra versão troca as fotos sem rolar a página nem tirar o foco do texto', `${rolado} px`);
    // o que chega e esta página não sabe abrir
    await js(`__chega('${DOC}', { v: 3, novo: true })`);
    ok((await recado('r-aparece')).includes('versão mais nova') && !(await recado('r-aparece')).includes('não está mais salvo') && (await js(`document.getElementById('situacao').hidden`)), 'se o salvo vira uma versão mais nova, a tela diz isso (e não que ele sumiu)', await recado('r-aparece'));
    await js(`__chega('${DOC}', { oi: 1 })`);
    ok((await recado('r-aparece')).includes('não consegui abrir') && (await recado('r-aparece')).includes('Abrir pra salvar'), 'e se vira algo que não abre, também', await recado('r-aparece'));
  },

  'atualização no meio da edição': async () => {
    await abre({ docs: { [DOC]: BOM } });
    await aparece();
    await toca('#mudar');
    await vivo();
    await quadros();
    await js(`__chega('${DOC}', ${JSON.stringify({ ...OUTRA, em: 'x' })})`);
    await quadros();
    ok((await marcado('cabelo')) === 'curto' && (await js(`document.getElementById('r-editor').hidden`)), 'sem mudança na tela, a versão nova entra sozinha');
    await poe('cabelo-black', 'oculos-nada');
    const minha = await palco();
    await js(`__chega('${DOC}', ${JSON.stringify(BOM)})`);
    await quadros();
    ok((await marcado('cabelo')) === 'black' && (await marcado('oculos')) === 'nada' && diferenca(minha, await palco()) === 0, 'com mudança, ela não apaga nada');
    ok((await recado('r-editor')).includes('Se você salvar aqui, este fica no lugar dele') && (await recado('r-editor')).includes('[Usar o salvo]'), 'e avisa o que salvar faz', await recado('r-editor'));
    await js(`__chega('${DOC}', { v: 9, novo: true })`);
    ok((await marcado('cabelo')) === 'black' && (await recado('r-editor')).includes('versão mais nova') && !(await recado('r-editor')).includes('['), 'se chega uma versão que esta página não conhece, avisa e tira o botão', await recado('r-editor'));
    await js(`__chega('${DOC}', { oi: 1 })`);
    ok((await marcado('cabelo')) === 'black' && (await recado('r-editor')).includes('não consegui abrir'), 'e o mesmo com algo que não abre', await recado('r-editor'));
    await js(`__chega('${DOC}', ${JSON.stringify({ ...OUTRA, em: 'y' })})`);
    ok((await marcado('cabelo')) === 'black' && (await recado('r-editor')) === '', 'se volta a versão que a pessoa já está mudando, não tem o que escolher');
    await js(`__chega('${DOC}', ${JSON.stringify(BOM)})`);
    await toca('#r-editor button');
    await quadros();
    ok((await marcado('cabelo')) === 'longo' && (await marcado('oculos')) === 'redondo' && (await m('sets')).length === 0 && (await recado('r-editor')) === '', 'Usar o salvo troca, sem gravar nada');
    await poe('desfazer');
    ok((await marcado('cabelo')) === 'black' && (await marcado('oculos')) === 'nada' && diferenca(minha, await palco()) === 0, 'e Desfazer traz de volta o que a pessoa tinha montado');
    await poe('cabelo-calvo');
    await js(`__chega('${DOC}', ${JSON.stringify(OUTRA)})`);
    await toca('#salvar');
    ok((await folhaAberta()) && (await texto('#f-titulo')) === 'Trocar o boneco salvo?' && (await texto('#f-texto')).includes('outro lugar') && (await m('sets')).length === 0, 'salvar por cima da outra versão pergunta antes', await texto('#f-texto'));
    await toca(OURO);
    ok((await naTela('editor')) && (await marcado('cabelo')) === 'calvo' && (await salvoNoBanco()).cabeca.cabelo === 'curto', 'Agora não mantém as duas');
    await toca('#salvar');
    await toca(OUTRO);
    await aparece();
    ok((await m('docs'))[DOC].cabeca.cabelo === 'calvo' && (await texto('#situacao span')) === 'Boneco salvo', 'e com o sim, fica a versão da pessoa');
    const antes = await js(`document.querySelector('[data-foto="rosto"]').src`);
    await js(`__chega('${DOC}', ${JSON.stringify(OUTRA)})`);
    await ate(`!document.querySelector('[data-foto="rosto"]').hidden && document.querySelector('[data-foto="rosto"]').src !== ${JSON.stringify(antes)}`, 20000);
    ok(true, 'na tela de depois, as fotos acompanham a versão nova');
    await js(`__chega('${DOC}', null)`);
    ok((await texto('#r-aparece span')).includes('não está mais salvo') && (await js(`document.getElementById('situacao').hidden`)), 'se alguém apaga o que estava salvo, a tela avisa');
    await toca('#r-aparece button');
    await vivo();
    await salva();
    ok((await m('docs'))[DOC].cabeca.cabelo === 'curto', 'e dá pra salvar de novo');
    // a resposta do banco que chega tarde, com a edição aberta
    await abre({ docs: { [DOC]: BOM }, demora: 6500 });
    ok(await naTela('procurando'), 'enquanto procura, avisa');
    await comeca('rafa');
    await ate(`!document.getElementById('r-editor').hidden`, 12000);
    ok((await marcado('cabelo')) === 'curto' && (await recado('r-editor')).includes('Você já tem um boneco salvo') && (await recado('r-editor')).includes('[Usar o salvo]') && (await naTela('editor')), 'o boneco salvo que chega tarde não tira a pessoa do editor', await recado('r-editor'));
    await poe('cabelo-raspado');
    await toca('#salvar');
    ok((await folhaAberta()) && (await texto('#f-texto')).includes('já tem um boneco salvo') && (await m('sets')).length === 0 && (await salvoNoBanco()).cabeca.cabelo === 'longo', 'e salvar por cima dele pergunta antes', await texto('#f-texto'));
    await toca(OURO);
    // chega tarde com alguém já escolhido na tela inicial
    await abre({ docs: { [DOC]: BOM }, demora: 6000 });
    await ate(`!document.getElementById('gente').hidden`, 6000);
    await toca('#pessoa-leo');
    await ate(`!document.getElementById('r-inicio').hidden`, 8000);
    ok((await naTela('inicio')) && (await js(`document.getElementById('pessoa-leo').checked`)) && (await recado('r-inicio')) === 'Seu boneco salvo apareceu. [Abrir]', 'com alguém escolhido, a tela inicial não sai do lugar: ele aparece num recado', await recado('r-inicio'));
    await toca('#r-inicio button');
    await aparece();
    ok((await texto('#situacao span')) === 'Boneco salvo', 'e Abrir mostra o boneco');
  },

  'dado estranho e versão mais nova': async () => {
    const NOVO = { v: 3, cabeca: { tudo: 'diferente' }, em: 'x' };
    for (const [nomeCaso, doc, aviso, pergunta] of [['mais nova', NOVO, 'versão mais nova', 'mais nova'], ['estranho', { oi: 1 }, 'Não consegui abrir', 'Não consegui abrir']]) {
      await abre({ docs: { [DOC]: doc } });
      await ate(`!document.getElementById('gente').hidden`);
      ok((await texto('#r-inicio span')).includes(aviso) && (await m('sets')).length === 0, `${nomeCaso}: avisa e não mexe`, await texto('#r-inicio span'));
      await comeca('leo');
      await poe('cabelo-fade');
      await toca('#salvar');
      ok((await folhaAberta()) && (await texto('#f-texto')).includes(pergunta), `${nomeCaso}: salvar pergunta antes de trocar`, await texto('#f-texto'));
      ok((await texto(OURO)) === 'Agora não', `${nomeCaso}: o dourado é o que não perde nada`);
      await toca(OURO);
      await quadros();
      ok((await m('sets')).length === 0 && JSON.stringify((await m('docs'))[DOC]) === JSON.stringify(doc) && (await marcado('cabelo')) === 'fade', `${nomeCaso}: cancelar deixa o salvo intacto e mantém as escolhas`);
      await toca('#salvar');
      await toca(OUTRO);
      await aparece();
      ok((await m('docs'))[DOC].v === 2, `${nomeCaso}: só troca depois do sim`);
    }
    // (catálogo v2: óculos escuros, regata, tênis e colar existem como Premium; o torto aqui é o que não existe em versão nenhuma)
    const TORTO = { ...BOM, cabeca: { ...BOM.cabeca, oculos: 'coracao', cabelo: 'moicano' }, corpo: { ...BOM.corpo, cima: 'colete', pes: 'patins', corCima: '#7B5CFF', asa: 'anjo' } };
    await abre({ docs: { [DOC]: TORTO } });
    await aparece();
    ok((await m('sets')).length === 0, 'valores proibidos: abre com os seguros e não grava sozinho');
    ok((await recado('r-aparece')) === 'Uma parte do que está salvo não existe aqui. Este é o boneco sem ela.' && (await js(`document.getElementById('situacao').hidden`)), 'e a tela já diz que falta uma parte, sem o "Boneco salvo"', await recado('r-aparece'));
    await toca('#mudar');
    await vivo();
    ok((await marcado('cima')) === 'camiseta' && (await marcado('pes')) === 'tenis-liso' && (await marcado('oculos')) === 'nada' && (await marcado('cabelo')) === 'curto' && (await marcado('corCabelo')) === 'ruivo' && (await texto('#r-editor span')).includes('voltou pro básico'), 'o que era válido fica, o resto vira o básico, e a tela conta');
    await poe('olhos-azul');
    await toca('#salvar');
    ok((await folhaAberta()) && (await texto('#f-texto')).includes('essa parte se perde') && (await m('sets')).length === 0, 'salvar por cima pergunta antes, mesmo depois de mudar outra coisa', await texto('#f-texto'));
    await toca(OURO);
    ok(JSON.stringify(await salvoNoBanco()) === JSON.stringify(TORTO), 'cancelar deixa o salvo intacto');
    await toca('#salvar');
    await toca(OUTRO);
    await aparece();
    ok((await salvoNoBanco()).corpo.cima === 'camiseta' && (await recado('r-aparece')) === '', 'com o sim, grava, e a tela volta a dizer que está salvo');
    // um campo novo na mesma versão: nada muda no boneco, mas salvar apagaria o campo
    // (catálogo v2: chapéu e colar viraram campos conhecidos; os desconhecidos aqui são inventados)
    const COM_CAMPO = { ...BOM, cabeca: { ...BOM.cabeca, coroa: 'ouro' }, corpo: { ...BOM.corpo, asa: 'anjo' } };
    await abre({ docs: { [DOC]: COM_CAMPO } });
    await aparece();
    ok((await recado('r-aparece')).includes('não existe aqui'), 'campo que esta página não conhece: avisa');
    await toca('#mudar');
    await vivo();
    await poe('olhos-azul');
    await toca('#salvar');
    ok((await folhaAberta()) && JSON.stringify(await salvoNoBanco()) === JSON.stringify(COM_CAMPO), 'e salvar pergunta antes de apagar');
    await toca(OURO);
    // quase tudo inválido não é "o seu boneco": a página trata como algo que não abre
    await abre({ docs: { [DOC]: { v: 1, cabeca: Object.fromEntries(Object.keys(BOM.cabeca).map((k, i) => [k, i])), corpo: Object.fromEntries(Object.keys(BOM.corpo).map((k) => [k, null])) } } });
    await ate(`!document.getElementById('gente').hidden`);
    ok((await naTela('inicio')) && (await recado('r-inicio')).includes('Não consegui abrir') && (await m('sets')).length === 0, 'com tudo inválido, não mostra um boneco qualquer como se fosse o da pessoa', await recado('r-inicio'));

    // a leitura que falha ou não responde
    await abre({ modo: 'erro-ler' });
    await ate(`!document.getElementById('gente').hidden`);
    ok((await texto('#r-inicio span')).includes('Não consegui ver'), 'erro ao ler: avisa e deixa montar');
    await comeca('leo');
    await toca('#salvar');
    ok(await folhaAberta(), 'e pergunta antes de salvar por cima do que não viu', await texto('#f-texto'));
    await toca(OUTRO);
    await aparece();
    ok((await m('docs'))[DOC].v === 2, 'com o sim, salva');
    await abre({ modo: 'mudo', docs: {} });
    ok((await naTela('procurando')) && !(await naTela('gente')), 'banco mudo: começa procurando');
    await ate(`!document.getElementById('gente').hidden`, 6000);
    ok(!(await naTela('procurando')), 'em 4 s, libera as nove pessoas');
    await ate(`!document.getElementById('r-inicio').hidden`, 9000);
    ok((await texto('#r-inicio span')).includes('Ainda não consegui'), 'em 10 s, avisa que ainda não viu o salvo');
    await js(`__chega('${DOC}', ${JSON.stringify(BOM)})`);
    await aparece();
    ok(await naTela('aparece'), 'e, quando o banco responde, abre o boneco salvo');
    await abre({ modo: 'cache', docs: { [DOC]: BOM } });
    await aparece();
    await espera(900);
    ok((await naTela('aparece')) && (await m('sets')).length === 0, 'a cópia velha deste aparelho já abre, e a confirmação não mexe na tela');
    // só a cópia do aparelho, e a leitura que cai depois de ter funcionado: a pergunta não diz que "não deu pra ver"
    for (const [que, modo] of [['só com a cópia deste aparelho', 'so-cache'], ['a leitura que caiu depois', 'ok']]) {
      await abre({ modo, docs: { [DOC]: BOM } });
      await aparece();
      if (modo === 'ok') await js(`__cai('revoked')`);
      ok((await texto('#situacao span')) === 'Boneco salvo' && !(await js(`document.getElementById('situacao').hidden`)), `${que}: mostra o boneco salvo`);
      await toca('#mudar');
      await vivo();
      await poe('olhos-azul');
      await toca('#salvar');
      await ate(`document.getElementById('folha').open`, 6000);
      ok((await texto('#f-texto')) === 'Pode existir uma versão mais nova do seu boneco. Se existir, este entra no lugar dela.', `${que}: a pergunta diz a verdade`, await texto('#f-texto'));
      await toca(OUTRO);
      await aparece();
    }
  },

  'página publicada de novo no meio da edição': async () => {
    await abre({ docs: {}, hot: true });
    await comeca('bia');
    await poe('cabelo-coque', 'olhos-verde');
    const guardado = await js(`JSON.parse(JSON.stringify(__hot()))`);
    await abre({ docs: {}, hot: guardado });
    await vivo();
    await quadros();
    ok((await naTela('editor')) && (await marcado('cabelo')) === 'coque' && (await marcado('olhos')) === 'verde' && !(await desligado('desfazer')), 'a edição continua de onde estava (com o hot imitado)');
    await abre({ docs: {}, hot: { editor: { atual: { v: 1, cabeca: { cabelo: 'x' }, corpo: {} } } } });
    await ate(`!document.getElementById('gente').hidden`);
    ok(await naTela('inicio'), 'e lixo no lugar dela é ignorado');
  },

  'desenhar só quando precisa': async () => {
    const CONTA = `window.__desenhos = 0; for (const f of ['drawElements', 'drawArrays']) { const o = WebGL2RenderingContext.prototype[f]; WebGL2RenderingContext.prototype[f] = function (...a) { window.__desenhos++; return o.apply(this, a); }; }`;
    const conta = async (ms = 500) => {
      await js('(window.__desenhos = 0)');
      await espera(ms);
      return js('window.__desenhos');
    };
    await tela(390, 844, { calma: false, escala: 3 });
    await abre({ docs: {} }, CONTA);
    await comeca('bia');
    ok((await conta()) > 500, 'no editor, o boneco se mexe');
    const a = await palco();
    await espera(600);
    ok(diferenca(a, await palco()) > 30, 'de verdade (a imagem muda sozinha)');
    ok(await js(`(() => { const k = document.querySelector('#giro canvas'); return k.width === Math.floor(k.clientWidth * 2) && k.height === Math.floor(k.clientHeight * 2); })()`), 'densidade até 2× numa tela de 3×');
    await js(`(() => { window.__h = true; Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__h }); document.dispatchEvent(new Event('visibilitychange')); return 1; })()`);
    await espera(100);
    ok((await conta()) === 0, 'com a página escondida, para de desenhar');
    await toca('#cabelo-curto');
    await js(`(() => { window.__h = false; document.dispatchEvent(new Event('visibilitychange')); return 1; })()`);
    ok((await conta()) > 500 && (await marcado('cabelo')) === 'curto', 'e volta quando ela aparece');
    await js(`(document.getElementById('palco').style.transform = 'translateY(-3000px)')`);
    await espera(250);
    ok((await conta()) === 0, 'com o palco fora da tela, para de desenhar');
    await js(`(document.getElementById('palco').style.transform = '')`);
    await espera(250);
    ok((await conta()) > 500, 'e volta com ele');
    await salva();
    await espera(200);
    ok((await conta()) === 0, 'na tela de depois, para de desenhar');
    await tela(390, 844);
    await abre({ docs: {} }, CONTA);
    await comeca('bia');
    ok((await conta()) === 0, 'com "reduzir movimento", o boneco fica parado e não gasta');
    await js('(window.__desenhos = 0)');
    await poe('cabelo-curto');
    ok((await js('window.__desenhos')) > 0, 'mas a mudança aparece na hora');
    await tela(390, 844);
  },

  'a medida e o que saiu de cena': async () => {
    // com "reduzir movimento", o que saiu de cena sai da placa mesmo com o boneco parado
    const RECURSOS = `window.__g = { b: 0, v: 0, t: 0 }; window.__desenhos = 0; for (const [n, k] of [['Buffer', 'b'], ['VertexArray', 'v'], ['Texture', 't']]) { const P = WebGL2RenderingContext.prototype, c = P['create' + n], d = P['delete' + n]; P['create' + n] = function (...a) { window.__g[k]++; return c.apply(this, a); }; P['delete' + n] = function (x) { if (x) window.__g[k]--; return d.call(this, x); }; } { const P = WebGL2RenderingContext.prototype, o = P.drawElements; P.drawElements = function (...a) { window.__desenhos++; return o.apply(this, a); }; }`;
    const g = () => js('JSON.parse(JSON.stringify(window.__g))');
    await abre({ docs: {} }, RECURSOS);
    await comeca('caio');
    await poe('aba-roupa');
    await espera(300);
    const antes = await g();
    const medidas = [];
    for (const id of ['cima-jaqueta', 'cima-moletom', 'cima-camiseta', 'cima-moletom']) {
      await poe(id);
      await espera(400);
      medidas.push(await g());
    }
    const fim_ = medidas[medidas.length - 1];
    ok(medidas.every((x) => x.b < antes.b * 1.15 && x.v < antes.v * 1.15) && fim_.b === antes.b && fim_.v === antes.v && fim_.t === antes.t, 'com "reduzir movimento", cada troca libera o que saiu de cena sem precisar girar', `buffers ${antes.b} → ${medidas.map((x) => x.b).join(', ')}; texturas ${antes.t} → ${fim_.t}`);
    await js('(window.__desenhos = 0)');
    await espera(500);
    ok((await js('window.__desenhos')) === 0, 'e depois disso ele para de desenhar');
    // a tela apagada no meio de uma troca não entra na medida
    await abre();
    await comeca('caio');
    await poe('cabelo-longo', 'olhos-verde');
    await js(`(() => { document.getElementById('cabelo-curto').click(); window.__h = true; Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__h }); document.dispatchEvent(new Event('visibilitychange')); return 1; })()`);
    await espera(1800);
    await js(`(() => { window.__h = false; document.dispatchEvent(new Event('visibilitychange')); return 1; })()`);
    await quadros();
    // e o palco fora da tela também não
    await js(`(document.getElementById('palco').style.transform = 'translateY(-3000px)')`);
    await espera(200);
    await js(`document.getElementById('cabelo-fade').click()`);
    await espera(1200);
    await js(`(document.getElementById('palco').style.transform = '')`);
    await espera(400);
    await salva();
    const t = (await m('sets'))[0].d;
    ok(t.trocas.n === 2 && t.trocas.maior < 1000 && t.cabeca.cabelo === 'fade', 'com a página escondida ou o palco fora da tela, a espera não conta como tempo de troca', JSON.stringify(t.trocas));
  },

  'as miniaturas': async () => {
    await tela(390, 844);
    await abre();
    await comeca('bia');
    /** a miniatura no tamanho em que ela aparece, sem o contorno nem o sinal de escolhida */
    const ve = async (id) => {
      const clip = await js(`(() => { const e = document.getElementById('${id}'); e.parentElement.scrollIntoView({ block: 'center' }); e.parentElement.querySelector('.certo').style.visibility = 'hidden'; const r = e.parentElement.querySelector('.mini').getBoundingClientRect(); return { x: Math.round(r.x) + 3, y: Math.round(r.y) + 3, width: Math.floor(r.width) - 6, height: Math.floor(r.height) - 6, scale: 1 }; })()`);
      const { data } = await c.cdp('Page.captureScreenshot', { format: 'png', clip });
      return c.lePng(Buffer.from(data, 'base64'));
    };
    const violeta = (v) => {
      let n = 0;
      for (let i = 0; i < v.px.length; i += v.canais) {
        const [r, g, b] = [v.px[i], v.px[i + 1], v.px[i + 2]],
          max = Math.max(r, g, b),
          min = Math.min(r, g, b);
        // de roxo-azulado a roxo, saturado o bastante pra parecer cor (o fundo e a pele clara ficam de fora)
        const h = max === min ? 0 : max === b ? 240 + (60 * (r - g)) / (max - min) : max === r ? (360 + (60 * (g - b)) / (max - min)) % 360 : 120 + (60 * (b - r)) / (max - min);
        if (h > 238 && h < 285 && max < 225 && (max - min) / max > 0.18) n++;
      }
      return n / (v.w * v.h);
    };
    for (const [aba, grupo, minimo, semVioleta] of [['rosto', 'cabelo', 400, 0], ['rosto', 'barba', 60, 0], ['roupa', 'cima', 100, 1], ['roupa', 'baixo', 100, 1], ['roupa', 'pes', 300, 1]]) {
      await poe('aba-' + aba);
      const ids = await js(`[...document.querySelectorAll('#grupo-${grupo} input')].map((i) => i.value)`);
      const vistas = [];
      for (const id of ids) vistas.push([id, await ve(`${grupo}-${id}`)]);
      let menor = [Infinity, ''];
      for (let i = 0; i < vistas.length; i++)
        for (let j = i + 1; j < vistas.length; j++) {
          const d = diferenca(vistas[i][1], vistas[j][1], 40);
          if (d < menor[0]) menor = [d, `${vistas[i][0]} × ${vistas[j][0]}`];
        }
      ok(menor[0] >= minimo, `${grupo}: no tamanho da tela, toda miniatura é bem diferente das outras`, `o par mais parecido muda ${menor[0]} pontos (${menor[1]})`);
      if (!semVioleta) continue;
      const pior = vistas.map(([id, v]) => [violeta(v), id]).sort((x, y) => y[0] - x[0])[0];
      // (a sombra da pele do manequim dá uns 5%; com a peça violeta, eram de 33% a 62%)
      ok(pior[0] < 0.08, `${grupo}: nenhuma peça aparece em violeta, a cor do prêmio`, `${pior[1]}: ${(pior[0] * 100).toFixed(1)}% da imagem`);
    }
  },

  'o que a página carrega': async () => {
    await abre();
    await comeca('bia');
    await salva();
    const fora = await js(`performance.getEntriesByType('resource').map((r) => r.name).filter((n) => !n.startsWith('file:') && !n.startsWith('data:'))`);
    ok(fora.every((u) => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)), 'de fora, só as fontes do Google', fora.length + ' pedidos');
    const dentro = await js(`performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.startsWith('file:')).map((n) => n.split('/').slice(-2).join('/'))`);
    ok(dentro.every((x) => ['m/minis.webp', 'm/pessoas.webp'].includes(x)), 'de dentro, só as duas folhas de imagens', dentro.join(', '));
    ok((await js(`document.title`)) === 'Editor do boneco' && (await js(`getComputedStyle(document.body).backgroundColor`)) === 'rgb(10, 14, 38)' && (await js(`getComputedStyle(document.documentElement).colorScheme`)) === 'dark', 'título, fundo explícito e tema próprio');
    const visivel = await js(`document.body.innerText + [...document.querySelectorAll('[aria-label],[title],[alt]')].map((e) => [e.getAttribute('aria-label'), e.title, e.alt].join(' ')).join(' ') + [...document.querySelectorAll('input')].map((i) => i.value).join(' ')`);
    const premio = ['regata', 'camisa social', 'blazer', 'pijama', 'short', 'meia', 'chapéu', 'boné', 'gorro', 'colar', 'medalha', 'relógio', 'bolsa', 'mochila', 'satélite', 'violeta', 'prêmio', 'aceno', 'vaca', 'gato', 'abacate'].filter((p) => new RegExp(`(^|[^a-zà-ú])${p}`, 'i').test(visivel));
    ok(!premio.length, 'nenhum prêmio é citado em lugar nenhum da tela', premio.join(', '));
  },
};

try {
  await tela(390, 844);
  for (const [nomeSecao, faz] of Object.entries(SECOES)) {
    if (!nomeSecao.includes(filtro)) continue;
    console.log(nomeSecao);
    const errosAntes = c.erros.length;
    try {
      await faz();
    } catch (e) {
      ok(false, `${nomeSecao}: parou no meio`, e.message);
    }
    const novos = c.erros.slice(errosAntes);
    ok(!novos.length, 'nenhum erro no console', novos.slice(0, 3).join(' | '));
  }
  console.log('avisos no console:', c.avisos.length, [...new Set(c.avisos)].slice(0, 4));
} finally {
  await c.fecha();
}
fim();
