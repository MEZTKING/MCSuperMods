#!/bin/bash
# usage: start-server.sh <server-dir> <java-home> ; starts, waits for Done, stops, prints timings
S=$1; JH=$2; cd $S; rm -f console.log; s=$(date +%s.%N)
( sleep 1; while ! grep -q 'Done (' console.log 2>/dev/null; do sleep 1; if ! kill -0 $$ 2>/dev/null; then exit; fi; done; sleep 3; echo stop ) | timeout 600 $JH/bin/java @user_jvm_args.txt @$(ls libraries/net/neoforged/neoforge/*/unix_args.txt) --nogui > console.log 2>&1
echo "server exit $? wall $(echo "$(date +%s.%N) - $s" | bc) s"
grep -E 'Done \(|B1400|ERROR|Exception|mods? (loaded|found)|Loading [0-9]+ mods' console.log | grep -v '^\s*at ' | cut -c1-260 | head -40
