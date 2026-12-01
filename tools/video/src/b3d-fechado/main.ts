// Entrada da página "O boneco fechado": uma frente só (as escolhas fechadas travadas) e, logo abaixo,
// a vitrine de peças (27/11).
import { iniciaVisor } from '../b3d-demo/visor';
import { variante } from './demo';
import { iniciaVitrine } from './vitrine';

iniciaVisor([variante]);
iniciaVitrine();
