// Acessórios da cabeça: óculos e brincos. Saíram de rosto.ts em 25/11/2026 pra serem refinados sem
// mexer no rosto. `oy`/`op` = yaw e pitch dos olhos (o bicho tem os dele; a pessoa usa os de rosto.ts).
//
// v6 (25/11, "suba o detalhe"): armação como tubo numa superelipse (redondo, quadrado de canto macio,
// sol mais largo em cima), lente de verdade (transparente, com reflexo pintado no alto e por fora —
// o olho continua lendo atrás dela), dobradiça e haste que ENCOSTA na cabeça logo depois da dobradiça
// (fica dentro do cabelo, passa por cima da orelha e desce atrás dela: nunca sobra fora da silhueta).
// Só o redondo (metal) tem plaqueta, na cor do aro; os de acetato apoiam a ponte no nariz. A frente
// curva um pouco (a lente de fora recua): no 3/4 a lente de longe não sai mais da cara.
// Óculos de SOL: lente fumê translúcida em degradê (mais clara embaixo, onde o olho feliz fecha) — no
// avatar de 72 px o branco do olho atravessa e a expressão continua lendo.
// Brincos: argola com volume (grossa embaixo, fina onde entra no lóbulo) e ponto = pedrinha lapidada num
// aro de ouro, com um brilho. Os dois se acertam com o cabelo DEPOIS que ele é montado (ajustaAoCabelo).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Look } from './tipos';
import { Kit, TAU, at, canvasTex, loft } from './kit';
import { normalSup, poe, sup } from './superficie';

type Forma = { rx: number; ry: number; ex: number; topo?: number; tubo: number; cor: string; metal: boolean };
// 8–10% mais estreitos que na v5/v6.0: de 3/4 a lente de longe ficava inteira fora da cara
const FORMAS: Record<string, Forma> = {
  redondo: { rx: 0.096, ry: 0.096, ex: 2, tubo: 0.011, cor: '#c99a2e', metal: true },
  quadrado: { rx: 0.108, ry: 0.086, ex: 4.5, tubo: 0.014, cor: '#2a2238', metal: false },
  sol: { rx: 0.104, ry: 0.09, ex: 3.2, topo: 0.12, tubo: 0.013, cor: '#2b2340', metal: false },
};
/** a frente curva: cada lente gira pra trás pelo lado de fora */
const CURVA = 0.24;

/** ponto da superelipse (no plano da lente); `topo` alarga a parte de cima (forma de óculos escuro) */
function pontoForma(F: Forma, a: number, k = 1): THREE.Vector3 {
  const c = Math.cos(a),
    s = Math.sin(a);
  let x = Math.sign(c) * Math.pow(Math.abs(c), 2 / F.ex) * F.rx * k;
  const y = Math.sign(s) * Math.pow(Math.abs(s), 2 / F.ex) * F.ry * k;
  if (F.topo) x *= 1 + F.topo * (y / F.ry);
  return new THREE.Vector3(x, y, 0);
}

/**
 * lente: transparente, com o reflexo no alto e por fora; a de sol é fumê TRANSLÚCIDA (opaca, no avatar
 * de 72 px ela virava uma faixa preta e a pessoa ficava sem olhos), mais clara embaixo
 */
function texLente(sol: boolean): THREE.CanvasTexture {
  return canvasTex(128, 128, (g, W, H) => {
    if (sol) {
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, 'rgba(24,18,44,0.8)');
      gr.addColorStop(0.45, 'rgba(40,30,72,0.6)');
      gr.addColorStop(1, 'rgba(96,74,150,0.3)');
      g.fillStyle = gr;
    } else g.fillStyle = 'rgba(214,226,255,0.12)';
    g.fillRect(0, 0, W, H);
    // reflexo: duas faixas diagonais curtas no quadrante de cima (o meio da lente, onde mora a íris, fica livre)
    g.save();
    g.beginPath();
    g.ellipse(W * 0.5, H * 0.5, W * 0.5, H * 0.5, 0, 0, TAU);
    g.clip();
    g.translate(W * 0.74, H * 0.22);
    g.rotate(0.72);
    g.fillStyle = `rgba(255,255,255,${sol ? 0.6 : 0.55})`;
    g.fillRect(-W * 0.06, -H * 0.3, W * 0.075, H * 0.4);
    g.fillStyle = `rgba(255,255,255,${sol ? 0.4 : 0.35})`;
    g.fillRect(W * 0.05, -H * 0.3, W * 0.028, H * 0.34);
    g.restore();
  });
}

/** tubo fino ao longo de pontos (haste, ponte, braço da plaqueta) */
function tubo(K: Kit, pts: THREE.Vector3[], r: number, cor: string, metal: boolean, seg = 14) {
  return K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), seg, r, 6, false), cor, { ol: false, metal });
}

/** óculos: armação em volta de cada olho, ponte, dobradiça, plaquetas (só no de metal) e hastes até a orelha */
export function montaOculos(K: Kit, head: THREE.Object3D, L: Look, OYo: number, OPo: number) {
  if (!L.oculos || L.oculos === 'nada') return;
  const F = FORMAS[L.oculos] ?? FORMAS.redondo;
  const sol = L.oculos === 'sol';
  const fc = F.cor;
  const lente = texLente(sol);
  const noHead = (f: THREE.Object3D, v: THREE.Vector3) => v.clone().applyQuaternion(f.quaternion).add(f.position);
  const dentro: THREE.Vector3[] = [];
  for (const s of [-1, 1]) {
    // mais rente ao rosto que antes (5 → 4 cm): é a distância da lente que a faz passar da bochecha no 3/4
    const f = poe(new THREE.Group(), s * OYo, OPo, sol ? 0.045 : 0.04);
    f.rotateY(s * CURVA);
    head.add(f);
    // armação: tubo fechado na superelipse (a de sol sem contorno: com ele virava uma tarja preta no 72 px)
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 40; i++) pts.push(pontoForma(F, (i / 40) * TAU));
    f.add(K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), 64, F.tubo, 6, true), fc, { ol: false, metal: F.metal }));
    // lente (a mesma forma, por dentro do aro); UV normalizado pra textura cobrir a lente inteira
    const shp = new THREE.Shape();
    for (let i = 0; i < 40; i++) {
      const p = pontoForma(F, (i / 40) * TAU, 0.97);
      if (i === 0) shp.moveTo(p.x, p.y);
      else shp.lineTo(p.x, p.y);
    }
    const lg = new THREE.ShapeGeometry(shp, 2);
    const P = lg.attributes.position as THREE.BufferAttribute,
      UV = lg.attributes.uv as THREE.BufferAttribute;
    const lx = F.rx * (1 + (F.topo ?? 0));
    for (let i = 0; i < P.count; i++) UV.setXY(i, P.getX(i) / (2 * lx) + 0.5, P.getY(i) / (2 * F.ry) + 0.5);
    const len = K.mesh(lg, '#ffffff', { map: lente, transparent: true, basic: true, ol: false });
    len.position.z = -0.003;
    len.renderOrder = 3;
    f.add(len);
    // dobradiça por fora, na altura de cima do aro
    const fora = pontoForma(F, s > 0 ? 0.32 : Math.PI - 0.32);
    const dob = K.mesh(new RoundedBoxGeometry(0.022, 0.026, 0.022, 1, 0.006), fc, { ol: false, metal: F.metal });
    dob.position.set(fora.x + s * 0.006, fora.y, -0.012);
    f.add(dob);
    // plaqueta (só no de metal): bracinho e almofadinha NA COR DO ARO, miúda, por trás dele (a branca
    // lia uma lágrima escorrendo sob a lente)
    if (F.metal) {
      const pi = pontoForma(F, s > 0 ? Math.PI + 0.75 : -0.75);
      const pad = new THREE.Vector3(pi.x * 0.74, pi.y * 0.6, -0.03);
      f.add(tubo(K, [pi.clone().setZ(-0.004), new THREE.Vector3(pi.x * 0.86, pi.y * 0.72, -0.02), pad], 0.0026, fc, true, 6));
      const pl = K.esfera(0.007, 0.012, 0.004, fc, { ol: false, metal: true }, 8);
      pl.position.copy(pad);
      pl.rotation.y = -s * 0.5;
      f.add(pl);
    }
    // haste: da dobradiça ENCOSTA na cabeça (fica dentro de qualquer cabelo, que é mais grosso que ela),
    // passa por cima da orelha e a ponta desce atrás dela, entrando na cabeça
    const h0 = noHead(f, new THREE.Vector3(fora.x + s * 0.012, fora.y, -0.022));
    const haste = [
      h0,
      sup(s * 1.0, OPo + 0.08, 0.016),
      sup(s * 1.24, OPo + 0.12, 0.006),
      sup(s * 1.46, OPo + 0.14, 0.005),
      sup(s * 1.64, OPo + 0.1, 0.004),
      sup(s * 1.78, OPo - 0.02, -0.006),
    ];
    head.add(tubo(K, haste, sol ? 0.0095 : 0.008, fc, F.metal, 20));
    dentro.push(noHead(f, pontoForma(F, s > 0 ? Math.PI - 0.12 : 0.12)));
  }
  // ponte: arqueada por cima do nariz
  const meio = sup(0, OPo + 0.065, sol ? 0.06 : 0.055);
  head.add(tubo(K, [dentro[0], meio, dentro[1]], sol ? 0.011 : F.tubo * 0.8, fc, F.metal, 12));
}

/** argola com volume: grossa embaixo, fina em cima (onde entra no lóbulo); anel no plano XY, topo em +Y */
function argolaGeo(R: number, r0: number, r1: number): THREE.BufferGeometry {
  const nv = 40,
    nu = 10;
  const c = new THREE.Vector3(),
    rad = new THREE.Vector3(),
    Z = new THREE.Vector3(0, 0, 1);
  const g = loft(
    (v, u, o) => {
      const th = v * TAU;
      c.set(Math.sin(th) * R, Math.cos(th) * R, 0);
      rad.copy(c).normalize();
      const k = 0.5 - 0.5 * Math.cos(th);
      const r = r0 + (r1 - r0) * k * k * (3 - 2 * k);
      const al = u * TAU;
      o.copy(c).addScaledVector(rad, Math.cos(al) * r).addScaledVector(Z, Math.sin(al) * r * 0.9);
    },
    nv,
    nu,
  );
  // fecha a volta (v = 0 e v = 1)
  const N = g.attributes.normal as THREE.BufferAttribute;
  const a = new THREE.Vector3(),
    b = new THREE.Vector3();
  for (let j = 0; j <= nu; j++) {
    a.fromBufferAttribute(N, j).add(b.fromBufferAttribute(N, nv * (nu + 1) + j)).normalize();
    N.setXYZ(j, a.x, a.y, a.z);
    N.setXYZ(nv * (nu + 1) + j, a.x, a.y, a.z);
  }
  N.needsUpdate = true;
  return g;
}

const ARGOLA_R = 0.06;
/** a argola pendurada no lóbulo: `vira` = quanto gira pra frente, `sai` = afastamento pra fora */
function poeArgola(o: THREE.Object3D, s: number, vira: number, sai: number) {
  const lobo = sup(s * 1.47, -0.3, -0.01);
  const n = normalSup(lobo);
  o.position.set(lobo.x + s * 0.02, lobo.y - ARGOLA_R * 0.9, lobo.z + 0.01).addScaledVector(n, sai);
  o.rotation.set(0, s * (Math.PI / 2 - vira), 0);
}

/** o ponto na face de fora da orelha: `yaw` ao longo dela (menor = mais pra frente), `dy` pra baixo, `sai` pra fora */
function poePonto(o: THREE.Object3D, s: number, yaw: number, dy: number, sai: number) {
  const n = normalSup(sup(s * yaw, -0.1));
  o.position.copy(sup(s * yaw, -0.1, -0.03)).addScaledVector(n, 0.05 + sai).add(new THREE.Vector3(0, dy, 0));
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
}

/** brincos no lóbulo das duas orelhas */
export function montaBrincos(K: Kit, head: THREE.Object3D, L: Look) {
  if (!L.brinco || L.brinco === 'nada') return;
  const ouro = '#ffc83d';
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.name = 'brinco';
    g.userData.brinco = { s, tipo: L.brinco === 'ponto' ? 'ponto' : 'argola' };
    head.add(g);
    if (L.brinco === 'ponto') {
      // pedrinha lapidada (icosaedro: as facetas pegam a luz) num aro de ouro, e um brilho — na face de
      // fora do lóbulo da orelha (no ponto do lóbulo da cabeça ela ficava enterrada no cabelo)
      poePonto(g, s, 1.52, -0.05, 0);
      g.add(K.toro(0.022, 0.0068, ouro, { ol: false, metal: true }, TAU, 6, 18));
      const pedra = K.mesh(new THREE.IcosahedronGeometry(1, 0), '#9fe6ff', { ol: false });
      pedra.scale.set(0.02, 0.02, 0.014);
      pedra.position.z = 0.004;
      g.add(pedra);
      g.add(at(K.esfera(0.0055, 0.0055, 0.0055, '#ffffff', { basic: true, ol: false }, 6), 0.007, 0.008, 0.016));
    } else {
      // argola grande, virada uns 50° pra frente (de lado ela era um traço — "não aparecia")
      poeArgola(g, s, 0.9, 0);
      g.add(K.mesh(argolaGeo(ARGOLA_R, 0.0075, 0.0165), ouro, { ol: true, metal: true }));
    }
  }
}

/**
 * A reta bate em algum triângulo da malha? (01/12) O mesmo cálculo do Raycaster do three (os lados que
 * contam, o corte por distância), direto nos números da malha e parando no primeiro acerto: aqui só
 * importa se tapa ou não, e o Raycaster montava cada vértice e cada acerto (~25 ms por cabeça).
 */
const _inv = new THREE.Matrix4(),
  _esf = new THREE.Sphere(),
  _raio = new THREE.Ray(),
  _hit = new THREE.Vector3();
function tapa(rc: THREE.Raycaster, m: THREE.Mesh): boolean {
  const g = m.geometry;
  const lado = (m.material as THREE.Material).side;
  if (!m.layers.test(rc.layers)) return false;
  if (!g.boundingSphere) g.computeBoundingSphere();
  _esf.copy(g.boundingSphere!).applyMatrix4(m.matrixWorld);
  _raio.copy(rc.ray).recast(rc.near);
  if (!_esf.containsPoint(_raio.origin)) {
    if (!_raio.intersectSphere(_esf, _hit)) return false;
    if (_raio.origin.distanceToSquared(_hit) > (rc.far - rc.near) ** 2) return false;
  }
  _raio.copy(rc.ray).applyMatrix4(_inv.copy(m.matrixWorld).invert());
  if (g.boundingBox && !_raio.intersectsBox(g.boundingBox)) return false;
  const P = g.attributes.position.array,
    I = g.index?.array;
  const n = I ? I.length : P.length / 3;
  const { x: ox, y: oy, z: oz } = _raio.origin,
    { x: dx, y: dy, z: dz } = _raio.direction;
  const costas = lado === THREE.BackSide,
    soFrente = costas || lado === THREE.FrontSide;
  for (let t = 0; t + 2 < n; t += 3) {
    let a = (I ? I[t] : t) * 3,
      c = (I ? I[t + 2] : t + 2) * 3;
    const b = (I ? I[t + 1] : t + 1) * 3;
    if (costas) {
      const k = a;
      a = c;
      c = k;
    }
    const ax = P[a],
      ay = P[a + 1],
      az = P[a + 2];
    const e1x = P[b] - ax,
      e1y = P[b + 1] - ay,
      e1z = P[b + 2] - az,
      e2x = P[c] - ax,
      e2y = P[c + 1] - ay,
      e2z = P[c + 2] - az;
    const nx = e1y * e2z - e1z * e2y,
      ny = e1z * e2x - e1x * e2z,
      nz = e1x * e2y - e1y * e2x;
    let DdN = dx * nx + dy * ny + dz * nz;
    let s = 1;
    if (DdN > 0) {
      if (soFrente) continue;
    } else if (DdN < 0) {
      s = -1;
      DdN = -DdN;
    } else continue;
    const qx = ox - ax,
      qy = oy - ay,
      qz = oz - az;
    const u = s * (dx * (qy * e2z - qz * e2y) + dy * (qz * e2x - qx * e2z) + dz * (qx * e2y - qy * e2x));
    if (u < 0) continue;
    const v = s * (dx * (e1y * qz - e1z * qy) + dy * (e1z * qx - e1x * qz) + dz * (e1x * qy - e1y * qx));
    if (v < 0 || u + v > DdN) continue;
    const w = -s * (qx * nx + qy * ny + qz * nz);
    if (w < 0) continue;
    const d = rc.ray.origin.distanceTo(_raio.at(w / DdN, _hit).applyMatrix4(m.matrixWorld));
    if (d >= rc.near && d <= rc.far) return true;
  }
  return false;
}

/**
 * Brincos × cabelo, chamado por montaChapeu (a primeira coisa montada DEPOIS do cabelo). O brinco que
 * ficou atrás do cabelo (o ponto do Seu Antônio sumia no tufo; a argola meio enterrada no puff do black)
 * procura, entre poucas posições do mesmo lóbulo, a mais à vista de frente, de 3/4 e de lado. Teste
 * por raio (de fora pra dentro, só contra o cabelo), umas dezenas por brinco, uma vez na montagem.
 */
export function ajustaAoCabelo(head: THREE.Object3D) {
  const brincos = head.children.filter((o) => o.userData.brinco);
  if (!brincos.length) return;
  const raiz = head.getObjectByName('cabeloRef');
  if (!raiz) return;
  head.updateWorldMatrix(true, true);
  const malhas: THREE.Mesh[] = [];
  raiz.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !o.userData.outline && o.visible) malhas.push(o as THREE.Mesh);
  });
  if (!malhas.length) return;
  const rc = new THREE.Raycaster();
  const W = head.matrixWorld;
  const a = new THREE.Vector3(),
    b = new THREE.Vector3();
  /** o ponto (no referencial da cabeça) é visto de `dir`? */
  const vis = (p: THREE.Vector3, dir: THREE.Vector3) => {
    a.copy(p).applyMatrix4(W);
    b.copy(p).addScaledVector(dir, 0.6).applyMatrix4(W);
    const d = a.distanceTo(b);
    rc.set(b, a.clone().sub(b).normalize());
    rc.far = d - 0.004 * (d / 0.6);
    return !malhas.some((m) => tapa(rc, m));
  };
  for (const g of brincos) {
    const { s, tipo } = g.userData.brinco as { s: number; tipo: string };
    const lado = new THREE.Vector3(s, 0, 0.12).normalize();
    const dirs = [lado, new THREE.Vector3(s, 0, 1).normalize(), new THREE.Vector3(s * 0.35, 0.05, 1).normalize()];
    /** nota de uma pose: quantos pontos de controle × direções estão à vista */
    const nota = (ctrl: THREE.Vector3[]) => {
      g.updateMatrix();
      let n = 0;
      for (const c of ctrl) {
        const p = c.clone().applyMatrix4(g.matrix);
        for (const d of dirs) if (vis(p, d)) n++;
      }
      return n;
    };
    if (tipo === 'ponto') {
      // mais pra frente na orelha, mais embaixo no lóbulo; só sai pra fora (por cima do cabelo que
      // cobre a orelha) se nenhuma ficar à vista
      const poses: [number, number, number][] = [
        [1.52, -0.05, 0],
        [1.44, -0.05, 0],
        [1.5, -0.068, 0],
        [1.42, -0.066, 0],
        [1.44, -0.06, 0.012],
        [1.44, -0.06, 0.024],
      ];
      let melhor = poses[0],
        nm = -1;
      for (const p of poses) {
        poePonto(g, s, ...p);
        const n = nota([new THREE.Vector3(0, 0, 0.006)]);
        if (n > nm) {
          melhor = p;
          nm = n;
        }
        if (n === dirs.length) break;
      }
      poePonto(g, s, ...melhor);
    } else {
      // a argola: gira mais pra frente e sai um pouco do volume até a maior parte ficar à vista
      const ctrl = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => new THREE.Vector3(Math.sin((k / 8) * TAU + 0.4) * ARGOLA_R, Math.cos((k / 8) * TAU + 0.4) * ARGOLA_R, 0));
      const total = ctrl.length * dirs.length;
      let melhor: [number, number] = [0.9, 0],
        nm = -1;
      for (const [vira, sai] of [
        [0.9, 0],
        [1.05, 0.01],
        [1.2, 0.02],
        [1.2, 0.032],
      ] as [number, number][]) {
        poeArgola(g, s, vira, sai);
        const n = nota(ctrl);
        if (n > nm + 1) {
          melhor = [vira, sai];
          nm = n;
        }
        if (n >= total * 0.85) break;
      }
      poeArgola(g, s, ...melhor);
    }
  }
}
