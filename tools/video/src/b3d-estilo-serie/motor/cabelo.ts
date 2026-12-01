// Cabelo e chapéu. Cada penteado tem duas versões: solta e "sob chapéu" (montada no referencial do
// chapéu: nada acima da faixa — o topo fica dentro da copa —, franja saindo por baixo da aba, laterais
// e rabo/coque/tranças passando por baixo da faixa). A copa é dimensionada pelo volume que sobra.
//
// Rodada 3: cabelo com rampa própria (meio-tom e brilho visíveis no escuro); mechas em GOTA (ponta
// fina) no lugar de faixas de borda reta e bastões; tranças = box braids longas e finas; black com
// menos bolas e maiores, e sob o boné o volume vai pra trás e pra nuca (sem dois pompons de lado);
// boné com aba grossa, curvada pra baixo nas laterais e inclinada, copa mais baixa atrás.
import * as THREE from 'three';
import { Kit, TAU, at, canvasTex, grp, mix, shade, smooth, torno, type Perfil } from './kit';
import { HA, HB, HC } from './corpo';
import { normalSup, poe, sup } from './rosto';

export type Mola = {
  g: THREE.Object3D;
  /** direção de repouso no referencial do pai */
  rest: THREE.Vector3;
  /** eixo local do grupo que aponta ao longo da mecha */
  L0: THREE.Vector3;
  len: number;
  /** quanto a gravidade puxa (0 = segue a cabeça, 1 = pendura reto) */
  grav: number;
  /** ângulo máximo de desvio do repouso */
  max: number;
  /** resposta (s) e oscilação (rad/s) */
  tau: number;
  w: number;
};

const Y = new THREE.Vector3(0, 1, 0);
const CHAPEUS_CHEIOS = ['bone', 'gorro', 'chapeu'];

/** referencial do chapéu: inclinado (frente mais alta), faixa no plano y = FAIXA_Y */
const CHAPEU_INC: Record<string, number> = { bone: -0.27, gorro: -0.12, chapeu: -0.1 };
const FAIXA_Y: Record<string, number> = { bone: 0.085, gorro: 0.035, chapeu: 0.07 };

/** volume (folga radial) que o cabelo sob chapéu ocupa por baixo da copa */
const VOL_SOB: Record<string, number> = { black: 0.05, cacheado: 0.04, cachinhos: 0.03, coque: 0.022, longo: 0.024, chanel: 0.024, ondulado: 0.024, trancas: 0.022, rabo: 0.022 };

/** perfil de GOTA: topo redondo (raio r, centro em y = 0) e ponta fina em y = −len */
export function perfilGota(r: number, len: number, n = 10): Perfil {
  const p: Perfil = [];
  for (let i = n; i >= 0; i--) {
    const a = (i / n) * (Math.PI / 2);
    p.push({ y: r * Math.sin(a), r: r * Math.cos(a) });
  }
  for (let i = 1; i <= n; i++) {
    const u = i / n;
    p.push({ y: -len * u, r: r * Math.pow(1 - u, 1.25) * (1 + 0.25 * Math.sin(Math.PI * u)) });
  }
  p[0].r = 0;
  p[p.length - 1].r = 0;
  return p;
}

/** textura das box braids: chevrons (a trama) em dois tons */
function texTranca(cor: string): THREE.CanvasTexture {
  return canvasTex(64, 256, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = shade(cor, 0.1);
    g.lineWidth = 5;
    for (let y = -16; y < H + 16; y += 16) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W / 2, y + 9);
      g.lineTo(W, y);
      g.stroke();
    }
    g.strokeStyle = shade(cor, -0.08);
    g.lineWidth = 2;
    for (let y = -8; y < H + 16; y += 16) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W / 2, y + 9);
      g.lineTo(W, y);
      g.stroke();
    }
  });
}

export function montaCabelo(K: Kit, head: THREE.Group, id: string, cor: string, chapeu: string, molas: Mola[]): { vol: number; frame: THREE.Group | null } {
  const sob = CHAPEUS_CHEIOS.includes(chapeu);
  const tilt = CHAPEU_INC[chapeu] ?? -0.18;
  const bandY = FAIXA_Y[chapeu] ?? 0.06;
  // referencial: no chapéu, tudo é montado girado pra faixa ficar horizontal em y = bandY
  const F = grp(head, 0, 0, 0, 'cabeloRef');
  if (sob) F.rotation.x = tilt;
  const H = new THREE.Group();
  F.add(H);
  const c1 = cor,
    c2 = shade(cor, -0.05);
  const mat = { side: THREE.DoubleSide, rampa: 'cabelo' as const };
  const ram = { rampa: 'cabelo' as const };
  // ângulo polar (a partir do topo) da faixa no referencial do chapéu
  const thBand = Math.acos(Math.max(-1, Math.min(1, bandY / HB)));
  /** casca esférica: da colatitude t0 a t1, longitude centrada atrás com abertura no rosto (gap) */
  const casca = (t0: number, t1: number, extra: number, gap = 0, cr = c1, yOff = 0, sx = 1) => {
    const g = new THREE.SphereGeometry(1, 44, 22, gap ? Math.PI / 2 + gap / 2 : 0, TAU - gap, t0, t1 - t0);
    const m = K.mesh(g, cr, mat);
    m.scale.set((HA + extra) * sx, HB + extra, HC + extra);
    m.position.y = yOff;
    H.add(m);
    return m;
  };
  /** mecha elipsoide na superfície */
  const mecha = (yaw: number, pitch: number, rx: number, ry: number, rz: number, rot: number, out = 0.02, cr = c1) => {
    const m = poe(K.esfera(rx, ry, rz, cr, ram, 20), yaw, pitch, out);
    m.rotateZ(rot);
    H.add(m);
    return m;
  };
  /** mecha em GOTA pendurada da superfície (yaw, pitch), achatada contra a cabeça; `incl` abre pro lado */
  const gota = (yaw: number, pitch: number, r: number, len: number, incl = 0, out = 0.006, cr = c1, achata = 0.62, pai: THREE.Object3D = H) => {
    const m = K.mesh(torno(perfilGota(r, len), 16, 22), cr, ram);
    const p = sup(yaw, pitch, out);
    const n = normalSup(p);
    m.position.copy(p);
    // eixo local: +Y ao longo da mecha (pra cima), Z = normal da cabeça (achatada contra ela)
    const desce = new THREE.Vector3(0, -1, 0).addScaledVector(n, -n.dot(new THREE.Vector3(0, -1, 0))).normalize();
    const lateral = new THREE.Vector3().crossVectors(n, desce).normalize();
    const dir = desce.clone().applyAxisAngle(n, incl);
    const yL = dir.clone().negate();
    const xL = new THREE.Vector3().crossVectors(yL, n).normalize();
    const zL = new THREE.Vector3().crossVectors(xL, yL).normalize();
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xL, yL, zL));
    m.scale.set(1, 1, achata);
    void lateral;
    pai.add(m);
    return m;
  };
  /** pitch da faixa num yaw (no referencial do chapéu, a faixa é horizontal) */
  const pBand = Math.asin(Math.max(-1, Math.min(1, bandY / HB)));
  /** franja sob a aba: mechas em gota logo abaixo da faixa, na frente */
  const franjaSob = (n: number, larg: number, alt: number, cr = c1) => {
    for (let i = 0; i < n; i++) {
      const k = i - (n - 1) / 2;
      gota(k * larg, pBand - 0.02, 0.06, alt * HB * 0.9, -k * 0.18, 0.01, cr, 0.5);
    }
  };
  /** borda de baixo de uma casca (nuca/laterais) recortada em gotas: nada de borda reta */
  const bordaGotas = (pitch: number, yaw0: number, yaw1: number, n: number, r: number, len: number, cr = c1) => {
    for (let i = 0; i < n; i++) {
      const yaw = yaw0 + ((yaw1 - yaw0) * (i + 0.5)) / n;
      gota(yaw, pitch, r, len * (0.85 + 0.3 * ((i * 7) % 3) * 0.5), 0, 0.016, i % 2 ? c2 : cr, 0.6);
    }
  };
  let vol = 0.035;

  if (id === 'curto' || id === 'ondulado' || id === 'grisalho') {
    const ond = id === 'ondulado';
    if (!sob) {
      const top = casca(0, Math.PI * 0.5, 0.03);
      top.rotation.x = -0.42;
      mecha(-0.42, 0.42, 0.15, 0.08, 0.065, 0.55);
      mecha(-0.06, 0.46, 0.16, 0.08, 0.065, 0.18);
      mecha(0.32, 0.43, 0.14, 0.075, 0.065, -0.4);
      if (ond) for (const s of [-1, 1]) mecha(s * 0.75, 0.32, 0.08, 0.12, 0.06, s * 0.6, 0.025);
    } else {
      franjaSob(3, 0.24, 0.12);
    }
    // laterais e nuca (abaixo da faixa quando sob chapéu)
    const t0 = sob ? thBand + 0.03 : Math.PI * 0.32;
    const t1 = Math.PI * (ond ? 0.72 : sob ? 0.6 : 0.64);
    const nuca = casca(t0, t1, ond ? 0.032 : 0.022, 2.5);
    if (!sob) nuca.rotation.x = -0.12;
    // costeletas em gota (não retângulo)
    for (const s of [-1, 1]) gota(s * 1.2, sob ? pBand - 0.05 : 0.05, 0.05, 0.16, 0, 0.004, c1, 0.55);
    if (sob || ond) bordaGotas(Math.PI / 2 - t1 + 0.06, Math.PI - 1.7, Math.PI + 1.7, 7, ond ? 0.07 : 0.055, ond ? 0.16 : 0.1);
    vol = ond ? 0.04 : 0.03;
  } else if (id === 'fade' || id === 'raspado') {
    const t0 = sob ? thBand + 0.03 : 0;
    const top = casca(t0, Math.PI * 0.62, id === 'fade' ? 0.016 : 0.01, 2.0, id === 'fade' ? c1 : mix(c1, '#888899', 0.15));
    if (!sob) top.rotation.x = -0.3;
    if (id === 'fade' && !sob) {
      // topo um pouco mais alto (crespo baixinho)
      const t = casca(0, Math.PI * 0.36, 0.032);
      t.rotation.x = -0.32;
    }
    vol = 0.02;
  } else if (id === 'calvo') {
    // ferradura dos lados e atrás (nunca no topo) — igual com ou sem chapéu
    const m = casca(Math.PI * 0.4, Math.PI * 0.62, 0.02, 2.5);
    m.rotation.x = 0.05;
    bordaGotas(-0.42, Math.PI - 1.5, Math.PI + 1.5, 6, 0.05, 0.08);
    vol = 0.015;
  } else if (id === 'chanel' || id === 'longo') {
    const longo = id === 'longo';
    if (!sob) {
      const top = casca(0, Math.PI * 0.5, 0.032);
      top.rotation.x = -0.32;
      // franja de lado (acima da sobrancelha: a sobrancelha é desenhada no rosto)
      const bg = new THREE.SphereGeometry(1, 30, 10, Math.PI / 2 - 0.95, 1.9, Math.PI * 0.14, Math.PI * 0.19);
      const fr = K.mesh(bg, c1, mat);
      fr.scale.set(HA + 0.05, HB + 0.045, HC + 0.05);
      fr.rotation.y = longo ? 0.3 : 0;
      H.add(fr);
    } else {
      franjaSob(4, 0.2, 0.13);
    }
    const t0 = sob ? thBand + 0.02 : 0.05;
    const lado = casca(t0, Math.PI * (longo ? 0.66 : 0.62), 0.065, 1.9);
    lado.position.y = 0.012;
    // a borda de baixo do chanel/longo em gotas largas (sem degrau reto)
    bordaGotas(longo ? -0.48 : -0.36, Math.PI - 2.15, Math.PI + 2.15, 9, 0.085, 0.1);
    if (longo) {
      // painel de trás (com mola) e mechas da frente em gota (pontas finas, volume aberto)
      const back = grp(F, 0, -0.06, -0.2);
      molas.push({ g: back, rest: new THREE.Vector3(0, -1, -0.15).normalize(), L0: new THREE.Vector3(0, -1, 0), len: 0.35, grav: 0.35, max: 0.6, tau: 0.18, w: 9 });
      back.add(at(K.esfera(0.36, 0.3, 0.12, c1, ram), 0, -0.24, 0));
      for (let i = -2; i <= 2; i++) {
        const m = K.mesh(torno(perfilGota(0.09, 0.3), 16, 20), i % 2 ? c2 : c1, ram);
        m.position.set(i * 0.13, -0.42, -0.02);
        m.rotation.z = -i * 0.08;
        m.scale.z = 0.55;
        back.add(m);
      }
      for (const s of [-1, 1]) {
        gota(s * 1.12, -0.35, 0.075, 0.32, s * 0.12, 0.03, c1, 0.6);
        gota(s * 1.35, -0.4, 0.07, 0.28, s * 0.05, 0.03, c2, 0.6);
      }
    }
    vol = 0.07;
  } else if (id === 'coque') {
    if (!sob) {
      const top = casca(0, Math.PI * 0.55, 0.03);
      top.rotation.x = -0.36;
      H.add(at(K.esfera(0.16, 0.15, 0.16, c1, ram), 0, HB + 0.07, -0.12));
      const lc = K.toro(0.1, 0.03, '#ff6b7a');
      lc.position.set(0, HB - 0.02, -0.08);
      lc.rotation.x = Math.PI / 2 - 0.5;
      H.add(lc);
      mecha(-0.1, 0.47, 0.17, 0.07, 0.06, -0.15);
    } else {
      franjaSob(3, 0.2, 0.1);
      // coque baixo na nuca, abaixo da faixa
      const p = sup(Math.PI, pBand - 0.42, 0.06);
      H.add(at(K.esfera(0.14, 0.13, 0.12, c1, ram), p.x, p.y, p.z));
      const lc = K.toro(0.085, 0.026, '#ff6b7a');
      const p2 = sup(Math.PI, pBand - 0.42, 0.0);
      lc.position.copy(p2);
      lc.lookAt(new THREE.Vector3(0, p2.y, 0));
      H.add(lc);
    }
    casca(sob ? thBand + 0.03 : Math.PI * 0.35, Math.PI * 0.62, 0.024, 2.4);
    for (const s of [-1, 1]) gota(s * 0.66, sob ? pBand - 0.06 : 0.3, 0.05, 0.17, s * 0.15, 0.004, c1, 0.55);
    vol = 0.05;
  } else if (id === 'rabo') {
    if (!sob) {
      const top = casca(0, Math.PI * 0.52, 0.03);
      top.rotation.x = -0.38;
      mecha(-0.35, 0.42, 0.16, 0.075, 0.06, 0.45);
      mecha(0.15, 0.46, 0.15, 0.075, 0.06, -0.2);
    } else {
      franjaSob(3, 0.22, 0.11);
    }
    casca(sob ? thBand + 0.03 : Math.PI * 0.4, Math.PI * 0.6, 0.024, 2.4);
    for (const s of [-1, 1]) gota(s * 1.17, sob ? pBand - 0.05 : 0.05, 0.048, 0.15, 0, 0.004, c1, 0.55);
    // rabo: sai de trás (sob chapéu, logo abaixo da faixa)
    const pa = sob ? pBand - 0.16 : 0.18;
    const anc = sup(Math.PI, pa, -0.01);
    const lc = K.toro(0.052, 0.022, '#ff6b7a');
    lc.position.copy(anc).add(new THREE.Vector3(0, 0, -0.012));
    lc.rotation.x = 0.4;
    F.add(lc);
    const g = grp(F, anc.x, anc.y, anc.z - 0.03);
    molas.push({ g, rest: new THREE.Vector3(0, -0.8, -0.6).normalize(), L0: new THREE.Vector3(0, -1, 0), len: 0.34, grav: 0.55, max: 1.0, tau: 0.16, w: 10 });
    const rb = K.mesh(torno(perfilGota(0.09, 0.4), 18, 24), c1, ram);
    rb.position.set(0, -0.06, 0);
    rb.scale.z = 0.85;
    g.add(rb);
    vol = 0.04;
  } else if (id === 'trancas') {
    // BOX BRAIDS: tranças finas e longas — atrás descendo pelas costas, duas de cada lado na frente
    // do ombro; o couro cabeludo com as divisões das tranças; pontas com uma conta dourada
    const texTop = canvasTex(256, 128, (g, W, Hh) => {
      g.fillStyle = c1;
      g.fillRect(0, 0, W, Hh);
      g.strokeStyle = shade(c1, 0.045);
      g.lineWidth = 2;
      for (let x = 0; x < W; x += 16) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, Hh);
        g.stroke();
      }
    });
    if (!sob) {
      // linha do cabelo ALTA (a testa aparece: a franja grossa em cima da sobrancelha lia "preocupada")
      const top = K.mesh(new THREE.SphereGeometry(1, 44, 22, 0, TAU, 0, Math.PI * 0.47), '#ffffff', { ...mat, map: texTop });
      top.scale.set(HA + 0.028, HB + 0.028, HC + 0.028);
      top.rotation.x = -0.55;
      H.add(top);
    } else franjaSob(2, 0.3, 0.1);
    casca(sob ? thBand + 0.03 : Math.PI * 0.4, Math.PI * 0.62, 0.03, 2.3);
    const tex = texTranca(c1);
    const tranca = (pai: THREE.Object3D, pts: THREE.Vector3[], r: number, conta = true) => {
      const curva = new THREE.CatmullRomCurve3(pts);
      const m = K.mesh(new THREE.TubeGeometry(curva, 24, r, 8, false), '#ffffff', { map: tex, rampa: 'cabelo' });
      pai.add(m);
      const fim = pts[pts.length - 1];
      pai.add(at(K.esfera(r * 1.05, r * 1.05, r * 1.05, c1, ram, 10), pts[0].x, pts[0].y, pts[0].z));
      if (conta) {
        const d = fim.clone().sub(pts[pts.length - 2]).normalize();
        const c = K.mesh(new THREE.CylinderGeometry(r * 1.35, r * 1.35, r * 2.6, 12), '#ffc83d', { metal: true });
        c.position.copy(fim).addScaledVector(d, -r * 1.2);
        c.quaternion.setFromUnitVectors(Y, d);
        pai.add(c);
      } else pai.add(at(K.esfera(r, r, r, c1, ram, 10), fim.x, fim.y, fim.z));
    };
    // atrás: um leque de tranças que desce pelas costas (grupo com mola)
    const atras = grp(F, 0, -0.05, -0.12);
    molas.push({ g: atras, rest: new THREE.Vector3(0, -1, -0.1).normalize(), L0: new THREE.Vector3(0, -1, 0), len: 0.5, grav: 0.4, max: 0.5, tau: 0.22, w: 8 });
    const nT = 9;
    for (let i = 0; i < nT; i++) {
      const u = i / (nT - 1) - 0.5; // −0,5..0,5 (de um lado ao outro, por trás)
      const yaw = Math.PI + u * 3.2;
      const a = sup(yaw, sob ? pBand - 0.12 : -0.05, 0.02).sub(new THREE.Vector3(0, -0.05, -0.12));
      const fora = new THREE.Vector3(a.x, 0, a.z).normalize();
      const len = 0.78 - Math.abs(u) * 0.22;
      const pts = [a, a.clone().addScaledVector(fora, 0.08).add(new THREE.Vector3(0, -0.2, 0)), a.clone().addScaledVector(fora, 0.12).add(new THREE.Vector3(u * 0.05, -len * 0.62, -0.04)), a.clone().addScaledVector(fora, 0.12).add(new THREE.Vector3(u * 0.08, -len, -0.06))];
      tranca(atras, pts, 0.021 + (i % 2) * 0.003, i % 3 === 1);
    }
    // na frente: duas de cada lado, emoldurando o rosto e caindo na frente do ombro
    for (const s of [-1, 1]) {
      const fr = grp(F, s * 0.3, -0.12, 0.05);
      molas.push({ g: fr, rest: new THREE.Vector3(s * 0.12, -1, 0.08).normalize(), L0: new THREE.Vector3(0, -1, 0), len: 0.4, grav: 0.45, max: 0.5, tau: 0.2, w: 9 });
      for (let k = 0; k < 2; k++) {
        const a = sup(s * (1.28 + k * 0.2), sob ? pBand - 0.1 : 0.02, 0.025).sub(new THREE.Vector3(s * 0.3, -0.12, 0.05));
        const len = 0.62 - k * 0.06;
        const pts = [a, a.clone().add(new THREE.Vector3(s * 0.05, -0.18, 0.02)), a.clone().add(new THREE.Vector3(s * 0.06, -len * 0.62, 0.1 - k * 0.04)), a.clone().add(new THREE.Vector3(s * 0.04, -len, 0.14 - k * 0.05))];
        tranca(fr, pts, 0.021, k === 0);
      }
    }
    vol = 0.04;
  } else if (!sob && K.estilo === 'serie' && (id === 'black' || id === 'cacheado' || id === 'cachinhos')) {
    // SÉRIE: a nuvem de cachos é UMA malha (o 2D desenha um contorno recortado em cachos, não bolas
    // soltas): uma casca em volta da cabeça com calombos redondos (capa esférica por cacho, o maior
    // vence — sem somar), o rosto e a nuca afundados pra dentro do crânio (a linha do cabelo é onde a
    // casca entra na cabeça). O contorno sai só na borda de fora, recortado; o cel marca cada cacho.
    H.add(nuvemDeCachos(K, id, c1));
    vol = id === 'black' ? 0.22 : id === 'cacheado' ? 0.11 : 0.06;
  } else if (id === 'black' || id === 'cacheado' || id === 'cachinhos') {
    // nuvem de cachos: MENOS bolas e MAIORES (cada uma com contorno); sob chapéu o volume vai pra trás
    // e pra nuca — de frente nada de dois pompons simétricos dos lados
    const big = id === 'black' ? 1 : id === 'cacheado' ? 0.35 : 0.12;
    const C = new THREE.Vector3(0, id === 'black' ? 0.06 : 0.03, -0.03);
    const R = sob ? { x: HA + 0.05, y: HB + 0.03, z: HC + 0.1 + 0.06 * big } : { x: HA + 0.07 + 0.11 * big, y: HB + 0.05 + 0.1 * big, z: HC + 0.06 + 0.1 * big };
    const pMin = id === 'black' ? -0.45 : id === 'cacheado' ? -0.75 : -0.2;
    const passoP = id === 'cachinhos' ? 0.36 : 0.4;
    let n = 0;
    for (let p = pMin; p <= 1.52; p += passoP) {
      const passo = Math.max(0.42, 0.42 / Math.max(0.25, Math.cos(p)));
      for (let y = (n++ % 2) * 0.21; y < TAU - 0.05; y += passo) {
        const yy = y > Math.PI ? y - TAU : y;
        // rosto livre
        if (Math.abs(yy) < 1.0 && p < 0.42) continue;
        if (Math.abs(yy) < 0.75 && p < 0.55 && id !== 'black') continue;
        if (sob && Math.abs(yy) < 1.75) continue;
        const r = (id === 'cachinhos' ? 0.1 : 0.13 + 0.05 * big) * (1 + 0.1 * Math.sin(y * 3 + p * 5));
        const pt = new THREE.Vector3(R.x * Math.sin(yy) * Math.cos(p), R.y * Math.sin(p), R.z * Math.cos(yy) * Math.cos(p)).add(C);
        if (sob) {
          // fora da copa: abaixo da faixa (no referencial do chapéu), atrás e na nuca
          if (pt.y > bandY - 0.04) continue;
          pt.y -= 0.03;
        }
        H.add(at(K.esfera(r, r, r, Math.round(y * 7 + p * 3) % 3 === 0 ? c2 : c1, ram, 16), pt.x, pt.y, pt.z));
      }
    }
    // base por baixo (não deixa ver pele entre as bolas)
    casca(sob ? thBand + 0.02 : 0, Math.PI * (id === 'cachinhos' ? 0.6 : 0.66), 0.04, 2.0);
    if (!sob && id !== 'black') {
      // franja de cachos
      for (const yaw of [-0.45, -0.15, 0.15, 0.45]) mecha(yaw, 0.5, 0.09, 0.075, 0.075, 0, 0.03);
    }
    if (sob) franjaSob(id === 'black' ? 4 : 3, 0.22, 0.1);
    vol = id === 'black' ? 0.24 : id === 'cacheado' ? 0.12 : 0.05;
  } else {
    const top = casca(0, Math.PI * 0.5, 0.03);
    top.rotation.x = -0.4;
  }
  if (sob) vol = VOL_SOB[id] ?? 0.012;
  return { vol, frame: sob ? F : null };
}

/** pontos quase uniformes na esfera (espiral de Fibonacci) */
function fibonacci(n: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  const g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    out.push(new THREE.Vector3(Math.cos(g * i) * r, y, Math.sin(g * i) * r));
  }
  return out;
}

/** série: nuvem de cachos numa malha só (ver montaCabelo) */
function nuvemDeCachos(K: Kit, id: string, cor: string): THREE.Mesh {
  const big = id === 'black' ? 1 : id === 'cacheado' ? 0.45 : 0;
  const R = { x: HA + 0.05 + 0.12 * big, y: HB + 0.04 + 0.1 * big, z: HC + 0.05 + 0.1 * big };
  const C = new THREE.Vector3(0, 0.035 + 0.03 * big, -0.03);
  const nC = id === 'cachinhos' ? 64 : 52;
  const centros = fibonacci(nC);
  const cosR = Math.cos(id === 'cachinhos' ? 0.33 : 0.38);
  const altura = 0.085 + 0.04 * big;
  // esfera com UV (a textura dos cachos); a costura e os polos têm a normal média (sem risco no cel)
  const WS = 220,
    HS = 150;
  const geo = new THREE.SphereGeometry(1, WS, HS);
  const P = geo.attributes.position as THREE.BufferAttribute;
  const d = new THREE.Vector3();
  // o rosto livre e a nuca curta: abaixo da linha do cabelo a casca afunda (yaw/pitch da direção)
  const pLinhaFrente = id === 'black' ? 0.36 : 0.5;
  const pNuca = id === 'black' ? -0.55 : id === 'cacheado' ? -0.85 : -0.3;
  for (let i = 0; i < P.count; i++) {
    d.set(P.getX(i), P.getY(i), P.getZ(i)).normalize();
    let bump = 0;
    for (const c of centros) {
      const k = d.dot(c);
      if (k > cosR) {
        const q = (1 - k) / (1 - cosR); // 0 no centro do cacho, 1 na borda
        bump = Math.max(bump, Math.sqrt(Math.max(0, 1 - q)));
      }
    }
    const yaw = Math.atan2(d.x, d.z);
    const pitch = Math.asin(Math.max(-1, Math.min(1, d.y)));
    // máscara: 1 = cabelo, 0 = afunda (rosto na frente, nuca embaixo)
    const frente = smooth(1.25, 0.9, Math.abs(yaw)); // 1 na frente
    const rosto = frente * (1 - smooth(pLinhaFrente - 0.12, pLinhaFrente + 0.08, pitch));
    const nuca = 1 - smooth(pNuca - 0.12, pNuca + 0.1, pitch);
    const m = Math.max(0, 1 - Math.max(rosto, nuca));
    const k = 0.62 + 0.38 * m;
    P.setXYZ(i, C.x + d.x * (R.x + altura * bump * m) * k, C.y + d.y * (R.y + altura * bump * m) * k, C.z + d.z * (R.z + altura * bump * m) * k);
  }
  P.needsUpdate = true;
  geo.computeVertexNormals();
  const N = geo.attributes.normal as THREE.BufferAttribute;
  const n = new THREE.Vector3(),
    n2 = new THREE.Vector3();
  const cols = WS + 1;
  for (let iy = 0; iy <= HS; iy++) {
    const a0 = iy * cols,
      a1 = iy * cols + WS;
    if (iy === 0 || iy === HS) {
      n.set(0, 0, 0);
      for (let ix = 0; ix <= WS; ix++) n.add(n2.fromBufferAttribute(N, a0 + ix));
      n.normalize();
      for (let ix = 0; ix <= WS; ix++) N.setXYZ(a0 + ix, n.x, n.y, n.z);
    } else {
      n.fromBufferAttribute(N, a0).add(n2.fromBufferAttribute(N, a1)).normalize();
      N.setXYZ(a0, n.x, n.y, n.z);
      N.setXYZ(a1, n.x, n.y, n.z);
    }
  }
  N.needsUpdate = true;
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  // a textura: a cor do cabelo + um "c" de tinta em cada cacho (o 2D marca os cachos com esse traço),
  // do lado de baixo do calombo. UV da SphereGeometry: u = phi/2π (x = −cos φ · sen θ, z = sen φ · sen θ),
  // canvas y = θ/π (o topo do canvas é o polo de cima).
  const TWc = 2048,
    THc = 1024;
  const corTraco = mix(cor, '#2A1C6E', 0.38);
  const tex = canvasTex(TWc, THc, (g) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, TWc, THc);
    g.strokeStyle = corTraco;
    g.lineCap = 'round';
    const raio = Math.acos(cosR) * 0.58;
    centros.forEach((c, i) => {
      const theta = Math.acos(Math.max(-1, Math.min(1, c.y)));
      let phi = Math.atan2(c.z, -c.x);
      if (phi < 0) phi += TAU;
      const st = Math.max(0.2, Math.sin(theta));
      const x = (phi / TAU) * TWc,
        y = (theta / Math.PI) * THc;
      const rx = ((raio * TWc) / TAU) / st,
        ry = (raio * THc) / Math.PI;
      const giro = ((i * 2.399) % 1) * 0.9 - 0.45;
      g.lineWidth = 0.028 * (THc / Math.PI);
      for (const dx of [-TWc, 0, TWc]) {
        g.beginPath();
        g.ellipse(x + dx, y, rx, ry, 0, 0.35 + giro, 2.55 + giro);
        g.stroke();
      }
    });
  });
  return K.mesh(geo, '#ffffff', { rampa: 'cabelo', map: tex, corBase: cor });
}

/** aba de boné: meio disco GROSSO, curvado pra baixo nas laterais (lê de frente; plano, ele some de gume) */
function abaBone(K: Kit, cor: string, R: number, D: number, esp: number): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 40, 1, false, -Math.PI / 2, Math.PI);
  const P = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i) * R,
      z = P.getZ(i) * D;
    const yy = P.getY(i) * esp * (1 - 0.35 * Math.pow(Math.abs(x) / R, 2)); // borda um pouco mais fina
    const cai = 0.085 * Math.pow(Math.abs(x) / R, 2) + 0.02 * (z / D); // laterais e ponta descem
    P.setXYZ(i, x, yy - cai, z);
  }
  geo.computeVertexNormals();
  return K.mesh(geo, cor);
}

/** chapéus — no mesmo referencial do cabelo sob chapéu */
export function montaChapeu(K: Kit, head: THREE.Group, id: string, vol: number, cor: string, frame: THREE.Group | null, molas: Mola[], cor2?: string) {
  if (!id || id === 'nada') return;
  const bandY = FAIXA_Y[id] ?? 0.06;
  const F = frame ?? grp(head, 0, 0, 0);
  if (!frame && CHAPEU_INC[id] !== undefined) F.rotation.x = CHAPEU_INC[id];
  const e = 0.03 + vol;
  // colatitude da faixa na copa (elipsoide com folga e)
  const thB = Math.acos(Math.max(-1, Math.min(1, bandY / (HB + e))));
  if (id === 'bone') {
    // copa: gomos com costura, sem "escudo" branco (lia como alvo/auréola); botão da cor do boné
    const tex = canvasTex(512, 256, (g, W, H) => {
      g.fillStyle = cor;
      g.fillRect(0, 0, W, H);
      g.strokeStyle = shade(cor, -0.12);
      g.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        const x = (i / 6) * W + W / 12;
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, H);
        g.stroke();
      }
      g.strokeStyle = shade(cor, 0.12);
      g.lineWidth = 2;
      g.setLineDash([6, 5]);
      g.beginPath();
      g.moveTo(0, H - 10);
      g.lineTo(W, H - 10);
      g.stroke();
    });
    // a copa é um pouco mais baixa que um hemisfério (achatada em y), e a faixa continua em bandY
    const ky = 0.9;
    const Ry = (HB + e + 0.02) * ky;
    const thC = Math.acos(Math.max(-1, Math.min(1, bandY / Ry)));
    const copa = K.mesh(new THREE.SphereGeometry(1, 40, 18, 0, TAU, 0, thC), '#ffffff', { map: tex, side: THREE.DoubleSide });
    copa.scale.set(HA + e, Ry, HC + e);
    F.add(copa);
    F.add(at(K.esfera(0.032, 0.02, 0.032, shade(cor, -0.06)), 0, Ry + 0.004, 0));
    // faixa
    const rB = Math.sin(thC);
    const faixa = K.toro(1, 0.016, shade(cor, -0.08));
    faixa.rotation.x = Math.PI / 2;
    faixa.scale.set((HA + e) * rB + 0.004, (HC + e) * rB + 0.004, 1);
    faixa.position.y = bandY;
    F.add(faixa);
    // aba: grossa, longa, curvada nas laterais e inclinada ~12° pra baixo no mundo (o referencial do
    // chapéu já sobe a frente em CHAPEU_INC — a aba desconta isso)
    const aba = abaBone(K, shade(cor, -0.04), 0.3, 0.3, 0.032);
    aba.position.set(0, bandY + 0.004, (HC + e) * rB - 0.075);
    aba.rotation.x = -(CHAPEU_INC.bone ?? 0) + 0.13;
    F.add(aba);
  } else if (id === 'gorro') {
    const copa = K.mesh(
      new THREE.SphereGeometry(1, 40, 18, 0, TAU, 0, thB),
      '#ffffff',
      {
        map: canvasTex(512, 256, (g, W, H) => {
          g.fillStyle = cor;
          g.fillRect(0, 0, W, H);
          g.fillStyle = shade(cor, -0.05);
          for (let x = 0; x < W; x += 16) g.fillRect(x, 0, 6, H);
        }),
        side: THREE.DoubleSide,
      },
    );
    copa.scale.set(HA + e + 0.01, HB + e + 0.1, HC + e + 0.01);
    F.add(copa);
    const rB = Math.sin(thB);
    const barra = K.toro(1, 0.055, shade(cor, -0.07), {}, TAU, 14, 48);
    barra.rotation.x = Math.PI / 2;
    barra.scale.set((HA + e) * rB + 0.02, (HC + e) * rB + 0.02, 1.15);
    barra.position.y = bandY + 0.03;
    F.add(barra);
    const pg = grp(F, 0, HB + e + 0.09, 0);
    molas.push({ g: pg, rest: new THREE.Vector3(0, 1, 0), L0: new THREE.Vector3(0, 1, 0), len: 0.08, grav: -0.1, max: 0.5, tau: 0.12, w: 13 });
    pg.add(at(K.esfera(0.085, 0.085, 0.085, '#fff3f5'), 0, 0.05, 0));
  } else if (id === 'chapeu') {
    const rB = Math.sin(thB);
    const copa = K.mesh(new THREE.SphereGeometry(1, 40, 14, 0, TAU, 0, thB), cor, { side: THREE.DoubleSide });
    copa.scale.set(HA + e, HB + e + 0.08, HC + e);
    F.add(copa);
    const fita = K.toro(1, 0.03, shade(cor, -0.35));
    fita.rotation.x = Math.PI / 2;
    fita.scale.set((HA + e) * rB + 0.006, (HC + e) * rB + 0.006, 1.4);
    fita.position.y = bandY + 0.03;
    F.add(fita);
    const aba = K.mesh(new THREE.CylinderGeometry(0.62, 0.64, 0.024, 48), shade(cor, -0.04));
    aba.position.y = bandY - 0.004;
    F.add(aba);
  } else if (id === 'faixa') {
    // faixa de cabelo: abraça a seção da cabeça na linha do cabelo (por cima do cabelo, sem boiar)
    const G = grp(head, 0, 0, 0);
    G.rotation.x = -0.42;
    const yB = 0.165;
    const k = Math.sqrt(1 - (yB / HB) * (yB / HB));
    const ex = 0.03 + Math.min(vol, 0.07) * 0.45;
    const serie = K.estilo === 'serie';
    const t = K.toro(1, 0.026, cor, {}, TAU, 12, 64);
    t.rotation.x = Math.PI / 2;
    // série: a faixa do 2D é LARGA (da testa até perto da sobrancelha), na cor de detalhe da roupa, com
    // um fio na cor da pessoa
    t.scale.set(HA * k + ex, HC * k + ex, serie ? 2.5 : 1.35);
    t.position.y = yB;
    G.add(t);
    if (serie && cor2) {
      const fio = K.toro(1, 0.011, cor2, { ol: false }, TAU, 8, 64);
      fio.rotation.x = Math.PI / 2;
      fio.scale.set(HA * k + ex + 0.021, HC * k + ex + 0.021, 1);
      fio.position.y = yB + 0.012;
      G.add(fio);
    }
  } else if (id === 'fone') {
    const R = HA + 0.06 + vol * 0.8;
    const arco = K.toro(R, 0.026, '#3a3d52', {}, Math.PI, 8, 30);
    arco.scale.y = (HB + 0.08 + vol * 0.6) / R;
    arco.position.y = -0.02;
    head.add(arco);
    for (const s of [-1, 1]) {
      head.add(at(K.mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.075, 28), '#3a3d52'), s * (HA + 0.03), -0.05, 0, 0, 0, Math.PI / 2));
      head.add(at(K.mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 28), cor, { ol: false }), s * (HA + 0.072), -0.05, 0, 0, 0, Math.PI / 2));
    }
  }
}

export { normalSup, Y };
