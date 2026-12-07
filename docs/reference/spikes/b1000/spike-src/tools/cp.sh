#!/bin/sh
# cp.sh <26.3|26.4> [geckolib]: a classpath of the Loom-cached merged Minecraft jar and the Fabric API module jars of that version
V=$1
G=$HOME/.gradle/caches
case $V in 26.3) MC=26.3; API=0.165.2+26.3;; 26.4) MC=26.4-snapshot-7; API=0.165.4+26.4;; esac
CP=$G/fabric-loom/minecraftMaven/net/minecraft/minecraft-merged-deobf/$MC/minecraft-merged-deobf-$MC.jar
POM=$(find $G/modules-2/files-2.1/net.fabricmc.fabric-api/fabric-api/$API -name '*.pom')
for pair in $(python3 -I -c '
import re,sys
t=open(sys.argv[1]).read()
for a,v in re.findall(r"<artifactId>(fabric-[^<]*)</artifactId>\s*<version>([^<]*)</version>",t): print(a+":"+v)' $POM); do
  a=${pair%%:*}; v=${pair#*:}
  j=$(find $G/modules-2/files-2.1/net.fabricmc.fabric-api/$a/$v -name "$a-$v.jar" 2>/dev/null | head -1)
  [ -n "$j" ] && CP=$CP:$j
done
echo $CP
