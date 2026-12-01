// Boneco 3D de brinquedo — folhas de estilo (style frame) e clip de movimento, em cima do motor
// (src/boneco3d/motor.ts). Tudo é função do quadro: nada de estado entre quadros.
//   --props='{"folha":"corpos"}'   corpos | detalhes | elenco | quadros
import React, { useLayoutEffect, useRef, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { fontsReady } from '../fonts';
import {
  ANIM,
  CABECAS,
  beberCanudo,
  CORPOS,
  beberCom,
  cameraPadrao,
  cena,
  criaBoneco,
  garrafaAntiga,
  lookDoElenco,
  mistura,
  posa,
  poseRepouso,
  renderiza,
  segura,
  type Boneco,
  type CorpoParams,
  type Look,
  type Pose3D,
  type Prop,
} from './motor';

// ------------------------------------------------------------------ infraestrutura

const BONECOS = new Map<string, Boneco>();
const CENAS = new Map<Boneco, THREE.Scene>();
function obter(look: Look, variante = ''): Boneco {
  const k = variante + JSON.stringify(look);
  let b = BONECOS.get(k);
  if (!b) {
    b = criaBoneco(look);
    if (variante === 'antigo') garrafaAntiga(b);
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
  variante?: string;
  sombra?: boolean;
  ss?: number;
  folga?: number;
  /** espaço em cima (mundo) — enquadre pela animação inteira (pulo, braço pro alto) */
  sobra?: number;
  /** desenha a silhueta chapada (teste: os corpos se separam só pela silhueta?) */
  silhueta?: boolean;
  /** a câmera é a DESTE look (mesma escala pra uma fila de pessoas: a diferença de altura aparece) */
  escala?: Look;
  /** recorta num círculo (o avatar da lista do app) */
  circulo?: boolean;
};
type Card = { x: number; y: number; w: number; h: number; cor?: string; r?: number };
type Rotulo = { x: number; y: number; w?: number; texto: string; tam?: number; peso?: number; cor?: string; alinha?: 'left' | 'center' | 'right'; fonte?: string };
type Folha = { fundo?: string; cards: Card[]; celulas: Celula[]; rotulos: Rotulo[] };

function desenha(ctx: CanvasRenderingContext2D, c: Celula) {
  const b = obter(c.look, c.variante);
  segura(b, 'D', c.maoD ?? c.look.maoD ?? 'nada');
  segura(b, 'E', c.maoE ?? c.look.maoE ?? 'nada');
  const t = c.t ?? 0;
  const fn = typeof c.pose === 'function' ? c.pose : undefined;
  const pose = fn ? fn(t) : ((c.pose as Pose3D | undefined) ?? ANIM.respirar(0.6));
  posa(b, pose, t, fn);
  const sc = cenaDe(b);
  const cam = cameraPadrao(c.escala ? obter(c.escala) : b, c.enquadre ?? 'corpo', c.w / c.h, c.yaw ?? 0, c.folga ?? 1, c.sobra ?? 0);
  const ss = c.ss ?? (Math.max(c.w, c.h) < 700 ? 2 : 1);
  if (c.sombra !== false && (c.enquadre ?? 'corpo') === 'corpo') {
    // sombra de contato no chão (projeta a raiz)
    const r = b.root.position;
    const p0 = new THREE.Vector3(r.x, 0, r.z).project(cam);
    const p1 = new THREE.Vector3(r.x + 0.36, 0, r.z).project(cam);
    const sx = c.x + ((p0.x + 1) / 2) * c.w,
      sy = c.y + ((1 - p0.y) / 2) * c.h;
    const rx = Math.abs(p1.x - p0.x) * 0.5 * c.w;
    const alt = Math.max(0, r.y);
    const k = 1 / (1 + alt * 3);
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
  if (c.silhueta) sc.overrideMaterial = SILHUETA;
  const cv = renderiza(sc, cam, Math.round(c.w * ss), Math.round(c.h * ss));
  sc.overrideMaterial = null;
  if (c.circulo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(c.x + c.w / 2, c.y + c.h / 2, Math.min(c.w, c.h) / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(cv, c.x, c.y, c.w, c.h);
    ctx.restore();
  } else ctx.drawImage(cv, c.x, c.y, c.w, c.h);
}
const SILHUETA = new THREE.MeshBasicMaterial({ color: '#1d1733' });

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
    const handle = delayRender('boneco3d');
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

// ------------------------------------------------------------------ looks de base

const COR = { violeta: '#7B5CFF', saude: '#FF6B7A', corpo: '#FF8A3D', mente: '#B07BFF', prosperidade: '#FFC83D', vinculos: '#4DD0FF', oficio: '#2EC4B6', marinho: '#283272', jeans: '#3E5BA8', branco: '#F4F5FF', grafite: '#2B3050', bege: '#E9D8B8', cinza: '#9AA0C4' };

const BASE: Look = {
  corpo: CORPOS.medio,
  pele: '#c98c63',
  olhos: '#3b2416',
  cabelo: 'curto',
  corCabelo: '#3b2416',
  expr: 'ok',
  cima: 'camiseta',
  corCima: COR.violeta,
  baixo: 'jeans',
  corBaixo: COR.jeans,
  pes: 'tenis',
  corPes: COR.branco,
  cabeca: 'nada',
  oculos: 'nada',
  brinco: 'nada',
  colar: 'nada',
  costas: 'nada',
  pulso: 'nada',
};

const titulo = (texto: string, sub: string): Rotulo[] => [
  { x: 48, y: 34, w: 984, texto, tam: 46, peso: 800, cor: '#ffffff', fonte: 'Fraunces' },
  { x: 50, y: 96, w: 984, texto: sub, tam: 21, peso: 600, cor: '#b9b0ff' },
];

// ------------------------------------------------------------------ folha: corpos

function folhaCorpos(): Folha {
  const pessoa: Look = { ...BASE, cabelo: 'chanel', corCabelo: '#5A3420', pele: '#e8b48f', corCima: COR.oficio, cima: 'camiseta', corCima2: COR.oficio };
  const corpos: { nome: string; c: CorpoParams }[] = [
    { nome: 'esguio', c: CORPOS.esguio },
    { nome: 'médio', c: CORPOS.medio },
    { nome: 'largo', c: CORPOS.largo },
    { nome: 'forte', c: CORPOS.forte },
    { nome: 'médio · busto 0,5 · quadril 0,75', c: { ...CORPOS.medio, busto: 0.5, quadril: 0.75 } },
    { nome: 'esguio · busto 0,3 · quadril 0,9', c: { ...CORPOS.esguio, busto: 0.3, quadril: 0.9, cintura: 0.2 } },
  ];
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Corpos', 'A mesma pessoa (adulta, 4,0 cabeças), seis corpos, de frente e de 3/4. Busto e quadril valem pra qualquer um.');
  const x0 = 36,
    y0 = 150,
    cw = 492,
    ch = 500,
    gx = 24,
    gy = 14;
  corpos.forEach((k, i) => {
    const col = i % 2,
      row = Math.floor(i / 2);
    const x = x0 + col * (cw + gx),
      y = y0 + row * (ch + gy);
    cards.push({ x, y, w: cw, h: ch });
    const look = { ...pessoa, corpo: k.c };
    celulas.push({ x: x + 6, y: y + 6, w: cw / 2 - 6, h: ch - 54, look, pose: ANIM.respirar, t: 0.5, yaw: 0 });
    celulas.push({ x: x + cw / 2, y: y + 6, w: cw / 2 - 6, h: ch - 54, look, pose: ANIM.respirar, t: 0.5, yaw: 38 });
    rotulos.push({ x: x + 24, y: y + ch - 44, w: cw - 48, texto: k.nome, tam: 22, peso: 800 });
  });
  // a régua do revisor: os quatro corpos, em silhueta chapada, sem rosto — separam só pela forma?
  const ys = y0 + 3 * (ch + gy);
  cards.push({ x: x0, y: ys, w: 1008, h: 1920 - ys - 22 });
  rotulos.push({ x: x0 + 24, y: ys + 12, w: 960, texto: 'Só a silhueta: esguio · médio · largo · forte', tam: 19, peso: 800 });
  corpos.slice(0, 4).forEach((k, i) => {
    const x = x0 + 40 + i * 240;
    celulas.push({ x, y: ys + 40, w: 200, h: 1920 - ys - 22 - 46, look: { ...pessoa, corpo: k.c }, pose: ANIM.respirar, t: 0.5, yaw: 0, silhueta: true, sombra: false, ss: 2 });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: detalhes

const BRACO_FRENTE = (): Pose3D => {
  const p = ANIM.respirar(0.6) as unknown as Record<string, unknown>;
  p.shR = [-1.42, 0, -0.08];
  p.elR = [-0.22, 0, 0];
  return p as unknown as Pose3D;
};

function folhaDetalhes(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Detalhes', 'Garrafa e gole, boné, roupa com textura, expressões (validadas a 72 px) e tamanho de lista.');
  const bia = lookDoElenco('bia', 'esporte');
  // (1) garrafa: antes × agora, e o GOLE (tampa na boca, cabeça pra trás, tronco girado)
  let y = 146;
  cards.push({ x: 36, y, w: 1008, h: 280 });
  rotulos.push({ x: 60, y: y + 12, w: 960, texto: '1 · Garrafa: antes ("pistola") × agora — e o gole: tampa na boca, garrafa a ~54°, cabeça pra trás', tam: 18, peso: 800 });
  const GOLE = 0.45 * 3.4;
  const lookG: Look = { ...bia, maoD: 'garrafa' };
  const g1: { nome: string; antigo?: boolean; curto?: boolean; pose: Pose3D | ((t: number) => Pose3D); t: number; yaw: number; enq?: 'meio' | 'busto' }[] = [
    { nome: 'antes · à frente', antigo: true, pose: BRACO_FRENTE(), t: 0.6, yaw: 30 },
    { nome: 'antes · ao lado', antigo: true, pose: ANIM.andar, t: 0.26, yaw: 30 },
    { nome: 'agora · à frente', pose: BRACO_FRENTE(), t: 0.6, yaw: 30 },
    { nome: 'agora · ao lado', pose: ANIM.andar, t: 0.26, yaw: 30 },
    { nome: 'agora · gole 3/4', pose: ANIM.beber, t: GOLE, yaw: 30 },
    { nome: 'agora · gole de frente', pose: ANIM.beber, t: GOLE, yaw: 8, curto: true },
  ];
  g1.forEach((p, i) => {
    const x = 44 + i * 166;
    const look: Look = p.antigo ? { ...lookG, maoD: 'nada' } : p.curto ? { ...BASE, cabelo: 'curto', pele: '#5e3824', corCabelo: '#1A100C', cima: 'regata', corCima: COR.oficio, corCima2: COR.branco, maoD: 'garrafa' } : lookG;
    celulas.push({ x, y: y + 38, w: 164, h: 206, look, variante: p.antigo ? 'antigo' : '', maoD: p.antigo ? 'nada' : 'garrafa', pose: p.pose, t: p.t, enquadre: p.enq ?? 'meio', yaw: p.yaw, sobra: p.antigo ? 0 : 0.12 });
    rotulos.push({ x: x + 82, y: y + 248, w: 166, texto: p.nome, tam: 14, peso: p.antigo ? 700 : 800, alinha: 'center', cor: p.antigo ? '#8a7fb8' : '#2b2350' });
  });
  // (2) boné em 5 penteados × 3 ângulos
  y += 292;
  cards.push({ x: 36, y, w: 1008, h: 400 });
  rotulos.push({ x: 60, y: y + 12, w: 960, texto: '2 · Boné em 5 penteados — 0°, 35° e 70° (aba grossa e curva, cabelo por baixo da copa)', tam: 18, peso: 800 });
  const pent: { id: string; cor: string; pele: string }[] = [
    { id: 'curto', cor: '#2A1A12', pele: '#c98c63' },
    { id: 'longo', cor: '#7a4a24', pele: '#f6d3b8' },
    { id: 'coque', cor: '#3b2416', pele: '#a86a45' },
    { id: 'black', cor: '#1d1310', pele: '#5e3824' },
    { id: 'rabo', cor: '#d9b26a', pele: '#e8b48f' },
  ];
  pent.forEach((pp, i) => {
    [0, 35, 70].forEach((yaw, j) => {
      const x = 52 + i * 198,
        yy = y + 38 + j * 112;
      celulas.push({ x, y: yy, w: 190, h: 110, look: { ...BASE, cabelo: pp.id, corCabelo: pp.cor, pele: pp.pele, cabeca: 'bone', corChapeu: COR.violeta, corCima: COR.oficio }, pose: poseRepouso(), enquadre: 'cabeca', yaw, ss: 2 });
    });
    rotulos.push({ x: 52 + i * 198 + 95, y: y + 38 + 3 * 112 + 2, w: 190, texto: pp.id, tam: 16, peso: 800, alinha: 'center' });
  });
  // (3) 4 looks de roupa
  y += 412;
  cards.push({ x: 36, y, w: 1008, h: 360 });
  rotulos.push({ x: 60, y: y + 12, w: 960, texto: '3 · Roupa com textura: capuz caído nas costas, zíper, regata, vestido', tam: 18, peso: 800 });
  const looks: { nome: string; l: Look; yaw?: number }[] = [
    { nome: 'moletom + jeans', l: { ...BASE, cima: 'moletom', corCima: COR.mente, baixo: 'jeans', cabelo: 'rabo', corCabelo: '#5a3826', pele: '#e8b48f', corpo: { ...CORPOS.medio, busto: 0.35, quadril: 0.65 } }, yaw: 34 },
    { nome: 'jaqueta + calça', l: { ...BASE, cima: 'jaqueta', corCima: COR.saude, baixo: 'calca', corBaixo: COR.grafite, cabelo: 'curto', pele: '#7a4a2c', corCabelo: '#1d1310', pes: 'bota', corPes: '#7a4e2c' } },
    { nome: 'regata + bermuda', l: { ...BASE, cima: 'regata', corCima: COR.corpo, corCima2: COR.branco, baixo: 'bermuda', corBaixo: COR.marinho, cabelo: 'fade', corCabelo: '#1E1410', pele: '#7a4a2c', corpo: CORPOS.forte, pulso: 'relogio' } },
    { nome: 'vestido', l: { ...BASE, cima: 'vestido', corCima: COR.vinculos, corCima2: COR.branco, baixo: 'saia', corBaixo: COR.vinculos, cabelo: 'coque', corCabelo: '#2C1A12', pele: '#a86a45', pes: 'sapato', corPes: '#ffffff', corpo: { ...CORPOS.medio, busto: 0.35, quadril: 0.7 }, colar: 'perolas', brinco: 'argola' } },
  ];
  looks.forEach((k, i) => {
    const x = 52 + i * 246;
    celulas.push({ x, y: y + 36, w: 240, h: 290, look: k.l, pose: ANIM.respirar, t: 0.4, yaw: k.yaw ?? 22 });
    rotulos.push({ x: x + 120, y: y + 328, w: 240, texto: k.nome, tam: 15, peso: 800, alinha: 'center' });
  });
  // (4) expressões: grande na Bia (pele mais escura) + a 72 px nas três peles mais escuras
  y += 372;
  cards.push({ x: 36, y, w: 1008, h: 452 });
  rotulos.push({ x: 60, y: y + 12, w: 960, texto: '4 · Expressões — e a 72 px nas três peles mais escuras (Bia, Caio, Lúcia)', tam: 18, peso: 800 });
  const EX = ['ok', 'feliz', 'determinado', 'cansado', 'surpreso', 'serio', 'focado'];
  const comEx = (e: string) => {
    const p = poseRepouso() as unknown as Record<string, unknown>;
    p.ex = e;
    return p as unknown as Pose3D;
  };
  const linhas: Look[] = [{ ...bia, cabeca: 'nada' }, lookDoElenco('caio', 'rua'), lookDoElenco('lucia', 'rua')];
  EX.forEach((e, i) => {
    const xc = 56 + i * 140 + 70;
    celulas.push({ x: xc - 66, y: y + 36, w: 132, h: 150, look: linhas[0], pose: comEx(e), enquadre: 'cabeca', yaw: 8, ss: 2, folga: 0.96 });
    rotulos.push({ x: xc, y: y + 188, w: 140, texto: e === 'serio' ? 'sério' : e, tam: 14, peso: 800, alinha: 'center' });
    linhas.forEach((l, j) => {
      const yy = y + 214 + j * 78;
      cards.push({ x: xc - 38, y: yy - 2, w: 76, h: 76, cor: '#ffffff', r: 38 });
      celulas.push({ x: xc - 36, y: yy, w: 72, h: 72, look: l, pose: comEx(e), enquadre: 'cabeca', yaw: 8, ss: 3, folga: 1.0 });
    });
  });
  // (5) bustos em lista: 72 e 48 px
  y += 464;
  cards.push({ x: 36, y, w: 1008, h: 1920 - y - 22 });
  rotulos.push({ x: 60, y: y + 12, w: 960, texto: '5 · Busto em lista: 72 px e 48 px', tam: 18, peso: 800 });
  const ids = ['bia', 'caio', 'marina', 'theo', 'lucia', 'celia'];
  ids.forEach((id, i) => {
    const x = 60 + i * 164,
      yy = y + 50;
    cards.push({ x: x - 4, y: yy - 4, w: 80, h: 80, cor: '#ffffff', r: 40 });
    celulas.push({ x, y: yy, w: 72, h: 72, look: lookDoElenco(id, 'rua'), pose: poseRepouso(), enquadre: 'busto', yaw: 12, ss: 3 });
    cards.push({ x: x + 84, y: yy + 20, w: 52, h: 52, cor: '#ffffff', r: 26 });
    celulas.push({ x: x + 86, y: yy + 22, w: 48, h: 48, look: lookDoElenco(id, 'rua'), pose: poseRepouso(), enquadre: 'busto', yaw: 12, ss: 3 });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: elenco

const ELENCO: { id: string; ctx: 'rua' | 'esporte' | 'casa' | 'trabalho'; pose: (t: number) => Pose3D; t: number; maoD?: Prop }[] = [
  { id: 'bia', ctx: 'esporte', pose: ANIM.respirar, t: 0.2, maoD: 'garrafa' },
  { id: 'caio', ctx: 'esporte', pose: ANIM.rosca, t: 0.95, maoD: 'halter' },
  { id: 'marina', ctx: 'rua', pose: ANIM.respirar, t: 1.1, maoD: 'livro' },
  { id: 'theo', ctx: 'casa', pose: ANIM.respirar, t: 0.7, maoD: 'xicara' },
  { id: 'lucia', ctx: 'esporte', pose: ANIM.respirar, t: 1.6, maoD: 'suco' },
  { id: 'celia', ctx: 'casa', pose: ANIM.respirar, t: 0.4, maoD: 'planta' },
  { id: 'rafa', ctx: 'trabalho', pose: ANIM.respirar, t: 0.9, maoD: 'maleta' },
  { id: 'antonio', ctx: 'rua', pose: ANIM.respirar, t: 1.3 },
  { id: 'leo', ctx: 'esporte', pose: ANIM.respirar, t: 0.5, maoD: 'coqueteleira' },
];
const NOMES: Record<string, string> = { bia: 'Bia', caio: 'Caio', marina: 'Marina', theo: 'Theo', lucia: 'Lúcia', celia: 'Dona Célia', rafa: 'Rafa', antonio: 'Seu Antônio', leo: 'Léo' };

function folhaElenco(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Elenco', 'O elenco dos vídeos no estilo brinquedo de vinil — cada um com a cor e a roupa da cena.');
  const x0 = 36,
    y0 = 150,
    cw = 328,
    ch = 576,
    gx = 12,
    gy = 12;
  ELENCO.forEach((e, i) => {
    const col = i % 3,
      row = Math.floor(i / 3);
    const x = x0 + col * (cw + gx),
      y = y0 + row * (ch + gy);
    cards.push({ x, y, w: cw, h: ch });
    celulas.push({ x: x + 4, y: y + 6, w: cw - 8, h: ch - 62, look: lookDoElenco(e.id, e.ctx), pose: e.pose, t: e.t, maoD: e.maoD, yaw: 16 });
    rotulos.push({ x: x + 22, y: y + ch - 50, w: cw - 44, texto: NOMES[e.id] + '  ·  ' + e.ctx, tam: 22, peso: 800 });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ clip

/** o roteiro do clip: 8 animações de 1 s, com a troca misturada (função pura de t) */
const SEG: { nome: string; anim: (t: number) => Pose3D; off: number; maoD: Prop; maoE: Prop }[] = [
  { nome: 'respirar', anim: ANIM.respirar, off: 0, maoD: 'nada', maoE: 'nada' },
  { nome: 'andar', anim: ANIM.andar, off: 0.1, maoD: 'nada', maoE: 'garrafa' },
  { nome: 'correr', anim: ANIM.correr, off: 0, maoD: 'nada', maoE: 'nada' },
  { nome: 'pular', anim: ANIM.pular, off: 0.15, maoD: 'nada', maoE: 'nada' },
  { nome: 'rosca', anim: ANIM.rosca, off: 0.05, maoD: 'halter', maoE: 'nada' },
  // a câmera do clip fica à direita dela: bebe com a mão de LÁ (esquerda) — o braço não cruza o rosto
  { nome: 'beber', anim: beberCom('E'), off: 0.3, maoD: 'nada', maoE: 'garrafa' },
  { nome: 'dançar', anim: ANIM.dancar, off: 0, maoD: 'nada', maoE: 'nada' },
  { nome: 'acenar', anim: ANIM.acenar, off: 0, maoD: 'nada', maoE: 'nada' },
];
const SEG_T = 1;
/** o quadro do clip é o da animação INTEIRA: folga em cima pro ápice do pulo (a cabeça saía do quadro) */
const SOBRA_CLIP = 0.62;
export function poseDoClip(t: number): { pose: Pose3D; seg: number; maoD: Prop; maoE: Prop } {
  const i = Math.max(0, Math.min(SEG.length - 1, Math.floor(t / SEG_T)));
  const s = SEG[i];
  const tl = t - i * SEG_T;
  let pose = s.anim(tl + s.off);
  const B = 0.18;
  // objeto só troca com CORTE (sem mistura): mão nenhuma "cria" ou "some" com uma garrafa no meio do
  // gesto — e o objeto nunca passa deitado na frente do peito numa transição
  const a0 = i > 0 ? SEG[i - 1] : null;
  const mesmoObjeto = !!a0 && a0.maoD === s.maoD && a0.maoE === s.maoE;
  if (a0 && mesmoObjeto && tl < B) {
    const a = a0;
    const w = tl / B;
    pose = mistura(a.anim(SEG_T + a.off + tl), pose, w * w * (3 - 2 * w));
  }
  return { pose, seg: i, maoD: s.maoD, maoE: s.maoE };
}
const clipFn = (t: number) => poseDoClip(t).pose;

function folhaQuadros(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Clip · 16 quadros', 'Bia (esporte): respirar, andar, correr, pular, rosca, beber, dançar, acenar — 8 s.');
  const bia = lookDoElenco('bia', 'esporte');
  const x0 = 36,
    y0 = 150,
    cw = 246,
    ch = 430,
    gx = 8,
    gy = 10;
  for (let i = 0; i < 16; i++) {
    const t = (i + 0.5) * 0.5;
    const d = poseDoClip(t);
    const col = i % 4,
      row = Math.floor(i / 4);
    const x = x0 + col * (cw + gx),
      y = y0 + row * (ch + gy);
    cards.push({ x, y, w: cw, h: ch, r: 18 });
    celulas.push({ x: x + 2, y: y + 4, w: cw - 4, h: ch - 44, look: bia, pose: clipFn, t, maoD: d.maoD, maoE: d.maoE, yaw: -24, sobra: SOBRA_CLIP });
    rotulos.push({ x: x + 16, y: y + ch - 36, w: cw - 32, texto: `${SEG[d.seg].nome} · ${t.toFixed(2).replace('.', ',')} s`, tam: 17, peso: 800 });
  }
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha: proporções (17/11)

/** as alturas em cabeças que o André está escolhendo; o jovem e o idoso acompanham (elenco.ts → cabecasDe) */
const PROPORCOES: { n: number; nome: string }[] = [
  { n: 3.1, nome: '3,1 · a demo' },
  { n: 3.5, nome: '3,5' },
  { n: 4.0, nome: '4,0 · escolhida' },
  { n: 4.6, nome: '4,6 · antes' },
];
const virgula = (x: number) => x.toFixed(1).replace('.', ',');

function folhaProporcoes(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Proporção', 'Altura em cabeças. Mesma pessoa, mesma pose, mesma câmera — só a proporção muda de uma coluna pra outra.');
  const x0 = 36,
    cw = 246,
    gx = 8;
  const colX = (i: number) => x0 + i * (cw + gx);
  const faixa = (y: number, texto: string) => rotulos.push({ x: x0 + 4, y, w: 1000, texto, tam: 20, peso: 800, cor: '#d9d2ff' });
  PROPORCOES.forEach((p, i) => rotulos.push({ x: colX(i) + cw / 2, y: 150, w: cw, texto: p.nome, tam: 26, peso: 800, cor: p.n === CABECAS.adulto ? '#ffc83d' : '#ffffff', alinha: 'center', fonte: 'Fraunces' }));
  // linhas de corpo inteiro
  const linhas: { y: number; rot: string; id: string; ctx: 'rua' | 'esporte' | 'casa' | 'trabalho'; pose: (t: number) => Pose3D; t: number; maoD?: Prop }[] = [
    { y: 214, rot: 'Bia · corpo inteiro', id: 'bia', ctx: 'esporte', pose: ANIM.respirar, t: 0.2, maoD: 'garrafa' },
    { y: 690, rot: 'Caio · corpo forte', id: 'caio', ctx: 'esporte', pose: ANIM.rosca, t: 0.95, maoD: 'halter' },
  ];
  for (const l of linhas) {
    faixa(l.y - 26, l.rot);
    PROPORCOES.forEach((p, i) => {
      const x = colX(i);
      cards.push({ x, y: l.y, w: cw, h: 440, r: 18 });
      celulas.push({ x: x + 2, y: l.y + 4, w: cw - 4, h: 432, look: lookDoElenco(l.id, l.ctx, p.n), pose: l.pose, t: l.t, maoD: l.maoD, yaw: 16 });
    });
  }
  // a escada de idades: o jovem e a idosa acompanham o adulto (senão a escada inverte)
  const yI = 1166;
  faixa(yI - 26, 'Idades: Léo · Bia · Dona Célia (o jovem e a idosa acompanham o adulto)');
  PROPORCOES.forEach((p, i) => {
    const x = colX(i);
    cards.push({ x, y: yI, w: cw, h: 380, r: 18 });
    const k = p.n / CABECAS.adulto;
    const trio: [string, 'rua' | 'esporte' | 'casa'][] = [
      ['leo', 'esporte'],
      ['bia', 'esporte'],
      ['celia', 'casa'],
    ];
    // as três na câmera da Bia (mesma escala), células sobrepostas (o canvas é transparente)
    const ref = lookDoElenco('bia', 'esporte', p.n);
    trio.forEach(([id, ctx], j) => {
      celulas.push({ x: x + 48 + j * 75 - 75, y: yI + 6, w: 150, h: 326, look: lookDoElenco(id, ctx, p.n), pose: ANIM.respirar, t: 0.3 + j * 0.4, yaw: 0, maoD: 'nada', ss: 3, escala: ref, sombra: false, folga: 1.32 });
    });
    const jovem = Math.max(2.8, CABECAS.adolescente * k),
      idosa = CABECAS.idoso * k;
    rotulos.push({ x: x + cw / 2, y: yI + 342, w: cw - 12, texto: `jovem ${virgula(jovem)} · idosa ${virgula(idosa)}`, tam: 16, peso: 700, alinha: 'center', cor: '#4a4172' });
  });
  // no app: o busto (perfil, lista) — em tamanho de cartão e a 72 px
  const yB = 1582;
  faixa(yB - 26, 'No app: busto de perfil e a 72 px (lista)');
  PROPORCOES.forEach((p, i) => {
    const x = colX(i);
    cards.push({ x, y: yB, w: cw, h: 310, r: 18 });
    const bia = lookDoElenco('bia', 'esporte', p.n);
    celulas.push({ x: x + 8, y: yB + 8, w: cw - 16, h: 190, look: bia, pose: ANIM.respirar, t: 0.2, enquadre: 'busto', yaw: 10, maoD: 'nada', sombra: false });
    cards.push({ x: x + cw / 2 - 40, y: yB + 212, w: 80, h: 80, r: 40, cor: '#ffffff' });
    celulas.push({ x: x + cw / 2 - 36, y: yB + 216, w: 72, h: 72, look: bia, pose: ANIM.respirar, t: 0.2, enquadre: 'busto', yaw: 10, maoD: 'nada', sombra: false, ss: 3 });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ folha de teste (depuração)

const VESTIDO: Look = { ...BASE, cima: 'vestido', corCima: COR.vinculos, corCima2: COR.branco, baixo: 'saia', corBaixo: COR.vinculos, cabelo: 'coque', corCabelo: '#2C1A12', pele: '#a86a45', pes: 'sapato', corPes: '#ffffff', corpo: { ...CORPOS.medio, busto: 0.35, quadril: 0.7 }, colar: 'perolas', brinco: 'argola' };

function folhaTeste(): Folha {
  const bia = lookDoElenco('bia', 'esporte');
  const caio = lookDoElenco('caio', 'esporte');
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Teste', 'beber, braço à frente, comemorar, rosca');
  const curto: Look = { ...BASE, cabelo: 'curto', pele: '#a86a45', corCima: COR.oficio };
  const aceno = (wy: number) => (t: number) => {
    const p = ANIM.acenar(t) as unknown as Record<string, unknown>;
    p.wrR = [0, wy, 0];
    return p as unknown as Pose3D;
  };
  const L: Celula[] = [
    { x: 0, y: 0, w: 0, h: 0, look: curto, pose: aceno(-1.45), t: 0.3, enquadre: 'meio', yaw: -24 },
    { x: 0, y: 0, w: 0, h: 0, look: curto, pose: aceno(-1.0), t: 0.3, enquadre: 'meio', yaw: -24 },
    { x: 0, y: 0, w: 0, h: 0, look: curto, pose: aceno(-1.9), t: 0.3, enquadre: 'meio', yaw: -24 },
    { x: 0, y: 0, w: 0, h: 0, look: curto, pose: aceno(-1.45), t: 0.3, enquadre: 'meio', yaw: 0 },
    { x: 0, y: 0, w: 0, h: 0, look: curto, maoD: 'garrafa', pose: ANIM.beber, t: 0.45, enquadre: 'meio', yaw: 30 },
    { x: 0, y: 0, w: 0, h: 0, look: curto, pose: ANIM.dancar, t: 0.25, enquadre: 'corpo', yaw: -24 },
  ];
  L.forEach((c, i) => {
    const x = 36 + (i % 2) * 510,
      y = 150 + Math.floor(i / 2) * 590;
    cards.push({ x, y, w: 498, h: 578 });
    celulas.push({ ...c, x: x + 4, y: y + 4, w: 490, h: 570 });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ comida: abacate (e brócolis)

/** o abacate de referência: casca verde, braços e pernas verde-escuros, tênis branco */
const ABACATE: Look = { ...BASE, especie: 'abacate', corte: 'metade', pele: '#5a8a2c', pes: 'tenis', corPes: COR.branco, cabeca: 'nada' };
const ABACATE_INTEIRO: Look = { ...ABACATE, corte: 'inteiro' };
const BROCOLIS: Look = { ...BASE, especie: 'brocolis', pele: '#6f9a3c', pes: 'tenis', corPes: COR.vinculos, cabeca: 'nada' };
const comEx = (e: string, base: (t: number) => Pose3D = ANIM.respirar, t = 0.6): Pose3D => {
  const p = base(t) as unknown as Record<string, unknown>;
  p.ex = e;
  return p as unknown as Pose3D;
};
const sub2 = (x: number, y: number, w: number, texto: string, cor = '#2b2350', tam = 18): Rotulo => ({ x: x, y, w, texto, tam, peso: 800, alinha: 'center', cor });

function folhaAbacate(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Abacate', 'O corpo é o abacate. Rosto na polpa, caroço na barriga. Mesmo rig, mesmas poses e objetos.');
  // 1) quatro ângulos do abacate cortado
  let y = 150;
  cards.push({ x: 36, y, w: 1008, h: 540 });
  rotulos.push({ x: 60, y: y + 14, w: 960, texto: '1 · Metade cortada — frente, 3/4, perfil, costas', tam: 20, peso: 800 });
  [
    { yaw: 0, nome: 'frente' },
    { yaw: 38, nome: '3/4' },
    { yaw: 90, nome: 'perfil' },
    { yaw: 180, nome: 'costas' },
  ].forEach((a, i) => {
    const x = 44 + i * 249;
    celulas.push({ x, y: y + 46, w: 244, h: 450, look: ABACATE, pose: ANIM.respirar, t: 0.6, yaw: a.yaw, ss: 2, folga: 0.94 });
    rotulos.push(sub2(x + 122, y + 498, 244, a.nome));
  });
  // 2) as duas soluções lado a lado
  y += 554;
  cards.push({ x: 36, y, w: 1008, h: 720 });
  rotulos.push({ x: 60, y: y + 14, w: 960, texto: '2 · Metade com caroço × inteiro com casca', tam: 20, peso: 800 });
  celulas.push({ x: 50, y: y + 50, w: 480, h: 600, look: ABACATE, pose: ANIM.respirar, t: 0.9, yaw: 22 });
  celulas.push({ x: 550, y: y + 50, w: 480, h: 600, look: ABACATE_INTEIRO, pose: ANIM.respirar, t: 0.9, yaw: 22 });
  rotulos.push(sub2(290, y + 660, 480, 'metade · rosto na polpa'));
  rotulos.push(sub2(790, y + 660, 480, 'inteiro · rosto na casca'));
  // 3) acessório e cores
  y += 734;
  cards.push({ x: 36, y, w: 1008, h: 1920 - y - 22 });
  rotulos.push({ x: 60, y: y + 14, w: 960, texto: '3 · Faixa e tênis da cena · inteiro de 3 ângulos', tam: 20, peso: 800 });
  const h3 = 1920 - y - 22 - 96;
  const extras: { look: Look; yaw: number; nome: string }[] = [
    { look: { ...ABACATE, cabeca: 'faixa', corChapeu: COR.saude, corPes: COR.saude }, yaw: 20, nome: 'faixa' },
    { look: { ...ABACATE, cabeca: 'faixa', corChapeu: COR.vinculos, corPes: COR.violeta }, yaw: -30, nome: 'faixa · 3/4' },
    { look: ABACATE_INTEIRO, yaw: 90, nome: 'inteiro · perfil' },
    { look: ABACATE_INTEIRO, yaw: 180, nome: 'inteiro · costas' },
  ];
  extras.forEach((e, i) => {
    const x = 44 + i * 249;
    celulas.push({ x, y: y + 48, w: 244, h: h3, look: e.look, pose: ANIM.respirar, t: 0.3 + i * 0.3, yaw: e.yaw, ss: 2 });
    rotulos.push(sub2(x + 122, y + 52 + h3, 244, e.nome, '#2b2350', 16));
  });
  return { cards, celulas, rotulos };
}

function folhaAcoes(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Ações', 'As mesmas animações (ANIM) e os mesmos objetos do elenco, no abacate.');
  const GOLE = 0.45 * 3.4;
  const lista: { nome: string; look: Look; pose: (t: number) => Pose3D; t: number; yaw: number; maoD?: Prop; maoE?: Prop; sobra?: number }[] = [
    { nome: 'respirar', look: ABACATE, pose: ANIM.respirar, t: 0.6, yaw: 18 },
    { nome: 'rosca · halter', look: { ...ABACATE, cabeca: 'faixa', corChapeu: COR.corpo }, pose: ANIM.rosca, t: 0.95, yaw: -30, maoD: 'halter' },
    { nome: 'gole · garrafa (mão de lá)', look: ABACATE, pose: ANIM.beber, t: GOLE, yaw: 32, maoD: 'garrafa', sobra: 0.1 },
    { nome: 'gole · canudo (mão de cá)', look: ABACATE, pose: beberCanudo('E'), t: GOLE, yaw: 30, maoE: 'suco', sobra: 0.1 },
    { nome: 'corrida', look: { ...ABACATE, cabeca: 'faixa', corChapeu: COR.saude, corPes: COR.saude }, pose: ANIM.correr, t: 0.15, yaw: 58 },
    { nome: 'acenando', look: ABACATE, pose: ANIM.acenar, t: 0.3, yaw: -14, sobra: 0.25 },
    { nome: 'comemorar', look: ABACATE, pose: ANIM.comemorar, t: 0.22, yaw: 10, sobra: 0.45 },
    { nome: 'livro e xícara', look: ABACATE, pose: ANIM.respirar, t: 1.3, yaw: 16, maoD: 'livro', maoE: 'xicara' },
  ];
  const cw = 492,
    ch = 426;
  lista.forEach((a, i) => {
    const x = 36 + (i % 2) * (cw + 24),
      y = 150 + Math.floor(i / 2) * (ch + 14);
    cards.push({ x, y, w: cw, h: ch });
    celulas.push({ x: x + 6, y: y + 6, w: cw - 12, h: ch - 54, look: a.look, pose: a.pose, t: a.t, yaw: a.yaw, maoD: a.maoD ?? 'nada', maoE: a.maoE ?? 'nada', sobra: a.sobra ?? 0, ss: 2 });
    rotulos.push({ x: x + 24, y: y + ch - 42, w: cw - 48, texto: a.nome, tam: 21, peso: 800 });
  });
  return { cards, celulas, rotulos };
}

function folhaAvatar(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Avatar', 'Busto e lista. No abacate o corpo é a cabeça: o rosto chega grande no círculo.');
  const EX = ['ok', 'feliz', 'surpreso'];
  // 1) busto grande, 3 expressões
  let y = 150;
  cards.push({ x: 36, y, w: 1008, h: 520 });
  rotulos.push({ x: 60, y: y + 14, w: 960, texto: '1 · Busto (o abacate todo), três expressões', tam: 20, peso: 800 });
  EX.forEach((e, i) => {
    const x = 48 + i * 330;
    celulas.push({ x, y: y + 48, w: 324, h: 420, look: ABACATE, pose: comEx(e, ANIM.respirar, 0.4), enquadre: 'busto', yaw: 10, sombra: false, ss: 2 });
    rotulos.push(sub2(x + 162, y + 474, 324, e));
  });
  // 2) círculos de 72 px (recortados no círculo): metade (busto e rosto), inteiro e a Bia de referência
  y += 534;
  const linhas: { nome: string; look: Look; enq: 'busto' | 'cabeca' }[] = [
    { nome: 'metade · corpo todo', look: ABACATE, enq: 'busto' },
    { nome: 'metade · do caroço pra cima', look: ABACATE, enq: 'cabeca' },
    { nome: 'inteiro · corpo todo', look: ABACATE_INTEIRO, enq: 'busto' },
    { nome: 'inteiro · de perto', look: ABACATE_INTEIRO, enq: 'cabeca' },
    { nome: 'Bia (gente) · busto', look: lookDoElenco('bia', 'rua'), enq: 'busto' },
  ];
  const h2 = 84 + linhas.length * 100;
  cards.push({ x: 36, y, w: 1008, h: h2 });
  rotulos.push({ x: 60, y: y + 14, w: 960, texto: '2 · Círculo de 72 px e de 48 px (tamanho real)', tam: 20, peso: 800 });
  EX.forEach((e, j) => rotulos.push(sub2(452 + j * 160, y + 50, 150, e, '#4a4172', 16)));
  rotulos.push(sub2(452 + 3 * 160 + 4, y + 50, 120, '48 px', '#4a4172', 16));
  linhas.forEach((l, i) => {
    const yy = y + 84 + i * 100;
    rotulos.push({ x: 60, y: yy + 24, w: 330, texto: l.nome, tam: 19, peso: 800, cor: l.look.especie ? '#2b2350' : '#8a7fb8' });
    EX.forEach((e, j) => {
      const xc = 452 + j * 160;
      cards.push({ x: xc - 36, y: yy, w: 72, h: 72, cor: '#ffffff', r: 36 });
      celulas.push({ x: xc - 36, y: yy, w: 72, h: 72, look: l.look, pose: comEx(e, ANIM.respirar, 0.4), enquadre: l.enq, yaw: 10, sombra: false, ss: 3, circulo: true });
    });
    const xc = 452 + 3 * 160 + 4;
    cards.push({ x: xc - 24, y: yy + 12, w: 48, h: 48, cor: '#ffffff', r: 24 });
    celulas.push({ x: xc - 24, y: yy + 12, w: 48, h: 48, look: l.look, pose: comEx('ok', ANIM.respirar, 0.4), enquadre: l.enq, yaw: 10, sombra: false, ss: 4, circulo: true });
  });
  // 3) na lista do app (tema escuro): gente e comida lado a lado
  y += h2 + 14;
  const h3 = 1920 - y - 22;
  cards.push({ x: 36, y, w: 1008, h: h3 });
  rotulos.push({ x: 60, y: y + 14, w: 960, texto: '3 · Numa lista do app (72 px, tema escuro)', tam: 20, peso: 800 });
  const ly = y + 52;
  cards.push({ x: 96, y: ly, w: 888, h: h3 - 74, cor: '#17133a', r: 28 });
  const gente: { look: Look; enq: 'busto' | 'cabeca'; ex: string; nome: string; sub: string }[] = [
    { look: ABACATE, enq: 'cabeca', ex: 'feliz', nome: 'Você', sub: '4 de 5 práticas hoje' },
    { look: lookDoElenco('marina', 'rua'), enq: 'busto', ex: 'ok', nome: 'Marina', sub: '7 dias seguidos' },
    { look: { ...ABACATE, cabeca: 'faixa', corChapeu: COR.saude }, enq: 'cabeca', ex: 'ok', nome: 'Caio', sub: 'treino feito' },
    { look: BROCOLIS, enq: 'cabeca', ex: 'ok', nome: 'Lúcia', sub: 'leu uma ideia' },
    { look: lookDoElenco('theo', 'casa'), enq: 'busto', ex: 'feliz', nome: 'Theo', sub: 'meditou 10 min' },
  ];
  const passo = Math.min(112, (h3 - 100) / gente.length);
  gente.forEach((g, i) => {
    const yy = ly + 24 + i * passo;
    cards.push({ x: 128, y: yy, w: 72, h: 72, cor: '#efeaff', r: 36 });
    celulas.push({ x: 128, y: yy, w: 72, h: 72, look: g.look, pose: comEx(g.ex, ANIM.respirar, 0.4), enquadre: g.enq, yaw: 10, sombra: false, ss: 3, circulo: true });
    rotulos.push({ x: 226, y: yy + 10, w: 600, texto: g.nome, tam: 24, peso: 800, cor: '#ffffff' });
    rotulos.push({ x: 226, y: yy + 42, w: 600, texto: g.sub, tam: 18, peso: 600, cor: '#b9b0ff' });
  });
  return { cards, celulas, rotulos };
}

function folhaSegundo(): Folha {
  const cards: Card[] = [],
    celulas: Celula[] = [],
    rotulos: Rotulo[] = titulo('Família comida', 'O mesmo molde num segundo alimento: brócolis (rosto no talo, a coroa faz o cabelo).');
  let y = 150;
  cards.push({ x: 36, y, w: 1008, h: 600 });
  rotulos.push({ x: 60, y: y + 14, w: 960, texto: '1 · Brócolis — frente, 3/4, perfil, costas', tam: 20, peso: 800 });
  [0, 38, 90, 180].forEach((yaw, i) => {
    const x = 44 + i * 249;
    celulas.push({ x, y: y + 46, w: 244, h: 506, look: BROCOLIS, pose: ANIM.respirar, t: 0.6, yaw, ss: 2 });
    rotulos.push(sub2(x + 122, y + 556, 244, ['frente', '3/4', 'perfil', 'costas'][i]));
  });
  y += 614;
  cards.push({ x: 36, y, w: 1008, h: 690 });
  rotulos.push({ x: 60, y: y + 14, w: 960, texto: '2 · Juntos, na mesma escala, e em ação', tam: 20, peso: 800 });
  const acoes: { look: Look; pose: (t: number) => Pose3D; t: number; maoD?: Prop; maoE?: Prop; nome: string; yaw: number }[] = [
    { look: ABACATE, pose: ANIM.respirar, t: 0.5, nome: 'abacate', yaw: 16 },
    { look: { ...BROCOLIS, cabeca: 'faixa', corChapeu: COR.corpo }, pose: ANIM.rosca, t: 0.95, maoD: 'halter', nome: 'rosca', yaw: -28 },
    { look: BROCOLIS, pose: beberCanudo('E'), t: 0.45 * 3.4, maoE: 'suco', nome: 'gole · canudo', yaw: 28 },
    { look: BROCOLIS, pose: ANIM.acenar, t: 0.3, nome: 'acenando', yaw: -14 },
  ];
  acoes.forEach((a, i) => {
    const x = 44 + i * 249;
    celulas.push({ x, y: y + 46, w: 244, h: 590, look: a.look, pose: a.pose, t: a.t, yaw: a.yaw, maoD: a.maoD ?? 'nada', maoE: a.maoE ?? 'nada', escala: BROCOLIS, ss: 2, sobra: 0.08 });
    rotulos.push(sub2(x + 122, y + 644, 244, a.nome));
  });
  y += 704;
  const h3 = 1920 - y - 22;
  cards.push({ x: 36, y, w: 1008, h: h3 });
  rotulos.push({ x: 60, y: y + 14, w: 960, texto: '3 · Avatar: busto e círculo de 72 px', tam: 20, peso: 800 });
  const EXS = ['ok', 'feliz', 'surpreso'];
  EXS.forEach((e, i) => {
    const x = 48 + i * 196;
    celulas.push({ x, y: y + 44, w: 190, h: h3 - 124, look: BROCOLIS, pose: comEx(e, ANIM.respirar, 0.4), enquadre: 'busto', yaw: 10, sombra: false, ss: 2 });
    rotulos.push(sub2(x + 95, y + h3 - 46, 190, e, '#4a4172', 16));
  });
  const linhas: { nome: string; look: Look; enq: 'busto' | 'cabeca' }[] = [
    { nome: 'corpo todo', look: BROCOLIS, enq: 'busto' },
    { nome: 'de perto', look: BROCOLIS, enq: 'cabeca' },
    { nome: 'abacate', look: ABACATE, enq: 'cabeca' },
  ];
  linhas.forEach((l, j) => {
    const yy = y + 56 + j * 108;
    rotulos.push({ x: 650, y: yy + 26, w: 140, texto: l.nome, tam: 16, peso: 800, cor: '#4a4172' });
    EXS.forEach((e, i) => {
      const x = 772 + i * 86;
      cards.push({ x, y: yy, w: 72, h: 72, cor: '#ffffff', r: 36 });
      celulas.push({ x, y: yy, w: 72, h: 72, look: l.look, pose: comEx(e, ANIM.respirar, 0.4), enquadre: l.enq, yaw: 10, sombra: false, ss: 3, circulo: true });
    });
  });
  return { cards, celulas, rotulos };
}

// ------------------------------------------------------------------ composições

export type FolhaProps = { folha?: 'corpos' | 'detalhes' | 'elenco' | 'quadros' | 'proporcoes' | 'teste' | 'abacate' | 'acoes' | 'avatar' | 'segundo' };

const FOLHAS: Record<NonNullable<FolhaProps['folha']>, () => Folha> = {
  corpos: folhaCorpos,
  detalhes: folhaDetalhes,
  elenco: folhaElenco,
  quadros: folhaQuadros,
  proporcoes: folhaProporcoes,
  teste: folhaTeste,
  abacate: folhaAbacate,
  acoes: folhaAcoes,
  avatar: folhaAvatar,
  segundo: folhaSegundo,
};

export const Boneco3DFolha: React.FC<FolhaProps> = ({ folha = 'corpos' }) => {
  const { width, height } = useVideoConfig();
  const [f] = useState(() => FOLHAS[folha]());
  return <Tela W={width} H={height} folha={f} chave={folha} />;
};

export type ClipProps = { pessoa?: string };

export const Boneco3DClip: React.FC<ClipProps> = ({ pessoa = 'bia' }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const d = poseDoClip(t);
  const look = lookDoElenco(pessoa, 'esporte');
  const folha: Folha = {
    fundo: '#1d1848',
    cards: [{ x: 40, y: 40, w: width - 80, h: height - 80, r: 36, cor: '#efeaff' }],
    celulas: [{ x: 40, y: 50, w: width - 80, h: height - 150, look, pose: clipFn, t, maoD: d.maoD, maoE: d.maoE, yaw: -24, ss: 1, sobra: SOBRA_CLIP }],
    rotulos: [
      { x: 80, y: height - 96, w: 600, texto: SEG[d.seg].nome, tam: 40, peso: 800 },
      { x: width - 80, y: height - 88, w: 400, texto: `${(d.seg + 1).toString()} / ${SEG.length}`, tam: 28, peso: 700, alinha: 'right', cor: '#8a7fb8' },
    ],
  };
  return <Tela W={width} H={height} folha={folha} chave={'clip' + frame} />;
};
