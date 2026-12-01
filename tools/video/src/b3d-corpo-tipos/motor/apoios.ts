// Inclusão (frente corpo-tipos, 18/11): cadeira de rodas, prótese abaixo do joelho, aparelho auditivo.
// Tudo de BRINQUEDO (gordinho, toon, contorno) e calculado das medidas do corpo: a cadeira sai da pose
// sentada (SENTADO, a mesma que ANIM.sentado usa), então o assento fica embaixo do bumbum e o apoio
// embaixo do pé em qualquer corpo e estatura.
import * as THREE from 'three';
import type { Look } from './tipos';
import { Kit, TAU, at, canvasTex, grp, shade, torno, type Perfil } from './kit';
import type { Medidas } from './corpo';
import { SENTADO } from './anim';
import { poe, sup } from './rosto';

const COR_QUADRO = '#7B5CFF';
const COR_PNEU = '#2B3050';
const COR_ESTOFADO = '#3a3f66';
const COR_METAL = '#d6d9f0';

/** onde ficam as coisas da cadeira (espaço da RAIZ do boneco) — o motor leva as mãos aos aros */
export type Cadeira = { aroL: THREE.Vector3; aroR: THREE.Vector3 };

/** tubo reto de a até b (cápsula: ponta redonda, contorno limpo) */
function tubo(K: Kit, a: THREE.Vector3, b: THREE.Vector3, r: number, cor: string, ol = true): THREE.Mesh {
  const m = K.capsula(r, Math.max(1e-3, a.distanceTo(b)), cor, { ol });
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

/** a pose sentada, medida: altura do pivô do quadril, assento, joelho e pé (espaço da raiz) */
export function medidasSentado(M: Medidas) {
  const h = SENTADO.quadril,
    k = SENTADO.joelho;
  const drop = M.LT * (1 - Math.cos(h)) + M.LS * (1 - Math.cos(h + k));
  const hipsY = M.hipY - drop + SENTADO.hy;
  const pivo = hipsY + M.hipPivY;
  // coxa: de (0,−1,0) girada por h em X → (0, −cos h, −sin h)
  const joelho = new THREE.Vector3(0, pivo - Math.cos(h) * M.LT, -Math.sin(h) * M.LT);
  const pe = new THREE.Vector3(0, joelho.y - Math.cos(h + k) * M.LS, joelho.z - Math.sin(h + k) * M.LS);
  // o assento: o mais alto entre o fundo da pelve e a parte de baixo da coxa (o corpo afunda 1 cm na almofada)
  const assento = Math.max(hipsY + M.pBot + 0.02, pivo - M.rT0 * 0.92) - 0.012;
  const costas = new THREE.Vector3();
  M.pelve(-0.04, Math.PI, 0, costas);
  return { hipsY, pivo, joelho, pe, assento, zCostas: costas.z };
}

export function montaCadeira(K: Kit, M: Medidas, root: THREE.Object3D): Cadeira {
  const g = grp(root, 0, 0, 0, 'cadeira');
  const S = medidasSentado(M);
  const yA = S.assento;
  const meia = M.wHip + 0.04; // meia-largura do assento
  const zFundo = S.zCostas - 0.035,
    zFrente = Math.max(0.1, S.joelho.z * 0.78);
  // ---- assento (almofada) e encosto
  const prof = zFrente - zFundo;
  const almofada = K.caixa(meia * 2, 0.07, prof, 0.03, COR_ESTOFADO);
  almofada.position.set(0, yA - 0.035, (zFrente + zFundo) / 2);
  g.add(almofada);
  const hEnc = Math.min(0.5, (M.hipY + M.waistY + M.shY - S.hipsY) * 0.62);
  const encosto = K.caixa(meia * 2, hEnc, 0.06, 0.03, COR_ESTOFADO);
  encosto.position.set(0, yA + hEnc / 2 + 0.01, zFundo - 0.035);
  encosto.rotation.x = -0.08;
  g.add(encosto);
  // ---- rodas grandes: pneu, aro, aro de empurrar, raios, cubo
  const R = Math.min(0.36, yA * 0.66);
  const zR = zFundo + 0.13;
  const xR = meia + 0.055;
  const aros: THREE.Vector3[] = [];
  for (const s of [1, -1]) {
    const roda = grp(g, s * xR, R, zR);
    roda.rotation.y = Math.PI / 2; // o plano da roda é YZ
    roda.add(K.toro(R - 0.026, 0.028, COR_PNEU, {}, TAU, 14, 64));
    roda.add(K.toro(R - 0.06, 0.012, COR_METAL, { ol: false }, TAU, 10, 56));
    const empurra = K.toro(R - 0.05, 0.011, COR_METAL, {}, TAU, 10, 56);
    empurra.position.z = s * 0.045; // pra FORA (o plano local da roda gira: z local = x do mundo)
    roda.add(empurra);
    for (let i = 0; i < 4; i++) {
      // três presilhas do aro de empurrar
      const a = (i / 4) * TAU + 0.4;
      roda.add(at(K.capsula(0.006, 0.035, COR_METAL, { ol: false }), Math.cos(a) * (R - 0.055), Math.sin(a) * (R - 0.055), s * 0.022, Math.PI / 2, 0, 0));
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const raio = K.capsula(0.006, R - 0.08, COR_METAL, { ol: false });
      raio.position.set(Math.cos(a) * (R - 0.06) * 0.5, Math.sin(a) * (R - 0.06) * 0.5, 0);
      raio.rotation.z = a - Math.PI / 2;
      roda.add(raio);
    }
    const cubo = K.mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 20), COR_QUADRO);
    cubo.rotation.x = Math.PI / 2;
    roda.add(cubo);
    // onde a mão pega: no topo do aro, um pouco à frente
    const ang = 0.42;
    aros.push(new THREE.Vector3(s * (xR + 0.045), R + (R - 0.05) * Math.cos(ang), zR + (R - 0.05) * Math.sin(ang)));
  }
  // ---- quadro: trilhos do assento, tubo das costas com manopla, tubo da frente até o apoio do pé
  const pe = S.pe;
  const yApoio = SENTADO.hy - 0.012;
  for (const s of [1, -1]) {
    const x = s * (meia + 0.012);
    const a = new THREE.Vector3(x, yA - 0.075, zFundo - 0.03),
      b = new THREE.Vector3(x, yA - 0.075, zFrente);
    g.add(tubo(K, a, b, 0.016, COR_QUADRO));
    // costas: sobe e dobra pra trás na manopla
    const c = new THREE.Vector3(x, yA + hEnc + 0.04, zFundo - 0.07),
      d = new THREE.Vector3(x, yA + hEnc + 0.05, zFundo - 0.17);
    g.add(tubo(K, a, c, 0.016, COR_QUADRO));
    g.add(tubo(K, c, d, 0.016, COR_QUADRO));
    g.add(tubo(K, d.clone().add(new THREE.Vector3(0, 0, -0.005)), d.clone().add(new THREE.Vector3(0, 0, -0.08)), 0.024, COR_PNEU));
    // frente: desce até o apoio do pé
    const e = new THREE.Vector3(x * 0.85, yApoio + 0.03, pe.z + 0.02);
    g.add(tubo(K, b, e, 0.015, COR_QUADRO));
    // rodinha da frente (com garfo)
    const zr = zFrente - 0.01,
      rr = 0.06;
    const garfo = new THREE.Vector3(x * 0.98, yA - 0.075, zr);
    g.add(tubo(K, garfo, new THREE.Vector3(x * 0.98, rr + 0.02, zr - 0.03), 0.012, COR_QUADRO));
    const rodinha = K.mesh(new THREE.CylinderGeometry(rr, rr, 0.03, 24), COR_PNEU);
    rodinha.rotation.z = Math.PI / 2;
    rodinha.position.set(x * 0.98, rr, zr - 0.05);
    g.add(rodinha);
    // eixo da roda grande até o quadro
    g.add(tubo(K, new THREE.Vector3(x, R, zR), new THREE.Vector3(s * xR, R, zR), 0.012, COR_QUADRO));
    g.add(tubo(K, new THREE.Vector3(x, R, zR), new THREE.Vector3(x, yA - 0.075, zR), 0.013, COR_QUADRO));
  }
  // apoio do pé (uma prancha só)
  const apoio = K.caixa(meia * 1.7, 0.025, 0.2, 0.01, COR_PNEU);
  apoio.position.set(0, yApoio - 0.0125, pe.z + 0.06);
  g.add(apoio);
  K.contornoTudo(g);
  return { aroL: aros[0], aroR: aros[1] };
}

// ------------------------------------------------------------------ prótese abaixo do joelho

/**
 * Prótese no grupo do JOELHO (kn: joelho na origem, canela pra −Y até −LS, pé em −LS). Encaixe
 * colorido sobre o coto (com a manga de silicone cinza passando do joelho), adaptador escuro e a
 * haste de metal até o tênis — ou a lâmina de corrida em "J", sem tênis.
 */
export function montaProtese(K: Kit, M: Medidas, kn: THREE.Object3D, tipo: 'haste' | 'lamina', cor: string) {
  const LS = M.LS,
    rK = M.rK;
  // manga (liner) por cima do joelho
  const manga = K.mesh(
    torno(
      [
        { y: -0.06, r: rK * 1.08 + 0.01 },
        { y: -0.04, r: rK * 1.1 + 0.01 },
        { y: 0.035, r: rK * 1.07 + 0.008 },
        { y: 0.05, r: rK * 1.02 + 0.004 },
      ],
      28,
      10,
    ),
    '#a9aed0',
    { side: THREE.DoubleSide },
  );
  kn.add(manga);
  // encaixe: copo que afunila
  const y0 = -0.045,
    y1 = -0.46 * LS;
  const perfil: Perfil = [
    { y: y1 - 0.02, r: 0 },
    { y: y1 - 0.012, r: 0.03 },
    { y: y1 + 0.02, r: 0.05 },
    { y: -0.24 * LS, r: rK * 0.95 + 0.012 },
    { y: -0.1 * LS, r: rK * 1.12 + 0.014 },
    { y: y0, r: rK * 1.16 + 0.016 },
    { y: y0 + 0.012, r: rK * 1.1 + 0.012 },
  ];
  const tex = canvasTex(256, 128, (c, W, H) => {
    c.fillStyle = cor;
    c.fillRect(0, 0, W, H);
    // faixa e bolinhas (encaixe personalizado — lúdico, não hospitalar)
    c.fillStyle = shade(cor, 0.18);
    for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) {
      c.beginPath();
      c.arc((i + (j % 2) * 0.5) * (W / 10), H * (0.2 + j * 0.18), 5, 0, TAU);
      c.fill();
    }
    c.fillStyle = shade(cor, -0.14);
    c.fillRect(0, H * 0.88, W, H * 0.12);
  });
  const encaixe = K.mesh(torno(perfil, 32, 24), '#ffffff', { map: tex, corBase: cor, side: THREE.DoubleSide });
  kn.add(encaixe);
  // adaptador
  const ad = K.mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.05, 20), COR_PNEU);
  ad.position.y = y1 - 0.03;
  kn.add(ad);
  if (tipo === 'haste') {
    const fim = -LS + 0.02;
    const haste = K.mesh(new THREE.CylinderGeometry(0.018, 0.018, y1 - 0.05 - fim, 18), COR_METAL, { metal: true });
    haste.position.y = (y1 - 0.05 + fim) / 2;
    kn.add(haste);
    // tornozelo da prótese (o "pé" entra no tênis)
    kn.add(at(K.esfera(0.03, 0.026, 0.03, COR_PNEU), 0, fim + 0.01, 0));
  } else {
    // lâmina: placa curva em J (fina na dobra, larga de lado), a ponta apoiada no chão à frente
    const chao = -LS - M.footH;
    const pts = [
      new THREE.Vector3(0, y1 - 0.04, 0.0),
      new THREE.Vector3(0, y1 - 0.2 * LS, -0.035),
      new THREE.Vector3(0, chao + 0.22 * LS, -0.05),
      new THREE.Vector3(0, chao + 0.07, -0.01),
      new THREE.Vector3(0, chao + 0.022, 0.07),
      new THREE.Vector3(0, chao + 0.016, 0.15),
    ];
    const curva = new THREE.CatmullRomCurve3(pts);
    const lamina = K.mesh(new THREE.TubeGeometry(curva, 48, 0.014, 10), COR_PNEU);
    lamina.scale.x = 2.4;
    kn.add(lamina);
    // sola de borracha na ponta
    const sola = K.caixa(0.075, 0.016, 0.1, 0.007, cor);
    sola.position.set(0, chao + 0.008, 0.115);
    kn.add(sola);
  }
}

// ------------------------------------------------------------------ aparelho auditivo

/** atrás das duas orelhas (espaço da cabeça): a peça curva colorida + o tubinho que entra na orelha */
export function montaAparelho(K: Kit, head: THREE.Object3D, cor: string) {
  for (const s of [-1, 1]) {
    // a cápsula (eixo Y) fica de pé, tangente à cabeça, encostada atrás da orelha
    const corpo = poe(K.capsula(0.034, 0.075, cor), s * 1.86, -0.02, 0.02);
    corpo.rotateZ(s * 0.25);
    head.add(corpo);
    const a = sup(s * 1.8, 0.1, 0.05),
      b = sup(s * 1.6, -0.02, 0.06);
    head.add(tubo(K, a, b, 0.009, shade(cor, -0.15), false));
    head.add(at(K.esfera(0.018, 0.018, 0.018, shade(cor, -0.15), { ol: false }), b.x, b.y, b.z));
  }
}

export type { Look };
