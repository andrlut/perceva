// Folhas de conferência dos satélites da órbita sem anel (não vão pra página): quantos destravados, a
// volta no tempo, os ângulos, as cabeças e as ações; os 6 objetos sozinhos, grandes e pequenos; e os números
// (quanto tempo um satélite passa na gola, quanto um salta entre quadros com e sem o desvio).
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot } from 'remotion';
import * as THREE from 'three';
import '../fonts';
import type { BonecoDemo } from '../b3d-demo/contrato';
import { enquadra, sombra } from '../b3d-demo/enquadra';
import { variante as v } from './demo';
import { acabamentoDe } from './motor/acabamento';
import { CONTORNO } from './motor/kit';
import { AREAS, montaVitrine, type Satelites } from './satelites';

type C = {
  r: string;
  p: string;
  a?: Record<string, string>;
  acao?: string;
  t?: number;
  yaw?: number;
  modo?: 'corpo' | 'rosto';
  zoom?: number;
  /** false = sem o desvio dos braços (o app desvia sozinho) */
  desvio?: boolean;
  foto?: boolean;
  escuro?: boolean;
  /** enquadre de rosto como o app faz HOJE (sem o pedido do enquadre em orbita.ts) */
  hoje?: boolean;
};

type Ult = { t: number; centro: THREE.Vector3; roll: number };
const satDe = (b: BonecoDemo) => {
  const g = b.cena.getObjectByName('satelites');
  return { g, s: g?.userData.api as Satelites | undefined, u: g?.userData.ultimo as Ult | undefined };
};
/** refaz o último quadro dos satélites sem desvio e/ou em pose de foto */
function refaz(b: BonecoDemo, c: C) {
  const { s, u } = satDe(b);
  if (!s || !u) return;
  if (c.desvio === false || c.foto) s.anima(u.t, u.centro, u.roll, c.desvio === false ? [] : undefined, { foto: c.foto });
}

/**
 * O pedido do enquadre a orbita.ts, simulado até a linha entrar lá: o rosto passa a caber a órbita
 * (`bon.topo = cabeça + max(1,28 r, (raioVisual + 0,15 r) / 1,7)`). Sem ele, cabelo largo corta os satélites.
 */
function quadroComPedido(b: BonecoDemo) {
  const { s, g, u } = satDe(b);
  if (!s || !g || !u) return;
  // o centro da órbita desce 0,55 r (DESCE em satelites.ts)
  const r = (u.centro.y - g.getObjectByName('orbita-plano')!.position.y) / 0.55;
  b.topo = Math.max(b.topo, b.cabecaY + (s.raioVisual + 0.15 * r) / 1.7);
}

const pad = { corpo: 'pecas', cabeca: '_', tamanho: '3.45', enfeite: 'orbita', satelites: '6', contexto: 'esporte' };
const n = (k: number) => ({ satelites: String(k) });

const SATELITES: C[] = [
  // quantos destravados (de frente)
  { r: '0 satélites', p: 'bia', a: n(0) },
  { r: '1 satélite', p: 'bia', a: n(1) },
  { r: '2 satélites', p: 'bia', a: n(2) },
  { r: '3 satélites', p: 'bia', a: n(3) },
  // a volta no tempo
  { r: '6 · t 0,6', p: 'bia', t: 0.6 },
  { r: '6 · t 2,0', p: 'bia', t: 2.0 },
  { r: '6 · t 3,4', p: 'bia', t: 3.4 },
  { r: '6 · t 4,8', p: 'bia', t: 4.8 },
  // ângulos
  { r: '3/4', p: 'bia', yaw: 0.8 },
  { r: 'perfil', p: 'bia', yaw: 1.57 },
  { r: 'costas', p: 'bia', yaw: 3.0 },
  { r: 'rosto', p: 'bia', modo: 'rosto' },
  // cabeças
  { r: 'vaca no Caio', p: 'caio', a: { cabeca: 'vaca-malhada' } },
  { r: 'abacate na Bia', p: 'bia', a: { cabeca: 'abacate' } },
  { r: 'brócolis no Theo', p: 'theo', a: { cabeca: 'brocolis', contexto: 'rua' } },
  { r: 'planeta 3,1', p: 'marina', a: { tamanho: '3.1', contexto: 'rua' } },
  { r: 'normal 4,0', p: 'lucia', a: { tamanho: '4.0', contexto: 'casa' } },
  { r: 'gato · 3 · rua', p: 'marina', a: { cabeca: 'gato-listrado', contexto: 'rua', ...n(3) } },
  { r: 'corpo de vaca', p: 'vaca-malhada', a: { cabeca: 'theo' } },
  { r: '0 · 3/4', p: 'rafa', yaw: 0.8, a: { contexto: 'trabalho', ...n(0) } },
  // ações
  { r: 'dar a volta', p: 'bia', acao: 'orbitar', t: 1.0 },
  { r: 'pular', p: 'caio', acao: 'pular', t: 0.45 },
  { r: 'correr', p: 'marina', acao: 'correr', t: 0.25, a: { contexto: 'rua' } },
  { r: 'gole', p: 'bia', acao: 'beber', t: 1.53, yaw: 0.7 },
  // cabeças largas de lado e de costas: a largura medida vale pra qualquer lado
  { r: 'vaca · perfil', p: 'caio', yaw: 1.57, t: 2.2, a: { cabeca: 'vaca-malhada' } },
  { r: 'Lúcia · perfil', p: 'lucia', yaw: -1.57, t: 1.3, a: { tamanho: '4.0', contexto: 'casa' } },
  { r: 'Lúcia · costas', p: 'lucia', yaw: 3.0, t: 3.0, a: { tamanho: '4.0', contexto: 'casa' } },
  { r: 'abacate · perfil', p: 'bia', yaw: 1.57, t: 0.9, a: { cabeca: 'abacate' } },
];

const ACOES: C[] = [
  { r: 'volta t 0,5', p: 'bia', acao: 'orbitar', t: 0.5 },
  { r: 'volta t 1,4', p: 'bia', acao: 'orbitar', t: 1.4 },
  { r: 'volta t 2,3', p: 'bia', acao: 'orbitar', t: 2.3 },
  { r: 'volta t 3,2', p: 'bia', acao: 'orbitar', t: 3.2 },
  { r: 'pular t 0,2', p: 'caio', acao: 'pular', t: 0.2 },
  { r: 'pular t 0,7', p: 'caio', acao: 'pular', t: 0.7 },
  { r: 'correr 3/4', p: 'marina', acao: 'correr', t: 0.6, yaw: 0.8, a: { contexto: 'rua' } },
  { r: 'correr perfil', p: 'theo', acao: 'correr', t: 0.25, yaw: 1.57 },
  { r: 'gole t 1,2', p: 'bia', acao: 'beber', t: 1.2, yaw: 0.35 },
  { r: 'gole t 1,8', p: 'caio', acao: 'beber', t: 1.8, yaw: 0.35, a: { cabeca: 'vaca-malhada' } },
  { r: 'gole perfil', p: 'bia', acao: 'beber', t: 1.53, yaw: 1.57 },
  { r: 'rosca', p: 'caio', acao: 'rosca', t: 0.95 },
  { r: 'acenar', p: 'lucia', acao: 'acenar', t: 0.6 },
  { r: 'comemorar', p: 'theo', acao: 'comemorar', t: 0.5 },
  { r: 'dançar', p: 'marina', acao: 'dancar', t: 0.8 },
  { r: 'andar', p: 'rafa', acao: 'andar', t: 0.5, a: { contexto: 'trabalho' } },
  { r: 'abacate · pular', p: 'bia', acao: 'pular', t: 0.45, a: { cabeca: 'abacate' } },
  { r: 'planeta · volta', p: 'marina', acao: 'orbitar', t: 1.6, a: { tamanho: '3.1' } },
  { r: 'brócolis · gole', p: 'theo', acao: 'beber', t: 1.53, a: { cabeca: 'brocolis' } },
  { r: 'vaca · rosto', p: 'caio', modo: 'rosto', yaw: 0.8, a: { cabeca: 'vaca-malhada' } },
  // os corpos novos (outras frentes): os ossos são os mesmos, o desvio tem que valer igual
  { r: 'seixo · pular', p: 'bia', acao: 'pular', t: 0.7, a: { corpo: 'seixo' } },
  { r: 'peças · comemorar', p: 'caio', acao: 'comemorar', t: 0.5, a: { corpo: 'pecas', membros: 'soltos', bracoD: 'robotico' } },
  { r: 'peças forte · 3/4', p: 'theo', yaw: 0.8, a: { corpo: 'pecas', tronco: 'forte', bracoE: 'forte' } },
  { r: 'seixo · costas', p: 'marina', yaw: 3.0, a: { corpo: 'seixo', contexto: 'rua' } },
];

const cw = 258,
  ch = 372;
const alturaFolha = (k: number) => 12 + Math.ceil(k / 4) * (ch + 10);

function monta(c: C) {
  return v.monta(c.p, { ...pad, ...(c.a ?? {}) });
}

/** rótulo no topo da célula, numa pílula: em cima do terno escuro ele sumia */
function rotulo(g: CanvasRenderingContext2D, txt: string, x: number, y: number) {
  g.font = '800 15px Manrope, sans-serif';
  const w = g.measureText(txt).width + 14;
  g.fillStyle = 'rgba(23,20,58,0.78)';
  g.beginPath();
  g.roundRect(x + 6, y + 6, w, 24, 12);
  g.fill();
  g.fillStyle = '#EEEAFB';
  g.fillText(txt, x + 13, y + 23);
}

const FolhaBase = (LISTA: C[], H: number): React.FC => () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const h = delayRender('satelites');
    const g = ref.current!.getContext('2d')!;
    g.fillStyle = '#17143a';
    g.fillRect(0, 0, 1080, H);
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1);
    r.setClearColor(0, 0);
    const cam = new THREE.PerspectiveCamera();
    LISTA.forEach((c, i) => {
      const x = 16 + (i % 4) * (cw + 8),
        y = 12 + Math.floor(i / 4) * (ch + 10);
      g.fillStyle = c.escuro ? '#0A0E26' : '#efeaff';
      g.fillRect(x, y, cw, ch);
      try {
        const b = monta(c);
        b.cena.add(sombra());
        b.anima('parado', 0);
        if (c.acao) b.anima(c.acao, 0);
        b.anima(c.acao ?? 'parado', c.t ?? 0.6);
        refaz(b, c);
        if (c.modo === 'rosto' && !c.hoje) quadroComPedido(b);
        enquadra(cam, b, { modo: c.modo ?? 'corpo', yaw: c.yaw ?? 0.35, pitch: 0.1, zoom: c.zoom ?? 1 }, cw / ch);
        b.prepara(ch * 2);
        r.setSize(cw * 2, ch * 2, false);
        r.render(b.cena, cam);
        g.drawImage(r.domElement, x, y, cw, ch);
        b.dispose();
      } catch (e) {
        g.fillStyle = '#b4233e';
        g.font = '700 14px sans-serif';
        g.fillText(String((e as Error).message).slice(0, 34), x + 6, y + 60);
        console.error(e);
      }
      rotulo(g, c.r, x, y);
    });
    r.dispose();
    continueRender(h);
  }, []);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={1080} height={H} />
    </AbsoluteFill>
  );
};

// ---- os 6 objetos sozinhos: grandes (dois tempos), pequenos (16 e 24 px, claro e escuro) e o avatar de 72 px
const H_OBJ = 1240;
const Objetos: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const h = delayRender('vitrine');
    const g = ref.current!.getContext('2d')!;
    g.fillStyle = '#17143a';
    g.fillRect(0, 0, 1080, H_OBJ);
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1);
    r.setClearColor(0, 0);
    const A = acabamentoDe('polido');
    const cena = new THREE.Scene();
    cena.add(new THREE.HemisphereLight(A.luz.hemi[0], A.luz.hemi[1], A.luz.hemi[2]));
    const key = new THREE.DirectionalLight(A.luz.key[0], A.luz.key[1]);
    key.position.set(...A.luz.key[2]);
    cena.add(key);
    const vit = montaVitrine(0);
    cena.add(vit.grupo);
    const larg = 6 * 2.3;
    // ortográfica: o mesmo tamanho pra todos, sem perspectiva roubando a fila
    const faixa = (x: number, y: number, w: number, hh: number, fundo: string, t: number, rotulos: boolean, ss = 2) => {
      g.fillStyle = fundo;
      g.fillRect(x, y, w, hh);
      vit.anima(t);
      const asp = w / hh;
      const cam = new THREE.OrthographicCamera((-larg / 2) * 1.0, (larg / 2) * 1.0, larg / asp / 2, -larg / asp / 2, 0.1, 50);
      cam.position.set(0, 0.6, 10);
      cam.lookAt(0, 0, 0);
      cam.updateMatrixWorld();
      CONTORNO.uViewH.value = hh * ss;
      r.setSize(w * ss, hh * ss, false);
      r.render(cena, cam);
      g.drawImage(r.domElement, x, y, w, hh);
      if (rotulos) {
        g.fillStyle = fundo === '#0A0E26' ? '#EEEAFB' : '#2b2350';
        g.font = '800 17px Manrope, sans-serif';
        g.textAlign = 'center';
        AREAS.forEach((a, i) => g.fillText(a.nome, x + ((i + 0.5) / 6) * w, y + hh - 12));
        g.textAlign = 'left';
      }
    };
    faixa(16, 12, 1048, 240, '#efeaff', 0, true);
    faixa(16, 262, 1048, 240, '#efeaff', 1.9, true);
    faixa(16, 512, 1048, 240, '#0A0E26', 3.3, true);
    // pequenos, em tamanho real de tela (cada objeto ~16 px e ~24 px), sem superamostrar
    const legenda = (txt: string, x: number, y: number) => {
      // faixa() deixa o fillStyle do fundo: sem repor, o "24 px" saía escuro no escuro
      g.fillStyle = '#EEEAFB';
      g.font = '800 15px Manrope, sans-serif';
      g.fillText(txt, x, y);
    };
    legenda('16 px', 24, 790);
    faixa(90, 766, 222, 36, '#efeaff', 0.4, false, 1);
    faixa(330, 766, 222, 36, '#0A0E26', 0.4, false, 1);
    legenda('24 px', 24, 850);
    faixa(90, 822, 333, 54, '#efeaff', 2.2, false, 1);
    faixa(440, 822, 333, 54, '#0A0E26', 2.2, false, 1);
    vit.dispose();

    // avatar de 72 e 144 px (círculo), enquadre de rosto, na pose de FOTO (frente livre)
    const camA = new THREE.PerspectiveCamera();
    const AV: C[] = [
      { r: 'Bia 6', p: 'bia' },
      { r: 'Bia 0', p: 'bia', a: n(0) },
      { r: 'vaca 6', p: 'caio', a: { cabeca: 'vaca-malhada' } },
      { r: 'abacate 3', p: 'bia', a: { cabeca: 'abacate', ...n(3) } },
      { r: 'planeta 6', p: 'marina', a: { tamanho: '3.1' } },
      { r: 'normal 6', p: 'lucia', a: { tamanho: '4.0' } },
    ];
    AV.forEach((c, i) => {
      for (const [tam, y0, x0] of [
        [72, 900, 24 + i * 176],
        [144, 1000, 24 + i * 176],
      ] as const) {
        const b = monta(c);
        b.anima('parado', 0);
        b.anima('parado', 1.2);
        refaz(b, { ...c, foto: true });
        quadroComPedido(b);
        enquadra(camA, b, { modo: 'rosto', yaw: 0.35, pitch: 0.1, zoom: 1 }, 1);
        b.prepara(tam * 2);
        r.setSize(tam * 2, tam * 2, false);
        r.render(b.cena, camA);
        g.save();
        g.beginPath();
        g.arc(x0 + tam / 2, y0 + tam / 2, tam / 2, 0, Math.PI * 2);
        g.fillStyle = '#efeaff';
        g.fill();
        g.clip();
        g.drawImage(r.domElement, x0, y0, tam, tam);
        g.restore();
        b.dispose();
      }
      legenda(c.r, 24 + i * 176 + 80, 930);
    });
    legenda('avatares de 72 e 144 px · pose de foto · enquadre de rosto com o pedido a orbita.ts', 24, 1180);
    r.dispose();
    continueRender(h);
  }, []);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={1080} height={H_OBJ} />
    </AbsoluteFill>
  );
};

// sem × com o desvio dos braços, lado a lado
const par = (c: C): C[] => [
  { ...c, r: c.r + ' · sem', desvio: false },
  { ...c, r: c.r + ' · com' },
];
const DESVIO: C[] = [
  ...par({ r: 'pular', p: 'caio', acao: 'pular', t: 0.7 }),
  ...par({ r: 'abacate pular', p: 'bia', acao: 'pular', t: 0.45, a: { cabeca: 'abacate' } }),
  ...par({ r: 'comemorar', p: 'theo', acao: 'comemorar', t: 0.5 }),
  ...par({ r: 'rosca', p: 'caio', acao: 'rosca', t: 0.95 }),
  ...par({ r: 'acenar', p: 'lucia', acao: 'acenar', t: 0.6 }),
  ...par({ r: 'dançar', p: 'marina', acao: 'dancar', t: 0.8 }),
  ...par({ r: 'gole', p: 'bia', acao: 'beber', t: 1.53, yaw: 0.35 }),
  ...par({ r: 'peças pular', p: 'caio', acao: 'pular', t: 0.45, a: { corpo: 'pecas', membros: 'soltos', bracoE: 'robotico' } }),
];

// o giro de perto: só o rastro (Marina), a volta com 6 em passos de 0,35 s, o rastro amarelo no terno e o escuro
const GIRO: C[] = [
  ...[0, 1, 2, 3].map((t) => ({ r: `0 · t ${t}`, p: 'marina', t, modo: 'rosto' as const, a: { ...n(0), contexto: 'rua' } })),
  ...[0, 0.35, 0.7, 1.05, 1.4, 1.75, 2.1, 2.45].map((t) => ({ r: `6 · t ${String(t).replace('.', ',')}`, p: 'marina', t, modo: 'rosto' as const, a: { contexto: 'rua' } })),
  ...[0, 1, 2].map((t) => ({ r: `0 · terno · t ${t}`, p: 'rafa', t: t + 0.5, modo: 'rosto' as const, a: { ...n(0), contexto: 'trabalho' } })),
  { r: 'Bia 0 · escuro', p: 'bia', t: 1.0, modo: 'rosto', escuro: true, a: n(0) },
  { r: 'Theo 3 · t 2', p: 'theo', t: 2, modo: 'rosto', a: n(3) },
  { r: 'Theo 3 · t 3', p: 'theo', t: 3, modo: 'rosto', a: n(3) },
  { r: 'perfil rosto · t 0,6', p: 'marina', t: 0.6, yaw: 1.57, modo: 'rosto', a: { contexto: 'rua' } },
  { r: 'costas rosto · t 2', p: 'caio', t: 2.0, yaw: 3.14, modo: 'rosto' },
  { r: 'Bia 6 · rosto · escuro', p: 'bia', t: 1.75, modo: 'rosto', escuro: true },
  // o enquadre de rosto de HOJE (sem o pedido a orbita.ts): cabelo largo corta a órbita
  { r: 'Bia 6 · rosto · hoje', p: 'bia', t: 1.75, modo: 'rosto', hoje: true },
  { r: 'Lúcia 6 · rosto', p: 'lucia', t: 1.0, modo: 'rosto', a: { tamanho: '4.0', contexto: 'casa' } },
  { r: 'Lúcia 6 · rosto · hoje', p: 'lucia', t: 1.0, modo: 'rosto', hoje: true, a: { tamanho: '4.0', contexto: 'casa' } },
];

// ---- números: tempo com satélite na gola / no rosto (por ângulo de câmera) e saltos com e sem o desvio
const Numeros: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const h = delayRender('num');
    const g = ref.current!.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 1080, 1100);
    g.fillStyle = '#111';
    g.font = '600 17px monospace';
    let yy = 28;
    const linha = (s: string) => {
      g.fillText(s, 16, yy);
      yy += 25;
    };
    const cam = new THREE.PerspectiveCamera();
    type P = { p: THREE.Vector3; k: number; vis: boolean };
    const le = (b: BonecoDemo): P[] => {
      const { g: gr, u } = satDe(b);
      return gr!.children
        .filter((c) => c.name.startsWith('sat-'))
        .map((c) => ({ p: c.position.clone(), k: c.scale.x, vis: c.position.y > u!.centro.y - 100 }));
    };
    const raio = (b: BonecoDemo) => {
      const { g: gr, u } = satDe(b);
      // o centro da órbita desce 0,55 r (DESCE em satelites.ts)
      return (u!.centro.y - gr!.getObjectByName('orbita-plano')!.position.y) / 0.55;
    };
    try {
      // a largura medida da cabeça: raio visual da órbita em raios da cabeça (1,7 + 0,32 = 2,02 sem cabelo largo)
      const larguras: string[] = [];
      for (const [p, aj] of [
        ['marina', {}],
        ['bia', {}],
        ['lucia', { tamanho: '4.0' }],
        ['lucia', {}],
        ['caio', { cabeca: 'vaca-malhada' }],
        ['bia', { cabeca: 'abacate' }],
        ['theo', { cabeca: 'brocolis' }],
        ['marina', { tamanho: '3.1' }],
      ] as const) {
        const b = v.monta(p, { ...pad, ...aj });
        b.anima('parado', 0);
        larguras.push(`${p}${Object.values(aj).length ? '/' + Object.values(aj).join(',') : ''} ${(satDe(b).s!.raioVisual / raio(b)).toFixed(2)}`);
        b.dispose();
      }
      linha('raio visual/r: ' + larguras.slice(0, 4).join(' · '));
      linha('               ' + larguras.slice(4).join(' · '));
      for (const yaw of [0.35, 1.57, 3.0]) {
        for (const k of [1, 3, 6]) {
          const b = v.monta('marina', { ...pad, satelites: String(k), contexto: 'rua' });
          b.anima('parado', 0);
          enquadra(cam, b, { modo: 'corpo', yaw, pitch: 0.1, zoom: 1 }, cw / ch);
          let gola = 0,
            rosto = 0;
          const T = 240;
          for (let f = 0; f < T; f++) {
            b.anima('parado', f / 30);
            const { s, u } = satDe(b);
            s!.olha(cam);
            const r = raio(b);
            const dir = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
            const fr = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
            const ps = le(b).filter((q) => q.vis);
            const d = (q: P) => q.p.clone().sub(u!.centro);
            if (ps.some((q) => d(q).dot(fr) > 0.6 * r && Math.abs(d(q).dot(dir)) < 0.9 * r && d(q).y < -0.9 * r)) gola++;
            if (ps.some((q) => d(q).dot(fr) > 0 && Math.abs(d(q).dot(dir)) < 0.85 * r && Math.abs(d(q).y) < 1.0 * r)) rosto++;
          }
          linha(`yaw ${yaw.toFixed(2)} n=${k}: gola ${((100 * gola) / T).toFixed(0)}%  · sobre a cabeça (lado da câmera) ${((100 * rosto) / T).toFixed(0)}%`);
          b.dispose();
        }
      }
      yy += 8;
      for (const [p, acao, aj] of [
        ['caio', 'pular', {}],
        ['theo', 'comemorar', {}],
        ['bia', 'beber', {}],
        ['lucia', 'acenar', {}],
        ['marina', 'dancar', {}],
        ['caio', 'rosca', {}],
        ['bia', 'pular', { cabeca: 'abacate' }],
        ['caio', 'pular', { corpo: 'pecas', membros: 'soltos', bracoE: 'robotico' }],
        ['bia', 'orbitar', {}],
        ['marina', 'correr', {}],
      ] as const) {
        let b: BonecoDemo;
        try {
          b = v.monta(p, { ...pad, ...aj });
          b.anima('parado', 0);
          b.anima(acao, 0);
        } catch (e) {
          // corpo de outra frente quebrado no momento: anota e segue com o resto
          linha(`${p}/${acao}/${Object.values(aj).join(',')}: corpo não montou (${String((e as Error).message).slice(0, 40)})`);
          continue;
        }
        enquadra(cam, b, { modo: 'corpo', yaw: 0.35, pitch: 0.1, zoom: 1 }, cw / ch);
        let passoSem = 0,
          passoCom = 0,
          dEsc = 0,
          some = 0,
          minK = 1;
        let ant: P[] | null = null,
          antC: P[] | null = null;
        let r = 0.2;
        for (let f = 0; f < 240; f++) {
          const t = f / 60;
          b.anima(acao, t);
          const { s, u } = satDe(b);
          r = raio(b);
          s!.olha(cam);
          const com = le(b);
          s!.anima(u!.t, u!.centro, u!.roll, []);
          s!.olha(cam);
          const sem = le(b);
          const nominal = Math.max(...sem.map((q) => q.k));
          if (ant && antC)
            for (let i = 0; i < sem.length; i++) {
              passoSem = Math.max(passoSem, sem[i].p.distanceTo(ant[i].p));
              if (com[i].vis && antC[i].vis) {
                passoCom = Math.max(passoCom, com[i].p.distanceTo(antC[i].p));
                dEsc = Math.max(dEsc, Math.abs(com[i].k - antC[i].k) / nominal);
              }
            }
          if (com.some((q) => !q.vis)) some++;
          for (let i = 0; i < com.length; i++) minK = Math.min(minK, com[i].vis ? com[i].k / sem[i].k : 0);
          ant = sem;
          antC = com;
        }
        linha(
          `${p}/${acao}${Object.keys(aj).length ? '/' + Object.values(aj).join(',') : ''}: passo sem ${(passoSem / r).toFixed(3)}r com ${(passoCom / r).toFixed(3)}r (×${(passoCom / Math.max(passoSem, 1e-6)).toFixed(2)}) · Δescala/quadro ${(100 * dEsc).toFixed(1)}% · recolhido ${(100 * (1 - minK)).toFixed(0)}% · sumiu ${some}/240`,
        );
        b.dispose();
      }
    } catch (e) {
      linha('ERRO ' + String((e as Error).message));
      console.error(e);
    }
    continueRender(h);
  }, []);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={1080} height={1100} />
    </AbsoluteFill>
  );
};

const Satelites = FolhaBase(SATELITES, alturaFolha(SATELITES.length));
const Giro = FolhaBase(GIRO, alturaFolha(GIRO.length));
const Acoes = FolhaBase(ACOES, alturaFolha(ACOES.length));
const Desvio = FolhaBase(DESVIO, alturaFolha(DESVIO.length));
registerRoot(() => (
  <>
    <Composition id="Satelites" component={Satelites} width={1080} height={alturaFolha(SATELITES.length)} fps={30} durationInFrames={1} />
    <Composition id="SatelitesGiro" component={Giro} width={1080} height={alturaFolha(GIRO.length)} fps={30} durationInFrames={1} />
    <Composition id="SatelitesDesvio" component={Desvio} width={1080} height={alturaFolha(DESVIO.length)} fps={30} durationInFrames={1} />
    <Composition id="SatelitesAcoes" component={Acoes} width={1080} height={alturaFolha(ACOES.length)} fps={30} durationInFrames={1} />
    <Composition id="SatelitesObjetos" component={Objetos} width={1080} height={H_OBJ} fps={30} durationInFrames={1} />
    <Composition id="SatelitesNum" component={Numeros} width={1080} height={1100} fps={30} durationInFrames={1} />
  </>
));
