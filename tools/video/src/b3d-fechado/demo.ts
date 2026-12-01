// "O boneco fechado" (26/11): a demo só com o que o André já decidiu. É a frente Órbita com as escolhas
// fechadas travadas (corpo Peças, braços e pernas flutuando, tronco em uma peça enxuta, satélites sem o
// anel, cabeça "Grande") e sem os chips do que já saiu (Seixo, Humano, uma peça, peito e quadril, anel,
// lua). O laboratório (todas as frentes) continua na página antiga.
import type { Variante } from '../b3d-demo/contrato';
import { variante as orbita } from '../b3d-orbita/demo';

/** as escolhas fechadas: sempre estas, sem chip */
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
  // (26/11, noite) o André: "ficou estranho, e se tentarmos imitar vai ficar pior, deixa o normal mesmo,
  // o do elenco". Cada pessoa fica com o corpo dela; magro/cheio/peito/bumbum só no laboratório.
  forma: '_',
  peito: '_',
  bunda: '_',
};
/** o que a pessoa ainda escolhe, nesta ordem */
const PAINEL = ['contexto', 'cabeca', 'satelites', 'chapeu', 'oculos', 'pescoco', 'costas', 'pulso', 'quadril'];
const porId = new Map((orbita.ajustes ?? []).map((a) => [a.id, a]));

export const variante: Variante = {
  id: 'fechado',
  grupo: 'Fechado',
  titulo: 'O boneco',
  resumo: 'Só o que já está fechado. Troque a pessoa, a cabeça, a roupa e os acessórios.',
  personagens: orbita.personagens,
  ajustes: PAINEL.map((id) => porId.get(id)).filter((a) => a !== undefined),
  acoes: orbita.acoes,
  expressoes: orbita.expressoes,
  monta: (p, aj) => orbita.monta(p, { ...aj, ...FIXO }),
};
