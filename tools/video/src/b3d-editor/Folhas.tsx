// As imagens prontas do editor (fundo transparente), no jeito de b3d-app/Fotos.tsx.
//  - Minis: uma célula por opção, na ordem de celulas.ts (as grátis e, desde 14/12, as Premium). É SEMPRE o mesmo
//    manequim, de pele lilás e roupa neutra, na mesma escala dentro de cada grupo (o volume do cabelo não muda o
//    enquadramento; só o rabo de cavalo e a mochila são vistos por trás). Tocar num cabelo não pode parecer trocar
//    de pessoa.
//  - Novas: só as células da v2, pra olhar (não vai pra página).
//  - Pessoas: as nove de partida, de corpo inteiro, com a roupa grátis (a MESMA configuração do editor).
//  - Cabelos e Tenis: só pra olhar (não vão pra página).
// Render (de tools/video): node src/b3d-editor/imagens.mjs
import React, { useLayoutEffect, useRef } from 'react';
import { Composition, continueRender, delayRender, registerRoot } from 'remotion';
import * as THREE from 'three';
import { sombra } from '../b3d-demo/enquadra';
import { COURO, JEANS, VIOLETA, cfgLivre } from './base';
import * as M from '../b3d-orbita/motor';
import { montaOrbita, type BonecoOrbita, type OrbitaCfg } from '../b3d-orbita/orbita';
import { CORES, PESSOAS, partida, type Boneco } from './catalogo';
import { CELULAS, COLUNAS, LINHAS } from './celulas';
import { BOTA, COR_CHAPEU, COR_PECA, HEX_COR, paraCfg } from './converte';

/** a câmera: mira um ponto do eixo do boneco e enxerga `alto` de altura */
type Vista = { y: number; alto: number; yaw: number; pitch?: number; x?: number };
type Foto = { cfg: OrbitaCfg; v: Vista; soCorpo?: boolean; chao?: boolean; acao?: string };

function desenha(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, f: Foto, w: number, h: number) {
  const b = montaOrbita(f.cfg);
  if (f.soCorpo) for (const o of b.cena.children) if (!(o as THREE.Light).isLight && o !== b.root) o.visible = false;
  if (f.chao) b.cena.add(sombra());
  b.anima('parado', 0);
  b.anima(f.acao ?? 'parado', 0.6);
  const p = f.v.pitch ?? 0.08;
  const dist = f.v.alto / 2 / Math.tan((12 * Math.PI) / 180);
  cam.fov = 24;
  cam.aspect = w / h;
  cam.near = 0.05;
  cam.far = 80;
  // `x` desloca a mira de lado, no plano da câmera
  const dx = (f.v.x ?? 0) * Math.cos(f.v.yaw),
    dz = -(f.v.x ?? 0) * Math.sin(f.v.yaw);
  cam.position.set(Math.sin(f.v.yaw) * Math.cos(p) * dist + dx, f.v.y + Math.sin(p) * dist, Math.cos(f.v.yaw) * Math.cos(p) * dist + dz);
  cam.lookAt(dx, f.v.y, dz);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  b.prepara(h * 2);
  r.render(b.cena, cam);
  (b as BonecoOrbita).dispose();
}

/** uma folha: desenha cada foto numa célula de um canvas 2D */
const Folha =
  (fotos: () => Foto[], cw: number, ch: number, cols: number): React.FC =>
  () => {
    const ref = useRef<HTMLCanvasElement>(null);
    useLayoutEffect(() => {
      const espera = delayRender('folhas', { timeoutInMilliseconds: 170000 });
      const g = ref.current!.getContext('2d')!;
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.setPixelRatio(1);
      r.setClearColor(0, 0);
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.setSize(cw * 2, ch * 2, false);
      const cam = new THREE.PerspectiveCamera();
      fotos().forEach((f, i) => {
        r.clear();
        desenha(r, cam, f, cw, ch);
        g.drawImage(r.domElement, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch);
      });
      r.dispose();
      continueRender(espera);
    }, []);
    return <canvas ref={ref} width={cw * cols} height={ch * Math.ceil(fotos().length / cols)} />;
  };

// ---------------------------------------------------------------- o manequim

// Só a PELE é lilás, e bem clara, pra peça se separar do braço e da perna. A roupa do manequim é um cinza neutro,
// e só a peça da vez tem cor: o verde, uma das 8 (violeta é a cor do prêmio, e nele a manga sumia no braço).
const LILAS = '#E2D8FA';
const NEUTRO = '#CFCFD6';
const PECA = HEX_COR.verde;
const CLARO = HEX_COR.branco;
const MANEQUIM: Partial<M.Look> = { pele: LILAS, olhos: '#4B3F85', cabelo: 'raspado', corCabelo: '#5A4C9C', barba: 'nada', oculos: 'nada', brinco: 'nada', cima: 'camiseta', corCima: NEUTRO, corCima2: NEUTRO, baixo: 'calca', corBaixo: NEUTRO, pes: 'tenis-liso', corPes: CLARO, corChapeu: COR_PECA };
const manequim = (look: Partial<M.Look> = {}, pecas: Record<string, string> = {}, de = 'marina'): OrbitaCfg => ({ ...cfgLivre(de, { look: { ...MANEQUIM, ...look }, pecas }), enfeite: 'nada' });

const CABECA: Vista = { y: 1.95, alto: 1.56, yaw: 0.62, pitch: 0.06 };
const ROSTO: Vista = { y: 1.86, alto: 0.96, yaw: 0.22, pitch: 0.02 };
/** dos olhos ao queixo: o bigode e a barba rala ocupam o quadro */
const BOCA: Vista = { y: 1.85, alto: 0.46, yaw: 0.12, pitch: 0.02 };
const ORELHA: Vista = { y: 1.77, alto: 0.58, yaw: 0.95, pitch: 0.02, x: 0.17 };
const TRONCO: Vista = { y: 1.19, alto: 1.02, yaw: 0.35 };
const PERNAS: Vista = { y: 0.57, alto: 1.24, yaw: 0.35 };
const PES: Vista = { y: 0.1, alto: 0.52, yaw: 0.6, pitch: 0.38 };
const INTEIRO: Vista = { y: 0.81, alto: 1.8, yaw: 0.3 };
const BRACO: Vista = { y: 1.11, alto: 0.86, yaw: 0.2, x: -0.36 };
const PERNA: Vista = { y: 0.45, alto: 0.98, yaw: 0.2, x: -0.08 };
/** o que vai na cabeça: um pouco mais alto que o cabelo, de cima, pra aba e o topo aparecerem */
const CHAPEU: Vista = { y: 2.06, alto: 1.36, yaw: 0.5, pitch: 0.16 };
const PESCOCO: Vista = { y: 1.53, alto: 0.52, yaw: 0.25, pitch: 0.2 };
const PULSO: Vista = { y: 0.97, alto: 0.46, yaw: 1.25, pitch: 0.3, x: 0.1 };
const COSTAS: Vista = { y: 1.08, alto: 1.3, yaw: 2.4, pitch: 0.08 };
const CINTURA: Vista = { y: 0.9, alto: 0.8, yaw: 0.9, pitch: 0.2 };
const MAO: Vista = { y: 0.92, alto: 0.76, yaw: 0.4, pitch: 0.1, x: -0.44 };
/** as nove de partida: de corpo inteiro, com folga pro cabelo mais alto delas */
const GENTE: Vista = { y: 1.26, alto: 2.7, yaw: 0.3 };

function mini(chave: string): Foto {
  const [grupo, id] = chave.split(':');
  switch (grupo) {
    case 'cabelo':
      // a mesma escala e o mesmo manequim; só o rabo de cavalo é visto por trás, porque de frente ele não aparece
      return { cfg: manequim({ cabelo: id }), v: id === 'rabo' ? { ...CABECA, yaw: 2.3 } : CABECA };
    case 'barba':
      // com o pelo mais escuro que o do cabelo: no tom dele, o bigode e a barba rala quase somem no tamanho da tela
      return { cfg: manequim({ barba: id as M.Look['barba'], corCabelo: '#2F2558' }), v: BOCA };
    case 'oculos':
      return { cfg: manequim({ oculos: id }), v: ROSTO };
    case 'brinco':
      return { cfg: manequim({ brinco: id }), v: ORELHA };
    case 'cima': {
      // a camisa sob o blazer e a listra do pijama, brancas (como em converte.ts)
      const claro = id === 'vestido' || id === 'blazer' || id === 'pijama';
      const baixo = id === 'vestido' ? { baixo: 'saia' } : id === 'pijama' ? { baixo: 'pijama', corBaixo: PECA } : {};
      return { cfg: manequim({ cima: id, corCima: PECA, corCima2: claro ? CLARO : PECA, ...baixo }), v: TRONCO, soCorpo: true };
    }
    case 'baixo':
      return { cfg: manequim({ baixo: id, corBaixo: id === 'jeans' ? JEANS : PECA }), v: PERNAS, soCorpo: true };
    case 'pes':
      return { cfg: manequim({ pes: id, baixo: 'bermuda', corPes: id === 'bota' ? BOTA : id === 'sapato' ? COURO : id === 'tenis' ? VIOLETA : id === 'chinelo' || id === 'meia' ? PECA : CLARO }), v: PES, soCorpo: true };
    case 'chapeu':
      return { cfg: manequim({ cabeca: id, corChapeu: COR_CHAPEU[id as keyof typeof COR_CHAPEU] }), v: CHAPEU };
    case 'colar':
      return { cfg: manequim({ colar: id }), v: PESCOCO, soCorpo: true };
    case 'pulso':
      return { cfg: manequim({ pulso: id }), v: PULSO, soCorpo: true };
    case 'costas':
      return { cfg: manequim({ costas: id }), v: id === 'bolsa' ? { ...COSTAS, yaw: 0.7 } : COSTAS, soCorpo: true };
    case 'quadril':
      return { cfg: manequim({ quadril: id }), v: id === 'chaveiro' ? { ...CINTURA, y: 0.86, alto: 0.6, yaw: -1.1 } : CINTURA, soCorpo: true };
    case 'mao':
      return { cfg: manequim({ maoD: id as M.Prop }), v: MAO, soCorpo: true };
    case 'de':
      return { cfg: manequim({ corCima: PECA, corCima2: PECA }, {}, id), v: INTEIRO, soCorpo: true };
    case 'braco':
      return { cfg: manequim({}, { bracoD: id === 'sem' ? 'padrao' : id }), v: BRACO, soCorpo: true };
    case 'perna':
      return { cfg: manequim({ baixo: 'bermuda' }, { pernaD: id === 'sem' ? 'padrao' : id, protese: 'haste' }), v: PERNA, soCorpo: true };
  }
  throw new Error('miniatura desconhecida: ' + chave);
}

// ---------------------------------------------------------------- pra olhar

const pe = (b: Boneco, muda: Partial<Boneco['corpo']>): Boneco => ({ ...b, corpo: { ...b.corpo, ...muda } });
/** as 8 cores do tênis em quatro situações: de lado, de trás, com a prótese de haste e de frente */
const TENIS = (): Foto[] => {
  const base = partida('leo');
  const v = (yaw: number): Vista => ({ ...PES, yaw, alto: 0.6, y: 0.13 });
  return [
    ...CORES.map((c): Foto => ({ cfg: paraCfg(pe(base, { corPes: c.id })), v: v(0.6), soCorpo: true, chao: true })),
    ...CORES.map((c): Foto => ({ cfg: paraCfg(pe(base, { corPes: c.id })), v: v(2.5), soCorpo: true, chao: true })),
    ...CORES.map((c): Foto => ({ cfg: paraCfg(pe(base, { corPes: c.id, baixo: 'calca', pernaE: 'protese' })), v: v(0.6), soCorpo: true, chao: true })),
    ...CORES.map((c): Foto => ({ cfg: paraCfg(pe(base, { corPes: c.id, baixo: 'jeans' })), v: v(1.4), soCorpo: true, chao: true })),
    // a referência: o tênis premiado, que o liso não pode lembrar
    ...CORES.map((c): Foto => ({ cfg: cfgLivre('leo', { look: { pes: 'tenis', corPes: HEX_COR[c.id] } }), v: v(0.6), soCorpo: true, chao: true })),
  ];
};

/** os tons do cabelo em três penteados e duas peles (cada coluna é um tom) */
const TONS = ['#231A1C', '#3B2416', '#5A3420', '#6B3F26', '#7E4C2A', '#8F5E38', '#A8764A', '#C4692E', '#E2B457', '#9A9AA8', '#DADAE3'];
const CABELOS_TESTE = (): Foto[] =>
  (['longo', 'curto', 'raspado'] as const).flatMap((cabelo, l) =>
    TONS.map((tom): Foto => {
      const b = partida(l === 1 ? 'leo' : 'marina');
      const cfg = paraCfg({ ...b, cabeca: { ...b.cabeca, cabelo, barba: l === 1 ? 'cheia' : 'nada' } });
      if (cfg.cabeca.tipo === 'look') cfg.cabeca.look.corCabelo = tom;
      return { cfg, v: { y: 1.9, alto: 1.2, yaw: 0.35 } };
    }),
  );

const COMPS: { id: string; K: React.FC; W: number; H: number }[] = [
  { id: 'Minis', K: Folha(() => CELULAS.map(mini), 200, 200, COLUNAS), W: 200 * COLUNAS, H: 200 * LINHAS },
  { id: 'Novas', K: Folha(() => CELULAS.slice(52).map(mini), 200, 200, COLUNAS), W: 200 * COLUNAS, H: 200 * Math.ceil((CELULAS.length - 52) / COLUNAS) },
  { id: 'Pessoas', K: Folha(() => PESSOAS.map((p): Foto => ({ cfg: paraCfg(partida(p.id)), v: GENTE })), 320, 528, 9), W: 320 * 9, H: 528 },
  { id: 'Cabelos', K: Folha(CABELOS_TESTE, 220, 220, TONS.length), W: 220 * TONS.length, H: 220 * 3 },
  { id: 'Tenis', K: Folha(TENIS, 240, 240, 8), W: 240 * 8, H: 240 * 5 },
];
registerRoot(() => (
  <>
    {COMPS.map((c) => (
      <Composition key={c.id} id={c.id} component={c.K} width={c.W} height={c.H} fps={30} durationInFrames={1} />
    ))}
  </>
));
