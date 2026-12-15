// As cores da página no app (14/12): saem do tema do app (claro ou escuro). O que é texto ou contorno passa por
// uma conta de contraste (WCAG): se a cor do app não chega lá contra o fundo, ela é puxada pra tinta até chegar.
// O palco (lilás claro), o dourado e o violeta dos selecionados não mudam: são do boneco, não do tema.
import type { BonecoAbre } from './protocolo';

type RGB = [number, number, number];
function rgb(cor: string): RGB | null {
  const s = cor.trim();
  let m = /^#([0-9a-f]{3})$/i.exec(s);
  if (m) return [...m[1]].map((c) => parseInt(c + c, 16)) as RGB;
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(s);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16)) as RGB;
  m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(s);
  if (m) return [+m[1], +m[2], +m[3]].map((x) => Math.min(255, x)) as RGB;
  return null;
}
const hex = (c: RGB) => '#' + c.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
const mistura = (a: RGB, b: RGB, k: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k) as RGB;
function luz(c: RGB) {
  const l = c.map((x) => {
    const v = x / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
}
export const contraste = (a: RGB, b: RGB) => {
  const x = luz(a),
    y = luz(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
/** puxa `c` pra `alvo` até ter `min` de contraste com `fundo` */
function chega(c: RGB, alvo: RGB, fundo: RGB, min: number): RGB {
  for (let k = 0; k <= 1.0001; k += 0.05) {
    const x = mistura(c, alvo, k);
    if (contraste(x, fundo) >= min) return x;
  }
  return alvo;
}

/** as variáveis do CSS a partir do tema do app */
export function coresDoTema(tema: BonecoAbre['tema']): Record<string, string> {
  const escuro = tema.escuro;
  const fundo = rgb(tema.fundo) ?? (escuro ? ([10, 14, 38] as RGB) : ([255, 255, 255] as RGB));
  const tinta0 = rgb(tema.tinta) ?? (escuro ? ([238, 234, 251] as RGB) : ([20, 18, 40] as RGB));
  const tinta = chega(tinta0, escuro ? [255, 255, 255] : [0, 0, 0], fundo, 7);
  const superficie = rgb(tema.superficie) ?? mistura(fundo, tinta, 0.06);
  const fraca = chega(rgb(tema.tintaFraca) ?? mistura(fundo, tinta, 0.7), tinta, superficie, 4.5);
  const destaque = chega(rgb(tema.destaque) ?? ([179, 163, 255] as RGB), tinta, fundo, 4.5);
  return {
    '--bg': hex(fundo),
    '--surface': hex(superficie),
    '--surface2': hex(mistura(superficie, tinta, 0.07)),
    '--line': hex(mistura(fundo, tinta, 0.16)),
    '--line2': hex(chega(mistura(fundo, tinta, 0.4), tinta, fundo, 3)),
    '--fg': hex(tinta),
    '--muted': hex(fraca),
    '--violet-soft': hex(destaque),
  };
}
export function poeTema(tema: BonecoAbre['tema']) {
  const raiz = document.documentElement;
  for (const [k, v] of Object.entries(coresDoTema(tema))) raiz.style.setProperty(k, v);
  raiz.style.colorScheme = tema.escuro ? 'dark' : 'light';
  raiz.dataset.tema = tema.escuro ? 'escuro' : 'claro';
}
