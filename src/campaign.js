// The campaign: a captain's career, day by day, deterministic from a seed and a log of commands.
// `newGame(G, opts)` makes the state; `apply(G, st, cmd)` carries out one command (the player's
// or a bot's); `replay(G, opts, log)` rebuilds a game from its log, and `fingerprint(st)` says
// whether two runs agree. Every draw comes from the state's own generator (st.rng); time, the
// history, prices, reputations and the battles (src/battle.js, replayed from their orders) all
// follow from the seed and the commands. The state is plain JSON: saving is JSON.stringify.
//
// Commands: { t: 'advance' } (a day passes), { t: 'sail', to }, { t: 'wait', days },
// encounters: { t: 'attack' } then { t: 'battle', orders, auto }, { t: 'evade' }, { t: 'hail' },
// { t: 'escort' }, { t: 'pass' }; in port: { t: 'provision', days }, { t: 'hire', sailors, soldiers, rowers },
// { t: 'repair' }, { t: 'buy', type }, { t: 'sell-ship', id }, { t: 'sell-prize', id },
// { t: 'ransom-prize', id }, { t: 'keep-prize', id }, { t: 'release' }, { t: 'patente', power },
// { t: 'resign' }, { t: 'pay' }; { t: 'decide', option }; { t: 'retire' }; the market (src/market.js):
// { t: 'buy-goods', good, q }, { t: 'sell-goods', good, q, lot }, { t: 'unload', id } (a prize's cargo
// into the hold). The economy of rules 2 (`st.rules`; docs/RULES.md, "Shares, backers and the
// winter"): { t: 'lay-up' }, { t: 'fit-out', backers }, { t: 'backers' }, { t: 'serve' }; and
// { t: 'flag', id } (hoist your flag in another ship of the fleet).
//
// Rules: a save records the economy it was played under (`opts.rules`). Rules 1 is the economy of
// 0.1 and of the market (the rowers on monthly wages all year, no laying up, no backers); rules 2
// adds the share system, laying up, backers and the patron's stipend. A save without `rules` is a
// rules-1 save (`loadSave`), and replays exactly as it was played.
import { seedFrom, rand, randInt, weighted } from '../vendor/shared/rng.js';
import { fingerprint as fp } from '../vendor/shared/fingerprint.js';
import { newState as gbNew, addUnit, step as gbStep } from '../vendor/shared/glassbox.js';
import { relation, isEnemy, shortestPath, legOf } from './world.js';
import { compare } from './effects.js';
import { runBattle } from './battle.js';
import { dateOfDay } from './load.js';
import * as M from './market.js';

export const fingerprint = fp;
/** The economy new careers are played under (see the header). */
export const RULES = 2;
export const rules2 = (st) => (st.rules ?? 1) >= 2;

/**
 * A save ({ opts, log }) ready to replay: one without a ruleset was made before rules 2 and keeps
 * the old economy. Returns a copy; the caller replays it with `replay(G, s.opts, s.log)`.
 */
export function loadSave(save) {
  const opts = { ...save.opts };
  if (opts.rules == null) opts.rules = 1;
  return { ...save, opts };
}
const YEAR = 365;
const clampRep = (x) => Math.max(-100, Math.min(100, x));

// ------------------------------------------------------------------------------- setup

/**
 * A new game. opts: { seed, year (a start's year), patron (a power, or null), chance (a history of
 * chance), name, ship (override the start's ship) }.
 */
export function newGame(G, opts) {
  // the start of that year, or the last one before it (its harbour and ship)
  const year = opts.year ?? G.starts[0].year;
  const start = G.starts.find((s) => s.year === year) || [...G.starts].reverse().find((s) => s.year <= year) || G.starts[0];
  const st = {
    v: 1, rules: opts.rules ?? RULES, seed: String(opts.seed ?? 1), rng: seedFrom(`corsa|${opts.seed ?? 1}`), chance: !!opts.chance,
    startYear: year, year, day: 90, days: 0, name: opts.name || null,
    owners: { ...G.world.owners1509 }, free: {}, closed: {}, plague: {}, wars: {}, mods: [], fired: {}, cooldown: {}, vars: {},
    order: [], gb: null, decision: null, encounter: null, battle: null, escort: null, log: [], over: null, cmds: 0,
    me: null,
  };
  // The history before the start leaves its lasting marks; the rest is the game's future.
  for (const e of G.timeline) {
    if (e.year < year || (e.year === year && e.day < st.day)) {
      for (const f of e.effects) if (['owner', 'war', 'peace', 'free', 'revoke'].includes(f.t) || (f.t === 'close' && f.months == null)) applyEffect(G, st, f, { year: e.year });
    } else st.order.push({ id: e.id, year: e.year, day: e.day });
  }
  if (st.chance) shuffleHistory(G, st);
  // GlassBox on the ports.
  st.gb = gbNew(G.gb, G.world.ports.length, 1);
  G.portInfo.forEach((info, i) => {
    for (const u of info.units || []) { const d = G.gb.unit(u); if (d !== null) addUnit(G.gb, st.gb, d, i, 0); }
  });
  for (let k = 0; k < 20; k++) gbStep(G.gb, G.world.graph, st.gb);

  let port = G.world.portIdx[start.port];
  if (!portExists(G, st, port)) port = G.world.portIdx.ragusa;
  const patron = opts.patron && G.world.powers[opts.patron]?.patente ? opts.patron : null;
  const rep = {};
  for (const p of Object.keys(G.world.powers)) rep[p] = 0;
  if (patron) rep[patron] = 15;
  st.me = {
    patron, ducats: G.game.money.start, renown: 0, rep, morale: G.params.morale_start,
    fleet: [], prisoners: {}, prizes: [], at: port, voyage: null, food: 0, water: 0,
    wagesOwed: 0, lastPrize: 0, nextId: 1, captive: 0,
    stats: { prizes: 0, prizeValue: 0, battles: 0, won: 0, lost: 0, released: 0, sunk: 0, captured: 0, escorts: 0, days_at_sea: 0, piracy: 0, freed_rowers: 0 },
  };
  for (const type of [].concat(opts.ship || start.ship)) {
    const ship = addShip(G, st, type, 1);
    const d = G.ships[ship.type];
    ship.sailors = d.sailors; ship.soldiers = d.soldiers; ship.rowers = d.rowers;
  }
  st.me.food = men(st) * 20;
  st.me.water = waterCap(G, st);
  // the law a captain without a licence sails under: the faith of the shore he starts from
  st.me.faith = G.world.powers[st.owners[start.port]]?.faith || 'christian';
  M.ensureMarket(G, st);
  // the patron's home port, if the start's port is not one of its
  if (patron) {
    const home = G.world.powers[patron].home.map((h) => G.world.portIdx[h]).filter((i) => i !== undefined && st.owners[G.world.ports[i].id] === patron && portExists(G, st, i));
    if (st.owners[start.port] !== patron && home.length) st.me.at = home[0];
  }
  note(st, 'start', { port: G.world.ports[st.me.at].id, patron });
  M.remember(G, st, st.me.at);
  runHooks(G, st, 'start');
  return st;
}

function shuffleHistory(G, st) {
  const byId = Object.fromEntries(G.timeline.map((e) => [e.id, e]));
  for (const o of st.order) {
    const q0 = 1500 + Math.floor((o.year - 1500) / 25) * 25;
    o.year = Math.max(st.startYear, q0 + randInt(st, 25));
    o.day = randInt(st, YEAR);
    if (o.year === st.startYear && o.day < st.day) o.day = st.day + randInt(st, YEAR - st.day);
  }
  const at = (o) => o.year * YEAR + o.day;
  // keep chains in order: an event `after` another comes at least a month later
  for (let pass = 0; pass < 4; pass++) {
    for (const o of st.order) {
      const dep = byId[o.id].after;
      if (!dep) continue;
      const p = st.order.find((x) => x.id === dep);
      if (p && at(o) < at(p) + 30) { const t = at(p) + 30; o.year = Math.floor(t / YEAR); o.day = t % YEAR; }
    }
  }
  st.order.sort((a, b) => at(a) - at(b) || (a.id < b.id ? -1 : 1));
}

function addShip(G, st, type, hullPct = 1) {
  const d = G.ships[type];
  const s = { id: st.me.nextId++, type, name: null, hull: d.hull * hullPct, sailors: 0, soldiers: 0, rowers: 0 };
  st.me.fleet.push(s);
  return s;
}

// ------------------------------------------------------------------------------- queries

export const today = (st) => dateOfDay(st.year, st.day);
export const men = (st) => st.me.fleet.reduce((n, s) => n + s.sailors + s.soldiers + s.rowers, 0) + prisonersCount(st);
export const prisonersCount = (st) => Object.values(st.me.prisoners).reduce((a, b) => a + b, 0);
export const waterCap = (G, st) => Math.min(...st.me.fleet.map((s) => (G.ships[s.type].class === 'galley' ? G.params.water_galley : G.params.water_ship)), 60);
export const portExists = (G, st, i) => { const p = G.world.ports[i]; return (!p.from || st.year >= p.from) && (!p.until || st.year < p.until); };
export const ownerOf = (G, st, i) => st.owners[G.world.ports[i].id];

export function rankOf(G, st) {
  let r = 0;
  G.ranks.forEach((k, i) => { if (st.me.renown >= k.renown) r = i; });
  return r;
}

export function rel(G, st, a, b) { return relation(G.world, a, b, st.year, st.wars); }

/** Whether the port at index i lets you in: open, not closed by plague or an event, and its owner not hostile to you. */
export function portOpen(G, st, i) {
  if (!portExists(G, st, i)) return false;
  const id = G.world.ports[i].id;
  if (st.closed[id] !== undefined && (st.closed[id] < 0 || st.closed[id] > st.days)) return false;
  const owner = st.owners[id];
  if (st.me.rep[owner] !== undefined && st.me.rep[owner] < G.params.rep_closed) return false;
  if (st.me.patron && isEnemy(rel(G, st, st.me.patron, owner))) return false;
  return true;
}

export function isFree(G, st, i) {
  const id = G.world.ports[i].id;
  if (st.free[id]) return true;
  const f = G.portInfo[i].free;
  return typeof f === 'number' && st.year >= f;
}

/** How a prize of `power` stands under your licence: lawful, contested, piracy (or friend's: piracy too). */
export function lawfulness(G, st, power) {
  if (!st.me.patron) return 'piracy';
  const r = rel(G, st, st.me.patron, power);
  if (isEnemy(r)) return 'lawful';
  if (r === 'contested') return 'contested';
  return 'piracy';
}

function mod(st, t, key) {
  let x = 1;
  for (const m of st.mods) if (m.t === t && (m.key === key || m.key === 'all') && (m.until < 0 || m.until > st.days)) x *= m.x;
  return x;
}

const mapAt = (G, st, name, i) => { const m = G.gb.map(name); return m === null || i == null ? 0 : st.gb.maps[m][i]; };

/** Where the fleet is: its port, or the port it last left / is heading for. */
export function hereIdx(st) { return st.me.at ?? (st.me.voyage ? st.me.voyage.path[st.me.voyage.leg] : 0); }

export function seaOf(G, st) {
  const v = st.me.voyage;
  if (!v) return G.world.ports[st.me.at].sea;
  return legOf(G.world, v.path[v.leg], v.path[v.leg + 1]).sea;
}

/**
 * The books: every ducat in or out of the captain's purse, by kind (wages, provisions, repairs,
 * prize sales...), for the career (`acct`) and for the year (`books[year]`). Bookkeeping only:
 * nothing in the game reads them back. `memo` kinds (the court's cut, the crew's shares, ships
 * lost) record money that never passed through the purse.
 */
export function book(st, k, x) {
  if (!x) return;
  const me = st.me;
  const a = (me.acct ||= {});
  a[k] = Math.round(((a[k] || 0) + x) * 100) / 100;
  const y = ((me.books ||= {})[st.year] ||= {});
  y[k] = Math.round(((y[k] || 0) + x) * 100) / 100;
}

export function note(st, k, args = {}) {
  st.log.push({ y: st.year, d: st.day, k, ...args });
  if (st.log.length > 300) st.log.splice(0, st.log.length - 300);
}

// ------------------------------------------------------------------------------- effects

export function addRep(G, st, power, x) {
  if (!power || st.me.rep[power] === undefined) return;
  st.me.rep[power] = clampRep(st.me.rep[power] + x);
}

export function applyEffect(G, st, f, ctx) {
  const P = G.params;
  const until = (months) => (months == null ? -1 : st.days + Math.round(months * 30));
  switch (f.t) {
    case 'owner': st.owners[f.port] = f.power; break;
    case 'war': case 'peace': st.wars[f.a < f.b ? `${f.a}|${f.b}` : `${f.b}|${f.a}`] = { s: f.t, y: ctx.year ?? st.year }; break;
    case 'plague': st.plague[f.port] = until(f.months); { const m = G.gb.map('Plague'); if (m !== null) st.gb.maps[m][G.world.portIdx[f.port]] += 8; } break;
    case 'close': st.closed[f.port] = until(f.months); break;
    case 'open': delete st.closed[f.port]; break;
    case 'free': st.free[f.port] = true; break;
    case 'price': st.mods.push({ t: 'price', key: `${f.port}|${f.good}`, x: f.x, until: until(f.months) }); break;
    case 'traffic': case 'corsairs': st.mods.push({ t: f.t, key: f.power, x: f.x, until: until(f.months) }); break;
    case 'risk': st.mods.push({ t: 'risk', key: f.sea, x: f.x, until: until(f.months) }); break;
    case 'map': { const m = G.gb.map(f.map); if (m !== null) st.gb.maps[m][G.world.portIdx[f.port]] += f.x; break; }
    case 'rep': {
      if (!st.me) break;
      if (f.power === 'all') for (const p of Object.keys(st.me.rep)) addRep(G, st, p, f.x);
      else if (f.power === 'patron') addRep(G, st, st.me.patron, f.x);
      else if (f.power === 'here') addRep(G, st, ownerOf(G, st, hereIdx(st)), f.x);
      else addRep(G, st, f.power, f.x);
      break;
    }
    case 'revoke': if (st.me && st.me.patron === f.power) { st.me.patron = null; note(st, 'revoked', { power: f.power }); } break;
    case 'ducats': if (st.me) { const was = st.me.ducats; st.me.ducats = Math.round(f.op === 'add' ? st.me.ducats + f.x : st.me.ducats * f.x); book(st, 'events', st.me.ducats - was); } break;
    case 'renown': if (st.me) st.me.renown = Math.max(0, f.op === 'add' ? st.me.renown + f.x : st.me.renown * f.x); break;
    case 'morale': if (st.me) st.me.morale = Math.max(0, Math.min(100, f.op === 'add' ? st.me.morale + f.x : st.me.morale * f.x)); break;
    case 'hull': if (st.me) for (const s of st.me.fleet) { const d = G.ships[s.type]; s.hull = Math.max(1, Math.min(d.hull, f.op === 'add' ? s.hull + f.x * d.hull / 100 : s.hull * f.x)); } break;
    case 'crew':
      if (st.me) for (const s of st.me.fleet) for (const k of f.who === 'all' ? ['sailors', 'soldiers', 'rowers'] : [f.who]) s[k] = Math.floor(s[k] * f.x);
      break;
    case 'release': releasePrisoners(G, st, 'story'); break;
    case 'layup': if (st.me && rules2(st) && st.me.at !== null && !st.me.laidUp && st.me.fleet.length) layUp(G, st); break;
    case 'exchange': releasePrisoners(G, st, 'exchange'); break;
    case 'days': if (st.me) st.me.wait = (st.me.wait || 0) + f.n; break;
    case 'var': st.vars[f.name] = f.op === 'set' ? f.x : (st.vars[f.name] || 0) + f.x; break;
    case 'history': break;
    default: break;
  }
  void P; void ctx;
}

function quantity(G, st, q) {
  const me = st.me;
  switch (q) {
    case 'year': return st.year;
    case 'month': return today(st).month;
    case 'ducats': return me.ducats;
    case 'morale': return me.morale;
    case 'renown': return me.renown;
    case 'rank': return rankOf(G, st);
    case 'prisoners': return prisonersCount(st);
    case 'ships': return me.fleet.length;
    case 'crew': return men(st) - prisonersCount(st);
    case 'hull': return me.fleet.length ? Math.min(...me.fleet.map((s) => (100 * s.hull) / G.ships[s.type].hull)) : 0;
    case 'days': return st.days;
    case 'wages-owed': return me.wagesOwed;
    default:
      if (q.startsWith('rep.')) { const p = q.slice(4); return p === 'patron' ? (me.patron ? me.rep[me.patron] : 0) : (me.rep[p] ?? 0); }
      if (q.startsWith('var.')) return st.vars[q.slice(4)] || 0;
      if (q.startsWith('map.')) return mapAt(G, st, q.slice(4), hereIdx(st));
      return 0;
  }
}

export function test(G, st, c) {
  switch (c.t) {
    case 'not': return !test(G, st, c.c);
    case 'patron': return c.power === 'none' ? !st.me.patron : st.me.patron === c.power;
    case 'at': return st.me.at !== null && G.world.ports[st.me.at].id === c.port;
    case 'owner': return st.me.at !== null && ownerOf(G, st, st.me.at) === c.power;
    case 'atsea': return st.me.at === null;
    case 'inport': return st.me.at !== null;
    case 'armed': return !st.me.laidUp;
    case 'season': { const m = today(st).month; const winter = m >= 11 || m <= 3; return c.s === 'winter' ? winter : !winter; }
    case 'faith': return !!st.me.patron && G.world.powers[st.me.patron].faith === c.f;
    case 'chance': return rand(st) < c.p;
    case 'cmp': return compare(c.cmp, quantity(G, st, c.q), c.v);
    default: return false;
  }
}

// ------------------------------------------------------------------------------- history and story events

function fireTimeline(G, st) {
  const now = st.year * YEAR + st.day;
  while (st.order.length && st.order[0].year * YEAR + st.order[0].day <= now) {
    const o = st.order.shift();
    const e = G.timeline.find((x) => x.id === o.id);
    st.fired[e.id] = true;
    for (const f of e.effects) applyEffect(G, st, f, { event: e.id });
    note(st, 'history', { id: e.id });
    if (e.options.length && st.me && !st.decision) {
      st.decision = { src: 'timeline', id: e.id, options: e.options.map((x) => x.id) };
      return;
    }
  }
}

export function runHooks(G, st, hook) {
  if (st.decision || st.over) return;
  for (const ev of G.events) {
    if (ev.on !== hook) continue;
    if (ev.once && st.fired[`ev:${ev.name}`]) continue;
    if (ev.cooldown && st.cooldown[ev.name] !== undefined && st.days - st.cooldown[ev.name] < ev.cooldown) continue;
    if (!ev.conds.every((c) => test(G, st, c))) continue;
    st.fired[`ev:${ev.name}`] = true;
    st.cooldown[ev.name] = st.days;
    for (const f of ev.effects) applyEffect(G, st, f, { event: ev.name });
    note(st, 'event', { id: ev.name });
    if (ev.options.length) {
      st.decision = { src: 'event', id: ev.name, options: ev.options.map((o) => o.id) };
      return;
    }
  }
}

function decide(G, st, option) {
  const d = st.decision;
  if (!d) throw new Error('no decision to take');
  let opts;
  if (d.src === 'timeline') opts = G.timeline.find((e) => e.id === d.id).options;
  else opts = G.events.find((e) => e.name === d.id).options;
  const o = opts.find((x) => x.id === option);
  if (!o) throw new Error(`no option ${option}`);
  st.decision = null;
  for (const f of o.effects) applyEffect(G, st, f, { option });
  note(st, 'decided', { id: d.id, option });
  if (d.src === 'timeline') fireTimeline(G, st);
}

// ------------------------------------------------------------------------------- days

function newDay(G, st) {
  const P = G.params;
  st.days++;
  st.day++;
  if (st.day >= YEAR) { st.day = 0; st.year++; }
  if (st.year > G.lastYear) { st.over = { reason: 'end' }; note(st, 'over', { reason: 'end' }); return; }
  const me = st.me;
  // time passes in a captivity or a quarantine
  if (me.wait > 0) me.wait--;
  // GlassBox: the ports' maps
  gbStep(G.gb, G.world.graph, st.gb);
  // expiring states
  for (const [p, u] of Object.entries(st.plague)) if (u >= 0 && u <= st.days) delete st.plague[p];
  for (const [p, u] of Object.entries(st.closed)) if (u >= 0 && u <= st.days) delete st.closed[p];
  if (st.days % 30 === 0) st.mods = st.mods.filter((m) => m.until < 0 || m.until > st.days);

  // rations and water
  const n = men(st);
  if (me.at === null) {
    me.stats.days_at_sea++;
    me.food = Math.max(0, me.food - n);
    me.water = Math.max(0, me.water - 1);
    if (me.food <= 0 || me.water <= 0) { me.morale = Math.max(0, me.morale - P.morale_hungry); if (me.water <= 0) for (const s of me.fleet) s.rowers = Math.floor(s.rowers * 0.97); }
    // prisoners aboard weigh on everyone
    if (prisonersCount(st) > 0) me.morale = Math.max(0, me.morale - 0.15);
    if (me.service) me.service.seaDays++;
  } else {
    me.water = waterCap(G, st);
    // rules 2: the crew eat in harbour too, from the purse (the bill comes with the month's wages)
    if (rules2(st)) me.portMeals = (me.portMeals || 0) + n;
  }
  if (me.backers && st.days >= me.backers.until) endBackers(G, st);
  // the month: wages to the free rowers, restlessness without prizes
  if (today(st).day === 1 && rules2(st)) {
    monthBill(G, st);
    if (st.days - me.lastPrize > 30 && me.at === null && !me.laidUp) me.morale = Math.max(0, me.morale - P.morale_idle);
    if (me.at !== null) me.morale = Math.min(100, me.morale + 2);
    runHooks(G, st, 'month');
  } else if (today(st).day === 1) {
    // on a merchant voyage (goods of your own in the hold) the sailors sail for wages, not shares
    const merchant = me.hold && M.hasBoughtGoods(st);
    const wages = Math.round(me.fleet.reduce((w, s) => w + s.rowers * P.wage_rower + (merchant ? s.sailors * P.wage_sailor : 0), 0));
    book(st, 'wages', -wages);
    if (me.ducats >= wages) me.ducats -= wages;
    else { me.wagesOwed += wages - Math.max(0, me.ducats); me.ducats = Math.min(me.ducats, 0) < 0 ? me.ducats : 0; me.morale = Math.max(0, me.morale - P.morale_unpaid); note(st, 'unpaid', { owed: me.wagesOwed }); }
    if (st.days - me.lastPrize > 30 && me.at === null) me.morale = Math.max(0, me.morale - P.morale_idle);
    if (me.at !== null) me.morale = Math.min(100, me.morale + 2);
    runHooks(G, st, 'month');
  }
  // winter storms catch galleys at sea
  if (me.at === null) {
    const m = today(st).month;
    const sea = seaOf(G, st);
    const danger = (G.world.seas[sea]?.danger ?? 1) * mod(st, 'risk', sea);
    if ((m >= 11 || m <= 3) && rand(st) < P.winter_risk * danger) {
      for (const s of me.fleet) if (G.ships[s.type].class === 'galley') s.hull = Math.max(1, s.hull - P.storm_damage * G.ships[s.type].hull / 100 * (0.5 + rand(st)));
      me.morale = Math.max(0, me.morale - 5);
      note(st, 'storm', { sea });
      // a ship broken by the storm founders
      const lost = me.fleet.filter((s) => s.hull <= 2 && me.fleet.length > 1);
      for (const s of lost) { me.fleet.splice(me.fleet.indexOf(s), 1); note(st, 'foundered', { type: s.type }); book(st, 'memo_ships_lost', -shipValue(G, s)); }
      if (lost.length && me.hold?.length) { const n = M.fitHold(G, st); if (n) note(st, 'cargo-lost', { n }); }
    }
  }
  fireTimeline(G, st);
  if (!st.decision) runHooks(G, st, 'day');
}

/**
 * Rules 2, the first of the month: the wages (the free rowers', half wage on a corsair cruise and
 * full on a merchant voyage; the sailors' on a merchant voyage; the shipkeepers' of a laid-up
 * fleet), the victuals eaten in harbour, the backers' part of them, and the patron's stipend.
 */
function monthBill(G, st) {
  const P = G.params;
  const me = st.me;
  const merchant = me.hold && M.hasBoughtGoods(st);
  let wages = 0;
  for (const s of me.fleet) {
    if (me.laidUp) wages += s.sailors * P.wage_sailor;
    else wages += s.rowers * (merchant ? P.wage_rower : P.wage_rower_parte) + (merchant ? s.sailors * P.wage_sailor : 0);
  }
  wages = Math.round(wages);
  const meals = Math.round((me.portMeals || 0) * P.ration);
  me.portMeals = 0;
  // the gear wears out: oars, sails, cordage, the careening (a fifth of it laid up)
  const upkeep = Math.round(me.fleet.reduce((u, s) => u + G.ships[s.type].price * (G.ships[s.type].class === 'galley' ? P.upkeep_galley : P.upkeep_ship), 0) * (me.laidUp ? 0.2 : 1));
  book(st, 'wages', -wages);
  book(st, 'victuals_port', -meals);
  book(st, 'upkeep', -upkeep);
  // the advances paid at hiring are set against the wages
  const back = Math.min(Math.round(me.advances || 0), wages);
  if (back) { me.advances -= back; book(st, 'advances_back', back); }
  const bill = wages - back + meals + upkeep - backersPay(G, st, wages - back + meals + upkeep);
  if (me.ducats >= bill) me.ducats -= bill;
  else if (bill > 0) {
    me.wagesOwed += bill - Math.max(0, me.ducats);
    me.ducats = Math.min(me.ducats, 0);
    me.morale = Math.max(0, me.morale - P.morale_unpaid);
    note(st, 'unpaid', { owed: me.wagesOwed });
  }
  if (wages + meals + upkeep > 0) note(st, 'month-bill', { wages, meals, upkeep, advances: back, backers: wages - back + meals + upkeep - bill });
  // the patron's stipend: for galleys at sea in its service
  const sv = me.service;
  if (sv) {
    const pw = G.world.powers[sv.power];
    const atSea = sv.seaDays;
    sv.seaDays = 0;
    if (me.patron !== sv.power) { me.service = null; return; }
    if (atSea >= P.service_sea_days) {
      const cost = wages + men(st) * P.ration * atSea;
      if (rand(st) < (pw.stipend_odds ?? 1)) {
        const pay = Math.round(cost * (pw.stipend || 0));
        me.ducats += pay;
        book(st, 'stipend', pay);
        note(st, 'stipend', { power: sv.power, pay });
      } else note(st, 'stipend-late', { power: sv.power });
    }
  }
}

/** The backers' share of a cost under their contract (and its booking); the captain pays the rest. */
function backersPay(G, st, cost) {
  const b = st.me.backers;
  if (!b || cost <= 0) return 0;
  const x = Math.round(cost * b.cover);
  b.in += x;
  book(st, 'backers_paid', x);
  return x;
}

/** A cost paid from the purse (provisions, hiring, repairs): the backers pay their part. */
function spend(G, st, kind, cost, check = true) {
  const b = st.me.backers;
  const mine = cost - (b ? Math.round(cost * b.cover) : 0);
  if (check && mine > st.me.ducats) throw new Error('not enough ducats');
  book(st, kind, -cost);
  backersPay(G, st, cost);
  st.me.ducats -= mine;
  return mine;
}

/** How far backers trust a captain: what their contracts returned against what they put in. */
export function backersTrust(G, st) {
  const c = st.me.credit || { in: 0, out: 0 };
  const K = G.params.backers_trust;
  return Math.max(0.2, Math.min(1, (c.out + K) / (c.in + K)));
}

/** The terms backers offer here and now: { cover, share, months } (rules 2). */
export function backersTerms(G, st) {
  const P = G.params;
  return { cover: Math.round(P.backers_cover * backersTrust(G, st) * 100) / 100, share: P.backers_share, months: P.backers_months };
}

/** Backers are found in a harbour with a market, or in your patron's (its merchants and officers). */
export function backersHere(G, st, i = st.me.at) {
  return i !== null && (!!G.portInfo[i].market || (!!st.me.patron && ownerOf(G, st, i) === st.me.patron));
}

function startBackers(G, st) {
  const me = st.me;
  if (!rules2(st)) throw new Error('not under these articles');
  needPort(st);
  if (me.backers) throw new Error('you already sail with backers');
  if (me.service) throw new Error('in the patron\'s service the state pays, not backers');
  if (!backersHere(G, st)) throw new Error('no backers in this harbour');
  const T = backersTerms(G, st);
  me.backers = { from: st.days, until: st.days + T.months * 30, cover: T.cover, share: T.share, in: 0, out: 0, port: G.world.ports[me.at].id };
  note(st, 'backers', { cover: Math.round(T.cover * 100), share: Math.round(T.share * 100), port: G.world.ports[me.at].id });
}

/** The contract ends (a season, the lay-up, a captivity): what the backers put in and took out. */
function endBackers(G, st) {
  const me = st.me;
  const b = me.backers;
  if (!b) return;
  const c = (me.credit ||= { in: 0, out: 0, n: 0 });
  c.in += b.in; c.out += b.out; c.n++;
  me.backers = null;
  note(st, 'backers-end', { put: Math.round(b.in), took: Math.round(b.out) });
}

/** The patron's squadron service: its stipend for galleys at sea (rules 2). */
function serve(G, st) {
  const me = st.me;
  if (!rules2(st)) throw new Error('not under these articles');
  needPort(st);
  if (!me.patron) throw new Error('no licence');
  const pw = G.world.powers[me.patron];
  if (!pw.stipend) throw new Error('your patron pays no stipend');
  if (ownerOf(G, st, me.at) !== me.patron) throw new Error('ask in one of its harbours');
  if (me.laidUp) throw new Error('fit out first');
  if (me.backers) throw new Error('you sail with backers this season');
  if (me.service) throw new Error('already in its service');
  if (!me.fleet.some((s) => G.ships[s.type].class === 'galley')) throw new Error('it pays for galleys');
  me.service = { power: me.patron, from: st.days, seaDays: 0 };
  note(st, 'serve', { power: me.patron });
}

/**
 * Lay up for the winter (the disarmo): the rowers and soldiers are paid off, a few sailors stay
 * aboard as shipkeepers, the prisoners go ashore; the backers' contract and the patron's service
 * end. Nothing sails until the fleet is fitted out again (rules 2).
 */
function layUp(G, st) {
  const me = st.me;
  if (!rules2(st)) throw new Error('not under these articles');
  needPort(st);
  if (me.laidUp) throw new Error('already laid up');
  if (!me.fleet.length) throw new Error('no ships');
  if (prisonersCount(st)) releasePrisoners(G, st, 'release');
  endBackers(G, st);
  if (me.service) { note(st, 'service-end', { power: me.service.power }); me.service = null; }
  let off = 0;
  for (const s of me.fleet) {
    const keep = Math.min(s.sailors, Math.ceil(G.ships[s.type].sailors * G.params.layup_keep));
    off += s.rowers + s.soldiers + s.sailors - keep;
    s.rowers = 0; s.soldiers = 0; s.sailors = keep;
  }
  me.laidUp = { since: st.days };
  // the men paid off keep what they still owe of their advances
  if (me.advances) { book(st, 'memo_advances_lost', -Math.round(me.advances)); me.advances = 0; }
  note(st, 'laid-up', { n: off });
}

/** Fit out again: the crews hired (as far as the purse allows), alone or with backers (rules 2). */
function fitOut(G, st, withBackers) {
  const me = st.me;
  if (!rules2(st)) throw new Error('not under these articles');
  needPort(st);
  if (!me.laidUp) throw new Error('the fleet is in commission');
  if (withBackers) startBackers(G, st);
  me.laidUp = null;
  const gaps = crewGaps(G, st);
  const total = gaps.sailors + gaps.soldiers + gaps.rowers;
  const per = G.params.hire_cost * (1 - (me.backers?.cover || 0));
  const scale = total ? Math.min(1, Math.floor(Math.max(0, me.ducats) / Math.max(0.01, per)) / total) : 0;
  const want = { sailors: Math.floor(gaps.sailors * scale), soldiers: Math.floor(gaps.soldiers * scale), rowers: Math.floor(gaps.rowers * scale) };
  if (want.sailors + want.soldiers + want.rowers > 0) hire(G, st, want);
  me.morale = Math.max(me.morale, G.params.morale_start);
  note(st, 'fitted-out', { backers: !!me.backers, men: want.sailors + want.soldiers + want.rowers });
}

function sail(G, st, to) {
  const me = st.me;
  if (me.at === null) throw new Error('already at sea');
  if (me.laidUp) throw new Error('the fleet is laid up: fit it out first');
  const target = G.world.portIdx[to];
  if (target === undefined) throw new Error(`unknown port ${to}`);
  if (target === me.at) throw new Error('already there');
  if (!me.fleet.length) throw new Error('no ships');
  if (!portOpen(G, st, target)) throw new Error(`${to} is closed to you`);
  const path = shortestPath(G.world, me.at, target, (i) => !portExists(G, st, i));
  if (!path) throw new Error(`no lane to ${to}`);
  me.voyage = { path, leg: 0, km: 0 };
  me.at = null;
  note(st, 'sail', { to });
}

function fleetKmDay(G, st) {
  let km = Infinity;
  // a laden galley rows slower (a galley's hold is small, and every ton is felt at the oars)
  const loads = st.me.hold?.length ? M.shipLoads(G, st) : null;
  st.me.fleet.forEach((s, k) => {
    const d = G.ships[s.type];
    let base = d.class === 'galley' ? G.params.km_galley * (d.oar_cruise / 3.6) : G.params.km_ship * (d.sail_max / 7);
    if (loads && d.class === 'galley') base *= 1 - G.params.galley_laden * loads[k];
    km = Math.min(km, base * (0.5 + 0.5 * Math.min(1, s.hull / d.hull)));
  });
  return km * (0.75 + 0.5 * rand(st));
}

function move(G, st) {
  const me = st.me;
  const v = me.voyage;
  let km = fleetKmDay(G, st);
  while (km > 0 && v) {
    const leg = legOf(G.world, v.path[v.leg], v.path[v.leg + 1]);
    const left = leg.km - v.km;
    if (km < left) { v.km += km; km = 0; break; }
    km -= left;
    v.leg++;
    v.km = 0;
    const port = v.path[v.leg];
    if (v.leg >= v.path.length - 1) {
      arrive(G, st, port);
      return;
    }
    // a port on the way: water, if it lets you in
    if (portOpen(G, st, port)) me.water = waterCap(G, st);
  }
}

function arrive(G, st, port) {
  const me = st.me;
  me.at = port;
  me.voyage = null;
  me.water = waterCap(G, st);
  note(st, 'arrive', { port: G.world.ports[port].id });
  if (!portOpen(G, st, port)) {
    // turned away at the mole: back to the nearest open harbour
    note(st, 'turned-away', { port: G.world.ports[port].id });
  } else M.remember(G, st, port);
  // desertion in harbour when morale is low
  if (me.morale < G.params.morale_desert) {
    const share = 0.08 + 0.12 * rand(st);
    let gone = 0;
    for (const s of me.fleet) for (const k of ['sailors', 'soldiers', 'rowers']) { const x = Math.floor(s[k] * share); s[k] -= x; gone += x; }
    if (gone) note(st, 'deserters', { n: gone });
  }
  runHooks(G, st, 'port');
}

// ------------------------------------------------------------------------------- encounters

function encounterRoll(G, st) {
  const P = G.params;
  const me = st.me;
  const sea = seaOf(G, st);
  const S = G.world.seas[sea] || { corsairs: 1, danger: 1 };
  const v = me.voyage;
  const a = v.path[v.leg];
  const b = v.path[v.leg + 1];
  const traffic = mapAt(G, st, 'Traffic', a) + mapAt(G, st, 'Traffic', b);
  const corsairs = mapAt(G, st, 'Corsairs', a) + mapAt(G, st, 'Corsairs', b);
  const alarm = Math.max(mapAt(G, st, 'Alarm', a), mapAt(G, st, 'Alarm', b));
  const p = P.encounter * (0.7 + 0.3 * S.corsairs) * Math.min(1.6, 0.6 + traffic / 20);
  if (rand(st) >= p) return null;
  const list = G.traffic.filter((t) => t.seas.includes(sea) && (!t.from || st.year >= t.from) && (!t.until || st.year < t.until)
    && powerExists(G, st, t.power));
  if (!list.length) return null;
  const weights = list.map((t) => {
    let w = t.weight;
    if (t.kind === 'merchant' || t.kind === 'convoy') w *= mod(st, 'traffic', t.power) * Math.max(0.15, 1 - P.alarm_traffic * alarm) * (0.6 + traffic / 25);
    if (t.kind === 'corsair') w *= mod(st, 'corsairs', t.power) * (0.6 + corsairs / 15);
    if (t.kind === 'patrol') w *= 1 + alarm / 6;
    // nobody sails against their own patron's ships at sea as a matter of course: friends are just passing
    return Math.max(0, w);
  });
  if (weights.every((w) => w <= 0)) return null;
  const t = list[weighted(st, weights)];
  const ships = [];
  for (const [type, [lo, hi]] of Object.entries(t.ships)) {
    const n = lo + randInt(st, hi - lo + 1);
    for (let k = 0; k < n; k++) ships.push(type);
  }
  if (!ships.length) ships.push(Object.keys(t.ships)[0]);
  const cargo = {};
  let value = 0;
  if (t.cargo) {
    for (const type of ships) {
      const d = G.ships[type];
      if (d.class === 'galley' && t.kind !== 'convoy') continue;
      const tons = d.cargo * (0.45 + 0.5 * rand(st));
      for (const [g, share] of Object.entries(t.cargo)) {
        const per = goodPerTon(G, st, g, null);
        const tt = Math.round(tons * share * 10) / 10;
        if (tt <= 0) continue;
        cargo[g] = Math.round(((cargo[g] || 0) + tt) * 10) / 10;
        value += tt * per;
      }
    }
  }
  const law = lawfulness(G, st, t.power);
  const r = st.me.patron ? rel(G, st, st.me.patron, t.power) : 'peace';
  const theirStrength = ships.reduce((s, x) => s + shipStrength(G, x), 0);
  const ourStrength = st.me.fleet.reduce((s, x) => s + shipStrength(G, x.type, x), 0);
  // do they come for you? warships and corsairs of an enemy, or anyone hunting a pirate
  const hunted = (st.me.rep[t.power] ?? 0) < -30;
  const theyAttack = (t.kind === 'corsair' || t.kind === 'patrol' || t.kind === 'convoy' && hunted)
    && (isEnemy(r) || hunted || (t.kind === 'corsair' && !st.me.patron) || (t.kind === 'corsair' && r === 'contested' && theirStrength > ourStrength * 1.3))
    && theirStrength > ourStrength * 0.55;
  const e = {
    id: t.id, kind: t.kind, power: t.power, ships, cargo, value: Math.round(value), law, rel: r,
    hostile: theyAttack, seed: `${st.seed}|${st.days}|${randInt(st, 1e9)}`, sea,
    wind: { from: windFor(G, st), force: Math.max(0, Math.min(6, Math.round(1 + rand(st) * 3 + (today(st).month >= 10 || today(st).month <= 3 ? 1.5 : 0)))) },
    seaState: 0, hour: 6 + randInt(st, 14), resolve: t.resolve ?? 0.6, strength: Math.round(theirStrength), ours: Math.round(ourStrength),
  };
  e.seaState = Math.max(0, Math.min(4, Math.round(e.wind.force * 0.6 + rand(st) - 0.5)));
  if (rand(st) < 0.08) e.hour = 21 + randInt(st, 6) % 24;
  if (e.hour >= 24) e.hour -= 24;
  // a patrol, or the Knights, stop a ship carrying war goods to the other side (no draw otherwise)
  if (me.hold?.length && M.searchApplies(G, st, e)) e.search = true;
  return e;
}

export function powerExists(G, st, power) {
  const p = G.world.powers[power];
  if (!p) return false;
  // a power exists while it holds a port (the Mamluks until 1517, the Hafsids until 1574...)
  return Object.values(st.owners).includes(power) || ['england', 'dutch', 'portugal'].includes(power);
}

function windFor(G, st) {
  // the Mediterranean summer is a season of northerlies (the etesians, the maestrale); otherwise any
  const m = today(st).month;
  const base = m >= 5 && m <= 9 ? 330 : randInt(st, 360);
  return (base + randInt(st, 70) - 35 + 360) % 360;
}

/** A ship of the fleet at a used ship's price for her hull. */
export const shipValue = (G, s) => Math.round(G.ships[s.type].price * G.params.used_ship * s.hull / G.ships[s.type].hull);

export function shipStrength(G, type, s = null) {
  const d = G.ships[type];
  const sol = s ? s.soldiers : d.soldiers;
  const sai = s ? s.sailors : d.sailors;
  const row = s ? s.rowers : d.rowers;
  let guns = 0;
  for (const g of d.guns) guns += g.n * (g.hull + g.kill);
  return sol + sai * 0.5 + row * (d.fight_rowers || 0) + guns * 0.6 + (s ? s.hull : d.hull) * 0.3;
}

export function goodPerTon(G, st, good, portId) {
  const g = G.world.goods[good];
  let per;
  if (g) {
    per = portId && g.price[portId] ? (g.price[portId] * 1000) / g.kg : g.perTon;
  } else {
    // a group: the mean of its goods
    const list = Object.values(G.world.goods).filter((x) => x.group === good);
    per = list.length ? list.reduce((s, x) => s + (portId && x.price[portId] ? (x.price[portId] * 1000) / x.kg : x.perTon), 0) / list.length : 20;
  }
  // the groups and goods worth carrying by the ton are discounted: the table prices are wholesale at the best market
  // (rules 1: half; rules 2: `prize_auction`, a prize court's auction against the market's own prices)
  const disc = rules2(st) ? G.params.prize_auction : 0.5;
  return per * mod(st, 'price', `${portId || 'all'}|${good}`) * mod(st, 'price', `all|${good}`) * mod(st, 'price', 'all|all') * disc;
}

/** The battle an encounter leads to, set out deterministically from the state. */
export function battleSpec(G, st, e = st.encounter, opts = {}) {
  const me = st.me;
  const r = (x) => x; // positions are exact numbers already
  let rng = { rng: seedFrom(e.seed) };
  const bear = rand(rng) * 360;
  const range = e.evading ? 1900 : e.hostile ? 1500 : 1300 + rand(rng) * 600;
  const ex = Math.round(Math.sin((bear * Math.PI) / 180) * range);   // setup only: the battle copies these numbers
  const ey = Math.round(Math.cos((bear * Math.PI) / 180) * range);
  const theirH = e.hostile ? (bear + 180) % 360 : Math.round(rand(rng) * 360);
  const mine = me.fleet.map((s, k) => ({
    type: s.type, x: r((k % 2 ? 1 : -1) * Math.ceil(k / 2) * 70), y: 0, h: Math.round(bear),
    sailors: s.sailors, soldiers: s.soldiers, rowers: s.rowers, hull: Math.round((100 * s.hull) / G.ships[s.type].hull), morale: Math.round(me.morale), name: s.name,
  }));
  const kind = e.kind === 'merchant' ? 'merchant' : 'warship';
  const theirs = e.ships.map((type, k) => {
    const d = G.ships[type];
    const merchantShip = e.kind === 'merchant' || (e.kind === 'convoy' && d.class === 'sail');
    return {
      type, x: ex + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 80, y: ey - Math.ceil(k / 2) * 30, h: theirH,
      kind: merchantShip ? 'merchant' : 'warship', morale: Math.round(50 + e.resolve * 30), resolve: e.resolve,
    };
  });
  void kind; rng = null;
  return {
    seed: e.seed, wind: e.wind, sea: e.seaState, hour: e.hour, fog: 0, goal: opts.goal || (st.encounter?.evading ? 'escape' : 'capture'),
    auto: !!opts.auto,
    sides: [{ power: me.patron || 'none', ships: mine }, { power: e.power, ships: theirs, resolve: e.resolve }],
  };
}

function fight(G, st, orders, auto) {
  const e = st.encounter;
  const spec = battleSpec(G, st, e, { auto });
  const B = runBattle(G, spec, orders || []);
  const res = B.result;
  st.battle = null;
  st.encounter = null;
  const me = st.me;
  const P = G.params;
  me.stats.battles++;
  // your ships, as the battle left them
  const keep = [];
  me.fleet.forEach((s, k) => {
    const r = res.ships[k];
    s.hull = Math.max(1, Math.min(G.ships[s.type].hull, r.hull));
    s.sailors = r.sailors; s.soldiers = r.soldiers; s.rowers = r.rowers;
    if (r.status === 'captured' || r.status === 'sunk') {
      note(st, r.status === 'sunk' ? 'lost-sunk' : 'lost-captured', { type: s.type });
      book(st, 'memo_ships_lost', -shipValue(G, s));
      if (r.status === 'captured') me.stats.captured++;
    } else keep.push(s);
  });
  const flagLost = res.ships[0].status === 'captured' || res.ships[0].status === 'sunk';
  me.fleet = keep;
  if (me.hold?.length && keep.length) { const n = M.fitHold(G, st); if (n) note(st, 'cargo-lost', { n }); }
  const moraleAfter = res.ships.filter((x) => x.side === 0 && (x.status === 'ok' || x.status === 'fled')).map((x) => x.morale);
  if (moraleAfter.length) me.morale = Math.round(moraleAfter.reduce((a, b) => a + b, 0) / moraleAfter.length);
  // their ships: prizes and prisoners
  let taken = 0;
  let value = 0;
  const nTheirs = e.ships.length;
  res.ships.filter((x) => x.side === 1).forEach((r, k) => {
    const type = e.ships[k];
    const d = G.ships[type];
    if (r.status === 'sunk') { me.stats.sunk++; return; }
    if (r.status !== 'captured' || r.capturedBy !== 0) return;
    taken++;
    // the share of the cargo this ship carried
    const share = d.class === 'galley' && e.kind !== 'convoy' ? 0 : d.cargo / Math.max(1, e.ships.reduce((s, t) => s + (G.ships[t].class === 'galley' && e.kind !== 'convoy' ? 0 : G.ships[t].cargo), 0));
    const cargo = {};
    let cv = 0;
    for (const [g, tons] of Object.entries(e.cargo)) { cargo[g] = Math.round(tons * share * 10) / 10; cv += cargo[g] * goodPerTon(G, st, g, null); }
    const hullV = d.price * P.used_ship * Math.max(0.2, r.hull / d.hull);
    const prize = { id: me.nextId++, type, power: e.power, law: e.law, hull: r.hull, cargo, value: Math.round(cv + hullV), taken: st.days, from: e.id, ...backed(st) };
    me.prizes.push(prize);
    value += prize.value;
    // the crew are your prisoners; captives at their oars go free
    const prisoners = r.sailors + r.soldiers + (d.fight_rowers ? r.rowers : 0);
    if (prisoners > 0) me.prisoners[e.power] = (me.prisoners[e.power] || 0) + prisoners;
    if (!d.fight_rowers && r.rowers > 0) {
      me.stats.freed_rowers += r.rowers;
      // some of the freed rowers sign on as free rowers (buonavoglia); the rest go home
      const room = me.fleet.reduce((n, s) => n + Math.max(0, G.ships[s.type].rowers - s.rowers), 0);
      let join = Math.min(room, Math.floor(r.rowers * 0.4));
      for (const s of me.fleet) { const x = Math.min(join, Math.max(0, G.ships[s.type].rowers - s.rowers)); s.rowers += x; join -= x; }
      note(st, 'freed-rowers', { n: r.rowers });
    }
    // a prize crew from your sailors
    const pc = Math.max(4, Math.round((d.sailors + d.rowers * 0.05) * 0.5));
    let need = pc;
    for (const s of me.fleet) { const x = Math.min(need, Math.max(0, s.sailors - 4)); s.sailors -= x; need -= x; }
    prize.crew = pc - need;
  });
  // the reckoning: reputation, renown, morale
  if (taken > 0 || res.ships.some((x) => x.side === 1 && x.status === 'sunk')) {
    const law = e.law;
    if (law === 'lawful') { addRep(G, st, me.patron, P.rep_lawful * taken); addRep(G, st, e.power, -P.rep_victim); }
    else if (law === 'contested') { addRep(G, st, me.patron, P.rep_contested); addRep(G, st, e.power, -P.rep_victim * 2); }
    else if (!e.hostile) {
      addRep(G, st, e.power, -P.rep_piracy);
      addRep(G, st, me.patron, -P.rep_piracy / 2);
      me.stats.piracy++;
      for (const p of Object.keys(me.rep)) if (p !== e.power && rel(G, st, p, e.power) === 'friend') addRep(G, st, p, -3);
    } else addRep(G, st, e.power, -P.rep_victim);
    if (e.hostile && isEnemy(e.rel)) addRep(G, st, me.patron, 2);
    me.renown += value * P.renown_prize + taken * (e.kind === 'merchant' ? 1 : 4) + (e.hostile ? 3 : 0);
    me.morale = Math.min(100, me.morale + P.morale_prize * Math.min(2, taken));
    me.lastPrize = st.days;
    me.stats.prizes += taken;
    me.stats.prizeValue += value;
    // the coast takes alarm
    const v = me.voyage;
    const near = v ? v.path[v.leg] : me.at;
    if (near != null) { const m = G.gb.map('Alarm'); if (m !== null) st.gb.maps[m][near] += 3 + taken; }
  }
  if (res.outcome === 'win' || res.outcome === 'draw' && taken) me.stats.won++;
  if (res.outcome === 'lose') me.stats.lost++;
  note(st, 'battle', { outcome: res.outcome, taken, nTheirs, value, fp: B.fp, enc: e.id });
  st.lastBattle = { outcome: res.outcome, taken, value, fp: B.fp, ticks: res.ticks, power: e.power, law: e.law };
  if (flagLost) captivity(G, st);
  else runHooks(G, st, 'battle');
  if (taken && !st.decision) runHooks(G, st, 'prize');
}

/**
 * Your flagship is taken: you are a captive. Months pass until you are redeemed (by your
 * patron's redemption office, a religious order or your own family: see docs/ETHICS.md); you go
 * free in your patron's harbour with what your agents kept, and a small boat. Never a trade.
 */
function captivity(G, st) {
  const me = st.me;
  const months = 4 + randInt(st, 10);
  me.captive++;
  for (const s of me.fleet) book(st, 'memo_ships_lost', -shipValue(G, s));
  me.fleet = [];
  me.prizes = [];
  me.prisoners = {};
  me.voyage = null;
  if (me.hold) me.hold = [];
  book(st, 'arrears_void', me.wagesOwed);
  me.wagesOwed = 0;
  if (rules2(st)) {
    // your redemption costs what your rank is worth to your captors, at most half your savings;
    // the backers lose what they put into the season, and the patron's service ends
    const ransom = Math.min(Math.round(me.ducats * 0.5), G.params.captive_ransom * (rankOf(G, st) + 1));
    book(st, 'captivity', -ransom);
    me.ducats -= ransom;
    endBackers(G, st);
    me.service = null;
    me.laidUp = null;
    me.portMeals = 0;
    me.advances = 0;
  } else {
    book(st, 'captivity', Math.round(me.ducats * 0.5) - me.ducats);
    me.ducats = Math.round(me.ducats * 0.5);
  }
  // the months of captivity pass (the world goes on); you come home to your patron's harbour
  me.at = homePort(G, st);
  for (let k = 0; k < months * 30 && !st.over; k++) newDayQuiet(G, st);
  const home = homePort(G, st);
  me.at = home;
  const s = addShip(G, st, 'fusta', 0.8);
  const d = G.ships.fusta;
  s.sailors = Math.round(d.sailors * 0.7); s.soldiers = Math.round(d.soldiers * 0.5); s.rowers = Math.round(d.rowers * 0.8);
  me.food = men(st) * 10;
  me.morale = 45;
  note(st, 'redeemed', { months, port: G.world.ports[home].id });
}

function newDayQuiet(G, st) {
  // a day in captivity: the world goes on, your own affairs wait
  const dec = st.decision;
  newDay(G, st);
  if (st.decision && st.decision !== dec) {
    // decisions of history that come while you are a captive are taken for you
    const d = st.decision;
    const opts = d.src === 'timeline' ? G.timeline.find((e) => e.id === d.id).options : G.events.find((e) => e.name === d.id).options;
    const best = opts.reduce((a, b) => (b.ai > a.ai ? b : a), opts[0]);
    decide(G, st, best.id);
  }
}

export function homePort(G, st) {
  const me = st.me;
  if (me.patron) {
    for (const h of G.world.powers[me.patron].home) {
      const i = G.world.portIdx[h];
      if (i !== undefined && st.owners[h] === me.patron && portExists(G, st, i)) return i;
    }
    for (let i = 0; i < G.world.ports.length; i++) if (st.owners[G.world.ports[i].id] === me.patron && portExists(G, st, i)) return i;
  }
  return G.world.portIdx.ragusa;
}

function evade(G, st) {
  const e = st.encounter;
  const ours = Math.min(...st.me.fleet.map((s) => speedKn(G, s.type, e)));
  const theirs = Math.max(...e.ships.map((t) => speedKn(G, t, e)));
  const p = Math.max(0.1, Math.min(0.92, 0.55 + (ours - theirs) * 0.18 - (e.hostile ? 0.1 : 0)));
  if (!e.hostile || rand(st) < p) {
    note(st, 'evaded', { enc: e.id });
    // running from a search is as good as a confession
    if (e.search) addRep(G, st, e.power, -2);
    st.encounter = null;
    return true;
  }
  e.evading = true;
  note(st, 'caught', { enc: e.id });
  return false;
}

function speedKn(G, type, e) {
  const d = G.ships[type];
  const sail = d.sail_max * Math.min(1, e.wind.force / 4);
  return d.class === 'galley' ? Math.max(d.oar_sprint * 0.8 * (1 - 0.15 * e.seaState), sail) : sail;
}

/** The visita: stop a neutral ship and search it for your enemies' goods. */
function hail(G, st) {
  const e = st.encounter;
  const me = st.me;
  const P = G.params;
  if (e.kind !== 'merchant' && e.kind !== 'convoy') throw new Error('only merchants are searched');
  st.encounter = null;
  const enemyGoods = me.patron && rand(st) < (e.law === 'contested' ? 0.5 : 0.25);
  if (enemyGoods && e.value > 0) {
    // only the goods of your enemies' merchants aboard: a small part of the cargo
    const value = Math.round(e.value * (0.05 + 0.1 * rand(st)));
    me.stats.searches = (me.stats.searches || 0) + 1;
    me.prizes.push({ id: me.nextId++, type: null, power: e.power, law: 'lawful', hull: 0, cargo: {}, value, taken: st.days, from: e.id, goods: true, ...backed(st) });
    addRep(G, st, e.power, e.law === 'contested' ? -6 : -3);
    addRep(G, st, me.patron, 1);
    me.renown += value * P.renown_prize;
    note(st, 'visita-found', { power: e.power, value });
  } else {
    addRep(G, st, e.power, 1);
    note(st, 'visita-clean', { power: e.power });
  }
}

function escort(G, st) {
  const e = st.encounter;
  if (e.kind !== 'convoy' || !st.me.patron || isEnemy(e.rel) || !(e.power === st.me.patron || e.rel === 'friend')) throw new Error('not a convoy you may escort');
  st.escort = { power: e.power, days: 3 + randInt(st, 4), ships: e.ships.length, seed: e.seed };
  st.encounter = null;
  note(st, 'escort', { power: e.power });
}

function escortDay(G, st) {
  const x = st.escort;
  if (!x) return;
  x.days--;
  // corsairs fall on convoys
  if (rand(st) < 0.12) {
    const list = G.traffic.filter((t) => t.kind === 'corsair' && t.seas.includes(seaOf(G, st)) && (!t.from || st.year >= t.from) && (!t.until || st.year < t.until) && isEnemy(rel(G, st, x.power, t.power)));
    if (list.length) {
      const t = list[randInt(st, list.length)];
      const ships = [];
      for (const [type, [lo, hi]] of Object.entries(t.ships)) { const n = lo + randInt(st, hi - lo + 1); for (let k = 0; k < n; k++) ships.push(type); }
      if (!ships.length) ships.push(Object.keys(t.ships)[0]);
      st.encounter = {
        id: t.id, kind: t.kind, power: t.power, ships, cargo: {}, value: 0, law: lawfulness(G, st, t.power), rel: rel(G, st, st.me.patron, t.power),
        hostile: true, seed: `${st.seed}|${st.days}|esc|${randInt(st, 1e9)}`, sea: seaOf(G, st),
        wind: { from: windFor(G, st), force: 1 + randInt(st, 4) }, seaState: 1, hour: 6 + randInt(st, 12), resolve: t.resolve, convoy: true,
        strength: 0, ours: 0,
      };
      return;
    }
  }
  if (x.days <= 0) {
    const pay = 120 * x.ships;
    st.me.ducats += pay;
    book(st, 'escort', pay);
    addRep(G, st, x.power, G.params.rep_escort);
    st.me.renown += 1;
    st.me.stats.escorts++;
    note(st, 'escort-done', { power: x.power, pay });
    st.escort = null;
  }
}

// ------------------------------------------------------------------------------- the harbour

function needPort(st) { if (st.me.at === null) throw new Error('only in harbour'); }

export function provisionCost(G, st, days) { return Math.round(men(st) * days * G.params.ration); }

function releasePrisoners(G, st, how) {
  const me = st.me;
  let total = 0;
  for (const [power, n] of Object.entries(me.prisoners)) {
    if (n <= 0) continue;
    total += n;
    addRep(G, st, power, G.params.rep_release * (n / 10) * (how === 'exchange' ? 1.5 : 1));
    if (how === 'exchange' && me.patron) addRep(G, st, me.patron, Math.min(6, n / 10));
  }
  me.stats.released += total;
  me.prisoners = {};
  if (total) note(st, how === 'exchange' ? 'exchanged' : 'released', { n: total });
}

/**
 * Whether a prize (or a prize's goods: { power, law }) may be sold here, the court's or the
 * port's cut, and the discount a fence's market makes.
 */
export function courtFor(G, st, prize, i = st.me.at) {
  const P = G.params;
  const portId = G.world.ports[i].id;
  const owner = st.owners[portId];
  const free = isFree(G, st, i);
  const patron = st.me.patron;
  let ok = false;
  let cut = 0;
  let disc = 1;
  if (free) { ok = true; cut = P.free_port_duty; }
  else if (patron && owner === patron && prize.law !== 'piracy') { ok = true; cut = G.world.powers[patron].court || 0; }
  else if (patron && rel(G, st, patron, owner) === 'friend' && prize.law === 'lawful') { ok = true; cut = 0.15; }
  if (!ok && G.portInfo[i].units?.includes('corsair-base') && owner !== prize.power && rel(G, st, owner, prize.power) !== 'friend') { ok = true; cut = 0.1; disc = 0.7; }
  if (owner === prize.power) ok = false;
  return { ok, cut, disc };
}

/** What a prize fetches here, and the court's and the port's cut. */
export function prizeSale(G, st, prize, i = st.me.at) {
  const P = G.params;
  const portId = G.world.ports[i].id;
  const { ok, cut, disc } = courtFor(G, st, prize, i);
  let cargo = 0;
  for (const [g, tons] of Object.entries(prize.cargo || {})) cargo += tons * goodPerTon(G, st, g, G.portInfo[i].market ? portId : null);
  const d = prize.type ? G.ships[prize.type] : null;
  const hullV = d ? d.price * P.used_ship * Math.max(0.2, prize.hull / d.hull) : 0;
  const gross = Math.round(((prize.goods ? prize.value : cargo + hullV)) * disc);
  return { ok, gross, cut, net: Math.round(gross * (1 - cut)) };
}

/**
 * The share-out (*la parte*) of a prize's net proceeds: `owner_share` to the owner of the ships
 * (you), the rest to the crew by parts, of which the captain takes `captain_parts`. Rules 1: a
 * part for every sailor and soldier aboard. Rules 2: the patron's articles (`owners` and
 * `captain_cut` in powers.toml: Malta's thirds for the Christian powers), the parts of the ships'
 * full complements (a part a sailor or soldier, `rower_parts` a free rower), and the backers'
 * share of the owner's part under a contract.
 */
/** Rules 2: a prize remembers the backers' share of the contract it was taken under (0: none). */
const backed = (st) => (rules2(st) ? { bk: st.me.backers ? st.me.backers.share : 0 } : {});

export function shareOut(G, st, net, bk) {
  const P = G.params;
  const me = st.me;
  let men; let rowers = 0;
  if (rules2(st)) {
    men = me.fleet.reduce((n, s) => n + G.ships[s.type].sailors + G.ships[s.type].soldiers, 0);
    rowers = me.fleet.reduce((n, s) => n + G.ships[s.type].rowers, 0) * P.rower_parts;
  } else men = me.fleet.reduce((n, s) => n + s.sailors + s.soldiers, 0);
  const parts = men + rowers;
  // the articles: the Christian corsairs' (Malta's: the captain's cut off the top, two thirds of the
  // rest to the owners, a third to the crew) or the Barbary half and half (the captain's parts)
  const pw = rules2(st) && me.patron ? G.world.powers[me.patron] : null;
  let owner; let crewHalf; let captain;
  if (pw?.owners) {
    captain = net * pw.captain_cut;
    owner = (net - captain) * pw.owners;
    crewHalf = net - owner;
  } else {
    owner = net * P.owner_share;
    crewHalf = net - owner;
    captain = crewHalf * P.captain_parts / (P.captain_parts + Math.max(1, parts));
  }
  const backers = owner * (bk ?? (me.backers ? me.backers.share : 0));
  const r = Math.round;
  return { net: r(net), owner: r(owner), backers: r(backers), captain: r(captain), crew: r(crewHalf - captain), rowers: r((crewHalf - captain) * rowers / Math.max(1, parts)),
    parts: r(parts), part: Math.round(((crewHalf - captain) / Math.max(1, parts)) * 100) / 100, mine: r(owner - backers + captain), _each: (crewHalf - captain) / Math.max(1, parts) };
}

/** Shares out a prize's net proceeds (see shareOut): pays you, books it; returns the share-out. */
export function share(G, st, net, kind = 'prizes', bk = undefined) {
  const me = st.me;
  const o = shareOut(G, st, net, bk);
  // rules 2: what the men still owe of their advances comes out of their shares
  const back = Math.min(Math.round(me.advances || 0), Math.round(o.crew * G.params.advance_from_shares));
  if (back > 0) { me.advances -= back; o.crew -= back; o.mine += back; o.advances = back; book(st, 'advances_back', back); }
  me.ducats += o.mine;
  book(st, kind, o.mine - (back > 0 ? back : 0));
  book(st, 'memo_crew', -o.crew);
  if (o.backers) { book(st, 'memo_backers', -o.backers); if (me.backers) me.backers.out += o.backers; else (me.credit ||= { in: 0, out: 0, n: 0 }).out += o.backers; }
  // the crew's shares lift their spirits, the more the more each man gets
  me.morale = Math.min(100, me.morale + Math.min(20, o._each * 0.8));
  delete o._each;
  return o;
}

function sellPrize(G, st, id) {
  needPort(st);
  const me = st.me;
  const k = me.prizes.findIndex((p) => p.id === id);
  if (k < 0) throw new Error('no such prize');
  const prize = me.prizes[k];
  const s = prizeSale(G, st, prize);
  if (!s.ok) throw new Error('this harbour will not buy that prize');
  me.prizes.splice(k, 1);
  const o = share(G, st, s.net, 'prizes', prize.bk);
  const mine = o.mine;
  book(st, 'memo_court', -(s.gross - s.net));
  me.stats.prize_income = (me.stats.prize_income || 0) + mine;
  for (const sh of me.fleet) { sh.sailors += Math.round((prize.crew || 0) / me.fleet.length); }
  note(st, 'sold', { type: prize.type, gross: s.gross, net: s.net, mine, port: G.world.ports[me.at].id, court: s.gross - s.net, owner: o.owner, backers: o.backers, crew: o.crew, captain: o.captain, part: o.part, parts: o.parts });
}

function ransomPrize(G, st, id) {
  needPort(st);
  const me = st.me;
  const k = me.prizes.findIndex((p) => p.id === id);
  if (k < 0) throw new Error('no such prize');
  const prize = me.prizes[k];
  if (prize.goods) throw new Error('goods are not ransomed');
  const owner = ownerOf(G, st, me.at);
  if (isEnemy(rel(G, st, owner, prize.power))) throw new Error('the owners cannot reach you here');
  me.prizes.splice(k, 1);
  const s = prizeSale(G, st, prize, me.at);
  const value = Math.round(s.gross * G.params.ransom_share);
  const o = share(G, st, value, 'ransoms', prize.bk);
  const mine = o.mine;
  me.stats.prize_income = (me.stats.prize_income || 0) + mine;
  addRep(G, st, prize.power, 2);
  for (const sh of me.fleet) { sh.sailors += Math.round((prize.crew || 0) / me.fleet.length); }
  note(st, 'ransomed', { type: prize.type, value, mine, power: prize.power, owner: o.owner, backers: o.backers, crew: o.crew, captain: o.captain, part: o.part, parts: o.parts });
}

function keepPrize(G, st, id) {
  const me = st.me;
  const k = me.prizes.findIndex((p) => p.id === id);
  if (k < 0) throw new Error('no such prize');
  const prize = me.prizes[k];
  if (!prize.type) throw new Error('only ships are kept');
  const rank = G.ranks[rankOf(G, st)];
  if (me.fleet.length >= rank.ships) throw new Error('your rank allows no more ships');
  const s = addShip(G, st, prize.type, 1);
  s.hull = Math.max(1, prize.hull);
  s.sailors = prize.crew || 0;
  // her cargo comes with her into the fleet's hold, as far as it fits
  if (me.hold && Object.keys(prize.cargo || {}).length) M.unloadPrize(G, st, prize.id, true);
  me.prizes.splice(me.prizes.indexOf(prize), 1);
  note(st, 'kept', { type: prize.type });
}

function hire(G, st, want) {
  needPort(st);
  const me = st.me;
  // first what it would cost, then the signing on
  const plan = [];
  let cost = 0;
  for (const k of ['sailors', 'soldiers', 'rowers']) {
    let n = Math.max(0, Math.floor(want[k] || 0));
    for (const s of me.fleet) {
      const x = Math.min(Math.max(0, G.ships[s.type][k] - s[k]), n);
      if (x > 0) { plan.push([s, k, x]); n -= x; cost += x * G.params.hire_cost; }
    }
  }
  if (me.laidUp) throw new Error('the fleet is laid up: fit it out first');
  if (cost - (me.backers ? Math.round(cost * me.backers.cover) : 0) > me.ducats) throw new Error('not enough ducats');
  for (const [s, k, x] of plan) s[k] += x;
  const mine = spend(G, st, 'hire', cost, false);
  // rules 2: the money is an advance on the men's pay, set against their wages and shares (the
  // captain's part of it: what backers paid stays theirs)
  if (rules2(st)) me.advances = (me.advances || 0) + mine;
  note(st, 'hired', { cost });
}

/** How many men each kind the fleet lacks. */
export function crewGaps(G, st) {
  const out = { sailors: 0, soldiers: 0, rowers: 0 };
  for (const s of st.me.fleet) for (const k of Object.keys(out)) out[k] += Math.max(0, G.ships[s.type][k] - s[k]);
  return out;
}

export function repairCost(G, st) {
  let c = 0;
  const arsenal = st.me.at !== null && G.portInfo[st.me.at].arsenal;
  for (const s of st.me.fleet) {
    const d = G.ships[s.type];
    const target = arsenal ? d.hull : d.hull * 0.75;
    if (s.hull < target) c += ((target - s.hull) / d.hull) * d.price * (arsenal ? 0.25 : 0.4);
  }
  return Math.round(c);
}

function repair(G, st) {
  needPort(st);
  const c = repairCost(G, st);
  spend(G, st, 'repairs', c);
  const arsenal = G.portInfo[st.me.at].arsenal;
  for (const s of st.me.fleet) { const d = G.ships[s.type]; s.hull = Math.max(s.hull, arsenal ? d.hull : d.hull * 0.75); }
  note(st, 'repaired', { cost: c });
}

function buy(G, st, type) {
  needPort(st);
  const me = st.me;
  if (!G.portInfo[me.at].arsenal) throw new Error('no arsenal here');
  const rank = G.ranks[rankOf(G, st)];
  if (!rank.types.includes(type)) throw new Error('your rank does not allow that ship');
  if (me.fleet.length >= rank.ships) throw new Error('your rank allows no more ships');
  const d = G.ships[type];
  // a power sells its ships to its own captains, and to friends
  const owner = ownerOf(G, st, me.at);
  const price = Math.round(d.price * (me.patron === owner ? 1 : 1.25));
  if (price > me.ducats) throw new Error('not enough ducats');
  me.ducats -= price;
  book(st, 'ships_bought', -price);
  addShip(G, st, type, 1);
  note(st, 'bought', { type, price });
}

function sellShip(G, st, id) {
  needPort(st);
  const me = st.me;
  if (me.fleet.length <= 1) throw new Error('you would have no ship');
  const k = me.fleet.findIndex((s) => s.id === id);
  if (k < 0) throw new Error('no such ship');
  const s = me.fleet[k];
  const d = G.ships[s.type];
  if (me.hold?.length && M.holdTons(G, st) > M.holdCap(G, st) - (d.cargo || 0) + 1e-9) throw new Error('sell the cargo first: it would not fit');
  const v = Math.round(d.price * G.params.used_ship * (s.hull / d.hull));
  me.fleet.splice(k, 1);
  me.ducats += v;
  book(st, 'ships_sold', v);
  // the crew of the sold ship go ashore
  note(st, 'sold-ship', { type: s.type, value: v });
}

/** Hoist your flag in another ship of the fleet: she leads, and you sail (and are taken) in her. */
function hoistFlag(G, st, id) {
  needPort(st);
  const me = st.me;
  const k = me.fleet.findIndex((s) => s.id === id);
  if (k < 0) throw new Error('no such ship');
  if (k === 0) throw new Error('your flag already flies in her');
  const [s] = me.fleet.splice(k, 1);
  me.fleet.unshift(s);
  note(st, 'flag', { type: s.type });
}

function patente(G, st, power) {
  needPort(st);
  const me = st.me;
  const p = G.world.powers[power];
  if (!p || !p.patente) throw new Error('that power grants no licences');
  if ((p.patente_from && st.year < p.patente_from) || (p.patente_until && st.year >= p.patente_until)) throw new Error('not in these years');
  if (ownerOf(G, st, me.at) !== power) throw new Error('ask in one of its harbours');
  if ((me.rep[power] ?? 0) < G.params.rep_patente) throw new Error('they do not trust you enough');
  if (me.patron === power) throw new Error('you already sail under its licence');
  if (me.patron) addRep(G, st, me.patron, -5);
  me.patron = power;
  note(st, 'patente', { power });
}

function resign(G, st) {
  const me = st.me;
  if (!me.patron) throw new Error('no licence to give back');
  addRep(G, st, me.patron, -5);
  note(st, 'resigned', { power: me.patron });
  me.patron = null;
}

// ------------------------------------------------------------------------------- apply

export function apply(G, st, cmd) {
  if (st.over && cmd.t !== 'noop') throw new Error('the game is over');
  M.ensureMarket(G, st);
  const me = st.me;
  const t = cmd.t;
  if (st.decision && t !== 'decide') throw new Error('a decision waits');
  if (st.encounter && !['attack', 'battle', 'evade', 'hail', 'escort', 'pass', 'release'].includes(t)) throw new Error('a ship is in sight');
  switch (t) {
    case 'advance': {
      // n days at most, stopping at anything that needs the captain
      const n = Math.max(1, Math.min(60, cmd.n || 1));
      const atSea = me.at === null;
      for (let k = 0; k < n; k++) {
        advance(G, st);
        if (st.encounter || st.decision || st.over || (atSea && me.at !== null)) break;
      }
      break;
    }
    case 'wait': {
      needPort(st);
      for (let k = 0; k < (cmd.days || 1) && !st.decision && !st.over; k++) advance(G, st);
      break;
    }
    case 'sail': sail(G, st, cmd.to); break;
    case 'decide': decide(G, st, cmd.option); break;
    case 'attack': {
      if (!st.encounter) throw new Error('nothing to attack');
      st.battle = { spec: battleSpec(G, st) };
      break;
    }
    case 'battle': {
      if (!st.encounter) throw new Error('no battle');
      fight(G, st, cmd.orders || [], !!cmd.auto);
      break;
    }
    case 'evade': {
      if (!st.encounter) throw new Error('nothing to evade');
      if (!evade(G, st)) st.battle = { spec: battleSpec(G, st, st.encounter, { goal: 'escape' }) };
      break;
    }
    case 'hail': hail(G, st); break;
    case 'escort': escort(G, st); break;
    case 'pass': {
      if (!st.encounter) throw new Error('nothing in sight');
      if (st.encounter.hostile) throw new Error('they are coming for you: fight or run');
      // a patrol that signals for a search: heaving to means being searched
      if (st.encounter.search) M.search(G, st, st.encounter, rand);
      st.encounter = null;
      break;
    }
    case 'provision': {
      needPort(st);
      const days = Math.max(0, Math.min(60, cmd.days || 20));
      const want = men(st) * days;
      const buyFood = Math.max(0, want - me.food);
      const c = Math.round(buyFood * G.params.ration);
      if (me.laidUp) throw new Error('the fleet is laid up: fit it out first');
      spend(G, st, 'provisions', c);
      me.food += buyFood;
      note(st, 'provisioned', { days, cost: c });
      break;
    }
    case 'hire': hire(G, st, cmd); break;
    case 'repair': repair(G, st); break;
    case 'buy': buy(G, st, cmd.type); break;
    case 'sell-ship': sellShip(G, st, cmd.id); break;
    case 'sell-prize': sellPrize(G, st, cmd.id); break;
    case 'buy-goods': M.buyGoods(G, st, cmd.good, cmd.q); break;
    case 'sell-goods': M.sellGoods(G, st, cmd.good, cmd.q, cmd.lot ?? null); break;
    case 'unload': needPort(st); M.unloadPrize(G, st, cmd.id); break;
    case 'ransom-prize': ransomPrize(G, st, cmd.id); break;
    case 'keep-prize': keepPrize(G, st, cmd.id); break;
    case 'release': releasePrisoners(G, st, 'release'); break;
    case 'patente': patente(G, st, cmd.power); break;
    case 'lay-up': layUp(G, st); break;
    case 'fit-out': fitOut(G, st, !!cmd.backers); break;
    case 'backers': if (me.laidUp) throw new Error('fit out first'); startBackers(G, st); break;
    case 'serve': serve(G, st); break;
    case 'flag': hoistFlag(G, st, cmd.id); break;
    case 'resign': resign(G, st); break;
    case 'pay': {
      const x = Math.min(me.wagesOwed, Math.max(0, me.ducats));
      me.ducats -= x; me.wagesOwed -= x;
      if (x > 0) me.morale = Math.min(100, me.morale + 6);
      break;
    }
    case 'name': { const s = me.fleet.find((x) => x.id === cmd.id); if (s) s.name = String(cmd.name).slice(0, 40); break; }
    case 'retire': st.over = { reason: 'retired' }; note(st, 'over', { reason: 'retired' }); break;
    case 'noop': break;
    default: throw new Error(`unknown command ${t}`);
  }
  st.cmds++;
  return st;
}

function advance(G, st) {
  const me = st.me;
  newDay(G, st);
  if (st.over || st.decision) return;
  if (me.at === null && me.voyage) {
    move(G, st);
    if (me.at === null) {
      if (st.escort) escortDay(G, st);
      if (!st.encounter) {
        const e = encounterRoll(G, st);
        if (e) { st.encounter = e; note(st, 'sighted', { enc: e.id, power: e.power, n: e.ships.length }); }
      }
      if (!st.decision && !st.encounter) runHooks(G, st, 'sea');
    }
  }
}

/** Rebuilds a game from its options and its log of commands. */
export function replay(G, opts, log) {
  const st = newGame(G, opts);
  for (const c of log) apply(G, st, c);
  return st;
}

/** The final standing: wealth, renown and good name. */
export function score(G, st) {
  const me = st.me;
  const fleetV = me.fleet.reduce((v, s) => v + G.ships[s.type].price * 0.5, 0)
    + (me.hold || []).reduce((v, l) => v + (l.cost || 0) * 0.9, 0);
  const repSum = Object.values(me.rep).reduce((a, b) => a + Math.max(0, b), 0);
  return Math.round(me.ducats + fleetV + me.renown * 40 + repSum * 10);
}
