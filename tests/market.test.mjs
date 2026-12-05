// The goods market (src/market.js): prices by port, their wandering and the slippage; the hold;
// prizes' cargoes kept and sold elsewhere; customs and the free port; contraband and searches;
// determinism and old saves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { load, ROOT } from './load.mjs';
import * as C from '../src/campaign.js';
import * as M from '../src/market.js';
import { playCareer } from '../src/bot.js';

const G = await load();
const at = (id) => G.world.portIdx[id];

/** A career in a port, with money, under a patron. */
function inPort(port, opts = {}) {
  const st = C.newGame(G, { seed: opts.seed ?? 'mk', year: opts.year ?? 1600, patron: opts.patron ?? 'tuscany', ship: opts.ship });
  st.me.at = at(port);
  st.me.ducats = opts.ducats ?? 50000;
  return st;
}

test('each port has its own prices: cheap where a good is produced, dear where it is wanted', () => {
  const base = (p, g) => G.market.ports[at(p)].base[g];
  assert.ok(base('senj', 'timber') < base('venezia', 'timber') && base('venezia', 'timber') < base('algeri', 'timber'));
  assert.ok(base('trapani', 'wheat') < base('venezia', 'wheat'));
  assert.ok(base('alessandria', 'pepper') < base('venezia', 'pepper'));
  assert.ok(base('valletta', 'cotton') < base('genova', 'cotton'), 'Malta grows cotton');
  // Le Mude's table prices are kept where they are given
  assert.equal(base('venezia', 'pepper'), 52);
  // an emporium trades everything; a small port only its local produce; a fortress nothing
  assert.equal(G.market.ports[at('venezia')].goods.length, Object.keys(G.world.goods).length);
  assert.deepEqual(G.market.ports[at('trapani')].goods, ['wheat']);
  assert.equal(G.market.ports[at('toulon')].kind, null);
  // derived prices stay within the good's range
  for (const P of G.market.ports) for (const [g, v] of Object.entries(P.base)) {
    const R = G.market.range[g];
    if (R && P.why[g] !== 'table') assert.ok(v >= R.lo - 1e-9 && v <= R.hi + 1e-9, `${P.id} ${g}`);
  }
});

test('prices wander about their normal level and come back; the same seed, the same prices', () => {
  const st = inPort('venezia');
  const i = at('venezia');
  const seen = [];
  for (let d = 0; d < 400; d++) {
    seen.push(M.midPrice(G, st, i, 'pepper') / M.normalPrice(G, st, i, 'pepper'));
    st.day = (st.day + 1) % 365; if (st.day === 0) st.year++;
  }
  const mean = seen.reduce((a, b) => a + b, 0) / seen.length;
  assert.ok(Math.abs(mean - 1) < 0.05, `mean ${mean}`);
  assert.ok(Math.max(...seen) > 1.02 && Math.min(...seen) < 0.98, 'they wander');
  assert.ok(Math.max(...seen) <= 1 + G.params.market_wander + 1e-9 && Math.min(...seen) >= 1 - G.params.market_wander - 1e-9);
  const a = inPort('genova', { seed: 'x' }); const b = inPort('genova', { seed: 'x' }); const c = inPort('genova', { seed: 'y' });
  assert.equal(M.midPrice(G, a, at('genova'), 'silk'), M.midPrice(G, b, at('genova'), 'silk'));
  assert.notEqual(M.midPrice(G, a, at('genova'), 'silk'), M.midPrice(G, c, at('genova'), 'silk'));
});

test('slippage: buying raises the price, the mark fades, and buying and selling back loses money', () => {
  const st = inPort('venezia', { ship: 'nave' });
  const i = at('venezia');
  const p0 = M.quote(G, st, i, 'cotton', 1, 'buy');
  const big = M.quote(G, st, i, 'cotton', 400, 'buy');
  assert.ok(big > p0, 'a big lot costs more a unit');
  const d0 = st.me.ducats;
  C.apply(G, st, { t: 'buy-goods', good: 'cotton', q: 400 });
  assert.ok(M.quote(G, st, i, 'cotton', 1, 'buy') > p0 * 1.05, 'the price moved');
  const mark = M.impactNow(G, st, i, 'cotton');
  st.days += 46;
  assert.ok(Math.abs(M.impactNow(G, st, i, 'cotton') / mark - 0.5) < 0.05, 'half gone in about 45 days');
  st.days -= 46;
  C.apply(G, st, { t: 'sell-goods', good: 'cotton', q: 400 });
  assert.ok(st.me.ducats < d0, 'no free money in a round trip');
  assert.equal(st.me.hold.length, 0);
  assert.ok(st.me.stats.trade_profit < 0);
});

test('the hold limits what you buy: a fusta carries little, a nave much; a laden galley rows slower', () => {
  const st = inPort('messina', { ship: 'fusta' });
  assert.equal(M.holdCap(G, st), G.ships.fusta.cargo);
  const units = Math.floor((G.ships.fusta.cargo * 1000) / G.world.goods.wheat.kg);
  assert.throws(() => C.apply(G, st, { t: 'buy-goods', good: 'wheat', q: units + 1 }), /no room/);
  assert.equal(M.maxBuy(G, st, 'wheat'), units);
  const before = st.me.ducats;
  C.apply(G, st, { t: 'buy-goods', good: 'wheat', q: units });
  assert.ok(st.me.ducats < before);
  assert.ok(M.holdFree(G, st) < 0.1);
  const big = inPort('messina', { ship: 'nave' });
  assert.ok(M.maxBuy(G, big, 'wheat') > 30 * units);
  // the purse limits too
  const poor = inPort('venezia', { ship: 'nave', ducats: 100 });
  const n = M.maxBuy(G, poor, 'silk');
  assert.ok(n >= 0 && M.buyCost(G, poor, 'silk', n + 1).total > 100);
  // a laden galley is slower: the same days at sea cover less sea
  const sail = (laden) => {
    const s = inPort('messina', { ship: 'galea', seed: 'speed' });
    if (laden) C.apply(G, s, { t: 'buy-goods', good: 'wheat', q: Math.floor((G.ships.galea.cargo * 1000) / G.world.goods.wheat.kg) });
    s.me.food = 1e6;
    C.apply(G, s, { t: 'sail', to: 'venezia' });
    let km = 0;
    for (let k = 0; k < 3 && s.me.at === null; k++) { C.apply(G, s, { t: 'advance' }); if (s.encounter) s.encounter = null; }
    for (let k = 0; k < s.me.voyage.leg; k++) km += G.world.legs[G.world.legKey[[s.me.voyage.path[k], s.me.voyage.path[k + 1]].sort((a, b) => a - b).join('-')]].km;
    return km + s.me.voyage.km;
  };
  assert.ok(sail(true) < sail(false) * 0.9);
});

test('a prize\'s cargo kept in the hold and sold in another harbour, under the prize court\'s rules', () => {
  const st = inPort('livorno', { ship: ['galea', 'nave'], year: 1600 });
  st.me.prizes.push({ id: 900, type: 'polacca', power: 'ottoman', law: 'lawful', hull: 60, cargo: { cotton: 30, spice: 3 }, value: 0, taken: 0 });
  const whole = C.prizeSale(G, st, st.me.prizes[0]).gross;
  C.apply(G, st, { t: 'unload', id: 900 });
  const lots = st.me.hold.filter((l) => l.prize);
  assert.deepEqual(lots.map((l) => l.g).sort(), ['cotton', 'pepper']);
  assert.ok(lots.every((l) => l.power === 'ottoman' && l.law === 'lawful' && l.from === 'livorno'));
  assert.deepEqual(st.me.prizes[0].cargo, {});
  assert.ok(C.prizeSale(G, st, st.me.prizes[0]).gross < whole, 'the hull alone is left to sell');
  // the victim's own harbour will not buy it; your patron's will
  st.me.at = at('smirne');
  assert.throws(() => C.apply(G, st, { t: 'sell-goods', good: 'cotton', q: 10 }));
  st.me.at = at('portoferraio');
  st.owners.portoferraio = 'tuscany';
  st.me.at = at('napoli');
  st.owners.napoli = 'tuscany';
  const d0 = st.me.ducats;
  const plan = M.sellPlan(G, st, 'cotton', 50);
  C.apply(G, st, { t: 'sell-goods', good: 'cotton', q: 50 });
  const got = st.me.ducats - d0;
  assert.ok(got > 0 && got < plan.net, 'the crew have their shares of a prize\'s goods');
  assert.ok(st.log.some((l) => l.k === 'sold-goods' && l.prize && l.elsewhere));
  // keeping a prize ship brings her cargo into the hold
  const k = inPort('livorno', { ship: 'fusta' });
  k.me.renown = 100;
  k.me.prizes.push({ id: 901, type: 'nave', power: 'ottoman', law: 'lawful', hull: 200, cargo: { wheat: 100 }, value: 0, taken: 0 });
  C.apply(G, k, { t: 'keep-prize', id: 901 });
  assert.ok(k.me.hold.some((l) => l.g === 'wheat' && l.prize && l.q > 1000));
});

test('customs: each power\'s rate, less for its own captains, little at Livorno after 1593', () => {
  const tus = inPort('livorno', { year: 1600, patron: 'tuscany' });
  assert.equal(M.customsRate(G, tus, at('livorno')), G.params.free_port_duty);
  const early = inPort('livorno', { year: 1580, patron: 'venezia' });
  assert.ok(M.customsRate(G, early, at('livorno')) > 0.05, 'before the Livornine, a full rate');
  const ven = inPort('venezia', { patron: 'venezia' });
  const gen = inPort('venezia', { patron: 'genova' });
  assert.ok(M.customsRate(G, ven, at('venezia')) < M.customsRate(G, gen, at('venezia')));
  // the Sultan's own captains pay less than the capitulations' foreigners; a bad name more still
  const ott = inPort('costantinopoli', { patron: 'venezia', year: 1600 });
  const ottOwn = inPort('costantinopoli', { patron: 'ottoman', year: 1600 });
  assert.ok(M.customsRate(G, ottOwn, at('costantinopoli')) < M.customsRate(G, ott, at('costantinopoli')));
  const r0 = M.customsRate(G, gen, at('venezia'));
  gen.me.rep.venezia = -15;
  assert.ok(M.customsRate(G, gen, at('venezia')) > r0);
  // customs are paid: the duty shows in the cost and in the stats
  const c = M.buyCost(G, ven, 'glass', 100);
  assert.ok(c.duty > 0 && c.total === c.goods + c.duty + c.fees);
  // below rep_market the merchants will not deal
  gen.me.rep.venezia = G.params.rep_market - 1;
  assert.throws(() => C.apply(G, gen, { t: 'buy-goods', good: 'glass', q: 1 }), /will not deal/);
});

test('contraband: war goods to the other side; the Sultan\'s ports let none out; patrols search the hold', () => {
  // a Venetian at peace with the Sultan sells iron at Constantinople: a crime at home and in Rome
  const st = inPort('costantinopoli', { patron: 'venezia', year: 1600, ship: 'nave' });
  st.me.hold.push({ id: 1, g: 'iron', q: 20, cost: 400, prize: false, from: 'venezia', d: 0 });
  const rv = st.me.rep.venezia; const rp = st.me.rep.papacy;
  C.apply(G, st, { t: 'sell-goods', good: 'iron', q: 20 });
  assert.ok(st.me.rep.venezia < rv && st.me.rep.papacy < rp);
  assert.ok(st.me.stats.contraband > 0 && st.log.some((l) => l.k === 'sold-goods' && l.contraband));
  // selling it at home is no crime
  const home = inPort('venezia', { patron: 'venezia', ship: 'nave' });
  home.me.hold.push({ id: 1, g: 'iron', q: 20, cost: 400, prize: false, from: 'trieste', d: 0 });
  C.apply(G, home, { t: 'sell-goods', good: 'iron', q: 20 });
  assert.ok(!home.me.stats.contraband);
  // no war goods out of a Muslim port
  const alg = inPort('algeri', { patron: 'algiers', year: 1600, ship: 'nave' });
  assert.throws(() => C.apply(G, alg, { t: 'buy-goods', good: 'iron', q: 1 }), /forbidden/);
  // a Malta patrol meets a ship carrying iron to a Muslim port: it searches; heaving to loses the iron
  let found = 0;
  for (let k = 0; k < 12; k++) {
    const s = inPort('napoli', { patron: 'venezia', year: 1600, ship: 'nave', seed: `search-${k}` });
    s.me.hold.push({ id: 1, g: 'iron', q: 20, cost: 400, prize: false, from: 'trieste', d: 0 });
    s.me.hold.push({ id: 2, g: 'wheat', q: 100, cost: 50, prize: false, from: 'napoli', d: 0 });
    C.apply(G, s, { t: 'sail', to: 'tunisi' });
    const e = { id: 'malta-galleys', kind: 'patrol', power: 'hospitallers', ships: ['galea'], hostile: false };
    assert.ok(M.searchApplies(G, s, e));
    assert.ok(!M.searchApplies(G, s, { ...e, power: 'ottoman' }), 'the Sultan\'s galleys welcome it');
    s.encounter = { ...e, search: true, cargo: {}, law: 'piracy', rel: 'friend', wind: { from: 0, force: 2 }, seaState: 0, hour: 10, seed: 'x', sea: 'tyrrhenian', resolve: 0.9 };
    const rh = s.me.rep.hospitallers;
    C.apply(G, s, { t: 'pass' });
    if (!s.me.hold.some((l) => l.g === 'iron')) { found++; assert.ok(s.me.rep.hospitallers < rh); assert.ok(s.me.hold.some((l) => l.g === 'wheat'), 'only the war goods are seized'); }
  }
  assert.ok(found >= 5 && found < 12, `found ${found} of 12`);
  // without war goods aboard nobody searches
  const clean = inPort('napoli', { patron: 'venezia', year: 1600, ship: 'nave' });
  C.apply(G, clean, { t: 'sail', to: 'tunisi' });
  assert.ok(!M.searchApplies(G, clean, { kind: 'patrol', power: 'hospitallers', hostile: false }));
});

test('prices you have seen are remembered, with the day', () => {
  const st = inPort('venezia');
  M.remember(G, st, at('venezia'));
  assert.ok(st.me.known.venezia.p.pepper[0] > st.me.known.venezia.p.pepper[1]);
  const d = st.me.known.venezia.d;
  st.days += 10;
  C.apply(G, st, { t: 'buy-goods', good: 'glass', q: 5 });
  assert.equal(st.me.known.venezia.d, d + 10);
});

test('determinism: a trading career replays to the same fingerprint; a state without a market starts one', () => {
  for (const style of [{ trade: 'trader' }, { trade: 'mixed' }]) {
    const opts = { seed: `det-${style.trade}`, year: 1593, patron: 'tuscany' };
    const { st, log } = playCareer(G, opts, 1, style);
    assert.ok(log.some((c) => c.t === 'buy-goods') && log.some((c) => c.t === 'sell-goods'), style.trade);
    assert.equal(C.fingerprint(C.replay(G, opts, log)), C.fingerprint(st));
  }
  const st = C.newGame(G, { seed: 'old', year: 1565, patron: 'hospitallers' });
  delete st.market; delete st.me.hold; delete st.me.known; delete st.me.lotId; delete st.me.faith;
  C.apply(G, st, { t: 'wait', days: 3 });
  assert.deepEqual(st.me.hold, []);
  C.apply(G, st, { t: 'buy-goods', good: G.market.ports[st.me.at].goods[0], q: 1 });
  assert.equal(st.me.hold.length, 1);
});

test('saves of the version before the market replay to the same end', async () => {
  const F = JSON.parse(await readFile(join(ROOT, 'tests/fixtures/saves-v0.1.json'), 'utf8'));
  assert.ok(F.careers.length >= 3);
  for (const c of F.careers) {
    // a save without a ruleset keeps the economy it was played under (rules 1)
    const s = C.loadSave(c);
    assert.equal(s.opts.rules, 1);
    const st = C.replay(G, s.opts, s.log);
    assert.equal(st.rules, 1);
    const me = st.me;
    const got = { year: st.year, day: st.day, days: st.days, ducats: me.ducats, renown: Math.round(me.renown * 1000) / 1000, prizes: me.stats.prizes, battles: me.stats.battles, at: me.at, fleet: me.fleet.map((s) => s.type), rep: me.rep };
    const { fp, ...want } = c.expect;
    assert.deepEqual(got, want, c.opts.seed);
    void fp;
  }
});
