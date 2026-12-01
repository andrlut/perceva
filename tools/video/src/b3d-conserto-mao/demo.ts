// Demo da frente "conserto da mão": mão-luva com dedos, pegada própria por objeto e gole na boca.
// A cópia mantém a API padrão do motor (criaBoneco, posa, segura, cena, ANIM), então o adaptador é o padrão.
// "Na mão" vale pra Parado e Andar; as outras ações seguram o que pedem (Gole = copo, Rosca = halter).
import * as M from './motor';
import { CONTORNO } from './motor/kit';
import type { Prop } from './motor/tipos';
import { ACOES, type Variante } from '../b3d-demo/contrato';
import { ELENCO, montaPadrao, type MotorPadrao } from '../b3d-demo/padrao';

const MAO = {
  id: 'mao',
  nome: 'Na mão',
  padrao: 'personagem',
  opcoes: [
    { id: 'personagem', nome: 'Do personagem' },
    { id: 'nada', nome: 'Nada' },
    { id: 'copo', nome: 'Copo' },
    { id: 'garrafa', nome: 'Garrafa' },
    { id: 'halter', nome: 'Halter' },
    { id: 'livro', nome: 'Livro' },
    { id: 'xicara', nome: 'Xícara' },
    { id: 'maleta', nome: 'Maleta' },
  ],
};

// a ordem do painel: primeiro o que esta frente conserta (segurar, gole, palma aberta)
const ORDEM = ['parado', 'andar', 'beber', 'rosca', 'acenar', 'comemorar', 'correr', 'pular', 'dancar'];

export const variante: Variante = {
  id: 'conserto-mao',
  grupo: 'Consertos',
  titulo: 'Mão e gole',
  resumo: 'Mão com dedos que abraçam cada objeto, palma aberta no aceno e o copo que chega na boca.',
  personagens: ELENCO,
  ajustes: [MAO],
  acoes: ORDEM.map((id) => ACOES.find((a) => a.id === id)!),
  monta(p, aj) {
    const look = M.lookDoElenco(p, 'esporte');
    const mao = aj.mao ?? MAO.padrao;
    if (mao !== 'personagem') look.maoD = mao as Prop;
    return montaPadrao(M as unknown as MotorPadrao, CONTORNO, look);
  },
};
