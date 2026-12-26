#!/usr/bin/env bash
# Draws every scene of anchor.desktop.preview to target/previews/<scene>.png, without opening a window.
set -euo pipefail

cd "$(dirname "$0")/.."
previews="target/previews"
# scripts/check-desktop.sh puts a picture there too, so what's in it stays.
mkdir -p "$previews"
blood build anchor.desktop.preview.main -o "$previews/preview"

for scene in anchors permission layout layout-monitor layout-many monitors windows loading dialog; do
  for theme in "" -dark; do
    SCENE="$scene$theme" "$previews/preview" --headless-render "$previews/$scene$theme.png" --frames 3
    test -s "$previews/$scene$theme.png"
  done
done
rm "$previews/preview"
echo "Drew $previews/*.png"
