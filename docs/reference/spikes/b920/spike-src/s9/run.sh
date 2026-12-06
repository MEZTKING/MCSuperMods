#!/bin/sh
# B920 S9: run.sh <26.3|26.4> <pack dir (b920-pack/mc-26.x)> <scratch dir> -- bundles the worker, writes the input and
# runs Electron under xvfb. Vanilla files stay in the scratch dir.
set -e
V=$1; PACK=$2; W=$3
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../../../../../.." && pwd)
case $V in 26.3) JV=26.3 ;; 26.4) JV=26.4-snapshot-7 ;; esac
mkdir -p "$W"
"$REPO/node_modules/.pnpm/esbuild@0.28.2/node_modules/esbuild/bin/esbuild" "$HERE/worker.ts" --bundle --format=iife \
  --platform=browser --minify --outfile="$W/worker.js" --log-level=warning
(cd "$REPO/packages/terrain" && node "$HERE/prepare.ts" "$PACK/data/b920" "$HOME/.gradle/caches/fabric-loom/$JV/minecraft-client.jar" "$W/input-$V.json" >&2)
ls -la "$W/worker.js" "$W/input-$V.json" >&2
ELECTRON=$(cd "$REPO/app" && node -e "console.log(require('electron'))")
xvfb-run -a "$ELECTRON" --no-sandbox "$HERE/electron-main.mjs" "$W/worker.js" "$W/input-$V.json" 2>&1 | grep RESULT | sed "s/^RESULT //"
