#!/bin/sh
# Copies the Kenney models the game uses (CC0, Kenney.nl) into models/kenney/, with each pack's
# palette texture, and writes models/kenney/manifest.json (what js/kit.js loads) and the list in
# sw.js's MODELS. Only the models named below are copied, so the build stays small; the rigged
# characters lose the animation clips the game does not pose them from (tools/glb-trim.py).
#   sh tools/kenney.sh [/path/to/assets]       (default /srv/games/assets: the unpacked Kenney zips)
# Not used, on purpose: the pirate kit's skull flags (this is not a skull-and-crossbones game; the
# flags are the powers', drawn in code), the modern boats, the characters' wheelchairs, aids,
# robots, aliens, zombies and guns.
set -e
cd "$(dirname "$0")/.."
SRC=${1:-/srv/games/assets}
OUT=models/kenney

# pack folder = its short name here
PACKS="kenney_pirate-kit=pirate kenney_mini-characters=characters kenney_castle-kit=castle kenney_fantasy-town-kit_2.0=town kenney_nature-kit=nature kenney_survival-kit=survival"

# short pack/model names; the characters keep only the clips named in POSES
MODELS="
pirate/ship-large pirate/ship-medium pirate/cannon pirate/crate pirate/barrel pirate/chest
pirate/boat-row-small pirate/boat-row-large pirate/structure-platform-dock
characters/character-male-f characters/character-male-b characters/weapon-spear characters/weapon-sword
castle/tower-hexagon-base castle/tower-hexagon-mid castle/tower-hexagon-top castle/tower-square-base castle/tower-square-mid
castle/tower-square-mid-windows castle/tower-square-top castle/tower-base castle/tower-top castle/wall castle/wall-half
castle/gate castle/rocks-large
town/wall town/wall-window-shutters town/wall-window-small town/wall-door town/roof-gable town/roof-flat town/roof-point
town/roof-high-point town/pillar-stone town/lantern town/stall-red town/stall-green town/chimney
nature/cliff_half_rock nature/rock_largeA nature/rock_largeB nature/rock_tallA nature/stone_largeA nature/tree_cone
nature/tree_palmTall nature/tree_palmBend nature/tree_pineRoundA
survival/box-large
"
POSES="sit idle holding-right"

dir_of() { for e in $PACKS; do [ "${e#*=}" = "$1" ] && { echo "${e%%=*}"; return; }; done; echo "unknown pack $1" >&2; exit 1; }

rm -rf "$OUT"
mkdir -p "$OUT"
for m in $MODELS; do
  pack=${m%%/*} name=${m#*/}
  d="$SRC/$(dir_of "$pack")/Models"
  if [ -f "$d/GLB format/$name.glb" ]; then f="$d/GLB format/$name.glb"; tex="$d/GLB format/Textures"
  elif [ -f "$d/GLTF format/$name.glb" ]; then f="$d/GLTF format/$name.glb"; tex=""
  else echo "missing: $m" >&2; exit 1; fi
  mkdir -p "$OUT/$pack"
  case $name in
    character-*) python3 -I tools/glb-trim.py "$f" "$OUT/$pack/$name.glb" $POSES ;;
    *) cp "$f" "$OUT/$pack/$name.glb" ;;
  esac
  if [ -n "$tex" ] && [ -d "$tex" ] && grep -q 'Textures/' "$OUT/$pack/$name.glb"; then
    mkdir -p "$OUT/$pack/Textures"
    for t in $(grep -ao 'Textures/[A-Za-z0-9_.-]*\.png' "$OUT/$pack/$name.glb" | sort -u); do cp "$(dirname "$tex")/$t" "$OUT/$pack/$t"; done
  fi
done

# the manifest: { "models": { "pack/name": "pack/name.glb" } } and the packs' credits
python3 -I - "$OUT" $MODELS <<'EOF'
import json, sys
out, models = sys.argv[1], sys.argv[2:]
packs = {'pirate': 'Pirate Kit', 'characters': 'Mini Characters', 'castle': 'Castle Kit',
         'town': 'Fantasy Town Kit 2.0', 'nature': 'Nature Kit', 'survival': 'Survival Kit'}
used = sorted({m.split('/')[0] for m in models})
man = {'credit': 'Kenney (www.kenney.nl), CC0 1.0', 'packs': {p: packs[p] for p in used}, 'models': {m: m + '.glb' for m in models}}
open(f'{out}/manifest.json', 'w').write(json.dumps(man, indent=1) + '\n')
EOF

# sw.js: the MODELS list, one line
files=$(cd "$OUT" && find . -type f ! -name README.md | sed 's#^\./##' | sort | sed "s/.*/'&'/" | paste -sd, - | sed 's/,/, /g')
sed -i "s#^const MODELS = \[.*\]\.map#const MODELS = [$files].map#" sw.js

cat > "$OUT/README.md" <<'EOF'
# Kenney's models

3D models by **Kenney** (www.kenney.nl), **CC0 1.0** (public domain): thank you, Kenney. Copied by
`tools/kenney.sh` from the packs below (only the models the game uses, with each pack's palette
texture), and adapted in the game (`js/kit.js`, `js/ships3d.js`, `js/people.js`, `js/port3d.js`):
recoloured to the period's palette and the powers' colours, scaled to the ships' and buildings'
real sizes, cut and combined; the characters keep only the clips the game poses them from.

* Pirate Kit, Mini Characters, Castle Kit, Fantasy Town Kit 2.0, Nature Kit, Survival Kit:
  https://kenney.nl/assets

Not used, on purpose: the pirate kit's skull flags and pirate ships, the characters' modern items
(glasses, wheelchairs, aids, guns) and modern characters, the modern boats.
EOF
n=$(find "$OUT" -type f | wc -l | tr -d ' ')
echo "models/kenney: $n files, $(du -sk "$OUT" | cut -f1) KB"
