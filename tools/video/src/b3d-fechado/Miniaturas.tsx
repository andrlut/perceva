// As miniaturas da vitrine de peças (27/11): uma folha só, na ordem de ITENS (itens.ts), cada célula com
// a peça SOZINHA (camada 1) no fundo lavanda do palco. A página corta a folha com background-position.
// Render (de tools/video):
//   npx remotion still src/b3d-fechado/Miniaturas.tsx Itens out/b3d-fechado/m/itens.png --gl=angle --bundle-cache=false --log=error --timeout=900000
// `ItensRotulo` = a mesma folha com o nome em cada célula (só pra conferir; não vai pra página).
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot } from 'remotion';
import * as THREE from 'three';
import '../fonts';
import { CAMADA, ITENS, MINI_COLS, enquadraItem, montaItem } from './itens';

export const COLS = MINI_COLS;
export const CEL = 336;
const LINHAS = Math.ceil(ITENS.length / COLS);

const Folha =
  (rotulo: boolean): React.FC =>
  () => {
    const W = COLS * CEL,
      H = LINHAS * CEL;
    const ref = useRef<HTMLCanvasElement>(null);
    useLayoutEffect(() => {
      const h = delayRender('itens', { timeoutInMilliseconds: 900000 });
      const g = ref.current!.getContext('2d')!;
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.setPixelRatio(1);
      r.setClearColor(0, 0);
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.localClippingEnabled = true;
      r.setSize(CEL * 2, CEL * 2, false);
      const cam = new THREE.PerspectiveCamera();
      cam.layers.set(CAMADA);
      ITENS.forEach((it, i) => {
        const x = (i % COLS) * CEL,
          y = Math.floor(i / COLS) * CEL;
        const fundo = g.createRadialGradient(x + CEL / 2, y + CEL * 0.42, 0, x + CEL / 2, y + CEL * 0.42, CEL * 0.78);
        fundo.addColorStop(0, '#F6F2FF');
        fundo.addColorStop(1, '#D9CFFF');
        g.fillStyle = fundo;
        g.fillRect(x, y, CEL, CEL);
        try {
          const m = montaItem(it);
          m.peca(true);
          enquadraItem(cam, m.caixa, { yaw: it.yaw ?? 0.5, pitch: it.pitch ?? 0.15, zoom: 1.15 }, 1);
          m.b.prepara(CEL * 2);
          r.render(m.b.cena, cam);
          g.drawImage(r.domElement, x, y, CEL, CEL);
          m.b.dispose();
        } catch (e) {
          g.fillStyle = '#b4233e';
          g.font = '700 16px sans-serif';
          g.fillText(String((e as Error).message).slice(0, 40), x + 8, y + 24);
          console.error(e);
        }
        if (rotulo) {
          g.font = '800 18px Manrope, sans-serif';
          const t = `${i + 1}. ${it.nome}`;
          const tw = g.measureText(t).width;
          g.fillStyle = 'rgba(255,255,255,0.8)';
          g.beginPath();
          g.roundRect(x + 8, y + CEL - 36, tw + 16, 28, 14);
          g.fill();
          g.fillStyle = '#2b2350';
          g.fillText(t, x + 16, y + CEL - 16);
        }
      });
      r.dispose();
      continueRender(h);
    }, []);
    return (
      <AbsoluteFill>
        <canvas ref={ref} width={W} height={H} />
      </AbsoluteFill>
    );
  };

const SEM_ROTULO = Folha(false);
const COM_ROTULO = Folha(true);
registerRoot(() => (
  <>
    <Composition id="Itens" component={SEM_ROTULO} width={COLS * CEL} height={LINHAS * CEL} fps={30} durationInFrames={1} />
    <Composition id="ItensRotulo" component={COM_ROTULO} width={COLS * CEL} height={LINHAS * CEL} fps={30} durationInFrames={1} />
  </>
));
