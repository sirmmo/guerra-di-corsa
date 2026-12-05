// A bot captain for the simulator and the tests: it plays a career through the same commands
// as the player, auto-resolving every battle. It sells its prizes where it may, releases its
// prisoners, pays and feeds its crews, repairs, buys bigger ships as its rank allows, and cruises
// the seas where its licence finds lawful prey. Deterministic: its own choices come from the
// state's generator, so a seed gives one career.
import * as C from './campaign.js';
import * as M from './market.js';
import { seedFrom, rand as draw, randInt as drawInt } from '../vendor/shared/rng.js';

// The bot's own dice, never the game's: a replay of its commands must not depend on its thinking.
const dice = (st) => ({ rng: seedFrom(`bot|${st.seed}|${st.days}|${st.cmds}`) });
const rand = (st) => draw(st.bot || (st.bot = dice(st)));
const randInt = (st, n) => drawInt(st.bot || (st.bot = dice(st)), n);

const UPGRADE = ['fusta', 'galeotta', 'galea', 'lanterna'];
const HOLDS = ['tartana', 'polacca', 'nave', 'bertone', 'galeone'];

// Styles: {} the raider (the yardstick of docs/BALANCE.md: it never trades); { trade: 'trader' }
// a merchant captain who sails roundships, never attacks a merchant and lives on his margins;
// { trade: 'mixed' } the trader-privateer: a raider who lands his prizes' cargoes where they fetch
// most and fills his empty hold with goods for the port he cruises to. Neither carries war goods
// to the other side (`smuggler: true` would); `noBuy: true` keeps a mixed captain from buying goods.

/** The bot's next command for a state, or null when the game is over. */
export function botCommand(G, real, style = {}) {
  const st = { ...real, bot: dice(real) };
  const me = st.me;
  if (st.over) return null;
  if (st.decision) {
    const d = st.decision;
    const opts = d.src === 'timeline' ? G.timeline.find((e) => e.id === d.id).options : G.events.find((e) => e.name === d.id).options;
    const w = opts.map((o) => Math.max(0.01, o.ai));
    let r = rand(st) * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < opts.length; i++) { r -= w[i]; if (r <= 0) return { t: 'decide', option: opts[i].id }; }
    return { t: 'decide', option: opts[0].id };
  }
  if (st.battle) return { t: 'battle', orders: [], auto: true };
  if (st.encounter) {
    const e = st.encounter;
    const ratio = e.ours / Math.max(1, e.strength);
    if (style.trade === 'trader') {
      if (e.hostile) return ratio > (style.bold ?? 1.6) ? { t: 'attack' } : { t: 'evade' };
      return { t: 'pass' };
    }
    if (e.hostile) return ratio > (style.bold ?? 1.3) ? { t: 'attack' } : { t: 'evade' };
    if (e.law === 'lawful' && ratio > (style.prey ?? 0.9)) return { t: 'attack' };
    if (e.law === 'contested' && ratio > 1.6 && style.contested) return { t: 'attack' };
    if (e.law === 'piracy' && style.pirate && ratio > 1.5) return { t: 'attack' };
    if (e.kind === 'convoy' && me.patron && (e.power === me.patron || e.rel === 'friend') && rand(st) < 0.3) return { t: 'escort' };
    if ((e.kind === 'merchant') && e.law !== 'lawful' && me.patron && style.hail !== 0 && rand(st) < 0.25) return { t: 'hail' };
    return { t: 'pass' };
  }
  if (me.at === null) return { t: 'advance', n: 30 };
  // in harbour
  const i = me.at;
  if (style.trade) {
    const cmd = tradeInPort(G, st, style);
    if (cmd) return cmd;
  }
  for (const p of me.prizes) {
    const s = C.prizeSale(G, st, p);
    if (s.ok) return { t: 'sell-prize', id: p.id };
  }
  if (C.prisonersCount(st) > 0) return { t: 'release' };
  if (me.wagesOwed > 0 && me.ducats > me.wagesOwed) return { t: 'pay' };
  if (me.fleet.length === 0) return { t: 'retire' };
  // rules 2: fit out in spring, with backers when the purse is thin; the patron's service if it pays
  const m = C.today(st).month;
  const winter = m >= 11 || m <= 2;
  const r2 = C.rules2(st);
  if (r2 && me.laidUp && !winter) return { t: 'fit-out', backers: wantBackers(G, st, style) };
  if (r2 && !me.laidUp && !me.service && !me.backers && style.serve !== 0 && me.patron && G.world.powers[me.patron].stipend
    && C.ownerOf(G, st, i) === me.patron && me.fleet.some((s) => G.ships[s.type].class === 'galley') && !(style.trade === 'trader')) return { t: 'serve' };
  // the captain sails in the strongest ship (taken with her, he loses the fleet)
  const strongest = me.fleet.reduce((b, s) => (C.shipStrength(G, s.type, s) > C.shipStrength(G, b.type, b) ? s : b), me.fleet[0]);
  if (style.flag !== 0 && strongest && strongest !== me.fleet[0] && G.ships[strongest.type].class === G.ships[me.fleet[0].type].class) return { t: 'flag', id: strongest.id };
  const rc = C.repairCost(G, st);
  const worst = Math.min(...me.fleet.map((s) => s.hull / G.ships[s.type].hull));
  if (rc > 0 && worst < 0.8 && rc < me.ducats * 0.6) return { t: 'repair' };
  // a better ship, if the rank allows and the purse is deep
  const rank = G.ranks[C.rankOf(G, st)];
  if (style.trade === 'trader' && G.portInfo[i].arsenal) {
    const cmd = traderShips(G, st, rank);
    if (cmd) return cmd;
  } else if (G.portInfo[i].arsenal && me.patron === C.ownerOf(G, st, i)) {
    const best = UPGRADE.filter((ty) => rank.types.includes(ty)).pop();
    const have = me.fleet.map((s) => UPGRADE.indexOf(s.type));
    if (best && UPGRADE.indexOf(best) > Math.max(...have) && me.ducats > G.ships[best].price * (style.buyAt ?? 1.6)) {
      if (me.fleet.length < rank.ships) return { t: 'buy', type: best };
      const weakest = me.fleet.slice(1).sort((a, b) => G.ships[a.type].price - G.ships[b.type].price)[0];
      if (weakest) return { t: 'sell-ship', id: weakest.id };
    }
    if (me.fleet.length < rank.ships && me.fleet.length < (style.maxShips ?? 3) && me.ducats > (style.secondAt ?? 9000)) {
      const second = UPGRADE.filter((ty) => rank.types.includes(ty) && G.ships[ty].price < me.ducats * 0.3).pop();
      if (second) return { t: 'buy', type: second };
    }
  }
  const gaps = C.crewGaps(G, st);
  const need = gaps.sailors + gaps.soldiers + gaps.rowers;
  if (!me.laidUp && need > 0 && need * G.params.hire_cost < me.ducats * 0.5) return { t: 'hire', ...gaps };
  const men = C.men(st);
  if (!me.laidUp && me.food < men * 15 && C.provisionCost(G, st, 20) < me.ducats) return { t: 'provision', days: 20 };
  // a licence, if it has none and its reputation allows
  if (!me.patron) {
    const owner = C.ownerOf(G, st, i);
    const p = G.world.powers[owner];
    if (p?.patente && (me.rep[owner] ?? 0) >= G.params.rep_patente && (!p.patente_from || st.year >= p.patente_from) && (!p.patente_until || st.year < p.patente_until)) return { t: 'patente', power: owner };
  }
  // winter: stay in harbour (rules 2: laid up, the crews paid off until spring)
  const galleys = me.fleet.some((s) => G.ships[s.type].class === 'galley');
  if (winter && style.winter !== false && (galleys || !style.trade)) {
    if (r2 && !me.laidUp && style.layup !== 0) return { t: 'lay-up' };
    return { t: 'wait', days: 14 };
  }
  if (me.laidUp) return { t: 'wait', days: 7 };
  if (me.food < men * 8) return { t: 'wait', days: 10 };
  // a cruise: towards a port where lawful prey sails, or home when there are prizes to sell
  const home = C.homePort(G, st);
  if (me.prizes.length && home !== i && C.portOpen(G, st, home)) return { t: 'sail', to: G.world.ports[home].id };
  if (style.trade) {
    const cmd = tradeVoyage(G, st, style);
    if (cmd) return cmd;
    if (style.trade === 'trader') return { t: 'wait', days: 7 };
  }
  const target = style.trade ? mixedTarget(G, st) : cruiseTarget(G, st);
  if (target !== null && target !== i) return { t: 'sail', to: G.world.ports[target].id };
  return { t: 'wait', days: 7 };
}

// ------------------------------------------------------------------------------- the bot's trade

const MAX_KM = 1600;

/** The trader-privateer's next cruising port: the raider's choice, the same all day long. */
function mixedTarget(G, st) {
  return cruiseTarget(G, { ...st, bot: { rng: seedFrom(`bot|${st.seed}|${st.days}|cruise`) } });
}

/** What a day of the fleet costs: rations and wages (the sailors' too, on a merchant voyage). */
function dayCost(G, st) {
  const P = G.params;
  const wages = st.me.fleet.reduce((w, s) => w + s.rowers * P.wage_rower + s.sailors * P.wage_sailor, 0) / 30;
  return C.men(st) * P.ration + wages;
}

function kmDay(G, st) {
  return Math.min(...st.me.fleet.map((s) => { const d = G.ships[s.type]; return d.class === 'galley' ? G.params.km_galley * (d.oar_cruise / 3.6) : G.params.km_ship * (d.sail_max / 7); }));
}

/** The ports the bot may sail to, with their distance. */
function destinations(G, st, only = null) {
  const i = st.me.at;
  const out = [];
  G.world.ports.forEach((p, j) => {
    if (only !== null && j !== only) return;
    if (j === i || !G.market.ports[j].kind || !C.portOpen(G, st, j)) return;
    const km = G.market.km[i][j];
    if (km > MAX_KM) return;
    out.push({ j, km, ctx: M.portCtx(G, st, j) });
  });
  return out;
}

/** What a unit of a good would fetch at a port (a merchant's letters: the normal price, not today's). */
function estSell(G, st, d, g, q) {
  const n = M.normalPrice(G, st, d.j, g, d.ctx);
  if (n === null) return null;
  const P = G.params;
  const move = (P.market_impact * q) / (2 * G.world.goods[g].depth * d.ctx.depth * P.market_depth);
  return n * (1 + M.impactNow(G, st, d.j, g)) * (1 - P.market_spread / 2) * Math.max(0.4, 1 - move) * (1 - d.ctx.customs - P.market_brokerage);
}

/** The best cargo to buy here and where to take it: { g, q, dest, profit } or null. */
export function bestTrade(G, st, style = {}) {
  const me = st.me;
  const i = me.at;
  const free = M.holdFree(G, st);
  if (free < 1 || !G.market.ports[i].kind) return null;
  const owner = C.ownerOf(G, st, i);
  if ((me.rep[owner] ?? 0) < G.params.rep_market) return null;
  const purse = me.ducats - (style.reserve ?? 400) - C.provisionCost(G, st, 25);
  if (purse < 50) return null;
  const dests = destinations(G, st, style.only ?? null);
  const here = M.portCtx(G, st, i);
  let best = null;
  for (const g of here.M.goods) {
    if (M.isWarGood(G, g) && M.exportBanned(G, st, i)) continue;
    const kg = G.world.goods[g].kg;
    const unit0 = M.quote(G, st, i, g, 1, 'buy', here) * (1 + here.customs / 2 + G.params.market_brokerage);
    let q = Math.floor(Math.min((free * 1000) / kg, purse / unit0));
    if (q < 1) continue;
    for (const d of dests) {
      if (M.isWarGood(G, g) && !style.smuggler && (G.world.powers[d.ctx.owner]?.faith || 'christian') !== M.sideFaith(G, st)) continue;
      if (G.market.ports[d.j].base[g] === undefined) continue;
      // try the whole lot, then smaller ones as the slippage eats the margin
      for (let k = 0; k < 4 && q >= 1; k++) {
        const qq = Math.max(1, Math.floor(q / (1 << k)));
        const buy = M.quote(G, st, i, g, qq, 'buy', here) * (1 + here.customs / 2 + G.params.market_brokerage);
        const sell = estSell(G, st, d, g, qq);
        if (sell === null) break;
        const days = d.km / kmDay(G, st) + 2;
        const profit = qq * (sell - buy) - days * dayCost(G, st) * 0.5;
        if (sell > buy * (1 + (style.margin ?? 0.1)) && (!best || profit > best.profit)) best = { g, q: qq, dest: d.j, profit };
      }
    }
  }
  return best && best.profit > (style.minProfit ?? 60) ? best : null;
}

/** Where the goods in the hold fetch most, after the voyage's cost. */
function bestMarketForHold(G, st, style) {
  const me = st.me;
  let best = null;
  for (const d of destinations(G, st, style.only ?? null)) {
    let v = 0;
    for (const l of me.hold) {
      if (l.prize && !M.lotTerms(G, st, l, d.j).ok) continue;
      if (M.isWarGood(G, l.g) && !style.smuggler && (G.world.powers[d.ctx.owner]?.faith || 'christian') !== M.sideFaith(G, st)) continue;
      const u = estSell(G, st, d, l.g, l.q);
      if (u !== null) v += u * l.q * (l.prize ? 1 - M.lotTerms(G, st, l, d.j).cut : 1);
    }
    const days = d.km / kmDay(G, st) + 2;
    const net = v - days * dayCost(G, st);
    if (!best || net > best.net) best = { j: d.j, net, v };
  }
  return best;
}

/** In port: sell what is worth selling here, land prizes' cargoes, buy a cargo. */
function tradeInPort(G, st, style) {
  const me = st.me;
  const i = me.at;
  if (!G.market.ports[i].kind) return null;
  const owner = C.ownerOf(G, st, i);
  if ((me.rep[owner] ?? 0) < G.params.rep_market) return null;
  // land the prizes' cargoes, to sell them where they fetch most (the hull is sold where it is)
  // (only when the court will not buy the prize here, or this market pays clearly more for her goods)
  if (style.trade === 'mixed') {
    const d = { j: i, ctx: M.portCtx(G, st, i) };
    for (const p of me.prizes) {
      if (p.goods || !Object.keys(p.cargo || {}).length || M.holdFree(G, st) < 1) continue;
      const left = M.holdFree(G, st);
      const fits = Object.entries(p.cargo).some(([k, t]) => { const g = M.representative(G, k); return g && t > 0 && (G.world.goods[g].kg / 1000) <= left; });
      if (!fits) continue;
      const court = C.prizeSale(G, st, p);
      if (!court.ok) return { t: 'unload', id: p.id };
      let market = 0; let atCourt = 0;
      const terms = M.lotTerms(G, st, { prize: true, power: p.power, law: p.law }, i);
      for (const [k, tons] of Object.entries(p.cargo)) {
        const g = M.representative(G, k);
        const q = Math.floor((tons * 1000) / G.world.goods[g].kg);
        const u = G.market.ports[i].base[g] !== undefined ? estSell(G, st, d, g, q) : null;
        if (u !== null) market += u * q * (1 - terms.cut);
        atCourt += tons * C.goodPerTon(G, st, k, G.portInfo[i].market ? G.world.ports[i].id : null) * (1 - court.cut);
      }
      if (terms.ok && market > atCourt * 1.1) return { t: 'unload', id: p.id };
    }
  }
  // sell: here, if no other port within reach is clearly better
  const here = bestMarketForHold(G, st, style);
  for (const l of me.hold) {
    if (G.market.ports[i].base[l.g] === undefined) continue;
    const plan = M.sellPlan(G, st, l.g, l.q, l.id, i);
    if (!plan.n) continue;
    if (M.isWarGood(G, l.g) && !style.smuggler && M.contrabandAt(G, st, i)) continue;
    const cost = l.prize ? 0 : l.cost;
    const unitHere = plan.net / plan.n;
    let elsewhere = 0;
    if (here) {
      const d = { j: here.j, ctx: M.portCtx(G, st, here.j) };
      const u = estSell(G, st, d, l.g, l.q);
      elsewhere = u === null ? 0 : u * (l.prize ? 1 - M.lotTerms(G, st, l, here.j).cut : 1);
    }
    const old = st.days - (l.d ?? st.days) > 120;
    if (old || plan.net >= cost * 1.03 && unitHere >= elsewhere * 0.9 || l.prize && unitHere >= elsewhere * 0.85) return { t: 'sell-goods', good: l.g, q: l.q, lot: l.id };
  }
  // buy: only with a sound plan, and only goods for one destination at a time
  const m = C.today(st).month;
  if ((m >= 11 || m <= 2) && style.winter !== false && me.fleet.some((s) => G.ships[s.type].class === 'galley')) return null;
  // the trader-privateer buys only for the port he cruises to
  const plan = style.noBuy ? null : bestTrade(G, st, style.trade === 'mixed' ? { ...style, only: mixedTarget(G, st) ?? -1 } : style);
  if (plan) {
    const dest = me.hold.length ? bestMarketForHold(G, st, style) : null;
    if (!dest || dest.j === plan.dest) return { t: 'buy-goods', good: plan.g, q: plan.q };
  }
  return null;
}

/** At sea with a cargo: the port where the hold fetches most; empty: the best buy's port. */
function tradeVoyage(G, st, style) {
  const me = st.me;
  if (me.hold.length) {
    const d = bestMarketForHold(G, st, style);
    if (style.trade === 'mixed') {
      // a detour from the cruise only when the hold is worth it
      const T = mixedTarget(G, st);
      const atT = T === null ? null : bestMarketForHold(G, st, { ...style, only: T });
      if (d && d.j !== me.at && (!atT || d.net > atT.net * 1.25 + 500)) return { t: 'sail', to: G.world.ports[d.j].id };
      return null;
    }
    if (d && d.j !== me.at) return { t: 'sail', to: G.world.ports[d.j].id };
  }
  if (style.trade !== 'trader') return null;
  // nothing worth buying here: go where the markets are deep and wait for prices to move
  const order = ['venezia', 'genova', 'livorno', 'napoli', 'messina', 'marsiglia', 'barcellona', 'costantinopoli', 'alessandria', 'smirne', 'algeri', 'tunisi', 'valletta', 'ragusa'];
  const cands = order.map((id) => G.world.portIdx[id]).filter((j) => j !== undefined && j !== me.at && C.portOpen(G, st, j) && G.market.km[me.at][j] <= MAX_KM);
  if (!cands.length) return null;
  const j = cands[(st.days + me.at) % cands.length];
  return { t: 'sail', to: G.world.ports[j].id };
}

/** A merchant's fleet: roundships for the hold; the galley sold once a roundship sails. */
function traderShips(G, st, rank) {
  const me = st.me;
  const owner = C.ownerOf(G, st, me.at);
  const factor = me.patron === owner ? 1 : 1.25;
  const have = me.fleet.map((s) => s.type);
  const best = HOLDS.filter((ty) => rank.types.includes(ty) && G.ships[ty].price * factor * 1.15 < me.ducats).pop();
  const bestHave = Math.max(-1, ...have.map((ty) => HOLDS.indexOf(ty)));
  if (best && HOLDS.indexOf(best) > bestHave && !me.hold.length) {
    if (me.fleet.length < rank.ships) return { t: 'buy', type: best };
    const weakest = me.fleet.slice().sort((a, b) => G.ships[a.type].price - G.ships[b.type].price)[0];
    if (weakest && me.fleet.length > 1) return { t: 'sell-ship', id: weakest.id };
  }
  // a galley costs wages and carries little: once a roundship sails, the galley goes
  if (bestHave >= 0 && !me.hold.length) {
    const galley = me.fleet.find((s) => G.ships[s.type].class === 'galley');
    if (galley && me.fleet.length > 1) return { t: 'sell-ship', id: galley.id };
  }
  return null;
}

/** A port within reach in a sea where the licence's prey sails. */
function cruiseTarget(G, st) {
  const me = st.me;
  const prey = new Set();
  for (const tr of G.traffic) {
    if ((tr.from && st.year < tr.from) || (tr.until && st.year >= tr.until)) continue;
    if (tr.kind !== 'merchant' && tr.kind !== 'convoy') continue;
    if (C.lawfulness(G, st, tr.power) === 'lawful') for (const s of tr.seas) prey.add(s);
  }
  const here = G.world.ports[me.at];
  const cands = [];
  G.world.ports.forEach((p, i) => {
    if (i === me.at || !C.portOpen(G, st, i)) return;
    const d = approxKm(here, p);
    if (d > 900 || d < 120) return;
    const w = (prey.has(p.sea) ? 4 : 0.5) / (1 + d / 400);
    cands.push([i, w]);
  });
  if (!cands.length) return null;
  const total = cands.reduce((s, c) => s + c[1], 0);
  let r = rand(st) * total;
  for (const [i, w] of cands) { r -= w; if (r <= 0) return i; }
  return cands[randInt(st, cands.length)][0];
}

function approxKm(a, b) {
  const dx = (a.lon - b.lon) * 111 * 0.78;
  const dy = (a.lat - b.lat) * 111;
  return Math.sqrt(dx * dx + dy * dy);
}

/** What a season (seven months) of the fleet in commission costs: wages and victuals (rules 2). */
export function seasonCost(G, st, months = 7) {
  const P = G.params;
  let c = 0;
  for (const s of st.me.fleet) {
    const d = G.ships[s.type];
    c += d.rowers * P.wage_rower_parte + (d.sailors + d.soldiers + d.rowers) * P.ration * 30;
  }
  return Math.round(c * months);
}

/** Fit out with backers? Never, always, or (by default) when the purse would not see out a season. */
function wantBackers(G, st, style) {
  if (style.backers === 0) return false;
  if (style.backers === 1) return C.backersHere(G, st);
  if (st.me.service || (st.me.patron && G.world.powers[st.me.patron].stipend && style.serve !== 0)) return false;
  return C.backersHere(G, st) && st.me.ducats < seasonCost(G, st) && C.backersTrust(G, st) > 0.5;
}

/** Plays a career with the bot for `years` (or to the end); returns the state and the log. */
export function playCareer(G, opts, years = 5, style = {}, watch = null) {
  const st = C.newGame(G, opts);
  const log = [];
  const until = st.year + years;
  let guard = 0;
  while (!st.over && st.year < until && guard++ < 20000) {
    if (watch) watch(st);
    const cmd = botCommand(G, st, style);
    if (!cmd) break;
    try {
      C.apply(G, st, cmd);
      log.push(cmd);
    } catch (e) {
      // a command the state refused: wait a day instead (and log that)
      const alt = st.me.at !== null ? { t: 'wait', days: 1 } : { t: 'advance' };
      if (st.encounter) { C.apply(G, st, { t: 'evade' }); log.push({ t: 'evade' }); continue; }
      C.apply(G, st, alt);
      log.push(alt);
    }
  }
  return { st, log };
}
