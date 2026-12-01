// Folhas do tronco ENXUTO (25/11; não vão pra página como estão): a varredura da régua (colunas =
// réguas, linhas = pessoas e vistas) e a comparação final dos três troncos.
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot } from 'remotion';
import * as THREE from 'three';
import '../fonts';
import { enquadra, sombra } from '../b3d-demo/enquadra';
import { comCorpo, comForma, variante as v } from './demo';
import * as M from './motor';
import { montaOrbita } from './orbita';

type C = { r: string; p: string; roupa?: Partial<M.Look>; a?: Record<string, string>; acao?: string; t?: number; yaw?: number; foco?: string; h?: number; dy?: number };
const pad = { corpo: 'pecas', membros: 'soltos', cabeca: '_', tamanho: '3.45', enfeite: 'nada', contexto: 'esporte' };

// ---- a varredura: cada coluna uma régua (ws, base, prof, sobe)
const REGUAS: { r: string; a: Record<string, string> }[] = [
  { r: 'uma peça (hoje)', a: { torso: 'inteiro' } },
  { r: 'A ,94 ,80 ,90 +2', a: { torso: 'enxuto', torsoK: '0.94,0.8,0.9,0.02' } },
  { r: 'B ,90 ,76 ,86 +3', a: { torso: 'enxuto', torsoK: '0.9,0.76,0.86,0.03' } },
  { r: 'C ,94 ,80 ,90 +0', a: { torso: 'enxuto', torsoK: '0.94,0.8,0.9,0' } },
  { r: 'D ,88 ,72 ,84 +4', a: { torso: 'enxuto', torsoK: '0.88,0.72,0.84,0.04' } },
  { r: 'peito e quadril', a: { torso: 'dividido' } },
];
const LINHAS: Omit<C, 'r'>[] = [
  { p: 'caio' },
  { p: 'caio', yaw: 1.57 },
  { p: 'marina', a: { contexto: 'trabalho' } },
  { p: 'bia', a: { contexto: 'trabalho' } },
  { p: 'caio', a: { contexto: 'rua', costas: 'mochila', quadril: 'cinto' }, yaw: 0.7 },
  { p: 'theo', a: { membros: 'unidos' } },
];
const VARRE: C[] = LINHAS.flatMap((l, i) => REGUAS.map((g) => ({ ...l, r: i === 0 ? g.r : '', a: { ...(l.a ?? {}), ...g.a } })));

// ---- a 2ª rodada: mais curto (sobe) e mais estreito, nas pessoas e numa ação
const REGUAS2: { r: string; a: Record<string, string> }[] = [
  { r: 'uma peça (hoje)', a: { torso: 'inteiro' } },
  { r: 'B ,90 ,76 ,86 +3', a: { torso: 'enxuto', torsoK: '0.9,0.76,0.86,0.03' } },
  { r: 'D ,88 ,72 ,84 +4', a: { torso: 'enxuto', torsoK: '0.88,0.72,0.84,0.04' } },
  { r: 'E ,88 ,72 ,84 +7', a: { torso: 'enxuto', torsoK: '0.88,0.72,0.84,0.07' } },
  { r: 'F ,85 ,70 ,82 +5', a: { torso: 'enxuto', torsoK: '0.85,0.7,0.82,0.05' } },
  { r: 'peito e quadril', a: { torso: 'dividido' } },
];
const TOP: Partial<M.Look> = { cima: 'top', corCima: '#B07BFF', baixo: 'legging', corBaixo: '#283272' };
const LINHAS2: Omit<C, 'r'>[] = [
  { p: 'caio' },
  { p: 'theo', yaw: 1.57 },
  { p: 'lucia', roupa: TOP },
  { p: 'antonio', a: { contexto: 'casa' } },
  { p: 'bia', acao: 'correr', t: 0.25, yaw: 0.8 },
  { p: 'caio', acao: 'pular', t: 0.25, yaw: 1.2, a: { contexto: 'rua' } },
];
const VARRE2: C[] = LINHAS2.flatMap((l, i) => REGUAS2.map((g) => ({ ...l, r: i === 0 ? g.r : '', a: { ...(l.a ?? {}), ...g.a } })));

// ---- a comparação final (vai pra página): cada linha, duas pessoas nos três troncos
const TRES: { r: string; a: Record<string, string> }[] = [
  { r: 'uma peça', a: { torso: 'inteiro' } },
  { r: 'enxuta', a: { torso: 'enxuto' } },
  { r: 'peito e quadril', a: { torso: 'dividido' } },
];
const PESSOAS: Omit<C, 'r'>[] = [
  { p: 'caio' },
  { p: 'marina', a: { contexto: 'trabalho' } },
  { p: 'lucia', roupa: TOP },
  { p: 'bia', a: { contexto: 'trabalho' } },
  { p: 'theo', yaw: 1.57 },
  { p: 'caio', yaw: 3.0, a: { contexto: 'rua' } },
  { p: 'rafa', a: { tronco: 'forte', bracoD: 'forte', bracoE: 'forte' } },
  { p: 'bia', acao: 'correr', t: 0.25, yaw: 0.8 },
  { p: 'caio', yaw: 0.6, a: { contexto: 'rua', quadril: 'pochete', pulso: 'smartwatch' } },
  { p: 'theo', yaw: 2.6, a: { contexto: 'rua', quadril: 'blusa', costas: 'mochila' } },
];
const COMPARA: C[] = PESSOAS.flatMap((l) => TRES.map((g) => ({ ...l, r: g.r, a: { ...(l.a ?? {}), ...g.a } })));

// ---- conferência dos acessórios no enxuto (pochete ao centro, mochila com a espessura do tronco)
const EX = { torso: 'enxuto' };
const CONFERE: C[] = [
  { r: 'pochete 3/4', p: 'caio', yaw: 0.6, a: { ...EX, contexto: 'rua', quadril: 'pochete', pulso: 'smartwatch' } },
  { r: 'pochete -3/4', p: 'caio', yaw: -0.6, a: { ...EX, contexto: 'rua', quadril: 'pochete' } },
  { r: 'pochete + bolsa', p: 'marina', yaw: 0.4, a: { ...EX, contexto: 'rua', quadril: 'pochete', costas: 'bolsa' } },
  { r: 'pochete (uma peça)', p: 'caio', yaw: 0.6, a: { torso: 'inteiro', contexto: 'rua', quadril: 'pochete' } },
  { r: 'mochila costas', p: 'theo', yaw: 2.6, a: { ...EX, contexto: 'rua', quadril: 'blusa', costas: 'mochila' } },
  { r: 'mochila perfil', p: 'theo', yaw: 1.57, a: { ...EX, contexto: 'rua', costas: 'mochila' } },
  { r: 'mochila 3/4', p: 'bia', yaw: 0.8, a: { ...EX, costas: 'mochila' } },
  { r: 'mochila (uma peça)', p: 'theo', yaw: 2.6, a: { torso: 'inteiro', contexto: 'rua', quadril: 'blusa', costas: 'mochila' } },
  { r: 'mochila forte', p: 'rafa', yaw: 2.5, a: { ...EX, costas: 'mochila', tronco: 'forte', bracoD: 'forte', bracoE: 'forte' } },
  { r: 'Caio rua (elenco)', p: 'caio', yaw: 0.5, a: { ...EX, contexto: 'rua', costas: '_', pulso: '_', quadril: '_', pescoco: '_' } },
  { r: 'cinto + chaveiro', p: 'theo', yaw: 0.4, a: { ...EX, contexto: 'trabalho', quadril: 'cinto+chaveiro' } },
  { r: 'vaca enxuta', p: 'vaca-malhada', yaw: 0.5, a: { ...EX, cabeca: 'theo', quadril: 'cinto' } },
];

// ---- 26/11: o RELEVO e os tipos de corpo no enxuto. Linhas = tipos; colunas = homem e mulher, de
// frente, de perfil e de costas (3/4)
const EXC = { torso: 'enxuto' };
const TIPOS: { r: string; a: Record<string, string> }[] = [
  { r: 'antes (sem relevo)', a: { ...EXC, torsoK: '0.88,0.72,0.9,0.04,0' } },
  { r: 'do elenco', a: { ...EXC } },
  { r: 'magro', a: { ...EXC, forma: 'magro' } },
  { r: 'cheio', a: { ...EXC, forma: 'cheio' } },
  { r: 'mais peito', a: { ...EXC, peito: 'mais' } },
  { r: 'mais bumbum', a: { ...EXC, bunda: 'mais' } },
  { r: 'cheio, peito e bumbum', a: { ...EXC, forma: 'cheio', peito: 'mais', bunda: 'mais' } },
  { r: 'magro, pouco e pouco', a: { ...EXC, forma: 'magro', peito: 'pouco', bunda: 'pouco' } },
];
const VISTAS_T: Omit<C, 'r'>[] = [
  { p: 'caio', yaw: 0.3 },
  { p: 'caio', yaw: 1.57 },
  { p: 'caio', yaw: 2.5 },
  { p: 'marina', yaw: 0.3 },
  { p: 'marina', yaw: -1.57 },
  { p: 'marina', yaw: 2.5 },
];
const TIPOS_F: C[] = TIPOS.flatMap((g) => VISTAS_T.map((l, i) => ({ ...l, r: i === 0 || i === 3 ? g.r : '', a: { ...(l.a ?? {}), ...g.a } })));

// ---- o relevo em outras pessoas, roupas e acessórios: pares (3/4 e perfil)
const VEST: Partial<M.Look> = { cima: 'vestido', corCima: '#FF6B7A', corCima2: '#F4F5FF', baixo: 'saia', corBaixo: '#FF6B7A' };
const par2 = (r: string, c: Omit<C, 'r'>, yawP = 1.57): C[] => [
  { ...c, r, yaw: c.yaw ?? 0.6, a: { ...EXC, ...(c.a ?? {}) } },
  { ...c, r: '', yaw: yawP, a: { ...EXC, ...(c.a ?? {}) } },
];
const OUTROS: C[] = [
  ...par2('Bia saia', { p: 'bia', a: { contexto: 'trabalho' } }, -1.57),
  ...par2('Bia saia, mais bumbum', { p: 'bia', a: { contexto: 'trabalho', bunda: 'mais' } }, -1.57),
  ...par2('Marina vestido', { p: 'marina', roupa: VEST }, -1.57),
  ...par2('Lúcia top, mais peito', { p: 'lucia', roupa: TOP, a: { peito: 'mais' } }, -1.57),
  ...par2('Theo camisa, cheio', { p: 'theo', a: { contexto: 'trabalho', forma: 'cheio' } }),
  ...par2('Rafa forte', { p: 'rafa', a: { tronco: 'forte', bracoD: 'forte', bracoE: 'forte' } }),
  ...par2('Antônio casa', { p: 'antonio', a: { contexto: 'casa' } }),
  ...par2('Célia casa', { p: 'celia', a: { contexto: 'casa' } }, -1.57),
  ...par2('Léo rua', { p: 'leo', a: { contexto: 'rua' } }),
  ...par2('Caio moletom, mochila', { p: 'caio', a: { contexto: 'rua', costas: 'mochila', quadril: 'cinto' } }),
  ...par2('vaca, cheio', { p: 'vaca-malhada', a: { cabeca: 'theo', forma: 'cheio' } }),
  ...par2('Marina rua, pochete', { p: 'marina', a: { contexto: 'rua', quadril: 'pochete', costas: 'bolsa' } }, -1.57),
];

const FolhaBase =
  (LISTA: C[], W: number, cols: number, ch = 372): React.FC =>
  () => {
    const H = alt(LISTA.length, cols, ch);
    const ref = useRef<HTMLCanvasElement>(null);
    useLayoutEffect(() => {
      const h = delayRender('enxuto');
      const g = ref.current!.getContext('2d')!;
      g.fillStyle = '#17143a';
      g.fillRect(0, 0, W, H);
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.setPixelRatio(1);
      r.setClearColor(0, 0);
      const cam = new THREE.PerspectiveCamera();
      const cw = Math.floor((W - 16 * 2 - 8 * (cols - 1)) / cols);
      LISTA.forEach((c, i) => {
        const x = 16 + (i % cols) * (cw + 8),
          y = 12 + Math.floor(i / cols) * (ch + 10);
        g.fillStyle = '#efeaff';
        g.fillRect(x, y, cw, ch);
        try {
          const aj = { ...pad, ...(c.a ?? {}) };
          const b = c.roupa
            ? (() => {
                const l = { ...M.lookDoElenco(c.p, 'rua'), acab: 'polido' as const, orbita: true, ...c.roupa };
                return montaOrbita({ corpo: comCorpo(comForma(l, aj), aj), cabeca: { tipo: 'look', look: l }, cabecas: 3.45, enfeite: 'nada', cor: '#7B5CFF' });
              })()
            : v.monta(c.p, aj);
          b.cena.add(sombra());
          b.anima('parado', 0);
          if (c.acao) b.anima(c.acao, 0);
          b.anima(c.acao ?? 'parado', c.t ?? 0.6);
          if (c.foco) {
            b.root.updateMatrixWorld(true);
            const o = b.root.getObjectByName(c.foco)!;
            const alvo = o.getWorldPosition(new THREE.Vector3());
            alvo.y += c.dy ?? 0;
            const fov = 24;
            const dist = (c.h ?? 0.6) / 2 / Math.tan(((fov / 2) * Math.PI) / 180);
            const yaw = c.yaw ?? 0;
            const pitch = 0.08;
            cam.fov = fov;
            cam.aspect = cw / ch;
            cam.near = 0.02;
            cam.far = 40;
            cam.position.set(alvo.x + Math.sin(yaw) * Math.cos(pitch) * dist, alvo.y + Math.sin(pitch) * dist, alvo.z + Math.cos(yaw) * Math.cos(pitch) * dist);
            cam.lookAt(alvo);
            cam.updateProjectionMatrix();
            cam.updateMatrixWorld();
          } else enquadra(cam, b, { modo: 'corpo', yaw: c.yaw ?? 0.35, pitch: 0.1, zoom: 1 }, cw / ch);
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
        if (c.r) {
          g.fillStyle = '#2b2350';
          g.font = '800 17px Manrope, sans-serif';
          g.fillText(c.r, x + 8, y + ch - 10);
        }
      });
      r.dispose();
      continueRender(h);
    }, []);
    return (
      <AbsoluteFill>
        <canvas ref={ref} width={W} height={H} />
      </AbsoluteFill>
    );
  };

const alt = (n: number, cols: number, ch = 372) => 12 + Math.ceil(n / cols) * (ch + 10) + 2;
const Varre = FolhaBase(VARRE, 1620, 6);
const Varre2 = FolhaBase(VARRE2, 1620, 6);
const Compara = FolhaBase(COMPARA, 1620, 6);
const Confere = FolhaBase(CONFERE, 1080, 4);
const Tipos = FolhaBase(TIPOS_F, 1620, 6);
const Outros = FolhaBase(OUTROS, 1620, 6);
registerRoot(() => (
  <>
    <Composition id="Outros" component={Outros} width={1620} height={alt(OUTROS.length, 6)} fps={30} durationInFrames={1} />
    <Composition id="Tipos" component={Tipos} width={1620} height={alt(TIPOS_F.length, 6)} fps={30} durationInFrames={1} />
    <Composition id="Confere" component={Confere} width={1080} height={alt(CONFERE.length, 4)} fps={30} durationInFrames={1} />
    <Composition id="Compara" component={Compara} width={1620} height={alt(COMPARA.length, 6)} fps={30} durationInFrames={1} />
    <Composition id="Varre" component={Varre} width={1620} height={alt(VARRE.length, 6)} fps={30} durationInFrames={1} />
    <Composition id="Varre2" component={Varre2} width={1620} height={alt(VARRE2.length, 6)} fps={30} durationInFrames={1} />
  </>
));
