// Frente "Conserto: cabelo, cachos e boné" — o QUADRO PADRÃO (comparação entre frentes) e as folhas
// de cabelo e de chapéu. Usa a infraestrutura de Folha.tsx (cópia desta frente).
import React, { useState } from 'react';
import { useVideoConfig } from 'remotion';
import { ANIM, lookDoElenco, poseRepouso, type Look, type Pose3D } from './motor';
import { BASE, COR, Tela, titulo, type Card, type Celula, type Folha, type Rotulo } from './Folha';

const COR2 = { ...COR, verde: '#3FB27F' };
const comEx = (p0: Pose3D, e: string): Pose3D => {
  const p = { ...(p0 as unknown as Record<string, unknown>) };
  p.ex = e;
  return p as unknown as Pose3D;
};
const GOLE = 0.45 * 3.4;

// ------------------------------------------------------------------ quadro padrão

export function folhaQuadro(nome: string): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Conserto · cabelo, cachos e boné', nome);
  const bia = lookDoElenco('bia', 'esporte');
  const rot = (x: number, y: number, w: number, texto: string) => rotulos.push({ x, y, w, texto, tam: 19, peso: 800, alinha: 'center' });
  // linha 1: corpo inteiro, todos na câmera da Bia
  const L1: [string, 'esporte' | 'casa', string][] = [
    ['bia', 'esporte', 'Bia · esporte'],
    ['caio', 'esporte', 'Caio · esporte'],
    ['celia', 'casa', 'Dona Célia · casa'],
    ['leo', 'esporte', 'Léo · esporte'],
  ];
  L1.forEach(([id, ctx, nomeP], i) => {
    const x = 36 + i * 254,
      y = 150;
    cards.push({ x, y, w: 246, h: 550, r: 18 });
    celulas.push({ x: x + 2, y: y + 4, w: 242, h: 500, look: lookDoElenco(id, ctx), pose: ANIM.respirar, t: 0.2, yaw: 16, maoD: 'nada', maoE: 'nada', escala: bia, folga: 1.08 });
    rot(x + 123, y + 512, 240, nomeP);
  });
  // linha 2: rosto da Bia em busto, 3 expressões
  const EX: [string, string][] = [
    ['ok', 'neutra'],
    ['feliz', 'feliz'],
    ['surpreso', 'surpresa'],
  ];
  EX.forEach(([e, n], i) => {
    const x = 36 + i * 340,
      y = 720;
    cards.push({ x, y, w: 328, h: 430, r: 18 });
    celulas.push({ x: x + 4, y: y + 4, w: 320, h: 380, look: bia, pose: comEx(ANIM.respirar(0.2), e), enquadre: 'busto', yaw: 16, maoD: 'nada', maoE: 'nada', sombra: false });
    rot(x + 164, y + 392, 320, n);
  });
  // linha 3: três ações
  const marina = lookDoElenco('marina', 'rua');
  const A: { c: Omit<Celula, 'x' | 'y' | 'w' | 'h'>; n: string }[] = [
    { c: { look: lookDoElenco('caio', 'esporte'), pose: ANIM.rosca, t: 0.95, maoD: 'halter', maoE: 'nada', enquadre: 'meio', yaw: 16 }, n: 'Caio · rosca' },
    { c: { look: bia, pose: ANIM.beber, t: GOLE, maoD: 'copo', maoE: 'nada', enquadre: 'meio', yaw: 30, sobra: 0.12 }, n: 'Bia · gole no copo' },
    { c: { look: marina, pose: ANIM.respirar, t: 0.2, maoD: 'garrafa', maoE: 'nada', enquadre: 'meio', yaw: 16 }, n: 'Marina · garrafa' },
  ];
  A.forEach((a, i) => {
    const x = 36 + i * 340,
      y = 1170;
    cards.push({ x, y, w: 328, h: 430, r: 18 });
    celulas.push({ ...a.c, x: x + 4, y: y + 4, w: 320, h: 380 } as Celula);
    rot(x + 164, y + 392, 320, a.n);
  });
  // linha 4: busto ~190 px + círculo de 72 px no rosto
  const y4 = 1620;
  cards.push({ x: 36, y: y4, w: 1008, h: 280, r: 18 });
  cards.push({ x: 300, y: y4 + 22, w: 200, h: 200, r: 24, cor: '#ffffff' });
  celulas.push({ x: 305, y: y4 + 27, w: 190, h: 190, look: bia, pose: ANIM.respirar, t: 0.2, enquadre: 'busto', yaw: 12, maoD: 'nada', maoE: 'nada', sombra: false, ss: 2 });
  rot(400, y4 + 234, 240, 'busto · 190 px');
  cards.push({ x: 640, y: y4 + 82, w: 80, h: 80, r: 40, cor: '#ffffff' });
  celulas.push({ x: 644, y: y4 + 86, w: 72, h: 72, look: bia, pose: ANIM.respirar, t: 0.2, enquadre: 'cabeca', yaw: 12, maoD: 'nada', maoE: 'nada', sombra: false, ss: 3, folga: 0.86, circulo: true });
  rot(680, y4 + 234, 240, 'lista · 72 px');
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: cabelos

const PELE = { p1: '#F6D2B0', p2: '#E9B98F', p3: '#D29A6C', p4: '#B07A4E', p5: '#8A5634', p6: '#5E3824' } as const;
type Pent = { id: string; nome: string; cor: string; pele: string; roupa: string };
export const PENTEADOS: Pent[] = [
  { id: 'curto', nome: 'curto (Léo)', cor: '#2A1A12', pele: PELE.p3, roupa: COR2.verde },
  { id: 'chanel', nome: 'chanel', cor: '#5A3420', pele: PELE.p2, roupa: COR.violeta },
  { id: 'longo', nome: 'longo · franja de lado', cor: '#7a4a24', pele: PELE.p1, roupa: COR.saude },
  { id: 'liso', nome: 'liso · repartido', cor: '#2C1A12', pele: PELE.p3, roupa: COR.prosperidade },
  { id: 'ondulado', nome: 'ondulado', cor: '#3B2416', pele: PELE.p3, roupa: COR.vinculos },
  { id: 'coque', nome: 'coque', cor: '#2C1A12', pele: PELE.p4, roupa: COR.vinculos },
  { id: 'rabo', nome: 'rabo de cavalo', cor: '#d9b26a', pele: PELE.p2, roupa: COR.oficio },
  { id: 'trancas', nome: 'tranças (Bia)', cor: '#1A100C', pele: PELE.p6, roupa: COR.oficio },
  { id: 'black', nome: 'black', cor: '#1d1310', pele: PELE.p5, roupa: COR.corpo },
  { id: 'cacheado', nome: 'cacheado (Lúcia)', cor: '#2C1A12', pele: PELE.p4, roupa: COR.saude },
  { id: 'cachinhos', nome: 'cachinhos (Dona Célia)', cor: '#E4E4EE', pele: PELE.p5, roupa: COR.mente },
  { id: 'fade', nome: 'fade (Caio)', cor: '#1E1410', pele: PELE.p5, roupa: COR.corpo },
  { id: 'raspado', nome: 'raspado', cor: '#2a2a33', pele: PELE.p4, roupa: COR.grafite },
  { id: 'calvo', nome: 'calvo (Seu Antônio)', cor: '#CFCFD8', pele: PELE.p2, roupa: COR2.verde },
];
const lookPent = (p: Pent, cabeca = 'nada', corChapeu?: string): Look => ({ ...BASE, cabelo: p.id, corCabelo: p.cor, pele: p.pele, corCima: p.roupa, corCima2: p.roupa, cima: 'camiseta', cabeca, corChapeu: corChapeu ?? COR.violeta });

export function folhaCabelos(sub: string): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Cabelos', sub);
  const VIS: [number, string][] = [
    [6, 'frente'],
    [42, '3/4'],
    [180, 'costas'],
  ];
  PENTEADOS.forEach((p, i) => {
    const col = i % 2,
      row = Math.floor(i / 2);
    const x = 36 + col * 510,
      y = 146 + row * 252;
    cards.push({ x, y, w: 498, h: 244, r: 18 });
    rotulos.push({ x: x + 18, y: y + 10, w: 460, texto: p.nome, tam: 17, peso: 800 });
    VIS.forEach(([yaw, n], j) => {
      const cx = x + 6 + j * 162;
      celulas.push({ x: cx, y: y + 32, w: 162, h: 186, look: lookPent(p), pose: poseRepouso(), enquadre: 'busto', yaw, maoD: 'nada', maoE: 'nada', sombra: false, ss: 2, folga: 0.96 });
      rotulos.push({ x: cx + 81, y: y + 218, w: 160, texto: n, tam: 13, peso: 700, alinha: 'center', cor: '#6a5f99' });
    });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: chapéus

export function folhaChapeus(sub: string): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Chapéu × cabelo', sub);
  const ids = ['curto', 'longo', 'trancas', 'black', 'cachinhos'];
  const pent = ids.map((id) => PENTEADOS.find((p) => p.id === id)!);
  const CH: [string, string, string][] = [
    ['bone', 'boné', COR.violeta],
    ['faixa', 'faixa', COR.oficio],
    ['gorro', 'touca', COR.saude],
  ];
  const cw = 164,
    x0 = 46;
  CH.forEach(([, n], k) => rotulos.push({ x: x0 + k * 2 * (cw + 4) + cw + 2, y: 142, w: 2 * cw, texto: n, tam: 24, peso: 800, cor: '#ffffff', alinha: 'center', fonte: 'Fraunces' }));
  pent.forEach((p, i) => {
    const y = 184 + i * 346;
    cards.push({ x: 36, y, w: 1008, h: 336, r: 18 });
    rotulos.push({ x: 56, y: y + 8, w: 600, texto: p.nome, tam: 16, peso: 800 });
    CH.forEach(([id, , cor], k) => {
      [6, 42].forEach((yaw, j) => {
        const x = x0 + (k * 2 + j) * (cw + 4);
        const folga = p.id === 'black' ? 0.98 : 0.87;
        celulas.push({ x, y: y + 30, w: cw, h: 300, look: lookPent(p, id, cor), pose: poseRepouso(), enquadre: 'busto', yaw, maoD: 'nada', maoE: 'nada', sombra: false, ss: 2, folga });
      });
    });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: elenco em lista (ler pequeno)

const ELENCO: [string, 'rua' | 'esporte' | 'casa' | 'trabalho', string][] = [
  ['bia', 'esporte', 'Bia · tranças + faixa'],
  ['caio', 'esporte', 'Caio · fade + fone'],
  ['marina', 'rua', 'Marina · chanel'],
  ['theo', 'casa', 'Theo · ondulado'],
  ['lucia', 'rua', 'Lúcia · cacheado'],
  ['celia', 'casa', 'Dona Célia · cachinhos'],
  ['rafa', 'trabalho', 'Rafa · curto'],
  ['antonio', 'rua', 'Seu Antônio · calvo'],
  ['leo', 'esporte', 'Léo · curto + boné'],
];

export function folhaLista(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Elenco em lista', 'O cabelo novo no tamanho do app: busto, 72 px e 48 px (recortados no rosto).');
  ELENCO.forEach(([id, ctx, nome], i) => {
    const col = i % 3,
      row = Math.floor(i / 3);
    const x = 36 + col * 340,
      y = 150 + row * 586;
    const look = lookDoElenco(id, ctx);
    cards.push({ x, y, w: 328, h: 574, r: 18 });
    celulas.push({ x: x + 14, y: y + 10, w: 300, h: 330, look, pose: ANIM.respirar, t: 0.2, enquadre: 'busto', yaw: 14, maoD: 'nada', maoE: 'nada', sombra: false });
    rotulos.push({ x: x + 164, y: y + 346, w: 320, texto: nome, tam: 18, peso: 800, alinha: 'center' });
    // 72 px e 48 px, recortados no rosto
    cards.push({ x: x + 60, y: y + 400, w: 112, h: 112, r: 56, cor: '#ffffff' });
    celulas.push({ x: x + 80, y: y + 420, w: 72, h: 72, look, pose: ANIM.respirar, t: 0.2, enquadre: 'cabeca', yaw: 12, maoD: 'nada', maoE: 'nada', sombra: false, ss: 3, folga: 0.86, circulo: true });
    cards.push({ x: x + 196, y: y + 416, w: 80, h: 80, r: 40, cor: '#ffffff' });
    celulas.push({ x: x + 212, y: y + 432, w: 48, h: 48, look, pose: ANIM.respirar, t: 0.2, enquadre: 'cabeca', yaw: 12, maoD: 'nada', maoE: 'nada', sombra: false, ss: 4, folga: 0.86, circulo: true });
    rotulos.push({ x: x + 116, y: y + 520, w: 120, texto: '72 px', tam: 14, peso: 700, alinha: 'center', cor: '#6a5f99' });
    rotulos.push({ x: x + 236, y: y + 520, w: 120, texto: '48 px', tam: 14, peso: 700, alinha: 'center', cor: '#6a5f99' });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha de teste (iteração)

export function folhaTeste(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Boné de perto', '0°, 35°, 90° e 160° — aba fina e saliente, frente estruturada, abertura do regulador atrás.');
  const ids = ['curto', 'rabo', 'black', 'cachinhos', 'coque'];
  ids.forEach((id, i) => {
    const p = PENTEADOS.find((x) => x.id === id)!;
    const y = 150 + i * 350;
    cards.push({ x: 36, y, w: 1008, h: 340, r: 18 });
    rotulos.push({ x: 56, y: y + 10, w: 600, texto: p.nome, tam: 16, peso: 800 });
    [0, 35, 90, 160].forEach((yaw, j) => {
      celulas.push({ x: 44 + j * 250, y: y + 30, w: 246, h: 306, look: lookPent(p, 'bone'), pose: poseRepouso(), enquadre: 'cabeca', yaw, maoD: 'nada', maoE: 'nada', sombra: false, ss: 2, folga: 1.32 });
    });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ composição

export type CabeloProps = { folha?: 'antes' | 'depois' | 'cabelos' | 'chapeus' | 'cabelos-antes' | 'chapeus-antes' | 'teste' | 'lista' };

export const CabeloFolha: React.FC<CabeloProps> = ({ folha = 'antes' }) => {
  const { width, height } = useVideoConfig();
  const [f] = useState(() => {
    if (folha === 'teste') return folhaTeste();
    if (folha === 'lista') return folhaLista();
    if (folha === 'depois') return folhaQuadro('Depois: cachos em caracol e mola, mechas com volume, boné de aba fina.');
    if (folha === 'cabelos') return folhaCabelos('14 penteados em mechas com volume — de frente, de 3/4 e de costas.');
    if (folha === 'cabelos-antes') return folhaCabelos('ANTES — os penteados no motor como estava (calota + bolas).');
    if (folha === 'chapeus') return folhaChapeus('Cada penteado com boné, faixa e touca — nada atravessando.');
    if (folha === 'chapeus-antes') return folhaChapeus('ANTES — chapéu × cabelo no motor como estava.');
    return folhaQuadro('Antes: o motor como estava (cópia sem mudança).');
  });
  return <Tela W={width} H={height} folha={f} chave={folha} />;
};

void BASE;
void COR2;
void poseRepouso;
export type { Look };
