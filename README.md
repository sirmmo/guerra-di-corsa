# Guerra di Corsa

*A galley captain in the corsairs' Mediterranean, 1500–1650, in 3D from the poop deck.*
*Capitano di galere nel Mediterraneo dei corsari, 1500–1650, in 3D dal ponte di poppa.*

Play: <https://ingmmo.com/guerra-di-corsa/> · Italian by default, English selectable.

The age of the *guerra di corsa*, right after the Venetian galley convoys of
[Le Mude](https://ingmmo.com/lilienstern/mude/), on the same map and the same world data. You
are a fleet captain who can serve different powers: the Barbary regencies of Algiers, Tunis and
Tripoli, the Knights of St John at Rhodes and then Malta, the Knights of Santo Stefano at Livorno,
the Uskoks of Senj, Venice, Spain, Genoa, the Pope, the Sultan. Your **licence to raid** says
which ships are lawful prey; your **reputation** with each power opens and closes its harbours;
your **prizes** go to your patron's prize court, to the free port of Livorno, or back to their
owners for a ransom; your **crew** sail for shares (*alla parte*, by your patron's articles), your
free **rowers** for half a wage and half a part, and all of them need biscuit and water; you **lay
up** your galleys for the winter and fit them out in spring, alone or with **backers** who share
the costs and the prizes, or in your patron's paid service; the **accounts** show where every
ducat went.

* **From the poop deck of your capitana**, in the first person: look about, walk the poop under the
  carrozza's awning, raise the **telescope** to make out sails and flags on the horizon, feel the
  swell move the deck; the rowers pull below you, the comito walks the corsia, the soldiers crowd
  the rambata.
* **Orders to the fleet** go out the period's way, by **flags**, by **lanterns** at night and by
  **signal guns**: your other ships obey when they have seen or heard them.
* **Battles from the deck**: oars beating, the bow guns firing, the enemy closing, the grapples,
  and the **boarding** you command from the stern (assault, hold the rambata, send the reserve,
  cut the grapples). A **tactical view** above the fleet, and **Le Mude's portolan chart** for
  sailing between harbours. **Harbours** have their own scenes: the mole and its lighthouse, the
  arsenal's sheds, the market, the town with its bell tower or minaret.
* **Ships built in code**, dressed with Kenney's CC0 models: *galea sottile*, the flagship
  *lanterna* with its three lanterns, *galeotta*, *fusta*, the Uskoks' boats, the *galeazza*,
  *galeone*, *nave*, *bertone*, *polacca*, *tartana*; oars, lateen and square sails, lanterns,
  banners and the powers' **flags drawn in code** (the Lion of St Mark, the cross of St John, Santo
  Stefano's cross, the Ottoman crescents, the Cross of Burgundy, Ragusa's LIBERTAS...). The
  galleys' hulls are lofted in code; their crews are Kenney's Mini Characters made over for the
  period (hired rowers in linen and caps, soldiers in morions or turbans, officers, the comito),
  their bow guns his cannon in bronze; the roundships sail on his ship hulls, recoloured, stretched
  to their real proportions and rigged by the game. The harbours are built from his castle, town,
  pirate and nature kits.
* **A goods market** in every trading harbour, Le Mude's way: Le Mude's twenty goods and the war
  goods, each port with its own prices (cheap where a good is produced, dear where it is wanted),
  prices that wander and come back and move with your own buying and selling, customs by power
  (little at Livorno's free port after 1593), a hold that galleys have little of and roundships
  much, prizes' cargoes landed and sold where they fetch most, and **contraband**: war goods to the
  other side are a crime under the bull *In Coena Domini* and the Sultan's law, and patrols search
  for them. Trade or raid, or both, as the trader-privateers did. See [the rules](docs/RULES.md).
* **The wind matters**: in a calm the galley takes any roundship; in a breeze the roundship runs
  away; a rough sea robs the oars. Day and night, fog and winter gales.
* **History**: 56 dated events 1504–1649 with their sources (the Barbarossa brothers, Rhodes,
  Preveza, Djerba, the Great Siege of Malta, Cyprus and Lepanto, Tunis, the Livornine, the Uskok
  War, Candia, the plagues), each with a rule effect or a decision; eight start years and a
  **history of chance**. Seven **historic battles** to play as the period's people.
* **Captives and galley slavery** were at the heart of this war, on all sides. The game tells it
  honestly in its history, and does not make trading or owning people a mechanic: prisoners are
  released or exchanged, rowers are free paid men. See [docs/ETHICS.md](docs/ETHICS.md).

## How it is made

* `world/mude/`: Le Mude's world, copied unchanged with its source commit (`tools/world.py`);
  `world/corsa/`: the 44 new ports with Wikidata items, their lanes routed by Le Mude's own
  router, the powers 1500–1650 and the timeline. See [DATA.md](DATA.md).
* `game/`: the rules in config, GlassBox-style: `game.toml` (starts, career, the period's
  shipping, the harbours, scenarios), `params.toml` (every number, used as `$name`), `ships.toml`,
  `rules.gbx` (GlassBox maps of Traffic, Corsairs, Alarm and Plague on the ports' graph; they
  move the markets too),
  `events.cor` (story events), `i18n/`.
* `world/corsa/goods.toml` (the war goods) and `world/corsa/markets.toml` (what each port produces
  and wants, each power's customs).
* `src/`: the rules' code, the same in the browser, the tests and the simulator: the loader, the
  world, the market, the campaign (deterministic from a seed and a log of commands, with fingerprints), the
  battle (fixed 0.2 s steps, its own seeded generator and deterministic arithmetic, replayed from
  its orders), the bot.
* `js/`: the page: three.js (vendored, no CDN), the sea and sky, the ship builder, the people,
  the views, the chart (Le Mude's, copied), the harbours, sound made with WebAudio; `js/kit.js`
  loads Kenney's models (`models/kenney/`) with three.js's GLTFLoader and bakes, recolours and
  merges them. Drawing only: nothing in `src/` depends on them.
* `vendor/shared/`: GlassBox, the TOML reader, parameters, the generator and the fingerprint,
  copied from OpenRogue (`tools/vendor-shared.sh`); `vendor/three/`, `vendor/openachievements/`.
* `docs/`: [the rules](docs/RULES.md), [the history](docs/HISTORY.md), [the ships and
  flags](docs/SHIPS.md), [the sources](docs/SOURCES.md), [the ethics note](docs/ETHICS.md),
  [the balance](docs/BALANCE.md).

### Controls

* **Desktop**: drag or (in battle, after a click) move the mouse to look; **WASD** walks the poop;
  **T** or the right button raises the telescope (the wheel zooms it); **←/→** the helm, **↑/↓**
  the stroke; **F** fire the bow guns; **B** board; **H** hold, **R** reserves, **C** cut the
  grapples; **V** sails; **L** lanterns; **G** next signal by gun; **1–7** signals; **X** the
  ship in the centre is the target; **Tab** tactical view; **P** pause; **M** the chart.
* **Phone**: drag to look, pinch the telescope; on-screen buttons for the helm, the stroke, the
  guns, boarding, the telescope, the signals and the views; a gyroscope option in the menu.
* Phones get a lower resolution, a coarser sea, and ships far away without their oars and crews
  (oars and rowers are instanced meshes; three levels of detail).

### Run, test, simulate

    python3 -m http.server 8000          # then open http://localhost:8000/
    npm test                              # node:test (Node 22): world, timeline, rules, battle, saves, ethics, builds
    node tools/simulate.mjs --seeds 12 --years 6     # bot careers, strategies (raider, trader, mixed), duels: docs/BALANCE.md
    python3 tools/world.py [/path/to/lilienstern]    # rebuild world/ from Le Mude's world and Wikidata
    node tools/docs.mjs                  # the history table in docs/HISTORY.md

### The online hooks

Single-player for now. A career is its options and its log of commands, every state has a
fingerprint, and a battle replays from its orders: a server need only relay commands, as
Lilienstern's room server (`wss://lilienstern.fantasymaps.org/ws`) does for Le Mude's merchant
houses. Le Mude's merchants and convoys use the same ports, lanes and goods, so a shared world
where merchant players and corsair players meet can map Le Mude's convoys onto this game's
`[[traffic]]` encounters.

## Publishing

* **GitHub Pages**: `.github/workflows/pages.yml` tests, assembles (`tools/assemble.sh`), stamps
  `sw.js` with the commit and deploys (for https://ingmmo.com/guerra-di-corsa/).
* **Wavedash**: `wavedash.toml` (empty `game_id` until the project exists; or the repository
  variable `WAVEDASH_GAME_ID_GUERRA_DI_CORSA`), `sh tools/wavedash.sh` (dry run without the CLI),
  Actions › Wavedash (secret `WAVEDASH_TOKEN`). Publishing a build is a separate step.
* **itch.io**: `sh tools/itch.sh` (dry run without butler), Actions › Itch (secret
  `BUTLER_API_KEY`), page `sirmmo/guerra-di-corsa`, kind HTML.
* Builds have no service worker; about 150 files and 4.5 MB (Kenney's models: 56 files and
  1.4 MB, `models/kenney/`, copied by `sh tools/kenney.sh` from the unpacked packs).
* Store art and text: `store/` (see `store/README.md`).

## Credits and licence

A game by Marco Montanari. Code and data of this repository: **GPL-3.0-or-later** (see
`LICENSE`), like Lilienstern, OpenRogue and the user's other games.

* Le Mude's world (Lilienstern, GPL-3.0-or-later), with its sources: Natural Earth (public
  domain), Wikidata (CC0), Pleiades (CC BY 3.0).
* The new ports: Wikidata (CC0); coasts and lanes: Natural Earth (public domain).
* three.js (MIT), openachievements (MIT), IM Fell English fonts (SIL OFL 1.1).
* 3D models by **Kenney** (www.kenney.nl), **CC0**: Pirate Kit, Mini Characters, Castle Kit,
  Fantasy Town Kit, Nature Kit, Survival Kit (`models/kenney/README.md`); adapted in
  `js/kit.js`, `js/people.js`, `js/ships3d.js` and `js/port3d.js`. Without his skull flags: the
  flags are the powers', drawn in code.
* The galleys' hulls, rigs, sails, flags, icons and sounds are drawn or synthesised in code for
  this game.
* Sources for the history and the ships: [docs/SOURCES.md](docs/SOURCES.md).
* Inspired by the genre of open-sea corsair games; its systems (licences and lawful prey, prize
  courts and shares, backers and the winter's lay-up, reputations, rowers' wages, signals with
  delays) are its own.
