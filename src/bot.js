// A bot captain for the simulator and the tests: it plays a career through the same commands
// as the player, auto-resolving every battle. It sells its prizes where it may, releases its
// prisoners, pays and feeds its crews, repairs, buys bigger ships as its rank allows, and cruises
// the seas where its licence finds lawful prey. Deterministic: its own choices come from the
// state's generator, so a seed gives one career.
import * as C from './campaign.js';
import { seedFrom, rand as draw, randInt as drawInt } from '../vendor/shared/rng.js';

// The bot's own dice, never the game's: a replay of its commands must not depend on its thinking.
const dice = (st) => ({ rng: seedFrom(`bot|${st.seed}|${st.days}|${st.cmds}`) });
const rand = (st) => draw(st.bot || (st.bot = dice(st)));
const randInt = (st, n) => drawInt(st.bot || (st.bot = dice(st)), n);

const UPGRADE = ['fusta', 'galeotta', 'galea', 'lanterna'];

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
    if (e.hostile) return ratio > (style.bold ?? 1.3) ? { t: 'attack' } : { t: 'evade' };
    if (e.law === 'lawful' && ratio > (style.prey ?? 0.9)) return { t: 'attack' };
    if (e.law === 'contested' && ratio > 1.6 && style.contested) return { t: 'attack' };
    if (e.law === 'piracy' && style.pirate && ratio > 1.5) return { t: 'attack' };
    if (e.kind === 'convoy' && me.patron && (e.power === me.patron || e.rel === 'friend') && rand(st) < 0.3) return { t: 'escort' };
    if ((e.kind === 'merchant') && e.law !== 'lawful' && me.patron && rand(st) < 0.25) return { t: 'hail' };
    return { t: 'pass' };
  }
  if (me.at === null) return { t: 'advance', n: 30 };
  // in harbour
  const i = me.at;
  for (const p of me.prizes) {
    const s = C.prizeSale(G, st, p);
    if (s.ok) return { t: 'sell-prize', id: p.id };
  }
  if (C.prisonersCount(st) > 0) return { t: 'release' };
  if (me.wagesOwed > 0 && me.ducats > me.wagesOwed) return { t: 'pay' };
  if (me.fleet.length === 0) return { t: 'retire' };
  const rc = C.repairCost(G, st);
  const worst = Math.min(...me.fleet.map((s) => s.hull / G.ships[s.type].hull));
  if (rc > 0 && worst < 0.8 && rc < me.ducats * 0.6) return { t: 'repair' };
  // a better ship, if the rank allows and the purse is deep
  const rank = G.ranks[C.rankOf(G, st)];
  if (G.portInfo[i].arsenal && me.patron === C.ownerOf(G, st, i)) {
    const best = UPGRADE.filter((ty) => rank.types.includes(ty)).pop();
    const have = me.fleet.map((s) => UPGRADE.indexOf(s.type));
    if (best && UPGRADE.indexOf(best) > Math.max(...have) && me.ducats > G.ships[best].price * 1.6) {
      if (me.fleet.length < rank.ships) return { t: 'buy', type: best };
      const weakest = me.fleet.slice(1).sort((a, b) => G.ships[a.type].price - G.ships[b.type].price)[0];
      if (weakest) return { t: 'sell-ship', id: weakest.id };
    }
    if (me.fleet.length < rank.ships && me.fleet.length < (style.maxShips ?? 3) && me.ducats > 9000) {
      const second = UPGRADE.filter((ty) => rank.types.includes(ty) && G.ships[ty].price < me.ducats * 0.3).pop();
      if (second) return { t: 'buy', type: second };
    }
  }
  const gaps = C.crewGaps(G, st);
  const need = gaps.sailors + gaps.soldiers + gaps.rowers;
  if (need > 0 && need * G.params.hire_cost < me.ducats * 0.5) return { t: 'hire', ...gaps };
  const men = C.men(st);
  if (me.food < men * 15 && C.provisionCost(G, st, 20) < me.ducats) return { t: 'provision', days: 20 };
  // a licence, if it has none and its reputation allows
  if (!me.patron) {
    const owner = C.ownerOf(G, st, i);
    const p = G.world.powers[owner];
    if (p?.patente && (me.rep[owner] ?? 0) >= G.params.rep_patente && (!p.patente_from || st.year >= p.patente_from) && (!p.patente_until || st.year < p.patente_until)) return { t: 'patente', power: owner };
  }
  // winter: stay in harbour
  const m = C.today(st).month;
  if ((m >= 11 || m <= 2) && style.winter !== false) return { t: 'wait', days: 14 };
  if (me.food < men * 8) return { t: 'wait', days: 10 };
  // a cruise: towards a port where lawful prey sails, or home when there are prizes to sell
  const home = C.homePort(G, st);
  if (me.prizes.length && home !== i && C.portOpen(G, st, home)) return { t: 'sail', to: G.world.ports[home].id };
  const target = cruiseTarget(G, st);
  if (target !== null && target !== i) return { t: 'sail', to: G.world.ports[target].id };
  return { t: 'wait', days: 7 };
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

/** Plays a career with the bot for `years` (or to the end); returns the state and the log. */
export function playCareer(G, opts, years = 5, style = {}) {
  const st = C.newGame(G, opts);
  const log = [];
  const until = st.year + years;
  let guard = 0;
  while (!st.over && st.year < until && guard++ < 20000) {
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
