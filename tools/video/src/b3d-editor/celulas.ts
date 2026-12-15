// A ordem das miniaturas na folha (Folhas.tsx desenha, a página corta). Módulo puro: sai do catálogo, então
// uma opção nova sem miniatura aparece na hora na conferência do build. As 52 da v1 (só grátis) vêm primeiro, na
// mesma ordem de antes; as da v2 (as Premium e os "sem nada" dos grupos novos) vêm depois.
import { BAIXOS, BARBAS, BRACOS, BRINCOS, CABELOS, CALCADOS, CHAPEUS, CIMAS, COLARES, COSTAS, MAOS, OCULOS, PERNAS, PESSOAS, PULSOS, QUADRIS } from './catalogo';

type Op = { id: string; premium?: true };
/** `premium`: só as Premium (true), só as grátis (false) ou todas (ausente) */
const do_ = (grupo: string, l: readonly Op[], premium?: boolean) => l.filter((o) => premium === undefined || !!o.premium === premium).map((o) => `${grupo}:${o.id}`);
export const CELULAS: string[] = [
  ...do_('cabelo', CABELOS),
  ...do_('barba', BARBAS),
  ...do_('oculos', OCULOS, false),
  ...do_('brinco', BRINCOS),
  ...do_('cima', CIMAS, false),
  ...do_('baixo', BAIXOS, false),
  ...do_('pes', CALCADOS, false),
  ...do_('de', PESSOAS),
  ...do_('braco', BRACOS),
  ...do_('perna', PERNAS),
  // ---- v2
  ...do_('oculos', OCULOS, true),
  ...do_('chapeu', CHAPEUS),
  ...do_('cima', CIMAS, true),
  ...do_('baixo', BAIXOS, true),
  ...do_('pes', CALCADOS, true),
  ...do_('colar', COLARES),
  ...do_('pulso', PULSOS),
  ...do_('costas', COSTAS),
  ...do_('quadril', QUADRIS),
  ...do_('mao', MAOS),
];
export const COLUNAS = 8;
export const LINHAS = Math.ceil(CELULAS.length / COLUNAS);
/** o tamanho da folha em `background-size` */
export const TAMANHO = `${COLUNAS * 100}% ${LINHAS * 100}%`;
/** onde a célula fica na folha, em `background-position` */
export function posicao(chave: string): string {
  const i = CELULAS.indexOf(chave);
  if (i < 0) throw new Error('sem miniatura: ' + chave);
  return `${((i % COLUNAS) / (COLUNAS - 1)) * 100}% ${(Math.floor(i / COLUNAS) / (LINHAS - 1)) * 100}%`;
}
