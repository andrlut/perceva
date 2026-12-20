# RPG Tasks

Habit + wellness app for Android. **V2 in production** — multi-sub tasks, 4 psychometric instruments (Avaliação v1, Big Five 120, Schwartz Values, ECR-R Attachment), bilingual UI (pt-BR + en-US), quest system, skills with tier ladders, reward bank. **V3 largely shipped** (brand **Perceva**, Today Hub, Eu 3-pillar tab, Learning, Missões, Vault, notifications) — see "V3 Roadmap" → *V3 status snapshot* below.

Sandbox project; primary user is the maintainer's brother (testing) and eventual second contributor (not active yet).

---

## Read first — working style

The user is **visual and empirical**: they want to see things working to know what they want next. Strong preference for **action over planning** on this sandbox.

- Big PRs are OK (whole-feature shipping > many tiny PRs)
- Admin-merging own PRs on `main` is OK here (single-dev sandbox; protection exists for the future when their brother joins)
- Don't ask before routine decisions — pick something reasonable and ship
- "manda bala", "tá bala", "pode fazer tudo" = green light, full speed

This applies to **velocity and ceremony only** — security, RLS, secret hygiene stay strict.

(Durable record: `~/.claude/projects/.../memory/feedback_workstyle.md`.)

---

## V3 Roadmap (active planning)

The app is being repositioned around **3 pillars of identity** (filosofia v3):

1. **Identidade Percebida** — *how the user sees themselves now*. Built via autoavaliação (sub sliders) + psych instruments. Surfaced in the **Eu** tab (Avaliação panel); the 6 deep instruments live in **/perfil** (the hero's status sheet, opened by tapping the HeroHeader avatar) since 2026-08-28.
2. **Identidade Praticada** — *what their actions are training in them*. Tasks done; Quests→**Missões** shipped (skill/challenge types, partial rewards; module-gated since 2026-08-28); **Dedicação** (XP) has windowed reads (period selector + 6-axis XP hex + per-dim cards whose bars share the hex's normalization; expanded cards show a trend sparkline); **Momentum is DORMANT** (2026-08-28, migration `20260828000001`): the 30-day decayed bonus (cap +25%) is no longer applied by `complete_task`/`complete_template` — XP = pure `base_xp_for_stars` — and the client UI/API were removed. Data and the `momentum_by_*` RPCs stay; re-enabling is a new migration restoring the `20260514000002` function bodies. It replaced the old `streak_multiplier` — do NOT re-add streak on top.
3. **Identidade Desejada** — *who they want to become*. Skills done (module-gated); **Metas** is a full board (`/goals`, a filter lens over the shared quest table — kind ≠ `accumulate_sub_stars`), with its own module key, deliberately NOT merged into Missões.

**Phase 1 (current) — fundação + polimento without new big features:**

| # | Item | Status |
|---|---|---|
| 1 | Rewrite CLAUDE.md to reflect V2 state | ✅ (kept current; last refresh 2026-07-01) |
| 2 | Audit system/personal pattern; add `released_at`/`version` to template tables | ✅ shipped |
| 3 | Nav refactor — Profile → Settings, Learning tab, History inside Tasks | ✅ shipped |
| 4 | PT/EN audit + new glossary (Dedicação, Momentum, the 3 pillars) | ✅ shipped (#251/#252, 969 keys) |
| 5 | Skills CRUD polishing | 🟢 mostly — i18n gaps on Skills tab + pillar panel closed (#260); a few `skill/[id]` detail strings still hardcoded |
| 6 | Rewards visual polish | ✅ shipped (Vault redesign, editable cards, drag-reorder, Buy/Sell modals, celebration) |
| 7 | Transversal UI bugs (scroll behind fixed buttons) | 🟢 audited 2026-07-01 — the form modals already reserve `space[10]`; self-assessment is the one borderline case (deferred) |

**Phase 2+** — Missões completo, **Metas** CRUD (do preview → full), Onboarding recalibrável por categoria via Settings, Learning content contínuo, Hero/Avatar exploration, Insights, Social.

**Brand**: the product brand is now **Perceva** (PercevaGlyph, Vault rewards, Iris identity). Identifiers are mid-migration. **Already renamed to Perceva:** Android `package` = **`perceva.app`** (in #275, to match Play Console); the **GitHub repo** = **`andrlut/perceva`** (renamed 2026-07-21 — GitHub 301-redirects the old `andrlut/rpgtasks` URL, so pre-existing clones/remotes keep working); the **root `package.json` `name`** = **`perceva`**. **Still internal `rpgtasks` (final-polish, gate nothing):** Expo `slug`, iOS `bundleIdentifier` `com.andrlut.rpgtasks`, deep-link `rpgtasks://`, EAS project `rpgtasks`, and the `@rpgtasks/shared` workspace scope. The Android package is load-bearing (must match Play Console). **The deep-link scheme is independent of the package** — changing `rpgtasks://` would require re-pointing Supabase Auth → URL Configuration; and renaming `@rpgtasks/shared` would touch imports across the whole app, so both are left alone deliberately.

- **Claude Code project label** (why the app's sidebar shows the project name it does): derived from the **git repo name** and/or the **root `package.json` `name`** — *not* the folder basename (it survived the `RPG`→`Perceva` folder rename untouched). Both now read `perceva`, so a fresh clone shows **Perceva**. If a contributor (e.g. Artur) still sees **`rpgtasks`** on an existing checkout: run `git remote set-url origin https://github.com/andrlut/perceva.git`, confirm the root `package.json` `name` is `perceva`, then reload/restart the Claude Code app so it re-reads the project name.

### V3 status snapshot (updated 2026-07-01)

Much of what earlier docs list as "pending" has **shipped to production** — don't re-investigate from scratch:

- **Perceva rebrand**, V3 **Today Hub** home, **Eu** tab (3-pillar switcher), **Learning** feed (Netflix-style carousel + publisher infra + 6 learning sub-agents in `.claude/agents/`), **Missões** (quest v3), **Vault** rewards.
- **Menu v2** (2026-12-01, atrás de `NAV_V2_ENABLED` em `app/lib/nav.ts`, kill-switch por OTA): a barra tem 4 abas, **Práticas · Perfil · Aprender · Módulos**. **A aba "Eu" passou a se chamar "Perfil"** no rótulo (pedido do dono, 01/12; a rota segue `character`, a chave segue `tabs.hero`, e a tela `/perfil` virou "Perfil completo"); docs e comentários antigos que dizem "aba Eu" falam dela. **Recompensas e Ajustes continuam ROTAS dentro de `(tabs)`** (`/(tabs)/rewards`, `/(tabs)/profile`: mesmos caminhos, mesmos deep links, mesma folga da barra), só saem do DESENHO. Por isso a `BottomNavBar` não usa mais `state.routes` nem `state.index` direto: desenha `NAV_VISIBLE_TABS` e acende `navActiveTab(rota)` (Recompensas acende Módulos; Ajustes não acende nada). O `backBehavior` das abas NÃO mudou (o voltar do Android segue indo pra Práticas e, de lá, saindo do app; `history` foi testado e descartado porque faria o voltar percorrer toda aba visitada, Ajustes inclusive). O "voltar" desenhado em Recompensas e Ajustes vai pra aba onde o atalho foi tocado, guardada em memória por `rememberNavOrigin`/`navBackHref`. **Portas:** engrenagem ao lado do (i) nas 4 telas (`ScreenGearButton` → Ajustes), pílula dourada na linha 2 de Práticas (`RewardsPill` → Recompensas; mostra o SALDO, que antes só existia dentro de Recompensas, mais o `+N` do dia, no lugar do número solto de moedas do dia; escreve a palavra "Recompensas" com saldo zero ou tranca, que é o caso de quem chega pelo panfleto da Paker ("pegar em Recompensas"); com cupom de parceria por pegar mostra um ponto dourado e abre direto em Parcerias) e a aba **Módulos** (`(tabs)/modules.tsx` + `components/hub/`): "em cartaz" (escolha em `components/hub/spotlight.ts`, nesta ordem: cupom de parceria por pegar → Autoavaliação enquanto a aba Perfil está trancada → Resumo da semana pra conta com 7 dias ou mais → Tutorial e vídeos; campanha nova entra com uma linha ali), Recompensas, Sua IA (`/sua-ia`, a casa da IA; o bloco de Ajustes › Sua IA continua), Juntos como "em breve" e um cartão por chave do `MODULE_REGISTRY`. No cartão, **toque liga** (Premium) ou abre a prévia que leva ao paywall (free); **desligar continua em Ajustes › Módulos**, e cartão desligado nunca abre a rota do módulo (o gate devolve pra Home sem aviso). A aba Módulos **não tem tranca nem vídeo de porta** (uma chave nova de tranca nasceria fechada pra conta antiga, `lib/unlock/store.ts`). **Tutorial obrigatório:** o passo 1 do módulo `settings` mira o id `tab.profile`, que agora é publicado pela ENGRENAGEM de Práticas (`<ScreenGearButton tourTarget />` no `TodayHeader`), não mais pela barra; texto em `tour.settings.step1v2`. Mexeu no topo de Práticas → testar o primeiro acesso com conta nova (o passo não tem pular). Mede com `nav_open` (dest, from); os atalhos pra Recompensas e Ajustes seguem alimentando `tab_first_open`. `useSetModule` agora roda uma escrita por vez (`scope`) e desfaz só a própria chave, porque na aba Módulos é natural tocar vários cartões em sequência. **Fica velho até regravar:** os 12 vídeos (4 portas × 2 idiomas + Vitrine) mostram a barra de 5 abas e o topo antigo (`tools/video/src/tutorial/screens/chrome.tsx`). Decisões e mockups: página "Novo menu Perceva" (artifact `DaoBt8tvrrvs7oZQmsaDmr`). **O kill-switch não devolve o app exatamente ao que era:** com `NAV_V2_ENABLED=false` voltam as 5 abas, mas ficam o rótulo "Perfil", a tela `/sua-ia`, o `scope` do `useSetModule` e a invalidação de `aiKeys.access()` depois da compra. Ele serve pra recuar a barra, não pra publicar só o que veio antes.
- **Carta pra 2027** (2026-12-01, campanha de fim de ano; regras e calendário em `app/lib/letter.ts`): a pessoa guarda até **3 desejos** pro ano que vem, **um por área**, escritos ou ditados (ditado do aparelho, `useDictation`, grátis e sem a IA do Perceva; o áudio não vem pro Perceva, mas o serviço de voz do celular pode mandá-lo pros próprios servidores, e o texto da tela diz isso); cada desejo ganha o **primeiro passo**, uma prática do CATÁLOGO da área, adotada de verdade ao guardar (prática que a pessoa já tem não é clonada de novo); a carta fica "lacrada" até 31/12/2027 e a pessoa chama **uma testemunha** (texto + link `perceva.app/2027` pelo compartilhar do celular). Rota `/carta` (3 passos, os pontos do cabeçalho contam) e `/carta-cartao` (o cartão 9:16 feito pra PRINT; tocar no cartão esconde os botões. No binário que tem `react-native-view-shot` + `expo-sharing`, da 1.5.0 em diante, aparece também **Compartilhar imagem**: PNG só da view do cartão, aberto no compartilhar do celular, `lib/shareImage.ts`, guardado como `lib/speech.ts`, evento `letter_card_image_shared`; sem os dois nativos a tela é a de antes). **Regra que manda em tudo: quem vê de fora vê a ação, nunca o desejo.** O texto do desejo é privado NO APP (os textos dizem "No app, só você lê": a RLS protege no app, mas no banco é texto comum) (`year_letter`, migration `20261201000002`, RLS self, sem update, versionada como `life_vision`; nenhuma função lê a tabela, nada vai pro MCP); o cartão e o convite saem de UM lugar só, `components/letter/useLetterPublic`, que só lê as áreas e o título da prática do catálogo (`wish_N_template`), nunca texto digitado. **Calendário** (chaves de dia LOCAIS): até 19/12 nenhuma porta aparece no app da loja, mas a rota já funciona (o dono grava a dele antes; build de desenvolvimento mostra as portas cedo, `__DEV__`); 20/12 a 31/01 as portas ficam de pé (`LetterHomeCard` no topo de Hoje, dispensável; "em cartaz", primeiro candidato em `components/hub/spotlight.ts`; cartão em Módulos › Sempre com você); de 01/02 em diante escrever fecha e só quem tem carta mantém o cartão em Módulos (reler, chamar a testemunha, apagar). `letterDoors(hasLetter)` decide as portas; `LETTER_ENABLED` é o kill-switch por OTA. **Avisos de volta**: 4 notificações locais com id próprio (1º/1, 1º/2, 1º/7 e 31/12/2027, 09:00, rota `/carta`), armadas dentro do `setupNotifications` (`letterReturns`) só pra quem tem carta e notificação ligada. Como o setup apaga tudo antes de rearmar, "ainda não sei se tem carta" nunca pode virar "não tem": `useLetterReturns` usa a resposta do servidor, senão uma anotação no aparelho por id de conta (só QUE existe carta, nunca o texto), senão segura o setup; assim abrir sem internet não derruba os avisos. A abertura do app só procura a carta dentro da janela (`letterReturnsWindow`: nada antes de 20/12 no app da loja, nada depois de 31/12/2027). **Armadilha que já mordeu:** `useNotificationsSetup` roda ACIMA do `QueryClientProvider` (o RootLayout é quem monta o provider), então qualquer `useQuery` ali precisa receber o client por argumento (`useYearLetter(year, enabled, queryClient)`); sem isso o app cai na abertura, e tsc e lint não pegam. Eventos `letter_*` em `lib/analytics` (só contagens, nunca texto nem área). A leitura da carta leva o id da conta na chave do cache (`useAuthUserId`, `lib/auth/user-id.ts`: uma assinatura só pro app, legível também acima do provider). **Fora desta leva:** a IA que organiza a fala em 3 desejos (Premium, 1 crédito: ação nova na `perceva-ai`, com aceite), a página `perceva.app/2027` (repo do site), o atalho pós-cadastro pra quem chega pelo link (`setAfterOnboarding`) e a devolução de julho/dezembro.
- **Calendário v3** (2026-08-24): as três telas de histórico viraram **uma**. `/history` é agora um calendário com **frentes** comutáveis (Rotina / Humor / Vault) e um **funil flutuante**. O modelo, que vale entender antes de mexer: **o filtro escolhe os DIAS; a frente escolhe o que mostrar deles** — daí as leituras cruzadas ("o que resgatei nos dias ótimos"). Dias fora do filtro atenuam a 22%, nunca somem, e a célula tem geometria fixa nas três frentes, então trocar de chip re-tinge um mês já em cache. Código em `app/lib/calendar/` (filters/intensity/paint/store), `app/lib/api/calendar.ts` (um feed, 4 reads em paralelo) e `app/components/calendar/`. **`/dedicacao-history` virou redirect** (heatmap → frente Rotina, filtros → funil, log → visão Lista, per-dim → Resumo do mês; `granularity`/`offset` caem porque período virou navegação). **`/insights` segue tela própria** — correlação lê janela móvel de 90 dias, outra pergunta — acessível pela frente Humor. Deletados: `DayHeatmap`, `MonthHeatmap`, `CompletionLog`, `HistoryFilters`, `HistoryLensTabs`, `lib/api/dedicacaoHistory.ts`. **A rampa violeta de intensidade é resultado validado, não gosto**: N3 é `#6F51F0` e não o `brand.violet` — `#7B5CFF` mede 4.36:1 contra branco *e* contra `bg.deep`, a única luminosidade onde nenhuma tinta passa em WCAG. Rode o validador antes de tocar em qualquer degrau.
- **Simplificação via chaves** (2026-08-28): núcleo simples por padrão, poder por módulo. `profile.modules` (jsonb) + **`MODULE_REGISTRY`** em `app/lib/modules.ts` — 4 chaves, **todas default OFF**: `missoes`, `metas` (cada board de quest tem chave PRÓPRIA — fusão descartada de propósito), `semana`, `skills`. Ajustes → Módulos mapeia do registry (i18n `profile.modules.{key}`/`{key}Desc`). Gates: `useRequireModule` (rota, fail-closed) / `useRequireAnyModule` (superfícies compartilhadas: quest-create, quest-detail); strips da Home se auto-gateiam estilo WeekStrip; queries recebem o gate no `enabled` (e `refetch()` IGNORA `enabled` — sempre guardar refetches manuais); tour **M3 auto-pula** com `missoes` off (efeito na Home, guardado por `character.data != null` pra não comer o M3 antes do profile carregar); co-gate: `/goals` filtra templates `reach_skill_value` quando `skills` off. **Eu = um painel por pilar** (Avaliação · Dedicação · Norte; Caminho reaparece sob o Norte quando metas/skills ligam); Autoconhecimento mora em `/perfil`. Off = invisibilidade, nunca deleção. **Módulos são Premium desde 2026-10-13** (revoga o antigo "módulo ⊥ premium"): free lê todo módulo como OFF no `useModules` (e no MCP `get_profile_summary.modules`), as flags guardadas ficam intactas, e o switch em Ajustes abre `/premium?source=modules`. **Exceção desde a 1.5.0: `conectividades` é GRÁTIS** (`ModuleDef.premium:false` → `MODULE_NEEDS_PREMIUM`; free lê o valor guardado dele, e o card/switch não abre o paywall), por causa das regras da Apple 4.10 (não monetizar a Screen Time API) e 5.1.1(ii) (função paga não pode depender de dado de saúde).
- **Conectividades (build 1.5.0, branch `feat/conectividades`, PR em rascunho até o corte)**: módulo `conectividades` (default OFF, grátis) em `/conectividades` (+ `-conectar` = aceite por fonte, `-apps` = escolher apps). Fontes: **saúde** (sono, exercício, passos) via Health Connect no Android (`react-native-health-connect` 4.1.3 SEM o plugin dela: a tela de privacidade e o alias moram no módulo local `modules/perceva-connect`) e HealthKit no iPhone (`@kingstinct/react-native-healthkit` 16.2.0 + nitro 0.37.2, `background:false`); **tempo de tela** no Android por UsageStats no mesmo módulo local (Kotlin; cache dos dias fechados em `noBackupFilesDir`, nunca hoje) e no iPhone por DeviceActivityReport (`modules/perceva-screen-time` + `targets/screen-time-report`, patch do `@bacons/apple-targets` 4.0.7) **atrás da chave de build `PERCEVA_SCREEN_TIME_IOS`** (desligada em todo perfil de aparelho até a Apple aprovar o Family Controls Distribution; o perfil `development-screentime` é simulador, só compila). No iPhone os minutos NUNCA chegam ao JS (sandbox da Apple). **Os dados ficam no celular**: o servidor só guarda o recibo do aceite LGPD por escopo (`connect_consent`, RPCs `connect_consent_grant/revoke`, migration `20261207000001`, já aplicada); analytics só `connect_on/off` com `{source}` (+ `app_version`/`os` do envelope do `track`). Nativo atrás de `requireOptionalNativeModule`/TurboModuleRegistry: Expo Go, web e binário antigo leem `notInBuild`. Kill-switches OTA em `lib/connect/flags.ts`. No iPhone saúde negada é invisível: nunca desenhar 0. Fase 2 (agregados no servidor pra IA) pede aceite NOVO e formulários das lojas atualizados.
- **Gerenciar = uma tela por entidade, mesmo chassi** (2026-09-22): `/tasks` (práticas) e `/rewards-manage` (recompensas) são a superfície de CURADORIA — criar, adotar do catálogo (aba Sugeridas), editar (toque na linha), ordenar (alça à direita, `onPressIn={drag}` + `dragHitSlop` confinando o pan à coluna da alça + `resetDrag` via `onAnimValInit`), arquivar/restaurar/apagar (rodapé Arquivadas). Home e Vault são as superfícies de FAZER (concluir / resgatar) e têm UM flutuante só, o **"+" dourado** → a tela Gerenciar da entidade (**todo flutuante primário do app é dourado** desde 2026-11-07; o layout clássico da Home mantém calendário + Todas as práticas). As duas telas Gerenciar são o MESMO chassi, em `app/components/manage/` (ManageTopBar: voltar · título · calendário · busca · (i); ManageDoors: Criar a minha · Escolher sugerida, com o contador do free no canto da porta de criar; ArchivedFooter em cartão; ManageList), cada uma com seu informativo (`components/guide/screens/ManageGuide.tsx`, `tasksHub.help.*` / `rewardsHub.help.*`). Não existe mais cartão "Nova prática/recompensa" no fim das listas nem da loja: a porta é o caminho. **Gotcha**: `DraggableFlatList` sob conteúdo fixo precisa de `containerStyle={{flex:1}}` (o Animated.View externo dela não tem flex e cresce além da tela — o fim da lista ficava inalcançável). O catálogo de recompensas saiu da Vault ("Inspiração") e mora em Gerenciar › Sugeridas; o estado vazio da Vault aponta pra lá. Gotchas registrados na memória: `draggable-flatlist-reset` e `sheet-scroll-pressable`.
- **Resgate = uso, sem Banco** (2026-09-23, migration `20260923000001`): recompensa segue a dinâmica das práticas. Resgatar na Vault paga e vale NA HORA (uma linha em `reward_redemption`, `used_at = redeemed_at`); não existe mais guardar pra depois, nem `use`/`sell`/`unuse`. Olhar pra trás é no **calendário** (frente Vault, `/history?front=vault`): o painel do dia lista os resgates com **desfazer** (`undo_reward_redemption`, estorna `cost_paid`) e tem **"Resgatar neste dia"** (`RedeemPickerSheet` → `BuyConfirmModal` → `redeem_reward_n` com `p_at` = meio-dia local do dia, paga com o saldo de HOJE). **Resgates** (`/rewards-history`) era o razão plano (segurar = desfazer); desde 2026-11-07 o relógio de Gerenciar virou o calendário (frente Vault, que tem a visão Lista) e a rota ficou registrada mas SEM entrada — candidata a remoção. O lugar canônico de ler esse histórico é o calendário. A celebração pós-resgate tem "Desfazer" (desfaz exatamente os ids criados). O feed do calendário voltou a 3 leituras (a 4ª, por `used_at`, duplicaria cada linha); `CalendarRedemption` perdeu `kind`. Telas/RPCs apagados: `rewards-bank`, VaultBankCard/ActionSheet, Sell/Use/UnuseConfirmModal. MCP `get_rewards` 0.4.6 sem `banked`.
- **Notifications** (`app/lib/notifications/`): Daily Brief (08:00 default) + 12:30 Checkpoint. Boot-order bug fixed 2026-07-01 (checkpoint is now armed for *tomorrow* and re-armed per open). Native module needs an `eas build` to activate (OTA can't).
- **XP curve**: stars are **linear — 10 XP per star** (10/20/30/40/50, migration `20260927000005`; before: 10/20/35/55/80, and 5/15/40/100/250 before that). Server `base_xp_for_stars` ↔ client `REWARD_BY_DIFFICULTY` in `xp.ts`, kept in lockstep; coins = XP × the practice's coin multiplier. Level curve is flat-linear `(level-1)×100` (2026-07-01, client-only `xp.ts`).
- **Premium — P1 conversion layer shipped** (P1.1 in cloud, migration `20260707000001`): `profile.subscription_tier` (`free`/`premium`, default free; `lock_subscription_tier` trigger blocks self-grant; granted manually via Studio). Client layer in `app/lib/premium/` (`useIsPremium`, instrument gates, `FREE_LIMITS` = 10 tasks / 5 rewards / 3 skills / 3 quests — **the 10 counts only custom practices**: catalog adoptions are unlimited since `20260925000001` (only `start_task_from_template` may set `task.template_id`; unlinking an active catalog practice re-runs the cap), teaser + limit-modal stores) + hosts in `app/components/premium/` + paywall route `/premium?source=…`. Free limits are **enforced server-side**: `BEFORE INSERT` triggers on task/reward/skill/quest raise `free_limit_reached` (hint `free_limit`); a `psych_session` trigger gates the 4 deep instruments (`PREMIUM_INSTRUMENT_IDS` — Avaliação stays free). **Payment: decisão 2026-08-18 — RevenueCat entra no v1** (preço público no site: R$ 14,90/mês, R$ 99,90/ano; lojas declaram IAP no IARC/Data Safety). `PURCHASES_ENABLED=true` — RevenueCat AO VIVO nas duas lojas desde 2026-09/10 (Android goog_, iOS appl_; webhook revenuecat-webhook com premium_source). `PREMIUM_LEARN_ENABLED=true` desde 2026-10-02: gate do Recanto por janela móvel de 30 dias (free = materiais dos últimos 30 dias, mesma régua das "Novidades do mês"; Premium = acervo; lib/premium/learnGate.ts, kill-switch via OTA).
- **Onboarding simples (doc validado com André 19/10)**: analytics mínimo em `lib/analytics` (`track`/`trackOnce` → `public.app_event`, só insert, props ≤ 1 KB; 1ª prática/Avaliação/retenção saem das tabelas que já existem); **trancas progressivas** em `lib/unlock/` — Recompensas, Aprender e Eu nascem trancados (visíveis, cadeado neutro ≠ selo Premium) e destravam por uso (`UNLOCK_TRIGGERS`: 3 práticas → Recompensas; Avaliação → Eu/Percebida; 7 dias → Praticada; ambos → Desejada) ou por "Abrir agora"; toda 1ª abertura passa pela porta animada (`components/unlock/UnlockDoor`, botão após 4 s); **o vídeo da porta só é obrigatório na 1ª abertura** (2026-11-08): a barra de tempo sob o vídeo (`VideoScrubBar`) só volta pro já visto; rever é livre e fechável em `/door-video` (pausa no toque, barra arrasta pra qualquer ponto), aberto pelo **círculo dourado de play, 1º no cabeçalho do (i)** das 4 abas (`InfoSheet` prop `video`) e por Ajustes › **Tutorial e vídeos** (`/tour-replay`, seção Vídeos das telas — o antigo "Rever as portas das abas" saiu); contas anteriores a `GATES_SINCE` recebem tudo aberto (ajustar pra data do promote); kill-switch `UNLOCK_GATES_ENABLED`. **Fase 2 (2026-11)**: o tour guiado M2–M6 e a tela `wrap` foram APAGADOS (lib/tour/m[2456]Steps, app/tour/wrap); sobram `settings` (3 passos obrigatórios) e `M1` reduzido a UM passo (marcar a primeira prática — id mantido pra quem já fez/pulou o tour antigo não ver de novo); a intro perdeu a escolha "tour" (fica práticas × autoavaliação); telas sem porta ganham dica de primeira abertura (`components/guide/ScreenTip`, AsyncStorage `rpgtasks.tips.v1.<uid>.<tela>`, i18n `tips.*`); o pacote inicial abre com a animação das 6 áreas → 12 subs (`components/tour/intro/AreasReveal`); **card do Recanto no Hoje** (`components/unlock/RecantoCard`, ideia fixa `RECANTO_CARD_IDEA` = summary-atomic-habits/voto-na-identidade; abrir destrava Aprender) e humor só a partir do dia 2 (`lib/unlock/useFirstDay`); **Práticas = uma aba com duas páginas Hoje | Todas** (`BucketTabsV2` sob o cabeçalho, swipe no topo troca a página — os dias andam pelas setas; toque na data abre o calendário; pílula "Hoje" volta pra hoje), corpo de Todas em `components/practices/AllPracticesBody` (a rota /all-practices sobrevive só pro calendário), **um único FAB "+"** → `/tasks` virou a tela intermediária com duas portas (Criar a minha · Escolher sugerida) sobre a lista reordenável. Missões/Metas/Habilidades ficam escondidos atrás do toggle (veto do André à remoção).
- **Onboarding v2** (2026-09-25): no pre-login slides. After login, `/tour/intro` (7 pages: the 3 pillars, Dedicação/stars, coins, "tour ou pular") — **since 2026-11-08 it opens with the app overview video** (`components/tour/intro/IntroVideoStage`: the site's Vitrine in its in-app cut, `learning-media doors/overview.<lang>.r1`, rendered by `tools/video/scripts/vitrine.mjs render --app`; plays on its own, muted, with the time bar; "Pular" or the end → the last page, the choice; a video that can't play → the slides from page 0; kill-switch `INTRO_VIDEO_ENABLED`; also the first row of Ajustes › Tutorial e vídeos) → `/tour/pack` (starter pack: 12 catalog practices, one per sub-area, ≈300 Dedicação, no quota — `app/lib/tour/starterPack.ts`) → **`settings` help module, MANDATORY for every first run whatever the intro choice** (Ajustes tab → "Refazer tutorial" card → "Conecte gratuitamente a sua IA" card; no skip links, outside `GUIDED_MODULES`; pre-existing installs are stamped completed by `migrateLegacy`) → the one guided step M1 (mark the first practice done; M2–M6 and wrap deleted 2026-11, see "Onboarding simples" above). Ajustes opens with three same-shape cards: Premium (never spotlighted — no paywall first), Tutorial, Sua IA. State in `app/lib/tour/store.ts`: the AuthGate re-opens the first unanswered route module (intro/pack) on every boot; `replayModule` uses an in-memory `replaying` slot instead of rewriting other statuses; Home mounts carry `rewindOnFocus` (back-out healing). Ajustes › **Refazer tutorial** → `/tour-replay` (full redo + per-module). Decisions and the first-user feedback behind it: memory `project_onboarding-v2`.
- **Perceva MCP** (2026-08-11): remote MCP server para o claude.ai pessoal do usuário. Edge Function `perceva-mcp` (Streamable HTTP, deploy SEMPRE com `--no-verify-jwt`) + 7 RPCs read-only `mcp_*` (migrations `20260811000003/4`, SECURITY INVOKER — RLS é a fronteira) + **Supabase Auth OAuth 2.1 Server (beta) habilitado** (DCR OFF; client "Claude" pré-registrado, client_id `e89d46ae-194b-4318-9320-415bcbf84950`, redirect `https://claude.ai/api/mcp/auth_callback`). Página de consentimento em GitHub Pages (`gh-pages` branch → `https://andrlut.github.io/perceva/oauth-consent/`; fonte da verdade em `web/oauth-consent/index.html` no main — pra atualizar, copie pro branch `gh-pages`). `site_url` do Auth mudou para `https://andrlut.github.io/perceva` (era o deep link; ok porque e-mails usam `{{ .Token }}`). Conectar: claude.ai → Settings → Connectors → Add custom connector → URL `https://uneqnpyzevosznwkmvvo.supabase.co/functions/v1/perceva-mcp` (+ Client ID acima em Advanced).
  - **Leva 1 de expansão (2026-09-01)**: +2 tools e `get_profile_summary` v2, **zero SQL** (tudo PostgREST + JS na function). `get_day_plan` (date OU from/to) é a única tool prospectiva — porta o predicado `isOpenOnDay` de `app/lib/recurrence.ts` **verbatim** (com getters UTC, pra não depender do fuso do runtime) e responde "o que falta hoje" + "quantos dias fechei" (DaySeal, que só existia no client); a única divergência deliberada do app é ignorar a prática em dias anteriores ao `created_at` dela. `get_rewards` cobre `reward`/`reward_redemption`, que nenhuma tool tocava: **`days_since_last` + `previous_best_gap_days` + `is_longest_streak_ever`** — é a resposta em DIAS pro uso de recompensa-como-penalidade, e a primeira superfície do produto a ter isso. `get_profile_summary` ganhou `modules` (com MODULE_DEFAULTS aplicados — 4 módulos são default OFF e o MCP mandava abrir tela desligada), `today`/`today_label_pt` no fuso do usuário, `level`/`xp_to_next_level` e `desired_gap` (percebida→desejada por sub). Toda description ganhou uma linha **"quando NÃO usar esta"** (é onde o modelo decide, e o risco real de N tools é sobreposição, não quantidade — teto saudável aqui ~15) e as `instructions` do server ganharam a **lista negativa** do que o MCP não faz.
  - **Escrita (2026-09-01)**: 1 tool `log_mood` — check-in do dia ditado por voz. **Humor é o ÚNICO caminho de escrita seguro pra um LLM** (não toca XP/moeda, é idempotente por dia, é corrigível, e a chave é uma DATA — sem id pra alucinar); `complete_task` e `skill_log` ficam DE FORA de propósito (mintam economia, sem idempotência, sem undo pelo MCP). A tool **não chama a RPC `log_mood`** (a RPC só preserva nota e tags numa chamada SÓ com humor — o registro rápido do app, desde a migration `log_mood_quick_log_keeps_journal`; qualquer chamada com nota ou tags substitui as duas, então uma escrita parcial do modelo apagaria o resto) — o merge é feito na função (read → merge → upsert) sob RLS. Regras embutidas: fuso resolvido com constante `America/Sao_Paulo` (o `current_date` do Postgres é UTC e erraria o dia entre 21h e meia-noite, em silêncio); antes das 04h "hoje" = a noite que acabou; `mood:"unknown"` não escreve e devolve as âncoras (evita o modelo inventar nota); tags casam por slug **ou** label pt/en e as rejeitadas voltam no payload. Policy de delete self em `mood_log` (migration `20260901000001`) é a rede de recuperação — **não** exposta como tool. Análise LGPD do módulo Retrô (Opção A, pendente de implementação): `docs/retro-lgpd-consentimento.md`.
  - **Treino pelo MCP (2026-10-18, 0.5.x)**: `get_idea_training` (o mesmo baralho do Treino do dia — default `scope:"favorites"`, vencidas primeiro — em `learning.ts` → `assembleTraining`) + **segunda escrita**, `log_idea_training` → RPC `train_idea`. Passa na mesma régua do humor: zero economia, uma decisão por ideia por dia local (repetir = no-op), corrigível (errar só traz a ideia amanhã) e a chave precisa já estar na coleção (id inventado falha alto). As instruções mandam a IA dizer SÓ o título, esperar a resposta de cabeça e só então revelar o verso — treino com a resposta à vista é releitura e não se registra.

  - **Setup + Sobre você (2026-11-18, 0.6.0)**: `get_setup_checklist` (leitura: Avaliação, 6 testes, Norte, A vida que eu quero, Sobre você campo a campo, módulos — cada item com `open_in_app`, `needs_premium`/`available`) e a **terceira escrita**, `update_about_me` — só `profile_context` + `profile.profession/about`, em DOIS passos: sem `confirm_code` devolve a prévia (de → para) e um código ligado aos valores e ao estado salvo; grava só com o código de volta, depois do sim. `get_self_knowledge.about_me` lê o Sobre você. Lógica pura em `perceva-mcp/about-me.ts`. supabase-js fixado em `2.119.0` no `deno.json` (o `@2` resolvia pra um storage-js 404 no npm e o bundle falhava).
  - **Práticas, leituras (2026-12-17, 0.7.0)**: etapa 1 do plano "práticas pelo conector e desafio semanal", **zero SQL**. `list_practices` (práticas da pessoa com áreas, estrelas, o que UMA conclusão paga por padrão, só-moedas, medida, origem no catálogo, lembrete; e quantas práticas próprias contam no limite do free) e `get_practice_catalog` (Gerenciar › Sugeridas, filtro por sub ou área, `you_have` = prática ATIVA com aquele `template_id`, o mesmo conjunto que o app desconta). A conta de XP/moedas fica em `perceva-mcp/practices.ts`, espelho de `complete_task` e de `rewardForTaskSubs`. As instruções ganharam o bloco SUGGESTING PRACTICES (1 a 3, catálogo antes de prática própria, começar pequeno, ajustar a pulada antes de criar outra; o que o Claude sabe da rotina fica do lado dele). Concluir e criar seguem no app: a lista negativa não mudou.
  - **Marcar prática pelo chat (2026-12-18, 0.8.0, no ar, migration `20261218000005`)**: etapa 2 do mesmo plano e a **primeira escrita do conector que mexe na economia**, por isso nunca chama o `complete_task` direto. `complete_practice` (1 a 5 práticas, hoje ou até 2 dias atrás) em DOIS passos como o `update_about_me`: sem `confirm_code` só a prévia (dia, XP por área, moedas) e um código ligado aos pares (prática, dia) e ao estado deles (`practices.ts` → `markCode`); grava só com o código de volta. Cada item chama `mcp_complete_task`, que trava a prática, aceita **uma conclusão por dia local** (já feita ou pulada vira `already_done`/`skipped`, o "+1" segue só no app), recusa medida, dia futuro, fora da janela e antes da criação, tem teto de **20 conclusões pelo conector em 24h**, paga só o padrão da prática (sem override) e grava `task_completion.source = mcp` (só as funções escrevem: a tabela só tem policy de leitura). `undo_practice` → `mcp_undo_completion`: só `source = mcp` das últimas 24h, estorna pelo `delete_task_completion`, e **desde a 0.9.1 (migration `20261218000007`) só se o saldo ainda cobre o que a conclusão pagou**; senão responde `spent` e nada muda. O `source` é carimbado DEPOIS do insert, então os gatilhos de insert (a presença) veem `app`: marcar pelo chat conta pra Chama igual ao app, de propósito. Dia passado grava ao meio-dia local. Testes à mão: `supabase/tests/mcp_complete_task.sql` (banco local). **Deploy da 0.8.0 só DEPOIS da migration na cloud**, e só com o aval do André pra abrir escritas que mexem na economia.
  - **Criar prática pelo chat (2026-12-18, 0.9.0, migration `20261218000006`)**: etapa 3 do mesmo plano. `create_practice` em dois passos (prévia com código, depois grava), um modo pra adotar do catálogo (`template_id`, não conta no limite do free) e outro pra prática própria (título, até 3 áreas com estrelas ou só-moedas, recorrência). Tudo passa por `mcp_create_task`, numa transação só: valida com a mesma régua do formulário do app, nunca duplica (`already_have` / `duplicate`), devolve `free_limit` quando o gatilho do limite barra, e tem teto de 3 criações em 24h contado no `mcp_write_log` (kind `create`). A recorrência aceita é diária, semanal COM dias ou mensal com dia; o `target_count` sai do banco. Lembrete fica de fora do conector até a 1.6 (o parâmetro já existe na função). Editar, arquivar e apagar seguem só no app. Teste: `supabase/tests/mcp_create_task.sql`.
- **Créditos de IA (2026-11-25, migration `20261125000001`)**: a IA do app (Edge Function `perceva-ai`: Conte seu dia + Resumo da semana) é benefício do **Premium** contado em créditos. Config em `app_config` `ai`: `credits_per_month` 40 (renovam no dia 1º em America/Sao_Paulo, não acumulam), `credit_cost` `{day_voice: 1, week: 0}` (o Resumo da semana é grátis de propósito: o app gera sozinho na segunda, 1 por semana; feature sem preço gasta 1), **`premium_open`** = o flag que abre pra todo Premium (desligado = só `allow_user_ids`, que segue como override de teste e ganha créditos sem Premium), `enabled` = kill-switch; `open_to_all` e `free_per_month` saíram. Razão em `ai_credit_ledger`, vocabulário que já existia: `monthly` +40 bucket `free` ref `<uid>:<AAAA-MM>` (gravado no 1º gasto do mês), `usage` −custo no bucket que pagou (mês primeiro, depois `paid`), `refund` +custo no MESMO bucket e com a data do gasto (falhou / não entendeu / longo demais), `adjust` ±N, e **`purchase` +N bucket `paid`** (pacotes, ver o item abaixo). Sem crédito a recusa é `rate_month`. `ai_access` devolve `credits_left`/`credits_month`/`credits_paid`/`credit_cost`/`renews_on` (e `used_month`/`per_month` em créditos, pros builds antigos). App: `monthLeft()`/`creditCost()` em `lib/api/ai.ts`; saldo em Ajustes › Sua IA. Tetos que ficam: 6/min, 30/dia, `daily_usd_cap` US$ 2.
- **Webhook do RevenueCat e pacotes de créditos (2026-12-01, migration `20261201000003_ai_credit_purchases`)**: nenhum pacote está à venda. `revenuecat-webhook` = `logic.ts` (todas as regras, sem rede nem banco) + `store.ts` (escritas) + `index.ts` (HTTP). Um Premium manual nunca é sobrescrito nem retirado, e um evento de sandbox grava `premium_source = 'revenuecat_sandbox'` sem mexer no que uma compra real gravou (o mesmo webhook recebe Production + Sandbox). `NON_RENEWING_PURCHASE` só dá Premium com `premium` explícito em `entitlement_ids`. Pacotes = consumíveis `perceva_credits_*` SEM entitlement, desviados antes de qualquer regra de Premium: o valor sai só de `CREDIT_PACKS` em `logic.ts` (**vazia**; mudar exige deploy). Em sandbox, só recebe quem está em `app_config.ai.sandbox_user_ids` (**vazia**; não é a `allow_user_ids`; incluir quem testa e a conta da revisão da Apple). O reembolso tira só o que sobrou daquele pacote (detalhes na migration); `REFUND_REVERSED` só vai pro log e os créditos voltam à mão. Deploy com `--no-verify-jwt`, DEPOIS da migration. Testes: `deno test` na pasta da função (roda no CI) e `supabase/tests/ai_credit_purchase.sql` (banco local, à mão). **Antes de qualquer pacote poder ser comprado na loja** (mesmo fora da tabela): fechar a checagem do TRANSFER, com o André.
- **Conte seu dia em dia passado (2026-11-30)**: a porta (`DayVoiceEntry dateKey`) aparece no cartão de humor de qualquer dia que não seja futuro (Home, painel do calendário, check-in) e abre `/day-voice?date=YYYY-MM-DD`. O dia fica fixo quando a tela abre e a data aparece embaixo do título. O app manda `date` só quando é dia passado; a `perceva-ai` lê as práticas, o humor e a nota **daquele dia**, e data inválida ou futura vira `bad_date` antes de gastar crédito (nunca cai pra hoje). O Registrar grava tudo no dia: conclusões ao meio-dia, pulos e humor com a data. Liga/desliga = o aceite em Ajustes › Sua IA (a chave `contedia` saiu dos módulos na #608).
- **Sobre você (2026-11-18, frente 2 do perfil completo)**: card em `/perfil` logo abaixo do Emblema (`components/perfil/SobreVoceCard`, "X de 7") + editor `/sobre-voce?field=…`; saiu do Personalizar. 7 campos opcionais: `profession`/`about` em `profile` e o resto em **`profile_context`** (migration `20261118000002`, 1 linha por pessoa, colunas tipadas com listas fechadas espelhadas em `lib/api/aboutMe.ts` e `perceva-mcp/about-me.ts`, RLS self, carimbos do servidor). Lido pelo conector e pelo Conte seu dia (perceva-ai, após o aceite). "Completar com a IA" = botão `about` da ponte (`claudeBridge`); sem o atalho ligado abre /conector.
- **Denúncia, exclusão e aceite v4 da IA (2026-12-01, migration `20261201000001`)**: **Denunciar** (`components/ai/AiReportAction`, dentro do app, sem campo de texto) aparece no rascunho do Conte seu dia e no Resumo da semana. A RPC `ai_report_create(motivo, pedido | semana)` só aceita pedido da própria conta que deu certo e grava em `ai_report` motivo, função, código do pedido, data e conta. **Nunca copia texto, mas não é anônima**: no Resumo, o código é o mesmo `week_insight.ref` das observações salvas, até a pessoa apagar. O app não lê a tabela, e a tarefa diária `ai-report-purge` (1ª do **pg_cron** no banco) apaga depois de 180 dias. **Apagar** no Resumo usa a policy de delete da própria pessoa, e a semana não volta: a trava fica no razão (`week_done`). No app, `useWeekInsight` devolve um estado só, `ready | deleted | none`, e erro de leitura nunca gera sozinho; quem saiu do Premium ainda lê e apaga o que já tem. **Aceite**: o texto de `AiConsent` tem que bater com `buildUserMessage`/`buildProfileBlock` (logic.ts) e `buildWeekMessage` (week.ts); mudou um, muda o outro, os (i), a política e os formulários. `AI_CONSENT_VERSION` = 4 e o servidor segue exigindo 2. **Ordem: política e formulários → merge → promote → esperar as versões em uso → subir `consent_version`** (o promote leva todo o main; subir antes trava novos aceites com `outdated`). Testes manuais: `supabase/tests/ai_report.sql` (só banco local) e `perceva-ai/week_test.ts` (Deno).
- **Recanto em ideias (2026-09-07, Fases 0–1)**: a unidade de consumo do Learning passa a ser a **ideia** (1–5 por material: título-gancho ≤48, afirmação ≤140, texto 100–180 palavras, 1 imagem 4:5 sem texto, 1–3 fontes, vídeo do Notebook PT/EN quando houver). `learning_material.ideas jsonb` + `idea_count` gerado; coleta em `learning_idea_collect` via RPC `collect_idea(slug, idea_id)` (idempotente, sem delete por desenho); **`mark_material_read` tem dois ramos**: sem ideias = legado byte a byte (`5 + 5×subs`, XP por dimensão), com ideias = `10 + 2×ideias` genérico em `total_xp`/`coins` (espelho no client: `app/lib/learningXp.ts`). View `learning_idea_public` alimenta Explorar/Minhas ideias/MCP. **Estilo novo roda em paralelo**: `ideas != null` → `IdeasMaterialScreen` + `/idea/[slug]?idea=n` (virar o card no fim da ideia = absorver; único lugar que chama a RPC) + `/collection`; sem `ideas` → `MaterialMediaScreen` intocado. Materiais com ideias saem do deck legado do Explorar (`reels.ts`). Pipeline: agente `learning-idea-cutter` → `learning-drops/ideas-specs/<slug>.json` (aprovação humana do texto) → `learning-drops/media-specs/<slug>.json` → `generate.mjs --only ideas` → upload com cache imutável → `emit-migration.mjs --videos` → `/db-migration`. `lint.mjs --ideas`. Pilotos no ar: `summary-antifragile` (4), `catch-up-sleep-weekend` (3), `glossary-play` (3). **Fase 3 (2026-09-10)**: publisher "ideias primeiro" no ar (cron dom/qua), Explorar mistura um card nativo por ideia com os reels legados, MCP `get_learning_ideas` (0.4.x, com `favorite`/`reviewed`), runner do Notebook (`.claude/agents/learning-notebook-runner.md`, tarefa local `learning-notebook-runner-cron` ter/sex 11:00, teto 6) validado: vídeo Curta por ideia com fonte restrita + deep dive Padrão, `tools/content-media/video.mjs` corta o cartão final. **Minhas ideias = pilha de revisão (2026-09-11)**: o absorvido entra numa fila (`learning_idea_collect.reviewed_at/favorite`, RPC `review_idea`), o leitor arrasta pra direita (favorita) ou esquerda (solta); a grade mostra favoritas; a lâmpada do Recanto conta pendentes; cards fora do material levam o título do material como kicker; regra editorial: da ideia 2 em diante o título nomeia o assunto (lint WARN `idea_title_no_context`). **Backfill concluído (2026-09-11, #411)**: os 31 legados viraram ideias (94 ideias, imagens 4:5, 8 vídeos existentes na ideia 1) — o catálogo inteiro (35 materiais, 107 ideias) está no modelo novo; `MaterialMediaScreen`, infográficos e reels assados só sobrevivem como código legado até a Fase 4 (remoção). A fila do runner do Notebook cresceu (~190 vídeos + deep dives faltantes): a cadência ter/sex com teto 6 leva meses — subir teto/frequência é decisão do André. Desenho fechado em `~/.claude/plans/eu-estudei-bastante-esse-cheeky-bear.md`.
- **Treino de ideias (2026-10-18, migrations `20261018000003`/`000004`)**: substituiu o "Estudar favoritas" (`/idea-study` → **`/idea-train`**). As **favoritas** entram num treino espaçado no dia SEGUINTE ao que foram guardadas (quem carimba é o servidor: `review_idea` ganhou `p_today` e grava `train_due` = dia + 1 ao favoritar; `train_idea` só treina favoritas): o card mostra imagem + título, a pessoa **pensa** na resposta (sem falar nem digitar; tocar no primeiro segundo não vira, pede a tentativa), vira e marca "Lembrei"/"Não lembrei". A agenda é do servidor (`train_idea`, colunas `train_box`/`train_due`/`trained_on` em `learning_idea_collect`, select por coluna): acertou → 3, 7, 21 dias, e com 3 acertos fica **firme** (a cada 60); errou → amanhã; **só a primeira resposta do dia mexe na agenda** (o card errado volta no fim da sessão até 2 vezes, só no client). 5 por sessão + "Mais 5". Zero XP/moedas. **Treinar é livre (2026-10-18, pedido do André):** o baralho é TODA favorita, a data só ORDENA — respondidas hoje por último, depois `train_due` (as que vencem hoje lideram), slug, ordinal; card que não venceu aparece como "extra" e o servidor garante que treinar antes não estraga a agenda. "N hoje" = vencidas. **Abre com 5 favoritas** (`TRAIN_MIN_FAVORITES`): abaixo disso a tela mostra o progresso (2 de 5) e o caminho — Revisar (pilha pendente) → Explorar (ideias abertas não absorvidas) → no free sem nada aberto, convite pro Premium (`/premium?source=learn`). **Premium**: treinar é de todos; favorita de material que saiu da janela de 30 dias do free continua treinável (o que a pessoa guardou é dela); o limite do free é a montante (menos ideias pra favoritar — 8 abertas em 2026-10-18 contra 99 no acervo). Leitura do baralho no client: `app/lib/ideaTraining.ts` (mesma regra e comparador do `assembleTraining` do MCP). Entradas (sempre visíveis, mesmo abaixo de 5 favoritas — é como a pessoa descobre o treino): tile **Treinar** ao lado do Explorar (os dois no mesmo chassi `components/learning/EntryTile`, compactos — a aba é dos materiais) e faixa dourada "Treino do dia" em Minhas ideias. Botão de IA `train` no topo do treino (ver Perceva MCP). Cortados de propósito na proposta: quiz com lacuna (pedia autoria por ideia e deu a mesma sensação), jogo da memória, V/F, algoritmo tipo Anki.

**Live content lever**: periodic drops of new system templates (and promoting popular user-created entities to system) are explicit retention bets. The system/personal split makes this cheap; the schema audit in Phase 1 includes prep (`released_at`/`version`).

---

## Stack

- **Mobile**: React Native + Expo SDK 54, TypeScript strict, Expo Router (file-based)
- **State**: TanStack Query (server) + Zustand (UI/local)
- **i18n**: `i18n-js` (NOT `i18next` — no `react-i18next`, no `TFunction` type); `useT()` from `app/lib/i18n` returns `{ t, locale }`. Locale split: `pt-BR` (default) + `en-US`. Catalog tables carry `_pt` columns; client picks column by app locale.
- **Backend**: Supabase — Postgres 17 + Auth + Edge Functions, project ref `uneqnpyzevosznwkmvvo`
- **Tooling**: pnpm workspaces, GitHub Actions CI, EAS Build for APKs, EAS Update for OTA
- **Icons**: `@expo/vector-icons` (Ionicons)
- **Animations**: `react-native-reanimated` v4

---

## Repo layout

```
.
├── app/                # Expo React Native app
│   ├── app/            # Expo Router routes
│   │   ├── (tabs)/     # Home, History, Character, Rewards, Profile
│   │   ├── skill/[id]
│   │   ├── dimension/[id]
│   │   ├── sub/[id]
│   │   ├── login.tsx / forgot-password / reset-password
│   │   ├── tasks.tsx / task-form.tsx
│   │   ├── reward-form.tsx
│   │   ├── skills.tsx / skill-form.tsx
│   │   ├── quests.tsx
│   │   ├── questionnaire.tsx       # Avaliação v1
│   │   ├── self-assessment.tsx     # manual sub sliders
│   │   ├── big-five.tsx / schwartz.tsx / ecr-r.tsx
│   │   ├── profile-mirror.tsx      # self vs. questionnaire comparison
│   │   └── _layout.tsx (AuthGate + Stack)
│   ├── components/     # Reusable RN components
│   ├── lib/
│   │   ├── api/        # TanStack Query hooks (see "API hooks" below)
│   │   ├── auth/       # useSession + deep-link handler
│   │   ├── db/         # TS types matching Supabase schema
│   │   ├── i18n/       # locale files + setup
│   │   ├── supabase/   # Client + URL polyfill + AsyncStorage session persistence
│   │   └── ...
│   ├── theme/          # tokens.ts, dimensions.ts
│   ├── eas.json        # Build profiles: development | preview | production
│   ├── app.json        # name=RPG Tasks, slug=rpgtasks, android package=perceva.app
│   └── package.json
├── supabase/
│   ├── migrations/     # 38+ SQL migrations applied via `supabase db push --linked`
│   ├── README.md
│   └── config.toml     # Local CLI config (Postgres 17 to match cloud)
├── shared/             # Cross-cutting types workspace (@rpgtasks/shared)
├── design/             # Original HTML/JSX prototype
├── docs/architecture.md
└── .github/workflows/ci.yml
```

---

## Database schema (V2, current cloud state)

RLS enabled on every table. "Self-only" by `auth.uid()` for personal tables; catalog tables are `public-read` for authenticated users.

### Auth & profile
| Table | Purpose |
|---|---|
| `profile` | 1:1 with `auth.users`. display_name, avatar_url |
| `character` | 1:1 with profile. total_xp, coins, locale |

### Dimensions & subs (fixed system catalog)
| Table | Purpose |
|---|---|
| `dimension` | 6 catalog dims: health, body, mind, wealth, bonds, craft |
| `dimension_sub` | 12 catalog subs (2 per dim): sleep, nutrition, strength, dexterity, learn, contemplate, money, career, circle, romance, play, build |
| `character_dimension` | per-character XP per dim |
| `character_sub_score` | per-sub decimal score (0..5) split by `source` ('self' \| 'questionnaire') |
| `assessment_log` | append-only history of every score recording; links to `psych_session` when sourced |

### Tasks (multi-sub model)
| Table | Purpose |
|---|---|
| `task` | user-owned. title, description, task_type ('daily'\|'weekly' — legacy hint; `monthly` recurrences ride as 'daily'), recurrence jsonb (source of truth: daily / weekly{days?} / monthly{day?} — **`one_shot` was retired 2026-09-22**, migration `20260922000005` rewrote the rows and tightened the CHECK), target_count, is_archived, optional `template_id` |
| `task_sub` | per-task sub allocations: (task_id, sub_id) → stars (1..5) **per sub, no total cap** (the old 5-per-task cap was dropped in `20260505000003`) |
| `task.coin_stars` | **coins-only practice** (2026-10-13, `20261013000001`): a practice with NO `task_sub` rows carries `coin_stars` 1..5 and pays `base_xp_for_stars(coin_stars) × coin_multiplier` in coins, zero XP, no completion sub rows. `set_task_subs([])` only works once `coin_stars` is set; `complete_task` gained `p_coin_stars` (per-log override). Client: `isCoinsOnly(task)`, `rewardForTaskSubs(subs, mult, coinStars)`, gold tile/meta on cards, "Sem área · Só moedas" chip in `SubPicker`. |
| `task_template` | **catalog (36 rows)** — 3 templates × 12 subs |
| `task_template_sub` | sub allocations for templates |
| `task_completion` | immutable. XP/coin grants cached at completion time |
| `task_completion_sub` | per-sub breakdown of each completion |
| `task_skip` | "not today" decisions per (task, character, date); preserves streak |

### Rewards
| Table | Purpose |
|---|---|
| `reward` | user-owned. title, description, cost, icon, category, is_archived, optional `template_id` |
| `reward_template` | **catalog (23 rows)** with bilingual `title_pt` |
| `reward_redemption` | one row per redemption = one USE, on the day it happened. Since `20260923000001` `used_at` always equals `redeemed_at` (there is no bank); undo deletes the row and refunds `cost_paid` |
| `reward_tracking` | daily audit of reward creation (analytics) |

### Skills (dual-mode single table)
| Table | Purpose |
|---|---|
| `skill` | catalog rows (`character_id=null`) OR user-owned (`character_id=uuid`). `display_name_pt`, `description_pt`, `unit_pt`, dimension_id, optional sub_id, `population_stat_pt` (catalog only) |
| `skill_tier` | per-skill tier ladder (beginner/bronze/silver/gold/master), threshold, percentile |
| `skill_log` | per-user value entries, immutable |

### Quests
| Table | Purpose |
|---|---|
| `quest` | user-owned. status (active/completed/failed/expired/abandoned), deadline, reward_xp/coins, allow_partial, optional `template_id` |
| `quest_requirement` | per-quest. kind ('complete_task_n_times'\|'complete_any_in_dim'\|'reach_skill_value'); progress computed on read |
| `quest_template` | **catalog** with bilingual `title_pt`, `description_pt`, `requirements jsonb` |

### Psychometric instruments
Generic schema seeded with 4 scales: **Avaliação v1** (24-item wellbeing), **Big Five 120**, **Schwartz Values 57**, **ECR-R 36**.

| Table | Purpose |
|---|---|
| `psych_instrument` | catalog of instruments. category ('wellbeing'\|'self_knowledge'), version, item_count, scale_min/max, scoring_method, scale_labels jsonb |
| `psych_facet` | hierarchical facet structure per instrument (slug bridges to `dimension_sub.id` for wellbeing) |
| `psych_item` | bilingual question text (`text_pt`/`text_en`), reverse_scored, optional per-item options |
| `psych_session` | per-user session run. instrument_id, taken_at, duration_seconds, is_complete |
| `psych_session_item` | snapshot of items served (allows reconstruction after catalog edits) |
| `psych_answer` | raw answers |
| `psych_score` | computed per-facet scores. `score_decimal`, optional `percentile` |

`questionnaire_session` and `questionnaire_answer` are legacy mirrors of the psych tables, kept for backward-compat view layers (sharing UUIDs).

---

## RPCs exposed to authenticated users

| RPC | Purpose |
|---|---|
| `complete_task(uuid, timestamptz?, jsonb?)` | Log completion. Computes XP/coins by per-sub stars × streak multiplier. Bumps character, character_dimension, completion sub rows. Retro-friendly. |
| `delete_task_completion(uuid)` | Undo. Refunds XP/coins (clamped at 0); restores streak math. |
| `set_task_subs(uuid, jsonb)` | Idempotent update of a task's sub allocations. Enforces 1..5 stars per sub. |
| `start_task_from_template(text, text, jsonb, int)` | Clone task template into user's task list, with optional task_type (`'daily'` \| `'weekly'` only), recurrence and target_count overrides. The legacy 1-arg overload was dropped in `20260922000005`. |
| `set_sub_score(text, text, smallint)` | Upsert `character_sub_score` + append `assessment_log` row. |
| `set_sub_scores_bulk(text, jsonb)` | Batch version of the above (one TX). |
| `compute_streak_days(uuid, date)` | Current streak ending on given date. |
| `streak_multiplier(integer)` | streak days → XP multiplier curve (1.0 → 1.5). |
| `start_psych_session(text)` | Create session, seed items, return items + metadata. |
| `submit_psych_session(uuid, jsonb, integer?)` | Record answers, compute per-facet scores, bridge wellbeing → `character_sub_score`. |
| `psych_seed_session_items(uuid)` | Populate `psych_session_item` (default: all catalog items in order). |
| `submit_questionnaire(jsonb, integer?)` | Legacy v1 entry point; mirrors to both legacy and psych tables. |
| `start_quest_from_template(text)` | Clone quest template (resolves task names case-insensitively). |
| `start_custom_quest(jsonb)` | Create user-defined quest + requirements. |
| `complete_quest(uuid)` | Credit reward_xp/coins, flip status to completed. |
| `expire_overdue_quests()` | Bulk-mark overdue active quests as expired. Cheap + idempotent. |
| `create_custom_skill(jsonb)` | Insert a user-owned skill row. |
| `redeem_reward_n(uuid, int, timestamptz?)` | Pay for AND use N units of a reward at `p_at` (default now; the calendar's retro-log passes a past noon). Refuses the future and > 366 days back; one-shot guards. Returns the redemption ids. |
| `undo_reward_redemption(uuid)` | Delete a redemption and refund `cost_paid`. The only way back. `redeem_reward`, `use_reward`, `unuse_reward` and `sell_reward` were dropped in `20260923000001`. |
| `delete_task(uuid)` | Hard delete of an archived practice; refuses when it has completion history (archive is the only exit then). Table-level DELETE on `task` is revoked from clients — this RPC is the only path. Restoring an archived task re-runs the free-tier cap trigger. |
| `delete_reward(uuid)` | Same contract for rewards: refuses when the reward has redemption history. Table-level DELETE on `reward` is revoked from clients since `20260922000007`, and restoring an archived reward re-runs the free-tier cap trigger (archive 5 → create 5 → restore 5 no longer yields 10). |

### Trigger: `handle_new_user()` on `auth.users` insert
- Creates `profile` + `character`
- Inserts 6 `character_dimension` rows + 12 `character_sub_score` rows (source='self', score 0)
- **Does NOT auto-seed any tasks or rewards** — user adopts from templates or creates custom

---

## API hooks (`app/lib/api/`)

| File | Domain |
|---|---|
| `character.ts` | profile, dimension XP, level progression |
| `tasks.ts` | pending, active, detail, templates, complete, delete, set_subs, skip |
| `streak.ts` | current streak days + multiplier |
| `rewards.ts` | owned, templates, redeem, create, edit, tracking |
| `skills.ts` | owned, catalog, custom create, log value, detail |
| `quests.ts` | active, completed, templates, start, complete, expire |
| `questionnaire.ts` | legacy v1 submit + history (being superseded) |
| `psych.ts` | start_psych_session, submit_psych_session, last session per instrument |
| `history.ts` | assessment log + completion history |
| `profile.ts` | display_name, avatar_url updates |

---

## System/Personal pattern (load-bearing for V3)

| Entity | System catalog | Personal | Pattern |
|---|---|---|---|
| Tasks | `task_template` (36) | `task` | Adopt via RPC or custom |
| Rewards | `reward_template` (23) | `reward` | Adopt via RPC or custom |
| Skills | `skill` where `character_id=null` | `skill` where `character_id=uuid` | Dual-mode single table |
| Quests | `quest_template` | `quest` | Adopt via RPC or custom |
| Dimensions/Subs | `dimension`, `dimension_sub` | — | Fixed system; no user customization |
| Psych instruments | `psych_instrument`+`psych_facet`+`psych_item` | `psych_session`+`psych_answer`+`psych_score` | Catalog-only instruments; user owns sessions |

**Rule**: anything user-created is `personal` (RLS-protected); anything default is `system` (public-read catalog). No per-user duplication of default content.

---

## Workflow conventions

- **Branches**: `feat/<short>`, `fix/<short>`, `chore/<short>`, `docs/<short>`
- **Commits**: Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`)
- **Co-author trailer**: every commit ends with `Co-Authored-By: Claude <model> <noreply@anthropic.com>` — Claude Code adds it automatically using whichever model is actually running (e.g. `Sonnet 4.6`, `Opus 4.7 (1M context)`). Don't hardcode a specific model; each contributor's machine signs with its own.
- **PRs**: open with `gh pr create`, merge with `gh pr merge <n> --squash --admin --delete-branch`
- **After merge**: `git switch main && git pull --rebase`
- **CI**: typecheck (app + shared) + lint (app); both must be green before merge
- **Branch protection**: `main` requires 1 approval — admin bypass is acceptable on this sandbox while solo

---

## Claude Code skills available in this repo

Auto-loaded from `.claude/skills/`. Invoke via `/<name>` in chat.

| Skill | Use it when |
|---|---|
| **`/db-migration`** | Creating any new SQL migration — handles the full flow (pull → create counter-style file → push to cloud → commit) so history stays aligned between the two contributors |
| **`/db-migration-review`** | Reviewing a PR with `.sql` changes — does the dry-run + schema audit the author (typically Artur) couldn't run himself |
| **`/pr-cycle`** | Closing out a branch — precommit check + push + open PR + admin merge + cleanup in one shot (aggressive, mergeia sozinho) |
| **`/precommit-check`** | Just running typecheck + lint to know if you're CI-green before pushing |
| **`/sync-all`** | Start-of-day status — pull main + audit worktrees + verify cloud↔git migration alignment |
| **`/ota-update`** | Publishing a JS-only hotfix via `eas update` (no rebuild) — channel `production` for the Play Store app, `preview` for the internal APK |
| **`/worktree-cleanup`** | Removing stale/abandoned/prunable worktrees with confirmation — execute the cleanup `/sync-all` only suggests |
| **`remotion-*`** (oficiais, `remotion-dev/skills`) | Reference for Remotion markup, effects (light leaks, motion blur, color correction), captions and render flags when working in `tools/video`. Installed 2026-11-07 with `npx skills@1.7.4 add remotion-dev/skills -a claude-code --copy` (9 of 13; `create`, `saas`, `maps`, `interactivity` left out); pinned in `skills-lock.json`. **Our pipeline wins:** videos are made with `tools/video/scripts/molde.mjs` / `tour.mjs` (see `MOLDE.md` / `TOUR.md`) — never scaffold a new Remotion project, never switch to the "open Studio, don't render" flow those skills prescribe. They target Remotion 4.0.541; `tools/video` runs 4.0.533, so check an API exists before using it |

### Auto-invoke rules (use these without being asked)

These plugin skills should be reached for automatically when the conversation shifts to the matching kind of work — don't wait for the user to type the slash command:

- **`/design:ux-copy`** — when user is reviewing/writing microcopy, error messages, empty states, CTAs, button labels, or onboarding text (frequent in this repo because of the `_pt`/`_en` bilingual catalogs). Use it for *both* the pt-BR and en-US variants.
- **`/design:design-critique`** — when user shares a screenshot of an app screen for feedback, or asks "what do you think of this layout?".
- **`/design:accessibility-review`** — when user mentions color contrast, touch target size, screen reader, WCAG, or "is this accessible?".
- **`/security-review`** — automatically before merging any PR that touches RLS policies, RPCs with `security definer`, auth flow, or storage of credentials.
- **`/simplify`** — after finishing a feature implementation, before opening the PR. Pairs naturally with `/pr-cycle`.

Built-ins worth knowing (invoke explicitly): `/review`, `/fewer-permission-prompts` (especially useful for Artur's first weeks), `/init`, `/consolidate-memory`.

Plugins enabled: `design` (ux-copy, design-critique, accessibility-review — others available but rarely useful here), `anthropic-skills` (skill-creator, memory consolidation).

---

## Pre-commit checks (always run before opening a PR)

```bash
cd app && npx tsc --noEmit && npx expo lint
```

Both must pass clean. Lint catches `react/no-unescaped-entities` (apostrophes/quotes inside `<Text>`) — escape with HTML entities or rephrase.

---

## Local development

```bash
pnpm install                    # at root, once
cd app
pnpm dev                        # starts Expo dev server on port 8081
# scan QR with Expo Go on phone (same Wi-Fi)
# or pnpm dev --tunnel  for remote
```

If new routes don't show up (Unmatched Route screen), restart with `pnpm dev --clear` to flush Metro cache.

---

## Credentials & env state (NOT in repo)

User-level env vars (persist across all terminals on this machine):
- `SUPABASE_ACCESS_TOKEN` — PAT, used by `supabase` CLI and Management API
- `EXPO_TOKEN` — used by `eas` CLI for builds and login

App env (`app/.env.local`, gitignored):
```
EXPO_PUBLIC_SUPABASE_URL=https://uneqnpyzevosznwkmvvo.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_sWLt4U0F5J4S-Se-6V7SXw_1LyQqysV
```

The publishable key is safe in client (RLS protects). The service_role key has been flagged by Supabase as exposed — DO NOT reuse it from chat history. If admin DB access is needed, use `supabase` CLI (token-authed) or ask the user to rotate and provide a fresh value.

---

## Common change recipes

| Want to | Do this |
|---|---|
| Add a new feature with schema | `/db-migration` — counter-style `supabase/migrations/<YYYYMMDD>NNNNNN_<name>.sql` (NNNNNN = highest of today's versions on main ∪ cloud, + 1), dry-run gate, push, commit |
| Add a new system template entity | Always create a `*_template` catalog + a user-owned table; clone via SECURITY DEFINER RPC. Never auto-seed personal copies. |
| Add a new screen | File under `app/app/`, register in `app/app/_layout.tsx` `<Stack>` |
| Add a new API hook | File under `app/lib/api/<domain>.ts`; mirror existing hook patterns |
| Add a new UI component | File under `app/components/`; use design tokens from `app/theme` |
| Add or replicate a screen's (i) guide (informativo) | Follow `docs/informativo-de-tela.md`. Every option of the screen is an item in `<screen>.help.items.<key>.{title,body,ai}`; ONE ordered key list renders the sheet AND builds the AI prompt (`app/lib/guide.ts`), so no option can be missing from either. Reference: Minhas ideias (`CollectionGuide.tsx`) |
| Tweak colors / spacing / radii | `app/theme/tokens.ts` (single source of truth — also reflected in `design/tokens.css`) |
| Build an APK | `cd app && eas build --platform android --profile preview --non-interactive --no-wait` |
| Ship JS-only hotfix to the Play Store app | `cd app && eas update --channel production` — prefer this over rebuild whenever no native code changed |
| Ship JS-only hotfix to the internal test APK | `cd app && eas update --channel preview` |
| Apply migration to cloud | Via `/db-migration`, from the main checkout (`C:\Users\André Luthold\Projetos\Perceva`) — never a bare `supabase db push --linked`: its `--dry-run` must first list exactly your new file ("up to date" with a new file = version collision; the SQL would silently not run) |

---

## Known caveats

- **Supabase CLI on Windows**: standalone binary at `%LOCALAPPDATA%\supabase\supabase.exe`. PATH set as user env var; new terminals see it. Smart App Control sometimes flags it — use absolute path if "term not recognized".
- **Service_role key flagging**: Supabase blocks calls from "browser-like" User-Agents. Use `User-Agent: supabase-cli/2.95.4` if you ever need to fall back to direct admin REST.
- **Auth redirect URL** is the deep link `rpgtasks://auth/callback` (computed via `expo-linking`'s `createURL`). The app handles incoming auth URLs in `lib/auth/deep-link.ts` and exchanges them for a session. **Manual dashboard config required** in Supabase → Auth → URL Configuration: set **Site URL** = `rpgtasks://auth/callback` and add it under **Redirect URLs**. Without this step, email-confirmation links still go to `localhost:3000`. Magic links / OTP / PKCE / fragment-based flows are all handled.
- **Custom schemes need a dev/production build** — Expo Go strips them, so test the email-confirm flow in `eas build --profile development` (or `preview`/`production`), not in Expo Go.
- **Programa Paker Health — cupom em dois tiers (2026-11-15, migration `partner_campaign_tiers`)**: a recompensa da campanha é UM cupom no site da Paker com duas opções de resgate, trancadas até fechar a sequência: básico (`reward_free_pct`, PERCEVAFREE 10%, qualquer um) e Premium (`reward_premium_pct`, PERCEVAPREMIUM 17%, o servidor recusa com `premium_required`). Escolha única (`partner_coupon_claim.tier`). O desbloqueio é GARANTIDO sem escolher (`secure_partner_unlock` → `member.unlocked_at`, chamado sozinho por `useAutoSecurePartnerUnlock`); o claim é `claim_partner_coupon(text, date, text)` (wrapper de 2 args = básico, compat). Diálogos do resgate em `lib/partnerRedeem` (última oferta do Premium antes do básico; convite quando free toca o Premium), compartilhados pela tela `/campaign/[id]` e pelo `PartnerRewardCard` na aba Recompensas (chip "Parceria"). O desconto de 30% do Perceva saiu da campanha (`perceva_reward_*` = null). Site perceva.app/paker no mesmo modelo.
- **Programa Paker Health — duas trilhas e 4 dias (2026-11-15, migration `partner_campaign_tracks`)**: a campanha lista suas práticas em `partner_campaign_track` (a principal `partner_campaign.template_id` incluída). **Armadilha do PostgREST (hotfix `partner_campaign_track_pk`, incidente de ~5 h em 2026-11-15)**: uma tabela cuja PK é só FKs vira junção N:N pro PostgREST e o embed `practice:task_template` de `partner_campaign` fica ambíguo (HTTP 300) pra TODO app em circulação; por isso a tabela tem PK surrogada `id` e unicidade de (campaign_id, template_id) por índice, não constraint. Antes de criar tabela ligando duas tabelas que já se embedam, testar o select antigo com curl (anon: 401 = ok, 300 = quebrou). A pessoa escolhe UMA (Paker: "Tomar o suplemento do dia" ou "Treino de força ou refeição com proteína", template `body_strength_or_protein`) e `_partner_streak` conta conclusões de qualquer trilha (datas distintas). `partner_campaign_status` devolve `track_template_id`. Meta 4 dias / 1 pulo. Cliente: `campaignTracks(c)` em lib/api/partners.ts (fallback pra prática principal), passo 2 da tela mostra uma linha por trilha com "Adicionar".
- **`eas update` local (canal `fase1-test`) PRECISA das variáveis `EXPO_PUBLIC_*` exportadas no shell** (as mesmas do job "Publish update" em `.github/workflows/ci.yml`: Supabase URL + publishable key, Google web client id, RevenueCat Google + Apple keys). Elas são embutidas no bundle na hora do export; `app/.env.local` só tem as do Supabase. Sem a chave do RevenueCat o paywall cai em "Em breve" e sem o web client id o botão Google some (incidente 2026-11-19: toda OTA do fase1-test publicada da máquina local até então saiu sem elas). E SEMPRE `--clear-cache`: o Metro guarda o módulo já transformado com o `process.env.*` inlinado do export anterior, então só exportar a variável não basta (verificado: sem `--clear` a chave não entra, com `--clear` entra). Comando: exportar as 5 variáveis e `npx eas-cli update --branch fase1-test --clear-cache --message ...`.
- **Códigos da loja no paywall (2026-11-18, `lib/purchases/storeCodes.ts` + campo "Tenho um código de desconto" em `app/premium.tsx`)**: Google Play promo code SÓ dá teste grátis no plano base (nunca desconto de preço), então o 30% do PAKERANUAL no Android é a oferta `paker-anual-30` (developer-determined, tag `rc-ignore-offer` OBRIGATÓRIA senão o RevenueCat aplica pra todo mundo sem código — incidente 2026-11-18) aplicada pelo app via `purchasePremiumWithOffer` → `Purchases.purchaseSubscriptionOption`. No iOS o mesmo link abre `presentCodeRedemptionSheet` (Apple aplica o Offer Code). Tabela de códigos no bundle (`STORE_CODES`), não é segredo. Webhook do RevenueCat precisa estar em Production + Sandbox, senão compra de testador de licença nunca vira Premium.
- **Parceria Paker Health — aba Parcerias, sem desafio (2026-11-25, caminho B da revisão; migration de texto `20261125000002_partner_campaign_parcerias_copy`)**: o cartão da Home (`PartnerCampaignCard`) foi APAGADO e o desafio de 4 dias saiu do app (o servidor dele — `_partner_streak`, `unlocked`, `secure_partner_unlock` — fica dormente; o app não chama mais nada disso). Recompensas tem duas páginas, **Minhas | Parcerias** (`BucketTabsV2` sob o saldo; Parcerias só existe com campanha ativa; abre nela com `?tab=parcerias&at=<nonce>` ou quando a pessoa não tem recompensa própria; o "+" de Gerenciar some em Parcerias). Parcerias é o ÚNICO lugar de resgate: `PartnerCouponSection` = cabeçalho "Parceria · Paker Health" + "Sobre a parceria" → `/campaign/<id>`, grid dos cupons, linha do PAKERANUAL pra quem não é Premium (`storeCodeForCampaign` em `lib/purchases/storeCodes.ts`; `partnerPremiumHref` abre `/premium?source=partner&code=PAKERANUAL` com o campo já preenchido) e link do site. **Com campanha ativa, Recompensas nasce aberta e sem a porta** (`useUnlockProgress` → `unlock('rewards','partner')` + `markDoorSeen('rewards')`; o vídeo fica no (i)), porque o panfleto manda pegar o cupom ali. A tela da campanha virou "sobre": "Seus cupons" + "Ver meus cupons", "Quer lembrar todo dia?" (as trilhas com Adicionar, sem contagem nem regra; Adicionar ainda inscreve, que é a contagem da Paker) e o material. Nome: "Parceria"/"Parcerias" nessas telas (pedido do André); o selo do material no Recanto continua "Patrocinado" (CONAR). Linha única dos cupons: `campaignCouponLine` (Parcerias, tela, Recanto). Depois da compra, o paywall invalida `partnerKeys.statuses()` e o redeem também lê `useIsPremium`, então o 17% abre na hora.
- **Programa Paker Health — cupons ABERTOS, desafio como extra (2026-11-16, migration `partner_coupons_open`)**: os cupons não dependem mais da sequência. `claim_partner_coupon` resgata na hora (entra no programa se precisar), um resgate por tier (`partner_coupon_claim` pk campaign+character+tier); Premium pode pegar os dois; free que toca no 17% recebe o convite (`premium_required`). Status: `claimed_free/claimed_premium/code_free/code_premium`; `unlocked` = fechou o desafio. Os cupons são cards no formato das recompensas (`PartnerCouponCard`, cores da Paker: navy #081D32 + bronze #B48F41) em `PartnerCouponGrid`. Na Vault, `PartnerCouponSection` = linha-cabeçalho "Parceria · Paker Health" (toque dobra o bloco, lembrado por campanha em AsyncStorage `@perceva/partner_section_collapsed:<id>`; link "Ver o programa" separado) + os cards dos cupons, resgatados INCLUSIVE (o card fica com o código e COPIAR; sumir no resgate pareceu erro). Resgate bem-sucedido abre um Alert com o código (`lib/partnerRedeem`). Decisão Artur 2026-11-16: com mais parcerias, cada bloco dobra sozinho sem tirar o chip. `PartnerRewardCard` foi removido.
- **Perceva Dev (`perceva.app.dev`, 2026-11-10)**: the `development` EAS profile sets `APP_VARIANT=development`, and `app/app.config.ts` extends `app.json` with name "Perceva Dev" + package/bundle `perceva.app.dev`, so the dev client installs NEXT TO the Play Store app (the `preview` APK still shares `perceva.app` and conflicts). `app.json` stays the full production config — and the source of `version` for `promote-production`; without the variable `expo config` resolves byte-identical. In the Dev: Google login needs its own Android OAuth client (package `perceva.app.dev` + the EAS dev keystore SHA-1) and the env in Metro; RevenueCat can't load products outside the store (Premium itself still reads `profile.subscription_tier`); both apps claim `rpgtasks://`. Since `expo-dev-client` is installed, `pnpm dev` opens in dev-build mode — press `s` to switch to Expo Go.
- **Emailed auth links do NOT work on Android — both flows use typed OTP codes.** Supabase answers `/auth/v1/verify` with a `303` into `rpgtasks://…`, and Chrome refuses to follow a *server-initiated* redirect into a custom scheme (no user gesture in the chain) → `ERR_UNKNOWN_URL_SCHEME`, with the token already burned. Password recovery (`app/app/forgot-password.tsx`) and signup confirmation (`app/app/login.tsx`) both collect a code and call `verifyOtp({ email, token, type })`.
  - **Branded templates (2026-10-13)**: the source of truth for the Recovery / Confirm signup / Magic link bodies is `supabase/email-templates/*.html` (table layout, inline styles, logo from `perceva.app/assets/logo-full.png`). Edit the file, then PATCH it through the Management API as below.
  - ✅ **Templates applied 2026-07-20.** Both **Reset Password** and **Confirm signup** now emit `{{ .Token }}`. They are **writable via the Management API** (`PATCH /v1/projects/{ref}/config/auth`, keys `mailer_templates_confirmation_content` / `mailer_templates_recovery_content`) — an earlier note claiming this was dashboard-only was wrong. Send the body as a file written by an editor, **never a bash heredoc**: on Windows a heredoc mangles UTF-8 and silently stores `U+FFFD` where the accents were. When verifying, decode the GET with an explicit `encoding='utf-8'` — piping into `python` reads stdin as cp1252 and reports mojibake that isn't there.
  - ✅ **SMTP real resolvido (Zoho)** — conferido 2026-08-19 via Management API: `smtp_host = smtppro.zoho.com`, sender `noreply@perceva.app`. O pré-requisito de lançamento que existia aqui (mailer embutido do Supabase, que não escala) está fechado. `rate_limit_email_sent = 100`/hora segue configurado — agora é ajustável sem trocar de provedor. A UI ainda estaciona o usuário na tela de código *antes* de tentar resend, o que continua correto.
  - **An unconfirmed account was a closed loop until #281.** GoTrue reports it as a *sign-in* failure (`email_not_confirmed`), and signing up again returns the obfuscated already-registered response, which bounces back to login. `login.tsx` now routes that error into the signup code screen and resends. Every account created through the Play Store app was stuck this way — when a build "works" in Expo Go but users cannot log in, check `auth.users` for `email_confirmed_at IS NULL AND last_sign_in_at IS NULL` first.
  - **Expo Go never receives OTA updates** — it runs the `pnpm dev` bundle live, so it always shows the newest code. That is the opposite of production and makes it useless for validating what shipped. Validate on the internal APK (`preview`) or the Play Store app (`production`).
  - Code length is **not 6**. `mailer_otp_length` is a project-wide setting, currently **8**, and it governs every email template. The client cannot read it, so `app/lib/auth/otp.ts` accepts a range instead of pinning a value — pinning 6 is exactly what broke #276.
  - `resend()` accepts `'signup' | 'email_change' | 'sms' | 'phone_change'` — **not `'recovery'`**. Recovery re-sends by calling `resetPasswordForEmail` again.
  - Traps if you touch this: `setSession()` emits `SIGNED_IN`, **never** `PASSWORD_RECOVERY`, so a fragment-borne recovery link silently skips `/reset-password`; only `verifyOtp` and PKCE `exchangeCodeForSession` emit it. And GoTrue obfuscates already-registered addresses — `signUp` returns 200 with `data.user.identities === []` and sends nothing.
  - **The app no longer handles inbound auth deep links at all** (`app/lib/auth/deep-link.ts` exports only `AUTH_REDIRECT_URL`). The `#access_token=` and `?token_hash=` branches were session-fixation vectors on the unverified `rpgtasks://` scheme; `?code=` went too, since nothing here sends a `code_challenge`. Restore a PKCE-only handler if the app ever adopts `flowType: 'pkce'` or OAuth.
  - Long-term fix remains Android App Links (https + `assetlinks.json`), which needs a domain and a native rebuild.
- **expo-updates is installed and working** — OTA hot-fixes via `eas update` push JS/TS changes to an existing build without a rebuild. The Settings tab has a "check for updates" button users can tap to pull manually. Native code changes (new packages, native modules, version bumps) still require a fresh `eas build`. **Prefer `eas update` over `eas build`** whenever the change is JS/TS-only — saves ~15 min per change.
- **Two OTA channels, and the wrong one fails silently.** `production` is the Play Store app (profile `production`, live since 2026-07-15); `preview` is the internal APK. `eas update --channel preview` exits 0 even when the app you meant to fix is on `production` — no error, no warning, the update just never arrives. Always name the channel deliberately.
- **Release path**: merging to `main` auto-publishes to `preview` only (`ci.yml` → `publish-ota`) — real users see nothing. Promoting is deliberate: **Actions → Promote to Production → Run workflow** (`promote-production.yml`, requires typing `production` to confirm, and refuses to run if the last commit touched `app.json` / `eas.json` / lockfiles, since OTA cannot ship native changes). Locally the equivalent is `/ota-update`. So: merge → validate on the internal APK → promote.
- **Versão nas lojas e trava de versão mínima (2026-12-07)**: `app_config` tem uma linha por loja, `android_release` e `ios_release` (`version`, opcional `min_os` = sistema mínimo da build nova, opcional `min_version`). O cartão "Versão nova na Play/App Store" da Home e a trava (`components/MinVersionGate.tsx`, tela cheia pedindo pra atualizar) leem dela; regras completas no topo de `app/lib/api/appConfig.ts`. **`ios_release` ainda não existe**: no dia em que a 1.5.0 aparecer na App Store, INSERIR (um UPDATE não acha nada e o iPhone nunca vê o aviso). `min_version` só depois de 100% de liberação naquela loja, e nunca acima de `version` (o app ignora). A 1.5.0 sobe o Android mínimo pra API 26: gravar `min_os: 26` junto, senão quem está no Android 7 recebe aviso e trava de uma versão que não consegue instalar. Tirar a chave destrava (o celular travado relê a cada minuto); `MIN_VERSION_GATE_ENABLED` é o kill-switch por OTA. Todo evento do `track()` leva `app_version` (null no Expo Go, no Perceva Dev e na web) e `os`: é o número de quem segue numa versão antiga.
- **O que a build 1.5.0 acrescenta ao binário (2026-12-07, branch `feat/conectividades`)**: além da Conectividades, só binário, sem uso no JS ainda (o uso vem por OTA): `react-native-webview` (motor do boneco), `expo-sharing` + `react-native-view-shot` (imagem do boneco e da Carta; a da Carta já tem uso, em `/carta-cartao`), `expo-clipboard` (só escrever, nunca ler), `expo-store-review`, `expo-apple-authentication` + `expo-crypto` (Sign in with Apple, exigido pela regra 4.8 junto do Google no iPhone). **Links do site**: o app abre só `https://perceva.app/2027` (→ `/carta`) e `/c/…` (convite do Social, hoje → `/`), em `app/+native-intent.tsx`; o resto do site segue no navegador. Pedem os arquivos `/.well-known/assetlinks.json` (SHA-256 da chave da Play, dos dois pacotes) e `apple-app-site-association` (com `Content-Type: application/json`) no repo `andrlut/perceva-site`; sem eles o link abre no navegador. **Google no iPhone e Firebase vêm de variáveis do EAS**, nunca do repo: `GOOGLE_IOS_URL_SCHEME` (client id iOS invertido, valor público) e `GOOGLE_SERVICES_JSON` (variável do tipo arquivo); sem elas a build sai como a 1.4.0 nesse ponto (`app.config.ts`). O auto-init do FCM fica desligado no manifesto até o app pedir token. Textos de permissão do iPhone em pt e en em `app/languages/`, **sempre dentro da chave `ios`** do JSON: chave solta também vira texto do Android, e a build de release (o Perceva Dev que roda sozinho e a de produção) quebra no lint com `ExtraTranslation` (aconteceu em 08/12; a build de debug não roda esse lint). **`NSPhotoLibraryAddUsageDescription`** (em `ios.infoPlist` do `app.json` + `app/languages/`) é o que deixa o "Salvar imagem" do compartilhar gravar em Fotos; sem ela o iPhone derruba o app nesse toque. O Expo Go tem a dele, então esse caminho só se testa no Perceva Dev ou no TestFlight. **Código ofuscado** (`enableMinifyInReleaseBuilds`, aviso da Play com prazo em fev/2027): o Perceva Dev de desenvolvimento (perfil `development`, debug) NÃO ofusca; o Perceva Dev que roda sozinho (perfil `dev-standalone`, release) ofusca igual à loja e é onde RevenueCat, Google, Health Connect, nitro e expo-updates se testam. `extraProguardRules` mantém as classes do `expo-notifications`: o `.aar` pré-compilado dele não traz a própria regra, e as notificações agendadas ficam gravadas no aparelho com o nome da classe (ofuscado, a 1.5.0 não leria o que a 1.4.0 armou e as notificações sumiriam até a pessoa abrir o app). Toda lib nova com `.aar` pré-compilado: conferir se a regra dela chega ao app.
- **`*.supabase.co` NUNCA serve HTML**: a plataforma reescreve respostas HTML (Edge Functions E Storage) para `text/plain` + CSP `sandbox` (anti-phishing). Qualquer página web (ex.: consent do OAuth) precisa de origem externa — a nossa vive no GitHub Pages do próprio repo (branch `gh-pages`).
- **`character.locale` NÃO existe** (apesar de mencionado em docs antigas) — ver migration `20260518000005`. Locale é conceito client-side.
- **Bilingual catalogs**: every new user-facing catalog column should ship as `*_pt` (and optionally `*_en`). Client picks the column by the app locale (`useT()`).
- **User-chosen icons (`task.icon`, `reward.icon`, `skill.icon`)** are free text in TWO families since 2026-09-22: a bare name is Ionicons (`'pizza'`, every pre-existing row), `mdi:<glyph>` is MaterialCommunityIcons (`'mdi:smoking'` — 7k glyphs Ionicons lacks). **Always render them with `<AppIcon name={…}>`** (`app/components/AppIcon.tsx`), never `<Ionicons name={x.icon}>` — a bare `Ionicons` draws nothing for an `mdi:` id. The categorized, bilingual catalog + search live in `app/lib/icons/catalog.ts`; the one picker is `IconPickerModal` (search + category chips, opens on Todos), used by the task, reward and skill forms. Both icon fonts are preloaded in `_layout.tsx`.
- **O teclado cobre qualquer folha dentro de `<Modal>` — `KeyboardAvoidingView` NÃO resolve.** Dois motivos somados: (1) o idiom que se espalhou por cópia, `behavior={Platform.OS === 'ios' ? 'padding' : undefined}`, é **no-op no Android** (sem behavior o componente não faz nada); (2) mesmo com behavior, o `Modal` do React Native é uma **janela própria** e o `adjustResize` da activity (o default do Expo) nunca a redimensiona. O bug já foi shipado três vezes assim. **Use `<SheetKeyboardView>`** (`app/components/SheetKeyboardView.tsx`) em volta da folha, ou o hook direto. Qual hook: `useKeyboardOverlap()` quando o container vai até o fim físico da tela (todo `Modal`, qualquer coisa edge-to-edge — ele devolve a faixa da barra de navegação que o RN subtrai a partir da API 30) e `useKeyboardHeight()` quando o container já tem inset embaixo (`SafeAreaView` com a borda `'bottom'`). Errar o par é visível: de menos, o conteúdo fica embaixo do teclado; de mais, abre uma faixa morta do tamanho da barra. E **não empilhe** o inset do teclado com `useSheetBottomInset()` — com o teclado em pé o inset da barra não existe; troque um pelo outro.
- **Migrations are write-once**: never edit a merged migration; add a new one. Existing migrations use `IF EXISTS` / idempotent guards where possible.

---

## Recent history

See `git log --oneline` for the canonical record. Major V2 milestones, latest first:

- **Self-assessment redesign v1** + 120 anchor strings + slider redesign + sub glossary (PR #129, #130)
- **ECR-R Attachment** 36-item inventory + 4-quadrant UI (PR #128)
- **Schwartz Values** autoral 57-item inventory + ranking UI (PR #127)
- **Big Five** polish — non-hierarchical framing, level explorer, UI take + result + narrative (PR #122–#126)
- **Psych foundation** — generic instrument schema, self-knowledge prep, decimal scoring (PR #116, #121, #120)
- **Avaliação v2** — 96-item decimal scoring + Profile/Mirror (PR #117)
- **Bilingual app** — pt-BR + en-US infrastructure (PR #114)
- **Home completed-today drawer** — +extra / undo / unskip (PR #113)
- **Task skip + long-press action menu** (PR #112)
- **Unified recurrence** — schedule = hint, target = per-period (PR #111)
- **Multi-sub task model** + per-sub stars (cap 5/task) (PR #108–#110)
- **Tasks v2 visual** — compact header, 4 buckets, redesigned cards (PR #105)
- **Skill orbital medallion** + Lore/Stats/Path/Timeline rewrite (PR #103, #104)
- **Dimension rename** strength → body, movement → strength (PR #106)
- **V0 milestones** — foundations, task CRUD, rewards, skills, streaks, onboarding, EAS builds (PR #1–#12)
