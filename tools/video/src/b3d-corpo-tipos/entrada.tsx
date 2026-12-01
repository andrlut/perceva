// Ponto de entrada PRÓPRIO da frente corpo-tipos (não passa pelo src/Root.tsx).
//   npx remotion still src/b3d-corpo-tipos/entrada.tsx CorpoTipos out/b3d-corpo-tipos/folha-tipos.png --gl=angle --props='{"folha":"tipos"}'
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import '../fonts';
import { FolhaCorpoTipos } from './folhas';
import { Boneco3DFolha } from './Folha';

const Raiz: React.FC = () => (
  <>
    <Composition id="CorpoTipos" component={FolhaCorpoTipos} width={1080} height={1920} fps={30} durationInFrames={1} defaultProps={{ folha: 'tipos' as const }} />
    {/* regressão: as folhas de sempre (corpos, elenco, proporcoes...) rodando no motor desta cópia */}
    <Composition id="CopiaFolha" component={Boneco3DFolha} width={1080} height={1920} fps={30} durationInFrames={1} defaultProps={{ folha: 'elenco' as const }} />
  </>
);

registerRoot(Raiz);
