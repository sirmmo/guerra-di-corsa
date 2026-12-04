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

## The market, customs and contraband

* *The Papal Bull "In Cœna Domini" translated into English* (London, 1848), clause 7 (horses,
  arms, iron, iron wire, tin, steel, every other metal, war-engines, timber, hemp, ropes),
  archive.org/stream/PapalBullInCoenaDomini; J. Prior, "In Coena Domini", *Catholic Encyclopedia*
  (1910): read on Maundy Thursday from Urban V (1363) to 1770, final form under Urban VIII (1627);
  the 1411 text (J. P. Adams, CSUN, from Theiner); the Fourth Lateran Council (1215), Fordham
  Medieval Sourcebook.
* Murat Türk, *Osmanlı Devleti ile Avrupa devletleri arasındaki memnu meta ticareti (1550–1600)*
  (MA thesis, Pamukkale, 2017): the Ottoman forbidden goods and their smuggling; Suraiya Faroqhi,
  "Ottoman Cotton Textiles, 1500s to 1800" (LSE GEHN paper): cotton on the list of goods of
  military use whose export was forbidden.
* The Ottoman tariff (Muslims 2%, non-Muslim subjects 4%, foreigners 5% under Selim I): Bilgin and
  Çağlar, *Klasikten Moderne Osmanlı Ekonomisi*, via Wikipedia's "Economic history of the Ottoman
  Empire"; the English capitulation's 3% of 1600: *Calendar of State Papers, Venice*, vol. 9
  (British History Online); the French 5% from 1569 and the Dutch 3% of 1612: Mehmet Bulut, "The
  Ottomans and Western Europeans during the Mercantilist Times", *Journal of Al-Tamaddun* (2020).
* John R. Fisher, "Almojarifazgo", *Encyclopedia of Latin American History and Culture*: 2.5% on
  exports and 5% on imports from 1543, 5% both ways from 1566.
* Algiers' customs: the French consulate's correspondence, Archives nationales (finding aid
  FRAN_IR_003974): 5% on European imports, 2.5% on exports (late seventeenth century); Rozet's
  12% before 1700, unverified.
* Corey Tazzara, *The Free Port of Livorno and the Transformation of the Mediterranean World*
  (Oxford, 2017), and Jake Dyble's review: a year's free warehousing under the Livornine, customs
  abolished for a stallage in 1676; Mellinato and Panjek (eds.), *Complex Gateways* (2022), and
  Sofia Gullino, *Mediterranea* (2020): Genoa's free port for grain in 1590, for all goods in 1623;
  the northern grain ships of the famine of 1590–91.
* Molly Greene, *Catholic Pirates and Greek Merchants* (Princeton, 2010); Paul Caruana Curran,
  "The Maltese Corsair Courts" (1973): the Tribunale degli Armamenti of 1605.
* Jerry Brotton, "Sultana Isabel" (2017), and "Anglo-Moroccan alliance" (Wikipedia, citing Abun-Nasr
  and Bartels): English lead, tin, timber and munitions for Ottoman and Moroccan saltpetre and sugar.
* Miguel Ángel de Bunes Ibarra, "Juan de Rena and the financing of the Tunis campaign",
  *Mediterranea* 49 (2020): arquebuses at about 3¼ ducats each in 1535 (the war goods' prices are
  otherwise the game's estimates).
* Fernand Braudel, *The Mediterranean and the Mediterranean World in the Age of Philip II*; Frederic
  C. Lane, *Venice: A Maritime Republic* (1973); Maria Fusaro, *Political Economies of Empire in the
  Early Modern Mediterranean* (2015): the general histories behind what each port produces and wants.

Where a figure or a date rests on a weak source, the page that uses it says so.

## Code and type

* three.js r160 (MIT), vendored in `vendor/three/` from the user's OpenDelve.
* GlassBox, TOML, parameters, the generator and the fingerprint (`vendor/shared/`), copied from
  OpenRogue (GPL-3.0-or-later; same author) by `tools/vendor-shared.sh`.
* openachievements (MIT), vendored in `vendor/openachievements/`.
* Le Mude's portolan chart (`js/chart.js`), copied from Lilienstern's `web/mude/map.js`.
* IM Fell English (SIL Open Font License), as Le Mude uses it.
