// O elenco de src/boneco/elenco.ts traduzido pro boneco de brinquedo: mesma pessoa, mesma cor, mesmo
// guarda-roupa por contexto — só que em peças do motor 3D.
import { PESSOAS, roupaDe, type Contexto, type Pessoa } from '../../boneco/elenco';
import type { CorpoParams, Look, Prop } from './tipos';
import { CABECAS, CORPOS, IDADES } from './corpo';

/** a idade da escada (corpo.ts → IDADES) de cada pessoa do elenco: o Léo é o adolescente */
export function idadeDe(p: Pessoa): keyof typeof IDADES {
  if (p.id === 'leo') return 'adolescente';
  if (p.idade === 'idoso') return 'idoso';
  if (p.idade === 'jovem') return 'jovem';
  return 'adulto';
}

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
const OLHOS: Record<string, string> = { marina: '#4a2c1a', caio: '#2a1810', bia: '#2a1810', theo: '#3a5a2a', lucia: '#3b2416', rafa: '#2d5d9b', celia: '#3b2416', antonio: '#4a6a8a', leo: '#3b2416' };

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
  // escada de idades (frente corpo-tipos, 18/11): estatura PRÓPRIA por idade + o corpo da idade.
  // Jovem e adulto ficam como estavam (o elenco não muda); o adolescente e o idoso ganham altura e
  // proporção (antes só o boné e o cabelo branco diziam a idade).
  const I = IDADES[idadeDe(p)];
  const out = idadeDe(p) === 'adolescente' || idadeDe(p) === 'idoso' ? I.ajuste(c) : c;
  return { ...out, estatura: I.estatura };
}

/**
 * Proporção por idade (rodada 3): com ~3 cabeças a Bia lia CRIANÇA e a escada "de adolescentes a
 * idosos" sumia. Adultos e jovens adultos = 4,0 cabeças (era 4,6; o André escolheu 4,0 em 17/11); o
 * adolescente (Léo) = 3,13 e idosos = 3,74, na mesma razão, mais baixos e com postura própria.
 */
export function cabecasDe(p: Pessoa, adulto: number = cabecasDoAdulto()): number {
  // o jovem e o idoso acompanham o adulto na mesma razão: a escada de idades não pode inverter
  const k = adulto / CABECAS.adulto;
  const id = idadeDe(p);
  return id === 'jovem' || id === 'adulto' ? adulto : IDADES[id].cabecas * k;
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
    corChapeu: p.cor,
    oculos: p.oculos ? 'redondo' : 'nada',
    brinco: p.brinco ? 'argola' : 'nada',
    colar: 'nada',
    costas: 'nada',
    pulso: ex.includes('relogio') ? 'relogio' : 'nada',
    barba: p.barba ?? 'nada',
    maoD,
    maoE: 'nada',
    cabecas: cabecasDe(p, adulto),
    postura: IDADES[idadeDe(p)].postura,
  };
}

export { PESSOAS };
