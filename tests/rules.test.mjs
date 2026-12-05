// The licence and lawful prey, reputations and harbours, prizes, shares and wages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';
import * as C from '../src/campaign.js';

const G = await load();
const game = (year, patron, seed = 3) => C.newGame(G, { seed, year, patron });

test('lawful prey: the patron\'s enemies, and only in the years of their wars', () => {
  assert.equal(C.lawfulness(G, game(1565, 'hospitallers'), 'ottoman'), 'lawful');
  assert.equal(C.lawfulness(G, game(1565, 'hospitallers'), 'algiers'), 'lawful');
  assert.equal(C.lawfulness(G, game(1571, 'venezia'), 'ottoman'), 'lawful');           // the war of Cyprus
  assert.equal(C.lawfulness(G, game(1593, 'venezia'), 'ottoman'), 'piracy');           // at peace
  assert.equal(C.lawfulness(G, game(1645, 'venezia'), 'ottoman'), 'lawful');           // the war of Candia
  assert.equal(C.lawfulness(G, game(1565, 'algiers'), 'spain'), 'lawful');
  assert.equal(C.lawfulness(G, game(1565, 'algiers'), 'venezia'), 'contested');
  assert.equal(C.lawfulness(G, game(1565, 'algiers'), 'france'), 'piracy');            // the French alliance
  assert.equal(C.lawfulness(G, game(1593, 'tuscany'), 'venezia'), 'contested');        // the visita
  assert.equal(C.lawfulness(G, game(1615, 'uskoks'), 'venezia'), 'lawful');
  for (const y of [1510, 1565, 1615]) for (const p of ['spain', 'hospitallers', 'venezia', 'algiers']) {
    const st = game(y, p);
    if (st.me.patron) assert.equal(C.lawfulness(G, st, 'ragusa'), ['algiers', 'hospitallers'].includes(p) ? 'contested' : 'piracy', `${y} ${p}`);
  }
  assert.equal(C.lawfulness(G, game(1565, null), 'ottoman'), 'piracy');                // no licence: everything is piracy
});

test('a licence is granted only by a power that gives them, in its own harbour, to a captain it trusts', () => {
  const st = game(1565, null);
  st.me.at = G.world.portIdx.messina;
  assert.throws(() => C.apply(G, st, { t: 'patente', power: 'spain' }), /trust/);
  st.me.rep.spain = 20;
  C.apply(G, st, { t: 'patente', power: 'spain' });
  assert.equal(st.me.patron, 'spain');
  assert.throws(() => C.apply(G, st, { t: 'patente', power: 'ragusa' }), /no licences/);
  const late = game(1645, null);
  late.me.at = G.world.portIdx.senj;
  late.me.rep.uskoks = 50;
  assert.throws(() => C.apply(G, late, { t: 'patente', power: 'uskoks' }));
});

test('harbours close to a captain their lords hate, and to their enemies', () => {
  const st = game(1565, 'hospitallers');
  assert.equal(C.portOpen(G, st, G.world.portIdx.algeri), false);
  assert.equal(C.portOpen(G, st, G.world.portIdx.messina), true);
  st.me.rep.spain = -40;
  assert.equal(C.portOpen(G, st, G.world.portIdx.messina), false);
  assert.throws(() => C.apply(G, st, { t: 'sail', to: 'messina' }), /closed/);
});

test('prizes: the patron\'s court takes its share, a free port its duty; owners may ransom', () => {
  const st = game(1600, 'tuscany');
  const prize = { id: 99, type: 'nave', power: 'ottoman', law: 'lawful', hull: 140, cargo: { cotton: 100 }, value: 0 };
  st.me.prizes.push(prize);
  st.me.at = G.world.portIdx.livorno;
  const s = C.prizeSale(G, st, prize);
  assert.ok(s.ok);
  assert.equal(s.cut, G.params.free_port_duty);                                       // Livorno, a free port since 1593
  st.me.at = G.world.portIdx.pisa;
  const s2 = C.prizeSale(G, st, prize);
  assert.equal(s2.cut, G.world.powers.tuscany.court);
  st.me.at = G.world.portIdx.costantinopoli;
  assert.equal(C.prizeSale(G, st, prize).ok, false);                                  // not to the victim
  const early = game(1565, 'tuscany');
  early.me.at = G.world.portIdx.livorno;
  assert.notEqual(C.prizeSale(G, early, prize).cut, G.params.free_port_duty);          // before the Livornine
  // the sale: half to the owner (you), the captain's parts of the rest
  st.me.at = G.world.portIdx.livorno;
  const before = st.me.ducats;
  C.apply(G, st, { t: 'sell-prize', id: 99 });
  const net = C.prizeSale(G, st, prize, G.world.portIdx.livorno).net;
  assert.ok(st.me.ducats - before >= Math.floor(net * G.params.owner_share));
  assert.ok(st.me.ducats - before < net);
  // a ransom: no court, a share of the value, a better name with the owners
  st.me.prizes.push({ ...prize, id: 100 });
  st.me.at = G.world.portIdx.ragusa;
  const rep = st.me.rep.ottoman;
  C.apply(G, st, { t: 'ransom-prize', id: 100 });
  assert.ok(st.me.rep.ottoman > rep);
});

test('reputation: a lawful prize pleases the patron; piracy angers the victim and the patron', () => {
  const st = game(1565, 'hospitallers', 21);
  st.me.at = null;
  st.me.voyage = { path: [G.world.portIdx.birgu, G.world.portIdx.siracusa], leg: 0, km: 10 };
  const make = (power, law, hostile = false) => ({
    id: 'x', kind: 'merchant', power, ships: ['tartana'], cargo: { wheat: 10 }, value: 300, law, rel: 'peace', hostile,
    seed: `t|${power}`, sea: 'sicily', wind: { from: 0, force: 0 }, seaState: 0, hour: 10, resolve: 0.1, strength: 10, ours: 100,
  });
  const rep0 = { ...st.me.rep };
  st.me.fleet[0].type = 'galea'; Object.assign(st.me.fleet[0], { hull: 100, sailors: 30, soldiers: 100, rowers: 200 });
  st.encounter = make('ottoman', 'lawful');
  C.apply(G, st, { t: 'attack' });
  C.apply(G, st, { t: 'battle', orders: [], auto: true });
  assert.ok(st.me.prizes.length >= 1, 'took the tartana');
  assert.ok(st.me.rep.hospitallers > rep0.hospitallers);
  assert.ok(st.me.rep.ottoman < rep0.ottoman);
  const r1 = { ...st.me.rep };
  st.encounter = make('ragusa', 'piracy');
  C.apply(G, st, { t: 'attack' });
  C.apply(G, st, { t: 'battle', orders: [], auto: true });
  assert.ok(st.me.rep.ragusa <= r1.ragusa - G.params.rep_piracy);
  assert.ok(st.me.rep.hospitallers < r1.hospitallers);
  assert.equal(st.me.stats.piracy, 1);
});

test('wages (rules 1, the old saves): the free rowers are paid every month; unpaid, morale falls', () => {
  const st = C.newGame(G, { seed: 3, year: 1600, patron: 'tuscany', rules: 1 });
  const rowers = st.me.fleet.reduce((n, s) => n + s.rowers, 0);
  const before = st.me.ducats;
  do C.apply(G, st, { t: 'wait', days: 1 }); while (C.today(st).day !== 1 && !st.decision);
  assert.equal(before - st.me.ducats, Math.round(rowers * G.params.wage_rower));
  st.me.ducats = 0;
  const m = st.me.morale;
  C.apply(G, st, { t: 'wait', days: 31 });
  assert.ok(st.me.wagesOwed > 0);
  assert.ok(st.me.morale < m + 5);
});

test('provisions and water: bought in harbour, eaten at sea', () => {
  const st = game(1565, 'hospitallers');
  C.apply(G, st, { t: 'provision', days: 30 });
  const food = st.me.food;
  assert.ok(food >= C.men(st) * 30);
  C.apply(G, st, { t: 'sail', to: 'siracusa' });
  C.apply(G, st, { t: 'advance' });
  if (st.me.at === null) {
    assert.ok(st.me.food < food);
    assert.ok(st.me.water < C.waterCap(G, st));
  }
});

test('the career: renown opens ranks, ranks open ships', () => {
  const st = game(1565, 'hospitallers');
  assert.equal(C.rankOf(G, st), 0);
  st.me.renown = 80;
  assert.equal(G.ranks[C.rankOf(G, st)].id, 'capitano-galea');
  st.me.at = G.world.portIdx.birgu;
  st.me.ducats = 20000;
  C.apply(G, st, { t: 'buy', type: 'galea' });
  assert.equal(st.me.fleet.length, 2);
  assert.throws(() => C.apply(G, st, { t: 'buy', type: 'galeazza' }), /rank/);
});
