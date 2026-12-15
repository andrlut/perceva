// d) O tênis liso no motor, com a bancada de b3d-orbita/teste (tudo desenhado no processador, pixel a pixel):
//  - o 'tenis' premiado e os outros calçados saem idênticos ao motor guardado, nas 8 cores e com destaque violeta;
//  - o liso funciona nas 8 cores, com perna comum e com a prótese de haste, e não usa a cor de destaque;
//  - trocar de e para o liso dá a mesma imagem de montar do zero (ida e volta, 1º e 3º quadro);
//  - as nove pessoas pela conversão do editor saem iguais às do livre.ts (com os mesmos tons e o tênis liso), e
//    nenhum rosto muda além do combinado com os tons do editor;
//  - e a prova de que o teste acusa: um motor sabotado de propósito TEM que dar diferença.
// A comparação geral (todas as peças e as trocas) é a da bancada: pixels.mjs e trocas.mjs.
// Uso (de tools/video): ANTES=<.../troca-antes/b3d-orbita> node src/b3d-editor/teste/motor.mjs
import { build } from 'esbuild';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEM_PLACA, abreChrome } from '../../b3d-orbita/teste/chrome.mjs';
import { pacote } from '../../b3d-orbita/teste/pacote.mjs';
import { placar } from './comum.mjs';

const ANTES = process.env.ANTES;
if (!ANTES) throw new Error('faltou ANTES=<pasta do motor guardado>');
const AQUI = join(dirname(fileURLToPath(import.meta.url)), '..');
const { ok, fim } = placar();

// as configurações saem da conversão do editor, em texto, iguais pros dois motores
const r = await build({ stdin: { contents: `export * from './catalogo'; export { paraCfg, HEX_COR } from './converte'; export { cfgLivre } from './base';`, resolveDir: AQUI, loader: 'ts' }, bundle: true, format: 'esm', target: 'es2022', write: false, logLevel: 'error' });
const T = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64'));
// (a lâmina não existe no editor, mas o motor continua tendo: aqui ela é pedida direto)
const caso = ({ comLamina, ...corpo } = {}, look = {}) => {
  const b = T.partida('leo');
  const cfg = T.paraCfg({ ...b, corpo: { ...b.corpo, ...corpo } });
  return { nome: '', base: 'leo', cfg: { ...cfg, corpo: { ...cfg.corpo, ...look, pecas: { ...cfg.corpo.pecas, ...(comLamina ? { protese: 'lamina' } : {}) } } }, vista: { modo: 'corpo', yaw: 0.6, pitch: 0.3 } };
};
const VIOLETA = '#7B5CFF';
const PERNAS = { comum: {}, haste: { baixo: 'calca', pernaE: 'protese', pernaD: 'protese' }, lamina: { baixo: 'bermuda', pernaE: 'protese', comLamina: true }, robotica: { pernaE: 'robotica' } };

// o motor sabotado: o cabedal do 'tenis' 2 milésimos mais comprido, e mais nada
const tmp = mkdtempSync(join(tmpdir(), 'sabotado-'));
const SABOTADO = join(tmp, 'troca-antes', 'b3d-orbita');
cpSync(ANTES, SABOTADO, { recursive: true });
const alvo = join(SABOTADO, 'motor', 'corpos', 'pecas.ts');
const fonte = readFileSync(alvo, 'utf8');
const linha = 'const r: [number, number, number] = [0.06, 0.05, 0.108];';
if (fonte.split(linha).length !== 2) throw new Error('a linha da sabotagem mudou');
writeFileSync(alvo, fonte.replace(linha, linha.replace('0.108', '0.110')));

const [velho, novo, torto] = [await pacote('ANTES', { antes: ANTES }), await pacote('AGORA'), await pacote('TORTO', { antes: SABOTADO })];
const usaGuardado = (p) => p.usados.filter((u) => /troca-antes/.test(u)).length;
ok(usaGuardado(velho) > 10 && usaGuardado(torto) > 10 && !usaGuardado(novo), 'os três pacotes estão separados', `${usaGuardado(velho)}, ${usaGuardado(novo)}, ${usaGuardado(torto)} arquivos guardados`);
const html = join(tmp, 'editor-motor.html');
writeFileSync(html, `<!doctype html><meta charset=utf8><meta name=viewport content="width=device-width"><body>${[velho, novo, torto].map((x) => `<script>${x.js.replace(/<\/script/gi, '<\\/script')}</script>`).join('')}</body>`);
const c = await abreChrome(9364, SEM_PLACA);
try {
  await c.cdp('Page.navigate', { url: pathToFileURL(html).href });
  await new Promise((f) => setTimeout(f, 3500));
  /** compara o caso A num motor com o caso B noutro */
  const compara = async (ma, a, mb, b) => JSON.parse(await c.js(`JSON.stringify(AGORA.compara(${ma}.roda(${JSON.stringify(a)}), ${mb}.roda(${JSON.stringify(b)})))`));
  const CORES = T.CORES.map((x) => x.id);

  console.log('os calçados de sempre continuam idênticos');
  for (const pes of ['tenis', 'sapato', 'bota', 'chinelo', 'meia']) {
    let n = 0,
      pior = 0;
    for (const cor of pes === 'tenis' ? [...Object.values(T.HEX_COR), VIOLETA] : [T.HEX_COR.verde, T.HEX_COR.branco])
      for (const perna of Object.values(PERNAS))
        for (const destaque of pes === 'tenis' ? [VIOLETA, '#2EC4B6'] : [VIOLETA]) {
          const x = caso(perna, { pes, corPes: cor, corChapeu: destaque });
          pior = Math.max(pior, (await compara('ANTES', x, 'AGORA', x)).max);
          n++;
        }
    ok(pior === 0, `${pes}: ${n} montagens, diferença zero`, pior);
  }

  console.log('o teste acusa quando existe diferença');
  const premiado = caso({}, { pes: 'tenis', corPes: VIOLETA });
  const s = await compara('TORTO', premiado, 'AGORA', premiado);
  ok(s.max > 0 && s.n > 20, "o 'tenis' 2 milésimos maior foi acusado", `${s.n} pixels diferentes, até ${s.max} níveis`);
  const outro = caso({ pes: 'sapato' });
  ok((await compara('TORTO', outro, 'AGORA', outro)).max === 0, 'e o sapato, que a sabotagem não tocou, continua igual');

  console.log('o tênis liso');
  for (const [nomePerna, perna] of Object.entries(PERNAS)) {
    let menor = Infinity,
      ruido = 0;
    const base = CORES.map((cor) => caso({ ...perna, corPes: cor }));
    for (let i = 0; i < base.length; i++) {
      ruido = Math.max(ruido, (await compara('AGORA', base[i], 'AGORA', base[i])).max);
      for (let j = i + 1; j < base.length; j++) menor = Math.min(menor, (await compara('AGORA', base[i], 'AGORA', base[j])).n16);
    }
    ok(ruido === 0 && menor > 40, `perna ${nomePerna}: as 8 cores saem, e cada uma é diferente das outras`, `no mínimo ${menor} pixels mudam`);
  }
  const semDestaque = await compara('AGORA', caso({}, { corChapeu: VIOLETA }), 'AGORA', caso({}, { corChapeu: '#FFC83D' }));
  ok(semDestaque.max === 0, 'a cor de destaque da pessoa não muda nada nele', semDestaque.max);
  for (const cor of ['branco', 'coral']) {
    const d = await compara('AGORA', caso({ corPes: cor }), 'AGORA', caso({ corPes: cor }, { pes: 'tenis' }));
    ok(d.n16 > 60, `${cor}: não é o desenho do tênis premiado`, d.n16 + ' pixels diferentes');
  }
  // antes desta mudança o id não existia: o motor guardado desenhava a meia (a regra do "o que vier")
  const antigo = await compara('ANTES', caso({}), 'ANTES', caso({}, { pes: 'meia' }));
  ok(antigo.max === 0, "no motor guardado, 'tenis-liso' ainda caía na meia (o id é mesmo novo)");

  console.log('as nove pela conversão do editor = as do livre.ts');
  {
    const difs = [];
    for (const { id } of T.PESSOAS) {
      const meu = T.paraCfg(T.partida(id));
      const { corCabelo, olhos } = meu.cabeca.look;
      const livre = T.cfgLivre(id, { look: { corCabelo, olhos, corChapeu: meu.corpo.corChapeu, pes: meu.corpo.pes } });
      for (const vista of [{ modo: 'corpo', yaw: 0.35 }, { modo: 'corpo', yaw: 2.6 }]) for (const acao of [undefined, 'pular']) {
        const x = { base: id, vista, acao };
        const d = await compara('AGORA', { ...x, cfg: meu }, 'AGORA', { ...x, cfg: livre });
        difs.push([d.max, d.n, `${id} ${acao ?? 'parado'} ${vista.yaw}`]);
      }
    }
    difs.sort((a, b) => b[0] - a[0]);
    ok(difs[0][0] === 0, `${difs.length} montagens (frente e costas, parado e no pulo), diferença zero`, difs[0][0] ? `a maior: ${difs[0].join(', ')}` : 0);
  }

  {
    // sem acertar os tons: quanto cada ROSTO muda por causa dos tons que viraram um nome só
    const difs = [];
    for (const { id } of T.PESSOAS) {
      const meu = T.paraCfg(T.partida(id));
      const livre = { ...T.cfgLivre(id, { look: { corChapeu: meu.corpo.corChapeu, pes: meu.corpo.pes } }), enfeite: 'nada' };
      for (const yaw of [0.35, 2.6]) {
        const x = { base: id, vista: { modo: 'rosto', yaw } };
        const d = await compara('AGORA', { ...x, cfg: meu }, 'AGORA', { ...x, cfg: livre });
        difs.push([d.max, d.n16, `${id} ${yaw}`]);
      }
    }
    difs.sort((a, b) => b[0] - a[0]);
    ok(difs[0][1] === 0 && difs[0][0] <= 16, 'com os tons do editor, nenhum rosto muda mais de 16 níveis em nenhum ponto', `o que mais muda: ${difs[0][2]}, ${difs[0][0]} níveis`);
    const exatos = difs.filter((d) => /^antonio /.test(d[2]));
    ok(exatos.length === 2 && exatos.every((d) => d[0] === 0), 'o rosto do Seu Antônio (cabelo, bigode e olhos) é idêntico ao do elenco', exatos.map((d) => d[0]).join(', '));
    // a prova: com o tom do meio, que já foi usado, as mechas dele mudavam
    const meu = T.paraCfg(T.partida('antonio')), velho = structuredClone(meu);
    velho.cabeca.look.corCabelo = '#DADAE3';
    const x = { base: 'antonio', vista: { modo: 'rosto', yaw: 0.35 } };
    const d = await compara('AGORA', { ...x, cfg: velho }, 'AGORA', { ...x, cfg: meu });
    ok(d.n16 > 200, 'e o teste acusa o tom do meio (#DADAE3), que apagava as mechas dele', `${d.n16} pontos mudam mais de 16 níveis, até ${d.max}`);
  }

  console.log('a prótese de haste com cada peça de baixo');
  for (const baixo of ['jeans', 'calca', 'legging', 'bermuda', 'saia']) {
    const haste = caso({ baixo, pernaE: 'protese' }),
      lamina = caso({ baixo, pernaE: 'protese', comLamina: true });
    const d = await compara('AGORA', haste, 'AGORA', lamina);
    const pe = await compara('AGORA', haste, 'AGORA', caso({ baixo, pernaE: 'protese', corPes: 'coral' }));
    ok(haste.cfg.corpo.pecas.protese === 'haste' && d.n16 > 100 && pe.n16 > 60, `${baixo}: é a de haste, com o calçado`, `${d.n16} pontos diferentes da lâmina`);
  }

  console.log('trocar de calçado = montar do zero');
  const LOOKS = ['tenis-liso', 'sapato', 'bota', 'chinelo', 'tenis', 'meia'];
  for (const [nomePerna, perna] of Object.entries(PERNAS)) {
    let n = 0,
      pior = 0,
      iguais = 0;
    for (const de of LOOKS)
      for (const para of LOOKS) {
        if (de === para || (de !== 'tenis-liso' && para !== 'tenis-liso' && nomePerna !== 'comum')) continue;
        const A = caso(perna, { pes: de, corPes: '#2EC4B6' }),
          B = caso(perna, { pes: para, corPes: '#FF6B7A' });
        const m = JSON.parse(
          await c.js(`(() => { const A = ${JSON.stringify(A)}, B = ${JSON.stringify(B)}, q = AGORA.compara; const x = AGORA.rodaTroca(A, B); const b1 = AGORA.roda({ ...B }), b3 = AGORA.roda({ ...B, mais: 3 }), a1 = AGORA.roda({ ...A }), a3 = AGORA.roda({ ...A, mais: 3 }); return JSON.stringify([q(b1, x.ida.p1).max, q(b3, x.ida.p3).max, q(a1, x.volta.p1).max, q(a3, x.volta.p3).max, q(a1, b1).n16, x.ida.refez.corpo && !x.ida.refez.cabeca ? 0 : 1]); })()`),
        );
        pior = Math.max(pior, ...m.slice(0, 4), m[5]);
        if (m[4] < 10) iguais++;
        n += 4;
      }
    ok(pior === 0 && !iguais, `perna ${nomePerna}: ${n} comparações, diferença zero (e só o corpo é refeito)`, pior);
  }
  ok(!c.erros.length, 'nenhum erro na página', c.erros.slice(0, 2).join(' | '));
} finally {
  await c.fecha();
  rmSync(tmp, { recursive: true, force: true });
}
fim();
