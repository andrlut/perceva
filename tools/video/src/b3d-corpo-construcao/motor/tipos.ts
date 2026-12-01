// Tipos públicos do motor do boneco de brinquedo (three puro, sem React).
import type * as THREE from 'three';

/**
 * Parâmetros do corpo. TODOS vão de 0 a 1, com 0,5 = a média do elenco.
 * Nenhum é um multiplicador cego: cada um vira uma medida em `medidas()` (corpo.ts).
 *  - altura:  comprimento de perna e tronco (0 = baixinho, 1 = alto). A cabeça não muda: é ela que dá o "brinquedo".
 *  - ombro:   meia-largura dos ombros (onde o braço encaixa). Forte e largo puxam pra cima.
 *  - peito:   caixa torácica — profundidade e largura do tórax na altura do peito.
 *  - busto:   volume suave e estilizado na frente do peito (0 = reto). Independe do corpo-base.
 *  - cintura: meia-largura e profundidade da cintura. Baixa com ombro alto = "V" do forte.
 *  - quadril: largura do quadril e o volume do bumbum. Independe do corpo-base.
 *  - barriga: volume da barriga, na frente, entre a cintura e o umbigo.
 *  - braco:   espessura do braço (ombro → punho).
 *  - perna:   espessura da perna (coxa → tornozelo).
 *  - musculo: lóbulos de brinquedo — deltoide, bíceps, antebraço, peitoral, trapézio, coxa e panturrilha.
 *             É o que faz o FORTE ler "forte" e não "gordo" (gordo é barriga + cintura).
 */
export type CorpoParams = {
  altura: number;
  ombro: number;
  peito: number;
  busto: number;
  cintura: number;
  quadril: number;
  barriga: number;
  braco: number;
  perna: number;
  musculo: number;
};

export type Prop = 'garrafa' | 'halter' | 'copo' | 'coqueteleira' | 'suco' | 'livro' | 'xicara' | 'maleta' | 'planta' | 'nada';

/**
 * O visual de uma pessoa. Cores em hex ('#rrggbb'); peças por id.
 *  cabelo: curto | chanel | longo | coque | rabo | black | trancas | fade | cacheado | ondulado | calvo | cachinhos | raspado
 *  expr:   ok | feliz | determinado | focado | cansado | surpreso | serio   ('sorriso' = ok)
 *          (determinado/focado: sobrancelha RETA e boca leve — concentrado, nunca bravo)
 *  cima:   camiseta | moletom | jaqueta | regata | vestido | camisa | blazer | manga-longa | pijama
 *  baixo:  jeans | calca | bermuda | short | saia | legging | pijama
 *  pes:    tenis | sapato | bota | chinelo | meia
 *  cabeca: nada | bone | gorro | chapeu | faixa | fone
 *  oculos: nada | redondo | quadrado
 *  brinco: nada | ponto | argola
 *  colar:  nada | corrente | perolas | medalha
 *  costas: nada | mochila
 *  pulso:  nada | relogio | pulseira
 */
export type Look = {
  corpo: CorpoParams;
  pele: string;
  olhos: string;
  cabelo: string;
  corCabelo: string;
  expr: string;
  cima: string;
  corCima: string;
  baixo: string;
  corBaixo: string;
  pes: string;
  cabeca: string;
  oculos: string;
  brinco: string;
  colar: string;
  costas: string;
  pulso: string;
  maoD?: Prop;
  maoE?: Prop;
  // ---- opcionais (extensões; o contrato acima continua valendo)
  /** cor de detalhe da roupa de cima (gola, punho, estampa) */
  corCima2?: string;
  corPes?: string;
  corChapeu?: string;
  barba?: 'nada' | 'rala' | 'cheia' | 'bigode';
  /** 'toon' (padrão) ou 'suave' */
  estilo?: 'toon' | 'suave';
  /**
   * altura em cabeças (CABECAS em corpo.ts): 4,0 = adulto (padrão), 3,74 = idoso, 3,13 = adolescente,
   * 3,1 = o chibi da demo. A cabeça encolhe e o corpo alonga; a altura total fica perto de 2,2.
   */
  cabecas?: number;
  /** 0..1 — postura de idoso (costas curvas, pescoço à frente, joelho mole); soma em cima de qualquer pose */
  postura?: number;
  /**
   * CONSTRUÇÃO do corpo (frente "corpo sem bolinhas", 18/11). Rosto e cabelo são os mesmos em todas.
   *  bolinhas  — a atual: segmentos de torno com tampa redonda (a junta vira bola) e mão de bolas
   *  vinil     — tubo contínuo: cada membro é UM tubo afunilado com pele (SkinnedMesh, 3 ossos), luva com polegar
   *  feijao    — tronco e quadril num volume só, pescoço some, membros curtos e grossos (mascote)
   *  facetado  — low-poly: poucas faces, tom por face, vincos de dobradura pintados (papercraft)
   *  pelucia   — volumes macios, costura à vista, feltro, luva sem dedos
   *  elastico  — membros finos e curvos (mangueira), refeitos a cada pose por uma curva
   */
  construcao?: Construcao;
};

export type Construcao = 'bolinhas' | 'vinil' | 'feijao' | 'facetado' | 'pelucia' | 'elastico';

export type Vec3 = [number, number, number];

/**
 * Pose: cada junta [x,y,z] (Euler 'XYZ', radianos) + raiz. Junta ausente = repouso.
 * Chaves extras opcionais, todas [x,y,z]:
 *  - wrL / wrR / head / chest: juntas extras (punho, cabeça, peito).
 *  - eixoL / eixoR: pra onde aponta o EIXO do objeto da mão, no espaço do boneco (padrão do objeto: garrafa em pé = [0,1,0]).
 *    [0,0,0] = punho livre: o motor não gira o punho, o objeto segue a mão como wrL/wrR a deixaram.
 *  - alvoL / alvoR: alvo da mão (centro do punho) no espaço da CABEÇA — o motor resolve o braço (IK) com as medidas do corpo.
 *  - pesoL / pesoR: [peso do alvo 0..1, mão fechada 0..1, quanto o objeto desliza na mão (+ = a mão
 *    segura mais embaixo)].
 *  - bebeL / bebeR: [peso do braço, peso da inclinação, inclinação (rad acima da horizontal)] — GOLE: o
 *    motor leva a ponta do objeto (tampa/bico/borda/canudo) à boca, cotovelo pra fora e pra cima.
 */
export type Pose3D = { [junta: string]: Vec3 } & {
  rootX: number;
  rootY: number;
  rootRy: number;
  sq: number;
  br: number;
  ex?: string | null;
};

export type Boneco = {
  root: THREE.Group;
  rig: Record<string, THREE.Object3D>;
  alturaDePe: number;
  look: Look;
  dispose(): void;
};
