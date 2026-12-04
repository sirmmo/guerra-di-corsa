// Kenney's models: tools/kenney.sh copies only what the game uses, with the manifest js/kit.js
// loads; every file is there and in the service worker's list; nothing anachronistic or out of
// tone is shipped (no skull flags, no modern boats or characters' modern items); the credit is
// there; and the models stay small.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './load.mjs';

const DIR = join(ROOT, 'models/kenney');
const man = JSON.parse(readFileSync(join(DIR, 'manifest.json'), 'utf8'));

function files(dir) {
  const list = [];
  for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) list.push(...files(p)); else list.push(p); }
  return list;
}

/** The textures a GLB names (Kenney's palettes sit beside the models, in Textures/). */
function textures(glb) {
  const b = readFileSync(glb);
  const len = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + len).toString('utf8'));
  return (j.images || []).filter((i) => i.uri).map((i) => i.uri);
}

test('every model of the manifest is there, with its palette texture', () => {
  assert.ok(Object.keys(man.models).length > 20);
  for (const [name, file] of Object.entries(man.models)) {
    const p = join(DIR, file);
    assert.ok(existsSync(p), `${name}: ${file}`);
    assert.equal(readFileSync(p).subarray(0, 4).toString('latin1'), 'glTF', `${file} is a GLB`);
    for (const t of textures(p)) assert.ok(existsSync(join(DIR, file, '..', t)), `${file}: ${t}`);
  }
});

test('the service worker caches every model file, and only those', () => {
  const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  const m = sw.match(/const MODELS = \[([^\]]*)\]\.map\(\(f\) => `models\/kenney\/\$\{f\}`\)/);
  assert.ok(m, 'sw.js has its MODELS list');
  const listed = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).sort();
  const there = files(DIR).map((p) => p.slice(DIR.length + 1)).filter((f) => f !== 'README.md').sort();
  assert.deepEqual(listed, there);
});

test('nothing out of period or out of tone is shipped', () => {
  const banned = /flag-pirate|ship-pirate|ship-ghost|ship-wreck|skull|wheelchair|aid[-_]|robot|alien|zombie|shooter|boat-speed|boat-tug|boat-tow|cargo|liner|container|luggage|boat-fan|boat-house/;
  for (const f of files(DIR)) assert.ok(!banned.test(f), f);
  for (const name of Object.keys(man.models)) assert.ok(!banned.test(name), name);
});

test('the models are credited (Kenney, CC0) and stay small', () => {
  assert.match(man.credit, /Kenney/);
  assert.match(man.credit, /CC0/);
  const readme = readFileSync(join(DIR, 'README.md'), 'utf8');
  assert.match(readme, /Kenney/);
  assert.match(readme, /CC0/);
  assert.match(readFileSync(join(ROOT, 'README.md'), 'utf8'), /Kenney/);
  const mb = files(DIR).reduce((s, f) => s + statSync(f).size, 0) / 1e6;
  assert.ok(mb < 4, `${mb.toFixed(2)} MB of models`);
});

test('the drawing code never reaches into the rules: src/ imports nothing from js/', () => {
  for (const f of readdirSync(join(ROOT, 'src'))) {
    const s = readFileSync(join(ROOT, 'src', f), 'utf8');
    assert.ok(!/from '\.\.\/js\//.test(s), f);
  }
});

test('the service worker caches every module of js/ and the vendored loader', () => {
  const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  const js = sw.match(/const JS = \[([^\]]*)\]/)[1];
  for (const f of readdirSync(join(ROOT, 'js')).filter((x) => x.endsWith('.js'))) assert.ok(js.includes(`'${f}'`), f);
  assert.match(sw, /'three\/GLTFLoader\.js'/);
});
