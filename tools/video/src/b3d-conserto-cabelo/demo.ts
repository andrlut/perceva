// Demo da frente "conserto de cabelo, cachos e boné": os 14 penteados novos (casca com linha do cabelo,
// mechas em fita, cachos em caracol e mola) e o cabelo aparado sob boné, touca e chapéu.
// A cópia mantém a API padrão do motor (criaBoneco, posa, segura, cena, ANIM), então o adaptador é o padrão.
// Trocar o penteado mantém a cor de cabelo da pessoa; o chapéu sai na cor da pessoa.
import * as M from './motor';
import { CONTORNO } from './motor/kit';
import type { Ajuste, Variante } from '../b3d-demo/contrato';
import { ELENCO, montaPadrao, type MotorPadrao } from '../b3d-demo/padrao';

// o id cita "cabeca" pra a grade de teste enquadrar no rosto (o visor não olha o id)
const PENTEADO: Ajuste = {
  id: 'cabelo-cabeca',
  nome: 'Penteado',
  padrao: 'personagem',
  opcoes: [
    { id: 'personagem', nome: 'Do personagem' },
    { id: 'curto', nome: 'Curto' },
    { id: 'chanel', nome: 'Chanel' },
    { id: 'longo', nome: 'Longo' },
    { id: 'liso', nome: 'Liso' },
    { id: 'ondulado', nome: 'Ondulado' },
    { id: 'coque', nome: 'Coque' },
    { id: 'rabo', nome: 'Rabo de cavalo' },
    { id: 'trancas', nome: 'Tranças' },
    { id: 'black', nome: 'Black' },
    { id: 'cacheado', nome: 'Cacheado' },
    { id: 'cachinhos', nome: 'Cachinhos' },
    { id: 'fade', nome: 'Fade' },
    { id: 'raspado', nome: 'Raspado' },
    { id: 'calvo', nome: 'Calvo' },
  ],
};

const CHAPEU: Ajuste = {
  id: 'cabeca',
  nome: 'Chapéu',
  padrao: 'personagem',
  opcoes: [
    { id: 'personagem', nome: 'Do personagem' },
    { id: 'nada', nome: 'Nenhum' },
    { id: 'bone', nome: 'Boné' },
    { id: 'faixa', nome: 'Faixa' },
    { id: 'gorro', nome: 'Touca' },
    { id: 'chapeu', nome: 'Chapéu de sol' },
    { id: 'fone', nome: 'Fone' },
  ],
};

export const variante: Variante = {
  id: 'conserto-cabelo',
  grupo: 'Consertos',
  titulo: 'Cabelo e chapéu',
  resumo: 'Cabelo em mechas com volume, cachos em caracol e mola, e o cabelo aparado sob boné, faixa e touca.',
  personagens: ELENCO,
  ajustes: [PENTEADO, CHAPEU],
  monta(p, aj) {
    const look = M.lookDoElenco(p, 'esporte');
    const cabelo = aj[PENTEADO.id] ?? PENTEADO.padrao;
    const cabeca = aj[CHAPEU.id] ?? CHAPEU.padrao;
    if (cabelo !== 'personagem') look.cabelo = cabelo;
    if (cabeca !== 'personagem') look.cabeca = cabeca;
    return montaPadrao(M as unknown as MotorPadrao, CONTORNO, look);
  },
};
