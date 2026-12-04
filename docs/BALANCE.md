# Balance

The numbers below come from `node tools/simulate.mjs --seeds 12 --years 6 --tseeds 4` (Docker:
`docker run --rm -v $PWD:/w -w /w node:22-slim node tools/simulate.mjs --seeds 12 --years 6 --tseeds 4`;
`--trade-only` for the strategies alone). The careers table is the raider's, unchanged by the
market: the raider never trades, and his careers replay exactly as before it. A
bot captain (`src/bot.js`) plays six years from each start under three of its patrons, twelve
seeds each, with every battle auto-resolved (both sides' captains are the AI). It sells its
prizes where it may, releases its prisoners, feeds and pays its crews, repairs, buys a bigger ship
when its rank and purse allow, stays in harbour in winter, and cruises where its licence finds
lawful prey. It attacks lawful merchants when it is not weaker, and enemy warships only when it is
clearly stronger; otherwise it runs. A human captain who fights from the deck, chooses his
cruising grounds and searches neutral ships does better or worse: the bot is a yardstick, not a
target.

What the numbers say, and what was tuned to get there:

* **A career pays, slowly.** A fusta and 1,500 ducats become, in six years, about 9 prizes taken
  in fights and 8 finds of enemy goods in searches of neutral ships, and some 1,400 ducats in hand
  after buying bigger ships; seven careers in ten reach the rank of galley captain. The free
  rowers' wages (2 ducats a month each) are the big cost: a galley's 200 rowers eat a prize a
  season. Searches were cut to 5–15% of a cargo after the first runs, when they paid more than
  fighting.
* **The patron matters, as in history.** The orders (St John, Santo Stefano) and Spain always have
  lawful prey: the "war of faith" at sea knew no peace. Venice's captains have little before 1570
  and between its wars (Venice was at peace with the Sultan most of the time; its patrols hunted
  Uskoks and corsairs, who fight back); the Uskoks' boats are too small for the bot to take the
  roundships they could lawfully raid. Both are lean careers for the bot; a player escorts
  convoys, searches ships and joins the history's wars instead.
* **Losing the flagship** happens a little less than once a career (captivity: months pass, you are redeemed,
  you start again from a fusta with half your savings). Galliots' rowers were chiefly captives who
  did not fight (Haedo, via Lane-Poole), so `fight_rowers` is 0.1 for them and 0.4 for the fusta,
  whose free crews did.
* **Oars against sails.** The duels below show the age's tactical truth that the rules were tuned
  for: in a calm a galley takes any roundship; in a breeze a roundship that runs with the wind gets
  away three times in four, and in a gale always (the galley's oars lose a sixth of their power
  for every point of sea state). A galleass beats a galley; a lanterna, with its 140 soldiers,
  beats a galley; a galley beats a galliot.
* **The scenarios** are won by the AI on both sides most of the time (the human captain does
  differently); Lepanto and Focchies are the hardest. Galleys stand off from a well-manned
  roundship and use their guns rather than board it, as they did (the galleon at Preveza).
* **Trade is an alternative, not a better raid.** A merchant captain (the bot's `trader`: he sells
  his fusta for a tartane as soon as he can, never attacks a merchant, and buys a cargo only where
  the margin to a port within 1,600 km pays for the voyage) clears some 37,500 ducats of trade
  profit in six years, about what a raider's share of his prizes comes to (38,800), and keeps far
  more of it: a tartane's ten sailors cost little beside a galley's two hundred rowers, so his net
  worth ends near 26,000 where the raider's, who has bought galleys and owes their wages, ends in
  debt. But he gains almost no renown (`renown_trade` is a quarter of a prize's per ducat, and he
  makes no prizes), so he never rises to command galleys or a squadron, and his score (renown
  counts forty ducats a point) stays below a good raider's. Under Venice and the Uskoks, lean
  careers for the raider (5,000–18,000 ducats of prizes), the merchant does as well as anywhere
  (34,000–38,000): the Republic's history. Algiers is the merchant's worst (21,600): the regencies'
  ports let no war goods out and Christian harbours are closed to their captains.
* **The trader-privateer** (`mixed`) cruises like the raider, lands a prize's cargo when his
  patron's court will not buy the prize where he is or a market pays a tenth more than the court,
  and carries goods to the port he cruises to. In the bot's hands he takes a few fewer prizes
  (the detours, and laden galleys row slower) and earns about the same for each; his trade is a
  small extra (about 1,000 ducats in six years: a galley's 25 tons and a corsair's purse do not
  make a merchant). A player who picks his markets does better; the bot is a yardstick.
* **No money machine.** Before the tuning the trader made three times as much (100,000 ducats in
  six years, and naves bought on the renown of trade): the depths are now half Le Mude's (a
  port is not a season's fair), brokers and porters take 4% a side (Le Mude's commission agent), a
  merchant earns little renown, and the sailors of a merchant voyage are paid wages. A round trip
  in one port always loses (spread, customs and fees: `tests/market.test.mjs`); your own trade's
  mark on a price fades by half in about 45 days, so running one route again and again earns less
  each time (the bot's best routes, Genoa–Palermo timber, Barcelona–Messina wool, Malta–Genoa
  cotton, Livorno–Messina iron, Messina–Livorno silk, average 100–450 ducats a voyage); the wander
  (±10%) makes waiting for a price cost wages; the corsairs take a tartane now and then (0.8
  flagships lost a career, as many as the raider's).
* **Guns weigh less than men** in the AI's sense of strength (`strength()` in `src/battle.js`):
  galleys fired once or twice before boarding; boarding decided the fight.

## Careers (12 seeds, 6 years each, the bot)

| start | patron | ducats | prizes | goods found in searches | prize value | renown | rank ≥ galea | battles won | lost flagship | piracy | released | days at sea |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1510 | spain | 326 | 1.9 | 6.0 | 25472 | 219 | 100% | 41% | 0.08 | 0.00 | 85 | 547 |
| 1510 | venezia | -55 | 0.0 | 6.3 | 0 | 100 | 50% | 0% | 0.00 | 0.00 | 0 | 542 |
| 1510 | hospitallers | 2714 | 10.7 | 9.8 | 123646 | 760 | 100% | 41% | 1.67 | 0.00 | 461 | 731 |
| 1530 | algiers | 2484 | 4.3 | 2.2 | 126981 | 540 | 8% | 96% | 0.33 | 0.00 | 256 | 310 |
| 1530 | spain | -13 | 3.3 | 4.6 | 25007 | 182 | 67% | 75% | 0.33 | 0.00 | 207 | 407 |
| 1530 | hospitallers | 2537 | 4.9 | 4.6 | 36121 | 244 | 67% | 63% | 0.25 | 0.00 | 322 | 430 |
| 1551 | spain | 3675 | 17.7 | 8.3 | 38254 | 438 | 83% | 48% | 0.83 | 0.00 | 1062 | 917 |
| 1551 | hospitallers | 1761 | 25.1 | 11.3 | 75256 | 629 | 100% | 63% | 1.50 | 0.00 | 2046 | 783 |
| 1551 | algiers | -72 | 3.1 | 1.4 | 50451 | 223 | 25% | 82% | 0.75 | 0.00 | 155 | 362 |
| 1565 | hospitallers | 1129 | 14.3 | 8.8 | 50824 | 423 | 83% | 59% | 1.33 | 0.00 | 1186 | 708 |
| 1565 | spain | 2075 | 6.5 | 6.7 | 40631 | 334 | 83% | 66% | 1.25 | 0.00 | 395 | 664 |
| 1565 | tuscany | 547 | 6.5 | 8.3 | 29943 | 290 | 92% | 58% | 0.92 | 0.00 | 465 | 613 |
| 1571 | venezia | 391 | 1.3 | 4.0 | 10001 | 133 | 67% | 62% | 0.17 | 0.00 | 86 | 455 |
| 1571 | spain | 1148 | 3.9 | 7.1 | 19874 | 249 | 67% | 75% | 1.08 | 0.00 | 244 | 569 |
| 1571 | hospitallers | 1562 | 17.5 | 8.9 | 56505 | 447 | 75% | 61% | 0.92 | 0.00 | 1497 | 629 |
| 1593 | tuscany | 1632 | 13.4 | 11.7 | 44703 | 440 | 92% | 71% | 1.75 | 0.00 | 1043 | 768 |
| 1593 | hospitallers | 1824 | 21.2 | 10.0 | 71086 | 554 | 92% | 69% | 1.50 | 0.00 | 1692 | 737 |
| 1593 | spain | 738 | 5.0 | 5.0 | 26756 | 224 | 25% | 91% | 0.50 | 0.00 | 343 | 460 |
| 1615 | uskoks | 2160 | 0.1 | 10.0 | 1671 | 97 | 42% | 91% | 0.00 | 0.00 | 2 | 1023 |
| 1615 | venezia | -21 | 0.0 | 7.1 | 0 | 90 | 42% | 100% | 0.00 | 0.00 | 0 | 605 |
| 1615 | tuscany | 1479 | 9.5 | 12.0 | 29088 | 318 | 83% | 78% | 1.00 | 0.00 | 776 | 808 |
| 1645 | venezia | 1475 | 4.8 | 8.3 | 29006 | 279 | 75% | 71% | 0.58 | 0.00 | 304 | 818 |
| 1645 | hospitallers | 3020 | 27.2 | 11.3 | 70736 | 625 | 92% | 73% | 1.92 | 0.00 | 2311 | 899 |
| 1645 | tuscany | 1375 | 14.3 | 12.3 | 42938 | 451 | 67% | 76% | 1.58 | 0.00 | 1091 | 819 |

All careers: 288; mean prizes 9.0, mean ducats 1412, reached galley captain 70%, flagship lost 0.84 times a career. (260 s)

## Strategies (4 seeds, 6 years each, the bot)

Net worth: ducats less wages owed, the ships at a used ship's price for their hull, the goods in
the hold at cost. Prize income: the captain's part of every prize, ransom and prize goods sold.
Trade profit: what his own goods fetched, net of customs and fees, less what they cost. Four
seeds are few: one lucky Algerine raider of 1530 (157,000 ducats of prizes) lifts his patron's
mean.

| start | patron | strategy | net worth | trade profit | prize income | goods of prizes sold | customs paid | renown | prizes | lost flagship |
|---|---|---|---|---|---|---|---|---|---|---|
| 1510 | spain | raider | -6699 | 0 | 26086 | 0 | 0 | 277 | 3.5 | 0.25 |
| 1510 | spain | trader | 26413 | 31142 | 0 | 0 | 14086 | 2 | 0.0 | 0.25 |
| 1510 | spain | mixed | -9454 | 989 | 20186 | 951 | 592 | 201 | 1.5 | 0.00 |
| 1510 | venezia | raider | -8728 | 0 | 14796 | 0 | 0 | 156 | 0.0 | 0.00 |
| 1510 | venezia | trader | 29461 | 39907 | 0 | 0 | 20010 | 2 | 0.0 | 0.00 |
| 1510 | venezia | mixed | -11498 | 212 | 11190 | 0 | 87 | 127 | 0.0 | 0.00 |
| 1510 | hospitallers | raider | -18325 | 0 | 60687 | 0 | 0 | 553 | 8.8 | 1.00 |
| 1510 | hospitallers | trader | 28942 | 32954 | 0 | 0 | 17256 | 3 | 0.0 | 0.25 |
| 1510 | hospitallers | mixed | -21119 | 0 | 17590 | 538 | 30 | 205 | 2.8 | 0.25 |
| 1530 | algiers | raider | 8241 | 0 | 157228 | 0 | 0 | 1592 | 12.8 | 1.00 |
| 1530 | algiers | trader | 19540 | 28676 | 0 | 0 | 13924 | 3 | 0.0 | 1.00 |
| 1530 | algiers | mixed | -2266 | 74 | 1335 | 0 | 55 | 14 | 0.0 | 0.00 |
| 1530 | spain | raider | -5108 | 0 | 5697 | 0 | 0 | 82 | 1.0 | 0.50 |
| 1530 | spain | trader | 19501 | 32636 | 0 | 0 | 15486 | 8 | 0.0 | 1.25 |
| 1530 | spain | mixed | -5809 | 727 | 5021 | 0 | 327 | 64 | 0.5 | 0.50 |
| 1530 | hospitallers | raider | -21737 | 0 | 14340 | 0 | 0 | 228 | 4.8 | 0.00 |
| 1530 | hospitallers | trader | 15860 | 28442 | 0 | 0 | 13785 | 5 | 0.0 | 1.50 |
| 1530 | hospitallers | mixed | -13759 | 1106 | 47302 | 428 | 533 | 534 | 23.8 | 0.00 |
| 1551 | spain | raider | -2592 | 0 | 31870 | 0 | 0 | 372 | 13.0 | 1.00 |
| 1551 | spain | trader | 35924 | 46646 | 0 | 0 | 22396 | 3 | 0.0 | 0.50 |
| 1551 | spain | mixed | -16567 | 746 | 21421 | 6230 | 623 | 234 | 11.0 | 0.50 |
| 1551 | hospitallers | raider | -3655 | 0 | 59302 | 0 | 0 | 584 | 21.5 | 1.50 |
| 1551 | hospitallers | trader | 31447 | 43023 | 0 | 0 | 23515 | 1 | 0.0 | 0.50 |
| 1551 | hospitallers | mixed | -20540 | 1130 | 37167 | 219 | 520 | 369 | 11.8 | 0.75 |
| 1551 | algiers | raider | -3311 | 0 | 27529 | 0 | 0 | 303 | 2.5 | 1.00 |
| 1551 | algiers | trader | 4670 | 14623 | 0 | 0 | 6512 | 1 | 0.0 | 2.25 |
| 1551 | algiers | mixed | -9439 | 148 | 6698 | 0 | 55 | 61 | 2.0 | 0.00 |
| 1565 | hospitallers | raider | -5276 | 0 | 41539 | 0 | 0 | 436 | 17.8 | 1.00 |
| 1565 | hospitallers | trader | 22734 | 38767 | 0 | 0 | 21866 | 18 | 0.0 | 1.00 |
| 1565 | hospitallers | mixed | -3832 | 1466 | 68191 | 1085 | 726 | 698 | 20.3 | 2.00 |
| 1565 | spain | raider | -4980 | 0 | 35127 | 0 | 0 | 380 | 6.0 | 1.50 |
| 1565 | spain | trader | 36497 | 42999 | 0 | 0 | 21350 | 12 | 0.0 | 0.25 |
| 1565 | spain | mixed | -8377 | 551 | 12139 | 22 | 215 | 152 | 4.5 | 0.50 |
| 1565 | tuscany | raider | -8020 | 0 | 33389 | 0 | 0 | 318 | 8.5 | 1.50 |
| 1565 | tuscany | trader | 29233 | 39567 | 0 | 0 | 21774 | 7 | 0.0 | 0.50 |
| 1565 | tuscany | mixed | -13493 | 808 | 28494 | 7735 | 833 | 265 | 7.3 | 0.75 |
| 1571 | venezia | raider | -9186 | 0 | 6692 | 0 | 0 | 60 | 0.3 | 0.00 |
| 1571 | venezia | trader | 26358 | 38944 | 0 | 0 | 21650 | 4 | 0.0 | 1.00 |
| 1571 | venezia | mixed | -4678 | 1068 | 8843 | 0 | 381 | 100 | 0.0 | 0.00 |
| 1571 | spain | raider | -7150 | 0 | 30434 | 0 | 0 | 310 | 5.3 | 1.25 |
| 1571 | spain | trader | 26205 | 44246 | 0 | 0 | 21487 | 16 | 0.0 | 1.00 |
| 1571 | spain | mixed | -355 | 1261 | 33535 | 424 | 490 | 349 | 6.5 | 2.00 |
| 1571 | hospitallers | raider | -4212 | 0 | 41118 | 0 | 0 | 421 | 16.3 | 0.50 |
| 1571 | hospitallers | trader | 26591 | 41461 | 0 | 0 | 22867 | 11 | 0.0 | 0.75 |
| 1571 | hospitallers | mixed | -6610 | 1587 | 34258 | 124 | 622 | 353 | 9.5 | 1.25 |
| 1593 | tuscany | raider | -10624 | 0 | 60601 | 0 | 0 | 566 | 14.5 | 2.00 |
| 1593 | tuscany | trader | 24418 | 41545 | 0 | 0 | 18362 | 4 | 0.0 | 0.75 |
| 1593 | tuscany | mixed | 3583 | 3178 | 58821 | 26696 | 1535 | 540 | 16.3 | 2.00 |
| 1593 | hospitallers | raider | -9124 | 0 | 46732 | 0 | 0 | 503 | 20.3 | 1.50 |
| 1593 | hospitallers | trader | 29195 | 45392 | 0 | 0 | 18897 | 3 | 0.0 | 1.00 |
| 1593 | hospitallers | mixed | 472 | 528 | 27960 | 184 | 218 | 276 | 9.5 | 1.50 |
| 1593 | spain | raider | -4419 | 0 | 17759 | 0 | 0 | 249 | 3.5 | 0.75 |
| 1593 | spain | trader | 44163 | 53210 | 0 | 0 | 20279 | 3 | 0.0 | 0.25 |
| 1593 | spain | mixed | -628 | 1737 | 13884 | 0 | 663 | 148 | 3.3 | 0.50 |
| 1615 | uskoks | raider | 270 | 0 | 5736 | 0 | 0 | 77 | 0.0 | 0.00 |
| 1615 | uskoks | trader | 20521 | 34429 | 0 | 0 | 15263 | 3 | 0.0 | 0.75 |
| 1615 | uskoks | mixed | 2386 | 1458 | 8323 | 25 | 520 | 85 | 0.3 | 0.00 |
| 1615 | venezia | raider | -4704 | 0 | 3095 | 0 | 0 | 57 | 0.0 | 0.00 |
| 1615 | venezia | trader | 30479 | 34726 | 0 | 0 | 14946 | 1 | 0.0 | 0.00 |
| 1615 | venezia | mixed | -6539 | 530 | 14828 | 0 | 197 | 133 | 0.0 | 0.00 |
| 1615 | tuscany | raider | 2835 | 0 | 45463 | 0 | 0 | 419 | 13.5 | 1.50 |
| 1615 | tuscany | trader | 6309 | 18540 | 0 | 0 | 8723 | 1 | 0.0 | 1.50 |
| 1615 | tuscany | mixed | 3426 | 1951 | 75695 | 16603 | 1232 | 744 | 35.0 | 1.75 |
| 1645 | venezia | raider | 9697 | 0 | 47747 | 0 | 0 | 454 | 10.0 | 0.75 |
| 1645 | venezia | trader | 26454 | 39230 | 0 | 0 | 16440 | 3 | 0.0 | 1.25 |
| 1645 | venezia | mixed | -12491 | 910 | 16561 | 64 | 339 | 142 | 2.3 | 0.50 |
| 1645 | hospitallers | raider | 1450 | 0 | 67620 | 0 | 0 | 735 | 36.0 | 2.25 |
| 1645 | hospitallers | trader | 33189 | 42993 | 0 | 0 | 17640 | 3 | 0.0 | 0.50 |
| 1645 | hospitallers | mixed | 1325 | 1830 | 51000 | 1347 | 712 | 531 | 20.5 | 1.50 |
| 1645 | tuscany | raider | 1921 | 0 | 50493 | 0 | 0 | 479 | 12.5 | 1.75 |
| 1645 | tuscany | trader | 30753 | 46396 | 0 | 0 | 19325 | 6 | 0.0 | 0.75 |
| 1645 | tuscany | mixed | -2873 | 1848 | 52482 | 12006 | 761 | 476 | 19.3 | 1.00 |

| strategy | careers | net worth | trade profit | prize income | renown | prizes | lost flagship |
|---|---|---|---|---|---|---|---|
| raider | 96 | -4727 | 0 | 38795 | 400 | 9.7 | 0.94 |
| trader | 96 | 26036 | 37520 | 0 | 5 | 0.0 | 0.78 |
| mixed | 96 | -6631 | 1077 | 28038 | 283 | 8.6 | 0.72 |

| patron | raider: worth / prize income | trader: worth / trade profit | mixed: worth / trade + prize income |
|---|---|---|---|
| spain | -5158 / 24495 | 31451 / 41813 | -6865 / 18699 |
| venezia | -3231 / 18082 | 28188 / 38202 | -8802 / 13535 |
| hospitallers | -8697 / 47334 | 26851 / 39004 | -9152 / 41588 |
| algiers | 2465 / 92378 | 12105 / 21649 | -5853 / 4127 |
| tuscany | -3472 / 47486 | 22678 / 36512 | -2339 / 55819 |
| uskoks | 270 / 5736 | 20521 / 34429 | 2386 / 9781 |

## Duels (16 each, AI against AI; roundships sail as merchants and run; wins of the first, of the second, neither)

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

## Scenarios (12 seeds, AI against AI)

| scenario | goal | wins | losses | neither |
|---|---|---|---|---|
| elba-1504 | capture | 12 | 0 | 0 |
| preveza-1538 | protect | 10 | 2 | 0 |
| djerba-1560 | escape | 12 | 0 | 0 |
| soccorso-1565 | slip | 12 | 0 | 0 |
| lepanto-1571 | win | 5 | 1 | 6 |
| uskoks-1615 | protect | 12 | 0 | 0 |
| focchies-1649 | win | 7 | 2 | 3 |
