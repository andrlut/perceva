// Ponto de entrada PRÓPRIO da frente "rosto montável" (isolado do Root do repo):
//   npx remotion still src/b3d-rosto/entrada.tsx RostoFolha out/b3d-rosto/folha-pecas.png --gl=angle --props='{"folha":"pecas"}'
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import '../fonts';
import { RostoFolha } from './FolhasRosto';

const Raiz: React.FC = () => (
  <>
    <Composition id="RostoFolha" component={RostoFolha} width={1080} height={1920} fps={30} durationInFrames={1} defaultProps={{ folha: 'pecas' as const }} />
  </>
);

registerRoot(Raiz);
