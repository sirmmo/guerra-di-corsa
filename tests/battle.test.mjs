// The battle: fixed steps, its own seeded generator, and orders with ticks: replayed, the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';
import { newBattle, step, runBattle, TPS } from '../src/battle.js';
import { fingerprint } from '../vendor/shared/fingerprint.js';
import * as D from '../src/dmath.js';

const G = await load();
const spec = (seed = 1) => {
  const sc = G.scenarios.find((s) => s.id === 'lepanto-1571');
  return { seed, wind: { from: sc.wind[0], force: sc.wind[1] }, sea: sc.sea, hour: sc.hour, goal: sc.goal, sides: [{ power: sc.power, ships: sc.mine }, { power: sc.enemy, ships: sc.theirs }] };
};

test('the arithmetic is deterministic and close to the true functions', () => {
  for (let a = -10; a <= 10; a += 0.37) {
    assert.ok(Math.abs(D.sin(a) - Math.sin(a)) < 1e-7);
    assert.ok(Math.abs(D.cos(a) - Math.cos(a)) < 1e-7);
    for (let b = -3; b <= 3; b += 0.71) assert.ok(Math.abs(D.atan2(a, b) - Math.atan2(a, b)) < 1e-7);
  }
});

test('a battle replayed from its orders gives the same battle, bit for bit', () => {
  // a played battle: orders given as the steps run, each logged with its tick
  const B = newBattle(G, spec(5));
  const log = [];
  const script = { 0: [{ k: 'helm', cadence: 3 }], 50: [{ k: 'signal', sig: 'chase', via: 'flag' }], 120: [{ k: 'helm', rudder: 0.5 }],
    160: [{ k: 'helm', rudder: 0 }, { k: 'fire' }], 300: [{ k: 'helm', cadence: 4 }], 420: [{ k: 'board' }, { k: 'posture', p: 'assault' }], 900: [{ k: 'posture', p: 'reserve' }] };
  while (!B.over && B.tick < 30 * 60 * TPS) {
    const now = (script[B.tick] || []).map((o) => ({ ...o, t: B.tick }));
    log.push(...now);
    step(G, B, now);
  }
  assert.ok(B.over);
  const again = runBattle(G, spec(5), log);
  assert.equal(fingerprint(again.result), fingerprint(B.result));
  assert.equal(again.tick, B.tick);
  // through JSON, as a save would carry it
  const viaJson = runBattle(G, JSON.parse(JSON.stringify(spec(5))), JSON.parse(JSON.stringify(log)));
  assert.equal(viaJson.fp, again.fp);
  // other orders, another battle
  const other = runBattle(G, spec(5), log.filter((o) => o.k !== 'helm'));
  assert.notEqual(other.fp, again.fp);
});

test('the same battle auto-resolved twice is the same; another seed is another battle', () => {
  const a = runBattle(G, { ...spec(7), auto: true });
  const b = runBattle(G, { ...spec(7), auto: true });
  const c = runBattle(G, { ...spec(8), auto: true });
  assert.equal(a.fp, b.fp);
  assert.notEqual(a.fp, c.fp);
});

test('signals reach the other ships with a delay, longer by lantern, shorter by gun', () => {
  const delays = {};
  for (const via of ['flag', 'gun']) {
    const B = newBattle(G, spec(2));
    step(G, B, [{ t: 0, k: 'signal', sig: via === 'gun' ? 'chase' : 'attack', via }]);
    delays[via] = Math.max(...B.pending.map((p) => p.at - B.tick));
    assert.ok(delays[via] > 0);
  }
  assert.ok(delays.gun < delays.flag);
  const night = newBattle(G, { ...spec(2), hour: 23 });
  step(G, night, [{ t: 0, k: 'lanterns', on: false }, { t: 0, k: 'signal', sig: 'line', via: 'lantern' }]);
  assert.equal(night.pending.length, 0, 'no lantern signal with the lanterns doused');
});

test('oars against sails: in a calm a galley takes a roundship, in a fresh wind the roundship gets away', () => {
  const duel = (force, k) => runBattle(G, { seed: `d${force}|${k}`, wind: { from: 180, force }, sea: force > 3 ? 2 : 0, hour: 11, goal: 'capture', auto: true,
    sides: [{ power: 'venezia', ships: [{ type: 'galea', x: 0, y: 0, h: 0 }] }, { power: 'ottoman', ships: [{ type: 'nave', x: 0, y: 1200, h: 180, kind: 'merchant' }] }] }).result.ships[1].status;
  let calm = 0; let wind = 0;
  for (let k = 0; k < 6; k++) { if (duel(0, k) === 'captured') calm++; if (duel(5, k) === 'captured') wind++; }
  assert.ok(calm > wind, `calm ${calm}, wind ${wind}`);
});
