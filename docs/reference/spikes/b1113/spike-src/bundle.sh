#!/usr/bin/env bash
# Bundles one spike entry (TypeScript, importing the workspace's sources) for Node with the
# repository's own esbuild, so it runs without a package of its own. Throwaway; nothing builds it.
# Usage: bundle.sh <entry.ts> <out.mjs>
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../../../../.." && pwd)"
esbuild="$repo/node_modules/.pnpm/esbuild@0.28.2/node_modules/esbuild/bin/esbuild"
"$esbuild" "$1" --bundle --platform=node --format=esm --target=node22 --outfile="$2" \
  --log-level=warning \
  --alias:@msm/core="$repo/packages/core/src/index.ts" \
  --alias:@msm/plugin-api="$repo/packages/plugin-api/src/index.ts" \
  --alias:@msm/plugin-structures="$repo/packages/plugins/structures/src/index.ts" \
  --alias:@msm/schemas="$repo/packages/schemas/src/index.ts" \
  --banner:js="import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);"
