// Folhas de conferência dos ACESSÓRIOS DA CABEÇA (25/11/2026; não vão pra página):
//  - AntesDepoisBone: o boné do Caio (rua) na v5 congelada × agora, em corpo inteiro, close de frente,
//    3/4 e costas (o regulador) e no avatar de 72 px.
//  - Acessorios: todos os chapéus, os 3 óculos e os 2 brincos no "depois", em pessoas e cabelos
//    diferentes (inclui cabelo volumoso sob o chapéu), e a fileira de avatares de 72 px.
//  - Perto: óculos e brincos bem de perto. Custo: triângulos e textura de cada acessório (medidos).
//  - Consertos: um close por defeito da revisão visual da v6 (o número é o da lista [CABECA]).
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot } from 'remotion';
import * as THREE from 'three';
import '../fonts';
import { enquadra, sombra } from '../b3d-demo/enquadra';
import type { BonecoDemo } from '../b3d-demo/contrato';
import { variante as antes } from '../b3d-orbita-v5/demo';
import { comCorpo, variante as depois } from './demo';
import * as M from './motor';
import * as M5 from '../b3d-orbita-v5/motor';
import { montaOrbita } from './orbita';

type Vista = 'corpo' | 'frente' | 'tres4' | 'perfil' | 'costas' | 'avatar';
type Cel = { r?: string; mk: () => BonecoDemo; vista: Vista; yaw?: number; expr?: string; t?: number; kH?: number; dy?: number };
type Ret = { x: number; y: number; w: number; h: number; c: Cel };
type Texto = { x: number; y: number; s: string; tam?: number; cor?: string };

const YAW: Record<Vista, number> = { corpo: 0.35, frente: 0, tres4: 0.75, perfil: 1.5, costas: Math.PI - 0.42, avatar: 0.28 };
const AJ = { corpo: 'pecas', membros: 'soltos', torso: 'inteiro', cabeca: '_', tamanho: '3.45', enfeite: 'nada', contexto: 'esporte' };

/** a cabeça que aparece (a do corpo fica invisível: é só o alvo do gole) */
function cabecaVisivel(b: BonecoDemo): THREE.Object3D {
  let achou: THREE.Object3D | null = null;
  b.cena.traverse((o) => {
    if (achou || o.name !== 'head') return;
    for (let n: THREE.Object3D | null = o; n; n = n.parent) if (!n.visible) return;
    achou = o;
  });
  if (!achou) throw new Error('sem cabeça visível');
  return achou;
}

/** câmera no crânio: `kH` = altura do quadro em crânios; `dy` = desloca o alvo (fração do crânio) */
function camCabeca(cam: THREE.PerspectiveCamera, b: BonecoDemo, yaw: number, aspect: number, kH: number, dy: number, pitch = 0.1) {
  const head = cabecaVisivel(b);
  const cr = head.getObjectByName('cranio') ?? head;
  const box = new THREE.Box3().setFromObject(cr);
  const c = box.getCenter(new THREE.Vector3());
  const hy = box.max.y - box.min.y;
  c.y += hy * dy;
  const fov = 24;
  const t = Math.tan(((fov / 2) * Math.PI) / 180);
  const h = hy * kH;
  const dist = Math.max(h / 2, h / 2 / aspect) / t;
  cam.fov = fov;
  cam.aspect = aspect;
  cam.near = 0.02;
  cam.far = 40;
  cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * dist, c.y + Math.sin(pitch) * dist, c.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  cam.lookAt(c);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

const Folha =
  (RET: Ret[], TXT: Texto[], W: number, H: number): React.FC =>
  () => {
    const ref = useRef<HTMLCanvasElement>(null);
    useLayoutEffect(() => {
      const hd = delayRender('detalhe-cabeca');
      const g = ref.current!.getContext('2d')!;
      g.fillStyle = '#17143a';
      g.fillRect(0, 0, W, H);
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.setPixelRatio(1);
      r.setClearColor(0, 0);
      const cam = new THREE.PerspectiveCamera();
      for (const { x, y, w, h, c } of RET) {
        const av = c.vista === 'avatar';
        if (!av) {
          g.fillStyle = '#efeaff';
          g.fillRect(x, y, w, h);
        }
        try {
          const b = c.mk();
          if (c.vista === 'corpo') b.cena.add(sombra());
          if (c.expr) b.expressao?.(c.expr);
          b.anima('parado', 0);
          b.anima('parado', c.t ?? 0.6);
          const yaw = c.yaw ?? YAW[c.vista];
          if (c.vista === 'corpo') enquadra(cam, b, { modo: 'corpo', yaw, pitch: 0.1, zoom: 1 }, w / h);
          else if (av) camCabeca(cam, b, yaw, 1, 2.35, -0.16, 0.06);
          else camCabeca(cam, b, yaw, w / h, c.kH ?? 1.95, c.dy ?? 0.07);
          if (av) {
            // o avatar do app: 72 px num círculo, renderizado a 2× (tela retina) e mostrado a 1× e a 2×
            const P = 144;
            b.prepara(P);
            r.setSize(P, P, false);
            r.render(b.cena, cam);
            for (const [ox, s] of [
              [x, 72],
              [x + 86, 144],
            ] as const) {
              const oy = y + (144 - s) / 2;
              g.save();
              g.beginPath();
              g.arc(ox + s / 2, oy + s / 2, s / 2, 0, Math.PI * 2);
              g.clip();
              g.fillStyle = '#3b2f86';
              g.fillRect(ox, oy, s, s);
              g.drawImage(r.domElement, ox, oy, s, s);
              g.restore();
            }
          } else {
            b.prepara(h * 2);
            r.setSize(w * 2, h * 2, false);
            r.render(b.cena, cam);
            g.drawImage(r.domElement, x, y, w, h);
          }
          b.dispose();
        } catch (e) {
          g.fillStyle = '#b4233e';
          g.font = '700 14px sans-serif';
          g.fillText(String((e as Error).message).slice(0, 40), x + 6, y + 24);
          console.error(e);
        }
        if (c.r) {
          g.fillStyle = av ? '#efeaff' : '#2b2350';
          g.font = '800 16px Manrope, sans-serif';
          g.fillText(c.r, av ? x : x + 8, av ? y + 144 + 18 : y + h - 10);
        }
      }
      for (const t of TXT) {
        g.fillStyle = t.cor ?? '#efeaff';
        g.font = `800 ${t.tam ?? 20}px Manrope, sans-serif`;
        g.fillText(t.s, t.x, t.y);
      }
      r.dispose();
      continueRender(hd);
    }, []);
    return (
      <AbsoluteFill>
        <canvas ref={ref} width={W} height={H} />
      </AbsoluteFill>
    );
  };

// ------------------------------------------------------------------ antes × depois: o boné do Caio
const RUA = { ...AJ, contexto: 'rua' };
const caioAntes = () => antes.monta('caio', RUA);
const caioDepois = () => depois.monta('caio', RUA);

function antesDepois(): { RET: Ret[]; TXT: Texto[]; H: number } {
  const W = 1080,
    m = 16,
    gap = 12,
    cw = (W - 2 * m - gap) / 2;
  const linhas: { v: Vista; h: number; r: string }[] = [
    { v: 'corpo', h: 620, r: 'corpo inteiro' },
    { v: 'frente', h: 470, r: 'close de frente' },
    { v: 'tres4', h: 470, r: 'close 3/4' },
    { v: 'costas', h: 470, r: 'costas (o regulador)' },
    { v: 'avatar', h: 172, r: 'avatar 72 px · e a 2×' },
  ];
  const RET: Ret[] = [];
  const TXT: Texto[] = [
    { x: m + 8, y: 40, s: 'ANTES · v5 (ontem)', tam: 24 },
    { x: m + cw + gap + 8, y: 40, s: 'DEPOIS · v6 (detalhe)', tam: 24, cor: '#ffd768' },
  ];
  let y = 58;
  for (const L of linhas) {
    RET.push({ x: m, y, w: cw, h: L.h, c: { r: L.r, mk: caioAntes, vista: L.v } });
    RET.push({ x: m + cw + gap, y, w: cw, h: L.h, c: { r: L.r, mk: caioDepois, vista: L.v } });
    y += L.h + gap + (L.v === 'avatar' ? 14 : 0);
  }
  return { RET, TXT, H: y + 4 };
}

// ------------------------------------------------------------------ todos os acessórios (depois)
/** monta o look direto: qualquer pessoa, qualquer cabelo, qualquer acessório */
const com =
  (p: string, ctx: string, over: Partial<M.Look>): (() => BonecoDemo) =>
  () => {
    const l: M.Look = { ...M.lookDoElenco(p, ctx as 'rua'), acab: 'polido', orbita: true, ...over };
    return montaOrbita({ corpo: comCorpo(l, AJ), cabeca: { tipo: 'look', look: l }, cabecas: 3.45, enfeite: 'nada', cor: '#7B5CFF' });
  };

type Item = { r: string; mk: () => BonecoDemo; expr?: string; vistas?: Vista[]; kH?: number };
const ITENS: Item[] = [
  { r: 'boné · Caio (fade)', mk: com('caio', 'rua', {}) },
  { r: 'boné · Lúcia (black)', mk: com('lucia', 'rua', { cabeca: 'bone', cabelo: 'black', corChapeu: '#2EC4B6' }) },
  { r: 'gorro · Bia (tranças)', mk: com('bia', 'rua', { cabeca: 'gorro', corChapeu: '#FF6B7A' }) },
  { r: 'gorro · Theo (ondulado)', mk: com('theo', 'casa', { cabeca: 'gorro', corChapeu: '#3E5BA8' }) },
  { r: 'chapéu · Lúcia (black)', mk: com('lucia', 'rua', { cabeca: 'chapeu', cabelo: 'black', corChapeu: '#E9D8B8' }) },
  { r: 'chapéu · Marina (chanel)', mk: com('marina', 'rua', { cabeca: 'chapeu', corChapeu: '#B07BFF' }) },
  { r: 'chapéu · Marina (longo)', mk: com('marina', 'casa', { cabeca: 'chapeu', cabelo: 'longo', corChapeu: '#3E5BA8' }) },
  { r: 'faixa · Bia (tranças)', mk: com('bia', 'esporte', {}) },
  { r: 'faixa · Lúcia (cacheado)', mk: com('lucia', 'esporte', { cabeca: 'faixa', corChapeu: '#FFC83D' }) },
  { r: 'fone · Caio (fade)', mk: com('caio', 'esporte', {}) },
  { r: 'fone · Marina (chanel)', mk: com('marina', 'rua', { cabeca: 'fone', corChapeu: '#7B5CFF' }) },
  { r: 'fone · Lúcia (black)', mk: com('lucia', 'esporte', { cabeca: 'fone', cabelo: 'black', corChapeu: '#2EC4B6' }), kH: 2.5 },
  { r: 'óculos redondo · Célia', mk: com('celia', 'rua', {}) },
  { r: 'óculos quadrado · Rafa', mk: com('rafa', 'rua', { oculos: 'quadrado' }) },
  { r: 'óculos de sol · Marina feliz', mk: com('marina', 'rua', { oculos: 'sol' }), expr: 'feliz' },
  { r: 'óculos de sol · Theo surpreso', mk: com('theo', 'rua', { oculos: 'sol' }), expr: 'surpreso' },
  { r: 'sol + boné · Léo', mk: com('leo', 'rua', { oculos: 'sol' }) },
  { r: 'argola · Bia', mk: com('bia', 'rua', {}) },
  { r: 'ponto · Caio', mk: com('caio', 'trabalho', { brinco: 'ponto', cabeca: 'nada' }) },
  { r: 'ponto · Antônio', mk: com('antonio', 'casa', { brinco: 'ponto', oculos: 'nada' }) },
  { r: 'faixa · Lúcia (black)', mk: com('lucia', 'esporte', { cabeca: 'faixa', cabelo: 'black', corChapeu: '#2EC4B6' }) },
];

function acessorios(): { RET: Ret[]; TXT: Texto[]; H: number } {
  const W = 1080,
    m = 16,
    gap = 8,
    cols = 4,
    cw = Math.floor((W - 2 * m - gap * (cols - 1)) / cols),
    ch = 300;
  const cels: Cel[] = [];
  for (const it of ITENS) for (const v of it.vistas ?? (['tres4', 'frente'] as Vista[])) cels.push({ r: v === 'tres4' ? it.r : '', mk: it.mk, vista: v, expr: it.expr, kH: it.kH });
  const RET: Ret[] = cels.map((c, i) => ({ x: m + (i % cols) * (cw + gap), y: 12 + Math.floor(i / cols) * (ch + gap), w: cw, h: ch, c }));
  let y = 12 + Math.ceil(cels.length / cols) * (ch + gap) + 30;
  const TXT: Texto[] = [{ x: m, y: y - 8, s: 'no avatar de 72 px (1× e 2×)', tam: 18 }];
  // avatares: 3 por linha (cada um ocupa 72 + 14 + 144)
  const aw = 250,
    porLinha = 4;
  ITENS.forEach((it, i) => {
    RET.push({ x: m + (i % porLinha) * (aw + 14), y: y + Math.floor(i / porLinha) * 186, w: 230, h: 144, c: { r: it.r.split(' · ')[0], mk: it.mk, vista: 'avatar', expr: it.expr } });
  });
  y += Math.ceil(ITENS.length / porLinha) * 186;
  return { RET, TXT, H: y + 8 };
}

// ------------------------------------------------------------------ de perto: óculos e brincos (o miúdo)
const PERTO: Cel[] = [
  { r: 'redondo 3/4 · plaqueta, lente', mk: com('celia', 'rua', {}), vista: 'tres4', kH: 1.15, dy: -0.05 },
  { r: 'quadrado 3/4', mk: com('rafa', 'rua', { oculos: 'quadrado' }), vista: 'tres4', kH: 1.15, dy: -0.05 },
  { r: 'sol · surpreso', mk: com('theo', 'rua', { oculos: 'sol' }), vista: 'frente', expr: 'surpreso', kH: 1.15, dy: -0.05 },
  { r: 'sol · feliz 3/4', mk: com('marina', 'rua', { oculos: 'sol' }), vista: 'tres4', expr: 'feliz', kH: 1.15, dy: -0.05 },
  { r: 'sol · pele escura, feliz', mk: com('bia', 'rua', { oculos: 'sol' }), vista: 'frente', expr: 'feliz', kH: 1.15, dy: -0.05 },
  { r: 'argola · Bia', mk: com('bia', 'rua', {}), vista: 'tres4', yaw: 0.35, kH: 1.25, dy: -0.2 },
  { r: 'ponto · Caio', mk: com('caio', 'trabalho', { brinco: 'ponto', cabeca: 'nada' }), vista: 'perfil', kH: 1.15, dy: -0.2 },
  { r: 'ponto · Marina (coque)', mk: com('marina', 'trabalho', { brinco: 'ponto', cabelo: 'coque' }), vista: 'tres4', yaw: 1.1, kH: 1.15, dy: -0.2 },
];
const PA = PERTO.map((c, i) => ({ x: 16 + (i % 2) * 528, y: 12 + Math.floor(i / 2) * 440, w: 520, h: 430, c }));
const PH = 12 + Math.ceil(PERTO.length / 2) * 440;

// ------------------------------------------------------------------ consertos: cada defeito da revisão (o número é o da lista [CABECA])
const CONS: Cel[] = [
  { r: '#1 chapéu × chanel', mk: com('marina', 'rua', { cabeca: 'chapeu', corChapeu: '#B07BFF' }), vista: 'tres4', kH: 1.5 },
  { r: '#1 chapéu × longo (outro lado)', mk: com('marina', 'rua', { cabeca: 'chapeu', cabelo: 'longo', corChapeu: '#B07BFF' }), vista: 'tres4', yaw: -0.75, kH: 1.5 },
  { r: '#2 laço creme · bege', mk: com('lucia', 'rua', { cabeca: 'chapeu', cabelo: 'black', corChapeu: '#E9D8B8' }), vista: 'tres4', kH: 1.7 },
  { r: '#3 faixa × cacheado', mk: com('lucia', 'esporte', { cabeca: 'faixa', corChapeu: '#FFC83D' }), vista: 'frente', kH: 1.9 },
  { r: '#3 faixa × cacheado 3/4', mk: com('lucia', 'esporte', { cabeca: 'faixa', corChapeu: '#FFC83D' }), vista: 'tres4', kH: 1.9 },
  { r: '#14 faixa × black (brilho)', mk: com('lucia', 'esporte', { cabeca: 'faixa', cabelo: 'black', corChapeu: '#2EC4B6' }), vista: 'frente', kH: 1.9 },
  { r: '#7 fone encosta no fade', mk: com('caio', 'esporte', {}), vista: 'frente', kH: 1.6 },
  { r: '#7 fone 3/4', mk: com('caio', 'esporte', {}), vista: 'tres4', kH: 1.6 },
  { r: '#7 fone × black', mk: com('lucia', 'rua', { cabeca: 'fone', cabelo: 'black', corChapeu: '#2EC4B6' }), vista: 'frente', kH: 2.5 },
  { r: '#6 sol · surpreso', mk: com('theo', 'rua', { oculos: 'sol' }), vista: 'frente', expr: 'surpreso', kH: 1.5 },
  { r: '#4 #5 #15 redondo', mk: com('celia', 'rua', {}), vista: 'tres4', kH: 1.5 },
  { r: '#4 #15 quadrado', mk: com('rafa', 'rua', { oculos: 'quadrado' }), vista: 'tres4', kH: 1.5 },
  { r: '#8 #9 brilho, fivela', mk: caioDepois, vista: 'costas', kH: 1.6 },
  { r: '#10 aba × sobrancelha', mk: caioDepois, vista: 'frente', kH: 1.6 },
  { r: '#11 baixo da aba', mk: caioDepois, vista: 'tres4', kH: 1.6 },
  { r: '#12 ponto × tufo', mk: com('antonio', 'casa', { brinco: 'ponto', oculos: 'nada' }), vista: 'tres4', kH: 1.4, dy: -0.1 },
  { r: '#13 argola × puff', mk: com('lucia', 'rua', { cabeca: 'bone', cabelo: 'black', corChapeu: '#2EC4B6' }), vista: 'tres4', kH: 1.7 },
  { r: '#6 sol + boné', mk: com('leo', 'rua', { oculos: 'sol' }), vista: 'frente', kH: 1.5 },
];
const CA: Ret[] = CONS.map((c, i) => ({ x: 8 + (i % 3) * 358, y: 8 + Math.floor(i / 3) * 338, w: 350, h: 330, c }));
const CAV = [CONS[9], CONS[17], { ...CONS[9], r: 'sol · feliz', mk: com('marina', 'rua', { oculos: 'sol' }), expr: 'feliz' }, CONS[3], CONS[6], CONS[10], CONS[8], CONS[0]];
const yAv = 8 + Math.ceil(CONS.length / 3) * 338 + 28;
CAV.forEach((c, i) => CA.push({ x: 8 + (i % 4) * 266, y: yAv + Math.floor(i / 4) * 186, w: 230, h: 144, c: { ...c, vista: 'avatar', r: c.r!.replace(/#\d+\s*/g, '') } }));
const CH = yAv + 2 * 186 + 8;

// ------------------------------------------------------------------ custo: triângulos e textura por acessório
type Conta = { tri: number; ol: number; px: number };
function conta(o: THREE.Object3D): Conta {
  let tri = 0,
    ol = 0;
  const tex = new Set<THREE.Texture>();
  o.traverse((n) => {
    const m = n as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry;
    const t = (g.index ? g.index.count : g.attributes.position.count) / 3;
    if (n.userData.outline) ol += t;
    else tri += t;
    const map = (m.material as THREE.MeshBasicMaterial).map;
    if (map) tex.add(map);
  });
  let px = 0;
  tex.forEach((t) => {
    const im = t.image as { width: number; height: number };
    px += im.width * im.height;
  });
  return { tri, ol, px };
}
const ITENS_CUSTO: [string, keyof M.Look, string][] = [
  ['boné', 'cabeca', 'bone'],
  ['gorro', 'cabeca', 'gorro'],
  ['chapéu', 'cabeca', 'chapeu'],
  ['faixa', 'cabeca', 'faixa'],
  ['fone', 'cabeca', 'fone'],
  ['óculos redondo', 'oculos', 'redondo'],
  ['óculos quadrado', 'oculos', 'quadrado'],
  ['óculos de sol', 'oculos', 'sol'],
  ['brinco ponto', 'brinco', 'ponto'],
  ['brinco argola', 'brinco', 'argola'],
];
const Custo: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const hd = delayRender('custo');
    const g = ref.current!.getContext('2d')!;
    g.fillStyle = '#17143a';
    g.fillRect(0, 0, 1080, 520);
    const base = { cabelo: 'calvo', cabeca: 'nada', oculos: 'nada', brinco: 'nada', barba: 'nada' as const, acab: 'polido' as const, orbita: true };
    const mede = (v6: boolean, over: Partial<M.Look>) => {
      const l = { ...(v6 ? M.lookDoElenco('leo', 'rua') : M5.lookDoElenco('leo', 'rua')), ...base, ...over } as M.Look;
      const b = v6 ? M.criaBoneco(l) : M5.criaBoneco(l as M5.Look);
      const c = conta(b.rig.head);
      b.dispose();
      return c;
    };
    const b5 = mede(false, {}),
      b6 = mede(true, {});
    g.fillStyle = '#efeaff';
    g.font = '800 20px Manrope, sans-serif';
    g.fillText('custo só do acessório (cabeça careca; contorno à parte; textura em px²)', 20, 34);
    g.font = '700 17px Manrope, sans-serif';
    const cols = [20, 250, 430, 610, 700, 880];
    ['acessório', 'antes tri (+ol)', 'depois tri (+ol)', '×', 'textura antes', 'textura depois'].forEach((t, i) => g.fillText(t, cols[i], 70));
    ITENS_CUSTO.forEach(([nome, campo, id], i) => {
      const a = mede(false, { [campo]: id }),
        d = mede(true, { [campo]: id });
      const ta = a.tri - b5.tri,
        oa = a.ol - b5.ol,
        td = d.tri - b6.tri,
        od = d.ol - b6.ol;
      const y = 104 + i * 38;
      const k = (td + od) / Math.max(1, ta + oa);
      const kpx = (n: number) => (n <= 0 ? '0' : n >= 1024 * 1024 ? (n / 1048576).toFixed(2) + ' M' : Math.round(n / 1024) + ' k');
      g.fillStyle = k > 2.2 ? '#ffb3a0' : '#efeaff';
      [nome + (id === 'sol' ? ' (não existia)' : ''), `${ta} (+${oa})`, `${td} (+${od})`, k.toFixed(2) + '×', kpx(a.px - b5.px), kpx(d.px - b6.px)].forEach((t, j) => g.fillText(t, cols[j], y));
    });
    continueRender(hd);
  }, []);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={1080} height={520} />
    </AbsoluteFill>
  );
};

const AD = antesDepois();
const AC = acessorios();
const AntesDepoisBone = Folha(AD.RET, AD.TXT, 1080, AD.H);
const Acessorios = Folha(AC.RET, AC.TXT, 1080, AC.H);
const Perto = Folha(PA, [], 1080, PH);
const Consertos = Folha(CA, [{ x: 12, y: yAv - 8, s: 'no avatar de 72 px (1× e 2×)', tam: 18 }], 1080, CH);
registerRoot(() => (
  <>
    <Composition id="AntesDepoisBone" component={AntesDepoisBone} width={1080} height={AD.H} fps={30} durationInFrames={1} />
    <Composition id="Acessorios" component={Acessorios} width={1080} height={AC.H} fps={30} durationInFrames={1} />
    <Composition id="Perto" component={Perto} width={1080} height={PH} fps={30} durationInFrames={1} />
    <Composition id="Custo" component={Custo} width={1080} height={520} fps={30} durationInFrames={1} />
    <Composition id="Consertos" component={Consertos} width={1080} height={CH} fps={30} durationInFrames={1} />
  </>
));
