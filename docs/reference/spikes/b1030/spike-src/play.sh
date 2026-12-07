#!/bin/sh
# A play check on a dedicated server (S13, S14, S18, S21): play.sh <26.3|26.4> <prepared server folder> <world type>
#   <out dir> <spike jar> <designs jar> <Fabric API jar> [port]
# The prepared folder is one run-fabric-server.ts made (fabric-server-launch.jar, libraries, versions, .fabric);
# the world is made from <world type> (b1030:play_a ... or minecraft:normal for the control) at seed 12345, with
# structures on; B1030Probe writes <out dir>/probe.json and halts the server.
set -e
V=$1; PREP=$2; TYPE=$3; OUT=$4; SPIKE=$5; DESIGNS=$6; API=$7; PORT=${8:-25801}
rm -rf "$OUT"; mkdir -p "$OUT/server/mods"
for f in fabric-server-launch.jar libraries versions .fabric; do cp -r "$PREP/$f" "$OUT/server/"; done
cp "$SPIKE" "$DESIGNS" "$API" "$OUT/server/mods/"
echo "eula=true" > "$OUT/server/eula.txt"
ESC=$(echo "$TYPE" | sed 's/:/\\:/')
cat > "$OUT/server/server.properties" <<PROPS
level-type=$ESC
level-seed=12345
generate-structures=true
online-mode=false
max-tick-time=-1
server-port=$PORT
spawn-protection=0
view-distance=4
simulation-distance=4
enable-rcon=false
PROPS
cd "$OUT/server" && B1030_PROBE_OUT="$OUT/probe.json" timeout ${B1030_PLAY_TIMEOUT:-1200} java -Xmx${B1030_PLAY_MEMORY:-3G} -jar fabric-server-launch.jar nogui > "$OUT/server.log" 2>&1 || true
grep "\[b1030\]" "$OUT/server.log" | sed 's/.*\[b1030\]/  /' || true
rm -rf "$OUT/server/libraries" "$OUT/server/versions" "$OUT/server/.fabric"
