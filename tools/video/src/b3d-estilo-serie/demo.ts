// Demo interativa da frente "série em 3D": o elenco no estilo do boneco dos vídeos (cel de 2 tons,
// contorno na cor da peça, 5,3 cabeças, rosto do 2D projetado). A cópia mantém a API padrão do motor.
import * as M from './motor';
import { CONTORNO } from './motor/kit';
import type { Variante } from '../b3d-demo/contrato';
import { CONTEXTOS, ELENCO, montaPadrao, type MotorPadrao } from '../b3d-demo/padrao';

export const variante: Variante = {
  id: 'estilo-serie',
  grupo: 'Estilo',
  titulo: 'Série em 3D',
  resumo: 'O personagem dos vídeos em 3D: pintura de 2 tons, contorno na cor da peça e 5,3 cabeças.',
  personagens: ELENCO,
  ajustes: [CONTEXTOS],
  monta(p, aj) {
    const look = M.lookDoElenco(p, (aj.contexto ?? 'esporte') as never);
    return montaPadrao(M as unknown as MotorPadrao, CONTORNO, look);
  },
};
