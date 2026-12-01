// O motor 3D que o vídeo usa. A ponte (estilo3d.tsx, render3d.ts, medidas.ts) só importa DAQUI.
// Hoje é o motor de verdade (src/boneco3d/motor.ts). O boneco de cápsulas que serviu pra montar a
// ponte continua em ./provisorio (troca de volta = `export * from './provisorio'`).
export * from '../motor';
// como a mão pega cada peça (o deslize padrão e a ponta que vai na boca): a ponte lê pra o gole
export { PEGADAS } from '../motor/props';
// o recorte do toon (uniformes compartilhados): a ponte tinge pela luz do lugar
export { RECORTE } from '../motor/kit';
