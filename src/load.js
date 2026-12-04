// Loads Guerra di Corsa: the game folder (game/) and the world (world/mude: Le Mude's world,
// copied; world/corsa: what the corsairs' age adds), into one plain definition `G` the rules
// read. It runs in Node (tests, simulator) and in the browser alike: `read(path)` returns a
// file's text (a Promise), paths relative to the repository's root.
//
// Every number in game/*.toml, rules.gbx and events.cor may be a $param from game/params.toml;
// `overrides` replace them (the simulator's --set). Errors name the file and line.
import { parseToml } from '../vendor/shared/toml.js';
import { readParams, applyParams, substitute } from '../vendor/shared/params.js';
import { Rules, compile } from '../vendor/shared/glassbox.js';
import { compileScript } from './script.js';
import { parseEffects } from './effects.js';
import { buildWorld } from './world.js';
import { buildMarkets } from './market.js';

export const GAME_FILES = ['game/game.toml', 'game/params.toml', 'game/ships.toml', 'game/rules.gbx', 'game/events.cor',
  'game/i18n/it.toml', 'game/i18n/en.toml'];
export const WORLD_FILES = ['world/mude/ports.geojson', 'world/mude/lanes.geojson', 'world/mude/powers.toml',
  'world/mude/routes.toml', 'world/mude/goods.toml', 'world/mude/timeline.toml',
  'world/corsa/ports.geojson', 'world/corsa/lanes.geojson', 'world/corsa/powers.toml', 'world/corsa/timeline.toml',
  'world/corsa/goods.toml', 'world/corsa/markets.toml'];
/** Only the chart needs these (big): loaded by the page, not by the rules. */
export const CHART_FILES = ['world/mude/coast.geojson', 'world/mude/rivers.geojson'];

const toml = (text, file) => parseToml(text, file).value;

/** Flattens an i18n table: { a: { b: 'x' } } -> { 'a.b': 'x' }. */
export function flatten(obj, pre = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = pre ? `${pre}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

export async function loadGame(read, overrides = {}) {
  const files = {};
  await Promise.all([...GAME_FILES, ...WORLD_FILES].map(async (f) => { files[f] = await read(f); }));
  return buildGame(files, overrides);
}

/** The definition from the files' texts (synchronous: the tests build variants with it). */
export function buildGame(files, overrides = {}) {
  const params = applyParams(readParams(files['game/params.toml'], 'game/params.toml'), overrides);
  const sub = (f) => substitute(params, f, files[f]);
  const game = toml(sub('game/game.toml'), 'game/game.toml');
  const shipsFile = toml(sub('game/ships.toml'), 'game/ships.toml');
  const P = {};
  for (const [k, v] of Object.entries(params)) P[k] = Number.isFinite(Number(v)) ? Number(v) : v;

  const corsaGoods = toml(files['world/corsa/goods.toml'], 'world/corsa/goods.toml');
  const world = buildWorld({
    corsaGoods,
    mudePorts: JSON.parse(files['world/mude/ports.geojson']),
    mudeLanes: JSON.parse(files['world/mude/lanes.geojson']),
    mudePowers: toml(files['world/mude/powers.toml'], 'world/mude/powers.toml'),
    mudeRoutes: toml(files['world/mude/routes.toml'], 'world/mude/routes.toml'),
    mudeGoods: toml(files['world/mude/goods.toml'], 'world/mude/goods.toml'),
    mudeTimeline: toml(files['world/mude/timeline.toml'], 'world/mude/timeline.toml'),
    corsaPorts: JSON.parse(files['world/corsa/ports.geojson']),
    corsaLanes: JSON.parse(files['world/corsa/lanes.geojson']),
    corsaPowers: toml(files['world/corsa/powers.toml'], 'world/corsa/powers.toml'),
  });

  // Ships.
  const ships = {};
  for (const s of shipsFile.ship) {
    ships[s.id] = {
      lanterns: 1, jib: false, benches: 0, per_oar: 0, fight_rowers: 0, oar_sprint: 0, oar_cruise: 0, guns: [], ...s,
    };
    ships[s.id].crew = s.sailors + s.soldiers + s.rowers;
  }
  const shipSources = shipsFile.source || {};

  // The names the effects and conditions may use.
  const names = {
    ports: new Set(world.ports.map((p) => p.id)), powers: new Set(Object.keys(world.powers)),
    seas: new Set(Object.keys(world.seas)), goods: new Set(Object.keys(world.goods)),
    groups: new Set(Object.values(world.goods).map((g) => g.group)), maps: new Set((game.map || []).map((m) => m.id)),
  };

  // The history: the corsairs' age's timeline, each event's effects compiled.
  const tl = toml(sub('world/corsa/timeline.toml'), 'world/corsa/timeline.toml');
  const timeline = (tl.event || []).map((e) => ({
    ...e,
    year: Number(String(e.date).slice(0, 4)),
    day: dayOf(String(e.date)),
    effects: parseEffects(e.do || [], 'world/corsa/timeline.toml', `event ${e.id}`, names),
    options: (e.option || []).map((o) => ({ ...o, effects: parseEffects(o.do || [], 'world/corsa/timeline.toml', `event ${e.id} option ${o.id}`, names) })),
  }));
  timeline.sort((a, b) => a.year - b.year || a.day - b.day || (a.id < b.id ? -1 : 1));

  // GlassBox: the ports are its places, the lanes its graph.
  const gb = new Rules();
  for (const m of game.map || []) gb.declareMap(m.id, { decay: m.decay || 0, diffuse: m.diffuse || 0, min: m.min ?? 0, max: m.max ?? 1e9 });
  const portDefs = game.ports || {};
  const unitIds = new Set(portDefs.default?.units || []);
  for (const d of Object.values(portDefs)) for (const u of d.units || []) unitIds.add(u);
  for (const u of unitIds) gb.declareUnit(u, u);
  const scripts = {};
  const events = [];
  for (const f of game.scripts || []) {
    const path = `game/${f}`;
    const text = sub(path);
    const { rest } = compile(gb, path, text, ['event']);
    if (rest.length) events.push(...compileScript(path, rest, names));
    scripts[f] = text;
  }

  const portInfo = world.ports.map((p) => ({ ...(portDefs.default || {}), ...(portDefs[p.id] || {}) }));
  // The ports' markets: what each trades and its normal prices (src/market.js).
  const market = buildMarkets(world, portInfo, toml(files['world/corsa/markets.toml'], 'world/corsa/markets.toml'), corsaGoods.war);
  for (const g of market.war) if (!world.goods[g]) throw new Error(`world/corsa/goods.toml: [war] names an unknown good ${g}`);

  const texts = {
    it: flatten(toml(files['game/i18n/it.toml'], 'game/i18n/it.toml')),
    en: flatten(toml(files['game/i18n/en.toml'], 'game/i18n/en.toml')),
  };

  return {
    id: game.id, name: game.name, version: game.version, language: game.language || 'it', languages: game.languages || ['it'],
    firstYear: game.first_year, lastYear: game.last_year, params: P, game, ships, shipSources, world, names,
    timeline, gb, events, portInfo, market, ranks: game.rank, starts: game.start, traffic: game.traffic || [],
    scenarios: game.scenario || [], texts,
  };
}

const MONTH_DAYS = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

/** The day of the year (0-364) of a date written YYYY, YYYY-MM or YYYY-MM-DD (a bare year: spring, day 90). */
export function dayOf(date) {
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(date);
  if (!m) return 90;
  if (!m[2]) return 90;
  const mo = Number(m[2]) - 1;
  const d = m[3] ? Number(m[3]) - 1 : 0;
  return MONTH_DAYS[mo] + d;
}

export function dateOfDay(year, day) {
  let mo = 11;
  while (mo > 0 && MONTH_DAYS[mo] > day) mo--;
  return { year, month: mo + 1, day: day - MONTH_DAYS[mo] + 1 };
}
