#!/bin/bash
# Throwaway (B1138): one Chunker run, timed, with its whole console output kept.
#   CHUNKER_JAR=<the release jar> [JAVA=<java>] [XMX=4g] run-chunker.sh <in> <out> <format> [extra args]
# Writes <out>.log (the console) and <out>.time (wall seconds, peak resident memory from the
# process's VmHWM polled five times a second, exit status).
set -u
in=$1; out=$2; format=$3; shift 3
rm -rf "$out" "$out.log" "$out.time"
mkdir -p "$out"
start=$(date +%s.%N)
env -u JAVA_TOOL_OPTIONS -u _JAVA_OPTIONS "${JAVA:-java}" ${XMX:+-Xmx$XMX} -jar "$CHUNKER_JAR" -i "$in" -o "$out" -f "$format" "$@" > "$out.log" 2>&1 &
pid=$!
hwm=0
while kill -0 $pid 2>/dev/null; do
  v=$(awk '/VmHWM/ {print $2}' /proc/$pid/status 2>/dev/null)
  [ -n "${v:-}" ] && hwm=$v
  sleep 0.2
done
wait $pid
code=$?
wall=$(echo "$(date +%s.%N) - $start" | bc)
lines=$(tr '\r' '\n' < "$out.log" | grep -c .)
progress=$(tr '\r' '\n' < "$out.log" | grep -c '%$')
printf 'wall_seconds %.1f\npeak_rss_mb %d\nexit %d\nlog_lines %d\nprogress_lines %d\nout_mb %d\n' "$wall" $((hwm / 1024)) $code "$lines" "$progress" "$(du -sm "$out" | cut -f1)" > "$out.time"
echo "$format: exit $code, $lines lines ($progress progress), wall $(printf '%.1f' "$wall") s, peak $((hwm / 1024)) MB, out $(du -sm "$out" | cut -f1) MB; $(tr '\r' '\n' < "$out.log" | grep -v '%$' | tail -1)"
