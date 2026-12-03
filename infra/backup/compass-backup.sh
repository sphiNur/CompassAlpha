#!/usr/bin/env bash
#
# CompassAlpha — nightly Postgres backup.
#
# What it does:
#   1. Resolves DATABASE_URL from /home/ubuntu/compass-alpha/.env
#   2. Runs `pg_dump -Fc` (custom compressed format, fast restore)
#   3. Writes to /home/ubuntu/compass-backups/compass-YYYY-MM-DD-HHMMSS.dump
#   4. Verifies the dump opened cleanly (`pg_restore --list` must succeed
#      and the dump must be > 1 KiB — protects against silent failure
#      that produces a 0-byte file)
#   5. Rotates: deletes local dumps older than $RETENTION_DAYS (default 14)
#   6. Optionally uploads to S3-compatible storage if BACKUP_S3_BUCKET is
#      set in .env (works with Yandex / Tencent / MinIO / AWS via aws CLI)
#   7. Optionally calls BACKUP_HEARTBEAT_URL once everything above worked,
#      so a service that expects the call every night can say when a
#      night is missing (the unit's OnFailure= only covers a run that
#      started and failed)
#
# Designed to be run by systemd timer (see compass-backup.timer).
# Exit non-zero on any failure so systemctl status surfaces it.
#
# Restore: restore.sh, into a new database (docs/RUNBOOK.md, "Restore
# from a dump"); infra/backup/drill.sh rehearses it.

set -euo pipefail

# 2026-10-30: say so in the journal, in one greppable line, whenever the
# run fails — `set -e` alone exits silently on the failing command, and
# "no backup today" then looks like a quiet success to anyone reading
# `journalctl -u compass-backup` (alerting on it needs the owner's choice
# of channel: see docs/RUNBOOK.md "Backups").
trap 'rc=$?; echo "[backup] FAILED (exit $rc) at line $LINENO: $BASH_COMMAND" >&2' ERR

# F11: credentials go to pg_dump through PGPASSWORD, not argv.
# shellcheck source=pg-url.sh
source "$(dirname "${BASH_SOURCE[0]}")/pg-url.sh"
# env_get (review OPS-32).
# shellcheck source=../lib/env.sh
source "$(dirname "${BASH_SOURCE[0]}")/../lib/env.sh"

ENV_FILE=${ENV_FILE:-/home/ubuntu/compass-alpha/.env}
BACKUP_DIR=${BACKUP_DIR:-/home/ubuntu/compass-backups}
RETENTION_DAYS=${RETENTION_DAYS:-14}
MIN_SIZE_BYTES=${MIN_SIZE_BYTES:-1024}

# --- Load env ---------------------------------------------------------------
if [[ ! -f "$ENV_FILE" ]]; then
  echo "[backup] ERROR: $ENV_FILE not found" >&2
  exit 1
fi
# Read DATABASE_URL (and optional BACKUP_S3_* vars) without exporting
# every line — `.env` may contain secrets we don't want in our shell env.
DATABASE_URL=$(env_get DATABASE_URL)
if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "[backup] ERROR: DATABASE_URL not found in $ENV_FILE" >&2
  exit 1
fi

# 2026-07-30: dump as BACKUP_DATABASE_URL when it is set, not as the app
# role.
#
# The app role (`compass`) is deliberately NOT BYPASSRLS — deploy.ts has a
# hard gate (step 4a-pg) that aborts the deploy if it ever becomes so,
# because multi-tenant isolation rests on it. But pg_dump run as an
# RLS-constrained role cannot produce a complete dump; postgres refuses
# the COPY outright rather than silently emitting a partial table:
#
#   ERROR: query would be affected by row-level security policy for
#          table "member_permission_overrides"
#
# So this script could never have worked as written, and had in fact
# never produced a single backup file. The fix is a purpose-built role —
# `compass_backup`: LOGIN + BYPASSRLS + SELECT-only — rather than
# loosening the app role or dumping as the superuser. Set
# BACKUP_DATABASE_URL in the server .env to that role's connection string.
#
# The fallback keeps the script working on a box that has no dedicated
# role yet (a dev machine with RLS effectively unused), where the app
# role can still dump fine.
BACKUP_DATABASE_URL=$(env_get BACKUP_DATABASE_URL)
DUMP_URL="${BACKUP_DATABASE_URL:-$DATABASE_URL}"
if [[ -n "${BACKUP_DATABASE_URL:-}" ]]; then
  echo "[backup] using dedicated backup role from BACKUP_DATABASE_URL"
else
  echo "[backup] WARNING: BACKUP_DATABASE_URL unset — dumping as the app role." >&2
  echo "[backup]          If that role is subject to RLS, pg_dump will refuse." >&2
fi
BACKUP_S3_BUCKET=$(env_get BACKUP_S3_BUCKET)
BACKUP_S3_PREFIX=$(env_get BACKUP_S3_PREFIX)
BACKUP_S3_ENDPOINT=$(env_get BACKUP_S3_ENDPOINT)
BACKUP_HEARTBEAT_URL=$(env_get BACKUP_HEARTBEAT_URL)

# --- Prep dir ---------------------------------------------------------------
mkdir -p "$BACKUP_DIR"
TS=$(date -u +%Y-%m-%d-%H%M%S)
DUMP="$BACKUP_DIR/compass-$TS.dump"

# --- Dump -------------------------------------------------------------------
echo "[backup] starting pg_dump → $DUMP"
START=$(date +%s)
# -Fc: custom format (parallelizable on restore, internally compressed)
# --no-owner / --no-privileges keep the dump portable across hosts where
# the role names may differ on the restore side.
# The password goes through the environment (pg-url.sh): on the command
# line every local account could read it from ps / /proc for the whole
# dump, and the backup role bypasses RLS (security scan F11).
# Review OPS-34: a table someone holds an exclusive lock on (a long
# migration, a stuck ALTER) fails the dump after a minute, loudly, instead
# of hanging it; while a run hangs, the timer starts no other.
pg_url_split "$DUMP_URL"
pg_dump \
  --format=custom \
  --no-owner \
  --no-privileges \
  --lock-wait-timeout=60s \
  --file="$DUMP" \
  "$PG_URL_NOPASS"

ELAPSED=$(( $(date +%s) - START ))
SIZE=$(wc -c < "$DUMP" | tr -d ' ')
echo "[backup] pg_dump done — ${SIZE} bytes in ${ELAPSED}s"

# --- Verify -----------------------------------------------------------------
if [[ "$SIZE" -lt "$MIN_SIZE_BYTES" ]]; then
  echo "[backup] ERROR: dump is suspiciously small ($SIZE < $MIN_SIZE_BYTES bytes)" >&2
  rm -f "$DUMP"
  exit 1
fi
# `pg_restore --list` reads the dump's TOC. Catches a corrupt header that
# `pg_dump` somehow exited 0 on (shouldn't happen with -Fc but defensive).
if ! pg_restore --list "$DUMP" > /dev/null 2>&1; then
  echo "[backup] ERROR: dump TOC unreadable — file is corrupt" >&2
  rm -f "$DUMP"
  exit 1
fi
echo "[backup] dump verified"

# --- Rotate -----------------------------------------------------------------
# `find -mtime +N` matches files modified MORE than N*24h ago.
# Default 14 days. Disk is 30 GB free + each dump is ~MB, but we still
# clean to avoid surprises during data growth.
DELETED=$(find "$BACKUP_DIR" -maxdepth 1 -name 'compass-*.dump' -type f -mtime +"$RETENTION_DAYS" -print -delete | wc -l)
if [[ "$DELETED" -gt 0 ]]; then
  echo "[backup] rotated out $DELETED old dumps (older than ${RETENTION_DAYS}d)"
fi

# --- Optional: off-site to S3-compatible storage ----------------------------
# 2026-10-30: once BACKUP_S3_BUCKET is set, a missing CLI or a failed
# upload fails the run (exit 1). Both used to log WARN and exit 0, so the
# off-site copy could stop for weeks with the unit reporting success. The
# local dump is kept either way.
if [[ -n "${BACKUP_S3_BUCKET:-}" ]]; then
  if ! command -v aws > /dev/null 2>&1; then
    echo "[backup] ERROR: BACKUP_S3_BUCKET is set but the 'aws' CLI is not installed — no off-site copy (local dump kept: $DUMP)" >&2
    exit 1
  else
    PREFIX="${BACKUP_S3_PREFIX:-compass-backups}"
    REMOTE="s3://${BACKUP_S3_BUCKET}/${PREFIX%/}/compass-${TS}.dump"
    EXTRA_ARGS=()
    if [[ -n "${BACKUP_S3_ENDPOINT:-}" ]]; then
      EXTRA_ARGS+=("--endpoint-url" "$BACKUP_S3_ENDPOINT")
    fi
    echo "[backup] uploading to $REMOTE"
    if aws ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"} s3 cp "$DUMP" "$REMOTE" --only-show-errors; then
      echo "[backup] uploaded"
    else
      # The local copy is still on disk; the next run uploads its own
      # dump (earlier ones are not retried — copy them by hand).
      echo "[backup] ERROR: S3 upload failed — no off-site copy (local dump kept: $DUMP)" >&2
      exit 1
    fi
  fi
else
  # Said every night, so the journal never reads as if there were one.
  echo "[backup] no off-site copy: BACKUP_S3_BUCKET is not set (the dump is only on this disk)"
fi

# --- Optional: heartbeat ----------------------------------------------------
# Only after everything above worked, the off-site copy included. The URL
# goes to curl on its standard input: it is the only secret of such a
# service. A heartbeat that cannot be sent does not fail the run (the dump
# is good, and a failed unit stops deploys): the service at the other end
# reports the missing call, and this line is in the journal.
if [[ -n "${BACKUP_HEARTBEAT_URL:-}" ]]; then
  if printf 'url = "%s"\n' "$BACKUP_HEARTBEAT_URL" | curl --config - \
    --silent --show-error --fail --max-time 10 --retry 3 --output /dev/null; then
    echo "[backup] heartbeat sent"
  else
    echo "[backup] WARNING: heartbeat not sent (the backup itself is done: $DUMP)" >&2
  fi
fi

echo "[backup] done"
