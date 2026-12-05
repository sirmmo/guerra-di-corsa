# The rules of Guerra di Corsa

Everything here is in the game folder (`game/`) and the world (`world/`), GlassBox-style: the
numbers are parameters (`game/params.toml`, used as `$name` everywhere), the shipping, the ranks,
the starts and the scenarios are tables (`game/game.toml`), the ships are data
(`game/ships.toml`), the ports' economy runs on GlassBox maps (`game/rules.gbx`), the story events
are scripts (`game/events.cor`), and the history is a dated table (`world/corsa/timeline.toml`).
The code that reads them is in `src/`.

## Time and the sea

A career begins in spring of a start year (1510, 1530, 1551, 1565, 1571, 1593, 1615, 1645) and
runs day by day to 1650 or your retirement. In harbour you buy and sell goods, hire, repair, ask for a licence;
then you choose a harbour on the chart and sail along the lanes (Le Mude's network, and the new
lanes of the corsairs' ports). A galley makes about 110 km a day (it coasts and stops at night), a
roundship about 130 with a fair wind. Every day at sea eats rations (`ration`, ducats a man a day,
bought in harbour) and water: **galleys carry about ten days of water** (`water_galley`); they take
water at every harbour that lets them in on the way. Short of either, morale falls; without water
the rowers sicken. From November to March, **winter gales** damage galleys at sea (`winter_risk`).

## The licence and lawful prey

You sail under a **patente di corsa** from a power (or none). Your patron's **enemies** are lawful
prey: the powers it is at war with that year (`[[war]]` in `world/corsa/powers.toml`), and the
lasting enmity of the war of faith at sea (`[[hostility]]`: the orders, Spain and the Pope against
the Ottomans and the regencies; the Uskoks against the Ottomans and Venice). Some prizes are
**contested** (`[[contested]]`): Venetian and Ragusan ships searched by the Knights and the
Uskoks, Venetian ships taken by Barbary corsairs while Venice was at peace with the Sultan. Taking
anything else is **piracy**. The history moves this: the war of Cyprus makes Ottoman ships lawful
for Venice in 1570–73, the French alliance protects French ships from the regencies after 1536,
Ragusa is nobody's lawful prey.

A licence is granted in one of the power's harbours, if your reputation with it is at least
`rep_patente`, in the years it grants them (Santo Stefano from 1562, Algiers from 1516, Tunis
from 1574, Tripoli from 1551, the Uskoks 1537–1618). Giving it back costs some good name.

## Reputation

Each power has an opinion of you (−100 to 100). A lawful prize pleases your patron (`rep_lawful`)
and angers the victim (`rep_victim`); a contested one angers the victim twice as much; **piracy**
costs `rep_piracy` with the victim, half that with your patron, and a little with the victim's
friends. Releasing prisoners raises their power's opinion (`rep_release` for every ten), and a
ransom softens the owners. Below `rep_closed` (−20) **a power's harbours close to you**; your
patron's enemies' harbours are closed anyway. Below −30 a power's warships and convoys come for you.

## Ships sighted

Each day at sea a sail may be sighted (`encounter`, more in the seas where corsairs abound and on
the lanes between busy harbours). What it is comes from the shipping of the period
(`[[traffic]]` in `game.toml`: Venetian roundships and convoys, Ragusans, Ottoman caramusals and
the Alexandria caravan, Spanish grain ships, English and Dutch bertoni after 1575–90, the corsairs
of Algiers, Tunis, Tripoli, Valona, Malta, Senj and Salé, the galleys of every power), weighted by
the GlassBox maps of the two ports at the ends of the lane:

* **Traffic**: emporia and harbours make it; it diffuses along the lanes; plague and alarm drain it.
* **Corsairs**: the corsair bases make it.
* **Alarm**: every prize taken raises it at the nearest port; merchants stay in harbour, and decays.
* **Plague**: the history's plagues seed it; it spreads slowly along the lanes.

You may **attack**, **run** (your speed against theirs, in this wind and sea), **stop and search**
a neutral merchant (the *visita*: enemy goods aboard are lawful prize, and anger the ship's
power), **escort** your patron's or a friend's convoy (a few days; corsairs may fall on it;
pay and reputation if it arrives), or **let them pass**. Corsairs and warships of your enemies
come for you if they are strong enough: then you fight or run.

## Battles

A battle is fought in steps of 0.2 seconds (`src/battle.js`), from the deck or resolved quickly
by the AI (the same rules, both sides' captains the AI). The wind (its direction and force 0–6)
and the sea (0–4) matter:

* **Oars**: five strokes (stop, easy, row, hard, ramming speed); the sprint tires the rowers within
  minutes; a rough sea robs the oars (a sixth for every point). Galleys turn on their oars even
  when slow.
* **Sails**: lateen rigs sail closer to the wind (55°), square rigs run better (64–67°); speed
  grows with the wind. In a calm the galley rules; in a breeze the roundship escapes.
* **Guns**: galleys' guns fire ahead (the centreline *corsia* gun and the bow pieces), roundships'
  abeam; reloading takes a minute or more; a hit damages the hull and kills men (on a galley's
  benches most of all) and shakes morale.
* **Boarding**: ships alongside grapple when either means to board. The fight is a Lanchester race
  between the fighting men (soldiers, half the sailors, and the rowers who fight: free crews do,
  galley benches do not), weighted by morale and posture: **assault** (more killing, more dying),
  **hold the rambata** (defence), **reserves from the poop** (everything in), or **cut the
  grapples** (if you are not overwhelmed). A side breaks below 12 morale or with too few men: its
  ship is taken.
* Merchants **strike their colours** when the odds are hopeless; a struck ship is taken by coming
  alongside. Outmatched warships run. Ships three kilometres from every enemy are out of the fight.
* **Signals**: your other ships obey your signals (line abreast, follow the flagship, general
  chase, attack the target, board, retreat, oars up) only when they have seen or heard them: a
  flag takes `signal_flag` seconds plus the distance (a second for every 120 m), more at night by
  lantern (and only with your lanterns lit, which the enemy also sees) and in fog; a signal gun is
  heard at once but can say only three things.

Every order is logged with its tick: the campaign replays the battle from that log, and the
result is the same, bit for bit (`tests/battle.test.mjs`).

## Prizes, shares and money

A prize's value is its cargo (Le Mude's goods, at the harbour's price where there is a market,
less the prize court's auction: `prize_auction`) and its hull (`used_ship` of a new one's price,
with her guns and rigging). You may sell it in your patron's harbours (its court takes its share:
10% for most, an eighth for the regencies, a fifth for Spain), at a free port (Livorno after the
Livornine of 1593: a 2% duty, any flag), at a friendly power's harbour, or at a corsair base that
does not belong to the victim (at a discount); or let its owners **ransom** the ship and her goods
(`ransom_share`, no court, a better name with them; never her people); or keep it as a ship of
your fleet, if your rank allows. The proceeds are **shared out** (*la parte*) by your patron's
articles: see below. The crew's share lifts their morale.

The captain sails in his **flagship**, the first ship of the fleet: if she is taken, so is he,
and he loses the fleet. In harbour he may **hoist his flag** in another ship.

## Shares, backers and the winter

How a corsair cruise paid its men and its owners is the heart of the *guerra di corsa* as a
business. The rules here are those of a new career (**rules 2**); a save from before them keeps
the old economy (rules 1: the rowers on monthly wages all year round, half of every prize to the
crew aboard, no laying up, no backers), and replays exactly as it was played.

* **The articles.** Under a Christian patron (the Order, Tuscany, Spain, Venice, Genoa, the Pope)
  a prize's net proceeds are divided as at Malta: the captain takes 11% (`captain_cut`), the
  owners of the ships two thirds of the rest (`owners`), the crew one third. Under the regencies,
  the Uskoks or no licence, as at Algiers: half to the owners, half to the crew, of which the
  captain takes his parts (`captain_parts`). You own your ships, so the owners' part is yours,
  less the backers' share if you sailed with backers. The crew's part is divided among the
  **full complements** of the ships (a part for a sailor or soldier, half a part for a free rower:
  `rower_parts`), so a crew thinned by battle does not swell the captain's share.
* **The free rowers** (*buonavoglia*) on a corsair cruise sail for half a wage
  (`wage_rower_parte`) and half a part: their cost falls when the cruise is lean and rises with
  success. On a merchant voyage (goods of your own in the hold) they are paid a full wage
  (`wage_rower`), and the sailors theirs (`wage_sailor`). Sailors and soldiers sail for shares.
  The rowers stay free, hired and paid men (see [ETHICS.md](ETHICS.md)).
* **The month's bill** (the first of each month): the wages, the victuals the crews eat **in
  harbour** (`ration` a man a day: at sea they eat the provisions you bought), and the **upkeep**
  of the gear (oars, sails, cordage, the careening: `upkeep_galley`, `upkeep_ship` of the ship's
  price a month). Unpaid, it becomes arrears and morale falls; a month at sea without a prize
  makes the men on shares restless. Low morale means **deserters** in harbour, grumbling and in
  the end **mutiny** at sea.
* **Hiring** costs `hire_cost` a man: an **advance** on his pay, recovered from his wages and from
  half his share of the prizes (`advance_from_shares`); what is not recovered when you lay up is
  lost.
* **Laying up** (*il disarmo*). In harbour you may lay the fleet up, as galleys were from
  November to March: the rowers and soldiers are paid off, a fifth of the sailors stay aboard as
  shipkeepers (`layup_keep`, on wages), the prisoners go ashore free, the upkeep falls to a fifth.
  Nothing sails until you **fit out** again: the crews are hired as far as the purse allows. A
  story event in winter offers the lay-up too.
* **Backers** (*armatori*). When you fit out, or at any time in a harbour with a market or of
  your patron, you may sign a contract with backers for a season (`backers_months`, ended by the
  lay-up or a captivity): they pay `backers_cover` of the wages, victuals, upkeep, hiring and
  repairs, and take `backers_share` of the owners' part of every prize **taken** under the
  contract, whenever she is sold. Backers who lose money trust you less: their cover shrinks
  with what they put in against what they took out (`backers_trust`). Less risk, less gain.
* **The patron's service.** Venice, Spain, Genoa, the Pope and Tuscany paid captains to keep
  galleys at sea in their service (`stipend` in `powers.toml`): in one of its harbours you may
  enter its service, and each month in which your fleet spends `service_sea_days` days at sea the
  patron pays its share of the month's wages and victuals at sea. The Habsburgs' stipend to the
  Uskoks came one month in two. The service ends with the lay-up, and excludes backers.
* **Your own redemption.** If your flagship is taken you are a captive for months; your
  redemption costs `captive_ransom` for each step of your rank (plus one), at most half your
  savings (rules 1: half your savings).
* **The accounts** (the harbour's *Conti* tab): the year's and the career's books, every ducat in
  and out of your purse by kind, and what never passed through it (the court's cut, the crew's
  and the backers' parts, the ships lost); the backers' contract and trust; the last share-outs,
  each with the court, the crew (their parts and a part's worth), the backers, you as captain and
  as owner. A share-out is shown when you sell a prize, and kept in the log.

## The market

Every harbour with a market (`portInfo.market` in `game.toml`) buys and sells **goods**: Le Mude's
twenty (`world/mude/goods.toml`: spices, sugar, cotton, silk, alum, mastic, wax, wheat, malmsey,
cloth, wool, silver, copper, glass, dyes, hides, each in its period unit: the *carica*, the
*cantaro*, the *staio*, the *botte*...) and the corsairs' age's **war goods**
(`world/corsa/goods.toml`: ship timber, bar iron, saltpetre, arquebuses and blades; copper counts
as one). The model is Le Mude's (its `crates/mude/src/game.rs`), in `src/market.js`:

* **A normal price for each good in each port** (`world/corsa/markets.toml`): the price of the
  goods tables where they give one (Le Mude's, about 1450; the war goods' are the game's
  estimates, said so in their notes); otherwise, where the port **produces** the good, near the
  bottom of its Mediterranean range (the cheapest table price and 12% of the range), where it
  **wants** it near the top (88%), and elsewhere the mean of the three nearest ports' table
  prices, weighted by the inverse of the sea-lane distance. What a port produces and wants is the
  game's reading of the general histories (Braudel, Lane, Greene, Fusaro), port by port with a
  note: Sicilian and Apulian grain, Calabrian and Morean silk, Cretan wine, Maltese cotton, Tolfa's
  alum from Civitavecchia, Elba's and Carniola's iron, Corsican and Dalmatian timber, the
  Balkan hides and wax of Ragusa, Ancona and Split; Egypt and Barbary short of timber and iron.
  The Atlantic ports' prices are left out of the ranges. The **price revolution** of the century
  is not modelled: one scale of money serves every price, wage and ship.
* **What each port trades**: an emporium everything; a smaller market its table goods, what it
  produces and wants and the staples (wheat, cloth, hides, wine); a harbour without a market only
  its local produce; a fortress nothing.
* **Prices wander** about their normal level (`market_wander`, ±10%: a smooth noise of the seed,
  the port, the good and the date, drawn from nothing in the game's generator), and **move with
  your trade**: a purchase raises the price you pay as you buy (the slippage: `market_impact` for
  a market's depth, `market_depth` of Le Mude's depths, which are a season's trade at the great
  fairs), a sale lowers it; the market forgets your mark by `market_recover` a day (half in about
  45 days). A spread (`market_spread`, 4%) lies between buying and selling, and brokers, porters
  and weighers take `market_brokerage` (4%, Le Mude's commission agent) on each side.
* **History moves them**: the timeline's `price` effects (the Ottoman fleet rebuilt after Lepanto:
  timber, iron and saltpetre dear at Constantinople and Gallipoli for a year; the siege of Candia),
  **war** (a power at war pays `market_war` for war goods in its ports, and half as much more for
  grain), **plague** (the Plague map: grain dear, fine goods cheap, the market thin), **alarm**
  (the Alarm map: corsairs about, merchants in harbour, what the port imports dear, the market
  thinner), the **Traffic** map (busy harbours have deeper markets), and the **free port** of
  Livorno after 1593 (half as deep again, and its small duty).
* **Customs** (`[customs]` in `markets.toml`): each power's rate on goods sold in its ports, half
  of it on goods bought there, less for its own licensed captains, 0.8 of it for a friend's, a
  point more for every five points of ill will; Livorno after the Livornine charges
  `free_port_duty` (2%) to all. Below `rep_market` (−10) a power's merchants will not deal with you.
* **The hold** is the fleet's: the tons of `ships.toml` (a fusta 10, a galley 25, a tartane 40, a
  polacre 150, a nave 400). Goods go into the roundships first; **a laden galley rows slower**
  (`galley_laden`: a fifth slower with a full hold). What no longer fits when a ship is lost goes
  with her. On a merchant voyage (goods of your own aboard) the **sailors sail for wages**
  (`wage_sailor`), not shares. Profit from trade earns a little renown (`renown_trade`, a quarter
  of a prize's per ducat): trade alone does not make a captain of galleys.
* **A prize's cargo** may be landed into the hold (**unload**; a group such as "spice" lands as its
  most traded good, pepper) and sold later in another market: the prize court's rules go with it
  (your patron's harbours, a friend's for lawful goods, a free port, a corsair base at a discount,
  never the victim's own ports), the court takes its share, customs and brokers theirs, and the
  rest is shared *alla parte* like any prize. A prize kept in the fleet brings her cargo with her.
* **The prices you have seen** are remembered with their day: the chart marks the ports you know,
  says what your hold would fetch there, and shows each port's board; the market compares each
  price with the last port you saw.

### War goods and contraband

Selling **war goods to the other side** was a crime under the seller's own law. The papal bull *In
Coena Domini*, read every Maundy Thursday from 1363 to 1770, excommunicated those who brought the
Saracens and the Turks "horses, arms, iron, iron wire, tin, steel and every other kind of metal,
and war-engines, timber, hemp, ropes" (clause 7 of the version translated in 1848; the 1411 text
already names horses, arms, iron and timber), absolution reserved to the Pope; the Fourth Lateran
Council (1215) had done the same for "arms, iron and wood". The Ottomans for their part forbade
the export of *memnu eşya*, forbidden goods of military use (cotton among them in the sixteenth
century: Faroqhi), to the Christians; both sides' merchants smuggled them all the same (Türk 2017),
and the English and Dutch, outside the Pope's reach, sold lead, tin and munitions to the Sultan
and Morocco (Brotton; Bulut). In the game:

* a captain is judged by his **side**: his patron's faith (a captain without a licence: the faith
  of the shore he started from);
* selling a war good in a port of the other faith is **contraband**: the sale goes through (they
  pay well), but your patron's opinion falls by `rep_contraband` and the guardians of your side's
  law (the Pope and the Order of St John; for a Muslim captain the Sultan) by half that, and you
  are a **suspect** for six months;
* **the Sultan's ports and the regencies let no war goods out**: none can be bought there;
* at sea, **a patrol** (any power's galleys, or the Knights' corsairs) **of the faith your voyage
  is not bound for stops a ship carrying war goods** to a port of the other faith: heave to and
  it searches the hold (`search_find`, 70%, more if you are a suspect), confiscates the war goods
  and tells your patron; run, and it thinks the worse of you. Without war goods aboard nobody
  searches you. The Knights' searches of Greek and Venetian ships for Turkish goods, judged by
  Malta's Tribunale degli Armamenti from 1605 (Greene 2010), are the model.

The game shows contraband as the period's crime and risk; no achievement rewards it.

## Prisoners

The crews of your prizes are your prisoners; the chained rowers of a captured galley go free (and
some sign on). Prisoners eat and drink and weigh on your crew; you may **release** them at sea or
in harbour (their power thinks better of you) or **exchange** them when an exchange or a
redemption mission is offered. They are never sold or ransomed for money: see
[ETHICS.md](ETHICS.md).

## The career

Renown comes from prizes (by their value), from fights won and from history's calls answered. It
raises your rank (`[[rank]]`): master of a fusta (two ships), captain of a galliot, of a galley,
governor of galleys, captain of a squadron, captain general (six ships); each rank opens bigger
ships at the arsenals (a power sells to its own captains, to others at a quarter more). If your
flagship is taken you are a captive for months, and come home redeemed with half your savings and
a small fusta.

## History

Dated events (see [HISTORY.md](HISTORY.md)) change who holds which port, open and close wars,
bring plagues and closed harbours, make corsairs more or less common, and ask you to choose (join
the relief of Malta, serve in the League's fleet, give to the redemption of captives, run
Venice's blockade for Senj...). In a **history of chance** the events to come are shuffled within
their quarter-century and told without names.

## Determinism and saves

The campaign is a function of its options (seed, start, patron, history of chance) and its log of
commands; every draw comes from the state's own generator (`vendor/shared/rng.js`), the
arithmetic of the battles avoids the functions that differ between JavaScript engines
(`src/dmath.js`), and a state's fingerprint (`vendor/shared/fingerprint.js`) says whether two
runs agree. A save is the options and the log; loading replays them. The options carry the
**ruleset** (`rules`): a career begun now records rules 2; a save without one was made before the
share system and replays under rules 1, the economy it was played under (`loadSave` in
`src/campaign.js`; `tests/market.test.mjs` replays saves of 0.1 to their recorded end). This is the hook for a later
shared online world (see the README): a server need only relay commands, as Lilienstern's room
server does for Le Mude.
