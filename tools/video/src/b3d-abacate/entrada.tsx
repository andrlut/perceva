// Ponto de entrada próprio da frente "abacate" (personagem de comida). Só as folhas desta pasta.
//   npx remotion still src/b3d-abacate/entrada.tsx AbacateFolha out/b3d-abacate/folha-abacate.png --gl=angle --props='{"folha":"abacate"}'
//   folhas: abacate | acoes | avatar | segundo (e as do motor: corpos | detalhes | elenco | ...)
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import '../fonts';
import { Boneco3DFolha } from './Folha';

const Raiz: React.FC = () => (
  <>
    <Composition id="AbacateFolha" component={Boneco3DFolha} width={1080} height={1920} fps={30} durationInFrames={1} defaultProps={{ folha: 'abacate' as const }} />
  </>
);

registerRoot(Raiz);
