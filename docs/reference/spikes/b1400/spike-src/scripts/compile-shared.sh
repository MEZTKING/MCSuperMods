#!/bin/bash
# usage: compile-shared.sh <mc> <neoforge-cp-file> <fabric-cp-file|none> <geckolib-jar> <out-dir> [exclude-fabric]
S=/tmp/claude-0/s/250447040010/scratchpad; R=$S/wt-b1400/engine-mod
MC=$1; NCP=$(cat $2); FCP=""; [ "$3" != none ] && FCP=":$(cat $3)"; GL=$4; OUT=$5; EX=$6
RH=$(find ~/.gradle/caches/modules-2/files-2.1/org.mozilla/rhino/1.9.2 -name 'rhino-1.9.2.jar' | head -1)
rm -rf $OUT; mkdir -p $OUT/classes
find $R/src/main/java $R/src/mc/$MC/java -name '*.java' > $OUT/srcs.txt
if [ "$EX" = exclude-fabric ]; then grep -L 'net\.fabricmc' $(cat $OUT/srcs.txt) > $OUT/srcs2.txt; mv $OUT/srcs2.txt $OUT/srcs.txt; fi
JAVAC=$S/jdk25/jdk-25.0.5.1+2/bin/javac
[ "$MC" = 1.21.11 ] && REL=21 || REL=25
$JAVAC -J-Xmx3g --release $REL -proc:none -nowarn -Xmaxerrs 100000 -encoding UTF-8 -d $OUT/classes -cp "$NCP$FCP:$RH:$GL" @$OUT/srcs.txt > $OUT/javac.log 2>&1
echo "javac exit $? sources $(wc -l < $OUT/srcs.txt) errors $(grep -c ': error:' $OUT/javac.log)"
