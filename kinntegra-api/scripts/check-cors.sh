#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Deploy-time CORS smoke test.
#
# Why this exists: a plain `curl -X POST` passes even when CORS is broken,
# because curl does not send an Origin header or do a preflight. Browsers do,
# and that is what blocked production login the last time the CORS config was
# accidentally reverted to localhost. This script simulates a real browser
# preflight and asserts the Access-Control-Allow-Origin response header.
#
# Usage:
#   ./scripts/check-cors.sh                 # defaults: api.kinntegra.co.in + kinntegra.co.in
#   ./scripts/check-cors.sh <api_base_url> <expected_origin>
#   API_BASE=https://api.kinntegra.co.in EXPECTED_ORIGIN=https://kinntegra.co.in ./scripts/check-cors.sh
#
# Exit code: 0 on pass, 1 on fail. Chain it into your Kudu deploy step so a
# bad config fails the deploy instead of silently taking production down.
# ---------------------------------------------------------------------------

set -u

API_BASE="${1:-${API_BASE:-https://api.kinntegra.co.in}}"
EXPECTED_ORIGIN="${2:-${EXPECTED_ORIGIN:-https://kinntegra.co.in}}"
PROBE_PATH="${PROBE_PATH:-/api/appuser/authenticateuser}"

URL="${API_BASE}${PROBE_PATH}"

echo "[check-cors] Preflight ${URL}  Origin=${EXPECTED_ORIGIN}"

RESP_HEADERS="$(curl -sS -o /dev/null -D - \
    -X OPTIONS "${URL}" \
    -H "Origin: ${EXPECTED_ORIGIN}" \
    -H "Access-Control-Request-Method: POST" \
    -H "Access-Control-Request-Headers: content-type,authorization" \
    --max-time 15 || true)"

if [ -z "${RESP_HEADERS}" ]; then
    echo "[check-cors] FAIL: no response from ${URL} (network/DNS/firewall)"
    exit 1
fi

STATUS_LINE="$(printf '%s' "${RESP_HEADERS}" | head -n1 | tr -d '\r')"
ACAO="$(printf '%s' "${RESP_HEADERS}" | grep -i '^access-control-allow-origin:' | head -n1 | awk -F': ' '{print $2}' | tr -d '\r' | xargs || true)"

echo "[check-cors] ${STATUS_LINE}"
echo "[check-cors] Access-Control-Allow-Origin: '${ACAO}'"

if [ -z "${ACAO}" ]; then
    echo "[check-cors] FAIL: preflight returned no Access-Control-Allow-Origin header."
    echo "[check-cors] This is the exact failure that broke live login. Check CORS_ORIGINS on the API."
    exit 1
fi

# Allow either an exact match or a '*' wildcard (shouldn't happen with cors npm pkg + list)
if [ "${ACAO}" != "${EXPECTED_ORIGIN}" ] && [ "${ACAO}" != "*" ]; then
    echo "[check-cors] FAIL: ACAO '${ACAO}' does not match expected '${EXPECTED_ORIGIN}'."
    exit 1
fi

echo "[check-cors] PASS"
exit 0
