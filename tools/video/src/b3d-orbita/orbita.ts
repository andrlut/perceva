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
  const b = M.criaBoneco(look, 'cabeca');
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

// ------------------------------------------------------------------ o que a troca precisa refazer

/** o que do look só aparece na CABEÇA (a expressão muda sem refazer nada) */
const SO_CABECA: (keyof M.Look)[] = ['cabelo', 'corCabelo', 'olhos', 'expr', 'oculos', 'brinco', 'barba', 'cabeca'];
/** o que do look só aparece no CORPO */
const SO_CORPO: (keyof M.Look)[] = ['cima', 'corCima', 'corCima2', 'baixo', 'corBaixo', 'pes', 'corPes', 'colar', 'costas', 'pulso', 'quadril', 'maoD', 'maoE', 'orbita', 'pecas'];
/** o look sem estas chaves, como texto (pra comparar); o que for novo no Look entra e refaz, nunca fica de fora */
const resumo = (l: object, fora: string[]) => {
  const o = l as Record<string, unknown>;
  const chaves = Object.keys(o)
    .filter((c) => !fora.includes(c) && o[c] !== undefined)
    .sort();
  return JSON.stringify(chaves.map((c) => [c, o[c]]));
};
/** as mãos trocam sozinhas (o motor guarda cada objeto) */
const resumoCorpo = (l: M.Look) => resumo(l, [...SO_CABECA, 'maoD', 'maoE']);
const resumoCabeca = (cfg: OrbitaCfg) => {
  const c = cfg.cabeca;
  // na comida, e na cabeça de quem tem corpo novo (que monta tudo), qualquer mudança refaz
  const fora = c.tipo === 'comida' ? [] : c.look.corpoNovo ? ['expr', 'maoD', 'maoE'] : [...SO_CORPO, 'expr'];
  return [c.tipo, cfg.cabecas, resumo(c.look, fora)].join('|');
};
const expressaoDe = (cfg: OrbitaCfg) => (cfg.cabeca.tipo === 'look' ? cfg.cabeca.look.expr : null);

/** o que `troca` refez */
export type Trocado = { corpo: boolean; cabeca: boolean; maos: boolean; enfeite: boolean };

export type BonecoOrbita = BonecoDemo & {
  /**
   * Passa a mostrar a configuração nova refazendo só o que mudou (01/12): a cabeça, o corpo, o objeto da
   * mão ou os satélites. A cena, a ação e o tempo continuam; o resultado é o mesmo de montar do zero.
   * O que saiu só é liberado dois quadros depois: até lá ele segura os programas da placa, que o boneco
   * novo reaproveita em vez de compilar de novo. Chame `prepara` antes de cada quadro, como sempre.
   */
  troca(cfg: OrbitaCfg): Trocado;
};

/** um corpo já pronto pra receber qualquer cabeça, com as medidas da pose de repouso */
type Corpo = { b: M.Boneco; escala: THREE.Vector3; yCabeca: number; cabMundo: number; topo: number; desenhado: boolean };

function novoCorpo(look: M.Look): Corpo {
  const b = M.criaBoneco(look, 'corpo');
  // o corpo: sem cabeça e sem pescoço; a cabeça invisível sobe e vira o alvo do gole
  b.rig.head.visible = false;
  const pesc = b.rig.neck.getObjectByName('pescoco-malha');
  if (pesc) pesc.visible = false;
  b.root.updateMatrixWorld(true);
  const topoMalha = b.root.getObjectByName('topo-corpo');
  return {
    b,
    escala: b.rig.head.scale.clone(),
    yCabeca: b.rig.head.position.y,
    cabMundo: b.rig.head.getWorldPosition(new THREE.Vector3()).y,
    topo: topoMalha ? new THREE.Box3().setFromObject(topoMalha).max.y : b.rig.neck.getWorldPosition(new THREE.Vector3()).y,
    desenhado: false,
  };
}

type Enfeite = { anel: THREE.Group | null; lua: THREE.Mesh | null; raioAnel: number; sat: Satelites | null; desenhado: boolean; dispose(): void };

function novoEnfeite(cfg: OrbitaCfg, raio: number): Enfeite {
  // enfeite de órbita: um anel fino no vão entre a gola e a cabeça, com ou sem lua
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  let lua: THREE.Mesh | null = null;
  let anel: THREE.Group | null = null;
  const raioAnel = Math.max(0.42, raio * 1.42);
  if (cfg.enfeite === 'anel' || cfg.enfeite === 'lua') {
    anel = new THREE.Group();
    const gA = new THREE.TorusGeometry(raioAnel, 0.0125, 12, 120);
    const mA = new THREE.MeshBasicMaterial({ color: cfg.cor });
    geos.push(gA);
    mats.push(mA);
    const aro = new THREE.Mesh(gA, mA);
    aro.rotation.x = Math.PI / 2;
    anel.add(aro);
    if (cfg.enfeite === 'lua') {
      const gL = new THREE.SphereGeometry(0.046, 24, 18);
      const mL = new THREE.MeshToonMaterial({ color: '#ffd768' });
      geos.push(gL);
      mats.push(mL);
      lua = new THREE.Mesh(gL, mL);
      anel.add(lua);
    }
  }
  // órbita sem anel (24/11): os satélites que a pessoa desbloqueia giram em volta da cabeça
  // 25/11: soltos por padrão; com rastro só se pedir ('orbita-rastro')
  const comSat = cfg.enfeite === 'orbita' || cfg.enfeite === 'orbita-rastro';
  const sat: Satelites | null = comSat ? montaSatelites({ n: cfg.satelites ?? 3, cor: cfg.cor, raioCabeca: raio, rastro: cfg.enfeite === 'orbita-rastro' }) : null;
  return {
    anel,
    lua,
    raioAnel,
    sat,
    desenhado: false,
    dispose() {
      sat?.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

/** põe `novo` na cena no lugar (na ordem) de `velho` */
function poeNoLugar(cena: THREE.Scene, velho: THREE.Object3D, novo: THREE.Object3D) {
  const i = cena.children.indexOf(velho);
  cena.remove(velho);
  cena.add(novo);
  if (i >= 0 && i < cena.children.length - 1) cena.children.splice(i, 0, cena.children.pop()!);
}

export function montaOrbita(cfg0: OrbitaCfg): BonecoOrbita {
  let cfg = cfg0;
  const meiaCabeca = () => Math.max(0.6, Math.min(1.06, 1 - 0.2 * (cfg.cabecas - 3.1)));
  const novaFonte = (): Fonte =>
    cfg.cabeca.tipo === 'comida'
      ? fonteDeComida(cfg.cabeca.look, 0.8 * (meiaCabeca() / 0.9))
      : fonteDeLook({ ...cfg.cabeca.look, cabecas: cfg.cabecas, maoD: 'nada', maoE: 'nada' });

  let corpo = novoCorpo(cfg.corpo);
  let a = corpo.b;
  let f = novaFonte();
  let fDesenhada = false;

  /** a cabeça invisível do corpo vai pra onde a cabeça solta flutua */
  const encaixa = () => {
    const k = meiaCabeca() / corpo.escala.y;
    a.rig.head.scale.copy(corpo.escala).multiplyScalar(k);
    // o vão é medido, não estimado: topo do corpo (a base do pescoço) + VAO + do centro até a base desta cabeça
    a.rig.head.position.y = corpo.yCabeca + (corpo.topo + VAO + f.baixo - corpo.cabMundo);
  };
  encaixa();

  const cena = M.cena(a);
  let luzes = cena.children.filter((o) => (o as THREE.Light).isLight);
  cena.add(f.root);
  const poeEnfeite = (e: Enfeite) => {
    if (e.anel) cena.add(e.anel);
    if (e.sat) cena.add(e.sat.grupo);
  };
  const tiraEnfeite = (e: Enfeite) => {
    if (e.anel) cena.remove(e.anel);
    if (e.sat) cena.remove(e.sat.grupo);
  };
  let enf = novoEnfeite(cfg, f.raio);
  poeEnfeite(enf);

  let maoD0 = (a.look.maoD ?? 'nada') as M.Prop,
    maoE0 = (a.look.maoE ?? 'nada') as M.Prop;
  let atual = '';
  let t0 = 0;
  /** o último tempo pedido: a troca redesenha a mesma pose */
  let tAtual: number | null = null;
  /** a expressão pedida por `expressao` (vale mais que a do look, e segue na cabeça nova) */
  let exprPedida: string | null = null;
  const alvo = new THREE.Vector3(),
    v = new THREE.Vector3(),
    media = new THREE.Vector3(),
    base = new THREE.Vector3();

  // ---- o que saiu de cena espera dois quadros (ver `troca`); o que nunca foi desenhado sai na hora
  let quadro = 0;
  let aposentados: { solta(): void; quadro: number }[] = [];
  const aposenta = (desenhado: boolean, solta: () => void) => {
    if (desenhado) aposentados.push({ solta, quadro });
    else solta();
  };
  const libera = (todos = false) => {
    const fica: typeof aposentados = [];
    for (const x of aposentados) {
      if (todos || quadro >= x.quadro + 2) x.solta();
      else fica.push(x);
    }
    aposentados = fica;
  };

  const seguraDaAcao = (acao: string) => {
    const c = ACAO[acao] ?? ACAO.parado;
    M.segura(a, 'D', c.maoD ?? maoD0);
    M.segura(a, 'E', c.maoE ?? maoE0);
  };

  const bon: BonecoOrbita = {
    cena,
    get root() {
      return a.root;
    },
    topo: 0,
    cabecaY: 0,
    topoQuadro: 2.72,
    anima(acao, t) {
      const c = ACAO[acao] ?? ACAO.parado;
      tAtual = t;
      if (atual !== acao) {
        seguraDaAcao(acao);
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
      enf.sat?.anima(t, alvo, roll);
      if (enf.anel) {
        // o anel fica no equador baixo da cabeça, inclinado como o de um planeta
        enf.anel.position.set(alvo.x, alvo.y - f.raio * 0.5, alvo.z);
        enf.anel.rotation.set(0.34, 0, -0.2 + roll);
        if (enf.lua) {
          const a2 = (TAU * t) / 3.4;
          enf.lua.position.set(enf.raioAnel * Math.cos(a2), 0, enf.raioAnel * Math.sin(a2));
        }
      }
    },
    expressao(id) {
      exprPedida = id;
      f.expressao(id);
    },
    prepara(h) {
      CONTORNO.uViewH.value = h;
      f.prepara(h);
      // vem um quadro aí: o que está em cena passa a ter programa na placa, e o que saiu há dois quadros sai
      quadro++;
      if (aposentados.length) libera();
      corpo.desenhado = fDesenhada = enf.desenhado = true;
    },
    troca(nova) {
      const velha = cfg;
      const mudouCorpo =
        resumoCorpo(velha.corpo) !== resumoCorpo(nova.corpo) ||
        // a ordem dos materiais do corpo (ver coresDoChapeu): só conta se a roupa usa uma dessas cores
        (velha.corpo.cabeca !== nova.corpo.cabeca &&
          [...M.coresDoChapeu(velha.corpo.cabeca, velha.corpo.corChapeu ?? '#7b5cff'), ...M.coresDoChapeu(nova.corpo.cabeca, nova.corpo.corChapeu ?? '#7b5cff')].some((hex) => M.usaCorLisa(a, hex)));
      const mudouCabeca = resumoCabeca(velha) !== resumoCabeca(nova);
      const mudouMaos = !mudouCorpo && ((velha.corpo.maoD ?? 'nada') !== (nova.corpo.maoD ?? 'nada') || (velha.corpo.maoE ?? 'nada') !== (nova.corpo.maoE ?? 'nada'));
      const mudouExpr = expressaoDe(velha) !== expressaoDe(nova);
      cfg = nova;

      if (mudouCorpo) {
        const sai = corpo;
        corpo = novoCorpo(cfg.corpo);
        a = corpo.b;
        poeNoLugar(cena, sai.b.root, a.root);
        if ((velha.corpo.acab ?? 'atual') !== (cfg.corpo.acab ?? 'atual')) {
          // a luz é do acabamento
          luzes.forEach((l) => cena.remove(l));
          luzes = M.cena(a).children.filter((o) => (o as THREE.Light).isLight);
          cena.add(...luzes, a.root);
        }
        aposenta(sai.desenhado, () => sai.b.dispose());
      }
      if (mudouCorpo || mudouMaos) {
        maoD0 = cfg.corpo.maoD ?? 'nada';
        maoE0 = cfg.corpo.maoE ?? 'nada';
      }
      if (mudouCabeca) {
        const sai = f;
        f = novaFonte();
        poeNoLugar(cena, sai.root, f.root);
        if (exprPedida !== null) f.expressao(exprPedida);
        aposenta(fDesenhada, () => sai.dispose());
        fDesenhada = false;
      } else if (mudouExpr && exprPedida === null) f.expressao(expressaoDe(cfg) ?? 'ok');
      if (mudouCorpo || mudouCabeca) encaixa();

      const mudouEnfeite = velha.enfeite !== cfg.enfeite || velha.cor !== cfg.cor || (velha.satelites ?? 3) !== (cfg.satelites ?? 3) || (mudouCabeca && f.raio !== raioEnfeite);
      if (mudouEnfeite) {
        const sai = enf;
        tiraEnfeite(sai);
        enf = novoEnfeite(cfg, f.raio);
        raioEnfeite = f.raio;
        poeEnfeite(enf);
        aposenta(sai.desenhado, () => sai.dispose());
      } else if (mudouCorpo || mudouCabeca) enf.sat?.remede();

      if (mudouCorpo || mudouCabeca || mudouEnfeite) {
        // mede em repouso, como na montagem, e volta pra ação e pro tempo em que estava
        const acao = atual,
          t = tAtual,
          inicio = t0;
        atual = '';
        mede();
        if (t !== null) {
          seguraDaAcao(acao);
          atual = acao;
          t0 = inicio;
          bon.anima(acao, t);
        }
      } else if ((mudouMaos || mudouExpr) && tAtual !== null) {
        if (mudouMaos) seguraDaAcao(atual);
        bon.anima(atual, tAtual);
      }
      return { corpo: mudouCorpo, cabeca: mudouCabeca, maos: mudouMaos, enfeite: mudouEnfeite };
    },
    dispose() {
      cena.remove(a.root);
      cena.remove(f.root);
      tiraEnfeite(enf);
      libera(true);
      enf.dispose();
      f.dispose();
      a.dispose();
    },
  };
  let raioEnfeite = f.raio;
  // mede a cabeça em repouso: é o enquadre "rosto"
  const mede = () => {
    bon.anima('parado', 0);
    f.no.localToWorld(v.copy(f.centro));
    bon.cabecaY = v.y;
    // o enquadre de rosto cabe a órbita dos satélites (cabelo largo abre a órbita; o raio visual é medido
    // no primeiro anima, logo acima)
    bon.topo = v.y + Math.max(f.raio * 1.28, enf.sat ? (enf.sat.raioVisual + 0.15 * f.raio) / 1.7 : 0);
    // corpo novo é mais baixo (perna de brinquedo): o quadro desce junto pra ele não sobrar pequeno
    bon.topoQuadro = a.look.corpoNovo ? Math.min(2.72, Math.max(2.2, v.y + f.raio * 1.28 + 0.45)) : 2.72;
  };
  mede();
  return bon;
}
