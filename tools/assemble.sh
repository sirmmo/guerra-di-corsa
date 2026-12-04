#!/bin/sh
# Assembles a build of Guerra di Corsa into a folder (for the site, Wavedash and itch.io alike):
#   sh tools/assemble.sh <folder>
# the page, its code (js/, src/), Kenney's models (models/), the vendored modules (three.js, the shared GlassBox modules,
# openachievements), the game folder, the world (Le Mude's and the corsairs' age's), the fonts and
# the icons, and the achievements. The service worker is not copied: the site adds it (Pages
# workflow); the platforms do without. No tests, tools, docs or store art.
set -e
cd "$(dirname "$0")/.."
out=${1:?usage: sh tools/assemble.sh <folder>}
mkdir -p "$out/vendor" "$out/world/mude" "$out/world/corsa"
cp -r index.html style.css manifest.webmanifest achievements.json achievements-it.json icons js src game fonts models "$out/"
cp -r vendor/three vendor/shared vendor/openachievements "$out/vendor/"
# the world: the files the game reads (and the licence notes)
for f in ports.geojson lanes.geojson coast.geojson rivers.geojson powers.toml routes.toml goods.toml timeline.toml README.md SOURCE.toml; do
  cp "world/mude/$f" "$out/world/mude/"
done
cp world/corsa/ports.geojson world/corsa/lanes.geojson world/corsa/powers.toml world/corsa/timeline.toml world/corsa/goods.toml world/corsa/markets.toml "$out/world/corsa/"
# the bot and the simulator's helpers are not needed in a browser build
rm -f "$out/src/bot.js"
