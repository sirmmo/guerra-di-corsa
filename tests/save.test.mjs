// Saves and fingerprints: a career is its options and its commands; replayed, the same career.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';
import * as C from '../src/campaign.js';
import { playCareer } from '../src/bot.js';

const G = await load();

test('a career replayed from its log has the same fingerprint, step by step', () => {
  const opts = { seed: 'save-1', year: 1565, patron: 'hospitallers' };
  const { st, log } = playCareer(G, opts, 2);
  assert.ok(log.length > 20);
  const again = C.replay(G, opts, log);
  assert.equal(C.fingerprint(again), C.fingerprint(st));
  // halfway: the same state at the same point
  const half = C.replay(G, opts, log.slice(0, Math.floor(log.length / 2)));
  const half2 = C.replay(G, JSON.parse(JSON.stringify(opts)), JSON.parse(JSON.stringify(log.slice(0, Math.floor(log.length / 2)))));
  assert.equal(C.fingerprint(half), C.fingerprint(half2));
});

test('a saved state goes through JSON unchanged and plays on the same', () => {
  const opts = { seed: 'save-2', year: 1593, patron: 'tuscany' };
  const { st } = playCareer(G, opts, 1);
  const copy = JSON.parse(JSON.stringify(st));
  assert.equal(C.fingerprint(copy), C.fingerprint(st));
  if (!st.over && !st.decision && !st.encounter) {
    const cmd = st.me.at !== null ? { t: 'wait', days: 5 } : { t: 'advance', n: 5 };
    C.apply(G, st, cmd);
    C.apply(G, copy, cmd);
    assert.equal(C.fingerprint(copy), C.fingerprint(st));
  }
});

test('different seeds, different careers; a history of chance, another history', () => {
  const a = playCareer(G, { seed: 'a', year: 1571, patron: 'venezia' }, 1).st;
  const b = playCareer(G, { seed: 'b', year: 1571, patron: 'venezia' }, 1).st;
  assert.notEqual(C.fingerprint(a), C.fingerprint(b));
});

test('a refused command changes nothing that a replay would see', () => {
  const st = C.newGame(G, { seed: 1, year: 1565, patron: 'hospitallers' });
  const fp = C.fingerprint(st);
  assert.throws(() => C.apply(G, st, { t: 'buy', type: 'galeazza' }));
  assert.throws(() => C.apply(G, st, { t: 'sail', to: 'algeri' }));
  assert.equal(C.fingerprint(st), fp);
});
