#!/bin/bash
# Throwaway (B1138): count a Bedrock world. Copies db/ first (opening a database can rewrite its log).
#   CHUNKER_JAR=<jar> NODE=<node 24> bedrock-count.sh <bedrock world> <out.json> [detail.json]
set -eu
here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/b1138-db.XXXXXX")
cp -r "$1/db" "$tmp/db"
env -u JAVA_TOOL_OPTIONS -u _JAVA_OPTIONS "${JAVA:-java}" -cp "$CHUNKER_JAR" "$here/DumpDb.java" "$tmp/db" "$tmp/dump.bin"
"${NODE:-node}" "$here/count-bedrock.ts" "$1" "$tmp/dump.bin" "$2" ${3:+--detail "$3"}
rm -rf "$tmp"
