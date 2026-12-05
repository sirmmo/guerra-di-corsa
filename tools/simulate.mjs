// The simulator: bot captains play careers (src/bot.js) from every start, under several patrons,
// over many seeds, with every battle auto-resolved; and duels between ship types in every wind,
// to see what the rules make of oars against sails. Prints the balance numbers (docs/BALANCE.md).
//   node tools/simulate.mjs [--seeds 12] [--years 6] [--set name=value ...] [--duels-only]
//     [--trade-only] [--tseeds 6]   the strategies: raider, trader and the mixed trader-privateer
//     [--jobs N]                     the strategies' careers on N worker threads (the same numbers)
//     [--rules 1]                    the economy of the saves before rules 2 (docs/BALANCE.md)
//     [--bot k=v ...]                the bot's style for every strategy (layup=0, backers=0, serve=0...)
//     [--strategies raider,mixed] [--starts 1565,1593]
// The strategies' tables end with the books (where a career's money went), the spread of net
// worth, and when it goes below zero.
import { load } from '../tests/load.mjs';
import { playCareer } from '../src/bot.js';
import { runBattle } from '../src/battle.js';
import * as C from '../src/campaign.js';
import { isMainThread, parentPort } from 'node:worker_threads';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const sets = {};
args.forEach((a, i) => { if (a === '--set') { const [k, v] = args[i + 1].split('='); sets[k] = v; } });
const G = await load(sets);
const seeds = Number(opt('seeds', 12));
// --rules 1: the economy of the saves before shares, backers and laying up (docs/BALANCE.md)
const rules = opt('rules', null) !== null ? Number(opt('rules', null)) : null;
// --bot k=v: the bot's style for every strategy (e.g. backers=0, layup=0)
const botOpts = {};
args.forEach((a, i) => { if (a === '--bot') { const [k, v] = args[i + 1].split('='); botOpts[k] = Number.isNaN(Number(v)) ? v : Number(v); } });
const years = Number(opt('years', 6));

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const pct = (a) => `${Math.round(100 * mean(a))}%`;
const r0 = (x) => Math.round(x);

if (isMainThread && !args.includes('--duels-only') && !args.includes('--trade-only')) {
  console.log(`## Careers (${seeds} seeds, ${years} years each, the bot)\n`);
  console.log('| start | patron | ducats | prizes | goods found in searches | prize value | renown | rank ≥ galea | battles won | lost flagship | piracy | released | days at sea |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  const t0 = Date.now();
  const all = [];
  for (const start of G.starts) {
    for (const patron of start.patrons.slice(0, 3)) {
      const rows = [];
      for (let s = 1; s <= seeds; s++) {
        const { st } = playCareer(G, { seed: `sim-${s}`, year: start.year, patron }, years);
        const me = st.me;
        rows.push({ ducats: me.ducats, prizes: me.stats.prizes, searches: me.stats.searches || 0, value: me.stats.prizeValue, renown: me.renown, galea: C.rankOf(G, st) >= 2 ? 1 : 0,
          won: me.stats.won / Math.max(1, me.stats.battles), captive: me.captive, piracy: me.stats.piracy, released: me.stats.released, sea: me.stats.days_at_sea });
      }
      all.push(...rows);
      const m = (k) => mean(rows.map((x) => x[k]));
      console.log(`| ${start.year} | ${patron} | ${r0(m('ducats'))} | ${m('prizes').toFixed(1)} | ${m('searches').toFixed(1)} | ${r0(m('value'))} | ${r0(m('renown'))} | ${pct(rows.map((x) => x.galea))} | ${pct(rows.map((x) => x.won))} | ${m('captive').toFixed(2)} | ${m('piracy').toFixed(2)} | ${r0(m('released'))} | ${r0(m('sea'))} |`);
    }
  }
  console.log(`\nAll careers: ${all.length}; mean prizes ${mean(all.map((x) => x.prizes)).toFixed(1)}, mean ducats ${r0(mean(all.map((x) => x.ducats)))}, reached galley captain ${pct(all.map((x) => x.galea))}, flagship lost ${mean(all.map((x) => x.captive)).toFixed(2)} times a career. (${((Date.now() - t0) / 1000).toFixed(0)} s)\n`);
}

// The strategies: the raider (the bot above), the trader (roundships, never a merchant attacked)
// and the trader-privateer (a raider who lands his prizes' cargoes where they fetch most and
// carries goods between cruises). Net worth: ducats less arrears, the ships at a used ship's
// price for their hull, the goods in the hold at cost.
const worth = (st) => st.me.ducats - st.me.wagesOwed + st.me.fleet.reduce((v, s) => v + G.ships[s.type].price * G.params.used_ship * s.hull / G.ships[s.type].hull, 0)
  + (st.me.hold || []).reduce((v, l) => v + (l.cost || 0), 0);
const STYLE_OF = { raider: {}, trader: { trade: 'trader' }, mixed: { trade: 'mixed' } };

/** One career of a strategy: its numbers, its books and its net worth through the years. */
function strategyCareer({ year, patron, name, s }) {
  // net worth through the career: the first day below zero, the days spent below it
  const tl = { first: null, below: 0, last: null, low: 0 };
  const watch = (x) => {
    if (tl.last !== null && x.days > tl.last && tl.w < 0) tl.below += x.days - tl.last;
    if (x.me.fleet.length) { tl.w = worth(x); tl.last = x.days; if (tl.w < 0 && tl.first === null) tl.first = x.days; tl.low = Math.min(tl.low, tl.w); }
  };
  const { st } = playCareer(G, { seed: `sim-${s}`, ...(rules ? { rules } : {}), year, patron }, years, { ...STYLE_OF[name], ...botOpts }, watch);
  const S = st.me.stats;
  const acct = st.me.acct || {};
  // the books balance: every ducat in or out is booked
  const sum = Object.entries(acct).filter(([k]) => !k.startsWith('memo')).reduce((a, [, v]) => a + v, 0);
  const gap = Math.round(st.me.ducats - st.me.wagesOwed - G.params.start_ducats - sum);
  return { worth: worth(st), trade: S.trade_profit || 0, prize: S.prize_income || 0, goods: S.prize_goods || 0, customs: S.customs || 0, renown: st.me.renown, prizes: S.prizes, captive: st.me.captive,
    acct, neg: tl.first !== null ? 1 : 0, firstNeg: tl.first, below: tl.below / Math.max(1, st.days), low: tl.low, rank: C.rankOf(G, st), pos: worth(st) > 0 ? 1 : 0,
    ...(Math.abs(gap) > 3 ? { gap } : {}) };
}

/** Runs the careers, on `n` worker threads when n > 1 (the same numbers either way). */
async function runJobs(jobs, n) {
  if (n <= 1) return jobs.map(strategyCareer);
  const { Worker } = await import('node:worker_threads');
  const out = new Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, () => new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { argv: args, workerData: { worker: true } });
    let cur = -1;
    const feed = () => { if (next >= jobs.length) { w.terminate(); resolve(); return; } cur = next++; w.postMessage(jobs[cur]); };
    w.on('message', (r) => { out[cur] = r; feed(); });
    w.on('error', reject);
    w.on('online', feed);
  })));
  return out;
}

if (!isMainThread) {
  parentPort.on('message', (job) => parentPort.postMessage(strategyCareer(job)));
} else if (!args.includes('--duels-only')) {
  const tseeds = Number(opt('tseeds', 6));
  const pick = opt('strategies', null);
  const STYLES = pick ? Object.fromEntries(pick.split(',').map((k) => [k, STYLE_OF[k]])) : STYLE_OF;
  console.log(`## Strategies (${tseeds} seeds, ${years} years each, the bot)\n`);
  console.log('| start | patron | strategy | net worth | trade profit | prize income | goods of prizes sold | customs paid | renown | prizes | lost flagship |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|');
  const t0 = Date.now();
  const by = {};
  const unbooked = [];
  const onlyStarts = opt('starts', null)?.split(',').map(Number);
  const jobs = [];
  for (const start of G.starts.filter((x) => !onlyStarts || onlyStarts.includes(x.year))) {
    for (const patron of start.patrons.slice(0, 3)) {
      for (const name of Object.keys(STYLES)) for (let s = 1; s <= tseeds; s++) jobs.push({ year: start.year, patron, name, s });
    }
  }
  const results = await runJobs(jobs, Number(opt('jobs', 1)));
  for (const start of G.starts.filter((x) => !onlyStarts || onlyStarts.includes(x.year))) {
    for (const patron of start.patrons.slice(0, 3)) {
      for (const name of Object.keys(STYLES)) {
        const rows = jobs.map((j, k) => [j, results[k]]).filter(([j]) => j.year === start.year && j.patron === patron && j.name === name).map(([, r]) => r);
        for (const r of rows) if (r.gap !== undefined) unbooked.push(`${start.year} ${patron} ${name}: ${r.gap}`);
        (by[name] ||= []).push(...rows);
        const pk = `${name}|${patron}`;
        (by[pk] ||= []).push(...rows);
        const m = (k) => mean(rows.map((x) => x[k]));
        console.log(`| ${start.year} | ${patron} | ${name} | ${r0(m('worth'))} | ${r0(m('trade'))} | ${r0(m('prize'))} | ${r0(m('goods'))} | ${r0(m('customs'))} | ${r0(m('renown'))} | ${m('prizes').toFixed(1)} | ${m('captive').toFixed(2)} |`);
      }
    }
  }
  console.log('\n| strategy | careers | net worth | trade profit | prize income | renown | prizes | lost flagship |');
  console.log('|---|---|---|---|---|---|---|---|');
  for (const name of Object.keys(STYLES)) {
    const rows = by[name];
    const m = (k) => mean(rows.map((x) => x[k]));
    console.log(`| ${name} | ${rows.length} | ${r0(m('worth'))} | ${r0(m('trade'))} | ${r0(m('prize'))} | ${r0(m('renown'))} | ${m('prizes').toFixed(1)} | ${m('captive').toFixed(2)} |`);
  }
  console.log('\n| patron | raider: worth / prize income | trader: worth / trade profit | mixed: worth / trade + prize income |');
  console.log('|---|---|---|---|');
  const patrons = [...new Set(Object.keys(by).filter((k) => k.includes('|')).map((k) => k.split('|')[1]))];
  for (const p of patrons) {
    const m = (name, k) => mean((by[`${name}|${p}`] || []).map((x) => x[k]));
    console.log(`| ${p} | ${r0(m('raider', 'worth'))} / ${r0(m('raider', 'prize'))} | ${r0(m('trader', 'worth'))} / ${r0(m('trader', 'trade'))} | ${r0(m('mixed', 'worth'))} / ${r0(m('mixed', 'trade') + m('mixed', 'prize'))} |`);
  }
  // the books: where the money went, a career's mean, by kind
  const kinds = [...new Set(Object.values(by).flat().flatMap((r) => Object.keys(r.acct)))].sort();
  console.log('\n### The books (mean of a career, ducats; memo: money that never passed through the purse)\n');
  console.log(`| kind | ${Object.keys(STYLES).join(' | ')} |`);
  console.log(`|---|${Object.keys(STYLES).map(() => '---').join('|')}|`);
  for (const k of kinds) console.log(`| ${k} | ${Object.keys(STYLES).map((n) => r0(mean(by[n].map((x) => x.acct[k] || 0)))).join(' | ')} |`);
  console.log(`| *net, booked* | ${Object.keys(STYLES).map((n) => r0(mean(by[n].map((x) => Object.entries(x.acct).filter(([k]) => !k.startsWith('memo')).reduce((a, [, v]) => a + v, 0))))).join(' | ')} |`);
  const q = (a, p) => { const x = a.slice().sort((u, v) => u - v); return x.length ? x[Math.min(x.length - 1, Math.floor(p * x.length))] : 0; };
  console.log('\n| strategy | net worth: worst tenth | quarter | median | three quarters | best tenth | ends below its start |');
  console.log('|---|---|---|---|---|---|---|');
  for (const n of Object.keys(STYLES)) {
    const w = by[n].map((x) => x.worth);
    console.log(`| ${n} | ${[0.1, 0.25, 0.5, 0.75, 0.9].map((p) => r0(q(w, p))).join(' | ')} | ${pct(w.map((x) => (x < G.params.start_ducats + G.ships.fusta.price * G.params.used_ship ? 1 : 0)))} |`);
  }
  console.log('\n| strategy | careers ever below zero | first day below zero (median) | share of the career below zero | lowest net worth (mean) | ends positive | rank at the end (mean) |');
  console.log('|---|---|---|---|---|---|---|');
  for (const n of Object.keys(STYLES)) {
    const rows = by[n];
    const f = rows.map((x) => x.firstNeg).filter((x) => x !== null).sort((a, b) => a - b);
    console.log(`| ${n} | ${pct(rows.map((x) => x.neg))} | ${f.length ? f[Math.floor(f.length / 2)] : '–'} | ${pct(rows.map((x) => x.below))} | ${r0(mean(rows.map((x) => x.low)))} | ${pct(rows.map((x) => x.pos))} | ${mean(rows.map((x) => x.rank)).toFixed(1)} |`);
  }
  if (unbooked.length) console.log(`\nUnbooked money in ${unbooked.length} careers: ${unbooked.slice(0, 5).join('; ')}`);
  console.log(`\n(${((Date.now() - t0) / 1000).toFixed(0)} s)\n`);
}

if (!isMainThread) await new Promise(() => {}); // a worker waits for its jobs
if (args.includes('--trade-only')) process.exit(0);

// Duels: one ship against another, both captains the AI, in each wind force and sea.
function duel(a, b, force, sea, n = 16) {
  let wa = 0; let wb = 0; let draw = 0; let secs = 0;
  for (let k = 0; k < n; k++) {
    const spec = {
      seed: `duel|${a}|${b}|${force}|${k}`, wind: { from: (k * 47) % 360, force }, sea, hour: 11, goal: 'capture', auto: true,
      sides: [{ power: 'venezia', ships: [{ type: a, x: 0, y: 0, h: 0, morale: 65 }] }, { power: 'ottoman', ships: [{ type: b, x: 0, y: 1200, h: 180, morale: 65, kind: G.ships[b].class === 'sail' ? 'merchant' : 'warship' }], resolve: 0.8 }],
    };
    const B = runBattle(G, spec, []);
    const r = B.result;
    secs += r.seconds;
    const mine = r.ships[0].status;
    const theirs = r.ships[1].status;
    if (theirs === 'captured' || theirs === 'sunk') wa++;
    else if (mine === 'captured' || mine === 'sunk') wb++;
    else draw++;
  }
  return { wa: wa / n, wb: wb / n, draw: draw / n, secs: secs / n };
}

console.log('## Duels (16 each, AI against AI; roundships sail as merchants and run; wins of the first, of the second, neither)\n');
console.log('| first | second | wind 0 sea 0 | wind 2 sea 1 | wind 4 sea 2 | wind 6 sea 3 |');
console.log('|---|---|---|---|---|---|');
const pairs = [['galea', 'galeotta'], ['galea', 'nave'], ['galea', 'bertone'], ['galeotta', 'nave'], ['fusta', 'tartana'], ['galea', 'galeone'], ['galeazza', 'galea'], ['lanterna', 'galea'], ['brazzera', 'tartana']];
for (const [a, b] of pairs) {
  const cells = [[0, 0], [2, 1], [4, 2], [6, 3]].map(([f, s]) => { const d = duel(a, b, f, s); return `${Math.round(d.wa * 100)} / ${Math.round(d.wb * 100)} / ${Math.round(d.draw * 100)}`; });
  console.log(`| ${a} | ${b} | ${cells.join(' | ')} |`);
}

// The scenarios, both sides' captains the AI (a human from the deck does differently).
console.log('\n## Scenarios (12 seeds, AI against AI)\n');
console.log('| scenario | goal | wins | losses | neither |');
console.log('|---|---|---|---|---|');
for (const sc of G.scenarios) {
  const out = { win: 0, lose: 0, other: 0 };
  for (let k = 0; k < 12; k++) {
    const spec = { seed: `scen|${sc.id}|${k}`, wind: { from: sc.wind[0], force: sc.wind[1] }, sea: sc.sea, hour: sc.hour, goal: sc.goal, protect: sc.protect ?? -1, target: sc.target || null, auto: true,
      sides: [{ power: sc.power, ships: sc.mine.map((s) => ({ morale: 70, kind: s.name === 'nave' ? 'merchant' : 'warship', ...s })) }, { power: sc.enemy, ships: sc.theirs.map((s) => ({ morale: 65, ...s })), resolve: 0.85 }] };
    const r = runBattle(G, spec, []).result.outcome;
    out[r === 'win' ? 'win' : r === 'lose' ? 'lose' : 'other']++;
  }
  console.log(`| ${sc.id} | ${sc.goal} | ${out.win} | ${out.lose} | ${out.other} |`);
}
