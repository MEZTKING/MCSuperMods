#!/bin/bash
# B1139 spike, throwaway: runs the whole spike from a scratch folder and writes results/.
#
#   SCRATCH=<folder> JAVA25=<java 25 binary> SERVER_JAR=<26.3 server.jar> CHUNKER_CP=<classpath> ./run-all.sh
#
# SCRATCH is outside the repository and deleted by hand afterwards. CHUNKER_CP is the classpath of
# Chunker 1.21.0's CLI (its jar, or classes built from the tag with its libraries; README, "How").
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/../results"
: "${SCRATCH:?}" "${JAVA25:?}" "${SERVER_JAR:?}" "${CHUNKER_CP:?}"
LIBS="${CHUNKER_LIBS:-$CHUNKER_CP}"
mkdir -p "$OUT" "$SCRATCH"
cd "$SCRATCH"

chunker() { # <in> <out> <format>
  rm -rf "$2"; mkdir -p "$2"
  local start; start=$(date +%s.%N)
  java -Xmx3g -cp "$CHUNKER_CP" com.hivemc.chunker.cli.CLI -i "$1" -o "$2" -f "$3" 2>&1 \
    | grep -v "^Picked up" | tr '\r' '\n' | grep -v '^$' > "$2.log" || true
  echo "## $1 -> $3 ($(echo "$(date +%s.%N) - $start" | bc | cut -c1-5) s)" >> "$OUT/chunker-logs.txt"
  grep -v '%$' "$2.log" >> "$OUT/chunker-logs.txt"
}
rm -f "$OUT/chunker-logs.txt"

# 1. World A: land, markers, block entities, entities, biomes, three dimensions.
rm -rf java-a
node "$HERE/make-java-world.ts" "$JAVA25" "$SERVER_JAR" "$SCRATCH/java-a" > java-a.json 2>/dev/null
VERSIONS="1_26_60 1_21_130 1_18_30 1_17_0 1_12_0"
for v in $VERSIONS; do chunker java-a/world "bedrock-$v" "BEDROCK_$v"; done

# 2. What is in each Bedrock world, and is it what the Java world held?
for v in $VERSIONS; do
  node "$HERE/census.ts" "bedrock-$v" "$OUT/census-$v.json" > /dev/null
  shift=0; [ "$v" = 1_17_0 ] && shift=4
  node "$HERE/check-against-java.ts" java-a/world "bedrock-$v" "$OUT/check-against-java-$v.json" $shift > /dev/null
done

# 3. The LevelDB reader against the Java library on played-in databases.
mkdir -p dbx
javac -proc:none -cp "$LIBS" -d dbx "$HERE/DbExercise.java" "$HERE/DbGrow.java" 2> /dev/null
for c in ZLIB_RAW ZLIB NONE; do
  rm -rf "exercise-$c"; cp -r bedrock-1_26_60 "exercise-$c"
  java -cp "$LIBS:dbx" DbExercise "exercise-$c/db" "exercise-$c.truth" "$c" 2> /dev/null
  node "$HERE/check-leveldb.ts" "exercise-$c/db" "exercise-$c.truth" > "$OUT/leveldb-check-$c.json"
done
# The same again on that database closed and opened twice more, which leaves tables on level 0.
rm -rf exercise-level0; cp -r exercise-ZLIB_RAW exercise-level0
java -cp "$LIBS:dbx" DbExercise exercise-level0/db exercise-level0.truth ZLIB_RAW level0 2> /dev/null
node "$HERE/check-leveldb.ts" exercise-level0/db exercise-level0.truth > "$OUT/leveldb-check-level0.json"

# 4. NBT, .mcworld, .mcstructure.
node "$HERE/check-nbt.ts" bedrock-1_26_60 "$OUT/nbt-check.json" > /dev/null
node "$HERE/mcworld.ts" bedrock-1_26_60 mcworld "$OUT/mcworld.json" > /dev/null
node "$HERE/mcstructure.ts" bedrock-1_26_60 "$OUT/spike-box.mcstructure" "$OUT/mcstructure.json" > /dev/null

# 5. World B: every block state and every biome, to Bedrock and back.
rm -rf java-b; mkdir -p java-b
"$JAVA25" -Xmx1g -DbundlerMainClass=net.minecraft.data.Main -jar "$SERVER_JAR" --reports --output "$SCRATCH/gen" > /dev/null 2>&1
unzip -p "$SERVER_JAR" 'META-INF/versions/*/server-*.jar' > versions.jar
unzip -Z1 versions.jar | grep '^data/minecraft/worldgen/biome/.*\.json$' \
  | sed 's#data/minecraft/worldgen/biome/##; s#\.json$##' | sort > biomes.txt
rm versions.jar
node "$HERE/every-state.ts" plan gen/reports/blocks.json "$SCRATCH/java-b" biomes.txt > /dev/null
node "$HERE/make-java-world.ts" "$JAVA25" "$SERVER_JAR" "$SCRATCH/java-b" "$SCRATCH/java-b/commands.txt" > java-b.json 2>/dev/null
chunker java-b/world bedrock-b BEDROCK_1_26_60
chunker bedrock-b java-b-back JAVA_26_3
node "$HERE/every-state.ts" read java-b/world bedrock-b java-b-back java-b/positions.json every-state > /dev/null
cp every-state/every-state-summary.json every-state/every-state-examples.json every-state/every-biome.json "$OUT/"
# A second run of both conversions must give the same table.
chunker java-b/world bedrock-b2 BEDROCK_1_26_60
chunker bedrock-b2 java-b-back2 JAVA_26_3
node "$HERE/every-state.ts" read java-b/world bedrock-b2 java-b-back2 java-b/positions.json every-state-2 > /dev/null
cmp -s every-state/every-state-table.tsv every-state-2/every-state-table.tsv \
  && echo '{"secondRunSameTable":true}' > "$OUT/every-state-second-run.json" \
  || echo '{"secondRunSameTable":false}' > "$OUT/every-state-second-run.json"

# 6. Time and memory, on the small world and on a large database of the same chunks.
rm -rf big; mkdir -p big; cp bedrock-1_26_60/level.dat big/
java -Xmx2g -cp "$LIBS:dbx" DbGrow bedrock-1_26_60/db big/db 15 > big.json 2> /dev/null
: > "$OUT/timing.jsonl"
for m in scan census box; do node "$HERE/timing.ts" $m bedrock-1_26_60 >> "$OUT/timing.jsonl"; done
for m in scan checked census box; do node "$HERE/timing.ts" $m big >> "$OUT/timing.jsonl"; done

# 7. The reader's size.
node "$HERE/size.ts" > "$OUT/size.json"
echo done
