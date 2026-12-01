// A régua: o motor de hoje (src/boneco3d, 4,0 cabeças), sem nenhuma frente aplicada.
import * as M from '../boneco3d/motor';
import { CONTORNO } from '../boneco3d/motor/kit';
import type { Variante } from './contrato';
import { CONTEXTOS, ELENCO, montaPadrao, type MotorPadrao } from './padrao';

export const variante: Variante = {
  id: 'hoje',
  grupo: 'Estilo',
  titulo: 'Hoje',
  resumo: 'O motor como está, em 4,0 cabeças. É a régua pra comparar as frentes.',
  personagens: ELENCO,
  ajustes: [CONTEXTOS],
  monta(p, aj) {
    const look = M.lookDoElenco(p, (aj.contexto ?? 'esporte') as never);
    return montaPadrao(M as unknown as MotorPadrao, CONTORNO, look);
  },
};
