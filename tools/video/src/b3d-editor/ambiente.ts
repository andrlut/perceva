// Onde a página está rodando (14/12). No app, app.ts põe aqui o que o app entregou (já conferido) ANTES de carregar
// o editor; no protótipo do claude.ai fica null e o editor segue com o banco da página.
import type { BonecoAbre } from './protocolo';

let abre: BonecoAbre | null = null;
export const poeAbre = (a: BonecoAbre) => void (abre = a);
/** o que o app entregou, ou null fora do app */
export const doApp = () => abre;
