# The data of Guerra di Corsa

## world/mude/: Le Mude's world, unchanged

Copied by `python3 tools/world.py` from a Lilienstern checkout (`games/mude/world/`). The commit
and each file's sha256 are in `world/mude/SOURCE.toml`; `tests/world.test.mjs` checks that the
files still match. Do not edit them here: change them in Lilienstern and copy again. Their format
and sources are in `world/mude/README.md`. The game reads:

* `ports.geojson` (42 ports, Wikidata and Pleiades), `lanes.geojson` (the sea lanes),
  `coast.geojson` and `rivers.geojson` (the chart only);
* `powers.toml` (the powers of 1400 and who held each port), `timeline.toml` (only its `owner`
  lines, to bring the owners to 1509), `routes.toml` (the seas: their danger and corsairs, and
  which sea each lane is in), `goods.toml` (the goods and their prices: the prizes' cargoes).

## world/corsa/: what the corsairs' age adds

| File | What |
|---|---|
| `ports.geojson` | 44 ports in Le Mude's format (`id`, `name_en`, `name_it`, `name_period` with a note, `wikidata` and its labels, `lat`, `lon`, `coord_source`) plus `sea` and `from`/`until` (Valletta from 1566). Built by `tools/world.py` from Wikidata (CC0), each item's label and P625 checked against an expected point (6 km). |
| `lanes.geojson` | 99 new lanes joining them to Le Mude's network, routed by Le Mude's own router (`tools/mude-world.py`, imported read-only): A* over a 0.025° raster of Natural Earth's land, straightened and smoothed. Properties `from`, `to`, `km`, `nm`, `sea`. Ten touch the drawn coast for a few hundred metres (narrow Dalmatian channels, Tetuan inland of its river mouth), as some of Le Mude's do. |
| `powers.toml` | The powers of 1500–1650 (new and Le Mude's), their flags, kinds, faiths, whether they grant licences and when, their prize courts' shares and home harbours; `[merge]` (Le Mude's powers of 1509 as named here); `[owner]` (who held the new ports in 1509); `[[hostility]]`, `[[contested]]`, `[[war]]` (by year) and `[[friend]]`: who is whose lawful prey. |
| `timeline.toml` | 56 events 1504–1649: date (checked), `date_note`, texts in English and Italian, fictional twins, places, `do` effects and `option`s, sources with URLs. Table in `docs/HISTORY.md`. |

Rebuild: `python3 tools/world.py /path/to/lilienstern` (Python 3 standard library; downloads
cached in `tools/.cache/`, ignored by git; nothing is written into the Lilienstern checkout).

## game/: the rules in config

`game.toml` (starts, ranks, the shipping of the period, the harbours' features, the GlassBox maps,
the scenarios), `params.toml` (every number), `ships.toml` (types, dimensions, rigs, guns, crews,
speeds, sources: see `docs/SHIPS.md`), `rules.gbx` (GlassBox unit and map rules), `events.cor`
(story events), `i18n/it.toml` and `i18n/en.toml`.

## Licences

Le Mude's world: GPL-3.0-or-later (Lilienstern), with Natural Earth (public domain), Wikidata
(CC0) and Pleiades (CC BY 3.0, cited by URI) inside it. The new ports: Wikidata (CC0). The lanes,
powers, timeline and game folder: this repository's licence, GPL-3.0-or-later.
