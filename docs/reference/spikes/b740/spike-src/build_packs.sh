#!/bin/bash
# Writes the b740 pack for both versions, then the command block structures through MSM's own structure lowering.
set -e
S=$(cd "$(dirname "$0")" && pwd)
REPO=${B740_REPO:?set B740_REPO to the repository}
for v in 26.3 26.4; do python3 $S/make_pack.py $v $S/packs/$v/b740; done
(cd $S/ts && B740_REPO=$REPO B740_SCRATCH=$S $REPO/node_modules/.bin/vitest run --config vitest.config.mjs structure.test.ts >/dev/null)
ls $S/packs/26.3/b740/data/b740/structure
