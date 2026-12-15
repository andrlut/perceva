// b2) O toque de verdade onde ele já fez estrago: o toque duplo quando a tela muda embaixo do dedo, e os jeitos de
// fechar uma pergunta. Os botões da folha são achados pela cor (dourado e contorno), então dá pra rodar contra uma
// página antiga e ver o teste acusar: SAIDA=<pasta com index.html e m/> node src/b3d-editor/teste/toque.mjs
// Uso (de tools/video, depois do build): node src/b3d-editor/teste/toque.mjs [parte do nome de uma seção]
import { abreTeste, espera, placar } from './comum.mjs';

const filtro = process.argv[2] ?? '';
const { ok, fim } = placar();
const c = await abreTeste(9366, null, { comDedo: true });
const { js, ate, tela, abre, dedo, livre, toques, vivo, comeca } = c;

const DOC = 'boneco/meu';
const BOM = { v: 1, cabeca: { pele: 'tom-2', cabelo: 'coque', corCabelo: 'ruivo', olhos: 'verde', barba: 'nada', oculos: 'redondo', brinco: 'argola' }, corpo: { de: 'marina', pele: 'tom-2', cima: 'jaqueta', corCima: 'verde', baixo: 'saia', corBaixo: 'cinza', pes: 'bota', corPes: 'branco', bracoD: 'sem', bracoE: 'sem', pernaD: 'sem', pernaE: 'sem' } };
const OURO = '#folha .ouro',
  OUTRO = '#folha .contorno';
const marcado = (grupo) => js(`document.querySelector('input[name="g-${grupo}"]:checked')?.value ?? null`);
const telaDe = () => js(`document.getElementById('app').dataset.tela`);
const folha = () => js(`document.getElementById('folha').open`);
const sets = () => js(`__m.sets.filter((s) => s.p === '${DOC}').length`);
const salvoNoBanco = () => js(`JSON.parse(JSON.stringify(__m.docs['${DOC}'] ?? null))`);
const fotos = () => ate(`!document.querySelector('[data-foto="pulo"]').hidden`, 30000);
/** o ponto a `fx` da largura e no meio da altura, sem rolar */
const onde = (sel, fx = 0.5) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}), r = (e.tagName === 'INPUT' ? e.parentElement : e).getBoundingClientRect(); return [r.x + r.width * ${fx}, r.y + r.height / 2]; })()`);
const esc = async () => {
  for (const type of ['keyDown', 'keyUp']) await c.cdp('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await espera(250);
};
/** vários casos numa linha só: diz quais falharam */
async function casos(nome, lista, faz) {
  const ruins = [];
  for (const x of lista) {
    const r = await faz(x);
    if (r !== true) ruins.push(`${JSON.stringify(x)}: ${r}`);
  }
  ok(!ruins.length, `${nome} (${lista.length} casos)`, ruins.slice(0, 4).join(' | ') + (ruins.length > 4 ? ` | e mais ${ruins.length - 4}` : ''));
}
/** deixa a opção no pior lugar: o mais embaixo possível, logo acima do rodapé */
const embaixo = (id) => js(`(() => { const o = document.getElementById('opcoes'), e = document.getElementById('${id}').parentElement; o.scrollTop += e.getBoundingClientRect().bottom - o.getBoundingClientRect().bottom + 2; return 1; })()`);
const emCima = (id) => js(`(() => { const o = document.getElementById('opcoes'), e = document.getElementById('${id}').parentElement; o.scrollTop += e.getBoundingClientRect().top - o.getBoundingClientRect().top - 40; return 1; })()`);

const SECOES = {
  'sair sem salvar': async () => {
    const abreComMudanca = async (salvo) => {
      if (salvo) {
        await abre({ docs: { [DOC]: BOM } });
        await fotos();
        await dedo('#mudar');
        await vivo();
        for (const id of ['#cabelo-longo', '#olhos-azul', '#oculos-nada']) await dedo(id);
      } else {
        await abre();
        await comeca('caio');
        await dedo('#cabelo-longo');
      }
      await livre();
    };
    const ficou = async () => {
      await espera(300);
      const r = [await telaDe(), await marcado('cabelo')];
      return (r[0] === 'editor' && r[1] === 'longo') || `tela ${r[0]}, cabelo ${r[1]}`;
    };
    await casos('Esc, toque fora e toque duplo em Voltar nunca jogam fora o que a pessoa fez', [['esc'], ['fora'], ['duplo', 60], ['duplo', 120], ['duplo', 200], ['duplo', 300], ['duplo', 500], ['fora', 'salvo'], ['duplo', 200, 'salvo']], async (x) => {
      await abreComMudanca(x.includes('salvo'));
      if (x[0] === 'duplo') {
        const [vx, vy] = await onde('#volta');
        await toques(vx, vy, x[1]);
      } else {
        await dedo('#volta');
        if (!(await folha())) return 'a pergunta não abriu';
        await livre();
        if (x[0] === 'esc') await esc();
        else await toques(195, 120);
        if (await folha()) return 'a pergunta não fechou';
      }
      return ficou();
    });
    await abreComMudanca(false);
    await dedo('#volta');
    await dedo(OURO);
    ok((await telaDe()) === 'editor' && (await marcado('cabelo')) === 'longo', 'o botão dourado continua montando');
    await dedo('#volta');
    await dedo(OUTRO);
    ok((await telaDe()) === 'inicio' && (await sets()) === 0, 'e só o outro sai');
  },

  'toque duplo em Continuar': async () => {
    const lista = [];
    for (const ms of [60, 80, 150, 250, 350, 400, 500, 600]) lista.push([ms, 0.5]);
    for (const fx of [0.1, 0.3, 0.45, 0.6, 0.9]) lista.push([200, fx]);
    await casos('na primeira vez, abre o editor e não salva', lista, async ([ms, fx]) => {
      await abre();
      await ate(`!document.getElementById('gente').hidden`);
      await dedo('#pessoa-leo');
      const [x, y] = await onde('#continuar', fx);
      await toques(x, y, ms);
      await vivo();
      await espera(500);
      const r = [await telaDe(), await sets(), await marcado('cabelo')];
      return (r[0] === 'editor' && r[1] === 0 && r[2] === 'curto') || `tela ${r[0]}, ${r[1]} gravações, cabelo ${r[2]}`;
    });
    await casos('depois de Começar de novo, não troca o boneco salvo', [80, 150, 250, 350, 500], async (ms) => {
      await abre({ docs: { [DOC]: BOM } });
      await fotos();
      await dedo('#recomecar');
      // "Começar de novo" já foi o botão dourado
      await dedo((await js(`document.querySelector('${OURO}').textContent`)) === 'Começar de novo' ? OURO : OUTRO);
      await dedo('#pessoa-leo');
      const [x, y] = await onde('#continuar', 0.6);
      await toques(x, y, ms);
      await vivo();
      await espera(700);
      const r = [await telaDe(), await sets(), (await salvoNoBanco()).cabeca.cabelo];
      return (r[0] === 'editor' && r[1] === 0 && r[2] === 'coque') || `tela ${r[0]}, ${r[1]} gravações, salvo ${r[2]}`;
    });
    // a página trava 2,5 s abrindo o 3D, e os toques ficam na fila até ela destravar
    const TRAVA = `(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...r) { if (t === 'webgl2') { const fim = performance.now() + 2500; while (performance.now() < fim); } return g.call(this, t, ...r); }; })();`;
    await abre({ docs: {} }, TRAVA);
    await ate(`!document.getElementById('gente').hidden`);
    await dedo('#pessoa-leo');
    {
      const [x, y] = await onde('#continuar', 0.6);
      await toques(x, y, 300, 900, 1500, 2200);
      await vivo();
      await espera(1200);
      ok((await telaDe()) === 'editor' && (await sets()) === 0, 'com a tela travada abrindo o 3D, os toques que ficaram na fila (0,3 a 2,2 s) também não salvam', `${await sets()} gravações`);
    }
    await dedo('#salvar');
    await fotos();
    ok((await telaDe()) === 'aparece' && (await sets()) === 1, 'e um toque dado depois, com o boneco na tela, salva normalmente');
  },

  'toque duplo na prótese e no robótico': async () => {
    const OPCOES = ['bracoD-robotico', 'bracoE-robotico', 'pernaD-protese', 'pernaE-protese', 'pernaD-robotica', 'pernaE-robotica'];
    for (const [w, h] of [[390, 844], [340, 640]]) {
      await tela(w, h);
      const lista = OPCOES.map((id) => [id, 180]);
      for (const ms of [60, 100, 300, 500]) lista.push(['pernaE-protese', ms]);
      await casos(`${w}×${h}, logo acima do rodapé: a folha continua aberta, e a peça não entra`, lista, async ([id, ms]) => {
        await abre();
        await comeca('bia');
        await dedo('#aba-corpo');
        await embaixo(id);
        await livre();
        const [x, y] = await onde('#' + id);
        await toques(x, y, ms);
        await espera(300);
        const r = [await folha(), await marcado(id.split('-')[0])];
        return (r[0] && r[1] === 'sem') || `folha ${r[0] ? 'aberta' : 'fechada'}, escolha ${r[1]}`;
      });
      await casos(`${w}×${h}, no alto da lista: a folha não pisca e some`, [['bracoD-robotico', 200], ['pernaD-protese', 200]], async ([id, ms]) => {
        await abre();
        await comeca('bia');
        await dedo('#aba-corpo');
        await emCima(id);
        await livre();
        const [x, y] = await onde('#' + id);
        await toques(x, y, ms);
        await espera(300);
        const r = [await folha(), await marcado(id.split('-')[0])];
        return (r[0] && r[1] === 'sem') || `y=${Math.round(y)}: folha ${r[0] ? 'aberta' : 'fechada'}, escolha ${r[1]}`;
      });
    }
    await tela(390, 844);
    await abre();
    await comeca('bia');
    await dedo('#aba-corpo');
    await embaixo('pernaE-protese');
    await dedo('#pernaE-protese');
    await livre();
    await toques(195, 120);
    ok(await folha(), 'tocar fora não fecha esta folha: só os botões (ou o Esc)');
    // um toque que começa antes de a folha abrir e termina em cima do botão
    const [bx, by] = await onde(OURO);
    await dedo(OUTRO);
    ok(!(await folha()) && (await marcado('pernaE')) === 'sem', 'Agora não fecha, e a peça não entra');
    await livre();
    await c.cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bx, y: by }] });
    await js(`document.getElementById('pernaE-protese').click()`);
    await espera(900);
    await c.cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await espera(300);
    ok((await marcado('pernaE')) === 'sem', 'um toque que começou antes de a folha abrir não aceita nada');
    if (await folha()) await dedo(OUTRO);
    // o segundo toque depois que a folha fecha cai em cima do rodapé
    await casos('toque duplo nos botões da folha não salva nem desfaz', [[OURO, 80, 'protese'], [OURO, 300, 'protese'], [OUTRO, 80, 'sem'], [OUTRO, 250, 'sem'], [OUTRO, 500, 'sem']], async ([sel, ms, fica]) => {
      await abre();
      await comeca('bia');
      await dedo('#aba-corpo');
      await dedo('#pernaE-protese');
      await livre();
      const [x, y] = await onde(sel, 0.7);
      await toques(x, y, ms);
      await espera(600);
      const r = [await telaDe(), await sets(), await marcado('pernaE')];
      return (r[0] === 'editor' && r[1] === 0 && r[2] === fica) || `tela ${r[0]}, ${r[1]} gravações, perna ${r[2]}`;
    });
  },

  'toque duplo em Salvar e nos botões de depois': async () => {
    await casos('com uma versão mais nova salva, a pergunta continua na tela e nada é gravado', [100, 200, 300, 500], async (ms) => {
      await abre({ docs: { [DOC]: { v: 2, novo: true } } });
      await comeca('leo');
      await livre('#salvar');
      const [x, y] = await onde('#salvar');
      await toques(x, y, ms);
      await espera(300);
      return ((await folha()) && (await sets()) === 0) || `folha ${await folha()}, ${await sets()} gravações`;
    });
    await casos('toque duplo em Salvar grava uma vez e para em "Como ele aparece"', [80, 200, 350, 600], async (ms) => {
      await abre();
      await comeca('leo');
      await livre('#salvar');
      const [x, y] = await onde('#salvar');
      await toques(x, y, ms);
      await fotos();
      await espera(400);
      return ((await telaDe()) === 'aparece' && (await sets()) === 1 && !(await folha())) || `tela ${await telaDe()}, ${await sets()} gravações, folha ${await folha()}`;
    });
    await casos('toque duplo em Mudar de novo não escolhe nem salva nada', [100, 200, 300, 500], async (ms) => {
      await abre({ docs: { [DOC]: BOM } });
      await fotos();
      for (const alvo of [500, 600, 700, 800]) {
        // com o botão em várias alturas da tela, pro segundo toque cair em lugares diferentes do editor
        await js(`(() => { const b = document.getElementById('mudar'); b.style.position = 'fixed'; b.style.left = '30px'; b.style.width = '330px'; b.style.zIndex = 9; b.style.top = '${alvo - 25}px'; return 1; })()`);
        await livre();
        await toques(195, alvo, ms);
        await vivo();
        await espera(300);
        const r = [await telaDe(), await sets(), await marcado('cabelo'), await js(`document.getElementById('desfazer').disabled || document.getElementById('desfazer').getAttribute('aria-disabled') === 'true'`)];
        if (r[0] !== 'editor' || r[1] || r[2] !== 'coque' || !r[3]) return `y=${alvo}: tela ${r[0]}, ${r[1]} gravações, cabelo ${r[2]}, ${r[3] ? 'nada mudou' : 'algo mudou'}`;
        await dedo('#volta');
        await fotos();
      }
      return true;
    });
  },
};

try {
  await tela(390, 844);
  for (const [nome, faz] of Object.entries(SECOES)) {
    if (!nome.includes(filtro)) continue;
    console.log(nome);
    const antes = c.erros.length;
    try {
      await faz();
    } catch (e) {
      ok(false, `${nome}: parou no meio`, e.message);
    }
    const novos = c.erros.slice(antes);
    ok(!novos.length, 'nenhum erro no console', novos.slice(0, 3).join(' | '));
  }
} finally {
  await c.fecha();
}
fim();
