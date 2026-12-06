#!/bin/sh
# Runs the spike GameTests on one version: run.sh <26.3|26.4> <scratch engine-mod> <designs jar> <out dir> [filter]
set -e
V=$1; R=$2; JAR=$3; OUT=$4; FILTER=${5:-msm_parity_tests:b920*}
REPO=$(cd "$(dirname "$0")/../../../../.." && pwd)
MC=$(grep '^minecraft_version=' "$R/versions/$V.properties" | cut -d= -f2)
LOADER=$(grep '^loader_version=' "$R/versions/$V.properties" | cut -d= -f2)
API=$(grep '^fabric_api_version=' "$R/versions/$V.properties" | cut -d= -f2)
mkdir -p "$OUT"
cd "$REPO" && node tools/run-fabric-server/index.ts --jar "$JAR" --no-runtime \
  --gametest "$R/parity/build/libs/msm_b920_spike-0.0.0+mc$V.jar" --gametest-filter "$FILTER" \
  --minecraft "$MC" --loader "$LOADER" --fabric-api "$API" --timeout 7000 --memory ${B920_MEMORY:-6G} \
  --work "$OUT/server" --report "$OUT/report.xml"
