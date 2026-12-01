// Ponte 2D → 3D, parte 4: o DESENHO. Junta tudo num quadro: a pessoa vira um boneco 3D (cache por
// look), a pose 2D vira Pose3D (conversor), as peças vão pra mão (segura), o corpo de vidro troca os
// materiais (só neste render), e uma câmera ORTOGRÁFICA de frente, ajustada à região do SVG em
// unidades do boneco, renderiza no WebGLRenderer compartilhado. O resultado é copiado (drawImage, sem
// codificar PNG) pro <canvas> que o estilo põe num <foreignObject> do SVG — o quadro sai no mesmo
// commit do React, sem delayRender.
//
// Determinismo: nada depende do quadro anterior. Os caches (bonecos, medidas, cenas, materiais de
// vidro) só guardam o que é função do look; a pose e o vidro são reaplicados a cada quadro.
import * as THREE from 'three';
import { ao, type Humor, type Juntas, type P, type Proporcao } from '../../boneco/esqueleto';
import type { Pessoa, Roupa } from '../../boneco/elenco';
import { converte, ladoDe, refinaDeLado, type Lado, type Pega } from './conversor';
import { lookDaCena } from './look';
import { U, medidas3D, poseZero, propDeMedidas, type Medidas3D } from './medidas';
import { PEGADAS, RECORTE, cena, criaBoneco, lookDoElenco, posa, poseRepouso, renderiza, segura, type Boneco, type Look, type Prop } from './motorAtivo';

// ------------------------------------------------------------------ caches

const BONECOS = new Map<string, Boneco>();
const MAX_BONECOS = 12;
export function bonecoDe(look: Look): Boneco {
  const k = JSON.stringify(look);
  const b0 = BONECOS.get(k);
  if (b0) {
    BONECOS.delete(k);
    BONECOS.set(k, b0);
    return b0;
  }
  const b = criaBoneco(look);
  BONECOS.set(k, b);
  if (BONECOS.size > MAX_BONECOS) {
    const [kv, bv] = BONECOS.entries().next().value as [string, Boneco];
    BONECOS.delete(kv);
    PALCOS.delete(bv);
    bv.dispose();
  }
  return b;
}

/**
 * A abdução automática do motor: ele SOMA ao z de shL (e subtrai do shR) um ângulo que depende do
 * corpo e da roupa (o braço pendurado não entra na barriga nem na saia). A conversão já calcula o
 * braço exato do desenho 2D, então a ponte desconta esse ângulo antes de posar. Medido uma vez por
 * boneco: com a pose zerada, o que sobra no z do ombro é a abdução.
 */
const ABD = new WeakMap<Boneco, number>();
function abdDe(b: Boneco): number {
  let a = ABD.get(b);
  if (a === undefined) {
    posa(b, poseZero(), 0);
    a = b.rig.shL.rotation.z;
    ABD.set(b, a);
  }
  return a;
}

const MEDIDAS = new Map<string, { m: Medidas3D; prop: Proporcao }>();
/** As medidas do boneco 3D da pessoa (em pé, juntas zeradas) e a Proporcao 2D que sai delas. */
export function medidasDaPessoa(p: Pessoa): { m: Medidas3D; prop: Proporcao } {
  let x = MEDIDAS.get(p.id);
  if (!x) {
    const b = criaBoneco(lookDoElenco(p.id));
    const m = medidas3D(b);
    b.dispose();
    x = { m, prop: propDeMedidas(m) };
    MEDIDAS.set(p.id, x);
  }
  return x;
}

/**
 * A LUZ DO LUGAR. O 2D é chapado (a luz do quadro é a do fundo); o 3D tem volume, e com a luz neutra
 * de sempre o boneco ficava "colado" em cima do fundo. Três climas, tirados da paleta dos fundos do
 * molde: `quente` (o parque, com o céu de pôr do sol: contraluz laranja e chave morna), `frio` (a
 * academia e a rua, de noite ou de cidade: a luz `noite` do motor, recorte azul) e o neutro (casa,
 * cozinha, escritório: a luz do estilo). O recorte do toon (RECORTE, o brilho da borda) vai junto.
 */
export type Clima = '' | 'quente' | 'frio';
export const climaDe = (lugar?: string, hora?: string): Clima =>
  lugar === 'parque' || lugar === 'praia' ? 'quente' : lugar === 'academia' || lugar === 'cidade' || (hora === 'noite' && lugar !== 'casa' && lugar !== 'escritorio' && lugar !== 'cozinha') ? 'frio' : '';
const RECORTE_CLIMA: Record<Clima, { cor: string; k: number } | null> = {
  '': null,
  quente: { cor: '#ffb070', k: 0.85 },
  frio: { cor: '#8cc8ff', k: 0.75 },
};

type Palco = { sc: THREE.Scene; luzes: { l: THREE.Object3D; x: number }[] };
const PALCOS = new Map<Boneco, Map<string, Palco>>();
function palcoDe(b: Boneco, clima: Clima): Palco {
  let porLuz = PALCOS.get(b);
  if (!porLuz) PALCOS.set(b, (porLuz = new Map()));
  let p = porLuz.get(clima);
  if (!p) {
    const sc = cena(b, clima === 'frio' ? { luz: 'noite' } : {});
    const luzes: Palco['luzes'] = [];
    sc.traverse((o) => {
      const d = o as THREE.DirectionalLight;
      if (d.isDirectionalLight) {
        luzes.push({ l: o, x: o.position.x });
        // a de trás (z < 0) é o contraluz; a da frente com y alto é a chave
        if (clima === 'quente') {
          if (o.position.z < 0) {
            d.color.set('#ffa45c');
            d.intensity = 1.5;
          } else if (o.position.y > 3) {
            d.color.set('#fff0dc');
          }
        } else if (clima === 'frio' && o.position.z < 0) d.intensity = 1.25;
      }
      const h = o as THREE.HemisphereLight;
      if (clima === 'quente' && h.isHemisphereLight) {
        h.color.set('#ffe8d2');
        h.groundColor.set('#8a5a8c');
      }
    });
    p = { sc, luzes };
    porLuz.set(clima, p);
  }
  return p;
}

// ------------------------------------------------------------------ corpo de vidro (cena `dentro`)

/** O vidro do 2D é rgba(14,18,48,0.86) sobre a roupa, já composto: azul-noite opaco, contorno claro e frio. */
const VIDRO = new THREE.Color('#1A2050');
const VIDRO_LINHA = new THREE.Color('#A9B8FF');
const MAT_VIDRO = new Map<string, THREE.Material>();
/**
 * O material de vidro na fração `v` (0 = o tecido/pele, 1 = vidro). A roupa do motor é uma malha
 * BRANCA com a cor numa textura (`userData.cor` guarda a cor do tecido): misturar a partir do branco
 * fazia a roupa passar por branco opaco na entrada (a "fralda"). Com textura, a cor do material vira
 * o fator que leva o tecido ao vidro (tex × fator ≈ cor·(1−v) + vidro·v, canal a canal); da metade
 * pra frente a textura sai e a cor vai direto do tecido pro vidro (contínuo na troca).
 */
const vidroDe = (mat: THREE.Material, v: number, linha: boolean): THREE.Material => {
  const vq = Math.round(v * 20) / 20;
  const k = `${mat.uuid}|${vq}`;
  let m = MAT_VIDRO.get(k);
  if (!m) {
    const base = mat as THREE.MeshBasicMaterial;
    const alvo = linha ? VIDRO_LINHA : VIDRO;
    const ud = mat.userData?.cor;
    const tecido = typeof ud === 'string' ? new THREE.Color(ud) : base.color ? base.color.clone() : new THREE.Color('#ffffff');
    m = mat.clone();
    const mm = m as THREE.MeshBasicMaterial;
    if (mm.map && vq < 0.5) {
      const f = (c: number, a: number) => 1 - vq + (vq * a) / Math.max(0.03, c);
      mm.color = new THREE.Color(f(tecido.r, alvo.r), f(tecido.g, alvo.g), f(tecido.b, alvo.b));
    } else {
      mm.map = null;
      mm.color = tecido.lerp(alvo, vq);
    }
    MAT_VIDRO.set(k, m);
  }
  return m;
};
/**
 * O contorno do motor é um ShaderMaterial com os uniformes COMPARTILHADOS (a altura do viewport muda
 * por render): o clone reaproveita os mesmos objetos de uniforme e só troca a cor.
 */
const LINHA_VIDRO = new Map<string, THREE.ShaderMaterial>();
const linhaDe = (mat: THREE.ShaderMaterial, v: number): THREE.Material => {
  if (!mat.uniforms?.uColor) return vidroDe(mat, v, true);
  const vq = Math.round(v * 20) / 20;
  const k = `${mat.uuid}|${vq}`;
  let m = LINHA_VIDRO.get(k);
  if (!m) {
    m = mat.clone();
    m.uniforms = { ...mat.uniforms, uColor: { value: (mat.uniforms.uColor.value as THREE.Color).clone().lerp(VIDRO_LINHA, vq) } };
    LINHA_VIDRO.set(k, m);
  }
  return m;
};
/** Troca os materiais de tronco, braços e pernas (roupa e pele) pelo vidro; cabeça, pescoço, mãos e pés ficam. Devolve o desfaz. */
function ligaVidro(b: Boneco, v: number): () => void {
  if (v <= 0.001) return () => {};
  const r = b.rig;
  const ficam = new Set([r.neck, r.head, r.wrL, r.wrR, r.handL, r.handR, r.ftL, r.ftR].filter(Boolean));
  const fica = (o: THREE.Object3D) => {
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (ficam.has(p)) return true;
    return false;
  };
  const trocas: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
  // a pelve da calça (a peça da virilha) lia "U"/fralda no vidro: some na entrada (a pele de vidro por
  // baixo fecha a forma); o contorno dela também
  const escondidas: THREE.Object3D[] = [];
  const pelve = b.rig.hips?.getObjectByName('pelve');
  if (pelve && v >= 0.35) {
    pelve.traverse((o) => {
      if (o.visible) {
        o.visible = false;
        escondidas.push(o);
      }
    });
  }
  b.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material) || fica(m)) return;
    trocas.push([m, m.material]);
    m.material = m.userData.outline ? linhaDe(m.material as THREE.ShaderMaterial, v) : vidroDe(m.material, v, false);
  });
  return () => {
    for (const [m, mat] of trocas) m.material = mat;
    for (const o of escondidas) o.visible = true;
  };
}

// ------------------------------------------------------------------ o quadro

/** As peças do 2D (DesenhoProps.segura) → as do motor. */
const PECA: Record<string, Prop> = { halter: 'halter', copo: 'copo', coqueteleira: 'coqueteleira', suco: 'suco', garrafa: 'garrafa' };
/** Como a mão pega cada peça (conversor.ts): em pé (copo não vira pistola) ou martelo (halter). */
const PEGA: Partial<Record<Prop, Pega>> = { halter: 'martelo' };
/**
 * O GOLE, lido no 2D. A pose `beber` do 2D (poses.ts) leva o punho da frente de um ponto de repouso
 * (`baixo`: na frente do peito/barriga) até um tico abaixo e à frente da boca DELE; a fração do
 * caminho é o quanto o gole andou. A ponte não copia esse punho no 3D: passa a fração pro motor
 * (`bebeL`/`bebeR`), que leva a PONTA da peça (beirada, canudo, bico) à boca do brinquedo, com a peça
 * em pé até perto da boca e inclinando só no fim. Fora do `beber` (o `mexer` tem colher; a mão
 * pendurada ou aberta pro lado fica longe da reta repouso → boca) dá 0.
 */
function goleDe(j: Juntas, prop: Proporcao): number {
  if (j.colher !== undefined || j.mao[1] !== 'segura') return 0;
  const boca: P = [j.boca[0] + prop.mao * 0.5, j.boca[1] + prop.mao * 0.55];
  const baixo = ao(j.ombro[1], 26, prop.braco + prop.antebraco * 0.45);
  const vx = boca[0] - baixo[0];
  const vy = boca[1] - baixo[1];
  const n2 = vx * vx + vy * vy;
  if (n2 < 1e-6) return 0;
  const dx = j.punho[1][0] - baixo[0];
  const dy = j.punho[1][1] - baixo[1];
  const u = (dx * vx + dy * vy) / n2;
  const perp = Math.abs(dx * vy - dy * vx) / n2;
  return Math.max(0, Math.min(1, (u - 0.08) / 0.9)) * (1 - suave(0.22, 0.45, perp));
}
/**
 * A inclinação do gole por peça (rad; o 3º número de `bebeX`: o eixo da peça acima/abaixo da
 * horizontal, base → ponta). O motor usa 0,85 (o gole fundo do clip, com a mão de LÁ bebendo). No
 * vídeo bebe a mão de CÁ (a da frente do 3/4): inclinado assim a mão subia acima da testa e o copo
 * cobria o olho. Aqui a peça encosta com a ponta ACIMA da base (negativo): o copo com a borda na
 * boca, o suco quase em pé (o canudo na boca), a coqueteleira e a garrafa em pé e inclinadas pra
 * boca, o bico nela. Deitadas (como no 2D) elas apontavam pra câmera — a cabeça do 3/4 volta pra
 * câmera, e o motor deita a peça na direção do rosto: de frente pra lente ela virava um aro laranja.
 */
const INCL: Partial<Record<Prop, number>> = { copo: -0.5, xicara: -0.6, suco: -1.15, coqueteleira: -0.9, garrafa: -0.9 };
const suave = (a: number, b: number, x: number) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/**
 * Humor do 2D → expressão do motor. O humor focado do roteiro (correr, treinar) vira `determinado`
 * (sobrancelha reta, boca leve: concentrada, nunca brava — o `serio` lia bravo na pista e na
 * academia); o `focado` do motor fica pro esforço de verdade (o `fecha` do 2D).
 */
const EXPR: Record<Humor, string> = { ok: 'ok', feliz: 'feliz', cansado: 'cansado', focado: 'determinado', surpresa: 'surpreso' };
/** A mão 2D sem peça 3D: fechada (punho de luva) ou aberta. `segura` sem peça 3D = a peça é desenhada em 2D por cima do punho. */
const FECHADA = new Set(['fechada', 'segura', 'aponta']);

export type Quadro3D = {
  j: Juntas;
  pessoa: Pessoa;
  roupa: Roupa;
  humor: Humor;
  /** quadro (30 fps) */
  t: number;
  segura?: string;
  seguraDuas?: boolean;
  vidro?: number;
  luz?: string;
  /** o lugar e a hora da cena (CenaV5Context): a luz do lugar (climaDe) */
  lugar?: string;
  hora?: string;
};

const W = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
const tempos: number[] = [];

/** Desenha o boneco 3D do quadro no `canvas` (já dimensionado), cobrindo a `regiao` (unidades do boneco 2D: x0, y0, x1, y1; y pra baixo). */
export function desenha3D(canvas: HTMLCanvasElement, q: Quadro3D, regiao: [number, number, number, number]): number {
  const t0 = performance.now();
  const { j } = q;
  const { m } = medidasDaPessoa(q.pessoa);
  const prop = medidasDaPessoa(q.pessoa).prop;
  const b = bonecoDe(lookDaCena(q.pessoa, q.roupa));
  // o que cada mão segura: a da frente (1) quando o 2D diz `segura`; a de trás (0) só na série de dois halteres
  const peca = q.segura ? (PECA[q.segura] ?? 'nada') : 'nada';
  const firmes: [boolean, boolean] = [peca !== 'nada' && !!q.seguraDuas, peca !== 'nada' && j.mao[1] === 'segura'];
  for (const i of [0, 1] as const) segura(b, ladoDe(j.vista, i) === 'R' ? 'D' : 'E', firmes[i] ? peca : 'nada');
  const pega = PEGA[peca] ?? 'em-pe';
  // a pose
  const c = converte(j, prop, { U, boca: m.boca, pegas: [firmes[0] ? pega : null, firmes[1] ? pega : null] });
  const p = poseRepouso() as unknown as Record<string, unknown>;
  // as juntas da conversão, com a abdução automática do motor descontada (ver abdDe)
  const abd = abdDe(b);
  const poeJuntas = () => {
    for (const [k, v] of Object.entries(c.juntas)) p[k] = k === 'shL' ? [v[0], v[1], v[2] - abd] : k === 'shR' ? [v[0], v[1], v[2] + abd] : v;
  };
  poeJuntas();
  Object.assign(p, c.eixos);
  // mão: fechada/aberta pelo 2D quando não há peça 3D nela; com peça, o deslize padrão da pegada (a
  // mão pega a parte de baixo) e, no gole, um tico mais embaixo (como no ANIM.beber do motor)
  const gole = firmes[1] && pega === 'em-pe' && PEGADAS[peca as Exclude<Prop, 'nada'>]?.ponta ? goleDe(j, prop) : 0;
  for (const i of [0, 1] as const) {
    const L = ladoDe(j.vista, i);
    if (firmes[i]) {
      const g = i === 1 ? gole : 0;
      p[`peso${L}`] = [0, 1, (PEGADAS[peca as Exclude<Prop, 'nada'>].desliza ?? 0) + 0.05 * g];
      if (g > 0.001) p[`bebe${L}`] = [g, suave(0.45, 0.95, g), INCL[peca] ?? 0];
    } else p[`peso${L}`] = [0, FECHADA.has(j.mao[i]) ? 1 : j.mao[i] === 'aberta' ? -1 : 0, 0];
  }
  Object.assign(p, { rootX: 0, rootY: 0, rootRy: c.rootRy, sq: c.sq, br: 1, ex: j.fecha > 0.5 ? 'focado' : EXPR[q.humor] });
  const tSeg = q.t / 30;
  // a pélvis cai onde o 2D a põe: o motor pode baixar o quadril sozinho quando o joelho dobra (o
  // legDrop da demo), então mede e corrige o root (é linear: mover o root move tudo junto)
  const fixaPelvis = () => {
    posa(b, p as never, tSeg);
    const hl = W(b.rig.hipL);
    const hr = W(b.rig.hipR);
    p.rootX = (p.rootX as number) + c.pelvis[0] - (hl.x + hr.x) / 2;
    p.rootY = (p.rootY as number) + c.pelvis[1] - (hl.y + hr.y) / 2;
    posa(b, p as never, tSeg);
  };
  fixaPelvis();
  // 3/4 e perfil: punho e tornozelo exatamente sobre os do 2D (IK no plano do membro). Duas voltas:
  // o IK muda o ângulo da perna, o motor rebaixa o quadril, a pélvis é corrigida e o IK repete
  for (let k = 0; k < 2 && refinaDeLado(b.rig, j, c, U); k++) {
    poeJuntas();
    fixaPelvis();
  }
  const punhos = j.punho;
  // conferência do encaixe: o punho e o tornozelo 3D projetados × os do fk 2D (em % da altura)
  const erro = (o: THREE.Object3D | undefined, alvo: [number, number]) => {
    if (!o) return 0;
    const w = W(o);
    return Math.hypot(w.x * U - alvo[0], -w.y * U - alvo[1]);
  };
  let eMao = 0;
  let ePe = 0;
  for (const i of [0, 1] as const) {
    const L = ladoDe(j.vista, i);
    if (!(i === 1 && gole > 0.001)) eMao = Math.max(eMao, erro(b.rig[`wr${L}`] ?? b.rig[`hand${L}`], punhos[i]));
    ePe = Math.max(ePe, erro(b.rig[`ft${L}`], j.tornozelo[i]));
  }
  const desfaz = ligaVidro(b, q.vidro ?? 0);
  // a luz vem sempre do mesmo lado da TELA: com espelho (o SVG vira o desenho) a luz vira antes
  const clima = climaDe(q.lugar, q.hora);
  const palco = palcoDe(b, clima);
  for (const { l, x } of palco.luzes) l.position.x = j.espelho ? -x : x;
  palco.sc.add(b.root);
  // o recorte do toon (uniforme compartilhado do motor): o do clima neste desenho, e volta depois
  const rc = RECORTE_CLIMA[clima];
  const rc0 = { cor: RECORTE.uRimCol.value.clone(), k: RECORTE.uRimK.value, x: RECORTE.uRimDir.value.x };
  if (rc) {
    RECORTE.uRimCol.value.set(rc.cor);
    RECORTE.uRimK.value = rc.k;
  }
  if (j.espelho) RECORTE.uRimDir.value.x = -rc0.x;
  const [x0, y0, x1, y1] = regiao;
  const cam = new THREE.OrthographicCamera(x0 / U, x1 / U, -y0 / U, -y1 / U, 0.1, 100);
  cam.position.set(0, 0, 40);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  const src = renderiza(palco.sc, cam, canvas.width, canvas.height);
  RECORTE.uRimCol.value.copy(rc0.cor);
  RECORTE.uRimK.value = rc0.k;
  RECORTE.uRimDir.value.x = rc0.x;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(src, 0, 0);
  }
  desfaz();
  const ms = performance.now() - t0;
  tempos.push(ms);
  // o script da folha (folha.mjs) lê isto pelo log do navegador
  console.log(`[b3d] ${ms.toFixed(2)} ms ${canvas.width}x${canvas.height} mao ${((100 * eMao) / j.altura).toFixed(2)}% pe ${((100 * ePe) / j.altura).toFixed(2)}% ${j.vista}`);
  return ms;
}

/** A Proporcao base do estilo (a Marina, adulta de corpo médio). */
export const propBase = (): Proporcao => {
  const p: Pessoa = { id: 'marina', nome: 'Marina', genero: 'f', idade: 'adulto', corpo: 'medio', pele: '#E9B98F', cabelo: 'chanel', corCabelo: '#5A3420', cor: '#7B5CFF' };
  return medidasDaPessoa(p).prop;
};
