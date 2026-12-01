// Frente "série em 3D" — o QUADRO PADRÃO (o mesmo layout de todas as frentes, pra comparar lado a lado)
// e as folhas próprias desta frente (rosto, par 2D × 3D).
//   --props='{"folha":"quadro","titulo":"..."}'   quadro | rosto | par
import React, { useState } from 'react';
import { useVideoConfig } from 'remotion';
import { ANIM, lookDoElenco, poseRepouso, type Look, type Pose3D } from './motor';
import { Tela, titulo, type Card, type Celula, type Folha, type Rotulo } from './Folha';

const comEx = (e: string, base: Pose3D = poseRepouso()): Pose3D => {
  const p = { ...(base as unknown as Record<string, unknown>) };
  p.ex = e;
  return p as unknown as Pose3D;
};
const respiraCom = (e: string) => (t: number) => comEx(e, ANIM.respirar(t));

// ------------------------------------------------------------------ quadro padrão

function folhaQuadro(tit: string, sub: string, circ: 'cabeca' | 'rosto' = 'rosto'): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo(tit, sub);
  const bia = lookDoElenco('bia', 'esporte');
  const caio = lookDoElenco('caio', 'esporte');
  const celia = lookDoElenco('celia', 'casa');
  const leo = lookDoElenco('leo', 'esporte');
  const marina = lookDoElenco('marina', 'esporte');
  const vazio = (l: Look): Look => ({ ...l, maoD: 'nada', maoE: 'nada' });
  // ---- linha 1: corpo inteiro, todos na câmera da Bia
  const x0 = 36,
    cw = 246,
    gx = 8;
  const colX = (i: number) => x0 + i * (cw + gx);
  const y1 = 150,
    h1 = 550;
  const linha1: { l: Look; nome: string }[] = [
    { l: bia, nome: 'Bia · esporte' },
    { l: caio, nome: 'Caio · forte' },
    { l: celia, nome: 'Dona Célia · casa' },
    { l: leo, nome: 'Léo · esporte' },
  ];
  linha1.forEach((p, i) => {
    const x = colX(i);
    cards.push({ x, y: y1, w: cw, h: h1, r: 18 });
    celulas.push({ x: x + 2, y: y1 + 4, w: cw - 4, h: h1 - 52, look: vazio(p.l), pose: ANIM.respirar, t: 0.2, yaw: 16, maoD: 'nada', maoE: 'nada', escala: vazio(bia) });
    rotulos.push({ x: x + cw / 2, y: y1 + h1 - 40, w: cw - 12, texto: p.nome, tam: 20, peso: 800, alinha: 'center' });
  });
  // ---- linha 2: o rosto da Bia em busto, 3 expressões
  const y2 = 720,
    h2 = 430;
  cards.push({ x: x0, y: y2, w: 1008, h: h2, r: 18 });
  const EXP: { e: string; nome: string }[] = [
    { e: 'ok', nome: 'neutra' },
    { e: 'feliz', nome: 'feliz' },
    { e: 'surpreso', nome: 'surpresa' },
  ];
  EXP.forEach((ex, i) => {
    const x = x0 + 12 + i * 330;
    celulas.push({ x, y: y2 + 8, w: 324, h: h2 - 56, look: vazio(bia), pose: respiraCom(ex.e), t: 0.2, enquadre: 'busto', yaw: 12, maoD: 'nada', maoE: 'nada', sombra: false });
    rotulos.push({ x: x + 162, y: y2 + h2 - 44, w: 300, texto: ex.nome, tam: 20, peso: 800, alinha: 'center' });
  });
  // ---- linha 3: três ações
  const y3 = 1170,
    h3 = 430;
  const acoes: { l: Look; nome: string; pose: (t: number) => Pose3D; t: number; yaw: number; maoD: Look['maoD'] }[] = [
    { l: caio, nome: 'Caio · rosca', pose: ANIM.rosca, t: 0.95, yaw: 16, maoD: 'halter' },
    { l: bia, nome: 'Bia · gole no copo', pose: ANIM.beber, t: 0.45 * 3.4, yaw: 30, maoD: 'copo' },
    { l: marina, nome: 'Marina · garrafa', pose: ANIM.respirar, t: 0.2, yaw: 16, maoD: 'garrafa' },
  ];
  acoes.forEach((a, i) => {
    const x = x0 + i * 340;
    cards.push({ x, y: y3, w: 328, h: h3, r: 18 });
    celulas.push({ x: x + 2, y: y3 + 4, w: 324, h: h3 - 52, look: { ...a.l, maoE: 'nada' }, pose: a.pose, t: a.t, enquadre: 'meio', yaw: a.yaw, maoD: a.maoD, maoE: 'nada', sobra: 0.12 });
    rotulos.push({ x: x + 164, y: y3 + h3 - 40, w: 316, texto: a.nome, tam: 20, peso: 800, alinha: 'center' });
  });
  // ---- linha 4: busto ~190 px + o círculo de 72 px recortado no rosto
  const y4 = 1620,
    h4 = 280;
  cards.push({ x: x0, y: y4, w: 1008, h: h4, r: 18 });
  celulas.push({ x: x0 + 40, y: y4 + 22, w: 230, h: 196, look: vazio(bia), pose: ANIM.respirar, t: 0.2, enquadre: 'busto', yaw: 10, maoD: 'nada', maoE: 'nada', sombra: false });
  rotulos.push({ x: x0 + 155, y: y4 + 226, w: 260, texto: 'busto · 190 px', tam: 18, peso: 800, alinha: 'center' });
  const cx = x0 + 420,
    cy = y4 + 84;
  cards.push({ x: cx - 40, y: cy - 4, w: 80, h: 80, r: 40, cor: '#ffffff' });
  cards.push({ x: cx - 36, y: cy, w: 72, h: 72, r: 36, cor: '#d9d2ff' });
  celulas.push({ x: cx - 36, y: cy, w: 72, h: 72, look: vazio(bia), pose: ANIM.respirar, t: 0.2, enquadre: circ, yaw: 10, maoD: 'nada', maoE: 'nada', sombra: false, ss: 3, circulo: true });
  rotulos.push({ x: cx, y: y4 + 226, w: 220, texto: circ === 'rosto' ? 'lista · 72 px · no rosto' : 'lista · 72 px', tam: 18, peso: 800, alinha: 'center' });
  // o mesmo círculo pros outros três (a lista tem gente de toda pele e idade)
  [caio, celia, leo].forEach((l, i) => {
    const x = x0 + 560 + i * 140;
    cards.push({ x: x - 40, y: cy - 4, w: 80, h: 80, r: 40, cor: '#ffffff' });
    cards.push({ x: x - 36, y: cy, w: 72, h: 72, r: 36, cor: '#d9d2ff' });
    celulas.push({ x: x - 36, y: cy, w: 72, h: 72, look: vazio(l), pose: ANIM.respirar, t: 0.2, enquadre: circ, yaw: 10, maoD: 'nada', maoE: 'nada', sombra: false, ss: 3, circulo: true });
  });
  rotulos.push({ x: x0 + 700, y: y4 + 226, w: 420, texto: 'Caio · Célia · Léo · 72 px', tam: 18, peso: 700, alinha: 'center', cor: '#4a4172' });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: rosto (4 pessoas × 3 expressões + 3/4)

function folhaRosto(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Série em 3D · rosto', 'O rosto do 2D projetado na cabeça oval; de 3/4 ele dobra junto.');
  const pessoas: { l: Look; nome: string }[] = [
    { l: lookDoElenco('bia', 'esporte'), nome: 'Bia' },
    { l: lookDoElenco('theo', 'casa'), nome: 'Theo · barba cheia' },
    { l: lookDoElenco('marina', 'rua'), nome: 'Marina' },
    { l: lookDoElenco('celia', 'casa'), nome: 'Dona Célia' },
  ];
  const EXP: { e: string; nome: string; yaw: number }[] = [
    { e: 'ok', nome: 'neutra', yaw: 8 },
    { e: 'feliz', nome: 'feliz', yaw: 8 },
    { e: 'surpreso', nome: 'surpresa', yaw: 8 },
    { e: 'ok', nome: 'neutra · 3/4', yaw: 38 },
  ];
  const x0 = 36,
    y0 = 146,
    cw = 246,
    gx = 8,
    rh = 432;
  pessoas.forEach((p, r) => {
    const y = y0 + r * (rh + 8);
    cards.push({ x: x0, y, w: 1008, h: rh, r: 18 });
    rotulos.push({ x: x0 + 20, y: y + 12, w: 600, texto: p.nome, tam: 22, peso: 800 });
    EXP.forEach((ex, i) => {
      const x = x0 + i * (cw + gx);
      celulas.push({ x: x + 6, y: y + 44, w: cw - 12, h: rh - 96, look: { ...p.l, maoD: 'nada', maoE: 'nada' }, pose: respiraCom(ex.e), t: 0.2, enquadre: 'cabeca', yaw: ex.yaw, maoD: 'nada', maoE: 'nada', sombra: false, folga: 1.08 });
      rotulos.push({ x: x + cw / 2, y: y + rh - 44, w: cw - 12, texto: ex.nome, tam: 18, peso: 700, alinha: 'center', cor: '#4a4172' });
    });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: par 2D × 3D (a metade 2D entra depois, por PIL)

/** as caixas onde o recorte 2D entra (tools: montar o par com PIL) — esquerda vazia, direita o 3D */
export const PAR_CAIXAS = { x2d: 36, x3d: 544, w: 500, y0: 150, h: 570, gap: 8, rot: 46 };

const P = (o: Record<string, unknown>) => o as unknown as Pose3D;

/** pensando (par-0): em pé atrás da bancada, braços caídos, a cabeça inclinada de leve */
const posePensa = (t: number): Pose3D => {
  const p = ANIM.respirar(t) as unknown as Record<string, unknown>;
  p.neck = [0.05, 0.05, 0.07];
  p.ex = 'ok';
  return P(p);
};
/** corrida (par-3): vindo pra câmera, braço esquerdo dela dobrado à frente do peito, o direito atrás */
const poseCorre = (t: number): Pose3D => comEx('focado', ANIM.correr(t));
/** rosca (par-4): os DOIS halteres no alto, de 3/4 */
const poseRosca2 = (t: number): Pose3D => {
  const p = ANIM.rosca(t) as unknown as Record<string, unknown>;
  const sR = p.shR as number[],
    eR = p.elR as number[];
  p.shL = [sR[0], 0, 0.1];
  p.elL = [eR[0], 0, 0];
  p.eixoL = [1, 0, 0];
  p.ex = 'focado';
  return P(p);
};

function folhaPar(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Série em 3D · par', 'À esquerda o boneco 2D dos vídeos (creatina); à direita o série-3D na mesma pose.');
  const B = PAR_CAIXAS;
  const linhas: { nome: string; l: Look; pose: (t: number) => Pose3D; t: number; yaw: number; enq: 'corpo' | 'meio' | 'busto'; maoD?: Look['maoD']; maoE?: Look['maoE']; folga?: number }[] = [
    { nome: 'pensando', l: lookDoElenco('bia', 'casa'), pose: posePensa, t: 0.3, yaw: 0, enq: 'busto', folga: 1.0 },
    { nome: 'corrida', l: lookDoElenco('bia', 'esporte'), pose: poseCorre, t: 0.373, yaw: 6, enq: 'corpo', folga: 0.98 },
    { nome: 'rosca', l: lookDoElenco('bia', 'esporte'), pose: poseRosca2, t: 0.95, yaw: -40, enq: 'corpo', maoD: 'halter', maoE: 'halter', folga: 1.04 },
  ];
  linhas.forEach((ln, i) => {
    const y = B.y0 + i * (B.h + B.gap);
    cards.push({ x: B.x2d, y, w: B.w, h: B.h, r: 18, cor: '#2a2556' });
    cards.push({ x: B.x3d, y, w: B.w, h: B.h, r: 18 });
    celulas.push({ x: B.x3d + 4, y: y + 4, w: B.w - 8, h: B.h - B.rot - 4, look: { ...ln.l, maoD: ln.maoD ?? 'nada', maoE: ln.maoE ?? 'nada' }, pose: ln.pose, t: ln.t, enquadre: ln.enq, yaw: ln.yaw, maoD: ln.maoD ?? 'nada', maoE: ln.maoE ?? 'nada', folga: ln.folga ?? 1.02, sobra: 0.05 });
    rotulos.push({ x: B.x2d + B.w / 2, y: y + B.h - 38, w: B.w, texto: `2D · ${ln.nome}`, tam: 20, peso: 800, alinha: 'center', cor: '#ffffff' });
    rotulos.push({ x: B.x3d + B.w / 2, y: y + B.h - 38, w: B.w, texto: `série-3D · ${ln.nome}`, tam: 20, peso: 800, alinha: 'center' });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ composição

export type QuadroProps = { folha?: 'quadro' | 'rosto' | 'par'; titulo?: string; sub?: string; circulo?: 'cabeca' | 'rosto' };

export const QuadroSerie: React.FC<QuadroProps> = ({ folha = 'quadro', titulo: tit = 'Série em 3D', sub = 'O personagem dos vídeos, em 3D', circulo = 'rosto' }) => {
  const { width, height } = useVideoConfig();
  const [f] = useState(() => (folha === 'rosto' ? folhaRosto() : folha === 'par' ? folhaPar() : folhaQuadro(tit, sub, circulo)));
  return <Tela W={width} H={height} folha={f} chave={folha + tit} />;
};
