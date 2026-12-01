// Ponte 2D → 3D, parte 3: QUEM e COM QUE ROUPA. A pessoa do elenco vem do motor (lookDoElenco: o
// corpo/pele/cabelo dela no estilo brinquedo, já vestida pelo contexto da cena) e a roupa que a CENA
// escolheu (elenco.ts → roupaDe, às vezes com troca de peça) por cima, traduzida pro vocabulário do
// motor. As cores vão em hex.
import type { Pessoa, Roupa } from '../../boneco/elenco';
import { lookDoElenco, type Look } from './motorAtivo';

// o guarda-roupa 2D → as peças do motor (motor/tipos.ts → Look). O motor não tem calça de moletom:
// vira calça; o blazer do motor já leva a camisa por baixo (cor2).
const CIMA: Record<Roupa['cima']['tipo'], string> = {
  top: 'regata',
  regata: 'regata',
  camiseta: 'camiseta',
  'manga-longa': 'manga-longa',
  moletom: 'moletom',
  camisa: 'camisa',
  blusa: 'blusa',
  blazer: 'blazer',
  pijama: 'pijama',
};
const BAIXO: Record<Roupa['baixo']['tipo'], string> = {
  short: 'short',
  legging: 'legging',
  calca: 'calca',
  jeans: 'jeans',
  moletom: 'calca',
  saia: 'saia',
  pijama: 'pijama',
};

const CACHE = new Map<string, Look>();

/** O Look da pessoa com a roupa que a cena escolheu (memo: a mesma cena devolve o MESMO objeto). */
export function lookDaCena(p: Pessoa, r: Roupa): Look {
  const k = `${p.id}|${r.contexto}|${r.cima.tipo}${r.cima.cor}${r.cima.cor2 ?? ''}|${r.baixo.tipo}${r.baixo.cor}|${r.calcado.tipo}${r.calcado.cor}|${(r.extras ?? []).join(',')}`;
  const c = CACHE.get(k);
  if (c) return c;
  const base = lookDoElenco(p.id, r.contexto);
  const ex = r.extras ?? [];
  const look: Look = {
    ...base,
    cima: CIMA[r.cima.tipo] ?? base.cima,
    corCima: r.cima.cor,
    corCima2: r.cima.cor2 ?? r.cima.cor,
    baixo: BAIXO[r.baixo.tipo] ?? base.baixo,
    corBaixo: r.baixo.cor,
    pes: r.calcado.tipo,
    corPes: r.calcado.cor,
    cabeca: ex.includes('bone') ? 'bone' : ex.includes('faixa') ? 'faixa' : ex.includes('fone') ? 'fone' : 'nada',
    pulso: ex.includes('relogio') ? 'relogio' : 'nada',
    // o que a mão segura é decidido quadro a quadro pela cena (segura); o boneco nasce de mãos vazias
    maoD: 'nada',
    maoE: 'nada',
  };
  CACHE.set(k, look);
  return look;
}
