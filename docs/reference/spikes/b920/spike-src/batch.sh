#!/bin/sh
# Runs every design in batches of $B920_BATCH (default 8), one game server at a time, then the specials, and merges
# the outputs: batch.sh <26.3|26.4> <scratch engine-mod> <designs jar> <pack dir> <out dir> [ids, comma list]
# A closed level's chunk holders stay on the heap (see B920SpikeTest), so each batch is a fresh server.
set -e
V=$1; R=$2; JAR=$3; PACK=$4; OUT=$5; IDS=$6
HERE=$(cd "$(dirname "$0")" && pwd)
N=${B920_BATCH:-8}
[ -n "$IDS" ] || IDS=$(python3 -c "import json,sys;print(','.join([d['id'] for d in json.load(open(sys.argv[1]))]+['probe']))" "$PACK/designs.json")
mkdir -p "$OUT"
k=0
for ids in $(python3 -c "import sys;a=sys.argv[1].split(',');n=int(sys.argv[2]);print(' '.join(','.join(a[i:i+n]) for i in range(0,len(a),n)))" "$IDS" "$N"); do
  k=$((k+1))
  echo "batch $k: $ids"
  B920_ONLY=$ids B920_OUT=$OUT/part-$V-$k.json "$HERE/run.sh" "$V" "$R" "$JAR" "$OUT/run-$V-$k" "msm_parity_tests:b920spike_test_measures_designs" > "$OUT/run-$V-$k.out" 2>&1 || echo "batch $k failed"
  grep -h "\[b920\]" "$OUT/run-$V-$k/server/run-fabric-server.log" | sed 's/.*\[b920\]/  /'
done
if [ -z "$6" ]; then
  B920_SPECIALS_OUT=$OUT/specials-$V.json "$HERE/run.sh" "$V" "$R" "$JAR" "$OUT/run-$V-specials" "msm_parity_tests:b920spike_test_measures_specials" > "$OUT/run-$V-specials.out" 2>&1 || echo "specials failed"
fi
python3 - "$OUT" "$V" <<'PY'
import glob, json, os, sys
out, v = sys.argv[1], sys.argv[2]
path = os.path.join(out, f'designs-{v}.json')
merged = json.load(open(path)) if os.path.exists(path) else {}
for p in sorted(glob.glob(os.path.join(out, f'part-{v}-*.json'))):
    merged.update(json.load(open(p)))
json.dump(merged, open(path, 'w'))
print('merged', len(merged), 'designs into', path)
PY
