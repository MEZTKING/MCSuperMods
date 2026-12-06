#!/bin/bash
# B900 spike (throwaway): a content jar of four project blocks (R18) around a released runtime jar taken out of a
# content jar built earlier (META-INF/jars/msm_runtime-<v>+mc<target>.jar). Usage: build_content.sh <26.3|26.4> <content-jar-with-runtime> <out.jar>
set -e
T=$1; SRC=$2; OUT=$3
D=$(mktemp -d); cp -r "$(dirname "$0")/content/." "$D/"
mkdir -p "$D/META-INF/jars"; (cd "$D" && unzip -q -o "$SRC" 'META-INF/jars/*')
RT=$(cd "$D" && ls META-INF/jars/ | head -1); V=${RT#msm_runtime-}; V=${V%.jar}
cat > "$D/fabric.mod.json" <<J
{"schemaVersion":1,"id":"b900_content","version":"1.0.0","name":"B900 content","environment":"*",
 "depends":{"fabricloader":">=0.20.1","fabric-api":"*","msm_runtime":">=$V"},"jars":[{"file":"META-INF/jars/$RT"}]}
J
rm -f "$OUT"; (cd "$D" && zip -q -r -X "$OUT" .); rm -rf "$D"; echo "$OUT ($RT)"
