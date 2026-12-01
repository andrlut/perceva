// Grades EXTRAS de conferência da variante corpo-tipos (a grade oficial é demo-entrada.tsx e não cabe
// tudo: recurso, ações e rosto ficam de fora). Uma composição por recorte:
//   npx remotion still src/b3d-corpo-tipos/demo-checa.tsx <Recursos|Cadeira|Cadeira2|Bengala|Protese> out/b3d-demo/checa-<x>.png --gl=angle --bundle-cache=false --log=error
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import '../fonts';
import { ACOES, type Variante } from '../b3d-demo/contrato';
import { GradeDe } from '../b3d-demo/Grade';
import { variante } from './demo';

const aj = (id: string) => variante.ajustes!.find((a) => a.id === id)!;
const acoes = (...ids: string[]) => ids.map((id) => ACOES.find((a) => a.id === id)!);
const fixo = (rec: string): Variante['monta'] => (p, a) => variante.monta(p, { ...a, recurso: rec });

const RECORTES: Record<string, Variante> = {
  Recursos: { ...variante, titulo: 'Recursos', personagens: variante.personagens.slice(0, 6), ajustes: [aj('recurso'), aj('regua')] },
  Cadeira: { ...variante, titulo: 'Cadeira (todos)', ajustes: [aj('formato')], acoes: acoes('parado', 'andar', 'correr', 'pular', 'rosca', 'beber'), monta: fixo('cadeira') },
  Cadeira2: { ...variante, titulo: 'Cadeira (idade, ações)', personagens: variante.personagens.slice(0, 6), ajustes: [aj('idade')], acoes: acoes('acenar', 'comemorar', 'dancar', 'pular', 'andar', 'correr'), monta: fixo('cadeira') },
  Bengala: { ...variante, titulo: 'Bengala', personagens: variante.personagens.slice(0, 6), ajustes: [aj('idade')], acoes: acoes('parado', 'andar', 'correr', 'rosca', 'beber', 'acenar'), monta: fixo('bengala') },
  Protese: { ...variante, titulo: 'Prótese e gestante', personagens: variante.personagens.slice(0, 6), ajustes: [aj('formato')], acoes: acoes('andar', 'correr', 'pular', 'rosca', 'beber', 'dancar'), monta: fixo('protese') },
};

registerRoot(() => (
  <>
    {Object.entries(RECORTES).map(([id, v]) => (
      <Composition key={id} id={id} component={GradeDe(v)} width={1080} height={1920} fps={30} durationInFrames={1} />
    ))}
  </>
));
