// The simulator: bot captains play careers (src/bot.js) from every start, under several patrons,
// over many seeds, with every battle auto-resolved; and duels between ship types in every wind,
// to see what the rules make of oars against sails. Prints the balance numbers (docs/BALANCE.md).
//   node tools/simulate.mjs [--seeds 12] [--years 6] [--set name=value ...] [--duels-only]
//     [--trade-only] [--tseeds 6]   the strategies: raider, trader and the mixed trader-privateer
import { load } from '../tests/load.mjs';
import { playCareer } from '../src/bot.js';
import { runBattle } from '../src/battle.js';
import * as C from '../src/campaign.js';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const sets = {};
args.forEach((a, i) => { if (a === '--set') { const [k, v] = args[i + 1].split('='); sets[k] = v; } });
const G = await load(sets);
const seeds = Number(opt('seeds', 12));
const years = Number(opt('years', 6));

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const pct = (a) => `${Math.round(100 * mean(a))}%`;
const r0 = (x) => Math.round(x);

if (!args.includes('--duels-only') && !args.includes('--trade-only')) {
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
if (!args.includes('--duels-only')) {
  const tseeds = Number(opt('tseeds', 6));
  const STYLES = { raider: {}, trader: { trade: 'trader' }, mixed: { trade: 'mixed' } };
  console.log(`## Strategies (${tseeds} seeds, ${years} years each, the bot)\n`);
  console.log('| start | patron | strategy | net worth | trade profit | prize income | goods of prizes sold | customs paid | renown | prizes | lost flagship |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|');
  const t0 = Date.now();
  const by = {};
  for (const start of G.starts) {
    for (const patron of start.patrons.slice(0, 3)) {
      for (const [name, style] of Object.entries(STYLES)) {
        const rows = [];
        for (let s = 1; s <= tseeds; s++) {
          const { st } = playCareer(G, { seed: `sim-${s}`, year: start.year, patron }, years, style);
          const S = st.me.stats;
          rows.push({ worth: worth(st), trade: S.trade_profit || 0, prize: S.prize_income || 0, goods: S.prize_goods || 0, customs: S.customs || 0, renown: st.me.renown, prizes: S.prizes, captive: st.me.captive });
        }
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
  console.log(`\n(${((Date.now() - t0) / 1000).toFixed(0)} s)\n`);
}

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
