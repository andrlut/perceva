// Câmera e sombra compartilhadas pelo visor (navegador) e pela grade de teste (Remotion).
import * as THREE from 'three';
import type { BonecoDemo } from './contrato';

/** yaw/pitch em radianos; zoom 1 = enquadre justo */
export type Vista = { modo: 'corpo' | 'rosto'; yaw: number; pitch: number; zoom: number };

export function enquadra(cam: THREE.PerspectiveCamera, b: BonecoDemo, v: Vista, aspect: number) {
  const fov = 24;
  const t = Math.tan(((fov / 2) * Math.PI) / 180);
  let alvoY: number, altura: number, largura: number;
  if (v.modo === 'corpo') {
    // folga em cima pro pulo e pros braços pro alto
    const T = b.topoQuadro ?? b.topo;
    altura = T + 0.55;
    alvoY = T / 2 + 0.12;
    largura = Math.max(1.5, T * 0.75);
  } else {
    const r = Math.max(0.18, b.topo - b.cabecaY);
    altura = r * 3.3;
    alvoY = b.cabecaY - r * 0.25;
    largura = r * 3.4;
  }
  const dist = Math.max(altura / 2 / t, largura / 2 / (t * aspect)) / v.zoom;
  const cp = Math.cos(v.pitch);
  cam.fov = fov;
  cam.aspect = aspect;
  cam.near = 0.05;
  cam.far = 80;
  cam.position.set(Math.sin(v.yaw) * cp * dist, alvoY + Math.sin(v.pitch) * dist, Math.cos(v.yaw) * cp * dist);
  cam.lookAt(0, alvoY, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

let TEX: THREE.CanvasTexture | null = null;
/** sombra de contato redonda no chão (y = 0) */
export function sombra(raio = 0.55): THREE.Mesh {
  if (!TEX) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(40,30,90,0.45)');
    r.addColorStop(0.6, 'rgba(40,30,90,0.18)');
    r.addColorStop(1, 'rgba(40,30,90,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    TEX = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(raio * 2, raio * 2), new THREE.MeshBasicMaterial({ map: TEX, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.002;
  m.renderOrder = -1;
  m.name = 'sombra-demo';
  return m;
}
