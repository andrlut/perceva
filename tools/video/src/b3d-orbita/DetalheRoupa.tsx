// Folhas de conferência das ROUPAS e dos CALÇADOS do corpo "Peças" (25/11/2026; não vão pra página).
//
// - AntesDepoisMoletom: o elemento vitrine. O moletom do Caio (rua) montado com a órbita congelada logo
//   antes do enriquecimento (src/b3d-orbita-v6base) e com a de hoje, linha a linha: corpo inteiro, close
//   do tronco de frente e de 3/4, de costas (o capuz), a manga e o punho, e o avatar de 72 px (renderizado
//   pequeno de verdade e mostrado no tamanho real e ampliado sem suavizar). O custo (triângulos e
//   texturas do corpo, sem a cabeça) sai escrito no corpo inteiro.
// - Roupas: toda roupa de cima, de baixo e todo calçado no depois (frente, 3/4 e costas), os dois troncos,
//   o forte, os presos e os bichos; uma linha de closes dos calçados.
// - RoupasPerto: closes do tronco de cada roupa (o detalhe que tem que ler de perto).
// - RoupasAcoes: correr, agachar, rosca, dançar, gole, de costas — nada atravessando nada.
// - RoupasRevisao: de perto, cada ponto que a revisão de 25/11 apontou (punho, capuz, cotovelo dos
//   presos, cava, gola do blazer e da camisa, franzido, cordão do short, saia do dividido, laço,
//   chinelo, bota, sola na corrida, puxador, lingueta do tênis, bichos).
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot } from 'remotion';
import * as THREE from 'three';
import '../fonts';
import { enquadra, sombra } from '../b3d-demo/enquadra';
import type { BonecoDemo, Variante } from '../b3d-demo/contrato';
import { variante as antes } from '../b3d-orbita-v6base/demo';
import { comCorpo, variante as depois } from './demo';
import * as M from './motor';
import { montaOrbita } from './orbita';

/** câmera: corpo inteiro (enquadra) ou mirando num objeto pelo nome (`caixa` = o centro da caixa dele) */
type Cam = { modo: 'corpo'; yaw: number; zoom?: number } | { foco: string; caixa?: boolean; h: number; yaw: number; dy?: number; pitch?: number };
type Cel = { r?: string; p: string; a?: Record<string, string>; roupa?: Partial<M.Look>; acao?: string; t?: number; cam: Cam; v?: Variante; custo?: boolean };

const PAD = { corpo: 'pecas', membros: 'soltos', torso: 'inteiro', tronco: 'padrao', cabeca: '_', tamanho: '3.45', enfeite: 'nada', contexto: 'esporte' };

function monta(c: Cel): BonecoDemo {
  const aj = { ...PAD, ...(c.a ?? {}) };
  if (!c.roupa) return (c.v ?? depois).monta(c.p, aj);
  const l = { ...M.lookDoElenco(c.p, (aj.contexto ?? 'rua') as never), acab: 'polido' as const, orbita: true, ...c.roupa };
  return montaOrbita({ corpo: comCorpo(l, aj), cabeca: { tipo: 'look', look: l }, cabecas: 3.45, enfeite: 'nada', satelites: 0, cor: '#7B5CFF' });
}

function camera(cam: THREE.PerspectiveCamera, b: BonecoDemo, c: Cam, w: number, h: number) {
  if ('modo' in c) {
    enquadra(cam, b, { modo: 'corpo', yaw: c.yaw, pitch: 0.1, zoom: c.zoom ?? 1 }, w / h);
    return;
  }
  b.cena.updateMatrixWorld(true);
  const o = b.root.getObjectByName(c.foco) ?? b.cena.getObjectByName(c.foco);
  const alvo = !o ? new THREE.Vector3(0, 1, 0) : c.caixa ? new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()) : o.getWorldPosition(new THREE.Vector3());
  alvo.y += c.dy ?? 0;
  const fov = 24;
  const dist = c.h / 2 / Math.tan(((fov / 2) * Math.PI) / 180);
  const pitch = c.pitch ?? 0.08;
  cam.fov = fov;
  cam.aspect = w / h;
  cam.near = 0.02;
  cam.far = 40;
  cam.position.set(alvo.x + Math.sin(c.yaw) * Math.cos(pitch) * dist, alvo.y + Math.sin(pitch) * dist, alvo.z + Math.cos(c.yaw) * Math.cos(pitch) * dist);
  cam.lookAt(alvo);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

/** o custo do CORPO (sem a cabeça que flutua): triângulos sem o contorno, malhas e texturas */
function custo(b: BonecoDemo) {
  let tri = 0,
    malhas = 0;
  const tex = new Set<THREE.Texture>();
  b.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || o.userData.outline) return;
    const g = m.geometry;
    tri += g.index ? g.index.count / 3 : (g.attributes.position as THREE.BufferAttribute).count / 3;
    malhas++;
    const mat = m.material as THREE.MeshToonMaterial;
    if (mat.map) tex.add(mat.map);
  });
  const ims = [...tex].map((t) => t.image as { width: number; height: number });
  const kpx = Math.round(ims.reduce((a, im) => a + im.width * im.height, 0) / 1024);
  const maior = ims.reduce((a, im) => Math.max(a, im.width, im.height), 0);
  return `${(tri / 1000).toFixed(1)}k tri · ${malhas} malhas · ${tex.size} tex ${kpx}k px (maior ${maior})`;
}

/** desenha uma célula em (x, y, w, h); `px` = a resolução do render (o avatar renderiza a 1×) */
function desenha(g: CanvasRenderingContext2D, r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, c: Cel, x: number, y: number, w: number, h: number, px = 2, fundo = true) {
  if (fundo) {
    g.fillStyle = '#efeaff';
    g.fillRect(x, y, w, h);
  }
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
    g.fillText(String((e as Error).message).slice(0, 48), x + 6, y + 24);
    console.error(e);
  }
  if (c.r || nota) {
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
    g.font = '600 13px Manrope, sans-serif';
    g.fillText(nota, x + 8, y + h - 10);
  }
}

const novoRender = () => {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1);
  r.setClearColor(0, 0);
  return r;
};

// ------------------------------------------------------------------ antes × depois: o moletom do Caio
const CAIO = { p: 'caio', a: { contexto: 'rua' } };
type Linha = { r: string; h: number; cam: Cam; custo?: boolean; avatar?: boolean };
const LIN: Linha[] = [
  { r: 'corpo inteiro', h: 760, cam: { modo: 'corpo', yaw: 0 }, custo: true },
  { r: 'tronco de frente', h: 560, cam: { foco: 'pecas-tronco', caixa: true, h: 0.82, yaw: 0, dy: 0.02 } },
  { r: 'tronco 3/4', h: 560, cam: { foco: 'pecas-tronco', caixa: true, h: 0.86, yaw: 0.75, dy: 0.02 } },
  { r: 'de costas (o capuz)', h: 560, cam: { foco: 'pecas-tronco', caixa: true, h: 0.86, yaw: Math.PI - 0.25, dy: 0.06, pitch: 0.16 } },
  { r: 'manga e punho', h: 520, cam: { foco: 'elL', h: 0.52, yaw: 0.7, dy: -0.07 } },
  { r: 'avatar 72 px: busto (1× e 3×) e corpo (1× e 2×)', h: 250, cam: { foco: 'topo-corpo', h: 1.15, yaw: 0.3, dy: 0.12 }, avatar: true },
];
const AD_W = 1080,
  COL = 520,
  TOPO = 52;
const AD_H = TOPO + LIN.reduce((a, l) => a + l.h + 10, 0) + 6;

const AntesDepoisMoletom: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const hd = delayRender('moletom');
    const g = ref.current!.getContext('2d')!;
    g.fillStyle = '#17143a';
    g.fillRect(0, 0, AD_W, AD_H);
    g.fillStyle = '#efeaff';
    g.font = '800 26px Manrope, sans-serif';
    g.fillText('ANTES (v6 base)', 16 + 8, 36);
    g.fillText('DEPOIS', 16 + COL + 8 + 8, 36);
    const r = novoRender();
    const cam = new THREE.PerspectiveCamera();
    let y = TOPO;
    for (const l of LIN) {
      [antes, depois].forEach((v, i) => {
        const x = 16 + i * (COL + 8);
        const c: Cel = { ...CAIO, v, r: i === 0 ? l.r : '', cam: l.cam, custo: l.custo };
        if (!l.avatar) {
          desenha(g, r, cam, c, x, y, COL, l.h);
          return;
        }
        g.fillStyle = '#efeaff';
        g.fillRect(x, y, COL, l.h);
        const pequeno = (cc: Cel) => {
          const tmp = document.createElement('canvas');
          tmp.width = tmp.height = 72;
          desenha(tmp.getContext('2d')!, r, cam, { ...cc, r: '' }, 0, 0, 72, 72, 1);
          return tmp;
        };
        const busto = pequeno(c);
        const corpo = pequeno({ ...c, cam: { modo: 'corpo', yaw: 0.3 } });
        g.drawImage(busto, x + 10, y + 12);
        g.drawImage(corpo, x + 10, y + 100);
        g.imageSmoothingEnabled = false;
        g.drawImage(busto, x + 96, y + 12, 216, 216);
        g.drawImage(corpo, x + 326, y + 12, 144, 144);
        g.imageSmoothingEnabled = true;
      });
      if (l.avatar) {
        g.fillStyle = '#2b2350';
        g.font = '800 15px Manrope, sans-serif';
        g.fillText(l.r, 16 + 8, y + l.h - 8);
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

// ------------------------------------------------------------------ grades (no depois)
const F = (yaw = 0.35): Cam => ({ modo: 'corpo', yaw });
const VESTIDO: Partial<M.Look> = { cima: 'vestido', corCima: '#FF6B7A', corCima2: '#F4F5FF', baixo: 'saia', corBaixo: '#FF6B7A', pes: 'sapato', corPes: '#F4F5FF' };
const TOP: Partial<M.Look> = { cima: 'top', corCima: '#B07BFF', corCima2: '#F4F5FF', baixo: 'legging', corBaixo: '#283272' };
const JAQUETA: Partial<M.Look> = { cima: 'jaqueta', corCima: '#4DD0FF', corCima2: '#283272', baixo: 'bermuda', corBaixo: '#3E5BA8', cabeca: 'nada' };
const PIJAMA: Partial<M.Look> = { cima: 'pijama', corCima: '#9AA0C4', corCima2: '#F4F5FF', baixo: 'pijama', corBaixo: '#9AA0C4', pes: 'chinelo', corPes: '#7B5CFF', cabeca: 'nada' };
const BOTA: Partial<M.Look> = { cima: 'manga-longa', corCima: '#2EC4B6', corCima2: '#F4F5FF', baixo: 'jeans', corBaixo: '#3E5BA8', pes: 'bota', corPes: '#6b4a2b' };
const CAMISETA_LISTA: Partial<M.Look> = { cima: 'camiseta', corCima: '#F4F5FF', corCima2: '#FF6B7A', baixo: 'bermuda', corBaixo: '#7a7050', pes: 'tenis', corPes: '#283272' };

const ROUPAS: Cel[] = [
  { r: 'moletom + jeans', p: 'caio', a: { contexto: 'rua' }, cam: F(0) },
  { r: 'moletom costas', p: 'caio', a: { contexto: 'rua' }, cam: F(3.0) },
  { r: 'camiseta + short', p: 'caio', cam: F() },
  { r: 'regata + short (escuros)', p: 'theo', cam: F(0.5) },
  { r: 'regata + legging', p: 'bia', cam: F() },
  { r: 'camisa + calça', p: 'theo', a: { contexto: 'trabalho' }, cam: F(0.2) },
  { r: 'camisa costas', p: 'theo', a: { contexto: 'trabalho' }, cam: F(2.9) },
  { r: 'blazer + calça', p: 'marina', a: { contexto: 'trabalho' }, cam: F(0.3) },
  { r: 'blazer costas', p: 'rafa', a: { contexto: 'trabalho' }, cam: F(2.8) },
  { r: 'blusa + saia', p: 'bia', a: { contexto: 'trabalho' }, cam: F(0.3) },
  { r: 'blusa + jeans', p: 'marina', a: { contexto: 'rua' }, cam: F(0.7) },
  { r: 'vestido', p: 'marina', roupa: VESTIDO, cam: F(0.3) },
  { r: 'vestido costas', p: 'marina', roupa: VESTIDO, cam: F(2.8) },
  { r: 'manga longa + legging', p: 'celia', cam: F(0.4) },
  { r: 'top + legging', p: 'lucia', roupa: TOP, cam: F(0.3) },
  { r: 'jaqueta + bermuda', p: 'leo', roupa: JAQUETA, cam: F(0.3) },
  { r: 'jaqueta costas', p: 'leo', roupa: JAQUETA, cam: F(2.7) },
  { r: 'pijama + chinelo', p: 'antonio', roupa: PIJAMA, cam: F(0.3) },
  { r: 'moletom + calça (casa)', p: 'theo', a: { contexto: 'casa' }, cam: F(0.6) },
  { r: 'camiseta + short + chinelo', p: 'caio', a: { contexto: 'casa' }, cam: F(0.3) },
  { r: 'camiseta + short + meia', p: 'bia', a: { contexto: 'casa' }, cam: F(0.3) },
  { r: 'manga longa + bota', p: 'marina', roupa: BOTA, cam: F(0.5) },
  { r: 'camiseta listra + bermuda', p: 'theo', roupa: CAMISETA_LISTA, cam: F(0.4) },
  { r: 'jeans costas', p: 'caio', a: { contexto: 'rua' }, cam: F(2.5) },
  { r: 'dividido · camiseta+short', p: 'caio', a: { torso: 'dividido' }, cam: F(0.4) },
  { r: 'dividido · moletom+jeans', p: 'caio', a: { torso: 'dividido', contexto: 'rua' }, cam: F(0.4) },
  { r: 'dividido · blusa+saia', p: 'bia', a: { torso: 'dividido', contexto: 'trabalho' }, cam: F(0.4) },
  { r: 'dividido · camisa costas', p: 'theo', a: { torso: 'dividido', contexto: 'trabalho' }, cam: F(2.8) },
  { r: 'forte · camisa', p: 'rafa', a: { contexto: 'rua', tronco: 'forte', bracoD: 'forte', bracoE: 'forte' }, cam: F(0.4) },
  { r: 'presos · moletom', p: 'caio', a: { contexto: 'rua', membros: 'unidos' }, cam: F(0.4) },
  { r: 'vaca · regata + short', p: 'vaca-caramelo', cam: F(0.4) },
  { r: 'gato · moletom', p: 'gato-malhado', a: { contexto: 'casa' }, cam: F(2.6) },
];
const pe = (yaw: number): Cam => ({ foco: 'calcadoL', h: 0.4, yaw, dy: 0.05, pitch: 0.22 });
const CALCADOS: Cel[] = [
  { r: 'tênis branco', p: 'caio', a: { contexto: 'rua' }, cam: pe(0.7) },
  { r: 'tênis de cor', p: 'caio', cam: pe(1.2) },
  { r: 'sapato', p: 'rafa', a: { contexto: 'trabalho' }, cam: pe(0.7) },
  { r: 'bota', p: 'marina', roupa: BOTA, cam: pe(0.9) },
  { r: 'chinelo', p: 'caio', a: { contexto: 'casa' }, cam: pe(0.5) },
  { r: 'meia', p: 'bia', a: { contexto: 'casa' }, cam: pe(1.1) },
  { r: 'tênis de trás', p: 'theo', a: { contexto: 'rua' }, cam: pe(2.6) },
  { r: 'sapato bege (perfil)', p: 'lucia', a: { contexto: 'rua' }, cam: pe(1.5) },
];

const tr = (yaw: number, h = 0.84, dy = 0.02): Cam => ({ foco: 'pecas-tronco', caixa: true, h, yaw, dy });
const PERTO: Cel[] = [
  { r: 'moletom', p: 'caio', a: { contexto: 'rua' }, cam: tr(0.4) },
  { r: 'camiseta', p: 'caio', cam: tr(0.4) },
  { r: 'regata + short', p: 'theo', cam: tr(0.3) },
  { r: 'regata + legging', p: 'bia', cam: tr(0.5) },
  { r: 'camisa', p: 'theo', a: { contexto: 'trabalho' }, cam: tr(0.4) },
  { r: 'camisa costas', p: 'theo', a: { contexto: 'trabalho' }, cam: tr(2.9) },
  { r: 'blazer', p: 'marina', a: { contexto: 'trabalho' }, cam: tr(0.4) },
  { r: 'blazer costas', p: 'rafa', a: { contexto: 'trabalho' }, cam: tr(2.9) },
  { r: 'blusa + jeans', p: 'marina', a: { contexto: 'rua' }, cam: tr(0.5) },
  { r: 'blusa + saia', p: 'bia', a: { contexto: 'trabalho' }, cam: { foco: 'spine', h: 1.0, yaw: 0.4, dy: 0.0 } },
  { r: 'vestido', p: 'marina', roupa: VESTIDO, cam: { foco: 'spine', h: 1.0, yaw: 0.4, dy: 0.0 } },
  { r: 'manga longa', p: 'celia', cam: tr(0.6) },
  { r: 'top + legging', p: 'lucia', roupa: TOP, cam: tr(0.4) },
  { r: 'jaqueta', p: 'leo', roupa: JAQUETA, cam: tr(0.4) },
  { r: 'pijama', p: 'antonio', roupa: PIJAMA, cam: tr(0.4) },
  { r: 'jeans de costas', p: 'caio', a: { contexto: 'rua' }, cam: tr(2.7, 0.84, -0.12) },
  { r: 'calça (cós)', p: 'theo', a: { contexto: 'trabalho' }, cam: tr(0.3, 0.6, -0.18) },
  { r: 'jeans (cós)', p: 'caio', a: { contexto: 'rua' }, cam: tr(0.2, 0.6, -0.18) },
  { r: 'bermuda (perna)', p: 'leo', roupa: JAQUETA, cam: { foco: 'hipL', h: 0.6, yaw: 0.9, dy: -0.12 } },
  { r: 'jeans (perna)', p: 'caio', a: { contexto: 'rua' }, cam: { foco: 'knL', h: 0.6, yaw: 0.5, dy: 0.0 } },
  { r: 'regata 3/4 (cava)', p: 'bia', cam: tr(1.0) },
  { r: 'jaqueta (gola e puxador)', p: 'leo', roupa: JAQUETA, cam: { foco: 'topo-corpo', h: 0.42, yaw: 0.35, dy: -0.06 } },
  { r: 'short (perna)', p: 'theo', cam: { foco: 'hipL', h: 0.6, yaw: 0.8, dy: -0.12 } },
  { r: 'legging (tornozelo)', p: 'bia', cam: { foco: 'ftL', h: 0.45, yaw: 0.8, dy: 0.06 } },
  { r: 'capuz · tronco forte', p: 'caio', a: { contexto: 'rua', tronco: 'forte' }, cam: tr(2.9, 0.95) },
  { r: 'capuz · dividido', p: 'caio', a: { contexto: 'rua', torso: 'dividido' }, cam: { foco: 'pecas-peito', caixa: true, h: 0.8, yaw: 2.9 } },
  { r: 'capuz · gato', p: 'gato-malhado', a: { contexto: 'casa' }, cam: tr(2.8, 0.95) },
  { r: 'capuz · presos 3/4', p: 'caio', a: { contexto: 'rua', membros: 'unidos' }, cam: tr(-2.2, 0.95) },
];

const ACOES: Cel[] = [
  { r: 'correr · moletom', p: 'caio', acao: 'correr', t: 0.25, a: { contexto: 'rua' }, cam: F(0.8) },
  { r: 'correr perfil', p: 'caio', acao: 'correr', t: 0.4, a: { contexto: 'rua' }, cam: F(1.57) },
  { r: 'agachar · moletom', p: 'caio', acao: 'pular', t: 0.25, a: { contexto: 'rua' }, cam: F(1.2) },
  { r: 'agachar · saia', p: 'bia', acao: 'pular', t: 0.25, a: { contexto: 'trabalho' }, cam: F(0.9) },
  { r: 'rosca · forte camisa', p: 'rafa', acao: 'rosca', t: 0.95, a: { contexto: 'rua', bracoD: 'forte', bracoE: 'forte', tronco: 'forte' }, cam: F(0.5) },
  { r: 'rosca · moletom', p: 'caio', acao: 'rosca', t: 0.95, a: { contexto: 'rua' }, cam: F(-1.2) },
  { r: 'dançar · vestido', p: 'marina', acao: 'dancar', t: 0.4, roupa: VESTIDO, cam: F(0.4) },
  { r: 'dançar · presos', p: 'lucia', acao: 'dancar', t: 0.75, a: { membros: 'unidos', contexto: 'rua' }, cam: F(0.4) },
  { r: 'gole · moletom', p: 'caio', acao: 'beber', t: 1.53, a: { contexto: 'rua' }, cam: F(0.7) },
  { r: 'gole · robótico', p: 'theo', acao: 'beber', t: 1.53, a: { contexto: 'casa', bracoD: 'robotico' }, cam: F(0.7) },
  { r: 'de costas · capuz', p: 'caio', acao: 'andar', t: 0.3, a: { contexto: 'rua' }, cam: F(2.9) },
  { r: 'comemorar · blazer', p: 'marina', acao: 'comemorar', t: 0.2, a: { contexto: 'trabalho' }, cam: F(0.3) },
  { r: 'agachar · dividido', p: 'theo', acao: 'pular', t: 0.25, a: { contexto: 'casa', torso: 'dividido' }, cam: F(1.0) },
  { r: 'correr · prótese', p: 'leo', acao: 'correr', t: 0.4, roupa: JAQUETA, a: { pernaE: 'protese' }, cam: F(1.0) },
  { r: 'acenar · gato', p: 'gato-malhado', acao: 'acenar', t: 0.6, a: { contexto: 'casa' }, cam: F(0.4) },
  { r: 'pular no ar', p: 'bia', acao: 'pular', t: 0.45, a: { contexto: 'trabalho' }, cam: F(0.6) },
];

// de perto, onde a roupa pode atravessar: a saia e as coxas, o laço, os cordões, o punho, o capuz
const zq = (yaw: number, h = 0.85): Cam => ({ foco: 'hips', h, yaw, dy: 0.02 });
const zt = (yaw: number, h = 0.95): Cam => ({ foco: 'pecas-tronco', caixa: true, h, yaw, dy: 0.0 });
const ACOES_PERTO: Cel[] = [
  { r: 'agachar · saia', p: 'bia', acao: 'pular', t: 0.25, a: { contexto: 'trabalho' }, cam: zq(1.2) },
  { r: 'agachar · vestido', p: 'marina', acao: 'pular', t: 0.25, roupa: VESTIDO, cam: zq(0.8) },
  { r: 'correr · saia perfil', p: 'bia', acao: 'correr', t: 0.25, a: { contexto: 'trabalho' }, cam: zq(1.57) },
  { r: 'dançar · laço', p: 'marina', acao: 'dancar', t: 0.4, roupa: VESTIDO, cam: zq(2.7) },
  { r: 'correr · cordões', p: 'caio', acao: 'correr', t: 0.25, a: { contexto: 'rua' }, cam: zt(0.8) },
  { r: 'agachar · moletom perfil', p: 'caio', acao: 'pular', t: 0.25, a: { contexto: 'rua' }, cam: zt(1.57, 1.1) },
  { r: 'rosca · punho', p: 'caio', acao: 'rosca', t: 0.95, a: { contexto: 'rua' }, cam: { foco: 'elR', h: 0.6, yaw: -1.2 } },
  { r: 'comemorar · capuz', p: 'caio', acao: 'comemorar', t: 0.2, a: { contexto: 'rua' }, cam: zt(2.9, 1.1) },
  { r: 'dançar · presos saia', p: 'lucia', acao: 'dancar', t: 0.75, a: { membros: 'unidos', contexto: 'rua' }, cam: zq(0.5) },
  { r: 'gole · cordões', p: 'caio', acao: 'beber', t: 1.53, a: { contexto: 'rua' }, cam: zt(0.6) },
  { r: 'agachar · dividido saia', p: 'bia', acao: 'pular', t: 0.25, a: { contexto: 'trabalho', torso: 'dividido' }, cam: zq(1.2) },
  { r: 'pular no ar · saia', p: 'bia', acao: 'pular', t: 0.45, a: { contexto: 'trabalho' }, cam: zq(0.6) },
];

// os pontos que a revisão de 25/11 apontou, de perto (a folha de conferência das correções)
const REVISAO: Cel[] = [
  { r: 'punho (moletom)', p: 'caio', a: { contexto: 'rua' }, cam: { foco: 'elL', h: 0.52, yaw: 0.7, dy: -0.07 } },
  { r: 'rosca · punho', p: 'caio', acao: 'rosca', t: 0.95, a: { contexto: 'rua' }, cam: { foco: 'elR', h: 0.6, yaw: -1.2 } },
  { r: 'capuz 3/4', p: 'caio', a: { contexto: 'rua' }, cam: tr(0.75, 0.86) },
  { r: 'capuz de costas', p: 'caio', a: { contexto: 'rua' }, cam: { foco: 'pecas-tronco', caixa: true, h: 0.86, yaw: Math.PI - 0.25, dy: 0.06, pitch: 0.16 } },
  { r: 'presos · cotovelo e joelho', p: 'caio', a: { contexto: 'rua', membros: 'unidos' }, cam: F(0.4) },
  { r: 'regata · alça e cava', p: 'theo', cam: tr(0.3) },
  { r: 'blazer · gola aberta', p: 'marina', a: { contexto: 'trabalho' }, cam: tr(0.3) },
  { r: 'camisa · gola', p: 'theo', a: { contexto: 'trabalho' }, cam: { foco: 'topo-corpo', h: 0.4, yaw: 0.5, dy: -0.05 } },
  { r: 'blusa · franzido', p: 'marina', a: { contexto: 'rua' }, cam: { foco: 'topo-corpo', h: 0.42, yaw: 0.3, dy: -0.08 } },
  { r: 'short · cordão', p: 'caio', cam: tr(0.3, 0.6, -0.16) },
  { r: 'dividido · ribana de baixo', p: 'caio', acao: 'pular', t: 0.25, a: { contexto: 'rua', torso: 'dividido' }, cam: { foco: 'pecas-peito', caixa: true, h: 0.8, yaw: 0.9, dy: -0.05, pitch: -0.25 } },
  { r: 'agachar · dividido saia', p: 'bia', acao: 'pular', t: 0.25, a: { contexto: 'trabalho', torso: 'dividido' }, cam: zq(1.2) },
  { r: 'dividido · saia de frente', p: 'bia', a: { contexto: 'trabalho', torso: 'dividido' }, cam: zq(0.4) },
  { r: 'laço do vestido', p: 'marina', roupa: VESTIDO, cam: zq(2.8) },
  { r: 'dançar · laço', p: 'marina', acao: 'dancar', t: 0.4, roupa: VESTIDO, cam: zq(2.7) },
  { r: 'correr · cordões', p: 'caio', acao: 'correr', t: 0.25, a: { contexto: 'rua' }, cam: zt(0.8) },
  { r: 'chinelo de cima', p: 'caio', a: { contexto: 'casa' }, cam: { foco: 'calcadoL', h: 0.4, yaw: 0.35, dy: 0.05, pitch: 0.75 } },
  { r: 'chinelo de lado', p: 'caio', a: { contexto: 'casa' }, cam: pe(1.3) },
  { r: 'bota 3/4', p: 'marina', roupa: BOTA, cam: pe(0.6) },
  { r: 'correr · sola', p: 'caio', acao: 'correr', t: 0.4, a: { contexto: 'rua' }, cam: { foco: 'calcadoR', h: 0.55, yaw: 1.4, dy: 0.06 } },
  { r: 'jaqueta · puxador', p: 'leo', roupa: JAQUETA, cam: { foco: 'topo-corpo', h: 0.42, yaw: 0.35, dy: -0.06 } },
  { r: 'tênis · lingueta de trás', p: 'theo', a: { contexto: 'rua' }, cam: pe(2.6) },
  { r: 'vaca · regata', p: 'vaca-caramelo', cam: tr(0.5) },
  { r: 'gato · capuz de costas', p: 'gato-malhado', a: { contexto: 'casa' }, cam: tr(2.8, 0.95) },
];

const Grade =
  (LISTA: Cel[], H: number, cols: number, ch: number, extra?: { lista: Cel[]; ch: number; titulo: string }): React.FC =>
  () => {
    const ref = useRef<HTMLCanvasElement>(null);
    useLayoutEffect(() => {
      const hd = delayRender('roupas');
      const g = ref.current!.getContext('2d')!;
      g.fillStyle = '#17143a';
      g.fillRect(0, 0, 1080, H);
      const r = novoRender();
      const cam = new THREE.PerspectiveCamera();
      const cw = Math.floor((1080 - 16 * 2 - 8 * (cols - 1)) / cols);
      LISTA.forEach((c, i) => {
        const x = 16 + (i % cols) * (cw + 8),
          y = 12 + Math.floor(i / cols) * (ch + 10);
        desenha(g, r, cam, c, x, y, cw, ch);
      });
      if (extra) {
        let y0 = 12 + Math.ceil(LISTA.length / cols) * (ch + 10) + 34;
        g.fillStyle = '#efeaff';
        g.font = '800 22px Manrope, sans-serif';
        g.fillText(extra.titulo, 20, y0 - 10);
        const c2 = 4;
        const cw2 = Math.floor((1080 - 16 * 2 - 8 * (c2 - 1)) / c2);
        extra.lista.forEach((c, i) => {
          const x = 16 + (i % c2) * (cw2 + 8),
            y = y0 + Math.floor(i / c2) * (extra.ch + 10);
          desenha(g, r, cam, c, x, y, cw2, extra.ch);
        });
        y0 += 0;
      }
      r.dispose();
      continueRender(hd);
    }, []);
    return (
      <AbsoluteFill>
        <canvas ref={ref} width={1080} height={H} />
      </AbsoluteFill>
    );
  };

const alt = (n: number, cols: number, ch: number) => 12 + Math.ceil(n / cols) * (ch + 10) + 2;
const H_ROUPAS = alt(ROUPAS.length, 4, 372) + 34 + Math.ceil(CALCADOS.length / 4) * (260 + 10) + 4;
const Roupas = Grade(ROUPAS, H_ROUPAS, 4, 372, { lista: CALCADOS, ch: 260, titulo: 'Calçados de perto' });
const Perto = Grade(PERTO, alt(PERTO.length, 4, 330), 4, 330);
const H_ACOES = alt(ACOES.length, 4, 372) + 34 + Math.ceil(ACOES_PERTO.length / 4) * (300 + 10) + 4;
const Acoes = Grade(ACOES, H_ACOES, 4, 372, { lista: ACOES_PERTO, ch: 300, titulo: 'De perto: onde a roupa pode atravessar' });
const Calcados = Grade(CALCADOS, alt(CALCADOS.length, 4, 300), 4, 300);
const Revisao = Grade(REVISAO, alt(REVISAO.length, 4, 300), 4, 300);

registerRoot(() => (
  <>
    <Composition id="AntesDepoisMoletom" component={AntesDepoisMoletom} width={AD_W} height={AD_H} fps={30} durationInFrames={1} />
    <Composition id="Roupas" component={Roupas} width={1080} height={H_ROUPAS} fps={30} durationInFrames={1} />
    <Composition id="RoupasPerto" component={Perto} width={1080} height={alt(PERTO.length, 4, 330)} fps={30} durationInFrames={1} />
    <Composition id="RoupasAcoes" component={Acoes} width={1080} height={H_ACOES} fps={30} durationInFrames={1} />
    <Composition id="RoupasCalcados" component={Calcados} width={1080} height={alt(CALCADOS.length, 4, 300)} fps={30} durationInFrames={1} />
    <Composition id="RoupasRevisao" component={Revisao} width={1080} height={alt(REVISAO.length, 4, 300)} fps={30} durationInFrames={1} />
  </>
));
