#!/bin/bash
# Exports the four sample projects' content jars for one run of the spike (the exporters' golden tests write them
# when MSM_SAMPLE_*_OUT is set). S is the scratch folder holding the worktree (wt-b1156), the B1076 runtime jars and b1156/.
S=${SCRATCH:?}
cd $S/wt-b1156
for v in 26.3 26.4; do
  export MSM_TARGET_ID=mc-$v MSM_RUNTIME_JAR=$S/b1076/srv/$v/mods/msm_runtime-1.5.27+mc$v.jar
  O=$S/b1156/jars/$v
  MSM_SAMPLE_MOD_OUT=$O/sample-mod pnpm --filter @msm/exporters exec vitest run --maxWorkers=2 test/sample-mod.golden.test.ts 2>&1 | tail -5
  MSM_SAMPLE_CREATURES_OUT=$O/sample-creatures pnpm --filter @msm/exporters exec vitest run --maxWorkers=2 test/sample-creatures.golden.test.ts 2>&1 | tail -5
  MSM_SAMPLE_MACHINES_OUT=$O/sample-machines pnpm --filter @msm/exporters exec vitest run --maxWorkers=2 test/sample-machines.golden.test.ts 2>&1 | tail -5
  MSM_SAMPLE_PORTALS_OUT=$O/sample-portals pnpm --filter @msm/exporters exec vitest run --maxWorkers=2 test/sample-portals.golden.test.ts 2>&1 | tail -5
done
find $S/b1156/jars -name "*.jar"
