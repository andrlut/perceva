// Revisão independente dos satélites (não vai pra página). Estado do APP: sem desvio (orbita.ts não passa
// os membros) e sem meiaLargura; mais as simulações do que os pedidos 1 e 2 fariam, e números medidos.
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot } from 'remotion';
import * as THREE from 'three';
import '../fonts';
import { enquadra, sombra } from '../b3d-demo/enquadra';
import type { BonecoDemo } from '../b3d-demo/contrato';
import { variante as v } from './demo';
import { membrosDoCorpo, montaSatelites, type Satelites } from './satelites';

const CORES: Record<string, string> = { marina: '#7B5CFF', caio: '#FF8A3D', bia: '#2EC4B6', theo: '#4DD0FF', lucia: '#FF6B7A', rafa: '#FFC83D' };

type C = {
  r: string;
  p: string;
  a?: Record<string, string>;
  acao?: string;
  t?: number;
  yaw?: number;
  modo?: 'corpo' | 'rosto';
  desvio?: boolean;
  largura?: boolean;
  escuro?: boolean;
};
const pad = { cabeca: '_', tamanho: '3.45', enfeite: 'orbita', satelites: '6', contexto: 'esporte' };

type Ult = { t: number; centro: THREE.Vector3; roll: number };
const api = (b: BonecoDemo) => {
  const g = b.cena.getObjectByName('satelites');
  return { g, s: g?.userData.api as Satelites | undefined, u: g?.userData.ultimo as Ult | undefined };
};

/** caixa só do que está visível (a fonte da cabeça esconde o resto do boneco) */
function caixaVisivel(root: THREE.Object3D) {
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.outline || !m.geometry) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    tmp.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld);
    box.union(tmp);
  });
  return box;
}

/** o pedido 2 simulado: mede a cabeça COM cabelo e refaz os satélites com meiaLargura */
function comLargura(b: BonecoDemo, p: string) {
  const { g, s, u } = api(b);
  if (!g || !s || !u) return;
  const plano = g.getObjectByName('orbita-plano')!;
  const r = (u.centro.y - plano.position.y) / 0.55;
  const n = g.children.filter((c) => c.name.startsWith('sat-')).length;
  let melhor: THREE.Box3 | null = null;
  for (const c of b.cena.children) {
    if (c === b.root || c === g || c.name === 'sombra-demo' || (c as THREE.Light).isLight) continue;
    const bx = caixaVisivel(c);
    if (!bx.isEmpty() && bx.containsPoint(u.centro)) melhor = bx;
  }
  if (!melhor) return;
  const meia = Math.max(melhor.max.x - u.centro.x, u.centro.x - melhor.min.x);
  s.dispose();
  const nova = montaSatelites({ n, cor: CORES[p] ?? '#7B5CFF', raioCabeca: r, meiaLargura: meia });
  b.cena.add(nova.grupo);
  nova.anima(u.t, u.centro, u.roll);
}

const L: C[] = [
  // a volta no tempo, de rosto, 6 (estado do app): quantas vezes um satélite pousa na gola
  ...[0, 0.35, 0.7, 1.05, 1.4, 1.75, 2.1, 2.45].map((t) => ({ r: `6 · t ${t}`, p: 'marina', t, modo: 'rosto' as const, a: { contexto: 'rua' } })),
  // costas e perfil
  { r: 'costas t 0,6', p: 'caio', t: 0.6, yaw: 3.14 },
  { r: 'costas rosto t 2', p: 'caio', t: 2.0, yaw: 3.14, modo: 'rosto' },
  { r: 'perfil rosto t 0,6', p: 'marina', t: 0.6, yaw: 1.57, modo: 'rosto', a: { contexto: 'rua' } },
  { r: 'perfil rosto t 2', p: 'marina', t: 2.0, yaw: 1.57, modo: 'rosto', a: { contexto: 'rua' } },
  // ações SEM desvio (o que o app roda hoje)
  { r: 'correr perfil', p: 'theo', acao: 'correr', t: 0.25, yaw: 1.57 },
  { r: 'correr perfil −', p: 'theo', acao: 'correr', t: 0.55, yaw: -1.57 },
  { r: 'gole sem desvio', p: 'bia', acao: 'beber', t: 1.53, yaw: 0.35 },
  { r: 'gole corpo vaca', p: 'vaca-malhada', acao: 'beber', t: 1.53, yaw: 0.6, a: { cabeca: 'caio' } },
  { r: 'pular sem', p: 'caio', acao: 'pular', t: 0.45 },
  { r: 'comemorar sem', p: 'theo', acao: 'comemorar', t: 0.5 },
  { r: 'rosca sem', p: 'caio', acao: 'rosca', t: 0.95 },
  { r: 'rosca com desvio', p: 'caio', acao: 'rosca', t: 0.95, desvio: true },
  // pedido 2 simulado (meiaLargura medida com o cabelo)
  { r: 'Lúcia sem largura', p: 'lucia', t: 0.6, a: { tamanho: '4.0', contexto: 'casa' } },
  { r: 'Lúcia + largura', p: 'lucia', t: 0.6, largura: true, a: { tamanho: '4.0', contexto: 'casa' } },
  { r: 'Bia + largura', p: 'bia', t: 0.6, largura: true },
  { r: 'Lúcia rosto + larg', p: 'lucia', t: 2.0, modo: 'rosto', largura: true, a: { tamanho: '4.0', contexto: 'casa' } },
  // fundo escuro
  { r: 'Bia 0 escuro', p: 'bia', t: 1.0, modo: 'rosto', escuro: true, a: { satelites: '0' } },
  { r: 'Rafa 0 escuro', p: 'rafa', t: 1.0, modo: 'rosto', escuro: true, a: { satelites: '0', contexto: 'trabalho' } },
  { r: 'Marina 3 escuro', p: 'marina', t: 1.0, modo: 'rosto', escuro: true, a: { satelites: '3' } },
  { r: 'peças soltos pular', p: 'caio', acao: 'pular', t: 0.45, a: { corpo: 'pecas', membros: 'soltos', bracoE: 'robotico' } },
];

const cw = 258,
  ch = 372;
const alturaFolha = (k: number) => 12 + Math.ceil(k / 4) * (ch + 10);

const Folha: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  const H = alturaFolha(L.length);
  useLayoutEffect(() => {
    const h = delayRender('rev');
    const g = ref.current!.getContext('2d')!;
    g.fillStyle = '#17143a';
    g.fillRect(0, 0, 1080, H);
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1);
    r.setClearColor(0, 0);
    const cam = new THREE.PerspectiveCamera();
    L.forEach((c, i) => {
      const x = 16 + (i % 4) * (cw + 8),
        y = 12 + Math.floor(i / 4) * (ch + 10);
      g.fillStyle = c.escuro ? '#0A0E26' : '#efeaff';
      g.fillRect(x, y, cw, ch);
      try {
        const b = v.monta(c.p, { ...pad, ...(c.a ?? {}) });
        b.cena.add(sombra());
        b.anima('parado', 0);
        if (c.acao) b.anima(c.acao, 0);
        b.anima(c.acao ?? 'parado', c.t ?? 0.6);
        if (c.desvio) {
          const { s, u } = api(b);
          if (s && u) s.anima(u.t, u.centro, u.roll, membrosDoCorpo(b.root));
        }
        if (c.largura) comLargura(b, c.p);
        enquadra(cam, b, { modo: c.modo ?? 'corpo', yaw: c.yaw ?? 0.35, pitch: 0.1, zoom: 1 }, cw / ch);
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
      g.fillStyle = c.escuro ? '#EEEAFB' : '#2b2350';
      g.font = '800 16px Manrope, sans-serif';
      g.fillText(c.r, x + 8, y + 20);
    });
    r.dispose();
    continueRender(h);
  }, [H]);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={1080} height={H} />
    </AbsoluteFill>
  );
};

// ---- números: tempo com satélite na gola e saltos do desvio
const Numeros: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const h = delayRender('num');
    const g = ref.current!.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 1080, 1000);
    g.fillStyle = '#111';
    g.font = '600 18px monospace';
    let yy = 30;
    const linha = (s: string) => {
      g.fillText(s, 16, yy);
      yy += 26;
    };
    const pos = (b: BonecoDemo) => {
      const { g: gr } = api(b);
      return gr!.children.filter((c) => c.name.startsWith('sat-')).map((c) => ({ n: c.name, p: c.position.clone(), k: c.scale.x }));
    };
    try {
      // fração do tempo com algum satélite na frente, sob o queixo, dentro da largura do pescoço/gola
      for (const n of [1, 3, 6]) {
        const b = v.monta('marina', { ...pad, satelites: String(n), contexto: 'rua' });
        b.anima('parado', 0);
        let dentro = 0,
          tot = 0;
        for (let f = 0; f < 240; f++) {
          const t = f / 30;
          b.anima('parado', t);
          const { u, g: gr } = api(b);
          const plano = gr!.getObjectByName('orbita-plano')!;
          const r = (u!.centro.y - plano.position.y) / 0.55;
          const hit = pos(b).some(({ p }) => p.z - u!.centro.z > 0.6 * r && Math.abs(p.x - u!.centro.x) < 0.9 * r && p.y < u!.centro.y - 0.9 * r);
          if (hit) dentro++;
          tot++;
        }
        linha(`gola: n=${n}  ${((100 * dentro) / tot).toFixed(0)}% do tempo com satélite sobre pescoço/gola`);
        b.dispose();
      }
      // perfil: satélite do lado da câmera (+X) sobre a cabeça (rosto/orelha/mandíbula)
      for (const n of [3, 6]) {
        const b = v.monta('marina', { ...pad, satelites: String(n), contexto: 'rua' });
        b.anima('parado', 0);
        let dentro = 0;
        for (let f = 0; f < 240; f++) {
          b.anima('parado', f / 30);
          const { u, g: gr } = api(b);
          const plano = gr!.getObjectByName('orbita-plano')!;
          const r = (u!.centro.y - plano.position.y) / 0.55;
          if (pos(b).some(({ p }) => p.x > u!.centro.x && Math.abs(p.z - u!.centro.z) < 0.85 * r && Math.abs(p.y - u!.centro.y) < 1.0 * r)) dentro++;
        }
        linha(`perfil (+X): n=${n}  ${((100 * dentro) / 240).toFixed(0)}% do tempo com satélite sobre a cabeça`);
        b.dispose();
      }
      yy += 10;
      // desvio: saltos quadro a quadro (60 fps) com e sem os membros
      for (const [p, acao, aj] of [
        ['caio', 'pular', {}],
        ['theo', 'comemorar', {}],
        ['bia', 'beber', {}],
        ['lucia', 'acenar', {}],
        ['marina', 'dancar', {}],
        ['caio', 'rosca', {}],
        ['bia', 'pular', { cabeca: 'abacate' }],
        ['caio', 'pular', { corpo: 'pecas', membros: 'soltos', bracoE: 'robotico' }],
      ] as const) {
        const b = v.monta(p, { ...pad, ...aj });
        b.anima('parado', 0);
        b.anima(acao, 0);
        let maxSem = 0,
          maxCom = 0,
          minK = 1,
          ant: ReturnType<typeof pos> | null = null,
          antC: ReturnType<typeof pos> | null = null;
        let r = 0.2;
        for (let f = 0; f < 180; f++) {
          const t = f / 60;
          b.anima(acao, t);
          const { s, u, g: gr } = api(b);
          r = (u!.centro.y - gr!.getObjectByName('orbita-plano')!.position.y) / 0.55;
          const sem = pos(b);
          s!.anima(u!.t, u!.centro, u!.roll, membrosDoCorpo(b.root));
          const com = pos(b);
          if (ant && antC)
            for (let i = 0; i < sem.length; i++) {
              maxSem = Math.max(maxSem, sem[i].p.distanceTo(ant[i].p));
              maxCom = Math.max(maxCom, com[i].p.distanceTo(antC[i].p));
            }
          for (const c of com) minK = Math.min(minK, c.k);
          ant = sem;
          antC = com;
        }
        linha(`${p}/${acao}${Object.keys(aj).length ? '/' + Object.values(aj).join(',') : ''}: passo máx sem=${(maxSem / r).toFixed(3)}r com=${(maxCom / r).toFixed(3)}r  (×${(maxCom / Math.max(maxSem, 1e-6)).toFixed(1)})  menor escala=${minK.toFixed(3)}`);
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
      <canvas ref={ref} width={1080} height={1000} />
    </AbsoluteFill>
  );
};

registerRoot(() => (
  <>
    <Composition id="RevSat" component={Folha} width={1080} height={alturaFolha(L.length)} fps={30} durationInFrames={1} />
    <Composition id="RevSatNum" component={Numeros} width={1080} height={1000} fps={30} durationInFrames={1} />
  </>
));
