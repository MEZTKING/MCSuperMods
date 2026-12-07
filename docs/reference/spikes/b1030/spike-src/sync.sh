#!/bin/sh
# Copies the spike's Java, build and mod file into a scratch copy of engine-mod ($1), replacing the parity build's
# sources with the spike's own (the version seam WorldgenLevels is kept from engine-mod as it is).
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
R=$1
P=$R/parity/src/main/java/dev/mcsupermods/parity
cp "$HERE/gradle/build.gradle.kts" "$R/parity/build.gradle.kts"
rm -rf "$R/parity/src/main/resources" "$R/parity/src/test" "$P"
mkdir -p "$R/parity/src/main/resources" "$P"
cp "$HERE/gradle/fabric.mod.json" "$R/parity/src/main/resources/fabric.mod.json"
cp "$HERE/java/B1030SpikeTest.java" "$HERE/java/B1030Probe.java" "$P/"
for v in 26.3 26.4; do
  find "$R/parity/src/mc/$v/java/dev/mcsupermods/parity" -type f ! -name WorldgenLevels.java -delete
done
