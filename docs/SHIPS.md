# The ships and the flags

Every ship in Guerra di Corsa is built (`js/ships3d.js`) from its numbers in `game/ships.toml`.
The galleys are lofted in code; the roundships (*nave*, *galeone*, *bertone*, *polacca*) sail on
Kenney's CC0 ship hulls (`models/kenney/`), recoloured (the bottom tallowed, the wale in the
power's colour), stretched to the length, beam and freeboard below and rigged by the game; the
*tartana* keeps its hull in code (his small ship's castle is too high for a coaster). Crews,
bow guns, casks and crates are his models made over for the period (see the end of this page). This page says where the numbers come from. They
are rough: the game needs proportions and orders of magnitude, not a naval architect's plans.
Speeds and fighting numbers are the game's, tuned in [BALANCE.md](BALANCE.md).

Short names of the sources (full list in [SOURCES.md](SOURCES.md)):

* **[LB]** Luca Lo Basso, *Uomini da remo* (2003): quotes the Arsenal proto Stefano de Michiel's
  *Architettura navale* (c. 1686) and the Venetian Senate's standard of 1619.
* **[PG]** P. Grimald, thesis on French galleys (Évry, 2013): late 17th century, with a glossary.
* **[FD]** Cesáreo Fernández Duro, *Armada Española*, vol. 2 (Lepanto).
* **[LP]** Stanley Lane-Poole, *The Barbary Corsairs* (1890), summarising Haedo, Furttenbach (1629), Dan (1634).
* **[RS]** Roger Smith, "Early Modern Ship-types 1450–1650" (Newberry Library, 1986).
* **[WG]** Wikipedia, *Galley*; and the Wikipedia page of each type.
* Guilmartin, *Gunpowder and Galleys* (1974; rev. 2003), and Lane, *Venetian Ships and Shipbuilders* (1934), as background.

| Type | In the game | What the sources say |
|---|---|---|
| **Galea sottile** (light galley) | 42 × 5.3 m, 25 benches a side, 200 rowers, 100 soldiers, 30 sailors; a centreline gun (*corsia*), 2 sakers, 2 falconets; two lateen masts; 3.6 kn cruise, 7 kn sprint | Venetian standard of 1619: 25 passi = 43.5 m, 5.48 m wide, depth 1.83 m [LB]; French ordinary 46.8 × 5.85 m hull, 55 m with the beak, 8.5 m across the outriggers [PG]. 25 benches on one side and 24 on the other (the kitchen); alla sensile 3 men a bench with three oars (150–164 rowers), a scaloccio one long oar of 4 (Venice, ~192) or 5 (the West, ~265) [LB]. The change: trials at Venice from 1534, all Sicilian galleys by 1564, French by 1571; complete by about 1600 [LB]. Oars about 12 m [LB, PG]. One mainmast until about 1600, then a foremast [WG]. A 20-pounder (Michiel) or 24–36-pounder on the corsia, 2–4 smaller guns [LB, WG]. Cruise about 3 kn all day, 7 kn for minutes [RS; Guilmartin as quoted]. |
| **Lanterna / capitana** (flagship) | 48 × 6 m, 28 benches, 280 rowers, 140 soldiers, 3 stern lanterns | Provveditore's galley 46.9 × 5.83 m; the *bastarda* 50.4 × 6.6 m [LB]. The *Real* of Lepanto: 60 × 6.2 m, 290 rowers, three lanterns, painted white, red and gold [WG, FD]. Three lanterns for a captain general, one or two for lesser commanders [PG, FD]. |
| **Galeotta** (galliot) | 32 × 4.4 m, 19 benches, 76 rowers (mostly captives: 10% fight), 60 soldiers | Algiers 1581 (Haedo): 36 galliots and galleys, mostly of 18–24 banks [LP]; 2–3 rowers an oar, Christian slaves; about 100 fighting men on the poop [LP]; 2–10 small guns [WG]. |
| **Fusta** | 25 × 3.6 m, 15 benches, 60 rowers (40% fight), 40 soldiers | 12–18 two-man benches, one mast, 2–3 guns; the North African corsairs' favourite [WG]; about 25 m, the rowers fought (Italian Wikipedia). Galliot and fusta are often confused in the sources. |
| **Barca uscocca** (Uskok boat) | 13 × 2.8 m, 8 benches, 16 rowers who all fight, 14 more fighters | The Uskoks' boats: 10–14 m, up to 2.5 m wide, no rudder, rowed (no sail to give them away), 12–50 men, a plug to scuttle and hide them (Kozličić 1992, via hrcak.srce.hr); "barche brazzere" in a Venetian report (weak). |
| **Galeazza** (galleass) | 50 × 8 m, 350 rowers, 200 soldiers, 32 guns firing ahead, abeam and astern; slow under oars | 50.4 × 8.69 m (Michiel) [LB]; 32 guns, among them 50-pounders on the corsia [LB]; 3 lateen masts; at Lepanto towed into place by galleys [FD]; rowers an oar uncertain (5–7). |
| **Galeone** | 40 × 10 m, 4 masts, 32 broadside guns, 170 men | 40–42 × 10 m, square on fore and main, lateen mizzen (and a bonaventure), demi-culverins; 300–600 t (Italian Wikipedia; [RS]). Venetian galleons are thinly documented. |
| **Nave** (roundship) | 30 × 9 m, square fore and main, lateen mizzen, 12 broadside guns, 400 t | The *Gagliana grossa* (Gnalić wreck, 1569–83): about 40 m, 630–700 t, eight bronze guns recovered; a Venetian model of 32 × 10.5 m (weak). |
| **Bertone** | 28 × 8 m, 20 broadside guns, fast under sail | A northern-built gunned sailing ship; common at Venice in the early 1600s; Algiers' "tall ships" of 200–400 t in 1616, Dan's 35–40-gun ships in 1634 [LP]. No hard dimensions: the game's estimate. |
| **Polacca** | 24 × 7 m, pole masts: lateen, square, lateen | 2–3 one-piece masts, square main [WG]; 60–230 t, 2–12 guns (18th-century Adriatic figures); in corsair use by 1634 [LP]. |
| **Tartana** | 15 × 4.6 m, one lateen and a jib | One mast, a big lateen, a jib on a bowsprit [WG]; small coasters. |

## Holds

`cargo` in `ships.toml` is a ship's hold in tons, which the market fills (see
[RULES.md](RULES.md), the market). The light war galley's hold was a small one under the
deck, for victuals, powder and a little fine merchandise: the game's 25 tons for a *galea*, 10
for a fusta, 15 for a galliot are estimates (no reliable tonnage was found; a galliot had some 16
pairs of oars and 50–150 men, Wikipedia). The great merchant galley, which the game does not
sail, carried 140 to 250 tons and more (Anichenko 2004; the Michiel of Rhodes project gives
250–350): the galleass's 120 is a fighting conversion of that hull. The roundships carry much:
the tartane about 70 tons on average, 25–100 (Botcazou, *Archaeonautica* 21, 2021; the game's 40
is a small one); Venetian convoy naves of 400–800 botti, some 240–480 tons, the largest 600
(Carotenuto 2025, after the Senate's registers): the game's nave 400; the polacre (150) and the
bertone (250) are the game's estimates, the galleon's 500 the upper end of its 300–600.

## The parts of a galley, as the game draws them

* **Poppa and carrozza**: the raised poop, with the *carrozza*, an arched frame over its after part
  carrying the awning (*tenda*), striped in the power's colours (Venetian commanders' were red and
  white) [PG, WG]. You stand at its forward edge.
* **Spalliera**: the after end of the rowing deck, the stroke oarsmen's benches [LB].
* **Corsia**: the gangway down the centreline from poop to bow, raised above the benches; the
  heavy gun's axis [PG]. The *comito* walks it.
* **Apostis** (*telaro*): the outrigger frames on each side, carrying the tholes; they widen a galley
  from about 5.9 to 8.5 m [PG].
* **Rambata**: the fighting platform at the bow, over the guns; where the boarders gather [PG].
* **Sperone**: the beak, above water, a boarding bridge rather than a ram [PG].
* **Fanò**: the stern lanterns; one, or three for a commander [PG, FD].
* The **comito** gave the stroke with a silver whistle [PG]; so does the game's.

## The flags

Original, simplified drawings in code (`js/flags.js`), after period descriptions. Where the
evidence is thin the drawing is the game's, and says so here.

| Power | Drawn as | Evidence |
|---|---|---|
| Venice | the winged lion of St Mark in gold on crimson, with the open book and a fringed, tailed fly | Flag of Venice (Wikipedia): gold lion on crimson, six tails by tradition, open book in peace. |
| Order of St John | a white cross on red | Flag of Malta; FOTW. 16th-century galley detail is thin. |
| Santo Stefano (Tuscany) | a red eight-pointed cross on white | The Order's cross (Wikipedia); a 17th-century painting shows white flags with the red cross (FOTW). The Tuscan naval flag of 1562–1737 (red with a white roundel) is a reconstruction: not used. |
| Spain | the Cross of Burgundy, a red ragged saltire on white | The naval ensign 1506–1701 (FOTW; Cross of Burgundy, Wikipedia). |
| Ottoman Empire | red, three white crescents, swallowtailed | 16th-century commanders' flags with 1–3 crescents (Martykan, FIAV; FOTW). |
| Algiers | red with green borders, a white crescent and star, swallowtailed | Thin: Barbary corsairs flew Ottoman-style crescent flags; the "Barbary ensign" with a head is 18th–19th century (FOTW). The game's drawing. |
| Tunis | white swallowtail with three red crescents | A Tunis galley ensign of the Ottoman period (FOTW), undated. |
| Tripoli | green with a white crescent | No evidence found: the game's drawing. |
| Genoa | St George's red cross on white | Flag of Genoa. |
| Papacy | the crossed keys in gold on red and yellow | Thin for 1571; red and yellow in the 17th century (FOTW). |
| France | gold lilies on blue | The royal arms; French galleys' own flags varied. Simplified. |
| Ragusa | white with LIBERTAS in red | The secondary flag of the Republic (FOTW). |
| Uskoks | a red and white swallowtailed pennant | No Uskok flag is known: the game's own sign. |

## Signals

Orders to the fleet go by flag by day, by lantern at night (and only with the lanterns lit), or
by a signal gun (only the simplest: line, chase, retreat), with a delay that grows with distance,
night and fog. This follows the practice the sources describe: Giacomo Dolfin's orders of 1365
(pennants and lights), Don John's *Ordenanzas* at Lepanto (squadrons told apart by pennants, a gun
to open the battle) [FD], and the French system of the late 17th century (flags by day; guns,
rockets and lanterns by night) [PG]. The particular signals are the game's.

## Kenney's models, and how they are made over

* **Crews** (`js/people.js`): Kenney's Mini Characters with smaller heads and longer bodies, posed
  from their own clips (seated at the oar with the arms reaching for the loom, standing with a
  pike or a sword), dressed by part: the rowers, hired men (docs/ETHICS.md), in linen shirts and
  wool caps of several colours, no chains; Christian soldiers in morions and breastplates with
  half-pikes; Muslim soldiers and officers in turbans and kaftans with swords; Uskoks in red caps
  and brown coats; officers in dark coats and flat caps; the comito walking the corsia. Each crew
  is one instanced mesh; further than a few tens of metres they become blocks of the same
  colours.
* **Bow guns**: Kenney's cannon, its barrel bronze and its carriage a dark sled, sized to each
  gun (the corsia gun 3.4 m, sakers 2.6 m, falconets 1.6 m).
* **Roundship hulls**: his ship hulls without his masts, sails and flags (and never his skull
  flags), coloured by place, stretched to the type's proportions (his are a toy's, about 2.5 to 1);
  their decks and widths, sampled, place the game's masts, gunports, crew and the poop.
* **Harbours** (`js/port3d.js`): his castle, town, pirate and nature kits, recoloured for each
  culture and merged into one mesh.
