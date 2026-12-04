# Sources

## Data

* **Le Mude's world** (Lilienstern, `games/mude/world/`, GPL-3.0-or-later; same author): ports,
  coasts, rivers, lanes, powers, routes, goods and the timeline 1400–1509, copied unchanged by
  `tools/world.py` into `world/mude/` with the commit in `world/mude/SOURCE.toml`. Its own sources
  (Natural Earth, Wikidata, Pleiades, Lane, Ashtor, Doumerc, Hocquet...) are in
  `world/mude/README.md`.
* **Natural Earth** 1:10m land (public domain): the raster the new lanes are routed on.
* **Wikidata** (CC0): the identity, labels and coordinates (P625) of the 44 new ports.
* **Wikipedia** and the other pages cited event by event in `world/corsa/timeline.toml` and
  [HISTORY.md](HISTORY.md).

## History and ships

* Stanley Lane-Poole, *The Barbary Corsairs* (1890), Project Gutenberg 22169: Haedo, Furttenbach, Dan.
* Luca Lo Basso, *Uomini da remo. Galee e galeotti del Mediterraneo in età moderna* (Milan, 2003).
* P. Grimald, thesis on the French galleys (Université d'Évry, 2013).
* Cesáreo Fernández Duro, *Armada Española*, vol. 2 (Madrid, 1896), chapters IX–X.
* John F. Guilmartin, *Gunpowder and Galleys* (Cambridge, 1974; rev. 2003).
* Frederic C. Lane, *Venetian Ships and Shipbuilders of the Renaissance* (Baltimore, 1934).
* Alberto Tenenti, *Piracy and the Decline of Venice, 1580–1615* (London, 1967).
* Roger Smith, "Early Modern Ship-types 1450–1650" (Newberry Library, 1986).
* Robert C. Davis, *Christian Slaves, Muslim Masters* (2003), and the debate on its estimates.
* Salvatore Bono on Muslim slaves in early modern Italy (as reported by the Leiden Islam Blog).
* E. G. Friedman, *Spanish Captives in North Africa in the Early Modern Age* (1983).
* Flags of the World (crwflags.com) and A. Martykan, "History of Ottoman naval flags" (FIAV).
* HMML on the Tribunal Armamentorum fonds, National Archives of Malta.

Where a figure or a date rests on a weak source, the page that uses it says so.

## Code and type

* three.js r160 (MIT), vendored in `vendor/three/` from the user's OpenDelve.
* GlassBox, TOML, parameters, the generator and the fingerprint (`vendor/shared/`), copied from
  OpenRogue (GPL-3.0-or-later; same author) by `tools/vendor-shared.sh`.
* openachievements (MIT), vendored in `vendor/openachievements/`.
* Le Mude's portolan chart (`js/chart.js`), copied from Lilienstern's `web/mude/map.js`.
* IM Fell English (SIL Open Font License), as Le Mude uses it.
