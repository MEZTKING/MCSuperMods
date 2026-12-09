#!/bin/bash
cd "$(dirname "$0")"
( sleep 150; echo stop ) | timeout 400 <scratch>/jdk/jdk-25.0.5.1+2/bin/java -Xmx2G -jar /root/.cache/msm-fabric-server/minecraft-server-26.3.jar --nogui > server.log 2>&1
echo done >> server.log
