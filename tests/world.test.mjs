// The world's data: Le Mude's files copied unchanged, the new ports and lanes, the powers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseToml } from '../vendor/shared/toml.js';
import { load, ROOT } from './load.mjs';

const G = await load();
const W = G.world;

test("Le Mude's world is copied unchanged, and its source commit recorded", async () => {
  const src = parseToml(await readFile(join(ROOT, 'world/mude/SOURCE.toml'), 'utf8')).value;
  assert.match(src.commit, /^[0-9a-f]{40}$/);
  assert.equal(src.repository, 'https://github.com/sirmmo/lilienstern');
  for (const [name, sum] of Object.entries(src.sha256)) {
    const h = createHash('sha256').update(await readFile(join(ROOT, 'world/mude', name))).digest('hex');
    assert.equal(h, sum, `${name} differs from Le Mude's`);
  }
});

test("every one of Le Mude's ports is in the game, with its id", async () => {
  const mude = JSON.parse(await readFile(join(ROOT, 'world/mude/ports.geojson'), 'utf8'));
  for (const f of mude.features) assert.ok(W.portIdx[f.id] !== undefined, f.id);
  assert.ok(W.ports.length >= mude.features.length + 40);
});

test('the new ports have Wikidata items, coordinates in the box, and the ports the brief names', () => {
  const ids = new Set();
  for (const p of W.ports) {
    assert.ok(!ids.has(p.id), `duplicate ${p.id}`);
    ids.add(p.id);
    assert.match(p.wikidata, /^Q\d+$/, p.id);
    assert.ok(p.lon > -11.5 && p.lon < 43.5 && p.lat > 28.5 && p.lat < 56, p.id);
    assert.ok(p.name_en && p.name_it && p.period, p.id);
  }
  for (const id of ['algeri', 'tunisi', 'tripoli', 'valletta', 'birgu', 'livorno', 'senj', 'ragusa', 'messina', 'napoli', 'palermo', 'genova',
    'marsiglia', 'toulon', 'cagliari', 'corfu', 'candia', 'scio', 'rodi', 'famagosta']) assert.ok(ids.has(id), id);
  assert.equal(W.ports[W.portIdx.valletta].from, 1566);
});

test('every lane joins two known ports, and every port can reach Venice by sea', () => {
  for (const l of W.legs) {
    assert.ok(W.ports[l.a] && W.ports[l.b]);
    assert.ok(l.km > 0 && l.coords.length >= 2);
    assert.ok(W.seas[l.sea], `${W.ports[l.a].id}-${W.ports[l.b].id}: sea ${l.sea}`);
  }
  const seen = new Set([W.portIdx.venezia]);
  const q = [W.portIdx.venezia];
  while (q.length) { const u = q.shift(); for (const v of W.graph[u]) if (!seen.has(v)) { seen.add(v); q.push(v); } }
  for (const p of W.ports) assert.ok(seen.has(p.idx), `${p.id} is cut off`);
});

test('every port has an owner in 1509, and every owner is a power', () => {
  for (const p of W.ports) {
    const o = W.owners1509[p.id];
    assert.ok(o, p.id);
    assert.ok(W.powers[o], `${p.id}: ${o}`);
  }
  // Le Mude's timeline moved its ports on: Constantinople Ottoman, Famagusta Venetian (1489)
  assert.equal(W.owners1509.costantinopoli, 'ottoman');
  assert.equal(W.owners1509.famagosta, 'venezia');
  assert.equal(W.owners1509.malaga, 'spain');
});

test('the goods are Le Mude\'s, with a value a ton', () => {
  assert.ok(Object.keys(W.goods).length >= 15);
  for (const g of Object.values(W.goods)) assert.ok(g.perTon > 0, g.id);
});

test('ships: every type has a hull, a crew and sources', () => {
  for (const s of Object.values(G.ships)) {
    assert.ok(s.length > 5 && s.beam > 1 && s.hull > 0, s.id);
    assert.ok(s.crew > 0 && s.masts.length >= 1, s.id);
    if (s.class === 'galley') assert.ok(s.benches > 0 && s.rowers > 0 && s.oar_sprint > s.oar_cruise, s.id);
    for (const src of s.sources) assert.ok(G.shipSources[src], `${s.id}: source ${src}`);
  }
});
