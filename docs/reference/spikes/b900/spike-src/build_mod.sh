#!/bin/bash
# Builds the throwaway B900 spike mod against one version's server jar, libraries and Fabric API modules (javac only),
# using the jars B880 extracted (B880_LIBS) and the Loom caches.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
L=${B880_LIBS:?}
OUT=${B900_BUILD:?}
v=$1
J=${JDK_BIN:-$(dirname "$(command -v javac)")}
CP=$(ls $L/$v/META-INF/versions/*/server-*.jar)
for j in $(find $L/$v/META-INF/libraries -name "*.jar") $L/fapi-$v/META-INF/jars/*.jar ~/.gradle/caches/modules-2/files-2.1/net.fabricmc/fabric-loader/0.20.1/*/fabric-loader-0.20.1.jar ~/.gradle/caches/modules-2/files-2.1/net.fabricmc/sponge-mixin/0.17.5+mixin.0.8.7/*/sponge-mixin-0.17.5+mixin.0.8.7.jar; do CP=$CP:$j; done
out=$OUT/$v
rm -rf $out && mkdir -p $out/classes
$J/javac -nowarn --release 25 -cp "$CP" -d $out/classes $(find $HERE/mod -name "*.java") 2>&1 | grep -v JAVA_TOOL || true
cp $HERE/mod/fabric.mod.json $HERE/mod/b900spike.mixins.json $out/classes/
(cd $out/classes && $J/jar cf ../b900spike.jar .) 2>&1 | grep -v JAVA_TOOL || true
ls -la $out/b900spike.jar
