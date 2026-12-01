// Calçados (gordinhos, de brinquedo) e acessórios que encostam na ROUPA (colar, mochila, relógio):
// tudo calculado da seção do corpo + folga, pra nada ficar enterrado nem boiando.
import * as THREE from 'three';
import type { Look } from './tipos';
import { Kit, TAU, at, canvasTex, grp, luma, shade } from './kit';
import type { Medidas } from './corpo';
import { anelSecao, raioEm } from './roupa';

export function montaPes(K: Kit, M: Medidas, L: Look, rig: Record<string, THREE.Object3D>, pele: string) {
  const tipo = L.pes || 'tenis';
  const cor = L.corPes || (tipo === 'tenis' ? '#f4f5ff' : tipo === 'sapato' ? '#3a2a22' : tipo === 'bota' ? '#6b4a2b' : tipo === 'chinelo' ? '#ff8a3d' : '#f4f5ff');
  const fh = M.footH;
  for (const s of [1, -1]) {
    const ft = rig[s > 0 ? 'ftL' : 'ftR'];
    // pé de brinquedo: um pouco grande (escala a partir da sola, pra continuar no chão)
    const sola0 = grp(ft, 0, -fh, 0, 'pe');
    sola0.scale.setScalar(1.18);
    const g = grp(sola0, 0, fh, 0);
    if (tipo === 'tenis') {
      const sola = luma(cor) > 0.8 ? '#c9cde6' : '#f4f5ff';
      g.add(at(K.caixa(0.122, 0.044, 0.235, 0.02, sola), 0, -fh + 0.022, 0.036));
      const up = K.mesh(
        new THREE.SphereGeometry(1, 32, 20),
        '#ffffff',
        {
          map: canvasTex(256, 128, (c, W, H) => {
            c.fillStyle = cor;
            c.fillRect(0, 0, W, H);
            // biqueira e faixa lateral
            c.fillStyle = shade(cor, luma(cor) > 0.6 ? -0.08 : 0.12);
            c.fillRect(W * 0.17, H * 0.45, W * 0.16, H * 0.55);
            c.fillStyle = luma(cor) > 0.8 ? '#7b5cff' : '#f4f5ff';
            c.beginPath();
            c.moveTo(W * 0.5, H * 0.75);
            c.quadraticCurveTo(W * 0.62, H * 0.55, W * 0.75, H * 0.6);
            c.lineTo(W * 0.75, H * 0.68);
            c.quadraticCurveTo(W * 0.62, H * 0.65, W * 0.52, H * 0.82);
            c.fill();
            c.beginPath();
            c.moveTo(W * 0.0, H * 0.75);
            c.quadraticCurveTo(W * -0.12, H * 0.55, W * 0.25 - W * 0.5, H * 0.6);
            c.fill();
          }),
        },
      );
      up.scale.set(0.061, 0.056, 0.112);
      up.position.set(0, -fh + 0.062, 0.03);
      g.add(up);
      // lingueta + cadarço
      const tz = [0.045, 0.07, 0.093];
      for (const z of tz) {
        const zz = (z - 0.03) / 0.112;
        const yy = -fh + 0.062 + 0.056 * Math.sqrt(Math.max(0, 1 - zz * zz));
        const c = K.capsula(0.0065, 0.04, '#ffffff', { ol: false });
        c.rotation.z = Math.PI / 2;
        c.position.set(0, yy + 0.002, z);
        c.rotation.x = -Math.asin(Math.min(0.9, zz)) * 0.9;
        g.add(c);
      }
      const col = K.toro(M.rA + 0.012, 0.014, shade(cor, -0.06));
      col.rotation.x = Math.PI / 2 - 0.15;
      col.position.set(0, -0.005, -0.005);
      g.add(col);
    } else if (tipo === 'sapato') {
      g.add(at(K.caixa(0.112, 0.026, 0.22, 0.012, shade(cor, -0.12)), 0, -fh + 0.013, 0.034));
      g.add(at(K.caixa(0.1, 0.03, 0.05, 0.01, shade(cor, -0.12)), 0, -fh + 0.02, -0.05));
      const up = K.esfera(0.058, 0.046, 0.108, cor);
      up.position.set(0, -fh + 0.052, 0.032);
      g.add(up);
      const col = K.toro(M.rA + 0.008, 0.01, shade(cor, -0.1));
      col.rotation.x = Math.PI / 2 - 0.15;
      col.position.set(0, -0.012, -0.004);
      g.add(col);
    } else if (tipo === 'bota') {
      g.add(at(K.caixa(0.124, 0.04, 0.23, 0.016, shade(cor, -0.3)), 0, -fh + 0.02, 0.034));
      g.add(at(K.esfera(0.062, 0.058, 0.11, cor), 0, -fh + 0.062, 0.032));
      const cano = K.mesh(new THREE.CylinderGeometry(M.rA + 0.022, M.rA + 0.018, 0.13, 24), cor);
      cano.position.set(0, 0.02, 0);
      g.add(cano);
      const borda = K.toro(M.rA + 0.022, 0.012, shade(cor, -0.12));
      borda.rotation.x = Math.PI / 2;
      borda.position.y = 0.085;
      g.add(borda);
    } else if (tipo === 'casco') {
      // VACA descalça: casco fendido (dois lóbulos — a fenda é o contorno entre eles) com coroa no tornozelo
      for (const k of [-1, 1]) {
        const lobo = K.esfera(0.036, 0.05, 0.082, cor);
        lobo.position.set(k * 0.03, -fh + 0.05, 0.026);
        lobo.rotation.y = k * 0.1;
        g.add(lobo);
      }
      const coroa = K.esfera(M.rA + 0.016, 0.034, M.rA + 0.02, cor);
      coroa.position.set(0, -fh + 0.088, 0.0);
      g.add(coroa);
    } else if (tipo === 'pata') {
      // GATO descalço: pata redonda com três dedinhos (o contorno marca os dedos)
      g.add(at(K.esfera(0.06, 0.046, 0.094, cor), 0, -fh + 0.046, 0.034));
      for (const k of [-1, 0, 1]) g.add(at(K.esfera(0.024, 0.022, 0.026, cor, {}, 16), k * 0.03, -fh + 0.05, 0.106 - Math.abs(k) * 0.008));
      g.add(at(K.esfera(M.rA + 0.01, 0.04, M.rA + 0.014, cor), 0, -fh + 0.08, 0.0));
    } else {
      // chinelo / meia: o pé aparece
      const corPe = tipo === 'meia' ? cor : pele;
      g.add(at(K.esfera(0.055, 0.048, 0.1, corPe), 0, -fh + 0.05, 0.03));
      if (tipo === 'chinelo') {
        g.add(at(K.caixa(0.11, 0.02, 0.22, 0.01, cor), 0, -fh + 0.01, 0.034));
        const tira = K.toro(0.05, 0.008, shade(cor, -0.1), {}, Math.PI, 8, 20);
        tira.position.set(0, -fh + 0.05, 0.06);
        tira.rotation.set(-0.5, 0, 0);
        g.add(tira);
      } else {
        const c = K.toro(M.rA + 0.006, 0.01, shade(cor, -0.08));
        c.rotation.x = Math.PI / 2;
        c.position.y = 0.04;
        g.add(c);
      }
    }
  }
}

const OFF = 0.013;

export function montaAcessorios(K: Kit, M: Medidas, L: Look, rig: Record<string, THREE.Object3D>) {
  const peito = rig.peito;
  // ---------- colar: segue a seção do tronco por FORA da roupa
  const rG = M.neckR + 0.022;
  const qG = Math.sqrt(Math.max(0, 1 - Math.pow(rG / (M.shX + 0.004), 2)));
  const yGola = M.yS + qG * (M.yTop - M.yS) * 0.985;
  const yCol = (th: number) => yGola - 0.03 - 0.085 * Math.pow(0.5 + 0.5 * Math.cos(th), 1.6);
  const pCol = (th: number, extra: number, o: THREE.Vector3) => M.tronco(yCol(th), th, OFF + extra, o);
  if (L.colar === 'corrente' || L.colar === 'medalha') {
    peito.add(anelSecao(K, (t, o) => pCol(t, 0.009, o), 0.0075, '#ffc83d', 72, false));
  }
  if (L.colar === 'perolas') {
    for (let i = 0; i < 26; i++) {
      const o = new THREE.Vector3();
      pCol((i / 26) * TAU, 0.014, o);
      peito.add(at(K.esfera(0.014, 0.014, 0.014, '#fbf6ff', { ol: false }, 12), o.x, o.y, o.z));
    }
  }
  if (L.colar === 'medalha') {
    const o = new THREE.Vector3();
    pCol(0, 0.02, o);
    const md = K.mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.014, 28), '#ffc83d', { metal: true });
    md.rotation.x = Math.PI / 2 - 0.25;
    md.position.set(o.x, o.y - 0.035, o.z + 0.004);
    peito.add(md);
  }
  // ---------- mochila
  if (L.costas === 'mochila') {
    const o = new THREE.Vector3();
    M.tronco(M.yChest - 0.05, Math.PI, OFF, o);
    const corM = '#ff8a3d';
    const b = K.caixa(M.wChest * 1.25, 0.32, 0.12, 0.05, corM);
    b.position.set(0, M.yChest - 0.06, o.z - 0.055);
    peito.add(b);
    const bolso = K.caixa(M.wChest * 0.9, 0.12, 0.05, 0.025, shade(corM, -0.08));
    bolso.position.set(0, M.yChest - 0.15, o.z - 0.125);
    peito.add(bolso);
    for (const s of [-1, 1]) {
      const pts = [
        [s * 0.45, M.yChest - 0.02],
        [s * 0.8, M.yS - 0.01],
        [s * 1.45, M.yS + 0.04],
        [s * 2.2, M.yS - 0.0],
        [s * 2.6, M.yChest + 0.05],
      ].map(([t, y]) => {
        const p = new THREE.Vector3();
        M.tronco(y, t, OFF + 0.012, p);
        return p;
      });
      const tube = K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.016, 8), shade(corM, -0.15));
      peito.add(tube);
    }
  }
  // ---------- pulso
  if (L.pulso && L.pulso !== 'nada') {
    const el = rig.elL;
    const y = -M.LF + 0.045;
    const r = raioEm(M.pAnte, y) + (['moletom', 'jaqueta', 'blazer', 'manga-longa', 'pijama'].includes(L.cima) ? OFF + 0.012 : 0.004);
    if (L.pulso === 'relogio') {
      const pul = K.toro(r + 0.004, 0.011, '#2b3050', { ol: false });
      pul.rotation.x = Math.PI / 2;
      pul.position.y = y;
      el.add(pul);
      const vis = K.mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.014, 24), '#ffc83d', { metal: true });
      vis.rotation.z = Math.PI / 2;
      vis.position.set(r + 0.01, y, 0);
      el.add(vis);
      const tela = K.mesh(new THREE.CircleGeometry(0.019, 24), '#2b3050', { ol: false });
      tela.rotation.y = Math.PI / 2;
      tela.position.set(r + 0.018, y, 0);
      el.add(tela);
    } else {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        el.add(at(K.esfera(0.012, 0.012, 0.012, '#ff7aa8', { ol: false }, 10), (r + 0.006) * Math.cos(a), y, (r + 0.006) * Math.sin(a)));
      }
    }
  }
}
