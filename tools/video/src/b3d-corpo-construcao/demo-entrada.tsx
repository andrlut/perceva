// Entrada de teste da grade da frente "Construção do corpo" (cópia de src/b3d-demo/grade-entrada.tsx).
//   npx remotion still src/b3d-corpo-construcao/demo-entrada.tsx Grade out/b3d-demo/grade-corpo-construcao.png --gl=angle --bundle-cache=false --log=error
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import '../fonts';
import { GradeDe } from '../b3d-demo/Grade';
import { variante } from './demo';

const Grade = GradeDe(variante);
registerRoot(() => <Composition id="Grade" component={Grade} width={1080} height={1920} fps={30} durationInFrames={1} />);
