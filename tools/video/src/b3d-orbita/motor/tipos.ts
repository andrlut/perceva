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
 *  pes:    tenis | tenis-liso (01/12, o grátis) | sapato | bota | chinelo | meia
 *  cabeca: nada | bone | gorro | chapeu | faixa | fone
 *  oculos: nada | redondo | quadrado | sol
 *  brinco: nada | ponto | argola
 *  colar:  nada | corrente | perolas | medalha | fone (fone de ouvido apoiado no pescoço)
 *  costas: nada | mochila | bolsa (transversal, a alça cruza o peito)
 *  pulso:  nada | relogio | pulseira | smartwatch (pulseira esportiva com tela)
 *  quadril (opcional, 25/11): nada | cinto | pochete | blusa (amarrada na cintura) | chaveiro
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
  /** o acessório da cintura (25/11): nada | cinto | pochete | blusa | chaveiro. Ausente = nada */
  quadril?: string;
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
  /** cabeça em órbita (orbita.ts): sem pescoço; fica a BASE dele (pele) saindo da gola de verdade */
  orbita?: boolean;
  /**
   * CORPO NOVO (24/11, corpoNovo.ts): um corpo que não imita o humano, na linha da cabeça em órbita.
   * O rig, as poses e as mãos são os mesmos; muda o que vai em cada osso. Ausente = o corpo humano.
   */
  corpoNovo?: string;
  /** as peças do corpo novo (braço robótico, perna de prótese, tronco forte…); ver Pecas */
  pecas?: Pecas;
  /**
   * ACABAMENTO (frente "cabeça redonda · polido"): luz, rampa do toon, vinil, contorno e rosto.
   * 'atual' = o motor de antes, byte a byte; 'polido' = a proposta; 'estudio' e 'contraluz' = alternativas
   * da folha de luz. Ver motor/acabamento.ts.
   */
  acab?: 'atual' | 'polido' | 'estudio' | 'contraluz';
  /**
   * BICHO no lugar de pessoa (bicho.ts): mesmo rig, mesmas poses, roupas e objetos. A pelagem vira a
   * "pele" (com textura de manchas/listras), a cabeça ganha orelhas, chifres/focinho e rabo, e a boca
   * sai do rosto e vai pro focinho (as expressões continuam as mesmas). pes 'casco' | 'pata' = descalço.
   *   vaca: malhada | caramelo        gato: listrado | malhado | liso
   */
  bicho?: Bicho;
};

/**
 * Peças do corpo novo. Cada lado escolhe a sua: um braço robótico e o outro forte, uma perna de prótese.
 *  tronco: padrao | forte
 *  braço:  padrao | forte | robotico
 *  perna:  padrao | forte | protese | robotica
 *  membros: como braço e perna se ligam — o significado é de cada corpo novo (ex.: soltos | unidos)
 */
export type Braco = 'padrao' | 'forte' | 'robotico';
export type Perna = 'padrao' | 'forte' | 'protese' | 'robotica';
export type Pecas = {
  tronco?: 'padrao' | 'forte';
  /**
   * 25/11 (o André): o tronco em UMA peça só (peito e quadril juntos; a peça achatada do quadril lia
   * "bumbum") ou DIVIDIDO como antes (o quadril vira um elemento próprio, onde mora o cinto). Ausente = inteiro.
   */
  torso?: 'inteiro' | 'dividido' | 'enxuto';
  /**
   * 25/11: a régua do tronco ENXUTO (só as folhas de teste mexem): `ws` escala o ombro (os braços vêm
   * junto), `base` = a meia-largura de baixo em relação à do ombro, `prof` escala a profundidade e
   * `sobe` = o vão a mais até as coxas (a peça termina mais alto). Ausente = a régua padrão do enxuto.
   */
  torsoK?: { ws?: number; base?: number; prof?: number; sobe?: number; /** 0 = sem relevo (o enxuto da v7); 1 = o padrão */ rel?: number };
  /**
   * 26/11: o realce do relevo do tronco enxuto, por cima do corpo da pessoa (-1 = pouco, 0 = o do
   * corpo, 1 = mais). Peito = peitoral (sem busto) ou busto; bunda = assento (e quadril, mais na mulher).
   */
  realce?: { peito?: number; bunda?: number };
  bracoE?: Braco;
  bracoD?: Braco;
  pernaE?: Perna;
  pernaD?: Perna;
  membros?: string;
  /** o tipo da prótese, escolha da pessoa; ausente = pela roupa (lâmina com roupa de esporte) */
  protese?: 'lamina' | 'haste';
};

export type Especie = 'vaca' | 'gato';
export type Bicho = { especie: Especie; pelagem: string };

export type Vec3 = [number, number, number];

/**
 * Pose: cada junta [x,y,z] (Euler 'XYZ', radianos) + raiz. Junta ausente = repouso.
 * Chaves extras opcionais, todas [x,y,z]:
 *  - wrL / wrR / head / chest: juntas extras (punho, cabeça, peito).
 *  - eixoL / eixoR: pra onde aponta o EIXO do objeto da mão, no espaço do boneco (padrão do objeto: garrafa em pé = [0,1,0]).
 *    [0,0,0] = punho livre: o motor não gira o punho, o objeto segue a mão como wrL/wrR a deixaram.
 *  - alvoL / alvoR: alvo da mão (centro do punho) no espaço da CABEÇA — o motor resolve o braço (IK) com as medidas do corpo.
 *  - pesoL / pesoR: [peso do alvo 0..1, mão vazia: 1 = punho, 0 = relaxada, −1 = ESPALMADA, quanto o objeto desliza na mão (+ = a mão
 *    segura mais embaixo)].
 *  - dicaL / dicaR: pra onde vai o cotovelo no IK do alvo (espaço da espinha, lado L). Sem ela, o padrão.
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
