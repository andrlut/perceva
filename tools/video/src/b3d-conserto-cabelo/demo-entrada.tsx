// Entrada de teste da grade com a variante "Cabelo e chapéu" (copiada de src/b3d-demo/grade-entrada.tsx).
//   npx remotion still src/b3d-conserto-cabelo/demo-entrada.tsx Grade out/b3d-demo/grade-conserto-cabelo.png --gl=angle --bundle-cache=false --log=error
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import '../fonts';
import { GradeDe } from '../b3d-demo/Grade';
import { variante } from './demo';

const Grade = GradeDe(variante);
registerRoot(() => <Composition id="Grade" component={Grade} width={1080} height={1920} fps={30} durationInFrames={1} />);
