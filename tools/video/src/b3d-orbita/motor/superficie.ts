// A superfície da cabeça (dois meio-elipsoides): ponto, normal e "pôr um objeto nela". Saiu de rosto.ts
// em 25/11/2026 pra os acessórios da cabeça (acessoriosCabeca.ts) usarem sem import circular.
import * as THREE from 'three';
import { HA, HB, HB_BAIXO, HC } from './corpo';

/** meia-altura da cabeça no lado do pitch (em cima HB, embaixo HB_BAIXO) */
const hbDe = (y: number) => (y < 0 ? HB_BAIXO : HB);
/** ponto na superfície da cabeça a (yaw, pitch); yaw > 0 = lado esquerdo dele (+X) */
export const sup = (yaw: number, pitch: number, out = 0) =>
  new THREE.Vector3((HA + out) * Math.sin(yaw) * Math.cos(pitch), (hbDe(pitch) + out) * Math.sin(pitch), (HC + out) * Math.cos(yaw) * Math.cos(pitch));
export const normalSup = (p: THREE.Vector3) => {
  const hb = hbDe(p.y);
  return new THREE.Vector3(p.x / (HA * HA), p.y / (hb * hb), p.z / (HC * HC)).normalize();
};
const Zv = new THREE.Vector3(0, 0, 1);
export function poe<T extends THREE.Object3D>(o: T, yaw: number, pitch: number, out = 0): T {
  o.position.copy(sup(yaw, pitch, out));
  o.quaternion.setFromUnitVectors(Zv, normalSup(sup(yaw, pitch)));
  return o;
}
