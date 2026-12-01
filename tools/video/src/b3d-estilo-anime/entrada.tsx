// Ponto de entrada próprio da frente "estilo anime em 3D" (isolado do Root.tsx do projeto).
//   npx remotion still src/b3d-estilo-anime/entrada.tsx AnimeQuadro out/b3d-estilo-anime/depois.png --gl=angle --props='{"anime":true}'
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import '../fonts';
import { AnimeCabelo, AnimeQuadro, AnimeRosto, AnimeTeste } from './Anime';

const Raiz: React.FC = () => (
  <>
    <Composition id="AnimeQuadro" component={AnimeQuadro} width={1080} height={1920} fps={30} durationInFrames={1} defaultProps={{ anime: false }} />
    <Composition id="AnimeRosto" component={AnimeRosto} width={1080} height={1920} fps={30} durationInFrames={1} />
    <Composition id="AnimeTeste" component={AnimeTeste} width={1080} height={1080} fps={30} durationInFrames={1} defaultProps={{ ids: ['curto', 'curto', 'chanel', 'chanel'] }} />
    <Composition id="AnimeCabelo" component={AnimeCabelo} width={1080} height={1920} fps={30} durationInFrames={1} />
  </>
);
registerRoot(Raiz);
