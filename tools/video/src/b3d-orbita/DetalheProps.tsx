// Folhas de conferência dos OBJETOS DE MÃO (27/11; não vão pra página): a vitrine de peças mostra cada
// objeto sozinho, grande, girando, e eles precisam ler como produto no close sem virar ruído no avatar.
//  - Sozinho: os 9 sozinhos (camada da peça), 3 ângulos cada, com o custo (triângulos e texturas) no canto
//  - NaMao:   os 9 na mão do boneco (enquadre da vitrine) e, embaixo, a mão de perto (os dedos no objeto)
//  - Gole:    os 5 que vão na boca, no meio do gole, de 3/4 e de perfil. O gole da órbita (anima 'beber')
//             troca a mão pelo copo, então aqui o boneco é montado direto no motor com o objeto na mão
//  - Avatar:  os 9 na mão a 72 px de verdade (corpo inteiro e o enquadre da vitrine), ampliados sem suavizar
//  - GoleToque: conferência em número do gole: quantos vértices de cada peça ficam DENTRO da cabeça (o
//             bico e o canudo entram de propósito; o resto tem que dar zero ou perto)
// Render (de tools/video):
//   npx remotion still src/b3d-orbita/DetalheProps.tsx Sozinho out.png --gl=angle --bundle-cache=false --log=error --timeout=600000 --port=35xx
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot } from 'remotion';
import * as THREE from 'three';
import '../fonts';
import { FIXO } from '../b3d-fechado/demo';
import { CAMADA, ITENS, enquadraItem, montaItem } from '../b3d-fechado/itens';
import { enquadra } from '../b3d-demo/enquadra';
import { comCorpo } from './demo';
import * as M from './motor';
import { CONTORNO } from './motor/kit';

const MAO = ITENS.filter((it) => it.grupo === 'mao');
const ORDEM = ['garrafa', 'halter', 'copo', 'coqueteleira', 'suco', 'xicara', 'planta', 'maleta', 'livro'];
MAO.sort((a, b) => ORDEM.indexOf(a.id) - ORDEM.indexOf(b.id));
const GOLE = ['garrafa', 'copo', 'coqueteleira', 'suco', 'xicara'];

const CEL = 360;

/** o custo do objeto: triângulos (sem o contorno), triângulos do contorno e texturas */
function custo(root: THREE.Object3D, id: string): string {
  const g = root.getObjectByName('prop:' + id);
  if (!g) return '?';
  let tri = 0,
    ol = 0;
  const tex = new Set<string>();
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = m.geometry;
    const n = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    const k = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
    if (o.userData.outline) ol += n * k;
    else tri += n * k;
    const mat = m.material as THREE.MeshToonMaterial;
    if (mat.map) tex.add(mat.map.uuid);
  });
  const f = (x: number) => (x >= 1000 ? (x / 1000).toFixed(1) + 'k' : String(Math.round(x)));
  return `${f(tri)}▲ +${f(ol)} ol · ${tex.size} tex`;
}

function fundo(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const f = g.createRadialGradient(x + w / 2, y + h * 0.42, 0, x + w / 2, y + h * 0.42, Math.max(w, h) * 0.78);
  f.addColorStop(0, '#F6F2FF');
  f.addColorStop(1, '#D9CFFF');
  g.fillStyle = f;
  g.fillRect(x, y, w, h);
}
function rotulo(g: CanvasRenderingContext2D, x: number, y: number, t: string, baixo: number, size = 17) {
  g.font = `800 ${size}px Manrope, sans-serif`;
  const tw = g.measureText(t).width;
  g.fillStyle = 'rgba(255,255,255,0.82)';
  g.beginPath();
  g.roundRect(x + 8, y + baixo - 30, tw + 14, 24, 12);
  g.fill();
  g.fillStyle = '#2b2350';
  g.fillText(t, x + 15, y + baixo - 12);
}

function erro(g: CanvasRenderingContext2D, x: number, y: number, e: unknown) {
  g.fillStyle = '#b4233e';
  g.font = '700 14px sans-serif';
  g.fillText(String((e as Error).message).slice(0, 44), x + 8, y + 24);
  console.error(e);
}

const novoRenderer = () => {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1);
  r.setClearColor(0, 0);
  r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
};

// ---------------------------------------------------------------- Sozinho
const YAWS = [0.5, 2.2, 3.9];
const Sozinho: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const h = delayRender('sozinho', { timeoutInMilliseconds: 600000 });
    const g = ref.current!.getContext('2d')!;
    const r = novoRenderer();
    r.setSize(CEL * 2, CEL * 2, false);
    const cam = new THREE.PerspectiveCamera();
    cam.layers.set(CAMADA);
    MAO.forEach((it, i) => {
      let c = '';
      try {
        const m = montaItem(it);
        c = custo(m.b.root, it.id);
        YAWS.forEach((yaw, j) => {
          const x = i * CEL,
            y = j * CEL;
          fundo(g, x, y, CEL, CEL);
          enquadraItem(cam, m.caixa, { yaw, pitch: 0.15, zoom: 1 }, 1);
          m.b.prepara(CEL * 2);
          r.render(m.b.cena, cam);
          g.drawImage(r.domElement, x, y, CEL, CEL);
          if (j === 0) rotulo(g, x, y, it.nome, CEL);
          if (j === 1) rotulo(g, x, y, c, CEL, 14);
        });
        m.b.dispose();
      } catch (e) {
        erro(g, i * CEL, 0, e);
      }
    });
    r.dispose();
    continueRender(h);
  }, []);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={CEL * MAO.length} height={CEL * YAWS.length} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- Eixos (onde cada lado do objeto cai na vitrine)
// bolinhas no referencial do objeto: +X vermelha, −X rosa, +Z azul, −Z verde, +Y amarela
const Eixos: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const h = delayRender('eixos', { timeoutInMilliseconds: 600000 });
    const g = ref.current!.getContext('2d')!;
    const r = novoRenderer();
    r.setSize(CEL * 2, CEL * 2, false);
    const cam = new THREE.PerspectiveCamera();
    cam.layers.set(CAMADA);
    const geo = new THREE.SphereGeometry(0.014, 12, 8);
    const cores: [string, number[]][] = [
      ['#ff2020', [1, 0, 0]],
      ['#ff9ad0', [-1, 0, 0]],
      ['#2050ff', [0, 0, 1]],
      ['#10c040', [0, 0, -1]],
      ['#ffe000', [0, 1, 0]],
    ];
    const mats = cores.map(([c]) => new THREE.MeshBasicMaterial({ color: c }));
    MAO.forEach((it, i) => {
      try {
        const m = montaItem(it);
        const p = m.b.root.getObjectByName('prop:' + it.id)!;
        const bb = new THREE.Box3().setFromObject(p);
        const k = bb.getSize(new THREE.Vector3()).length() * 0.45;
        cores.forEach(([, d], j) => {
          const s = new THREE.Mesh(geo, mats[j]);
          // a escala do mundo do objeto (o grupo pode estar escalado): distância fixa em unidades do objeto
          s.position.set(d[0] * 0.12, d[1] * 0.12, d[2] * 0.12);
          s.layers.enable(CAMADA);
          p.add(s);
        });
        void k;
        m.b.root.updateMatrixWorld(true);
        YAWS.forEach((yaw, j) => {
          const x = i * CEL,
            y = j * CEL;
          fundo(g, x, y, CEL, CEL);
          enquadraItem(cam, m.caixa, { yaw, pitch: 0.15, zoom: 0.8 }, 1);
          m.b.prepara(CEL * 2);
          r.render(m.b.cena, cam);
          g.drawImage(r.domElement, x, y, CEL, CEL);
          if (j === 0) rotulo(g, x, y, it.nome, CEL);
        });
        m.b.dispose();
      } catch (e) {
        erro(g, i * CEL, 0, e);
      }
    });
    geo.dispose();
    mats.forEach((x) => x.dispose());
    r.dispose();
    continueRender(h);
  }, []);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={CEL * MAO.length} height={CEL * YAWS.length} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- NaMao
const NaMao: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const h = delayRender('namao', { timeoutInMilliseconds: 600000 });
    const g = ref.current!.getContext('2d')!;
    const r = novoRenderer();
    r.setSize(CEL * 2, CEL * 2, false);
    const cam = new THREE.PerspectiveCamera();
    cam.layers.set(0);
    MAO.forEach((it, i) => {
      try {
        const m = montaItem(it);
        // 1) o enquadre da vitrine no boneco; 2) a mão de perto, do lado de fora; 3) do lado da palma;
        // 4) e 5) colado na mão (o centro do punho), pra ver os dedos encostando no objeto
        const vistas = [
          { yaw: it.yaw ?? 0.5, pitch: 0.15, zoom: 1, boneco: true },
          { yaw: 0.9, pitch: 0.2, zoom: 0.62 },
          { yaw: -0.7, pitch: 0.1, zoom: 0.62 },
          { yaw: 1.2, pitch: 0.35, zoom: 0, perto: true },
          { yaw: -0.9, pitch: -0.25, zoom: 0, perto: true },
        ];
        const punho = m.b.root.getObjectByName('prop:' + it.id)!.parent!.getWorldPosition(new THREE.Vector3());
        vistas.forEach((v, j) => {
          const x = i * CEL,
            y = j * CEL;
          fundo(g, x, y, CEL, CEL);
          if (v.perto) {
            const dist = 0.13 / Math.tan((12 * Math.PI) / 180);
            cam.fov = 24;
            cam.aspect = 1;
            cam.near = 0.01;
            cam.far = 20;
            cam.position.set(punho.x + Math.sin(v.yaw) * Math.cos(v.pitch) * dist, punho.y + Math.sin(v.pitch) * dist, punho.z + Math.cos(v.yaw) * Math.cos(v.pitch) * dist);
            cam.lookAt(punho);
            cam.updateProjectionMatrix();
            cam.updateMatrixWorld();
          } else enquadraItem(cam, m.caixa, v, 1);
          m.b.prepara(CEL * 2);
          r.render(m.b.cena, cam);
          g.drawImage(r.domElement, x, y, CEL, CEL);
          if (j === 0) rotulo(g, x, y, it.nome, CEL);
        });
        m.b.dispose();
      } catch (e) {
        erro(g, i * CEL, 0, e);
      }
    });
    r.dispose();
    continueRender(h);
  }, []);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={CEL * MAO.length} height={CEL * 5} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- Gole
const SEM: Partial<M.Look> = { cabeca: 'nada', oculos: 'nada', brinco: 'nada', colar: 'nada', costas: 'nada', pulso: 'nada', quadril: 'nada', maoE: 'nada' };
const T_GOLE = 1.2;
const Gole: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const h = delayRender('gole', { timeoutInMilliseconds: 600000 });
    const g = ref.current!.getContext('2d')!;
    const r = novoRenderer();
    r.setSize(CEL * 2, CEL * 2, false);
    const cam = new THREE.PerspectiveCamera();
    const lista = MAO.filter((it) => GOLE.includes(it.id));
    lista.forEach((it, i) => {
      try {
        const l: M.Look = { ...M.lookDoElenco(it.quem, (it.ctx ?? 'esporte') as never), acab: 'polido', orbita: true, ...SEM, ...it.look };
        const b = M.criaBoneco(comCorpo(l, FIXO));
        const cena = M.cena(b);
        const fn = M.ANIM.beber;
        M.posa(b, fn(0), 0, fn);
        M.posa(b, fn(T_GOLE), T_GOLE, fn);
        b.root.updateMatrixWorld(true);
        const cab = b.rig.head.getWorldPosition(new THREE.Vector3());
        const prop = b.root.getObjectByName('prop:' + it.id)!;
        const pc = new THREE.Box3().setFromObject(prop).getCenter(new THREE.Vector3());
        const alvo = cab.clone().lerp(pc, 0.5);
        [0.75, -0.3, -1.0].forEach((yaw, j) => {
          const x = i * CEL,
            y = j * CEL;
          fundo(g, x, y, CEL, CEL);
          const fov = 24,
            dist = 0.36 / Math.tan(((fov / 2) * Math.PI) / 180),
            pitch = 0.08;
          cam.fov = fov;
          cam.aspect = 1;
          cam.near = 0.01;
          cam.far = 40;
          cam.position.set(alvo.x + Math.sin(yaw) * Math.cos(pitch) * dist, alvo.y + Math.sin(pitch) * dist, alvo.z + Math.cos(yaw) * Math.cos(pitch) * dist);
          cam.lookAt(alvo);
          cam.updateProjectionMatrix();
          cam.updateMatrixWorld();
          CONTORNO.uViewH.value = CEL * 2;
          r.render(cena, cam);
          g.drawImage(r.domElement, x, y, CEL, CEL);
          if (j === 0) rotulo(g, x, y, it.nome, CEL);
        });
        cena.remove(b.root);
        b.dispose();
      } catch (e) {
        erro(g, i * CEL, 0, e);
      }
    });
    r.dispose();
    continueRender(h);
  }, []);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={CEL * GOLE.length} height={CEL * 3} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- GoleToque (conferência numérica)
// No meio do gole, quantos vértices de cada peça do objeto ficam DENTRO da cabeça (cabelo incluso):
// de cada vértice sai um raio em 3 direções; se o primeiro toque na cabeça é numa face de costas, o
// vértice está dentro dela. Conta como dentro só quando as 3 direções concordam (malha aberta engana).
const GoleToque: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const h = delayRender('goletoque', { timeoutInMilliseconds: 600000 });
    const g = ref.current!.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 1200, 900);
    g.font = '600 18px monospace';
    g.fillStyle = '#1d1840';
    let linha = 30;
    const escreve = (t: string) => {
      g.fillText(t, 20, linha);
      linha += 26;
    };
    const lista = MAO.filter((it) => GOLE.includes(it.id));
    const rc = new THREE.Raycaster();
    const dirs = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
    const p = new THREE.Vector3(),
      nW = new THREE.Vector3();
    lista.forEach((it) => {
      try {
        const l: M.Look = { ...M.lookDoElenco(it.quem, (it.ctx ?? 'esporte') as never), acab: 'polido', orbita: true, ...SEM, ...it.look };
        const b = M.criaBoneco(comCorpo(l, FIXO));
        const fn = M.ANIM.beber;
        M.posa(b, fn(0), 0, fn);
        M.posa(b, fn(T_GOLE), T_GOLE, fn);
        b.root.updateMatrixWorld(true);
        const cabeca: THREE.Mesh[] = [];
        b.rig.head.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || o.userData.outline) return;
          for (let n: THREE.Object3D | null = o; n; n = n.parent) if (!n.visible) return;
          (m.material as THREE.Material).side = THREE.DoubleSide;
          cabeca.push(m);
        });
        const prop = b.root.getObjectByName('prop:' + it.id)!;
        const partes: string[] = [];
        let total = 0;
        prop.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || o.userData.outline) return;
          const pos = m.geometry.attributes.position;
          let dentro = 0;
          for (let k = 0; k < pos.count; k++) {
            p.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld);
            let votos = 0;
            for (const d of dirs) {
              rc.set(p, d);
              const hit = rc.intersectObjects(cabeca, false)[0];
              if (!hit?.face) continue;
              nW.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
              if (nW.dot(d) > 0) votos++;
            }
            if (votos === 3) dentro++;
          }
          total += dentro;
          if (dentro) partes.push(`${(m.material as THREE.MeshToonMaterial).color?.getHexString?.() ?? '?'}×${dentro}/${pos.count}`);
        });
        escreve(`${it.nome}: ${total} vértices dentro da cabeça ${partes.length ? '— ' + partes.join(' ') : ''}`);
        b.dispose();
      } catch (e) {
        escreve(`${it.nome}: erro ${(e as Error).message}`);
      }
    });
    continueRender(h);
  }, []);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={1200} height={900} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- Avatar (72 px de verdade)
const AV = 72;
const AMP = 4;
const Avatar: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const h = delayRender('avatar', { timeoutInMilliseconds: 600000 });
    const g = ref.current!.getContext('2d')!;
    const r = novoRenderer();
    r.setSize(AV, AV, false);
    const cam = new THREE.PerspectiveCamera();
    cam.layers.set(0);
    const L = AV * AMP;
    MAO.forEach((it, i) => {
      try {
        const m = montaItem(it);
        const vistas: (() => void)[] = [
          () => enquadra(cam, m.b, { modo: 'corpo', yaw: 0.35, pitch: 0.1, zoom: 1 }, 1),
          () => enquadraItem(cam, m.caixa, { yaw: it.yaw ?? 0.5, pitch: 0.15, zoom: 1, boneco: true }, 1),
        ];
        vistas.forEach((vista, j) => {
          const x = i * L,
            y = j * (L + AV + 12);
          fundo(g, x, y, L, L + AV + 12);
          vista();
          cam.layers.set(0);
          m.b.prepara(AV);
          r.render(m.b.cena, cam);
          g.imageSmoothingEnabled = false;
          g.drawImage(r.domElement, x, y, L, L);
          g.imageSmoothingEnabled = true;
          // e o tamanho real, embaixo
          g.fillStyle = '#ffffff';
          g.fillRect(x + 6, y + L + 4, AV + 4, AV + 4);
          g.drawImage(r.domElement, x + 8, y + L + 6, AV, AV);
          if (j === 0) rotulo(g, x + AV + 10, y, it.nome, L + AV + 4, 14);
        });
        m.b.dispose();
      } catch (e) {
        erro(g, i * L, 0, e);
      }
    });
    r.dispose();
    continueRender(h);
  }, []);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={AV * AMP * MAO.length} height={(AV * AMP + AV + 12) * 2} />
    </AbsoluteFill>
  );
};

registerRoot(() => (
  <>
    <Composition id="Sozinho" component={Sozinho} width={CEL * MAO.length} height={CEL * YAWS.length} fps={30} durationInFrames={1} />
    <Composition id="Eixos" component={Eixos} width={CEL * MAO.length} height={CEL * YAWS.length} fps={30} durationInFrames={1} />
    <Composition id="NaMao" component={NaMao} width={CEL * MAO.length} height={CEL * 5} fps={30} durationInFrames={1} />
    <Composition id="Gole" component={Gole} width={CEL * GOLE.length} height={CEL * 3} fps={30} durationInFrames={1} />
    <Composition id="GoleToque" component={GoleToque} width={1200} height={900} fps={30} durationInFrames={1} />
    <Composition id="Avatar" component={Avatar} width={AV * AMP * MAO.length} height={(AV * AMP + AV + 12) * 2} fps={30} durationInFrames={1} />
  </>
));
