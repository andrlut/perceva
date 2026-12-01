// Frente "cabeça redonda · polido": o mesmo boneco de hoje, só com acabamento novo (uma luz, sombra
// tingida, recorte por material, vinil na cabeça, contorno que some nas juntas, rosto v2).
// O acabamento vem do `look.acab`; a cena() da cópia monta a luz dele.
import type { Variante } from '../b3d-demo/contrato';
import { CONTEXTOS, ELENCO, montaPadrao, type MotorPadrao } from '../b3d-demo/padrao';
import * as M from './motor';
import { CONTORNO } from './motor/kit';

const ACABAMENTO = {
  id: 'acab',
  nome: 'Acabamento',
  padrao: 'polido',
  opcoes: [
    { id: 'polido', nome: 'Polido' },
    { id: 'atual', nome: 'Hoje' },
    { id: 'estudio', nome: 'Estúdio claro' },
    { id: 'contraluz', nome: 'Contraluz' },
  ],
};

export const variante: Variante = {
  id: 'estilo-redonda',
  grupo: 'Estilo',
  titulo: 'Redonda polida',
  resumo: 'O boneco de hoje sem mudar a forma: uma luz só, sombra tingida, rosto v2 e contorno limpo.',
  personagens: ELENCO,
  ajustes: [CONTEXTOS, ACABAMENTO],
  monta(p, aj) {
    const look = { ...M.lookDoElenco(p, (aj.contexto ?? 'esporte') as never), acab: (aj.acab ?? 'polido') as M.Look['acab'] };
    return montaPadrao(M as unknown as MotorPadrao, CONTORNO, look);
  },
};
