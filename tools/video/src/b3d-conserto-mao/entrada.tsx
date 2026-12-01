// Ponto de entrada próprio da frente "conserto da mão" (isolado do Root do repo).
//   npx remotion still src/b3d-conserto-mao/entrada.tsx ConsertoMao out/b3d-conserto-mao/x.png --gl=angle --props='{"folha":"quadro"}'
import '../fonts';
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import { ConsertoMaoFolha } from './Folhas';

const Raiz: React.FC = () => (
  <>
    <Composition id="ConsertoMao" component={ConsertoMaoFolha} width={1080} height={1920} fps={30} durationInFrames={1} defaultProps={{ folha: 'quadro' }} />
  </>
);

registerRoot(Raiz);
