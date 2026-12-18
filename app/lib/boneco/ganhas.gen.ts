// GERADO por tools/video/src/b3d-editor/app.mjs — não edite à mão: rode `node src/b3d-editor/app.mjs` em tools/video.
// As peças GANHAS do boneco (catálogo v4): fantasias e peças de evento ou parceria, pela chave do inventário
// (avatar_owned): `parte.campo:valor`. `caixa` = pode sair na Caixa do dia.
export type OrigemDaGanha = 'caixa' | 'evento' | 'parceria';
export const GANHAS_DO_BONECO: Record<string, { pt: string; en: string; origem: OrigemDaGanha; caixa: boolean }> = {
  "corpo.fantasia:vaca": {pt: "Vaca",en: "Cow",origem: "caixa",caixa: true},
  "corpo.fantasia:urso": {pt: "Urso",en: "Bear",origem: "caixa",caixa: true},
  "corpo.fantasia:abelha": {pt: "Abelha",en: "Bee",origem: "caixa",caixa: true},
  "corpo.fantasia:dino": {pt: "Dinossauro",en: "Dinosaur",origem: "caixa",caixa: true},
  "corpo.fantasia:robo": {pt: "Robô",en: "Robot",origem: "caixa",caixa: true},
  "corpo.fantasia:astronauta": {pt: "Astronauta",en: "Astronaut",origem: "caixa",caixa: true},
  "cabeca.chapeu:natal": {pt: "Gorro de Natal",en: "Holiday hat",origem: "evento",caixa: false},
  "cabeca.chapeu:rena": {pt: "Tiara de rena",en: "Reindeer antlers",origem: "evento",caixa: false},
};
/** o nome da peça ganha na língua do app (pt-BR ou en-US), ou null se este catálogo não a conhece */
export function nomeDaGanha(part: string, field: string, value: string, lang: string): string | null {
  const g = GANHAS_DO_BONECO[`${part}.${field}:${value}`];
  return g ? (lang.startsWith('en') ? g.en : g.pt) : null;
}
