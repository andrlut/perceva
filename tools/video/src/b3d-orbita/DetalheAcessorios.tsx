// Folhas dos ACESSÓRIOS do corpo "Peças" (25/11/2026; não vão pra página): pulso, colar, costas e
// cintura em pessoas, roupas e corpos diferentes (tronco forte, dividido, saia, bicho), de frente, 3/4 e
// costas, de perto e no avatar de 72 px; e as combinações carregadas nas ações. Cada célula mostra no
// canto o custo dos acessórios dela (triângulos e texturas).
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot } from 'remotion';
import * as THREE from 'three';
import '../fonts';
import { enquadra, sombra } from '../b3d-demo/enquadra';
import { variante as antes } from '../b3d-orbita-v6base/demo';
import { comAcessorios, comCorpo, variante as v } from './demo';
import * as M from './motor';
import { montaOrbita } from './orbita';

/**
 * foco = nome de um objeto do boneco; 'box:<nome>' mira no CENTRO da caixa dele (os grupos de acessório
 * moram na origem da peça). av = a célula do avatar de 72 px (rosto), ampliada sem suavizar.
 */
type C = { r: string; ant?: boolean; p: string; roupa?: Partial<M.Look>; a?: Record<string, string>; acao?: string; t?: number; yaw?: number; pitch?: number; modo?: 'corpo' | 'rosto'; foco?: string; h?: number; dy?: number; av?: boolean };
const pad = { corpo: 'pecas', membros: 'soltos', cabeca: '_', tamanho: '3.45', enfeite: 'nada', contexto: 'esporte', torso: 'inteiro' };
const DIV = { torso: 'dividido' };
const VESTIDO: Partial<M.Look> = { cima: 'vestido', corCima: '#FF6B7A', corCima2: '#F4F5FF', baixo: 'saia', corBaixo: '#FF6B7A' };
const perto = (nome: string, h: number, yaw: number, dy = 0) => ({ foco: 'box:' + nome, h, yaw, dy });

// ---------------------------------------------------------------- cada acessório
const PULSO: C[] = [
  { r: 'relógio', p: 'theo', a: { pulso: 'relogio' }, ...perto('acc-pulso', 0.2, 1.25) },
  { r: 'relógio · corpo', p: 'theo', a: { pulso: 'relogio' }, yaw: 0.9 },
  { r: 'smartwatch', p: 'bia', a: { pulso: 'smartwatch' }, ...perto('acc-pulso', 0.2, 1.3) },
  { r: 'smartwatch · tela', p: 'bia', a: { pulso: 'smartwatch' }, ...perto('acc-pulso', 0.085, 1.45), pitch: 0.05 },
  { r: 'smartwatch · manga longa', p: 'celia', a: { pulso: 'smartwatch' }, ...perto('acc-pulso', 0.22, 1.1) },
  { r: 'smartwatch · pele escura', p: 'caio', a: { pulso: 'smartwatch' }, ...perto('acc-pulso', 0.2, 1.3) },
  { r: 'pulseira', p: 'marina', a: { pulso: 'pulseira', contexto: 'rua' }, ...perto('acc-pulso', 0.2, 1.05) },
  { r: 'pulseira · braço forte', p: 'rafa', a: { pulso: 'pulseira', bracoE: 'forte', bracoD: 'forte' }, ...perto('acc-pulso', 0.24, 1.2) },
  { r: 'relógio · esq. robótico → dir.', p: 'theo', a: { pulso: 'relogio', bracoE: 'robotico' }, ...perto('acc-pulso', 0.24, -1.2) },
  { r: 'relógio · manga longa', p: 'celia', a: { pulso: 'relogio' }, ...perto('acc-pulso', 0.22, 1.1) },
];
const COLAR: C[] = [
  { r: 'corrente · regata', p: 'bia', a: { pescoco: 'corrente' }, foco: 'topo-corpo', h: 0.5, yaw: 0.25, dy: -0.06 },
  { r: 'corrente · camisa', p: 'theo', a: { pescoco: 'corrente', contexto: 'trabalho' }, foco: 'topo-corpo', h: 0.5, yaw: 0.3, dy: -0.06 },
  { r: 'corrente · moletom', p: 'leo', a: { pescoco: 'corrente', contexto: 'casa', chapeu: 'nada' }, foco: 'topo-corpo', h: 0.5, yaw: -0.35, dy: -0.06 },
  { r: 'corrente · corpo', p: 'bia', a: { pescoco: 'corrente' }, yaw: 0.3 },
  { r: 'pérolas · blusa', p: 'marina', a: { pescoco: 'perolas', contexto: 'rua' }, foco: 'topo-corpo', h: 0.5, yaw: 0.2, dy: -0.06 },
  { r: 'pérolas · corpo', p: 'lucia', a: { pescoco: 'perolas', contexto: 'rua' }, yaw: 0.3 },
  { r: 'medalha · camiseta', p: 'caio', a: { pescoco: 'medalha' }, foco: 'topo-corpo', h: 0.55, yaw: 0.2, dy: -0.07 },
  { r: 'medalha · 3/4', p: 'antonio', a: { pescoco: 'medalha', contexto: 'rua' }, foco: 'topo-corpo', h: 0.55, yaw: 0.75, dy: -0.07 },
  { r: 'fone · frente', p: 'leo', a: { pescoco: 'fone', contexto: 'casa', chapeu: 'nada' }, foco: 'topo-corpo', h: 0.5, yaw: 0.05, dy: -0.02 },
  { r: 'fone · 3/4', p: 'leo', a: { pescoco: 'fone', contexto: 'casa', chapeu: 'nada' }, foco: 'topo-corpo', h: 0.5, yaw: 0.75, dy: -0.02 },
  { r: 'fone · costas', p: 'leo', a: { pescoco: 'fone', contexto: 'casa', chapeu: 'nada' }, foco: 'topo-corpo', h: 0.5, yaw: 2.6, dy: -0.02 },
  { r: 'fone · camiseta corpo', p: 'caio', a: { pescoco: 'fone', chapeu: 'nada' }, yaw: 0.3 },
];
const COSTAS: C[] = [
  { r: 'mochila · frente', p: 'caio', a: { costas: 'mochila', contexto: 'rua' }, yaw: 0.3 },
  { r: '3/4', p: 'caio', a: { costas: 'mochila', contexto: 'rua' }, yaw: 0.95 },
  { r: 'perfil', p: 'caio', a: { costas: 'mochila', contexto: 'rua' }, yaw: 1.57 },
  { r: 'costas', p: 'caio', a: { costas: 'mochila', contexto: 'rua' }, yaw: 2.75 },
  { r: 'mochila · perto', p: 'caio', a: { costas: 'mochila', contexto: 'rua' }, ...perto('foco-mochila', 0.62, 2.7) },
  { r: 'mochila · forte', p: 'rafa', a: { costas: 'mochila', tronco: 'forte', bracoD: 'forte', bracoE: 'forte' }, yaw: 2.5 },
  { r: 'mochila · dividido', p: 'theo', a: { costas: 'mochila', ...DIV }, yaw: 2.55 },
  { r: 'mochila · vaca', p: 'vaca-malhada', a: { costas: 'mochila', cabeca: 'theo' }, yaw: 2.6 },
  { r: 'bolsa · frente', p: 'marina', a: { costas: 'bolsa', contexto: 'rua' }, yaw: 0.2 },
  { r: '3/4', p: 'marina', a: { costas: 'bolsa', contexto: 'rua' }, yaw: 0.85 },
  { r: 'costas', p: 'marina', a: { costas: 'bolsa', contexto: 'rua' }, yaw: 2.8 },
  { r: 'bolsa · perto', p: 'marina', a: { costas: 'bolsa', contexto: 'rua' }, ...perto('foco-bolsa', 0.3, 0.95) },
  { r: 'bolsa · saia', p: 'bia', a: { costas: 'bolsa', contexto: 'trabalho' }, yaw: 0.6 },
  { r: 'bolsa · dividido', p: 'theo', a: { costas: 'bolsa', ...DIV }, yaw: 0.6 },
  { r: 'bolsa · unidos', p: 'leo', a: { costas: 'bolsa', membros: 'unidos', contexto: 'rua', chapeu: 'nada' }, yaw: 0.6 },
  { r: 'bolsa · alça perto', p: 'marina', a: { costas: 'bolsa', contexto: 'rua', pescoco: 'corrente' }, foco: 'topo-corpo', h: 0.6, yaw: -0.4, dy: -0.12 },
];
const CINTURA: C[] = [
  { r: 'cinto', p: 'theo', a: { quadril: 'cinto', contexto: 'trabalho' }, ...perto('acc-cintura', 0.46, 0.25) },
  { r: 'cinto · corpo', p: 'theo', a: { quadril: 'cinto', contexto: 'trabalho' }, yaw: 0.4 },
  { r: 'cinto · dividido', p: 'theo', a: { quadril: 'cinto', contexto: 'trabalho', ...DIV }, ...perto('acc-cintura', 0.4, 0.35) },
  { r: 'cinto · saia', p: 'bia', a: { quadril: 'cinto', contexto: 'trabalho' }, ...perto('acc-cintura', 0.42, 0.3) },
  { r: 'cinto · vestido', p: 'marina', roupa: VESTIDO, a: { quadril: 'cinto' }, ...perto('acc-cintura', 0.42, 0.3) },
  { r: 'cinto · jeans 3/4', p: 'caio', a: { quadril: 'cinto', contexto: 'rua' }, ...perto('acc-cintura', 0.4, -0.7) },
  { r: 'pochete', p: 'leo', a: { quadril: 'pochete', chapeu: 'nada' }, ...perto('foco-pochete', 0.3, -0.25) },
  { r: 'pochete · 3/4', p: 'leo', a: { quadril: 'pochete', chapeu: 'nada' }, yaw: -0.7 },
  { r: 'pochete · dividido', p: 'caio', a: { quadril: 'pochete', contexto: 'rua', ...DIV }, ...perto('acc-cintura', 0.42, -0.2) },
  { r: 'pochete · forte', p: 'rafa', a: { quadril: 'pochete', tronco: 'forte' }, ...perto('acc-cintura', 0.42, -0.3) },
  { r: 'blusa amarrada · frente', p: 'lucia', a: { quadril: 'blusa' }, yaw: 0.3 },
  { r: 'costas', p: 'lucia', a: { quadril: 'blusa' }, yaw: 2.8 },
  { r: 'perfil', p: 'lucia', a: { quadril: 'blusa' }, yaw: 1.57 },
  { r: 'blusa · perto', p: 'lucia', a: { quadril: 'blusa' }, ...perto('acc-cintura', 0.5, 0.35) },
  { r: 'blusa · costas perto', p: 'lucia', a: { quadril: 'blusa' }, ...perto('acc-cintura', 0.5, 2.75) },
  { r: 'blusa · saia costas', p: 'bia', a: { quadril: 'blusa', contexto: 'trabalho' }, yaw: 2.6 },
  { r: 'blusa · dividido frente', p: 'theo', a: { quadril: 'blusa', ...DIV }, ...perto('acc-cintura', 0.5, 0.4) },
  { r: 'blusa · dividido costas', p: 'theo', a: { quadril: 'blusa', ...DIV }, yaw: 2.6 },
  { r: 'blusa · gato (rabo)', p: 'gato-listrado', a: { quadril: 'blusa', contexto: 'rua' }, yaw: 2.7 },
  { r: 'chaveiro', p: 'antonio', a: { quadril: 'chaveiro', contexto: 'rua' }, ...perto('acc-chaveiro', 0.18, -1.05, -0.015) },
  { r: 'cinto + chaveiro', p: 'theo', a: { quadril: 'cinto+chaveiro', contexto: 'rua' }, ...perto('acc-cintura', 0.42, -0.75) },
  { r: 'chaveiro · corpo (some)', p: 'antonio', a: { quadril: 'chaveiro', contexto: 'rua' }, yaw: -0.8 },
  { r: 'chaveiro · meio corpo', p: 'antonio', a: { quadril: 'chaveiro', contexto: 'rua' }, foco: 'hips', h: 0.75, yaw: -0.8 },
  { r: 'blusa + chaveiro · div', p: 'bia', a: { quadril: 'blusa+chaveiro', contexto: 'rua', ...DIV }, ...perto('acc-cintura', 0.5, -0.9) },
];
const AVATAR: C[] = [
  // o avatar de 72 px: o detalhe tem que sumir com elegância
  { r: '72 px · corrente', p: 'bia', a: { pescoco: 'corrente' }, av: true },
  { r: '72 px · fone', p: 'leo', a: { pescoco: 'fone', contexto: 'casa', chapeu: 'nada' }, av: true },
  { r: '72 px · mochila', p: 'caio', a: { costas: 'mochila', contexto: 'rua' }, av: true },
  { r: '72 px · bolsa+pérolas', p: 'marina', a: { costas: 'bolsa', pescoco: 'perolas', contexto: 'rua' }, av: true },
  { r: '72 px · medalha', p: 'antonio', a: { pescoco: 'medalha', contexto: 'rua' }, av: true },
  { r: '72 px · corrente camisa', p: 'theo', a: { pescoco: 'corrente', contexto: 'trabalho' }, av: true },
  { r: '72 px · fone camiseta', p: 'caio', a: { pescoco: 'fone', chapeu: 'nada' }, av: true },
  { r: '72 px · smartwatch', p: 'bia', a: { pulso: 'smartwatch', pescoco: 'corrente' }, av: true },
];
const ACESSORIOS: C[] = [...PULSO, ...COLAR, ...COSTAS, ...CINTURA, ...AVATAR];

// ---------------------------------------------------------------- combinações nas ações
const A_ = { costas: 'mochila', quadril: 'cinto', pulso: 'smartwatch' };
const B_ = { costas: 'bolsa', quadril: 'pochete', pescoco: 'corrente' };
const C_ = { quadril: 'blusa+chaveiro', pulso: 'relogio' };
const ACOES: [string, string, number, number][] = [
  ['correr', 'correr', 0.25, 0.8],
  ['agachar', 'pular', 0.25, 1.2],
  ['rosca', 'rosca', 0.95, 0.5],
  ['gole', 'beber', 1.53, 0.7],
  ['dançar', 'dancar', 0.4, 0.3],
  ['de costas', 'parado', 0.6, 3.0],
];
const combo = (nome: string, p: string, a: Record<string, string>): C[] =>
  ACOES.map(([r, acao, t, yaw]) => ({ r: `${nome} · ${r}`, p, a, acao, t, yaw }));
const COMBOS: C[] = [
  ...combo('A', 'caio', { ...A_, contexto: 'rua' }),
  ...combo('A div', 'caio', { ...A_, contexto: 'rua', ...DIV }),
  ...combo('B', 'marina', { ...B_, contexto: 'rua' }),
  ...combo('B div', 'marina', { ...B_, contexto: 'rua', ...DIV }),
  ...combo('C', 'bia', { ...C_, contexto: 'rua' }),
  ...combo('C div', 'bia', { ...C_, contexto: 'rua', ...DIV }),
  { r: 'A · presos correr', p: 'caio', a: { ...A_, contexto: 'rua', membros: 'unidos' }, acao: 'correr', t: 0.25, yaw: 1.4 },
  { r: 'C · saia dançar', p: 'bia', a: { ...C_, contexto: 'trabalho' }, acao: 'dancar', t: 0.75, yaw: 2.4 },
  { r: 'B · forte rosca', p: 'rafa', a: { ...B_, tronco: 'forte', bracoD: 'forte', bracoE: 'forte' }, acao: 'rosca', t: 0.95, yaw: 0.6 },
  { r: 'A · vaca correr', p: 'vaca-malhada', a: { ...A_, cabeca: 'theo' }, acao: 'correr', t: 0.25, yaw: 2.3 },
  // de perto, onde atravessaria: alça × braço, bolsa e pochete × mão e coxa, blusa × coxa
  { r: 'A · rosca (alças)', p: 'caio', a: { ...A_, contexto: 'rua' }, acao: 'rosca', t: 0.95, foco: 'spine', h: 0.95, dy: 0.18, yaw: 0.7 },
  { r: 'A · gole (alças)', p: 'caio', a: { ...A_, contexto: 'rua' }, acao: 'beber', t: 1.53, foco: 'spine', h: 0.95, dy: 0.18, yaw: -0.5 },
  { r: 'B · correr (bolsa)', p: 'marina', a: { ...B_, contexto: 'rua' }, acao: 'correr', t: 0.25, foco: 'hips', h: 0.9, yaw: 0.9 },
  { r: 'B · correr de lado', p: 'marina', a: { ...B_, contexto: 'rua' }, acao: 'correr', t: 0.25, foco: 'hips', h: 0.9, yaw: 1.57 },
  { r: 'B · correr de frente', p: 'marina', a: { ...B_, contexto: 'rua' }, acao: 'correr', t: 0.25, foco: 'hips', h: 0.9, yaw: 0.0 },
  { r: 'B · dançar (bolsa)', p: 'marina', a: { ...B_, contexto: 'rua' }, acao: 'dancar', t: 0.75, foco: 'hips', h: 0.9, yaw: 0.2 },
  { r: 'C · agachar (blusa)', p: 'bia', a: { ...C_, contexto: 'rua' }, acao: 'pular', t: 0.25, foco: 'hips', h: 0.9, yaw: 1.7 },
  { r: 'C · correr (blusa)', p: 'bia', a: { ...C_, contexto: 'rua' }, acao: 'correr', t: 0.25, foco: 'hips', h: 0.9, yaw: 2.4 },
  { r: 'A div · agachar (cinto)', p: 'caio', a: { ...A_, contexto: 'rua', ...DIV }, acao: 'pular', t: 0.25, foco: 'hips', h: 0.9, yaw: 1.3 },
  { r: 'C div · correr (chaveiro)', p: 'bia', a: { ...C_, contexto: 'rua', ...DIV }, acao: 'correr', t: 0.25, foco: 'hips', h: 0.8, yaw: -1.2 },
];

/** o custo dos acessórios na célula: triângulos (instâncias contam), contorno à parte, e as texturas */
function custo(root: THREE.Object3D, so?: string): string {
  let tri = 0,
    ol = 0;
  const tex = new Map<string, string>();
  // só os grupos de acessório de cima (o chaveiro mora dentro da cintura: não conta duas vezes)
  const grupos: THREE.Object3D[] = [];
  const busca = (o: THREE.Object3D) => {
    if (o.name.startsWith('acc-') && (!so || o.name === so)) grupos.push(o);
    else o.children.forEach(busca);
  };
  busca(root);
  grupos.forEach((o) => {
    o.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh) return;
      const g = mesh.geometry;
      const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
      const k = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1;
      if (m.userData.outline) ol += n * k;
      else tri += n * k;
      const mat = mesh.material as THREE.MeshToonMaterial;
      const img = mat.map?.image as HTMLCanvasElement | undefined;
      if (img && mat.map) tex.set(mat.map.uuid, `${img.width}`);
    });
  });
  if (!tri) return '';
  const k = (x: number) => (x >= 1000 ? (x / 1000).toFixed(1) + 'k' : String(Math.round(x)));
  return `${k(tri)}▲${ol ? ' +' + k(ol) : ''} · ${tex.size} tex`;
}

/** acha o objeto (nome exato) — o primeiro 'acc-*' com esse nome */
function acha(root: THREE.Object3D, nome: string): THREE.Object3D | undefined {
  return root.getObjectByName(nome);
}

const FolhaBase =
  (LISTA: C[], H: number, cols = 4, ch = 340): React.FC =>
  () => {
    const ref = useRef<HTMLCanvasElement>(null);
    useLayoutEffect(() => {
      const hd = delayRender('acessorios');
      const g = ref.current!.getContext('2d')!;
      g.fillStyle = '#17143a';
      g.fillRect(0, 0, 1080, H);
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.setPixelRatio(1);
      r.setClearColor(0, 0);
      const cam = new THREE.PerspectiveCamera();
      const cw = Math.floor((1080 - 16 * 2 - 8 * (cols - 1)) / cols);
      LISTA.forEach((c, i) => {
        const x = 16 + (i % cols) * (cw + 8),
          y = 12 + Math.floor(i / cols) * (ch + 10);
        g.fillStyle = '#efeaff';
        g.fillRect(x, y, cw, ch);
        let rotulo = '';
        try {
          const aj = { ...pad, ...(c.a ?? {}) };
          const b = c.roupa
            ? (() => {
                const l = comAcessorios({ ...M.lookDoElenco(c.p, 'rua'), acab: 'polido' as const, orbita: true, ...c.roupa }, aj);
                return montaOrbita({ corpo: comCorpo(l, aj), cabeca: { tipo: 'look', look: l }, cabecas: 3.45, enfeite: 'nada', cor: '#7B5CFF' });
              })()
            : (c.ant ? antes : v).monta(c.p, aj);
          b.cena.add(sombra());
          b.anima('parado', 0);
          if (c.acao) b.anima(c.acao, 0);
          b.anima(c.acao ?? 'parado', c.t ?? 0.6);
          b.root.updateMatrixWorld(true);
          // o custo: o do acessório em foco (perto) ou o de todos
          const so = c.foco?.startsWith('box:acc-') ? c.foco.slice(4) : c.foco === 'topo-corpo' ? 'acc-colar' : undefined;
          rotulo = custo(b.root, so);
          if (c.av) {
            // o avatar: 72 px de verdade, e a mesma imagem ampliada 3× sem suavizar
            enquadra(cam, b, { modo: 'rosto', yaw: 0.35, pitch: 0.1, zoom: 1 }, 1);
            b.prepara(72);
            r.setSize(72, 72, false);
            r.render(b.cena, cam);
            g.imageSmoothingEnabled = false;
            const L3 = Math.min(cw - 16, 216);
            g.drawImage(r.domElement, x + (cw - L3) / 2, y + 12, L3, L3);
            g.imageSmoothingEnabled = true;
            g.fillStyle = '#ffffff';
            g.fillRect(x + 8, y + ch - 112, 76, 76);
            g.drawImage(r.domElement, x + 10, y + ch - 110, 72, 72);
          } else {
            if (c.foco) {
              let alvo: THREE.Vector3;
              if (c.foco.startsWith('box:')) {
                const o = acha(b.root, c.foco.slice(4));
                alvo = o ? new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()) : new THREE.Vector3(0, 1, 0);
              } else {
                const o = b.root.getObjectByName(c.foco)!;
                alvo = o.getWorldPosition(new THREE.Vector3());
              }
              alvo.y += c.dy ?? 0;
              const fov = 24;
              const dist = (c.h ?? 0.6) / 2 / Math.tan(((fov / 2) * Math.PI) / 180);
              const yaw = c.yaw ?? 0;
              const pitch = c.pitch ?? 0.12;
              cam.fov = fov;
              cam.aspect = cw / ch;
              cam.near = 0.01;
              cam.far = 40;
              cam.position.set(alvo.x + Math.sin(yaw) * Math.cos(pitch) * dist, alvo.y + Math.sin(pitch) * dist, alvo.z + Math.cos(yaw) * Math.cos(pitch) * dist);
              cam.lookAt(alvo);
              cam.updateProjectionMatrix();
              cam.updateMatrixWorld();
            } else enquadra(cam, b, { modo: c.modo ?? 'corpo', yaw: c.yaw ?? 0.35, pitch: c.pitch ?? 0.1, zoom: 1 }, cw / ch);
            b.prepara(ch * 2);
            r.setSize(cw * 2, ch * 2, false);
            r.render(b.cena, cam);
            g.drawImage(r.domElement, x, y, cw, ch);
          }
          b.dispose();
        } catch (e) {
          g.fillStyle = '#b4233e';
          g.font = '700 14px sans-serif';
          g.fillText(String((e as Error).message).slice(0, 36), x + 6, y + 24);
          console.error(e);
        }
        if (c.r) {
          g.fillStyle = '#2b2350';
          g.font = '800 16px Manrope, sans-serif';
          g.fillText(c.r, x + 8, y + ch - 10);
        }
        if (rotulo) {
          g.font = '700 12px Manrope, sans-serif';
          const w = g.measureText(rotulo).width + 10;
          g.fillStyle = 'rgba(43, 35, 80, 0.78)';
          g.fillRect(x + cw - w - 6, y + 6, w, 18);
          g.fillStyle = '#ffffff';
          g.fillText(rotulo, x + cw - w - 1, y + 19);
        }
      });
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
const Acessorios = FolhaBase(ACESSORIOS, alt(ACESSORIOS.length, 4, 340), 4, 340);
const AcessoriosAcoes = FolhaBase(COMBOS, alt(COMBOS.length, 4, 372), 4, 372);

// ---------------------------------------------------------------- antes × depois (o pulso de 25/11 de manhã
// congelado em src/b3d-orbita-v6base: relógio e pulseira simples; smartwatch caía na pulseira)
const par = (r: string, c: Omit<C, 'r'>): C[] => [
  { ...c, r: r + ' · antes', ant: true },
  { ...c, r: r + ' · depois' },
];
const ANTES_DEPOIS: C[] = [
  // (a mira é o punho: o "antes" não tinha o grupo acc-pulso)
  ...par('relógio', { p: 'theo', a: { pulso: 'relogio' }, foco: 'wrL', dy: 0.1, h: 0.2, yaw: 1.25 }),
  ...par('pulseira', { p: 'marina', a: { pulso: 'pulseira', contexto: 'rua' }, foco: 'wrL', dy: 0.1, h: 0.2, yaw: 1.05 }),
  ...par('smartwatch', { p: 'bia', a: { pulso: 'smartwatch' }, foco: 'wrL', dy: 0.1, h: 0.2, yaw: 1.3 }),
];
const AntesDepois = FolhaBase(ANTES_DEPOIS, alt(ANTES_DEPOIS.length, 2, 440), 2, 440);

// rascunhos pra iterar rápido: a folha em pedaços (pulso, colar, costas, cintura, avatar) e as ações em dois
const PARTES: [string, C[]][] = [
  ['PartePulso', PULSO],
  ['ParteColar', COLAR],
  ['ParteCostas', COSTAS],
  ['ParteCintura', CINTURA],
  ['ParteAvatar', AVATAR],
  ['ParteAcoesA', COMBOS.slice(0, 24)],
  ['ParteAcoesB', COMBOS.slice(24)],
];

registerRoot(() => (
  <>
    <Composition id="Acessorios" component={Acessorios} width={1080} height={alt(ACESSORIOS.length, 4, 340)} fps={30} durationInFrames={1} />
    <Composition id="AcessoriosAntesDepois" component={AntesDepois} width={1080} height={alt(ANTES_DEPOIS.length, 2, 440)} fps={30} durationInFrames={1} />
    <Composition id="AcessoriosAcoes" component={AcessoriosAcoes} width={1080} height={alt(COMBOS.length, 4, 372)} fps={30} durationInFrames={1} />
    {PARTES.map(([id, L]) => (
      <Composition key={id} id={id} component={FolhaBase(L, alt(L.length, 4, 340), 4, 340)} width={1080} height={alt(L.length, 4, 340)} fps={30} durationInFrames={1} />
    ))}
  </>
));
