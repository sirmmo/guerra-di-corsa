// The achievements: every one with an icon, an Italian text, and a stat that exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT } from './load.mjs';

test('every achievement has an icon, words in Italian and a known stat', async () => {
  const m = JSON.parse(await readFile(join(ROOT, 'achievements.json'), 'utf8'));
  const it = JSON.parse(await readFile(join(ROOT, 'achievements-it.json'), 'utf8'));
  const stats = new Set(m.stats.map((s) => s.id));
  for (const a of m.achievements) {
    await access(join(ROOT, a.icon));
    assert.ok(it[a.id]?.title && it[a.id]?.description, a.id);
    if (a.stat) assert.ok(stats.has(a.stat), a.id);
  }
});
