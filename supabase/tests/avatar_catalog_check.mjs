// Conferência do catálogo do boneco no servidor (avatar_catalog_*) contra o catálogo do editor (catalogo.ts).
//
// O servidor não pode digitar o catálogo à mão: ele sai daqui. Dois modos:
//
//   node supabase/tests/avatar_catalog_check.mjs --catalogo <caminho>/catalogo.ts --emit
//     imprime o bloco SQL do catálogo (entre `-- avatar-catalog:begin` e `-- avatar-catalog:end`), pronto pra
//     colar numa migration. Versão nova do catálogo = bloco novo numa migration NOVA (as anteriores são
//     write-once). O bloco é o retrato INTEIRO da versão: grava o que o catalogo.ts tem e aposenta
//     (`retired_in` = a versão) o campo ou a opção que saiu. O look salvo por uma versão anterior segue
//     valendo com o que tinha; o da versão nova não pode usar o aposentado.
//
//   node supabase/tests/avatar_catalog_check.mjs --catalogo <caminho>/catalogo.ts
//     confere as migrations (supabase/migrations, ou --migrations <pasta>). Qualquer divergência = falha
//     (código 1):
//       1. o ÚLTIMO bloco é, linha por linha, o que sai do catalogo.ts agora;
//       2. refazendo TODOS os blocos na ordem das migrations, com a mesma regra do SQL (grava o que o bloco
//          tem, aposenta o que falta), o catálogo que vale no banco é exatamente o do catalogo.ts: nenhum
//          campo ou opção a mais, nenhum a menos, o mesmo Premium, a mesma peça que só se ganha (earn_only,
//          desde a v4: `ganho` no catalogo.ts), a mesma versão de nascimento;
//       3. as versões dos blocos só sobem;
//       4. nenhuma migration escreve em avatar_catalog_* fora de um bloco (insert, update, delete, merge,
//          truncate, copy, drop table);
//       5. as escolhas que ficam só no aparelho (catalogo.ts MEMBROS_DO_CORPO) são as mesmas no bloco e no
//          app (app/lib/boneco/sincroniza.ts SO_NO_APARELHO), com o mesmo valor neutro.
//
// O caminho do catalogo.ts também pode vir em AVATAR_CATALOGO. Sem nenhum dos dois, tenta
// tools/video/src/b3d-editor/catalogo.ts a partir da raiz do repo.
//
// Lê o catalogo.ts de verdade (Node 22.18+ tira os tipos sozinho; o import sem extensão de './pecas' é
// resolvido aqui), então a conferência interna dele (Premium = pecas.ts) também roda. A versão em que cada
// campo nasceu não é exportada: ela é medida pelo próprio confere() (um campo que falta só conta como trocado
// a partir da versão em que nasceu).

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const INICIO = '-- avatar-catalog:begin';
const FIM = '-- avatar-catalog:end';
const APP_SINCRONIZA = join(RAIZ, 'app/lib/boneco/sincroniza.ts');

function falha(msg) {
  console.error(`FALHOU  ${msg}`);
  process.exit(1);
}

// ---- argumentos
const args = process.argv.slice(2);
const valor = (nome) => {
  const i = args.indexOf(nome);
  return i >= 0 ? args[i + 1] : undefined;
};
const emitir = args.includes('--emit');
const caminho = resolve(valor('--catalogo') ?? process.env.AVATAR_CATALOGO ?? join(RAIZ, 'tools/video/src/b3d-editor/catalogo.ts'));
const pastaMigrations = resolve(valor('--migrations') ?? join(RAIZ, 'supabase/migrations'));
if (!existsSync(caminho)) falha(`não achei o catalogo.ts em ${caminho} (passe --catalogo <caminho> ou AVATAR_CATALOGO)`);

// ---- lê o catalogo.ts (import relativo sem extensão → .ts)
// (o aviso de package.json sem "type" é só ruído: o arquivo é ESM e o Node percebe sozinho)
process.removeAllListeners('warning');
process.on('warning', (w) => {
  if (w.code !== 'MODULE_TYPELESS_PACKAGE_JSON') console.warn(w);
});
registerHooks({
  resolve(especificador, contexto, proximo) {
    if (/^\.\.?\//.test(especificador) && !/\.[cm]?[jt]s$/.test(especificador) && contexto.parentURL?.endsWith('.ts')) {
      try {
        return proximo(especificador + '.ts', contexto);
      } catch {
        // segue pro resolvedor normal
      }
    }
    return proximo(especificador, contexto);
  },
});
const cat = await import(pathToFileURL(caminho).href);
const { VERSAO, CAMPOS, confere, MEMBROS_DO_CORPO } = cat;
if (!Number.isInteger(VERSAO) || VERSAO < 1) falha('VERSAO não é um inteiro ≥ 1');
if (typeof confere !== 'function' || !CAMPOS?.cabeca || !CAMPOS?.corpo) falha('catalogo.ts não exporta CAMPOS e confere');
if (!Array.isArray(MEMBROS_DO_CORPO)) falha('catalogo.ts não exporta MEMBROS_DO_CORPO (as escolhas que ficam só no aparelho)');

// ---- os campos, as opções e a versão em que cada campo nasceu
const PARTES = ['cabeca', 'corpo'];
const ID = /^[a-z0-9-]+$/;
const CAMPO = /^[A-Za-z]+$/;
const seguro = confere(null).boneco;

/** a menor versão em que faltar o campo conta como ajuste = a versão em que ele nasceu */
function nasceu(parte, campo) {
  for (let v = 1; v <= VERSAO; v++) {
    const b = structuredClone(seguro);
    b.v = v;
    delete b[parte][campo];
    if (confere(b).trocados.includes(`${parte}.${campo}`)) return v;
  }
  return falha(`não deu pra medir a versão do campo ${parte}.${campo}`);
}

/** as escolhas de inclusão ficam só no aparelho: a conta guarda o valor neutro (o seguro) no lugar delas */
const soNoAparelho = new Map();
for (const campo of MEMBROS_DO_CORPO) {
  const lista = CAMPOS.corpo[campo];
  if (!Array.isArray(lista)) falha(`MEMBROS_DO_CORPO cita corpo.${campo}, que não está em CAMPOS.corpo`);
  const neutro = seguro.corpo[campo];
  if (!lista.some((o) => o.id === neutro && o.premium !== true && !o.ganho)) falha(`o valor neutro de corpo.${campo} (${neutro}) não é uma opção grátis dele`);
  soNoAparelho.set(`corpo.${campo}`, neutro);
}

const campos = [];
const opcoes = [];
for (const parte of PARTES) {
  for (const [campo, lista] of Object.entries(CAMPOS[parte])) {
    if (!CAMPO.test(campo)) falha(`nome de campo estranho: ${parte}.${campo}`);
    if (!Array.isArray(lista) || lista.length === 0) falha(`${parte}.${campo} não tem opções`);
    campos.push({ parte, campo, desde: nasceu(parte, campo), aparelho: soNoAparelho.get(`${parte}.${campo}`) ?? null });
    const vistos = new Set();
    for (const o of lista) {
      if (typeof o?.id !== 'string' || !ID.test(o.id)) falha(`id estranho em ${parte}.${campo}: ${JSON.stringify(o?.id)}`);
      if (vistos.has(o.id)) falha(`id repetido em ${parte}.${campo}: ${o.id}`);
      vistos.add(o.id);
      if (o.premium === true && o.ganho) falha(`${parte}.${campo}:${o.id} é Premium E ganha (uma Premium ganha mora no inventário, não no catálogo)`);
      opcoes.push({ parte, campo, id: o.id, premium: o.premium === true, ganho: !!o.ganho });
    }
    // tirar uma peça Premium (ou ganha) é livre: todo campo precisa de pelo menos uma opção grátis
    if (!lista.some((o) => o.premium !== true && !o.ganho)) falha(`${parte}.${campo} não tem opção grátis`);
  }
  if (!campos.some((c) => c.parte === parte && c.desde === 1)) falha(`${parte} não tem campo da versão 1`);
}

// ---- o bloco SQL
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const nPremium = opcoes.filter((o) => o.premium).length;
const nGanhas = opcoes.filter((o) => o.ganho).length;
const bloco = [
  `${INICIO} v${VERSAO}`,
  `-- Gerado por supabase/tests/avatar_catalog_check.mjs --emit a partir do catalogo.ts do editor. Não editar à mão:`,
  `-- a conferência compara linha por linha. ${campos.length} campos (${soNoAparelho.size} só no aparelho), ${opcoes.length} opções (${nPremium} Premium, ${nGanhas} só ganhas).`,
  `-- É o retrato inteiro da v${VERSAO}: grava o que está aqui e aposenta (retired_in = ${VERSAO}) o que não está.`,
  `insert into public.avatar_catalog_version (version) values (${VERSAO})`,
  `on conflict (version) do nothing;`,
  ``,
  `with catalogo (part, field, since_version, device_only_value) as (values`,
  campos.map((c) => `  (${q(c.parte)}, ${q(c.campo)}, ${c.desde}, ${c.aparelho == null ? 'null' : q(c.aparelho)})`).join(',\n'),
  `), grava as (`,
  `  insert into public.avatar_catalog_field (part, field, since_version, device_only_value)`,
  `  select c.part, c.field, c.since_version, c.device_only_value from catalogo c`,
  `  on conflict (part, field) do update`,
  `     set since_version = excluded.since_version, device_only_value = excluded.device_only_value, retired_in = null`,
  `)`,
  `update public.avatar_catalog_field f`,
  `   set retired_in = ${VERSAO}`,
  ` where f.retired_in is null`,
  `   and not exists (select 1 from catalogo c where c.part = f.part and c.field = f.field);`,
  ``,
  `with catalogo (part, field, value, premium, earn_only) as (values`,
  opcoes.map((o) => `  (${q(o.parte)}, ${q(o.campo)}, ${q(o.id)}, ${o.premium}, ${o.ganho})`).join(',\n'),
  `), grava as (`,
  `  insert into public.avatar_catalog_option (part, field, value, premium, earn_only)`,
  `  select c.part, c.field, c.value, c.premium, c.earn_only from catalogo c`,
  `  on conflict (part, field, value) do update set premium = excluded.premium, earn_only = excluded.earn_only, retired_in = null`,
  `)`,
  `update public.avatar_catalog_option o`,
  `   set retired_in = ${VERSAO}`,
  ` where o.retired_in is null`,
  `   and not exists (select 1 from catalogo c where c.part = o.part and c.field = o.field and c.value = o.value);`,
  FIM,
].join('\n');

if (emitir) {
  process.stdout.write(bloco + '\n');
  process.exit(0);
}

// ---- a conferência
if (!existsSync(pastaMigrations)) falha(`não achei a pasta de migrations ${pastaMigrations}`);

const LINHA_CAMPO = /^\s*\('(cabeca|corpo)', '([A-Za-z]+)', (\d+), (?:null|'([a-z0-9-]+)')\),?$/;
// (até a v3 a linha não tinha o earn_only: lida como false)
const LINHA_OPCAO = /^\s*\('(cabeca|corpo)', '([A-Za-z]+)', '([a-z0-9-]+)', (true|false)(?:, (true|false))?\),?$/;
// escrita em avatar_catalog_* (DDL de criar, comentar e travar a tabela não conta)
const ESCRITA =
  /\b(insert\s+into|update|delete\s+from|merge\s+into|truncate(?:\s+table)?|copy|drop\s+table(?:\s+if\s+exists)?)\s+(?:only\s+)?(?:public\.)?"?avatar_catalog_\w*/gi;

/** um bloco lido de volta: a versão, os campos e as opções (no formato que o --emit escreve) */
function leBloco(nome, texto) {
  const linhas = texto.split('\n');
  const versao = Number(/^-- avatar-catalog:begin v(\d+)\s*$/.exec(linhas[0])?.[1]);
  if (!Number.isInteger(versao) || versao < 1) falha(`${nome}: o bloco não diz a versão (${linhas[0]})`);
  const campos = new Map();
  const opcoes = new Map();
  for (const l of linhas) {
    let m = LINHA_CAMPO.exec(l);
    if (m) {
      campos.set(`${m[1]}.${m[2]}`, { desde: Number(m[3]), aparelho: m[4] ?? null });
      continue;
    }
    m = LINHA_OPCAO.exec(l);
    if (m) opcoes.set(`${m[1]}.${m[2]}:${m[3]}`, { premium: m[4] === 'true', ganho: m[5] === 'true' });
  }
  if (!campos.size || !opcoes.size) falha(`${nome}: o bloco v${versao} não tem campos ou opções no formato do --emit`);
  return { nome, versao, texto, campos, opcoes };
}

const blocos = [];
for (const nome of readdirSync(pastaMigrations).filter((n) => n.endsWith('.sql')).sort()) {
  const texto = readFileSync(join(pastaMigrations, nome), 'utf8').replace(/\r\n/g, '\n');
  let fora = '';
  let pos = 0;
  let de = texto.indexOf(INICIO);
  while (de >= 0) {
    const ate = texto.indexOf(FIM, de);
    if (ate < 0) falha(`${nome}: bloco do catálogo sem o fim (${FIM})`);
    const dentro = texto.slice(de, ate + FIM.length);
    if (dentro.indexOf(INICIO, INICIO.length) >= 0) falha(`${nome}: um bloco do catálogo começa dentro de outro`);
    blocos.push(leBloco(nome, dentro));
    fora += texto.slice(pos, de);
    pos = ate + FIM.length;
    de = texto.indexOf(INICIO, pos);
  }
  fora += texto.slice(pos);
  if (fora.includes(FIM)) falha(`${nome}: fim de bloco do catálogo (${FIM}) sem o começo`);
  // 4. nenhuma escrita no catálogo fora de um bloco (os comentários não contam)
  const semComentario = fora.replace(/--[^\n]*/g, '');
  for (const m of semComentario.matchAll(ESCRITA)) {
    falha(`${nome}: escreve no catálogo do boneco fora de um bloco gerado (${m[0].replace(/\s+/g, ' ')}). Catálogo novo = bloco novo (--emit).`);
  }
}
if (!blocos.length) falha(`nenhuma migration em ${pastaMigrations} tem o bloco do catálogo (${INICIO})`);

// 3. as versões só sobem
for (let i = 1; i < blocos.length; i++) {
  if (blocos[i].versao <= blocos[i - 1].versao) {
    falha(`${blocos[i].nome}: o bloco v${blocos[i].versao} vem depois do v${blocos[i - 1].versao} (${blocos[i - 1].nome}). Mudou o catalogo.ts = VERSAO maior.`);
  }
}

// 1. o último bloco é o que sai do catalogo.ts agora
const ultimo = blocos[blocos.length - 1];
const limpa = (t) => t.split('\n').map((l) => l.trimEnd());
const a = limpa(ultimo.texto);
const b = limpa(bloco);
for (let i = 0; i < Math.max(a.length, b.length); i++) {
  if (a[i] !== b[i]) {
    falha(
      `${ultimo.nome} não bate com catalogo.ts (v${VERSAO}) na linha ${i + 1} do bloco:\n` +
        `  migration:   ${a[i] ?? '(acabou)'}\n` +
        `  catalogo.ts: ${b[i] ?? '(acabou)'}\n` +
        `Catálogo novo = bloco novo (--emit) numa migration nova.`,
    );
  }
}

// 2. o estado que os blocos deixam no banco, refeito com a regra do SQL
const banco = { campos: new Map(), opcoes: new Map() };
for (const bl of blocos) {
  for (const [tabela, doBloco] of [
    [banco.campos, bl.campos],
    [banco.opcoes, bl.opcoes],
  ]) {
    for (const [k, v] of doBloco) tabela.set(k, { ...v, saiu: null });
    for (const [k, v] of tabela) if (!doBloco.has(k) && v.saiu == null) v.saiu = bl.versao;
  }
}
const esperado = {
  campos: new Map(campos.map((c) => [`${c.parte}.${c.campo}`, { desde: c.desde, aparelho: c.aparelho }])),
  opcoes: new Map(opcoes.map((o) => [`${o.parte}.${o.campo}:${o.id}`, { premium: o.premium, ganho: o.ganho }])),
};
for (const [nome, tabela, esp] of [
  ['campo', banco.campos, esperado.campos],
  ['opção', banco.opcoes, esperado.opcoes],
]) {
  const vale = new Map([...tabela].filter(([, v]) => v.saiu == null));
  for (const [k, v] of vale) {
    const e = esp.get(k);
    if (!e) falha(`o banco ficaria com ${nome} ${k}, que o catalogo.ts não tem`);
    for (const p of Object.keys(e)) {
      if (e[p] !== v[p]) falha(`o banco ficaria com ${nome} ${k} ${p} = ${v[p]}; o catalogo.ts diz ${e[p]}`);
    }
  }
  for (const k of esp.keys()) if (!vale.has(k)) falha(`o banco ficaria sem ${nome} ${k}, que está no catalogo.ts`);
}

// 5. o app guarda só no aparelho as mesmas escolhas, com o mesmo valor neutro
if (!existsSync(APP_SINCRONIZA)) falha(`não achei ${APP_SINCRONIZA}`);
const { SO_NO_APARELHO } = await import(pathToFileURL(APP_SINCRONIZA).href);
const doApp = new Map(
  Object.entries(SO_NO_APARELHO ?? {}).flatMap(([parte, cs]) => Object.entries(cs).map(([campo, neutro]) => [`${parte}.${campo}`, neutro])),
);
if (doApp.size !== soNoAparelho.size || [...soNoAparelho].some(([k, v]) => doApp.get(k) !== v)) {
  falha(
    `as escolhas só do aparelho não batem:\n` +
      `  catalogo.ts (MEMBROS_DO_CORPO): ${JSON.stringify(Object.fromEntries(soNoAparelho))}\n` +
      `  app (SO_NO_APARELHO):           ${JSON.stringify(Object.fromEntries(doApp))}`,
  );
}

const aposentados = [...banco.campos.values(), ...banco.opcoes.values()].filter((v) => v.saiu != null).length;
console.log(
  `ok  ${ultimo.nome} bate com catalogo.ts (v${VERSAO}: ${campos.length} campos, ${soNoAparelho.size} só no aparelho, ` +
    `${opcoes.length} opções, ${nPremium} Premium, ${nGanhas} só ganhas; ${blocos.length} bloco(s), ${aposentados} aposentado(s); ` +
    `nenhuma escrita no catálogo fora dos blocos; o app concorda)`,
);
