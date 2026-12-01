// Frente "cabeça redonda (polido)": o QUADRO PADRÃO (comparação entre frentes), a folha de rosto e a
// folha de luz. Tudo em cima do motor desta pasta; `acab` no Look escolhe o acabamento (luz, rampa,
// material, contorno, rosto) — 'atual' reproduz o motor de antes, 'polido' é a proposta.
import React, { useState } from 'react';
import { useVideoConfig } from 'remotion';
import { ANIM, lookDoElenco, poseRepouso, type Look, type Pose3D, type Prop } from './motor';
import { Tela, titulo, type Card, type Celula, type Folha, type Rotulo } from './Folha';

type Acab = NonNullable<Look['acab']>;
type Ctx = 'rua' | 'esporte' | 'casa' | 'trabalho';

const pessoa = (id: string, ctx: Ctx, acab: Acab): Look => ({ ...lookDoElenco(id, ctx), acab });

/** a pose com a expressão trocada (função de t, pra mola do cabelo continuar valendo) */
const comEx =
  (fn: (t: number) => Pose3D, e: string) =>
  (t: number): Pose3D => {
    const p = fn(t) as unknown as Record<string, unknown>;
    p.ex = e;
    return p as unknown as Pose3D;
  };
const repousoEx = (e: string): Pose3D => {
  const p = poseRepouso() as unknown as Record<string, unknown>;
  p.ex = e;
  return p as unknown as Pose3D;
};

const BRANCO = '#ffffff';
const COR_PESSOA: Record<string, string> = { bia: '#2EC4B6', caio: '#FF8A3D', celia: '#B07BFF', leo: '#3DBE7A', marina: '#7B5CFF', theo: '#4DD0FF', lucia: '#FF6B7A' };
/** fundo do avatar: a cor da pessoa bem clara (como no app) */
const fundoAvatar = (id: string) => {
  const c = COR_PESSOA[id] ?? '#7B5CFF';
  const n = parseInt(c.slice(1), 16);
  const r = (n >> 16) & 255,
    g = (n >> 8) & 255,
    b = n & 255;
  const m = (x: number) => Math.round(x + (255 - x) * 0.72);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
};

// ------------------------------------------------------------------ QUADRO PADRÃO

export function folhaQuadro(fase: 'antes' | 'depois'): Folha {
  const acab: Acab = fase === 'antes' ? 'atual' : 'polido';
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo(
      'Cabeça redonda · polido',
      fase === 'antes' ? 'ANTES — o motor de hoje, sem mudança. Mesmo quadro de todas as frentes.' : 'DEPOIS — luz com recorte, vinil, contorno limpo, rosto redesenhado e avatar no rosto.',
    );
  const x0 = 36,
    W = 1008;
  const faixa = (y: number, texto: string) => rotulos.push({ x: x0 + 4, y, w: 1000, texto, tam: 18, peso: 800, cor: '#d9d2ff' });
  const bia = pessoa('bia', 'esporte', acab);

  // ---- linha 1: corpo inteiro, todos na câmera da Bia
  const y1 = 158,
    h1 = 540,
    cw1 = 246,
    g1 = 8.66;
  faixa(y1 - 26, '1 · Corpo inteiro, mesma câmera (altura comparável)');
  const L1: { id: string; ctx: Ctx; nome: string }[] = [
    { id: 'bia', ctx: 'esporte', nome: 'Bia' },
    { id: 'caio', ctx: 'esporte', nome: 'Caio' },
    { id: 'celia', ctx: 'casa', nome: 'Dona Célia' },
    { id: 'leo', ctx: 'esporte', nome: 'Léo' },
  ];
  L1.forEach((p, i) => {
    const x = x0 + i * (cw1 + g1);
    cards.push({ x, y: y1, w: cw1, h: h1, r: 18 });
    celulas.push({ x: x + 2, y: y1 + 4, w: cw1 - 4, h: h1 - 46, look: pessoa(p.id, p.ctx, acab), pose: ANIM.respirar, t: 0.2, yaw: 16, maoD: 'nada', maoE: 'nada', escala: bia, ss: 2 });
    rotulos.push({ x: x + cw1 / 2, y: y1 + h1 - 38, w: cw1, texto: p.nome, tam: 20, peso: 800, alinha: 'center' });
  });

  // ---- linha 2: rosto da Bia em busto, 3 expressões
  const y2 = 738,
    h2 = 410,
    cw2 = 330,
    g2 = 9;
  faixa(y2 - 26, '2 · Rosto da Bia (busto): neutra, feliz, surpresa');
  const EX: { e: string; nome: string }[] = [
    { e: 'ok', nome: 'neutra (ok)' },
    { e: 'feliz', nome: 'feliz' },
    { e: 'surpreso', nome: 'surpresa' },
  ];
  EX.forEach((e, i) => {
    const x = x0 + i * (cw2 + g2);
    cards.push({ x, y: y2, w: cw2, h: h2, r: 18 });
    celulas.push({ x: x + 4, y: y2 + 4, w: cw2 - 8, h: h2 - 44, look: bia, pose: comEx(ANIM.respirar, e.e), t: 0.2, enquadre: 'busto', yaw: 12, maoD: 'nada', maoE: 'nada', ss: 2 });
    rotulos.push({ x: x + cw2 / 2, y: y2 + h2 - 36, w: cw2, texto: e.nome, tam: 19, peso: 800, alinha: 'center' });
  });

  // ---- linha 3: três ações
  const y3 = 1188,
    h3 = 410;
  faixa(y3 - 26, '3 · Ações: rosca, gole no copo, segurar a garrafa');
  const GOLE = 0.45 * 3.4;
  const A: { look: Look; pose: (t: number) => Pose3D; t: number; maoD: Prop; yaw: number; nome: string; sobra?: number }[] = [
    { look: pessoa('caio', 'esporte', acab), pose: ANIM.rosca, t: 0.95, maoD: 'halter', yaw: 16, nome: 'Caio · rosca' },
    { look: bia, pose: ANIM.beber, t: GOLE, maoD: 'copo', yaw: 30, nome: 'Bia · gole no copo', sobra: 0.12 },
    { look: pessoa('marina', 'rua', acab), pose: ANIM.respirar, t: 0.2, maoD: 'garrafa', yaw: 16, nome: 'Marina · garrafa' },
  ];
  A.forEach((a, i) => {
    const x = x0 + i * (cw2 + g2);
    cards.push({ x, y: y3, w: cw2, h: h3, r: 18 });
    celulas.push({ x: x + 4, y: y3 + 4, w: cw2 - 8, h: h3 - 44, look: a.look, pose: a.pose, t: a.t, maoD: a.maoD, maoE: 'nada', enquadre: 'meio', yaw: a.yaw, sobra: a.sobra ?? 0, ss: 2 });
    rotulos.push({ x: x + cw2 / 2, y: y3 + h3 - 36, w: cw2, texto: a.nome, tam: 19, peso: 800, alinha: 'center' });
  });

  // ---- linha 4: busto ~190 px + o avatar de 72 px (hoje: busto; depois: recortado no rosto)
  const y4 = 1638,
    h4 = 262;
  faixa(y4 - 26, fase === 'antes' ? '4 · Busto 190 px e avatar 72 px (hoje: o busto inteiro no círculo)' : '4 · Busto 190 px e avatar 72 px recortado no rosto');
  cards.push({ x: x0, y: y4, w: W, h: h4, r: 18 });
  const enqAv = fase === 'antes' ? ('busto' as const) : ('rosto' as const);
  const pAv = ANIM.respirar;
  celulas.push({ x: x0 + 16, y: y4 + 12, w: 200, h: 200, look: bia, pose: pAv, t: 0.2, enquadre: 'busto', yaw: 10, maoD: 'nada', maoE: 'nada', ss: 2 });
  rotulos.push({ x: x0 + 116, y: y4 + 218, w: 220, texto: 'busto 190 px', tam: 16, peso: 800, alinha: 'center' });
  // a Bia em 72 px, ao lado do busto
  const av = (id: string, ctx: Ctx, cx: number, cy: number, tam = 72) => {
    cards.push({ x: cx - tam / 2 - 4, y: cy - tam / 2 - 4, w: tam + 8, h: tam + 8, r: tam / 2 + 4, cor: BRANCO });
    celulas.push({ x: cx - tam / 2, y: cy - tam / 2, w: tam, h: tam, look: pessoa(id, ctx, acab), pose: pAv, t: 0.2, enquadre: enqAv, yaw: 10, maoD: 'nada', maoE: 'nada', ss: 4, circulo: fundoAvatar(id), sombra: false });
  };
  av('bia', 'esporte', x0 + 300, y4 + 112);
  rotulos.push({ x: x0 + 300, y: y4 + 160, w: 160, texto: 'Bia · 72 px', tam: 16, peso: 800, alinha: 'center' });
  // o elenco da linha 1 na mesma régua (lista do app)
  const lista: [string, Ctx, string][] = [
    ['caio', 'esporte', 'Caio'],
    ['celia', 'casa', 'Célia'],
    ['leo', 'esporte', 'Léo'],
    ['marina', 'rua', 'Marina'],
  ];
  lista.forEach(([id, ctx, nome], i) => {
    const cx = x0 + 470 + i * 132;
    av(id, ctx, cx, y4 + 112);
    rotulos.push({ x: cx, y: y4 + 160, w: 130, texto: nome, tam: 15, peso: 700, alinha: 'center', cor: '#4a4172' });
  });
  rotulos.push({ x: x0 + 404, y: y4 + 206, w: 580, texto: 'lista do app: círculo de 72 px', tam: 14, peso: 700, cor: '#8a7fb8' });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: ROSTO (4 pessoas × 3 expressões)

export function folhaRosto(): Folha {
  const acab: Acab = 'polido';
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Rosto · polido', 'Olho com aro e brilho, pálpebra em lua, sobrancelha em pincel, boca desenhada, sombra quente.');
  const x0 = 36,
    cw = 330,
    g = 9;
  const faixa = (y: number, texto: string) => rotulos.push({ x: x0 + 4, y, w: 1000, texto, tam: 18, peso: 800, cor: '#d9d2ff' });
  const P: { id: string; ctx: Ctx; nome: string }[] = [
    { id: 'bia', ctx: 'rua', nome: 'Bia · pele 6 (a mais escura)' },
    { id: 'lucia', ctx: 'rua', nome: 'Lúcia · pele 4' },
    { id: 'theo', ctx: 'casa', nome: 'Theo · pele 3, barba cheia' },
    { id: 'marina', ctx: 'rua', nome: 'Marina · pele 2' },
  ];
  const EX: [string, string][] = [
    ['ok', 'neutra'],
    ['feliz', 'feliz'],
    ['surpreso', 'surpresa'],
  ];
  const h = 300;
  P.forEach((p, r) => {
    const y = 160 + r * (h + 36);
    faixa(y - 26, p.nome);
    EX.forEach(([e, nome], i) => {
      const x = x0 + i * (cw + g);
      cards.push({ x, y, w: cw, h, r: 18 });
      celulas.push({ x: x + 4, y: y + 4, w: cw - 8, h: h - 38, look: pessoa(p.id, p.ctx, acab), pose: repousoEx(e), enquadre: 'cabeca', yaw: 14, ss: 2, folga: 1.02 });
      rotulos.push({ x: x + cw / 2, y: y + h - 32, w: cw, texto: nome, tam: 17, peso: 800, alinha: 'center' });
    });
  });
  // as seis peles a 72 px (mesma pessoa, mesmo rosto): a sombra quente e a bochecha resolvem em todas?
  const yS = 160 + 4 * (h + 36);
  faixa(yS - 26, 'As seis peles: cabeça e avatar de 72 px (mesma pessoa, só a pele muda)');
  cards.push({ x: x0, y: yS, w: 1008, h: 1900 - yS, r: 18 });
  const peles = ['#f6d3b8', '#e8b48f', '#c98c63', '#a86a45', '#7a4a2c', '#4e2e1c'];
  const base = pessoa('marina', 'rua', acab);
  peles.forEach((pl, i) => {
    const cx = x0 + 84 + i * 168;
    const look: Look = { ...base, pele: pl };
    celulas.push({ x: cx - 80, y: yS + 10, w: 160, h: 200, look, pose: repousoEx('ok'), enquadre: 'cabeca', yaw: 14, ss: 2 });
    cards.push({ x: cx - 40, y: yS + 226, w: 80, h: 80, r: 40, cor: BRANCO });
    celulas.push({ x: cx - 36, y: yS + 230, w: 72, h: 72, look, pose: repousoEx('ok'), enquadre: 'rosto', yaw: 10, ss: 4, circulo: fundoAvatar('marina'), sombra: false });
    rotulos.push({ x: cx, y: yS + 314, w: 160, texto: `pele ${i + 1}`, tam: 15, peso: 800, alinha: 'center', cor: '#4a4172' });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: LUZ (a mesma Bia em 4 acabamentos)

const SETUPS: { acab: Acab; nome: string; desc: string }[] = [
  { acab: 'atual', nome: 'A · hoje', desc: 'a luz de hoje: 3 luzes na rampa, rosto chapado, sem brilho' },
  { acab: 'polido', nome: 'B · polido (proposta)', desc: '1 luz + ambiente, sombra tingida, recorte lilás, vinil só na cabeça' },
  { acab: 'estudio', nome: 'C · estúdio claro', desc: 'sombra rasa e larga, vinil fosco, traço fino' },
  { acab: 'contraluz', nome: 'D · contraluz', desc: 'sombra funda violeta, recorte dourado, vinil forte, traço grosso' },
];

export function folhaLuz(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Luz e material', 'A mesma Bia em quatro acabamentos — pra escolher. Tudo é um objeto em motor/acabamento.ts.');
  const x0 = 36,
    cw = 498,
    ch = 862,
    g = 12;
  SETUPS.forEach((S, i) => {
    const col = i % 2,
      row = Math.floor(i / 2);
    const x = x0 + col * (cw + g),
      y = 150 + row * (ch + g);
    // a proposta ganha um filete dourado (o fundo do card é o mesmo de todos: a cor não engana)
    if (S.acab === 'polido') cards.push({ x: x - 4, y: y - 4, w: cw + 8, h: ch + 8, r: 24, cor: '#ffc83d' });
    cards.push({ x, y, w: cw, h: ch, r: 20 });
    const bia = pessoa('bia', 'esporte', S.acab);
    celulas.push({ x: x + 2, y: y + 66, w: 262, h: 650, look: bia, pose: ANIM.respirar, t: 0.2, yaw: 16, maoD: 'garrafa', maoE: 'nada', ss: 2, folga: 0.9 });
    celulas.push({ x: x + 262, y: y + 74, w: 232, h: 300, look: bia, pose: repousoEx('ok'), enquadre: 'cabeca', yaw: 22, ss: 2 });
    celulas.push({ x: x + 262, y: y + 380, w: 232, h: 300, look: pessoa('caio', 'esporte', S.acab), pose: ANIM.rosca, t: 0.95, maoD: 'halter', maoE: 'nada', enquadre: 'busto', yaw: 16, ss: 2, folga: 1.15 });
    // a 72 px: Bia, Caio, Célia e Marina (quatro peles)
    const L: [string, Ctx][] = [
      ['bia', 'esporte'],
      ['caio', 'esporte'],
      ['celia', 'casa'],
      ['marina', 'rua'],
    ];
    L.forEach(([id, ctx], k) => {
      const cx = x + 74 + k * 116,
        cy = y + ch - 92;
      cards.push({ x: cx - 40, y: cy - 40, w: 80, h: 80, r: 40, cor: BRANCO });
      celulas.push({ x: cx - 36, y: cy - 36, w: 72, h: 72, look: pessoa(id, ctx, S.acab), pose: repousoEx('ok'), enquadre: 'rosto', yaw: 10, ss: 4, circulo: fundoAvatar(id), sombra: false });
    });
    rotulos.push({ x: x + cw / 2, y: y + ch - 44, w: cw, texto: 'lista do app · 72 px', tam: 14, peso: 800, alinha: 'center', cor: '#4a4172' });
    rotulos.push({ x: x + 22, y: y + 14, w: cw - 44, texto: S.nome, tam: 24, peso: 800, fonte: 'Fraunces' });
    rotulos.push({ x: x + 22, y: y + 46, w: cw - 44, texto: S.desc, tam: 14, peso: 700, cor: '#5a5088' });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha de teste (depuração, não é entregável)

export function folhaTeste(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Teste', 'depuração');
  const base = pessoa('lucia', 'rua', 'polido');
  const L: Look[] = [base, { ...base, acab: 'atual' }, { ...base, cabelo: 'cacheado' }, { ...base, cabelo: 'cachinhos', corCabelo: '#E4E4EE' }];
  L.forEach((look, i) => {
    const x = 36 + (i % 2) * 510,
      y = 150 + Math.floor(i / 2) * 600;
    cards.push({ x, y, w: 498, h: 590 });
    celulas.push({ x: x + 4, y: y + 4, w: 490, h: 580, look, pose: repousoEx('ok'), enquadre: 'cabeca', yaw: 14, ss: 1 });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ composições

export type QuadroProps = { folha?: 'antes' | 'depois' | 'rosto' | 'luz' | 'teste' };

export const QuadroRedonda: React.FC<QuadroProps> = ({ folha = 'antes' }) => {
  const { width, height } = useVideoConfig();
  const [f] = useState(() => (folha === 'depois' ? folhaQuadro('depois') : folha === 'rosto' ? folhaRosto() : folha === 'luz' ? folhaLuz() : folha === 'teste' ? folhaTeste() : folhaQuadro('antes')));
  return <Tela W={width} H={height} folha={f} chave={folha} />;
};

export { repousoEx };
