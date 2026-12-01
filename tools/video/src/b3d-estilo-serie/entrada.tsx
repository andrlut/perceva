// Ponto de entrada próprio da frente "série em 3D" (isolado do Root do projeto).
//   npx remotion still src/b3d-estilo-serie/entrada.tsx SerieQuadro out/b3d-estilo-serie/x.png --gl=angle --bundle-cache=false
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import '../fonts';
import { QuadroSerie } from './Quadro';
import { Ref2D } from './Ref2D';

const FPS = 30;

const Raiz: React.FC = () => (
  <>
    <Composition id="SerieQuadro" component={QuadroSerie} width={1080} height={1920} fps={FPS} durationInFrames={1} defaultProps={{ folha: 'quadro' as const, titulo: 'Série em 3D', sub: 'O personagem dos vídeos, em 3D' }} />
    <Composition id="SerieRef2D" component={Ref2D} width={1080} height={1920} fps={FPS} durationInFrames={1} />
  </>
);

registerRoot(Raiz);
