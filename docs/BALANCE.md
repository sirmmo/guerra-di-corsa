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

* **A career pays, slowly.** A fusta and 1,500 ducats become, in six years, some 13 prizes and
  4,000 ducats on average, and four careers in five reach the rank of galley captain. The free
  rowers' wages (2 ducats a month each) are the big cost: a galley's 200 rowers eat a prize a
  season.
* **The patron matters, as in history.** The orders (St John, Santo Stefano) and Spain always have
  lawful prey: the "war of faith" at sea knew no peace. Venice's captains have little before 1570
  and between its wars (Venice was at peace with the Sultan most of the time; its patrols hunted
  Uskoks and corsairs, who fight back); the Uskoks' boats are too small for the bot to take the
  roundships they could lawfully raid. Both are lean careers for the bot; a player escorts
  convoys, searches ships and joins the history's wars instead.
* **Losing the flagship** happens about once a career (captivity: months pass, you are redeemed,
  you start again from a fusta with half your savings). Galliots' rowers were chiefly captives who
  did not fight (Haedo, via Lane-Poole), so `fight_rowers` is 0.1 for them and 0.4 for the fusta,
  whose free crews did.
* **Oars against sails.** The duels below show the age's tactical truth that the rules were tuned
  for: in a calm a galley takes any roundship; in a breeze a roundship that runs with the wind gets
  away three times in four, and in a gale always (the galley's oars lose a sixth of their power
  for every point of sea state). A galleass beats a galley; a lanterna, with its 140 soldiers,
  beats a galley; a galley beats a galliot.
* **Guns weigh less than men** in the AI's sense of strength (`strength()` in `src/battle.js`):
  galleys fired once or twice before boarding; boarding decided the fight.

## Careers (12 seeds, 6 years each, the bot)

| start | patron | ducats | prizes | prize value | renown | rank ≥ galea | battles won | lost flagship | piracy | released | days at sea |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1510 | spain | 2545 | 1.9 | 17501 | 446 | 92% | 5% | 0.92 | 0.00 | 84 | 531 |
| 1510 | venezia | -24 | 0.0 | 0 | 215 | 75% | 0% | 0.00 | 0.00 | 0 | 488 |
| 1510 | hospitallers | 7939 | 10.2 | 94312 | 834 | 100% | 10% | 1.83 | 0.00 | 491 | 592 |
| 1530 | algiers | 1514 | 3.6 | 39195 | 291 | 42% | 3% | 0.83 | 0.00 | 187 | 525 |
| 1530 | spain | 2476 | 4.1 | 15170 | 283 | 75% | 7% | 0.75 | 0.00 | 280 | 400 |
| 1530 | hospitallers | -12 | 4.7 | 23589 | 245 | 75% | 7% | 0.33 | 0.00 | 294 | 393 |
| 1551 | spain | 3554 | 26.2 | 49679 | 805 | 83% | 20% | 1.67 | 0.00 | 1640 | 877 |
| 1551 | hospitallers | 6973 | 31.8 | 97189 | 964 | 92% | 23% | 2.17 | 0.00 | 2534 | 727 |
| 1551 | algiers | 841 | 3.1 | 66358 | 309 | 33% | 5% | 0.67 | 0.00 | 136 | 376 |
| 1565 | hospitallers | 5177 | 18.6 | 63442 | 685 | 100% | 21% | 1.33 | 0.00 | 1472 | 659 |
| 1565 | spain | 2055 | 17.1 | 42290 | 592 | 92% | 23% | 1.17 | 0.00 | 1446 | 595 |
| 1565 | tuscany | 3690 | 20.0 | 46588 | 809 | 92% | 23% | 1.75 | 0.00 | 1682 | 735 |
| 1571 | venezia | 234 | 2.9 | 13629 | 407 | 75% | 6% | 0.33 | 0.00 | 187 | 657 |
| 1571 | spain | 4098 | 24.5 | 43173 | 877 | 92% | 28% | 2.08 | 0.00 | 2114 | 863 |
| 1571 | hospitallers | 3048 | 17.3 | 41260 | 625 | 92% | 16% | 2.25 | 0.00 | 1380 | 756 |
| 1593 | tuscany | 14738 | 26.6 | 55657 | 908 | 100% | 30% | 2.00 | 0.00 | 2208 | 901 |
| 1593 | hospitallers | 4319 | 26.4 | 59319 | 786 | 100% | 28% | 1.75 | 0.00 | 2191 | 786 |
| 1593 | spain | 1195 | 4.2 | 4594 | 264 | 33% | 5% | 0.75 | 0.00 | 288 | 486 |
| 1615 | uskoks | 12879 | 0.2 | 3165 | 251 | 75% | 0% | 0.00 | 0.00 | 4 | 1206 |
| 1615 | venezia | 4167 | 0.0 | 0 | 336 | 83% | 1% | 0.00 | 0.00 | 0 | 724 |
| 1615 | tuscany | 5099 | 25.6 | 45663 | 775 | 83% | 21% | 1.92 | 0.00 | 2048 | 674 |
| 1645 | venezia | 3016 | 2.4 | 20144 | 268 | 75% | 4% | 0.58 | 0.00 | 109 | 535 |
| 1645 | hospitallers | 5624 | 24.8 | 65945 | 723 | 100% | 31% | 1.33 | 0.00 | 2055 | 708 |
| 1645 | tuscany | 2456 | 17.1 | 43150 | 586 | 83% | 22% | 1.92 | 0.00 | 1320 | 641 |

All careers: 288; mean prizes 13.0, mean ducats 4067, reached galley captain 81%, flagship lost 1.18 times a career. (304 s)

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
