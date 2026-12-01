// As folhas da página "O boneco fechado" (26/11): todas com o MESMO boneco (as escolhas fechadas de
// demo.ts), pra página não misturar versões. Render (de tools/video):
//   npx remotion still src/b3d-fechado/Folhas.tsx <Id> out/b3d-fechado/m/<id>.png --gl=angle --bundle-cache=false --log=error --timeout=180000
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot } from 'remotion';
import * as THREE from 'three';
import '../fonts';
import { enquadra, sombra } from '../b3d-demo/enquadra';
import { comCorpo, comForma } from '../b3d-orbita/demo';
import * as M from '../b3d-orbita/motor';
import { montaOrbita } from '../b3d-orbita/orbita';
import { FIXO, variante as v } from './demo';

type C = {
  r?: string;
  p: string;
  a?: Record<string, string>;
  /** troca partes do look (cabelo, roupa) por cima do elenco */
  roupa?: Partial<M.Look>;
  acao?: string;
  t?: number;
  yaw?: number;
  pitch?: number;
  modo?: 'corpo' | 'rosto';
  zoom?: number;
  foco?: string;
  h?: number;
  dy?: number;
};
// '_' = o que a pessoa do elenco já usa (como a demo abre): sem isso a mochila do Caio e as pérolas da
// Marina não aparecem
const pad: Record<string, string> = { ...FIXO, cabeca: '_', satelites: '3', contexto: 'esporte', forma: '_', peito: '_', bunda: '_', chapeu: '_', oculos: '_', pescoco: '_', costas: '_', pulso: '_', quadril: '_' };

const Folha =
  (L: C[], W: number, cols: number, ch: number): React.FC =>
  () => {
    const H = alt(L.length, cols, ch);
    const ref = useRef<HTMLCanvasElement>(null);
    useLayoutEffect(() => {
      const h = delayRender('fechado');
      const g = ref.current!.getContext('2d')!;
      g.fillStyle = '#0A0E26';
      g.fillRect(0, 0, W, H);
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.setPixelRatio(1);
      r.setClearColor(0, 0);
      const cam = new THREE.PerspectiveCamera();
      const gap = 8;
      const cw = Math.floor((W - gap * (cols - 1)) / cols);
      L.forEach((c, i) => {
        const x = (i % cols) * (cw + gap),
          y = Math.floor(i / cols) * (ch + gap);
        const fundo = g.createRadialGradient(x + cw / 2, y + ch * 0.38, 0, x + cw / 2, y + ch * 0.38, Math.max(cw, ch) * 0.8);
        fundo.addColorStop(0, '#F6F2FF');
        fundo.addColorStop(1, '#D9CFFF');
        g.fillStyle = fundo;
        g.fillRect(x, y, cw, ch);
        try {
          const aj = { ...pad, ...(c.a ?? {}) };
          const b = c.roupa
            ? (() => {
                const l = { ...M.lookDoElenco(c.p, (aj.contexto ?? 'esporte') as never), acab: 'polido' as const, orbita: true, ...c.roupa };
                return montaOrbita({ corpo: comCorpo(comForma(l, aj), aj), cabeca: { tipo: 'look', look: l }, cabecas: 3.45, enfeite: aj.enfeite, satelites: Number(aj.satelites), cor: '#7B5CFF' });
              })()
            : v.monta(c.p, aj);
          b.cena.add(sombra());
          b.anima('parado', 0);
          if (c.acao) b.anima(c.acao, 0);
          b.anima(c.acao ?? 'parado', c.t ?? 0.6);
          if (c.foco) {
            b.root.updateMatrixWorld(true);
            const alvo = b.root.getObjectByName(c.foco)!.getWorldPosition(new THREE.Vector3());
            alvo.y += c.dy ?? 0;
            const fov = 24;
            const dist = (c.h ?? 0.6) / 2 / Math.tan(((fov / 2) * Math.PI) / 180);
            const yaw = c.yaw ?? 0,
              pitch = c.pitch ?? 0.08;
            cam.fov = fov;
            cam.aspect = cw / ch;
            cam.near = 0.02;
            cam.far = 40;
            cam.position.set(alvo.x + Math.sin(yaw) * Math.cos(pitch) * dist, alvo.y + Math.sin(pitch) * dist, alvo.z + Math.cos(yaw) * Math.cos(pitch) * dist);
            cam.lookAt(alvo);
            cam.updateProjectionMatrix();
            cam.updateMatrixWorld();
          } else enquadra(cam, b, { modo: c.modo ?? 'corpo', yaw: c.yaw ?? 0.35, pitch: c.pitch ?? 0.1, zoom: c.zoom ?? 1 }, cw / ch);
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
          g.font = '800 19px Manrope, sans-serif';
          const tw = g.measureText(c.r).width;
          g.fillStyle = 'rgba(255,255,255,0.78)';
          g.beginPath();
          g.roundRect(x + 10, y + ch - 40, tw + 20, 30, 15);
          g.fill();
          g.fillStyle = '#2b2350';
          g.fillText(c.r, x + 20, y + ch - 19);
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
const alt = (n: number, cols: number, ch: number) => Math.ceil(n / cols) * (ch + 8) - 8;

// ---- 1. o elenco
const ELENCO: C[] = [
  { r: 'Caio', p: 'caio', a: { contexto: 'rua' } },
  { r: 'Marina', p: 'marina', a: { contexto: 'rua' } },
  { r: 'Bia', p: 'bia' },
  { r: 'Theo', p: 'theo', a: { contexto: 'trabalho' } },
  { r: 'Lúcia', p: 'lucia' },
  { r: 'Rafa', p: 'rafa' },
  { r: 'Dona Célia', p: 'celia', a: { contexto: 'casa' } },
  { r: 'Seu Antônio', p: 'antonio', a: { contexto: 'casa' } },
  { r: 'Léo', p: 'leo', a: { contexto: 'casa' } },
  { r: 'Vaca', p: 'vaca-malhada', a: { contexto: 'rua' } },
];
// ---- 2. a cabeça em órbita, de todos os lados
const ORBITA: C[] = [
  { r: 'De frente', p: 'bia', yaw: 0.3 },
  { r: 'De perfil', p: 'bia', yaw: 1.57 },
  { r: 'De costas', p: 'bia', yaw: 2.7 },
  { r: 'Acenando', p: 'bia', yaw: 0.3, acao: 'acenar', t: 0.6 },
];
// ---- 3. qualquer cabeça em qualquer corpo
const TROCAS: C[] = [
  { r: 'Caio + vaca', p: 'caio', a: { contexto: 'rua', cabeca: 'vaca-malhada' } },
  { r: 'Marina + gato', p: 'marina', a: { cabeca: 'gato-listrado' } },
  { r: 'Theo + abacate', p: 'theo', a: { contexto: 'trabalho', cabeca: 'abacate' } },
  { r: 'Bia + brócolis', p: 'bia', a: { cabeca: 'brocolis' } },
  { r: 'Vaca + Caio', p: 'vaca-malhada', a: { contexto: 'rua', cabeca: 'caio' } },
];
// ---- 4. as peças de perto: gola sem pescoço, braços e pernas soltos
const PECAS: C[] = [
  { p: 'caio', a: { contexto: 'rua' }, foco: 'topo-corpo', h: 1.55, dy: -0.36, yaw: 0.45 },
  { p: 'marina', a: { contexto: 'trabalho' }, foco: 'topo-corpo', h: 1.55, dy: -0.36, yaw: -0.5 },
  { p: 'theo', foco: 'topo-corpo', h: 1.55, dy: -0.36, yaw: 1.57 },
];
// ---- 5. satélites: um por área, de 0 a 6
const SAT: C[] = ['0', '2', '4', '6'].map((n) => ({ r: n === '0' ? 'nenhum' : n, p: 'bia', a: { satelites: n }, modo: 'rosto' as const, zoom: 0.92, yaw: 0.3, t: 0.9 }));
// ---- 6. o tronco em uma peça, enxuta: frente e perfil
const TRONCO: C[] = [
  { p: 'caio', yaw: 0.45 },
  { p: 'caio', yaw: 1.57 },
  { p: 'bia', a: { contexto: 'trabalho' }, yaw: 0.45 },
  { p: 'bia', a: { contexto: 'trabalho' }, yaw: -1.57 },
  { p: 'theo', a: { contexto: 'trabalho' }, yaw: 0.45 },
  { p: 'theo', a: { contexto: 'trabalho' }, yaw: 1.57 },
  { p: 'marina', a: { contexto: 'rua' }, yaw: 0.45 },
  { p: 'marina', a: { contexto: 'rua' }, yaw: -1.57 },
];
// ---- 7b. o corpo do elenco (26/11, noite): os tipos (magro, cheio, mais peito, mais bumbum) saíram —
// "ficou estranho, e se tentarmos imitar vai ficar pior". Cada pessoa com o corpo dela, inteira e de 3/4,
// de esporte (a roupa que mais mostra o corpo)
const CORPOS: C[] = [
  { r: 'Caio', p: 'caio', yaw: 0.7 },
  { r: 'Marina', p: 'marina', yaw: -0.7 },
  { r: 'Bia', p: 'bia', yaw: 0.7 },
  { r: 'Seu Antônio', p: 'antonio', yaw: -0.7 },
  { r: 'Dona Célia', p: 'celia', yaw: 0.7 },
];
// ---- 8. roupas: os quatro contextos
const CTX: { r: string; id: string }[] = [
  { r: 'Esporte', id: 'esporte' },
  { r: 'Rua', id: 'rua' },
  { r: 'Casa', id: 'casa' },
  { r: 'Trabalho', id: 'trabalho' },
];
const ROUPAS: C[] = [...CTX.map((c) => ({ r: c.r, p: 'marina', a: { contexto: c.id } })), ...CTX.map((c) => ({ p: 'theo', a: { contexto: c.id } }))];
// ---- 9. acessórios
const ACESS: C[] = [
  { r: 'Mochila', p: 'caio', a: { contexto: 'rua' }, yaw: 2.5 },
  { r: 'Pérolas e bolsa', p: 'marina', a: { contexto: 'rua' }, yaw: 0.5 },
  { r: 'Corrente e chaveiro', p: 'theo', a: { contexto: 'trabalho' }, yaw: 0.4 },
  { r: 'Fone no pescoço', p: 'leo', a: { contexto: 'casa' }, yaw: 0.3 },
  { r: 'Chapéu e óculos de sol', p: 'lucia', a: { chapeu: 'chapeu', oculos: 'sol' }, yaw: 0.4 },
  { r: 'Boné e pochete', p: 'rafa', a: { contexto: 'rua', chapeu: 'bone', quadril: 'pochete' }, yaw: 0.6 },
];
// ---- 10. cabelos: os 13 penteados + o grisalho (o curto do Seu Antônio), só a cabeça
const PENTEADOS: [string, string, string][] = [
  ['curto', 'Curto', 'theo'],
  ['ondulado', 'Ondulado', 'caio'],
  ['chanel', 'Chanel', 'marina'],
  ['longo', 'Longo', 'lucia'],
  ['coque', 'Coque', 'bia'],
  ['rabo', 'Rabo', 'marina'],
  ['black', 'Black', 'bia'],
  ['trancas', 'Tranças', 'bia'],
  ['fade', 'Fade', 'caio'],
  ['cacheado', 'Cacheado', 'leo'],
  ['cachinhos', 'Cachinhos', 'celia'],
  ['raspado', 'Raspado', 'rafa'],
  ['calvo', 'Calvo', 'antonio'],
  ['curto', 'Grisalho', 'antonio'],
];
const CABELOS: C[] = PENTEADOS.map(([id, r, p]) => ({ r, p, roupa: { cabelo: id, cabeca: 'nada' } as Partial<M.Look>, modo: 'rosto' as const, zoom: 1.05, yaw: 0.35, a: { satelites: '0' } }));
// ---- 11. ações
const ACOES: C[] = [
  { r: 'Correr', p: 'bia', acao: 'correr', t: 0.25, yaw: 0.8 },
  { r: 'Pular', p: 'caio', acao: 'pular', t: 0.3, yaw: 0.5, a: { contexto: 'rua' } },
  { r: 'Gole', p: 'marina', acao: 'beber', t: 0.6, yaw: 0.5 },
  { r: 'Acenar', p: 'theo', acao: 'acenar', t: 0.6, yaw: 0.3, a: { contexto: 'trabalho' } },
  { r: 'Dançar', p: 'lucia', acao: 'dancar', t: 0.4, yaw: 0.4 },
  { r: 'Comemorar', p: 'leo', acao: 'comemorar', t: 0.5, yaw: 0.3, a: { contexto: 'casa' } },
];

const F: [string, C[], number, number, number][] = [
  ['Elenco', ELENCO, 1500, 5, 400],
  ['Orbita', ORBITA, 1200, 4, 460],
  ['Trocas', TROCAS, 1500, 5, 420],
  ['Pecas', PECAS, 1200, 3, 440],
  ['Satelites', SAT, 1200, 4, 340],
  ['Tronco', TRONCO, 1200, 4, 400],
  ['Corpos', CORPOS, 1500, 5, 480],
  ['Roupas', ROUPAS, 1200, 4, 400],
  ['Acessorios', ACESS, 1200, 3, 440],
  ['Cabelos', CABELOS, 1400, 7, 230],
  ['Acoes', ACOES, 1500, 6, 400],
];
const COMPS = F.map(([id, L, W, cols, ch]) => ({ id, C: Folha(L, W, cols, ch), W, H: alt(L.length, cols, ch) }));
registerRoot(() => (
  <>
    {COMPS.map((c) => (
      <Composition key={c.id} id={c.id} component={c.C} width={c.W} height={c.H} fps={30} durationInFrames={1} />
    ))}
  </>
));
