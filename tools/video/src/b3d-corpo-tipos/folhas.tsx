// Frente corpo-tipos (18/11): folhas de tipos de corpo, escada de idades e inclusão, em cima da cópia
// do motor (src/b3d-corpo-tipos/motor.ts). Mesmo Tela/desenha da Folha.tsx.
//   --props='{"folha":"tipos"}'   tipos | idades | inclusao | detalhes
import React, { useState } from 'react';
import { useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { BASE, COR, Tela, obter, titulo, type Card, type Celula, type Folha, type Rotulo } from './Folha';
import { ANIM, CABECAS, CORPOS, IDADES, TIPOS, cabecasPara, lookDoElenco, medidas, posa, segura, type CorpoParams, type Look, type Pose3D } from './motor';

const v1 = (x: number) => x.toFixed(1).replace('.', ',');
const pct = (x: number) => Math.round(x * 100) + '%';

/** altura de pé ÷ altura da cabeça, medida no rig (topo do crânio, sem cabelo) */
function razao(c: CorpoParams, cabecas?: number): number {
  const e = c.estatura ?? 1;
  const N = cabecas ?? (Math.abs(e - 1) > 1e-3 ? cabecasPara(e) : CABECAS.adulto);
  const M = medidas(c, N);
  return M.alturaDePe / M.altCab;
}
/**
 * Altura em cabeças NA CONVENÇÃO do projeto (o adulto médio = 4,0): a razão medida no rig, normalizada
 * pela do adulto médio (que mede ~4,14 porque inclui o pescoço inteiro).
 */
export function cabecasMedidas(l: Look): number {
  return (razao(l.corpo, l.cabecas) / razao(CORPOS.medio)) * CABECAS.adulto;
}

// ------------------------------------------------------------------ folha: tipos

const PESSOA: Look = { ...BASE, cabelo: 'chanel', corCabelo: '#5A3420', pele: '#e8b48f', cima: 'camiseta', corCima: COR.oficio, corCima2: COR.oficio, baixo: 'jeans', corBaixo: COR.jeans };

export const TIPOS_FOLHA: { nome: string; desc: string; c: CorpoParams }[] = [
  { nome: 'médio', desc: 'a referência', c: CORPOS.medio },
  { nome: 'pera', desc: 'quadril e coxa largos', c: TIPOS.pera },
  { nome: 'maçã', desc: 'o peso no meio', c: TIPOS.maca },
  { nome: 'ampulheta', desc: 'cintura fina', c: TIPOS.ampulheta },
  { nome: 'retângulo', desc: 'reto, sem cintura', c: TIPOS.retangulo },
  { nome: 'triângulo invertido', desc: 'ombro largo, quadril fino', c: TIPOS.trianguloInv },
  { nome: 'barriga saliente', desc: 'lê de perfil', c: TIPOS.saliente },
  { nome: 'muito alto', desc: '', c: TIPOS.muitoAlto },
  { nome: 'baixo', desc: '', c: TIPOS.baixo },
];

function folhaTipos(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Tipos de corpo', 'A mesma pessoa em 4,0 cabeças, todos na MESMA câmera. Frente e 3/4; embaixo, a silhueta de frente e de perfil.');
  const ref: Look = { ...PESSOA, corpo: TIPOS.muitoAlto };
  const x0 = 36,
    y0 = 150,
    cw = 328,
    ch = 578,
    gx = 12,
    gy = 8;
  TIPOS_FOLHA.forEach((k, i) => {
    const col = i % 3,
      row = Math.floor(i / 3);
    const x = x0 + col * (cw + gx),
      y = y0 + row * (ch + gy);
    cards.push({ x, y, w: cw, h: ch, r: 20 });
    const look: Look = { ...PESSOA, corpo: k.c };
    const hFig = 384;
    celulas.push({ x: x + 2, y: y + 2, w: cw / 2 - 2, h: hFig, look, pose: ANIM.respirar, t: 0.5, yaw: 0, escala: ref, folga: 0.92 });
    celulas.push({ x: x + cw / 2, y: y + 2, w: cw / 2 - 2, h: hFig, look, pose: ANIM.respirar, t: 0.5, yaw: 38, escala: ref, folga: 0.92 });
    // silhuetas: frente e perfil
    const ys = y + hFig + 4,
      hs = 112;
    cards.push({ x: x + 14, y: ys, w: cw - 28, h: hs, cor: '#e2dbff', r: 14 });
    celulas.push({ x: x + 40, y: ys + 2, w: 110, h: hs - 4, look, pose: ANIM.respirar, t: 0.5, yaw: 0, silhueta: true, sombra: false, escala: ref, ss: 3, folga: 0.95 });
    celulas.push({ x: x + cw - 150, y: ys + 2, w: 110, h: hs - 4, look, pose: ANIM.respirar, t: 0.5, yaw: 90, silhueta: true, sombra: false, escala: ref, ss: 3, folga: 0.95 });
    const e = k.c.estatura ?? 1;
    const extra = e !== 1 ? `${pct(e)} da altura · ${v1(cabecasMedidas(look))} cabeças` : k.desc;
    rotulos.push({ x: x + 18, y: y + ch - 62, w: cw - 36, texto: k.nome, tam: 21, peso: 800 });
    rotulos.push({ x: x + 18, y: y + ch - 34, w: cw - 36, texto: extra, tam: 15, peso: 700, cor: '#6a5fa0' });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: idades

type Idade = keyof typeof IDADES;
const ORDEM: { id: Idade; nome: string }[] = [
  { id: 'adolescente', nome: 'adolescente' },
  { id: 'jovem', nome: 'jovem adulto' },
  { id: 'adulto', nome: 'adulto' },
  { id: 'idoso', nome: 'idoso' },
];

/** o look com a idade: estatura, cabeças, postura e o corpo da idade por cima do corpo da pessoa */
export function comIdade(l: Look, id: Idade): Look {
  const I = IDADES[id];
  return { ...l, corpo: { ...I.ajuste(l.corpo), estatura: I.estatura }, cabecas: I.cabecas, postura: I.postura };
}

/** altura do topo do crânio do adulto médio de pé (mundo) ÷ 4: a régua em "cabeças do adulto" */
function passoRegua(): number {
  const M = medidas(CORPOS.medio, CABECAS.adulto);
  return M.alturaDePe / CABECAS.adulto;
}

/** altura do topo do crânio NA POSE (com a postura), em cabeças do adulto — o que a régua mostra */
function alturaNaPose(l: Look, pose: (t: number) => Pose3D, t: number, passo: number): number {
  const b = obter(l);
  segura(b, 'D', l.maoD ?? 'nada');
  segura(b, 'E', l.maoE ?? 'nada');
  posa(b, pose(t), t, pose);
  const box = new THREE.Box3().setFromObject(b.rig.cranio, true); // precisa: a caixa da cabeça inclinada (postura) sobrava em cima
  return box.max.y / passo;
}

function folhaIdades(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Idades', 'Altura e proporção próprias por idade. A cabeça é a mesma em todas — é o corpo que cresce. Mesma câmera; a régua conta cabeças (topo do crânio, na pose).');
  const x0 = 36,
    W = 1008;
  const passo = passoRegua();
  const faixa = (y: number, texto: string) => rotulos.push({ x: x0 + 4, y, w: 1000, texto, tam: 20, peso: 800, cor: '#d9d2ff' });
  // (A) a MESMA pessoa e a mesma roupa nas quatro idades
  const mesma: Look = { ...BASE, cabelo: 'curto', corCabelo: '#3b2416', pele: '#c98c63', cima: 'camiseta', corCima: COR.violeta, corCima2: COR.violeta, baixo: 'jeans', corBaixo: COR.jeans, corpo: CORPOS.medio };
  const ref = comIdade(mesma, 'jovem');
  let y = 192;
  faixa(y - 30, 'Mesma pessoa, mesma roupa, mesmo cabelo — só a idade muda');
  cards.push({ x: x0, y, w: W, h: 744, r: 22 });
  const cw = W / 4;
  ORDEM.forEach((o, i) => {
    const l = comIdade(mesma, o.id);
    const x = x0 + i * cw;
    celulas.push({ x, y: y - 10, w: cw, h: 650, look: l, pose: ANIM.respirar, t: 0.5 + i * 0.3, yaw: 14, escala: ref, folga: 0.88, regua: { passo, n: 4, numeros: i === 0 ? 'esq' : 'nada' } });
    rotulos.push({ x: x + cw / 2, y: y + 648, w: cw - 10, texto: o.nome, tam: 24, peso: 800, alinha: 'center' });
    rotulos.push({ x: x + cw / 2, y: y + 682, w: cw - 10, texto: `${v1(alturaNaPose(l, ANIM.respirar, 0.5 + i * 0.3, passo))} cabeças · ${pct(IDADES[o.id].estatura)}`, tam: 17, peso: 700, alinha: 'center', cor: '#6a5fa0' });
  });
  // (B) com o jeito de cada idade (cabelo e roupa)
  y += 744 + 46;
  faixa(y - 30, 'Com o jeito de cada idade');
  cards.push({ x: x0, y, w: W, h: 560, r: 22 });
  const vestidos: Look[] = [
    comIdade({ ...BASE, cabelo: 'curto', corCabelo: '#2A1A12', pele: '#e8b48f', cima: 'moletom', corCima: COR.oficio, baixo: 'bermuda', corBaixo: COR.marinho, pes: 'tenis', corPes: COR.branco, corpo: CORPOS.esguio, cabeca: 'bone', corChapeu: COR.prosperidade }, 'adolescente'),
    comIdade({ ...BASE, cabelo: 'rabo', corCabelo: '#7a4a24', pele: '#a86a45', cima: 'regata', corCima: COR.saude, corCima2: COR.branco, baixo: 'legging', corBaixo: COR.marinho, corpo: { ...CORPOS.medio, busto: 0.35, quadril: 0.7 } }, 'jovem'),
    comIdade({ ...BASE, cabelo: 'ondulado', corCabelo: '#3B2416', pele: '#c98c63', cima: 'camisa', corCima: COR.vinculos, corCima2: COR.branco, baixo: 'jeans', corBaixo: COR.jeans, pes: 'sapato', corPes: '#5A3A2A', barba: 'rala', corpo: CORPOS.medio }, 'adulto'),
    comIdade({ ...BASE, cabelo: 'cachinhos', corCabelo: '#E4E4EE', pele: '#f6d3b8', cima: 'manga-longa', corCima: COR.mente, corCima2: COR.branco, baixo: 'calca', corBaixo: COR.marinho, pes: 'sapato', corPes: COR.bege, oculos: 'redondo', corpo: { ...CORPOS.medio, busto: 0.32, quadril: 0.7 } }, 'idoso'),
  ];
  const ref2 = vestidos[1];
  vestidos.forEach((l, i) => {
    const x = x0 + i * cw;
    celulas.push({ x, y: y + 8, w: cw, h: 470, look: l, pose: ANIM.respirar, t: 0.9 + i * 0.25, yaw: 22, escala: ref2, folga: 0.92, regua: { passo, n: 4, numeros: i === 0 ? 'esq' : 'nada' } });
    rotulos.push({ x: x + cw / 2, y: y + 488, w: cw - 10, texto: ORDEM[i].nome, tam: 20, peso: 800, alinha: 'center' });
    rotulos.push({ x: x + cw / 2, y: y + 516, w: cw - 10, texto: `${v1(alturaNaPose(l, ANIM.respirar, 0.9 + i * 0.25, passo))} cabeças`, tam: 16, peso: 700, alinha: 'center', cor: '#6a5fa0' });
  });
  // (C) só a silhueta (linha A)
  y += 560 + 46;
  faixa(y - 30, 'Só a silhueta (linha de cima): de frente e de perfil');
  const hC = 1920 - 22 - y;
  cards.push({ x: x0, y, w: W, h: hC, r: 22 });
  ORDEM.forEach((o, i) => {
    const l = comIdade(mesma, o.id);
    const x = x0 + i * cw;
    celulas.push({ x: x + 8, y: y + 8, w: cw / 2 - 8, h: hC - 16, look: l, pose: ANIM.respirar, t: 0.5, yaw: 0, escala: ref, silhueta: true, sombra: false, ss: 2, folga: 0.92 });
    celulas.push({ x: x + cw / 2, y: y + 8, w: cw / 2 - 8, h: hC - 16, look: l, pose: ANIM.respirar, t: 0.5, yaw: 90, escala: ref, silhueta: true, sombra: false, ss: 2, folga: 0.92 });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: inclusão

function folhaInclusao(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Inclusão', 'Quatro recursos que leem bem e com respeito, no elenco, com a roupa de sempre. O recurso é parte do jeito da pessoa.');
  const x0 = 36,
    cw = 498,
    ch = 664,
    gx = 12,
    y0 = 150;
  const caio: Look = { ...lookDoElenco('caio', 'rua'), cabeca: 'nada', apoio: 'cadeira' };
  const theo: Look = { ...lookDoElenco('theo', 'esporte'), protese: 'haste-d', baixo: 'bermuda' };
  const bia: Look = { ...lookDoElenco('bia', 'esporte'), protese: 'lamina-e', baixo: 'short', cabeca: 'nada' };
  const antonio: Look = { ...lookDoElenco('antonio', 'rua'), cabeca: 'nada', apoio: 'bengala', maoD: 'bengala' };
  const m0 = lookDoElenco('marina', 'rua');
  const marina: Look = { ...m0, cima: 'camiseta', corCima2: COR.violeta, baixo: 'legging', corBaixo: COR.marinho, corpo: { ...m0.corpo, gestacao: 1, busto: 0.5 } };
  const vazia: Celula = { x: 0, y: 0, w: 0, h: 0, look: caio };
  const quadros: { nome: string; desc: string; a: Celula; b: Celula }[] = [
    { nome: 'Cadeira de rodas', desc: 'Caio · sentado de verdade, mãos no aro; a cadeira sai das medidas dele', a: { ...vazia, look: caio, pose: ANIM.sentado, t: 0.4, yaw: 28 }, b: { ...vazia, look: caio, pose: ANIM.sentado, t: 0.4, yaw: 90 } },
    { nome: 'Prótese de perna', desc: 'Theo com haste (dia a dia) · Bia com lâmina (corrida)', a: { ...vazia, look: theo, pose: ANIM.respirar, t: 0.4, yaw: 24 }, b: { ...vazia, look: bia, pose: ANIM.respirar, t: 0.8, yaw: 62 } },
    { nome: 'Bengala', desc: 'Seu Antônio · a ponta sempre no chão (a haste estica até lá)', a: { ...vazia, look: antonio, pose: ANIM.bengala, t: 0.4, yaw: -26 }, b: { ...vazia, look: antonio, pose: ANIM.bengala, t: 0.4, yaw: -80 } },
    { nome: 'Gestante', desc: 'Marina · barriga redonda e baixa, a roupa acompanha', a: { ...vazia, look: marina, pose: ANIM.respirar, t: 0.4, yaw: 30 }, b: { ...vazia, look: marina, pose: ANIM.respirar, t: 0.4, yaw: 85 } },
  ];
  quadros.forEach((q, i) => {
    const col = i % 2,
      row = Math.floor(i / 2);
    const x = x0 + col * (cw + gx),
      y = y0 + row * (ch + 12);
    cards.push({ x, y, w: cw, h: ch, r: 22 });
    // (sentado: o motor já enquadra pela cabeça posada — sem sobra negativa)
    const sobra = 0;
    celulas.push({ ...q.a, x: x + 4, y: y + 6, w: cw / 2 - 4, h: ch - 96, sobra, folga: 0.85 });
    celulas.push({ ...q.b, x: x + cw / 2, y: y + 6, w: cw / 2 - 4, h: ch - 96, sobra, folga: 0.85 });
    rotulos.push({ x: x + 22, y: y + ch - 84, w: cw - 44, texto: q.nome, tam: 24, peso: 800 });
    rotulos.push({ x: x + 22, y: y + ch - 50, w: cw - 44, texto: q.desc, tam: 15, peso: 700, cor: '#6a5fa0' });
  });
  // tira de baixo: aparelho auditivo (bônus, só lê de perto) + os quatro a 72 px de corpo inteiro
  const y = y0 + 2 * (ch + 12);
  const hT = 1920 - 22 - y;
  cards.push({ x: x0, y, w: 1008, h: hT, r: 22 });
  const ouve: Look = { ...lookDoElenco('caio', 'casa'), cabeca: 'nada', aparelho: true, corChapeu: COR.vinculos };
  rotulos.push({ x: x0 + 24, y: y + 16, w: 420, texto: 'Bônus: aparelho auditivo', tam: 19, peso: 800 });
  rotulos.push({ x: x0 + 24, y: y + 44, w: 440, texto: 'Caio · colorido, atrás da orelha. Lê de perto, não a 72 px.', tam: 15, peso: 700, cor: '#6a5fa0' });
  celulas.push({ x: x0 + 14, y: y + 74, w: 220, h: hT - 82, look: ouve, pose: ANIM.respirar, t: 0.2, enquadre: 'cabeca', yaw: 58, ss: 2, sombra: false, folga: 0.92 });
  celulas.push({ x: x0 + 238, y: y + 74, w: 220, h: hT - 82, look: ouve, pose: ANIM.respirar, t: 0.2, enquadre: 'cabeca', yaw: 100, ss: 2, sombra: false, folga: 0.92 });
  const pequenos: { l: Look; pose: (t: number) => Pose3D; sobra: number }[] = [
    { l: caio, pose: ANIM.sentado, sobra: 0 },
    { l: theo, pose: ANIM.respirar, sobra: 0 },
    { l: antonio, pose: ANIM.bengala, sobra: 0 },
    { l: marina, pose: ANIM.respirar, sobra: 0 },
  ];
  const xP = x0 + 520;
  rotulos.push({ x: xP, y: y + 16, w: 470, texto: 'A 72 px: de corpo inteiro × busto', tam: 17, peso: 800 });
  rotulos.push({ x: xP, y: y + 42, w: 470, texto: 'cadeira · prótese · bengala · gestante · aparelho', tam: 14, peso: 700, cor: '#6a5fa0' });
  const todos = [...pequenos, { l: ouve, pose: ANIM.respirar, sobra: 0 }];
  todos.forEach((p, i) => {
    const cx = xP + 4 + i * 94;
    const yaw = i === 0 ? 30 : i === 3 ? 60 : i === 4 ? 70 : 20;
    // corpo inteiro
    cards.push({ x: cx - 4, y: y + 80, w: 80, h: 80, cor: '#ffffff', r: 40 });
    celulas.push({ x: cx, y: y + 84, w: 72, h: 72, look: p.l, pose: p.pose, t: 0.4, yaw, ss: 3, sombra: false, sobra: p.sobra, folga: 0.9 });
    // busto (o que a lista do app usa hoje)
    cards.push({ x: cx - 4, y: y + 180, w: 80, h: 80, cor: '#ffffff', r: 40 });
    celulas.push({ x: cx, y: y + 184, w: 72, h: 72, look: p.l, pose: p.pose, t: 0.4, enquadre: 'busto', yaw, ss: 3, sombra: false });
  });
  rotulos.push({ x: xP, y: y + 274, w: 470, texto: 'Corpo inteiro: lê a cadeira, a bengala e a barriga. Busto: só o aparelho (e mal). Quem usa recurso precisa do enquadre de corpo.', tam: 14, peso: 700, cor: '#4a4172' });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ detalhes da inclusão (de perto)

function folhaDetalhes(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Inclusão · de perto', 'Onde mão, roda, encaixe e ponta encostam. Nada atravessa, nada flutua.');
  const caio: Look = { ...lookDoElenco('caio', 'rua'), cabeca: 'nada', apoio: 'cadeira' };
  const antonio: Look = { ...lookDoElenco('antonio', 'rua'), cabeca: 'nada', apoio: 'bengala', maoD: 'bengala' };
  const theo: Look = { ...lookDoElenco('theo', 'esporte'), protese: 'haste-d', baixo: 'bermuda' };
  const bia: Look = { ...lookDoElenco('bia', 'esporte'), protese: 'lamina-e', baixo: 'short', cabeca: 'nada' };
  const vazia: Celula = { x: 0, y: 0, w: 0, h: 0, look: caio };
  const L: { c: Celula; nome: string }[] = [
    { c: { ...vazia, look: caio, pose: ANIM.sentado, t: 0.4, yaw: -40, folga: 0.95 }, nome: 'cadeira · a mão fechada no aro de empurrar' },
    { c: { ...vazia, look: caio, pose: ANIM.sentado, t: 0.4, yaw: 150, folga: 0.95 }, nome: 'cadeira · de costas: encosto, manopla, eixo' },
    { c: { ...vazia, look: theo, pose: ANIM.respirar, t: 0.4, yaw: -55, folga: 0.95 }, nome: 'haste · manga, encaixe, adaptador, tênis' },
    { c: { ...vazia, look: bia, pose: ANIM.correr, t: 0.35, yaw: 70 }, nome: 'lâmina · correndo (a pose de sempre)' },
    { c: { ...vazia, look: antonio, pose: ANIM.bengala, t: 0.4, yaw: 28, folga: 0.95 }, nome: 'bengala · a mão abaixo do gancho' },
    { c: { ...vazia, look: { ...caio, apoio: 'nada' }, pose: ANIM.sentado, t: 0.4, yaw: 20, folga: 1.0 }, nome: 'a pose sentada sem a cadeira (banco, sofá)' },
  ];
  L.forEach((q, i) => {
    const x = 36 + (i % 2) * 510,
      y = 150 + Math.floor(i / 2) * 590;
    cards.push({ x, y, w: 498, h: 578 });
    celulas.push({ ...q.c, x: x + 4, y: y + 4, w: 490, h: 528 });
    rotulos.push({ x: x + 22, y: y + 540, w: 460, texto: q.nome, tam: 18, peso: 800 });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ composição

export type FolhaCTProps = { folha?: 'tipos' | 'idades' | 'inclusao' | 'detalhes' };

export const FolhaCorpoTipos: React.FC<FolhaCTProps> = ({ folha = 'tipos' }) => {
  const { width, height } = useVideoConfig();
  const [f] = useState(() => (folha === 'detalhes' ? folhaDetalhes() : folha === 'idades' ? folhaIdades() : folha === 'inclusao' ? folhaInclusao() : folhaTipos()));
  return <Tela W={width} H={height} folha={f} chave={folha} />;
};

export type { Pose3D };
