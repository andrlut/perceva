/**
 * Quem vale entre o boneco guardado neste aparelho e o da conta (tabela `avatar_look`, migration
 * 20261215000001_avatar_look). Só regras, sem rede nem armazenamento: quem aplica a decisão é
 * lib/boneco/store.ts, e o teste roda sozinho com `pnpm --filter app test` (node --test; por isso este
 * arquivo não importa nada).
 *
 * O aparelho lembra, junto do look, em que pé ele está com a conta:
 *  - `estado`: 'sincronizado' (a conta tem este look), 'pendente' (salvo aqui, ainda não chegou na
 *    conta: sem internet, ou guardado antes de a conta guardar boneco) ou 'recusado' (a conta não aceitou
 *    este look; o aparelho fica com ele e não insiste);
 *  - `base`: o `updated_at` da conta que este aparelho já conhece (null = nunca falou com a conta).
 *
 * "A conta mudou depois do que eu sei" é comparar o `updated_at` da conta (relógio do servidor) com
 * `base`, sem depender do relógio do celular. Quando as duas pontas mudaram (um Salvar sem internet aqui e
 * outro em outro aparelho), vale o Salvar mais recente: a hora do Salvar daqui (`em`) contra a hora do
 * Salvar que está na conta (`saved_at`, que o aparelho de lá mandou). As duas são relógio de aparelho; o
 * `updated_at` não serve pra isso, porque é a hora em que a conta RECEBEU (um look antigo que acabou de
 * subir teria `updated_at` de agora).
 *
 * As escolhas de inclusão (braços e pernas) ficam só no aparelho: a conta guarda o valor neutro no lugar
 * delas (`SO_NO_APARELHO`, o mesmo que o servidor usa), e o aparelho reaplica as dele sobre o look que vem
 * da conta. A conferência do catálogo (supabase/tests/avatar_catalog_check.mjs) confere esta lista contra o
 * catalogo.ts do editor.
 */

export type EstadoSync = 'sincronizado' | 'pendente' | 'recusado';

export type SyncLocal = {
  /** a hora do Salvar deste look (ISO); quando o look veio da conta, o `saved_at` dela */
  em: string;
  estado: EstadoSync;
  /** o `updated_at` da conta que este aparelho já conhece; null = nunca conferiu */
  base: string | null;
};

/** a linha da conta (null = a conta não tem boneco) */
export type SyncServidor = {
  /** quando a conta recebeu (relógio do servidor) */
  updatedAt: string;
  /** quando a pessoa salvou (relógio do aparelho que mandou) */
  savedAt: string;
} | null;

/**
 * - 'nada': já está certo (ou não há o que fazer);
 * - 'usaServidor': a conta tem um look mais novo, ou o aparelho não tem nenhum; o aparelho passa a usar o
 *   da conta (a foto do rosto fica velha e sai: só um Salvar no editor faz outra);
 * - 'confirma': o look da conta é igual ao daqui; só anota que está sincronizado (a foto fica);
 * - 'envia': o daqui é o que vale e a conta ainda não tem; grava na conta.
 */
export type Decisao = 'nada' | 'usaServidor' | 'confirma' | 'envia';

/**
 * As escolhas que ficam só no aparelho, por parte, com o valor que a conta guarda no lugar delas
 * (catalogo.ts MEMBROS_DO_CORPO; o valor é o seguro do campo).
 */
export const SO_NO_APARELHO = {
  corpo: { bracoD: 'sem', bracoE: 'sem', pernaD: 'sem', pernaE: 'sem' },
} as const satisfies Record<string, Record<string, string>>;

/**
 * Um horário ISO em milissegundos, ou 0 se não der pra ler. Aceita o que o Postgres devolve: microssegundos
 * (o JavaScript só garante 3 casas), espaço no lugar do `T` e fuso sem os minutos (`+00`).
 */
export function instante(iso: string | null | undefined): number {
  if (!iso) return 0;
  const limpo = iso
    .trim()
    .replace(' ', 'T')
    .replace(/(\.\d{3})\d+/, '$1')
    .replace(/(T[\d:.]+[+-]\d{2})$/, '$1:00');
  const ms = Date.parse(limpo);
  return Number.isFinite(ms) ? ms : 0;
}

/** o mais recente dos dois horários (a `base` nunca anda pra trás) */
export function maisRecente(a: string | null, b: string): string {
  return a != null && instante(a) >= instante(b) ? a : b;
}

type Objeto = Record<string, unknown>;
const objeto = (x: unknown): x is Objeto => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * Uma cópia de `alvo` em que cada escolha só do aparelho que ele tem recebe o valor de `valor(parte,
 * campo)` (undefined = fica como está). Nunca acrescenta campo: um look de versão que não tem o campo
 * continua sem ele.
 */
function trocaSoDoAparelho<T>(alvo: T, valor: (parte: string, campo: string, neutro: string) => unknown): T {
  if (!objeto(alvo)) return alvo;
  const out: Objeto = { ...alvo };
  for (const [parte, campos] of Object.entries(SO_NO_APARELHO)) {
    const p = out[parte];
    if (!objeto(p)) continue;
    const nova: Objeto = { ...p };
    for (const [campo, neutro] of Object.entries(campos)) {
      if (!Object.prototype.hasOwnProperty.call(nova, campo)) continue;
      const v = valor(parte, campo, neutro);
      if (v !== undefined) nova[campo] = v;
    }
    out[parte] = nova;
  }
  return out as T;
}

/** O look como a conta o guarda: as escolhas só do aparelho viram o valor neutro. */
export function paraConta<T>(look: T): T {
  return trocaSoDoAparelho(look, (_p, _c, neutro) => neutro);
}

/**
 * O look da conta com as escolhas só do aparelho que estão em `doAparelho` (o look que este aparelho
 * tinha; null = nenhum, e aí fica o neutro que veio da conta).
 */
export function comAparelho<T>(daConta: T, doAparelho: unknown): T {
  if (!objeto(doAparelho)) return daConta;
  return trocaSoDoAparelho(daConta, (parte, campo) => {
    const p = doAparelho[parte];
    const v = objeto(p) ? p[campo] : undefined;
    return typeof v === 'string' ? v : undefined;
  });
}

/** JSON com as chaves em ordem: a conta pode devolver o mesmo look com as chaves em outra ordem */
function canonico(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(canonico).join(',')}]`;
  if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    const chaves = Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort();
    return `{${chaves.map((k) => `${JSON.stringify(k)}:${canonico(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(x) ?? 'null';
}

/** os dois looks são o mesmo boneco */
export function mesmoLook(a: unknown, b: unknown): boolean {
  return canonico(a) === canonico(b);
}

/** os dois looks são o mesmo boneco NA CONTA (as escolhas só do aparelho não contam) */
export function mesmoNaConta(a: unknown, b: unknown): boolean {
  return mesmoLook(paraConta(a), paraConta(b));
}

/**
 * O que fazer com o boneco deste aparelho (`local`, null = nenhum) diante do da conta (`servidor`, null =
 * a conta não tem). `igual` = os dois looks são o mesmo boneco na conta (mesmoNaConta).
 */
export function decide(local: SyncLocal | null, servidor: SyncServidor, igual: boolean): Decisao {
  if (!servidor) return local?.estado === 'pendente' ? 'envia' : 'nada';
  if (!local) return 'usaServidor';
  // o mesmo boneco nas duas pontas (inclusive um Salvar que chegou na conta, mas cuja resposta se perdeu)
  if (igual) {
    const jaSabe =
      local.estado === 'sincronizado' &&
      local.base != null &&
      instante(local.base) >= instante(servidor.updatedAt);
    return jaSabe ? 'nada' : 'confirma';
  }
  const contaMudou = local.base == null || instante(servidor.updatedAt) > instante(local.base);
  if (!contaMudou) return local.estado === 'pendente' ? 'envia' : 'nada';
  if (local.estado !== 'pendente') return 'usaServidor';
  // as duas pontas mudaram: vale o Salvar mais recente (as duas horas são do Salvar, no aparelho)
  return instante(local.em) > instante(servidor.savedAt) ? 'envia' : 'usaServidor';
}
