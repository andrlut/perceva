// A base do boneco do editor (14/12): o que o editor precisava de b3d-app/livre.ts (interno), de b3d-fechado/demo.ts
// (FIXO) e de b3d-orbita/demo.ts (comCorpo), copiado pra cá. Assim a página do app não puxa nada de b3d-app nem
// os módulos do laboratório (contrato, padrão, variantes). As cópias são FIÉIS (mesmos valores, mesma ordem): a
// imagem tem que sair igual à de antes, pixel a pixel (teste/motor.mjs).
//  - FIXO: as escolhas fechadas do boneco (b3d-fechado/demo.ts).
//  - comCorpo, torsoK e REALCE: o corpo "Peças" (b3d-orbita/demo.ts).
//  - PALETA, JEANS, COURO, SEM, LIVRE, CORES e cfgLivre: a base grátis (b3d-app/livre.ts).
import * as M from '../b3d-orbita/motor';
import type { OrbitaCfg } from '../b3d-orbita/orbita';

/** as escolhas fechadas: sempre estas (cópia de b3d-fechado/demo.ts › FIXO) */
export const FIXO: Record<string, string> = {
  corpo: 'pecas',
  membros: 'soltos',
  torso: 'enxuto',
  tronco: 'padrao',
  bracoD: 'padrao',
  bracoE: 'padrao',
  pernaD: 'padrao',
  pernaE: 'padrao',
  protese: 'auto',
  tamanho: '3.45',
  enfeite: 'orbita',
  forma: '_',
  peito: '_',
  bunda: '_',
};

/** só as folhas de teste: "ws,base,prof,sobe" vira a régua do enxuto (cópia de b3d-orbita/demo.ts) */
function torsoK(s?: string): M.Pecas['torsoK'] {
  if (!s) return undefined;
  const [ws, base, prof, sobe, rel] = s.split(',').map(Number);
  return { ws, base, prof, sobe, rel: Number.isFinite(rel) ? rel : undefined };
}
const REALCE: Record<string, number> = { pouco: -1, mais: 1 };

/** o corpo escolhido vira corpoNovo + peças do Look (cópia de b3d-orbita/demo.ts › comCorpo) */
export function comCorpo(l: M.Look, aj: Record<string, string>): M.Look {
  const c = aj.corpo ?? 'pecas';
  if (c === 'humano') return l;
  return {
    ...l,
    corpoNovo: c,
    pecas: {
      membros: aj.membros ?? 'soltos',
      tronco: (aj.tronco ?? 'padrao') as M.Pecas['tronco'],
      torso: aj.torso === 'dividido' || aj.torso === 'enxuto' ? aj.torso : 'inteiro',
      torsoK: torsoK(aj.torsoK),
      bracoD: (aj.bracoD ?? 'padrao') as M.Braco,
      bracoE: (aj.bracoE ?? 'padrao') as M.Braco,
      pernaD: (aj.pernaD ?? 'padrao') as M.Perna,
      pernaE: (aj.pernaE ?? 'padrao') as M.Perna,
      protese: aj.protese === 'lamina' || aj.protese === 'haste' ? aj.protese : undefined,
      realce: { peito: REALCE[aj.peito] ?? 0, bunda: REALCE[aj.bunda] ?? 0 },
    },
  };
}

/** a paleta curta: 8 cores, sem violeta (é a cor do prêmio) e sem estampa */
export const PALETA = ['#F4F5FF', '#9AA0C4', '#2B3050', '#283272', '#4DD0FF', '#2EC4B6', '#FF6B7A', '#FFC83D'];
const [BRANCO, CINZA, GRAFITE, MARINHO, AZUL, VERDE, CORAL, AMARELO] = PALETA;
export const JEANS = '#3E5BA8';
export const COURO = '#3A2A22';
export const VIOLETA = '#7B5CFF';

/** sem nenhum acessório do elenco */
export const SEM: Partial<M.Look> = { cabeca: 'nada', oculos: 'nada', brinco: 'nada', colar: 'nada', costas: 'nada', pulso: 'nada', quadril: 'nada', maoD: 'nada', maoE: 'nada', expr: 'ok' };
const lisa = (cor: string) => ({ corCima: cor, corCima2: cor });
/** a roupa de partida de cada pessoa, só com peças grátis */
export const LIVRE: Record<string, Partial<M.Look>> = {
  bia: { cima: 'camiseta', ...lisa(AMARELO), baixo: 'jeans', corBaixo: JEANS, pes: 'tenis-liso', corPes: BRANCO, brinco: 'argola' },
  caio: { cima: 'moletom', ...lisa(VERDE), baixo: 'calca', corBaixo: GRAFITE, pes: 'tenis-liso', corPes: BRANCO },
  marina: { cima: 'blusa', ...lisa(CORAL), baixo: 'saia', corBaixo: MARINHO, pes: 'bota', corPes: '#6B4A3A', brinco: 'ponto' },
  theo: { cima: 'camiseta', ...lisa(AZUL), baixo: 'bermuda', corBaixo: MARINHO, pes: 'chinelo', corPes: VERDE },
  lucia: { cima: 'vestido', corCima: CORAL, corCima2: BRANCO, baixo: 'saia', corBaixo: CORAL, pes: 'sapato', corPes: COURO, brinco: 'argola' },
  rafa: { cima: 'jaqueta', ...lisa(MARINHO), baixo: 'jeans', corBaixo: JEANS, pes: 'tenis-liso', corPes: BRANCO, oculos: 'redondo' },
  celia: { cima: 'manga-longa', ...lisa(VERDE), baixo: 'calca', corBaixo: CINZA, pes: 'sapato', corPes: COURO, oculos: 'redondo' },
  antonio: { cima: 'moletom', ...lisa(CINZA), baixo: 'calca', corBaixo: GRAFITE, pes: 'sapato', corPes: COURO, oculos: 'quadrado' },
  leo: { cima: 'camiseta', ...lisa(VERDE), baixo: 'bermuda', corBaixo: MARINHO, pes: 'tenis-liso', corPes: BRANCO },
};
/** a cor de cada pessoa (só aparece nos satélites) */
export const CORES: Record<string, string> = { marina: VIOLETA, caio: '#FF8A3D', bia: VERDE, theo: AZUL, lucia: CORAL, rafa: AMARELO, celia: '#B07BFF', antonio: '#3DD68C', leo: '#3DD68C' };

export type Opcoes = {
  /** muda no look da cabeça e do corpo */
  look?: Partial<M.Look>;
  /** as peças do corpo (prótese, braço robótico) */
  pecas?: Record<string, string>;
  /** satélites acesos: são da segunda onda, então o padrão é nenhum */
  satelites?: number;
  /** altura em cabeças: 4,0 normal · 3,45 grande (a escolhida) · 3,1 planeta */
  cabecas?: number;
};
/** a configuração de uma pessoa de partida com a roupa grátis: serve pra `montaOrbita` e pra `troca` */
export function cfgLivre(p: string, o: Opcoes = {}): OrbitaCfg {
  const l: M.Look = { ...M.lookDoElenco(p, 'rua' as never), acab: 'polido', orbita: true, ...SEM, ...LIVRE[p], ...o.look };
  return {
    corpo: comCorpo(l, { ...FIXO, ...o.pecas }),
    cabeca: { tipo: 'look', look: l },
    cabecas: o.cabecas ?? Number(FIXO.tamanho),
    enfeite: FIXO.enfeite,
    satelites: o.satelites ?? 0,
    cor: CORES[p],
  };
}
