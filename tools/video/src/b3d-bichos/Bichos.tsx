// Folhas dos BICHOS (vaca e gato) no motor 3D: turnaround + pelagens, ações e avatar.
//   npx remotion still src/b3d-bichos/entrada.tsx BichosFolha out/b3d-bichos/folha-bichos.png --props='{"folha":"bichos"}' --gl=angle
import React, { useLayoutEffect, useRef, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { fontsReady } from '../fonts';
import { ANIM, beberCom, cameraPadrao, cena, criaBoneco, lookDeBicho, lookDoElenco, posa, poseRepouso, renderiza, segura, type Boneco, type Look, type Pose3D, type Prop } from './motor';

// ------------------------------------------------------------------ infraestrutura (a da Folha.tsx + recorte em círculo)

const BONECOS = new Map<string, Boneco>();
const CENAS = new Map<Boneco, THREE.Scene>();
function obter(look: Look): Boneco {
  const k = JSON.stringify(look);
  let b = BONECOS.get(k);
  if (!b) {
    b = criaBoneco(look);
    BONECOS.set(k, b);
  }
  return b;
}
const cenaDe = (b: Boneco) => {
  let s = CENAS.get(b);
  if (!s) {
    s = cena(b);
    CENAS.set(b, s);
  }
  return s;
};

type Celula = {
  x: number;
  y: number;
  w: number;
  h: number;
  look: Look;
  pose?: Pose3D | ((t: number) => Pose3D);
  t?: number;
  enquadre?: 'corpo' | 'busto' | 'cabeca' | 'meio';
  yaw?: number;
  maoD?: Prop;
  maoE?: Prop;
  sombra?: boolean;
  ss?: number;
  folga?: number;
  sobra?: number;
  /** recorta num círculo (avatar de lista) com este fundo */
  circulo?: string;
  /** desloca o enquadre (fração da altura da célula; + = desce o boneco) */
  dy?: number;
};
type Card = { x: number; y: number; w: number; h: number; cor?: string; r?: number };
type Rotulo = { x: number; y: number; w?: number; texto: string; tam?: number; peso?: number; cor?: string; alinha?: 'left' | 'center' | 'right'; fonte?: string };
type Folha = { fundo?: string; cards: Card[]; celulas: Celula[]; rotulos: Rotulo[] };

function desenha(ctx: CanvasRenderingContext2D, c: Celula) {
  const b = obter(c.look);
  segura(b, 'D', c.maoD ?? c.look.maoD ?? 'nada');
  segura(b, 'E', c.maoE ?? c.look.maoE ?? 'nada');
  const t = c.t ?? 0;
  const fn = typeof c.pose === 'function' ? c.pose : undefined;
  const pose = fn ? fn(t) : ((c.pose as Pose3D | undefined) ?? ANIM.respirar(0.6));
  posa(b, pose, t, fn);
  const sc = cenaDe(b);
  const cam = cameraPadrao(b, c.enquadre ?? 'corpo', c.w / c.h, c.yaw ?? 0, c.folga ?? 1, c.sobra ?? 0);
  if (c.dy) {
    // desloca o quadro na vertical (sobe a câmera e o alvo juntos)
    const ph = 2 * Math.tan(((cam.fov / 2) * Math.PI) / 180) * cam.position.distanceTo(new THREE.Vector3(b.root.position.x, cam.position.y, b.root.position.z));
    cam.position.y += c.dy * ph;
    cam.updateMatrixWorld();
  }
  const ss = c.ss ?? (Math.max(c.w, c.h) < 700 ? 2 : 1);
  if (c.sombra !== false && (c.enquadre ?? 'corpo') === 'corpo') {
    const r = b.root.position;
    const p0 = new THREE.Vector3(r.x, 0, r.z).project(cam);
    const p1 = new THREE.Vector3(r.x + 0.36, 0, r.z).project(cam);
    const sx = c.x + ((p0.x + 1) / 2) * c.w,
      sy = c.y + ((1 - p0.y) / 2) * c.h;
    const rx = Math.abs(p1.x - p0.x) * 0.5 * c.w;
    const k = 1 / (1 + Math.max(0, r.y) * 3);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(1, 0.28);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(40,30,90,${0.42 * k})`);
    g.addColorStop(1, 'rgba(40,30,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx * (0.8 + 0.2 * k), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const cv = renderiza(sc, cam, Math.round(c.w * ss), Math.round(c.h * ss));
  if (c.circulo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(c.x + c.w / 2, c.y + c.h / 2, Math.min(c.w, c.h) / 2, 0, Math.PI * 2);
    ctx.fillStyle = c.circulo;
    ctx.fill();
    ctx.clip();
    ctx.drawImage(cv, c.x, c.y, c.w, c.h);
    ctx.restore();
  } else ctx.drawImage(cv, c.x, c.y, c.w, c.h);
}

const rr = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
};

const Tela: React.FC<{ W: number; H: number; folha: Folha; chave: string }> = ({ W, H, folha, chave }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    let vivo = true;
    const handle = delayRender('bichos');
    fontsReady.then(() => {
      if (!vivo) return;
      const ctx = ref.current!.getContext('2d')!;
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, folha.fundo ?? '#17133a');
      bg.addColorStop(1, '#0e0c26');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      for (const c of folha.cards) {
        ctx.fillStyle = c.cor ?? '#efeaff';
        rr(ctx, c.x, c.y, c.w, c.h, c.r ?? 22);
        ctx.fill();
      }
      for (const c of folha.celulas) desenha(ctx, c);
      continueRender(handle);
    });
    return () => {
      if (vivo) continueRender(handle);
      vivo = false;
    };
  }, [chave, W, H, folha]);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={W} height={H} style={{ width: W, height: H }} />
      {folha.rotulos.map((r, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: r.alinha === 'center' ? r.x - (r.w ?? 400) / 2 : r.alinha === 'right' ? r.x - (r.w ?? 400) : r.x,
            top: r.y,
            width: r.w ?? 400,
            textAlign: r.alinha ?? 'left',
            fontFamily: r.fonte ?? 'Manrope',
            fontWeight: r.peso ?? 700,
            fontSize: r.tam ?? 22,
            color: r.cor ?? '#2b2350',
            lineHeight: 1.15,
            whiteSpace: 'pre-line',
          }}
        >
          {r.texto}
        </div>
      ))}
    </AbsoluteFill>
  );
};

const titulo = (texto: string, sub: string): Rotulo[] => [
  { x: 48, y: 34, w: 984, texto, tam: 46, peso: 800, cor: '#ffffff', fonte: 'Fraunces' },
  { x: 50, y: 96, w: 984, texto: sub, tam: 21, peso: 600, cor: '#b9b0ff' },
];

// ------------------------------------------------------------------ os bichos

const COR = { violeta: '#7B5CFF', saude: '#FF6B7A', corpo: '#FF8A3D', mente: '#B07BFF', prosperidade: '#FFC83D', vinculos: '#4DD0FF', oficio: '#2EC4B6', marinho: '#283272', jeans: '#3E5BA8', branco: '#F4F5FF', grafite: '#2B3050' };

const VACA: Look = lookDeBicho('vaca', 'malhada', { cima: 'regata', corCima: COR.oficio, corCima2: COR.branco, baixo: 'short', corBaixo: COR.marinho });
const GATO: Look = lookDeBicho('gato', 'listrado', { cima: 'camiseta', corCima: COR.violeta, baixo: 'bermuda', corBaixo: COR.jeans });

const PELAGENS_ROW: { nome: string; look: Look }[] = [
  { nome: 'vaca malhada', look: lookDeBicho('vaca', 'malhada', { cima: 'camiseta', corCima: COR.saude, baixo: 'jeans', corBaixo: COR.jeans, pes: 'tenis', corPes: COR.branco }) },
  { nome: 'vaca caramelo', look: lookDeBicho('vaca', 'caramelo', { cima: 'moletom', corCima: COR.mente, baixo: 'short', corBaixo: COR.marinho }) },
  { nome: 'gato listrado', look: lookDeBicho('gato', 'listrado', { cima: 'regata', corCima: COR.oficio, corCima2: COR.branco, baixo: 'short', corBaixo: COR.grafite }) },
  { nome: 'gato malhado', look: lookDeBicho('gato', 'malhado', { cima: 'vestido', corCima: COR.vinculos, corCima2: COR.branco, baixo: 'saia', corBaixo: COR.vinculos }) },
  { nome: 'gato liso', look: lookDeBicho('gato', 'liso', { cima: 'jaqueta', corCima: COR.prosperidade, baixo: 'calca', corBaixo: COR.grafite, pes: 'tenis', corPes: COR.branco }) },
];

function folhaBichos(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Bichos', 'Vaca e gato no mesmo boneco 3D: mesmo esqueleto, poses, roupas e objetos.');
  const vistas: { nome: string; yaw: number }[] = [
    { nome: 'frente', yaw: 0 },
    { nome: '3/4', yaw: 35 },
    { nome: 'perfil', yaw: 90 },
    { nome: 'costas', yaw: 180 },
  ];
  const linhas: { y: number; rot: string; look: Look }[] = [
    { y: 150, rot: 'Vaca · malhada · casco de pé e de mão', look: VACA },
    { y: 676, rot: 'Gato · listrado · pata de pé, bigode e rabo em S', look: GATO },
  ];
  for (const l of linhas) {
    const h = 512;
    cards.push({ x: 36, y: l.y, w: 1008, h });
    rotulos.push({ x: 60, y: l.y + 12, w: 960, texto: l.rot, tam: 19, peso: 800 });
    vistas.forEach((v, i) => {
      const x = 40 + i * 250;
      celulas.push({ x, y: l.y + 40, w: 250, h: h - 80, look: l.look, pose: ANIM.respirar, t: 0.5, yaw: v.yaw });
      rotulos.push({ x: x + 125, y: l.y + h - 36, w: 250, texto: v.nome, tam: 17, peso: 800, alinha: 'center' });
    });
  }
  // pelagens
  const y = 1202,
    h = 1920 - 1202 - 22;
  cards.push({ x: 36, y, w: 1008, h });
  rotulos.push({ x: 60, y: y + 12, w: 960, texto: 'Pelagens · com o guarda-roupa do elenco', tam: 19, peso: 800 });
  PELAGENS_ROW.forEach((p, i) => {
    const x = 40 + i * 200;
    celulas.push({ x, y: y + 40, w: 200, h: h - 84, look: p.look, pose: ANIM.respirar, t: 0.3 + i * 0.3, yaw: 24, folga: 0.74 });
    rotulos.push({ x: x + 100, y: y + h - 38, w: 200, texto: p.nome, tam: 16, peso: 800, alinha: 'center' });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ ações

const GOLE_T = 0.45 * 3.4;

function folhaAcoes(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Bichos em ação', 'As animações do elenco, sem mudar nada: respirar, rosca, gole, corrida e aceno.');
  const vaca = lookDeBicho('vaca', 'malhada', { cima: 'camiseta', corCima: COR.corpo, baixo: 'short', corBaixo: COR.marinho });
  const gato = lookDeBicho('gato', 'listrado', { cima: 'regata', corCima: COR.oficio, corCima2: COR.branco, baixo: 'short', corBaixo: COR.grafite });
  type Acao = { nome: string; cel: (look: Look) => Omit<Celula, 'x' | 'y' | 'w' | 'h' | 'look'>[] };
  const acoes: Acao[] = [
    { nome: 'respirar', cel: () => [{ pose: ANIM.respirar, t: 0.5, yaw: 0 }, { pose: ANIM.respirar, t: 1.4, yaw: 40 }] },
    { nome: 'rosca com halter', cel: () => [{ pose: ANIM.rosca, t: 0.95, yaw: 20, maoD: 'halter' }, { pose: ANIM.rosca, t: 0.95, yaw: -70, maoD: 'halter', enquadre: 'meio' }] },
    { nome: 'gole no copo', cel: () => [{ pose: beberCom('D'), t: GOLE_T, yaw: 32, maoD: 'copo', sobra: 0.1 }, { pose: beberCom('D'), t: GOLE_T, yaw: 55, maoD: 'copo', enquadre: 'meio', sobra: 0.1 }] },
    { nome: 'corrida', cel: () => [{ pose: ANIM.correr, t: 0.15, yaw: 60, sobra: 0.1 }, { pose: ANIM.correr, t: 0.45, yaw: 20, sobra: 0.1 }] },
    { nome: 'acenando', cel: () => [{ pose: ANIM.acenar, t: 0.3, yaw: -18, sobra: 0.35 }, { pose: ANIM.acenar, t: 0.5, yaw: -12, sobra: 0.35, enquadre: 'meio' }] },
  ];
  rotulos.push({ x: 36 + 252, y: 140, w: 400, texto: 'Vaca', tam: 26, peso: 800, cor: '#ffffff', alinha: 'center', fonte: 'Fraunces' });
  rotulos.push({ x: 36 + 756, y: 140, w: 400, texto: 'Gato', tam: 26, peso: 800, cor: '#ffffff', alinha: 'center', fonte: 'Fraunces' });
  const y0 = 186,
    hRow = (1920 - y0 - 22 - 4 * 10) / 5;
  acoes.forEach((a, i) => {
    const y = y0 + i * (hRow + 10);
    [vaca, gato].forEach((look, j) => {
      const x = 36 + j * 510;
      cards.push({ x, y, w: 498, h: hRow, r: 18 });
      rotulos.push({ x: x + 18, y: y + 10, w: 460, texto: a.nome, tam: 17, peso: 800 });
      a.cel(look).forEach((c, k) => {
        celulas.push({ ...c, x: x + 4 + k * 245, y: y + 34, w: 245, h: hRow - 38, look });
      });
    });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ avatar

const comEx = (e: string): Pose3D => {
  const p = poseRepouso() as unknown as Record<string, unknown>;
  p.ex = e;
  return p as unknown as Pose3D;
};

function folhaAvatar(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Avatar', 'Busto e círculo de 72 px (e 48 px), em três expressões: ok, feliz e surpreso.');
  const EX = ['ok', 'feliz', 'surpreso'];
  const vaca = lookDeBicho('vaca', 'malhada', { cima: 'camiseta', corCima: COR.saude });
  const gato = lookDeBicho('gato', 'listrado', { cima: 'moletom', corCima: COR.mente });
  const linhas: { y: number; nome: string; look: Look }[] = [
    { y: 150, nome: 'Vaca', look: vaca },
    { y: 724, nome: 'Gato', look: gato },
  ];
  const h = 560;
  for (const l of linhas) {
    cards.push({ x: 36, y: l.y, w: 1008, h });
    rotulos.push({ x: 60, y: l.y + 12, w: 960, texto: l.nome, tam: 22, peso: 800, fonte: 'Fraunces' });
    EX.forEach((e, i) => {
      const x = 52 + i * 330;
      celulas.push({ x, y: l.y + 46, w: 316, h: 330, look: l.look, pose: comEx(e), enquadre: 'busto', yaw: 14, sombra: false });
      rotulos.push({ x: x + 158, y: l.y + 380, w: 316, texto: e, tam: 18, peso: 800, alinha: 'center' });
      // 72 px e 48 px, recortados no círculo (cabeça) — e o 72 do enquadre de busto, pra comparar
      const cy = l.y + 420;
      celulas.push({ x: x + 40, y: cy, w: 72, h: 72, look: l.look, pose: comEx(e), enquadre: 'cabeca', yaw: 12, ss: 4, folga: 1.08, circulo: '#ffffff' });
      celulas.push({ x: x + 128, y: cy + 12, w: 48, h: 48, look: l.look, pose: comEx(e), enquadre: 'cabeca', yaw: 12, ss: 5, folga: 1.08, circulo: '#ffffff' });
      celulas.push({ x: x + 196, y: cy, w: 72, h: 72, look: l.look, pose: comEx(e), enquadre: 'busto', yaw: 12, ss: 4, circulo: '#ffffff' });
      rotulos.push({ x: x + 40, y: cy + 82, w: 160, texto: 'cabeça 72 · 48', tam: 13, peso: 700, cor: '#6a5f99' });
      rotulos.push({ x: x + 196, y: cy + 82, w: 100, texto: 'busto 72', tam: 13, peso: 700, cor: '#6a5f99' });
    });
  }
  // a lista: os cinco bichos + duas pessoas, a 72 px
  const y = 1298,
    hh = 1920 - 1298 - 22;
  cards.push({ x: 36, y, w: 1008, h: hh });
  rotulos.push({ x: 60, y: y + 12, w: 960, texto: 'Na lista, a 72 px: os cinco bichos ao lado de duas pessoas do elenco', tam: 19, peso: 800 });
  const lista: { nome: string; look: Look }[] = [
    ...PELAGENS_ROW.map((p) => ({ nome: p.nome.replace(' ', '\n'), look: p.look })),
    { nome: 'Bia', look: lookDoElenco('bia', 'rua') },
    { nome: 'Caio', look: lookDoElenco('caio', 'rua') },
  ];
  // linhas: 96 · 72 (cabeça) · 72 (busto, o enquadre de hoje) · 48 (cabeça)
  const L: { tam: number; enq: 'cabeca' | 'busto'; y: number; rot: string }[] = [
    { tam: 96, enq: 'cabeca', y: y + 84, rot: '96 · cabeça' },
    { tam: 72, enq: 'cabeca', y: y + 214, rot: '72 · cabeça' },
    { tam: 72, enq: 'busto', y: y + 330, rot: '72 · busto (o enquadre de hoje)' },
    { tam: 48, enq: 'cabeca', y: y + 446, rot: '48 · cabeça' },
  ];
  for (const l of L) rotulos.push({ x: 60, y: l.y - 22 + (l.tam === 96 ? 0 : 0), w: 600, texto: l.rot, tam: 13, peso: 700, cor: '#8a7fb8' });
  lista.forEach((p, i) => {
    const xc = 112 + i * 138;
    for (const l of L)
      celulas.push({ x: xc - l.tam / 2, y: l.y, w: l.tam, h: l.tam, look: p.look, pose: comEx('ok'), enquadre: l.enq, yaw: 12, ss: l.tam < 60 ? 5 : 4, folga: l.enq === 'cabeca' ? 1.08 : 1, circulo: '#e9e2ff' });
    rotulos.push({ x: xc, y: y + 512, w: 130, texto: p.nome, tam: 15, peso: 800, alinha: 'center' });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ expressões

function folhaExpressoes(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Expressões no focinho', 'As sete expressões do elenco: olhos e sobrancelha no rosto, a boca no focinho. E a 72 e 48 px.');
  const EX = ['ok', 'feliz', 'determinado', 'cansado', 'surpreso', 'serio', 'focado'];
  const NOME: Record<string, string> = { serio: 'sério' };
  const especies: { h: number; nome: string; grande: Look; peq: { nome: string; look: Look }[] }[] = [
    { h: 494, nome: 'Vaca', grande: PELAGENS_ROW[0].look, peq: PELAGENS_ROW.slice(0, 2) },
    { h: 594, nome: 'Gato', grande: PELAGENS_ROW[2].look, peq: PELAGENS_ROW.slice(2) },
  ];
  let y = 150;
  for (const e of especies) {
    cards.push({ x: 36, y, w: 1008, h: e.h });
    rotulos.push({ x: 60, y: y + 12, w: 960, texto: e.nome, tam: 22, peso: 800, fonte: 'Fraunces' });
    EX.forEach((ex, i) => {
      const xc = 52 + i * 140 + 70;
      celulas.push({ x: xc - 70, y: y + 46, w: 140, h: 196, look: e.grande, pose: comEx(ex), enquadre: 'cabeca', yaw: 10, ss: 2, folga: 1.2 });
      rotulos.push({ x: xc, y: y + 244, w: 140, texto: NOME[ex] ?? ex, tam: 15, peso: 800, alinha: 'center' });
      e.peq.forEach((p, j) => {
        const yy = y + 296 + j * 100;
        celulas.push({ x: xc - 64, y: yy, w: 72, h: 72, look: p.look, pose: comEx(ex), enquadre: 'cabeca', yaw: 10, ss: 4, folga: 1.08, circulo: '#ffffff' });
        celulas.push({ x: xc + 14, y: yy + 12, w: 48, h: 48, look: p.look, pose: comEx(ex), enquadre: 'cabeca', yaw: 10, ss: 5, folga: 1.08, circulo: '#ffffff' });
        if (i === 0) rotulos.push({ x: 60, y: yy - 21, w: 600, texto: p.nome, tam: 13, peso: 700, cor: '#8a7fb8' });
      });
    });
    y += e.h + 12;
  }
  // no corpo inteiro: a expressão vem junto da pose
  const h = 1920 - 22 - y;
  cards.push({ x: 36, y, w: 1008, h });
  rotulos.push({ x: 60, y: y + 12, w: 960, texto: 'No corpo inteiro: a expressão vem com a pose', tam: 18, peso: 800 });
  const com = (fn: (t: number) => Pose3D, ex: string) => (t: number) => ({ ...fn(t), ex }) as Pose3D;
  const C: { nome: string; look: Look; pose: (t: number) => Pose3D; t: number; maoD?: Prop; sobra?: number; yaw: number; folga?: number }[] = [
    { nome: 'comemorando · feliz', look: PELAGENS_ROW[1].look, pose: ANIM.comemorar, t: 0.2, sobra: 0.5, yaw: 15, folga: 1.22 },
    { nome: 'rosca · determinado', look: PELAGENS_ROW[2].look, pose: ANIM.rosca, t: 0.95, maoD: 'halter', yaw: 20 },
    { nome: 'depois da corrida · cansado', look: PELAGENS_ROW[0].look, pose: com(ANIM.respirar, 'cansado'), t: 0.6, maoD: 'garrafa', yaw: -15 },
    { nome: 'dançando · feliz', look: PELAGENS_ROW[3].look, pose: ANIM.dancar, t: 0.25, yaw: -20, sobra: 0.1, folga: 1.12 },
  ];
  C.forEach((c, i) => {
    const x = 40 + i * 250;
    celulas.push({ x, y: y + 40, w: 250, h: h - 80, look: c.look, pose: c.pose, t: c.t, maoD: c.maoD, yaw: c.yaw, sobra: c.sobra ?? 0, folga: c.folga ?? 1 });
    rotulos.push({ x: x + 125, y: y + h - 36, w: 250, texto: c.nome, tam: 14, peso: 800, alinha: 'center' });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ chapéu e óculos

function folhaChapeus(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Chapéu e óculos no bicho', 'No bicho o chapéu sobe e encolhe um pouco; orelha e chifre furam a copa.');
  const L: { nome: string; look: Look }[] = [
    { nome: 'vaca · boné (os chifres furam a copa)', look: { ...VACA, cabeca: 'bone', corChapeu: COR.violeta } },
    { nome: 'gato · gorro (as orelhas furam a copa)', look: { ...GATO, cabeca: 'gorro', corChapeu: COR.saude } },
    { nome: 'vaca caramelo · chapéu (o topete e os chifres somem)', look: { ...PELAGENS_ROW[1].look, cabeca: 'chapeu', corChapeu: COR.prosperidade } },
    { nome: 'gato liso · boné e óculos (os óculos vão nos olhos do bicho)', look: { ...PELAGENS_ROW[4].look, cabeca: 'bone', corChapeu: COR.oficio, oculos: 'redondo' } },
  ];
  const h = 428;
  L.forEach((l, i) => {
    const y = 150 + i * (h + 12);
    cards.push({ x: 36, y, w: 1008, h });
    rotulos.push({ x: 60, y: y + 12, w: 960, texto: l.nome, tam: 18, peso: 800 });
    [0, 35, 90].forEach((yaw, j) => {
      celulas.push({ x: 44 + j * 334, y: y + 40, w: 326, h: h - 44, look: l.look, pose: poseRepouso(), enquadre: 'busto', yaw, folga: 1.06 });
    });
  });
  return { cards, celulas, rotulos };
}

export type BichosProps = { folha?: 'bichos' | 'acoes' | 'avatar' | 'expressoes' | 'chapeus' };

export const BichosFolha: React.FC<BichosProps> = ({ folha = 'bichos' }) => {
  const { width, height } = useVideoConfig();
  const [f] = useState(() => (folha === 'acoes' ? folhaAcoes() : folha === 'avatar' ? folhaAvatar() : folha === 'expressoes' ? folhaExpressoes() : folha === 'chapeus' ? folhaChapeus() : folhaBichos()));
  return <Tela W={width} H={height} folha={f} chave={folha} />;
};
