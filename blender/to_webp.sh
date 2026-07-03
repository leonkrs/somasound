#!/usr/bin/env bash
# Deploy prep: Blender forges PNG frames; the web wants WebP.
# Run after specimen.py / specimen2.py. Removes the PNGs it converts.
set -e
for dir in specimen specimen2; do
  d="$(dirname "$0")/../assets/$dir"
  [ -d "$d" ] || continue
  for f in "$d"/frame_*.png; do
    [ -e "$f" ] || continue
    ffmpeg -y -loglevel error -i "$f" -c:v libwebp -quality 82 "${f%.png}.webp"
    rm "$f"
  done
done
echo "frames converted to webp"
