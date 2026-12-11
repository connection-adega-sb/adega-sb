# AGENTS.md — ADEGA SB

> **Doc viva.** Criado em 2026-10-08 · Última atualização: **2026-12-11 06:00** (`0013` **delivery do balcão**: bairros, entregadores, Enviar por delivery, romaneio, quadro F9, acerto no caixa · pegadinha do `db push --remote`) (higiene: CI com actions v5 · Node fixado em `22.x` · contadores e docs em dia · rascunho da `0013` delivery fora da pasta de migrations) (`0012` venda com estoque negativo) (`0011` Conta de cliente no PDV + importador da planilha) (`0010` base dos cadastros do novo layout · hospedagem no Vercel) (hospedagem Netlify → **Vercel** `https://adega-sb.vercel.app` · impressão do comprovante inteira `05198f5`) (`0009`: venda no **Crédito** com cliente obrigatório + recebimento + limite · `/produtos` cadastro fora da venda · app instalável (manifest) · `scripts/release-0009.ps1` — PRD-credito-produtos.md).
> **Status:** Fase 0 CONCLUÍDA · Fase 1 **CONCLUÍDA EM STAGING E PRODUÇÃO** (`https://adega-sb.vercel.app`, branch `main` — Vercel desde 13/10; antes Netlify) · **F3 PDV + catálogo mínimo CONCLUÍDO EM STAGING E PRODUÇÃO** (release 09/10 12:49–13:06, ritual §6) · **Etapa 2 catálogo/estoque (`0004` + `/estoque`) CONCLUÍDA EM STAGING E PRODUÇÃO** (10/10 00:16) · **F4.1 bar — migration `0005` (mesas/comandas/copão) CONCLUÍDA EM STAGING E PRODUÇÃO** (10/10 00:54, ritual §6) · **`0006` (comanda_remover_item) + seed do bar (10 mesas + Caixa #02) + UI `/bar` CONCLUÍDOS EM STAGING E PRODUÇÃO** (10/10 02:30, ritual §6) · **`0007` produto_criar + cadastro rápido no meio da venda + login no módulo do papel CONCLUÍDOS EM STAGING E PRODUÇÃO** (10/10 03:26, ritual §6) · **Layout único ERP** em produção (`d1a4807`, 10/10 22:55) · **`0008` clientes + F4 no PDV CONCLUÍDO EM STAGING E PRODUÇÃO** (`b3ac873`, 11/10 00:25) · **`0009` crédito + `/produtos` + app instalável CONCLUÍDO EM STAGING E PRODUÇÃO** (`ddaebb0`, 11/10 01:26, `scripts/release-0009.ps1` 7/7 — `release-0009.log`).
> Leia também: `F:\newproject\adega-sb\adega-sb-docs\HANDOFF-IA.md` (documento global de passagem). Toda decisão nova entra aqui **no mesmo commit** da mudança.

## Regra nº 1 — um passo por vez, com validação

Ao orientar o Joaquim: **uma ação por mensagem** (um bloco de comando, uma consulta SQL ou um clique), com o **resultado esperado**. Só avance depois de ver a saída/print e validar ("Passo N validado"). Se não bateu, corrija o mesmo passo. Nunca mande os comandos dos passos seguintes antes. Mostre "Passo N de M".

## Custom Instructions: ADHD-Friendly Output

O desenvolvedor lendo isso tem TDAH. Formate TODAS as respostas para que um cérebro com TDAH possa agir imediatamente.

1. **Comece com a próxima ação:** a primeira linha é um comando, caminho ou snippet. Zero preâmbulo.
2. **Numere tarefas:** listas curtas, um passo = uma ação, máximo 5 itens.
3. **Seja direto:** sem cordialidades nem fechamentos vazios.
4. **Estimativas exatas:** tempo em minutos.
5. **Estado visível:** reafirme o progresso a cada interação.

## Empresa

| Campo | Valor | Fonte |
|---|---|---|
| Nome empresarial | SIMONE ALVES NASCIMENTO 16167027889 | comprovante CNPJ (07/10/2026) |
| Nome fantasia | **ADEGA SB** (caixa-alta, brandbook de 08/10) | brandbook |
| CNPJ | 43.466.024/0001-43 · ATIVA desde 10/09/2021 | comprovante |
| Natureza / porte | Empresário Individual · porte **ME** no comprovante · cliente declara **MEI** | **divergência — pendência 1** |
| CNAEs | 47.23-7-00 (principal, bebidas) + 47.89-0-99 · 47.21-1-03 · 47.29-6-01 (tabacaria) · 47.55-5-02 · 47.21-1-02 · 47.72-5-00 · 47.89-0-05 | comprovante |
| Endereço declarado | R. Jerônimo de Ataíde, 10 · Jardim Silvinia · São Bernardo do Campo/SP · CEP 09791-290 | cliente (08/10) |
| Endereço no CNPJ | Estr. do Montanhão, 91134 · CEP 09791-250 | **divergente — pendência 2** |
| Telefones | (11) 4109-1988 (CNPJ) · WhatsApp (11) 98197-0910 | comprovante / cliente |

## Ambientes — dev/staging vs produção

| Ambiente | Pasta local | Branch | Banco (Supabase) | Deploy |
|---|---|---|---|---|
| **Staging/dev** (onde se trabalha) | `F:\newproject\adega-sb\adega-sb-staging` | `staging` | `connection-adega-sb-staging` · `rogkczrtcfxurmnjvlwk` | local (`npm run dev`); sem deploy próprio |
| Produção (só recebe merge) | `F:\newproject\adega-sb\adega-sb` | `main` | `connection-adega-sb` · `nhnlbptzjjibtmsgvcaw` | **Vercel** `adega-sb` → `https://adega-sb.vercel.app` (deploy automático em push de `main`) |
| Documentação | `F:\newproject\adega-sb\adega-sb-docs` | fora do git | — | — |

Repositório: `https://github.com/connection-adega-sb/adega-sb` · branch padrão **`main`** (produção) · `staging` (trabalho). Em 2026-10-09 03:00 ambas em `818ff3d`.

**Nunca** editar código em `F:\newproject\adega-sb\adega-sb`. Produção só recebe `git merge origin/staging` depois de CI verde e migrations aplicadas nas duas bases.

## Contas e credenciais (sem valores)

1. **Vercel** (desde 13/10/2026): time `connectionadegasb-4411`, projeto `adega-sb`, GitHub App instalado só no repo `adega-sb`, Production Branch `main`. Variáveis (Production): `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` tipo **Config** (o Vercel recusa prefixo `NEXT_PUBLIC_` como Secret) · `SUPABASE_SECRET_KEY` tipo **Secret**. Mudou variável → **Redeploy sem build cache** (as `NEXT_PUBLIC_` entram no build). **Plano:** Hobby proíbe uso comercial → assinar **Pro**. O Netlify foi **apagado** em 14/10 (créditos do plano grátis esgotados em 11/10: deploys `dde602e` e `2811344` ficaram *Skipped*).
1. **GitHub:** `gh` tem 2 contas: `nuvem-de-papel` (outro projeto) e **`connection-adega-sb`** (ativa desde 09/10 00:22). `gh auth setup-git` já rodado. Identidade git **local** do repo: `Joaquim Mário <joaquimmscoelhoam@gmail.com>`. Antes de `push`, `gh auth status` deve mostrar `connection-adega-sb` ativa (`gh auth switch` troca).
2. **Supabase CLI:** `npx supabase@latest` (2.120.0), logado em 08/10; projeto vinculado (`link`) = **staging**. O `link` usou o login, sem pedir senha do banco.
3. **Segredos:** só em `.env.local` (fora do git) e nos painéis. Nomes: `NEXT_PUBLIC_SUPABASE_URL` · `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` · `SUPABASE_SECRET_KEY` (começa com `sb_secret_`; só servidor) · `SUPABASE_DB_URL` (pgTAP via psql). Futuros: `RESEND_API_KEY`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `IFOOD_CLIENT_ID/SECRET`.
4. **Pegadinha (08/10):** colaram o **JWT Secret** (começava com `-GrYw_`) no lugar da Secret key → `Invalid API key`. A chave certa fica em Project Settings → **API Keys → Secret keys** e começa com `sb_secret_`. O comando de gravação do `.env.local` (HANDOFF §5) recusa outra coisa.

## Fluxo obrigatório (código e banco)

1. Trabalhar em `F:\newproject\adega-sb\adega-sb-staging`, branch `staging`.
2. Validar: `npm run type-check` → `npm run lint` → `npm run build` → `npm run e2e`, com `npm run dev` **parado**.
3. Commit + `git push` em `staging` → CI verde (`gh run watch <id> --exit-status`).
4. Migration: staging primeiro (ritual abaixo); produção **antes** do merge que deploya.
5. Merge em `main` (pasta de produção) é o **único** gatilho de produção.

## Ritual de migration (por migration, nas duas bases)

1. **Conferir numeração:** `Get-ChildItem supabase\migrations` → usar o próximo número livre. Hoje: `0001` … `0013` → **próxima: `0014`**. (A `0013` delivery saiu do rascunho `adega-sb-docs\rascunhos\0013-delivery\` em 11/12; o rascunho fica lá só como histórico.)
2. **Pegadinha (11/12): a CLI 3.x mira o stack LOCAL por padrão.** `db push --dry-run` sem `--remote` foi ao `127.0.0.1:54322` (outro projeto da máquina) e respondeu `DbPushMissingLocalError` sugerindo `migration repair` de 0014–0049 — **não rodar essa sugestão**. Sempre `npx supabase@latest db push --remote --dry-run` e `npx supabase@latest db push --remote --yes`.
2. **Preflight:** `npx supabase@latest db query --linked --file supabase/preflight/NNNN_preflight.sql` (com o link certo) → linha `preflight NNNN OK`. (O passo do SQL Editor do navegador virou rotina pela CLI a partir da 0007.)
3. **Migration:** `npx supabase@latest link --project-ref <ref>` → `npx supabase@latest db push --yes` (ver `--dry-run` antes para conferir a lista). **Nunca** colar a migration no SQL Editor (o `db push` tentaria de novo). Se precisar: `npx supabase@latest migration repair --status applied NNNN`.
4. **pgTAP:** `node scripts/gate-pgtap.cjs supabase/tests/NNNN_test.sql supabase/tests/_gate_NNNN.sql` + `npx supabase@latest db query --linked --file supabase/tests/_gate_NNNN.sql` → **exit 0** = todos passaram (o gate injeta `raise exception` antes do `rollback` se `num_failed() > 0`; a CLI só devolve o **último** statement, então o resumo `ok N -` que aparecer é só a última linha). Local: `powershell -ExecutionPolicy Bypass -File supabase\tests\rodar-pgtap-local.ps1` (container postgres:17 + pgTAP, roda as 7 migrations).
5. **Depois de produção:** voltar o vínculo para staging: `npx supabase@latest link --project-ref rogkczrtcfxurmnjvlwk`.
6. **Toda migration termina com `grant` explícitos** (o projeto NÃO concede nada em tabela nova — ver Fase 1, item 6) e o pgTAP confere com `has_table_privilege`.

## Regras permanentes de sessão

1. Validação antes de todo commit (fluxo acima).
2. Numeração de migration conferida na pasta, nunca de memória.
3. Este arquivo é parte da entrega: decisão nova entra aqui no mesmo commit.
4. Documentação viva em `F:\newproject\adega-sb\adega-sb-docs`: `HANDOFF-IA.md`, `parecer-acesso-enterprise.md`, `roadmap-enterprise.md`, `PRD-*.md`, `auditoria-cisa-AAAA-MM-DD.html` (nova data a cada entrega).
5. CI vermelha = não faz merge.
6. Número só de execução real ou leitura no código; "não existe" só com busca negativa.
7. **Manter o que já temos:** protótipos e especificação (`adega-sb-docs\referencia\`) são o contrato funcional.
8. Um passo por vez com validação (Regra nº 1).

## Pegadinhas do Windows / PowerShell

1. SQL (`select ...`) vai no **SQL Editor** do navegador; `cd`, `npx`, `node`, `npm`, `git`, `gh` vão no **PowerShell**.
2. `npm run <script> -- arg "Nome Composto"` perde as aspas no PowerShell → rodar `node` direto: `node --env-file=.env.local scripts/criar-master.mjs email "Nome Completo"`.
3. Colar vários comandos de uma vez gruda linhas (`db pushcd ...`). Colar um bloco e esperar o `PS F:\...>` voltar.
4. Arquivos gravados por PowerShell: `-Encoding ascii` (sem BOM).
5. **`npm run build` durante um `next dev` ativo corrompe o dev server:** o build grava a produção em `.next`, a mesma pasta que o dev serve → a página fica presa em "Carregando estoque." e o console acusa `404` nos chunks com `MIME type ('text/plain')`. Correção: matar o dev (`Get-NetTCPConnection -LocalPort 3000` → `Stop-Process -Id <PID>`), `Remove-Item .next -Recurse -Force` e subir de novo. O `npm run e2e` é seguro (usa `.next-e2e` próprio).

## Testes

1. **E2E do produto** — duas suítes. **Gates:** `npm run e2e` (`e2e/run.cjs`) — guarda o `.env.local`, faz build própria em `.next-e2e` **sem** ele, roda `e2e/acesso-gate.cjs` (portas 3101/3102) e devolve o `.env.local`. Sem banco: valida fail-closed (sem env → 503; sem sessão → `/login?next=`). **Hoje: 28/28** (11/12/2026, local; `A4d`/`B12` `/bar`, `A4e`/`B13` `/clientes`, `A4f`/`B14` `/produtos`, `A9` manifest) — roda na CI a cada push. **Funcional:** `npm run e2e:pdv` (`e2e/pdv-funcional.cjs`) — **só local** (precisa `.env.local` real + seed): cria o usuário `caixa.e2e@adega-sb.invalid` via service role, sobe o build em 3103 e exercita o PDV de verdade (leitor, multiplicador, mesma-linha, busca, desconto, estoque baixo, +18, recusa de estoque do servidor, venda real com baixa no banco, sangria acima do teto, fechamento "Caixa confere.", drawer mobile 390 px) + **cadastro rápido no meio da venda** (`P28` login sem `next` → `/pdv`; `P29` busca sem resultado → cadastro com EAN preenchido; `P30` produto entra na comanda; `P31` `criado_por` + saldo + movimento `entrada`/`cadastro`; `P32` finaliza R$ 7,90 e confere `saida_venda` −1). **Hoje: 55 checks** (`P01`…`P55`, **55/55 em 11/12/2026** com a `0013`; `P50`–`P55` = delivery, ver seção 0013) — histórico: 32/32 em 10/10 07:4x (os gates `P16` e `P26` mudaram junto com o layout do protótipo — ver seção própria). No fim ele **desativa** o produto que criou (`ativo = false`) — sem isso o catálogo de demonstração acumula item novo a cada rodada (a `0007` dá para desativar, não para apagar: `estoque_movimentos` é append-only e tem FK no produto). Comparação de dinheiro na suíte precisa de `.replace(/[\u00A0\u202F]/g,' ')` (pt-BR usa espaço inquebrável).
2. **pgTAP** — `0001_test.sql` (27) + `0002_test.sql` (14) + `0003_test.sql` (18) + `0004_test.sql` (40) + `0005_test.sql` (40) + `0006_test.sql` (12) + `0007_test.sql` (22) = **173/173 nas TRÊS bases** (local, staging e produção); depois `0008` (30) + `0009` (32) nas três bases, e `0010` (30) + `0011` (24) + `0012` (8) no PG16 local e, em **11/12/2026**, em staging e produção (gate exit 0 nas duas) → **297 asserts** nos 12 arquivos, **todos nas três bases**; `0013` (26) local (PG17) e staging em 11/12 → **323**. Rodar **local** via `powershell -ExecutionPolicy Bypass -File supabase\tests\rodar-pgtap-local.ps1` (container postgres:17 + pgTAP, aplica as 7 migrations num psql único e derruba em qualquer `not ok`). Em produção/staging roda sem senha via `node scripts/gate-pgtap.cjs supabase/tests/000X_test.sql supabase/tests/_gate_000X.sql` + `supabase db query --linked --file ...` (o gate derruba o comando se `num_failed() > 0`). **Pegadinha 10/10:** o CLI novo recusa `--project-ref` — usar `db query --linked`. **Pegadinha 10/10:** a CLI devolve só o **último** statement de um arquivo multiplano — não serve para "ler o resumo do pgTAP"; por isso o gate e o `exit 0`.
3. **Protótipos** — `adega-sb-docs\referencia\qa\proto-adega.cjs`: **40/40** (2026-10-08 17:50 UTC).
4. **Validação manual no staging (2026-10-08/09):** master criado e logado · troca de senha obrigatória (master e caixa) · usuário Caixa no local Loja criado pela tela · Caixa não vê "Usuários e acessos" · Caixa recebe **403** em `/admin/usuarios` (09/10 00:10) · área Protótipos lista 4 cards (09/10 01:02).

## Fase 1 — Acesso e identidade (2026-10-08 → 09)

1. **Entrega:** Next.js 15.5 + React 19 + TS + Tailwind 4 + `@supabase/ssr`. `src/middleware.ts` (fail-closed), `src/lib/papeis.ts` (10 papéis + acesso por rota), `src/lib/sessao.ts`, rotas `/login`, `/painel`, `/conta/senha`, `/admin/usuarios` (master), `/prototipos` (master/gerente), `/sem-acesso`, `/indisponivel`, `/api/health`; `scripts/criar-master.mjs`.
2. **Regras:** sem env → 503 · sem sessão → `/login?next=` · sem perfil/ativo/papel → 403 · `next` só caminho interno · papel por local (`profile_locais`); master/gerente = todos.
3. **Banco:** `0001_acesso` (tenants, locais loja/bar/depósito, profiles, profile_locais, audit_log append-only; RLS deny-all + 2 policies de leitura própria) · `0002_permissoes_data_api` (grants mínimos; revoga TRUNCATE/TRIGGER/REFERENCES).
4. **Pegadinha:** fonte via `@fontsource/source-sans-3` (build sem rede externa).
5. **Pegadinha:** `.gitignore` → `.env*` (exceto `!.env.example`), `supabase/.temp/` (cache do CLI com o endereço do pooler — tirado do 1º commit em 09/10), `/.next-e2e/`.
6. **Pegadinha (08/10 16:50):** o projeto Supabase **não concede** SELECT/INSERT/UPDATE/DELETE em tabela nova (só REFERENCES/TRIGGER/TRUNCATE) → `0002`. Regra: grants explícitos em toda migration.
7. **Pegadinha:** protótipos em `public/prototipos/` usam `X-Frame-Options: SAMEORIGIN` (o PDV abre o site num quadro); o resto do app usa `DENY` (`next.config.ts`).
8. **Pegadinha (CI):** avisos de Node.js 20 nas actions e migração do `ubuntu-latest` para Ubuntu 26 em 19/10/2026 → atualizar para `actions/checkout@v5` e `actions/setup-node@v5`. **Feito em 11/12/2026.** Junto: `package.json` `engines.node` = **`22.x`** (antes `>=20.6`). O Vercel obedece `engines` acima do painel e, com `>=`, pegaria a versão mais nova disponível sem teste; o Node 20 está descontinuado no Vercel desde 01/10/2026. CI, local e Vercel ficam no mesmo Node 22.

## Produção (no ar desde 2026-10-09 03:30)

1. **URL:** `https://adega-sb.vercel.app` (Vercel, deploy automático em push de `main`). Supabase prod (Authentication → URL Configuration): Site URL e Redirect `https://adega-sb.vercel.app/**` (o login é por senha no servidor e não usa link de e-mail, mas o Site URL deve apontar para o endereço vivo).
2. **Banco:** `0001`–`0013` aplicadas nas duas bases (`0013` em 11/12/2026, staging e produção) · `0001`–`0012` conferidas por `migration list --remote` em 11/12 · pgTAP `0010`–`0012` rodado em staging e produção em 11/12 (exit 0). **Pegadinha (11/12):** a CLI nova (`supabase` 3.x) recusa SQL remoto em modo agente sem `--yes` (`HostedMutationConsentRequiredError`, nada é alterado) → o gate pgTAP precisa de `db query --linked --yes`, com o OK do Joaquim; `--linked` está obsoleto (usar `--remote` no `migration list`). Master `joaquimmscoelhoam@gmail.com` criado pela pasta de produção.
3. **Ritual de release (staging → produção):** validar no staging (type-check, lint, build, e2e) → commit/push `staging` → CI verde → migrations novas em produção (preflight → `link` prod → `db push` → pgTAP → **`link` de volta ao staging**) → na pasta de produção: `git fetch; git merge --ff-only origin/staging; git push origin main` → Vercel publica → smoke test.
4. **Pegadinha (09/10):** a secret de produção apareceu num print com o "olho" aberto → **rotacionada** (nova `netlifyproducao`, antiga apagada). Regra: nunca clicar no olho de secret; copiar pelo botão.
5. **Pegadinha (09/10, Netlify — vale como regra):** o Netlify servia arquivo estático antes da rota do Next — `public/prototipos/index.html` respondia em `/prototipos/`. Nunca criar `index.html` dentro de `public/<rota-do-app>/`.
6. **Pegadinha (histórica, Netlify):** projeto "Private" exigia login no Netlify. 7. **Pegadinha (11/10):** Netlify grátis = 300 créditos/mês, 15 por deploy de produção → ~20 releases. Esgotou e o site ficou parado em `aaf7217` sem aviso no release. Depois de todo release, conferir o deploy **Ready** no Vercel.

## Cadastro rápido no meio da venda + login no módulo do papel (2026-10-10 03:26)

1. **Pedido (10/10):** (a) entrar com usuário/senha já cair no módulo do papel; (b) em qualquer módulo de venda, cadastrar produto que ainda não está no catálogo, com o produto entrando na venda e o operador finalizando sem sair da tela.
2. **`0007_produto_criar`:** função `security definer` + `grant service_role` apenas; tenant derivado do `p_usuario` (**nunca** do navegador); valida tipo/unidade/conteúdo/categoria/EAN antes do insert; saldo inicial entra via `estoque_movimentar(... 'entrada' ... origem_tipo='cadastro')` (movimento auditado, `estoque_movimentos` segue append-only); coluna nova **`produtos.criado_por uuid references profiles(id)`** — a trigger `produtos_audit` (0003) grava a linha. **Papéis que podem cadastrar:** `master, gerente, caixa, bartender, estoquista` (const `PAPEIS_CADASTRO` em `src/app/produtos/actions.ts`); sem trava extra de saldo — a trilha é o `criado_por` + `motivo` em `estoque_movimentos` (flag para restringir depois se o cliente pedir).
3. **`rotaInicial(papel)`** (`src/lib/papeis.ts`): `/pdv` → `/bar` → `/estoque` → `/painel`, usando `papelPodeAcessar`. O papel é lido com `supabaseAdmin()` (o cookie de sessão ainda não vale no mesmo request); `next` explícito continua **vencendo** (`destinoSeguro`).
4. **`src/components/CadastroRapidoProduto.tsx`** (compartilhado por PDV e bar): o modal só monta o `FormData`, chama `criarProdutoRapido` direto (não `useActionState`), fecha e devolve o produto ao chamador. Esc tratado dentro do componente (via ref, para não re-registrar o listener).
5. **Bar — 3 pontos:** com comanda aberta e sem pendência +18 → `adicionarItem` direto; produto +18 → refetch e deixa selecionado na comanda pedindo confirmação de idade; sem comanda → refetch + troca p/ aba `mesas` com instrução. **PDV:** botão `+ Produto novo` + dica "busca sem resultado → Cadastrar este produto" com prefill de código de barras (`/^\d{6,}$/` decide nome × EAN); `onCriado` → `adicionar(p)` se o caixa estiver aberto, senão só aviso. O handler de teclado tem `if (cadastro) … return` **antes** de F2/F8/F12.
6. **Validado no navegador (10/10 03:0x):** login sem `next` → `/pdv` ✓ · comanda M01 com produto simples → faturado → baixa ✓ · +18 sem idade → não lança, pré-seleciona e mostra o aviso certo ✓ · sem comanda → troca de aba com instrução ✓ · Esc fecha ✓ · aba Venda rápida ✓ · no banco: `criado_por` = master, `entrada +24 (cadastro)`, `saida_venda −1`, saldo bar 23 ✓.

## PDV com o layout do protótipo + os 3 módulos do topo (2026-10-10)

1. **Pedido (10/10):** o `/pdv` real tem que ter **o layout de `/prototipos/pdv.html`** e os **3 botões do header funcionando** — com dado do **banco**, nunca com o dado de mentira do protótipo. O cliente recusou deixar os botões "para depois", porque o projeto foi desenhado seguindo os protótipos.
2. **Layout novo de `src/app/pdv/Pdv.tsx`** (raiz `flex h-dvh flex-col overflow-hidden`): header = logo + status `● PDV · <caixa> ABERTO/FECHADO · data` + select do caixa + os 3 botões + operador · `main` full-height com o `h1` "Ponto de venda - passe o leitor ou digite o produto", busca full-width (lupa à esquerda, badge do multiplicador, ✕ limpar, chip `Leitor ativo · F2` e `+ Produto novo` à direita) e o painel de resultados ocupando a sobra da altura (cabeçalho `Código/Produto/Estoque/Preço`, linha clicável com a qtd já na comanda, rodapé "N produtos encontrados", estados vazios: "Pronto para vender" com `↑↓ navega · Enter adiciona · 3* antes do termo…", "Caixa fechado" com `Abrir caixa`, "Nenhum produto encontrado" com `Cadastrar este produto`) · comanda em coluna com cabeçalho (ícone + badge + `Limpar`), corpo rolável, `role=alert` do aviso e rodapé (`Subtotal`, `% Desconto (R$)`, `Total a pagar`, forma de pagamento com ícones em `radiogroup`, valor recebido + troco quando é dinheiro, `+18`, `Caixa (F8)` / `Finalizar venda (F12)`). **Todos os `data-testid` e o comportamento dos atalhos foram preservados.**
3. **Tokens e ícones:** `globals.css` ganhou `--radius-panel`, `--shadow-card`, `--shadow-soft`, `--shadow-acao` e `--font-display` — **mesmos valores do `tailwind.config` embutido em `public/prototipos/pdv.html`** (sem eles `shadow-acao`/`rounded-panel` eram classe morta). `src/components/Icone.tsx` traz os traços 24×24 do protótipo (busca, código, carrinho, lixo, ±, %, caixa, globo, caminhão, usuário, cadeado, pacote, pix, cartão, dinheiro, loja, alerta) — sem biblioteca de ícone nova.
4. **Os 3 botões, todos com dado real** (server actions novas em `src/app/pdv/actions.ts`):
   - **Precificação** → `src/components/PrecificacaoModal.tsx` + `listarPrecificacao` / `aplicarPrecoVarejo`: as fichas da `0004` (`fichas_tecnicas` + `fichas_tecnicas_insumos`), CMV = **Σ (dose ÷ conteúdo) × `custo_medio`** (a mesma conta da `ficha_consumir`), markup, preço sugerido e margem. "Aplicar no PDV" grava `produtos.preco_varejo` (**só master/gerente** — o servidor recusa caixa) e **exige um 2º clique** quando o sugerido fica abaixo do preço atual (o markup 2,5 do seed produz preço menor que o praticado).
   - **Site da loja** → `src/components/SiteLojaModal.tsx` + `catalogoSite`: o catálogo real (`produtos` ativos + saldo somado de `estoque_saldos`), busca e chips de categoria; o rodapé declara que carrinho e pedido entram na fase F5.
   - **Vendas e entregas** → `src/components/VendasDiaModal.tsx` + `vendasDoDia` + tecla **F9** (entrou no handler de atalhos, atrás do guarda dos modais): aba **Balcão** com as vendas do dia (`vendas` + `venda_itens`, hora/canal/operador/itens/pagamento/total + card de faturado/ticket/dinheiro + total no pé); abas **Delivery** e **App** mostram as 5 colunas do kanban zeradas e o aviso de que **não existe tabela de pedido/entrega** — isso é F5.
5. **Validado:** `tsc` 0 · lint 0 · build OK · `npm run e2e` **23/23** · `npm run e2e:pdv` **32/32** · no navegador os 3 modais com dado real (3 fichas de copão, 28 produtos no ar, 15 vendas / R$ 206,35 no dia). **2 gates ajustados** por causa do layout: `P16` (`'Nenhum item ainda.'` → `'Nenhum item na comanda'`) e `P26` (o botão do drawer precisa continuar condicionado a `drawer`, senão ele fica no DOM e o `waitFor({state:'detached'})` estoura).

**Pegadinha desta entrega:** o E2E conta linhas com `[data-testid^="pdv-item-"]` — todo `data-testid` novo que começa com ``pdv-item-`` quebra a contagem (os meus usaram `pdv-site-item-`, `pdv-preco-item-`, `pdv-venda-`).

## Clientes — `0008` + `/clientes` + cliente na venda do PDV (2026-10-10)

1. **Pedido do cliente (10/10 22:41):** fechar o ciclo de atendimento — cadastrar cliente (nome, telefone, CPF, e-mail, observação) e identificá-lo na venda. Escopo e fora de escopo em `F:\newproject\adega-sb\adega-sb-docs\PRD-clientes.md`. **Fiado/conta corrente NÃO entrou** (vira `0009`, decisão de produto pendente: limite, quem autoriza, como recebe).
2. **Banco (`0008_clientes.sql`):** tabela `clientes` (RLS deny-all, sem `delete` — desativa) · `vendas.cliente_id` · `cpf_valido()` · `cliente_salvar()` (tenant do perfil, telefone/CPF só dígitos e **únicos por tenant**, CPF com DV, mensagem diz **quem** já usa o dado) · `cliente_definir_ativo()` · `finalizar_venda_pdv_cliente()` = chama a `finalizar_venda_pdv` da 0004 **na mesma transação**, valida cliente ativo do mesmo tenant, grava `cliente_id` e leva o CPF do cadastro para `vendas.cpf`. **A assinatura da `finalizar_venda_pdv` não mudou** (pgTAP antigo segue igual). pgTAP `0008_test.sql` **30** asserts; preflight e rollback na pasta de sempre.
3. **App:** `/clientes` (master/gerente/caixa; padrão ERP: 5 KPIs, busca rounded-full, chips Ativos/Todos, tabela, modal de detalhe com histórico e WhatsApp; desativar só master/gerente) · PDV: botão **Identificar cliente (F4 · opcional)** acima do subtotal → `ClienteSeletor` (busca nome/telefone/CPF; não achou → cadastra e volta) · `Limpar` e venda finalizada tiram o cliente junto. Componentes `ClienteForm` (único para tela e PDV) e `src/lib/formatar.ts` (fone/CPF/data).
4. **Testes:** gates `A4e` + `B13` (`/clientes`) → **25** · funcional `P33`–`P36` (F4 → cadastro na hora → venda grava `cliente_id` → telefone duplicado recusado com o nome → `/clientes` mostra 1 compra) → **36**; no fim a suíte **desativa** o cliente de teste.
5. **Atalho novo:** **F4 = Identificar cliente** (fora da tabela §5.4 da especificação; registrado aqui).
6. **Validado (10–11/10):** pgTAP `0008` **30/30** local (PG16, + 173 anteriores intactos) e **staging** (`PGTAP_EXIT=0`, 23:04) · `tsc` 0 · lint 0 · `npm run e2e` **25/25** · `npm run e2e:pdv` **36/36** (23:31; 1ª rodada 34/36 por **erro do teste**: a cerveja é +18 e o P34 não marcava a confirmação) · navegador: `/clientes` + F4 no PDV + venda R$ 69,90 com cliente → detalhe com 1 compra (00:05).
7. **KPIs só de clientes ativos:** "Compraram no mês" e "Vendido a clientes" ignoram vendas de cliente desativado (o cliente de teste da E2E inflava o número).
8. **Pegadinha 5 de novo (10/10 23:34):** `npm run dev` logo depois do `e2e:pdv` (que faz `next build` em `.next`) → página **sem CSS**. Correção: Ctrl+C → `Remove-Item -Recurse -Force .next` → `npm run dev` → Ctrl+Shift+R.

## Crédito (conta do cliente) + `/produtos` + app instalável — `0009` (2026-10-11)

1. **Pedido do cliente (11/10 00:56):** (a) card **"Crédito"** na forma de pagamento — "para não colocar o nome fiado" — com **cliente obrigatório**; (b) tela de **cadastro de produtos fora da venda** (outro terminal); (c) usuário `pdv@` que cai direto no PDV; (d) "o app que vamos mandar para o cliente"; (e) atualizar todos os documentos. Escopo e decisões: `F:\newproject\adega-sb\adega-sb-docs\PRD-credito-produtos.md`.
2. **Banco (`0009_credito_produtos.sql`):** forma `credito` na constraint de `vendas` · **constraint trigger ADIADO** `vendas_credito_cliente` (crédito sem cliente é recusado no COMMIT — nem chamando a função base direto passa) · **pegadinha:** num trigger adiado o `NEW` é a foto do INSERT (sem cliente) → a função **relê a linha** no commit; sem isso toda venda no crédito era recusada (pego no teste com commit real, PG16 local) · `clientes.limite_credito` (vazio = sem limite; só master/gerente via `cliente_definir_limite`) · `credito_pagamentos` append-only (grant só select/insert + trigger que barra update/delete) · `cliente_saldo_credito()` · `credito_receber()` (nunca acima do saldo; **dinheiro exige o caixa do próprio operador aberto** e entra como suprimento "recebimento de crédito · Nome" → a gaveta fecha certo) · `produto_atualizar()` (master/gerente/estoquista; mesmas regras da 0007) · `finalizar_venda_pdv` e `finalizar_venda_pdv_cliente` **re-escritas com a MESMA assinatura**. pgTAP `0009_test.sql` **32**; local PG16: **235/235** (0001–0009) + ciclo preflight → 0009 → rollback → preflight → 0009 OK.
3. **App:** PDV ganhou o 4º card **Crédito** (sem cliente abre o "Identificar cliente" na hora; mostra "Em aberto R$ X · limite"; depois da venda volta ao PIX) · fechamento do caixa mostra Crédito separado (não entra na gaveta) · `/clientes`: KPI "A receber (crédito)", coluna "Em aberto", no detalhe saldo/limite/**Receber** (PIX, cartão, dinheiro) e histórico de pagamentos · **`/produtos`** (padrão ERP: 5 KPIs, busca, chips Ativos/Sem estoque/Todos, tabela com saldo somado dos locais; "Novo produto" reaproveita o `CadastroRapidoProduto` com textos próprios; **Editar** só master/gerente/estoquista) · pílula **Produtos** no topo · **app instalável** (`src/app/manifest.ts` + `appleWebApp` + `themeColor`; `/manifest.webmanifest` público no middleware).
4. **Testes (executados 11/10 01:21–01:25 pelo script):** pgTAP 0009 **32/32** em staging e produção · gates `A4f`, `A9` (manifest), `B14` → **28/28** · funcional `P37`–`P41` (crédito sem cliente abre o seletor · venda no crédito grava `credito` + cliente e volta ao PIX · `/clientes` em aberto R$ 4,49 → Receber PIX → zera · `/produtos` cadastra fora da venda · caixa não vê Editar) → **41/41** · CI verde em `ddaebb0`.
5. **Release de ponta a ponta:** `powershell -ExecutionPolicy Bypass -File scripts\release-0009.ps1` (ASCII, PS 5.1): staging (link → preflight → push → pgTAP) → `e2e` → `e2e:pdv` → commit/push `staging` → espera o CI do SHA → produção (link → preflight → push → pgTAP → **link de volta ao staging sempre**) → `merge --ff-only` em `main` → push. Para na primeira falha; tudo em `release-0009.log`.
6. **Usuário `pdv@adegasb.com.br`:** criado **pelo cliente** em `/admin/usuarios` (papel Caixa, local Loja) — a IA não digita senha de ninguém; a senha escolhida entra na 1ª troca obrigatória (`/conta/senha`, mínimo 10). `rotaInicial('caixa')` → `/pdv`.

## 0013 — Delivery do balcão (2026-12-11)

1. **Pedido:** deixar o F9 › Delivery igual ao protótipo `pdv.html` (romaneio, enviar por delivery, quadro), sem mudar o layout do PDV. Rascunho do banco feito em 02/11 no notebook; telas, testes e release em 11/12.
2. **Banco (`0013_delivery.sql`):** tabelas `bairros` (taxa por bairro, nome único por tenant), `entregadores` (telefone só dígitos), `entregas` (número `D-0001` por tenant, endereço, modo `entrega`/`agora`/`gratis`, forma e troco, `valor_cobrar`, status, acerto) e `entrega_eventos` (**append-only**, trigger barra update/delete). Funções `bairro_salvar` e `entregador_salvar` (só master/gerente), `entrega_criar` e `entrega_mover`. Regras: uma venda `varejo` vira **uma** entrega e passa a canal `delivery` (a gaveta não muda: o esperado lê sessão + forma); taxa **sempre do banco**; modo `agora` exige o caixa do próprio operador aberto; status `novo → separacao → pronto → em_rota → entregue | nao_entregue`, `novo → recusado`, `nao_entregue → pronto` (validado na função); **acerto** só no "Entregue", na sessão aberta naquele momento: **dinheiro vira suprimento** `acerto de entrega D-NNNN · <quem recebeu>`, PIX/cartão ficam em `entregas.acerto_forma/acerto_valor`; estoque não muda (já baixou na venda). App/site (`origem` 'app'/'site') ficam para a F5b. pgTAP **26**.
3. **App:** `src/app/pdv/delivery-actions.ts` (cadastros, listar, enviar, mover; tenant e usuário do servidor) · F9 (`VendasDiaModal`) com abas Balcão (botão **Enviar** na venda de balcão), **Delivery** (quadro `QuadroEntregas`: 5 colunas, SLA 45 min, aceitar/recusar/pronto/entregador/saiu/entregue/não entregue com motivo/tentar de novo, histórico, "na rua" a cobrar) e cadastros de **bairros/entregadores** (`CadastrosDelivery`) · `EnviarDeliveryModal` (bairro obrigatório, modo, forma, troco, aviso +18) · `RomaneioEntrega` (impressão 80 mm/A4, `D-0001`, caixa "COBRAR NA ENTREGA", troco a levar, **"NÃO É DOCUMENTO FISCAL"** — sem NFC-e) · relatório de fechamento ganhou **TAXAS DE ENTREGA (qtd)** por forma · `src/lib/dia.ts` (início do dia no fuso de SP).
4. **Testes:** pgTAP local 0001–0013 **323** verdes + ciclo preflight → rollback → preflight → reaplica OK · staging e produção gate exit 0 · gates **28/28** · e2e:pdv **55/55** (`P50` sem bairro recusa · `P51` romaneio com R$ 7,00 e troco, sem mexer no caixa · `P52` pronto → entregador → em rota · `P53` não entregue "Cliente ausente" → tentar de novo · `P54` entregue → suprimento de R$ 7,00 na sessão · `P55` relatório "TAXAS DE ENTREGA (1)"). A suíte desativa "Bairro E2E" e "Entregador E2E" no fim.
5. **Pegadinha (11/12, staging):** o `e2e:pdv` parou em P1/P22 por sobra de uso manual de 02/11 — sessão do Caixa #01 aberta pelo master e conta "joaquim" (R$ 0,00) aberta. Fechadas por SQL no staging (sessão com contado = esperado R$ 10,00). Se o `e2e:pdv` falhar com "Esta sessão é de outro operador" ou "Há N contas…", conferir `caixa_sessoes`/`comandas` abertas antes de mexer no teste.

## 0012 — Venda com estoque negativo (2026-10-14)

1. **Pedido:** a planilha entrou com estoque zerado e a venda/conta travava em "Estoque insuficiente". O cliente quer vender e acertar o estoque depois (entrada/inventário).
2. **Banco (`0012_estoque_negativo.sql`):** só `estoque_movimentar` muda (mesma assinatura). `saida_venda` e `consumo_ficha` podem deixar o saldo **negativo**; `transferencia_saida`, `perda` e `inventario` continuam recusando sem saldo (movimento físico). `ajuste` segue como antes.
3. **Trava por empresa:** `tenants.config.estoque.permitir_negativo` — **sem a chave = permitido**; `false` volta a recusar. Rollback (`0012_rollback.sql`) só liga a trava em todas as empresas. Cuidado: `empresa_salvar` substitui o `config` inteiro.
4. **Tela:** "Fechar conta" ganhou botão **← Voltar para a conta (Esc)** visível.
5. **QR Code PIX (mesma release):** ao receber (balcão e Conta; crédito não) o PDV pergunta **"Gerar QR Code PIX?"**. Sim → BR Code **estático com valor** (`src/lib/pix.ts`, CRC16 conferido com o exemplo do Manual do BCB; desenho com `qrcode-generator`) e a venda grava como **PIX** só no "PIX recebido" (o caixa confere no banco — não há confirmação automática). Não → grava na forma escolhida. Chave em `tenants.config.pix = {chave, nome, cidade, tipo}`; **só o master** cadastra/troca, no próprio modal (`salvarChavePix`).
6. **Conta mais rápida:** −/+ e leitor na conta mudam a tela **na hora** (otimista); o −/+ manda só a quantidade final após 350 ms; F12/Fechar conta espera tudo gravar. Confirmação **+18** agora também dentro do Fechar conta (antes ficava só na memória da tela e se perdia ao recarregar).
7. **Relatório de fechamento impresso:** `src/components/RelatorioFechamento.tsx` + `relatorioFechamento(sessaoId)` (caixa só a própria sessão). Abre **sozinho** ao fechar o turno e no botão "Imprimir leitura parcial" com o caixa aberto. Papel 80 mm/A4 (mesma `.area-impressao` do comprovante): vendas por forma (qtd e valor), descontos, ticket médio, recebimentos de crédito, sangrias/suprimentos com hora, gaveta (abertura → esperado × contado → sobra/falta), produtos vendidos, linhas de assinatura.
8. **Testes:** pgTAP `0012_test.sql` **8/8** (0003/0004/0005/0009/0011 intactos no PG16 local) · e2e:pdv **P14** agora liga a trava só durante o teste (helper `travaNegativo`); **P48** gera o QR com chave de teste temporária (`chavePixTeste`) ; **P49** confere o relatório que abre ao fechar (PIX R$ 4,49, sangria, esperado R$ 190,00, CAIXA CONFERE) → **49**. A suíte responde "sem QR" nas outras vendas (`receberPix`).

## 0011 — Conta de cliente no PDV + importador da planilha (2026-10-14)

1. **Pedido (14/10 16:36):** na adega o pessoal se reúne e consome como num bar, mas o dono não quer chamar de "mesa". Botão no PDV logo após "+ Produto novo" abre uma conta com o NOME do cliente; os pedidos entram nela; no fechamento: pagar tudo, dividir igual e **dividir por itens** (ex.: 10 cervejas, 3 caipirinhas e 5 whiskys entre 3 pessoas). O quadro das contas fica **logo abaixo da área do PDV**, sempre à vista. Desenho aprovado pelo cliente (`tela1/tela2-conta-cliente.png`).
2. **Banco (`0011_conta_cliente.sql`):** reaproveita `comandas`/`comanda_itens` (0005) com `nome`, `cliente_id` e `origem` ('bar' | 'pdv'). Funções: `conta_abrir` (sessão aberta; nome único entre as contas abertas do local), `conta_ajustar_item` (−/+; 0 remove), `conta_pagar_parte` (cada pessoa vira **uma venda** via `finalizar_venda_pdv_cliente` → +18, estoque, crédito com cliente e limite; CPF na nota; o pago sai da conta; sem item → a conta fecha sozinha). Estoque baixa **no pagamento**. Dividir igual = fração da quantidade (3 casas); pode dar 1 centavo de diferença.
3. **App:** botão **Conta de cliente (F6)** · quadro **Contas abertas** (cartões com nome, resumo, total e hora) · conta ativa na coluna da direita (itens do leitor entram nela, gravados no banco; "todos maiores de 18" por conta) · **Guardar conta** / **Fechar conta (F12)** → `FecharContaModal` (abas Pagar tudo · Dividir igual · Dividir por itens, colunas por pessoa com −/+, "Falta", forma e CPF por pessoa, "+ o que falta", **Receber** gera o comprovante de cada um) · `fecharCaixa` **barra** o fechamento com conta aberta.
4. **Importador (L3):** `scripts/importar-planilha.mjs` (sem dependência; prévia CSV; `--gravar`; `--desativar-antigos`; custo médio sem vírgula corrigido; CSOSN; unidade padronizada; setor → categoria; +18/fumígeno pelo NCM; estoque NÃO entra) e `scripts/backup-json.mjs` (todas as tabelas em JSON, sem Docker). Para a produção: backup → `adega-sb-docs\zerar-catalogo-e-vendas-PRODUCAO.sql` (recusa o staging) → importar.
5. **Testes:** pgTAP `0011_test.sql` **24/24** (PG16 local, com 0002–0010 intactos; rollback → preflight → reaplica OK) · gates **28/28** · e2e:pdv ganhou **P43–P47** (abrir conta, leitor na conta R$ 29,27, guardar, caixa barrado com conta aberta, dividir por itens 16,88 PIX + 12,39 dinheiro e a conta fecha) → **47**; a suíte fecha contas "Conta E2E %" que sobrarem de execução anterior.

## 0010 — base dos cadastros do novo layout (2026-10-14)

1. **Pedido:** aplicar o novo layout (produto, pessoa, empresa emitente) com a estrutura da planilha do sistema antigo (`Planilha1.xlsx`, 1.784 produtos, 38 colunas), a mesma dos 10 novos clientes. Análise e decisões em `adega-sb-docs\PRD-novo-layout-e-importacao.md`.
2. **Decisões do cliente (14/10 13:50):** estoque da planilha entra **zerado** e depois se faz inventário; **cada cliente com o próprio sistema** (site e banco separados), feito a partir desta base (corrigido pelo cliente às 13:49; `tenants.segmento` só indica o ramo deste sistema); novo layout **só nos 3 cadastros**; cartão do cliente **só bandeira + 4 dígitos**.
3. **Migration `0010_cadastros_completos.sql`** (só adiciona; nenhuma função antiga muda de assinatura):
   - `tenants`: segmento (ramo: adega, moda, doceria…), fantasia, IE, regime, contato, endereço, `ambiente_nfce`, `config` jsonb (abas DANFE, Venda, TEF e Outras).
   - `produtos`: `codigo` legado, fabricante, fornecedor, `unidade_comercial` (UN/CX/PC…; a `unidade` un/kg/l continua sendo a de estoque), `preco_custo`, `estoque_minimo`, `ultimo_reajuste`, `oculto_tabela`, CSOSN, ICMS, base, IPI, CST PIS/Cofins, pesos, IBS/CBS, cClassTrib, GTIN tributável, ANP, observação, foto, `origem_dados` e `revisar` (para o importador).
   - `clientes`: PF/PJ (`cnpj` único), RG/IE, endereço completo, `telefone_fixo` (o `telefone` segue sendo o celular/WhatsApp do PDV), vendedor, tipo de cliente, bloqueado, referências, `cartao_bandeira` e `cartao_final` (4 dígitos, check no banco).
   - Funções: `cnpj_valido`; `produto_salvar_ficha`, `cliente_salvar_ficha` e `empresa_salvar` (`p_dados jsonb`). A empresa só é alterada pelo master, e o estoque nunca entra pela ficha.
4. **Testes:** pgTAP **30/30** (`0010_test.sql`); 0002–0009 continuam verdes no PG16 local; preflight barra reaplicação; rollback testado (rollback → preflight OK → reaplica → 30/30).
5. **Próximas fases:** L3 importador da planilha → L2 tela de produto → L4 tela de pessoa → L5 tela de empresa. Certificado A1 e CSC ficam na F10 (Vault).
6. **Release:** `scripts\release-0010.ps1` leva junto a busca por código de barras (GTIN) e os docs/scripts com o endereço do Vercel.

## Hospedagem: Netlify → Vercel + impressão inteira (2026-10-13/14)

1. **Por quê:** os créditos do Netlify grátis acabaram em 11/10 e os deploys `dde602e` e `2811344` ficaram *Skipped*. O site continuou em `aaf7217`, sem CPF e sem impressão, e o cliente achou que a impressão "não abria".
2. **Como:** projeto Vercel importado do GitHub (`main`), 3 variáveis (ver "Contas e credenciais"), Redeploy. Validado em 13/10 15:21–16:46 com vendas reais do `pdv@`: abrir/fechar caixa ("Caixa confere."), CPF na nota, comprovante, recibo e troco.
3. **`05198f5` — impressão:** o papel ficava dentro do painel com rolagem e `max-height` da janela, e o Chrome cortava (em A4 saía só o logo). Agora `ReciboVenda` desenha uma cópia (`PapelRecibo copia`) via `createPortal` direto no `<body>` (`.area-impressao`). O `@media print` esconde todo o resto e fixa 76 mm de largura, sem `@page size`, então serve em A4 (Epson L3250) e em bobina de 80 mm. Os testids ficam só na cópia da tela.
4. **Pendências:** assinar o **Vercel Pro**; Site URL do Supabase prod → Vercel; `COSMOS_TOKEN` vai no Vercel.

## Cadastro pelo código de barras: nome + NCM + CEST automáticos (2026-10-11 04:30)

1. **Pedido:** "colocar o código de barras do produto e puxar dados cadastrais e fiscais automaticamente".
2. **`src/app/produtos/gtin.ts` (server action `consultarGtin`)**: (1) código já no nosso catálogo → avisa e não duplica; (2) **Bluesoft Cosmos** `GET https://api.cosmos.bluesoft.com.br/gtins/{gtin}.json` com header `X-Cosmos-Token` = **`COSMOS_TOKEN`** (env; só no servidor) → nome, marca, **NCM**, **CEST**; (3) **Open Food Facts** (grátis, sem fiscal) → nome e conteúdo. Timeout 6 s por base.
3. **Cadastro (`CadastroRapidoProduto`)**: botão **Buscar** ao lado do código + busca automática no Enter/saída do campo e ao abrir com código lido no PDV. Preenche só campo **vazio** (nome, conteúdo/unidade, NCM, CEST) e marca **+18** (NCM 2203–2208) e **fumígeno** (2402/2403). Faixa mostra a fonte. NCM/CEST são **sugestão** — contador confere antes da NFC-e (F10). Gravados em `produtos.ncm`/`produtos.cest` (colunas da 0003) logo após o `produto_criar`.
4. **Pendente do cliente:** criar conta em cosmos.bluesoft.com.br, gerar o token e gravar `COSMOS_TOKEN` no `.env.local` (staging) e no Vercel (Production, tipo Secret, depois Redeploy). Sem token funciona só a base aberta.

### L2 — Ficha completa do produto (mesma release 0011)
- `/produtos` → Editar abre `src/components/FichaProduto.tsx` (tela cheia, layout `novo layout\cadastro produtos001-003`): dados gerais, financeiro (custo ↔ margem sobre a venda ↔ preço; mudar preço preenche "último reajuste"), emissão NF-e/NFC-e, IBS/CBS, abas Observações/Foto/Outros. Salva por `salvarFicha` → `produto_salvar_ficha` (0010). Setor: texto com sugestões; nome novo cria a categoria.
- Estoque continua só por inventário/entrada (campo travado). Foto: placeholder (upload fica para depois).
- KPIs de `/produtos` contam no banco (antes contavam só as 500 linhas da lista). Chip "Para revisar" lista o que o importador marcou; salvar a ficha limpa `revisar`.
- Corrigido: o modal antigo mostrava "Sem categoria" (select com defaultValue antes das opções carregarem) e salvar apagava a categoria.
- "Novo produto" continua no cadastro rápido (com saldo inicial). Ficha para incluir: fase seguinte.

## "CPF na nota?" + comprovante e recibo no PDV (2026-10-11 04:00)

1. **Pedido do cliente:** deixar funcionando o fluxo do protótipo `pdv.html` (F12 → "CPF na nota?" → venda finalizada com cupom e recibo).
2. **Feito:** F12 abre `CpfNotaModal` (CPF do cliente identificado já vem preenchido; vazio = consumidor não identificado; Enter finaliza, Esc volta) → venda → `ReciboVenda` com abas **Comprovante** (80 mm, "NÃO É DOCUMENTO FISCAL") e **Recibo** (valor por extenso — `src/lib/extenso.ts`); no **Crédito** a 2ª aba vira **Termo de débito** com linha de assinatura. **Imprimir** = `window.print()` com CSS de bobina 80 mm (`globals.css @media print`). "Nova venda (Enter)" fecha.
3. **CPF digitado** é validado (DV, `src/lib/cpf.ts`, mesma regra da `cpf_valido`) e gravado em `vendas.cpf` logo após a venda (a função do banco só recebe o CPF do cadastro; sem migration). Dados do emitente em `src/lib/empresa.ts`.
4. **NFC-e NÃO é emitida nem simulada** — o protótipo mostrava "NFC-e em homologação"; no sistema real isso só entra na F10 (IE, certificado A1, CSC, enquadramento MEI×ME). Nada de chave de acesso ou "DANFE" em comprovante.
5. **Testes:** `e2e/pdv-funcional.cjs` ganhou `vender(pg, cpf)` (F12 → modal → Enter → lê o comprovante → fecha) usado em P14/P17/P32/P34/P38; **P42** confere `vendas.cpf` e o CPF impresso → **42** checks. Gates 28/28 (container, build Node 22).

## Redefinir senha + release de código (2026-10-11 02:15)

1. **Problema:** a senha inicial aparece UMA vez ao criar o usuário; o cliente criou `pdv@adegasb.com.br` e não copiou → sem como entrar.
2. **Correção:** `/admin/usuarios` ganhou **Redefinir senha** por linha (só master; nunca a própria conta): gera outra senha inicial (`senhaInicial()`), mostra uma vez e marca `deve_trocar_senha`. Sem migration.
3. **`scripts/release-codigo.ps1`** (ASCII, PS 5.1): release de código **sem** migration — checagens → `npm run e2e` → commit dos arquivos passados em `-Arquivos` → push → espera o CI do SHA → `merge --ff-only` + push `main`. Para na 1ª falha; log em `adega-sb-docs\release-codigo.log`. Para mudança com migration, copiar o `release-0009.ps1`.

## Layout único ADEGA SB (2026-10-10) — regra permanente

1. **Pedido do cliente (10/10):** "o projeto tem que funcionar expressamente neste layout que temos aqui da ADEGA SB". Outra IA tinha criado telas novas com um cabeçalho provisório e abas em pílula laranja que não existem nos protótipos. Auditoria: `adega-sb-docs\auditoria-cisa-2026-10-10.html`; plano: `adega-sb-docs\PRD-layout-adega-sb.md`.
2. **Contrato visual:** `/pdv` = `public/prototipos/pdv.html` (já estava). **Toda tela de gestão** = `public/prototipos/vendas.html` / `compras.html`:
   - cabeçalho `src/components/Topo.tsx` (client): logo + `ERP · <MÓDULO> · data` + módulos do papel em pílula (ativo `bg-acao-600`) + usuário + Sair. **Não criar outro cabeçalho.**
   - título `text-[21px] lg:text-[26px] font-extrabold` + subtítulo `" - descrição"` em `text-[14.5px] text-ink-soft`;
   - linha de **5 cartões de KPI** (`rounded-card border-line shadow-card`, rótulo `text-[11px] font-extrabold uppercase tracking-[.1em]`), clicáveis, **com dado real**;
   - abas/filtros em chips (ativo `bg-estrutura text-white`, inativo `bg-white border-line`);
   - busca `rounded-full` com ícone `Icone n="busca"` à esquerda; campos `rounded-full border-line shadow-card`; tabela `shadow-card` com cabeçalho em caixa-alta `bg-fundo/70`.
   - largura `max-w-[1440px] px-4 lg:px-8`.
3. **Entregue (L1–L4, validado no navegador 10/10 11:19–11:58):** Topo novo · `/estoque` (KPIs: produtos no local, no mínimo, sem saldo, a receber, inventários abertos) · `/bar` (KPIs: mesas livres, ocupadas, avulsas, em aberto, vendas do dia; caixa com bolinha de status) · `/painel`, `/admin/usuarios`, `/prototipos`, `/conta/senha`. Nenhum `data-testid` removido; nenhuma action/migration alterada.
4. **Correção junto:** contagem cega de inventário sem itens (local sem saldo) mostrava modal vazio → agora `data-testid="contagem-vazia"` com instrução de cancelar.

## Referência funcional (2026-10-07) — "o que já tínhamos"

1. Protótipos HTML: PDV (`pdv.html`, com site e app do cliente), Site, Vendas, Compras — em `adega-sb-docs\referencia\prototipos\` e dentro do app em `/prototipos` (só master/gerente). Dados **só no navegador**.
2. Especificação: `modulo-pdv.md` (53 regras), `modulo-vendas.md` (55), `modulo-compras.md` (29) = **137 regras**, **32 tabelas desenhadas**.
3. Cada protótipo vira módulo real: estoque F2 · PDV F3 · bar F4 · delivery/site F5 · plataformas F6 · distribuidora F7 · compras F8.
4. Pegadinha: no produto, todo valor é recalculado no servidor (nunca total vindo do navegador).

## Identidade visual

1. Brandbook 2026: azul `#232F3E`, laranja `#FF9900` (só marca/destaque), ação `#A85F00` (AA), pérola `#E9EAEC`, Source Sans 3.
2. Kit oficial em `adega-sb-docs\identidade-visual\`. **Pegadinha:** `symbol-*` = `logo-*` (kit sem símbolo isolado) → símbolo e favicons **provisórios** derivados (`public/brand/simbolo-*`, `src/app/icon.png`).

## Regras de negócio herdadas (valem para os próximos módulos)

1. Item `adulto`: confirmação de maioridade no PDV e no site/app (Lei 13.106/2015).
2. Item `fumigeno`: nunca fracionado, só embalagem lacrada, +18, fora do site e do app (Lei 9.294/1996).
3. Copão: CMV pela ficha técnica, markup 2,5 (2,0–3,0), arredonda ao múltiplo de R$ 5 mais próximo; fracionado arredonda para cima.
4. **Bar tem caixa próprio.** `copao_vender` (0005) recusa sessão de outro local (`sessao.local_id <> p_local`), então cada local bar precisa do próprio `caixas` + sessão aberta; `comanda_fechar` só exige mesmo tenant. O seed cria `Caixa #02 · Bar`.
5. **`comanda_fechar` não libera a mesa de propósito** — o log de status (`mesas_status_log`) fica auditável por etapa. O passo seguinte é `mesa_fechar`. A UI `/bar` chama os dois em sequência (e o `abrirMesa` se autocorrige: mesa com comanda já faturada → `mesa_fechar` + `mesa_abrir`), senão a mesa fica "ocupada" com uma comanda morta.
6. **`copao_vender` não recebe `p_maior18`** (só `comanda_adicionar` tem). O gate de +18 da venda avulsa é conferido na server action, no ponto de entrada do servidor.

## Regras de modelagem

1. UUID v4 · 2. `tenant_id` em toda tabela de negócio · 3. `local_id` onde há fato físico · 4. RLS deny-all + policy explícita · 5. **grants explícitos** · 6. sem JSON para dado consultável (exceção: snapshot de auditoria e payload bruto de webhook) · 7. dinheiro `numeric(12,2)`, quantidade `numeric(12,3)`.

## Pendências nomeadas

1. **Enquadramento e CNAE** (cliente + contador): MEI × ME; sem CNAE de bar, atacado e transporte. Bloqueia o fiscal.
2. **Endereço** (cliente): CNPJ no Montanhão × operação no Jardim Silvinia; IE a informar; confirmar grafia "Silvinia" × "Silvina".
3. ~~Produção~~ **RESOLVIDA 09/10** (roteiro de 24 passos executado; ver seção Produção).
4. ~~pgTAP nas bases~~ **RESOLVIDA 09/10:** 41/41 em staging e em produção.
5. **PDV em /prototipos no Netlify:** o Netlify servia `public/prototipos/index.html` no lugar da página `/prototipos` → arquivo renomeado para `pdv.html` (commit de correção). Validar em produção após o merge.
6. **Símbolo e favicons oficiais** (designer).
7. ~~**CI**: actions v5~~ **RESOLVIDA 11/12** (`checkout@v5`, `setup-node@v5`, Node `22.x` no `engines`).
15. **Commit feito na pasta de produção (02/12):** `a3789c1` (mesma árvore do `76db41d` do staging, outro e-mail de autor) travaria o `merge --ff-only` do release. Descartado em 11/12 com `git reset --hard origin/main`; cópia em `backup/a3789c1` (local, só na pasta de produção — pode apagar depois). Regra reforçada: **nada de commit em `F:\newproject\adega-sb\adega-sb`**.
16. **Contas nesta máquina (11/12):** CLI do Supabase **logada na conta da Adega** em 11/12 (`npx supabase@latest login`). O MCP do Supabase e o `vercel` CLI/MCP seguem em outras contas (time `nuvem-de-papel`). `gh`: 3 contas — `gh auth switch -u connection-adega-sb` antes de push. Para ver deploy/variáveis da Adega: painel do Vercel no time `connectionadegasb-4411`.
17. **Novo layout L4/L5:** `cliente_salvar_ficha` e `empresa_salvar` (0010) existem no banco, mas **nenhuma tela usa** (busca negativa no `src`, 11/12).
8. ~~Netlify~~ **REVISTA 13/10:** hospedagem = **Vercel** (Netlify sem créditos; apagado 14/10). Pendente: assinar Vercel Pro; Preview do `staging` com chaves de staging (opcional).
9. **Referências não anexadas:** `QA-PROCEDIMENTO-TESTES.md`, `GOVERNANCA-IA-E-DESENVOLVIMENTO.md`.
10. **Usuário de teste `CaixaTeste`** (`providercyber@gmail.com`) existe no staging — manter só no staging.
11. ~~**Rotação da `sb_secret_` do staging**~~ — **RESOLVIDA 09/10 15:01–15:05**: cliente gerou nova chave no Supabase (Project Settings → API Keys → **New secret key**, nome `netlifystaging`), salvou em `nova-secret-staging.txt`; a IA trocou no `.env.local` sem ecoar o valor, validou (chamada real: 28 produtos no staging), re-executou `e2e:pdv` **27/27** com a chave nova e apagou o arquivo. Chave antiga (colada no chat em 09/10) morta no painel.
12. **Catálogo de demonstração nas duas bases** (28 produtos, estoques fictícios, `motivo='carga inicial do catalogo de exemplo'`): substituir pelo catálogo real na fase 2 (0004) — apagar os de exemplo antes de importar. **Movimentação em 10/10:** o `e2e:pdv` zera estoque a cada rodada, então um inventário de teste (03:19) deixou os 28 produtos em saldo 0 — reposicionados com `entrada` auditada (`motivo='reposicionamento do catalogo de demonstracao'`) até a carga do catálogo real; e5 produtos de teste criados pelo E2E/cadastro rápido foram desativados (`ativo = false`, não dá para apagar: FK em `estoque_movimentos` que é append-only), deixando os 28 ativos do catálogo.
13. **"Entrei e o produto não existe"** — pedido do cliente resolvido em 10/10: cadastro no meio da venda no PDV e no bar (seção própria acima).
14. ~~**Delivery/App não têm tabela**~~ **Delivery do balcão RESOLVIDO 11/12** (`0013`, seção própria). Continua pendente a F5b: pedidos do **App** e do **site** (aba App do F9 segue com o aviso), carrinho e checkout.

---

**Contadores vivos** (2026-12-11 06:00): migrations **13** (`0001` … `0013`), **todas nas duas bases** · tabelas: **31** (31 com RLS, 0 sem; `0013` somou `bairros`, `entregadores`, `entregas`, `entrega_eventos`) · pgTAP **323** nos 13 arquivos (local; `0013` também em staging e produção) · E2E: gates **28/28** + funcional PDV **55/55** (`npm run e2e:pdv`, local, 11/12) · CI verde em `1c6b4cc` (staging `48733089803` + main `48733470469`, 11/12) e `77e5e0e` (staging `38641623378` + main `38642028550`, 14/10) · histórico até 11/10: funcional PDV 41/41 (11/10 01:23) · CI verde em `8ac5738`, `818ff3d`, `63cb16b`, `429e598`, `a63100b`, `742f566` (staging **e** main), `3887390` (staging `37956389987` + main `37956669676`), `f38bf9d` (docs, `37964264268`), `f160349` (staging `38021745683` + main `38022074731`), **`4c339b8`** (staging `38030579329` + main `38030940909`), **`87cfc77`** (staging `38035539719` + main `38035722109`) · rotas **18** (+ `/clientes`, `/produtos`, `/manifest.webmanifest`) + middleware · seed de demonstração: **28 produtos / 9 categorias / 2 caixas / 10 mesas / 3 copões** nas duas bases · usuários: staging **3**, produção **1** (master) · protótipo **40/40** · especificação **137** regras / **32** tabelas.
