// Service worker: makes Guerra di Corsa installable and playable offline.
//
// The page, its code, the vendored modules, the game folder, the world, Kenney's models, the fonts
// and the icons are kept when the worker installs, and fetched from the network first afterwards,
// so a new deploy shows up on the next load (and the copy is used when offline); images, models
// and fonts are served from the cache. Only caches whose names start with this game's prefix are
// ever deleted.
// Other sites and non-GET requests are never touched. The Pages workflow stamps __BUILD__ with the
// commit; the Wavedash and itch.io builds have no service worker at all.

const BUILD = '__BUILD__';            // replaced with the commit id when deploying
const PREFIX = 'guerra-di-corsa-';
const CACHE = `${PREFIX}${BUILD}`;
const SRC = ['load.js', 'world.js', 'effects.js', 'script.js', 'campaign.js', 'market.js', 'battle.js', 'dmath.js'].map((f) => `src/${f}`);
const JS = ['main.js', 'view.js', 'sea.js', 'ships3d.js', 'people.js', 'kit.js', 'flags.js', 'battle3d.js', 'port3d.js', 'chart.js', 'goods.js', 'sound.js', 'achievements.js', 'install.js', 'wavedash.js'].map((f) => `js/${f}`);
const VENDOR = ['three/three.module.min.js', 'three/BufferGeometryUtils.js', 'three/GLTFLoader.js', 'shared/glassbox.js', 'shared/toml.js', 'shared/params.js', 'shared/rng.js', 'shared/fingerprint.js',
  'openachievements/openachievements.js', 'openachievements/openachievements.wasm'].map((f) => `vendor/${f}`);
const GAME = ['game.toml', 'params.toml', 'ships.toml', 'rules.gbx', 'events.cor', 'i18n/it.toml', 'i18n/en.toml'].map((f) => `game/${f}`);
const WORLD = ['mude/ports.geojson', 'mude/lanes.geojson', 'mude/coast.geojson', 'mude/rivers.geojson', 'mude/powers.toml', 'mude/routes.toml', 'mude/goods.toml', 'mude/timeline.toml',
  'corsa/ports.geojson', 'corsa/lanes.geojson', 'corsa/powers.toml', 'corsa/timeline.toml', 'corsa/goods.toml', 'corsa/markets.toml'].map((f) => `world/${f}`);
// Kenney's models (CC0): the list is written by tools/kenney.sh
const MODELS = ['castle/gate.glb', 'castle/rocks-large.glb', 'castle/Textures/colormap.png', 'castle/tower-base.glb', 'castle/tower-hexagon-base.glb', 'castle/tower-hexagon-mid.glb', 'castle/tower-hexagon-top.glb', 'castle/tower-square-base.glb', 'castle/tower-square-mid.glb', 'castle/tower-square-mid-windows.glb', 'castle/tower-square-top.glb', 'castle/tower-top.glb', 'castle/wall.glb', 'castle/wall-half.glb', 'characters/character-male-b.glb', 'characters/character-male-f.glb', 'characters/Textures/colormap.png', 'characters/weapon-spear.glb', 'characters/weapon-sword.glb', 'manifest.json', 'nature/cliff_half_rock.glb', 'nature/rock_largeA.glb', 'nature/rock_largeB.glb', 'nature/rock_tallA.glb', 'nature/stone_largeA.glb', 'nature/tree_cone.glb', 'nature/tree_palmBend.glb', 'nature/tree_palmTall.glb', 'nature/tree_pineRoundA.glb', 'pirate/barrel.glb', 'pirate/boat-row-large.glb', 'pirate/boat-row-small.glb', 'pirate/cannon.glb', 'pirate/chest.glb', 'pirate/crate.glb', 'pirate/ship-large.glb', 'pirate/ship-medium.glb', 'pirate/structure-platform-dock.glb', 'pirate/Textures/colormap.png', 'survival/box-large.glb', 'survival/Textures/colormap.png', 'town/chimney.glb', 'town/lantern.glb', 'town/pillar-stone.glb', 'town/roof-flat.glb', 'town/roof-gable.glb', 'town/roof-high-point.glb', 'town/roof-point.glb', 'town/stall-green.glb', 'town/stall-red.glb', 'town/Textures/colormap.png', 'town/wall-door.glb', 'town/wall.glb', 'town/wall-window-shutters.glb', 'town/wall-window-small.glb'].map((f) => `models/kenney/${f}`);
const CORE = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'achievements.json', 'achievements-it.json',
  'fonts/im-fell-english.woff2', 'fonts/im-fell-english-italic.woff2', 'fonts/im-fell-english-sc.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
  ...SRC, ...JS, ...VENDOR, ...GAME, ...WORLD, ...MODELS,
];
const STATIC = /\.(png|glb|woff2?|wasm)$/;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

const inScope = (url) => {
  const scope = new URL(self.registration.scope);
  return url.origin === scope.origin && url.pathname.startsWith(scope.pathname);
};

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || !inScope(url)) return;
  event.respondWith(STATIC.test(url.pathname) ? cacheFirst(req) : networkFirst(req));
});

async function cacheFirst(req) {
  const hit = await caches.match(req);
  return hit || refresh(req);
}

async function networkFirst(req) {
  try {
    return await refresh(req);
  } catch (err) {
    const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (hit) return hit;
    throw err;
  }
}

async function refresh(req) {
  const res = await fetch(req);
  if (res.ok && res.type === 'basic') {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return res;
}
