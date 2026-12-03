#!/usr/bin/env bash
#
# CompassAlpha — tell the owner that something on the server went wrong.
#
#   compass-alert.sh "<text>"             send the text
#   compass-alert.sh unit-failed <unit>   a systemd unit ended in failure
#                                         (OnFailure=compass-alert@%n.service)
#
# Where it goes: the Telegram chat named in ALERT_TELEGRAM_CHAT_ID in the
# server's .env (a person's or a group's numeric id; the bot must be able
# to write there). How: through the relay when TG_RELAY_URL and
# COMPASS_RELAY_KEY are set (a server that cannot reach Telegram itself),
# otherwise straight to the Bot API with TELEGRAM_BOT_TOKEN.
#
# Without ALERT_TELEGRAM_CHAT_ID nothing is sent: one line says so and the
# script exits 0, so a unit that calls it does not fail a second time. A
# message that could not be sent exits 1 with an `[alert] ERROR` line.
#
# The key and the token go to curl on its standard input, not on its
# command line, where every local account could read them (as F11 for the
# database password).

set -euo pipefail

# env_get (review OPS-32).
# shellcheck source=../lib/env.sh
source "$(dirname "${BASH_SOURCE[0]}")/../lib/env.sh"

ENV_FILE=${ENV_FILE:-/home/ubuntu/compass-alpha/.env}
# Telegram takes 4096 characters; the rest of a long text is in the journal.
MAX_TEXT=${ALERT_MAX_TEXT:-3500}

# A JSON string for any text: quotes, backslashes and line ends escaped,
# other control characters dropped.
json_string() {
  local s=$1 bs='\' quote='"' nl=$'\n' tab=$'\t'
  s=${s//"$bs"/"$bs$bs"}
  s=${s//"$quote"/"$bs$quote"}
  s=${s//"$nl"/"${bs}n"}
  s=${s//"$tab"/ }
  s=$(printf '%s' "$s" | tr -d '\000-\037')
  printf '"%s"' "$s"
}

# What to say.
case "${1:-}" in
  '')
    echo "usage: compass-alert.sh \"<text>\" | compass-alert.sh unit-failed <unit>" >&2
    exit 2
    ;;
  unit-failed)
    UNIT=${2:?unit-failed needs the name of the unit}
    RESULT=''
    if command -v systemctl > /dev/null 2>&1; then
      RESULT=$(systemctl show "$UNIT" -p Result --value 2> /dev/null || true)
    fi
    TEXT="CompassAlpha: $UNIT failed on $(hostname) at $(date -u '+%Y-%m-%d %H:%M UTC')."
    if [[ -n "$RESULT" ]]; then TEXT+=" Result: $RESULT."; fi
    TEXT+=$'\n'"Look: journalctl -u $UNIT -n 50 --no-pager"
    ;;
  *)
    TEXT=$1
    ;;
esac
TEXT=${TEXT:0:$MAX_TEXT}

# Where to send it.
CHAT_ID=$(env_get ALERT_TELEGRAM_CHAT_ID)
if [[ -z "$CHAT_ID" ]]; then
  echo "[alert] not sent, ALERT_TELEGRAM_CHAT_ID is not set in $ENV_FILE: $TEXT" >&2
  exit 0
fi
if [[ ! "$CHAT_ID" =~ ^-?[0-9]+$ ]]; then
  echo "[alert] ERROR: ALERT_TELEGRAM_CHAT_ID must be a number (a group's starts with -): $TEXT" >&2
  exit 1
fi
RELAY_URL=$(env_get TG_RELAY_URL)
RELAY_KEY=$(env_get COMPASS_RELAY_KEY)
BOT_TOKEN=$(env_get TELEGRAM_BOT_TOKEN)

BODY_FILE=$(mktemp)
OUT_FILE=$(mktemp)
trap 'rm -f "$BODY_FILE" "$OUT_FILE"' EXIT

if [[ -n "$RELAY_URL" && -n "$RELAY_KEY" ]]; then
  VIA=relay
  printf '{"method":"sendMessage","params":{"chat_id":%s,"text":%s}}' \
    "$CHAT_ID" "$(json_string "$TEXT")" > "$BODY_FILE"
  CONFIG=$(printf 'url = "%s"\nheader = "x-compass-key: %s"\n' "$RELAY_URL" "$RELAY_KEY")
elif [[ -n "$BOT_TOKEN" ]]; then
  VIA='the Bot API'
  printf '{"chat_id":%s,"text":%s}' "$CHAT_ID" "$(json_string "$TEXT")" > "$BODY_FILE"
  CONFIG=$(printf 'url = "https://api.telegram.org/bot%s/sendMessage"\n' "$BOT_TOKEN")
else
  echo "[alert] ERROR: no way to send (TG_RELAY_URL with COMPASS_RELAY_KEY, or TELEGRAM_BOT_TOKEN): $TEXT" >&2
  exit 1
fi

if ! printf '%s\n' "$CONFIG" | curl --config - \
  --silent --show-error --max-time 20 --retry 2 \
  --request POST --header 'content-type: application/json' \
  --data-binary "@$BODY_FILE" --output "$OUT_FILE"; then
  echo "[alert] ERROR: could not reach $VIA: $TEXT" >&2
  exit 1
fi
# The relay hands back the Bot API's answer as it is.
if ! grep -q '"ok"[[:space:]]*:[[:space:]]*true' "$OUT_FILE"; then
  echo "[alert] ERROR: $VIA refused the message ($(head -c 300 "$OUT_FILE")): $TEXT" >&2
  exit 1
fi
echo "[alert] sent through $VIA"
