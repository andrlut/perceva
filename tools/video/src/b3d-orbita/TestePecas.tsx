// Folhas de conferência do corpo "Peças" (24/11/2026; não vão pra página): vitrine, ações, cada peça
// de frente, 3/4, perfil e costas nos dois modos, e todas as roupas.
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot } from 'remotion';
import * as THREE from 'three';
import '../fonts';
import { enquadra, sombra } from '../b3d-demo/enquadra';
import { comCorpo, variante as v } from './demo';
import * as M from './motor';
import { montaOrbita } from './orbita';

/** foco = nome de um objeto do boneco (osso ou malha): a câmera mira nele com `h` de altura de quadro */
type C = { r: string; p: string; roupa?: Partial<M.Look>; a?: Record<string, string>; acao?: string; t?: number; yaw?: number; modo?: 'corpo' | 'rosto'; zoom?: number; foco?: string; h?: number; dy?: number };
const pad = { corpo: 'pecas', membros: 'soltos', cabeca: '_', tamanho: '3.45', enfeite: 'nada', contexto: 'esporte' };

// ---- vitrine: 8 pessoas, cada uma com uma escolha de peças
const VITRINE: C[] = [
  { r: 'Bia esporte', p: 'bia' },
  { r: 'Caio rua · presos', p: 'caio', a: { contexto: 'rua', membros: 'unidos' } },
  { r: 'Marina tronco forte', p: 'marina', a: { contexto: 'trabalho', tronco: 'forte' } },
  { r: 'Theo braço robótico', p: 'theo', a: { bracoD: 'robotico' } },
  { r: 'Lúcia prótese', p: 'lucia', a: { pernaE: 'protese' } },
  { r: 'Rafa forte', p: 'rafa', a: { tronco: 'forte', bracoD: 'forte', bracoE: 'forte', pernaD: 'forte', pernaE: 'forte' } },
  { r: 'Antônio casa', p: 'antonio', a: { contexto: 'casa' } },
  { r: 'Theo no corpo de vaca', p: 'vaca-malhada', a: { cabeca: 'theo' } },
];

// ---- ações (onde o corpo quebra): mistura soltos e presos
const ACOES: C[] = [
  { r: 'correr', p: 'bia', acao: 'correr', t: 0.25, yaw: 0.8 },
  { r: 'pular', p: 'caio', acao: 'pular', t: 0.45, a: { membros: 'unidos' } },
  { r: 'gole · robótico', p: 'theo', acao: 'beber', t: 1.53, yaw: 0.7, a: { bracoD: 'robotico' } },
  { r: 'rosca · forte', p: 'rafa', acao: 'rosca', t: 0.95, a: { bracoD: 'forte', bracoE: 'forte', tronco: 'forte' } },
  { r: 'acenar', p: 'marina', acao: 'acenar', t: 0.6, a: { contexto: 'rua' } },
  { r: 'dançar · presos', p: 'lucia', acao: 'dancar', t: 0.4, a: { membros: 'unidos', contexto: 'rua' } },
  { r: 'andar · prótese', p: 'theo', acao: 'andar', t: 0.3, yaw: 1.0, a: { pernaD: 'protese', contexto: 'rua' } },
  { r: 'dar a volta', p: 'celia', acao: 'orbitar', t: 1.0 },
  { r: 'agachar (pulo)', p: 'bia', acao: 'pular', t: 0.25, yaw: 1.2 },
  { r: 'correr perfil', p: 'leo', acao: 'correr', t: 0.4, yaw: 1.57, a: { pernaE: 'protese' } },
  { r: 'comemorar', p: 'marina', acao: 'comemorar', t: 0.2, a: { bracoE: 'robotico' } },
  { r: 'rosca · presos', p: 'caio', acao: 'rosca', t: 0.95, yaw: 0.9, a: { membros: 'unidos', bracoD: 'forte' } },
];

// ---- cada peça em 4 vistas (frente, 3/4, perfil, costas)
const V4 = [0.0, 0.8, 1.57, 3.0];
const vistas = (r: string, p: string, a: Record<string, string>): C[] => V4.map((yaw, i) => ({ r: i === 0 ? r : '', p, a, yaw }));
const PECAS: C[] = [
  ...vistas('padrão soltos', 'theo', {}),
  ...vistas('padrão presos', 'theo', { membros: 'unidos' }),
  ...vistas('tronco forte', 'caio', { tronco: 'forte' }),
  ...vistas('braço forte', 'rafa', { bracoD: 'forte', bracoE: 'forte' }),
  ...vistas('braço robótico', 'bia', { bracoE: 'robotico', bracoD: 'robotico' }),
  ...vistas('robótico presos', 'bia', { bracoE: 'robotico', pernaD: 'robotica', membros: 'unidos' }),
  ...vistas('perna forte', 'marina', { pernaD: 'forte', pernaE: 'forte' }),
  ...vistas('prótese lâmina', 'lucia', { pernaE: 'protese' }),
  ...vistas('prótese haste', 'antonio', { pernaD: 'protese', contexto: 'rua' }),
  ...vistas('perna robótica', 'leo', { pernaE: 'robotica', pernaD: 'robotica' }),
];

// ---- todas as roupas de cima e de baixo (os contextos do elenco cobrem quase todas)
const ROUPAS: C[] = [
  { r: 'regata + legging', p: 'bia' },
  { r: 'camiseta + short', p: 'caio' },
  { r: 'moletom + jeans', p: 'caio', a: { contexto: 'rua' } },
  { r: 'blazer + calça', p: 'marina', a: { contexto: 'trabalho' } },
  { r: 'blusa + jeans', p: 'marina', a: { contexto: 'rua' } },
  { r: 'blusa + saia', p: 'bia', a: { contexto: 'trabalho' } },
  { r: 'camisa + calça', p: 'theo', a: { contexto: 'trabalho' } },
  { r: 'manga longa + legging', p: 'celia' },
  { r: 'vestido', p: 'marina', roupa: { cima: 'vestido', corCima: '#FF6B7A', corCima2: '#F4F5FF', baixo: 'saia', corBaixo: '#FF6B7A' } },
  { r: 'top + legging', p: 'lucia', roupa: { cima: 'top', corCima: '#B07BFF', baixo: 'legging', corBaixo: '#283272' } },
  { r: 'jaqueta + bermuda', p: 'leo', roupa: { cima: 'jaqueta', corCima: '#4DD0FF', baixo: 'bermuda', corBaixo: '#3E5BA8', cabeca: 'nada' } },
  { r: 'pijama', p: 'antonio', roupa: { cima: 'pijama', corCima: '#9AA0C4', corCima2: '#F4F5FF', baixo: 'pijama', corBaixo: '#9AA0C4', pes: 'chinelo', corPes: '#7B5CFF', cabeca: 'nada' } },
  { r: 'moletom + calça', p: 'theo', a: { contexto: 'casa' } },
  { r: 'regata + short (vaca)', p: 'vaca-caramelo' },
  { r: 'camisa + calça (vaca)', p: 'vaca-malhada', a: { contexto: 'trabalho' } },
  { r: 'camiseta + jeans (gato)', p: 'gato-listrado', a: { contexto: 'rua' } },
  { r: 'moletom (gato, casa)', p: 'gato-malhado', a: { contexto: 'casa' } },
  { r: 'meia + bota', p: 'marina', roupa: { cima: 'manga-longa', corCima: '#2EC4B6', baixo: 'jeans', corBaixo: '#3E5BA8', pes: 'bota', corPes: '#6b4a2b' } },
  { r: 'meia', p: 'bia', a: { contexto: 'casa' } },
  { r: 'chinelo', p: 'caio', a: { contexto: 'casa' } },
];

const GRANDE: C[] = [
  { r: 'robótico (braço D, perna E)', p: 'theo', yaw: -0.45, a: { bracoD: 'robotico', pernaE: 'robotica' } },
  { r: 'forte', p: 'rafa', yaw: 0.45, a: { tronco: 'forte', bracoD: 'forte', bracoE: 'forte', pernaD: 'forte', pernaE: 'forte' } },
];

// ---- a gola de verdade com a base do pescoço (pele) saindo dela, de perto: mira na malha 'topo-corpo'
const z = { foco: 'topo-corpo', h: 0.6 };
// ---- poses de risco: o forte dobrado, o agachamento com perna grossa, a haste andando, outras idades
const RISCO: C[] = [
  { r: 'rosca forte perfil', p: 'rafa', acao: 'rosca', t: 0.95, yaw: 1.3, a: { bracoD: 'forte', bracoE: 'forte', tronco: 'forte' } },
  { r: 'agachar forte', p: 'caio', acao: 'pular', t: 0.25, yaw: 0.9, a: { pernaD: 'forte', pernaE: 'forte', tronco: 'forte' } },
  { r: 'haste andando', p: 'antonio', acao: 'andar', t: 0.55, yaw: 1.4, a: { pernaD: 'protese', contexto: 'rua' } },
  { r: 'gole robótico 3/4', p: 'bia', acao: 'beber', t: 1.53, yaw: 0.9, a: { bracoD: 'robotico', contexto: 'rua' } },
  { r: 'Léo (adolescente)', p: 'leo', a: { contexto: 'rua' } },
  { r: 'Célia (postura)', p: 'celia', yaw: 0.9, a: { contexto: 'casa' } },
  { r: 'dançar forte presos', p: 'rafa', acao: 'dancar', t: 0.75, a: { membros: 'unidos', bracoD: 'forte', bracoE: 'forte', tronco: 'forte' } },
  { r: 'correr robótica', p: 'leo', acao: 'correr', t: 0.1, yaw: 1.0, a: { pernaD: 'robotica', bracoE: 'robotico' } },
  { r: 'abacate · planeta', p: 'theo', a: { cabeca: 'abacate', tamanho: '3.1' } },
  { r: 'brócolis · normal', p: 'marina', a: { cabeca: 'brocolis', tamanho: '4.0', contexto: 'rua' } },
  { r: 'gato no corpo', p: 'gato-listrado', acao: 'acenar', t: 0.6, a: { cabeca: 'vaca-caramelo' } },
  { r: 'satélites', p: 'bia', a: { enfeite: 'orbita', satelites: '4' } },
  { r: 'vaca de costas', p: 'vaca-malhada', yaw: 2.6, a: { cabeca: 'theo' } },
  { r: 'gato de perfil', p: 'gato-listrado', yaw: 1.57, a: { contexto: 'rua', membros: 'unidos' } },
  { r: 'pular (no ar)', p: 'theo', acao: 'pular', t: 0.45, yaw: 0.6, a: { bracoE: 'robotico', pernaE: 'protese' } },
  { r: 'comemorar forte', p: 'caio', acao: 'comemorar', t: 0.2, a: { tronco: 'forte', bracoD: 'forte', bracoE: 'forte' } },
  { r: 'andar costas', p: 'marina', acao: 'andar', t: 0.3, yaw: 2.8, a: { contexto: 'trabalho', tronco: 'forte' } },
  { r: 'rosca robótico', p: 'bia', acao: 'rosca', t: 0.95, yaw: 0.6, a: { bracoD: 'robotico' } },
];

const GOLA: C[] = [
  { r: 'regata', p: 'bia', ...z },
  { r: 'regata costas', p: 'bia', yaw: 3.0, ...z },
  { r: 'camiseta 3/4', p: 'caio', yaw: 0.8, ...z },
  { r: 'moletom', p: 'caio', a: { contexto: 'rua' }, ...z },
  { r: 'camisa', p: 'theo', a: { contexto: 'trabalho' }, ...z },
  { r: 'blazer', p: 'marina', a: { contexto: 'trabalho' }, ...z },
  { r: 'blusa', p: 'marina', a: { contexto: 'rua' }, ...z },
  { r: 'vestido', p: 'marina', roupa: { cima: 'vestido', corCima: '#FF6B7A', corCima2: '#F4F5FF', baixo: 'saia', corBaixo: '#FF6B7A' }, ...z },
  { r: 'perfil', p: 'theo', yaw: 1.57, ...z },
  { r: 'vaca (corpo)', p: 'vaca-malhada', a: { cabeca: 'theo' }, ...z },
  { r: 'ombro robótico', p: 'theo', yaw: -0.7, a: { bracoD: 'robotico' }, ...z },
  { r: 'tronco forte', p: 'caio', a: { tronco: 'forte' }, ...z },
];

// ---- de perto: as peças trocáveis e as dobras onde o corpo quebra
const FORTE = { tronco: 'forte', bracoD: 'forte', bracoE: 'forte' };
const VESTIDO: Partial<M.Look> = { cima: 'vestido', corCima: '#FF6B7A', corCima2: '#F4F5FF', baixo: 'saia', corBaixo: '#FF6B7A' };
const PERTO: C[] = [
  { r: 'lâmina frente', p: 'lucia', a: { pernaE: 'protese' }, foco: 'knL', h: 0.75, yaw: 0.0 },
  { r: 'lâmina perfil', p: 'lucia', a: { pernaE: 'protese' }, foco: 'knL', h: 0.75, yaw: 1.57 },
  { r: 'haste 3/4', p: 'antonio', a: { pernaD: 'protese', contexto: 'rua' }, foco: 'knR', h: 0.75, yaw: -0.6 },
  { r: 'haste + calça', p: 'antonio', a: { pernaD: 'protese', contexto: 'trabalho' }, foco: 'knR', h: 0.85, yaw: -0.35 },
  { r: 'braço forte 3/4', p: 'rafa', a: FORTE, foco: 'elL', h: 0.8, yaw: 0.7 },
  { r: 'braço forte perfil', p: 'rafa', a: FORTE, foco: 'elL', h: 0.8, yaw: 1.57 },
  { r: 'rosca forte lado', p: 'rafa', acao: 'rosca', t: 0.95, foco: 'elR', h: 0.6, yaw: -1.4, a: FORTE },
  { r: 'rosca padrão lado', p: 'theo', acao: 'rosca', t: 0.95, foco: 'elR', h: 0.6, yaw: -1.4 },
  { r: 'braço robô 3/4', p: 'theo', a: { bracoD: 'robotico' }, foco: 'elR', h: 0.75, yaw: -0.7 },
  { r: 'braço robô frente', p: 'theo', a: { bracoD: 'robotico' }, foco: 'elR', h: 0.75, yaw: 0 },
  { r: 'perna robô 3/4', p: 'leo', a: { pernaE: 'robotica' }, foco: 'knL', h: 0.75, yaw: 0.7 },
  { r: 'perna forte costas', p: 'marina', a: { pernaD: 'forte', pernaE: 'forte' }, foco: 'hips', dy: -0.2, h: 0.9, yaw: 3.0 },
  { r: 'presos cotovelo', p: 'theo', a: { membros: 'unidos' }, foco: 'elL', h: 0.6, yaw: 0.8 },
  { r: 'presos joelho', p: 'caio', a: { membros: 'unidos', contexto: 'rua' }, foco: 'knL', h: 0.6, yaw: 0.5 },
  { r: 'moletom costas', p: 'caio', a: { contexto: 'rua' }, foco: 'topo-corpo', h: 0.7, yaw: 3.0 },
  { r: 'vestido', p: 'marina', roupa: VESTIDO, foco: 'spine', h: 0.9, yaw: 0.3 },
  // a régua do vão: cotovelo, joelho, ombro e punho de frente, na mesma escala
  { r: 'vão cotovelo', p: 'theo', foco: 'elL', h: 0.45, yaw: 0 },
  { r: 'vão joelho', p: 'theo', foco: 'knL', h: 0.45, yaw: 0 },
  { r: 'vão ombro', p: 'theo', foco: 'shL', h: 0.45, yaw: 0 },
  { r: 'vão cotovelo forte', p: 'rafa', a: FORTE, foco: 'elL', h: 0.45, yaw: 0 },
];

// ---- o tronco em UMA peça × dividido (25/11): pares lado a lado, a mesma pessoa e a mesma roupa
const DIV = { torso: 'dividido' };
const par = (r: string, c: Omit<C, 'r'>): C[] => [
  { ...c, r: 'uma peça · ' + r },
  { ...c, r: 'dividido', a: { ...(c.a ?? {}), ...DIV } },
];
const VESTIDO_T: Partial<M.Look> = { cima: 'vestido', corCima: '#FF6B7A', corCima2: '#F4F5FF', baixo: 'saia', corBaixo: '#FF6B7A' };
const PIJAMA: Partial<M.Look> = { cima: 'pijama', corCima: '#9AA0C4', corCima2: '#F4F5FF', baixo: 'pijama', corBaixo: '#9AA0C4', pes: 'chinelo', corPes: '#7B5CFF', cabeca: 'nada' };
const TORSO: C[] = [
  ...par('camiseta+short', { p: 'caio' }),
  ...par('moletom+jeans', { p: 'caio', a: { contexto: 'rua' } }),
  ...par('blazer+calça', { p: 'marina', a: { contexto: 'trabalho' } }),
  ...par('top+legging', { p: 'lucia', roupa: { cima: 'top', corCima: '#B07BFF', baixo: 'legging', corBaixo: '#283272' } }),
  ...par('vestido', { p: 'marina', roupa: VESTIDO_T }),
  ...par('blusa+saia', { p: 'bia', a: { contexto: 'trabalho' } }),
  ...par('regata forte', { p: 'bia', a: { tronco: 'forte' } }),
  ...par('pijama', { p: 'antonio', roupa: PIJAMA }),
  ...par('perfil', { p: 'caio', yaw: 1.57 }),
  ...par('costas', { p: 'caio', yaw: 3.0, a: { contexto: 'rua' } }),
];

// ---- de perto: o tronco (mira na espinha) nas duas versões, frente 3/4, perfil e costas
const zt = { foco: 'spine', h: 1.75, dy: 0.12 };
const TORSO_PERTO: C[] = [
  ...par('camiseta+short', { p: 'caio', ...zt }),
  ...par('moletom+jeans', { p: 'caio', a: { contexto: 'rua' }, ...zt }),
  ...par('blazer+calça', { p: 'marina', a: { contexto: 'trabalho' }, ...zt }),
  ...par('top+legging', { p: 'lucia', roupa: { cima: 'top', corCima: '#B07BFF', baixo: 'legging', corBaixo: '#283272' }, ...zt }),
  ...par('perfil', { p: 'theo', yaw: 1.57, ...zt }),
  ...par('costas jeans', { p: 'caio', yaw: 3.0, a: { contexto: 'rua' }, ...zt }),
  ...par('forte 3/4', { p: 'rafa', yaw: 0.7, a: { tronco: 'forte' }, ...zt }),
  ...par('presos', { p: 'theo', yaw: 0.5, a: { membros: 'unidos' }, ...zt }),
];

// ---- a peça inteira nas ações (onde a espinha dobra a peça toda)
const TORSO_ACOES: C[] = [
  { r: 'correr', p: 'bia', acao: 'correr', t: 0.25, yaw: 0.8 },
  { r: 'agachar (pulo)', p: 'bia', acao: 'pular', t: 0.25, yaw: 1.2 },
  { r: 'agachar perfil', p: 'caio', acao: 'pular', t: 0.25, yaw: 1.57, a: { contexto: 'rua' } },
  { r: 'rosca', p: 'rafa', acao: 'rosca', t: 0.95, a: { bracoD: 'forte', bracoE: 'forte', tronco: 'forte' } },
  { r: 'dançar', p: 'lucia', acao: 'dancar', t: 0.4, a: { contexto: 'rua' } },
  { r: 'gole', p: 'theo', acao: 'beber', t: 1.53, yaw: 0.7 },
  { r: 'de costas', p: 'marina', yaw: 3.0, a: { contexto: 'trabalho' } },
  { r: 'perfil', p: 'theo', yaw: 1.57 },
  { r: 'presos', p: 'caio', a: { membros: 'unidos', contexto: 'rua' } },
  { r: 'presos agachar', p: 'caio', acao: 'pular', t: 0.25, yaw: 1.0, a: { membros: 'unidos' } },
  { r: 'comemorar', p: 'marina', acao: 'comemorar', t: 0.2 },
  { r: 'vaca com rabo', p: 'vaca-malhada', yaw: 2.6, a: { cabeca: 'theo' } },
];

// ---- de perto, onde a espinha dobra a peça inteira: agachar e correr de perfil, dançar, o rabo
const zq = { foco: 'hips', h: 1.2, dy: 0.05 };
const TORSO_DOBRA: C[] = [
  ...par('agachar perfil', { p: 'caio', acao: 'pular', t: 0.25, yaw: 1.57, a: { contexto: 'rua' }, ...zq }),
  ...par('presos agachar', { p: 'caio', acao: 'pular', t: 0.25, yaw: 1.2, a: { membros: 'unidos' }, ...zq }),
  ...par('correr perfil', { p: 'bia', acao: 'correr', t: 0.25, yaw: 1.57, ...zq }),
  ...par('dançar', { p: 'lucia', acao: 'dancar', t: 0.75, yaw: 0.4, a: { contexto: 'esporte' }, ...zq }),
  ...par('rabo costas', { p: 'vaca-malhada', yaw: 2.6, a: { cabeca: 'theo' }, ...zq }),
  ...par('rabo perfil', { p: 'gato-listrado', yaw: -1.4, a: { contexto: 'rua' }, ...zq }),
  ...par('pulo no ar', { p: 'theo', acao: 'pular', t: 0.45, yaw: 0.9, ...zq }),
  ...par('andar costas', { p: 'marina', acao: 'andar', t: 0.3, yaw: 2.8, a: { contexto: 'trabalho', tronco: 'forte' }, ...zq }),
];

const FolhaBase =
  (LISTA: C[], H: number, cols = 4, ch = 372): React.FC =>
  () => {
    const ref = useRef<HTMLCanvasElement>(null);
    useLayoutEffect(() => {
      const h = delayRender('pecas');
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
        try {
          const aj = { ...pad, ...(c.a ?? {}) };
          const b = c.roupa
            ? (() => {
                const l = { ...M.lookDoElenco(c.p, 'rua'), acab: 'polido' as const, orbita: true, ...c.roupa };
                return montaOrbita({ corpo: comCorpo(l, aj), cabeca: { tipo: 'look', look: l }, cabecas: 3.45, enfeite: 'nada', cor: '#7B5CFF' });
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
            alvo.y += (c.foco === 'topo-corpo' ? 0.02 : 0) + (c.dy ?? 0);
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
          } else enquadra(cam, b, { modo: c.modo ?? 'corpo', yaw: c.yaw ?? 0.35, pitch: 0.1, zoom: c.zoom ?? 1 }, cw / ch);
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
        <canvas ref={ref} width={1080} height={H} />
      </AbsoluteFill>
    );
  };

// ---- a revisão do tronco inteiro (25/11): um defeito apontado por célula, pra conferir o conserto
const zg = { foco: 'topo-corpo', h: 0.6 };
const TORSO_REVISAO: C[] = [
  { r: 'blusa+saia', p: 'bia', a: { contexto: 'trabalho' } },
  { r: 'blusa+saia perto', p: 'bia', a: { contexto: 'trabalho' }, yaw: 0.6, ...zt },
  { r: 'vestido', p: 'marina', roupa: VESTIDO_T },
  { r: 'dançar saia', p: 'lucia', acao: 'dancar', t: 0.4, a: { contexto: 'rua' } },
  { r: 'vaca costas', p: 'vaca-malhada', yaw: 2.6, a: { cabeca: 'theo' } },
  { r: 'vaca perfil', p: 'vaca-malhada', yaw: -1.57, a: { cabeca: 'theo' } },
  { r: 'gato frente', p: 'gato-listrado', a: { contexto: 'rua' } },
  { r: 'gato perfil', p: 'gato-listrado', yaw: -1.4, a: { contexto: 'rua' } },
  { r: 'gato malhado casa', p: 'gato-malhado', a: { contexto: 'casa' } },
  { r: 'Rafa forte', p: 'rafa', a: { tronco: 'forte', bracoD: 'forte', bracoE: 'forte', pernaD: 'forte', pernaE: 'forte' } },
  { r: 'Marina forte', p: 'marina', a: { contexto: 'trabalho', tronco: 'forte' } },
  { r: 'Antônio casa', p: 'antonio', a: { contexto: 'casa' } },
  { r: 'Theo camisa+calça', p: 'theo', a: { contexto: 'trabalho' } },
  { r: 'Bia regata', p: 'bia' },
  { r: 'pulo no ar', p: 'theo', acao: 'pular', t: 0.45, yaw: 0.9 },
  { r: 'gola regata', p: 'bia', ...zg },
  { r: 'gola moletom', p: 'caio', a: { contexto: 'rua' }, ...zg },
  { r: 'capuz costas', p: 'caio', a: { contexto: 'rua' }, foco: 'topo-corpo', h: 0.7, yaw: 3.0 },
  { r: 'vaca decote', p: 'vaca-malhada', a: { cabeca: 'theo' }, ...zg },
  { r: 'perfil gola', p: 'theo', yaw: 1.57, ...zg },
];

const alt = (n: number, cols: number, ch = 372) => 12 + Math.ceil(n / cols) * (ch + 10) + 2;
const Vitrine = FolhaBase(VITRINE, alt(VITRINE.length, 4));
const Acoes = FolhaBase(ACOES, alt(ACOES.length, 4));
const Pecas = FolhaBase(PECAS, alt(PECAS.length, 4, 300), 4, 300);
const Roupas = FolhaBase(ROUPAS, alt(ROUPAS.length, 4));
const Grande = FolhaBase(GRANDE, alt(GRANDE.length, 2, 760), 2, 760);
const Gola = FolhaBase(GOLA, alt(GOLA.length, 4, 300), 4, 300);
const Risco = FolhaBase(RISCO, alt(RISCO.length, 4));
const Perto = FolhaBase(PERTO, alt(PERTO.length, 4, 330), 4, 330);
const Torso = FolhaBase(TORSO, alt(TORSO.length, 4));
const TorsoAcoes = FolhaBase(TORSO_ACOES, alt(TORSO_ACOES.length, 4));
const TorsoPerto = FolhaBase(TORSO_PERTO, alt(TORSO_PERTO.length, 4, 330), 4, 330);
const TorsoDobra = FolhaBase(TORSO_DOBRA, alt(TORSO_DOBRA.length, 4, 330), 4, 330);
const TorsoRevisao = FolhaBase(TORSO_REVISAO, alt(TORSO_REVISAO.length, 4));
registerRoot(() => (
  <>
    <Composition id="Vitrine" component={Vitrine} width={1080} height={alt(VITRINE.length, 4)} fps={30} durationInFrames={1} />
    <Composition id="Acoes" component={Acoes} width={1080} height={alt(ACOES.length, 4)} fps={30} durationInFrames={1} />
    <Composition id="Pecas" component={Pecas} width={1080} height={alt(PECAS.length, 4, 300)} fps={30} durationInFrames={1} />
    <Composition id="Roupas" component={Roupas} width={1080} height={alt(ROUPAS.length, 4)} fps={30} durationInFrames={1} />
    <Composition id="Risco" component={Risco} width={1080} height={alt(RISCO.length, 4)} fps={30} durationInFrames={1} />
    <Composition id="Gola" component={Gola} width={1080} height={alt(GOLA.length, 4, 300)} fps={30} durationInFrames={1} />
    <Composition id="Grande" component={Grande} width={1080} height={alt(GRANDE.length, 2, 760)} fps={30} durationInFrames={1} />
    <Composition id="Perto" component={Perto} width={1080} height={alt(PERTO.length, 4, 330)} fps={30} durationInFrames={1} />
    <Composition id="Torso" component={Torso} width={1080} height={alt(TORSO.length, 4)} fps={30} durationInFrames={1} />
    <Composition id="TorsoAcoes" component={TorsoAcoes} width={1080} height={alt(TORSO_ACOES.length, 4)} fps={30} durationInFrames={1} />
    <Composition id="TorsoPerto" component={TorsoPerto} width={1080} height={alt(TORSO_PERTO.length, 4, 330)} fps={30} durationInFrames={1} />
    <Composition id="TorsoDobra" component={TorsoDobra} width={1080} height={alt(TORSO_DOBRA.length, 4, 330)} fps={30} durationInFrames={1} />
    <Composition id="TorsoRevisao" component={TorsoRevisao} width={1080} height={alt(TORSO_REVISAO.length, 4)} fps={30} durationInFrames={1} />
  </>
));
