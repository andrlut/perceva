// Contrato da demo interativa do boneco 3D (18/11/2026). Cada frente (src/b3d-<frente>/) exporta uma
// `Variante` em src/b3d-<frente>/demo.ts; o visor (visor.ts) só conhece este contrato. three puro, sem React.
import type * as THREE from 'three';

export type Escolha = { id: string; nome: string };

/** um grupo de chips no painel: "Penteado", "Olhos", "Construção"… */
export type Ajuste = { id: string; nome: string; opcoes: Escolha[]; padrao: string };

export type Personagem = { id: string; nome: string; detalhe?: string };

/** o boneco montado, pronto pro visor */
export type BonecoDemo = {
  /** a cena da PRÓPRIA variante (luzes dela) com o boneco dentro; o visor só põe a sombra e a câmera */
  cena: THREE.Scene;
  root: THREE.Object3D;
  /** topo da cabeça em pé (unidades do mundo; o chão é y = 0) */
  topo: number;
  /** centro da cabeça em pé */
  cabecaY: number;
  /** opcional: topo FIXO pro enquadre de corpo inteiro, pra gente de alturas diferentes sair na mesma câmera */
  topoQuadro?: number;
  /** aplica a ação no tempo t (s); a ação controla o que vai na mão */
  anima(acao: string, t: number): void;
  /** troca a expressão (opcional) */
  expressao?(id: string): void;
  /** antes de cada render: o contorno toon da cópia precisa saber a altura do quadro em px */
  prepara(alturaPx: number): void;
  dispose(): void;
};

export type Variante = {
  id: string;
  /** Estilo | Rosto | Corpo | Personagens | Consertos */
  grupo: string;
  titulo: string;
  /** uma frase: o que esta frente mostra */
  resumo: string;
  personagens: Personagem[];
  ajustes?: Ajuste[];
  /** padrão: ACOES (respirar, andar, correr, pular, rosca, beber, acenar, comemorar, dançar) */
  acoes?: Escolha[];
  /** padrão: EXPRESSOES; [] = sem seletor */
  expressoes?: Escolha[];
  monta(personagem: string, ajustes: Record<string, string>): BonecoDemo;
};

export const ACOES: Escolha[] = [
  { id: 'parado', nome: 'Parado' },
  { id: 'andar', nome: 'Andar' },
  { id: 'correr', nome: 'Correr' },
  { id: 'pular', nome: 'Pular' },
  { id: 'rosca', nome: 'Rosca' },
  { id: 'beber', nome: 'Gole' },
  { id: 'acenar', nome: 'Acenar' },
  { id: 'comemorar', nome: 'Comemorar' },
  { id: 'dancar', nome: 'Dançar' },
];

export const EXPRESSOES: Escolha[] = [
  { id: 'ok', nome: 'Ok' },
  { id: 'feliz', nome: 'Feliz' },
  { id: 'surpreso', nome: 'Surpresa' },
  { id: 'focado', nome: 'Focado' },
  { id: 'cansado', nome: 'Cansado' },
  { id: 'serio', nome: 'Sério' },
];
