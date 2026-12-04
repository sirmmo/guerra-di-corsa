// The game does not trade in people (docs/ETHICS.md): no good is a person, no command buys or
// sells one, prisoners are only released or exchanged, and doing so never brings money.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { load, ROOT } from './load.mjs';
import * as C from '../src/campaign.js';
import { playCareer } from '../src/bot.js';

const G = await load();
const PEOPLE = /slave|schiav|captive|prigion|prisoner|person|people|rower|rematori|galeot|forzat|convict|ransom/i;

test('no good is a person', () => {
  for (const g of Object.values(G.world.goods)) {
    assert.ok(!PEOPLE.test(g.id) && !PEOPLE.test(g.name_en) && !PEOPLE.test(g.name_it) && !PEOPLE.test(g.group), g.id);
  }
  for (const t of G.traffic) for (const g of Object.keys(t.cargo || {})) assert.ok(!PEOPLE.test(g), `${t.id}: ${g}`);
});

test('no command sells, buys or ransoms people; prisoners are released or exchanged only', async () => {
  const src = await readFile(join(ROOT, 'src/campaign.js'), 'utf8');
  const body = src.slice(src.indexOf('export function apply('));
  const cmds = [...body.matchAll(/case '([a-z-]+)':/g)].map((m) => m[1]);
  assert.ok(cmds.includes('release') && cmds.includes('sell-prize'));
  for (const c of cmds) assert.ok(!/prisoner|captive|slave|people/.test(c), `command ${c}`);
  for (const e of G.events) for (const o of e.options) for (const f of o.effects) assert.ok(!(f.t === 'ducats' && o.effects.some((x) => x.t === 'release' || x.t === 'exchange') && f.x > 0), `${e.name}.${o.id}`);
  for (const e of G.timeline) for (const o of e.options) {
    const frees = o.effects.some((x) => x.t === 'release' || x.t === 'exchange');
    if (frees) assert.ok(!o.effects.some((x) => x.t === 'ducats' && x.x > 0), `${e.id}.${o.id}`);
  }
});

test('a prize is worth the same with or without prisoners aboard', () => {
  const st = C.newGame(G, { seed: 1, year: 1600, patron: 'tuscany' });
  st.me.at = G.world.portIdx.livorno;
  const prize = { id: 1, type: 'polacca', power: 'ottoman', law: 'lawful', hull: 70, cargo: { cotton: 40 }, value: 0 };
  const a = C.prizeSale(G, st, prize);
  st.me.prisoners = { ottoman: 40 };
  const b = C.prizeSale(G, st, prize);
  assert.deepEqual(a, b);
});

test('releasing or exchanging prisoners never brings ducats, over many careers', () => {
  let releases = 0;
  for (let s = 0; s < 6; s++) {
    const opts = { seed: `eth-${s}`, year: [1565, 1593, 1530][s % 3], patron: ['hospitallers', 'tuscany', 'algiers'][s % 3] };
    const st = C.newGame(G, opts);
    const { log } = playCareer(G, opts, 2);
    for (const cmd of log) {
      const before = st.me.ducats;
      const pris = C.prisonersCount(st);
      C.apply(G, st, cmd);
      if (cmd.t === 'release' && pris > 0) { releases++; assert.ok(st.me.ducats <= before, 'a release paid'); assert.equal(C.prisonersCount(st), 0); }
    }
  }
  assert.ok(releases > 0, 'the bots took and released prisoners');
});

test('the rowers are crew with wages: hired, paid, never bought', () => {
  assert.ok(G.params.wage_rower > 0);
  const st = C.newGame(G, { seed: 2, year: 1565, patron: 'hospitallers' });
  st.me.fleet[0].rowers = 0;
  const before = st.me.ducats;
  C.apply(G, st, { t: 'hire', rowers: 10 });
  assert.equal(st.me.fleet[0].rowers, 10);
  assert.equal(before - st.me.ducats, 10 * G.params.hire_cost);
});
