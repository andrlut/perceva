// O elenco de src/boneco/elenco.ts traduzido pro boneco de brinquedo: mesma pessoa, mesma cor, mesmo
// guarda-roupa por contexto — só que em peças do motor 3D.
import { PESSOAS, roupaDe, type Contexto, type Pessoa } from '../../boneco/elenco';
import type { CorpoParams, Look, Prop } from './tipos';
import { CABECAS, CORPOS } from './corpo';

const CABELO: Record<string, string> = {
  chanel: 'chanel',
  curto: 'curto',
  fade: 'fade',
  cacheado: 'cacheado',
  black: 'black',
  trancas: 'trancas',
  coque: 'coque',
  rabo: 'rabo',
  ondulado: 'ondulado',
  calvo: 'calvo',
  longo: 'longo',
};
const CIMA: Record<string, string> = {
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
const BAIXO: Record<string, string> = { short: 'short', legging: 'legging', calca: 'calca', jeans: 'jeans', moletom: 'calca', saia: 'saia', pijama: 'pijama' };
// série: as íris do 2D (src/boneco/estilos/serie/cabeca.tsx → IRIS)
const OLHOS: Record<string, string> = { marina: '#7A5230', caio: '#3E2A1E', bia: '#3A2418', theo: '#6B4226', lucia: '#5A3A22', rafa: '#4F7AA6', celia: '#4A3020', antonio: '#5E7A44', leo: '#5A3A22' };

/** corpo da pessoa: o tipo do elenco + ajustes de gênero e idade (busto e quadril são por pessoa) */
export function corpoDe(p: Pessoa): CorpoParams {
  const c = { ...CORPOS[p.corpo] };
  if (p.genero === 'f') {
    c.busto = p.idade === 'jovem' ? 0.3 : p.idade === 'idoso' ? 0.32 : 0.4;
    c.quadril = Math.min(1, c.quadril + 0.2);
    c.ombro = Math.max(0, c.ombro - 0.12);
    c.cintura = Math.max(0, c.cintura - 0.05);
    c.musculo = Math.max(0, c.musculo - 0.05);
  }
  if (p.idade === 'idoso') {
    c.altura = Math.max(0, c.altura - 0.14);
    c.barriga = Math.min(1, c.barriga + 0.2);
    c.musculo = 0;
  }
  if (p.id === 'leo') c.altura = 0.32;
  return c;
}

/**
 * Proporção por idade (rodada 3): com ~3 cabeças a Bia lia CRIANÇA e a escada "de adolescentes a
 * idosos" sumia. Adultos e jovens adultos = 4,0 cabeças (era 4,6; o André escolheu 4,0 em 17/11); o
 * adolescente (Léo) = 3,13 e idosos = 3,74, na mesma razão, mais baixos e com postura própria.
 */
export function cabecasDe(p: Pessoa, adulto: number = cabecasDoAdulto()): number {
  // o jovem e o idoso acompanham o adulto na mesma razão: a escada de idades não pode inverter
  const k = adulto / CABECAS.adulto;
  if (p.id === 'leo') return CABECAS.adolescente * k;
  if (p.idade === 'idoso') return CABECAS.idoso * k;
  return adulto;
}

/**
 * TESTE de proporção (17/11): `REMOTION_CABECAS=3.5` (envVariables do render) troca as cabeças do
 * adulto no vídeo inteiro, sem mexer em spec. Sem a variável, o padrão (CABECAS.adulto).
 */
function cabecasDoAdulto(): number {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  const v = Number(env?.REMOTION_CABECAS);
  return Number.isFinite(v) && v >= 2.8 && v <= 6 ? v : CABECAS.adulto;
}

/**
 * SÉRIE: o tamanho do corpo inteiro. No 2D a mulher é 0,975 do homem (fisico.ts → propDe) e o molde
 * desenha o Léo pequeno; aqui o adolescente é 0,87 e o idoso encolhe 3% (fora a postura).
 */
export function escalaDe(p: Pessoa): number {
  let e = p.genero === 'f' ? 0.975 : 1;
  if (p.idade === 'idoso') e *= 0.97;
  if (p.id === 'leo') e *= 0.87;
  return e;
}

export function lookDoElenco(pessoaId: string, contexto: Contexto = 'rua', adulto?: number): Look {
  const p = PESSOAS.find((x) => x.id === pessoaId);
  if (!p) throw new Error(`pessoa desconhecida: ${pessoaId} (tem: ${PESSOAS.map((x) => x.id).join(', ')})`);
  const r = roupaDe(p, contexto);
  const ex = r.extras ?? [];
  let cabelo = CABELO[p.cabelo] ?? 'curto';
  if (p.cabelo === 'grisalho') cabelo = p.genero === 'f' ? 'cachinhos' : 'curto';
  const cabeca = ex.includes('bone') ? 'bone' : ex.includes('fone') ? 'fone' : ex.includes('faixa') ? 'faixa' : 'nada';
  const maoD: Prop = ex.includes('garrafa') ? 'garrafa' : 'nada';
  return {
    corpo: corpoDe(p),
    pele: p.pele,
    olhos: OLHOS[p.id] ?? '#3b2416',
    cabelo,
    corCabelo: p.corCabelo,
    expr: 'ok',
    cima: CIMA[r.cima.tipo] ?? 'camiseta',
    corCima: r.cima.cor,
    corCima2: r.cima.cor2 ?? r.cima.cor,
    baixo: BAIXO[r.baixo.tipo] ?? 'calca',
    corBaixo: r.baixo.cor,
    pes: r.calcado.tipo,
    corPes: r.calcado.cor,
    cabeca,
    // série: a faixa do 2D é da cor de detalhe da roupa (branca na Bia) com um fio na cor dela
    corChapeu: cabeca === 'faixa' ? (r.cima.cor2 ?? p.cor) : p.cor,
    corChapeu2: cabeca === 'faixa' ? p.cor : undefined,
    oculos: p.oculos ? 'redondo' : 'nada',
    brinco: p.brinco ? 'argola' : 'nada',
    colar: 'nada',
    costas: 'nada',
    pulso: ex.includes('relogio') ? 'relogio' : 'nada',
    barba: p.barba ?? 'nada',
    maoD,
    maoE: 'nada',
    cabecas: cabecasDe(p, adulto),
    postura: p.idade === 'idoso' ? 0.7 : 0,
    escala: escalaDe(p),
    genero: p.genero,
    idoso: p.idade === 'idoso',
    grisalho: p.cabelo === 'grisalho' || p.cabelo === 'calvo',
  };
}

export { PESSOAS };
