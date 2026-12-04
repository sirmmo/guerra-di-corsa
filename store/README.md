# Store art and text

What Guerra di Corsa's store pages use, on Wavedash and itch.io. None of it is in the game's
builds (`tools/assemble.sh` copies only the game's own folders).

| File | Size | What it shows |
|---|---|---|
| `cover.png` | 1920 × 1080 | The title on a parchment plaque over a Venetian squadron at sunset, the lanterna with its lateen sails set. |
| `itch-cover.png` | 630 × 500 | The same, closer. |
| `itch-banner.png`, `itch-banner-960.png` | 1920 × 600, 960 × 300 | The banner. |
| `screenshot-1-deck.png` | 1920 × 1080 | From the poop of the lanterna at Lepanto: the hired rowers in their caps, the corsia, the soldiers in morions on the rambata, the line of galleys. |
| `screenshot-2-night.png` | 1920 × 1080 | The great relief of Malta, 1565: night under the striped awning, the lantern lit, a galley of the Order alongside. |
| `screenshot-3-tactical.png` | 1920 × 1080 | The tactical view over the fleet. |
| `screenshot-4-harbour.png` | 1920 × 1080 | Livorno, the free port: the quay with its jetties and stalls, the arsenal's sheds, the walls, the town on its terraces, the harbour panel. |
| `screenshot-5-chart.png` | 1920 × 1080 | Le Mude's portolan chart with the corsairs' ports. |
| `screenshot-6-telescope.png` | 1920 × 1080 | Focchies, 1649: the telescope on the Ottoman galleys. |
| `preview.webm` | 1280 × 720, about 35 s, no sound | The title; Lepanto from the deck, looking about, the telescope, the tactical view; the night relief; a harbour; the chart. Recorded headless with software WebGL, so the frame rate is low: re-record on a machine with a GPU for the store if wanted. |
| `listing.md` | | The store text in Italian and English, credits, classification. |

Made with `node tools/store/shots.mjs store --video` from the game served locally, in the
Playwright Docker image (`mcr.microsoft.com/playwright:v1.49.1-noble`). The pictures were
remade with Kenney's models (crews, guns, roundship hulls, harbours); the video was not (it
needs a GPU to be smooth), so it still shows the earlier figures.

**Wavedash** (Developer Portal): cover `cover.png`, video `preview.webm`, the screenshots in order,
the text from `listing.md`. **itch.io**: cover `itch-cover.png`, banner `itch-banner.png`, the
screenshots, the long description; the HTML5 build from `tools/itch.sh` (`sirmmo/guerra-di-corsa:html5`).
