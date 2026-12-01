// Ponto de entrada próprio da frente "Construção do corpo sem bolinhas" (isolado do Root.tsx).
//   npx remotion still src/b3d-corpo-construcao/entrada.tsx ConstrucaoFolha out/b3d-corpo-construcao/folha-familias.png --gl=angle --bundle-cache=false --log=error --props='{"folha":"familias"}'
//   folhas: familias | dobras | silhuetas | juncoes | repertorio (e as antigas do motor: corpos, detalhes, elenco…)
//   clipe (4 s): npx remotion render src/b3d-corpo-construcao/entrada.tsx ConstrucaoClip out/b3d-corpo-construcao/clip-dobras.mp4 --gl=angle --bundle-cache=false --log=error
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import '../fonts';
import { Boneco3DFolha, ConstrucaoClip } from './Folha';

const Raiz: React.FC = () => (
  <>
    <Composition id="ConstrucaoFolha" component={Boneco3DFolha} width={1080} height={1920} fps={30} durationInFrames={1} defaultProps={{ folha: 'familias' as const }} />
    <Composition id="ConstrucaoClip" component={ConstrucaoClip} width={1080} height={1920} fps={30} durationInFrames={120} />
  </>
);

registerRoot(Raiz);
