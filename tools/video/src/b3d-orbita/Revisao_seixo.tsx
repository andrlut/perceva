// Revisão independente do corpo "Seixo" (24/11/2026; não vai pra página): costas, perfil e ações que as
// folhas do construtor não cobrem, de perto (peças, relógio, rabo, ombro unido) e a silhueta pequena.
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot } from 'remotion';
import * as THREE from 'three';
import '../fonts';
import { enquadra, sombra } from '../b3d-demo/enquadra';
import { comCorpo, variante as v } from './demo';
import * as M from './motor';
import { montaOrbita } from './orbita';

type C = {
  r: string;
  p: string;
  a?: Record<string, string>;
  roupa?: Partial<M.Look>;
  acao?: string;
  t?: number;
  yaw?: number;
  pitch?: number;
  foco?: string;
  h?: number;
  dy?: number;
};
const pad = { corpo: 'seixo', membros: 'soltos', cabeca: '_', tamanho: '3.45', enfeite: 'nada', contexto: 'esporte' };
const U = { membros: 'unidos' };
const saia = { cima: 'blusa', corCima: '#FFC83D', baixo: 'saia', corBaixo: '#7B5CFF' } as Partial<M.Look>;
const vestido = { cima: 'vestido', corCima: '#FF6B7A', corCima2: '#F4F5FF', baixo: 'saia', corBaixo: '#FF6B7A' } as Partial<M.Look>;

// ações em vistas que as folhas não cobrem
const ACOES: C[] = [
  { r: 'correr costas', p: 'bia', acao: 'correr', t: 0.25, yaw: 3.0 },
  { r: 'correr frente forte', p: 'rafa', acao: 'correr', t: 0.25, yaw: 0.2, a: { tronco: 'forte', bracoD: 'forte', bracoE: 'forte', pernaD: 'forte', pernaE: 'forte' } },
  { r: 'pular perfil lâmina', p: 'lucia', acao: 'pular', t: 0.45, yaw: 1.57, a: { pernaE: 'protese' } },
  { r: 'pular costas', p: 'caio', acao: 'pular', t: 0.45, yaw: 3.0 },
  { r: 'gole frente forte', p: 'marina', acao: 'beber', t: 1.53, yaw: 0.1, a: { bracoD: 'forte' } },
  { r: 'gole perfil robô', p: 'theo', acao: 'beber', t: 1.53, yaw: -1.57, a: { bracoD: 'robotico' } },
  { r: 'rosca costas robô', p: 'bia', acao: 'rosca', t: 0.95, yaw: 3.0, a: { bracoD: 'robotico' } },
  { r: 'acenar frente t.3', p: 'bia', acao: 'acenar', t: 0.3, yaw: 0.0 },
  { r: 'acenar 3/4 outro', p: 'theo', acao: 'acenar', t: 0.9, yaw: -0.7 },
  { r: 'comemorar saia', p: 'celia', roupa: saia, acao: 'comemorar', t: 0.2, yaw: 0.3 },
  { r: 'pular vestido', p: 'marina', roupa: vestido, acao: 'pular', t: 0.45, yaw: 0.3 },
  { r: 'dançar costas', p: 'leo', acao: 'dancar', t: 0.3, yaw: 3.0, a: { contexto: 'rua' } },
  { r: 'vaca costas', p: 'vaca-malhada', yaw: 3.0, a: { cabeca: 'theo' } },
  { r: 'vaca perfil', p: 'vaca-malhada', yaw: 1.57, a: { cabeca: 'theo' } },
  { r: 'vaca correr', p: 'vaca-caramelo', acao: 'correr', t: 0.25, yaw: 1.57 },
  { r: 'idoso unidos robótica', p: 'antonio', acao: 'comemorar', t: 0.2, yaw: 0.4, a: { ...U, pernaE: 'robotica', contexto: 'rua' } },
];

// de perto: as peças, o relógio, o rabo, o ombro do unido
const PERTO: C[] = [
  { r: 'lâmina solta frente', p: 'lucia', a: { pernaE: 'protese' }, foco: 'ftL', h: 0.45, yaw: 0.0, dy: 0.05 },
  { r: 'lâmina solta perfil', p: 'lucia', a: { pernaE: 'protese' }, foco: 'ftL', h: 0.45, yaw: 1.57, dy: 0.05 },
  { r: 'haste solta 3/4', p: 'marina', a: { pernaD: 'protese', contexto: 'rua' }, foco: 'ftR', h: 0.45, yaw: -0.6, dy: 0.08 },
  { r: 'perna robô solta', p: 'rafa', a: { pernaD: 'robotica' }, foco: 'ftR', h: 0.4, yaw: -0.6, dy: 0.04 },
  { r: 'relógio solto', p: 'bia', foco: 'wrL', h: 0.35, yaw: 0.3 },
  { r: 'mão robô solta', p: 'theo', a: { bracoD: 'robotico' }, foco: 'wrR', h: 0.35, yaw: -0.4 },
  { r: 'mão forte solta', p: 'caio', a: { bracoE: 'forte' }, foco: 'wrL', h: 0.35, yaw: 0.5 },
  { r: 'rabo vaca costas', p: 'vaca-malhada', a: { cabeca: 'theo' }, foco: 'hips', h: 0.9, yaw: 2.6, dy: -0.15 },
  { r: 'ombro unido frente', p: 'theo', a: { ...U }, foco: 'shL', h: 0.45, yaw: 0.3 },
  { r: 'ombro unido cima', p: 'bia', a: { ...U }, foco: 'shL', h: 0.5, yaw: 0.6, pitch: 0.7 },
  { r: 'fundo unido frente', p: 'marina', a: { ...U, contexto: 'trabalho' }, foco: 'hips', h: 0.6, yaw: 0.0 },
  { r: 'saia unidos mãos', p: 'celia', roupa: saia, a: { ...U }, foco: 'hips', h: 0.8, yaw: 0.3, dy: 0.1 },
];

// o copo subindo (a conta acusou a mão dentro da pedra por volta de t = 0,24) e o ombro do forte unido
const GOLE: C[] = [
  { r: 'bia t.16 3/4', p: 'bia', acao: 'beber', t: 0.16, yaw: 0.8 },
  { r: 'bia t.24 3/4', p: 'bia', acao: 'beber', t: 0.24, yaw: 0.8 },
  { r: 'bia t.24 perfil', p: 'bia', acao: 'beber', t: 0.24, yaw: -1.57 },
  { r: 'bia t.32 frente', p: 'bia', acao: 'beber', t: 0.32, yaw: 0.0 },
  { r: 'rafa forte t.24', p: 'rafa', acao: 'beber', t: 0.24, yaw: 0.8, a: { tronco: 'forte', bracoD: 'forte', bracoE: 'forte' } },
  { r: 'rafa forte t.32 perfil', p: 'rafa', acao: 'beber', t: 0.32, yaw: -1.57, a: { tronco: 'forte', bracoD: 'forte', bracoE: 'forte' } },
  { r: 'theo unidos t.24', p: 'theo', acao: 'beber', t: 0.24, yaw: 0.8, a: { ...U } },
  { r: 'theo unidos t.24 perfil', p: 'theo', acao: 'beber', t: 0.24, yaw: -1.57, a: { ...U } },
  { r: 'humano t.24 3/4', p: 'bia', acao: 'beber', t: 0.24, yaw: 0.8, a: { corpo: 'humano' } },
  { r: 'rafa unidos ombro', p: 'rafa', a: { ...U, tronco: 'forte', bracoD: 'forte', bracoE: 'forte' }, foco: 'shL', h: 0.5, yaw: 0.4 },
  { r: 'rafa unidos rosca', p: 'rafa', acao: 'rosca', t: 1.12, a: { ...U, tronco: 'forte', bracoD: 'forte', bracoE: 'forte' }, yaw: 0.6 },
  { r: 'bia correr t.16', p: 'bia', acao: 'correr', t: 0.16, yaw: 1.2 },
];

// a silhueta pequena (célula baixa)
const PEQ: C[] = [
  { r: '', p: 'bia' },
  { r: '', p: 'rafa', a: { tronco: 'forte', bracoD: 'forte', bracoE: 'forte', pernaD: 'forte', pernaE: 'forte' } },
  { r: '', p: 'theo', a: { bracoD: 'robotico', pernaE: 'robotica' } },
  { r: '', p: 'lucia', a: { pernaE: 'protese' } },
  { r: '', p: 'antonio', a: { pernaD: 'protese', contexto: 'rua' } },
  { r: '', p: 'caio', a: { ...U, contexto: 'rua' } },
  { r: '', p: 'marina', a: { contexto: 'trabalho' } },
  { r: '', p: 'vaca-malhada', a: { cabeca: 'theo' } },
  { r: '', p: 'bia', a: { corpo: 'humano' } },
  { r: '', p: 'rafa', a: { corpo: 'humano' } },
  { r: '', p: 'theo', a: { ...U, bracoD: 'robotico', pernaE: 'robotica' } },
  { r: '', p: 'lucia', a: { ...U, pernaE: 'protese' } },
];

function monta(c: C) {
  if (c.roupa) {
    const l = comCorpo({ ...M.lookDoElenco(c.p, 'rua'), acab: 'polido' as const, orbita: true, ...c.roupa }, { ...pad, ...(c.a ?? {}) });
    return montaOrbita({ corpo: l, cabeca: { tipo: 'look', look: { ...l, corpoNovo: undefined } }, cabecas: 3.45, enfeite: 'nada', cor: '#7B5CFF' });
  }
  return v.monta(c.p, { ...pad, ...(c.a ?? {}) });
}

const _p = new THREE.Vector3();
const Folha =
  (LISTA: C[], cols: number, cw: number, ch: number): React.FC =>
  () => {
    const ref = useRef<HTMLCanvasElement>(null);
    const W = 16 * 2 + cols * cw + 8 * (cols - 1);
    const H = 12 + Math.ceil(LISTA.length / cols) * (ch + 10) + 2;
    useLayoutEffect(() => {
      const hd = delayRender('rev-seixo');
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
          const b = monta(c);
          b.cena.add(sombra());
          b.anima('parado', 0);
          if (c.acao) b.anima(c.acao, 0);
          b.anima(c.acao ?? 'parado', c.t ?? 0.6);
          if (c.foco) {
            b.root.updateMatrixWorld(true);
            const o = b.root.getObjectByName(c.foco)!;
            o.getWorldPosition(_p);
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
          g.font = '800 17px Manrope, sans-serif';
          g.fillText(c.r, x + 8, y + ch - 10);
        }
      });
      r.dispose();
      continueRender(hd);
    }, []);
    return (
      <AbsoluteFill>
        <canvas ref={ref} width={W} height={H} />
      </AbsoluteFill>
    );
  };

// ---- conta: a mão (e o objeto, e no unido o braço) entra na pedra? Medido pela seção da própria malha.
type CfgN = { r: string; p: string; a?: Record<string, string>; roupa?: Partial<M.Look> };
const CFG_N: CfgN[] = [
  { r: 'bia soltos', p: 'bia' },
  { r: 'rafa soltos forte', p: 'rafa', a: { tronco: 'forte', bracoD: 'forte', bracoE: 'forte' } },
  { r: 'theo soltos robo', p: 'theo', a: { bracoD: 'robotico' } },
  { r: 'celia soltos saia', p: 'celia', roupa: saia },
  { r: 'theo unidos', p: 'theo', a: { ...U } },
  { r: 'rafa unidos forte', p: 'rafa', a: { ...U, tronco: 'forte', bracoD: 'forte', bracoE: 'forte' } },
  { r: 'lucia unidos robo', p: 'lucia', a: { ...U, bracoD: 'robotico' } },
  { r: 'marina unidos vestido', p: 'marina', roupa: vestido, a: { ...U } },
];
const ACOES_N = ['parado', 'andar', 'correr', 'pular', 'rosca', 'beber', 'acenar', 'comemorar', 'dancar'];

function secoes(seixo: THREE.Mesh) {
  const pos = seixo.geometry.attributes.position;
  const rows = new Map<number, { y: number; rx: number; rz: number }>();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = Math.round(v.y * 1e4);
    const r = rows.get(k) ?? { y: v.y, rx: 0, rz: 0 };
    r.rx = Math.max(r.rx, Math.abs(v.x));
    r.rz = Math.max(r.rz, Math.abs(v.z));
    rows.set(k, r);
  }
  const arr = [...rows.values()].sort((a, b) => a.y - b.y);
  return (y: number) => {
    if (y < arr[0].y || y > arr[arr.length - 1].y) return null;
    let i = 1;
    while (i < arr.length - 1 && arr[i].y < y) i++;
    const a = arr[i - 1],
      b = arr[i];
    const t = (y - a.y) / Math.max(1e-9, b.y - a.y);
    return { rx: a.rx + (b.rx - a.rx) * t, rz: a.rz + (b.rz - a.rz) * t };
  };
}

const visivel = (o: THREE.Object3D) => {
  for (let n: THREE.Object3D | null = o; n; n = n.parent) if (!n.visible) return false;
  return true;
};

/** menor distância assinada (positivo = fora) de um conjunto de malhas até a pedra */
function folga(seixo: THREE.Mesh, sec: ReturnType<typeof secoes>, raiz: THREE.Object3D, pula: (o: THREE.Object3D) => boolean) {
  const inv = seixo.matrixWorld.clone().invert();
  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  let min = Infinity;
  raiz.traverse((o) => {
    const ms = o as THREE.Mesh;
    if (!ms.isMesh || ms.userData.outline || !visivel(ms) || pula(ms)) return;
    m.multiplyMatrices(inv, ms.matrixWorld);
    const pos = ms.geometry.attributes.position;
    const passo = Math.max(1, Math.floor(pos.count / 60));
    for (let i = 0; i < pos.count; i += passo) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      const s = sec(v.y);
      if (!s) continue;
      const q = Math.sqrt((v.x / s.rx) ** 2 + (v.z / s.rz) ** 2);
      const sd = (q - 1) * Math.min(s.rx, s.rz);
      if (sd < min) min = sd;
    }
  });
  return min;
}

const sob = (o: THREE.Object3D, nome: string) => {
  for (let n: THREE.Object3D | null = o; n; n = n.parent) if (n.name === nome) return true;
  return false;
};

const Num: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const hd = delayRender('rev-num');
    const g = ref.current!.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 1400, 1500);
    g.fillStyle = '#111';
    g.font = '13px monospace';
    let y = 18;
    g.fillText('folga mínima ×100 (negativo = DENTRO da pedra) no laço t=0..2,4 · mão L/R · objeto L/R · braço L/R (unido)', 8, y);
    y += 18;
    for (const c of CFG_N) {
      for (const acao of ACOES_N) {
        let b;
        try {
          b = monta({ r: c.r, p: c.p, a: c.a, roupa: c.roupa });
        } catch (e) {
          g.fillText(`${c.r} ${acao}: ERRO ${(e as Error).message}`, 8, y);
          y += 16;
          continue;
        }
        const seixo = b.root.getObjectByName('seixo') as THREE.Mesh;
        const sec = secoes(seixo);
        const res: Record<string, [number, number]> = {};
        const put = (k: string, val: number, t: number) => {
          if (!res[k] || val < res[k][0]) res[k] = [val, t];
        };
        b.anima('parado', 0);
        b.anima(acao, 0);
        for (let t = 0; t <= 2.4; t += 0.08) {
          b.anima(acao, t);
          b.root.updateMatrixWorld(true);
          for (const S of ['L', 'R']) {
            const mao = b.root.getObjectByName('mao' + S)!;
            // a porta-objeto é o 4º filho da mão (aberta, espalmada, punho, porta): sem nome no motor
            if (mao.children[3]) mao.children[3].name = 'porta';
            put('mao' + S, folga(seixo, sec, mao, (o) => sob(o, 'porta')), t);
            put('obj' + S, folga(seixo, sec, mao, (o) => !sob(o, 'porta')), t);
            const sh = b.root.getObjectByName('sh' + S)!;
            put('braco' + S, folga(seixo, sec, sh, (o) => sob(o, 'mao' + S)), t);
          }
        }
        const f = (k: string) => (res[k] && Number.isFinite(res[k][0]) ? `${(res[k][0] * 100).toFixed(1).padStart(6)}@${res[k][1].toFixed(2)}` : '     -     ');
        g.fillStyle = Object.values(res).some(([v]) => v < -0.004) ? '#b4233e' : '#111';
        g.fillText(`${c.r.padEnd(22)} ${acao.padEnd(10)} mão ${f('maoL')} ${f('maoR')} | obj ${f('objL')} ${f('objR')} | braço ${f('bracoL')} ${f('bracoR')}`, 8, y);
        y += 16;
        b.dispose();
      }
      y += 4;
    }
    continueRender(hd);
  }, []);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={1400} height={1500} />
    </AbsoluteFill>
  );
};

const dims = (n: number, cols: number, cw: number, ch: number) => ({ W: 16 * 2 + cols * cw + 8 * (cols - 1), H: 12 + Math.ceil(n / cols) * (ch + 10) + 2 });
const FOLHAS: [string, C[], number, number, number][] = [
  ['RevAcoes', ACOES, 4, 258, 372],
  ['RevPerto', PERTO, 4, 258, 372],
  ['RevPeq', PEQ, 6, 120, 172],
  ['RevGole', GOLE, 4, 258, 372],
];
registerRoot(() => (
  <>
    {FOLHAS.map(([id, l, cols, cw, ch]) => {
      const d = dims(l.length, cols, cw, ch);
      return <Composition key={id} id={id} component={Folha(l, cols, cw, ch)} width={d.W} height={d.H} fps={30} durationInFrames={1} />;
    })}
    <Composition id="RevNum" component={Num} width={1400} height={1500} fps={30} durationInFrames={1} />
  </>
));
