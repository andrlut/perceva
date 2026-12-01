// Janela do decalque do rosto (o canvas é equirretangular em yaw × pitch na cabeça): compartilhado
// pelo rosto de vinil (rosto.ts) e pelo rosto anime (rostoAnime.ts).
export const PHI = (80 * Math.PI) / 180; // ±80° em volta
export const T0 = (30 * Math.PI) / 180,
  T1 = (150 * Math.PI) / 180;
export const TW = 1024,
  TH = Math.round((TW * (T1 - T0)) / (2 * PHI));
export const PX = TW / (2 * PHI);
/** yaw (rad, > 0 = lado esquerdo dele) → x no canvas */
export const cx = (yaw: number) => (yaw + PHI) * PX;
/** pitch (rad, > 0 = pra cima) → y no canvas */
export const cy = (pitch: number) => (Math.PI / 2 - pitch - T0) * PX;
