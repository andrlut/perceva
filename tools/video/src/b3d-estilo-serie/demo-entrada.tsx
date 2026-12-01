// Entrada de teste da grade com a variante "Série em 3D".
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import '../fonts';
import { GradeDe } from '../b3d-demo/Grade';
import { variante } from './demo';

const Grade = GradeDe(variante);
registerRoot(() => <Composition id="Grade" component={Grade} width={1080} height={1920} fps={30} durationInFrames={1} />);
