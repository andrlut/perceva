// Chapéus (boné, gorro, chapéu, faixa, fone), separados de cabelo.ts em 25/11/2026 pra quem refina o
// cabelo e quem refina os chapéus não editarem o mesmo arquivo. Montados no MESMO referencial do cabelo
// sob chapéu (cabelo.ts: CHAPEU_INC inclina, FAIXA_Y é a altura da faixa; a copa é dimensionada pelo
// volume `vol` que o cabelo deixou por baixo).
//
// v6 (25/11, "suba o detalhe"): brinquedo colecionável caro — o detalhe que LÊ é pintado na textura
// (costura pontilhada, gomo, ilhós, canelado, atoalhado) e só o que muda a silhueta vira malha
// (aba de verdade com borda redonda, regulador e fivela, dobra canelada, pompom fofo, laço, almofadas).
// Peças miúdas sem contorno. Texturas de 512 (o boné, vitrine, tem a copa em 1024).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Kit, TAU, at, canvasTex, clamp, grp, loft, mix, shade, smooth, torno, type Perfil } from './kit';
import { HA, HB, HC } from './corpo';
import { CHAPEU_INC, FAIXA_Y, type Mola } from './cabelo';
import { ajustaAoCabelo } from './acessoriosCabeca';

// ------------------------------------------------------------------ apoio: cor, geometria

/** '#rrggbb' → 'rgba(r,g,b,a)' (lido do hex: sem passar pelo espaço linear do three) */
export function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** gerador determinístico (a mesma pessoa sai igual em todo quadro) */
export function semente(s: number): () => number {
  let x = s >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) % 100000) / 100000;
  };
}

export type Ponto = { p: THREE.Vector3; n: THREE.Vector3 };

/** ponto e normal no elipsoide (A, B, C) na altura y, no ângulo φ (0 = frente, +π/2 = lado esquerdo dele, +X) */
export function noElipsoide(A: number, B: number, C: number, y: number, phi: number, out = 0): Ponto {
  const k = Math.sqrt(Math.max(0, 1 - (y / B) ** 2));
  const p = new THREE.Vector3(A * k * Math.sin(phi), y, C * k * Math.cos(phi));
  const n = new THREE.Vector3(p.x / (A * A), p.y / (B * B), p.z / (C * C)).normalize();
  p.addScaledVector(n, out);
  return { p, n };
}

/** média das normais da linha 0 com a linha nv (o loft fechado ao longo de v) */
function soldaV(g: THREE.BufferGeometry, nv: number, nu: number) {
  const N = g.attributes.normal as THREE.BufferAttribute;
  const a = new THREE.Vector3(),
    b = new THREE.Vector3();
  const cols = nu + 1;
  for (let j = 0; j <= nu; j++) {
    a.fromBufferAttribute(N, j).add(b.fromBufferAttribute(N, nv * cols + j)).normalize();
    N.setXYZ(j, a.x, a.y, a.z);
    N.setXYZ(nv * cols + j, a.x, a.y, a.z);
  }
  N.needsUpdate = true;
}

/**
 * CINTA: fita de seção retangular arredondada (superelipse, `ex` < 1 = mais quadrada) ao longo de uma
 * curva. `n` = a normal pra fora (a espessura vai nela); a largura fica em b = n × tangente.
 * UV: u em volta da seção (a face de FORA é u ∈ (0; 0,5), de b+ a b−), v ao longo da curva.
 * `fechada`: a curva dá a volta (s = 0 e s = 1 coincidem) e a costura de v é soldada.
 */
export function cinta(curva: (s: number) => Ponto, larg: (s: number) => number, esp: (s: number) => number, nv: number, nu = 10, ex = 0.4, fechada = false): THREE.BufferGeometry {
  const fr: { p: THREE.Vector3; b: THREE.Vector3; n: THREE.Vector3; w: number; t: number }[] = [];
  const eps = 1e-3;
  for (let i = 0; i <= nv; i++) {
    const s = fechada && i === nv ? 0 : i / nv;
    const c = curva(s);
    const s0 = fechada ? s - eps : Math.max(0, s - eps),
      s1 = fechada ? s + eps : Math.min(1, s + eps);
    const T = curva(s1).p.sub(curva(s0).p).normalize();
    const b = new THREE.Vector3().crossVectors(c.n, T).normalize();
    const n = new THREE.Vector3().crossVectors(T, b).normalize();
    fr.push({ p: c.p, b, n, w: larg(s), t: esp(s) });
  }
  const g = loft(
    (v, u, o) => {
      const r = fr[Math.round(v * nv)];
      const al = u * TAU;
      const ca = Math.cos(al),
        sa = Math.sin(al);
      const x = ((Math.sign(ca) * Math.pow(Math.abs(ca), ex)) * r.w) / 2;
      const y = ((Math.sign(sa) * Math.pow(Math.abs(sa), ex)) * r.t) / 2;
      o.copy(r.p).addScaledVector(r.b, x).addScaledVector(r.n, y);
    },
    nv,
    nu,
  );
  if (fechada) soldaV(g, nv, nu);
  return g;
}

/** SphereGeometry deformada: recalcula normais e solda a costura (u = 0/1) e os polos */
function soldaEsfera(g: THREE.BufferGeometry, ws: number, hs: number, polos: { cima?: boolean; baixo?: boolean }) {
  g.computeVertexNormals();
  const N = g.attributes.normal as THREE.BufferAttribute;
  const a = new THREE.Vector3(),
    b = new THREE.Vector3();
  const cols = ws + 1;
  for (let i = 0; i <= hs; i++) {
    a.fromBufferAttribute(N, i * cols).add(b.fromBufferAttribute(N, i * cols + ws)).normalize();
    N.setXYZ(i * cols, a.x, a.y, a.z);
    N.setXYZ(i * cols + ws, a.x, a.y, a.z);
  }
  const polo = (i: number) => {
    a.set(0, 0, 0);
    for (let j = 0; j <= ws; j++) a.add(b.fromBufferAttribute(N, i * cols + j));
    a.normalize();
    for (let j = 0; j <= ws; j++) N.setXYZ(i * cols + j, a.x, a.y, a.z);
  };
  if (polos.cima) polo(0);
  if (polos.baixo) polo(hs);
  N.needsUpdate = true;
}

/** caixinha barata (K.caixa tem 4 gomos por quina: ~970 triângulos; aqui 1–2, ou 12 sem arredondar) */
function caixinha(K: Kit, w: number, h: number, d: number, r: number, hex: string, o: Parameters<Kit['mesh']>[2] = {}, seg = 1): THREE.Mesh {
  const geo = r > 0 ? new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)) : new THREE.BoxGeometry(w, h, d);
  return K.mesh(geo, hex, o);
}

// ------------------------------------------------------------------ o cabelo de verdade (medido)

/**
 * Os vértices do cabelo JÁ MONTADO (cabelo.ts põe tudo sob 'cabeloRef'), no referencial `ref`, em
 * trincas xyz. Chapéus, faixa e fone se medem por eles em vez de confiar só no `vol` (um número pro
 * penteado inteiro): a copa cresce até o cabelo caber, a faixa passa por fora da franja de cachos e o
 * fone encosta no topo de verdade. Custo: uma multiplicação por vértice, uma vez, na montagem.
 */
export function verticesCabelo(head: THREE.Object3D, ref: THREE.Object3D): number[] {
  const raiz = head.getObjectByName('cabeloRef');
  if (!raiz) return [];
  raiz.updateWorldMatrix(true, true);
  ref.updateWorldMatrix(true, false);
  const inv = ref.matrixWorld.clone().invert();
  const M = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const out: number[] = [];
  raiz.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.outline || !m.visible) return;
    M.multiplyMatrices(inv, m.matrixWorld);
    const P = m.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(M);
      out.push(v.x, v.y, v.z);
    }
  });
  return out;
}

/**
 * o menor `e` (a partir de e0, de 4 em 4 mm, até e0 + `ate`) em que o cabelo cabe na copa. Só conta o
 * cabelo que caberia na MAIOR copa: o que fica fora até dela é volume de propósito (o puff do black que
 * sai por baixo do boné, atrás) e não pode inflar o chapéu — a primeira versão engolia o puff inteiro
 */
function cresce(e0: number, pts: number[], copa: (e: number) => (x: number, y: number, z: number) => boolean, ate = 0.05): number {
  const eMax = e0 + ate;
  const maior = copa(eMax);
  const conta: number[] = [];
  for (let i = 0; i < pts.length; i += 3) if (maior(pts[i], pts[i + 1], pts[i + 2])) conta.push(i);
  for (let e = e0; e < eMax; e += 0.004) {
    const dentro = copa(e);
    if (conta.every((i) => dentro(pts[i], pts[i + 1], pts[i + 2]))) return e;
  }
  return eMax;
}

/** φ de uma SphereGeometry do three (x = −cos φ, z = sen φ): φ = π/2 é a FRENTE (+Z) */
const phiDe = (x: number, z: number) => {
  const p = Math.atan2(z, -x);
  return p < 0 ? p + TAU : p;
};

// ------------------------------------------------------------------ BONÉ (a vitrine)

/** 6 gomos: costuras em π/6 + k·π/3 (frente e nuca são costura), centros dos painéis em k·π/3 */
const COSTURAS_BONE = [0, 1, 2, 3, 4, 5].map((k) => TAU * (k / 6 + 1 / 12));

/**
 * copa do boné: cada gomo estufa um pouco e a costura afunda (a silhueta ganha os gomos). As normais
 * são as da esfera LISA: com as do gomo o brilho de vinil se partia em dois borrões leitosos na coroa
 * (e mesmo misturadas a 30% ele saía mole); assim sai UM brilho nítido e a costura vem da pintura.
 */
function copaBoneGeo(thC: number): THREE.BufferGeometry {
  const ws = 60,
    hs = 22;
  const g = new THREE.SphereGeometry(1, ws, hs, 0, TAU, 0, thC);
  const P = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const meio = Math.PI / 6;
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    const th = Math.acos(clamp(v.y, -1, 1));
    const ph = phiDe(v.x, v.z);
    const d = (((ph - Math.PI / 6) % (Math.PI / 3)) + Math.PI / 3) % (Math.PI / 3);
    const q = Math.min(d, Math.PI / 3 - d) / meio; // 0 na costura, 1 no meio do gomo
    const env = Math.pow(Math.sin(th), 1.4) * (1 - smooth(thC - 0.16, thC - 0.02, th));
    const r = 1 + env * (0.016 * Math.sin((q * Math.PI) / 2) - 0.011 * Math.pow(1 - q, 6));
    v.multiplyScalar(r);
    P.setXYZ(i, v.x, v.y, v.z);
  }
  // as normais da esfera lisa ficam (SphereGeometry já as traz): o gomo só mexe na silhueta
  return g;
}

/**
 * textura da copa (1024 × 512: x = φ, y = θ): gomos com sombra macia na costura, costura dupla
 * pontilhada, ilhós bordado em cada gomo, pesponto da barra e o arco do regulador atrás.
 * `Rh`/`Rv` = raios médios (pra desenhar em medida de MUNDO: px horizontais encolhem perto do topo).
 */
function texCopaBone(cor: string, thC: number, Rh: number, Rv: number): THREE.CanvasTexture {
  const W = 1024,
    H = 512;
  const sx = (th: number) => (TAU * Rh * Math.max(0.06, Math.sin(th))) / W;
  const sy = (thC * Rv) / H;
  const X = (ph: number) => (ph / TAU) * W;
  const Yt = (th: number) => (th / thC) * H;
  const thY = (y: number) => (y / H) * thC;
  const escuro = shade(cor, -0.17),
    claro = shade(cor, 0.2, -0.05),
    fundo = mix(shade(cor, -0.3), '#2a1f48', 0.25);
  return canvasTex(W, H, (g) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    // gomo: sombra macia dos dois lados da costura
    for (const ph of COSTURAS_BONE)
      for (const off of [-W, 0, W])
        for (let y = Yt(0.1); y < H; y += 3) {
          const half = 0.05 / sx(thY(y + 1.5));
          const x0 = X(ph) + off;
          if (x0 + half < 0 || x0 - half > W) continue;
          const gr = g.createLinearGradient(x0 - half, 0, x0 + half, 0);
          gr.addColorStop(0, rgba(fundo, 0));
          gr.addColorStop(0.5, rgba(fundo, 0.3));
          gr.addColorStop(1, rgba(fundo, 0));
          g.fillStyle = gr;
          g.fillRect(x0 - half, y, 2 * half, 3);
        }
    // costura (o vinco)
    g.strokeStyle = escuro;
    g.lineWidth = 3;
    for (const ph of COSTURAS_BONE) {
      g.beginPath();
      g.moveTo(X(ph), Yt(0.08));
      g.lineTo(X(ph), H);
      g.stroke();
    }
    // pesponto duplo, pontilhado, dos dois lados de cada costura
    g.strokeStyle = claro;
    g.lineWidth = 2.4;
    g.lineCap = 'round';
    g.setLineDash([6, 7]);
    for (const ph of COSTURAS_BONE)
      for (const off of [-W, 0, W])
        for (const lado of [-1, 1]) {
          g.beginPath();
          let first = true;
          for (let y = Yt(0.2); y < H - 0.03 / sy; y += 4) {
            const x = X(ph) + off + (lado * 0.014) / sx(thY(y));
            if (first) g.moveTo(x, y);
            else g.lineTo(x, y);
            first = false;
          }
          g.stroke();
        }
    // pesponto da barra (duas linhas)
    for (const d of [0.019, 0.031]) {
      const y = H - d / sy;
      g.setLineDash([0.008 / sx(thC), 0.007 / sx(thC)]);
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
    }
    g.setLineDash([]);
    // ilhós bordado: um por gomo, um terço abaixo do botão (desenhado em medida de mundo)
    const thE = thC * 0.36;
    for (let k = 0; k < 6; k++)
      for (const off of k === 0 ? [0, W] : [0]) {
        g.save();
        g.translate(X((TAU * k) / 6) + off, Yt(thE));
        g.scale(1 / sx(thE), 1 / sy);
        g.fillStyle = shade(cor, -0.26);
        g.beginPath();
        g.arc(0, 0, 0.026, 0, TAU);
        g.fill();
        g.strokeStyle = shade(cor, 0.16, -0.05);
        g.lineWidth = 0.0045;
        g.beginPath();
        g.arc(0, 0, 0.021, Math.PI * 0.9, Math.PI * 1.8);
        g.stroke();
        g.fillStyle = '#22172e';
        g.beginPath();
        g.arc(0, 0, 0.011, 0, TAU);
        g.fill();
        g.restore();
      }
    // na frente (φ = π/2), sobre a costura do meio: uma estrelinha bordada em ponto cheio (sem marca)
    {
      const thS = thC - 0.1 / Rv;
      g.save();
      g.translate(X(Math.PI / 2), Yt(thS));
      g.scale(1 / sx(thS), 1 / sy);
      const estrela = () => {
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 0.019 : 0.045,
            a = -Math.PI / 2 + (i * Math.PI) / 5;
          if (i === 0) g.moveTo(r * Math.cos(a), r * Math.sin(a));
          else g.lineTo(r * Math.cos(a), r * Math.sin(a));
        }
        g.closePath();
      };
      estrela();
      g.fillStyle = '#fff4e2';
      g.fill();
      // ponto cheio: fios paralelos, um tom abaixo
      g.save();
      estrela();
      g.clip();
      g.strokeStyle = 'rgba(214,190,160,0.55)';
      g.lineWidth = 0.0024;
      for (let k = -0.06; k < 0.06; k += 0.0055) {
        g.beginPath();
        g.moveTo(k - 0.03, -0.05);
        g.lineTo(k + 0.03, 0.05);
        g.stroke();
      }
      g.restore();
      estrela();
      g.strokeStyle = shade(cor, -0.32);
      g.lineWidth = 0.0045;
      g.lineJoin = 'round';
      g.stroke();
      g.restore();
    }
    // atrás (φ = 3π/2): o arco aberto do regulador, com viés e pesponto
    g.save();
    g.translate(X((3 * Math.PI) / 2), H);
    g.scale(1 / sx(thC - 0.05), 1 / sy);
    const hw = 0.1,
      ah = 0.118;
    const arco = (k: number) => {
      g.beginPath();
      g.moveTo(-hw * k, 0.01);
      g.lineTo(-hw * k, -ah * 0.45);
      g.ellipse(0, -ah * 0.45, hw * k, ah * 0.55 * (0.5 + 0.5 * k) + (k - 1) * 0.02, 0, Math.PI, 0);
      g.lineTo(hw * k, 0.01);
    };
    arco(1);
    g.fillStyle = mix(shade(cor, -0.48), '#1b1430', 0.45);
    g.fill();
    g.strokeStyle = shade(cor, -0.1);
    g.lineWidth = 0.014;
    arco(1);
    g.stroke();
    g.strokeStyle = claro;
    g.lineWidth = 0.0035;
    g.setLineDash([0.008, 0.007]);
    arco(1.18);
    g.stroke();
    g.restore();
  });
}

/** forma da aba: borda de dentro na faixa da copa, de fora numa meia-elipse; desce e curva nas laterais */
function formaAba(a: number, c: number, y0: number, pd: number) {
  const PM = 1.2,
    D = 0.23,
    kc = 0.6;
  const Wb = a * Math.sin(PM),
    zf = c * Math.cos(PM),
    Lb = c + D - zf;
  const dentro = (s: number) => {
    const f = (2 * s - 1) * PM;
    return new THREE.Vector3(a * Math.sin(f), y0, c * Math.cos(f));
  };
  const fora = (s: number) => {
    const q = ((2 * s - 1) * Math.PI) / 2;
    return new THREE.Vector3(Wb * Math.sin(q), y0, zf + Lb * Math.cos(q));
  };
  const L = (s: number) => fora(s).distanceTo(dentro(s));
  // a curva das laterais é INCLINAÇÃO (cai por comprimento de aba), não queda fixa: nas pontas, onde a
  // aba tem comprimento zero, a queda fixa virava uma parede vertical escura do lado da cabeça
  const M = (s: number, w: number) => {
    const o = fora(s);
    const p = dentro(s).lerp(o, w);
    p.y -= w * L(s) * (Math.sin(pd) + kc * (o.x / Wb) ** 2);
    return p;
  };
  return { L, M };
}

/** cortes da seção da aba: [0,U1] cima, [U1,U2] borda redonda, [U2,U3] baixo, [U3,1] fundo (escondido) */
const U1 = 0.36,
  U2 = 0.5,
  U3 = 0.86;

/** aba de verdade: sólido com cima, borda redonda e baixo (UV: u em volta da seção, v de ponta a ponta) */
function abaBoneGeo(a: number, c: number, y0: number, pd: number): { geo: THREE.BufferGeometry; L: (s: number) => number } {
  const { L, M } = formaAba(a, c, y0, pd);
  const t0 = 0.034;
  const tt = (s: number, w: number) => t0 * (1 - 0.35 * w) * Math.pow(Math.max(0, Math.sin(Math.PI * s)), 0.3);
  const e = 1e-3;
  const quadro = (s: number, w: number) => {
    const sc = clamp(s, 0.01, 0.99),
      wc = clamp(w, 0.002, 0.998);
    const ds = M(sc + e, wc).sub(M(sc - e, wc));
    const dw = M(sc, wc + e).sub(M(sc, wc - e));
    const N = new THREE.Vector3().crossVectors(dw, ds).normalize();
    const O = dw.addScaledVector(N, -dw.dot(N)).normalize();
    return { N, O };
  };
  const geo = loft(
    (v, u, out) => {
      const s = v;
      if (u <= U1) {
        const w = u / U1;
        out.copy(M(s, w)).addScaledVector(quadro(s, w).N, tt(s, w) / 2);
      } else if (u <= U2) {
        const b = ((u - U1) / (U2 - U1)) * Math.PI;
        const { N, O } = quadro(s, 1);
        const r = tt(s, 1) / 2;
        out.copy(M(s, 1)).addScaledVector(N, r * Math.cos(b)).addScaledVector(O, r * Math.sin(b));
      } else if (u <= U3) {
        const w = 1 - (u - U2) / (U3 - U2);
        out.copy(M(s, w)).addScaledVector(quadro(s, w).N, -tt(s, w) / 2);
      } else {
        const k = (u - U3) / (1 - U3);
        const { N, O } = quadro(s, 0);
        const r = tt(s, 0) / 2;
        out.copy(M(s, 0)).addScaledVector(N, r * (2 * k - 1)).addScaledVector(O, -0.008 * Math.sin(Math.PI * k));
      }
    },
    40,
    24,
    { baixo: true, cima: true },
  );
  return { geo, L };
}

/** textura da aba (512²: x = em volta da seção, y = de ponta a ponta): pesponto em arcos paralelos à borda */
function texAbaBone(cor: string, L: (s: number) => number): THREE.CanvasTexture {
  const W = 512,
    H = 512;
  const cima = shade(cor, -0.02),
    borda = shade(cor, -0.12),
    baixo = mix(shade(cor, -0.34), '#262a48', 0.35),
    claro = shade(cor, 0.2, -0.05);
  return canvasTex(W, H, (g) => {
    g.fillStyle = cima;
    g.fillRect(0, 0, U1 * W, H);
    g.fillStyle = borda;
    g.fillRect(U1 * W - 1, 0, (U2 - U1) * W + 2, H);
    g.fillStyle = baixo;
    g.fillRect(U2 * W, 0, (U3 - U2) * W, H);
    g.fillStyle = shade(baixo, -0.1);
    g.fillRect(U3 * W, 0, W - U3 * W, H);
    // arcos de pesponto: a uma distância FIXA da borda (correm paralelos a ela e somem na copa)
    const arcos = (x0: number, larg: number, dir: number, cor2: string, ds: number[]) => {
      g.strokeStyle = cor2;
      g.lineWidth = 2;
      g.lineCap = 'round';
      g.setLineDash([5, 4]);
      for (const d of ds) {
        g.beginPath();
        let dentro = false;
        for (let y = 0; y <= H; y += 3) {
          const Ls = L(1 - y / H);
          const w = 1 - d / Math.max(1e-4, Ls);
          if (w < 0.12) {
            dentro = false;
            continue;
          }
          const x = x0 + dir * larg * w;
          if (!dentro) g.moveTo(x, y);
          else g.lineTo(x, y);
          dentro = true;
        }
        g.stroke();
      }
      g.setLineDash([]);
    };
    // só em cima: embaixo os arcos liam curva de nível (mapa topográfico) — o lado de baixo é chapado
    arcos(0, U1 * W, 1, claro, [0.016, 0.031, 0.046, 0.061, 0.076, 0.091, 0.106]);
  });
}

/** textura de uma fita costurada (u em volta da seção, v ao longo): pesponto nas duas beiradas */
function texFita(cor: string, W = 128, H = 256): THREE.CanvasTexture {
  return canvasTex(W, H, (g) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = shade(cor, 0.2, -0.05);
    g.lineWidth = 2;
    g.setLineDash([6, 5]);
    for (const x of [0.085, 0.415]) {
      g.beginPath();
      g.moveTo(x * W, 0);
      g.lineTo(x * W, H);
      g.stroke();
    }
  });
}

/** põe um objeto no quadro (T, b, n) de uma cinta, `out` pra fora */
function noQuadro<T extends THREE.Object3D>(o: T, curva: (s: number) => Ponto, s: number, out: number): T {
  const c = curva(s);
  const T = curva(Math.min(1, s + 1e-3)).p.sub(curva(Math.max(0, s - 1e-3)).p).normalize();
  const b = new THREE.Vector3().crossVectors(c.n, T).normalize();
  const n = new THREE.Vector3().crossVectors(T, b).normalize();
  o.position.copy(c.p).addScaledVector(n, out);
  o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(T, b, n));
  return o;
}

function montaBone(K: Kit, F: THREE.Group, cor: string, e0: number, bandY: number, pts: number[]) {
  // a copa é um pouco mais baixa que um hemisfério (achatada em y), e a faixa continua em bandY; cresce
  // até o cabelo de verdade (acima da faixa) caber nela, com folga pro afundado da costura
  const dims = (e: number) => ({ A: HA + e, C: HC + e, Ry: (HB + e + 0.02) * 0.9 });
  const e = cresce(e0, pts, (ee) => {
    const { A, C, Ry } = dims(ee);
    const k = (1 - 0.02 / ((A + C) / 2)) ** 2;
    return (x, y, z) => y <= bandY - 0.002 || (x / A) ** 2 + (y / Ry) ** 2 + (z / C) ** 2 <= k;
  });
  const { A, C, Ry } = dims(e);
  const thC = Math.acos(clamp(bandY / Ry, -1, 1));
  const rB = Math.sin(thC);
  const copa = K.mesh(copaBoneGeo(thC), '#ffffff', { map: texCopaBone(cor, thC, (A + C) / 2, (A + C + 2 * Ry) / 4), side: THREE.DoubleSide });
  copa.scale.set(A, Ry, C);
  F.add(copa);
  // botão forrado no topo
  F.add(at(K.esfera(0.034, 0.017, 0.034, shade(cor, -0.07), {}, 12), 0, Ry - 0.001, 0));
  // vivo da barra
  const vivo = K.toro(1, 0.012, shade(cor, -0.1), {}, TAU, 5, 48);
  vivo.rotation.x = Math.PI / 2;
  vivo.scale.set(A * rB + 0.004, C * rB + 0.004, 1.15);
  vivo.position.y = bandY;
  F.add(vivo);
  // aba: grossa, longa, curvada nas laterais e quase reta no mundo (~3° pra baixo; o referencial do
  // chapéu já sobe a frente em CHAPEU_INC — a aba desconta isso). Com 7° ela cortava a sobrancelha ao
  // meio de frente: a expressão mora ali
  const pd = -(CHAPEU_INC.bone ?? 0) + 0.05;
  const { geo, L } = abaBoneGeo(A * rB * 0.985, C * rB * 0.985, bandY + 0.002, pd);
  F.add(K.mesh(geo, '#ffffff', { map: texAbaBone(cor, L) }));
  // regulador atrás: fita que cruza o arco (as pontas entram na copa) e uma fivela de correr
  const yS = bandY + 0.042;
  const meia = 0.36;
  const curva = (s: number) => {
    const k = smooth(0, 0.12, Math.min(s, 1 - s));
    return noElipsoide(A, Ry, C, yS, Math.PI + (2 * s - 1) * meia, 0.004 + 0.008 * k - 0.014 * (1 - k));
  };
  F.add(K.mesh(cinta(curva, () => 0.04, () => 0.013, 22, 8, 0.35), '#ffffff', { map: texFita(shade(cor, -0.12)) }));
  // a ponta da fita que passou pela fivela, por cima, com a ponta redonda
  const cauda = (t: number) => {
    const c = curva(0.6 + 0.2 * t);
    c.p.addScaledVector(c.n, 0.011);
    return c;
  };
  const pontaR = (t: number) => Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.8) / 0.2) ** 2));
  F.add(K.mesh(cinta(cauda, (t) => 0.034 * pontaR(t), () => 0.009, 12, 8, 0.35), '#ffffff', { map: texFita(shade(cor, -0.12)) }));
  // fivela de correr: metal velho (cinza-grafite, o brilho de metal faz o resto) com UM rasgo, por onde
  // a ponta passa (branca com dois rasgos lia o ícone de pausa)
  const fivela = noQuadro(new THREE.Group(), curva, 0.64, 0.019);
  F.add(fivela);
  fivela.add(caixinha(K, 0.05, 0.056, 0.011, 0.008, '#8e93ab', { metal: true, ol: false }, 2));
  fivela.add(at(caixinha(K, 0.011, 0.04, 0.006, 0.003, '#2c2438', { ol: false }), 0.008, 0, 0.004));
}

// ------------------------------------------------------------------ GORRO

/** malha canelada da copa (512 × 256: x = φ, y = θ): nervuras com volume pintado e o "v" do tricô */
function texGorro(cor: string, nr: number): THREE.CanvasTexture {
  return canvasTex(512, 256, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    const p = W / nr;
    const esc = shade(cor, -0.1),
      cla = shade(cor, 0.06);
    for (let i = 0; i < nr; i++) {
      const x = i * p;
      const gr = g.createLinearGradient(x, 0, x + p, 0);
      gr.addColorStop(0, esc);
      gr.addColorStop(0.18, cor);
      gr.addColorStop(0.5, cla);
      gr.addColorStop(0.82, cor);
      gr.addColorStop(1, esc);
      g.fillStyle = gr;
      g.fillRect(x, 0, p, H);
    }
    // o ponto de tricô: um "v" tênue em cada nervura
    g.strokeStyle = rgba(shade(cor, -0.16), 0.35);
    g.lineWidth = 1.2;
    for (let i = 0; i < nr; i++)
      for (let y = 6; y < H; y += 7) {
        const x = i * p + p / 2;
        g.beginPath();
        g.moveTo(x - p * 0.28, y - 2.5);
        g.lineTo(x, y + 1.5);
        g.lineTo(x + p * 0.28, y - 2.5);
        g.stroke();
      }
  });
}

/** a dobra canelada (u em volta da seção, v ao longo): nervuras alinhadas com as da malha */
function texDobra(cor: string, nr: number): THREE.CanvasTexture {
  return canvasTex(256, 512, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    const p = H / nr;
    for (let i = 0; i < nr; i++) {
      const y = i * p;
      const gr = g.createLinearGradient(0, y, 0, y + p);
      gr.addColorStop(0, shade(cor, -0.1));
      gr.addColorStop(0.5, shade(cor, 0.05));
      gr.addColorStop(1, shade(cor, -0.1));
      g.fillStyle = gr;
      g.fillRect(0, y, W, p);
    }
    // a dobra de cima (u ≈ 0) e a beirada de baixo (u ≈ 0,5) um tom abaixo
    g.fillStyle = rgba(shade(cor, -0.2), 0.35);
    g.fillRect(0.47 * W, 0, 0.06 * W, H);
  });
}

/** pompom fofo: esfera com tufos (centros em espiral de Fibonacci) */
function pompomGeo(): THREE.BufferGeometry {
  const ws = 28,
    hs = 20;
  const g = new THREE.SphereGeometry(1, ws, hs);
  const P = g.attributes.position as THREE.BufferAttribute;
  const n = 22;
  const cs: THREE.Vector3[] = [];
  for (let k = 0; k < n; k++) {
    const y = 1 - (2 * (k + 0.5)) / n,
      r = Math.sqrt(1 - y * y),
      a = k * 2.39996;
    cs.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  const v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).normalize();
    let m = 0;
    for (const c of cs) m = Math.max(m, Math.pow(Math.max(0, v.dot(c)), 10));
    const fio = 0.018 * Math.sin(v.x * 23) * Math.sin(v.y * 19) * Math.sin(v.z * 21);
    v.multiplyScalar(0.84 + 0.2 * m + fio);
    P.setXYZ(i, v.x, v.y, v.z);
  }
  soldaEsfera(g, ws, hs, { cima: true, baixo: true });
  return g;
}

function texPompom(cor: string): THREE.CanvasTexture {
  return canvasTex(256, 128, (g, W, H) => {
    const base = '#fff3f5';
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);
    const r = semente(7);
    g.lineCap = 'round';
    for (let i = 0; i < 700; i++) {
      const x = r() * W,
        y = r() * H,
        a = r() * TAU,
        l = 3 + r() * 5;
      const t = r();
      g.strokeStyle = t < 0.22 ? rgba(mix(base, cor, 0.55), 0.7) : t < 0.6 ? rgba(shade(base, -0.1), 0.6) : rgba('#ffffff', 0.8);
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.6);
      g.stroke();
    }
  });
}

function montaGorro(K: Kit, F: THREE.Group, cor: string, e0: number, bandY: number, molas: Mola[], pts: number[]) {
  const dims = (e: number) => ({ A0: HA + e + 0.01, B0: HB + e + 0.1, C0: HC + e + 0.01 });
  const e = cresce(e0, pts, (ee) => {
    const { A0, B0, C0 } = dims(ee);
    const k = (1 - 0.015 / ((A0 + C0) / 2)) ** 2;
    return (x, y, z) => y <= bandY || (x / A0) ** 2 + (y / B0) ** 2 + (z / C0) ** 2 <= k;
  });
  const { A0, B0, C0 } = dims(e);
  const thB = Math.acos(clamp(bandY / (HB + e), -1, 1));
  const NR = 40;
  const copa = K.mesh(new THREE.SphereGeometry(1, 48, 18, 0, TAU, 0, thB), '#ffffff', { map: texGorro(cor, NR), side: THREE.DoubleSide, corBase: cor });
  copa.scale.set(A0, B0, C0);
  F.add(copa);
  // a dobra: canelada de verdade (a nervura muda a silhueta), acompanhando a copa
  const nd = 34;
  const yc = bandY + 0.048;
  const dobra = cinta(
    (s) => noElipsoide(A0, B0, C0, yc, s * TAU, 0.013),
    () => 0.135,
    (s) => 0.052 + 0.012 * (Math.pow(Math.abs(Math.cos(Math.PI * nd * s)), 0.7) - 0.5),
    nd * 4,
    10,
    0.5,
    true,
  );
  F.add(K.mesh(dobra, '#ffffff', { map: texDobra(shade(cor, -0.03), nd), corBase: cor }));
  // pompom com mola
  const pg = grp(F, 0, B0 - 0.01, 0);
  molas.push({ g: pg, rest: new THREE.Vector3(0, 1, 0), L0: new THREE.Vector3(0, 1, 0), len: 0.08, grav: -0.1, max: 0.5, tau: 0.12, w: 13 });
  const pom = K.mesh(pompomGeo(), '#ffffff', { map: texPompom(cor), corBase: '#fff3f5' });
  pom.scale.setScalar(0.098);
  pom.position.y = 0.062;
  pg.add(pom);
}

// ------------------------------------------------------------------ CHAPÉU

/** perfil acumulado (o torno amostra por comprimento de arco: o v de cada ponto sai daqui) */
function arcoDe(P: Perfil): number[] {
  const Ls = [0];
  for (let i = 1; i < P.length; i++) Ls.push(Ls[i - 1] + Math.hypot(P[i].y - P[i - 1].y, P[i].r - P[i - 1].r));
  const tot = Ls[Ls.length - 1];
  return Ls.map((l) => l / tot);
}

/** fita de gorgorão (u em volta da seção, v ao longo): nervurinhas de lado a lado */
function texGorgorao(cor: string): THREE.CanvasTexture {
  const t = canvasTex(128, 128, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    g.fillStyle = rgba(shade(cor, 0.12), 0.7);
    for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1.6);
  });
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 6);
  return t;
}

/**
 * Chapéu de tecido: copa de lados retos que afinam, quina redonda e tampo quase plano (lê "chapéu" de
 * frente; a cúpula de antes lia capacete), fita de gorgorão com laço, aba caída com a beirada enrolada.
 */
function montaChapeuAba(K: Kit, F: THREE.Group, cor: string, e0: number, bandY: number, pts: number[]) {
  // as medidas da copa por `e`; ela cresce até o cabelo de verdade caber (o chanel e o longo vazavam
  // pela fita dos dois lados: as mechas de baixo saem 6 cm da cabeça e o `vol` delas dizia 2,4)
  const dims = (e: number) => {
    const A = HA + e,
      C = HC + e;
    const thB = Math.acos(clamp(bandY / (HB + e), -1, 1));
    const rb = C * Math.sin(thB) + 0.008,
      y0 = bandY - 0.014,
      topo = HB + e + 0.055,
      rq = 0.075;
    const rt = rb * 0.84,
      ladoAte = topo - rq;
    return { A, C, kx: A / C, thB, rb, y0, topo, rq, rt, ladoAte, rDe: (y: number) => rb + (rt - rb) * clamp((y - y0) / (ladoAte - y0), 0, 1) };
  };
  const e = cresce(e0, pts, (ee) => {
    const d = dims(ee);
    return (x, y, z) => y < bandY || (y <= d.topo - 0.02 && Math.hypot(x / d.kx, z) <= d.rDe(y) - 0.008);
  });
  const { C, kx, rb, y0, topo, rq, rt, ladoAte, rDe } = dims(e);
  const tecido = { corBase: cor };
  // ---- copa: torno (raio no eixo z; o x é esticado por kx)
  const P: Perfil = [];
  for (let i = 0; i <= 8; i++) {
    const y = y0 + ((ladoAte - y0) * i) / 8;
    P.push({ y, r: rDe(y) });
  }
  for (let i = 1; i <= 8; i++) {
    const a = (Math.PI / 2) * (i / 8);
    P.push({ y: ladoAte + rq * Math.sin(a), r: rt - rq + rq * Math.cos(a) });
  }
  const r0 = rt - rq;
  for (let i = 1; i <= 8; i++) {
    const r = r0 * (1 - i / 8);
    P.push({ y: topo + 0.014 * (1 - (r / r0) ** 2), r });
  }
  const vC = arcoDe(P);
  const vDeY = (y: number) => vC[clamp(Math.round(((y - y0) / (ladoAte - y0)) * 8), 0, 8)];
  const vQuina = vC[8],
    vTampo = vC[16];
  const texCopa = canvasTex(128, 256, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    // trama (tecido grosso): diagonais cruzadas bem tênues (período que divide 128: a textura repete em volta)
    g.lineWidth = 1;
    for (const [c, a, d] of [
      [shade(cor, -0.08), 0.32, 1],
      [shade(cor, 0.07), 0.28, -1],
    ] as const) {
      g.strokeStyle = rgba(c, a);
      for (let x = -2 * H; x < W + 2 * H; x += 8) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x + d * H, H);
        g.stroke();
      }
    }
    const Y = (v: number) => (1 - v) * H;
    // costura do tampo (na quina) e pesponto em fileiras no lado
    g.strokeStyle = shade(cor, -0.16);
    g.lineWidth = 2.5;
    for (const v of [vQuina, vTampo]) {
      g.beginPath();
      g.moveTo(0, Y(v));
      g.lineTo(W, Y(v));
      g.stroke();
    }
    g.strokeStyle = shade(cor, 0.2, -0.05);
    g.lineWidth = 1.8;
    g.setLineDash([4, 3]);
    const fil = [bandY + 0.09, bandY + 0.114, bandY + 0.138, bandY + 0.162].map(vDeY);
    for (const v of [...fil, vQuina - 0.012, vTampo - 0.012, vTampo + 0.012]) {
      g.beginPath();
      g.moveTo(0, Y(v));
      g.lineTo(W, Y(v));
      g.stroke();
    }
  });
  texCopa.wrapS = THREE.RepeatWrapping;
  texCopa.repeat.set(6, 1);
  const copa = K.mesh(torno(P, 36, 22), '#ffffff', { map: texCopa, side: THREE.DoubleSide, ...tecido });
  copa.scale.x = kx;
  F.add(copa);
  // ---- a fita: gorgorão escuro, com um laço chato na frente-esquerda dele (onde o 3/4 vê)
  const corF = shade(cor, -0.36);
  const yF = bandY + 0.036;
  const incl = (rb - rt) / (ladoAte - y0);
  const naFita = (s: number): Ponto => {
    const f = s * TAU;
    const R = rDe(yF) + 0.004;
    return { p: new THREE.Vector3(kx * R * Math.sin(f), yF, R * Math.cos(f)), n: new THREE.Vector3(Math.sin(f) / kx, incl, Math.cos(f)).normalize() };
  };
  F.add(K.mesh(cinta(naFita, () => 0.058, () => 0.01, 48, 6, 0.3, true), '#ffffff', { map: texGorgorao(corF), corBase: corF }));
  // o laço em CREME (contraste com a fita escura; roxo-escuro sobre roxo sumia) e de laçadas CHEIAS:
  // os aros vazados de antes liam as letras "op". Nó gordo no meio, duas laçadas em gota e as pontas
  const corL = mix('#fbf0d8', cor, 0.12);
  const laco = noQuadro(new THREE.Group(), naFita, 0.19, 0.012);
  F.add(laco);
  for (const l of [-1, 1]) {
    // a laçada: gota achatada, com a dobra (um tom abaixo) perto do nó
    const al = K.esfera(0.042, 0.027, 0.011, corL, { ol: false }, 14);
    al.position.set(l * 0.044, 0.004, 0.002);
    al.rotation.z = -l * 0.22;
    laco.add(al);
    const dobra = K.esfera(0.016, 0.017, 0.008, shade(corL, -0.12), { ol: false }, 10);
    dobra.position.set(l * 0.019, 0.002, 0.007);
    laco.add(dobra);
    // as pontas soltas, caídas e abertas
    const pt = caixinha(K, 0.019, 0.05, 0.005, 0.003, shade(corL, -0.05), { ol: false });
    pt.position.set(l * 0.014, -0.032, 0.001);
    pt.rotation.z = l * 0.32;
    laco.add(pt);
  }
  laco.add(at(K.esfera(0.017, 0.02, 0.012, shade(corL, -0.06), { ol: false }, 12), 0, 0.002, 0.01));
  // ---- a aba: torno com caída e a beirada enrolada (vivo), pesponto em anéis
  const rIn = rb - 0.03,
    rOut = 0.58,
    re = 0.017,
    t = 0.016,
    queda = 0.06;
  const rv = rOut - re;
  const ym = (r: number) => -queda * Math.pow(clamp((r - rIn) / (rv - rIn), 0, 1), 1.5);
  const Q: Perfil = [];
  const n = 10;
  for (let i = 0; i <= n; i++) {
    const r = rIn + ((rv - rIn) * i) / n;
    Q.push({ y: ym(r) - t / 2, r });
  }
  const yc = ym(rv);
  for (let i = 1; i < 12; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / 12;
    Q.push({ y: yc + re * Math.sin(a) * 0.9, r: rv + re * Math.cos(a) });
  }
  const iTopo = Q.length;
  for (let i = 0; i <= n; i++) {
    const r = rv - ((rv - rIn) * i) / n;
    Q.push({ y: ym(r) + t / 2, r });
  }
  Q.push({ y: ym(rIn) - t / 2, r: rIn });
  const vA = arcoDe(Q);
  const vDe = (r: number) => vA[clamp(iTopo + Math.round(((rv - r) / (rv - rIn)) * n), 0, vA.length - 1)];
  const vB0 = vA[n],
    vB1 = vA[iTopo];
  const texAba = canvasTex(64, 512, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    g.fillStyle = shade(cor, -0.12);
    g.fillRect(0, (1 - vB1) * H, W, (vB1 - vB0) * H);
    g.fillStyle = shade(cor, -0.16);
    g.fillRect(0, (1 - vB0) * H, W, vB0 * H);
    g.strokeStyle = shade(cor, 0.2, -0.05);
    g.lineWidth = 1.8;
    g.setLineDash([3, 3]);
    for (const d of [0.02, 0.04, 0.06, 0.08, 0.1]) {
      const y = (1 - vDe(rv - d)) * H;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
    }
  });
  texAba.wrapS = THREE.RepeatWrapping;
  texAba.repeat.set(36, 1);
  const aba = K.mesh(torno(Q, 36, 26), '#ffffff', { map: texAba, ...tecido });
  aba.scale.x = kx;
  aba.position.y = bandY - 0.006;
  F.add(aba);
}

// ------------------------------------------------------------------ FAIXA (atoalhada)

function texAtoalhado(cor: string): THREE.CanvasTexture {
  const t = canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    const r = semente(11);
    const cla = shade(cor, 0.1),
      esc = shade(cor, -0.11);
    // laçadas: pontinhos com luz em cima e sombra embaixo, em grade desencontrada (periódica em y)
    for (let y = 0; y < H; y += 6)
      for (let x = ((y / 6) % 2) * 3; x < W; x += 6) {
        const jx = (r() - 0.5) * 1.6,
          jy = (r() - 0.5) * 1.6;
        for (const dy of [0, -H, H]) {
          g.fillStyle = rgba(esc, 0.55);
          g.beginPath();
          g.arc(x + jx + 0.7, y + jy + dy + 0.9, 2.1, 0, TAU);
          g.fill();
          g.fillStyle = rgba(cla, 0.85);
          g.beginPath();
          g.arc(x + jx - 0.4, y + jy + dy - 0.5, 1.5, 0, TAU);
          g.fill();
        }
      }
    // o elástico das beiradas (u ≈ 0 e 0,5): faixa canelada mais escura
    for (const x0 of [0, 0.44 * W]) {
      g.fillStyle = shade(cor, -0.08);
      g.fillRect(x0, 0, 0.06 * W, H);
      g.fillStyle = rgba(shade(cor, 0.08), 0.8);
      for (let y = 0; y < H; y += 4) g.fillRect(x0, y, 0.06 * W, 1.4);
    }
  });
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 5);
  return t;
}

function montaFaixa(K: Kit, head: THREE.Group, cor: string, vol: number) {
  // abraça a seção da cabeça na linha do cabelo (por cima do cabelo, sem boiar)
  const G = grp(head, 0, 0, 0);
  G.rotation.x = -0.42;
  // cabelo volumoso (cacheado, black): a nuvem de cachos engolia a faixa. Ela desce pra linha do cabelo
  // (na frente, logo abaixo dos cachos) e sai um pouco pra fora; dos lados e atrás entra nos cachos
  const cheio = vol >= 0.1;
  const yB = cheio ? 0.03 : 0.165;
  const ex0 = cheio ? 0.1 : 0.03 + Math.min(vol, 0.07) * 0.45;
  const larg = 0.074,
    esp = 0.032;
  // e passa POR FORA do cabelo que cruza o caminho dela (a franja de cachos atravessava a faixa e ela
  // virava listra de abelha; os cornrows viravam dente): o afastamento é medido por ângulo no cabelo de
  // verdade, suavizado, com teto — além do teto (a nuvem grande dos lados) ela entra nos cachos
  const NB = 96;
  const ex = new Array<number>(NB).fill(ex0);
  // teto: nos cachos ela sobe até 6,5 cm (passa por cima da franja); no resto só o relevo (cornrows) —
  // com o mesmo teto as box braids, que descem longe da cabeça, faziam dela uma auréola boiando
  const teto = ex0 + (cheio ? 0.065 : 0.02);
  const pts = verticesCabelo(head, G);
  for (let i = 0; i < pts.length; i += 3) {
    const x = pts[i],
      y = pts[i + 1],
      z = pts[i + 2];
    if (Math.abs(y - yB) > larg / 2 + 0.014) continue;
    const phi = Math.atan2(x, z);
    const b = noElipsoide(HA, HB, HC, yB, phi);
    const c = Math.hypot(b.n.x, b.n.z);
    const d = ((x - b.p.x) * b.n.x + (z - b.p.z) * b.n.z) / c;
    // a faixa é mais estreita perto das beiradas: o cacho que só raspa a beirada pede menos
    const borda = 1 - 0.5 * smooth(larg / 2 - 0.01, larg / 2 + 0.014, Math.abs(y - yB));
    const need = ((d + 0.016) / c + esp / 2) * borda + ex0 * (1 - borda);
    const k = (((Math.round((phi / TAU) * NB) % NB) + NB) % NB) | 0;
    if (need > ex[k]) ex[k] = Math.min(teto, need);
  }
  // dilata ±4 amostras (o cacho não escapa entre elas e o borrado não baixa no pico) e borra ±3 (sem degrau)
  const roda = (v: number[], ds: number[], f: (xs: number[]) => number) => v.map((_, i) => f(ds.map((d) => v[(i + d + NB) % NB])));
  let a = roda(ex, [-4, -3, -2, -1, 0, 1, 2, 3, 4], (xs) => Math.max(...xs));
  for (let p = 0; p < 2; p++) a = roda(a, [-3, -2, -1, 0, 1, 2, 3], (xs) => xs.reduce((s, x) => s + x, 0) / xs.length);
  const exDe = (s: number) => {
    // s sai de [0, 1] na costura (a cinta fechada amostra s ± ε pra tangente): índice sempre positivo
    const f = s * NB,
      i = Math.floor(f),
      t = f - i;
    return a[((i % NB) + NB) % NB] * (1 - t) + a[(((i + 1) % NB) + NB) % NB] * t;
  };
  const geo = cinta((s) => noElipsoide(HA, HB, HC, yB, s * TAU, exDe(s)), () => larg, () => esp, 96, 10, 0.5, true);
  G.add(K.mesh(geo, '#ffffff', { map: texAtoalhado(cor), corBase: cor }));
}

// ------------------------------------------------------------------ FONE

function texAlmofada(cor: string, n: number): THREE.CanvasTexture {
  // toro: u em volta do anel, v em volta do tubo — as pregas do couro correm em v
  return canvasTex(256, 64, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < n; i++) {
      const x = (i / n) * W;
      const gr = g.createLinearGradient(x, 0, x + W / n, 0);
      gr.addColorStop(0, rgba(shade(cor, -0.08), 0.9));
      gr.addColorStop(0.5, rgba(shade(cor, 0.07), 0.9));
      gr.addColorStop(1, rgba(shade(cor, -0.08), 0.9));
      g.fillStyle = gr;
      g.fillRect(x, 0, W / n, H);
    }
  });
}

function texAro(cor: string, acolch: boolean): THREE.CanvasTexture {
  return canvasTex(128, 256, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = shade(cor, acolch ? -0.14 : 0.12);
    g.lineWidth = acolch ? 2.4 : 1.6;
    if (acolch) {
      // acolchoado: gomos atravessados
      for (let y = 16; y < H; y += 32) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(W, y);
        g.stroke();
      }
    }
    g.strokeStyle = shade(cor, 0.2, -0.05);
    g.lineWidth = 1.6;
    g.setLineDash([4, 4]);
    for (const x of [0.09, 0.41]) {
      g.beginPath();
      g.moveTo(x * W, 0);
      g.lineTo(x * W, H);
      g.stroke();
    }
  });
}

/** perfil de concha (copo do fone): disco grosso de beiradas redondas */
function perfilConcha(R: number, h: number, re: number): Perfil {
  const p: Perfil = [{ y: 0, r: 0 }];
  for (let i = 0; i <= 5; i++) {
    const a = -Math.PI / 2 + (Math.PI / 2) * (i / 5);
    p.push({ y: re + re * Math.sin(a), r: R - re + re * Math.cos(a) });
  }
  for (let i = 1; i <= 5; i++) {
    const a = (Math.PI / 2) * (i / 5);
    p.push({ y: h - re + re * Math.sin(a), r: R - re + re * Math.cos(a) });
  }
  p.push({ y: h, r: 0 });
  return p;
}

function montaFone(K: Kit, head: THREE.Group, cor: string, vol: number) {
  const casco = '#3a3d52',
    couro = '#2c2e40',
    metal = '#cfd2e4';
  const cy = -0.05;
  const Rc = 0.098;
  const y0 = 0.115; // onde o aro termina e o trilho de ajuste começa
  // medido no cabelo de verdade (o `vol` deixava o aro boiando 5 cm acima do fade e sumia o fone
  // inteiro dentro do black): o copo fica por fora do cabelo na altura da orelha e a almofada de
  // cima ENCOSTA no topo (do cabelo ou, careca, da cabeça)
  const pts = verticesCabelo(head, head);
  for (let t = -1.3; t <= 1.3; t += 0.05) pts.push(HA * Math.sin(t), HB * Math.cos(t), 0);
  let lado = HA + 0.005;
  for (let i = 0; i < pts.length; i += 3) if (Math.abs(pts[i + 1] - cy) < Rc && Math.abs(pts[i + 2]) < Rc * 0.9) lado = Math.max(lado, Math.abs(pts[i]));
  const cx = Math.max(HA + 0.07 + vol * 0.2, lado + 0.066); // centro do copo (e o fim do aro, bem em cima dele)
  // a face de dentro da almofada (o aro é uma elipse com centro em (0, y0)): a menor altura que ainda contém tudo
  const ax = cx - 0.035;
  let RvIn = HB - y0;
  for (let i = 0; i < pts.length; i += 3) {
    const x = pts[i],
      y = pts[i + 1] - y0;
    if (y <= 0 || Math.abs(pts[i + 2]) > 0.045 || Math.abs(x) >= ax) continue;
    RvIn = Math.max(RvIn, y / Math.sqrt(1 - (x / ax) ** 2));
  }
  const Ry = RvIn + 0.035 + 0.002;
  const arco = (R: number, Rv: number, a: number) => (s: number) => {
    const p = (2 * s - 1) * a;
    const pt = new THREE.Vector3(R * Math.sin(p), y0 + Rv * Math.cos(p), 0);
    return { p: pt, n: new THREE.Vector3(pt.x / (R * R), (pt.y - y0) / (Rv * Rv), 0).normalize() };
  };
  // o aro (casco) e a almofada de cima (na cor), por dentro
  head.add(K.mesh(cinta(arco(cx, Ry, Math.PI / 2), () => 0.05, () => 0.02, 24, 6, 0.35), '#ffffff', { map: texAro(casco, false) }));
  head.add(K.mesh(cinta(arco(cx - 0.022, Ry - 0.022, 0.8), () => 0.042, () => 0.026, 16, 6, 0.6), '#ffffff', { map: texAro(cor, true), corBase: cor }));
  for (const s of [-1, 1]) {
    // trilho de ajuste: barrinha de metal com os dentes, do aro até o topo do copo
    const tr = caixinha(K, 0.012, y0 - (cy + Rc) + 0.03, 0.026, 0.004, metal, { ol: false, metal: true });
    tr.position.set(s * cx, (y0 + cy + Rc) / 2 - 0.005, 0);
    head.add(tr);
    for (let i = 0; i < 3; i++) head.add(at(caixinha(K, 0.014, 0.003, 0.028, 0, '#8a8ea8', { ol: false }), s * cx, cy + Rc + 0.01 + i * 0.011, 0));
    // copo: concha escura com a tampa na cor e um aro de metal
    const conc = K.mesh(torno(perfilConcha(Rc, 0.058, 0.018), 14, 8), casco);
    conc.rotation.z = -s * (Math.PI / 2);
    conc.position.set(s * (cx - 0.03), cy, 0);
    head.add(conc);
    const tampa = K.esfera(0.074, 0.074, 0.016, cor, { ol: false }, 10);
    tampa.rotation.y = s * (Math.PI / 2);
    tampa.position.set(s * (cx + 0.028), cy, 0);
    head.add(tampa);
    const anel = K.toro(0.078, 0.005, metal, { ol: false, metal: true }, TAU, 4, 20);
    anel.rotation.y = s * (Math.PI / 2);
    anel.position.set(s * (cx + 0.029), cy, 0);
    head.add(anel);
    // almofada de couro (pregas pintadas), entre o copo e a cabeça
    const alm = K.toro(0.066, 0.03, '#ffffff', { map: texAlmofada(couro, 16) }, TAU, 5, 16);
    alm.rotation.y = s * (Math.PI / 2);
    alm.scale.z = 0.72;
    alm.position.set(s * (cx - 0.04), cy, 0);
    head.add(alm);
  }
}

// ------------------------------------------------------------------ entrada

/** chapéus — no mesmo referencial do cabelo sob chapéu */
/**
 * As cores lisas que o chapéu cria e que a roupa também pode usar, na ordem em que ele as cria (01/12).
 * O three desenha os materiais na ordem em que nasceram, e onde duas peças se cruzam num fio essa ordem
 * decide o pixel. O corpo montado sem a cabeça cria estas primeiro, como quando o chapéu era montado nele
 * (a gola do Seu Antônio é da cor do vivo do boné).
 */
export function coresDoChapeu(id: string, cor: string): string[] {
  if (id === 'bone') return [shade(cor, -0.07), shade(cor, -0.1)];
  if (id === 'fone') return [cor];
  return [];
}

export function montaChapeu(K: Kit, head: THREE.Group, id: string, vol: number, cor: string, frame: THREE.Group | null, molas: Mola[]) {
  // é a primeira chamada DEPOIS do cabelo (motor.ts): óculos e brincos, montados antes dele com o
  // rosto, se acertam com o cabelo aqui (o brinco enterrado num tufo procura um lugar à vista)
  ajustaAoCabelo(head);
  if (!id || id === 'nada') return;
  const bandY = FAIXA_Y[id] ?? 0.06;
  const e = 0.03 + vol;
  if (id === 'faixa') return montaFaixa(K, head, cor, vol);
  if (id === 'fone') return montaFone(K, head, cor, vol);
  const F = frame ?? grp(head, 0, 0, 0);
  if (!frame && CHAPEU_INC[id] !== undefined) F.rotation.x = CHAPEU_INC[id];
  const pts = verticesCabelo(head, F);
  if (id === 'bone') montaBone(K, F, cor, e, bandY, pts);
  else if (id === 'gorro') montaGorro(K, F, cor, e, bandY, molas, pts);
  else if (id === 'chapeu') montaChapeuAba(K, F, cor, e, bandY, pts);
}
