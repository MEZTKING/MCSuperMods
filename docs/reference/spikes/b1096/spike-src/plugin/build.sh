#!/usr/bin/env bash
# B1096 throwaway: builds the spike plugin with javac alone (no Gradle), against paper-api and its libraries from
# tools/run-paper-server's cache, with Rhino 1.9.2's classes merged into the jar (not relocated).
# build.sh <plugin name> <out.jar> <paper cache dir> <rhino jar> [nopack]
set -euo pipefail
name=$1; out=$2; cache=$3; rhino=$4; pack=${5:-pack}
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
cp=$(find "$cache/libraries" -name '*.jar' | tr '\n' ':')$rhino
mkdir -p "$work/classes"
"$JAVA_HOME/bin/javac" -nowarn -d "$work/classes" -cp "$cp" --release 25 $(find "$here/src" -name '*.java') 2>&1 | grep -v '^Note:' || true
cp -r "$here/resources/." "$work/classes/"
if [ "$pack" = nopack ]; then rm -rf "$work/classes/b1096pack"; fi
find "$work/classes/b1096pack" -name '*.mcfunction' -exec sed -i "s/msm_signal_PLUGIN/msm_signal_$name/" {} + 2>/dev/null || true
cat > "$work/classes/paper-plugin.yml" <<YML
name: $name
version: '0.1'
main: dev.mcsupermods.spike.b1096.SpikePlugin
bootstrapper: dev.mcsupermods.spike.b1096.SpikeBootstrap
api-version: '26.3'
YML
mkdir -p "$work/classes/META-INF/licenses"
echo "Rhino is MPL-2.0 (https://www.mozilla.org/MPL/2.0/); the spike copies no text." > "$work/classes/META-INF/licenses/rhino-LICENSE.txt"
(cd "$work/classes" && unzip -qo "$rhino" -x 'META-INF/MANIFEST.MF' 'module-info.class' 'META-INF/versions/*')
rm -f "$out"
(cd "$work/classes" && "$JAVA_HOME/bin/jar" --create --file "$out" --no-manifest -C . .)
rm -rf "$work"
ls -l "$out"
