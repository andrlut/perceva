// Folhas de conferência do corpo "Seixo" (não vão pra página): vitrine, ações, peças e roupas.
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
  roupa?: Partial<M.Look>;
  a?: Record<string, string>;
  acao?: string;
  t?: number;
  yaw?: number;
  modo?: 'corpo' | 'rosto';
  zoom?: number;
  /** câmera de perto: o nome do osso/grupo, a altura do quadro, o desvio em y e a inclinação */
  foco?: string;
  h?: number;
  dy?: number;
  pitch?: number;
  /** teste da pose de acenar (só nesta folha; o motor não muda) */
  aceno?: string;
  /** proposta (só nesta folha): anel de órbita pontilhado em cada punho e tornozelo soltos */
  assina?: boolean;
  enfeite?: string;
};

// a assinatura proposta pro soltos (decisão do André): as peças soltas ganham a órbita da cabeça
function assinatura(cena: THREE.Object3D, root: THREE.Object3D, lixo: { dispose(): void }[]) {
  // a mesma cor do anel da cabeça, quando houver
  let cor = '#7B5CFF';
  cena.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry.type === 'TorusGeometry' && (m.material as THREE.Material).type === 'MeshBasicMaterial' && (m.geometry as THREE.TorusGeometry).parameters.radius >= 0.4)
      cor = '#' + (m.material as THREE.MeshBasicMaterial).color.getHexString();
  });
  const mat = new THREE.MeshBasicMaterial({ color: cor });
  lixo.push(mat);
  const traco = (R: number) => {
    const g = new THREE.Group();
    const n = 8;
    for (let i = 0; i < n; i++) {
      const geo = new THREE.TorusGeometry(R, 0.0095, 8, 8, ((Math.PI * 2) / n) * 0.6);
      lixo.push(geo);
      const m = new THREE.Mesh(geo, mat);
      m.rotation.z = (i / n) * Math.PI * 2;
      g.add(m);
    }
    return g;
  };
  for (const [no, R, y, inc] of [
    ['wrL', 0.125, -0.07, 0.35],
    ['wrR', 0.125, -0.07, -0.35],
    ['ftL', 0.145, -0.01, 0.2],
    ['ftR', 0.145, -0.01, -0.2],
  ] as const) {
    const o = root.getObjectByName(no);
    if (!o) continue;
    const a = traco(R);
    a.rotation.set(Math.PI / 2 + 0.3, 0, inc);
    a.position.y = y;
    o.add(a);
  }
}

const ASSINA: C[] = [
  { r: 'hoje', p: 'bia' },
  { r: 'com a órbita', p: 'bia', assina: true },
  { r: 'hoje · anel', p: 'caio', a: { contexto: 'rua' }, enfeite: 'anel' },
  { r: 'órbita · anel', p: 'caio', a: { contexto: 'rua' }, enfeite: 'anel', assina: true },
  { r: 'correr', p: 'theo', acao: 'correr', t: 0.25, yaw: 0.8, a: { bracoD: 'robotico' }, assina: true },
  { r: 'pular', p: 'marina', acao: 'pular', t: 0.45, a: { contexto: 'rua' }, assina: true },
  { r: 'unidos (sem anel)', p: 'caio', a: { membros: 'unidos', contexto: 'rua' } },
  { r: 'humano', p: 'caio', a: { corpo: 'humano', contexto: 'rua' } },
];
const pad = { corpo: 'seixo', membros: 'soltos', cabeca: '_', tamanho: '3.45', enfeite: 'nada', contexto: 'esporte' };
const U = { membros: 'unidos' };

const VITRINE: C[] = [
  { r: 'Bia esporte', p: 'bia' },
  { r: 'Caio rua · unidos', p: 'caio', a: { contexto: 'rua', ...U } },
  { r: 'Marina trab. · forte', p: 'marina', a: { contexto: 'trabalho', tronco: 'forte' } },
  { r: 'Theo · braço robô', p: 'theo', a: { bracoD: 'robotico' } },
  { r: 'Lúcia · prótese', p: 'lucia', a: { pernaE: 'protese' } },
  { r: 'Rafa · tudo forte', p: 'rafa', a: { tronco: 'forte', bracoD: 'forte', bracoE: 'forte' } },
  { r: 'Antônio casa', p: 'antonio', a: { contexto: 'casa' } },
  { r: 'Theo em vaca', p: 'vaca-malhada', a: { cabeca: 'theo' } },
];

const ACOES: C[] = [
  { r: 'correr', p: 'bia', acao: 'correr', t: 0.25, yaw: 0.8 },
  { r: 'correr · unidos', p: 'caio', acao: 'correr', t: 0.25, yaw: 0.8, a: U },
  { r: 'pular', p: 'marina', acao: 'pular', t: 0.45, a: { contexto: 'rua' } },
  { r: 'pular · unidos', p: 'theo', acao: 'pular', t: 0.45, a: { ...U, contexto: 'rua' } },
  { r: 'beber · robô', p: 'theo', acao: 'beber', t: 1.53, yaw: 0.7, a: { bracoD: 'robotico' } },
  { r: 'beber · robô unidos', p: 'lucia', acao: 'beber', t: 1.53, yaw: 0.7, a: { ...U, bracoD: 'robotico' } },
  { r: 'rosca · forte', p: 'caio', acao: 'rosca', t: 0.95, a: { bracoD: 'forte' } },
  { r: 'rosca · forte unidos', p: 'rafa', acao: 'rosca', t: 0.95, a: { ...U, bracoD: 'forte', tronco: 'forte' } },
  { r: 'acenar', p: 'bia', acao: 'acenar', t: 0.6 },
  { r: 'acenar · unidos', p: 'celia', acao: 'acenar', t: 0.6, a: { ...U, contexto: 'casa' } },
  { r: 'dançar', p: 'marina', acao: 'dancar', t: 0.3, a: { contexto: 'rua' } },
  { r: 'dançar · unidos', p: 'leo', acao: 'dancar', t: 0.3, a: { ...U, contexto: 'rua' } },
  { r: 'andar · prótese', p: 'lucia', acao: 'andar', t: 0.3, yaw: 1.2, a: { pernaE: 'protese' } },
  { r: 'andar · prót. unidos', p: 'bia', acao: 'andar', t: 0.3, yaw: 1.2, a: { ...U, pernaE: 'protese' } },
  { r: 'dar a volta', p: 'caio', acao: 'orbitar', t: 1.0, a: { contexto: 'rua' } },
  { r: 'comemorar · unidos', p: 'theo', acao: 'comemorar', t: 0.2, a: { ...U, pernaD: 'robotica' } },
];

// as peças: cada linha junta duas peças (uma de cada lado), em 4 vistas
const VISTAS: [string, number][] = [
  ['frente', 0.35],
  ['3/4', 0.8],
  ['perfil', 1.57],
  ['costas', 3.0],
];
const LINHAS: [string, string, Record<string, string>][] = [
  ['robô D + lâmina E', 'theo', { bracoD: 'robotico', pernaE: 'protese' }],
  ['forte E + perna forte D', 'caio', { bracoE: 'forte', pernaD: 'forte' }],
  ['tronco forte + robótica D', 'rafa', { tronco: 'forte', pernaD: 'robotica' }],
  ['robô E + haste D (rua)', 'marina', { bracoE: 'robotico', pernaD: 'protese', contexto: 'rua' }],
];
const pecas = (membros: string): C[] =>
  LINHAS.flatMap(([nome, p, a]) => VISTAS.map(([vista, yaw]) => ({ r: `${nome.split(' ')[0]} ${vista}`, p, yaw, a: { ...a, membros } })));

const roupa = (cima: string, corCima: string, extra: Partial<M.Look> = {}): Partial<M.Look> => ({ cima, corCima, ...extra });
const ROUPAS: C[] = [
  { r: 'regata', p: 'bia', roupa: roupa('regata', '#4DD0FF', { corCima2: '#F4F5FF', baixo: 'short', corBaixo: '#283272' }) },
  { r: 'top + legging', p: 'lucia', roupa: roupa('top', '#B07BFF', { baixo: 'legging', corBaixo: '#283272' }) },
  { r: 'vestido', p: 'marina', roupa: roupa('vestido', '#FF6B7A', { corCima2: '#F4F5FF', baixo: 'saia', corBaixo: '#FF6B7A' }) },
  { r: 'blusa + saia', p: 'celia', roupa: roupa('blusa', '#FFC83D', { baixo: 'saia', corBaixo: '#7B5CFF' }) },
  { r: 'camiseta + jeans', p: 'theo', roupa: roupa('camiseta', '#2EC4B6', { corCima2: '#F4F5FF', baixo: 'jeans', corBaixo: '#3E5BA8' }) },
  { r: 'manga longa', p: 'celia', roupa: roupa('manga-longa', '#B07BFF', { baixo: 'calca', corBaixo: '#9AA0C4' }) },
  { r: 'moletom', p: 'caio', roupa: roupa('moletom', '#FF8A3D', { baixo: 'calca', corBaixo: '#2B3050' }) },
  { r: 'jaqueta', p: 'leo', roupa: roupa('jaqueta', '#4DD0FF', { baixo: 'jeans', corBaixo: '#3E5BA8' }) },
  { r: 'camisa + calça', p: 'rafa', roupa: roupa('camisa', '#F4F5FF', { corCima2: '#7B5CFF', baixo: 'calca', corBaixo: '#2B3050' }) },
  { r: 'blazer', p: 'rafa', roupa: roupa('blazer', '#283272', { corCima2: '#F4F5FF', baixo: 'calca', corBaixo: '#283272' }) },
  { r: 'pijama', p: 'antonio', roupa: roupa('pijama', '#9AA0C4', { baixo: 'pijama', corBaixo: '#9AA0C4' }) },
  { r: 'bermuda', p: 'theo', roupa: roupa('camiseta', '#FFC83D', { baixo: 'bermuda', corBaixo: '#2EC4B6' }) },
  { r: 'regata · unidos', p: 'bia', roupa: roupa('regata', '#4DD0FF', { corCima2: '#F4F5FF', baixo: 'short', corBaixo: '#283272' }), a: U },
  { r: 'vestido · unidos', p: 'marina', roupa: roupa('vestido', '#FF6B7A', { corCima2: '#F4F5FF', baixo: 'saia', corBaixo: '#FF6B7A' }), a: U },
  { r: 'moletom · unidos', p: 'caio', roupa: roupa('moletom', '#FF8A3D', { baixo: 'calca', corBaixo: '#2B3050' }), a: U },
  { r: 'jeans · unidos', p: 'theo', roupa: roupa('camiseta', '#2EC4B6', { corCima2: '#F4F5FF', baixo: 'jeans', corBaixo: '#3E5BA8' }), a: U },
  { r: 'top · costas', p: 'lucia', roupa: roupa('top', '#B07BFF', { baixo: 'legging', corBaixo: '#283272' }), yaw: 3.0 },
  { r: 'moletom costas', p: 'caio', roupa: roupa('moletom', '#FF8A3D', { baixo: 'calca', corBaixo: '#2B3050' }), yaw: 3.0 },
  { r: 'blazer perfil', p: 'rafa', roupa: roupa('blazer', '#283272', { corCima2: '#F4F5FF', baixo: 'calca', corBaixo: '#283272' }), yaw: 1.57 },
  { r: 'gato · unidos', p: 'gato-listrado', a: { ...U, contexto: 'casa' } },
];

// a gola com a base do pescoço, de perto
const z = { modo: 'rosto' as const, zoom: 1.0 };
const GOLA: C[] = [
  { r: 'regata', p: 'bia', ...z },
  { r: 'regata 3/4', p: 'bia', yaw: 0.8, ...z },
  { r: 'regata costas', p: 'bia', yaw: 3.0, ...z },
  { r: 'camiseta', p: 'theo', a: { contexto: 'rua' }, ...z },
  { r: 'camisa', p: 'rafa', a: { contexto: 'trabalho' }, ...z },
  { r: 'moletom', p: 'caio', a: { contexto: 'casa' }, ...z },
  { r: 'forte', p: 'marina', a: { tronco: 'forte', contexto: 'rua' }, ...z },
  { r: 'vaca', p: 'vaca-malhada', a: { cabeca: 'theo' }, ...z },
];

// avatar: o círculo de 72 px (rosto) e o corpo pequeno
const AVATAR: C[] = [
  { r: 'Bia', p: 'bia', modo: 'rosto' },
  { r: 'Caio', p: 'caio', modo: 'rosto', a: { contexto: 'rua' } },
  { r: 'Lúcia', p: 'lucia', modo: 'rosto', a: { pernaE: 'protese' } },
  { r: 'Theo', p: 'theo', modo: 'rosto', a: { bracoD: 'robotico' } },
];

// comparação com o corpo humano (o mesmo gesto, a mesma cabeça)
const H = { corpo: 'humano' };
const COMPARA: C[] = [
  { r: 'humano acenar', p: 'celia', acao: 'acenar', t: 0.6, a: { ...H, contexto: 'casa' } },
  { r: 'seixo acenar', p: 'celia', acao: 'acenar', t: 0.6, a: { contexto: 'casa' } },
  { r: 'unidos acenar', p: 'celia', acao: 'acenar', t: 0.6, a: { ...U, contexto: 'casa' } },
  { r: 'unidos acenar fr', p: 'bia', acao: 'acenar', t: 0.6, yaw: 0, a: U },
  { r: 'humano bia', p: 'bia', acao: 'acenar', t: 0.6, a: H },
  { r: 'seixo bia', p: 'bia', acao: 'acenar', t: 0.6 },
  { r: 'seixo bia 3/4', p: 'bia', acao: 'acenar', t: 0.6, yaw: -0.6 },
  { r: 'humano parado', p: 'bia', a: H },
];

// onde corpo costuma quebrar: agachar, dançar, correr, rosca e gole, de frente e de perfil
const JUNTAS: C[] = [
  { r: 'agacha · unidos', p: 'theo', acao: 'pular', t: 0.3, yaw: 1.2, a: { ...U, contexto: 'rua' } },
  { r: 'agacha · forte', p: 'rafa', acao: 'pular', t: 0.3, yaw: 1.4, a: { ...U, tronco: 'forte', pernaE: 'forte', pernaD: 'forte' } },
  { r: 'aterrissa · prótese', p: 'bia', acao: 'pular', t: 1.08, yaw: 1.2, a: { ...U, pernaE: 'protese' } },
  { r: 'agacha · soltos', p: 'lucia', acao: 'pular', t: 0.3, yaw: 1.2, a: { pernaD: 'robotica' } },
  { r: 'dança · perfil', p: 'caio', acao: 'dancar', t: 0.3, yaw: 1.4, a: { ...U, bracoE: 'forte', bracoD: 'forte' } },
  { r: 'dança · frente', p: 'marina', acao: 'dancar', t: 0.55, yaw: 0, a: { ...U, tronco: 'forte', contexto: 'trabalho' } },
  { r: 'corre · perfil', p: 'leo', acao: 'correr', t: 0.4, yaw: 1.57, a: { ...U, contexto: 'rua', pernaD: 'robotica' } },
  { r: 'corre · soltos perfil', p: 'antonio', acao: 'correr', t: 0.4, yaw: 1.57, a: { pernaE: 'protese' } },
  { r: 'rosca · perfil', p: 'caio', acao: 'rosca', t: 0.95, yaw: -1.4, a: { ...U, bracoD: 'forte' } },
  { r: 'rosca · robô', p: 'theo', acao: 'rosca', t: 0.95, yaw: -0.6, a: { ...U, bracoD: 'robotico', tronco: 'forte' } },
  { r: 'gole · frente', p: 'marina', acao: 'beber', t: 1.53, yaw: 0.2, a: { ...U, tronco: 'forte' } },
  { r: 'gole · costas', p: 'theo', acao: 'beber', t: 1.53, yaw: 2.4, a: { ...U, bracoD: 'forte' } },
  { r: 'gole · forte solto', p: 'caio', acao: 'beber', t: 1.53, yaw: 0.7, a: { bracoD: 'forte', tronco: 'forte' } },
  { r: 'gole · forte unido', p: 'theo', acao: 'beber', t: 1.53, yaw: 0.7, a: { ...U, bracoD: 'forte' } },
  { r: 'subindo o copo', p: 'rafa', acao: 'beber', t: 0.35, yaw: 0.7, a: { ...U, bracoD: 'robotico', tronco: 'forte' } },
  { r: 'andar · robótica', p: 'marina', acao: 'andar', t: 0.55, yaw: 0.9, a: { pernaE: 'robotica', contexto: 'trabalho' } },
];

// qualquer cabeça, os três tamanhos e os enfeites da órbita no seixo
const CABECAS: C[] = [
  { r: 'abacate', p: 'bia', a: { cabeca: 'abacate' } },
  { r: 'brócolis · unidos', p: 'theo', a: { cabeca: 'brocolis', contexto: 'rua', ...U } },
  { r: 'abacate inteiro', p: 'caio', a: { cabeca: 'abacate-inteiro', tronco: 'forte' } },
  { r: 'vaca no Caio', p: 'caio', a: { cabeca: 'vaca-malhada', contexto: 'rua' } },
  { r: 'normal (4,0)', p: 'marina', a: { tamanho: '4.0', contexto: 'rua' } },
  { r: 'planeta (3,1)', p: 'marina', a: { tamanho: '3.1', contexto: 'rua' } },
  { r: 'anel e lua', p: 'lucia', a: { enfeite: 'lua', contexto: 'casa' } },
  { r: 'satélites', p: 'leo', a: { enfeite: 'orbita', satelites: '5', ...U } },
  { r: 'gato no gato', p: 'gato-malhado', a: { contexto: 'rua' } },
  { r: 'gato · trabalho', p: 'gato-liso', a: { contexto: 'trabalho', bracoE: 'robotico' } },
  { r: 'vaca caramelo casa', p: 'vaca-caramelo', a: { contexto: 'casa', ...U, pernaD: 'protese' } },
  { r: 'Léo · forte', p: 'leo', a: { tronco: 'forte', bracoD: 'forte', contexto: 'esporte' } },
];

// de perto: as peças soltas, o relógio, a mão robótica e a forte, o rabo, o fundo do unido
const PERTO: C[] = [
  { r: 'lâmina solta frente', p: 'lucia', a: { pernaE: 'protese' }, foco: 'ftL', h: 0.45, yaw: 0.0, dy: 0.06 },
  { r: 'lâmina solta perfil', p: 'lucia', a: { pernaE: 'protese' }, foco: 'ftL', h: 0.45, yaw: 1.57, dy: 0.06 },
  { r: 'haste solta 3/4', p: 'marina', a: { pernaD: 'protese', contexto: 'rua' }, foco: 'ftR', h: 0.5, yaw: -0.6, dy: 0.1 },
  { r: 'haste solta frente', p: 'antonio', a: { pernaD: 'protese', contexto: 'rua' }, foco: 'ftR', h: 0.5, yaw: 0.1, dy: 0.1 },
  { r: 'relógio solto', p: 'bia', foco: 'wrL', h: 0.35, yaw: 0.3 },
  { r: 'relógio na manga', p: 'bia', roupa: { cima: 'manga-longa', corCima: '#B07BFF', baixo: 'calca', corBaixo: '#283272', pulso: 'relogio' }, foco: 'wrL', h: 0.35, yaw: 0.3 },
  { r: 'mão robô solta', p: 'theo', a: { bracoD: 'robotico' }, foco: 'wrR', h: 0.35, yaw: -0.4 },
  { r: 'robô no copo', p: 'theo', a: { bracoD: 'robotico' }, acao: 'beber', t: 0.5, foco: 'wrR', h: 0.4, yaw: -0.9 },
  { r: 'mão forte solta', p: 'caio', a: { bracoE: 'forte' }, foco: 'wrL', h: 0.4, yaw: 0.5 },
  { r: 'tornozeleira forte', p: 'bia', a: { pernaD: 'forte' }, foco: 'ftR', h: 0.4, yaw: -0.3, dy: 0.05 },
  { r: 'rabo vaca costas', p: 'vaca-malhada', a: { cabeca: 'theo' }, foco: 'hips', h: 0.9, yaw: 2.6, dy: -0.15 },
  { r: 'fundo unido frente', p: 'marina', a: { ...U, contexto: 'trabalho' }, foco: 'hips', h: 0.6, yaw: 0.0 },
];

// o gole inteiro (subida e descida), de 3/4, de perfil e de frente; e o humano de referência
const GOLE: C[] = [
  ...[0.12, 0.2, 0.28, 0.4].map((t) => ({ r: `bia t ${t}`, p: 'bia', acao: 'beber', t, yaw: 0.8 })),
  ...[0.16, 0.24, 0.32, 2.7].map((t) => ({ r: `rafa forte t ${t}`, p: 'rafa', acao: 'beber', t, yaw: -1.57, a: { tronco: 'forte', bracoD: 'forte', bracoE: 'forte' } })),
  ...[0.16, 0.24, 0.32, 2.9].map((t) => ({ r: `theo unid. t ${t}`, p: 'theo', acao: 'beber', t, yaw: 0.0, a: { ...U } })),
  { r: 'robô t 0.24', p: 'theo', acao: 'beber', t: 0.24, yaw: 0.8, a: { bracoD: 'robotico' } },
  { r: 'saia t 0.24', p: 'celia', acao: 'beber', t: 0.24, yaw: 0.6, a: { contexto: 'casa' } },
  { r: 'forte unido t 0.3', p: 'rafa', acao: 'beber', t: 0.3, yaw: 0.8, a: { ...U, tronco: 'forte', bracoD: 'forte' } },
  { r: 'humano t 0.24', p: 'bia', acao: 'beber', t: 0.24, yaw: 0.8, a: { corpo: 'humano' } },
];

// a silhueta pequena (célula de 120 × 172)
const PEQ: C[] = [
  { r: '', p: 'bia' },
  { r: '', p: 'rafa', a: { tronco: 'forte', bracoD: 'forte', bracoE: 'forte', pernaD: 'forte', pernaE: 'forte' } },
  { r: '', p: 'theo', a: { bracoD: 'robotico', pernaE: 'robotica' } },
  { r: '', p: 'lucia', a: { pernaE: 'protese' } },
  { r: '', p: 'antonio', a: { pernaD: 'protese', contexto: 'rua' } },
  { r: '', p: 'caio', a: { bracoE: 'forte', pernaD: 'forte' } },
  { r: '', p: 'caio', a: { ...U, contexto: 'rua' } },
  { r: '', p: 'rafa', a: { ...U, tronco: 'forte', bracoD: 'forte', bracoE: 'forte', pernaD: 'forte', pernaE: 'forte' } },
  { r: '', p: 'theo', a: { ...U, bracoD: 'robotico', pernaE: 'robotica' } },
  { r: '', p: 'lucia', a: { ...U, pernaE: 'protese' } },
  { r: '', p: 'vaca-malhada', a: { cabeca: 'theo' } },
  { r: '', p: 'bia', a: { corpo: 'humano' } },
];

// acenar com a cabeça grande: a pose de hoje (A) e propostas pro anim.ts, testadas aqui. [shR.x, shR.z,
// elR.z, balanço]. Com o braço erguido, shR.x NEGATIVO joga o antebraço pra TRÁS (a mão some atrás da
// cabeça na 3/4); positivo traz a mão pra frente do plano do rosto
const ACENOS: Record<string, [number, number, number, number]> = {
  A: [-0.12, -2.45, -0.55, 0.42],
  B: [-0.12, -2.1, -0.95, 0.42],
  E: [0.3, -1.9, -1.2, 0.4],
  F: [0.35, -2.15, -0.9, 0.42],
};
const ACENAR: C[] = (['A', 'B', 'E', 'F'] as const).flatMap((k): C[] => [
  { r: `${k} seixo 3/4`, p: 'bia', acao: 'acenar', t: 0.6, yaw: 0.35, aceno: k },
  { r: `${k} seixo frente`, p: 'bia', acao: 'acenar', t: 0.17, yaw: 0, aceno: k },
  { r: `${k} unidos −0,6`, p: 'celia', acao: 'acenar', t: 0.52, yaw: -0.6, a: { ...U, contexto: 'casa' }, aceno: k },
  { r: `${k} humano 3/4`, p: 'bia', acao: 'acenar', t: 0.6, yaw: 0.35, a: { corpo: 'humano' }, aceno: k },
]);
const acenoOrig = M.ANIM.acenar;
function comAceno<T>(k: string | undefined, fn: () => T): T {
  if (!k || k === 'A') return fn();
  const [sx, sz, ez, ew] = ACENOS[k];
  M.ANIM.acenar = (t: number) => {
    const p = acenoOrig(t) as unknown as Record<string, unknown>;
    p.shR = [sx, 0, sz];
    p.elR = [0, 0, ez + ew * Math.sin(t * 9)];
    return p as unknown as M.Pose3D;
  };
  try {
    return fn();
  } finally {
    M.ANIM.acenar = acenoOrig;
  }
}

function monta(c: C) {
  if (c.roupa) {
    const l = comCorpo({ ...M.lookDoElenco(c.p, 'rua'), acab: 'polido' as const, orbita: true, ...c.roupa }, { ...pad, ...(c.a ?? {}) });
    return montaOrbita({ corpo: l, cabeca: { tipo: 'look', look: { ...l, corpoNovo: undefined } }, cabecas: 3.45, enfeite: 'nada', cor: '#7B5CFF' });
  }
  return v.monta(c.p, { ...pad, ...(c.enfeite ? { enfeite: c.enfeite } : {}), ...(c.a ?? {}) });
}

const _p = new THREE.Vector3();
const Folha =
  (LISTA: C[], cols: number, cw: number, ch: number): React.FC =>
  () => {
    const ref = useRef<HTMLCanvasElement>(null);
    const W = 16 * 2 + cols * cw + 8 * (cols - 1);
    const H = 12 + Math.ceil(LISTA.length / cols) * (ch + 10) + 2;
    useLayoutEffect(() => {
      const h = delayRender('seixo');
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
          comAceno(c.aceno, () => {
            const b = monta(c);
            const lixo: { dispose(): void }[] = [];
            if (c.assina) assinatura(b.cena, b.root, lixo);
            b.cena.add(sombra());
            b.anima('parado', 0);
            if (c.acao) b.anima(c.acao, 0);
            b.anima(c.acao ?? 'parado', c.t ?? 0.6);
            if (c.foco) {
              b.root.updateMatrixWorld(true);
              b.root.getObjectByName(c.foco)!.getWorldPosition(_p);
              _p.y += c.dy ?? 0;
              const fov = 24;
              const dist = (c.h ?? 0.6) / 2 / Math.tan(((fov / 2) * Math.PI) / 180);
              const yaw = c.yaw ?? 0,
                pitch = c.pitch ?? 0.08;
              cam.fov = fov;
              cam.aspect = cw / ch;
              cam.near = 0.02;
              cam.far = 40;
              cam.position.set(_p.x + Math.sin(yaw) * Math.cos(pitch) * dist, _p.y + Math.sin(pitch) * dist, _p.z + Math.cos(yaw) * Math.cos(pitch) * dist);
              cam.lookAt(_p);
              cam.updateProjectionMatrix();
              cam.updateMatrixWorld();
            } else enquadra(cam, b, { modo: c.modo ?? 'corpo', yaw: c.yaw ?? 0.35, pitch: 0.1, zoom: c.zoom ?? 1 }, cw / ch);
            b.prepara(ch * 2);
            r.setSize(cw * 2, ch * 2, false);
            r.render(b.cena, cam);
            g.drawImage(r.domElement, x, y, cw, ch);
            b.dispose();
            lixo.forEach((o) => o.dispose());
          });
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

// ---- a conta: a mão, o objeto e (no unido) o braço entram na pedra? Medido pela seção da própria malha,
// no laço inteiro de cada ação (o gole tem 3,4 s; as outras, 2,4)
type CfgN = { r: string; p: string; a?: Record<string, string>; roupa?: Partial<M.Look> };
const SAIA: Partial<M.Look> = { cima: 'blusa', corCima: '#FFC83D', baixo: 'saia', corBaixo: '#7B5CFF' };
const VESTIDO: Partial<M.Look> = { cima: 'vestido', corCima: '#FF6B7A', corCima2: '#F4F5FF', baixo: 'saia', corBaixo: '#FF6B7A' };
const CFG_N: CfgN[] = [
  { r: 'bia soltos', p: 'bia' },
  { r: 'rafa soltos forte', p: 'rafa', a: { tronco: 'forte', bracoD: 'forte', bracoE: 'forte' } },
  { r: 'theo soltos robo', p: 'theo', a: { bracoD: 'robotico' } },
  { r: 'celia soltos saia', p: 'celia', roupa: SAIA },
  { r: 'lucia soltos garrafa', p: 'lucia', a: { pernaE: 'protese' } },
  { r: 'theo unidos', p: 'theo', a: { ...U } },
  { r: 'rafa unidos forte', p: 'rafa', a: { ...U, tronco: 'forte', bracoD: 'forte', bracoE: 'forte' } },
  { r: 'lucia unidos robo', p: 'lucia', a: { ...U, bracoD: 'robotico' } },
  { r: 'marina unidos vestido', p: 'marina', roupa: VESTIDO, a: { ...U } },
];
const ACOES_N = ['parado', 'andar', 'correr', 'pular', 'rosca', 'beber', 'acenar', 'comemorar', 'dancar'];

function secoes(seixo: THREE.Mesh) {
  const pos = seixo.geometry.attributes.position;
  const rows = new Map<number, { y: number; rx: number; rz: number }>();
  const q = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    q.fromBufferAttribute(pos, i);
    const k = Math.round(q.y * 1e4);
    const row = rows.get(k) ?? { y: q.y, rx: 0, rz: 0 };
    row.rx = Math.max(row.rx, Math.abs(q.x));
    row.rz = Math.max(row.rz, Math.abs(q.z));
    rows.set(k, row);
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
const sob = (o: THREE.Object3D, no: THREE.Object3D) => {
  for (let n: THREE.Object3D | null = o; n; n = n.parent) if (n === no) return true;
  return false;
};
/** menor distância assinada (positivo = fora) de um conjunto de malhas até a pedra */
function folga(seixo: THREE.Mesh, sec: ReturnType<typeof secoes>, raiz: THREE.Object3D, pula: (o: THREE.Object3D) => boolean) {
  const inv = seixo.matrixWorld.clone().invert();
  const m = new THREE.Matrix4();
  const q = new THREE.Vector3();
  let min = Infinity;
  raiz.traverse((o) => {
    const ms = o as THREE.Mesh;
    if (!ms.isMesh || ms.userData.outline || !visivel(ms) || pula(ms)) return;
    m.multiplyMatrices(inv, ms.matrixWorld);
    const pos = ms.geometry.attributes.position;
    const passo = Math.max(1, Math.floor(pos.count / 80));
    for (let i = 0; i < pos.count; i += passo) {
      q.fromBufferAttribute(pos, i).applyMatrix4(m);
      const s = sec(q.y);
      if (!s) continue;
      const k = Math.sqrt((q.x / s.rx) ** 2 + (q.z / s.rz) ** 2);
      min = Math.min(min, (k - 1) * Math.min(s.rx, s.rz));
    }
  });
  return min;
}

const Num: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const hd = delayRender('seixo-num');
    const g = ref.current!.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 1400, 1500);
    g.fillStyle = '#111';
    g.font = '13px monospace';
    let y = 18;
    g.fillText('folga mínima ×100 (negativo = DENTRO da pedra) no laço inteiro · mão L/R · objeto L/R · braço L/R (unido)', 8, y);
    y += 18;
    for (const c of CFG_N) {
      for (const acao of ACOES_N) {
        const b = monta({ r: c.r, p: c.p, a: c.a, roupa: c.roupa });
        const seixo = b.root.getObjectByName('seixo') as THREE.Mesh;
        const sec = secoes(seixo);
        const res: Record<string, [number, number]> = {};
        const put = (k: string, val: number, t: number) => {
          if (!res[k] || val < res[k][0]) res[k] = [val, t];
        };
        b.anima('parado', 0);
        b.anima(acao, 0);
        const T = acao === 'beber' ? 3.4 : 2.4;
        for (let t = 0; t <= T; t += acao === 'beber' ? 0.04 : 0.08) {
          b.anima(acao, t);
          b.root.updateMatrixWorld(true);
          for (const S of ['L', 'R']) {
            const mao = b.root.getObjectByName('mao' + S)!;
            const porta = mao.children[3];
            put('mao' + S, folga(seixo, sec, mao, (o) => sob(o, porta)), t);
            put('obj' + S, folga(seixo, sec, porta, () => false), t);
            put('braco' + S, folga(seixo, sec, b.root.getObjectByName('sh' + S)!, (o) => sob(o, mao)), t);
          }
        }
        const f = (k: string) => (res[k] && Number.isFinite(res[k][0]) ? `${(res[k][0] * 100).toFixed(1).padStart(6)}@${res[k][1].toFixed(2)}` : '     -     ');
        const ruim = ['maoL', 'maoR', 'objL', 'objR'].some((k) => res[k] && res[k][0] < -0.004);
        g.fillStyle = ruim ? '#b4233e' : '#111';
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

// ---- depuração do gole: o alvo que o IK recebe (depois do empurrão) × onde o punho e o copo terminam
const DbgGole: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const hd = delayRender('seixo-dbg');
    const g = ref.current!.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 1400, 1200);
    g.fillStyle = '#111';
    g.font = '13px monospace';
    let y = 18;
    const linha = (s: string) => {
      g.fillText(s, 8, y);
      y += 15;
    };
    for (const c of [CFG_N[0], CFG_N[1]]) {
      const b = monta({ r: c.r, p: c.p, a: c.a });
      const spine = b.root.getObjectByName('spine')!;
      const seixo = b.root.getObjectByName('seixo') as THREE.Mesh;
      const sec = secoes(seixo);
      const w2l = spine.worldToLocal;
      const cru = (v: THREE.Vector3) => THREE.Object3D.prototype.worldToLocal.call(spine, v);
      let ent = new THREE.Vector3(),
        sai = new THREE.Vector3();
      spine.worldToLocal = (v: THREE.Vector3) => {
        ent = cru(v.clone());
        const r = w2l.call(spine, v);
        sai = r.clone();
        return r;
      };
      b.anima('parado', 0);
      b.anima('beber', 0);
      linha(`${c.r}: t | alvo IK empurrado ← sem empurrão (espinha) | punho final | copo (porta) | seção da pedra no y do punho (rx, rz) | folga mão/copo`);
      const ts = [0.08, 0.12, 0.16, 0.2, 0.24, 0.28, 0.32, 0.36, 0.44, 2.6, 2.68, 2.76, 2.84, 2.92, 3.0, 3.08];
      for (const t of ts) {
        b.anima('beber', t);
        b.root.updateMatrixWorld(true);
        const mao = b.root.getObjectByName('maoR')!;
        const porta = mao.children[3];
        const pu = cru(new THREE.Vector3(-0.024 - 0.058 * 0.32, -0.082 - 0.058 * 0.62, 0).applyMatrix4(mao.matrixWorld));
        const po = cru(porta.getWorldPosition(new THREE.Vector3()));
        const s = sec(pu.y);
        const fm = folga(seixo, sec, mao, (o) => sob(o, porta));
        const fo = folga(seixo, sec, porta, () => false);
        const f3 = (q: THREE.Vector3) => `(${q.x.toFixed(3)},${q.y.toFixed(3)},${q.z.toFixed(3)})`;
        linha(`  ${t.toFixed(2)} | ${f3(sai)} ← ${f3(ent)} | ${f3(pu)} | ${f3(po)} | ${s ? `${s.rx.toFixed(3)},${s.rz.toFixed(3)}` : '-'} | ${(fm * 100).toFixed(1)} / ${(fo * 100).toFixed(1)}`);
      }
      b.dispose();
      y += 10;
    }
    continueRender(hd);
  }, []);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={1400} height={1200} />
    </AbsoluteFill>
  );
};

const dims = (n: number, cols: number, cw: number, ch: number) => ({ W: 16 * 2 + cols * cw + 8 * (cols - 1), H: 12 + Math.ceil(n / cols) * (ch + 10) + 2 });
const FOLHAS: [string, C[], number, number, number][] = [
  ['Vitrine', VITRINE, 4, 258, 372],
  ['Acoes', ACOES, 4, 258, 372],
  ['PecasSoltos', pecas('soltos'), 4, 258, 372],
  ['PecasUnidos', pecas('unidos'), 4, 258, 372],
  ['Roupas', ROUPAS, 4, 258, 372],
  ['Gola', GOLA, 4, 258, 372],
  ['Avatar', AVATAR, 4, 258, 372],
  ['Compara', COMPARA, 4, 258, 372],
  ['Juntas', JUNTAS, 4, 258, 372],
  ['Cabecas', CABECAS, 4, 258, 372],
  ['Perto', PERTO, 4, 258, 372],
  ['Gole', GOLE, 4, 258, 372],
  ['Peq', PEQ, 6, 120, 172],
  ['Acenar', ACENAR, 4, 258, 372],
  ['Assinatura', ASSINA, 4, 258, 372],
];
registerRoot(() => (
  <>
    {FOLHAS.map(([id, l, cols, cw, ch]) => {
      const d = dims(l.length, cols, cw, ch);
      return <Composition key={id} id={id} component={Folha(l, cols, cw, ch)} width={d.W} height={d.H} fps={30} durationInFrames={1} />;
    })}
    <Composition id="Num" component={Num} width={1400} height={1500} fps={30} durationInFrames={1} />
    <Composition id="DbgGole" component={DbgGole} width={1400} height={1200} fps={30} durationInFrames={1} />
  </>
));
