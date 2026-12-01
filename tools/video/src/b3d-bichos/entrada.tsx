// Ponto de entrada PRÓPRIO da frente "bichos" (vaca e gato) — não toca no Root.tsx.
//   npx remotion still src/b3d-bichos/entrada.tsx BichosFolha out/b3d-bichos/folha-bichos.png --props='{"folha":"bichos"}' --gl=angle --bundle-cache=false --log=error
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import '../fonts';
import { BichosFolha } from './Bichos';

const Raiz: React.FC = () => (
  <>
    <Composition id="BichosFolha" component={BichosFolha} width={1080} height={1920} fps={30} durationInFrames={1} defaultProps={{ folha: 'bichos' as const }} />
  </>
);

registerRoot(Raiz);
