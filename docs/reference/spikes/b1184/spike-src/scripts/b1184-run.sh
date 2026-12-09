#!/bin/bash
SCRATCH=${SCRATCH:?set SCRATCH to the folder holding b1184-probe (a scratch copy of engine-mod), the JDK and the outputs}
# b1184-run.sh <mc 26.3|26.4> <label> <filter>
mc=$1; label=$2; filter=$3
cd $SCRATCH/b1184-probe/engine-mod
export JAVA_HOME=$SCRATCH/jdk25/jdk-25.0.5.1+2
export PATH=$JAVA_HOME/bin:$PATH
log=$SCRATCH/b1184-logs/$mc-$label.log
mkdir -p $SCRATCH/b1184-logs
start=$(date +%s)
./gradlew -p parity jar -Pmc=$mc --offline -q > $log 2>&1 || { echo "BUILD FAILED" >> $log; exit 1; }
./gradlew -p parity b1184Probe -Pmc=$mc --offline -q -Pb1184Repo=$SCRATCH/wt-b1184 -Pb1184Out=$SCRATCH/b1184-out/mc-$mc "-Pb1184Filter=$filter" >> $log 2>&1
rc=$?
end=$(date +%s)
cp parity/build/b1184-server/logs/latest.log $SCRATCH/b1184-logs/$mc-$label.server.log 2>/dev/null
echo "$mc $label rc=$rc seconds=$((end-start))" >> $SCRATCH/b1184-logs/times.txt
echo "DONE rc=$rc seconds=$((end-start))"
