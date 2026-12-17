#!/bin/sh
# Lists the first-paint files (index.html, its script and every href) with their sizes.
cd "$1/app/out/renderer" || exit 1
echo "$(stat -c %s index.html) index.html"
for f in $(grep -oE '(src|href)="./assets/[^"]*"' index.html | sed -E 's/(src|href)=".\/assets\///;s/"//' | sort -u); do echo "$(stat -c %s assets/$f) $f"; done
