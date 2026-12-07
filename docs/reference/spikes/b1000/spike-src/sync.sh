#!/usr/bin/env bash
# B1000 spike: copies the spike into a scratch copy of engine-mod (never the real one).
# Usage: sync.sh <scratch-engine-mod-dir>
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
dest="$1"
case "$dest" in */MCSuperMods/engine-mod|*/wt-*/engine-mod) echo "refusing to write into a real engine-mod: $dest" >&2; exit 1;; esac
pkg=dev/mcsupermods/runtime/gametest/b1000
mkdir -p "$dest/src/gametest/java/$pkg/mixin"
cp "$here"/java/shared/*.java "$here"/gametest/shared/*.java "$dest/src/gametest/java/$pkg/"
cp "$here"/java/shared/mixin/*.java "$dest/src/gametest/java/$pkg/mixin/"
for v in 26.3 26.4; do
  mkdir -p "$dest/src/mc/$v/gametest/$pkg"
  cp "$here"/java/mc-$v/*.java "$dest/src/mc/$v/gametest/$pkg/"
done
cp "$here/resources/fabric.mod.json" "$here/resources/b1000.client.mixins.json" "$dest/src/gametest/resources/"
mkdir -p "$dest/src/gametest/resources/assets/b1000"
cp -r "$here/resources/assets/b1000/." "$dest/src/gametest/resources/assets/b1000/"
echo "synced into $dest"
