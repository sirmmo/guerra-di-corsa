// The economy of rules 2 (docs/RULES.md, "Shares, backers and the winter"): the share system, the
// lay-up, backers, the patron's stipend and the accounts; and the old saves' economy (rules 1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';
import * as C from '../src/campaign.js';
import { playCareer } from '../src/bot.js';

const G = await load();
const P = G.params;
const game = (year, patron, extra = {}) => C.newGame(G, { seed: 'eco', year, patron, ...extra });
const booked = (st) => Object.entries(st.me.acct || {}).filter(([k]) => !k.startsWith('memo')).reduce((a, [, v]) => a + v, 0);
const balance = (st) => Math.round(st.me.ducats - st.me.wagesOwed - P.start_ducats - booked(st));
const worth = (st) => st.me.ducats - st.me.wagesOwed + st.me.fleet.reduce((v, s) => v + C.shipValue(G, s), 0);
/** A lawful prize of an Ottoman roundship, as if just taken. */
const prize = (st, extra = {}) => {
  const p = { id: st.me.nextId++, type: 'nave', power: 'ottoman', law: 'lawful', hull: G.ships.nave.hull, cargo: { cotton: 100 }, value: 0, taken: st.days, from: 'test', ...(C.rules2(st) ? { bk: st.me.backers ? st.me.backers.share : 0 } : {}), ...extra };
  st.me.prizes.push(p);
  return p;
};
/** A day in harbour; a decision of history or a story event is answered with its last option (keep, refuse...). */
const day = (st) => C.apply(G, st, st.decision ? { t: 'decide', option: st.decision.options[st.decision.options.length - 1] } : { t: 'wait', days: 1 });
const toMonth = (st) => { do day(st); while (C.today(st).day !== 1 || st.decision); };

test('new careers play under rules 2; a save without a ruleset keeps rules 1', () => {
  assert.equal(C.RULES, 2);
  assert.equal(game(1565, 'hospitallers').rules, 2);
  const old = C.loadSave({ opts: { seed: 1, year: 1565, patron: 'hospitallers' }, log: [] });
  assert.equal(old.opts.rules, 1);
  assert.equal(C.replay(G, old.opts, old.log).rules, 1);
  assert.equal(C.loadSave({ opts: { seed: 1, rules: 2 }, log: [] }).opts.rules, 2);
  // the new commands are refused under the old articles
  const st = game(1565, 'hospitallers', { rules: 1 });
  for (const cmd of [{ t: 'lay-up' }, { t: 'backers' }, { t: 'serve' }]) assert.throws(() => C.apply(G, st, cmd));
});

test('the share-out: Malta\'s articles for a Christian patron, half and half in Barbary, rowers on half a part', () => {
  const st = game(1565, 'hospitallers');
  const o = C.shareOut(G, st, 10000);
  assert.equal(o.captain, 1100);                       // the captain's 11%
  assert.equal(o.owner, Math.round(8900 * 0.667));     // two thirds of the rest to the owners
  assert.equal(o.crew, 10000 - o.owner - o.captain);   // a third to the crew
  assert.equal(o.mine, o.owner + o.captain);
  const d = G.ships[st.me.fleet[0].type];
  assert.equal(o.parts, d.sailors + d.soldiers + d.rowers * P.rower_parts);
  // the parts are the ships' complements: fewer men aboard do not swell the captain's share
  st.me.fleet[0].sailors = 1; st.me.fleet[0].soldiers = 0;
  assert.deepEqual(C.shareOut(G, st, 10000), o);
  // Algiers: half to the owners, half to the crew, of which the captain takes his parts (Haedo)
  const al = game(1565, 'algiers');
  const a = C.shareOut(G, al, 10000);
  assert.equal(a.owner, 5000);
  assert.ok(a.captain > 0 && a.captain < 1000);
  // rules 1: half to you, half to the crew aboard (sailors and soldiers), as the old saves were played
  const r1 = game(1565, 'hospitallers', { rules: 1 });
  const crew = r1.me.fleet.reduce((n, s) => n + s.sailors + s.soldiers, 0);
  const b = C.shareOut(G, r1, 10000);
  assert.equal(b.owner, 5000);
  assert.equal(b.captain, Math.round(5000 * P.captain_parts / (P.captain_parts + crew)));
});

test('selling a prize: the court, the crew, you; the log keeps the share-out', () => {
  const st = game(1565, 'hospitallers');
  const p = prize(st);
  const s = C.prizeSale(G, st, p);
  assert.ok(s.ok);
  const before = st.me.ducats;
  C.apply(G, st, { t: 'sell-prize', id: p.id });
  const l = st.log[st.log.length - 1];
  assert.equal(l.k, 'sold');
  assert.equal(l.court, s.gross - s.net);
  assert.equal(st.me.ducats - before, l.mine);
  assert.equal(l.owner + l.captain + l.crew, s.net);
  assert.equal(balance(st), 0);
});

test('the rowers on a corsair cruise: half wage and half a part; full wage on a merchant voyage', () => {
  const st = game(1600, 'tuscany');
  st.me.food = 1e6;
  toMonth(st);
  const l = st.log.filter((x) => x.k === 'month-bill').pop();
  const rowers = st.me.fleet.reduce((n, s) => n + s.rowers, 0);
  assert.equal(l.wages, Math.round(rowers * P.wage_rower_parte));
  assert.ok(P.wage_rower_parte > 0 && P.wage_rower_parte < P.wage_rower);
  // the crew eat in harbour, and the gear wears out
  assert.ok(l.meals > 0 && l.upkeep > 0);
  assert.equal(balance(st), 0);
});

test('laying up: rowers and soldiers paid off, shipkeepers aboard, nothing sails; fitting out hires them again', () => {
  const st = game(1565, 'hospitallers');
  st.me.prisoners = { ottoman: 12 };
  C.apply(G, st, { t: 'lay-up' });
  const s = st.me.fleet[0];
  const d = G.ships[s.type];
  assert.equal(s.rowers, 0);
  assert.equal(s.soldiers, 0);
  assert.equal(s.sailors, Math.ceil(d.sailors * P.layup_keep));
  assert.equal(C.prisonersCount(st), 0);                 // the prisoners go ashore, free
  assert.throws(() => C.apply(G, st, { t: 'sail', to: 'siracusa' }), /laid up/);
  assert.throws(() => C.apply(G, st, { t: 'hire', rowers: 5 }), /laid up/);
  // the winter's bill: the shipkeepers' wages and a fifth of the upkeep
  toMonth(st);
  const l = st.log.filter((x) => x.k === 'month-bill').pop();
  assert.equal(l.wages, Math.round(s.sailors * P.wage_sailor));
  assert.equal(l.upkeep, Math.round(d.price * P.upkeep_galley * 0.2));
  // in spring: fit out, the crews hired (an advance on their pay)
  const before = st.me.ducats;
  C.apply(G, st, { t: 'fit-out' });
  assert.equal(st.me.laidUp, null);
  assert.equal(s.rowers, d.rowers);
  assert.equal(before - st.me.ducats, (d.rowers + d.soldiers + d.sailors - Math.ceil(d.sailors * P.layup_keep)) * P.hire_cost);
  assert.equal(st.me.advances, before - st.me.ducats);
  assert.equal(balance(st), 0);
});

test('laying up saves money over a winter', () => {
  const st = game(1565, 'hospitallers');
  st.me.food = 1e6;
  while (C.today(st).month !== 11 || st.decision) day(st);  // to November, in harbour
  const run = (lay) => {
    const x = JSON.parse(JSON.stringify(st));
    if (lay) C.apply(G, x, { t: 'lay-up' });
    while (C.today(x).month !== 3 || x.decision) day(x);    // to March
    if (lay) C.apply(G, x, { t: 'fit-out' });
    return [x.me.ducats - x.me.wagesOwed, x.me.advances || 0];
  };
  const [laid, advances] = run(true);
  const [armed, adv0] = run(false);
  // cash in hand, even after the spring's advances; and the advances come back from the wages
  assert.ok(laid > armed, `${laid} > ${armed}`);
  assert.ok(laid + advances > armed + adv0 + 500, `${laid} + ${advances} > ${armed} + ${adv0}`);
});

test('the winter event lays the fleet up under rules 2, and only pays its 20 ducats under rules 1', () => {
  const opt = G.events.find((e) => e.name === 'winter-lay-up').options.find((o) => o.id === 'disarm');
  assert.ok(opt.effects.some((f) => f.t === 'layup'));
  for (const rules of [1, 2]) {
    const st = game(1565, 'hospitallers', { rules });
    const rowers = st.me.fleet[0].rowers;
    for (const f of opt.effects) C.applyEffect(G, st, f, {});
    assert.equal(st.me.fleet[0].rowers, rules === 2 ? 0 : rowers);
    assert.equal(!!st.me.laidUp, rules === 2);
  }
});

test('backers pay their share of the costs and take theirs of the prizes taken under their contract', () => {
  const st = game(1565, 'hospitallers');
  C.apply(G, st, { t: 'backers' });
  const b = st.me.backers;
  assert.equal(b.cover, P.backers_cover);
  assert.throws(() => C.apply(G, st, { t: 'backers' }));
  // half the month's bill
  st.me.food = 1e6;
  const d0 = st.me.ducats;
  toMonth(st);
  const l = st.log.filter((x) => x.k === 'month-bill').pop();
  const bill = l.wages - l.advances + l.meals + l.upkeep;
  assert.equal(l.backers, Math.round(bill * P.backers_cover));
  assert.equal(d0 - st.me.ducats, bill - l.backers);
  // a prize taken now: they take their share of the owners' part, even if it is sold after the contract
  const p = prize(st);
  const o = C.shareOut(G, st, 10000, p.bk);
  assert.equal(o.backers, Math.round(o.owner * P.backers_share));
  assert.equal(o.mine, o.owner - o.backers + o.captain);
  C.apply(G, st, { t: 'lay-up' });                         // the lay-up closes the contract
  assert.equal(st.me.backers, null);
  const q = prize(st);                                     // taken after it: none of theirs
  C.apply(G, st, { t: 'sell-prize', id: p.id });
  assert.ok(st.log[st.log.length - 1].backers > 0);
  C.apply(G, st, { t: 'sell-prize', id: q.id });
  assert.equal(st.log[st.log.length - 1].backers, 0);
  assert.ok(st.me.credit.out > 0);
  assert.equal(balance(st), 0);
});

test('backers who lose money trust a captain less: smaller cover, never a living', () => {
  const st = game(1565, 'hospitallers');
  assert.equal(C.backersTrust(G, st), 1);
  st.me.credit = { in: 5000, out: 0, n: 2 };
  assert.ok(C.backersTrust(G, st) < 0.5);
  assert.ok(C.backersTerms(G, st).cover < P.backers_cover / 2);
  st.me.credit = { in: 5000, out: 9000, n: 2 };
  assert.equal(C.backersTrust(G, st), 1);
});

test('the patron\'s stipend: for galleys at sea in its service, and only from powers that paid one', () => {
  const st = game(1565, 'spain');
  st.me.food = 1e6;
  C.apply(G, st, { t: 'serve' });
  assert.equal(st.me.service.power, 'spain');
  // a month in harbour: no stipend
  toMonth(st);
  assert.ok(!st.log.some((l) => l.k === 'stipend'));
  // a month at sea: the stipend, a share of the month's wages and victuals
  st.me.service.seaDays = 20;
  toMonth(st);
  const pay = st.log.filter((l) => l.k === 'stipend').pop();
  assert.ok(pay && pay.pay > 0);
  assert.ok(st.me.acct.stipend > 0);
  assert.throws(() => C.apply(G, game(1565, 'hospitallers'), { t: 'serve' }), /no stipend/);
  assert.throws(() => C.apply(G, game(1565, 'algiers'), { t: 'serve' }), /no stipend/);
  C.apply(G, st, { t: 'lay-up' });
  assert.equal(st.me.service, null);
});

test('hoisting the flag in another ship: she leads the fleet', () => {
  const st = game(1565, 'hospitallers');
  st.me.ducats = 20000; st.me.renown = 100;
  C.apply(G, st, { t: 'buy', type: 'galea' });
  const g = st.me.fleet[1];
  C.apply(G, st, { t: 'flag', id: g.id });
  assert.equal(st.me.fleet[0], g);
  assert.throws(() => C.apply(G, st, { t: 'flag', id: g.id }));
});

test('the books balance: every ducat in or out is booked, by year and for the career', () => {
  for (const [style, year, patron] of [[{}, 1565, 'hospitallers'], [{ trade: 'trader' }, 1593, 'tuscany'], [{ trade: 'mixed' }, 1551, 'spain']]) {
    for (const rules of [1, 2]) {
      const { st } = playCareer(G, { seed: 'books', year, patron, rules }, 2, style);
      assert.equal(balance(st), 0, `${JSON.stringify(style)} rules ${rules}`);
      const years = Object.values(st.me.books).reduce((a, y) => { for (const [k, v] of Object.entries(y)) a[k] = (a[k] || 0) + v; return a; }, {});
      for (const [k, v] of Object.entries(st.me.acct)) assert.ok(Math.abs(years[k] - v) < 1, k);
    }
  }
});

test('a rules-2 career replays from its log to the same fingerprint', () => {
  const opts = { seed: 'r2', year: 1565, patron: 'spain' };
  const { st, log } = playCareer(G, opts, 2);
  assert.ok(log.some((c) => c.t === 'lay-up') && log.some((c) => c.t === 'fit-out'));
  assert.equal(C.fingerprint(C.replay(G, opts, log)), C.fingerprint(st));
});

test('no living without fighting: a captain who never attacks ends poorer, stipend, backers or none', () => {
  for (const style of [{ serve: 1, backers: 0 }, { serve: 0, backers: 1 }, { serve: 0, backers: 0 }]) {
    for (const [year, patron] of [[1565, 'spain'], [1571, 'venezia']]) {
      const { st } = playCareer(G, { seed: 'idle', year, patron }, 3, { prey: 99, bold: 99, hail: 0, ...style });
      const start = P.start_ducats + G.ships.fusta.price * P.used_ship;
      assert.ok(worth(st) < start, `${JSON.stringify(style)} ${patron}: ${Math.round(worth(st))} < ${start}`);
    }
  }
});

test('ransoming a prize to its owners pays less than selling her: no ransom loop', () => {
  const st = game(1565, 'hospitallers');
  const p = prize(st, { power: 'venezia', law: 'contested' });
  const s = C.prizeSale(G, st, p);
  assert.ok(Math.round(s.gross * P.ransom_share) < s.net);
});
