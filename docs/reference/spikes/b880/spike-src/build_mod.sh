#!/bin/bash
# Builds the throwaway B880 spike mod against one version's server jar, libraries and Fabric API modules (javac only).
set -e
S=${B880_SCRATCH:-$(cd "$(dirname "$0")" && pwd)}
v=$1
J=${B880_JDK_BIN:-$(dirname "$(command -v javac)")}
CP=$(ls $S/libs/$v/META-INF/versions/*/server-*.jar)
for j in $(find $S/libs/$v/META-INF/libraries -name "*.jar") $S/libs/fapi-$v/META-INF/jars/*.jar ~/.gradle/caches/modules-2/files-2.1/net.fabricmc/fabric-loader/0.20.1/*/fabric-loader-0.20.1.jar; do CP=$CP:$j; done
out=$S/build/$v
rm -rf $out && mkdir -p $out/classes
$J/javac -nowarn --release 25 -cp "$CP" -d $out/classes $S/src/mod/b880/*.java 2>&1 | grep -v JAVA_TOOL || true
cp $S/src/mod/fabric.mod.json $out/classes/
(cd $out/classes && $J/jar cf ../b880spike.jar .) 2>&1 | grep -v JAVA_TOOL || true
ls -la $out/b880spike.jar
