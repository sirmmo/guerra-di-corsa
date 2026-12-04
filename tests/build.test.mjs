// The builds: tools/assemble.sh copies every file the page, its modules and the service worker
// name; the build stays far under itch.io's limits; sw.js keeps its build stamp and its prefix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { ROOT } from './load.mjs';

const out = mkdtempSync(join(tmpdir(), 'corsa-'));
execFileSync('sh', [join(ROOT, 'tools/assemble.sh'), out]);

function files(dir) {
  const list = [];
  for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) list.push(...files(p)); else list.push(p); }
  return list;
}

test('the build has every file sw.js caches, and every module the pages import', () => {
  const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  assert.match(sw, /const BUILD = '__BUILD__'/);
  assert.match(sw, /key\.startsWith\(PREFIX\)/);
  const lists = [...sw.matchAll(/\[([^\]]+)\]\.map\(\(f\) => `([^$]*)\$\{f\}`\)/g)];
  for (const [, body, pre] of lists) for (const m of body.matchAll(/'([^']+)'/g)) assert.ok(existsSync(join(out, pre + m[1])), pre + m[1]);
  for (const f of files(out).filter((p) => p.endsWith('.js'))) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/from '(\.{1,2}\/[^']+)'/g)) assert.ok(existsSync(join(dirname(f), m[1])), `${f}: ${m[1]}`);
  }
  for (const m of readFileSync(join(out, 'index.html'), 'utf8').matchAll(/(?:src|href)="([^":#]+)"/g)) assert.ok(existsSync(join(out, m[1])), m[1]);
});

test('the build is small: far under itch.io\'s 1,000 files, and no service worker in it', () => {
  const all = files(out);
  assert.ok(all.length < 900, `${all.length} files`);
  const mb = all.reduce((s, f) => s + statSync(f).size, 0) / 1e6;
  assert.ok(mb < 100, `${mb} MB`);
  assert.ok(!existsSync(join(out, 'sw.js')));
  assert.ok(!existsSync(join(out, 'tests')));
});
