// Frente "estilo anime em 3D" (2026-11-18): o QUADRO PADRÃO (comparação lado a lado entre as frentes)
// e as folhas próprias (rosto, cabelo). Tudo em cima do motor desta cópia (src/b3d-estilo-anime/).
//   AnimeQuadro  --props='{"anime":false}'  = antes (o motor como está)  ·  {"anime":true} = depois
//   AnimeRosto   close de 4 pessoas do elenco × 3 expressões
//   AnimeCabelo  6 penteados em mecha, de frente e de 3/4
import React, { useState } from 'react';
import { useVideoConfig } from 'remotion';
import { ANIM, lookDoElenco, poseRepouso, type Look, type Pose3D } from './motor';
import { COR, Tela, titulo, type Card, type Celula, type Folha, type Rotulo } from './Folha';

type Ctx = 'rua' | 'esporte' | 'casa' | 'trabalho';
/** o look da pessoa: o do motor como está (antes) ou o anime (depois) */
const pessoa = (anime: boolean, id: string, ctx: Ctx): Look => lookDoElenco(id, ctx, undefined, anime ? 'anime' : undefined);

const comEx = (e: string, base: Pose3D = ANIM.respirar(0.2)): Pose3D => {
  const p = { ...(base as unknown as Record<string, unknown>) };
  p.ex = e;
  return p as unknown as Pose3D;
};

const faixa = (rotulos: Rotulo[], x: number, y: number, texto: string) => rotulos.push({ x, y, w: 960, texto, tam: 19, peso: 800 });

// ------------------------------------------------------------------ quadro padrão

function quadro(anime: boolean): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Estilo: anime em 3D', anime ? 'Depois: olho grande com íris em gradiente, queixo fino, mechas pontudas, 4,8 cabeças.' : 'Antes: o motor como está (brinquedo de vinil, 4,0 cabeças).');
  const bia = pessoa(anime, 'bia', 'esporte');
  // (1) corpo inteiro, todos na câmera da Bia
  cards.push({ x: 36, y: 150, w: 1008, h: 552 });
  const fila: [string, Ctx, string][] = [
    ['bia', 'esporte', 'Bia'],
    ['caio', 'esporte', 'Caio'],
    ['celia', 'casa', 'Dona Célia'],
    ['leo', 'esporte', 'Léo'],
  ];
  fila.forEach(([id, ctx, nome], i) => {
    const x = 44 + i * 249;
    celulas.push({ x, y: 156, w: 244, h: 500, look: pessoa(anime, id, ctx), pose: ANIM.respirar, t: 0.2, yaw: 16, maoD: 'nada', maoE: 'nada', escala: bia, folga: 1.06 });
    rotulos.push({ x: x + 122, y: 662, w: 244, texto: nome, tam: 20, peso: 800, alinha: 'center' });
  });
  // (2) rosto da Bia em busto, 3 expressões
  cards.push({ x: 36, y: 720, w: 1008, h: 430 });
  faixa(rotulos, 60, 732, 'Rosto da Bia: neutra · feliz · surpresa');
  (
    [
      ['ok', 'neutra'],
      ['feliz', 'feliz'],
      ['surpreso', 'surpresa'],
    ] as const
  ).forEach(([e, nome], i) => {
    const x = 52 + i * 330;
    celulas.push({ x, y: 764, w: 320, h: 340, look: bia, pose: comEx(e), t: 0.2, enquadre: 'busto', yaw: 16, maoD: 'nada', maoE: 'nada', sombra: false });
    rotulos.push({ x: x + 160, y: 1110, w: 320, texto: nome, tam: 18, peso: 800, alinha: 'center' });
  });
  // (3) três ações
  cards.push({ x: 36, y: 1170, w: 1008, h: 430 });
  faixa(rotulos, 60, 1182, 'Ações: rosca · gole no copo · garrafa na mão');
  const acoes: { look: Look; pose: (t: number) => Pose3D; t: number; maoD: 'halter' | 'copo' | 'garrafa'; yaw: number; nome: string; sobra?: number }[] = [
    { look: pessoa(anime, 'caio', 'esporte'), pose: ANIM.rosca, t: 0.95, maoD: 'halter', yaw: 16, nome: 'Caio · rosca' },
    { look: bia, pose: ANIM.beber, t: 0.45 * 3.4, maoD: 'copo', yaw: 30, nome: 'Bia · gole', sobra: 0.12 },
    { look: pessoa(anime, 'marina', 'rua'), pose: ANIM.respirar, t: 0.2, maoD: 'garrafa', yaw: 16, nome: 'Marina · garrafa' },
  ];
  acoes.forEach((a, i) => {
    const x = 52 + i * 330;
    celulas.push({ x, y: 1212, w: 320, h: 342, look: a.look, pose: a.pose, t: a.t, enquadre: 'meio', yaw: a.yaw, maoD: a.maoD, maoE: 'nada', sobra: a.sobra ?? 0, sombra: false });
    rotulos.push({ x: x + 160, y: 1560, w: 320, texto: a.nome, tam: 18, peso: 800, alinha: 'center' });
  });
  // (4) no app: busto ~190 px + círculo de 72 px recortado no rosto
  cards.push({ x: 36, y: 1620, w: 1008, h: 280 });
  faixa(rotulos, 60, 1632, 'No app: busto 190 px · lista 72 px (no rosto)');
  celulas.push({ x: 120, y: 1666, w: 220, h: 190, look: bia, pose: ANIM.respirar, t: 0.2, enquadre: 'busto', yaw: 10, maoD: 'nada', maoE: 'nada', sombra: false, ss: 2 });
  rotulos.push({ x: 230, y: 1860, w: 240, texto: 'busto · 190 px', tam: 16, peso: 700, alinha: 'center', cor: '#4a4172' });
  cards.push({ x: 496, y: 1716, w: 88, h: 88, r: 44, cor: '#ffffff' });
  celulas.push({ x: 504, y: 1724, w: 72, h: 72, look: bia, pose: ANIM.respirar, t: 0.2, enquadre: 'rosto', yaw: 10, maoD: 'nada', maoE: 'nada', sombra: false, ss: 3, circulo: true });
  rotulos.push({ x: 540, y: 1860, w: 200, texto: 'lista · 72 px', tam: 16, peso: 700, alinha: 'center', cor: '#4a4172' });
  // o mesmo círculo, em tamanho real de lista com o vizinho (Caio, Célia, Léo)
  (['caio', 'celia', 'leo'] as const).forEach((id, i) => {
    const x = 690 + i * 112;
    const ctx: Ctx = id === 'celia' ? 'casa' : 'esporte';
    cards.push({ x: x - 8, y: 1716, w: 88, h: 88, r: 44, cor: '#ffffff' });
    celulas.push({ x, y: 1724, w: 72, h: 72, look: pessoa(anime, id, ctx), pose: ANIM.respirar, t: 0.2, enquadre: 'rosto', yaw: 10, maoD: 'nada', maoE: 'nada', sombra: false, ss: 3, circulo: true });
  });
  rotulos.push({ x: 858, y: 1860, w: 320, texto: 'Caio · Célia · Léo', tam: 16, peso: 700, alinha: 'center', cor: '#4a4172' });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: rosto

function folhaRosto(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Anime 3D · rosto', 'Close de 4 pessoas do elenco em 3 expressões, de 3/4 — e o círculo de 72 px de cada uma.');
  const gente: [string, Ctx, string][] = [
    ['bia', 'rua', 'Bia'],
    ['marina', 'rua', 'Marina'],
    ['caio', 'rua', 'Caio'],
    ['celia', 'casa', 'Dona Célia'],
  ];
  const EX: [string, string][] = [
    ['ok', 'neutra'],
    ['feliz', 'feliz'],
    ['surpreso', 'surpresa'],
  ];
  const y0 = 150,
    h = 432,
    gy = 8;
  gente.forEach(([id, ctx, nome], j) => {
    const y = y0 + j * (h + gy);
    cards.push({ x: 36, y, w: 1008, h });
    rotulos.push({ x: 60, y: y + 12, w: 600, texto: nome, tam: 22, peso: 800 });
    const look = pessoa(true, id, ctx);
    EX.forEach(([e, rot], i) => {
      const x = 48 + i * 262;
      celulas.push({ x, y: y + 40, w: 256, h: 340, look, pose: comEx(e, poseRepouso()), enquadre: 'cabeca', yaw: 22, sombra: false, folga: 1.0, ss: 2 });
      rotulos.push({ x: x + 128, y: y + 388, w: 256, texto: rot, tam: 17, peso: 700, alinha: 'center', cor: '#4a4172' });
    });
    // 72 px, as 3 expressões empilhadas
    EX.forEach(([e], i) => {
      const yy = y + 46 + i * 120;
      cards.push({ x: 864, y: yy - 8, w: 88, h: 88, r: 44, cor: '#ffffff' });
      celulas.push({ x: 872, y: yy, w: 72, h: 72, look, pose: comEx(e, poseRepouso()), enquadre: 'rosto', yaw: 10, sombra: false, ss: 3, circulo: true });
    });
    rotulos.push({ x: 962, y: y + 180, w: 70, texto: '72\npx', tam: 15, peso: 700, cor: '#8a7fb8' });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: cabelo

function folhaCabelo(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Anime 3D · cabelo', 'Seis penteados em mechas pontudas (uma geometria por mecha, contorno e fio de tinta), de frente, 3/4 e de trás.');
  const base = pessoa(true, 'marina', 'rua');
  const P: { id: string; nome: string; quem: string; cor: string; pele: string; cilios?: boolean }[] = [
    { id: 'curto', nome: 'curto espetado', quem: 'o Léo', cor: '#2A1A12', pele: '#c98c63', cilios: false },
    { id: 'chanel', nome: 'chanel', quem: 'franja reta · a Marina', cor: '#5A3420', pele: '#e8b48f' },
    { id: 'longo', nome: 'longo liso', quem: 'franja de lado', cor: '#7a4a24', pele: '#f6d3b8' },
    { id: 'rabo', nome: 'rabo alto', quem: 'com mola', cor: '#c98f4a', pele: '#e8b48f' },
    { id: 'fade', nome: 'curto rente', quem: 'o Caio', cor: '#1E1410', pele: '#7a4a2c', cilios: false },
    { id: 'cachinhos', nome: 'cachos', quem: 'a Dona Célia', cor: '#E4E4EE', pele: '#7a4a2c' },
  ];
  const y0 = 150,
    h = 284,
    gy = 6;
  P.forEach((p, i) => {
    const y = y0 + i * (h + gy);
    cards.push({ x: 36, y, w: 1008, h });
    rotulos.push({ x: 60, y: y + 110, w: 190, texto: p.nome, tam: 24, peso: 800, fonte: 'Fraunces' });
    rotulos.push({ x: 60, y: y + 170, w: 190, texto: p.quem, tam: 16, peso: 700, cor: '#6d63a0' });
    const look: Look = { ...base, cabelo: p.id, corCabelo: p.cor, pele: p.pele, cabeca: 'nada', oculos: 'nada', brinco: 'nada', barba: 'nada', cilios: p.cilios ?? true };
    [0, 40, 155].forEach((yaw, k) => {
      celulas.push({ x: 250 + k * 262, y: y + 6, w: 256, h: h - 12, look, pose: poseRepouso(), enquadre: 'busto', yaw, sombra: false, folga: 0.98 });
    });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ teste (depuração)

function folhaTeste(ids: string[]): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = [];
  const base = pessoa(true, 'marina', 'rua');
  ids.forEach((id, i) => {
    const [cab, cor, pele, chapeu] = id.split(':');
    const look: Look = { ...base, cabelo: cab, corCabelo: cor ?? '#5A3420', pele: pele ?? '#e8b48f', oculos: 'nada', brinco: 'nada', cabeca: chapeu ?? 'nada', corChapeu: '#2EC4B6' };
    const x = (i % 2) * 540,
      y = Math.floor(i / 2) * 540;
    cards.push({ x: x + 6, y: y + 6, w: 528, h: 528 });
    celulas.push({ x: x + 6, y: y + 6, w: 528, h: 528, look, pose: poseRepouso(), enquadre: 'cabeca', yaw: [0, 35, 155, 200][i % 4], sombra: false, ss: 1 });
    rotulos.push({ x: x + 20, y: y + 16, w: 400, texto: cab, tam: 20 });
  });
  return { cards, celulas, rotulos };
}
export const AnimeTeste: React.FC<{ ids?: string[] }> = ({ ids = ['curto', 'curto', 'chanel', 'chanel'] }) => {
  const { width, height } = useVideoConfig();
  const [f] = useState(() => folhaTeste(ids));
  return <Tela W={width} H={height} folha={f} chave={'teste' + ids.join()} />;
};

// ------------------------------------------------------------------ composições

export const AnimeQuadro: React.FC<{ anime?: boolean }> = ({ anime = false }) => {
  const { width, height } = useVideoConfig();
  const [f] = useState(() => quadro(anime));
  return <Tela W={width} H={height} folha={f} chave={'quadro' + anime} />;
};
export const AnimeRosto: React.FC = () => {
  const { width, height } = useVideoConfig();
  const [f] = useState(() => folhaRosto());
  return <Tela W={width} H={height} folha={f} chave="rosto" />;
};
export const AnimeCabelo: React.FC = () => {
  const { width, height } = useVideoConfig();
  const [f] = useState(() => folhaCabelo());
  return <Tela W={width} H={height} folha={f} chave="cabelo" />;
};
export { COR };
