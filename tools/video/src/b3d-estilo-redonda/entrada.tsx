// Ponto de entrada próprio da frente "cabeça redonda · polido" (não toca o Root.tsx do projeto).
//   npx remotion still src/b3d-estilo-redonda/entrada.tsx RedondaQuadro out/b3d-estilo-redonda/antes.png --props='{"folha":"antes"}' --gl=angle
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import '../fonts';
import { QuadroRedonda } from './Quadro';

const Raiz: React.FC = () => (
  <>
    <Composition id="RedondaQuadro" component={QuadroRedonda} width={1080} height={1920} fps={30} durationInFrames={1} defaultProps={{ folha: 'antes' as const }} />
  </>
);

registerRoot(Raiz);
