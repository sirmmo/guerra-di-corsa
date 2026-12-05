# Balance

The numbers below come from `node tools/simulate.mjs --seeds 12 --years 6 --tseeds 8 --jobs 24`
(Docker: `docker run --rm -v $PWD:/w -w /w node:22-slim node tools/simulate.mjs --seeds 12
--years 6 --tseeds 8 --jobs 24`; `--trade-only` for the strategies alone, `--rules 1` for the old
economy, `--bot layup=0` and the like for the bot's choices, `--set name=value` for a parameter).
A bot captain (`src/bot.js`) plays six years from each start under three of its patrons, with
every battle auto-resolved (both sides' captains are the AI). It sells its prizes where it may,
releases its prisoners, feeds and pays its crews, repairs, buys a bigger ship when its rank and
purse allow and **sails in its strongest ship**, **lays up in winter** and fits out in spring
(with **backers** when its purse would not see out a season), **serves a patron who pays a
stipend**, and cruises where its licence finds lawful prey. It attacks lawful merchants when it
is not weaker, and enemy warships only when it is clearly stronger; otherwise it runs. A human
captain who fights from the deck, chooses his cruising grounds and searches neutral ships does
better or worse: the bot is a yardstick, not a target.

What the numbers say, and what was tuned to get there:

* **A corsair career pays, with risk** (rules 2, the economy of a new career: below). A competent
  raider ends six years at a median net worth of some 24,000 ducats, about a merchant's (26,000),
  with a far wider spread: the best tenth above 100,000, the worst tenth with nothing left, one
  career in four ending below its start. His renown is a hundred and fifty times the merchant's,
  and nine in ten reach a galley's command.
* **The patron matters, as in history.** The Order (85,000 ducats on average), Spain and Tuscany
  (39,000) always have lawful prey: the "war of faith" at sea knew no peace. Venice's captains
  (10,000) have little before 1570 and between its wars (Venice was at peace with the Sultan most
  of the time; its patrols hunted Uskoks and corsairs, who fight back), and live on the Republic's
  stipend and the searches; the Uskoks' boats (6,000) are too small to take the roundships they
  could lawfully raid. Algiers (66,000) is a lottery: a few great careers lift its mean, and its
  trader-privateer, who finds few markets open to a Barbary captain, ends near nothing.
* **Losing the flagship** happens about once in three careers (it was nearly once a career while
  the bot's flagship was its first fusta: see below). Captivity costs months, the fleet, and a
  redemption by rank (`captive_ransom`). Galliots' rowers were chiefly captives who did not fight
  (Haedo, via Lane-Poole), so `fight_rowers` is 0.1 for them and 0.4 for the fusta, whose free
  crews did.
* **Oars against sails.** The duels below show the age's tactical truth that the rules were tuned
  for: in a calm a galley takes any roundship; in a breeze a roundship that runs with the wind gets
  away three times in four, and in a gale always (the galley's oars lose a sixth of their power
  for every point of sea state). A galleass beats a galley; a lanterna, with its 140 soldiers,
  beats a galley; a galley beats a galliot. The economy does not touch the battles: the duels and
  the scenarios are the same, bit for bit, as before it.
* **The scenarios** are won by the AI on both sides most of the time (the human captain does
  differently); Lepanto and Focchies are the hardest. Galleys stand off from a well-manned
  roundship and use their guns rather than board it, as they did (the galleon at Preveza).
* **Trade is the safe living.** A merchant captain (the bot's `trader`: he sells his fusta for a
  tartane as soon as he can, never attacks a merchant, and buys a cargo only where the margin to a
  port within 1,600 km pays for the voyage) clears some 30,000 ducats of trade profit in six
  years and ends near 26,000 in net worth, three in a hundred below their start; he gains almost
  no renown (`renown_trade` is a quarter of a prize's per ducat), so he never commands galleys.
  Algiers is the merchant's worst (14,000): the regencies' ports let no war goods out and
  Christian harbours are closed to their captains.
* **The trader-privateer** (`mixed`) cruises like the raider, lands a prize's cargo when his
  patron's court will not buy the prize where he is or a market pays a tenth more than the court,
  and carries goods to the port he cruises to: 31,000 on average, a median of 22,000, between the
  raider and the merchant; under Tuscany, where Livorno buys everything, he does as well as the
  raider. His trade is a small extra (some 1,600 ducats in six years: a galley's 25 tons and a
  corsair's purse do not make a merchant).
* **No money machine.** A captain who never attacks ends every career poorer than he began, with
  the patron's stipend, with backers or alone (`tests/economy.test.mjs`): the stipend pays part of
  the cost of galleys at sea, never all of it, and backers who lose money cover less. Ransoming a
  prize pays less than selling her. A round trip in one market always loses (spread, customs and
  fees: `tests/market.test.mjs`); your own trade's mark on a price fades by half in about 45 days;
  the corsairs take a tartane now and then.
* **Guns weigh less than men** in the AI's sense of strength (`strength()` in `src/battle.js`):
  galleys fired once or twice before boarding; boarding decided the fight.

## The economy of rules 2: where the money went, and what was changed

### The diagnosis (rules 1, the economy of 0.1 and of the market)

With the old economy and the old bot (`--trade-only --tseeds 4`, 96 careers a strategy) the raider
earned about as much as the merchant (38,800 ducats of prizes against 37,500 of trade profit) and
ended in the red:

| strategy | net worth | trade profit | prize income | renown | prizes | lost flagship |
|---|---|---|---|---|---|---|
| raider | -4,727 | 0 | 38,795 | 400 | 9.7 | 0.94 |
| trader | 26,036 | 37,520 | 0 | 5 | 0.0 | 0.78 |
| mixed | -6,631 | 1,077 | 28,038 | 283 | 8.6 | 0.72 |

| patron | raider: worth / prize income | trader: worth / trade profit | mixed: worth / trade + prize income |
|---|---|---|---|
| spain | -5,158 / 24,495 | 31,451 / 41,813 | -6,865 / 18,699 |
| venezia | -3,231 / 18,082 | 28,188 / 38,202 | -8,802 / 13,535 |
| hospitallers | -8,697 / 47,334 | 26,851 / 39,004 | -9,152 / 41,588 |
| algiers | 2,465 / 92,378 | 12,105 / 21,649 | -5,853 / 4,127 |
| tuscany | -3,472 / 47,486 | 22,678 / 36,512 | -2,339 / 55,819 |
| uskoks | 270 / 5,736 | 20,521 / 34,429 | 2,386 / 9,781 |

The books of a mean career (every ducat in or out of the purse, by kind; the campaign now keeps
them, `me.acct` and `me.books`, and the simulator prints them):

| kind | raider | trader | mixed |
|---|---|---|---|
| prizes (the captain's part) | 38,795 | 0 | 26,311 |
| goods sold / bought | 0 | 253,709 / -218,875 | 5,600 / -4,537 |
| wages | **-17,322** | -2,240 | -17,736 |
| ships bought (sold) | -13,541 (10) | -1,723 (1,434) | -10,670 (29) |
| captivity (half the savings) | **-6,880** | -5,722 | -2,315 |
| provisions | -4,977 | -853 | -4,503 |
| hiring | -3,560 | -856 | -2,994 |
| repairs | -1,468 | -261 | -1,331 |
| escorts, events | 47 | -1,661 | 51 |
| *outside the purse:* the court's cut, the crew's half | -8,482, -31,516 | 0 | -5,284, -22,321 |
| *outside the purse:* ships lost | -5,259 | -215 | -4,078 |

* **The wages were the drain**, and they were paid at the wrong time: of the raider's 17,300
  ducats of rowers' wages, two thirds (11,500) were paid **in harbour** and two fifths (7,200)
  **in winter**, when galleys historically lay disarmed with their free crews paid off. The
  merchant's ten sailors cost nothing beside a galley's two hundred rowers.
* **Captivity took half the savings** (6,900 a career), and with them the fleet; the bot's
  flagship was always the fusta it began with (it never left her), so a fusta boarded in a melee
  lost a squadron of galleys with her.
* **When it went negative:** two raiders in three (68%) fell below zero, at a median of day 827
  (the third year, when the purse buys a galley and her two hundred rowers); a raider spent a
  third of his career below zero, and only a third ended positive. The mixed captain likewise
  (72%, day 822, a quarter positive).
* The crew's half and the court's cut were not the problem: they are the period's, and the
  captain's half was still as much as the merchant's whole profit.

### The bot, fixed first

Two faults of the yardstick, fixed for both rulesets: the trader-privateer bot retried forever
to sell a good in a harbour whose market does not trade it (a 1510 Hospitaller career sat at
Rhodes for five years, its wages piling up into arrears); and the bot never moved its flag out of its first fusta. A
captain may now **hoist his flag** in another ship (`{ t: 'flag', id }`, in harbour), and the bot
sails in its strongest. Under rules 1 the fixed bot loses its flagship six times less often
(0.14 a career), and does **worse**: a fleet that survives pays its rowers longer. The old
economy with the new bot (`--rules 1 --trade-only --tseeds 8`, 192 careers a strategy):

| strategy | careers | net worth | trade profit | prize income | renown | prizes | lost flagship |
|---|---|---|---|---|---|---|---|
| raider | 192 | -10372 | 0 | 33693 | 369 | 15.9 | 0.14 |
| trader | 192 | 25004 | 36352 | 0 | 5 | 0.0 | 0.86 |
| mixed | 192 | -8436 | 971 | 33713 | 367 | 15.3 | 0.13 |

| patron | raider: worth / prize income | trader: worth / trade profit | mixed: worth / trade + prize income |
|---|---|---|---|
| spain | -13261 / 25555 | 28188 / 39600 | -12018 / 24945 |
| venezia | -10201 / 12729 | 28041 / 39056 | -9301 / 13419 |
| hospitallers | -11240 / 61499 | 26307 / 36757 | -15152 / 41686 |
| algiers | -3951 / 5299 | 9286 / 20264 | 24045 / 39780 |
| tuscany | -10352 / 39618 | 24248 / 37302 | -11168 / 60350 |
| uskoks | -581 / 4817 | 19084 / 31590 | 9494 / 16291 |

| strategy | net worth: worst tenth | quarter | median | three quarters | best tenth | ends below its start |
|---|---|---|---|---|---|---|
| raider | -28409 | -18227 | -6487 | -2981 | 3118 | 89% |
| trader | 8268 | 15984 | 25458 | 34023 | 42348 | 3% |
| mixed | -34453 | -17593 | -6101 | -2692 | 7640 | 85% |

The old economy fails a competent captain: nine raiders in ten end below their start.

### What was changed (rules 2), and why

Each change is a mechanism of the period, with its source in [SOURCES.md](SOURCES.md) and the
rules in [RULES.md](RULES.md) ("Shares, backers and the winter"):

* **The articles by patron.** Malta's division (Earle): the captain 11%, the owners two thirds of
  the rest, the crew a third, for the Christian patrons; Algiers' (Haedo): half and half, the
  captain's parts in the crew's half. The 0.1 economy gave every captain the Barbary half.
* **The rowers alla parte**: half a wage and half a part on a corsair cruise (Haedo's hired rowers
  and the Maltese and Livornese buonavoglia); full wages on a merchant voyage. The parts are the
  ships' full complements.
* **The winter's lay-up**: rowers and soldiers paid off from November to March, shipkeepers on
  wages; the crews eat in harbour from the purse while the fleet is in commission.
* **Hiring as an advance** on a man's pay, set against his wages and half his share (the 0.1
  rules called `hire_cost` an advance and charged it as a cost).
* **Backers** (Malta's and Livorno's investors, the Algerine armadores) who pay half the costs of
  a season and take half the owners' part of its prizes; **the patron's stipend** for galleys at
  sea in its service (Spain's and Genoa's asientos, Venice's armed ships against the Uskoks, the
  Habsburgs' pay to Senj, a month in two).
* **The prize court's auction**: the court valued a prize's goods at half the price tables, which
  made them fetch 0.55 to 0.7 of what the game's own market paid for the same goods in the same
  port (median 0.6); `prize_auction` (0.65) brings that to about four fifths, an auction's
  discount.
* **Costs** that were missing: the gear's **upkeep** (1% of a galley's price a month in
  commission, half that for a roundship, a fifth laid up) and the victuals eaten in harbour. A
  galley kept in commission all year now costs nearly 7,000 ducats in wages, victuals and upkeep
  (her crew's shares come on top), in the range of the 6,500 ducats a year the Spanish crown paid
  to hire one in the 1550s (Parrott).
* **A captain's redemption** by his rank (600 ducats a step, at most half his savings), not half
  his savings: a rich captain was not ransomed for his fortune.

Each lever, taken away in turn (raider and mixed, `--trade-only --tseeds 4`):

| without | raider: mean net worth | median | ends below start | prizes | mixed: mean |
|---|---|---|---|---|---|
| (all of rules 2) | 53,792 | 26,386 | 22% | 62.4 | 28,660 |
| the lay-up (`--bot layup=0`) | 34,498 | 8,343 | 44% | 50.8 | 11,758 |
| the court's auction (`prize_auction=0.5`) | 28,782 | 12,091 | 26% | 46.6 | 21,768 |
| the rowers' shares (full wage, no part) | 41,873 | 15,317 | 27% | 57.9 | 26,612 |
| backers and the stipend | 48,047 | 17,631 | 38% | 58.8 | 22,853 |
| the advances recovered | 49,648 | 19,924 | 24% | 61.9 | 31,025 |
| the upkeep (a cost: without it, richer) | 57,919 | 38,354 | 20% | 65.2 | 36,881 |

The lay-up matters most: it halves the share of raiders who end below their start. Backers and
the stipend matter to the lean careers (the median), not the rich ones. The upkeep was added to
keep the raider's median near the merchant's.

### Before and after

| strategy | rules 1, old bot: net worth | rules 1, fixed bot | rules 2: net worth | rules 2: median | prize income | renown | prizes | lost flagship |
|---|---|---|---|---|---|---|---|---|
| raider | -4,727 | -10,372 | **48,512** | 24,371 | 140,656 | 1165 | 60.9 | 0.38 |
| trader | 26,036 | 25,004 | **25,627** | 26,005 | 29,991 (trade) | 8 | 0.0 | 0.89 |
| mixed | -6,631 | -8,436 | **30,913** | 21,601 | 116,187 | 975 | 54.4 | 0.40 |

By patron, net worth before (rules 1, old bot) and after (rules 2):

| patron | raider: before → after | trader: before → after | mixed: before → after |
|---|---|---|---|
| spain | -5,158 → 39,042 | 31,451 → 29,218 | -6,865 → 27,992 |
| venezia | -3,231 → 9,958 | 28,188 → 25,699 | -8,802 → 14,840 |
| hospitallers | -8,697 → 84,860 | 26,851 → 25,931 | -9,152 → 45,670 |
| algiers | 2,465 → 65,824 | 12,105 → 14,156 | -5,853 → -312 |
| tuscany | -3,472 → 39,554 | 22,678 → 27,088 | -2,339 → 45,572 |
| uskoks | 270 → 6,333 | 20,521 → 18,767 | 2,386 → 13,242 |

* **The competent raider ends clearly positive**: a median of 24,000 ducats against the
  merchant's 26,000, a mean of 48,500 against 25,600, and renown 1,165 against 8.
* **The poor or unlucky raider still loses**: the worst tenth ends with nothing, one in four below
  his start, one in five goes below zero at some time (it was two in three).
* **The mixed captain is viable** and no longer the worst: a median of 21,600, a mean of 30,900.
* **The trader stays viable and does not dominate**: the safest living (three in a hundred below
  their start), the raider's median, a fraction of the raider's best careers, no renown.
* **No degenerate strategy**: see "No money machine" above. The raider's prizes rose from 10 to 61
  a career: his fleet now survives and grows (the encounters, the battles and the prize values
  of a ship are unchanged); a squadron of three galleys and a lanterna takes a prize a month in
  the season, as the great corsairs did, and the Alarm map empties the lanes behind it.
* **The duels and the scenarios** are unchanged, bit for bit (the battles do not read the economy).

**Saves.** A save records its ruleset; one without (every save made before rules 2) replays under
rules 1, exactly: the four careers of `tests/fixtures/saves-v0.1.json` reach their recorded end.

## The tables (rules 2)

### Careers (12 seeds, 6 years each, the bot)

| start | patron | ducats | prizes | goods found in searches | prize value | renown | rank ≥ galea | battles won | lost flagship | piracy | released | days at sea |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1510 | spain | 12132 | 12.9 | 13.1 | 70673 | 669 | 100% | 59% | 0.17 | 0.00 | 944 | 1044 |
| 1510 | venezia | 1802 | 0.0 | 13.7 | 0 | 277 | 100% | 0% | 0.00 | 0.00 | 0 | 1219 |
| 1510 | hospitallers | 192831 | 106.9 | 13.8 | 525420 | 2940 | 100% | 49% | 0.08 | 0.00 | 8124 | 1410 |
| 1530 | algiers | 74765 | 19.8 | 4.3 | 229264 | 1031 | 17% | 94% | 0.75 | 0.00 | 1473 | 715 |
| 1530 | spain | 21819 | 61.2 | 14.0 | 112584 | 1074 | 100% | 77% | 0.50 | 0.00 | 5716 | 1230 |
| 1530 | hospitallers | 88939 | 105.5 | 17.5 | 281646 | 2015 | 100% | 74% | 0.08 | 0.00 | 9387 | 1401 |
| 1551 | spain | 37759 | 79.4 | 16.3 | 113532 | 1241 | 100% | 57% | 0.25 | 0.00 | 6680 | 1388 |
| 1551 | hospitallers | 52431 | 100.0 | 15.4 | 230707 | 1728 | 100% | 72% | 0.42 | 0.00 | 8863 | 1277 |
| 1551 | algiers | 33779 | 20.3 | 3.9 | 156535 | 753 | 50% | 82% | 0.83 | 0.00 | 1474 | 880 |
| 1565 | hospitallers | 40978 | 79.7 | 17.8 | 157712 | 1378 | 100% | 74% | 0.25 | 0.00 | 7078 | 1287 |
| 1565 | spain | 23935 | 74.1 | 13.9 | 122097 | 1088 | 100% | 81% | 0.33 | 0.00 | 6997 | 1303 |
| 1565 | tuscany | 56156 | 84.6 | 22.1 | 139571 | 1494 | 100% | 79% | 0.33 | 0.00 | 7805 | 1308 |
| 1571 | venezia | 3832 | 7.5 | 13.5 | 38949 | 499 | 100% | 68% | 0.17 | 0.00 | 573 | 1282 |
| 1571 | spain | 18992 | 67.2 | 11.7 | 106331 | 1043 | 92% | 85% | 0.67 | 0.00 | 6362 | 1240 |
| 1571 | hospitallers | 41828 | 96.0 | 15.7 | 161753 | 1431 | 100% | 75% | 0.17 | 0.00 | 8652 | 1251 |
| 1593 | tuscany | 39786 | 81.0 | 19.7 | 113843 | 1152 | 92% | 84% | 0.25 | 0.00 | 7506 | 1355 |
| 1593 | hospitallers | 49423 | 123.0 | 18.5 | 216871 | 1839 | 100% | 80% | 0.50 | 0.00 | 10901 | 1337 |
| 1593 | spain | 66586 | 44.8 | 11.6 | 188521 | 1184 | 75% | 64% | 0.33 | 0.00 | 3997 | 1130 |
| 1615 | uskoks | 10473 | 3.8 | 8.5 | 15980 | 207 | 58% | 91% | 0.25 | 0.00 | 296 | 1315 |
| 1615 | venezia | 6152 | 0.0 | 13.2 | 0 | 271 | 100% | 100% | 0.00 | 0.00 | 0 | 1248 |
| 1615 | tuscany | 33240 | 83.5 | 20.8 | 139192 | 1317 | 100% | 84% | 0.75 | 0.00 | 6993 | 1256 |
| 1645 | venezia | 10133 | 25.1 | 10.8 | 82650 | 648 | 100% | 69% | 0.50 | 0.00 | 2001 | 1141 |
| 1645 | hospitallers | 40087 | 128.0 | 15.3 | 237437 | 1811 | 100% | 81% | 0.50 | 0.00 | 10947 | 1314 |
| 1645 | tuscany | 18707 | 66.6 | 16.2 | 110357 | 1055 | 92% | 79% | 1.33 | 0.00 | 5668 | 1104 |

All careers: 288; mean prizes 61.3, mean ducats 40690, reached galley captain 91%, flagship lost 0.39 times a career. (692 s)

### Strategies (8 seeds, 6 years each, the bot)

| start | patron | strategy | net worth | trade profit | prize income | goods of prizes sold | customs paid | renown | prizes | lost flagship |
|---|---|---|---|---|---|---|---|---|---|---|
| 1510 | spain | raider | 14224 | 0 | 76429 | 0 | 0 | 569 | 10.3 | 0.25 |
| 1510 | spain | trader | 27369 | 29673 | 0 | 0 | 13977 | 4 | 0.0 | 0.25 |
| 1510 | spain | mixed | 16081 | 1436 | 94123 | 1618 | 748 | 718 | 17.1 | 0.75 |
| 1510 | venezia | raider | 5960 | 0 | 36435 | 0 | 0 | 278 | 0.0 | 0.00 |
| 1510 | venezia | trader | 21756 | 27758 | 0 | 0 | 14368 | 3 | 0.0 | 0.00 |
| 1510 | venezia | mixed | 6856 | 571 | 41818 | 0 | 254 | 316 | 0.0 | 0.00 |
| 1510 | hospitallers | raider | 204738 | 0 | 401028 | 0 | 0 | 2877 | 106.0 | 0.00 |
| 1510 | hospitallers | trader | 16766 | 18980 | 0 | 0 | 10599 | 3 | 0.0 | 0.63 |
| 1510 | hospitallers | mixed | 49383 | 224 | 221563 | 16074 | 1299 | 1740 | 53.5 | 0.50 |
| 1530 | algiers | raider | 114634 | 0 | 152288 | 0 | 0 | 1525 | 29.6 | 0.88 |
| 1530 | algiers | trader | 18273 | 22405 | 0 | 0 | 10837 | 6 | 0.0 | 1.25 |
| 1530 | algiers | mixed | 238 | 231 | 2340 | 0 | 70 | 27 | 0.0 | 0.38 |
| 1530 | spain | raider | 27021 | 0 | 119931 | 0 | 0 | 1100 | 63.0 | 0.63 |
| 1530 | spain | trader | 20168 | 24365 | 0 | 0 | 11733 | 4 | 0.0 | 1.50 |
| 1530 | spain | mixed | 31185 | 1650 | 112003 | 851 | 780 | 1040 | 62.9 | 0.25 |
| 1530 | hospitallers | raider | 84440 | 0 | 224664 | 0 | 0 | 1877 | 101.4 | 0.13 |
| 1530 | hospitallers | trader | 17566 | 22068 | 0 | 0 | 10986 | 7 | 0.0 | 1.50 |
| 1530 | hospitallers | mixed | 38338 | 1339 | 132446 | 6211 | 913 | 1111 | 58.1 | 0.63 |
| 1551 | spain | raider | 58583 | 0 | 158722 | 0 | 0 | 1456 | 95.3 | 0.00 |
| 1551 | spain | trader | 33553 | 38324 | 0 | 0 | 18966 | 6 | 0.0 | 0.50 |
| 1551 | spain | mixed | -10728 | 1981 | 60652 | 9637 | 1305 | 542 | 34.1 | 0.13 |
| 1551 | hospitallers | raider | 80286 | 0 | 253434 | 0 | 0 | 1989 | 119.4 | 0.38 |
| 1551 | hospitallers | trader | 29982 | 34666 | 0 | 0 | 19219 | 5 | 0.0 | 0.88 |
| 1551 | hospitallers | mixed | 67114 | 1737 | 202724 | 6585 | 1258 | 1657 | 100.6 | 0.63 |
| 1551 | algiers | raider | 17014 | 0 | 29663 | 0 | 0 | 329 | 5.6 | 1.13 |
| 1551 | algiers | trader | 10040 | 14274 | 0 | 0 | 6332 | 2 | 0.0 | 1.75 |
| 1551 | algiers | mixed | -863 | 197 | 7273 | 242 | 105 | 76 | 2.1 | 0.88 |
| 1565 | hospitallers | raider | 53468 | 0 | 163683 | 0 | 0 | 1317 | 74.3 | 0.25 |
| 1565 | hospitallers | trader | 26085 | 32352 | 0 | 0 | 17800 | 23 | 0.0 | 1.13 |
| 1565 | hospitallers | mixed | 56616 | 1500 | 152417 | 5661 | 1026 | 1263 | 69.8 | 0.63 |
| 1565 | spain | raider | 38006 | 0 | 121669 | 0 | 0 | 1155 | 75.3 | 0.38 |
| 1565 | spain | trader | 30884 | 35827 | 0 | 0 | 17689 | 15 | 0.0 | 0.88 |
| 1565 | spain | mixed | 22983 | 1924 | 110537 | 377 | 785 | 1038 | 64.4 | 0.38 |
| 1565 | tuscany | raider | 68312 | 0 | 180986 | 0 | 0 | 1449 | 83.9 | 0.13 |
| 1565 | tuscany | trader | 25589 | 29430 | 0 | 0 | 17029 | 16 | 0.0 | 0.63 |
| 1565 | tuscany | mixed | 29839 | 1228 | 131711 | 577 | 564 | 1120 | 74.1 | 0.38 |
| 1571 | venezia | raider | 9016 | 0 | 66984 | 0 | 0 | 468 | 5.1 | 0.13 |
| 1571 | venezia | trader | 24231 | 31373 | 0 | 0 | 17910 | 14 | 0.0 | 1.75 |
| 1571 | venezia | mixed | 10185 | 1761 | 50947 | 16 | 663 | 400 | 6.4 | 0.25 |
| 1571 | spain | raider | 30390 | 0 | 127385 | 0 | 0 | 1184 | 76.0 | 0.63 |
| 1571 | spain | trader | 28657 | 34381 | 0 | 0 | 17379 | 17 | 0.0 | 1.00 |
| 1571 | spain | mixed | 34309 | 2526 | 117260 | 1659 | 1145 | 1136 | 77.6 | 0.38 |
| 1571 | hospitallers | raider | 51010 | 0 | 174033 | 0 | 0 | 1489 | 99.9 | 0.00 |
| 1571 | hospitallers | trader | 33125 | 37379 | 0 | 0 | 21218 | 10 | 0.0 | 0.13 |
| 1571 | hospitallers | mixed | 42050 | 1394 | 166787 | 9316 | 1159 | 1512 | 105.6 | 0.38 |
| 1593 | tuscany | raider | 36738 | 0 | 122553 | 0 | 0 | 959 | 64.4 | 0.38 |
| 1593 | tuscany | trader | 33813 | 38613 | 0 | 0 | 16656 | 6 | 0.0 | 0.75 |
| 1593 | tuscany | mixed | 51619 | 2822 | 168329 | 1209 | 1181 | 1357 | 98.5 | 0.25 |
| 1593 | hospitallers | raider | 68576 | 0 | 233874 | 0 | 0 | 1937 | 125.3 | 0.63 |
| 1593 | hospitallers | trader | 29873 | 34140 | 0 | 0 | 13895 | 6 | 0.0 | 1.00 |
| 1593 | hospitallers | mixed | 32130 | 2049 | 174006 | 3628 | 918 | 1473 | 100.8 | 0.13 |
| 1593 | spain | raider | 66025 | 0 | 110516 | 0 | 0 | 944 | 31.6 | 0.38 |
| 1593 | spain | trader | 34675 | 38879 | 0 | 0 | 14938 | 9 | 0.0 | 0.50 |
| 1593 | spain | mixed | 74122 | 3417 | 147733 | 19149 | 1395 | 1248 | 54.3 | 0.38 |
| 1615 | uskoks | raider | 6333 | 0 | 11704 | 0 | 0 | 127 | 0.3 | 0.25 |
| 1615 | uskoks | trader | 18767 | 22809 | 0 | 0 | 10672 | 4 | 0.0 | 0.75 |
| 1615 | uskoks | mixed | 13242 | 2327 | 16977 | 7 | 906 | 165 | 0.3 | 0.00 |
| 1615 | venezia | raider | 7909 | 0 | 31982 | 0 | 0 | 231 | 0.0 | 0.00 |
| 1615 | venezia | trader | 23830 | 26567 | 0 | 0 | 12033 | 5 | 0.0 | 0.63 |
| 1615 | venezia | mixed | 22391 | 773 | 52203 | 0 | 313 | 371 | 0.0 | 0.00 |
| 1615 | tuscany | raider | 35115 | 0 | 155361 | 0 | 0 | 1195 | 77.5 | 0.50 |
| 1615 | tuscany | trader | 13731 | 18063 | 0 | 0 | 8800 | 4 | 0.0 | 1.00 |
| 1615 | tuscany | mixed | 53527 | 931 | 184366 | 4241 | 395 | 1453 | 95.1 | 0.75 |
| 1645 | venezia | raider | 16947 | 0 | 92602 | 0 | 0 | 727 | 31.5 | 0.38 |
| 1645 | venezia | trader | 32980 | 36455 | 0 | 0 | 14795 | 8 | 0.0 | 1.00 |
| 1645 | venezia | mixed | 19927 | 1739 | 92728 | 3831 | 830 | 722 | 36.6 | 0.50 |
| 1645 | hospitallers | raider | 51502 | 0 | 225614 | 0 | 0 | 1953 | 138.4 | 0.50 |
| 1645 | hospitallers | trader | 28120 | 32258 | 0 | 0 | 13012 | 5 | 0.0 | 1.13 |
| 1645 | hospitallers | mixed | 34061 | 1489 | 180894 | 2505 | 668 | 1609 | 112.5 | 0.25 |
| 1645 | tuscany | raider | 18051 | 0 | 104211 | 0 | 0 | 820 | 46.8 | 1.25 |
| 1645 | tuscany | trader | 35219 | 38743 | 0 | 0 | 16275 | 6 | 0.0 | 0.75 |
| 1645 | tuscany | mixed | 47303 | 2722 | 166653 | 5342 | 947 | 1299 | 82.4 | 0.88 |

| strategy | careers | net worth | trade profit | prize income | renown | prizes | lost flagship |
|---|---|---|---|---|---|---|---|
| raider | 192 | 48512 | 0 | 140656 | 1165 | 60.9 | 0.38 |
| trader | 192 | 25627 | 29991 | 0 | 8 | 0.0 | 0.89 |
| mixed | 192 | 30913 | 1582 | 116187 | 975 | 54.4 | 0.40 |

| patron | raider: worth / prize income | trader: worth / trade profit | mixed: worth / trade + prize income |
|---|---|---|---|
| spain | 39042 / 119109 | 29218 / 33575 | 27992 / 109207 |
| venezia | 9958 / 57001 | 25699 / 30538 | 14840 / 60635 |
| hospitallers | 84860 / 239476 | 25931 / 30263 | 45670 / 177224 |
| algiers | 65824 / 90976 | 14156 / 18339 | -312 / 5021 |
| tuscany | 39554 / 140778 | 27088 / 31212 | 45572 / 164690 |
| uskoks | 6333 / 11704 | 18767 / 22809 | 13242 / 19304 |

#### The books (mean of a career, ducats; memo: money that never passed through the purse)

| kind | raider | trader | mixed |
|---|---|---|---|
| advances_back | 20305 | 552 | 18343 |
| arrears_void | 75 | 14 | 157 |
| backers_paid | 567 | 12 | 874 |
| captivity | -623 | -528 | -703 |
| escort | 503 | 0 | 566 |
| events | -452 | -673 | -408 |
| goods_bought | 0 | -178654 | -7036 |
| goods_sold | 0 | 205651 | 8546 |
| hire | -26215 | -602 | -24296 |
| memo_advances_lost | -5340 | -37 | -5322 |
| memo_backers | -1353 | 0 | -1449 |
| memo_court | -24866 | 0 | -18923 |
| memo_crew | -49602 | 0 | -37473 |
| memo_ships_lost | -6170 | -239 | -5602 |
| prize_goods | 0 | 0 | 2862 |
| prizes | 130617 | 0 | 104607 |
| provisions | -24459 | -723 | -22145 |
| repairs | -12799 | -244 | -10795 |
| ships_bought | -33169 | -1839 | -31024 |
| ships_sold | 11 | 1504 | 19 |
| stipend | 7609 | 0 | 7840 |
| upkeep | -6580 | -297 | -6379 |
| victuals_port | -936 | -51 | -3062 |
| wages | -16499 | -1852 | -17136 |
| *net, booked* | 37954 | 22269 | 20830 |

| strategy | net worth: worst tenth | quarter | median | three quarters | best tenth | ends below its start |
|---|---|---|---|---|---|---|
| raider | 59 | 2920 | 24371 | 71283 | 108916 | 24% |
| trader | 14423 | 19979 | 26005 | 33059 | 36549 | 3% |
| mixed | -1204 | 2908 | 21601 | 51525 | 80093 | 25% |

| strategy | careers ever below zero | first day below zero (median) | share of the career below zero | lowest net worth (mean) | ends positive | rank at the end (mean) |
|---|---|---|---|---|---|---|
| raider | 21% | 1346 | 4% | -251 | 90% | 4.1 |
| trader | 3% | 1285 | 1% | -22 | 97% | 0.1 |
| mixed | 22% | 1157 | 7% | -2261 | 83% | 4.0 |

(140 s)


### Duels (16 each, AI against AI; roundships sail as merchants and run; wins of the first, of the second, neither)

| first | second | wind 0 sea 0 | wind 2 sea 1 | wind 4 sea 2 | wind 6 sea 3 |
|---|---|---|---|---|---|
| galea | galeotta | 100 / 0 / 0 | 100 / 0 / 0 | 100 / 0 / 0 | 100 / 0 / 0 |
| galea | nave | 100 / 0 / 0 | 25 / 0 / 75 | 25 / 0 / 75 | 0 / 0 / 100 |
| galea | bertone | 100 / 0 / 0 | 25 / 0 / 75 | 25 / 0 / 75 | 0 / 0 / 100 |
| galeotta | nave | 100 / 0 / 0 | 25 / 0 / 75 | 25 / 0 / 75 | 0 / 0 / 100 |
| fusta | tartana | 100 / 0 / 0 | 25 / 0 / 75 | 25 / 0 / 75 | 0 / 0 / 100 |
| galea | galeone | 100 / 0 / 0 | 25 / 0 / 75 | 25 / 0 / 75 | 0 / 0 / 100 |
| galeazza | galea | 100 / 0 / 0 | 100 / 0 / 0 | 100 / 0 / 0 | 100 / 0 / 0 |
| lanterna | galea | 100 / 0 / 0 | 100 / 0 / 0 | 100 / 0 / 0 | 100 / 0 / 0 |
| brazzera | tartana | 100 / 0 / 0 | 25 / 0 / 75 | 25 / 0 / 75 | 0 / 0 / 100 |

### Scenarios (12 seeds, AI against AI)

| scenario | goal | wins | losses | neither |
|---|---|---|---|---|
| elba-1504 | capture | 12 | 0 | 0 |
| preveza-1538 | protect | 10 | 2 | 0 |
| djerba-1560 | escape | 12 | 0 | 0 |
| soccorso-1565 | slip | 12 | 0 | 0 |
| lepanto-1571 | win | 5 | 1 | 6 |
| uskoks-1615 | protect | 12 | 0 | 0 |
| focchies-1649 | win | 7 | 2 | 3 |
