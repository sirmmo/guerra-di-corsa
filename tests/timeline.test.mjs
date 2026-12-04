// The history: dated, sourced, told in both languages and as fiction, with what each event does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';
import { newGame } from '../src/campaign.js';
import * as C from '../src/campaign.js';

const G = await load();

test('every event is dated 1500-1650, sourced with a link, and told in Italian, English and as fiction', () => {
  const ids = new Set();
  for (const e of G.timeline) {
    assert.ok(!ids.has(e.id), `duplicate ${e.id}`);
    ids.add(e.id);
    assert.match(String(e.date), /^\d{4}(-\d{2}(-\d{2})?)?$/, e.id);
    assert.ok(e.year >= 1500 && e.year <= 1650, e.id);
    for (const f of ['title_en', 'title_it', 'text_en', 'text_it', 'fiction_title_en', 'fiction_title_it', 'fiction_en', 'fiction_it', 'date_note']) assert.ok(e[f], `${e.id}: ${f}`);
    assert.ok(e.sources.length >= 1 && e.sources.some((s) => /^https:\/\//.test(s.url || '')), `${e.id}: a source with a URL`);
    assert.ok(e.effects.length >= 1 || e.options.length >= 1, `${e.id}: does something (or says history)`);
    for (const p of e.places || []) assert.ok(G.world.portIdx[p] !== undefined, `${e.id}: place ${p}`);
    // the fiction names no names
    for (const name of ['Barbarossa', 'Cervantes', 'Lepanto', 'Venice', 'Venezia', 'Malta', 'Oruç']) assert.ok(!e.fiction_en.includes(name) && !e.fiction_it.includes(name), `${e.id}: fiction names ${name}`);
  }
});

test('the events the brief asks for are there', () => {
  const ids = new Set(G.timeline.map((e) => e.id));
  for (const id of ['elba-1504', 'algiers-1516', 'rhodes-1522', 'preveza-1538', 'djerba-1560', 'malta-1565', 'cyprus-1570', 'lepanto-1571',
    'tunis-1574', 'uskok-war-1615', 'canea-1645', 'livornine-1593', 'plague-1575', 'plague-1630', 'cervantes-1575', 'bagnios-algiers', 'redemption-1597']) assert.ok(ids.has(id), id);
});

test('chains: an event `after` another is dated after it', () => {
  const by = Object.fromEntries(G.timeline.map((e) => [e.id, e]));
  for (const e of G.timeline) {
    if (!e.after) continue;
    const p = by[e.after];
    assert.ok(p, `${e.id}: after ${e.after}`);
    assert.ok(p.year * 365 + p.day <= e.year * 365 + e.day, `${e.id} before ${e.after}`);
  }
});

test('the history moves the ports: Rhodes Ottoman in 1530, Malta the Knights\'; Tunis a regency in 1593', () => {
  const st = newGame(G, { seed: 1, year: 1530, patron: 'hospitallers' });
  assert.equal(st.owners.rodi, 'ottoman');
  assert.equal(st.owners.algeri, 'algiers');
  const st2 = newGame(G, { seed: 1, year: 1593, patron: 'tuscany' });
  assert.equal(st2.owners.birgu, 'hospitallers');
  assert.equal(st2.owners.valletta, 'hospitallers');
  assert.equal(st2.owners.tunisi, 'tunis');
  assert.equal(st2.owners.famagosta, 'ottoman');
  assert.ok(C.isFree(G, st2, G.world.portIdx.livorno));
  assert.ok(!C.isFree(G, newGame(G, { seed: 1, year: 1565, patron: 'tuscany' }), G.world.portIdx.livorno));
  const st3 = newGame(G, { seed: 1, year: 1645, patron: 'venezia' });
  assert.equal(st3.owners.senj, 'austria');
});

test('a history of chance shuffles the future within its quarter-century and keeps the chains', () => {
  const st = newGame(G, { seed: 9, year: 1510, patron: 'spain', chance: true });
  const at = Object.fromEntries(st.order.map((o) => [o.id, o.year * 365 + o.day]));
  for (const e of G.timeline) {
    if (!(e.id in at)) continue;
    const y = Math.floor(at[e.id] / 365);
    const q0 = 1500 + Math.floor((e.year - 1500) / 25) * 25;
    if (!e.after) assert.ok(y >= q0 && y < q0 + 25, `${e.id}: ${y}`);
    if (e.after && at[e.after] !== undefined) assert.ok(at[e.id] >= at[e.after] + 30, `${e.id} after ${e.after}`);
  }
  const plain = newGame(G, { seed: 9, year: 1510, patron: 'spain' });
  assert.notDeepEqual(st.order.map((o) => o.id), plain.order.map((o) => o.id));
});
