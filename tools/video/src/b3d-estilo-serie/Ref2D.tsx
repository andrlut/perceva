// Referência: o boneco 2D "série" (boneco v5, src/boneco — só leitura) no mesmo quadro, pra comparar
// proporção e rosto com o série-3D. Não muda nada do 2D: só importa o componente que ele já exporta.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Boneco } from '../boneco/Folha';
import { ESTILOS } from '../boneco/estilos';
import { PESSOAS, roupaDe } from '../boneco/elenco';
import type { Humor } from '../boneco/esqueleto';

const p = (id: string) => PESSOAS.find((x) => x.id === id)!;

export const Ref2D: React.FC = () => {
  const e = ESTILOS.serie;
  const fila: [string, 'esporte' | 'casa'][] = [
    ['bia', 'esporte'],
    ['caio', 'esporte'],
    ['celia', 'casa'],
    ['leo', 'esporte'],
  ];
  const humores: Humor[] = ['ok', 'feliz', 'surpresa'];
  return (
    <AbsoluteFill style={{ background: '#efeaff' }}>
      {fila.map(([id, c], i) => (
        <Boneco key={id} estilo={e} pessoa={p(id)} roupa={roupaDe(p(id), c)} acao="parado" t={30} opts={{ vista: 'frente' }} humor="ok" altura={id === 'leo' ? 400 : 460} x={160 + i * 254} y={660} uid={`r${i}`} sombra={false} />
      ))}
      {humores.map((h, i) => (
        <div key={h} style={{ position: 'absolute', left: 48 + i * 330, top: 720, width: 324, height: 400, overflow: 'hidden', background: '#e6e0ff', borderRadius: 18 }}>
          <Boneco estilo={e} pessoa={p('bia')} roupa={roupaDe(p('bia'), 'esporte')} acao="parado" t={30} opts={{ vista: 'frente' }} humor={h} altura={1700} x={162} y={1700 + 40} uid={`h${i}`} sombra={false} />
        </div>
      ))}
      {humores.map((h, i) => (
        <div key={h} style={{ position: 'absolute', left: 48 + i * 330, top: 1150, width: 324, height: 400, overflow: 'hidden', background: '#e6e0ff', borderRadius: 18 }}>
          <Boneco estilo={e} pessoa={p('bia')} roupa={roupaDe(p('bia'), 'esporte')} acao="parado" t={30} opts={{ vista: 'tres-quartos' }} humor={h} altura={1700} x={150} y={1700 + 40} uid={`q${i}`} sombra={false} />
        </div>
      ))}
    </AbsoluteFill>
  );
};
