// A ideia do André (23/11/2026): a cabeça FLUTUA sobre o corpo, como um planeta em órbita, e qualquer
// cabeça entra em qualquer corpo. Sem pescoço não há costura: pessoa, vaca, gato e abacate se encaixam.
//
// Como funciona: o CORPO é um boneco com a cabeça escondida (a cabeça invisível continua sendo o alvo do
// gole e dos gestos). A CABEÇA é outro boneco, com só a cabeça visível, levado a cada quadro pro ponto
// de órbita. Tudo é função de t (dá pra usar no Remotion), menos o início da ação "Órbita".
import * as THREE from 'three';
import * as Comida from '../b3d-abacate/motor';
import { CONTORNO as CONTORNO_COMIDA } from '../b3d-abacate/motor/kit';
import type { BonecoDemo } from '../b3d-demo/contrato';
import * as M from './motor';
import { CONTORNO } from './motor/kit';
import { montaSatelites, type Satelites } from './satelites';

/** ação → animação + mãos (undefined = o que o corpo já segura) */
const ACAO: Record<string, { anim: string; maoD?: M.Prop; maoE?: M.Prop }> = {
  parado: { anim: 'respirar' },
  orbitar: { anim: 'respirar' },
  andar: { anim: 'andar' },
  correr: { anim: 'correr', maoD: 'nada', maoE: 'nada' },
  pular: { anim: 'pular', maoD: 'nada', maoE: 'nada' },
  rosca: { anim: 'rosca', maoD: 'halter', maoE: 'nada' },
  beber: { anim: 'beber', maoD: 'copo', maoE: 'nada' },
  acenar: { anim: 'acenar', maoD: 'nada', maoE: 'nada' },
  comemorar: { anim: 'comemorar', maoD: 'nada', maoE: 'nada' },
  dancar: { anim: 'dancar', maoD: 'nada', maoE: 'nada' },
};

/** esconde tudo do boneco, menos o caminho até `no` (e o que está dentro dele) */
function soEste(root: THREE.Object3D, no: THREE.Object3D) {
  let n = no;
  while (n !== root && n.parent) {
    const pai: THREE.Object3D = n.parent;
    for (const c of pai.children) if (c !== n) c.visible = false;
    n = pai;
  }
}

type Fonte = {
  root: THREE.Object3D;
  no: THREE.Object3D;
  /** o centro visual da cabeça, no espaço de `no` */
  centro: THREE.Vector3;
  /** meia-altura da cabeça no mundo */
  raio: number;
  /** do centro até o ponto mais baixo da parte SÓLIDA (queixo, focinho, base do alimento; cabelo não conta) */
  baixo: number;
  posa(anim: string, t: number): void;
  inclina(roll: number): void;
  expressao(id: string): void;
  prepara(h: number): void;
  dispose(): void;
};

function fonteDeLook(look: M.Look): Fonte {
  const b = M.criaBoneco(look);
  soEste(b.root, b.rig.head);
  b.root.updateMatrixWorld(true);
  const caixa = new THREE.Box3().setFromObject(b.rig.cranio ?? b.rig.head);
  const c = caixa.getCenter(new THREE.Vector3());
  const solido = look.bicho ? new THREE.Box3().setFromObject(b.rig.head) : caixa;
  return {
    root: b.root,
    no: b.rig.head,
    centro: b.rig.head.worldToLocal(c.clone()),
    raio: (caixa.max.y - caixa.min.y) / 2,
    baixo: c.y - solido.min.y,
    posa(anim, t) {
      const fn = M.ANIM[anim as keyof typeof M.ANIM] ?? M.ANIM.respirar;
      M.posa(b, fn(t), t, fn);
    },
    inclina(roll) {
      b.rig.head.rotation.z += roll;
    },
    expressao(id) {
      b.look.expr = id;
    },
    prepara(h) {
      CONTORNO.uViewH.value = h;
    },
    dispose: () => b.dispose(),
  };
}

function fonteDeComida(look: Comida.Look, alturaAlvo: number): Fonte {
  const b = Comida.criaBoneco(look);
  const no = b.rig.peito;
  soEste(b.root, no);
  b.root.updateMatrixWorld(true);
  const c0 = new THREE.Box3().setFromObject(no);
  // a respiração reescreve a escala deste grupo a cada pose: o fator é reaplicado depois de posar
  const k = alturaAlvo / (c0.max.y - c0.min.y);
  no.scale.multiplyScalar(k);
  b.root.updateMatrixWorld(true);
  const caixa = new THREE.Box3().setFromObject(no);
  const c = caixa.getCenter(new THREE.Vector3());
  return {
    root: b.root,
    no,
    centro: no.worldToLocal(c.clone()),
    raio: (caixa.max.y - caixa.min.y) / 2,
    baixo: c.y - caixa.min.y,
    posa(_anim, t) {
      // a comida é só a cabeça aqui: respira parada, quem dá o movimento é a órbita
      Comida.posa(b, Comida.ANIM.respirar(t), t, Comida.ANIM.respirar);
      no.scale.multiplyScalar(k);
    },
    inclina(roll) {
      no.rotation.z = roll;
    },
    expressao(id) {
      b.look.expr = id;
    },
    prepara(h) {
      CONTORNO_COMIDA.uViewH.value = h;
    },
    dispose: () => b.dispose(),
  };
}

export type CabecaCfg = { tipo: 'look'; look: M.Look } | { tipo: 'comida'; look: Comida.Look };
export type OrbitaCfg = {
  corpo: M.Look;
  cabeca: CabecaCfg;
  /** altura em cabeças só da CABEÇA: menor = cabeça maior */
  cabecas: number;
  /** nada | anel | lua | orbita (satélites soltos) | orbita-rastro (satélites com o rastro de pontinhos) */
  enfeite: string;
  /** só com enfeite 'orbita': quantos satélites estão desbloqueados (0..6) */
  satelites?: number;
  cor: string;
};

/** o VÃO, igual pra toda cabeça e todo corpo: da parte de baixo da cabeça até o topo da gola */
const VAO = 0.05;
const TAU = Math.PI * 2;
const suave = (x: number) => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};

export function montaOrbita(cfg: OrbitaCfg): BonecoDemo {
  const a = M.criaBoneco(cfg.corpo);
  const hsA = a.rig.head.scale.y;
  const hsCabeca = Math.max(0.6, Math.min(1.06, 1 - 0.2 * (cfg.cabecas - 3.1)));
  const f =
    cfg.cabeca.tipo === 'comida'
      ? fonteDeComida(cfg.cabeca.look, 0.8 * (hsCabeca / 0.9))
      : fonteDeLook({ ...cfg.cabeca.look, cabecas: cfg.cabecas, maoD: 'nada', maoE: 'nada' });

  // o corpo: sem cabeça e sem pescoço; a cabeça invisível sobe e vira o alvo do gole
  a.rig.head.visible = false;
  const pesc = a.rig.neck.getObjectByName('pescoco-malha');
  if (pesc) pesc.visible = false;
  const k = hsCabeca / hsA;
  a.rig.head.scale.multiplyScalar(k);
  // o vão é medido, não estimado: topo do corpo (a base do pescoço) + VAO + do centro até a base desta cabeça
  a.root.updateMatrixWorld(true);
  const topoMalha = a.root.getObjectByName('topo-corpo');
  const topoCorpo = topoMalha ? new THREE.Box3().setFromObject(topoMalha).max.y : a.rig.neck.getWorldPosition(new THREE.Vector3()).y;
  a.rig.head.position.y += topoCorpo + VAO + f.baixo - a.rig.head.getWorldPosition(new THREE.Vector3()).y;

  const cena = M.cena(a);
  cena.add(f.root);

  // enfeite de órbita: um anel fino no vão entre a gola e a cabeça, com ou sem lua
  const enfeite = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  let lua: THREE.Mesh | null = null;
  const raioAnel = Math.max(0.42, f.raio * 1.42);
  const temAnel = cfg.enfeite === 'anel' || cfg.enfeite === 'lua';
  if (temAnel) {
    const gA = new THREE.TorusGeometry(raioAnel, 0.0125, 12, 120);
    const mA = new THREE.MeshBasicMaterial({ color: cfg.cor });
    geos.push(gA);
    mats.push(mA);
    const anel = new THREE.Mesh(gA, mA);
    anel.rotation.x = Math.PI / 2;
    enfeite.add(anel);
    if (cfg.enfeite === 'lua') {
      const gL = new THREE.SphereGeometry(0.046, 24, 18);
      const mL = new THREE.MeshToonMaterial({ color: '#ffd768' });
      geos.push(gL);
      mats.push(mL);
      lua = new THREE.Mesh(gL, mL);
      enfeite.add(lua);
    }
    cena.add(enfeite);
  }
  // órbita sem anel (24/11): os satélites que a pessoa desbloqueia giram em volta da cabeça
  // 25/11: soltos por padrão; com rastro só se pedir ('orbita-rastro')
  const comSat = cfg.enfeite === 'orbita' || cfg.enfeite === 'orbita-rastro';
  const sat: Satelites | null = comSat ? montaSatelites({ n: cfg.satelites ?? 3, cor: cfg.cor, raioCabeca: f.raio, rastro: cfg.enfeite === 'orbita-rastro' }) : null;
  if (sat) cena.add(sat.grupo);

  const maoD0 = (a.look.maoD ?? 'nada') as M.Prop,
    maoE0 = (a.look.maoE ?? 'nada') as M.Prop;
  let atual = '';
  let t0 = 0;
  const alvo = new THREE.Vector3(),
    v = new THREE.Vector3(),
    media = new THREE.Vector3(),
    base = new THREE.Vector3();

  const bon: BonecoDemo = {
    cena,
    root: a.root,
    topo: 0,
    cabecaY: 0,
    topoQuadro: 2.72,
    anima(acao, t) {
      const c = ACAO[acao] ?? ACAO.parado;
      if (atual !== acao) {
        M.segura(a, 'D', c.maoD ?? maoD0);
        M.segura(a, 'E', c.maoE ?? maoE0);
        atual = acao;
        t0 = t;
      }
      const fn = M.ANIM[c.anim as keyof typeof M.ANIM] ?? M.ANIM.respirar;
      // a cabeça atrasa um pouco em relação ao corpo: é isso que faz ela parecer solta no ar
      media.set(0, 0, 0);
      for (let i = 1; i <= 3; i++) {
        M.posa(a, fn(t - i * 0.05), t - i * 0.05);
        media.add(a.rig.head.getWorldPosition(v));
      }
      media.multiplyScalar(1 / 3);
      M.posa(a, fn(t), t, fn);
      a.rig.head.getWorldPosition(alvo);
      base.copy(alvo);
      alvo.lerp(media, 0.6);
      alvo.y = Math.max(alvo.y, base.y - 0.012);
      // a flutuação: sobe e desce devagar, com uma deriva pequena em círculo
      alvo.y += 0.012 * Math.sin((TAU * t) / 3.1);
      alvo.x += 0.012 * Math.sin((TAU * t) / 4.3);
      alvo.z += 0.01 * Math.cos((TAU * t) / 4.3);
      let roll = 0.045 * Math.sin((TAU * t) / 4.3 + 0.6) - (alvo.x - base.x) * 1.4;
      if (acao === 'orbitar') {
        // a volta inteira em torno do corpo, por cima dos ombros
        const w = suave((t - t0) / 0.7);
        const th = (TAU * (t - t0)) / 3.6;
        const R = 0.42 * w;
        alvo.x = base.x + R * Math.sin(th);
        alvo.z = base.z + R * (Math.cos(th) - 1) * 0.9 + 0.3 * w * Math.cos(th) * 0.55;
        alvo.y = base.y + w * (0.05 + 0.05 * Math.sin(th + 0.7));
        roll = -0.16 * w * Math.cos(th);
      }
      f.posa(c.anim, t);
      f.inclina(roll);
      f.root.updateMatrixWorld(true);
      f.no.localToWorld(v.copy(f.centro));
      f.root.position.add(alvo.clone().sub(v));
      f.root.updateMatrixWorld(true);
      sat?.anima(t, alvo, roll);
      if (temAnel) {
        // o anel fica no equador baixo da cabeça, inclinado como o de um planeta
        enfeite.position.set(alvo.x, alvo.y - f.raio * 0.5, alvo.z);
        enfeite.rotation.set(0.34, 0, -0.2 + roll);
        if (lua) {
          const a2 = (TAU * t) / 3.4;
          lua.position.set(raioAnel * Math.cos(a2), 0, raioAnel * Math.sin(a2));
        }
      }
    },
    expressao(id) {
      f.expressao(id);
    },
    prepara(h) {
      CONTORNO.uViewH.value = h;
      f.prepara(h);
    },
    dispose() {
      cena.remove(a.root);
      cena.remove(f.root);
      cena.remove(enfeite);
      if (sat) {
        cena.remove(sat.grupo);
        sat.dispose();
      }
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      f.dispose();
      a.dispose();
    },
  };
  // mede a cabeça em repouso: é o enquadre "rosto"
  bon.anima('parado', 0);
  f.no.localToWorld(v.copy(f.centro));
  bon.cabecaY = v.y;
  // o enquadre de rosto cabe a órbita dos satélites (cabelo largo abre a órbita; o raio visual é medido
  // no primeiro anima, logo acima)
  bon.topo = v.y + Math.max(f.raio * 1.28, sat ? (sat.raioVisual + 0.15 * f.raio) / 1.7 : 0);
  // corpo novo é mais baixo (perna de brinquedo): o quadro desce junto pra ele não sobrar pequeno
  if (a.look.corpoNovo) bon.topoQuadro = Math.min(2.72, Math.max(2.2, v.y + f.raio * 1.28 + 0.45));
  return bon;
}
