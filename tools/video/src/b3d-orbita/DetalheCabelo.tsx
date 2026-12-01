// Folhas de conferência do CABELO (25/11/2026; não vão pra página): o antes (b3d-orbita-v5, congelado)
// e o depois (b3d-orbita) lado a lado na Bia, e a galeria de todos os penteados no depois.
//
// Cada célula monta a pessoa no corpo "Peças" (membros soltos, tronco inteiro), sem enfeite de órbita,
// e mira a câmera no crânio da cabeça que flutua (a cabeça é OUTRO boneco dentro da cena). O custo do
// cabelo (triângulos e texturas sob o grupo 'cabeloRef') sai escrito na célula.
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot } from 'remotion';
import * as THREE from 'three';
import '../fonts';
import { enquadra, sombra } from '../b3d-demo/enquadra';
import type { BonecoDemo } from '../b3d-demo/contrato';
import { comCorpo as comCorpo6 } from './demo';
import { comCorpo as comCorpo5 } from '../b3d-orbita-v5/demo';
import * as M6 from './motor';
import * as M5 from '../b3d-orbita-v5/motor';
import { montaOrbita as orbita6 } from './orbita';
import { montaOrbita as orbita5 } from '../b3d-orbita-v5/orbita';

type Ver = 'v5' | 'v6';
/** o que muda na cabeça (penteado, cor, chapéu) */
type Cab = { cabelo?: string; corCabelo?: string; cabeca?: string };
type Cam =
  | { modo: 'corpo'; yaw: number }
  /** mira no crânio: `h` = altura do quadro no mundo, `dy` desce o alvo */
  | { modo: 'cabeca'; yaw: number; h: number; dy?: number; pitch?: number };
type Celula = { r?: string; ver: Ver; p: string; cab?: Cab; ctx?: string; cam: Cam; t?: number; acao?: string; custo?: boolean };

const AJ = { corpo: 'pecas', membros: 'soltos', torso: 'inteiro', tronco: 'padrao' };

function monta(c: Celula): BonecoDemo {
  const ctx = (c.ctx ?? 'esporte') as never;
  const M = c.ver === 'v5' ? M5 : M6;
  const base = { ...M.lookDoElenco(c.p, ctx), acab: 'polido' as const, orbita: true };
  const cab = { cabeca: 'nada', ...(c.cab ?? {}) };
  const corpo = (c.ver === 'v5' ? comCorpo5 : comCorpo6)({ ...base, cabeca: cab.cabeca } as never, AJ);
  const cabeca = { tipo: 'look' as const, look: { ...base, ...cab } as never };
  const cfg = { corpo, cabeca, cabecas: 3.45, enfeite: 'nada', satelites: 0, cor: '#7B5CFF' };
  return c.ver === 'v5' ? orbita5(cfg as never) : orbita6(cfg as never);
}

/** a cabeça que flutua: o outro boneco da cena */
function cabecaDe(b: BonecoDemo): THREE.Object3D | null {
  const r = b.cena.children.find((o) => o !== b.root && o.name === 'boneco');
  return r ?? null;
}

/** custo do cabelo: triângulos (sem e com o contorno, que redesenha a mesma malha) e texturas */
function custo(b: BonecoDemo) {
  const r = cabecaDe(b);
  const ref = r?.getObjectByName('cabeloRef');
  let tri = 0,
    triOl = 0,
    malhas = 0;
  const tex = new Set<THREE.Texture>();
  ref?.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry;
    const n = g.index ? g.index.count / 3 : (g.attributes.position as THREE.BufferAttribute).count / 3;
    if (o.userData.outline) triOl += n;
    else {
      tri += n;
      malhas++;
      const mat = m.material as THREE.MeshToonMaterial;
      if (mat.map) tex.add(mat.map);
    }
  });
  const px = [...tex].map((t) => {
    const im = t.image as { width: number; height: number };
    return im.width * im.height;
  });
  const kpx = Math.round(px.reduce((a, b) => a + b, 0) / 1024);
  void triOl;
  return `${(tri / 1000).toFixed(1)}k tri · ${malhas} malhas · ${tex.size} tex ${kpx}k px`;
}

function camera(cam: THREE.PerspectiveCamera, b: BonecoDemo, c: Cam, w: number, h: number) {
  if (c.modo === 'corpo') {
    enquadra(cam, b, { modo: 'corpo', yaw: c.yaw, pitch: 0.1, zoom: 1 }, w / h);
    return;
  }
  b.cena.updateMatrixWorld(true);
  const cr = cabecaDe(b)?.getObjectByName('cranio');
  const alvo = cr ? new THREE.Box3().setFromObject(cr).getCenter(new THREE.Vector3()) : new THREE.Vector3(0, 1.8, 0);
  alvo.y -= c.dy ?? 0;
  const fov = 24;
  const dist = c.h / 2 / Math.tan(((fov / 2) * Math.PI) / 180);
  const pitch = c.pitch ?? 0.1;
  cam.fov = fov;
  cam.aspect = w / h;
  cam.near = 0.02;
  cam.far = 40;
  cam.position.set(alvo.x + Math.sin(c.yaw) * Math.cos(pitch) * dist, alvo.y + Math.sin(pitch) * dist, alvo.z + Math.cos(c.yaw) * Math.cos(pitch) * dist);
  cam.lookAt(alvo);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

/** desenha uma célula em (x, y, w, h) do canvas 2D; `px` = resolução do render (o avatar renderiza pequeno) */
function desenha(g: CanvasRenderingContext2D, r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, c: Celula, x: number, y: number, w: number, h: number, px = 2) {
  g.fillStyle = '#efeaff';
  g.fillRect(x, y, w, h);
  let nota = '';
  try {
    const b = monta(c);
    b.cena.add(sombra());
    b.anima('parado', 0);
    if (c.acao) b.anima(c.acao, 0);
    b.anima(c.acao ?? 'parado', c.t ?? 0.6);
    camera(cam, b, c.cam, w, h);
    const W = Math.round(w * px),
      H = Math.round(h * px);
    b.prepara(H);
    r.setSize(W, H, false);
    r.render(b.cena, cam);
    g.drawImage(r.domElement, 0, 0, W, H, x, y, w, h);
    if (c.custo) nota = custo(b);
    b.dispose();
  } catch (e) {
    g.fillStyle = '#b4233e';
    g.font = '700 14px sans-serif';
    g.fillText(String((e as Error).message).slice(0, 40), x + 6, y + 24);
    console.error(e);
  }
  if (c.r || nota) {
    // plaquinha clara atrás do rótulo (sem ela o texto some em cima do cabelo escuro)
    g.fillStyle = 'rgba(239,234,255,0.86)';
    g.fillRect(x, y + h - (nota ? 48 : 30), w, nota ? 48 : 30);
  }
  if (c.r) {
    g.fillStyle = '#2b2350';
    g.font = '800 17px Manrope, sans-serif';
    g.fillText(c.r, x + 8, y + h - (nota ? 28 : 10));
  }
  if (nota) {
    g.fillStyle = '#5a4f8a';
    g.font = '600 12px Manrope, sans-serif';
    g.fillText(nota, x + 8, y + h - 10);
  }
}

const novoRender = () => {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1);
  r.setClearColor(0, 0);
  return r;
};

// ------------------------------------------------------------------ antes × depois (a Bia)
const LIN: { r: string; h: number; cam: Cam; custo?: boolean; avatar?: boolean }[] = [
  { r: 'corpo inteiro', h: 760, cam: { modo: 'corpo', yaw: 0 } },
  { r: 'rosto de frente', h: 540, cam: { modo: 'cabeca', yaw: 0, h: 1.0, dy: 0.04 } },
  { r: '3/4', h: 540, cam: { modo: 'cabeca', yaw: 0.8, h: 1.25, dy: 0.18 }, custo: true },
  { r: 'costas', h: 600, cam: { modo: 'cabeca', yaw: Math.PI, h: 1.55, dy: 0.32, pitch: 0.05 } },
  { r: 'avatar 72 px (tamanho real e 4×)', h: 330, cam: { modo: 'cabeca', yaw: 0.3, h: 1.05, dy: 0.06 }, avatar: true },
];
const AD_W = 1080,
  COL = 520,
  TOPO = 52;
const AD_H = TOPO + LIN.reduce((a, l) => a + l.h + 10, 0) + 6;

const AntesDepoisCabelo: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const hd = delayRender('cabelo');
    const g = ref.current!.getContext('2d')!;
    g.fillStyle = '#17143a';
    g.fillRect(0, 0, AD_W, AD_H);
    g.fillStyle = '#efeaff';
    g.font = '800 26px Manrope, sans-serif';
    g.fillText('ANTES (v5)', 16 + 8, 36);
    g.fillText('DEPOIS', 16 + COL + 8 + 8, 36);
    const r = novoRender();
    const cam = new THREE.PerspectiveCamera();
    let y = TOPO;
    for (const l of LIN) {
      (['v5', 'v6'] as Ver[]).forEach((ver, i) => {
        const x = 16 + i * (COL + 8);
        const c: Celula = { r: i === 0 ? l.r : '', ver, p: 'bia', cam: l.cam, custo: l.custo };
        if (!l.avatar) {
          desenha(g, r, cam, c, x, y, COL, l.h);
          return;
        }
        // avatar: renderiza 72×72 de verdade; mostra no tamanho real e ampliado 4× sem suavizar
        g.fillStyle = '#efeaff';
        g.fillRect(x, y, COL, l.h);
        const tmp = document.createElement('canvas');
        tmp.width = tmp.height = 72;
        const tg = tmp.getContext('2d')!;
        desenha(tg, r, cam, { ...c, r: '' }, 0, 0, 72, 72, 1);
        g.drawImage(tmp, x + 24, y + 24);
        g.imageSmoothingEnabled = false;
        g.drawImage(tmp, x + 120, y + 12, 288, 288);
        g.imageSmoothingEnabled = true;
        if (i === 0) {
          g.fillStyle = '#2b2350';
          g.font = '800 15px Manrope, sans-serif';
          g.fillText('72 px', x + 36, y + 118);
        }
      });
      if (l.avatar) {
        g.fillStyle = '#2b2350';
        g.font = '800 17px Manrope, sans-serif';
        g.fillText(l.r, 16 + 8, y + l.h - 10);
      }
      y += l.h + 10;
    }
    r.dispose();
    continueRender(hd);
  }, []);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={AD_W} height={AD_H} />
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ todos os penteados (no depois)
const T34: Cam = { modo: 'cabeca', yaw: 0.75, h: 1.2, dy: 0.12 };
const COSTAS: Cam = { modo: 'cabeca', yaw: Math.PI - 0.35, h: 1.3, dy: 0.18 };
const PENTEADOS: { r: string; p: string; cab: Cab }[] = [
  { r: 'curto', p: 'rafa', cab: { cabelo: 'curto' } },
  { r: 'ondulado', p: 'theo', cab: { cabelo: 'ondulado' } },
  { r: 'chanel', p: 'marina', cab: { cabelo: 'chanel' } },
  { r: 'longo', p: 'marina', cab: { cabelo: 'longo', corCabelo: '#B9783E' } },
  { r: 'coque', p: 'lucia', cab: { cabelo: 'coque' } },
  { r: 'rabo', p: 'leo', cab: { cabelo: 'rabo', corCabelo: '#9A3C24' } },
  { r: 'black', p: 'caio', cab: { cabelo: 'black' } },
  { r: 'tranças', p: 'bia', cab: { cabelo: 'trancas' } },
  { r: 'fade', p: 'caio', cab: { cabelo: 'fade' } },
  { r: 'cacheado', p: 'lucia', cab: { cabelo: 'cacheado' } },
  { r: 'cachinhos', p: 'celia', cab: { cabelo: 'cachinhos' } },
  { r: 'calvo', p: 'antonio', cab: { cabelo: 'calvo' } },
  { r: 'raspado', p: 'theo', cab: { cabelo: 'raspado' } },
  { r: 'grisalho (curto)', p: 'antonio', cab: { cabelo: 'curto' } },
];
const DE_COSTAS = ['longo', 'coque', 'rabo', 'tranças', 'black', 'chanel', 'cacheado', 'curto', 'ondulado', 'fade'];
const SOB: { r: string; p: string; cab: Cab }[] = [
  { r: 'boné · curto', p: 'leo', cab: { cabelo: 'curto', cabeca: 'bone' } },
  { r: 'gorro · tranças', p: 'bia', cab: { cabelo: 'trancas', cabeca: 'gorro' } },
  { r: 'chapéu · longo', p: 'marina', cab: { cabelo: 'longo', corCabelo: '#B9783E', cabeca: 'chapeu' } },
  { r: 'chapéu · chanel', p: 'marina', cab: { cabelo: 'chanel', cabeca: 'chapeu' } },
  { r: 'boné · rabo', p: 'leo', cab: { cabelo: 'rabo', corCabelo: '#9A3C24', cabeca: 'bone' } },
  { r: 'faixa · tranças', p: 'bia', cab: { cabelo: 'trancas', cabeca: 'faixa' } },
  { r: 'gorro · black', p: 'caio', cab: { cabelo: 'black', cabeca: 'gorro' } },
  { r: 'boné · black', p: 'lucia', cab: { cabelo: 'black', cabeca: 'bone' } },
  { r: 'faixa · cacheado', p: 'lucia', cab: { cabelo: 'cacheado', cabeca: 'faixa' } },
  { r: 'boné · fade', p: 'caio', cab: { cabelo: 'fade', cabeca: 'bone' } },
];

const galeria = (ver: Ver): Celula[] => [
  ...PENTEADOS.map((x) => ({ r: x.r, ver, p: x.p, cab: x.cab, cam: T34, custo: true })),
  ...PENTEADOS.filter((x) => DE_COSTAS.includes(x.r)).map((x) => ({ r: x.r + ' · costas', ver, p: x.p, cab: x.cab, cam: COSTAS })),
  ...SOB.map((x) => ({ r: x.r, ver, p: x.p, cab: x.cab, cam: { ...T34, yaw: 0.55 } as Cam })),
];

const G_COLS = 4,
  G_CH = 330;
const G_CW = Math.floor((1080 - 32 - 8 * (G_COLS - 1)) / G_COLS);
const altG = (n: number) => 12 + Math.ceil(n / G_COLS) * (G_CH + 10) + 2;

const Galeria =
  (ver: Ver): React.FC =>
  () => {
    const ref = useRef<HTMLCanvasElement>(null);
    const L = galeria(ver);
    const H = altG(L.length);
    useLayoutEffect(() => {
      const hd = delayRender('cabelos');
      const g = ref.current!.getContext('2d')!;
      g.fillStyle = '#17143a';
      g.fillRect(0, 0, 1080, H);
      const r = novoRender();
      const cam = new THREE.PerspectiveCamera();
      L.forEach((c, i) => desenha(g, r, cam, c, 16 + (i % G_COLS) * (G_CW + 8), 12 + Math.floor(i / G_COLS) * (G_CH + 10), G_CW, G_CH));
      r.dispose();
      continueRender(hd);
    }, [H, L]);
    return (
      <AbsoluteFill>
        <canvas ref={ref} width={1080} height={H} />
      </AbsoluteFill>
    );
  };

// ------------------------------------------------------------------ as tranças de perto (o elemento vitrine)
const PERTO: Celula[] = (['v5', 'v6'] as Ver[]).flatMap((ver) => [
  { r: ver === 'v5' ? 'antes · topo' : 'depois · topo', ver, p: 'bia', cam: { modo: 'cabeca', yaw: 0.2, h: 0.62, dy: -0.2, pitch: 0.75 } as Cam },
  { r: ver === 'v5' ? 'antes · pontas' : 'depois · pontas', ver, p: 'bia', cam: { modo: 'cabeca', yaw: 2.5, h: 0.55, dy: 0.66, pitch: 0.12 } as Cam },
  { r: ver === 'v5' ? 'antes · nuca' : 'depois · nuca', ver, p: 'bia', cam: { modo: 'cabeca', yaw: Math.PI, h: 0.7, dy: 0.12, pitch: 0.15 } as Cam },
  { r: ver === 'v5' ? 'antes · andando' : 'depois · andando', ver, p: 'bia', acao: 'correr', t: 0.35, cam: { modo: 'cabeca', yaw: 2.2, h: 1.5, dy: 0.3 } as Cam },
]);

// ------------------------------------------------------------------ o avatar de 72 px de todos os penteados
// renderiza 72×72 de verdade e mostra 2× sem suavizar (o pixel do celular); antes (v5) em cima, depois embaixo
const AV_COLS = 7,
  AV_W = Math.floor((1080 - 32 - 6 * (AV_COLS - 1)) / AV_COLS),
  AV_H = 72 * 2 + 30;
const AV_CAM: Cam = { modo: 'cabeca', yaw: 0.3, h: 1.05, dy: 0.06 };
const AV_LIN = Math.ceil(PENTEADOS.length / AV_COLS);
const AV_TOTAL = 12 + 2 * (40 + AV_LIN * (AV_H + 6));
const Avatares: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const hd = delayRender('avatares');
    const g = ref.current!.getContext('2d')!;
    g.fillStyle = '#17143a';
    g.fillRect(0, 0, 1080, AV_TOTAL);
    const r = novoRender();
    const cam = new THREE.PerspectiveCamera();
    let y = 12;
    (['v5', 'v6'] as Ver[]).forEach((ver) => {
      g.fillStyle = '#efeaff';
      g.font = '800 22px Manrope, sans-serif';
      g.fillText(ver === 'v5' ? 'ANTES (v5) · 72 px, 2× sem suavizar' : 'DEPOIS · 72 px, 2× sem suavizar', 16, y + 28);
      y += 40;
      PENTEADOS.forEach((x, i) => {
        const cx = 16 + (i % AV_COLS) * (AV_W + 6),
          cy = y + Math.floor(i / AV_COLS) * (AV_H + 6);
        g.fillStyle = '#efeaff';
        g.fillRect(cx, cy, AV_W, AV_H);
        const tmp = document.createElement('canvas');
        tmp.width = tmp.height = 72;
        desenha(tmp.getContext('2d')!, r, cam, { ver, p: x.p, cab: x.cab, cam: AV_CAM }, 0, 0, 72, 72, 1);
        g.imageSmoothingEnabled = false;
        g.drawImage(tmp, cx + (AV_W - 144) / 2, cy + 2, 144, 144);
        g.imageSmoothingEnabled = true;
        g.fillStyle = '#2b2350';
        g.font = '800 14px Manrope, sans-serif';
        g.fillText(x.r, cx + 6, cy + AV_H - 8);
      });
      y += AV_LIN * (AV_H + 6);
    });
    r.dispose();
    continueRender(hd);
  }, []);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={1080} height={AV_TOTAL} />
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ de perto (conferência dos consertos)
const ZOOM: Celula[] = [
  { r: 'curto · frente', ver: 'v6', p: 'rafa', cab: { cabelo: 'curto' }, cam: { modo: 'cabeca', yaw: 0.25, h: 0.95, dy: 0.0 } },
  { r: 'ondulado · 3/4', ver: 'v6', p: 'theo', cab: { cabelo: 'ondulado' }, cam: { modo: 'cabeca', yaw: 0.7, h: 0.95, dy: 0.0 } },
  { r: 'chanel · 3/4', ver: 'v6', p: 'marina', cab: { cabelo: 'chanel' }, cam: { modo: 'cabeca', yaw: 0.6, h: 0.95, dy: 0.0 } },
  { r: 'longo · costas', ver: 'v6', p: 'marina', cab: { cabelo: 'longo', corCabelo: '#B9783E' }, cam: { modo: 'cabeca', yaw: Math.PI - 0.5, h: 1.25, dy: 0.22 } },
  { r: 'black · 3/4', ver: 'v6', p: 'lucia', cab: { cabelo: 'black' }, cam: { modo: 'cabeca', yaw: 0.7, h: 1.25, dy: 0.0 } },
  { r: 'calvo · 3/4', ver: 'v6', p: 'antonio', cab: { cabelo: 'calvo' }, cam: { modo: 'cabeca', yaw: 0.9, h: 0.95, dy: 0.02 } },
  { r: 'rabo · costas', ver: 'v6', p: 'leo', cab: { cabelo: 'rabo', corCabelo: '#9A3C24' }, cam: { modo: 'cabeca', yaw: Math.PI - 0.6, h: 1.05, dy: 0.1 } },
  { r: 'coque · frente', ver: 'v6', p: 'lucia', cab: { cabelo: 'coque' }, cam: { modo: 'cabeca', yaw: 0.2, h: 1.05, dy: -0.04 } },
  { r: 'fade · 3/4', ver: 'v6', p: 'caio', cab: { cabelo: 'fade' }, cam: { modo: 'cabeca', yaw: 1.0, h: 0.95, dy: 0.0 } },
  { r: 'raspado · 3/4', ver: 'v6', p: 'theo', cab: { cabelo: 'raspado' }, cam: { modo: 'cabeca', yaw: 0.9, h: 0.95, dy: 0.0 } },
];
const Z_W = 520;
const Z_TOTAL = 12 + Math.ceil(ZOOM.length / 2) * (Z_W + 10);
const CabelosPerto: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const hd = delayRender('perto-zoom');
    const g = ref.current!.getContext('2d')!;
    g.fillStyle = '#17143a';
    g.fillRect(0, 0, 1080, Z_TOTAL);
    const r = novoRender();
    const cam = new THREE.PerspectiveCamera();
    ZOOM.forEach((c, i) => desenha(g, r, cam, c, 16 + (i % 2) * (Z_W + 8), 12 + Math.floor(i / 2) * (Z_W + 10), Z_W, Z_W));
    r.dispose();
    continueRender(hd);
  }, []);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={1080} height={Z_TOTAL} />
    </AbsoluteFill>
  );
};

const nG = galeria('v6').length;
const CabelosDepois = Galeria('v6');
const CabelosAntes = Galeria('v5');
const PertoTrancas: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  const H = altG(PERTO.length);
  useLayoutEffect(() => {
    const hd = delayRender('perto');
    const g = ref.current!.getContext('2d')!;
    g.fillStyle = '#17143a';
    g.fillRect(0, 0, 1080, H);
    const r = novoRender();
    const cam = new THREE.PerspectiveCamera();
    PERTO.forEach((c, i) => desenha(g, r, cam, c, 16 + (i % G_COLS) * (G_CW + 8), 12 + Math.floor(i / G_COLS) * (G_CH + 10), G_CW, G_CH));
    r.dispose();
    continueRender(hd);
  }, [H]);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={1080} height={H} />
    </AbsoluteFill>
  );
};

registerRoot(() => (
  <>
    <Composition id="AntesDepoisCabelo" component={AntesDepoisCabelo} width={AD_W} height={AD_H} fps={30} durationInFrames={1} />
    <Composition id="Cabelos" component={CabelosDepois} width={1080} height={altG(nG)} fps={30} durationInFrames={1} />
    <Composition id="CabelosAntes" component={CabelosAntes} width={1080} height={altG(nG)} fps={30} durationInFrames={1} />
    <Composition id="PertoTrancas" component={PertoTrancas} width={1080} height={altG(PERTO.length)} fps={30} durationInFrames={1} />
    <Composition id="Avatares" component={Avatares} width={1080} height={AV_TOTAL} fps={30} durationInFrames={1} />
    <Composition id="CabelosPerto" component={CabelosPerto} width={1080} height={Z_TOTAL} fps={30} durationInFrames={1} />
  </>
));
