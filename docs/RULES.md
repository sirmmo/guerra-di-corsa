# The rules of Guerra di Corsa

Everything here is in the game folder (`game/`) and the world (`world/`), GlassBox-style: the
numbers are parameters (`game/params.toml`, used as `$name` everywhere), the shipping, the ranks,
the starts and the scenarios are tables (`game/game.toml`), the ships are data
(`game/ships.toml`), the ports' economy runs on GlassBox maps (`game/rules.gbx`), the story events
are scripts (`game/events.cor`), and the history is a dated table (`world/corsa/timeline.toml`).
The code that reads them is in `src/`.

## Time and the sea

A career begins in spring of a start year (1510, 1530, 1551, 1565, 1571, 1593, 1615, 1645) and
runs day by day to 1650 or your retirement. In harbour you trade, hire, repair, ask for a licence;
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

A prize's value is its cargo (Le Mude's goods, at the harbour's price where there is a market) and
its hull (`used_ship` of a new one's price). You may sell it in your patron's harbours (its court
takes its share: 10% for most, an eighth for the regencies, a fifth for Spain), at a free port
(Livorno after the Livornine of 1593: a 2% duty, any flag), at a friendly power's harbour, or at a
corsair base that does not belong to the victim (at a discount); or let its owners **ransom** it
(`ransom_share`, no court, a better name with them); or keep it as a ship of your fleet, if your
rank allows. The proceeds are shared *alla parte*: half to the owner of the ships (you), the other
half to the crew by parts, of which the captain takes `captain_parts`. The crew's share lifts
their morale.

The **free rowers** (*buonavoglia*) are paid every month (`wage_rower`); sailors and soldiers sail
for shares. Unpaid wages lower morale; without prizes for a month, the men on shares grow restless.
Low morale means **deserters** in harbour, grumbling and in the end **mutiny** at sea.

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
runs agree. A save is the options and the log; loading replays them. This is the hook for a later
shared online world (see the README): a server need only relay commands, as Lilienstern's room
server does for Le Mude.
