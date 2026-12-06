#!/usr/bin/env bash
# Records fixtures/redstone-parity/expectations.json on the real game (plan brief B909): writes the
# builds from the spike's cases and the showroom's contraptions, builds the msm_runtime jar of each
# version and plays every case twice on each version with -PupdateRedstoneParity. The run fails,
# and names the cases, if the two runs of any case differ. Needs node, pnpm's install and JDK 25
# (JAVA_HOME). Run from anywhere: bash fixtures/redstone-parity/record.sh [26.3 26.4]
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
versions=("$@")
if [ "${#versions[@]}" -eq 0 ]; then versions=(26.3 26.4); fi
cd "$root"
node fixtures/redstone-parity/make_builds.ts
cd "$root/engine-mod"
for mc in "${versions[@]}"; do
  ./gradlew jar -Pmc="$mc"
  ./gradlew -p parity redstoneParity -Pmc="$mc" -PupdateRedstoneParity
done
echo "Recorded ${versions[*]}; now run: pnpm --filter @msm/sim exec vitest run test/redstone-parity.test.ts"
