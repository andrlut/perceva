// Revisão independente do corpo "Peças" (24/11/2026; não vai pra página): de perto (gola, juntas,
// peças trocáveis), costas, perfil e as ações onde o corpo quebra.
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot } from 'remotion';
import * as THREE from 'three';
import '../fonts';
import { enquadra, sombra } from '../b3d-demo/enquadra';
import { variante as v } from './demo';

type C = { r: string; p: string; a?: Record<string, string>; acao?: string; t?: number; yaw?: number; pitch?: number; foco?: string; h?: number; dy?: number };
const pad = { corpo: 'pecas', membros: 'soltos', cabeca: '_', tamanho: '3.45', enfeite: 'nada', contexto: 'esporte' };

// de perto: a gola e a base do pescoço
const GOLA: C[] = [
  { r: 'regata frente', p: 'bia', foco: 'topo-corpo', h: 0.62, yaw: 0.0 },
  { r: 'regata 3/4', p: 'theo', foco: 'topo-corpo', h: 0.62, yaw: 0.8 },
  { r: 'camiseta frente', p: 'caio', foco: 'topo-corpo', h: 0.62, yaw: 0.2 },
  { r: 'camiseta perfil', p: 'caio', foco: 'topo-corpo', h: 0.62, yaw: 1.57 },
  { r: 'moletom costas', p: 'caio', a: { contexto: 'rua' }, foco: 'topo-corpo', h: 0.62, yaw: 3.0 },
  { r: 'camisa 3/4', p: 'theo', a: { contexto: 'trabalho' }, foco: 'topo-corpo', h: 0.62, yaw: 0.6 },
  { r: 'blazer frente', p: 'marina', a: { contexto: 'trabalho' }, foco: 'topo-corpo', h: 0.62, yaw: 0.1 },
  { r: 'vaca camisa', p: 'vaca-malhada', a: { contexto: 'trabalho', cabeca: 'theo' }, foco: 'topo-corpo', h: 0.62, yaw: 0.3 },
  { r: 'forte camiseta', p: 'rafa', a: { tronco: 'forte' }, foco: 'topo-corpo', h: 0.7, yaw: 0.4 },
];

// de perto: as peças trocáveis
const PECAS: C[] = [
  { r: 'braço robô 3/4', p: 'theo', a: { bracoD: 'robotico' }, foco: 'elR', h: 0.75, yaw: -0.7 },
  { r: 'braço robô costas', p: 'theo', a: { bracoD: 'robotico' }, foco: 'elR', h: 0.75, yaw: 3.0 },
  { r: 'braço forte 3/4', p: 'rafa', a: { bracoD: 'forte', bracoE: 'forte', tronco: 'forte' }, foco: 'elL', h: 0.8, yaw: 0.7 },
  { r: 'braço forte perfil', p: 'rafa', a: { bracoD: 'forte', bracoE: 'forte', tronco: 'forte' }, foco: 'elL', h: 0.8, yaw: 1.57 },
  { r: 'lâmina perfil', p: 'lucia', a: { pernaE: 'protese' }, foco: 'knL', h: 0.75, yaw: 1.57 },
  { r: 'lâmina frente', p: 'lucia', a: { pernaE: 'protese' }, foco: 'knL', h: 0.75, yaw: 0.0 },
  { r: 'haste 3/4', p: 'antonio', a: { pernaD: 'protese', contexto: 'rua' }, foco: 'knR', h: 0.75, yaw: -0.6 },
  { r: 'perna robô 3/4', p: 'leo', a: { pernaE: 'robotica' }, foco: 'knL', h: 0.75, yaw: 0.7 },
  { r: 'perna forte 3/4', p: 'marina', a: { pernaD: 'forte', pernaE: 'forte' }, foco: 'knL', h: 0.85, yaw: 0.6 },
  { r: 'unidos cotovelo', p: 'theo', a: { membros: 'unidos' }, foco: 'elL', h: 0.6, yaw: 0.8 },
  { r: 'unidos joelho', p: 'caio', a: { membros: 'unidos', contexto: 'rua' }, foco: 'knL', h: 0.6, yaw: 0.5 },
  { r: 'pés frente', p: 'bia', foco: 'ftL', h: 0.4, yaw: 0.3, dy: 0.05 },
];

// ações em vistas que as folhas não cobrem: costas, perfil, frente
const ACOES: C[] = [
  { r: 'correr costas', p: 'bia', acao: 'correr', t: 0.25, yaw: 3.0 },
  { r: 'correr frente forte', p: 'rafa', acao: 'correr', t: 0.25, yaw: 0.2, a: { tronco: 'forte', bracoD: 'forte', bracoE: 'forte', pernaD: 'forte', pernaE: 'forte' } },
  { r: 'gole perfil robô', p: 'theo', acao: 'beber', t: 1.53, yaw: -1.57, a: { bracoD: 'robotico' } },
  { r: 'gole frente forte', p: 'rafa', acao: 'beber', t: 1.53, yaw: 0.2, a: { bracoD: 'forte', bracoE: 'forte', tronco: 'forte' } },
  { r: 'pular perfil lâmina', p: 'lucia', acao: 'pular', t: 0.45, yaw: 1.57, a: { pernaE: 'protese' } },
  { r: 'pular costas', p: 'caio', acao: 'pular', t: 0.45, yaw: 3.0 },
  { r: 'rosca frente forte', p: 'rafa', acao: 'rosca', t: 0.95, yaw: 0.0, a: { bracoD: 'forte', bracoE: 'forte', tronco: 'forte' } },
  { r: 'rosca costas robô', p: 'bia', acao: 'rosca', t: 0.95, yaw: 3.0, a: { bracoD: 'robotico' } },
  { r: 'agachar frente forte', p: 'caio', acao: 'pular', t: 0.25, yaw: 0.0, a: { pernaD: 'forte', pernaE: 'forte', tronco: 'forte' } },
  { r: 'agachar perfil', p: 'caio', acao: 'pular', t: 0.25, yaw: 1.57, a: { pernaD: 'forte', pernaE: 'forte', tronco: 'forte' } },
  { r: 'dançar soltos forte', p: 'rafa', acao: 'dancar', t: 0.75, yaw: 0.3, a: { bracoD: 'forte', bracoE: 'forte', tronco: 'forte' } },
  { r: 'andar perfil haste', p: 'antonio', acao: 'andar', t: 0.3, yaw: -1.57, a: { pernaD: 'protese', contexto: 'rua' } },
  { r: 'acenar perfil robô', p: 'marina', acao: 'acenar', t: 0.6, yaw: 1.4, a: { bracoE: 'robotico' } },
  { r: 'comemorar costas', p: 'marina', acao: 'comemorar', t: 0.2, yaw: 3.0, a: { bracoE: 'robotico' } },
  { r: 'gole saia', p: 'bia', acao: 'beber', t: 1.53, yaw: 0.6, a: { contexto: 'trabalho' } },
  { r: 'correr perfil vaca', p: 'vaca-caramelo', acao: 'correr', t: 0.25, yaw: 1.57 },
];

// de perto, nas poses de risco: cintura dobrando, cotovelo fechado, punho no copo, ombro 'unidos'
const RISCO: C[] = [
  { r: 'cintura agachar', p: 'theo', acao: 'pular', t: 0.25, foco: 'spine', h: 0.75, yaw: 1.57 },
  { r: 'cintura agachar forte', p: 'caio', acao: 'pular', t: 0.25, foco: 'spine', h: 0.8, yaw: 1.57, a: { tronco: 'forte', pernaD: 'forte', pernaE: 'forte' } },
  { r: 'cintura dançar', p: 'rafa', acao: 'dancar', t: 0.75, foco: 'spine', h: 0.75, yaw: 0.9 },
  { r: 'cintura correr perfil', p: 'bia', acao: 'correr', t: 0.25, foco: 'spine', h: 0.8, yaw: 1.57 },
  { r: 'rosca forte lado', p: 'rafa', acao: 'rosca', t: 0.95, foco: 'elR', h: 0.6, yaw: -1.4, a: { bracoD: 'forte', bracoE: 'forte', tronco: 'forte' } },
  { r: 'rosca forte 3/4', p: 'rafa', acao: 'rosca', t: 0.95, foco: 'elR', h: 0.6, yaw: -0.6, a: { bracoD: 'forte', bracoE: 'forte', tronco: 'forte' } },
  { r: 'rosca padrão lado', p: 'theo', acao: 'rosca', t: 0.95, foco: 'elR', h: 0.6, yaw: -1.4 },
  { r: 'rosca robô lado', p: 'bia', acao: 'rosca', t: 0.95, foco: 'elR', h: 0.6, yaw: -1.4, a: { bracoD: 'robotico' } },
  { r: 'copo subindo', p: 'theo', acao: 'beber', t: 1.0, foco: 'wrR', h: 0.5, yaw: -0.5 },
  { r: 'garrafa parada', p: 'lucia', foco: 'wrR', h: 0.45, yaw: -0.4 },
  { r: 'ombro unidos comemorar', p: 'marina', acao: 'comemorar', t: 0.2, foco: 'shL', h: 0.55, yaw: 0.4, a: { membros: 'unidos' } },
  { r: 'haste + calça corrida', p: 'antonio', acao: 'correr', t: 0.25, foco: 'knR', h: 0.7, yaw: -1.2, a: { pernaD: 'protese', contexto: 'trabalho' } },
];

// pequeno: silhueta numa célula baixa
const PEQ: C[] = [
  { r: '', p: 'bia' },
  { r: '', p: 'rafa', a: { tronco: 'forte', bracoD: 'forte', bracoE: 'forte', pernaD: 'forte', pernaE: 'forte' } },
  { r: '', p: 'theo', a: { bracoD: 'robotico', pernaE: 'robotica' } },
  { r: '', p: 'lucia', a: { pernaE: 'protese' } },
  { r: '', p: 'antonio', a: { pernaD: 'protese', contexto: 'rua' } },
  { r: '', p: 'caio', a: { membros: 'unidos', contexto: 'rua' } },
  { r: '', p: 'marina', a: { contexto: 'trabalho' } },
  { r: '', p: 'vaca-malhada', a: { cabeca: 'theo' } },
];

const _p = new THREE.Vector3();
const Folha =
  (LISTA: C[], cols: number, cw: number, ch: number): React.FC =>
  () => {
    const ref = useRef<HTMLCanvasElement>(null);
    const W = 16 * 2 + cols * cw + 8 * (cols - 1);
    const H = 12 + Math.ceil(LISTA.length / cols) * (ch + 10) + 2;
    useLayoutEffect(() => {
      const hd = delayRender('rev');
      const g = ref.current!.getContext('2d')!;
      g.fillStyle = '#17143a';
      g.fillRect(0, 0, W, H);
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.setPixelRatio(1);
      r.setClearColor(0, 0);
      const cam = new THREE.PerspectiveCamera();
      LISTA.forEach((c, i) => {
        const x = 16 + (i % cols) * (cw + 8),
          y = 12 + Math.floor(i / cols) * (ch + 10);
        g.fillStyle = '#efeaff';
        g.fillRect(x, y, cw, ch);
        try {
          const b = v.monta(c.p, { ...pad, ...(c.a ?? {}) });
          b.cena.add(sombra());
          b.anima('parado', 0);
          if (c.acao) b.anima(c.acao, 0);
          b.anima(c.acao ?? 'parado', c.t ?? 0.6);
          if (c.foco) {
            b.root.updateMatrixWorld(true);
            const o = b.root.getObjectByName(c.foco)!;
            o.getWorldPosition(_p);
            if (c.foco === 'topo-corpo') _p.y += 0.02;
            _p.y += c.dy ?? 0;
            const h = c.h ?? 0.6;
            const fov = 24;
            const dist = h / 2 / Math.tan(((fov / 2) * Math.PI) / 180);
            const yaw = c.yaw ?? 0;
            const pitch = c.pitch ?? 0.08;
            cam.fov = fov;
            cam.aspect = cw / ch;
            cam.near = 0.02;
            cam.far = 40;
            cam.position.set(_p.x + Math.sin(yaw) * Math.cos(pitch) * dist, _p.y + Math.sin(pitch) * dist, _p.z + Math.cos(yaw) * Math.cos(pitch) * dist);
            cam.lookAt(_p);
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
          g.font = '800 16px Manrope, sans-serif';
          g.fillText(c.r, x + 8, y + ch - 10);
        }
      });
      r.dispose();
      continueRender(hd);
    }, [H, W]);
    return (
      <AbsoluteFill>
        <canvas ref={ref} width={W} height={H} />
      </AbsoluteFill>
    );
  };

const dim = (n: number, cols: number, cw: number, ch: number) => ({ width: 16 * 2 + cols * cw + 8 * (cols - 1), height: 12 + Math.ceil(n / cols) * (ch + 10) + 2 });
const RGola = Folha(GOLA, 3, 340, 340);
const RPecas = Folha(PECAS, 4, 258, 330);
const RAcoes = Folha(ACOES, 4, 258, 372);
const RPeq = Folha(PEQ, 8, 64, 92);
const RRisco = Folha(RISCO, 4, 258, 300);
registerRoot(() => (
  <>
    <Composition id="RevGola" component={RGola} {...dim(GOLA.length, 3, 340, 340)} fps={30} durationInFrames={1} />
    <Composition id="RevPecas" component={RPecas} {...dim(PECAS.length, 4, 258, 330)} fps={30} durationInFrames={1} />
    <Composition id="RevAcoes" component={RAcoes} {...dim(ACOES.length, 4, 258, 372)} fps={30} durationInFrames={1} />
    <Composition id="RevPeq" component={RPeq} {...dim(PEQ.length, 8, 64, 92)} fps={30} durationInFrames={1} />
    <Composition id="RevRisco" component={RRisco} {...dim(RISCO.length, 4, 258, 300)} fps={30} durationInFrames={1} />
  </>
));
