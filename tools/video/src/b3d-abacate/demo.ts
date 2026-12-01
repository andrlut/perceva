// Demo da frente "abacate": personagens de comida no motor 3D (a cópia em ./motor). O corpo É o
// alimento: mesmo rig, poses, objetos e expressões. Adaptador = montaPadrao + duas mudanças:
//  - "Gole" vira o gole de CANUDO (beberCanudo, suco na mão esquerda — a de cá na vista padrão do
//    visor): com garrafa/copo a mão sobe acima da boca e tampa o olho (ver o LEIAME da frente);
//  - topo/cabecaY são reescritos pro enquadre "rosto" do visor centrar no ROSTO (que fica no corpo,
//    não numa cabeça) sem cortar o alimento no enquadre "corpo". O visor chama anima() antes de
//    enquadra() a cada quadro, então os dois números acompanham a ação: no pulo (e no pulinho do
//    comemorar) o quadro abre o bastante pro alimento inteiro caber no alto do salto.
import * as M from './motor';
import { CONTORNO } from './motor/kit';
import type { Variante } from '../b3d-demo/contrato';
import { montaPadrao, type MotorPadrao } from '../b3d-demo/padrao';

const COR = { saude: '#FF6B7A', corpo: '#FF8A3D', vinculos: '#4DD0FF', violeta: '#7B5CFF', branco: '#F4F5FF', marrom: '#6b4426' };

const BASE: M.Look = {
  corpo: M.CORPOS.medio,
  pele: '#5a8a2c',
  olhos: '#3b2416',
  cabelo: 'curto',
  corCabelo: '#3b2416',
  expr: 'ok',
  cima: 'camiseta',
  corCima: COR.violeta,
  baixo: 'jeans',
  corBaixo: '#3E5BA8',
  pes: 'tenis',
  corPes: COR.branco,
  cabeca: 'nada',
  oculos: 'nada',
  brinco: 'nada',
  colar: 'nada',
  costas: 'nada',
  pulso: 'nada',
};

/**
 * Por personagem: o look e o enquadre do rosto. `r` = meia-altura do quadro "rosto" em unidades do
 * contrato (o visor mostra 3,3·r de altura, centrado em cabecaY − 0,25·r); `dy` = onde fica o centro do
 * quadro em relação ao centro do rosto (negativo = abaixo: a câmera do visor olha de cima e o rosto,
 * na frente do corpo, desce no quadro). No brócolis o rosto fica baixo (no talo) e a coroa alta: o topo
 * que a coroa exige no quadro "corpo" manda, e o quadro "rosto" sai mais aberto (coroa, rosto e talo).
 */
const PERSONAGENS: Record<string, { look: M.Look; r: number; dy: number }> = {
  cortado: { look: { ...BASE, especie: 'abacate', corte: 'metade', pele: '#5a8a2c' }, r: 0.31, dy: -0.06 },
  inteiro: { look: { ...BASE, especie: 'abacate', corte: 'inteiro', pele: '#5a8a2c' }, r: 0.31, dy: -0.06 },
  brocolis: { look: { ...BASE, especie: 'brocolis', pele: '#6f9a3c', corPes: COR.vinculos }, r: 0.3, dy: 0 },
};

/**
 * o quadro "corpo" do visor (tela deitada, limitada pela altura) vai de −0,155 a topo + 0,395:
 * topo ≥ alto real − 0,27 deixa 0,125 de folga, e a perspectiva (coroa e cabo na frente, câmera de
 * cima) come uns 0,07 dela
 */
const FOLGA_CORPO = 0.27;
/** ação da demo → animação (o resto tem o mesmo nome) */
const ANIM_DA_ACAO: Record<string, string> = { parado: 'respirar', beber: 'canudo' };

const ACESSORIO: Record<string, Partial<M.Look>> = {
  nada: { cabeca: 'nada' },
  faixa: { cabeca: 'faixa', corChapeu: COR.saude },
  faixaAzul: { cabeca: 'faixa', corChapeu: COR.vinculos },
};

const CALCADO: Record<string, Partial<M.Look>> = {
  padrao: {},
  coral: { pes: 'tenis', corPes: COR.saude },
  laranja: { pes: 'tenis', corPes: COR.corpo },
  bota: { pes: 'bota', corPes: COR.marrom },
};

/** o motor da cópia + o gole de canudo como animação nomeada (montaPadrao só conhece M.ANIM) */
const MOTOR = { ...M, ANIM: { ...M.ANIM, canudo: M.beberCanudo('E') } } as unknown as MotorPadrao;

export const variante: Variante = {
  id: 'abacate',
  grupo: 'Personagens',
  titulo: 'Abacate e brócolis',
  resumo: 'Personagens de comida: o corpo é o alimento, com o mesmo rig, as mesmas poses e os mesmos objetos.',
  personagens: [
    { id: 'cortado', nome: 'Abacate cortado', detalhe: 'rosto na polpa' },
    { id: 'inteiro', nome: 'Abacate inteiro', detalhe: 'rosto na casca' },
    { id: 'brocolis', nome: 'Brócolis', detalhe: 'rosto no talo' },
  ],
  ajustes: [
    {
      id: 'acessorio',
      nome: 'Acessório',
      padrao: 'nada',
      opcoes: [
        { id: 'nada', nome: 'Nada' },
        { id: 'faixa', nome: 'Faixa' },
        { id: 'faixaAzul', nome: 'Faixa azul' },
      ],
    },
    {
      id: 'calcado',
      nome: 'Calçado',
      padrao: 'padrao',
      opcoes: [
        { id: 'padrao', nome: 'Tênis' },
        { id: 'coral', nome: 'Tênis coral' },
        { id: 'laranja', nome: 'Tênis laranja' },
        { id: 'bota', nome: 'Bota' },
      ],
    },
  ],
  monta(p, aj) {
    const P = PERSONAGENS[p] ?? PERSONAGENS.cortado;
    const look: M.Look = { ...P.look, ...(ACESSORIO[aj.acessorio ?? 'nada'] ?? {}), ...(CALCADO[aj.calcado ?? 'padrao'] ?? {}) };
    const b = montaPadrao(MOTOR, CONTORNO, look, { acaoExtra: { beber: { anim: 'canudo', maoD: 'nada', maoE: 'suco' } } });
    // montaPadrao lê cabecaY do rig.head, que na comida é o centro do ROSTO (não há cabeça)
    const alvo = b.cabecaY + P.dy,
      alto = b.topo;
    const ANIM = (MOTOR as unknown as { ANIM: Record<string, (t: number) => unknown> }).ANIM;
    // quanto o alto do alimento sobe na ação (pulo, squash): rootY + (sq − 1)·alto, amostrado no ciclo
    const saltos = new Map<string, number>();
    const salto = (acao: string) => {
      let s = saltos.get(acao);
      if (s === undefined) {
        const fn = ANIM[ANIM_DA_ACAO[acao] ?? acao] ?? ANIM.respirar;
        s = 0;
        for (let t = 0; t < 4.5; t += 1 / 30) {
          const q = fn(t) as { rootY?: number; sq?: number };
          s = Math.max(s, (q.rootY ?? 0) + ((q.sq ?? 1) - 1) * alto);
        }
        saltos.set(acao, s);
      }
      return s;
    };
    // topo T e cabecaY c com o quadro "rosto" centrado no alvo: c − 0,25·(T − c) = alvo
    const enquadre = (acao: string) => {
      const T = Math.max(alvo + 1.25 * P.r, alto + salto(acao) - FOLGA_CORPO);
      b.topo = T;
      b.cabecaY = (alvo + 0.25 * T) / 1.25;
    };
    enquadre('parado');
    const anima = b.anima;
    b.anima = (acao, t) => {
      enquadre(acao);
      anima(acao, t);
    };
    return b;
  },
};
