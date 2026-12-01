// Ponto de entrada próprio da frente "Conserto: cabelo, cachos e boné" (isolado do Root.tsx).
//   npx remotion still src/b3d-conserto-cabelo/entrada.tsx CabeloFolha out/b3d-conserto-cabelo/x.png --gl=angle --props='{"folha":"antes"}'
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import '../fonts';
import { CabeloFolha } from './Quadro';

const Raiz: React.FC = () => (
  <>
    <Composition id="CabeloFolha" component={CabeloFolha} width={1080} height={1920} fps={30} durationInFrames={1} defaultProps={{ folha: 'antes' as const }} />
  </>
);

registerRoot(Raiz);
