// The goods market: Le Mude's goods (world/mude/goods.toml) and the corsairs' war goods
// (world/corsa/goods.toml), bought and sold in the ports (world/corsa/markets.toml), carried in
// the fleet's hold. In the manner of Le Mude's markets (crates/mude/src/game.rs): each port has a
// normal price for each good it trades; the price wanders about it and goes back to it, and moves
// with your own buying and selling (the slippage, which the market forgets slowly); a spread lies
// between buying and selling. The history moves the normal prices (wars, plague, alarm on the
// coast, the free port of Livorno, the price effects of the timeline), and each power's customs
// take their share.
//
// Everything here is deterministic and draws nothing from the game's generator: the wandering is
// a smooth noise of the seed, the port, the good and the date, and the slippage decays by whole
// days with + - * / only (src/dmath.js's rule), so a career replays the same on every engine. A
// career that never trades plays exactly as before the market existed.
import { seedFrom } from '../vendor/shared/rng.js';
import { relation } from './world.js';
import * as C from './campaign.js';

const YEAR = 365;
const r2 = (x) => Math.round(x * 100) / 100;
const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
/** The ports outside the middle sea: their prices are left out of a good's range. */
const OCEAN = new Set(['londra', 'sluis', 'antona', 'anversa', 'lisbona', 'cadice']);

// ------------------------------------------------------------------------------- the static markets

/**
 * The ports' markets, from the world and markets.toml: for each port, the goods it trades and
 * their normal prices (ducats a unit), why (table, produces, wants, near) and its size.
 */
export function buildMarkets(world, portInfo, file, warFile) {
  const goods = world.goods;
  const ids = Object.keys(goods);
  const n = world.ports.length;
  const war = new Set(warFile?.goods || []);
  // sea-lane distances from every port (Dijkstra over the lanes)
  const km = world.ports.map((_, a) => {
    const dist = new Array(n).fill(Infinity);
    const done = new Array(n).fill(false);
    dist[a] = 0;
    for (;;) {
      let u = -1; let best = Infinity;
      for (let i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
      if (u < 0) break;
      done[u] = true;
      for (const v of world.graph[u]) {
        const leg = world.legs[world.legKey[u < v ? `${u}-${v}` : `${v}-${u}`]];
        if (dist[u] + leg.km < dist[v]) dist[v] = dist[u] + leg.km;
      }
    }
    return dist;
  });
  // each good's Mediterranean range
  const range = {};
  for (const g of ids) {
    const ps = Object.entries(goods[g].price).filter(([p]) => !OCEAN.has(p) && world.portIdx[p] !== undefined).map(([, v]) => v);
    range[g] = ps.length ? { lo: Math.min(...ps), hi: Math.max(...ps) } : null;
  }
  const roles = file.port || {};
  const staples = file.staples || [];
  const ports = world.ports.map((p, i) => {
    const info = portInfo[i];
    const role = roles[p.id] || {};
    const produces = new Set(role.produces || []);
    const wants = new Set(role.wants || []);
    const emporium = !!info.market && (info.units || []).includes('emporium');
    const kind = info.market ? (emporium ? 'emporium' : 'market') : 'local';
    const base = {};
    const why = {};
    const price = (g) => {
      const R = range[g];
      if (goods[g].price[p.id] !== undefined) { why[g] = 'table'; return goods[g].price[p.id]; }
      if (!R) return null;
      if (produces.has(g)) { why[g] = 'produces'; return r2(R.lo + 0.12 * (R.hi - R.lo)); }
      if (wants.has(g)) { why[g] = 'wants'; return r2(R.lo + 0.88 * (R.hi - R.lo)); }
      // the three nearest ports with a table price, by the inverse of the distance
      const near = Object.entries(goods[g].price).filter(([q]) => !OCEAN.has(q) && world.portIdx[q] !== undefined)
        .map(([q, v]) => [km[i][world.portIdx[q]], v]).filter(([d]) => d < Infinity).sort((a, b) => a[0] - b[0]).slice(0, 3);
      if (!near.length) return null;
      let w = 0; let s = 0;
      for (const [d, v] of near) { w += 1 / (d + 200); s += v / (d + 200); }
      why[g] = 'near';
      return r2(clamp(s / w, R.lo, R.hi));
    };
    let list;
    if (kind === 'emporium') list = ids;
    else if (kind === 'market') list = ids.filter((g) => goods[g].price[p.id] !== undefined || produces.has(g) || wants.has(g) || staples.includes(g));
    else {
      list = ids.filter((g) => {
        if (produces.has(g)) return true;
        const v = goods[g].price[p.id];
        const R = range[g];
        return v !== undefined && R && v <= R.lo + (R.hi - R.lo) / 3;
      });
    }
    for (const g of list) { const v = price(g); if (v !== null) base[g] = v; }
    const traded = list.filter((g) => base[g] !== undefined);
    return { id: p.id, kind: traded.length ? kind : null, size: kind === 'emporium' ? 1 : kind === 'market' ? 0.5 : 0.25, goods: traded, base, why, produces, wants };
  });
  const customs = file.customs || {};
  return { ports, range, war, warNote: warFile?.note || '', customs, km, staples };
}

// ------------------------------------------------------------------------------- the state

/** A state without a market (a save of an older version) gets one: nothing in the hold, nothing known. */
export function ensureMarket(G, st) {
  if (!st.market) st.market = { imp: {} };
  const me = st.me;
  if (me) {
    if (!me.hold) me.hold = [];
    if (!me.known) me.known = {};
    if (!me.lotId) me.lotId = 1;
  }
  return st;
}

const goodOf = (G, g) => G.world.goods[g];
export const isWarGood = (G, g) => G.market.war.has(g);
export const tonsOf = (G, g, q) => (q * goodOf(G, g).kg) / 1000;
export const holdTons = (G, st) => (st.me.hold || []).reduce((t, l) => t + tonsOf(G, l.g, l.q), 0);
export const holdCap = (G, st) => st.me.fleet.reduce((t, s) => t + (G.ships[s.type].cargo || 0), 0);
export const holdFree = (G, st) => Math.max(0, holdCap(G, st) - holdTons(G, st));
export const hasBoughtGoods = (st) => (st.me.hold || []).some((l) => !l.prize && l.q > 0);

/** The share of each ship's hold that is full: the cargo goes into the roundships first. */
export function shipLoads(G, st) {
  let left = holdTons(G, st);
  const out = st.me.fleet.map(() => 0);
  const order = st.me.fleet.map((s, k) => k).sort((a, b) => (G.ships[st.me.fleet[a].type].class === 'sail' ? 0 : 1) - (G.ships[st.me.fleet[b].type].class === 'sail' ? 0 : 1) || a - b);
  for (const k of order) {
    const cap = G.ships[st.me.fleet[k].type].cargo || 0;
    const x = Math.min(cap, left);
    out[k] = cap > 0 ? x / cap : 0;
    left -= x;
  }
  return out;
}

/** When the fleet has lost ships, what no longer fits is lost with them (or thrown overboard). */
export function fitHold(G, st) {
  const tons = holdTons(G, st);
  const cap = holdCap(G, st);
  if (tons <= cap + 1e-9 || tons <= 0) return 0;
  const keep = cap / tons;
  let lost = 0;
  for (const l of st.me.hold) {
    const q = Math.floor(l.q * keep);
    lost += l.q - q;
    if (l.cost) l.cost = r2((l.cost * q) / l.q);
    l.q = q;
  }
  st.me.hold = st.me.hold.filter((l) => l.q > 0);
  return lost;
}

/** The faith whose law a captain sails under: his patron's, or the one he started under. */
export function sideFaith(G, st) {
  if (st.me.patron) return G.world.powers[st.me.patron].faith;
  return st.me.faith || 'christian';
}

// ------------------------------------------------------------------------------- prices

/** What a port is like today for its market: owner, war, plague, alarm, traffic, free port, customs. */
export function portCtx(G, st, i) {
  const P = G.params;
  const id = G.world.ports[i].id;
  const owner = st.owners[id];
  const map = (name) => { const m = G.gb.map(name); return m === null ? 0 : st.gb.maps[m][i]; };
  let war = false;
  for (const p of Object.keys(G.world.powers)) {
    if (p !== owner && relation(G.world, owner, p, st.year, st.wars) === 'war' && C.powerExists(G, st, p)) { war = true; break; }
  }
  const plague = (st.plague[id] !== undefined) || map('Plague') >= 1;
  const alarm = map('Alarm');
  const traffic = map('Traffic');
  const free = C.isFree(G, st, i);
  const M = G.market.ports[i];
  let depth = M.size * clamp(0.7 + traffic / 30, 0.7, 1.3) * (plague ? 0.6 : 1) * (free ? 1.5 : 1) / (1 + Math.max(0, alarm - 2) / 10);
  depth = Math.max(0.1, depth);
  return { i, id, owner, war, plague, alarm, traffic, free, depth, M, customs: customsRate(G, st, i, owner, free), P };
}

/** The customs rate on goods sold here (goods bought pay half of it). */
export function customsRate(G, st, i, owner = st.owners[G.world.ports[i].id], free = C.isFree(G, st, i)) {
  const P = G.params;
  if (free) return P.free_port_duty;
  const table = G.market.customs;
  const c = table[owner] || table.default || { rate: 0.06, own: 0.04 };
  const me = st.me;
  let rate;
  if (me.patron && me.patron === owner) rate = c.own;
  else {
    rate = c.rate;
    const r = me.patron ? relation(G.world, me.patron, owner, st.year, st.wars) : 'peace';
    if (r === 'friend') rate *= 0.8;
  }
  const rep = me.rep[owner] ?? 0;
  if (rep < 0) rate += -rep / 500;
  return r2(rate * 1000) / 1000;
}

function eventMods(G, st, portId, g) {
  const grp = goodOf(G, g).group;
  let x = 1;
  for (const m of st.mods) {
    if (m.t !== 'price' || !(m.until < 0 || m.until > st.days)) continue;
    const [p, k] = m.key.split('|');
    if ((p === portId || p === 'all') && (k === g || k === grp || k === 'all')) x *= m.x;
  }
  return x;
}

/** The normal price of a good at a port today: its base, the history's price effects and the port's situation. */
export function normalPrice(G, st, i, g, ctx = portCtx(G, st, i)) {
  const base = ctx.M.base[g];
  if (base === undefined) return null;
  const P = G.params;
  let x = base * eventMods(G, st, ctx.id, g);
  const grp = goodOf(G, g).group;
  if (ctx.war) { if (isWarGood(G, g)) x *= P.market_war; else if (g === 'wheat') x *= 1 + (P.market_war - 1) / 2; }
  if (ctx.plague) { if (g === 'wheat') x *= 1.25; else if (['spice', 'luxury', 'cloth', 'dye'].includes(grp)) x *= 0.85; }
  if (ctx.alarm >= 2 && !ctx.M.produces.has(g)) x *= 1 + Math.min(0.3, 0.02 * ctx.alarm);
  return x;
}

// A smooth noise in [-1, 1] of a key and the day: values at knots every `period` days, eased between.
function knot(key, k) {
  let t = (seedFrom(`${key}|${k}`) + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
}
function noise(key, day, period) {
  const k = Math.floor(day / period);
  const t = (day - k * period) / period;
  const s = t * t * (3 - 2 * t);
  const a = knot(key, k);
  return a + (knot(key, k + 1) - a) * s;
}

/** How far the price has wandered from normal today (a factor about 1). */
export function wander(G, st, i, g) {
  const day = st.year * YEAR + st.day;
  const key = `${st.seed}|${G.world.ports[i].id}|${g}`;
  const A = G.params.market_wander;
  return 1 + A * (0.55 * noise(`${key}|m`, day, 30) + 0.45 * noise(`${key}|s`, day, 97));
}

/** (1 - r)^n by squaring: whole days, + - * / only. */
function decay(r, n) {
  let b = 1 - r; let x = 1; let k = Math.max(0, Math.floor(n));
  while (k > 0) { if (k & 1) x *= b; b *= b; k >>= 1; }
  return x;
}

/** What your own trade has done to a price, as it stands today (it fades back to nothing). */
export function impactNow(G, st, i, g) {
  const e = st.market?.imp[`${G.world.ports[i].id}|${g}`];
  if (!e) return 0;
  return e[0] * decay(G.params.market_recover, st.days - e[1]);
}

/** The middle price now. */
export function midPrice(G, st, i, g, ctx = portCtx(G, st, i)) {
  const n = normalPrice(G, st, i, g, ctx);
  if (n === null) return null;
  return n * wander(G, st, i, g) * (1 + impactNow(G, st, i, g));
}

const depthOf = (G, g, ctx) => goodOf(G, g).depth * ctx.depth * G.params.market_depth;

/** The price a unit of `q` units bought (side 'buy') or sold ('sell') here, before customs. */
export function quote(G, st, i, g, q, side, ctx = portCtx(G, st, i)) {
  const m = midPrice(G, st, i, g, ctx);
  if (m === null) return null;
  const P = G.params;
  const move = (P.market_impact * Math.max(0, q)) / (2 * depthOf(G, g, ctx));
  if (side === 'buy') return m * (1 + P.market_spread / 2) * (1 + move);
  return m * (1 - P.market_spread / 2) * Math.max(0.4, 1 - move);
}

function moved(G, st, i, g, q, ctx) {
  const P = G.params;
  const key = `${G.world.ports[i].id}|${g}`;
  const now = impactNow(G, st, i, g);
  const d = (P.market_impact * q) / depthOf(G, g, ctx);
  const x = clamp((1 + now) * (1 + d) - 1, -0.6, 2);
  st.market.imp[key] = [Math.round(x * 1e6) / 1e6, st.days];
}

/** The market's board at a port: every good it trades, with its prices for one unit. */
export function board(G, st, i) {
  const ctx = portCtx(G, st, i);
  const out = [];
  for (const g of ctx.M.goods) {
    const n = normalPrice(G, st, i, g, ctx);
    const mid = midPrice(G, st, i, g, ctx);
    out.push({ g, buy: r2(quote(G, st, i, g, 1, 'buy', ctx)), sell: r2(quote(G, st, i, g, 1, 'sell', ctx)), trend: n ? mid / n - 1 : 0, normal: n, why: ctx.M.why[g], war: isWarGood(G, g),
      contraband: isWarGood(G, g) && contrabandAt(G, st, i), banned: isWarGood(G, g) && exportBanned(G, st, i) });
  }
  return { ctx, goods: out };
}

/** The prices you see when you are in a port: remembered, with the day (the chart shows them). */
export function remember(G, st, i) {
  if (!G.market.ports[i].kind || !st.me.known) return;
  const { ctx, goods } = board(G, st, i);
  const p = {};
  for (const x of goods) p[x.g] = [x.buy, x.sell];
  st.me.known[ctx.id] = { d: st.days, c: ctx.customs, p };
}

// ------------------------------------------------------------------------------- law

/** War goods sold here go to the other side: contraband (In Coena Domini; the Ottoman forbidden goods). */
export function contrabandAt(G, st, i) {
  const owner = st.owners[G.world.ports[i].id];
  return (G.world.powers[owner]?.faith || 'christian') !== sideFaith(G, st);
}

/** The Sultan's ports, and the regencies', do not let war goods out (memnu eşya). */
export function exportBanned(G, st, i) {
  const owner = st.owners[G.world.ports[i].id];
  return G.world.powers[owner]?.faith === 'muslim';
}

function canTrade(G, st, i) {
  if (st.me.at === null) throw new Error('only in harbour');
  const M = G.market.ports[i];
  if (!M.kind) throw new Error('no market here');
  const owner = st.owners[G.world.ports[i].id];
  if ((st.me.rep[owner] ?? 0) < G.params.rep_market) throw new Error('the merchants will not deal with you');
}

// ------------------------------------------------------------------------------- trading

/** What `q` units cost here, all told (customs on exports at half the rate), and whether there is room. */
export function buyCost(G, st, g, q, i = st.me.at) {
  const ctx = portCtx(G, st, i);
  const u = quote(G, st, i, g, q, 'buy', ctx);
  if (u === null) return null;
  const goods = u * q;
  const duty = goods * ctx.customs / 2;
  const fees = goods * G.params.market_brokerage;
  return { unit: u, goods: Math.round(goods), duty: Math.round(duty), fees: Math.round(fees), total: Math.round(goods + duty + fees), tons: tonsOf(G, g, q), ctx };
}

/** The most units of a good one could buy here, by purse and hold. */
export function maxBuy(G, st, g, i = st.me.at) {
  const kg = goodOf(G, g).kg;
  let q = Math.floor((holdFree(G, st) * 1000) / kg + 1e-9);
  if (q <= 0) return 0;
  // the purse: halve until it fits, then step up
  const fits = (n) => { const c = buyCost(G, st, g, n, i); return c && c.total <= st.me.ducats; };
  if (fits(q)) return q;
  let lo = 0; let hi = q;
  while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (fits(mid)) lo = mid; else hi = mid; }
  return lo;
}

export function buyGoods(G, st, g, q) {
  const me = st.me;
  const i = me.at;
  canTrade(G, st, i);
  q = Math.floor(Number(q) || 0);
  if (q <= 0) throw new Error('how many?');
  if (!G.market.ports[i].base[g]) throw new Error('not sold here');
  if (isWarGood(G, g) && exportBanned(G, st, i)) throw new Error('the export of war goods is forbidden here');
  const c = buyCost(G, st, g, q, i);
  if (c.tons > holdFree(G, st) + 1e-9) throw new Error('no room in the hold');
  if (c.total > me.ducats) throw new Error('not enough ducats');
  me.ducats -= c.total;
  C.book(st, 'goods_bought', -c.total);
  moved(G, st, i, g, q, c.ctx);
  const port = G.world.ports[i].id;
  const lot = me.hold.find((l) => !l.prize && l.g === g);
  if (lot) { lot.q += q; lot.cost = r2(lot.cost + c.total); lot.from = port; lot.d = st.days; }
  else me.hold.push({ id: me.lotId++, g, q, cost: c.total, prize: false, from: port, d: st.days });
  const S = me.stats;
  S.trade_bought = (S.trade_bought || 0) + c.total;
  S.customs = (S.customs || 0) + c.duty;
  remember(G, st, i);
  C.note(st, 'bought-goods', { g, q, cost: c.total, port });
}

/** Whether a lot may be sold here, and the prize court's terms for a prize's goods. */
export function lotTerms(G, st, lot, i = st.me.at) {
  if (!lot.prize) return { ok: true, cut: 0, disc: 1 };
  return C.courtFor(G, st, { power: lot.power, law: lot.law }, i);
}

/** What selling `q` units of a good brings here (bought goods first, then prize goods the court allows). */
export function sellPlan(G, st, g, q, lotId = null, i = st.me.at) {
  const ctx = portCtx(G, st, i);
  const lots = st.me.hold.filter((l) => l.g === g && l.q > 0 && (lotId === null || l.id === lotId))
    .sort((a, b) => (a.prize ? 1 : 0) - (b.prize ? 1 : 0) || a.id - b.id);
  const take = [];
  let left = q;
  for (const l of lots) {
    if (left <= 0) break;
    const terms = lotTerms(G, st, l, i);
    if (!terms.ok) continue;
    const x = Math.min(left, l.q);
    take.push({ lot: l, q: x, terms });
    left -= x;
  }
  const n = q - left;
  if (!n) return { n: 0, take, ctx };
  const u = quote(G, st, i, g, n, 'sell', ctx);
  let gross = 0; let duty = 0; let court = 0; let net = 0; let cost = 0; let prizeNet = 0;
  for (const t of take) {
    const gr = u * t.q * t.terms.disc;
    const du = gr * ctx.customs;
    const co = gr * t.terms.cut;
    gross += gr; duty += du; court += co;
    const ne = gr - du - co - gr * G.params.market_brokerage;
    net += ne;
    if (t.lot.prize) prizeNet += ne;
    else cost += (t.lot.cost * t.q) / t.lot.q;
  }
  return { n, take, ctx, unit: u, gross: Math.round(gross), duty: Math.round(duty), court: Math.round(court), net: Math.round(net), cost: Math.round(cost), prizeNet: Math.round(prizeNet) };
}

export function sellGoods(G, st, g, q, lotId = null) {
  const me = st.me;
  const i = me.at;
  canTrade(G, st, i);
  q = Math.floor(Number(q) || 0);
  if (q <= 0) throw new Error('how many?');
  if (!G.market.ports[i].base[g]) throw new Error('nobody buys that here');
  const plan = sellPlan(G, st, g, q, lotId, i);
  if (!plan.n) throw new Error(me.hold.some((l) => l.g === g) ? 'this harbour will not buy that prize' : 'none in the hold');
  const port = G.world.ports[i].id;
  let elsewhere = false;
  let fromPrize = false;
  for (const t of plan.take) {
    if (t.lot.prize) { fromPrize = true; if (t.lot.from !== port) elsewhere = true; }
    if (!t.lot.prize) t.lot.cost = r2(t.lot.cost * (t.lot.q - t.q) / t.lot.q);
    t.lot.q -= t.q;
  }
  me.hold = me.hold.filter((l) => l.q > 0);
  moved(G, st, i, g, -plan.n, plan.ctx);
  // your own goods' proceeds are yours; a prize's go to the crew's shares like any prize
  const own = plan.net - plan.prizeNet;
  me.ducats += own;
  C.book(st, 'goods_sold', own);
  if (plan.prizeNet > 0) C.book(st, 'memo_court', -plan.court);
  let mine = own;
  let parte = null;
  if (plan.prizeNet > 0) { parte = C.share(G, st, plan.prizeNet, 'prize_goods', C.rules2(st) ? (plan.take.find((t) => t.lot.prize)?.lot.bk || 0) : undefined); const x = parte.mine; mine += x; me.stats.prize_income = (me.stats.prize_income || 0) + x; }
  const profit = own - plan.cost;
  const S = me.stats;
  S.trade_sold = (S.trade_sold || 0) + own;
  S.trade_profit = (S.trade_profit || 0) + profit;
  S.customs = (S.customs || 0) + plan.duty;
  if (plan.prizeNet > 0) S.prize_goods = (S.prize_goods || 0) + plan.prizeNet;
  if (profit > 0) me.renown += profit * G.params.renown_trade;
  // war goods to the other side: a crime under your own side's law, and it gets about
  let contraband = false;
  if (isWarGood(G, g) && contrabandAt(G, st, i)) {
    contraband = true;
    const P = G.params;
    C.addRep(G, st, me.patron, -P.rep_contraband);
    const guardians = sideFaith(G, st) === 'christian' ? ['papacy', 'hospitallers'] : ['ottoman'];
    for (const p of guardians) if (p !== me.patron) C.addRep(G, st, p, -P.rep_contraband / 2);
    S.contraband = (S.contraband || 0) + plan.gross;
    me.suspect = st.days;
  }
  remember(G, st, i);
  C.note(st, 'sold-goods', { g, q: plan.n, net: plan.net, mine: Math.round(mine), profit: Math.round(profit), port, prize: fromPrize, elsewhere, free: plan.ctx.free, contraband,
    ...(parte ? { court: plan.court, owner: parte.owner, backers: parte.backers, crew: parte.crew, captain: parte.captain, part: parte.part, parts: parte.parts } : {}) });
}

/** A group in a prize's cargo ("spice") is landed as its most traded good (pepper). */
export function representative(G, g) {
  if (G.world.goods[g]) return g;
  const list = Object.values(G.world.goods).filter((x) => x.group === g).sort((a, b) => b.depth - a.depth || (a.id < b.id ? -1 : 1));
  return list.length ? list[0].id : null;
}

/** Moves a prize's cargo into the fleet's hold, as much as fits; the rest stays in the prize. */
export function unloadPrize(G, st, id, quiet = false) {
  const me = st.me;
  const prize = me.prizes.find((p) => p.id === id);
  if (!prize) throw new Error('no such prize');
  if (prize.goods) throw new Error('goods found in a search are sold as they are');
  const port = me.at !== null ? G.world.ports[me.at].id : null;
  let moved = 0;
  for (const [k, tons] of Object.entries(prize.cargo || {})) {
    const g = representative(G, k);
    if (!g || tons <= 0) continue;
    const kg = G.world.goods[g].kg;
    const units = Math.floor((tons * 1000) / kg + 1e-9);
    const fit = Math.min(units, Math.floor((holdFree(G, st) * 1000) / kg + 1e-9));
    if (fit <= 0) continue;
    const lot = me.hold.find((l) => l.prize && l.g === g && l.power === prize.power && l.law === prize.law && l.from === port && (l.bk || 0) === (prize.bk || 0));
    if (lot) lot.q += fit;
    else me.hold.push({ id: me.lotId++, g, q: fit, cost: 0, prize: true, power: prize.power, law: prize.law, from: port, d: st.days, ...(prize.bk ? { bk: prize.bk } : {}) });
    const left = Math.round((tons - (fit * kg) / 1000) * 10) / 10;
    if (left > 0) prize.cargo[k] = left; else delete prize.cargo[k];
    moved += fit;
  }
  if (!moved && !quiet) throw new Error('no room in the hold');
  if (moved) C.note(st, 'unloaded', { type: prize.type, power: prize.power });
  return moved;
}

/** A patrol's search of your hold for war goods bound for the other side. */
export function searchApplies(G, st, e) {
  const me = st.me;
  if (!me.voyage || !(me.hold || []).some((l) => isWarGood(G, l.g) && l.q > 0)) return false;
  const pw = G.world.powers[e.power];
  if (!pw || e.hostile) return false;
  if (!(e.kind === 'patrol' || (e.kind === 'corsair' && pw.kind === 'order'))) return false;
  const dest = me.voyage.path[me.voyage.path.length - 1];
  const owner = st.owners[G.world.ports[dest].id];
  return (G.world.powers[owner]?.faith || 'christian') !== pw.faith;
}

/** The search: war goods found are confiscated, and your name suffers. Returns what was found. */
export function search(G, st, e, rand) {
  const me = st.me;
  const P = G.params;
  const suspect = me.suspect !== undefined && st.days - me.suspect < 180;
  const found = rand(st) < Math.min(0.95, P.search_find + (suspect ? 0.2 : 0));
  if (!found) { C.note(st, 'search-clean', { power: e.power }); return 0; }
  let value = 0;
  for (const l of me.hold) {
    if (!isWarGood(G, l.g)) continue;
    value += l.prize ? 0 : l.cost;
    l.q = 0;
  }
  me.hold = me.hold.filter((l) => l.q > 0);
  C.addRep(G, st, e.power, -P.rep_contraband);
  if (me.patron && me.patron !== e.power) C.addRep(G, st, me.patron, -P.rep_contraband / 2);
  me.stats.confiscated = (me.stats.confiscated || 0) + Math.round(value);
  me.suspect = st.days;
  C.note(st, 'contraband-seized', { power: e.power, value: Math.round(value) });
  return value;
}

/** What the hold would fetch here, and at a port you remember (for the margin), for your own goods. */
export function holdValueAt(G, st, i, known = null) {
  let v = 0;
  let n = 0;
  for (const l of st.me.hold) {
    let u;
    if (known) { const k = known.p[l.g]; if (!k) continue; u = k[1] * (1 - (known.c || 0)); }
    else {
      const q = quote(G, st, i, l.g, l.q, 'sell');
      if (q === null) continue;
      u = q * (1 - customsRate(G, st, i));
    }
    v += u * l.q;
    n++;
  }
  return { value: Math.round(v), lots: n };
}
