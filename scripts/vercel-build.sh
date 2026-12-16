#!/bin/bash
# Build da Vercel (v1.9.7) — NEGRET'S
# Escolhe o schema do Prisma conforme a DATABASE_URL e cria as tabelas no
# banco automaticamente. Local (SQLite) e Neon (Postgres) usam o MESMO
# código: só muda a URL do banco nas variáveis de ambiente da Vercel.
set -e
echo "=== NEGRET'S — build Vercel ==="
if [ -z "$DATABASE_URL" ]; then
  echo "AVISO: DATABASE_URL vazia — gerando client SQLite. Painel/app vão falhar em produção até apontar o Neon (LEIA-ME cap. 10)."
  npx prisma generate
elif echo "$DATABASE_URL" | grep -qi "^postgres"; then
  echo "-> Neon/Postgres detectado: gerando client Postgres e criando/atualizando as tabelas (inclui BackupLoja do cap. 11)"
  npx prisma generate --schema prisma/schema.postgres.prisma
  npx prisma db push --schema prisma/schema.postgres.prisma --skip-generate
else
  echo "-> DATABASE_URL nao-Postgres — gerando client SQLite"
  npx prisma generate
fi
npm run build
