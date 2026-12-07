#!/bin/sh
# Every play check of one target, one server at a time: play_all.sh <26.3|26.4> <prepared server folder>
#   <out root> <spike jar> <designs jar> <Fabric API jar> <port>
# Runs minecraft:normal (the control) and b1030:play_a to play_e through play.sh; each writes
# <out root>/<V>-<preset>/probe.json.
V=$1; PREP=$2; ROOT=$3; SPIKE=$4; DESIGNS=$5; API=$6; PORT=$7
HERE=$(cd "$(dirname "$0")" && pwd)
for P in minecraft:normal b1030:play_a b1030:play_b b1030:play_c b1030:play_d b1030:play_e; do
  N=$(echo "$P" | sed 's/.*://')
  echo "== $V $P"
  sh "$HERE/play.sh" "$V" "$PREP" "$P" "$ROOT/$V-$N" "$SPIKE" "$DESIGNS" "$API" "$PORT"
done
