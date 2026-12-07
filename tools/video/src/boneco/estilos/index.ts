// Os estilos de boneco v5 (um arquivo por estilo). A folha de comparação e o clip leem daqui.
import type { Estilo } from '../estilo';
import { esqueletoDebug } from './esqueleto-debug';
import { serie } from './serie';
import { traco } from './traco';
import { volume } from './volume';
// 2026-11-17: o boneco 3D de brinquedo no molde (src/boneco3d/video/, a ponte 2D → 3D)
import { brinquedo3d, brinquedo3dDebug } from '../../boneco3d/video/estilo3d';

export const ESTILOS: Record<string, Estilo> = {
  [esqueletoDebug.id]: esqueletoDebug,
  [traco.id]: traco,
  [serie.id]: serie,
  [volume.id]: volume,
  [brinquedo3d.id]: brinquedo3d,
  [brinquedo3dDebug.id]: brinquedo3dDebug,
};
