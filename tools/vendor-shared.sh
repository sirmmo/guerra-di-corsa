#!/bin/sh
# Copies the modules Guerra di Corsa shares with the user's other GlassBox-style engines from an
# OpenRogue checkout (https://github.com/sirmmo/openrogue) into vendor/shared/, unchanged, and notes
# the commit in vendor/shared/VERSION:
#   glassbox.js     GlassBox on a graph (a port of Lilienstern's `glassbox` crate): game/rules.gbx
#   toml.js         the TOML reader of the game folders, with line numbers in its errors
#   params.js       params.toml and $param substitution
#   rng.js          the seeded generator (mulberry32) whose state lives in the saved state
#   fingerprint.js  the 16-hex-digit fingerprint of a state
#   sh tools/vendor-shared.sh [path to an openrogue checkout]   (default: ../openrogue, or $OPENROGUE)
# Guerra di Corsa changes nothing in vendor/: change the modules upstream, and copy them again.
set -e
cd "$(dirname "$0")/.."
src=${1:-${OPENROGUE:-../openrogue}}
[ -f "$src/src/glassbox.js" ] || { echo "no OpenRogue checkout at $src" >&2; exit 1; }
dst=vendor/shared
rm -rf "$dst"
mkdir -p "$dst"
for f in glassbox.js toml.js params.js rng.js fingerprint.js; do cp "$src/src/$f" "$dst/"; done
cp "$src/LICENSE" "$dst/LICENSE"
commit=$(git -C "$src" rev-parse --short=12 HEAD 2>/dev/null || echo unknown)
dirty=$(git -C "$src" status --porcelain --untracked-files=no 2>/dev/null | grep -q . && echo " (with uncommitted changes)" || true)
printf 'shared modules from openrogue (GPL-3.0-or-later): glassbox.js toml.js params.js rng.js fingerprint.js\ncommit %s%s\ncopied %s by tools/vendor-shared.sh\n' "$commit" "$dirty" "$(date -u +%Y-%m-%d)" > "$dst/VERSION"
cat "$dst/VERSION"
