#!/usr/bin/env bash
# NEGRET'S — build da Vercel: instala o Prisma, gera o client e cria/atualiza as tabelas.
# Com DATABASE_URL começando com "file:" usa SQLite local (o provider é trocado só durante o build).
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -n "${DATABASE_URL:-}" ]; then
  case "$DATABASE_URL" in
    file:*)
      sed -i 's/provider = "postgresql"/provider = "sqlite"/' prisma/schema.prisma
      ;;
  esac
  npx --yes prisma@5.16.2 generate
  npx --yes prisma@5.16.2 db push --accept-data-loss
else
  echo "AVISO: DATABASE_URL não definida — /api/lic e /api/backup respondem 503 até configurar." >&2
  npx --yes prisma@5.16.2 generate || true
fi
