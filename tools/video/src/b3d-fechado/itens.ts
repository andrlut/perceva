// As peças da vitrine (27/11, pedido do André: "a pessoa deveria poder clicar e ver expandido os
// acessórios, as roupas, os relógios, bolsas, garrafas, tudo", pra instigar a chegar nos prêmios).
//
// Cada peça é montada no boneco fechado (demo.ts › FIXO), numa pessoa do elenco, sem os outros
// acessórios dela. A peça vai pra CAMADA 1 (as luzes também); o resto fica só na camada 0. Assim a
// mesma cena mostra a peça sozinha (câmera na camada 1) ou no boneco (camada 0), sem montar duas vezes.
//
// Como a peça é achada:
//  - acessório do corpo e objeto da mão: pelo nome do grupo ('acc-pulso', 'prop:garrafa')
//  - chapéu, óculos e brinco: pela marca `userData.item` (motor/kit.ts › marcaItem)
//  - roupa: pelo osso (cima = coluna sem pescoço nem mãos; baixo = quadril sem coluna nem pés; pés) e
//    sem a pele (Kit marca `userData.pele`)
//
// A porta de cada peça (como se ganha) segue a Jornada do Boneco (7qGtYw…): só o que ela nomeia; o resto
// fica "a decidir".
import * as THREE from 'three';
import type { BonecoDemo } from '../b3d-demo/contrato';
import { comCorpo } from '../b3d-orbita/demo';
import * as M from '../b3d-orbita/motor';
import { montaOrbita } from '../b3d-orbita/orbita';
import { FIXO } from './demo';

export const CAMADA = 1;
/** a folha de miniaturas (Miniaturas.tsx → m/itens.jpg): colunas, na ordem de ITENS */
export const MINI_COLS = 8;
/** o instante da pose parada em que a peça é medida (e congelada no modo "peça") */
export const T0 = 0.6;

export type Grupo = 'roupas' | 'calcados' | 'cabeca' | 'joias' | 'bolsas' | 'mao';
export const GRUPOS: { id: Grupo; nome: string }[] = [
  { id: 'roupas', nome: 'Roupas' },
  { id: 'calcados', nome: 'Calçados' },
  { id: 'cabeca', nome: 'Cabeça e rosto' },
  { id: 'joias', nome: 'Joias e relógios' },
  { id: 'bolsas', nome: 'Bolsas e cintura' },
  { id: 'mao', nome: 'Na mão' },
];

type Parte = 'cima' | 'baixo' | 'pes';
/** `um`: das duas peças iguais (os brincos), só a do lado da câmera */
type Alvo = { k: 'nome'; nome: string } | { k: 'marca'; item: 'chapeu' | 'oculos' | 'brinco'; um?: boolean } | { k: 'roupa'; partes: Parte[] };
/** como se ganha, pela Jornada: jornada (dias com qualquer prática), trilha de área, grátis ou a decidir */
export type Porta = { tipo: 'jornada' | 'trilha' | 'gratis' | 'decidir'; texto: string };
export type Item = {
  id: string;
  nome: string;
  grupo: Grupo;
  /** em quem a peça aparece de saída */
  quem: string;
  ctx?: string;
  look: Partial<M.Look>;
  alvo: Alvo;
  porta: Porta;
  /** o ângulo de saída (e da miniatura) */
  yaw?: number;
  pitch?: number;
};

const DECIDIR: Porta = { tipo: 'decidir', texto: 'A decidir' };
const jornada = (dias: string): Porta => ({ tipo: 'jornada', texto: `Jornada · ${dias}` });
const trilha = (area: string): Porta => ({ tipo: 'trilha', texto: `Trilha ${area}` });
const GRATIS: Porta = { tipo: 'gratis', texto: 'Grátis · identidade' };

const roupa = (...partes: Parte[]): Alvo => ({ k: 'roupa', partes });
const nome = (n: string): Alvo => ({ k: 'nome', nome: n });
const marca = (item: 'chapeu' | 'oculos' | 'brinco', um?: boolean): Alvo => ({ k: 'marca', item, um });

const BRANCO = '#F4F5FF';
export const ITENS: Item[] = [
  // ---- roupas
  { id: 'camiseta', nome: 'Camiseta', grupo: 'roupas', quem: 'theo', ctx: 'rua', look: { cima: 'camiseta', corCima: '#4DD0FF', corCima2: BRANCO }, alvo: roupa('cima'), porta: DECIDIR },
  { id: 'regata', nome: 'Regata de treino', grupo: 'roupas', quem: 'bia', look: { cima: 'regata' }, alvo: roupa('cima'), porta: trilha('Força') },
  { id: 'moletom', nome: 'Moletom', grupo: 'roupas', quem: 'caio', ctx: 'rua', look: { cima: 'moletom' }, alvo: roupa('cima'), porta: DECIDIR },
  { id: 'jaqueta', nome: 'Jaqueta', grupo: 'roupas', quem: 'marina', ctx: 'rua', look: { cima: 'jaqueta', corCima: '#3E5BA8', corCima2: BRANCO }, alvo: roupa('cima'), porta: DECIDIR },
  { id: 'camisa', nome: 'Camisa social', grupo: 'roupas', quem: 'theo', ctx: 'trabalho', look: {}, alvo: roupa('cima'), porta: trilha('Carreira') },
  { id: 'blazer', nome: 'Blazer', grupo: 'roupas', quem: 'marina', ctx: 'trabalho', look: { cima: 'blazer', corCima: '#2B3050', corCima2: BRANCO }, alvo: roupa('cima'), porta: trilha('Carreira') },
  { id: 'manga-longa', nome: 'Manga longa', grupo: 'roupas', quem: 'celia', ctx: 'casa', look: { cima: 'manga-longa', corCima: '#B07BFF', corCima2: '#B07BFF' }, alvo: roupa('cima'), porta: DECIDIR },
  { id: 'blusa', nome: 'Blusa', grupo: 'roupas', quem: 'lucia', ctx: 'rua', look: { cima: 'blusa', corCima: '#FF6B7A', corCima2: BRANCO }, alvo: roupa('cima'), porta: DECIDIR },
  { id: 'vestido', nome: 'Vestido', grupo: 'roupas', quem: 'lucia', look: { cima: 'vestido', corCima: '#FF6B7A', corCima2: BRANCO, baixo: 'saia', corBaixo: '#FF6B7A' }, alvo: roupa('cima', 'baixo'), porta: DECIDIR },
  { id: 'pijama', nome: 'Pijama', grupo: 'roupas', quem: 'leo', ctx: 'casa', look: { cima: 'pijama', corCima: '#4DD0FF', corCima2: BRANCO, baixo: 'pijama', corBaixo: '#4DD0FF' }, alvo: roupa('cima', 'baixo'), porta: trilha('Sono') },
  { id: 'jeans', nome: 'Jeans', grupo: 'roupas', quem: 'caio', ctx: 'rua', look: { baixo: 'jeans', corBaixo: '#3E5BA8' }, alvo: roupa('baixo'), porta: DECIDIR },
  { id: 'calca', nome: 'Calça', grupo: 'roupas', quem: 'theo', ctx: 'trabalho', look: { baixo: 'calca', corBaixo: '#2B3050' }, alvo: roupa('baixo'), porta: DECIDIR },
  { id: 'bermuda', nome: 'Bermuda', grupo: 'roupas', quem: 'rafa', look: { baixo: 'bermuda', corBaixo: '#C8B48C' }, alvo: roupa('baixo'), porta: DECIDIR },
  { id: 'short', nome: 'Short de corrida', grupo: 'roupas', quem: 'bia', look: { baixo: 'short', corBaixo: '#283272' }, alvo: roupa('baixo'), porta: trilha('Destreza') },
  { id: 'saia', nome: 'Saia', grupo: 'roupas', quem: 'marina', ctx: 'rua', look: { baixo: 'saia', corBaixo: '#7B5CFF' }, alvo: roupa('baixo'), porta: DECIDIR },
  { id: 'legging', nome: 'Legging', grupo: 'roupas', quem: 'bia', look: { baixo: 'legging', corBaixo: '#2B3050' }, alvo: roupa('baixo'), porta: DECIDIR },
  // ---- calçados
  { id: 'tenis', nome: 'Tênis Perceva', grupo: 'calcados', quem: 'bia', look: { pes: 'tenis', corPes: '#7B5CFF' }, alvo: roupa('pes'), porta: jornada('1º dia'), pitch: 0.4 },
  { id: 'sapato', nome: 'Sapato', grupo: 'calcados', quem: 'theo', ctx: 'trabalho', look: { pes: 'sapato', corPes: '#3A2A22' }, alvo: roupa('pes'), porta: DECIDIR, pitch: 0.4 },
  { id: 'bota', nome: 'Bota', grupo: 'calcados', quem: 'marina', ctx: 'rua', look: { pes: 'bota', corPes: '#6B4A3A' }, alvo: roupa('pes'), porta: DECIDIR, pitch: 0.35 },
  { id: 'chinelo', nome: 'Chinelo', grupo: 'calcados', quem: 'leo', ctx: 'casa', look: { pes: 'chinelo', corPes: '#2EC4B6' }, alvo: roupa('pes'), porta: DECIDIR, pitch: 0.45 },
  { id: 'meia', nome: 'Meias de lã', grupo: 'calcados', quem: 'celia', ctx: 'casa', look: { pes: 'meia', corPes: '#FFC83D' }, alvo: roupa('pes'), porta: trilha('Sono'), pitch: 0.4 },
  // ---- cabeça e rosto
  { id: 'bone', nome: 'Boné', grupo: 'cabeca', quem: 'caio', look: { cabeca: 'bone', corChapeu: '#7B5CFF' }, alvo: marca('chapeu'), porta: jornada('7 dias'), pitch: 0.3 },
  { id: 'gorro', nome: 'Gorro', grupo: 'cabeca', quem: 'marina', look: { cabeca: 'gorro', corChapeu: '#FF6B7A' }, alvo: marca('chapeu'), porta: DECIDIR, pitch: 0.3 },
  { id: 'chapeu', nome: 'Chapéu panamá', grupo: 'cabeca', quem: 'lucia', look: { cabeca: 'chapeu', corChapeu: '#E2C98F' }, alvo: marca('chapeu'), porta: trilha('Romance'), pitch: 0.3 },
  { id: 'faixa', nome: 'Faixa', grupo: 'cabeca', quem: 'bia', look: { cabeca: 'faixa', corChapeu: '#2EC4B6' }, alvo: marca('chapeu'), porta: DECIDIR, pitch: 0.75 },
  { id: 'fone', nome: 'Fone', grupo: 'cabeca', quem: 'leo', look: { cabeca: 'fone', corChapeu: '#2B3050' }, alvo: marca('chapeu'), porta: DECIDIR, pitch: 0.2 },
  { id: 'oculos-redondo', nome: 'Óculos redondo', grupo: 'cabeca', quem: 'theo', look: { oculos: 'redondo' }, alvo: marca('oculos'), porta: GRATIS, yaw: 0.35, pitch: 0.1 },
  { id: 'oculos-quadrado', nome: 'Óculos quadrado', grupo: 'cabeca', quem: 'antonio', look: { oculos: 'quadrado' }, alvo: marca('oculos'), porta: GRATIS, yaw: 0.35, pitch: 0.1 },
  { id: 'oculos-sol', nome: 'Óculos escuros', grupo: 'cabeca', quem: 'marina', look: { oculos: 'sol' }, alvo: marca('oculos'), porta: trilha('Romance'), yaw: 0.35, pitch: 0.1 },
  { id: 'brinco-ponto', nome: 'Brinco ponto', grupo: 'cabeca', quem: 'bia', look: { brinco: 'ponto' }, alvo: marca('brinco', true), porta: DECIDIR, yaw: 0.9, pitch: 0.1 },
  { id: 'brinco-argola', nome: 'Argola', grupo: 'cabeca', quem: 'marina', look: { brinco: 'argola' }, alvo: marca('brinco', true), porta: DECIDIR, yaw: 0.9, pitch: 0.1 },
  // ---- joias e relógios
  { id: 'corrente', nome: 'Corrente', grupo: 'joias', quem: 'theo', ctx: 'trabalho', look: { colar: 'corrente' }, alvo: nome('acc-colar'), porta: DECIDIR, pitch: 0.35 },
  { id: 'perolas', nome: 'Colar de pérolas', grupo: 'joias', quem: 'marina', ctx: 'rua', look: { colar: 'perolas' }, alvo: nome('acc-colar'), porta: DECIDIR, pitch: 0.35 },
  { id: 'medalha', nome: 'Medalha', grupo: 'joias', quem: 'bia', look: { colar: 'medalha' }, alvo: nome('acc-colar'), porta: jornada('30 dias'), pitch: 0.3 },
  { id: 'fone-pescoco', nome: 'Fone no pescoço', grupo: 'joias', quem: 'leo', ctx: 'casa', look: { colar: 'fone' }, alvo: nome('acc-colar'), porta: DECIDIR, pitch: 0.3 },
  { id: 'relogio', nome: 'Relógio', grupo: 'joias', quem: 'theo', ctx: 'trabalho', look: { pulso: 'relogio' }, alvo: nome('acc-pulso'), porta: trilha('Dinheiro'), yaw: 1.3, pitch: 0.3 },
  { id: 'smartwatch', nome: 'Smartwatch', grupo: 'joias', quem: 'bia', look: { pulso: 'smartwatch' }, alvo: nome('acc-pulso'), porta: DECIDIR, yaw: 1.3, pitch: 0.3 },
  { id: 'pulseira', nome: 'Pulseira da amizade', grupo: 'joias', quem: 'marina', ctx: 'rua', look: { pulso: 'pulseira' }, alvo: nome('acc-pulso'), porta: trilha('Círculo'), yaw: 1.2, pitch: 0.3 },
  // ---- bolsas e cintura
  { id: 'mochila', nome: 'Mochila', grupo: 'bolsas', quem: 'caio', ctx: 'rua', look: { costas: 'mochila' }, alvo: nome('acc-mochila'), porta: trilha('Aprender'), yaw: 2.4 },
  { id: 'bolsa', nome: 'Bolsa transversal', grupo: 'bolsas', quem: 'marina', ctx: 'rua', look: { costas: 'bolsa' }, alvo: nome('acc-bolsa'), porta: DECIDIR, yaw: 0.7 },
  { id: 'cinto', nome: 'Cinto', grupo: 'bolsas', quem: 'theo', ctx: 'trabalho', look: { quadril: 'cinto' }, alvo: nome('acc-cintura'), porta: DECIDIR, pitch: 0.3 },
  { id: 'pochete', nome: 'Pochete', grupo: 'bolsas', quem: 'rafa', ctx: 'rua', look: { quadril: 'pochete' }, alvo: nome('acc-cintura'), porta: DECIDIR, yaw: 0.6, pitch: 0.25 },
  { id: 'blusa-amarrada', nome: 'Blusa amarrada', grupo: 'bolsas', quem: 'bia', look: { quadril: 'blusa' }, alvo: nome('acc-cintura'), porta: DECIDIR, yaw: 0.6, pitch: 0.25 },
  { id: 'chaveiro', nome: 'Chaveiro', grupo: 'bolsas', quem: 'theo', ctx: 'trabalho', look: { quadril: 'chaveiro' }, alvo: nome('acc-chaveiro'), porta: DECIDIR, yaw: 1.0 },
  // ---- na mão
  { id: 'garrafa', nome: 'Garrafinha', grupo: 'mao', quem: 'lucia', look: { maoD: 'garrafa' }, alvo: nome('prop:garrafa'), porta: trilha('Nutrição') },
  { id: 'halter', nome: 'Halter', grupo: 'mao', quem: 'caio', look: { maoD: 'halter' }, alvo: nome('prop:halter'), porta: trilha('Força') },
  { id: 'copo', nome: 'Copo', grupo: 'mao', quem: 'bia', look: { maoD: 'copo' }, alvo: nome('prop:copo'), porta: DECIDIR },
  { id: 'coqueteleira', nome: 'Coqueteleira', grupo: 'mao', quem: 'rafa', look: { maoD: 'coqueteleira' }, alvo: nome('prop:coqueteleira'), porta: DECIDIR },
  { id: 'suco', nome: 'Suco', grupo: 'mao', quem: 'marina', look: { maoD: 'suco' }, alvo: nome('prop:suco'), porta: DECIDIR },
  { id: 'livro', nome: 'Livro', grupo: 'mao', quem: 'theo', ctx: 'casa', look: { maoD: 'livro' }, alvo: nome('prop:livro'), porta: trilha('Aprender') },
  { id: 'xicara', nome: 'Caneca de chá', grupo: 'mao', quem: 'celia', ctx: 'casa', look: { maoD: 'xicara' }, alvo: nome('prop:xicara'), porta: trilha('Contemplar') },
  { id: 'maleta', nome: 'Pasta executiva', grupo: 'mao', quem: 'theo', ctx: 'trabalho', look: { maoD: 'maleta' }, alvo: nome('prop:maleta'), porta: trilha('Dinheiro') },
  { id: 'planta', nome: 'Planta', grupo: 'mao', quem: 'antonio', ctx: 'casa', look: { maoD: 'planta' }, alvo: nome('prop:planta'), porta: DECIDIR },
];

/** as pessoas que vestem a peça (só gente: o bicho troca mão e pé) */
export const QUEM: { id: string; nome: string }[] = [
  { id: 'bia', nome: 'Bia' },
  { id: 'caio', nome: 'Caio' },
  { id: 'marina', nome: 'Marina' },
  { id: 'theo', nome: 'Theo' },
  { id: 'lucia', nome: 'Lúcia' },
  { id: 'rafa', nome: 'Rafa' },
  { id: 'celia', nome: 'Dona Célia' },
  { id: 'antonio', nome: 'Seu Antônio' },
  { id: 'leo', nome: 'Léo' },
];
const CORES: Record<string, string> = { marina: '#7B5CFF', caio: '#FF8A3D', bia: '#2EC4B6', theo: '#4DD0FF', lucia: '#FF6B7A', rafa: '#FFC83D', celia: '#B07BFF', antonio: '#3DD68C', leo: '#3DD68C' };
/** o boneco sem nenhum acessório: só a peça escolhida entra */
const SEM: Partial<M.Look> = { cabeca: 'nada', oculos: 'nada', brinco: 'nada', colar: 'nada', costas: 'nada', pulso: 'nada', quadril: 'nada', maoD: 'nada', maoE: 'nada' };

export type Montado = {
  b: BonecoDemo;
  /** a caixa da peça (mundo), medida na pose parada em T0 */
  caixa: THREE.Box3;
  /** quantas malhas a peça tem (0 = não achou: erro) */
  malhas: number;
  /**
   * liga o modo peça (true) ou boneco (false). Na peça, o tronco de uma peça só (que carrega o cós da
   * calça) é cortado na cintura: a camiseta sai sem a calça e a calça sai com o cós dela. O renderer
   * precisa de `localClippingEnabled = true`.
   */
  peca(on: boolean): void;
};

export function montaItem(it: Item, quem: string = it.quem): Montado {
  const ctx = it.ctx ?? 'esporte';
  const l: M.Look = { ...M.lookDoElenco(quem, ctx as never), acab: 'polido', orbita: true, ...SEM, ...it.look };
  const b = montaOrbita({
    corpo: comCorpo(l, FIXO),
    cabeca: { tipo: 'look', look: l },
    cabecas: Number(FIXO.tamanho),
    enfeite: FIXO.enfeite,
    satelites: 3,
    cor: CORES[quem] ?? '#7B5CFF',
  });
  b.anima('parado', T0);
  b.cena.updateMatrixWorld(true);
  const s = separa(b, it.alvo);
  if (!s.malhas) {
    b.dispose();
    throw new Error(`a peça ${it.id} não apareceu em ${quem}`);
  }
  const extra: THREE.Material[] = [];
  let peca: (on: boolean) => void = () => {};
  if (s.corte) {
    const { malha, plano, contorno } = s.corte;
    const mat = malha.material as THREE.Material;
    const olOrig = contorno?.material as THREE.ShaderMaterial | undefined;
    const olCorte = olOrig ? contornoCortado(olOrig, plano) : null;
    if (olCorte) extra.push(olCorte);
    peca = (on) => {
      mat.clippingPlanes = on ? [plano] : null;
      if (contorno && olOrig && olCorte) contorno.material = on ? olCorte : olOrig;
    };
  }
  const dispose = b.dispose.bind(b);
  b.dispose = () => {
    peca(false);
    extra.forEach((m) => m.dispose());
    dispose();
  };
  return { b, caixa: s.caixa, malhas: s.malhas, peca };
}

/** o contorno (casca invertida) com o mesmo corte do tronco: descarta o que fica do lado de fora do plano */
function contornoCortado(om: THREE.ShaderMaterial, plano: THREE.Plane): THREE.ShaderMaterial | null {
  if (!om.isShaderMaterial || !om.vertexShader.includes('void main(){')) return null;
  return new THREE.ShaderMaterial({
    // os mesmos objetos de uniforme (uViewH é global: o visor muda um valor só)
    uniforms: { ...om.uniforms, uCorte: { value: new THREE.Vector4(plano.normal.x, plano.normal.y, plano.normal.z, plano.constant) } },
    side: om.side,
    vertexShader: om.vertexShader.replace('void main(){', 'varying vec3 vW;\n      void main(){\n        vW = (modelMatrix * vec4(position, 1.0)).xyz;'),
    fragmentShader: /* glsl */ `uniform vec3 uColor; uniform vec4 uCorte; varying vec3 vW;
      void main(){ if (dot(uCorte.xyz, vW) + uCorte.w < 0.0) discard; gl_FragColor = vec4(uColor, 1.0); }`,
  });
}

const sob = (o: THREE.Object3D, alvo: THREE.Object3D | null) => {
  if (!alvo) return false;
  for (let n: THREE.Object3D | null = o; n; n = n.parent) if (n === alvo) return true;
  return false;
};
const algumAcima = (o: THREE.Object3D, f: (n: THREE.Object3D) => boolean) => {
  for (let n: THREE.Object3D | null = o; n; n = n.parent) if (f(n)) return true;
  return false;
};
const visivel = (o: THREE.Object3D) => !algumAcima(o, (n) => !n.visible);

type Corte = { malha: THREE.Mesh; plano: THREE.Plane; contorno: THREE.Mesh | null };

/** põe a peça (e as luzes) na CAMADA e devolve a caixa dela (e o corte do tronco, se houver) */
function separa(b: BonecoDemo, alvo: Alvo): { caixa: THREE.Box3; malhas: number; corte: Corte | null } {
  const J = (n: string) => b.root.getObjectByName(n) ?? null;
  const osso = { spine: J('spine'), neck: J('neck'), hips: J('hips'), wrL: J('wrL'), wrR: J('wrR'), ftL: J('ftL'), ftR: J('ftR') };
  // o tronco de uma peça carrega o cós da calça: entra nas duas, cortado na linha do cós
  const tronco = b.root.getObjectByName('pecas-tronco') as THREE.Mesh | undefined;
  const yCos = tronco?.userData.yCos as number | undefined;
  const partes = alvo.k === 'roupa' ? alvo.partes : [];
  const so = (p: Parte) => partes.includes(p) && !partes.includes(p === 'cima' ? 'baixo' : 'cima');
  const cortaTronco = tronco && yCos !== undefined && (so('cima') || so('baixo')) ? (so('cima') ? 1 : -1) : 0;
  const outraPeca = (n: THREE.Object3D) => n.name.startsWith('acc-') || n.name.startsWith('prop:') || n.userData.item !== undefined;
  const ehDaPeca = (m: THREE.Object3D): boolean => {
    if (alvo.k === 'nome') return algumAcima(m, (n) => n.name === alvo.nome);
    if (alvo.k === 'marca') return algumAcima(m, (n) => n.userData.item === alvo.item);
    if (!sob(m, b.root) || m.userData.pele || algumAcima(m, outraPeca)) return false;
    if (m === tronco && cortaTronco) return true;
    return alvo.partes.some((p) =>
      p === 'cima'
        ? sob(m, osso.spine) && !sob(m, osso.neck) && !sob(m, osso.wrL) && !sob(m, osso.wrR)
        : p === 'baixo'
          ? sob(m, osso.hips) && !sob(m, osso.spine) && !sob(m, osso.ftL) && !sob(m, osso.ftR)
          : sob(m, osso.ftL) || sob(m, osso.ftR),
    );
  };
  let corte: Corte | null = null;
  if (tronco && cortaTronco) {
    // a normal aponta pro lado que FICA (o three descarta o lado de distância negativa)
    const p = tronco.localToWorld(new THREE.Vector3(0, yCos!, 0));
    const n = new THREE.Vector3(0, 1, 0).transformDirection(tronco.matrixWorld).multiplyScalar(cortaTronco);
    const contorno = (tronco.children.find((c) => c.userData.outline) as THREE.Mesh | undefined) ?? null;
    corte = { malha: tronco, plano: new THREE.Plane().setFromNormalAndCoplanarPoint(n, p), contorno };
  }
  const donas: THREE.Mesh[] = [];
  b.cena.traverse((o) => {
    if ((o as THREE.Light).isLight) {
      o.layers.enable(CAMADA);
      return;
    }
    if (!(o as THREE.Mesh).isMesh) return;
    // o contorno (casca invertida) segue a malha dona dele
    const dona = o.userData.outline && o.parent ? o.parent : o;
    if (!ehDaPeca(dona)) return;
    o.layers.enable(CAMADA);
    if (o === dona && visivel(o)) donas.push(o as THREE.Mesh);
  });
  const caixaDe = (m: THREE.Mesh) => {
    const c = new THREE.Box3().setFromObject(m);
    if (corte && m === corte.malha) {
      const y = corte.malha.localToWorld(new THREE.Vector3(0, yCos!, 0)).y;
      if (cortaTronco > 0) c.min.y = Math.max(c.min.y, y);
      else c.max.y = Math.min(c.max.y, y);
    }
    return c;
  };
  let escolhidas = donas;
  if (alvo.k === 'marca' && alvo.um && donas.length > 1) {
    // dois brincos: fica o do lado +x (o que a câmera de saída vê); o outro sai da camada
    const meio = donas.reduce((c, m) => c.union(caixaDe(m)), new THREE.Box3()).getCenter(new THREE.Vector3()).x;
    escolhidas = donas.filter((m) => caixaDe(m).getCenter(new THREE.Vector3()).x >= meio);
    for (const m of donas) if (!escolhidas.includes(m)) m.traverse((o) => void o.layers.disable(CAMADA));
  }
  const caixa = new THREE.Box3();
  for (const m of escolhidas) caixa.union(caixaDe(m));
  return { caixa, malhas: escolhidas.length, corte };
}

/** a câmera em volta da peça: no modo peça, justa; no boneco, com o entorno */
export function enquadraItem(cam: THREE.PerspectiveCamera, caixa: THREE.Box3, v: { yaw: number; pitch: number; zoom: number; boneco?: boolean }, aspect: number) {
  const esf = caixa.getBoundingSphere(new THREE.Sphere());
  const r0 = Math.max(esf.radius, 0.02);
  const r = v.boneco ? Math.max(r0 * 2.4, r0 + 0.42) : r0 * 1.12;
  const fov = 24;
  const meio = ((fov / 2) * Math.PI) / 180;
  // a menor metade de ângulo (na tela deitada é a vertical; em pé, a horizontal)
  const meioMin = Math.min(meio, Math.atan(Math.tan(meio) * aspect));
  const dist = r / Math.sin(meioMin) / v.zoom;
  const cp = Math.cos(v.pitch);
  const c = esf.center;
  cam.fov = fov;
  cam.aspect = aspect;
  cam.near = Math.max(0.005, dist * 0.05);
  cam.far = dist * 6 + 6;
  cam.position.set(c.x + Math.sin(v.yaw) * cp * dist, c.y + Math.sin(v.pitch) * dist, c.z + Math.cos(v.yaw) * cp * dist);
  cam.lookAt(c);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}
