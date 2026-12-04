# The world of Guerra di Corsa: what the corsairs' age adds

Le Mude's world (`../mude/`, copied unchanged, see `../mude/SOURCE.toml`) is the base: its port
ids, lanes, seas, goods and powers are reused. This folder adds:

* `ports.geojson`: 44 ports of 1500–1650 in Le Mude's format (Livorno, the Borgo and Valletta,
  Senj, Toulon, Cagliari, Trapani, Bona, Bugia, Bizerte, Djerba, Valona, Durazzo, Santa Maura,
  Preveza, Lepanto, Zante, Cerigo, Navarino, Patras, Mytilene, Gallipoli, Smyrna, Canea, Ancona,
  Otranto, Split, Kotor, Hvar, Trieste, Fiume, Civitavecchia, Portoferraio, Nice, Bastia,
  Ajaccio, Cartagena, Mahón, Ibiza, Salé, Tetuan, Cherchell, Gaeta, Reggio), each with its
  Wikidata item (CC0), coordinates (P625), period name and the sea it lies in;
* `lanes.geojson`: 99 lanes joining them to Le Mude's network, routed by Le Mude's own router;
* `powers.toml`: the powers of the age, who held the new ports in 1509, and who is whose lawful prey;
* `timeline.toml`: 56 dated events 1504–1649 with sources.

Rebuild `ports.geojson` and `lanes.geojson` (and the copy of Le Mude's world) with
`python3 tools/world.py /path/to/lilienstern`. See `../../DATA.md` for the fields.
