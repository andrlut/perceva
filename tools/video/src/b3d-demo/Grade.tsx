// Grade de TESTE de uma Variante da demo, renderizada pelo Remotion (mesmo caminho das folhas).
// Mostra: todos os personagens parados; cada ajuste no 1º personagem; 5 ações; o rosto em 3 expressões.
// Uso numa frente: src/b3d-<frente>/demo-entrada.tsx registra <Composition component={GradeDe(variante)} …/>
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, continueRender, delayRender } from 'remotion';
import * as THREE from 'three';
import { fontsReady } from '../fonts';
import type { Variante } from './contrato';
import { enquadra, sombra, type Vista } from './enquadra';

type Celula = { rotulo: string; personagem: string; ajustes: Record<string, string>; acao: string; t: number; modo: Vista['modo']; expr?: string };
type Linha = { titulo: string; celulas: Celula[] };

const W = 1080,
  H = 1920,
  M = 24,
  COLS = 6,
  GAP = 8;

function linhas(v: Variante): Linha[] {
  const pad = Object.fromEntries((v.ajustes ?? []).map((a) => [a.id, a.padrao]));
  const p0 = v.personagens[0]?.id ?? '';
  const L: Linha[] = [];
  L.push({ titulo: 'Personagens, parados', celulas: v.personagens.slice(0, 12).map((p) => ({ rotulo: p.nome, personagem: p.id, ajustes: pad, acao: 'parado', t: 0.6, modo: 'corpo' as const })) });
  for (const a of (v.ajustes ?? []).slice(0, 4))
    L.push({
      titulo: `${a.nome} (${a.opcoes.length})`,
      celulas: a.opcoes.slice(0, 12).map((o) => ({ rotulo: o.nome, personagem: p0, ajustes: { ...pad, [a.id]: o.id }, acao: 'parado', t: 0.6, modo: a.id.match(/olho|sobr|nariz|boca|oculos|cabeca|rosto|expr|pele|barba|extra/i) ? ('rosto' as const) : ('corpo' as const) })),
    });
  const acoes = (v.acoes ?? [{ id: 'rosca' }, { id: 'beber' }, { id: 'correr' }, { id: 'acenar' }, { id: 'comemorar' }]).slice(0, 6) as { id: string; nome?: string }[];
  const T: Record<string, number> = { rosca: 0.95, beber: 1.53, correr: 0.25, acenar: 0.5, comemorar: 0.6, pular: 0.35, andar: 0.26, dancar: 0.4, parado: 0.6 };
  L.push({ titulo: 'Ações', celulas: acoes.map((a) => ({ rotulo: a.nome ?? a.id, personagem: p0, ajustes: pad, acao: a.id, t: T[a.id] ?? 0.6, modo: 'corpo' as const })) });
  if ((v.expressoes ?? [1]).length)
    L.push({ titulo: 'Rosto', celulas: ['ok', 'feliz', 'surpreso'].map((e) => ({ rotulo: e, personagem: p0, ajustes: pad, acao: 'parado', t: 0.6, modo: 'rosto' as const, expr: e })) });
  return L;
}

export const GradeDe = (v: Variante): React.FC => {
  const Comp: React.FC = () => {
    const ref = useRef<HTMLCanvasElement>(null);
    useLayoutEffect(() => {
      const handle = delayRender('grade ' + v.id);
      let vivo = true;
      fontsReady.then(() => {
        if (!vivo) return;
        const ctx = ref.current!.getContext('2d')!;
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#1d1840');
        bg.addColorStop(1, '#0e0c26');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 40px Fraunces, serif';
        ctx.fillText(`${v.grupo} · ${v.titulo}`, M, 58);
        ctx.fillStyle = '#b9b0ff';
        ctx.font = '600 19px Manrope, sans-serif';
        ctx.fillText(v.resumo.slice(0, 110), M, 90);
        const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        r.setPixelRatio(1);
        r.setClearColor(0x000000, 0);
        r.outputColorSpace = THREE.SRGBColorSpace;
        const cam = new THREE.PerspectiveCamera();
        const cw = (W - 2 * M - (COLS - 1) * GAP) / COLS;
        let y = 112;
        for (const ln of linhas(v)) {
          const ch = ln.celulas.every((c) => c.modo === 'rosto') ? cw : cw * 1.6;
          const filas = Math.ceil(ln.celulas.length / COLS);
          if (y + 30 + filas * (ch + 34) > H - 10) {
            ctx.fillStyle = '#ff8fa3';
            ctx.font = '700 18px Manrope, sans-serif';
            ctx.fillText(`(não coube: ${ln.titulo})`, M, y + 22);
            y += 30;
            continue;
          }
          ctx.fillStyle = '#d9d2ff';
          ctx.font = '800 20px Manrope, sans-serif';
          ctx.fillText(ln.titulo, M, y + 22);
          y += 32;
          ln.celulas.forEach((c, i) => {
            const x = M + (i % COLS) * (cw + GAP),
              yy = y + Math.floor(i / COLS) * (ch + 34);
            ctx.fillStyle = '#efeaff';
            ctx.beginPath();
            ctx.roundRect(x, yy, cw, ch, 14);
            ctx.fill();
            try {
              const b = v.monta(c.personagem, c.ajustes);
              b.cena.add(sombra());
              if (c.expr) b.expressao?.(c.expr);
              b.anima(c.acao, c.t);
              const ss = 2;
              enquadra(cam, b, { modo: c.modo, yaw: 0.35, pitch: 0.1, zoom: 1 }, cw / ch);
              b.prepara(ch * ss);
              r.setSize(cw * ss, ch * ss, false);
              r.render(b.cena, cam);
              ctx.drawImage(r.domElement, x, yy, cw, ch);
              b.dispose();
            } catch (e) {
              ctx.fillStyle = '#b4233e';
              ctx.font = '700 14px Manrope, sans-serif';
              ctx.fillText('ERRO: ' + String((e as Error).message).slice(0, 40), x + 8, yy + 24);
              console.error(e);
            }
            ctx.fillStyle = '#ffffff';
            ctx.font = '700 15px Manrope, sans-serif';
            ctx.fillText(c.rotulo.slice(0, 22), x + 4, yy + ch + 21);
          });
          y += filas * (ch + 34) + 8;
        }
        r.dispose();
        continueRender(handle);
      });
      return () => {
        if (vivo) continueRender(handle);
        vivo = false;
      };
    }, []);
    return (
      <AbsoluteFill>
        <canvas ref={ref} width={W} height={H} style={{ width: W, height: H }} />
      </AbsoluteFill>
    );
  };
  return Comp;
};
