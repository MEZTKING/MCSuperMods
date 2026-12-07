#!/bin/sh
# Runs the spike's GameTest on one version: run.sh <26.3|26.4> <scratch engine-mod> <out dir> <jobs file> <data jar>...
set -e
V=$1; R=$2; OUT=$3; JOBS=$4; shift 4
REPO=$(cd "$(dirname "$0")/../../../../.." && pwd)
MC=$(grep '^minecraft_version=' "$R/versions/$V.properties" | cut -d= -f2)
LOADER=$(grep '^loader_version=' "$R/versions/$V.properties" | cut -d= -f2)
API=$(grep '^fabric_api_version=' "$R/versions/$V.properties" | cut -d= -f2)
JARS="--jar $1"; shift
for j in "$@"; do JARS="$JARS --extra $j"; done
mkdir -p "$OUT"
cd "$REPO" && B1030_JOBS=$JOBS B1030_OUT=$OUT node tools/run-fabric-server/index.ts $JARS --no-runtime \
  --gametest "$R/parity/build/libs/msm_b1030_spike-0.0.0+mc$V.jar" --gametest-filter "msm_parity_tests:b1030spike_test_measures" \
  --minecraft "$MC" --loader "$LOADER" --fabric-api "$API" --timeout ${B1030_TIMEOUT:-7000} --memory ${B1030_MEMORY:-6G} \
  --work "$OUT/server" --report "$OUT/report.xml"
