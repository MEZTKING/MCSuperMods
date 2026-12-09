#!/bin/bash
# Builds the throwaway B1156 spike mod against one version's server jar, libraries and Fabric API modules (javac only).
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
L=${B1156_LIBS:?}
OUT=${B1156_BUILD:?}
v=$1
J=${JDK_BIN:?}
CP=$(ls $L/$v/META-INF/versions/*/server-*.jar)
for j in $(find $L/$v/META-INF/libraries -name "*.jar") $L/fapi-$v/META-INF/jars/*.jar ~/.gradle/caches/modules-2/files-2.1/net.fabricmc/fabric-loader/0.20.1/*/fabric-loader-0.20.1.jar; do CP=$CP:$j; done
out=$OUT/$v
rm -rf $out && mkdir -p $out/classes
$J/javac -nowarn --release 25 -cp "$CP" -d $out/classes $(find $HERE/mod $HERE/mc/$v -name "*.java") 2>&1 | grep -v "Picked up" || true
cp $HERE/fabric.mod.json $out/classes/
(cd $out/classes && $J/jar cf ../b1156spike.jar .) 2>&1 | grep -v "Picked up" || true
ls -la $out/b1156spike.jar
