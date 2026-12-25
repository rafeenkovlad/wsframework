#!/usr/bin/env bash
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="${ADMIN_SRC:-$ROOT/../lovable/happy-hello}"   # переопределяется ADMIN_SRC=...
DST="$ROOT/container/admin/app"
mkdir -p "$DST"
rsync -a --delete \
  --exclude node_modules --exclude dist --exclude .git \
  --exclude 'bun.lock*' --exclude '*.local' \
  "$SRC/" "$DST/"
echo "Синхронизировано: $SRC -> $DST"
