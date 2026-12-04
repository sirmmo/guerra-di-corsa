// A battle at sea, in fixed steps of DT seconds, from a seed and a list of orders: the same
// setup and the same orders give the same battle, bit for bit, on any machine (src/dmath.js has
// the arithmetic; every draw comes from the battle's own generator). The 3D view (js/) draws
// this state and sends the player's orders into it; the campaign replays a fought battle from its
// orders, and auto-resolves one with no orders at all (both sides' captains are then the AI).
//
// The plane: x east, y north, metres; a heading h in radians clockwise from north (h = 0 sails
// towards +y). Wind `from` in radians the same way (where it blows from), force 0 (calm) to 6
// (a gale), sea state 0 (flat) to 4 (rough: galleys suffer).
//
// Orders: { t: tick, k: kind, ... } on the player's flagship (ship 0 of side 0) or the fleet:
//   helm     { rudder -1..1, cadence 0..4, sails true|false }  (the flagship, at once)
//   fire     the flagship's guns that bear fire on the nearest enemy in their arc
//   freefire { on }  the flagship fires on its own whenever a gun bears
//   posture  { p: assault | hold | reserve | cut }  the flagship's boarding party
//   signal   { sig: line | follow | chase | attack | board | retreat | hold, via: flag | lantern | gun, target }
//            to the other ships of side 0: each obeys when it has seen or heard it (a delay)
//   lanterns { on }  the stern lanterns lit or doused (at night: seen by the enemy, and needed for lantern signals)
//   auto     { on }  the flagship's own captain (the AI) takes the helm
import { sin, cos, atan2, wrap, hypot, clamp, rad, PI } from './dmath.js';
import { seedFrom, rand } from '../vendor/shared/rng.js';
import { fingerprint } from '../vendor/shared/fingerprint.js';

export const DT = 0.2;
export const TPS = 5;          // ticks a second
const KN = 0.5144;             // metres a second in a knot
export const CADENCE = [0, 0.35, 0.6, 0.8, 1.0];   // share of the sprint: fermo, adagio, voga, forza, arrancata
export const SIGNALS = ['line', 'follow', 'chase', 'attack', 'board', 'retreat', 'hold'];
const GUN_SIGNALS = ['chase', 'retreat', 'line'];   // the few a signal gun can mean

/** The setup of a battle, as the campaign or a scenario gives it. */
export function newBattle(G, spec) {
  const B = {
    v: 1, tick: 0, rng: seedFrom(`battle|${spec.seed}`), seed: spec.seed,
    wind: { from: rad(spec.wind?.from ?? 0), force: spec.wind?.force ?? 2 }, sea: spec.sea ?? 1,
    hour: spec.hour ?? 10, fog: spec.fog ?? 0, goal: spec.goal || 'capture', protect: spec.protect ?? -1,
    target: spec.target || null, limit: spec.limit ?? (spec.goal === 'slip' ? 25 : 15) * 60 * TPS,
    sides: spec.sides.map((s) => ({ power: s.power, kind: s.kind || 'warship' })),
    ships: [], pending: [], events: [], over: false, result: null, flag: { freefire: false, auto: !!spec.auto },
    lanterns: true, signals: [], board: [],
  };
  spec.sides.forEach((side, si) => {
    for (const s of side.ships) {
      const d = G.ships[s.type];
      if (!d) throw new Error(`unknown ship type ${s.type}`);
      const hull = d.hull * (s.hull ?? 100) / 100;
      B.ships.push({
        i: B.ships.length, side: si, type: s.type, name: s.name || null, power: s.power || side.power,
        kind: s.kind || side.kind || 'warship', ai: si !== 0 || B.ships.filter((x) => x.side === 0).length > 0 || !!spec.auto,
        x: s.x, y: s.y, h: rad(s.h ?? 0), v: (s.v ?? (d.class === 'galley' ? d.oar_cruise * 0.6 : d.sail_max * 0.5)) * KN,
        rudder: 0, cadence: d.class === 'galley' ? 2 : 0, sails: d.class === 'sail' || (B.wind.force >= 2 && !s.oarsOnly),
        hull, hullMax: d.hull, sailors: s.sailors ?? d.sailors, soldiers: s.soldiers ?? d.soldiers, rowers: s.rowers ?? d.rowers,
        morale: s.morale ?? 60, resolve: s.resolve ?? side.resolve ?? 0.7, fatigue: 0,
        guns: d.guns.map(() => 0), status: 'ok', grapple: -1, posture: 'hold', commit: 0.7, cut: 0,
        order: { k: si === 0 ? 'line' : 'auto', target: -1 }, patrol: !!s.patrol, alerted: !s.patrol, behind: !!s.behind,
        slot: 0, cargo: s.cargo || null,
      });
    }
  });
  // Stations in the line abreast: your ships by their place to the flagship's side.
  const mine = B.ships.filter((s) => s.side === 0);
  // each keeps the station it starts at, abreast of the flagship (in units of 70 m)
  if (mine.length) {
    const f = mine[0];
    for (const s of mine) s.slot = ((s.x - f.x) * cos(f.h) - (s.y - f.y) * sin(f.h)) / 70;
  }
  if (mine.length) mine[0].ai = !!spec.auto;
  // an auto-resolved fight: every captain of yours goes for the enemy
  if (spec.auto) for (const s of mine) s.order = { k: B.goal === 'escape' ? 'retreat' : 'chase', target: -1 };
  B.start = fingerprint(B);
  return B;
}

const def = (G, s) => G.ships[s.type];
const alive = (s) => s.status === 'ok';
const enemies = (B, s) => B.ships.filter((o) => o.side !== s.side && alive(o) && hostileSides(B, s.side, o.side));
const hostileSides = (B, a, b) => a !== b;
const dist = (a, b) => hypot(a.x - b.x, a.y - b.y);
const bearing = (a, b) => atan2(b.x - a.x, b.y - a.y);
export const isNight = (B) => B.hour < 6 || B.hour >= 20;

/** The ship's fighters in a boarding. */
export function fighters(G, s) {
  const d = def(G, s);
  return s.soldiers * s.commit + s.sailors * 0.5 + s.rowers * (d.fight_rowers || 0);
}

/** A rough strength: fighters and guns, for the AI's choices. */
export function strength(G, s) {
  const d = def(G, s);
  let guns = 0;
  for (const g of d.guns) guns += g.n * (g.hull + g.kill);
  return (s.soldiers + s.sailors * 0.5 + s.rowers * (d.fight_rowers || 0)) * (0.5 + s.morale / 100) + guns * 0.6 + s.hull * 0.3;
}

/** Driving force of the sails (0..1.1) at an angle `off` (radians) from the wind's eye. */
function sailDrive(d, off) {
  const up = rad(d.upwind);
  if (off <= up) return 0;
  const t = (off - up) / (PI - up);
  const square = d.masts.some((m) => m.rig === 'square');
  if (square) return t < 0.6 ? 0.45 + 0.55 * (t / 0.6) : 1.0 - 0.1 * ((t - 0.6) / 0.4);
  return t < 0.4 ? 0.6 + 0.4 * (t / 0.4) : 1.0 - 0.25 * ((t - 0.4) / 0.6);
}

/** The speed (m/s) the ship heads for, from its oars and sails, wind and sea. */
export function targetSpeed(G, B, s) {
  const d = def(G, s);
  let oars = 0;
  if (d.class === 'galley' && s.cadence > 0 && s.rowers > 0) {
    const men = clamp(s.rowers / Math.max(1, d.rowers), 0, 1);
    const tired = 1 - 0.45 * s.fatigue;
    const sea = 1 - 0.16 * B.sea;
    oars = d.oar_sprint * KN * CADENCE[s.cadence] * Math.sqrt(men) * tired * sea;
  }
  let sail = 0;
  if (s.sails && B.wind.force > 0) {
    const off = Math.abs(wrap(s.h - B.wind.from));
    const force = Math.min(1.15, B.wind.force / 4);
    sail = d.sail_max * KN * sailDrive(d, off) * force * (0.4 + 0.6 * clamp(s.hull / s.hullMax, 0, 1));
  }
  return Math.max(oars, sail) + 0.25 * Math.min(oars, sail);
}

function steerTo(s, want, gain = 1.5) {
  s.rudder = clamp(wrap(want - s.h) * gain, -1, 1);
}

/** The AI captain of one ship (every second). */
function think(G, B, s) {
  const d = def(G, s);
  const foes = enemies(B, s);
  const flagship = B.ships.find((x) => x.side === s.side && alive(x));
  if (s.patrol && !s.alerted) {
    // A patrol on its beat: spots enemies by day, or by their lanterns at night.
    const night = isNight(B);
    for (const f of foes) {
      const seeAt = night ? (B.lanterns && f.side === 0 ? 1500 : 450) : 2600 * (1 - 0.7 * B.fog);
      if (dist(s, f) < seeAt) s.alerted = true;
    }
    if (!s.alerted) { s.cadence = d.class === 'galley' ? 1 : 0; s.rudder = 0.15; return; }
  }
  if (s.behind && B.tick < 60 * TPS) { s.cadence = 2; s.rudder = 0; return; }
  const merchant = s.kind === 'merchant';
  let order = s.order.k;
  if (s.side === 0 && s === flagship && B.flag.auto) order = B.goal === 'escape' ? 'flee' : 'chase';
  if (s.side !== 0) order = merchant ? 'flee' : 'chase';
  if (s.side === 0 && merchant) order = 'flee';
  if (!foes.length) {
    // a ship that struck her colours is taken by going alongside
    const struck = B.ships.filter((o) => o.side !== s.side && o.status === 'struck');
    if (struck.length && s.kind !== 'merchant') {
      let tg = struck[0];
      for (const o of struck) if (dist(s, o) < dist(s, tg)) tg = o;
      steerTo(s, bearing(s, tg));
      s.cadence = d.class === 'galley' ? 2 : 0;
      s.sails = d.class === 'sail';
      return;
    }
    s.cadence = Math.min(s.cadence, 1); s.rudder = 0; return;
  }
  let near = foes[0];
  let nd = dist(s, near);
  for (const f of foes) { const dd = dist(s, f); if (dd < nd) { near = f; nd = dd; } }

  // Morale and the odds: merchants strike, outmatched warships run.
  const mine = strength(G, s);
  const theirs = strength(G, near);
  if (merchant && nd < 300 && mine < G.params.strike_ratio * theirs * (1.6 - s.resolve)) { strike(B, s); return; }
  if (!merchant && s.side !== 0 && mine < 0.3 * theirs && s.morale < 45 && s.grapple < 0) order = 'flee';
  if (s.morale < 18 && s.grapple < 0 && s.side !== 0) order = 'flee';

  if (s.side === 0 && s === flagship && B.flag.auto && B.goal === 'slip' && B.target) {
    // slipping through: straight for the bay, rowing easy, lanterns doused
    B.lanterns = false;
    steerTo(s, atan2(B.target[0] - s.x, B.target[1] - s.y));
    s.cadence = d.class === 'galley' ? 3 : 0;
    return;
  }
  if (s.side === 0 && s.kind !== 'merchant' && B.goal === 'protect' && (s !== flagship || B.flag.auto)) {
    // a guard: fight what comes near the ship in danger, else keep close to her
    const p = B.ships.filter((x) => x.side === 0)[B.protect];
    if (p && p !== s && alive(p)) {
      let threat = null;
      for (const f of foes) if (dist(f, p) < 600 && (!threat || dist(f, p) < dist(threat, p))) threat = f;
      if (!threat && dist(s, p) > 120) { steerTo(s, bearing(s, p)); s.cadence = d.class === 'galley' ? 2 : 0; return; }
      if (!threat) { s.cadence = 0; s.rudder = 0; return; }
      s.order = { k: 'attack', target: threat.i };
      order = 'attack';
    }
  }
  if (order === 'hold') { s.cadence = 0; s.rudder = 0; return; }
  if (order === 'flee' || order === 'retreat') {
    const away = bearing(near, s);
    let want = away;
    if (d.class === 'sail' || s.sails) {
      // run with the wind on the quarter, away from the enemy
      const down = B.wind.from + PI;
      const a1 = down + rad(35), a2 = down - rad(35);
      want = Math.abs(wrap(a1 - away)) < Math.abs(wrap(a2 - away)) ? a1 : a2;
      if (Math.abs(wrap(want - away)) > rad(100)) want = away;
    }
    steerTo(s, want);
    s.cadence = d.class === 'galley' ? (s.fatigue < 0.7 ? 4 : 3) : 0;
    s.sails = d.class === 'sail' || B.wind.force >= 2;
    return;
  }
  if (order === 'line' || order === 'follow') {
    if (!flagship || flagship === s) return;
    // keep station: abreast of the flagship (line) or in its wake (follow), 70 m apart
    const ox = order === 'line' ? s.slot * 70 : 0;
    const oy = order === 'line' ? 0 : -Math.abs(s.slot) * 90;
    const tx = flagship.x + ox * cos(flagship.h) + oy * sin(flagship.h);
    const ty = flagship.y - ox * sin(flagship.h) + oy * cos(flagship.h);
    const dd = hypot(tx - s.x, ty - s.y);
    const want = dd > 25 ? atan2(tx - s.x, ty - s.y) : flagship.h;
    steerTo(s, dd > 25 ? want : flagship.h);
    s.cadence = d.class === 'galley' ? clamp(flagship.cadence + (dd > 120 ? 1 : dd < 30 ? -1 : 0), 0, 4) : 0;
    s.sails = flagship.sails || d.class === 'sail';
    // close enemies are fought anyway
    if (nd < 220) order = 'chase';
    else return;
  }
  // chase, attack, board: close on the target, fire, board.
  let tgt = near;
  if ((order === 'attack' || order === 'board') && s.order.target >= 0 && alive(B.ships[s.order.target])) tgt = B.ships[s.order.target];
  const td = dist(s, tgt);
  // aim where it will be
  const lead = clamp(td / Math.max(1, s.v + 1), 0, 40);
  const px = tgt.x + sin(tgt.h) * tgt.v * lead * 0.6;
  const py = tgt.y + cos(tgt.h) * tgt.v * lead * 0.6;
  let want = atan2(px - s.x, py - s.y);
  if (d.class === 'sail') {
    // a roundship brings its broadside to bear, and cannot sail into the wind
    const off = Math.abs(wrap(want - B.wind.from));
    if (off < rad(d.upwind + 5)) want = B.wind.from + (wrap(want - B.wind.from) >= 0 ? 1 : -1) * rad(d.upwind + 8);
    if (td < 450) want = bearing(s, tgt) + (wrap(bearing(s, tgt) - s.h) > 0 ? -1 : 1) * rad(75);
  }
  steerTo(s, want);
  // galleys feared the high sides of a well-manned roundship: they stand off and use their guns
  const td0 = td;
  if (d.class === 'galley' && def(G, tgt).class === 'sail' && tgt.kind !== 'merchant' && fighters(G, tgt) > 0.7 * fighters(G, s) && s.grapple < 0) {
    steerTo(s, bearing(s, tgt));
    s.cadence = td0 > 320 ? 2 : td0 < 200 ? 0 : 1;
    s.sails = false;
    fireGuns(G, B, s, true);
    return;
  }
  if (d.class === 'galley') {
    s.cadence = td > 500 ? 3 : (s.fatigue < 0.75 ? 4 : 3);
    if (s.grapple >= 0) s.cadence = 0;
    s.sails = B.wind.force >= 3 && td > 800;
  }
  // boarding party: assault if we are the stronger, hold otherwise
  if (s.grapple >= 0) {
    const o = B.ships[s.grapple];
    const fm = fighters(G, s);
    const fo = fighters(G, o);
    s.posture = fm > fo * 0.9 ? 'assault' : 'hold';
    s.commit = 1;
  }
  if (s.side !== 0 || s !== flagship || B.flag.auto || B.flag.freefire) fireGuns(G, B, s, true);
}

function strike(B, s) {
  if (s.status !== 'ok') return;
  s.status = 'struck';
  s.cadence = 0;
  s.sails = false;
  B.events.push({ t: B.tick, k: 'strike', i: s.i });
}

/** Fires the guns that bear on an enemy and are loaded. `auto`: only at good range. */
function fireGuns(G, B, s, auto) {
  const d = def(G, s);
  const foes = enemies(B, s);
  if (!foes.length) return;
  d.guns.forEach((g, gi) => {
    if (s.guns[gi] > 0) return;
    let best = null;
    let bd = Infinity;
    for (const f of foes) {
      const dd = dist(s, f);
      if (dd > g.range) continue;
      const rel = Math.abs(wrap(bearing(s, f) - s.h - rad(g.arc)));
      if (rel > rad(g.half)) continue;
      if (dd < bd) { bd = dd; best = f; }
    }
    if (!best) return;
    if (auto && bd > g.range * 0.55 && !(g.id === 'corsia' && bd < g.range * 0.7)) return;
    s.guns[gi] = g.reload * TPS;
    const fd = def(G, best);
    let hits = 0;
    for (let k = 0; k < g.n; k++) {
      const p = g.hit * Math.pow(1 - bd / g.range, 0.8) * (1 - 0.1 * B.sea) * (1 - 0.5 * B.fog) * Math.pow(fd.length / 40, 0.3) * (isNight(B) ? 0.6 : 1);
      if (rand(B) < p) {
        hits++;
        const r = rand(B);
        best.hull -= g.hull * (0.7 + 0.6 * r);
        const killed = Math.round(g.kill * (0.6 + 0.8 * rand(B)));
        casualties(G, best, killed, g.arc === 0 && fd.class === 'galley' ? 0.55 : 0.35);
        best.morale = Math.max(0, best.morale - 1.6 - killed * 0.15);
      }
    }
    B.events.push({ t: B.tick, k: 'fire', i: s.i, j: best.i, gun: g.id, n: g.n, hits });
    if (best.hull <= 0 && best.status === 'ok') {
      best.status = 'sunk';
      best.hull = 0;
      if (best.grapple >= 0) { B.ships[best.grapple].grapple = -1; best.grapple = -1; }
      B.events.push({ t: B.tick, k: 'sunk', i: best.i });
    }
  });
}

/** Spreads `n` dead over the crew: `rowShare` of them at the benches. */
function casualties(G, s, n, rowShare) {
  let left = n;
  const take = (k, want) => { const x = Math.min(s[k], want); s[k] -= x; left -= x; };
  take('rowers', Math.round(n * rowShare));
  take('soldiers', Math.round(left * 0.65));
  take('sailors', left);
  if (left > 0) take('soldiers', left);
  if (left > 0) take('rowers', left);
}

function grapple(B, a, b) {
  a.grapple = b.i;
  b.grapple = a.i;
  a.cadence = 0;
  b.cadence = 0;
  B.events.push({ t: B.tick, k: 'grapple', i: a.i, j: b.i });
}

function melee(G, B, a, b) {
  const P = G.params;
  const mult = (s) => (s.posture === 'assault' ? [1.35, 0.85] : s.posture === 'reserve' ? [1.15, 1.1] : [0.75, 1.3]);
  const [aAtt, aDef] = mult(a);
  const [bAtt, bDef] = mult(b);
  const fa = fighters(G, a);
  const fb = fighters(G, b);
  const ka = P.board_rate * fa * (0.4 + a.morale / 100) * aAtt / bDef * DT;
  const kb = P.board_rate * fb * (0.4 + b.morale / 100) * bAtt / aDef * DT;
  const hurt = (s, k, f) => {
    if (k <= 0 || f <= 0) return;
    // fractional losses accumulate, so that small fights still end
    s.wound = (s.wound || 0) + k;
    const n = Math.floor(s.wound);
    if (n <= 0) return;
    s.wound -= n;
    const d = def(G, s);
    let left = n;
    const fromSoldiers = Math.min(s.soldiers, Math.ceil(left * 0.7));
    s.soldiers -= fromSoldiers; left -= fromSoldiers;
    const fromSailors = Math.min(s.sailors, left);
    s.sailors -= fromSailors; left -= fromSailors;
    if (left > 0 && d.fight_rowers > 0) s.rowers = Math.max(0, s.rowers - left);
    s.morale = Math.max(0, s.morale - n * 120 / Math.max(10, f));
  };
  hurt(b, ka, fb);
  hurt(a, kb, fa);
  if (B.tick % TPS === 0) B.events.push({ t: B.tick, k: 'melee', i: a.i, j: b.i, fa: Math.round(fighters(G, a)), fb: Math.round(fighters(G, b)) });
  const broken = (s) => s.morale < 12 || fighters(G, s) < 3;
  if (broken(b) || broken(a)) {
    const loser = broken(b) && (!broken(a) || fighters(G, b) <= fighters(G, a)) ? b : a;
    const winner = loser === a ? b : a;
    loser.status = 'captured';
    loser.capturedBy = winner.side;
    loser.grapple = -1;
    winner.grapple = -1;
    winner.morale = Math.min(100, winner.morale + 8);
    B.events.push({ t: B.tick, k: 'captured', i: loser.i, by: winner.i });
  }
}

function deliverSignals(G, B) {
  const keep = [];
  for (const p of B.pending) {
    if (p.at > B.tick) { keep.push(p); continue; }
    const s = B.ships[p.ship];
    if (!alive(s)) continue;
    s.order = { k: p.sig, target: p.target ?? -1 };
    B.events.push({ t: B.tick, k: 'ack', i: s.i, sig: p.sig });
  }
  B.pending = keep;
}

function applyOrder(G, B, o) {
  const fs = B.ships.find((s) => s.side === 0);
  if (!fs) return;
  switch (o.k) {
    case 'helm':
      if (o.rudder !== undefined) fs.rudder = clamp(o.rudder, -1, 1);
      if (o.cadence !== undefined) fs.cadence = clamp(Math.round(o.cadence), 0, 4);
      if (o.sails !== undefined) fs.sails = !!o.sails;
      break;
    case 'fire': if (alive(fs)) fireGuns(G, B, fs, false); break;
    case 'freefire': B.flag.freefire = !!o.on; break;
    case 'auto': B.flag.auto = !!o.on; fs.ai = !!o.on; break;
    case 'lanterns': B.lanterns = !!o.on; break;
    case 'posture':
      if (o.p === 'cut') { fs.cut = 6 * TPS; fs.posture = 'hold'; } else { fs.posture = o.p; fs.commit = o.p === 'reserve' ? 1 : o.p === 'assault' ? 0.85 : 0.6; }
      break;
    case 'board': fs.wantBoard = true; break;
    case 'signal': {
      if (!SIGNALS.includes(o.sig)) break;
      const via = o.via || (isNight(B) ? 'lantern' : 'flag');
      if (via === 'gun' && !GUN_SIGNALS.includes(o.sig)) break;
      if (via === 'lantern' && !B.lanterns) break;
      B.signals.push({ t: B.tick, sig: o.sig, via });
      B.events.push({ t: B.tick, k: 'signal', sig: o.sig, via });
      for (const s of B.ships) {
        if (s.side !== 0 || s === fs || !alive(s)) continue;
        const dd = dist(fs, s);
        let delay;
        if (via === 'gun') delay = G.params.signal_gun + dd / 340 + rand(B) * 2;
        else {
          delay = G.params.signal_flag + dd / 120 + rand(B) * 4;
          if (via === 'lantern') delay *= 1.5;
          delay *= 1 + B.fog * 3;
        }
        B.pending.push({ at: B.tick + Math.max(1, Math.round(delay * TPS)), ship: s.i, sig: o.sig, target: o.target ?? -1 });
      }
      break;
    }
    default: break;
  }
}

/** One step of DT seconds, applying the orders given for this tick. */
export function step(G, B, orders = []) {
  if (B.over) return B;
  for (const o of orders) applyOrder(G, B, o);
  deliverSignals(G, B);
  const ships = B.ships;
  if (B.tick % TPS === 0) for (const s of ships) if (alive(s) && s.ai) think(G, B, s);
  // the player's flagship, steered by hand, still lets its gunners and boarders act
  const fs = ships.find((s) => s.side === 0);
  if (fs && alive(fs) && !fs.ai && fs.grapple >= 0 && B.tick % TPS === 0 && fs.posture === 'hold' && fs.commit < 0.6) fs.commit = 0.6;

  for (const s of ships) {
    const d = def(G, s);
    for (let g = 0; g < s.guns.length; g++) if (s.guns[g] > 0) s.guns[g]--;
    if (s.status === 'sunk') { s.v = Math.max(0, s.v - 0.5 * DT); continue; }
    if (s.status !== 'ok' || s.grapple >= 0) {
      s.v = Math.max(0, s.v - 0.6 * DT);
      if (s.grapple >= 0) {
        const o = ships[s.grapple];
        // lashed together, side by side: they drift as one, a beam apart
        const dx = o.x - s.x;
        const dy = o.y - s.y;
        const dd = hypot(dx, dy) || 1;
        const sep = (d.beam + def(G, o).beam) / 2 + 1.5;
        const k = ((dd - sep) / dd) * 0.03;
        s.x += dx * k;
        s.y += dy * k;
      }
      s.x += sin(s.h) * s.v * DT;
      s.y += cos(s.h) * s.v * DT;
      continue;
    }
    // rowers tire at the sprint and rest below it
    if (d.class === 'galley') {
      if (s.cadence === 4) s.fatigue = Math.min(1, s.fatigue + DT / 150);
      else if (s.cadence === 3) s.fatigue = Math.min(1, s.fatigue + DT / 900);
      else s.fatigue = Math.max(0, s.fatigue - DT / (s.cadence === 0 ? 60 : 200));
    }
    const want = targetSpeed(G, B, s);
    const tau = d.class === 'galley' ? 7 : 18;
    s.v += (want - s.v) * Math.min(1, DT / tau);
    // galleys turn on their oars even when slow; roundships need way on
    const steer = d.class === 'galley' ? 0.45 + 0.55 * clamp(s.v / 2, 0, 1) : clamp(s.v / 1.5, 0.1, 1);
    s.h = wrap(s.h + rad(d.turn) * s.rudder * steer * DT);
    s.x += sin(s.h) * s.v * DT;
    s.y += cos(s.h) * s.v * DT;
    if (s.cut > 0) s.cut--;
  }

  // Contact: hostile ships alongside grapple (if either side means to board), and rams hurt.
  for (let a = 0; a < ships.length; a++) {
    const A = ships[a];
    if (!alive(A) || A.grapple >= 0) continue;
    for (let b = a + 1; b < ships.length; b++) {
      const Bs = ships[b];
      if (!alive(Bs) || Bs.grapple >= 0 || A.side === Bs.side || !hostileSides(B, A.side, Bs.side)) continue;
      const reach = (def(G, A).beam + def(G, Bs).beam) / 2 + 6;
      const dd = dist(A, Bs);
      if (dd > reach + Math.min(def(G, A).length, def(G, Bs).length) * 0.35) continue;
      const rv = hypot(sin(A.h) * A.v - sin(Bs.h) * Bs.v, cos(A.h) * A.v - cos(Bs.h) * Bs.v);
      if (rv > 2.5 && !A.rammed && !Bs.rammed) {
        A.hull -= rv * 1.2; Bs.hull -= rv * 1.6;
        A.rammed = Bs.rammed = true;
        B.events.push({ t: B.tick, k: 'ram', i: A.i, j: Bs.i });
      }
      const wants = (s) => s.ai ? s.kind !== 'merchant' : (s.wantBoard || s.posture === 'assault' || s.posture === 'reserve');
      if ((wants(A) || wants(Bs)) && A.cut <= 0 && Bs.cut <= 0) grapple(B, A, Bs);
    }
  }
  for (const s of ships) if (s.rammed && B.tick % (TPS * 4) === 0) s.rammed = false;

  // Boarding fights, once per pair; cut grapples part.
  for (const s of ships) {
    if (!alive(s) || s.grapple < 0 || s.grapple < s.i) continue;
    const o = ships[s.grapple];
    if (!alive(o)) { s.grapple = -1; continue; }
    const cutter = [s, o].find((x) => x.cut > 0 && x.cut <= 1);
    if (cutter) {
      const other = cutter === s ? o : s;
      if (fighters(G, cutter) >= 0.4 * fighters(G, other)) {
        s.grapple = -1; o.grapple = -1;
        cutter.h = wrap(cutter.h + PI * 0.5);
        B.events.push({ t: B.tick, k: 'cut', i: cutter.i, j: other.i });
        continue;
      }
    }
    melee(G, B, s, o);
  }

  // Captured ships that struck are taken by the nearest enemy that comes alongside.
  for (const s of ships) {
    if (s.status !== 'struck') continue;
    for (const o of ships) {
      if (!alive(o) || o.side === s.side || !hostileSides(B, o.side, s.side)) continue;
      if (dist(o, s) < 60) {
        s.status = 'captured'; s.capturedBy = o.side;
        B.events.push({ t: B.tick, k: 'captured', i: s.i, by: o.i });
        break;
      }
    }
  }

  // Ships out of the fight: far from every enemy.
  if (B.tick % TPS === 0) {
    for (const s of ships) {
      if (!alive(s)) continue;
      const foes = enemies(B, s);
      if (!foes.length) continue;
      let nd = Infinity;
      for (const f of foes) nd = Math.min(nd, dist(s, f));
      if (nd > 3200 && !s.patrol) { s.status = 'fled'; B.events.push({ t: B.tick, k: 'fled', i: s.i }); }
    }
  }
  for (const s of ships) {
    if (s.status === 'ok' && s.hull <= 0) { s.status = 'sunk'; s.hull = 0; B.events.push({ t: B.tick, k: 'sunk', i: s.i }); }
  }

  B.hour += DT / 3600;
  if (B.hour >= 24) B.hour -= 24;
  B.tick++;
  if (B.events.length > 400) B.events.splice(0, B.events.length - 400);
  checkEnd(G, B);
  return B;
}

function checkEnd(G, B) {
  const mine = B.ships.filter((s) => s.side === 0);
  const theirs = B.ships.filter((s) => s.side === 1);
  const fs = mine[0];
  // a ship that struck is not out of the fight until someone takes possession of her
  const out = (s) => s.status !== 'ok' && !(s.status === 'struck' && s.side === 1 && mine.some((m) => m.status === 'ok'));
  let outcome = null;
  // defending a ship, what counts is that ship; otherwise the flagship
  if (B.goal !== 'protect' && out(fs) && fs.status !== 'fled') outcome = 'lose';
  else if (B.goal === 'escape') {
    if (fs.status === 'fled' || theirs.every((s) => out(s) || dist(s, fs) > 3000)) outcome = 'win';
  } else if (B.goal === 'slip') {
    if (B.target && hypot(fs.x - B.target[0], fs.y - B.target[1]) < 180) outcome = 'win';
  } else if (B.goal === 'protect') {
    const p = mine[B.protect];
    if (p && (p.status === 'captured' || p.status === 'sunk')) outcome = 'lose';
    else if (theirs.every(out)) outcome = 'win';
  } else if (theirs.every(out)) {
    const taken = theirs.some((s) => s.status === 'captured' && s.capturedBy === 0) || theirs.some((s) => s.status === 'sunk');
    outcome = taken ? 'win' : 'draw';
  }
  if (!outcome && fs.status === 'fled') outcome = 'escaped';
  // holding out to the end wins a defence or an escape
  if (!outcome && B.tick >= B.limit) outcome = B.goal === 'protect' || B.goal === 'escape' ? 'win' : 'draw';
  if (outcome) {
    B.over = true;
    B.result = summary(B, outcome);
  }
}

function summary(B, outcome) {
  return {
    outcome, ticks: B.tick, seconds: Math.round(B.tick / TPS),
    ships: B.ships.map((s) => ({ i: s.i, side: s.side, type: s.type, status: s.status, capturedBy: s.capturedBy ?? null,
      hull: Math.max(0, Math.round(s.hull * 10) / 10), sailors: s.sailors, soldiers: s.soldiers, rowers: s.rowers,
      morale: Math.round(s.morale) })),
  };
}

/**
 * Runs a battle to its end from its setup and an order log ([{t, k, ...}] sorted by t), as the
 * campaign does to replay one (and to auto-resolve one, with no orders). Returns the battle.
 */
export function runBattle(G, spec, orders = [], maxTicks = 30 * 60 * TPS) {
  const B = newBattle(G, spec);
  let oi = 0;
  while (!B.over && B.tick < maxTicks) {
    const now = [];
    while (oi < orders.length && orders[oi].t <= B.tick) now.push(orders[oi++]);
    step(G, B, now);
  }
  if (!B.over) { B.over = true; B.result = summary(B, 'draw'); }
  B.fp = fingerprint(B.result);
  return B;
}
