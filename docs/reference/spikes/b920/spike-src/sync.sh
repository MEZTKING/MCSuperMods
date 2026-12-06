#!/bin/sh
# Copies the spike's Java, build and mod file into the scratch engine-mod copy ($1).
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
R=$1
cp "$HERE/gradle/build.gradle.kts" "$R/parity/build.gradle.kts"
cp "$HERE/gradle/fabric.mod.json" "$R/parity/src/main/resources/fabric.mod.json"
cp "$HERE/java/B920SpikeTest.java" "$R/parity/src/main/java/dev/mcsupermods/parity/"
for v in 26.3 26.4; do cp "$HERE/java/mc-$v/B920Starts.java" "$R/parity/src/mc/$v/java/dev/mcsupermods/parity/"; done
