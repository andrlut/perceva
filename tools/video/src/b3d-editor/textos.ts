// Os textos da tela em português (o padrão) e inglês (14/12). A língua vem do app (BonecoAbre.lang) e é posta UMA
// vez, antes de a tela montar; no protótipo do claude.ai é sempre português. Sem DOM aqui, fora `aplicaTextos`.
// Os nomes das opções moram no catálogo (catalogo.ts: `nome` e `en`).

export type Lingua = 'pt' | 'en';
let lingua: Lingua = 'pt';
export const poeLingua = (l: Lingua) => void (lingua = l === 'en' ? 'en' : 'pt');
export const linguaAtual = () => lingua;
/** o texto na língua da tela */
export const tr = (pt: string, en: string) => (lingua === 'en' ? en : pt);

const D = {
  titulo: ['Meu boneco', 'My avatar'],
  voltar: ['Voltar', 'Back'],
  comece: ['Comece por alguém', 'Start with someone'],
  depois: ['Depois você muda quase tudo.', 'You can change almost everything later.'],
  procurando: ['Procurando seu boneco…', 'Looking for your avatar…'],
  continuar: ['Continuar', 'Continue'],
  montar: ['Montar o boneco', 'Build your avatar'],
  giro: ['Seu boneco. Arraste de lado, ou use as setas, pra girar', 'Your avatar. Drag sideways, or use the arrow keys, to turn it'],
  arraste: ['Arraste pra girar', 'Drag to turn'],
  abrindo: ['Abrindo seu boneco…', 'Opening your avatar…'],
  deNovo: ['Tentar de novo', 'Try again'],
  oQueMudar: ['O que mudar', 'What to change'],
  desfazer: ['Desfazer', 'Undo'],
  salvar: ['Salvar', 'Save'],
  salvando: ['Salvando…', 'Saving…'],
  salvo: ['Salvo', 'Saved'],
  deFrente: ['de frente', 'facing front'],
  deCostas: ['de costas', 'facing away'],
  graus: ['{n} graus', '{n} degrees'],
  naoAbriu: ['O boneco não abriu neste aparelho. Suas escolhas continuam aqui.', 'The avatar didn’t open on this device. Your choices are still here.'],
  parou: ['A imagem do boneco parou. Suas escolhas continuam aqui.', 'The avatar image stopped. Your choices are still here.'],
  maisNovaApp: ['Seu boneco foi salvo numa versão mais nova do app e continua guardado. Atualize o app pra abrir.', 'Your avatar was saved by a newer version of the app and is still stored. Update the app to open it.'],
  estranhoInicio: ['Não consegui abrir o que estava salvo, e não mexi nele. Dá pra montar outro.', 'I couldn’t open what was saved, and I didn’t touch it. You can build another one.'],
  ajustadoEditor: ['Uma parte do que está salvo não existe aqui e voltou pro básico.', 'Part of what was saved isn’t available here and went back to the basics.'],
  retoma: ['Você estava montando um boneco e não salvou.', 'You were building an avatar and didn’t save it.'],
  retomaBotao: ['Continuar dele', 'Pick up from it'],
  sairTitulo: ['Sair sem salvar?', 'Leave without saving?'],
  sairTexto: ['O que você mudou agora se perde.', 'What you just changed will be lost.'],
  sairFica: ['Continuar montando', 'Keep building'],
  sairSai: ['Sair sem salvar', 'Leave without saving'],
  inclusaoTexto: ['Esta escolha pode dizer algo sobre você. Por isso, a gente pergunta antes de guardar. Dá pra tirar quando quiser.', 'This choice may say something about you. That’s why we ask before saving it. You can remove it anytime.'],
  inclusaoSim: ['Usar no meu boneco', 'Use on my avatar'],
  agoraNao: ['Agora não', 'Not now'],
  trocarTitulo: ['Trocar o boneco salvo?', 'Replace your saved avatar?'],
  salvarPorCima: ['Salvar por cima', 'Save over it'],
  trocaMaisNova: ['Ele foi feito numa versão mais nova do app. Se você salvar agora, ele se perde.', 'It was made by a newer version of the app. If you save now, it will be lost.'],
  trocaEstranho: ['Não consegui abrir o que estava salvo. Se você salvar agora, ele se perde.', 'I couldn’t open what was saved. If you save now, it will be lost.'],
  trocaAjustado: ['Uma parte dele não existe aqui. Se você salvar agora, essa parte se perde.', 'Part of it isn’t available here. If you save now, that part will be lost.'],
  trocaOutro: ['Ele foi salvo em outro lugar depois que você começou. Se você salvar agora, este fica no lugar dele.', 'It was saved somewhere else after you started. If you save now, this one takes its place.'],
  trocaJaTem: ['Você já tem um boneco salvo. Se você salvar agora, este fica no lugar dele.', 'You already have a saved avatar. If you save now, this one takes its place.'],
  premium: ['Premium', 'Premium'],
  premiumTrancada: ['{nome}, Premium, com cadeado', '{nome}, Premium, locked'],
  premiumAberta: ['{nome}, Premium', '{nome}, Premium'],
  dicaPremium: ['As peças com cadeado dourado são do Premium. Toque numa pra conhecer.', 'Pieces with a gold padlock are Premium. Tap one to learn more.'],
  vivo: ['Seu boneco. Toque pra editar.', 'Your avatar. Tap to edit.'],
} as const satisfies Record<string, readonly [string, string]>;
export type Chave = keyof typeof D;

/** o texto de uma chave; `{x}` vira o valor de `v.x` */
export function t(k: Chave, v: Record<string, string | number> = {}): string {
  const s: string = D[k][lingua === 'en' ? 1 : 0];
  return s.replace(/\{(\w+)\}/g, (_, n: string) => String(v[n] ?? ''));
}

/** põe os textos fixos do HTML: `data-t` (o texto), `data-t-rotulo` (aria-label) */
export function aplicaTextos(raiz: ParentNode = document) {
  for (const el of Array.from(raiz.querySelectorAll<HTMLElement>('[data-t]'))) el.textContent = t(el.dataset.t as Chave);
  for (const el of Array.from(raiz.querySelectorAll<HTMLElement>('[data-t-rotulo]'))) el.setAttribute('aria-label', t(el.dataset.tRotulo as Chave));
}
