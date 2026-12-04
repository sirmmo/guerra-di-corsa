# Balance

The numbers below come from `node tools/simulate.mjs --seeds 12 --years 6` (Docker:
`docker run --rm -v $PWD:/w -w /w node:22-slim node tools/simulate.mjs --seeds 12 --years 6`). A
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
