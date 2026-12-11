# Radar da concorrência

Registro vivo do que outros apps de hábito e produtividade fazem e que os usuários elogiam. Serve pra decidir o que vale trazer pro Perceva e pra não discutir de novo o que já foi descartado.

**Como usar:** cada recurso entra numa linha com a evidência (avaliação, resenha, loja) e a decisão. Quando um item virar spec, aponte o arquivo na coluna "Destino".

Última revisão: 11/12/2026 (Artur + Claude). Apps olhados nesta rodada: TickTick e HabitNow. Habitify e Awesome Habits apareceram de passagem nas buscas.

---

## Quem são

| App | O que é | Modelo | Por que olhar |
|---|---|---|---|
| **TickTick** | Lista de tarefas com calendário, Pomodoro, hábitos, matriz de Eisenhower e humor | Freemium, assinatura anual | Mais de 30 milhões de usuários. É a referência de "tudo num app só" |
| **HabitNow** | Hábitos + tarefas + calendário + timer, focado em Android | Freemium com upgrade **pago uma vez**. Free limita o número de hábitos | Aparece como o melhor rastreador de hábitos pra Android em listas como a da Zapier. É o concorrente mais direto no nosso público |

---

## Recursos e decisão

Legenda: ✅ já temos · 🟢 vamos fazer · 🟡 backlog · ⛔ não vamos fazer

Decisão de 11/12 (Artur): os três itens 🟢 (lembrete por hábito, widget e hábito medido) são **grátis**.

| Recurso | Quem tem | Evidência de que as pessoas gostam | Perceva hoje | Decisão | Destino |
|---|---|---|---|---|---|
| **Lembrete por hábito, no horário escolhido** | HabitNow, TickTick (vários lembretes por tarefa, inclusive repetidos) | Resenha do HabitNow (Univ. Tampere) aponta os hábitos customizados com lembrete no horário como o recurso mais importante do app | Só os avisos gerais: Daily Brief 08:00, checkpoint 12:30, humor da noite, resumo da semana | 🟢 | `lembrete-widget-medida-spec.md` §1 |
| **Widget na tela inicial** | TickTick (ver e criar tarefa pelo widget), HabitNow | Avaliação na App Store do TickTick cita os muitos tipos de widget como motivo de escolher o app. Resenha do HabitNow chama os widgets de "game changer". Avaliações do Habitify reclamam quando o widget não atualiza, o que mostra que é usado | Nenhum widget | 🟢 (Android primeiro, na build seguinte à 1.5.0) | spec §2 |
| **Hábito medido (valor + unidade)** | HabitNow (sim/não ou meta numérica com unidade livre), Awesome Habits, Perfect Week | Resenha do HabitNow destaca a variedade dos tipos de hábito e a unidade customizável (horas, euros, gramas) | `target_count` conta só quantas vezes por período | 🟢 | spec §3 |
| **Timer ligado ao hábito** (cronômetro, contagem regressiva, Pomodoro) | TickTick (Pomodoro dentro da tarefa, conta os ciclos), HabitNow (cronômetro, regressivo, intervalos) | Resenhas do TickTick citam o Pomodoro como um dos destaques. A WhistleOut destaca o timer do HabitNow pra hábitos medidos em tempo | Nenhum | 🟡 Depois da prática medida (o timer alimenta a unidade "minutos") | spec §3.7 |
| **Hábito pra largar** ("dias sem") | HabitNow | A WhistleOut elegeu o HabitNow o melhor app pra largar um mau hábito: criar um "parar de" foi mais fácil ali do que em qualquer outro app testado | Não existe como tipo de prática. O MCP já calcula `days_since_last` em recompensas | 🟡 Cuidado com o tom: não virar contador punitivo | — |
| **Nota rápida ao concluir** | TickTick (pede nota e emoji opcionais ao marcar o hábito) | Faz parte do fluxo padrão do TickTick (guia da App Store) | Diário de humor por dia, nada por prática | 🟡 | — |
| **Checklist dentro do hábito** (subtarefas) | HabitNow, TickTick | Listado como recurso nos dois (AlternativeTo, App Store) | Não existe | 🟡 | — |
| **Exportar e fazer backup dos dados** | HabitNow (backup na nuvem é Premium), Way of Life (exportação é Premium) | Os concorrentes vendem isso como Premium | Não existe | 🟡 Também conversa com a portabilidade da LGPD (art. 18, V) | — |
| **Pausa / férias** | Vários | — | Pular dia já existe e não zera nada | 🟡 Pouca dor, porque não temos sequência punitiva | — |
| **Integração com saúde** (passos, sono, exercício) | Awesome Habits (Apple Saúde), Habitify | — | Módulo Conectividades, build 1.5.0 (Health Connect + Apple Saúde; tempo de tela só no Android). Android em revisão na Play desde 09/12 | ✅ em andamento | migration `20261207000001_connect_consent` |
| **Matriz de Eisenhower** | TickTick | Elogiada por usuário de produtividade | — | ⛔ Puxa o Perceva pra "app de tarefas" | — |
| **Tarefas soltas / to-do** | HabitNow, TickTick | — | Práticas recorrentes só | ⛔ Mesmo motivo | — |
| **Integração com Google Calendar** | TickTick, Habitify | — | — | ⛔ por enquanto | — |
| **Temas visuais** | TickTick (40+ temas) | — | Tema escuro único, paleta da marca | ⛔ por enquanto | — |

---

## O que eles NÃO têm (nosso diferencial)

Pra não perder de vista ao copiar recurso:

- Testes de autoconhecimento (DISC, Tipos, Big Five, Schwartz, ECR-R, forças) ligados às 6 áreas
- Os três pilares (Identidade Percebida, Praticada e Desejada) e o hexágono
- Recompensas definidas pela própria pessoa, com preço em moedas
- Recanto (ideias com fonte, texto curto, vídeo, áudio, treino com revisão espaçada)
- Conector de IA (MCP) gratuito
- Pular dia sem zerar nada: não existe sequência punitiva

---

## Fontes desta rodada

- HabitNow — resenha Univ. Tampere (PlayLab): https://www.tuni.fi/playlab/?p=11656
- HabitNow — resenha WhistleOut: https://www.whistleout.com/CellPhones/Apps/habitnow-app-review
- HabitNow — Freedom251 (timers, widgets, backup): https://freedom251.com/apps/habitnow/
- HabitNow — AlternativeTo: https://alternativeto.net/software/habitnow/about
- Recime (widgets do HabitNow): https://www.recime.app/blog/?p=20229
- Zapier — melhores rastreadores de hábito: https://zapier.com/blog/best-habit-tracker-app
- TickTick — página de recursos: https://ticktick.com/features
- TickTick — App Store (avaliações sobre widgets): https://apps.apple.com/app/ticktick-todo-task-list/id626144601
- TickTick — guia na App Store (nota + emoji ao marcar hábito): https://apps.apple.com/ph/mac/story/id1604445494
- TickTick — resenha ClickUp 2026 (Pomodoro dentro da tarefa): https://clickup.com/learn/topic/task-management/tools/ticktick/
- Habitify — App Store (avaliações sobre widget): https://apps.apple.com/au/app/id1111447047
- Awesome Habits — App Store (metas numéricas, timers): https://apps.apple.com/id/app/id1514915737
