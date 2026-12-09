#!/bin/bash
# B1157 TQ14: the packaged Linux build (dist:dir) under xvfb (no GPU here), with the switches a
# relaunch would add, set by the probe in main (B1157_SWITCHES) or passed on the command line.
BIN=<scratch>/b1157-proto/app/dist/linux-unpacked/mcsupermods
OUT=<scratch>/b1157-work/tq14
run() { # name, env switches, extra argv
  local home; home=$(mktemp -d)
  MSM_HOME=$home B1157_GPU_OUT=$OUT/$1.json B1157_QUIT=1 B1157_SWITCHES=$2 timeout 90 xvfb-run -a "$BIN" --no-sandbox $3 > $OUT/$1.log 2>&1
  echo "$1 exit $?"
  rm -rf "$home"
}
run none ''
run unsafe 'unsafe'
run angle 'angle'
run angle-unsafe 'angle,unsafe'
run argv-angle-unsafe '' '--use-angle=swiftshader --enable-unsafe-swiftshader'
run disablegpu 'disablegpu'
run disablegpu-unsafe 'disablegpu,unsafe'
run disablegpu-angle-unsafe 'disablegpu,angle,unsafe'
