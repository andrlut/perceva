// `__APP__` é posto pelo build: true em app.mjs (a página do app), false em build.mjs (o protótipo do claude.ai).
// Com ele constante, o esbuild tira do pacote o código do outro lado (o banco e o parecer no app, por exemplo).
declare const __APP__: boolean;
