// As fotos de conferência do editor, pra olhar com calma. Uso (de tools/video): node src/b3d-editor/teste/fotos.mjs <pasta> [filtro]
import { abreTeste } from './comum.mjs';

const [pasta, filtro = ''] = process.argv.slice(2);
const c = await abreTeste(9361, pasta, { comDedo: true });
const { js, ate, tela, abre, toca, quadros, vivo, comeca, foto } = c;
const cel = () => tela(390, 844, { escala: 2 });
const aba = async (a) => {
  await toca('#aba-' + a);
  await quadros(8);
};
const rola = (id) => js(`(() => { const g = document.getElementById('grupo-${id}'), o = document.getElementById('opcoes'); o.scrollTop += g.getBoundingClientRect().top - o.getBoundingClientRect().top - 14; return 1; })()`);
const poe = async (...ids) => {
  for (const id of ids) {
    await toca('#' + id);
    await quadros(6);
  }
};
const aceita = async () => {
  await ate(`document.getElementById('folha').open`);
  await toca('#f-ouro');
  await quadros(8);
};
const salva = async () => {
  await toca('#salvar');
  await ate(`!document.getElementById('aparece').hidden`);
  await ate(`document.querySelector('[data-foto="pulo"]').complete && !document.querySelector('[data-foto="pulo"]').hidden`, 30000);
  await quadros(8);
};

const CENAS = {
  '01-comeco': async () => {
    await cel();
    await abre();
    await ate(`!document.getElementById('gente').hidden`);
    await foto('01-comeco');
    await toca('#pessoa-marina');
    await foto('01-comeco-escolhida');
  },
  '02-rosto': async () => {
    await cel();
    await abre();
    await comeca('bia');
    await foto('02-rosto');
    await rola('olhos');
    await foto('02-rosto-fim');
  },
  '03-roupa': async () => {
    await cel();
    await abre();
    await comeca('bia');
    await aba('roupa');
    await foto('03-roupa');
    await rola('pes');
    await foto('03-roupa-fim');
  },
  '04-corpo': async () => {
    await cel();
    await abre();
    await comeca('bia');
    await aba('corpo');
    await foto('04-corpo');
    await rola('bracoE');
    await foto('04-corpo-fim');
  },
  '05-folha': async () => {
    await cel();
    await abre();
    await comeca('caio');
    await aba('corpo');
    await rola('pernaD');
    await toca('#pernaD-protese');
    await ate(`document.getElementById('folha').open`);
    await quadros();
    await foto('05-folha-inclusao');
  },
  '06-vestido': async () => {
    await cel();
    await abre();
    await comeca('marina');
    await aba('roupa');
    await poe('cima-vestido', 'corCima-azul');
    await foto('06-vestido');
    await rola('baixo');
    await foto('06-vestido-sem-peca-de-baixo');
  },
  '07-protese': async () => {
    await cel();
    await abre();
    await comeca('caio');
    await aba('corpo');
    await toca('#pernaE-protese');
    await aceita();
    await rola('pernaD');
    await foto('07-protese-com-calca');
    await aba('roupa');
    await poe('baixo-bermuda');
    await rola('baixo');
    await foto('07-protese-com-bermuda');
    await poe('corCima-coral', 'baixo-legging');
    await foto('07-protese-com-legging-e-camisa-coral');
    await poe('baixo-saia', 'pes-bota');
    await foto('07-protese-com-saia-e-bota');
    await aba('corpo');
    await poe('pernaD-robotica', 'pernaE-robotica');
    await aba('roupa');
    await rola('pes');
    await foto('07-pernas-roboticas-sem-calcado');
    await aba('corpo');
    await poe('pernaE-sem');
    await aba('roupa');
    await poe('baixo-calca');
    await rola('baixo');
    await foto('07-uma-perna-robotica-avisos');
  },
  '08-robotico': async () => {
    await cel();
    await abre();
    await comeca('celia');
    await aba('corpo');
    await toca('#bracoD-robotico');
    await aceita();
    await rola('bracoD');
    await foto('08-braco-robotico-manga-longa');
    await aba('roupa');
    await poe('cima-camiseta', 'corCima-branco');
    await rola('cima');
    await foto('08-braco-robotico-camiseta');
  },
  '09-tenis': async () => {
    await cel();
    await abre();
    await comeca('leo');
    await aba('roupa');
    await rola('pes');
    for (const cor of ['branco', 'cinza', 'grafite', 'marinho', 'azul', 'verde', 'coral', 'amarelo']) {
      await poe('corPes-' + cor);
      await foto('09-tenis-' + cor);
    }
  },
  '10-aparece': async () => {
    await cel();
    await abre();
    await comeca('lucia');
    await poe('oculos-quadrado', 'brinco-ponto', 'cabelo-coque');
    await salva();
    await foto('10-aparece');
    await js(`document.querySelector('details').open = true`);
    await foto('10-aparece-inteira', { inteira: true });
    await js(`document.querySelector('.cartao').scrollIntoView({ block: 'center' })`);
    await toca('#resp-mudar');
    await js(`(() => { const t = document.getElementById('p-texto'); t.value = 'A cor do cabelo podia ter mais tons.'; t.dispatchEvent(new Event('input')); return 1; })()`);
    await foto('11-parecer');
    await toca('#p-enviar');
    await ate(`document.getElementById('p-estado').dataset.tom === 'certo'`);
    await foto('11-parecer-enviado');
  },
  '10b-black': async () => {
    // o Black power no corpo mais alto: no palco, no perfil e no pulo
    await cel();
    await abre();
    await comeca('bia');
    await poe('cabelo-black');
    await foto('10b-black-rosto');
    await aba('corpo');
    await foto('10b-black-corpo');
    await salva();
    await foto('10b-black-aparece', { inteira: true });
  },
  '12-sem-banco': async () => {
    await cel();
    await abre({ modo: 'sem' });
    await ate(`!document.getElementById('r-inicio').hidden`);
    await quadros();
    await foto('12-sem-banco-comeco');
    await comeca('rafa');
    await foto('12-sem-banco-editor');
    await salva();
    await foto('12-sem-banco-aparece', { inteira: true });
  },
  '13-sem-3d': async () => {
    await cel();
    await abre({ docs: {} }, `(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...r) { return t === 'webgl2' ? null : g.call(this, t, ...r); }; })();`);
    await ate(`!document.getElementById('gente').hidden`);
    await toca('#pessoa-theo');
    await toca('#continuar');
    await ate(`!document.getElementById('de-novo-3d').hidden`);
    await c.livre('#salvar');
    await foto('13-3d-nao-abriu');
    await toca('#salvar');
    await ate(`!document.getElementById('r-foto').hidden`);
    await foto('13-3d-nao-abriu-aparece', { inteira: true });
  },
  '14-recados': async () => {
    await cel();
    await abre();
    await comeca('bia');
    await poe('cabelo-black');
    await js(`__chega('boneco/meu', { v: 1, cabeca: { pele: 'tom-2', cabelo: 'longo', corCabelo: 'ruivo', olhos: 'verde', barba: 'nada', oculos: 'nada', brinco: 'nada' }, corpo: { de: 'marina', pele: 'tom-2', cima: 'jaqueta', corCima: 'verde', baixo: 'jeans', corBaixo: 'cinza', pes: 'bota', corPes: 'branco', bracoD: 'sem', bracoE: 'sem', pernaD: 'sem', pernaE: 'sem' } })`);
    await quadros();
    await foto('14-outra-versao');
    await toca('#salvar');
    await ate(`document.getElementById('folha').open`);
    await foto('14-trocar-o-salvo');
    await js(`(__m.falha = true)`);
    await toca('#f-outro');
    await ate(`document.getElementById('r-editor').dataset.tom === 'erro'`);
    await foto('14-erro-ao-salvar');
    await toca('#volta');
    await ate(`document.getElementById('folha').open`);
    await foto('14-sair-sem-salvar');
    await toca('#f-ouro');
    await abre({});
    await ate(`!document.getElementById('aparece').hidden && !document.querySelector('[data-foto="pulo"]').hidden`, 30000);
    await foto('14-rascunho');
    await js(`__chega('boneco/meu', { v: 1, cabeca: { pele: 'tom-2', cabelo: 'moicano', corCabelo: 'ruivo', olhos: 'verde', barba: 'nada', oculos: 'sol', brinco: 'nada' }, corpo: { de: 'marina', pele: 'tom-2', cima: 'regata', corCima: 'verde', baixo: 'jeans', corBaixo: 'cinza', pes: 'bota', corPes: 'branco', bracoD: 'sem', bracoE: 'sem', pernaD: 'sem', pernaE: 'sem' } })`);
    await quadros(60);
    await foto('14-falta-uma-parte');
  },
  '14b-amarelo': async () => {
    await cel();
    await abre();
    await comeca('marina');
    await aba('roupa');
    await poe('baixo-calca', 'corBaixo-amarelo');
    await rola('baixo');
    await foto('14b-amarelo-avisa');
  },
  '14c-brancos': async () => {
    await tela(430, 932, { escala: 2 });
    await abre();
    await comeca('marina');
    await aba('roupa');
    await poe('corCima-branco');
    for (const x of ['blusa', 'vestido', 'moletom']) {
      await poe('cima-' + x);
      await foto('14c-branco-' + x);
    }
  },
  '15-estreito': async () => {
    await tela(340, 640, { escala: 2 });
    await abre();
    await ate(`!document.getElementById('gente').hidden`);
    await toca('#pessoa-bia');
    await foto('15-340x640-comeco');
    await comeca('bia');
    await foto('15-340x640-rosto');
    await aba('roupa');
    await foto('15-340x640-roupa');
    await aba('corpo');
    await toca('#bracoE-robotico');
    await ate(`document.getElementById('folha').open`);
    await quadros();
    await foto('15-340x640-folha');
    await toca('#f-ouro');
    await quadros(8);
    await salva();
    await foto('15-340x640-aparece');
    await toca('#mudar');
    await aba('corpo');
    await rola('bracoD');
    await foto('15-340x640-corpo');
  },
  '16-pc': async () => {
    await tela(1280, 900, { mobile: false, escala: 1 });
    await abre();
    await ate(`!document.getElementById('gente').hidden`);
    await foto('16-pc-comeco');
    await comeca('lucia');
    await foto('16-pc-editor');
    await salva();
    await foto('16-pc-aparece');
  },
  '17-misturas': async () => {
    // só o palco grande, pra olhar cabelo com brinco e óculos, o calvo e as misturas de peças
    await tela(430, 932, { escala: 2 });
    await abre();
    await comeca('marina');
    for (const [nome, ids] of [
      ['longo', ['cabelo-longo', 'oculos-redondo', 'brinco-argola']],
      ['black', ['cabelo-black']],
      ['chanel', ['cabelo-chanel', 'oculos-quadrado']],
      ['cacheado', ['cabelo-cacheado', 'brinco-ponto']],
      ['coque', ['cabelo-coque', 'brinco-argola', 'corCabelo-loiro']],
      ['calvo', ['cabelo-calvo', 'barba-cheia', 'corCabelo-grisalho']],
      ['calvo-branco', ['corCabelo-branco', 'barba-bigode', 'pele-tom-6']],
      ['raspado', ['cabelo-raspado', 'barba-rala', 'pele-tom-4']],
      ['prateado', ['corCabelo-prateado']],
      ['branco', ['corCabelo-branco']],
      ['rabo', ['cabelo-rabo', 'corCabelo-ruivo', 'barba-nada', 'oculos-redondo']],
      ['trancas', ['cabelo-trancas', 'corCabelo-castanho-claro']],
    ]) {
      await poe(...ids);
      await foto('17-mistura-' + nome);
    }
  },
};

try {
  for (const [nome, faz] of Object.entries(CENAS)) {
    if (!nome.includes(filtro)) continue;
    await faz();
    console.log('foto', nome);
  }
  await vivo().catch(() => {});
  console.log('erros no console:', c.erros.length, c.erros.slice(0, 5));
  console.log('avisos:', c.avisos.length, [...new Set(c.avisos)].slice(0, 5));
} finally {
  await c.fecha();
}
