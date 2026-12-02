#!/usr/bin/env bash
# Backup of the Postgres database (pg_dump, safe while it runs) and of the
# app's storage/ volume. Keeps KEEP_DAYS days of database dumps and the newest
# STORAGE_KEEP storage archives in backups/.
#
# On the server, from cron (crontab -e):
#   15 3 * * * /srv/my-laravel/backup.sh >> /srv/my-laravel/backups/backup.log 2>&1
#
# Copy backups/ off the server too: a backup on the same disk is not enough.
set -euo pipefail
cd "$(dirname "$0")"

KEEP_DAYS=${KEEP_DAYS:-14}
STORAGE_KEEP=${STORAGE_KEEP:-2}
stamp=$(date +%Y%m%d-%H%M%S)
mkdir -p backups
trap 'echo "$(date -Is) backup failed (line $LINENO)" >&2; rm -f backups/*.tmp' ERR

# The database. User and name come from the container's own environment.
db=my-laravel-$stamp.sql.gz
docker compose exec -T postgres sh -c 'pg_dump --clean --if-exists -U "$POSTGRES_USER" "$POSTGRES_DB"' \
	| gzip > "backups/$db.tmp"
if ! gzip -t "backups/$db.tmp" || ! zcat "backups/$db.tmp" | grep -q "PostgreSQL database dump complete"; then
	echo "$(date -Is) backup failed: the dump is empty or broken" >&2
	rm -f "backups/$db.tmp"
	exit 1
fi
mv "backups/$db.tmp" "backups/$db"
find backups -name 'my-laravel-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
echo "$(date -Is) backups/$db ($(du -h "backups/$db" | cut -f1))"

# The app's files (uploads). Each archive holds all files, so only the
# newest STORAGE_KEEP are kept.
files=my-laravel-storage-$stamp.tar.gz
docker compose exec -T app tar -C /app/storage -czf - app > "backups/$files.tmp"
mv "backups/$files.tmp" "backups/$files"
ls -1t backups/my-laravel-storage-*.tar.gz | tail -n +"$((STORAGE_KEEP + 1))" | xargs -r rm -f
echo "$(date -Is) backups/$files ($(du -h "backups/$files" | cut -f1))"
