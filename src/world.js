// The world: Le Mude's ports and lanes with the corsairs' age's additions, as one graph; the
// seas (Le Mude's regions); the goods (Le Mude's and the war goods) and their value a ton; the powers, who held which port in
// 1509 (Le Mude's owners of 1400 moved on by Le Mude's own timeline, then renamed by [merge]),
// and who is whose enemy in a given year.
import { cos, PI } from './dmath.js';

const KM_DEG = 111.32;

export function buildWorld(src) {
  const ports = [];
  const portIdx = {};
  const add = (f, mude) => {
    const p = f.properties;
    portIdx[p.id] = ports.length;
    ports.push({
      id: p.id, idx: ports.length, mude, name_en: p.name_en, name_it: p.name_it, period: p.name_period,
      period_note: p.name_period_note, wikidata: p.wikidata, lat: p.lat, lon: p.lon,
      from: p.from || null, until: p.until || null, sea: p.sea || null,
    });
  };
  for (const f of src.mudePorts.features) add(f, true);
  for (const f of src.corsaPorts.features) add(f, false);

  // Seas: Le Mude's regions; each leg is in one.
  const seas = {};
  for (const r of src.mudeRoutes.region || []) seas[r.id] = { id: r.id, name_en: r.name_en, name_it: r.name_it, danger: r.danger, corsairs: r.corsairs };
  const legSea = { ...(src.mudeRoutes.legs || {}) };

  const legs = [];
  const legKey = {};
  const graph = ports.map(() => []);
  const addLane = (f, mude) => {
    const { from, to, km } = f.properties;
    if (!(from in portIdx) || !(to in portIdx)) return;
    const a = portIdx[from];
    const b = portIdx[to];
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (key in legKey) return;
    const sea = f.properties.sea || legSea[`${from}-${to}`] || legSea[`${to}-${from}`] || ports[a].sea || ports[b].sea || 'tyrrhenian';
    legKey[key] = legs.length;
    legs.push({ a, b, km, sea, mude, coords: f.geometry.coordinates });
    graph[a].push(b);
    graph[b].push(a);
  };
  for (const f of src.mudeLanes.features) addLane(f, true);
  for (const f of src.corsaLanes.features) addLane(f, false);
  for (const p of ports) {
    if (!p.sea) {
      const l = legs.find((x) => x.a === p.idx || x.b === p.idx);
      p.sea = l ? l.sea : 'tyrrhenian';
    }
  }

  // Goods: Le Mude's, with a value a ton (the mean of its prices, ducats a unit, by its unit's weight).
  // The corsairs' age adds its war goods (world/corsa/goods.toml) in the same format.
  const goods = {};
  for (const [file, mude] of [[src.mudeGoods, true], [src.corsaGoods || {}, false]]) {
    for (const g of file.good || []) {
      const prices = Object.values(g.price || {});
      const mean = prices.length ? prices.reduce((s, x) => s + x, 0) / prices.length : 0;
      goods[g.id] = {
        id: g.id, name_en: g.name_en, name_it: g.name_it, group: g.group, kg: g.kg, perTon: (mean * 1000) / g.kg, price: g.price || {},
        unit_en: g.unit_en, unit_it: g.unit_it, depth: g.depth || 100, fine: !!g.fine, note: g.note || '', mude,
      };
    }
  }

  // Powers.
  const powers = {};
  for (const p of src.mudePowers.power || []) powers[p.id] = { id: p.id, name_en: p.name_en, name_it: p.name_it, color: p.color, mude: true, patente: false, home: [], court: 0, faith: 'christian', flag: p.id };
  for (const p of src.corsaPowers.power || []) powers[p.id] = { ...(powers[p.id] || {}), ...p, mude: !!powers[p.id] };
  const merge = src.corsaPowers.merge || {};
  const rename = (id) => merge[id] || id;

  // Owners in 1509: Le Mude's of 1400, its timeline's `owner` lines, renamed; then the new ports.
  const owners1509 = {};
  for (const [port, pw] of Object.entries(src.mudePowers.owner || {})) owners1509[port] = pw;
  const mudeEvents = (src.mudeTimeline.event || []).slice().sort((x, y) => String(x.date).localeCompare(String(y.date)));
  for (const e of mudeEvents) {
    for (const line of e.do || []) {
      const w = line.trim().split(/\s+/);
      if (w[0] === 'owner' && w.length === 3) owners1509[w[1]] = w[2];
    }
  }
  for (const k of Object.keys(owners1509)) owners1509[k] = rename(owners1509[k]);
  for (const [port, pw] of Object.entries(src.corsaPowers.owner || {})) owners1509[port] = pw;
  for (const p of ports) if (!(p.id in owners1509)) owners1509[p.id] = 'spain';

  const relations = {
    hostility: src.corsaPowers.hostility || [], contested: src.corsaPowers.contested || [],
    war: src.corsaPowers.war || [], friend: src.corsaPowers.friend || [],
  };

  return { ports, portIdx, legs, legKey, graph, seas, goods, powers, owners1509, relations, mudeEvents: mudeEvents.length };
}

const inList = (x, l) => (Array.isArray(l) ? l.includes(x) : l === x);
const inYears = (y, r) => (r.from === undefined || y >= r.from) && (r.until === undefined || y < r.until);

/**
 * How power `a` stands towards power `b` in `year`, with the wars the state adds or ends
 * (`extra`: { 'a|b': 'war' | 'peace' }): 'war' (lawful prey both ways), 'hostile' (the same: the
 * faith's war at sea), 'contested', 'friend', or 'peace'.
 */
export function relation(W, a, b, year, extra = {}) {
  if (!a || !b || a === b) return 'self';
  const key = a < b ? `${a}|${b}` : `${b}|${a}`;
  // a war or a peace the history declared ({ s, y }): a dated war that begins after it wins
  const x = extra[key];
  const R = W.relations;
  for (const w of R.war) {
    if ((w.a === a && w.b === b) || (w.a === b && w.b === a)) {
      for (const [y0, y1] of w.years) {
        if (year >= y0 && year <= y1 && !(x && x.s === 'peace' && x.y >= y0)) return 'war';
      }
    }
  }
  if (x && x.s === 'war') return 'war';
  if (x && x.s === 'peace') return 'peace';
  for (const f of R.friend) {
    if (!inYears(year, f)) continue;
    if ((inList(a, f.a) && inList(b, f.b)) || (inList(b, f.a) && inList(a, f.b))) return 'friend';
  }
  for (const h of R.hostility) {
    if (!inYears(year, h)) continue;
    if ((inList(a, h.a) && inList(b, h.b)) || (inList(b, h.a) && inList(a, h.b))) return 'hostile';
  }
  for (const c of R.contested) {
    if (!inYears(year, c)) continue;
    if ((inList(a, c.a) && inList(b, c.b)) || (inList(b, c.a) && inList(a, c.b))) return 'contested';
  }
  return 'peace';
}

export const isEnemy = (rel) => rel === 'war' || rel === 'hostile';

/** Shortest path (by km) between two ports over the lanes, avoiding closed ports: [port indices] or null. */
export function shortestPath(W, from, to, blocked = () => false) {
  const n = W.ports.length;
  const dist = new Array(n).fill(Infinity);
  const prev = new Array(n).fill(-1);
  const done = new Array(n).fill(false);
  dist[from] = 0;
  for (;;) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u < 0 || u === to) break;
    done[u] = true;
    for (const v of W.graph[u]) {
      if (v !== to && blocked(v)) continue;
      const leg = W.legs[W.legKey[u < v ? `${u}-${v}` : `${v}-${u}`]];
      const d = dist[u] + leg.km;
      if (d < dist[v]) { dist[v] = d; prev[v] = u; }
    }
  }
  if (dist[to] === Infinity) return null;
  const path = [to];
  while (path[0] !== from) path.unshift(prev[path[0]]);
  return path;
}

export function legOf(W, a, b) {
  return W.legs[W.legKey[a < b ? `${a}-${b}` : `${b}-${a}`]];
}

/** A point at `km` along the lane from port a to port b: [lon, lat] (for the chart). */
export function alongLeg(W, a, b, km) {
  const leg = legOf(W, a, b);
  let pts = leg.coords;
  if (leg.a !== a) pts = pts.slice().reverse();
  let left = km;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const dx = (x1 - x0) * KM_DEG * cos((y0 * PI) / 180);
    const dy = (y1 - y0) * KM_DEG;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (left <= d || i === pts.length - 1) {
      const t = d > 0 ? Math.min(1, left / d) : 0;
      return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
    }
    left -= d;
  }
  return pts[pts.length - 1];
}

