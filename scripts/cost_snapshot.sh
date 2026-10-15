#!/usr/bin/env bash
# Kinntegra Azure cost snapshot utility.
#
# Writes one JSON line per run to /app/memory/cost-snapshots.jsonl so we can
# diff before/after the SQL Reservation exchange (and anything else).
#
# Usage:
#   ./cost_snapshot.sh                     # month-to-date
#   ./cost_snapshot.sh 2026-09-01 2026-09-30   # explicit window
#
# Prereqs: `az login` must have already been done in this shell / container.

set -euo pipefail
SUB=$(az account show --query id -o tsv 2>/dev/null)
if [[ -z "$SUB" ]]; then
  echo "ERROR: not logged in to az" >&2
  exit 1
fi

START="${1:-$(date -u +%Y-%m-01)}"
END="${2:-$(date -u +%Y-%m-%d)}"
TAG="${3:-adhoc}"

OUT="/app/memory/cost-snapshots.jsonl"
mkdir -p "$(dirname "$OUT")"

echo "Pulling cost ${START} → ${END} …"
BODY=$(cat <<JSON
{
  "type":"ActualCost","timeframe":"Custom",
  "timePeriod":{"from":"${START}T00:00:00+00:00","to":"${END}T23:59:59+00:00"},
  "dataset":{
    "granularity":"None",
    "aggregation":{"totalCost":{"name":"Cost","function":"Sum"}},
    "grouping":[
      {"type":"Dimension","name":"ResourceId"},
      {"type":"Dimension","name":"ReservationId"}
    ]
  }
}
JSON
)

RESP=""
for attempt in 1 2 3 4 5 6; do
  RESP=$(az rest --method POST \
    --uri "https://management.azure.com/subscriptions/${SUB}/providers/Microsoft.CostManagement/query?api-version=2024-08-01" \
    --body "$BODY" 2>&1) && break
  if echo "$RESP" | grep -q "429\|Too Many Requests"; then
    BACKOFF=$((attempt * 60))
    echo "  rate-limited (attempt $attempt) — sleeping ${BACKOFF}s"
    sleep "$BACKOFF"
    continue
  fi
  echo "$RESP" | head -3 >&2
  exit 1
done

if echo "$RESP" | grep -q "Too Many Requests\|^ERROR"; then
  echo "ERROR: still rate-limited after retries" >&2
  echo "$RESP" | head -3 >&2
  exit 1
fi

TMPFILE=$(mktemp)
printf '%s' "$RESP" > "$TMPFILE"

python3 - "$START" "$END" "$TAG" "$OUT" "$TMPFILE" <<'PY'
import sys, json
from datetime import datetime, timezone

start, end, tag, outfile, tmpfile = sys.argv[1:6]
with open(tmpfile) as f:
    raw = f.read()
try:
    d = json.loads(raw)
    cols = [c.get("name") for c in d["properties"]["columns"]]
    rows = d["properties"]["rows"] or []
except Exception as e:
    print("ERROR parsing cost response:", e, file=sys.stderr); print(raw[:400], file=sys.stderr); sys.exit(1)

# Build { resourceName : { "cost": X, "resId": full-id, "reservation": rid } }
by_resource = {}
for r in rows:
    cost = r[0] or 0.0
    rid  = (r[1] or "").strip()
    resv = (r[2] or "").strip()
    key  = rid.split("/")[-1] if rid else "(unassigned)"
    by_resource.setdefault(key, {"cost": 0, "resource_id": rid, "reservation_id": resv})
    by_resource[key]["cost"] = round(by_resource[key]["cost"] + cost, 2)
    if resv and not by_resource[key]["reservation_id"]:
        by_resource[key]["reservation_id"] = resv

total = round(sum(v["cost"] for v in by_resource.values()), 2)

entry = {
    "captured_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    "window": {"start": start, "end": end},
    "tag": tag,
    "currency": "INR",
    "total": total,
    "resources": dict(sorted(by_resource.items(), key=lambda kv: -kv[1]["cost"])),
}
with open(outfile, "a") as f:
    f.write(json.dumps(entry) + "\n")

print(f"Snapshot ({tag}) saved. Window {start} → {end}  Total INR {total:,.2f}")
print(f"Top 8 by cost:")
for k, v in list(entry["resources"].items())[:8]:
    reservation = f"  ↳ RI={v['reservation_id'][-12:]}" if v["reservation_id"] else ""
    print(f"  INR {v['cost']:>10,.2f}  {k[:50]}{reservation}")
PY
