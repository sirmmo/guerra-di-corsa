// Service worker: makes Guerra di Corsa installable and playable offline.
//
// The page, its code, the vendored modules, the game folder, the world, the fonts and the icons
// are kept when the worker installs, and fetched from the network first afterwards, so a new
// deploy shows up on the next load (and the copy is used when offline); images and fonts are
// served from the cache. Only caches whose names start with this game's prefix are ever deleted.
// Other sites and non-GET requests are never touched. The Pages workflow stamps __BUILD__ with the
// commit; the Wavedash and itch.io builds have no service worker at all.

const BUILD = '__BUILD__';            // replaced with the commit id when deploying
const PREFIX = 'guerra-di-corsa-';
const CACHE = `${PREFIX}${BUILD}`;
const SRC = ['load.js', 'world.js', 'effects.js', 'script.js', 'campaign.js', 'battle.js', 'dmath.js'].map((f) => `src/${f}`);
const JS = ['main.js', 'view.js', 'sea.js', 'ships3d.js', 'flags.js', 'battle3d.js', 'port3d.js', 'chart.js', 'sound.js', 'achievements.js', 'install.js', 'wavedash.js'].map((f) => `js/${f}`);
const VENDOR = ['three/three.module.min.js', 'three/BufferGeometryUtils.js', 'shared/glassbox.js', 'shared/toml.js', 'shared/params.js', 'shared/rng.js', 'shared/fingerprint.js',
  'openachievements/openachievements.js', 'openachievements/openachievements.wasm'].map((f) => `vendor/${f}`);
const GAME = ['game.toml', 'params.toml', 'ships.toml', 'rules.gbx', 'events.cor', 'i18n/it.toml', 'i18n/en.toml'].map((f) => `game/${f}`);
const WORLD = ['mude/ports.geojson', 'mude/lanes.geojson', 'mude/coast.geojson', 'mude/rivers.geojson', 'mude/powers.toml', 'mude/routes.toml', 'mude/goods.toml', 'mude/timeline.toml',
  'corsa/ports.geojson', 'corsa/lanes.geojson', 'corsa/powers.toml', 'corsa/timeline.toml'].map((f) => `world/${f}`);
const CORE = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'achievements.json', 'achievements-it.json',
  'fonts/im-fell-english.woff2', 'fonts/im-fell-english-italic.woff2', 'fonts/im-fell-english-sc.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
  ...SRC, ...JS, ...VENDOR, ...GAME, ...WORLD,
];
const STATIC = /\.(png|woff2?|wasm)$/;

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
