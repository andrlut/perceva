// Folhas de antes e depois de 25/11 (não vão pro app): a mesma célula montada com a órbita de 24/11
// congelada (src/b3d-orbita-v5) e com a de hoje. "Ajustes": gola rente, satélites sem o rastro, tronco
// em uma peça. Cada linha = um caso; colunas = antes | depois.
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot } from 'remotion';
import * as THREE from 'three';
import '../fonts';
import { enquadra, sombra } from '../b3d-demo/enquadra';
import type { BonecoDemo, Variante } from '../b3d-demo/contrato';
import { variante as antes } from '../b3d-orbita-v5/demo';
import { variante as depois } from './demo';

type Lado = { p: string; a?: Record<string, string>; acao?: string; t?: number };
type Linha = { r: string; antes: Lado; depois: Lado; foco?: string; h?: number; yaw?: number; dy?: number; modo?: 'corpo' | 'rosto'; zoom?: number };
const base = { corpo: 'pecas', membros: 'soltos', cabeca: '_', tamanho: '3.45', enfeite: 'nada', contexto: 'esporte', torso: 'inteiro' };
const igual = (p: string, a?: Record<string, string>, extra: Partial<Linha> = {}): Partial<Linha> & { antes: Lado; depois: Lado } => ({ antes: { p, a }, depois: { p, a }, ...extra });

const AJUSTES: Linha[] = [
  { r: 'Gola · camiseta', ...igual('theo', { contexto: 'rua' }), foco: 'topo-corpo', h: 0.72, dy: -0.1, yaw: 0.35 },
  { r: 'Gola · regata', ...igual('bia'), foco: 'topo-corpo', h: 0.72, dy: -0.1, yaw: 0.0 },
  { r: 'Gola · moletom', ...igual('caio', { contexto: 'rua' }), foco: 'topo-corpo', h: 0.72, dy: -0.1, yaw: -0.3 },
  { r: 'Satélites', antes: { p: 'bia', a: { enfeite: 'orbita', satelites: '4' } }, depois: { p: 'bia', a: { enfeite: 'orbita', satelites: '4' } }, yaw: 0.3, t: 0 } as Linha,
  { r: 'Tronco', ...igual('theo'), yaw: 0.45 },
  { r: 'Tronco · costas', ...igual('marina', { contexto: 'rua' }), yaw: 2.7 },
];

function monta(v: Variante, l: Lado): BonecoDemo {
  return v.monta(l.p, { ...base, ...(l.a ?? {}) });
}

const COLS = 2;
const CW = 520,
  CH = 440;
const altura = (n: number) => 12 + n * (CH + 10) + 2;

const Folha =
  (LISTA: Linha[]): React.FC =>
  () => {
    const ref = useRef<HTMLCanvasElement>(null);
    useLayoutEffect(() => {
      const h = delayRender('antes-depois');
      const g = ref.current!.getContext('2d')!;
      g.fillStyle = '#17143a';
      g.fillRect(0, 0, 1080, altura(LISTA.length));
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.setPixelRatio(1);
      r.setClearColor(0, 0);
      const cam = new THREE.PerspectiveCamera();
      LISTA.forEach((c, i) => {
        [antes, depois].forEach((v, k) => {
          const x = 16 + k * (CW + 8),
            y = 12 + i * (CH + 10);
          g.fillStyle = '#efeaff';
          g.fillRect(x, y, CW, CH);
          const lado = k === 0 ? c.antes : c.depois;
          try {
            const b = monta(v, lado);
            b.cena.add(sombra());
            const acao = lado.acao ?? 'parado';
            b.anima(acao, 0);
            b.anima(acao, lado.t ?? 0.6);
            if (c.foco) {
              b.root.updateMatrixWorld(true);
              const o = b.root.getObjectByName(c.foco)!;
              const alvo = o.getWorldPosition(new THREE.Vector3());
              alvo.y += (c.foco === 'topo-corpo' ? 0.06 : 0) + (c.dy ?? 0);
              const fov = 24;
              const dist = (c.h ?? 0.6) / 2 / Math.tan(((fov / 2) * Math.PI) / 180);
              const yaw = c.yaw ?? 0;
              cam.fov = fov;
              cam.aspect = CW / CH;
              cam.near = 0.02;
              cam.far = 40;
              cam.position.set(alvo.x + Math.sin(yaw) * dist, alvo.y + 0.1 * dist, alvo.z + Math.cos(yaw) * dist);
              cam.lookAt(alvo);
              cam.updateProjectionMatrix();
              cam.updateMatrixWorld();
            } else enquadra(cam, b, { modo: c.modo ?? 'corpo', yaw: c.yaw ?? 0.35, pitch: 0.1, zoom: c.zoom ?? 1 }, CW / CH);
            b.prepara(CH * 2);
            r.setSize(CW * 2, CH * 2, false);
            r.render(b.cena, cam);
            g.drawImage(r.domElement, x, y, CW, CH);
            b.dispose();
          } catch (e) {
            g.fillStyle = '#b4233e';
            g.font = '700 14px sans-serif';
            g.fillText(String((e as Error).message).slice(0, 50), x + 6, y + 24);
            console.error(e);
          }
          g.fillStyle = '#2b2350';
          g.font = '800 18px Manrope, sans-serif';
          g.fillText(`${c.r} · ${k === 0 ? 'antes' : 'depois'}`, x + 10, y + CH - 12);
        });
      });
      r.dispose();
      continueRender(h);
    }, []);
    return (
      <AbsoluteFill>
        <canvas ref={ref} width={1080} height={altura(LISTA.length)} />
      </AbsoluteFill>
    );
  };

const Ajustes = Folha(AJUSTES);
void COLS;
registerRoot(() => (
  <>
    <Composition id="Ajustes" component={Ajustes} width={1080} height={altura(AJUSTES.length)} fps={30} durationInFrames={1} />
  </>
));
