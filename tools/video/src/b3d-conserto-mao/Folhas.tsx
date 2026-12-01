// Frente "conserto da mão" — folhas de comparação. Duas versões do motor lado a lado:
//   ./antes/motor  = cópia CONGELADA do src/boneco3d (17/11), o "antes"
//   ./motor        = a cópia com o conserto (mão-luva nova, pegada por objeto, gole na boca, pescoço)
// Tudo é função do quadro: nada de estado entre quadros.
//   --props='{"folha":"quadro"}'   quadro | maos | gole
import React, { useLayoutEffect, useRef, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { fontsReady } from '../fonts';
import * as NOVO from './motor';
import * as ANTES from './antes/motor';
import type { Boneco, Look, Pose3D, Prop } from './motor';

type Mod = typeof NOVO;
const MOD: Record<'novo' | 'antes', Mod> = { novo: NOVO, antes: ANTES as unknown as Mod };

// ------------------------------------------------------------------ infraestrutura

const BONECOS = new Map<string, Boneco>();
const CENAS = new Map<Boneco, THREE.Scene>();
function obter(M: Mod, qual: string, look: Look): Boneco {
  const k = qual + JSON.stringify(look);
  let b = BONECOS.get(k);
  if (!b) {
    b = M.criaBoneco(look);
    BONECOS.set(k, b);
  }
  return b;
}
const cenaDe = (M: Mod, b: Boneco) => {
  let s = CENAS.get(b);
  if (!s) {
    s = M.cena(b);
    CENAS.set(b, s);
  }
  return s;
};

type PoseArg = Pose3D | ((t: number) => Pose3D);
export type Celula = {
  x: number;
  y: number;
  w: number;
  h: number;
  look: Look;
  motor?: 'novo' | 'antes';
  /** a pose (ou a animação) a partir do módulo do motor da célula — o antes usa as animações de antes */
  pose?: (M: Mod) => PoseArg;
  t?: number;
  enquadre?: 'corpo' | 'busto' | 'cabeca' | 'meio';
  yaw?: number;
  maoD?: Prop;
  maoE?: Prop;
  sombra?: boolean;
  ss?: number;
  folga?: number;
  sobra?: number;
  /** a câmera é a DESTE look (mesma escala pra uma fila de pessoas: a diferença de altura aparece) */
  escala?: Look;
  /** recorta a célula num círculo (lista do app) */
  circulo?: boolean;
  /** depuração: bolinha vermelha na boca, verde no topo do objeto da mão direita */
  debug?: boolean;
  /** câmera livre: olha pro marcador do rig `alvo` a `dist` (mundo), com yaw/pitch em graus */
  close?: { alvo: string; dist: number; pitch?: number; dy?: number; dx?: number; fov?: number };
};
type Card = { x: number; y: number; w: number; h: number; cor?: string; r?: number };
type Rotulo = { x: number; y: number; w?: number; texto: string; tam?: number; peso?: number; cor?: string; alinha?: 'left' | 'center' | 'right'; fonte?: string };
type Folha = { fundo?: string; cards: Card[]; celulas: Celula[]; rotulos: Rotulo[] };

/** caixa (mundo) só das malhas visíveis (com todos os pais visíveis), sem contorno */
function caixaVisivel(o: THREE.Object3D): THREE.Box3 {
  const bx = new THREE.Box3();
  const vis = (x: THREE.Object3D | null): boolean => !x || (x.visible && vis(x.parent));
  o.updateWorldMatrix(true, true);
  o.traverse((m) => {
    const me = m as THREE.Mesh;
    if (!me.isMesh || me.userData.outline || !vis(me)) return;
    me.geometry.computeBoundingBox();
    bx.union(me.geometry.boundingBox!.clone().applyMatrix4(me.matrixWorld));
  });
  return bx;
}

function desenha(ctx: CanvasRenderingContext2D, c: Celula) {
  const qual = c.motor ?? 'novo';
  const M = MOD[qual];
  const b = obter(M, qual, c.look);
  M.segura(b, 'D', c.maoD ?? c.look.maoD ?? 'nada');
  M.segura(b, 'E', c.maoE ?? c.look.maoE ?? 'nada');
  const t = c.t ?? 0;
  const pa = c.pose ? c.pose(M) : M.ANIM.respirar;
  const fn = typeof pa === 'function' ? pa : undefined;
  const pose = fn ? fn(t) : (pa as Pose3D);
  M.posa(b, pose, t, fn);
  const sc = cenaDe(M, b);
  let cam: THREE.PerspectiveCamera;
  if (c.close) {
    const o = b.rig[c.close.alvo] ?? b.rig.head;
    // mão: o centro da caixa do que está VISÍVEL (luva + objeto); o resto: a origem do marcador
    const alvo = c.close.alvo.startsWith('mao') ? caixaVisivel(o).getCenter(new THREE.Vector3()) : o.getWorldPosition(new THREE.Vector3());
    alvo.y += c.close.dy ?? 0;
    alvo.x += c.close.dx ?? 0;
    cam = new THREE.PerspectiveCamera(c.close.fov ?? 22, c.w / c.h, 0.02, 40);
    const yaw = ((c.yaw ?? 0) * Math.PI) / 180,
      pit = ((c.close.pitch ?? 8) * Math.PI) / 180;
    const d = c.close.dist;
    cam.position.set(alvo.x + Math.sin(yaw) * Math.cos(pit) * d, alvo.y + Math.sin(pit) * d, alvo.z + Math.cos(yaw) * Math.cos(pit) * d);
    cam.lookAt(alvo);
    cam.updateMatrixWorld();
  } else {
    // a câmera da referência mede o boneco dela (medidas + topo, não a pose)
    const ref = c.escala ? obter(M, qual, c.escala) : b;
    cam = M.cameraPadrao(ref, c.enquadre ?? 'corpo', c.w / c.h, c.yaw ?? 0, c.folga ?? 1, c.sobra ?? 0);
  }
  const ss = c.ss ?? (Math.max(c.w, c.h) < 700 ? 2 : 1);
  if (c.sombra !== false && (c.enquadre ?? 'corpo') === 'corpo' && !c.close) {
    const r = b.root.position;
    const p0 = new THREE.Vector3(r.x, 0, r.z).project(cam);
    const p1 = new THREE.Vector3(r.x + 0.36, 0, r.z).project(cam);
    const sx = c.x + ((p0.x + 1) / 2) * c.w,
      sy = c.y + ((1 - p0.y) / 2) * c.h;
    const rx = Math.abs(p1.x - p0.x) * 0.5 * c.w;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(1, 0.28);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, 'rgba(40,30,90,0.42)');
    g.addColorStop(1, 'rgba(40,30,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const extras: THREE.Object3D[] = [];
  if (c.debug) {
    const bola = (p: THREE.Vector3, cor: string) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), new THREE.MeshBasicMaterial({ color: cor, depthTest: false }));
      m.renderOrder = 99;
      m.position.copy(p);
      sc.add(m);
      extras.push(m);
    };
    bola(b.rig.boca.getWorldPosition(new THREE.Vector3()), '#ff0000');
    const mao = b.rig.maoR;
    mao.traverse((o) => {
      if (o.name.startsWith('prop:') && o.visible) bola(o.localToWorld(new THREE.Vector3(0, 0.17, 0)), '#00c000');
    });
  }
  const cv = M.renderiza(sc, cam, Math.round(c.w * ss), Math.round(c.h * ss));
  extras.forEach((e) => sc.remove(e));
  ctx.save();
  if (c.circulo) {
    ctx.beginPath();
    ctx.arc(c.x + c.w / 2, c.y + c.h / 2, Math.min(c.w, c.h) / 2, 0, Math.PI * 2);
    ctx.clip();
  }
  ctx.drawImage(cv, c.x, c.y, c.w, c.h);
  ctx.restore();
  // a cena da referência de escala some da cena desta célula? (cada boneco tem a sua cena) — nada a fazer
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
    const handle = delayRender('b3d-conserto-mao');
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

const comEx = (M: Mod, base: Pose3D, e: string): Pose3D => {
  void M;
  const p = { ...(base as unknown as Record<string, unknown>) };
  p.ex = e;
  return p as unknown as Pose3D;
};

/** o instante do gole (a garrafa/copo já na boca, olhos fechados) na animação de beber de 3,4 s */
const T_GOLE = 0.45 * 3.4;

// ------------------------------------------------------------------ QUADRO PADRÃO

function folhaQuadro(qual: 'novo' | 'antes'): Folha {
  const L = NOVO.lookDoElenco;
  const bia: Look = { ...L('bia', 'esporte'), maoD: 'nada', maoE: 'nada' };
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Conserto: mão, pegada e gole', qual === 'antes' ? 'ANTES — o motor de 17/11, sem mudança.' : 'DEPOIS — mão-luva com polegar, pegada por objeto, gole na boca, pescoço.');
  const m = qual;
  // linha 1: corpo inteiro, todos na câmera da Bia
  const y1 = 150;
  cards.push({ x: 36, y: y1, w: 1008, h: 550 });
  const fila: [string, 'esporte' | 'casa', string][] = [
    ['bia', 'esporte', 'Bia'],
    ['caio', 'esporte', 'Caio'],
    ['celia', 'casa', 'Dona Célia'],
    ['leo', 'esporte', 'Léo'],
  ];
  fila.forEach(([id, ctx, nome], i) => {
    const x = 44 + i * 249;
    celulas.push({ x, y: y1 + 8, w: 245, h: 500, look: { ...L(id, ctx), maoD: 'nada', maoE: 'nada' }, motor: m, pose: (M) => M.ANIM.respirar, t: 0.2, yaw: 16, escala: bia, maoD: 'nada', maoE: 'nada' });
    rotulos.push({ x: x + 122, y: y1 + 512, w: 245, texto: nome, tam: 20, peso: 800, alinha: 'center' });
  });
  // linha 2: rosto da Bia em busto, 3 expressões
  const y2 = 720;
  cards.push({ x: 36, y: y2, w: 1008, h: 430 });
  const EX: [string, string][] = [
    ['ok', 'neutra'],
    ['feliz', 'feliz'],
    ['surpreso', 'surpresa'],
  ];
  EX.forEach(([e, nome], i) => {
    const x = 48 + i * 330;
    celulas.push({ x, y: y2 + 8, w: 324, h: 372, look: bia, motor: m, pose: (M) => comEx(M, M.ANIM.respirar(0.2), e), t: 0.2, enquadre: 'busto', yaw: 12, sombra: false, ss: 2 });
    rotulos.push({ x: x + 162, y: y2 + 388, w: 324, texto: nome, tam: 20, peso: 800, alinha: 'center' });
  });
  // linha 3: três ações
  const y3 = 1170;
  cards.push({ x: 36, y: y3, w: 1008, h: 430 });
  const caio = L('caio', 'esporte');
  const marina = L('marina', 'esporte');
  const A: (Celula & { nome: string })[] = [
    { nome: 'Caio · rosca', x: 0, y: 0, w: 0, h: 0, look: caio, maoD: 'halter', maoE: 'nada', pose: (M) => M.ANIM.rosca, t: 0.95, enquadre: 'meio', yaw: 24 },
    { nome: 'Bia · gole no copo', x: 0, y: 0, w: 0, h: 0, look: bia, maoD: 'copo', maoE: 'nada', pose: (M) => M.ANIM.beber, t: T_GOLE, enquadre: 'meio', yaw: 30, sobra: 0.12 },
    { nome: 'Marina · garrafa', x: 0, y: 0, w: 0, h: 0, look: marina, maoD: 'garrafa', maoE: 'nada', pose: (M) => M.ANIM.respirar, t: 0.2, enquadre: 'meio', yaw: 24 },
  ];
  A.forEach((a, i) => {
    const x = 48 + i * 330;
    const { nome, ...cel } = a;
    celulas.push({ ...cel, x, y: y3 + 8, w: 324, h: 372, motor: m, sombra: false, ss: 2 });
    rotulos.push({ x: x + 162, y: y3 + 388, w: 324, texto: nome, tam: 20, peso: 800, alinha: 'center' });
  });
  // linha 4: busto ~190 px + círculo de 72 px no rosto
  const y4 = 1620;
  cards.push({ x: 36, y: y4, w: 1008, h: 280 });
  celulas.push({ x: 120, y: y4 + 22, w: 236, h: 236, look: bia, motor: m, pose: (M) => M.ANIM.respirar, t: 0.2, enquadre: 'busto', yaw: 12, sombra: false, ss: 2 });
  rotulos.push({ x: 380, y: y4 + 120, w: 220, texto: 'busto ~190 px', tam: 18, peso: 800 });
  cards.push({ x: 640 - 6, y: y4 + 104 - 6, w: 84, h: 84, cor: '#ffffff', r: 42 });
  celulas.push({ x: 640, y: y4 + 104, w: 72, h: 72, look: bia, motor: m, pose: (M) => M.ANIM.respirar, t: 0.2, yaw: 10, sombra: false, ss: 4, circulo: true, close: { alvo: 'head', dist: 1.55, pitch: 6, dy: -0.02, fov: 18 } });
  rotulos.push({ x: 740, y: y4 + 120, w: 260, texto: 'círculo 72 px\n(lista do app)', tam: 18, peso: 800 });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: mãos (closes antes × depois)

type V3 = [number, number, number];
/** respirar com o braço direito numa posição dada (+ chaves extras) */
const braco = (M: Mod, sh: V3, el: V3, extra: Record<string, unknown> = {}): Pose3D => {
  const p = M.ANIM.respirar(0.2) as unknown as Record<string, unknown>;
  p.shR = sh;
  p.elR = el;
  Object.assign(p, extra);
  return p as unknown as Pose3D;
};
const FRENTE: [V3, V3] = [
  [-0.62, 0, -0.12],
  [-1.05, 0, 0],
];

type Close = { nome: string; prop: Prop; pose: (M: Mod) => PoseArg; t?: number; yaw: number; dist: number; pitch?: number; dy?: number };
const CLOSES: Close[] = [
  { nome: 'mão aberta', prop: 'nada', pose: (M) => braco(M, ...FRENTE), yaw: -40, dist: 0.8 },
  { nome: 'punho', prop: 'nada', pose: (M) => braco(M, ...FRENTE, { pesoR: [0, 1, 0] }), yaw: -15, dist: 0.8 },
  { nome: 'aceno', prop: 'nada', pose: (M) => M.ANIM.acenar, t: 0.3, yaw: -8, dist: 0.95 },
  { nome: 'copo', prop: 'copo', pose: (M) => braco(M, ...FRENTE), yaw: 62, dist: 1.0 },
  { nome: 'garrafa', prop: 'garrafa', pose: (M) => braco(M, ...FRENTE), yaw: 62, dist: 1.05 },
  { nome: 'halter', prop: 'halter', pose: (M) => M.ANIM.rosca, t: 0.95, yaw: -15, dist: 1.0 },
  { nome: 'livro', prop: 'livro', pose: (M) => M.ANIM.respirar, t: 0.2, yaw: -35, dist: 1.3 },
  { nome: 'xícara', prop: 'xicara', pose: (M) => braco(M, ...FRENTE), yaw: 62, dist: 1.0 },
  { nome: 'comemorar (palma aberta)', prop: 'nada', pose: (M) => M.ANIM.comemorar, t: 0.1, yaw: -10, dist: 1.0, pitch: 4 },
  { nome: 'maleta (alça)', prop: 'maleta', pose: (M) => M.ANIM.respirar, t: 0.2, yaw: -40, dist: 1.25 },
];

function folhaMaos(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Mãos: antes × depois', 'Close na mão direita do Caio — aberta, punho, aceno, comemorar e a pegada de cada objeto.');
  const caio: Look = { ...NOVO.lookDoElenco('caio', 'esporte'), maoD: 'nada', maoE: 'nada' };
  const x0 = 36,
    y0 = 146,
    cw = 498,
    ch = 346,
    gx = 12,
    gy = 8;
  const hc = ch - 84;
  CLOSES.forEach((k, i) => {
    const col = i % 2,
      row = Math.floor(i / 2);
    const x = x0 + col * (cw + gx),
      y = y0 + row * (ch + gy);
    cards.push({ x, y, w: cw, h: ch });
    rotulos.push({ x: x + 20, y: y + 10, w: cw - 40, texto: k.nome, tam: 22, peso: 800 });
    (['antes', 'novo'] as const).forEach((m, j) => {
      const cx = x + 8 + j * 243;
      cards.push({ x: cx, y: y + 44, w: 238, h: hc, cor: '#ffffff', r: 16 });
      celulas.push({ x: cx, y: y + 44, w: 238, h: hc, look: caio, motor: m, maoD: k.prop, maoE: 'nada', pose: k.pose, t: k.t ?? 0.2, yaw: k.yaw, close: { alvo: 'maoR', dist: k.dist, pitch: k.pitch ?? 10, dy: k.dy }, ss: 2, sombra: false });
      rotulos.push({ x: cx + 119, y: y + 50 + hc, w: 238, texto: m === 'antes' ? 'antes' : 'depois', tam: 17, peso: m === 'antes' ? 700 : 800, alinha: 'center', cor: m === 'antes' ? '#8a7fb8' : '#2b2350' });
    });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: gole (sequência)

/** os 4 instantes do gole (ciclo de 3,4 s): subindo, chegando, inclinando, bebendo */
const QUADROS_GOLE: { u: number; nome: string }[] = [
  { u: 0.08, nome: 'subindo' },
  { u: 0.19, nome: 'chegando' },
  { u: 0.27, nome: 'inclinando' },
  { u: 0.45, nome: 'gole' },
];

function folhaGole(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Gole: na boca, não na bochecha', 'Quatro quadros do gole, de frente e de 3/4 — Bia com copo, Caio com garrafa.');
  const bia: Look = { ...NOVO.lookDoElenco('bia', 'esporte'), maoD: 'nada', maoE: 'nada' };
  const caio: Look = { ...NOVO.lookDoElenco('caio', 'esporte'), maoD: 'nada', maoE: 'nada' };
  const linhas: { look: Look; prop: Prop; yaw: number; nome: string }[] = [
    { look: bia, prop: 'copo', yaw: 4, nome: 'Bia · copo · de frente' },
    { look: bia, prop: 'copo', yaw: 34, nome: 'Bia · copo · 3/4' },
    { look: caio, prop: 'garrafa', yaw: 4, nome: 'Caio · garrafa · de frente' },
    { look: caio, prop: 'garrafa', yaw: 34, nome: 'Caio · garrafa · 3/4' },
  ];
  const x0 = 36,
    cw = 249,
    y0 = 146,
    lh = 336;
  linhas.forEach((l, j) => {
    const y = y0 + j * (lh + 8);
    cards.push({ x: x0, y, w: 1008, h: lh });
    rotulos.push({ x: x0 + 20, y: y + 8, w: 700, texto: l.nome, tam: 19, peso: 800 });
    QUADROS_GOLE.forEach((q, i) => {
      const x = x0 + 6 + i * cw;
      celulas.push({ x, y: y + 34, w: cw - 6, h: lh - 66, look: l.look, maoD: l.prop, pose: (M) => M.ANIM.beber, t: q.u * 3.4, enquadre: 'meio', yaw: l.yaw, sobra: 0.1, sombra: false, ss: 2 });
      rotulos.push({ x: x + (cw - 6) / 2, y: y + lh - 30, w: cw, texto: q.nome, tam: 16, peso: 700, alinha: 'center', cor: '#4a4172' });
    });
  });
  // antes × depois do copo, no gole
  const y = y0 + 4 * (lh + 8);
  cards.push({ x: x0, y, w: 1008, h: 1920 - y - 20, cor: '#ffffff' });
  rotulos.push({ x: x0 + 20, y: y + 8, w: 900, texto: 'Copo no gole — antes × depois', tam: 19, peso: 800 });
  const AD: { m: 'antes' | 'novo'; yaw: number; nome: string }[] = [
    { m: 'antes', yaw: 4, nome: 'antes · frente' },
    { m: 'novo', yaw: 4, nome: 'depois · frente' },
    { m: 'antes', yaw: 34, nome: 'antes · 3/4' },
    { m: 'novo', yaw: 34, nome: 'depois · 3/4' },
  ];
  AD.forEach((a, i) => {
    const x = x0 + 6 + i * cw;
    const h = 1920 - y - 20 - 66;
    celulas.push({ x, y: y + 34, w: cw - 6, h, look: bia, motor: a.m, maoD: 'copo', pose: (M) => M.ANIM.beber, t: 0.45 * 3.4, yaw: a.yaw, sombra: false, ss: 2, close: { alvo: 'head', dist: 3.7, pitch: 6, dy: -0.17 } });
    rotulos.push({ x: x + (cw - 6) / 2, y: 1920 - 50, w: cw, texto: a.nome, tam: 16, peso: a.m === 'antes' ? 700 : 800, alinha: 'center', cor: a.m === 'antes' ? '#8a7fb8' : '#2b2350' });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ depuração: a pegada girando

let FOLHA_GIRO = '';
function folhaGiro(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Giro da pegada (depois)', 'Copo, garrafa, halter, livro, xícara e maleta — a câmera dá a volta na mão (graus).');
  const caio: Look = { ...NOVO.lookDoElenco('caio', 'esporte'), maoD: 'nada', maoE: 'nada' };
  const linhas: { prop: Prop; pose: (M: Mod) => PoseArg; t?: number; dist: number }[] = [
    { prop: 'copo', pose: (M) => braco(M, ...FRENTE), dist: 0.9 },
    { prop: 'garrafa', pose: (M) => M.ANIM.respirar, dist: 1.0 },
    { prop: 'halter', pose: (M) => M.ANIM.rosca, t: 0.95, dist: 0.9 },
    { prop: 'livro', pose: (M) => M.ANIM.respirar, dist: 1.2 },
    { prop: 'xicara', pose: (M) => braco(M, ...FRENTE), dist: 0.9 },
    { prop: 'maleta', pose: (M) => M.ANIM.respirar, dist: 1.2 },
  ];
  const yaws = [-160, -110, -60, -15, 30, 70];
  if (FOLHA_GIRO === 'video') {
    // o gole como a ponte do vídeo pede (copo quase em pé: inclinação −0,5), antes × depois, 3 ângulos
    const bia: Look = { ...NOVO.lookDoElenco('bia', 'esporte'), maoD: 'nada', maoE: 'nada' };
    const comIncl = (M: Mod, k: number) => (t: number) => {
      const p = M.ANIM.beber(t) as unknown as Record<string, unknown>;
      const b = p.bebeR as number[];
      p.bebeR = [b[0], b[1], k];
      return p as unknown as Pose3D;
    };
    [-0.5, -0.9].forEach((k, j) =>
      (['antes', 'novo'] as const).forEach((m, jj) =>
        [-30, 5, 35].forEach((yw, i) => {
          const x = 36 + (jj * 3 + i) * 168,
            y = 146 + j * 420;
          cards.push({ x, y, w: 162, h: 400, cor: '#ffffff', r: 12 });
          celulas.push({ x, y, w: 162, h: 400, look: bia, motor: m, maoD: j === 0 ? 'copo' : 'garrafa', pose: (M) => comIncl(M, k), t: 1.53, yaw: yw, enquadre: 'meio', sobra: 0.1, ss: 2, sombra: false });
          rotulos.push({ x: x + 81, y: y + 404, w: 160, texto: `${m} ${yw}`, tam: 13, alinha: 'center', cor: '#ffffff' });
        }),
      ),
    );
    return { cards, celulas, rotulos };
  }
  linhas.forEach((l, j) => {
    yaws.forEach((yw, i) => {
      const x = 36 + i * 168,
        y = 146 + j * 290;
      cards.push({ x, y, w: 162, h: 282, cor: '#ffffff', r: 12 });
      celulas.push({ x, y, w: 162, h: 282, look: caio, maoD: l.prop, pose: l.pose, t: l.t ?? 0.2, yaw: yw, close: { alvo: 'maoR', dist: l.dist, pitch: 12 }, ss: 2, sombra: false });
      if (j === 0) rotulos.push({ x: x + 81, y: 124, w: 160, texto: String(yw), tam: 14, alinha: 'center', cor: '#ffffff' });
    });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ composição

export type FolhaProps = { folha?: string };

export const ConsertoMaoFolha: React.FC<FolhaProps> = ({ folha = 'quadro' }) => {
  const { width, height } = useVideoConfig();
  const [f] = useState(() => (folha === 'antes' ? folhaQuadro('antes') : folha === 'maos' ? folhaMaos() : folha === 'gole' ? folhaGole() : folha === 'giro' ? folhaGiro() : folha === 'video' ? ((FOLHA_GIRO = 'video'), folhaGiro()) : folhaQuadro('novo')));
  return <Tela W={width} H={height} folha={f} chave={folha} />;
};
