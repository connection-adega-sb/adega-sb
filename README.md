# ADEGA SB — sistema de gestão

Balcão (PDV), bar, depósito, delivery, plataformas de entrega e distribuidora. Next.js 15 + TypeScript + Supabase.
Regras de trabalho: **AGENTS.md** (leia antes de qualquer mudança). Documentação viva: `F:\newproject\adega-sb\adega-sb-docs`.

## Rodar local

```powershell
cd F:\newproject\adega-sb\adega-sb-staging
npm ci
Copy-Item .env.example .env.local   # chaves do STAGING; secret começa com sb_secret_ (não é o JWT Secret)
npm run dev                          # http://localhost:3000
```

## Validar antes de qualquer commit

```powershell
cd F:\newproject\adega-sb\adega-sb-staging
npm run type-check; npm run lint; npm run build; npm run e2e
```

`npm run e2e` sobe o build sozinho nas portas 3101/3102 (sem banco) e confere o fail-closed. Primeira vez na máquina: `npx playwright install chromium`.

## Banco (Supabase)

| Pasta | Conteúdo |
|---|---|
| `supabase/migrations/` | `0001` acesso · `0002` permissões · `0003` PDV e catálogo · `0004` estoque multilocal · `0005` bar · `0006` remover item da comanda · `0007` cadastro rápido de produto · `0008` clientes · `0009` crédito e produtos · `0010` cadastros completos · `0011` conta de cliente no PDV · `0012` estoque negativo na venda. Próxima: **`0013`** (rascunho de delivery em `adega-sb-docs\rascunhos\0013-delivery\`, fora do repo) |
| `supabase/preflight/` | roda antes da migration; recusa se ela já foi aplicada |
| `supabase/tests/` | pgTAP: um `NNNN_test.sql` por migration (297 asserts em 12 arquivos) + `rodar-pgtap-local.ps1` (Docker) |
| `supabase/rollback/` | desfaz a migration (ver o cabeçalho de cada arquivo) |

Node: **22.x** (`engines` no `package.json`; o mesmo na CI e no Vercel).

Ritual por migration (staging primeiro, produção antes do merge): preflight → migration → pgTAP. Passo a passo no AGENTS.md.

## Primeiro acesso

```powershell
cd F:\newproject\adega-sb\adega-sb-staging
node --env-file=.env.local scripts/criar-master.mjs seu-email@dominio "Seu Nome"
```

(No PowerShell, `npm run master -- ... "Nome Composto"` perde as aspas — use o `node` direto.)

A senha inicial aparece uma única vez. Entre em `/login`, troque a senha e crie a equipe em `/admin/usuarios`.

## Protótipos (referência funcional)

`/prototipos` (master/gerente): PDV com site, Site, Vendas, Compras — arquivos em `public/prototipos/`, dados só no navegador.

## Produção

Nunca editar código fora do staging. Produção: `https://adega-sb.vercel.app` (Vercel, branch `main`; até 13/10/2026 era Netlify). Ritual de release no AGENTS.md (seção Produção).
