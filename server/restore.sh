#!/usr/bin/env bash
# Replace the database with a backup from backups/. The current data is
# backed up first, so a wrong restore can be undone.
#
# Usage: ./restore.sh backups/my-laravel-YYYYMMDD-HHMMSS.sql.gz
#
# The site is down while it runs (Caddy shows the maintenance page).
set -euo pipefail
cd "$(dirname "$0")"

FILE=${1:?usage: ./restore.sh backups/my-laravel-….sql.gz}
[ -f "$FILE" ] || { echo "no such file: $FILE" >&2; exit 1; }
gzip -t "$FILE"

echo "== backing up the current data first"
./backup.sh

echo "== stopping the app"
docker compose stop app worker scheduler

echo "== importing $FILE"
# The dump was made with --clean: it drops and recreates each table.
gunzip -c "$FILE" | docker compose exec -T postgres sh -c 'psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" "$POSTGRES_DB"'

echo "== starting the app"
docker compose up -d --wait app worker scheduler
echo "== restored $FILE"
