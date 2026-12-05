#!/usr/bin/env bash
# Phase 4 launch readiness: data backup of Postgres (per-table CSV via psql \copy, client-side so any psql version works)
# + private file storage (receipts, waybills). Schema is re-applied from Prisma migrations on restore.
# Usage: bash scripts/backup.sh [BACKUP_DIR]   (defaults: ./backups; reads DATABASE_URL/STORAGE_DIR from .env or the environment)
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a
DB=${DATABASE_URL:-postgresql://store:store@localhost:5432/sudan_store}; DB=${DB%%\?*}
STORAGE=${STORAGE_DIR:-./storage-private}; [ -d "$STORAGE" ] || [ ! -d apps/web/storage-private ] || STORAGE=apps/web/storage-private
OUT=${1:-./backups}; TS=$(date +%Y%m%d-%H%M%S); D="$OUT/backup-$TS"; mkdir -p "$D/data"
for t in $(psql "$DB" -Atc "select tablename from pg_tables where schemaname='public' order by tablename"); do
  psql "$DB" -c "\copy \"$t\" TO '$D/data/$t.csv' CSV HEADER"
done
[ -d "$STORAGE" ] && tar -czf "$D/files.tar.gz" -C "$(dirname "$STORAGE")" "$(basename "$STORAGE")" || echo "note: no $STORAGE directory, skipped file archive"
echo "backup written: $D ($(ls "$D/data" | wc -l) tables$( [ -f "$D/files.tar.gz" ] && echo " + files.tar.gz" ))"
