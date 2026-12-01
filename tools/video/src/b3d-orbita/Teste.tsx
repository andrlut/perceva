// Folha de conferência da órbita (não vai pra página): 4 linhas de combinações, de frente e de 3/4.
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot } from 'remotion';
import * as THREE from 'three';
import '../fonts';
import { enquadra, sombra } from '../b3d-demo/enquadra';
import { variante as v } from './demo';
import * as M from './motor';
import { montaOrbita } from './orbita';

type C = { r: string; p: string; roupa?: Partial<M.Look>; a?: Record<string, string>; acao?: string; t?: number; yaw?: number; modo?: 'corpo' | 'rosto'; zoom?: number };
const pad = { corpo: 'humano', cabeca: '_', tamanho: '3.45', enfeite: 'nada', contexto: 'esporte' };
const CELULAS: C[] = [
  { r: 'Bia regata', p: 'bia' },
  { r: 'Bia trabalho', p: 'bia', a: { contexto: 'trabalho' } },
  { r: 'Rafa trabalho', p: 'rafa', a: { contexto: 'trabalho' } },
  { r: 'Lúcia casa', p: 'lucia', a: { contexto: 'casa' } },
  { r: 'vaca em Caio', p: 'caio', a: { cabeca: 'vaca-malhada' } },
  { r: 'gato em Marina', p: 'marina', a: { cabeca: 'gato-listrado', contexto: 'rua' } },
  { r: 'abacate em Bia', p: 'bia', a: { cabeca: 'abacate' } },
  { r: 'Theo em vaca', p: 'vaca-malhada', a: { cabeca: 'theo' } },
  { r: 'planeta', p: 'bia', a: { tamanho: '3.1' } },
  { r: 'anel', p: 'marina', a: { enfeite: 'anel', contexto: 'rua' } },
  { r: 'anel e lua', p: 'caio', a: { enfeite: 'lua', cabeca: 'gato-liso' } },
  { r: 'brócolis', p: 'theo', a: { cabeca: 'brocolis', contexto: 'rua' } },
  { r: 'gole', p: 'bia', acao: 'beber', t: 1.53, yaw: 0.7 },
  { r: 'rosca', p: 'caio', acao: 'rosca', t: 0.95 },
  { r: 'corrida', p: 'marina', acao: 'correr', t: 0.25, a: { cabeca: 'vaca-caramelo' } },
  { r: 'dar a volta', p: 'bia', acao: 'orbitar', t: 1.0 },
  { r: 'rosto', p: 'bia', modo: 'rosto' },
  { r: 'rosto', p: 'caio', modo: 'rosto', a: { cabeca: 'vaca-malhada' } },
  { r: 'costas', p: 'marina', yaw: 3.0, a: { contexto: 'rua' } },
  { r: 'perfil', p: 'caio', yaw: 1.57, a: { cabeca: 'gato-listrado' } },
];

const PAGINA: C[] = [
  { r: 'Bia', p: 'bia' },
  { r: 'Vaca no Caio', p: 'caio', a: { cabeca: 'vaca-malhada' } },
  { r: 'Gato na Marina', p: 'marina', a: { cabeca: 'gato-listrado', contexto: 'rua' } },
  { r: 'Abacate na Bia', p: 'bia', a: { cabeca: 'abacate' } },
  { r: 'Theo no corpo de vaca', p: 'vaca-malhada', a: { cabeca: 'theo' } },
  { r: 'Brócolis no Theo', p: 'theo', a: { cabeca: 'brocolis', contexto: 'rua' } },
  { r: 'Com anel', p: 'marina', a: { enfeite: 'anel', contexto: 'rua' } },
  { r: 'Anel e lua', p: 'caio', a: { enfeite: 'lua', cabeca: 'gato-liso' } },
];

// a mesma vitrine no modelo de 25/11: corpo Peças, membros flutuando, tronco inteiro, satélites soltos
const p6 = { corpo: 'pecas', membros: 'soltos', torso: 'inteiro' };
const PAGINA6: C[] = [
  { r: 'Bia · 3 satélites', p: 'bia', a: { ...p6, enfeite: 'orbita', satelites: '3' } },
  { r: 'Vaca no Caio', p: 'caio', a: { ...p6, cabeca: 'vaca-malhada', contexto: 'rua' } },
  { r: 'Gato na Marina', p: 'marina', a: { ...p6, cabeca: 'gato-listrado', contexto: 'rua' } },
  { r: 'Abacate na Bia', p: 'bia', a: { ...p6, cabeca: 'abacate' } },
  { r: 'Theo no corpo de vaca', p: 'vaca-malhada', a: { ...p6, cabeca: 'theo' } },
  { r: 'Caio · mochila e pochete', p: 'caio', a: { ...p6, contexto: 'rua', costas: 'mochila', quadril: 'pochete', pulso: 'smartwatch' } },
  { r: 'Lúcia · satélites e anel', p: 'lucia', a: { ...p6, enfeite: 'orbita-rastro', satelites: '5', contexto: 'rua' } },
  { r: 'Rafa · braço robótico', p: 'rafa', a: { ...p6, bracoD: 'robotico', contexto: 'trabalho', quadril: 'cinto' } },
];

const reg = { cima: 'regata', corCima: '#4DD0FF', corCima2: '#F4F5FF', baixo: 'short', corBaixo: '#283272' };
const ROUPAS: C[] = [
  { r: 'regata', p: 'bia', roupa: reg },
  { r: 'regata 3/4', p: 'bia', roupa: reg, yaw: 0.85 },
  { r: 'regata costas', p: 'bia', roupa: reg, yaw: 3.0 },
  { r: 'regata perfil', p: 'caio', roupa: { ...reg, corCima: '#FF8A3D' }, yaw: 1.57 },
  { r: 'vestido', p: 'marina', roupa: { cima: 'vestido', corCima: '#FF6B7A', corCima2: '#F4F5FF', baixo: 'saia', corBaixo: '#FF6B7A' } },
  { r: 'top', p: 'lucia', roupa: { cima: 'top', corCima: '#B07BFF', baixo: 'legging', corBaixo: '#283272' } },
  { r: 'blusa', p: 'marina', roupa: { cima: 'blusa', corCima: '#FFC83D' } },
  { r: 'camiseta', p: 'theo', roupa: { cima: 'camiseta', corCima: '#2EC4B6', corCima2: '#F4F5FF' } },
  { r: 'camisa', p: 'rafa', roupa: { cima: 'camisa', corCima: '#F4F5FF', corCima2: '#7B5CFF' } },
  { r: 'moletom', p: 'caio', roupa: { cima: 'moletom', corCima: '#FF8A3D' } },
  { r: 'jaqueta', p: 'leo', roupa: { cima: 'jaqueta', corCima: '#4DD0FF', cabeca: 'nada' } },
  { r: 'blazer', p: 'rafa', roupa: { cima: 'blazer', corCima: '#283272', corCima2: '#F4F5FF' } },
  { r: 'manga longa', p: 'celia', roupa: { cima: 'manga-longa', corCima: '#B07BFF' } },
  { r: 'pijama', p: 'antonio', roupa: { cima: 'pijama', corCima: '#9AA0C4', baixo: 'pijama', corBaixo: '#9AA0C4', cabeca: 'nada' } },
  { r: 'abacate', p: 'bia', a: { cabeca: 'abacate' } },
  { r: 'abacate inteiro', p: 'caio', a: { cabeca: 'abacate-inteiro' } },
  { r: 'brócolis', p: 'theo', a: { cabeca: 'brocolis', contexto: 'rua' } },
  { r: 'abacate planeta', p: 'marina', a: { cabeca: 'abacate', tamanho: '3.1', contexto: 'rua' } },
  { r: 'brócolis normal', p: 'lucia', a: { cabeca: 'brocolis', tamanho: '4.0' } },
  { r: 'vaca (régua)', p: 'caio', a: { cabeca: 'vaca-malhada' } },
];

// a base do pescoço saindo da gola (24/11), de perto
const z = { modo: 'rosto' as const, zoom: 0.62 };
const GOLA: C[] = [
  { r: 'regata', p: 'bia', roupa: reg, ...z },
  { r: 'regata 3/4', p: 'bia', roupa: reg, yaw: 0.8, ...z },
  { r: 'regata costas', p: 'bia', roupa: reg, yaw: 3.0, ...z },
  { r: 'regata perfil', p: 'caio', roupa: { ...reg, corCima: '#FF8A3D' }, yaw: 1.57, ...z },
  { r: 'camiseta', p: 'theo', roupa: { cima: 'camiseta', corCima: '#2EC4B6', corCima2: '#F4F5FF' }, ...z },
  { r: 'vestido', p: 'marina', roupa: { cima: 'vestido', corCima: '#FF6B7A', corCima2: '#F4F5FF', baixo: 'saia', corBaixo: '#FF6B7A' }, ...z },
  { r: 'top', p: 'lucia', roupa: { cima: 'top', corCima: '#B07BFF', baixo: 'legging', corBaixo: '#283272' }, ...z },
  { r: 'blusa', p: 'marina', roupa: { cima: 'blusa', corCima: '#FFC83D' }, ...z },
  { r: 'camisa', p: 'rafa', roupa: { cima: 'camisa', corCima: '#F4F5FF', corCima2: '#7B5CFF' }, ...z },
  { r: 'moletom', p: 'caio', roupa: { cima: 'moletom', corCima: '#FF8A3D' }, ...z },
  { r: 'jaqueta', p: 'leo', roupa: { cima: 'jaqueta', corCima: '#4DD0FF', cabeca: 'nada' }, ...z },
  { r: 'vaca (corpo)', p: 'vaca-malhada', a: { cabeca: 'theo' }, ...z },
];

const FolhaBase = (LISTA: C[], H: number): React.FC => () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const h = delayRender('orbita');
    const g = ref.current!.getContext('2d')!;
    g.fillStyle = '#17143a';
    g.fillRect(0, 0, 1080, H);
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1);
    r.setClearColor(0, 0);
    const cam = new THREE.PerspectiveCamera();
    const cw = 258,
      ch = 372;
    LISTA.forEach((c, i) => {
      const x = 16 + (i % 4) * (cw + 8),
        y = 12 + Math.floor(i / 4) * (ch + 10);
      g.fillStyle = '#efeaff';
      g.fillRect(x, y, cw, ch);
      try {
        const b = c.roupa
          ? (() => {
              const l = { ...M.lookDoElenco(c.p, 'rua'), acab: 'polido' as const, orbita: true, ...c.roupa };
              return montaOrbita({ corpo: l, cabeca: { tipo: 'look', look: l }, cabecas: 3.45, enfeite: 'nada', cor: '#7B5CFF' });
            })()
          : v.monta(c.p, { ...pad, ...(c.a ?? {}) });
        b.cena.add(sombra());
        b.anima('parado', 0);
        if (c.acao) b.anima(c.acao, 0);
        b.anima(c.acao ?? 'parado', c.t ?? 0.6);
        enquadra(cam, b, { modo: c.modo ?? 'corpo', yaw: c.yaw ?? 0.35, pitch: 0.1, zoom: c.zoom ?? 1 }, cw / ch);
        b.prepara(ch * 2);
        r.setSize(cw * 2, ch * 2, false);
        r.render(b.cena, cam);
        g.drawImage(r.domElement, x, y, cw, ch);
        b.dispose();
      } catch (e) {
        g.fillStyle = '#b4233e';
        g.font = '700 14px sans-serif';
        g.fillText(String((e as Error).message).slice(0, 34), x + 6, y + 24);
        console.error(e);
      }
      g.fillStyle = '#2b2350';
      g.font = '800 17px Manrope, sans-serif';
      g.fillText(c.r, x + 8, y + ch - 10);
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

const Folha = FolhaBase(CELULAS, 1920);
const Pagina = FolhaBase(PAGINA, 776);
const Pagina6 = FolhaBase(PAGINA6, 776);
const Roupas = FolhaBase(ROUPAS, 1920);
const Gola = FolhaBase(GOLA, 1160);
registerRoot(() => (
  <>
    <Composition id="Teste" component={Folha} width={1080} height={1920} fps={30} durationInFrames={1} />
    <Composition id="Pagina" component={Pagina} width={1080} height={776} fps={30} durationInFrames={1} />
    <Composition id="Pagina6" component={Pagina6} width={1080} height={776} fps={30} durationInFrames={1} />
    <Composition id="Roupas" component={Roupas} width={1080} height={1920} fps={30} durationInFrames={1} />
    <Composition id="Gola" component={Gola} width={1080} height={1160} fps={30} durationInFrames={1} />
  </>
));
