#!/usr/bin/env bash
# Diff two cost snapshots from /app/memory/cost-snapshots.jsonl by tag.
# Usage:  ./cost_diff.sh <before-tag> <after-tag>
# Example: ./cost_diff.sh pre-exchange-baseline post-exchange-day1

set -euo pipefail
BEFORE_TAG="${1:-pre-exchange-baseline}"
AFTER_TAG="${2:-}"
STORE="/app/memory/cost-snapshots.jsonl"

if [[ -z "$AFTER_TAG" ]]; then
  echo "Usage: $0 <before-tag> <after-tag>" >&2
  echo "Available tags:" >&2
  python3 -c "
import json
for l in open('$STORE'):
  e=json.loads(l); print('  -', e['tag'], 'window=', e['window']['start'],'→',e['window']['end'])" >&2
  exit 1
fi

python3 - "$BEFORE_TAG" "$AFTER_TAG" "$STORE" <<'PY'
import json, sys
before_tag, after_tag, store = sys.argv[1:4]
entries = [json.loads(l) for l in open(store)]
def pick(tag):
    hits = [e for e in entries if e['tag'] == tag]
    if not hits: raise SystemExit(f"No snapshot with tag '{tag}' in {store}")
    return hits[-1]  # most recent
b, a = pick(before_tag), pick(after_tag)
print(f"BEFORE  tag={before_tag:<30}  window={b['window']['start']}→{b['window']['end']}  INR {b['total']:,.2f}")
print(f"AFTER   tag={after_tag:<30}  window={a['window']['start']}→{a['window']['end']}  INR {a['total']:,.2f}")
delta = a['total'] - b['total']
pct = (delta / b['total'] * 100) if b['total'] else 0.0
sign = '+' if delta >= 0 else ''
print(f"TOTAL Δ:  INR {sign}{delta:,.2f}  ({sign}{pct:.1f}%)")
print()
print(f"{'Resource':<48} {'BEFORE':>12} {'AFTER':>12} {'Δ':>12}")
print("-"*90)
all_keys = set(b['resources']) | set(a['resources'])
rows = []
for k in all_keys:
    bv = b['resources'].get(k, {'cost': 0.0})['cost']
    av = a['resources'].get(k, {'cost': 0.0})['cost']
    rows.append((k, bv, av, av - bv))
rows.sort(key=lambda x: -abs(x[3]))
for k, bv, av, d in rows[:15]:
    print(f"  {k[:46]:<46}  {bv:>10,.2f}  {av:>10,.2f}  {d:>+10,.2f}")
PY
