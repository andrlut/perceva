// Entrada de teste da grade da frente "Anime em 3D" (cópia de src/b3d-demo/grade-entrada.tsx).
//   npx remotion still src/b3d-estilo-anime/demo-entrada.tsx Grade out/b3d-demo/grade-estilo-anime.png --gl=angle --bundle-cache=false --log=error
// Com 2 ajustes (Roupa + Penteado de 11) a grade não tem altura pras linhas de Ações e Rosto; a
// GradeAcoes é a mesma variante só com a Roupa, pra conferir as ações e o rosto:
//   npx remotion still src/b3d-estilo-anime/demo-entrada.tsx GradeAcoes out/b3d-demo/grade-estilo-anime-acoes.png --gl=angle --bundle-cache=false --log=error
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import '../fonts';
import { GradeDe } from '../b3d-demo/Grade';
import { variante } from './demo';

const Grade = GradeDe(variante);
const GradeAcoes = GradeDe({ ...variante, ajustes: variante.ajustes?.slice(0, 1) });
registerRoot(() => (
  <>
    <Composition id="Grade" component={Grade} width={1080} height={1920} fps={30} durationInFrames={1} />
    <Composition id="GradeAcoes" component={GradeAcoes} width={1080} height={1920} fps={30} durationInFrames={1} />
  </>
));
