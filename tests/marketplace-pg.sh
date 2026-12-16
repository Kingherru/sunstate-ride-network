#!/usr/bin/env bash
# Runs the Marketplace award suite on a throwaway local PostgreSQL server so the simultaneous cases use
# independent sessions and transactions. Synthetic data only; the server and its files are removed afterwards.
set -euo pipefail
DIR=$(mktemp -d /tmp/marketplace-pg.XXXXXX); PORT=${MARKETPLACE_PG_PORT:-55439}
BIN=$(dirname "$(readlink -f "$(command -v postgres)")")
RUN=""; if [ "$(id -u)" = 0 ]; then U=${MARKETPLACE_PG_USER:-nobody}; chown "$U" "$DIR"; RUN="setpriv --reuid=$U --regid=$(id -g "$U") --clear-groups"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=127.0.0.1 -c fsync=off" -l "$DIR/log" -w start >/dev/null
MARKETPLACE_PG_URL="postgres://postgres@127.0.0.1:$PORT/postgres" bunx vitest run tests/marketplace-award-isolated.test.ts "$@"
