# Spec — Lembrete por prática · Widget · Prática medida

Data: 11/12/2026 · Autor: Artur (com Claude) · Revisão de schema: **André** (obrigatória antes de APLICAR qualquer migration)
Estado do repo na escrita: `main` @ `fca2d88` (07/12, `connect_consent`), app 1.4.0 nas lojas. A 1.5.0 sai da branch `feat/conectividades` (@ `d97dfe3`): o Android 1.5.0 (11) está em revisão de produção na Play desde 09/12, e a build do iPhone ainda não foi feita.

> **Pra quem executa (Claude Code):** leia o `CLAUDE.md` antes. Este spec diz O QUE e POR QUÊ, e aponta onde mexer. Itens marcados com 🔵 são investigação pra sessão do André, não decida sozinho. Migrations só pelo `/db-migration`, uma por PR, e nenhuma sem o André revisar.

> **Combinado em 11/12 (Artur):** os três recursos são **grátis**. O código é escrito na sessão do Artur e o André valida no final. Enquanto ele não validar, cada PR fica em rascunho: o arquivo da migration vai na PR **sem ser aplicado** na nuvem, nada é mesclado e nada sai por OTA. As PRs partem da `feat/conectividades`, que é a base do que vem depois do corte.

---

## 0. De onde veio

Comparamos o Perceva com **TickTick** e **HabitNow** (detalhes, evidências e fontes em `radar-concorrencia.md`). Três recursos aparecem nos dois apps, são elogiados pelos usuários e não existem no Perceva:

| # | Recurso | Por que importa | Evidência resumida |
|---|---|---|---|
| 1 | Lembrete por prática | Resolve "esqueci de fazer". Hoje só temos avisos gerais | Resenha do HabitNow aponta o lembrete por hábito como o recurso mais importante do app |
| 2 | Widget na tela inicial | Resolve "registrar dá trabalho": marcar sem abrir o app | Avaliações do TickTick citam os widgets como motivo de escolher o app. Resenha do HabitNow chama de "game changer" |
| 3 | Prática medida (valor + unidade) | Hábito real muitas vezes é quantidade: 2 L de água, 20 páginas, 30 min | HabitNow e outros oferecem meta numérica com unidade livre |

Os três juntos atacam o uso diário (lembrar e registrar rápido), que é onde esses apps ganham. Nenhum mexe no diferencial do Perceva (pilares, testes, recompensas, Recanto, IA).

**Princípios que valem pros três** (já registrados no projeto, repetidos aqui porque são fáceis de violar):

- **Convite gentil, não pressão.** Nada de lembrete repetido, nada de "você está perdendo a sequência". Celebração fica dentro do app, nunca em push.
- **Pular não zera nada.** Nenhum dos três recursos pode introduzir sequência punitiva.
- **Bilíngue desde o primeiro commit.** Toda string em `pt` e `en`. Catálogo com `*_pt` / `*_en`.
- **Off = invisível.** Quem não liga o recurso não vê nada novo na tela.
- **Economia intocada.** XP continua `base_xp_for_stars` (10 por estrela), moedas = XP × multiplicador. Nada aqui cria caminho novo de mintar XP ou moeda.

---

## 1. Lembrete por prática

### 1.1 Comportamento

- No formulário da prática (`app/app/task-form.tsx`) aparece a linha **"Lembrete"** com um switch, desligado por padrão. Ligado, a pessoa escolhe **um** horário (hh:mm).
- O lembrete só dispara nos dias em que a prática está agendada (`isScheduledOn` em `app/lib/recurrence.ts`). Prática semanal sem dias marcados ou mensal sem dia: o switch fica desabilitado, com a dica "Escolha os dias pra poder ter lembrete".
- **Se a prática já foi feita ou pulada naquele dia, o lembrete daquele dia não toca.** É isso que separa o lembrete gentil do chato.
- Toque na notificação → abre Práticas › Hoje com a prática em destaque (rolar até ela). Não abre direto a folha de concluir.
- Texto da notificação, curto e neutro. Exemplos (passar pelo `/design:ux-copy`):
  - pt: título = título da prática; corpo = "Quando der, ela está te esperando em Hoje."
  - en: título = título da prática; corpo = "Whenever you're ready, it's waiting in Today."
- O switch geral de notificações em Ajustes continua mandando em tudo: com ele desligado, nenhum lembrete de prática é armado.
- Ajustes › Notificações ganha uma linha só de leitura: "Lembretes de práticas: N ligados", que abre `/tasks` (onde se edita).

### 1.2 Dados

Guardar no servidor, não só no aparelho: sobrevive a reinstalação, vale em dois aparelhos e o MCP consegue ler.

```sql
-- proposta, não aplicar sem o André
alter table public.task add column reminder_time time null;  -- null = sem lembrete
```

- Hora local da pessoa (sem fuso), igual ao horário do Daily Brief.
- `task_template` **não** ganha a coluna: lembrete é escolha pessoal, não vem do catálogo.
- 🔵 André: conferir se o trigger de limite do free (`free_limit_reached`) ou alguma RPC de clonagem precisa ignorar a coluna nova. Conferir também se `start_task_from_template` copia colunas com `select *` (não deveria copiar nada aqui).

### 1.3 Agendamento (a parte que dá bug)

Onde: `app/lib/notifications/` (`scheduler.ts`, `index.ts`, `useNotificationsSetup.ts`).

- **Não usar trigger diário repetido.** Um trigger repetido não sabe pular o dia em que a prática já foi feita. Armar notificações **datadas**, uma por (prática, dia), para os próximos **7 dias** agendados.
- **Escolha consciente da janela de 7 dias:** quem passa mais de 7 dias sem abrir o app para de receber lembrete de prática, até abrir de novo. Combina com o convite gentil (não insistir com quem se afastou) e o Daily Brief continua tocando, porque é um trigger diário.
- **Conclusão feita fora deste aparelho** (outro celular, o conector do Claude, mais tarde o widget com o app fechado) não cancela o lembrete de hoje neste aparelho: ele só sabe do que foi feito quando o app abre. Aceito na v1. O widget, quando existir, cancela o de hoje no próprio handler.
- id próprio em `content.data.id`: `perceva-task-<taskId>-<YYYY-MM-DD>`. Prefixo novo em `constants.ts`, no molde de `LETTER_NOTIFICATION_PREFIX`.
- **Rearmar:**
  - ao abrir o app (dentro do `setupNotifications`, que já roda no boot);
  - ao salvar, arquivar ou apagar uma prática;
  - ao concluir ou pular: cancelar só o id de HOJE daquela prática (`cancelById`). Ao desfazer a conclusão ou o pulo de hoje, rearmar o de hoje se o horário ainda não passou.
- **Armadilha 1 — corrida no `setupNotifications`:** ele faz `cancelAll` e reagenda tudo, serializado por `setupChain`. Os lembretes de prática entram **dentro** dessa mesma cadeia. Nunca armar por fora, senão um setup concorrente apaga ou duplica (é o bug do "dois Daily Brief" descrito no comentário de `setupChain`).
- **Armadilha 2 — provider:** `useNotificationsSetup` roda **acima** do `QueryClientProvider`. Se precisar ler as práticas por `useQuery`, passar o `queryClient` por argumento, como `useYearLetter(year, enabled, queryClient)`. Sem isso o app cai na abertura, e nem tsc nem lint pegam.
- **Armadilha 3 — "não sei" ≠ "não tem":** abrir sem internet não pode desarmar os lembretes. Mesmo padrão do `useLetterReturns`: usar a resposta do servidor; sem resposta, **não mexer** nos lembretes de prática já armados (eles já estão no sistema pros próximos 7 dias). Por isso o `setupNotifications` deixa de fazer `cancelAll` cego: ele limpa as fixas e só toca nos lembretes de prática quando a lista veio do servidor. Assim não é preciso guardar cópia nenhuma das práticas no aparelho. Sair da conta é um "não tem" conhecido e apaga os lembretes.
- **Teto:** o iOS guarda no máximo **64** notificações locais pendentes por app. Orçamento: as fixas atuais (Brief, checkpoint, humor, resumo da semana, até 4 da carta) + lembretes. Regra: armar por ordem de data até sobrar folga de 10. Se estourar, armar menos dias à frente (mínimo: hoje e amanhã). O Android aguenta mais, mas usar a mesma regra pra simplificar.
- Exige `eas build`? **Não.** `expo-notifications` já está no app. Sai por OTA, exceto se a 🔵 abaixo mudar isso.
- 🔵 André: a permissão `SCHEDULE_EXACT_ALARM` **já está declarada** no `app.json` e o checkpoint das 12:30 já usa notificação datada (trigger `DATE`), então o lembrete não pede nada novo ao binário. O que falta confirmar num aparelho: no Android 14+, onde essa permissão vem negada por padrão em instalação nova, quanto o lembrete atrasa (alarme inexato). Pra lembrete gentil, alguns minutos de atraso servem. Registrar o que foi visto.

### 1.4 Premium?

**Grátis** (decisão do Artur em 11/12). É recurso de retenção, e o HabitNow e o TickTick oferecem no free.

### 1.5 Medição

`lib/analytics`: `task_reminder_set` (on/off, sem título), `task_reminder_open` (tocou na notificação). Só contagens.

---

## 2. Widget na tela inicial (Android primeiro)

### 2.1 Escopo da v1

**Um widget só: "Hoje".**

- Mostra as práticas **abertas hoje** (mesmo predicado do app: `isOpenOnDay`), até 4 linhas, com ícone (`AppIcon`), título e um círculo de concluir.
- **Tocar no círculo conclui** com as estrelas e o multiplicador padrão da prática (o mesmo da conclusão de um toque no app). A linha some com uma animação simples. XP e moedas são creditados normalmente pela RPC.
- Tocar no título ou no fundo abre o app em Práticas › Hoje.
- Cabeçalho: data + "N de M feitas". Sem XP, sem moedas, sem celebração (celebração fica no app).
- Estado vazio: "Tudo feito por hoje" (ou "Nada agendado pra hoje"), com toque abrindo o app.
- Sem login: "Entre no Perceva pra ver suas práticas".
- Prática medida (seção 3): a linha mostra "1,2 / 2 L". O círculo abre o app na folha de registrar, em vez de concluir direto. Isso fica pra quando a seção 3 existir.

**Fora da v1:** widget de humor, de moedas, de recompensas, criar prática pelo widget, tamanhos múltiplos, iOS.

### 2.2 Técnica

- Biblioteca candidata: **`react-native-android-widget`**. Tem config plugin do Expo, o widget é desenhado em JSX e as ações rodam num handler JS headless.
- Conferido em 11/12 na documentação e nas releases: a biblioteca está ativa (0.26.1, de 4/12), desenha o widget a partir de JSX (renderiza pra uma imagem) e trata os toques num handler JS (`registerWidgetTaskHandler`). A tabela de versões dela diz "RN 0.76+ → 0.15.0+". Ela **não cita** Expo SDK 54, RN 0.81 nem New Architecture; a release mais nova fala em compatibilidade com o Expo 58, e o app está no SDK 54 / RN 0.81.5 com `newArchEnabled`. Há uma issue aberta (#165) de ANR na tarefa headless.
- 🔵 André: testar numa build de dev qual versão da biblioteca serve no **SDK 54 / RN 0.81 / New Architecture**. Se não servir, avaliar alternativas e trazer a decisão. Conferir também a regra de ofuscação (lib nova: ver se o `proguard` dela chega ao app).
- **Exige `eas build`** (módulo nativo). **Não entra na 1.5.0**: o Android 1.5.0 (11) já foi gerado e enviado pra revisão em 09/12. O widget vai na **build seguinte**, que já tem outros motivos (push do Social, atualização do SDK). Como ela traz módulo nativo novo, muda a versão de runtime: se só o Android ganhar a build, as OTAs passam a sair pra duas versões (decisão do André). Ajustes de layout do widget em JS devem sair por OTA, porque ele é desenhado pelo bundle; a documentação não afirma isso. 🔵 confirmar.
- **Dados:** o handler headless lê a sessão do Supabase do mesmo armazenamento do app e chama as mesmas leituras e RPCs:
  - leitura: o mesmo de `fetchHomeBuckets` em `app/lib/api/tasks.ts` (extrair a parte pura, se precisar, pra rodar fora do React);
  - concluir: `complete_task(p_task_id, p_completed_at := now(), p_local_date := <hoje local>)`, sem overrides.
- **Atualizar o widget:** ao concluir, desfazer, pular, criar ou editar no app (chamar o update do widget depois da mutation); ao abrir o app; uma vez por período do sistema (o Android limita a ~30 min; aceitar). **Na virada do dia** (meia-noite local), atualizar pra não mostrar ontem.
- **Segurança:** o widget não guarda token próprio. Usa a sessão do app, e o refresh fica com o cliente do Supabase. Nada de service key, nada fora da RLS.
- **Offline:** se a chamada falhar, mostrar o último estado com "Toque pra atualizar". Nunca marcar como feito sem a RPC confirmar.
- Visual: paleta da marca (fundo `#0F0F1E`, violeta `#7C5CFC`, dourado `#E8B04B`), cantos e espaçamento de `app/theme/tokens.ts`. Passar pelo `/design:accessibility-review` (contraste, alvo de toque ≥ 48 dp).

### 2.3 iOS

🔵 Investigação, não implementar agora. WidgetKit exige target nativo em Swift (via config plugin, por exemplo `@bacons/apple-targets`, ou `expo-widgets` quando estiver estável) e compartilhamento de sessão por App Group. Artur não tem iPhone: testes dependem de terceiros. Trazer estimativa e decidir depois da v1 Android.

### 2.4 Premium?

**Grátis** (decisão do Artur em 11/12).

### 2.5 Medição

`widget_installed` (primeira vez que o widget pede dados), `widget_complete`, `widget_open_app`.

---

## 3. Prática medida (valor + unidade)

### 3.1 Conceito

Hoje uma prática é **sim/não**: uma conclusão fecha o dia (`isOpenOnDay`). Repetições extras vão pela pílula "+1" da gaveta de concluídas.

Prática medida é uma prática com **meta diária em quantidade**: "Beber água · 2 L", "Ler · 20 páginas", "Meditar · 10 min". A pessoa registra aos poucos (0,5 L, depois 1 L…). **Quando a soma do dia alcança a meta, a prática conclui sozinha** e paga as estrelas normais, uma vez. Antes disso, o cartão mostra o progresso.

Regras de economia (não negociáveis):

- Registro parcial **não paga** XP nem moeda.
- A conclusão automática paga **exatamente** o que uma conclusão normal pagaria (estrelas e multiplicador padrão).
- Passar da meta não paga mais. Fica registrado, e o cartão mostra "2,5 / 2 L".
- Desfazer registro que derruba a soma abaixo da meta **desfaz a conclusão automática** (estorno pelo caminho que já existe, `delete_task_completion`).

### 3.2 Formulário

Em `task-form.tsx`, uma escolha nova no topo: **Tipo — Marcar feito · Medir quantidade**. Padrão: Marcar feito.

Com "Medir quantidade":

- **Meta por dia** (número > 0, decimal permitido).
- **Unidade**: chips com as mais comuns + "Outra" (texto livre, até 12 caracteres).
  - Chips: minutos, horas, páginas, copos, litros, ml, km, passos, vezes, reais.
  - Unidade dos chips é chave fixa traduzida no app (`min` → "min" / "min"). "Outra" guarda o texto como a pessoa digitou (não traduz).
- **Passo do botão rápido** (opcional, padrão = 1 na unidade; litros: 0,25): é quanto o "+" soma com um toque.
- Prática medida continua com áreas e estrelas (o que ela paga ao concluir).
- Mudar uma prática existente de sim/não pra medida (ou o contrário) é permitido. Histórico antigo fica como está.

### 3.3 Registro

- No cartão (Hoje): barra de progresso fina + "1,2 / 2 L" + botão **"+ passo"** (um toque) e **toque longo / botão "…" abre a folha** de registrar valor exato.
- Folha de registrar: teclado numérico, valor do dia até agora, lista dos registros de hoje com desfazer em cada um. Usar `<SheetKeyboardView>` (o `KeyboardAvoidingView` não funciona dentro de `Modal`, ver `CLAUDE.md`).
- Dia passado (calendário, retroativo): mesma folha, com a data do dia.
- A conclusão automática dispara a celebração normal do app.

### 3.4 Dados

Proposta (🔵 André revisa a modelagem inteira):

```sql
-- proposta, não aplicar sem o André
alter table public.task
  add column measure_target numeric null check (measure_target > 0),  -- null = prática sim/não
  add column measure_unit   text    null check (char_length(measure_unit) <= 12),
  add column measure_step   numeric null check (measure_step > 0);

create table public.task_measure_log (
  id          bigint generated always as identity primary key,
  task_id     uuid not null references public.task (id) on delete cascade,
  character_id uuid not null,              -- RLS self, mesmo padrão das tabelas pessoais
  local_date  date not null,
  amount      numeric not null check (amount > 0),
  logged_at   timestamptz not null default now()
);
-- índice (task_id, local_date); RLS self; sem update (corrigir = apagar e registrar de novo)
```

RPCs:

- `log_task_measure(p_task_id uuid, p_amount numeric, p_local_date date)` → insere o registro e, se a soma do dia **cruzar** a meta e ainda não houver conclusão naquele dia, chama a lógica de `complete_task` na **mesma transação**. Devolve `{ total, target, completed: bool, completion_id }`.
- `delete_task_measure_log(p_log_id bigint)` → apaga e, se a soma cair abaixo da meta, desfaz a conclusão automática daquele dia.

🔵 Pontos pro André decidir:

1. Como marcar a conclusão "automática" (coluna em `task_completion`? ou achar pela data?) pra que `delete_task_measure_log` desfaça só ela e não uma conclusão manual.
2. `task_template` ganha `measure_*` agora (pra o catálogo ter "Beber 2 L de água" pronto) ou só depois? Se ganhar, a coluna de unidade precisa de `_pt` / `_en`. Proposta: guardar chave fixa (`l`, `min`, `pages`…) no catálogo, e texto livre só na prática pessoal.
3. O "+1" da gaveta de concluídas: em prática medida, esconder (o "+passo" substitui).
4. Conferir que `get_day_plan` e `isOpenOnDay` (cliente e cópia verbatim no MCP) seguem corretos: prática medida fica "aberta" até a conclusão automática, então o predicado não muda. Mas o MCP deveria expor `progress: { total, target, unit }`. Pode ser leva separada do MCP.
5. Concorrência: dois toques rápidos no "+" → duas chamadas. Garantir que só uma conclusão automática nasça (lock na linha da prática ou checagem dentro da transação).

### 3.5 Limites do free

Prática medida conta no mesmo limite das práticas customizadas (10 no free). Não criar limite novo. O tipo "Medir quantidade" é **grátis** (decisão do Artur em 11/12).

### 3.6 Medição

`measure_log` (sem valor nem unidade, só a contagem), `measure_auto_complete`.

### 3.7 Depois: timer (não é desta leva)

Com a unidade "minutos" existindo, o timer vira um atalho de registro: botão "Iniciar" no cartão → cronômetro ou contagem regressiva → ao parar, registra os minutos via `log_task_measure`. Pomodoro (25/5) como modo opcional. Detalhes: guardar o horário de início no aparelho (sobrevive a fechar o app), agendar uma notificação local pro fim da contagem regressiva. Spec próprio quando chegar a hora.

---

## 4. Ordem de entrega

| Leva | O quê | Build? | Depende de |
|---|---|---|---|
| A | §1 Lembrete por prática | Migration (1 coluna) + OTA | Revisão do André na migration |
| B | §3 Prática medida | Migration (colunas + tabela + 2 RPCs) + OTA | Decisões 🔵 da §3.4 |
| C | §2 Widget Android | **`eas build`** (build seguinte à 1.5.0) | Confirmação da biblioteca (🔵 §2.2). A linha de prática medida no widget depende de B |

A e B podem andar em paralelo (tabelas diferentes, mas as duas mexem em `task`: **PRs de migration em série**, não em paralelo, conforme o `ONBOARDING.md` §8). C não entra na 1.5.0 (já enviada às lojas): fica pronta pra build seguinte.

Fila de migrations em 11/12: a dos pacotes de créditos (#620) está pendente, então a da leva A entra depois dela.

Cada leva: um PR, `npx tsc --noEmit && npx expo lint` limpo, `/simplify` antes do PR, `/security-review` em toda leva com RPC nova (B obrigatoriamente), informativo (i) das telas alteradas atualizado seguindo `docs/informativo-de-tela.md` (task-form ganha itens novos; a ordem de chaves gera também o prompt da IA).

---

## 5. Checklist de QA

### Lembrete
- [ ] Prática diária com lembrete às 21:00: toca às 21:00.
- [ ] Concluí às 20:00: **não** toca às 21:00. Amanhã toca de novo.
- [ ] Pulei hoje: não toca. Desfiz o pulo antes das 21:00: volta a tocar.
- [ ] Semanal seg/qua/sex: não toca terça.
- [ ] Arquivei a prática: os lembretes futuros somem.
- [ ] Switch geral de notificações desligado: nenhum lembrete de prática.
- [ ] Abri o app sem internet: lembretes já armados continuam lá.
- [ ] Mudei o horário do Daily Brief em Ajustes (dispara o setup): os lembretes de prática sobrevivem e não duplicam.
- [ ] 20 práticas com lembrete: não passa do teto de 64 no iOS (conferir `getAllScheduledNotificationsAsync`).
- [ ] Tocar na notificação abre Hoje com a prática em destaque, em pt e en.

### Widget (Android)
- [ ] Instalar o widget logado: mostra as práticas abertas de hoje, em ordem igual à do app.
- [ ] Concluir pelo widget: a linha some, XP e moedas aparecem no app, o calendário registra.
- [ ] Concluir no app: o widget atualiza.
- [ ] Virada da meia-noite: o widget mostra o dia novo.
- [ ] Sem internet: tocar no círculo não marca nada e mostra "Toque pra atualizar".
- [ ] Deslogado: mensagem de entrar.
- [ ] Contraste e alvo de toque aprovados.

### Prática medida
- [ ] Criar "Água · 2 L, passo 0,25".
- [ ] Oito toques no "+": conclui no 8º, paga uma vez, celebração normal.
- [ ] Nono toque: soma 2,25, não paga de novo.
- [ ] Desfazer registros até 1,75: conclusão automática desfeita, XP e moedas estornados.
- [ ] Toques rápidos em sequência (spam no "+"): uma conclusão só.
- [ ] Registro retroativo num dia passado pelo calendário: conclui aquele dia, não hoje.
- [ ] Converter prática sim/não com histórico em medida: histórico antigo intacto.
- [ ] Free com 10 customizadas: não consegue criar a 11ª medida.
- [ ] Unidade "Outra" com texto livre aparece igual em pt e en. Chips aparecem traduzidos.
- [ ] Teclado não cobre a folha de registrar (Android).

---

## 6. Fora de escopo desta leva

Timer / Pomodoro (§3.7), widget iOS (§2.3), hábito pra largar, nota por conclusão, checklist dentro da prática, exportar dados, pausa/férias. Todos estão no `radar-concorrencia.md` com a decisão de cada um.
