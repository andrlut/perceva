// Demo interativa da frente "Construção do corpo" (18/11): o mesmo rig e as mesmas animações, seis jeitos
// de montar o corpo. A cópia mantém a API padrão do motor, então o adaptador é o montaPadrao.
import type { Variante } from '../b3d-demo/contrato';
import { CONTEXTOS, ELENCO, montaPadrao, type MotorPadrao } from '../b3d-demo/padrao';
import * as M from './motor';
import { CONTORNO } from './motor/kit';

const CONSTRUCAO = {
  id: 'construcao',
  nome: 'Construção',
  padrao: 'vinil',
  opcoes: [
    { id: 'bolinhas', nome: 'Bolinhas' },
    { id: 'vinil', nome: 'Vinil' },
    { id: 'feijao', nome: 'Feijão' },
    { id: 'facetado', nome: 'Facetado' },
    { id: 'pelucia', nome: 'Pelúcia' },
    { id: 'elastico', nome: 'Elástico' },
  ],
};

export const variante: Variante = {
  id: 'corpo-construcao',
  grupo: 'Corpo',
  titulo: 'Construção',
  resumo: 'O mesmo rig em seis construções de corpo; a diferença aparece nas dobras do cotovelo e do joelho.',
  personagens: ELENCO,
  ajustes: [CONSTRUCAO, CONTEXTOS],
  monta(p, aj) {
    const look: M.Look = { ...M.lookDoElenco(p, (aj.contexto ?? 'esporte') as never), construcao: (aj.construcao ?? 'vinil') as M.Construcao };
    return montaPadrao(M as unknown as MotorPadrao, CONTORNO, look);
  },
};
