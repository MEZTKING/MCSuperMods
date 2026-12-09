#!/bin/bash
SCRATCH=${SCRATCH:?set SCRATCH to the folder holding b1184-probe (a scratch copy of engine-mod), the JDK and the outputs}
# b1184-chain.sh <mc> label:filter ...
mc=$1; shift
for lf in "$@"; do
  label=${lf%%=*}; filter=${lf#*=}
  $SCRATCH/b1184-run.sh $mc $label "$filter" || exit 1
done
echo CHAIN DONE >> $SCRATCH/b1184-logs/times.txt
