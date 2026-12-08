# Corte da 1.5.0: como corrigir quem ficou na 1.4.0

O runtime do app é a versão do `app.json` (`runtimeVersion.policy: appVersion`).
Quando a #619 sobe a `main` pra 1.5.0, toda OTA da `main` só chega no binário 1.5.0.
Quem ficou na 1.4.0 só recebe correção pela linha `release/1.4`.

| Linha | Runtime | Quem recebe | Como publica |
|---|---|---|---|
| `main` | 1.5.0 | binário 1.5.0 | Promote to Production, `line` = `main` |
| `release/1.4` | 1.4.0 | binário 1.4.0 | Promote to Production, `line` = `release/1.4` |

As duas linhas publicam no MESMO canal `production`. Cada celular só baixa o update do próprio runtime.

No Run workflow, o "Use workflow from" fica SEMPRE em `main`. A linha se escolhe no campo `line`.
O promote recusa outro "Use workflow from": trocar só ele publicaria a `main`, não a linha.

## 1. No dia do corte, ANTES de mesclar a #619

```bash
git fetch origin
git push origin origin/main:refs/heads/release/1.4
```

Depois: **Actions → Promote to Production → Run workflow** com
"Use workflow from" = `main`, `confirm` = `production`, `line` = `release/1.4` e `dryRun` ligado.
Verde = o caminho funciona e nada foi publicado. Só então mesclar a #619.

Daí até mesclar a #619, o promote da `main` recusa: a 1.4.0 já é da linha.
Depois do merge, a `main` só promove com a 1.5.0 na loja (`newRuntimeOk` no primeiro promote), como sempre.

Antes do dia do corte, o teste possível é `line` = `main` com `dryRun` ligado.

## 2. Corrigir a 1.4.0

1. Branch a partir da linha:
   ```bash
   git fetch origin
   git switch -c fix/1-4-<curto> origin/release/1.4
   pnpm install --frozen-lockfile
   ```
2. Só JS/TS. `app.json`, `app.config.ts`, `eas.json`, `package.json` e o lockfile não mudam (o promote recusa).
3. `cd app && npx tsc --noEmit && npx expo lint`
4. PR contra a linha: `gh pr create --base release/1.4`. O CI roda typecheck e lint nela.
   Merge: `gh pr merge <n> --squash --admin --delete-branch`.
5. Promote to Production com "Use workflow from" = `main`, `line` = `release/1.4` e `dryRun` ligado.
   Verde → de novo com `dryRun` desligado.
6. O bug também existe na 1.5.0? PR separada contra a `main` (cherry-pick do commit).
   Nunca mesclar a `main` na `release/1.4`: o `app.json` viraria 1.5.0 e o promote recusa.

O que o promote confere em qualquer linha: o "Use workflow from" é `main`.

Quando `line` = `release/1.4`:

- `app.json` em 1.4.x;
- nenhum arquivo nativo mudou desde o corte (o intervalo todo, não só o último commit);
- o canal `production` já serviu esse runtime (senão ninguém receberia);
- `newRuntimeOk` é recusado: essa linha nunca abre runtime novo.

Quando `line` = `main`:

- com a `release/1.4` existindo, o `app.json` da `main` está à frente dela;
- o runtime da `main` não está atrás do update mais novo da `production` (o `newRuntimeOk` passa por cima, como antes).

Uma `main` de volta em 1.4.0 (conflito mal resolvido, revert parcial) mandaria o JS da 1.5 pra 1.4.0: é isso que essas duas travas barram.

Desfazer uma correção da 1.4: republicar o grupo 1.4.0 anterior.

```bash
cd app
npx eas-cli@latest update:list --branch production --runtime-version 1.4.0 --limit 5
npx eas-cli@latest update:republish --group <id-do-grupo-anterior> -m "volta 1.4"
```

## 3. Canais fase1-test (Artur, build 1.4.0 (10)) e preview

O promote só publica em `production`. Esses dois canais recebem a mesma correção à mão.

- Pasta separada: os pacotes da 1.4 não são os da `main` depois do corte.
- As 5 variáveis `EXPO_PUBLIC_*` no ambiente e sempre `--clear-cache`.
  Sem isso: paywall em "Em breve", sem botão do Google, ou o app cai na abertura (ver CLAUDE.md).

```bash
git fetch origin
git worktree add ../perceva-1.4 origin/release/1.4
cd ../perceva-1.4
pnpm install --frozen-lockfile
cd app
eval "$(node -e "const e=require('./eas.json').build.production.env; for (const [k,v] of Object.entries(e)) console.log('export '+k+'='+JSON.stringify(v))")"
npx eas-cli@latest update --branch fase1-test --clear-cache --message "1.4: <o que mudou>"
# só se alguém ainda usa o APK interno 1.4.0:
npx eas-cli@latest update --branch preview --clear-cache --message "1.4: <o que mudou>"
```

Confira na saída: runtime 1.4.0. Depois: `git worktree remove ../perceva-1.4`.

Depois do corte, o `preview` recebe a `main` sozinho, mas é 1.5.0: o APK interno 1.4.0 só vê o comando acima.

## 4. Quando aposentar a `release/1.4`

Quando os eventos mostrarem quase ninguém na 1.4.0. Leitura no Studio (SQL Editor):

```sql
select props->>'os' as os, props->>'app_version' as versao,
       count(distinct user_id) as pessoas
from public.app_event
where created_at > now() - interval '14 days'
group by 1, 2
order by 3 desc;
```

`versao` nula = Expo Go, Perceva Dev, web, ou bundle anterior à #622.

Pra aposentar:

1. Ligar `min_version` 1.5.0 em `android_release` (só com 100% de liberação na Play e com `min_os: 26`; ver CLAUDE.md).
2. Guardar a ponta: `git tag v1.4-final origin/release/1.4 && git push origin v1.4-final`.
3. Apagar a linha: `git push origin --delete release/1.4`.
4. PR tirando a `release/1.4` do Promote (a opção e as checagens da linha) e do `ci.yml`.

Atenção: a 1.5.0 exige Android 8 (API 26). Quem está no Android 7 nunca sai da 1.4.0.

## 5. Regra de ouro: o servidor só acrescenta

A 1.4.0 fica meses no ar, falando com o mesmo Supabase. Até aposentar:

- Migration só acrescenta: coluna nova (nula ou com default), RPC nova, overload novo.
- Nunca apagar nem renomear coluna, tabela, RPC ou parâmetro que a 1.4.0 usa.
- Nunca mudar o formato do que uma RPC devolve, nem apertar CHECK ou trigger que a 1.4.0 dispara.
- Edge Functions (`perceva-ai`, `perceva-mcp`, webhooks) seguem aceitando o pedido antigo.
- `app_config`: chave nova em vez de mudar o sentido de uma que a 1.4.0 lê.
- Precisa quebrar? Primeiro a trava de versão mínima, depois a mudança.
