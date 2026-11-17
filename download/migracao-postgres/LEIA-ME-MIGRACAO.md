# MIGRAÇÃO PARA POSTGRES (NEON) — conserto definitivo das licenças "que não batem"

## Por que migrar (o que já aconteceu)

O site na Vercel grava o banco em **SQLite num disco temporário da função
serverless**. Cada instância tem seu próprio disco — e cada deploy/cold start
começa do zero. Já deu 3 sintomas:

1. **Dados sumiram no redeploy** (ativações e pagamentos apagados, lojas
   recriadas como trial);
2. **Loja fantasma** criada por um aparelho que sincronizou num banco vazio;
3. **Painel mostra 30 dias e o app mostra VITALÍCIO** — o painel gravou a
   ativação em uma instância e o app leu outra instância, que ainda guardava
   um VITALÍCIO de um teste anterior (o código só mostra "VITALÍCIA ATIVADA ·
   sem data de vencimento" quando o servidor responde `active` com vencimento
   nulo — assinatura exclusiva de uma ativação vitalício).

**Nenhum ajuste de código resolve isso** — é onde o banco está gravado. A
migração para um Postgres gerenciado (Neon, plano grátis) faz o painel, o app
e todas as instâncias lerem e escreverem no MESMO banco, que sobrevive a
deploys e cold starts.

O kit já está no projeto:

- `prisma/schema.postgres.prisma` — schema idêntico ao local, provider
  `postgresql`;
- `vercel.json` (esta pasta) — faz o build da Vercel criar/atualizar as
  tabelas no Neon automaticamente antes de cada deploy.

---

## Passo 1 — Criar o banco grátis no Neon (5 min)

1. Acesse **https://neon.tech** → *Sign up* (pode usar o Google/GitHub).
2. *Create project* → nome `negrets` → região **United States / São Paulo**
   (a mais próxima) → *Create*.
3. No painel, copie a **connection string** (botão *Connect*, formato:
   `postgresql://usuario:senha@ep-xxxx.neon.tech/neondb?sslmode=require`).
   Guarde essa string — é a nova `DATABASE_URL`.

## Passo 2 — Apontar a Vercel para o Neon (2 min)

1. Vercel → seu projeto (`ncia-cell-2`) → **Settings → Environment Variables**.
2. Crie/edite `DATABASE_URL` com o valor copiado do Neon (marque
   Production/Preview/Development).
3. Se existir alguma variável antiga apontando para arquivo (ex. `file:/tmp/...`),
   apague — só pode restar a do Neon.

## Passo 3 — Ativar o build novo e publicar (10 min)

1. Copie o **`vercel.json` desta pasta para a raiz do projeto** (ao lado do
   `package.json`). Ele faz o build rodar
   `npx prisma db push --schema=prisma/schema.postgres.prisma` antes de tudo —
   cria as tabelas no Neon automaticamente.
2. **Faça o deploy do projeto completo** (o ZIP desta versão). Isso também
   finalmente traz o build novo do painel (header arrumado, EXCLUIR inteiro no
   celular, opções 30/60/90/1 ano/vitalício).
3. Acompanhe o build na Vercel: a linha `prisma db push` deve aparecer e
   terminar com "in sync" / "The database is already in sync".

## Passo 4 — Reativar as lojas (uma única vez)

O Neon nasce vazio. No primeiro acesso de cada aparelho a loja é recriada como
trial de 30 dias. Entre no painel e **ative cada loja de novo** — a partir daí
a ativação fica gravada no Postgres e **sobrevive a qualquer deploy**.

## Passo 5 — Conferir que resolveu

1. Ative uma loja por 30 dias no painel → reabra o app → o selo nas
   Configurações mostra `🔵 PLANO 30 DIAS ATIVADO · vence em ...`.
2. Faça um redeploy (sem mudar nada) → **os dados continuam lá** — essa é a
   prova final (no SQLite eles sumiam).
3. Abra e feche o app várias vezes seguidas → o selo não alterna mais entre
   VITALÍCIA/TRIAL/30 DIAS.

## Opcional — testar local com o mesmo banco

O desenvolvimento local continua com SQLite (nada muda no seu `npm run dev`).
Para apontar o sistema local para o Neon:

```bash
npx prisma db push --schema=prisma/schema.postgres.prisma
DATABASE_URL="postgresql://..." npm run dev
```

## Observações

- Se um deploy futuro falhar na linha do `db push` (drift de schema), rode
  localmente `DATABASE_URL="<neon>" npx prisma db push
  --schema=prisma/schema.postgres.prisma` e faça o deploy de novo.
- O `prisma/schema.prisma` (sqlite) continua no projeto para o desenvolvimento
  local; a Vercel usa apenas o `schema.postgres.prisma` (via vercel.json).
- Não delete o projeto no Neon — o banco de produção passa a morar lá.
