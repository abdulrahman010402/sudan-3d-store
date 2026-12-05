#!/usr/bin/env bash
# Restore a backup made by scripts/backup.sh. Schema must exist first: npm run db:migrate against the target DB.
# Usage: bash scripts/restore.sh <backup-dir> [target DATABASE_URL]
set -euo pipefail
cd "$(dirname "$0")/.."
SRC=$1; TARGET=${2:-${DATABASE_URL:-postgresql://store:store@localhost:5432/sudan_store}}; TARGET=${TARGET%%\?*}
[ -f .env ] && set -a && . ./.env && set +a
TABLES=$(for f in "$SRC"/data/*.csv; do basename "$f" .csv; done | paste -sd' ' -)
[ -z "$TABLES" ] && { echo "no csv files in $SRC/data"; exit 1; }
# FK-safe: one session, constraints suspended, truncate everything first, then load in any order.
ARGS=(-c "set session_replication_role='replica'")
TRUNC=$(echo "$TABLES" | tr ' ' '\n' | sed 's/^/"/;s/$/"/' | paste -sd',' -)
ARGS+=(-c "truncate $TRUNC cascade")
for t in $TABLES; do ARGS+=(-c "\copy \"$t\" FROM '$SRC/data/$t.csv' CSV HEADER"); done
ARGS+=(-c "set session_replication_role='origin'")
psql "$TARGET" "${ARGS[@]}"
[ -f "$SRC/files.tar.gz" ] && { SD=${STORAGE_DIR:-./storage-private}; [ -d "$SD" ] || SD=apps/web/storage-private; tar -xzf "$SRC/files.tar.gz" -C "$(dirname "$SD")"; }
echo "restored from $SRC"
