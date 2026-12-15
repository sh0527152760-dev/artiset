#!/bin/sh
# Container start: apply migrations, optionally load demo data (temporary preview only), start the server.
set -e
npx drizzle-kit migrate
if [ "$DEMO_SEED" = "true" ]; then
  npx tsx --conditions=react-server scripts/seed.ts || echo "demo seed skipped"
fi
exec npx next start -p "${PORT:-3000}"
