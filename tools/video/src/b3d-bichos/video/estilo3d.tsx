// Estilo "Brinquedo 3D" do boneco v5 (contrato em src/boneco/estilo.ts): o boneco 3D de vinil dentro
// do molde, no lugar do desenho 2D. Liga com `"boneco": "brinquedo3d"` no spec.json do vídeo.
//
// Como encaixa (sem mexer em cena nenhuma):
//  - propDe: a Proporcao 2D é MEDIDA no boneco 3D da pessoa (medidas.ts) — o fk do 2D, as poses com IK,
//    pontoNaTela, maoNaTela e o mapa da cena `dentro` passam a calcular mão, boca e pés onde o 3D os tem;
//  - Desenho: recebe as Juntas 2D (já com a vista) e desenha o 3D no SVG — um <foreignObject> do tamanho
//    da região do boneco (unidades dele) com um <canvas>; no commit do React (useLayoutEffect) o canvas
//    ganha a resolução do quadro (getScreenCTM × devicePixelRatio) e o render3d desenha nele. Espelho,
//    escala, busto (clipPath) e o filtro do figurante vêm de graça: o canvas mora dentro do SVG do 2D.
//  - `brinquedo3d-debug`: o mesmo, com o esqueleto do fk 2D por cima (conferir o encaixe).
import React, { useContext, useLayoutEffect, useRef } from 'react';
import type { DesenhoProps, Estilo } from '../../boneco/estilo';
import type { Juntas, P, Proporcao } from '../../boneco/esqueleto';
import { CenaV5Context } from '../../boneco/naCaixa';
import { desenha3D, medidasDaPessoa, propBase } from './render3d';

/** superamostragem do canvas (o MSAA do WebGL faz o resto) */
const SS = 1.25;
/** a região anda numa grade de 8 unidades: o canvas troca de tamanho menos vezes */
const GRADE = 8;

/** A região (unidades do boneco) que o canvas cobre: as juntas do quadro + uma margem de cabeça (cabelo, peça na mão). */
function regiaoDe(j: Juntas, prop: Proporcao): [number, number, number, number] {
  const pts: P[] = [j.cabeca, j.queixo, j.peito, j.pelvis, ...j.ombro, ...j.cotovelo, ...j.punho, ...j.dedos, ...j.quadril, ...j.joelho, ...j.tornozelo, ...j.calcanhar, ...j.ponta];
  const R = 0.85 * Math.max(prop.cabeca, prop.cabecaLarg);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  const g = (v: number, f: (n: number) => number) => f(v / GRADE) * GRADE;
  return [g(x0 - R, Math.floor), g(y0 - R, Math.floor), g(x1 + R, Math.ceil), g(Math.max(y1, 0) + R * 0.3, Math.ceil)];
}

/** O esqueleto do fk 2D (conferência): onde o molde acha que cada junta está. */
const Esqueleto: React.FC<{ j: Juntas }> = ({ j }) => {
  const L = (a: P, b: P, c: string) => <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={c} strokeWidth={2.2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />;
  const pt = (a: P, c: string) => <circle cx={a[0]} cy={a[1]} r={2.2} fill={c} />;
  const lado = (i: 0 | 1, c: string) => (
    <g key={i}>
      {L(j.ombro[i], j.cotovelo[i], c)}
      {L(j.cotovelo[i], j.punho[i], c)}
      {L(j.punho[i], j.dedos[i], c)}
      {L(j.quadril[i], j.joelho[i], c)}
      {L(j.joelho[i], j.tornozelo[i], c)}
      {L(j.calcanhar[i], j.ponta[i], c)}
      {[j.ombro[i], j.cotovelo[i], j.punho[i], j.quadril[i], j.joelho[i], j.tornozelo[i]].map((p, k) => (
        <React.Fragment key={k}>{pt(p, c)}</React.Fragment>
      ))}
    </g>
  );
  return (
    <g opacity={0.9}>
      {lado(0, '#00E5FF')}
      {lado(1, '#FF2BD6')}
      {L(j.pelvis, j.peito, '#FFE600')}
      {L(j.peito, j.queixo, '#FFE600')}
      {L(j.ombro[0], j.ombro[1], '#FFE600')}
      {L(j.quadril[0], j.quadril[1], '#FFE600')}
      {pt(j.cabeca, '#FFE600')}
      {pt(j.boca, '#FF2B2B')}
      {pt(j.olhos, '#FF2B2B')}
    </g>
  );
};

const Desenho3D: React.FC<DesenhoProps & { debug?: boolean }> = (props) => {
  const { j, pessoa, debug } = props;
  const { prop } = medidasDaPessoa(pessoa);
  // o lugar e a hora da cena (a luz do lugar): o Molde provê; fora dele (folhas), neutro
  const cenaV5 = useContext(CenaV5Context);
  const [x0, y0, x1, y1] = regiaoDe(j, prop);
  const fo = useRef<SVGForeignObjectElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const el = fo.current;
    const c = cv.current;
    if (!el || !c) return;
    const m = el.getScreenCTM();
    const k = (m ? Math.hypot(m.a, m.b) : 2) * (window.devicePixelRatio || 1) * SS;
    const w = Math.max(16, Math.min(4096, Math.round((x1 - x0) * k)));
    const h = Math.max(16, Math.min(4096, Math.round((y1 - y0) * k)));
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    desenha3D(c, { j, pessoa, roupa: props.roupa, humor: props.humor, t: props.t, segura: props.segura, seguraDuas: props.seguraDuas, vidro: props.vidro, luz: props.luz, lugar: cenaV5.lugar, hora: cenaV5.hora }, [x0, y0, x1, y1]);
  });
  return (
    <g>
      <foreignObject ref={fo} x={x0} y={y0} width={x1 - x0} height={y1 - y0}>
        <canvas ref={cv} style={{ width: `${x1 - x0}px`, height: `${y1 - y0}px`, display: 'block' }} />
      </foreignObject>
      {debug ? <Esqueleto j={j} /> : null}
    </g>
  );
};

const DESCRICAO = 'Boneco 3D de vinil (toon, contorno, cabeça grande) renderizado em WebGL dentro do SVG do molde; a proporção é medida no 3D.';

/**
 * O brinquedo tem as tranças caindo dos DOIS lados do rosto (o 2D, de 3/4, joga o cabelo pra trás):
 * a lente do plano fechado encostava nelas e a bolinha do balão do `pensa` caía em cima do cabelo.
 * A lente vai pra direita e fica 10% menor (o topo fica onde estava: acima dele mora o rótulo da
 * cena); o balão fica 7% menor e a cauda dele sobe e vai pra direita (a nuvem continua na tela).
 */
const TELA: Estilo['tela'] = { lenteFechado: { c: [848, 630], d: 400 }, caudaPensa: [624, 598], balaoPensa: 500 };

export const brinquedo3d: Estilo = {
  id: 'brinquedo3d',
  nome: 'Brinquedo 3D',
  descricao: DESCRICAO,
  tela: TELA,
  // preguiçoso: medir o boneco cria geometria three.js (só no navegador, só quando alguém pede)
  get prop() {
    return propBase();
  },
  propDe: (p) => medidasDaPessoa(p).prop,
  Desenho: Desenho3D,
};

export const brinquedo3dDebug: Estilo = {
  id: 'brinquedo3d-debug',
  nome: 'Brinquedo 3D (conferência)',
  descricao: `${DESCRICAO} Com o esqueleto do fk 2D por cima.`,
  tela: TELA,
  get prop() {
    return propBase();
  },
  propDe: (p) => medidasDaPessoa(p).prop,
  Desenho: (p) => <Desenho3D {...p} debug />,
};
