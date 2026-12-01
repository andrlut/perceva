// Frente "Anime em 3D" na demo interativa: o elenco com look.estilo = 'anime' (olho grande, queixo fino,
// mechas pontudas, cel-shading de 2 tons, 4,8 cabeças), no motor desta cópia.
import * as M from './motor';
import { CONTORNO } from './motor/kit';
import type { Variante } from '../b3d-demo/contrato';
import { CONTEXTOS, ELENCO, montaPadrao, type MotorPadrao } from '../b3d-demo/padrao';

/**
 * os penteados que têm versão em mechas (PENTEADOS_ANIME); "Do elenco" = o de cada pessoa. O
 * 'ondulado' fica de fora: nesta cópia é o espetado com a nuca um pouco mais longa (igual de frente).
 */
const PENTEADO = {
  id: 'penteado',
  nome: 'Penteado',
  padrao: 'elenco',
  opcoes: [
    { id: 'elenco', nome: 'Do elenco' },
    { id: 'curto', nome: 'Espetado' },
    { id: 'fade', nome: 'Rente' },
    { id: 'chanel', nome: 'Chanel' },
    { id: 'longo', nome: 'Longo liso' },
    { id: 'rabo', nome: 'Rabo alto' },
    { id: 'coque', nome: 'Coque' },
    { id: 'cachinhos', nome: 'Cachinhos' },
    { id: 'cacheado', nome: 'Cacheado' },
    { id: 'black', nome: 'Black' },
  ],
};

export const variante: Variante = {
  id: 'estilo-anime',
  grupo: 'Estilo',
  titulo: 'Anime em 3D',
  resumo: 'Olho grande com dois brilhos, queixo fino, cabelo em mechas pontudas e sombra de 2 tons, em 4,8 cabeças.',
  personagens: ELENCO,
  ajustes: [CONTEXTOS, PENTEADO],
  monta(p, aj) {
    const look = M.lookDoElenco(p, (aj.contexto ?? 'esporte') as never, undefined, 'anime');
    const pent = aj.penteado ?? 'elenco';
    if (pent !== 'elenco') look.cabelo = pent;
    const b = montaPadrao(M as unknown as MotorPadrao, CONTORNO, look);
    // o Léo e os idosos encolhem a partir dos pés (look.escala); alturaDePe é medida antes da escala
    b.topo *= look.escala ?? 1;
    return b;
  },
};
