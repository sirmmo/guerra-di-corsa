# Captives, ransom and galley slavery: what the game shows, and what it will not do

The *guerra di corsa* was a war for people as much as for goods. On every side of the
Mediterranean, the crews of captured ships and the inhabitants of raided coasts were enslaved,
held for ransom, sold, or chained to the oars of galleys.

* **In the Barbary regencies**, Diego de Haedo counted some 25,000 captives in Algiers around 1580;
  later observers gave 15,000 to 40,000. They rowed in the galliots, worked in the city and slept
  in the *bagnios*, waiting for ransom, converting, or dying. Robert Davis estimated about a
  million Europeans enslaved by the Barbary corsairs between 1530 and 1780; other historians find
  his method too uncertain.
* **In Christian Italy and Spain**, Muslim captives rowed the galleys of Venice, Spain, Genoa, the
  Pope, Tuscany and Malta. Livorno built its *Bagno* for them in 1598–1604; Salvatore Bono
  estimated some 20,000 Muslim slaves in Naples around 1600. The galleys of the orders, Santo
  Stefano and St John, took slaves in their raids (Bona, 1607: about 1,500 people).
* **Ransom** was an industry: families, towns, the Trinitarian and Mercedarian orders, the
  redemption magistracies of Genoa (1597) and Venice, Naples' Santa Casa (1548), Malta's Monte
  della Redenzione (1607) on one side; on the other, families and communities ransomed or
  exchanged Muslim captives. Miguel de Cervantes, taken in 1575, was ransomed at Algiers in 1580 by
  the Trinitarian friar Juan Gil.
* **At Lepanto** about 15,000 Christian galley slaves were freed from the captured Ottoman galleys,
  and thousands of Ottoman sailors and soldiers took their places on the Christian benches.

## What the game does

* **It tells this history**, in its timeline and its texts: the bagnios of Algiers, the Bagno of
  Livorno, Gozo carried off in 1551, Dragut at the oar, Cervantes, Lepanto's freed rowers, the
  sack of Bona, the redemption orders and magistracies. These events are history only, or offer
  a gift to the redemption, or an exchange of prisoners.
* **Prisoners** you take with a prize can only be **released** (set ashore or in their boats, which
  raises your name with their power) or **exchanged** for captives of your own side (in a story
  event or a redemption mission). Keeping them aboard costs food and water and the crew's morale.
  They are never sold, ransomed for money, or put to the oar.
* **The chained rowers of a captured galley go free.** Some sign on as free rowers; the rest go home.
* **Your rowers are crew**: *buonavoglia*, free rowers with wages and morale, hired in harbour like
  sailors and soldiers. Historically benches were also manned by convicts (*forzati*) and slaves;
  the game says so, and does not let you use them.
* **If you are taken**, you are a captive for months and come home redeemed: a story, never a
  trade.
* **No good is a person.** The goods are Le Mude's (spices, cotton, silk, grain, wine...), and the
  prizes' value is their ships and cargoes. A prize is worth the same with or without prisoners.

* **The market trades goods only.** Its goods are Le Mude's and the war goods (timber, iron,
  saltpetre, arms); a prize's cargo landed in the hold is goods; prisoners never enter the hold,
  and no market buys or sells a person. Contraband (war goods sold to the other side) is shown as
  the period's crime and risk; no achievement rewards it.

The test `tests/ethics.test.mjs` checks this: no good names people, no command sells, buys or
ransoms people, releasing prisoners never brings money, a prize's value does not depend on its
prisoners, rowers are hired and paid, and the market's goods, lots and commands are goods only.

## Why

Le Mude made the same choice for the Black Sea slave trade (see its `docs/MUDE.md`): turning human
beings into a cargo line with a price, or into a source of profit, would repeat as entertainment
the logic that made the trade possible. The corsairs' war cannot be told without its captives;
it can be told without making the player trade in them.

Sources: see [HISTORY.md](HISTORY.md) (the events *bagnios-algiers*, *bagno-livorno*,
*redemption-1597*, *redemptors-1604*, *cervantes-1575*, *tripoli-1551*, *bona-1607*,
*lepanto-1571*) and [SOURCES.md](SOURCES.md).
