#!/usr/bin/env bash
# B1000 spike: runs the server and client GameTests of the spike for one version in the scratch engine-mod.
# Usage: run.sh <scratch-engine-mod-dir> <26.3|26.4> <results-dir> [server|client|both]
set -uo pipefail
dest="$1"; mc="$2"; out="$3"; what="${4:-both}"
mkdir -p "$out"
export B1000_OUT="$out"
cd "$dest"
if [ "$what" != client ]; then
  ./gradlew runGameTest -Pmc="$mc" --console=plain > "$out/runGameTest.log" 2>&1; echo "runGameTest exit $?" >> "$out/exit.txt"
fi
if [ "$what" != server ]; then
  rm -rf build/run/clientGameTest/screenshots
  SDL_VIDEO_FORCE_EGL=1 LIBGL_ALWAYS_SOFTWARE=1 xvfb-run -a -s "-screen 0 1280x720x24" \
    ./gradlew runClientGameTest -Pmc="$mc" --console=plain > "$out/runClientGameTest.log" 2>&1
  echo "runClientGameTest exit $?" >> "$out/exit.txt"
  mkdir -p "$out/screenshots"; cp build/run/clientGameTest/screenshots/*b1000_* "$out/screenshots/" 2>/dev/null || true
fi
