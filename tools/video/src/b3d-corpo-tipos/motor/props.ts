// Mãos-luva (com polegar; aberta e fechada em volta de um cilindro) e objetos de mão de BRINQUEDO:
// gordinhos, tampa grande, proporcionais à mão. A mão fechada abraça o objeto: o objeto passa POR
// DENTRO do anel dos dedos (o "túnel"), não some dentro de uma bola.
//
// Referencial da mão ESQUERDA (a direita é o espelho em X): pulso na origem, mão pendendo em −Y,
// palma virada pra −X (pro corpo), polegar pra +Z (frente). O túnel do punho corre em +Z.
// Cada objeto é montado no PRÓPRIO referencial: centro da pegada na origem, eixo comprido em +Y.
import * as THREE from 'three';
import type { Prop } from './tipos';
import { Kit, TAU, at, canvasTex, grp, shade, torno, type Perfil } from './kit';

export type Pegada = {
  /** raio do túnel do punho (o que passa dentro dos dedos) */
  rg: number;
  /** direção, no referencial do objeto, que o motor alinha com `eixo` */
  cima: THREE.Vector3;
  /** pra onde `cima` aponta por padrão, no espaço do boneco */
  eixo: THREE.Vector3;
  /** dá pra virar de ponta-cabeça sem diferença (halter) */
  simetrico?: boolean;
  /** abertura do anel dos dedos (ângulo do centro do vão, rad) */
  vao?: number;
  /** do centro da pegada até a ponta que vai na BOCA (tampa, bico, borda, canudo), ao longo de +Y */
  ponta?: number;
  /** direção do objeto (no referencial dele) que vira pra FRENTE do boneco, girando em volta do eixo (a capa do livro) */
  face?: THREE.Vector3;
  /** quanto o objeto sobe na mão por padrão (a mão pega a parte de BAIXO, sobra objeto à vista em cima) */
  desliza?: number;
};

const UP = new THREE.Vector3(0, 1, 0);
// Rodada 3: todo objeto de mão tem ≥ 1,3× a altura do punho e sobra acima E abaixo dele, e uma cor
// que contrasta com qualquer pele (branco, ou uma cor viva da paleta) — nada some na mão.
export const PEGADAS: Record<Exclude<Prop, 'nada'>, Pegada> = {
  garrafa: { rg: 0.047, cima: UP, eixo: UP, ponta: 0.205 },
  copo: { rg: 0.054, cima: UP, eixo: UP, ponta: 0.17, desliza: 0.03 },
  coqueteleira: { rg: 0.066, cima: UP, eixo: UP, ponta: 0.235, desliza: 0.02 },
  suco: { rg: 0.054, cima: UP, eixo: UP, ponta: 0.27, desliza: 0.03 },
  xicara: { rg: 0.06, cima: UP, eixo: UP, ponta: 0.12, desliza: 0.04 },
  planta: { rg: 0.06, cima: UP, eixo: UP, desliza: 0.03 },
  halter: { rg: 0.021, cima: UP, eixo: new THREE.Vector3(0, 0, 1), simetrico: true },
  maleta: { rg: 0.016, cima: new THREE.Vector3(0, 0, -1), eixo: UP },
  livro: { rg: 0.03, cima: new THREE.Vector3(0, 0, -1), eixo: UP, vao: -Math.PI / 2, face: new THREE.Vector3(1, 0, 0) },
  // a mão fecha na haste logo abaixo do cabo; o gancho vira pra FRENTE; o motor estica a haste até o chão
  bengala: { rg: 0.022, cima: UP, eixo: UP, face: new THREE.Vector3(0, 0, 1) },
};

// medidas da luva
const LARG = 0.118; // largura da mão (ao longo do túnel)
const DEDO = 0.042; // espessura dos dedos
export const centroPunho = (rg: number) => new THREE.Vector3(-0.024 - rg * 0.32, -0.082 - rg * 0.62, 0);

/**
 * Mão aberta (luva) — relaxada, levemente curva, palma virada um pouco pra trás (de frente vê-se o
 * dorso, não o gume). O polegar corre ao longo da borda da frente apontando pra BAIXO: de frente ele
 * é um volume visível com contorno — apontado pra câmera ele virava uma argola ("rosquinha").
 */
export function maoAberta(K: Kit, pele: string): THREE.Group {
  const g = new THREE.Group();
  const h = new THREE.Group();
  h.rotation.y = -0.42;
  g.add(h);
  // palma + dedos num bloco só (luva), levemente curvado pra dentro
  const pal = K.esfera(0.048, 0.086, 0.066, pele, {}, 24);
  pal.position.set(-0.006, -0.08, 0);
  pal.rotation.z = -0.08;
  h.add(pal);
  const ponta = K.esfera(0.04, 0.05, 0.06, pele, { ol: false }, 20);
  ponta.position.set(-0.02, -0.136, -0.002);
  ponta.rotation.z = -0.28;
  h.add(ponta);
  // polegar: na borda da frente, pra baixo e um pouco pra dentro
  const dir = new THREE.Vector3(-0.3, -0.88, 0.36).normalize();
  const pol = K.capsula(0.026, 0.05, pele);
  pol.position.set(-0.016, -0.05, 0.05).addScaledVector(dir, 0.036);
  pol.quaternion.setFromUnitVectors(UP, dir);
  h.add(pol);
  return g;
}

/** mão fechada em volta de um túnel de raio rg (centro em centroPunho(rg), eixo +Z) */
export function maoFechada(K: Kit, pele: string, rg: number, vao = (55 * Math.PI) / 180): THREE.Group {
  const g = new THREE.Group();
  const C = centroPunho(rg);
  const R = rg + DEDO / 2 + 0.002;
  // anel dos dedos (toro achatado = 4 dedos juntos de luva), com vão onde a palma encosta
  const abre = (72 * Math.PI) / 180;
  const anel = K.mesh(new THREE.TorusGeometry(R, DEDO / 2, 14, 44, TAU - abre), pele);
  anel.scale.z = LARG / DEDO;
  anel.position.copy(C);
  anel.rotation.z = vao + abre / 2;
  g.add(anel);
  // punho VAZIO (correr, comemorar): o túnel fechado — sem o miolo, de frente ele era um anel preto
  if (rg < 0.02) {
    const miolo = K.esfera(R * 0.98, R * 0.98, LARG * 0.46, pele, {}, 20);
    miolo.position.copy(C);
    g.add(miolo);
  }
  // dorso/palma: liga o pulso ao anel
  const dorso = K.esfera(0.05 + rg * 0.12, 0.056 + rg * 0.15, LARG * 0.5, pele, {}, 24);
  dorso.position.set(C.x + R * 0.55, (C.y + 0) * 0.55, 0);
  g.add(dorso);
  // polegar: um volume próprio, com contorno, fechando o vão por cima na frente
  const pol = K.capsula(0.028, 0.058 + rg * 0.3, pele);
  const ang = vao;
  const px = C.x + Math.cos(ang) * (R + 0.006),
    py = C.y + Math.sin(ang) * (R + 0.006);
  pol.position.set(px - 0.01, py, LARG / 2 - 0.012);
  pol.rotation.z = ang + Math.PI / 2 + 0.25;
  g.add(pol);
  return g;
}

// ------------------------------------------------------------------ objetos

const rotulo = (base: string, faixa: string, desenho: (g: CanvasRenderingContext2D, W: number, H: number) => void) =>
  canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);
    desenho(g, W, H);
    void faixa;
  });

/** torno com o perfil dado de baixo pra cima, opcionalmente com textura */
const corpoTorno = (K: Kit, p: Perfil, cor: string, map?: THREE.Texture) => K.mesh(torno(p, 32, Math.max(12, p.length * 3)), map ? '#ffffff' : cor, { map: map ?? null });

export function montaProp(K: Kit, id: Prop): THREE.Group {
  const g = new THREE.Group();
  g.name = 'prop:' + id;
  if (id === 'garrafa') {
    const tex = canvasTex(256, 256, (c, W, H) => {
      c.fillStyle = '#5fd6ff';
      c.fillRect(0, 0, W, H);
      // rótulo branco na parte de baixo (abaixo da mão)
      const y0 = H * 0.6,
        y1 = H * 0.86;
      c.fillStyle = '#ffffff';
      c.fillRect(0, y0, W, y1 - y0);
      c.fillStyle = '#7b5cff';
      for (const x of [0.25, 0.75]) {
        // gota
        const cx = x * W,
          cy = (y0 + y1) / 2 + 4;
        c.beginPath();
        c.moveTo(cx, cy - 22);
        c.quadraticCurveTo(cx + 15, cy, cx + 13, cy + 8);
        c.arc(cx, cy + 8, 13, 0, Math.PI);
        c.quadraticCurveTo(cx - 15, cy, cx, cy - 22);
        c.fill();
      }
      c.fillStyle = 'rgba(255,255,255,0.55)';
      c.fillRect(W * 0.38, 0, 10, y0 - 6);
    });
    const p: Perfil = [
      { y: -0.17, r: 0 },
      { y: -0.168, r: 0.03 },
      { y: -0.158, r: 0.052 },
      { y: -0.14, r: 0.058 },
      { y: -0.06, r: 0.058 },
      { y: -0.03, r: 0.049 },
      { y: 0.03, r: 0.049 },
      { y: 0.06, r: 0.057 },
      { y: 0.1, r: 0.057 },
      { y: 0.13, r: 0.045 },
      { y: 0.148, r: 0.034 },
      { y: 0.152, r: 0 },
    ];
    g.add(corpoTorno(K, p, '#5fd6ff', tex));
    // tampa grande
    const tp: Perfil = [
      { y: 0.14, r: 0 },
      { y: 0.14, r: 0.046 },
      { y: 0.19, r: 0.047 },
      { y: 0.2, r: 0.04 },
      { y: 0.205, r: 0 },
    ];
    g.add(corpoTorno(K, tp, '#f4f5ff'));
    const alca = K.toro(0.022, 0.008, '#f4f5ff', {}, TAU, 8, 20);
    alca.position.set(0, 0.215, 0);
    g.add(alca);
  } else if (id === 'halter') {
    g.add(at(K.mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.2, 18), '#c9ccdc', { metal: true }), 0, 0, 0));
    for (const s of [-1, 1]) {
      const anilha: Perfil = [
        { y: -0.03, r: 0 },
        { y: -0.03, r: 0.07 },
        { y: -0.022, r: 0.086 },
        { y: 0.022, r: 0.086 },
        { y: 0.03, r: 0.07 },
        { y: 0.03, r: 0 },
      ];
      const a = K.mesh(torno(anilha, 36, 14), '#3a3d52');
      a.position.y = s * 0.098;
      g.add(a);
      const aro = K.toro(0.06, 0.009, '#ff8a3d', { ol: false });
      aro.rotation.x = Math.PI / 2;
      aro.position.y = s * 0.13;
      g.add(aro);
      g.add(at(K.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.018, 18), '#9aa0c4'), 0, s * 0.062, 0));
    }
  } else if (id === 'copo') {
    // copo de agua "de vidro": corpo claro azulado, agua azul ate 3/4, brilho vertical, borda clara.
    // A mao pega o terco de baixo; sobra copo acima (e um pouco abaixo) do punho.
    const y0 = -0.075,
      y1 = 0.17;
    const p: Perfil = [
      { y: y0, r: 0 },
      { y: y0, r: 0.05 },
      { y: y0 + 0.012, r: 0.054 },
      { y: y1 - 0.006, r: 0.068 },
      { y: y1, r: 0.07 },
      { y: y1 - 0.004, r: 0.062 },
      { y: y1 - 0.03, r: 0 },
    ];
    const agua = 0.74; // fracao da altura com agua
    const tex = canvasTex(256, 256, (c, W, H) => {
      c.fillStyle = '#eaf7ff';
      c.fillRect(0, 0, W, H);
      const yA = H * (1 - agua);
      const gr = c.createLinearGradient(0, yA, 0, H);
      gr.addColorStop(0, '#8fdcff');
      gr.addColorStop(1, '#4fbcf2');
      c.fillStyle = gr;
      c.fillRect(0, yA, W, H - yA);
      c.fillStyle = '#c9eeff';
      c.fillRect(0, yA - 5, W, 7);
      c.fillStyle = 'rgba(255,255,255,0.8)';
      c.fillRect(W * 0.58, H * 0.06, 12, H * 0.82);
      c.fillRect(W * 0.64, H * 0.12, 5, H * 0.6);
    });
    g.add(corpoTorno(K, p, '#eaf7ff', tex));
    g.add(at(K.mesh(new THREE.CircleGeometry(0.064, 28), '#5cc8ff', { ol: false }), 0, y0 + (y1 - y0) * agua + 0.004, 0, -Math.PI / 2));
  } else if (id === 'coqueteleira') {
    // coqueteleira de whey: corpo LARGO e baixo, tampa de rosca com bico e tampinha, laranja inteira
    // (uma garrafa estreita azul lia como refrigerante/cerveja)
    const cor = '#ff8a3d',
      cor2 = '#e8681c';
    const tex = canvasTex(256, 256, (c, W, H) => {
      c.fillStyle = cor;
      c.fillRect(0, 0, W, H);
      // escala de medida (tracos brancos) e o "po" no fundo
      c.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 5; i++) c.fillRect(W * 0.66, H * (0.16 + i * 0.12), i % 2 ? 14 : 24, 4);
      c.fillStyle = '#fff1df';
      c.fillRect(0, H * 0.86, W, H * 0.14);
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fillRect(W * 0.3, H * 0.08, 10, H * 0.7);
    });
    const p: Perfil = [
      { y: -0.085, r: 0 },
      { y: -0.085, r: 0.058 },
      { y: -0.076, r: 0.066 },
      { y: 0.11, r: 0.072 },
      { y: 0.118, r: 0.068 },
      { y: 0.112, r: 0 },
    ];
    g.add(corpoTorno(K, p, cor, tex));
    const tampa: Perfil = [
      { y: 0.105, r: 0 },
      { y: 0.105, r: 0.076 },
      { y: 0.148, r: 0.076 },
      { y: 0.17, r: 0.058 },
      { y: 0.176, r: 0 },
    ];
    g.add(corpoTorno(K, tampa, cor2));
    // bico (no centro, pra a ponta ir na boca) e a tampinha
    g.add(at(K.mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.05, 16), cor2), 0, 0.2, 0));
    g.add(at(K.mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 16), '#fff1df'), 0, 0.229, 0));
    const ala = K.toro(0.028, 0.009, cor2, {}, Math.PI, 8, 16);
    ala.position.set(0.05, 0.176, 0);
    g.add(ala);
  } else if (id === 'suco') {
    // copo alto: vidro claro na base e na borda, suco laranja no meio, canudo listrado e rodela
    const y0 = -0.075,
      y1 = 0.19;
    const p: Perfil = [
      { y: y0, r: 0 },
      { y: y0, r: 0.05 },
      { y: y0 + 0.012, r: 0.054 },
      { y: y1 - 0.006, r: 0.066 },
      { y: y1, r: 0.068 },
      { y: y1 - 0.004, r: 0.06 },
      { y: y1 - 0.03, r: 0 },
    ];
    g.add(
      corpoTorno(
        K,
        p,
        '#ffa51f',
        canvasTex(128, 128, (c, W, H) => {
          c.fillStyle = '#fff6e8';
          c.fillRect(0, 0, W, H);
          const gr = c.createLinearGradient(0, H * 0.14, 0, H * 0.94);
          gr.addColorStop(0, '#ffb02e');
          gr.addColorStop(1, '#ff8a1f');
          c.fillStyle = gr;
          c.fillRect(0, H * 0.14, W, H * 0.8);
          c.fillStyle = '#ffd27a';
          c.fillRect(0, H * 0.14, W, 4);
          c.fillStyle = 'rgba(255,255,255,0.55)';
          c.fillRect(W * 0.6, H * 0.18, 6, H * 0.66);
        }),
      ),
    );
    g.add(at(K.mesh(new THREE.CircleGeometry(0.06, 28), '#ffc46b', { ol: false }), 0, y1 - 0.034, 0, -Math.PI / 2));
    // canudo listrado (a ponta e a "boca" do suco)
    const can = K.mesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.2, 12),
      '#ffffff',
      {
        map: canvasTex(32, 128, (c, W, H) => {
          c.fillStyle = '#ffffff';
          c.fillRect(0, 0, W, H);
          c.fillStyle = '#ff4f6d';
          for (let y = 0; y < H; y += 24) c.fillRect(0, y, W, 12);
        }),
      },
    );
    can.position.set(-0.012, 0.17, 0.0);
    can.rotation.z = 0.12;
    g.add(can);
    // rodela de laranja na borda
    const rod = K.mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.014, 24, 1, false, 0, Math.PI), '#ffb43d');
    rod.position.set(0.062, y1 - 0.004, 0);
    rod.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    g.add(rod);
  } else if (id === 'xicara') {
    // caneca branca alta com faixa violeta: a mao pega embaixo, a alca fica pra FORA (+X), acima do punho
    const p: Perfil = [
      { y: -0.085, r: 0 },
      { y: -0.085, r: 0.054 },
      { y: -0.075, r: 0.062 },
      { y: 0.12, r: 0.066 },
      { y: 0.124, r: 0.06 },
      { y: 0.105, r: 0 },
    ];
    g.add(
      corpoTorno(
        K,
        p,
        '#f4f5ff',
        canvasTex(128, 128, (c, W, H) => {
          c.fillStyle = '#f7f7ff';
          c.fillRect(0, 0, W, H);
          c.fillStyle = '#7b5cff';
          c.fillRect(0, H * 0.12, W, H * 0.12);
          c.fillStyle = '#ffc83d';
          c.beginPath();
          c.arc(W * 0.75, H * 0.42, 7, 0, TAU);
          c.fill();
        }),
      ),
    );
    g.add(at(K.mesh(new THREE.CircleGeometry(0.058, 28), '#6b3a22', { ol: false }), 0, 0.112, 0, -Math.PI / 2));
    const asa = K.toro(0.036, 0.012, '#f4f5ff', {}, Math.PI * 1.2, 8, 20);
    asa.position.set(0.068, 0.07, 0);
    asa.rotation.set(0, 0, -Math.PI * 0.6);
    g.add(asa);
  } else if (id === 'planta') {
    // vaso BRANCO com faixa terracota (marrom sumia na mao) e folhas grandes
    const vaso: Perfil = [
      { y: -0.085, r: 0 },
      { y: -0.085, r: 0.05 },
      { y: 0.05, r: 0.064 },
      { y: 0.052, r: 0.072 },
      { y: 0.085, r: 0.072 },
      { y: 0.085, r: 0.062 },
      { y: 0.07, r: 0 },
    ];
    g.add(
      corpoTorno(
        K,
        vaso,
        '#f4f5ff',
        canvasTex(128, 128, (c, W, H) => {
          c.fillStyle = '#f6f4ff';
          c.fillRect(0, 0, W, H);
          c.fillStyle = '#e0784e';
          c.fillRect(0, 0, W, H * 0.22);
        }),
      ),
    );
    g.add(at(K.mesh(new THREE.CircleGeometry(0.064, 24), '#5a3a2a', { ol: false }), 0, 0.074, 0, -Math.PI / 2));
    g.add(at(K.capsula(0.009, 0.09, '#3dbb6c'), 0, 0.13, 0));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.4;
      const f = K.esfera(0.034, 0.075, 0.014, i % 2 ? '#3dd68c' : '#2fbf75', {}, 16);
      f.position.set(Math.cos(a) * 0.045, 0.15 + (i % 2) * 0.035, Math.sin(a) * 0.045);
      f.rotation.set(0, -a, 0.95);
      g.add(f);
    }
  } else if (id === 'maleta') {
    // alça no túnel (eixo Y), postes descendo pra +Z, a maleta pendurada em +Z
    g.add(at(K.mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.13, 14), '#4a2f1a'), 0, 0, 0));
    for (const s of [-1, 1]) {
      const p = K.capsula(0.014, 0.03, '#4a2f1a');
      p.position.set(0, s * 0.062, 0.03);
      p.rotation.x = Math.PI / 2;
      g.add(p);
    }
    const caixa = K.caixa(0.075, 0.27, 0.19, 0.022, '#9a6332');
    caixa.position.set(0, 0, 0.145);
    g.add(caixa);
    for (const s of [-1, 1]) for (const x of [-1, 1]) g.add(at(K.caixa(0.012, 0.03, 0.022, 0.004, '#ffc83d', { ol: false, metal: true }), x * 0.04, s * 0.07, 0.07));
  } else if (id === 'bengala') {
    // bengala de madeira com anel dourado e ponteira de borracha. A haste (grupo 'haste', cilindro de
    // 1 de comprimento pra baixo) e a ponteira são esticadas pelo motor até o chão (ajustaBengala).
    const cor = '#8a5534';
    const topo = 0.075;
    const haste = new THREE.Group();
    haste.name = 'haste';
    g.add(haste);
    const cil = K.mesh(new THREE.CylinderGeometry(0.019, 0.019, 1, 16, 1), cor);
    cil.position.y = -0.5;
    haste.add(cil);
    g.add(at(K.mesh(new THREE.CylinderGeometry(0.02, 0.02, topo + 0.01, 16), cor), 0, topo / 2 - 0.005, 0));
    // gancho: meio toro saindo do topo da haste, por cima, pra frente (+Z)
    const R = 0.056;
    const gancho = K.toro(R, 0.022, cor, {}, Math.PI, 12, 28);
    gancho.rotation.y = -Math.PI / 2;
    gancho.position.set(0, topo, R);
    g.add(gancho);
    g.add(at(K.esfera(0.023, 0.023, 0.023, cor, { ol: false }), 0, topo, 2 * R));
    // anel dourado logo abaixo do gancho
    g.add(at(K.mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 18), '#ffc83d', { metal: true }), 0, topo - 0.004, 0));
    const ponteira = K.mesh(new THREE.CylinderGeometry(0.024, 0.027, 0.045, 18), '#2b3050');
    ponteira.name = 'ponteira';
    g.add(ponteira);
  } else if (id === 'livro') {
    // livro GRANDE de capa clara: lombada no tunel (eixo Y), o livro pendurado em +Z, capa virada pra +X
    // (o motor gira o punho pra capa olhar pra frente do boneco; de lado ele era so um gume)
    const capa = K.caixa(0.064, 0.3, 0.25, 0.014, '#fff0c9');
    capa.position.set(0, 0, 0.105);
    g.add(capa);
    const folhas = K.caixa(0.05, 0.28, 0.235, 0.006, '#ffffff', { ol: false });
    folhas.position.set(0, 0, 0.114);
    g.add(folhas);
    // lombada violeta e titulo
    g.add(at(K.caixa(0.068, 0.3, 0.04, 0.01, '#7b5cff'), 0, 0, 0.0));
    for (const s of [-1, 1]) {
      g.add(at(K.caixa(0.004, 0.2, 0.05, 0.002, '#7b5cff', { ol: false }), s * 0.033, 0, 0.13));
      g.add(at(K.caixa(0.004, 0.14, 0.014, 0.002, '#ffc83d', { ol: false }), s * 0.033, 0, 0.18));
    }
  }
  K.contornoTudo(g);
  return g;
}

export type MaoRig = {
  /** grupo da mão (espelhado no lado direito) */
  mao: THREE.Group;
  aberta: THREE.Group;
  /** punho vazio (pra correr etc.) */
  punho: THREE.Group;
  /** porta-objeto: no centro do túnel, girado pro eixo do objeto (+Y) virar o túnel (+Z) */
  porta: THREE.Group;
  pegas: Map<string, THREE.Group>;
  props: Map<Prop, THREE.Group>;
  atual: Prop;
};

export function montaMao(K: Kit, wr: THREE.Object3D, lado: 'L' | 'R', pele: string): MaoRig {
  const mao = grp(wr, 0, 0, 0, 'mao' + lado);
  if (lado === 'R') mao.scale.x = -1;
  const aberta = maoAberta(K, pele);
  mao.add(aberta);
  const punho = maoFechada(K, pele, 0.012);
  punho.visible = false;
  mao.add(punho);
  const porta = new THREE.Group();
  mao.add(porta);
  K.contornoTudo(mao);
  return { mao, aberta, punho, porta, pegas: new Map(), props: new Map(), atual: 'nada' };
}

/** troca o objeto da mão (barato: monta uma vez por objeto e guarda) */
export function trocaProp(K: Kit, m: MaoRig, prop: Prop, pele: string) {
  m.props.forEach((g) => (g.visible = false));
  m.pegas.forEach((g) => (g.visible = false));
  m.atual = prop;
  if (prop === 'nada') {
    m.aberta.visible = true;
    return;
  }
  const P = PEGADAS[prop];
  const key = P.rg.toFixed(3) + '|' + (P.vao ?? 'd');
  let pega = m.pegas.get(key);
  if (!pega) {
    pega = maoFechada(K, pele, P.rg, P.vao);
    K.contornoTudo(pega);
    m.mao.add(pega);
    m.pegas.set(key, pega);
  }
  pega.visible = true;
  m.aberta.visible = false;
  m.punho.visible = false;
  let g = m.props.get(prop);
  if (!g) {
    g = montaProp(K, prop);
    m.porta.add(g);
    m.props.set(prop, g);
  }
  g.visible = true;
  m.porta.position.copy(centroPunho(P.rg));
  m.porta.rotation.set(Math.PI / 2, 0, 0);
  m.porta.updateMatrix();
}

export { shade };
