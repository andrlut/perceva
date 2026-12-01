// Folhas da frente "rosto montável": biblioteca de peças, 12 rostos montados, expressões por
// parâmetro e o mock do editor no celular. Usa a infraestrutura de Folha.tsx (células 3D + cartões + rótulos).
import React, { useState } from 'react';
import { useVideoConfig } from 'remotion';
import { BASE, COR, Tela, titulo, type Card, type Celula, type Folha, type Rotulo } from './Folha';
import { BOCAS, CORPOS, FORMAS, NARIZES, OCULOS, OLHOS, SOBRANCELHAS, poseRepouso, type Look, type Pose3D, type RostoMontado } from './motor';

const comEx = (e: string): Pose3D => {
  const p = poseRepouso() as unknown as Record<string, unknown>;
  p.ex = e;
  return p as unknown as Pose3D;
};

/** o modelo das peças: neutro, pele média-clara (as peças escuras leem), cabelo curto */
const MODELO: Look = { ...BASE, pele: '#e8b48f', cabelo: 'chanel', corCabelo: '#4a2c1a', olhos: '#5a3a22', corCima: COR.oficio, corCima2: COR.oficio, expr: 'ok' };
const comRosto = (l: Look, r: RostoMontado, extra: Partial<Look> = {}): Look => ({ ...l, ...extra, rosto: { ...(l.rosto ?? {}), ...r } });

// ------------------------------------------------------------------ folha: peças

type Item = { nome: string; look: Look; pose?: Pose3D };

function folhaPecas(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Peças do rosto', 'Cada faixa troca SÓ uma peça na mesma pessoa. Geometria + textura, tudo em código.');
  let y = 146;
  const X0 = 36,
    W = 1008;
  /** uma faixa: título, N células numa ou duas fileiras, nome embaixo de cada uma */
  const faixa = (nome: string, itens: Item[], o: { enq: 'cabeca' | 'rosto'; ch: number; yaw?: number; cols?: number; folga?: number; silh?: number; mira?: number }) => {
    const cols = o.cols ?? itens.length;
    const rows = Math.ceil(itens.length / cols);
    const cw = Math.floor((W - 24) / cols);
    const h = 36 + rows * (o.ch + 24) + 6 + (o.silh ? o.silh + 6 : 0);
    if (o.silh)
      // a régua do revisor: só a silhueta chapada (as formas se separam sem rosto?)
      itens.forEach((it, i) => {
        const x = X0 + 12 + i * cw,
          yy = y + 36 + o.ch + 24;
        celulas.push({ x: x + 4, y: yy, w: cw - 8, h: o.silh!, look: it.look, pose: comEx('ok'), enquadre: o.enq, yaw: 0, ss: 2, folga: o.folga ?? 1, sombra: false, silhueta: true });
      });
    cards.push({ x: X0, y, w: W, h });
    rotulos.push({ x: X0 + 22, y: y + 9, w: 960, texto: nome, tam: 19, peso: 800 });
    itens.forEach((it, i) => {
      const c = i % cols,
        r = Math.floor(i / cols);
      const x = X0 + 12 + c * cw,
        yy = y + 36 + r * (o.ch + 24);
      cards.push({ x: x + 4, y: yy, w: cw - 8, h: o.ch, cor: '#ffffff', r: 14 });
      celulas.push({ x: x + 4, y: yy, w: cw - 8, h: o.ch, look: it.look, pose: it.pose ?? comEx('ok'), enquadre: o.enq, yaw: o.yaw ?? 0, ss: 3, folga: o.folga ?? 1, sombra: false, sobra: o.mira ?? 0 });
      rotulos.push({ x: x + cw / 2, y: yy + o.ch + 2, w: cw, texto: it.nome, tam: 14, peso: 700, alinha: 'center', cor: '#4a4172' });
    });
    y += h + 10;
  };
  // 1 · formatos de cabeça (cabelo raspado: a silhueta aparece)
  const careca: Look = { ...MODELO, cabelo: 'fade', corCabelo: '#2a1a12' };
  faixa(
    'Formato da cabeça · 7 — e só a silhueta, embaixo',
    Object.entries(FORMAS).map(([id, f]) => ({ nome: f.nome, look: comRosto(careca, { forma: id }) })),
    { enq: 'cabeca', ch: 170, folga: 1.05, silh: 104 },
  );
  // 2 · olhos (duas fileiras)
  faixa(
    'Olhos · 10',
    Object.entries(OLHOS).map(([id, d]) => ({ nome: d.nome, look: comRosto(MODELO, { olho: { tipo: id } }) })),
    { enq: 'rosto', ch: 104, cols: 5, folga: 0.78, mira: 0.05 },
  );
  // 3 · sobrancelhas
  faixa(
    'Sobrancelhas · 7',
    Object.entries(SOBRANCELHAS).map(([id, d]) => ({ nome: d.nome, look: comRosto(MODELO, { sobr: { tipo: id } }) })),
    { enq: 'rosto', ch: 100, folga: 0.62, mira: 0.11 },
  );
  // 4 · nariz (3/4: a geometria aparece)
  faixa(
    'Nariz · 8 (6 de geometria, 2 só desenho)',
    Object.entries(NARIZES).map(([id, d]) => ({ nome: d.nome, look: comRosto(MODELO, { nariz: { tipo: id } }) })),
    { enq: 'rosto', ch: 104, yaw: 30, folga: 0.78, mira: -0.03 },
  );
  // 5 · boca em repouso
  faixa(
    'Boca em repouso · 8',
    Object.entries(BOCAS).map(([id, d]) => ({ nome: d.nome, look: comRosto(MODELO, { boca: { tipo: id } }) })),
    { enq: 'rosto', ch: 100, folga: 0.6, mira: -0.045 },
  );
  // 6 · óculos
  faixa(
    'Óculos · 8 armações',
    Object.entries(OCULOS).map(([id, d]) => ({ nome: d.nome, look: comRosto(MODELO, { oculos: { tipo: id } }) })),
    { enq: 'cabeca', ch: 118, yaw: 20 },
  );
  // 7 · extras
  const extras: Item[] = [
    { nome: 'sardas', look: comRosto(MODELO, { sardas: 0.8 }) },
    { nome: 'pinta', look: comRosto(MODELO, { pinta: 'boca' }) },
    { nome: 'bochecha', look: comRosto(MODELO, { bochecha: 0.7 }) },
    { nome: 'ruguinhas', look: comRosto(MODELO, { rugas: 0.9 }) },
    { nome: 'barba rala', look: { ...MODELO, cabelo: 'fade', barba: 'rala' } },
    { nome: 'barba cheia', look: { ...MODELO, cabelo: 'fade', barba: 'cheia' } },
    { nome: 'bigode', look: { ...MODELO, cabelo: 'fade', barba: 'bigode' } },
    { nome: 'cavanhaque', look: { ...MODELO, cabelo: 'fade', barba: 'cavanhaque' } },
  ];
  faixa('Extras · 8', extras, { enq: 'rosto', ch: 104, folga: 0.85, mira: -0.04 });
  // 8 · réguas (no olho): −1 e +1 de cada
  const reguas: Item[] = [
    { nome: 'tamanho −', look: comRosto(MODELO, { olho: { tipo: 'grande', tam: -1 } }) },
    { nome: 'tamanho +', look: comRosto(MODELO, { olho: { tipo: 'grande', tam: 1 } }) },
    { nome: 'altura −', look: comRosto(MODELO, { olho: { tipo: 'grande', alt: -1 } }) },
    { nome: 'altura +', look: comRosto(MODELO, { olho: { tipo: 'grande', alt: 1 } }) },
    { nome: 'distância −', look: comRosto(MODELO, { olho: { tipo: 'grande', dist: -1 } }) },
    { nome: 'distância +', look: comRosto(MODELO, { olho: { tipo: 'grande', dist: 1 } }) },
    { nome: 'rotação −', look: comRosto(MODELO, { olho: { tipo: 'grande', rot: -1 } }) },
    { nome: 'rotação +', look: comRosto(MODELO, { olho: { tipo: 'grande', rot: 1 } }) },
  ];
  faixa('Réguas (no olho grande): tamanho, altura, distância, rotação', reguas, { enq: 'rosto', ch: 100, folga: 0.85, mira: 0.03 });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: 12 rostos

const FEM = { ...CORPOS.medio, busto: 0.36, quadril: 0.66, ombro: 0.38 };
type Pessoa12 = { nome: string; look: Look };
const P = (nome: string, l: Partial<Look>, r: RostoMontado): Pessoa12 => ({ nome, look: { ...BASE, cima: 'camiseta', ...l, corCima2: l.corCima2 ?? l.corCima, rosto: r } as Look });

export const DOZE: Pessoa12[] = [
  P('Ana', { pele: '#f6d3b8', cabelo: 'longo', corCabelo: '#b4532a', olhos: '#3f7a4a', corCima: COR.saude, corpo: FEM }, { forma: 'oval', olho: { tipo: 'amendoa' }, sobr: { tipo: 'arco' }, nariz: { tipo: 'pontudo', tam: -0.3 }, boca: { tipo: 'labios' }, sardas: 0.8 }),
  P('Bruno', { pele: '#7a4a2c', cabelo: 'fade', corCabelo: '#1d1310', olhos: '#2a1810', corCima: COR.marinho, barba: 'cheia' }, { forma: 'quadrada', olho: { tipo: 'redondo', tam: -0.3 }, sobr: { tipo: 'grossa' }, nariz: { tipo: 'largo' }, boca: { tipo: 'reta' } }),
  P('Carla', { pele: '#c98c63', cabelo: 'chanel', corCabelo: '#2a1a12', olhos: '#3b2416', corCima: COR.mente, corpo: FEM, brinco: 'ponto' }, { forma: 'coracao', olho: { tipo: 'cilios' }, sobr: { tipo: 'fina' }, nariz: { tipo: 'botao' }, boca: { tipo: 'sorriso' }, oculos: { tipo: 'gatinho' } }),
  P('Davi', { pele: '#e8b48f', cabelo: 'cacheado', corCabelo: '#5a3420', olhos: '#3b2416', corCima: COR.prosperidade }, { forma: 'larga', olho: { tipo: 'botao', dist: 0.3 }, sobr: { tipo: 'curta' }, nariz: { tipo: 'bolinha' }, boca: { tipo: 'onda' }, bochecha: 0.5 }),
  P('Elisa', { pele: '#a86a45', cabelo: 'black', corCabelo: '#1d1310', olhos: '#2a1810', corCima: COR.vinculos, corpo: FEM, brinco: 'argola' }, { forma: 'bochechuda', olho: { tipo: 'sorridente' }, sobr: { tipo: 'arco' }, nariz: { tipo: 'arrebitado' }, boca: { tipo: 'dentinho' }, bochecha: 0.55 }),
  P('Fábio', { pele: '#f0c8a8', cabelo: 'ondulado', corCabelo: '#8a7a6a', olhos: '#4a6a8a', cima: 'camisa', corCima: COR.grafite, barba: 'bigode' }, { forma: 'comprida', olho: { tipo: 'sonolento' }, sobr: { tipo: 'reta', rot: -0.3 }, nariz: { tipo: 'comprido' }, boca: { tipo: 'travessa' }, rugas: 0.5, oculos: { tipo: 'quadrado' } }),
  P('Gabi', { pele: '#5e3824', cabelo: 'trancas', corCabelo: '#2a1a14', olhos: '#2a1810', corCima: COR.corpo, corpo: FEM, brinco: 'argola' }, { forma: 'oval', olho: { tipo: 'delineado' }, sobr: { tipo: 'angulada' }, nariz: { tipo: 'traco' }, boca: { tipo: 'labios' } }),
  P('Hugo', { pele: '#c98c63', cabelo: 'curto', corCabelo: '#3b2416', olhos: '#3b2416', corCima: COR.oficio, barba: 'cavanhaque' }, { forma: 'quadrada', olho: { tipo: 'quadradinho' }, sobr: { tipo: 'cheia' }, nariz: { tipo: 'largo' }, boca: { tipo: 'larga' } }),
  P('Íris', { pele: '#f6d3b8', cabelo: 'rabo', corCabelo: '#d9b26a', olhos: '#2d5d9b', corCima: COR.saude, corpo: FEM }, { forma: 'coracao', olho: { tipo: 'grande' }, sobr: { tipo: 'arco' }, nariz: { tipo: 'pontinhos' }, boca: { tipo: 'pequena' }, pinta: 'boca', oculos: { tipo: 'redondo' } }),
  P('Seu João', { pele: '#e8b48f', cabelo: 'calvo', corCabelo: '#d6d6de', olhos: '#4a6a8a', cima: 'camisa', corCima: COR.cinza, barba: 'bigode' }, { forma: 'larga', olho: { tipo: 'redondo', tam: -0.4 }, sobr: { tipo: 'cheia' }, nariz: { tipo: 'botao', tam: 0.6 }, boca: { tipo: 'reta' }, rugas: 1, oculos: { tipo: 'meioaro' } }),
  P('Kátia', { pele: '#7a4a2c', cabelo: 'coque', corCabelo: '#2a1a12', olhos: '#3b2416', corCima: COR.violeta, corpo: FEM }, { forma: 'redonda', olho: { tipo: 'cilios', tam: -0.2 }, sobr: { tipo: 'curta' }, nariz: { tipo: 'bolinha' }, boca: { tipo: 'sorriso' }, sardas: 0.6, oculos: { tipo: 'grandao' } }),
  P('Lia', { pele: '#a86a45', cabelo: 'longo', corCabelo: '#2a1a14', olhos: '#3b2416', corCima: COR.oficio, corpo: FEM }, { forma: 'oval', olho: { tipo: 'pontinho', tam: 0.7, dist: 0.2 }, sobr: { tipo: 'reta', tam: -0.3 }, nariz: { tipo: 'traco' }, boca: { tipo: 'pequena', tam: 0.3 }, bochecha: 0.6 }),
];

const receita = (r: RostoMontado) =>
  [FORMAS[r.forma ?? 'redonda']?.nome, OLHOS[r.olho?.tipo ?? 'grande']?.nome, SOBRANCELHAS[r.sobr?.tipo ?? 'reta']?.nome, NARIZES[r.nariz?.tipo ?? 'botao']?.nome, BOCAS[r.boca?.tipo ?? 'sorriso']?.nome].join(' · ');

function folhaRostos(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('12 rostos, só com peças', 'Cabeça · olho · sobrancelha · nariz · boca (+ óculos e extras). No canto, o mesmo rosto a 72 px.');
  const x0 = 36,
    y0 = 146,
    cw = 328,
    ch = 432,
    gx = 12,
    gy = 10;
  DOZE.forEach((p, i) => {
    const col = i % 3,
      row = Math.floor(i / 3);
    const x = x0 + col * (cw + gx),
      y = y0 + row * (ch + gy);
    cards.push({ x, y, w: cw, h: ch });
    celulas.push({ x: x + 4, y: y + 6, w: cw - 8, h: ch - 82, look: p.look, pose: comEx('ok'), enquadre: 'busto', yaw: 12, sombra: false, ss: 2 });
    rotulos.push({ x: x + 18, y: y + ch - 74, w: cw - 36, texto: p.nome, tam: 24, peso: 800, fonte: 'Fraunces' });
    rotulos.push({ x: x + 18, y: y + ch - 42, w: cw - 30, texto: receita(p.look.rosto ?? {}), tam: 13, peso: 600, cor: '#5a4f8a' });
    // 72 px, no canto
    cards.push({ x: x + cw - 90, y: y + 10, w: 80, h: 80, cor: '#ffffff', r: 40 });
    cards.push({ x: x + cw - 88, y: y + 12, w: 76, h: 76, cor: '#efeaff', r: 38 });
    celulas.push({ x: x + cw - 86, y: y + 14, w: 72, h: 72, look: p.look, pose: comEx('ok'), enquadre: 'rosto', yaw: 8, sombra: false, ss: 3, folga: 1.3, circulo: true });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: expressões

const EXS: { id: string; nome: string }[] = [
  { id: 'ok', nome: 'neutro' },
  { id: 'feliz', nome: 'feliz' },
  { id: 'triste', nome: 'triste' },
  { id: 'surpreso', nome: 'surpresa' },
  { id: 'piscar', nome: 'piscar' },
  { id: 'bravo', nome: 'bravo' },
];

function folhaExpressoes(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Expressão por parâmetro', 'Nada desenhado à mão: pálpebra, sobrancelha e boca valem pra QUALQUER peça. Embaixo, a 72 px.');
  const linhas: { rot: string; look: Look }[] = [
    { rot: 'olho grande · sobrancelha reta · boca sorriso', look: { ...BASE, pele: '#a86a45', cabelo: 'coque', corCabelo: '#2C1A12', olhos: '#3b2416', corCima: COR.vinculos, corCima2: COR.vinculos, corpo: FEM, rosto: { olho: { tipo: 'grande' }, sobr: { tipo: 'reta' }, boca: { tipo: 'sorriso' } } } },
    { rot: 'olho amêndoa · sobrancelha arco · boca lábios · cabeça oval', look: { ...BASE, pele: '#f6d3b8', cabelo: 'chanel', corCabelo: '#b4532a', olhos: '#3f7a4a', corCima: COR.saude, corCima2: COR.saude, corpo: FEM, rosto: { forma: 'oval', olho: { tipo: 'amendoa' }, sobr: { tipo: 'arco' }, boca: { tipo: 'labios' }, sardas: 0.6 } } },
    { rot: 'olho botão · sobrancelha curta · boca onda · cabeça bochechuda', look: { ...BASE, pele: '#e8b48f', cabelo: 'cacheado', corCabelo: '#5a3420', olhos: '#3b2416', corCima: COR.prosperidade, corCima2: COR.prosperidade, rosto: { forma: 'bochechuda', olho: { tipo: 'botao' }, sobr: { tipo: 'curta' }, nariz: { tipo: 'bolinha' }, boca: { tipo: 'onda', alt: -0.35 } } } },
    { rot: 'olho cílios · sobrancelha fina · boca dentinho · cabeça coração · óculos redondo', look: { ...BASE, pele: '#c98c63', cabelo: 'rabo', corCabelo: '#3b2416', olhos: '#5a3a22', corCima: COR.mente, corCima2: COR.mente, corpo: FEM, rosto: { forma: 'coracao', olho: { tipo: 'cilios' }, sobr: { tipo: 'fina' }, nariz: { tipo: 'pontinhos' }, boca: { tipo: 'dentinho' }, oculos: { tipo: 'redondo' } } } },
    { rot: 'olho sonolento · sobrancelha grossa · boca reta · cabeça quadrada · bigode', look: { ...BASE, pele: '#5e3824', cabelo: 'fade', corCabelo: '#1d1310', olhos: '#2a1810', corCima: COR.oficio, corCima2: COR.oficio, barba: 'bigode', rosto: { forma: 'quadrada', olho: { tipo: 'sonolento' }, sobr: { tipo: 'grossa' }, nariz: { tipo: 'largo' }, boca: { tipo: 'reta' } } } },
  ];
  const x0 = 36,
    cw = 164,
    cx0 = x0 + 12;
  EXS.forEach((e, j) => rotulos.push({ x: cx0 + j * cw + cw / 2, y: 132, w: cw, texto: e.nome, tam: 24, peso: 800, cor: '#ffffff', alinha: 'center', fonte: 'Fraunces' }));
  let y = 178;
  const chC = 204;
  linhas.forEach((l) => {
    const h = 32 + chC + 6 + 84 + 8;
    cards.push({ x: x0, y, w: 1008, h });
    rotulos.push({ x: x0 + 20, y: y + 8, w: 960, texto: l.rot, tam: 16, peso: 800 });
    EXS.forEach((e, j) => {
      const x = cx0 + j * cw;
      celulas.push({ x: x + 2, y: y + 32, w: cw - 4, h: chC, look: l.look, pose: comEx(e.id), enquadre: 'rosto', yaw: 8, ss: 2, sombra: false, folga: 1.0, sobra: -0.015 });
      const xc = x + cw / 2;
      cards.push({ x: xc - 40, y: y + 32 + chC + 6, w: 80, h: 80, cor: '#ffffff', r: 40 });
      celulas.push({ x: xc - 36, y: y + 32 + chC + 10, w: 72, h: 72, look: l.look, pose: comEx(e.id), enquadre: 'rosto', yaw: 8, ss: 3, sombra: false, folga: 1.3, circulo: true });
    });
    y += h + 10;
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: editor (mock do celular)

const UI = { bg: '#0A0E26', sup: '#1A1F44', sup2: '#232958', sup3: '#2D3470', violeta: '#7B5CFF', violeta2: '#9B82FF', hi: '#F2F3FF', mid: '#9AA0D4', dim: '#6E74A8', ouro: '#FFC83D', ouroTinta: '#3D2A00' };

function folhaEditor(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = [];
  const quem: Look = {
    ...DOZE[0].look,
    rosto: { ...DOZE[0].look.rosto, olho: { tipo: 'amendoa', tam: 0.3, alt: 0, dist: -0.2, rot: 0.2 } },
  };
  // barra de cima
  cards.push({ x: 36, y: 44, w: 72, h: 72, cor: UI.sup2, r: 36 });
  rotulos.push({ x: 72, y: 46, w: 72, texto: '‹', tam: 54, peso: 700, cor: UI.hi, alinha: 'center' });
  rotulos.push({ x: 540, y: 56, w: 600, texto: 'Seu rosto', tam: 38, peso: 600, cor: UI.hi, alinha: 'center', fonte: 'Fraunces' });
  cards.push({ x: 870, y: 48, w: 174, h: 64, cor: UI.ouro, r: 32 });
  rotulos.push({ x: 957, y: 63, w: 174, texto: 'Pronto', tam: 26, peso: 800, cor: UI.ouroTinta, alinha: 'center' });
  // palco
  cards.push({ x: 36, y: 140, w: 1008, h: 640, cor: UI.sup, r: 40 });
  cards.push({ x: 215, y: 170, w: 650, h: 650, cor: 'rgba(123,92,255,0.16)', r: 325 });
  cards.push({ x: 305, y: 260, w: 470, h: 470, cor: 'rgba(155,130,255,0.14)', r: 235 });
  celulas.push({ x: 120, y: 150, w: 840, h: 630, look: quem, pose: comEx('ok'), enquadre: 'busto', yaw: 14, sombra: false, ss: 1, folga: 0.94 });
  // a moldura de baixo do palco corta o busto (a célula termina rente à borda)
  cards.push({ x: 36, y: 780, w: 1008, h: 140, cor: UI.sup2, r: 30 });
  // as expressões do rosto montado (prévia): tocar troca a cara do boneco grande
  EXS.forEach((e, j) => {
    const xc = 120 + j * 168;
    const sel = j === 0;
    cards.push({ x: xc - 46, y: 794, w: 92, h: 92, cor: sel ? UI.violeta : UI.sup3, r: 46 });
    cards.push({ x: xc - 41, y: 799, w: 82, h: 82, cor: '#efeaff', r: 41 });
    rotulos.push({ x: xc, y: 889, w: 160, texto: e.nome, tam: 16, peso: 800, cor: sel ? '#ffffff' : UI.mid, alinha: 'center' });
    celulas.push({ x: xc - 38, y: 802, w: 76, h: 76, look: quem, pose: comEx(e.id), enquadre: 'rosto', yaw: 8, ss: 3, sombra: false, folga: 1.3, circulo: true });
  });
  // abas de categoria (rolam pro lado)
  const abas = ['Cabeça', 'Olhos', 'Sobrancelha', 'Nariz', 'Boca', 'Óculos', 'Extras'];
  let ax = 36;
  abas.forEach((a) => {
    const w = 34 + a.length * 14;
    const sel = a === 'Olhos';
    cards.push({ x: ax, y: 936, w, h: 58, cor: sel ? UI.violeta : UI.sup2, r: 29 });
    rotulos.push({ x: ax + w / 2, y: 950, w, texto: a, tam: 22, peso: 800, cor: sel ? '#ffffff' : UI.mid, alinha: 'center' });
    ax += w + 12;
  });
  // grade de peças (o rosto DELA com cada olho)
  const ids = Object.keys(OLHOS);
  const gw = 192,
    gh = 164,
    gx0 = 36;
  ids.forEach((id, i) => {
    const c = i % 5,
      r = Math.floor(i / 5);
    const x = gx0 + c * (gw + 12),
      y = 1012 + r * (gh + 12);
    const sel = id === 'amendoa';
    if (sel) cards.push({ x: x - 5, y: y - 5, w: gw + 10, h: gh + 10, cor: UI.violeta, r: 26 });
    cards.push({ x, y, w: gw, h: gh, cor: '#efeaff', r: 22 });
    celulas.push({ x: x + 2, y: y + 2, w: gw - 4, h: gh - 30, look: { ...quem, rosto: { ...quem.rosto, olho: { tipo: id } } }, pose: comEx('ok'), enquadre: 'rosto', yaw: 0, ss: 3, sombra: false, folga: 0.8, sobra: 0.05 });
    rotulos.push({ x: x + gw / 2, y: y + gh - 30, w: gw, texto: OLHOS[id].nome, tam: 17, peso: 800, cor: sel ? UI.violeta : '#4a4172', alinha: 'center' });
    if (sel) {
      cards.push({ x: x + gw - 34, y: y + gh - 30, w: 26, h: 26, cor: UI.violeta, r: 13 });
      rotulos.push({ x: x + gw - 21, y: y + gh - 29, w: 26, texto: '✓', tam: 16, peso: 800, cor: '#ffffff', alinha: 'center' });
    }
  });
  // réguas
  const reguas: { nome: string; v: number }[] = [
    { nome: 'Tamanho', v: 0.3 },
    { nome: 'Altura', v: 0 },
    { nome: 'Distância', v: -0.2 },
    { nome: 'Rotação', v: 0.2 },
  ];
  cards.push({ x: 36, y: 1372, w: 1008, h: 330, cor: UI.sup, r: 30 });
  reguas.forEach((rg, i) => {
    const y = 1398 + i * 74;
    rotulos.push({ x: 66, y: y + 6, w: 200, texto: rg.nome, tam: 24, peso: 700, cor: UI.hi });
    const tx = 270,
      tw = 640;
    cards.push({ x: tx, y: y + 18, w: tw, h: 10, cor: UI.sup3, r: 5 });
    const kx = tx + ((rg.v + 1) / 2) * tw;
    const meio = tx + tw / 2;
    if (Math.abs(kx - meio) > 1) cards.push({ x: Math.min(meio, kx), y: y + 18, w: Math.abs(kx - meio), h: 10, cor: UI.violeta, r: 5 });
    cards.push({ x: meio - 2, y: y + 10, w: 4, h: 26, cor: UI.dim, r: 2 });
    cards.push({ x: kx - 21, y: y + 2, w: 42, h: 42, cor: UI.violeta, r: 21 });
    cards.push({ x: kx - 15, y: y + 8, w: 30, h: 30, cor: '#ffffff', r: 15 });
    const txt = (rg.v > 0 ? '+' : rg.v < 0 ? '−' : '') + Math.round(Math.abs(rg.v) * 10);
    rotulos.push({ x: 1014, y: y + 6, w: 80, texto: txt, tam: 24, peso: 800, cor: UI.mid, alinha: 'right' });
  });
  // cor da íris
  cards.push({ x: 36, y: 1716, w: 1008, h: 160, cor: UI.sup, r: 30 });
  rotulos.push({ x: 66, y: 1736, w: 400, texto: 'Cor da íris', tam: 24, peso: 700, cor: UI.hi });
  const iris = ['#3b2416', '#5a3a22', '#7a5230', '#3f7a4a', '#2d5d9b', '#4a6a8a', '#6a4a8a', '#8a6a2a'];
  iris.forEach((c, i) => {
    const x = 66 + i * 118;
    if (c === '#3f7a4a') cards.push({ x: x - 6, y: 1782, w: 72, h: 72, cor: UI.violeta, r: 36 });
    cards.push({ x: x - 2, y: 1786, w: 64, h: 64, cor: '#ffffff', r: 32 });
    cards.push({ x: x + 4, y: 1792, w: 52, h: 52, cor: c, r: 26 });
  });
  return { fundo: UI.bg, cards, celulas, rotulos };
}

// ------------------------------------------------------------------ composição

// ------------------------------------------------------------------ folha: compatibilidade (formato × cabelo/chapéu/óculos)

function folhaCompat(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Formato × cabelo, chapéu e óculos', 'A deformação vale pra tudo o que é filho da cabeça: nada atravessa, nada boia. De 3/4.');
  const linhas: { rot: string; l: Partial<Look>; r?: RostoMontado }[] = [
    { rot: 'boné + curto', l: { cabelo: 'curto', cabeca: 'bone', corChapeu: COR.violeta } },
    { rot: 'gorro + rabo', l: { cabelo: 'rabo', cabeca: 'gorro', corChapeu: COR.saude, corCabelo: '#d9b26a' } },
    { rot: 'chapéu + longo', l: { cabelo: 'longo', cabeca: 'chapeu', corChapeu: '#c9a46a', corCabelo: '#7a4a24' } },
    { rot: 'fone + black', l: { cabelo: 'black', cabeca: 'fone', corChapeu: COR.oficio, corCabelo: '#1d1310', pele: '#7a4a2c' } },
    { rot: 'óculos quadrado + chanel + barba', l: { cabelo: 'chanel', corCabelo: '#3b2416', barba: 'cheia' }, r: { oculos: { tipo: 'quadrado' } } },
  ];
  const ids = Object.keys(FORMAS);
  const cw = 140,
    x0 = 36 + 6;
  ids.forEach((id, j) => rotulos.push({ x: x0 + j * cw + cw / 2, y: 136, w: cw, texto: FORMAS[id].nome, tam: 17, peso: 800, cor: '#ffffff', alinha: 'center' }));
  let y = 170;
  const ch = 236;
  linhas.forEach((ln) => {
    cards.push({ x: 36, y, w: 1008, h: ch + 40 });
    rotulos.push({ x: 56, y: y + 8, w: 900, texto: ln.rot, tam: 16, peso: 800 });
    ids.forEach((id, j) => {
      const look = comRosto({ ...MODELO, ...ln.l } as Look, { ...(ln.r ?? {}), forma: id });
      celulas.push({ x: x0 + j * cw, y: y + 30, w: cw - 4, h: ch, look, pose: comEx('ok'), enquadre: 'rosto', yaw: 30, ss: 3, sombra: false, folga: 1.55 });
    });
    y += ch + 44;
  });
  // de frente também (o boné de frente é o caso difícil)
  cards.push({ x: 36, y, w: 1008, h: ch + 40 });
  rotulos.push({ x: 56, y: y + 8, w: 900, texto: 'boné de frente', tam: 16, peso: 800 });
  ids.forEach((id, j) => {
    const look = comRosto({ ...MODELO, cabelo: 'curto', cabeca: 'bone', corChapeu: COR.violeta } as Look, { forma: id });
    celulas.push({ x: x0 + j * cw, y: y + 30, w: cw - 4, h: ch, look, pose: comEx('ok'), enquadre: 'rosto', yaw: 0, ss: 3, sombra: false, folga: 1.55 });
  });
  return { cards, celulas, rotulos };
}

export type RostoProps = { folha?: 'pecas' | 'rostos' | 'expressoes' | 'editor' | 'compat' };

export const RostoFolha: React.FC<RostoProps> = ({ folha = 'pecas' }) => {
  const { width, height } = useVideoConfig();
  const [f] = useState(() => (folha === 'rostos' ? folhaRostos() : folha === 'expressoes' ? folhaExpressoes() : folha === 'editor' ? folhaEditor() : folha === 'compat' ? folhaCompat() : folhaPecas()));
  return <Tela W={width} H={height} folha={f} chave={folha} />;
};
