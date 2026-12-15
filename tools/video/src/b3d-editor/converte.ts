// Do boneco salvo (só nomes, catalogo.ts) pra configuração do motor (cores e peças). Aqui moram os hex: dá pra
// afinar um tom sem mexer no que já está salvo.
//
// Parte do `cfgLivre` (base.ts), que garante a base, e troca TODAS as escolhas. Cuidados:
//  - o tênis grátis é o 'tenis-liso'; o 'tenis' é o Tênis Perceva (Premium), sempre violeta;
//  - a prótese é sempre a da miniatura (a de haste, com calçado), com qualquer roupa. Sem dizer isso, o motor
//    troca pela lâmina de corrida quando a roupa é bermuda, short ou legging;
//  - o encaixe da prótese, a luz do robótico e o detalhe dos acessórios do corpo têm UMA cor fixa (a `corChapeu`
//    do CORPO), que não segue a roupa. O chapéu mora na CABEÇA, com a cor dele: as duas não se misturam;
//  - a CABEÇA recebe uma base fixa, pra trocar a roupa não refazer a cabeça à toa. Só as medidas e a postura
//    vêm do corpo: o balanço do cabelo no pulo depende delas (teste/motor.mjs confere pixel a pixel).
import type * as M from '../b3d-orbita/motor';
import { luma, mix } from '../b3d-orbita/motor/kit';
import type { OrbitaCfg } from '../b3d-orbita/orbita';
import { COURO, JEANS, VIOLETA, cfgLivre } from './base';
import { baixoTemCor, calcadoTemCor, confere, temBaixo, type Boneco, type Cabeca, type Cor, type Corpo } from './catalogo';

/**
 * As 8 cores da roupa, cada hex ao lado do nome. São as de PALETA (base.ts), mas escritas aqui de propósito: pela
 * POSIÇÃO na lista, mudar a ordem lá trocaria a cor de todo boneco já salvo.
 */
export const HEX_COR: Record<Cor, string> = { branco: '#F4F5FF', cinza: '#9AA0C4', grafite: '#2B3050', marinho: '#283272', azul: '#4DD0FF', verde: '#2EC4B6', coral: '#FF6B7A', amarelo: '#FFC83D' };
export const HEX_PELE: Record<Cabeca['pele'], string> = { 'tom-1': '#F6D2B0', 'tom-2': '#E9B98F', 'tom-3': '#D29A6C', 'tom-4': '#B07A4E', 'tom-5': '#8A5634', 'tom-6': '#5E3824' };
/**
 * Cuidado ao mexer: o motor mistura todo cabelo escuro com um mesmo tom de ameixa (corDeCabelo, em motor.ts, e a
 * conta é em luz linear, então pega tudo mais escuro que ~#8F5E38). Dois castanhos próximos saem IGUAIS na tela.
 * Estes tons foram escolhidos pelo que aparece depois da mistura: vizinhos a pelo menos 24 níveis um do outro.
 * Tons do elenco que já saíam quase iguais viraram um nome só, perto de todos eles (até 12 níveis na tela):
 *  - `preto`: Bia, Caio, Theo, Lúcia, Rafa e Léo · `castanho-escuro`: Marina
 *  - nos olhos, `castanho`: Marina, Lúcia, Dona Célia e Léo
 * `preto-neutro` (15/12, escolha do André): o `preto` puxa pro ameixa por causa dessa mistura. Este verde bem escuro
 * é o que sai mais neutro DEPOIS dela, sem mexer no motor; as nove pessoas seguem no `preto` de sempre.
 * `prateado` (Seu Antônio) e `branco` (Dona Célia) são os tons exatos deles. Os dois são nomes separados porque o
 * motor desenha o fio de outro jeito acima de um certo brilho (cabelo.ts): um tom no meio apagava as mechas dele.
 * Quem confere isso é teste/dados.mjs (a conta) e teste/motor.mjs (a imagem do rosto).
 */
export const HEX_CABELO: Record<Cabeca['corCabelo'], string> = {
  preto: '#2E1F1A',
  'preto-neutro': '#00462A',
  'castanho-escuro': '#703F24',
  castanho: '#96663C',
  'castanho-claro': '#B5885A',
  ruivo: '#C4692E',
  loiro: '#E2B457',
  grisalho: '#9A9AA8',
  prateado: '#CFCFD8',
  branco: '#E4E4EE',
};
/** a cor que o cabelo tem NA TELA, depois da mistura do motor (corDeCabelo): é a da bolinha */
export const BOLA_CABELO = Object.fromEntries(Object.entries(HEX_CABELO).map(([id, h]) => [id, luma(h) < 0.16 ? mix(h, '#5a3a50', 0.55) : h])) as Record<Cabeca['corCabelo'], string>;
export const HEX_OLHOS: Record<Cabeca['olhos'], string> = { 'castanho-escuro': '#2A1810', castanho: '#422818', mel: '#A06A2C', verde: '#3A5A2A', azul: '#2D5D9B', cinza: '#4A6A8A' };
/** a bota tem a cor dela (a da Marina em base.ts) */
export const BOTA = '#6B4A3A';
/** cada chapéu com a cor dele (a da vitrine, b3d-fechado/itens.ts) */
export const COR_CHAPEU: Record<Cabeca['chapeu'], string> = { nada: '#4DD0FF', bone: VIOLETA, gorro: '#FF6B7A', chapeu: '#E2C98F', faixa: '#2EC4B6', fone: '#2B3050' };

/** o encaixe da prótese e a luz do robótico: a mesma cor das miniaturas, seja qual for a roupa */
export const COR_PECA = HEX_COR.azul;
/** os detalhes (viés, faixa, laço e cordão) das peças brancas: os tons que o motor tira do branco saem lilás */
export const DETALHE_BRANCO = '#D7D7DC';

/**
 * Com algumas peles o motor muda o amarelo da peça de BAIXO, pra calça não parecer a própria perna (corDeBaixo, em
 * pecas.ts). Não dá pra evitar daqui; a tela avisa. teste/dados.mjs confere esta lista com a função do motor.
 */
export function amareloMuda(c: Corpo): '' | 'mostarda' | 'creme' {
  if (!temBaixo(c) || !baixoTemCor(c) || c.corBaixo !== 'amarelo') return '';
  return c.pele === 'tom-2' || c.pele === 'tom-3' || c.pele === 'tom-4' ? 'mostarda' : c.pele === 'tom-5' ? 'creme' : '';
}

/** a segunda cor da peça de cima: liga listras (camiseta, manga longa), viés (vestido, blusa, moletom) ou a camisa por baixo (blazer) */
function segunda(c: Corpo, cor: string): string {
  const branca = c.corCima === 'branco';
  // a camisa sob o blazer e a listra do pijama: brancas, como na vitrine
  if (c.cima === 'blazer' || c.cima === 'pijama') return branca ? DETALHE_BRANCO : HEX_COR.branco;
  if (c.cima === 'vestido') return branca ? DETALHE_BRANCO : HEX_COR.branco;
  if (branca && (c.cima === 'blusa' || c.cima === 'moletom')) return DETALHE_BRANCO;
  // tudo de uma cor só; na camiseta e na manga longa a segunda cor ligaria LISTRAS
  return cor;
}

function roupaDe(c: Corpo): Partial<M.Look> {
  const corCima = HEX_COR[c.corCima];
  const baixo: Partial<M.Look> = temBaixo(c)
    ? { baixo: c.baixo, corBaixo: baixoTemCor(c) ? HEX_COR[c.corBaixo] : JEANS }
    : c.cima === 'pijama'
      ? { baixo: 'pijama', corBaixo: corCima }
      : { baixo: 'saia', corBaixo: corCima };
  return {
    cima: c.cima,
    corCima,
    corCima2: segunda(c, corCima),
    ...baixo,
    pes: c.pes,
    corPes: calcadoTemCor(c) ? HEX_COR[c.corPes] : c.pes === 'tenis' ? VIOLETA : c.pes === 'bota' ? BOTA : COURO,
    colar: c.colar,
    pulso: c.pulso,
    costas: c.costas,
    quadril: c.quadril,
    maoD: c.mao as M.Prop,
    maoE: 'nada',
  };
}

/** a configuração do motor; passa pela conferência, então só chega à imagem o que o catálogo conhece */
export function paraCfg(x: Boneco): OrbitaCfg {
  const { cabeca: h, corpo: c } = confere(x).boneco;
  // em Chanel e Longo, a argola aparecia presa no cabelo (o ponto e os outros cabelos já ficam cobertos sozinhos)
  const brinco = h.brinco === 'argola' && (h.cabelo === 'chanel' || h.cabelo === 'longo') ? 'nada' : h.brinco;
  const rosto: Partial<M.Look> = { cabelo: h.cabelo, corCabelo: HEX_CABELO[h.corCabelo], olhos: HEX_OLHOS[h.olhos], barba: h.barba, oculos: h.oculos, brinco };
  const membro = (m: string) => (m === 'sem' ? 'padrao' : m);
  const base = cfgLivre(c.de, {
    look: { ...rosto, ...roupaDe(c), pele: HEX_PELE[c.pele], corChapeu: COR_PECA },
    pecas: { bracoD: membro(c.bracoD), bracoE: membro(c.bracoE), pernaD: membro(c.pernaD), pernaE: membro(c.pernaE), protese: 'haste' },
    satelites: 0,
  });
  return {
    ...base,
    cabeca: {
      tipo: 'look',
      look: { ...baseDaCabeca(), ...rosto, cabeca: h.chapeu, corChapeu: COR_CHAPEU[h.chapeu], pele: HEX_PELE[h.pele], corpo: base.corpo.corpo, postura: base.corpo.postura },
    },
    // nenhum satélite, nem apagado: sem eles o quadro do rosto também não muda com o volume do cabelo
    enfeite: 'nada',
    satelites: 0,
    cor: HEX_COR.azul,
  };
}

let guardada: M.Look | null = null;
/** o resto do look da cabeça: sempre o mesmo (o motor só desenha dela o rosto, o cabelo e os acessórios) */
function baseDaCabeca(): M.Look {
  if (!guardada) {
    const c = cfgLivre('bia', { look: { corChapeu: HEX_COR.azul, pes: 'tenis-liso' } }).cabeca;
    if (c.tipo !== 'look') throw new Error('a base da cabeça mudou');
    guardada = c.look;
  }
  return guardada;
}
