#!/bin/sh
# Applies database migrations, then hands off to the server.
#
# `prisma migrate deploy` is idempotent, and the database is an SQLite file on
# the mounted volume, so this runs safely on every boot. It is called through the
# CLI's entry script rather than the node_modules/.bin symlink, because the
# symlink is not always preserved by every copy step.
set -e

if [ -n "$DATABASE_URL" ]; then
  echo "[entrypoint] applying migrations to ${DATABASE_URL}..."
  node node_modules/prisma/build/index.js migrate deploy
else
  echo "[entrypoint] DATABASE_URL is not set - skipping migrations." >&2
fi

exec "$@"
