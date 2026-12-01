// Entrada de teste da grade com a régua "Hoje". Cada frente copia isto pra src/b3d-<frente>/demo-entrada.tsx.
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import '../fonts';
import { GradeDe } from './Grade';
import { variante } from './hoje';

const Grade = GradeDe(variante);
registerRoot(() => <Composition id="Grade" component={Grade} width={1080} height={1920} fps={30} durationInFrames={1} />);
