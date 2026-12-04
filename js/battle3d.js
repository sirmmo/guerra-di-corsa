// A battle on the 3D sea: src/battle.js runs it in fixed steps of 0.2 s (five a second); this
// draws the state between steps, turns the battle's events into gunsmoke, splashes, sounds and
// messages, and turns the player's keys and buttons into orders. Every order is logged with the
// tick it took effect at: the campaign replays the battle from that log and gets the same result.
import { newBattle, step, DT, TPS, fighters, isNight, CADENCE } from '../src/battle.js';
import { fingerprint } from '../vendor/shared/fingerprint.js';

const KN = 0.5144;

export class BattleScene {
  constructor(G, view, spec, opts = {}) {
    this.G = G;
    this.view = view;
    this.spec = spec;
    this.opts = opts;
    this.t = opts.t || ((k) => k);
    this.B = newBattle(G, spec);
    this.orders = [];
    this.queue = [];
    this.acc = 0;
    this.speed = 1;
    this.paused = false;
    this.evIdx = 0;
    this.prev = this.B.ships.map((s) => ({ x: s.x, y: s.y, h: s.h }));
    this.messages = [];
    this.target = -1;
    this.via = null;
    this.done = false;
    view.clearShips();
    for (const s of this.B.ships) view.addShip(s.i, s.type, s.power === 'none' ? 'default' : s.power);
    view.follow = 0;
    view.setWeather({ windFrom: spec.wind?.from ?? 0, force: spec.wind?.force ?? 2, sea: spec.sea ?? 1, hour: spec.hour ?? 10, fog: spec.fog || 0 });
    view.look = { yaw: 0, pitch: -0.05, x: 0, z: 0 };
    this.place(0);
  }

  /** An order from the player, applied at the next step. */
  order(o) {
    if (this.B.over) return;
    this.queue.push(o);
  }

  helm(h) {
    const fs = this.B.ships[0];
    const o = { k: 'helm' };
    let changed = false;
    for (const k of ['rudder', 'cadence', 'sails']) {
      if (h[k] !== undefined && h[k] !== fs[k]) { o[k] = h[k]; changed = true; }
    }
    if (changed) this.order(o);
  }

  signal(sig) {
    const via = this.via || (isNight(this.B) ? 'lantern' : 'flag');
    this.order({ k: 'signal', sig, via, target: this.target });
    this.via = null;
  }

  update(realDt) {
    if (this.done) return;
    if (!this.paused) this.acc += Math.min(realDt, 0.1) * this.speed;
    let steps = 0;
    while (this.acc >= DT && !this.B.over && steps < 40) {
      this.prev = this.B.ships.map((s) => ({ x: s.x, y: s.y, h: s.h }));
      const now = this.queue.splice(0).map((o) => ({ ...o, t: this.B.tick }));
      this.orders.push(...now);
      step(this.G, this.B, now);
      this.acc -= DT;
      steps++;
      this.events();
    }
    this.place(Math.min(1, this.acc / DT));
    this.view.setHour(this.B.hour);
    if (this.B.over && !this.done) {
      this.done = true;
      this.fp = fingerprint(this.B.result);
      this.opts.onEnd?.(this.B.result, this.orders, this);
    }
  }

  place(alpha) {
    const B = this.B;
    for (const s of B.ships) {
      const p = this.prev[s.i] || s;
      let dh = s.h - p.h;
      if (dh > Math.PI) dh -= 2 * Math.PI;
      if (dh < -Math.PI) dh += 2 * Math.PI;
      const x = p.x + (s.x - p.x) * alpha;
      const y = p.y + (s.y - p.y) * alpha;
      const h = p.h + dh * alpha;
      const lit = s.side === 0 ? B.lanterns && isNight(B) : isNight(B) && !s.patrol;
      // grappled: which side the enemy lies on (+1 starboard), for the boarding party
      let board = 0;
      if (s.grapple >= 0) {
        const o = B.ships[s.grapple];
        board = Math.sin(Math.atan2(o.x - s.x, o.y - s.y) - s.h) >= 0 ? 1 : -1;
      }
      const d = this.G.ships[s.type];
      this.view.place(s.i, x, y, h, {
        board, soldiersFrac: d.soldiers ? s.soldiers / d.soldiers : 1,
        cadence: s.status === 'ok' && s.grapple < 0 ? s.cadence : 0, sails: s.sails, lit,
        dead: s.status === 'sunk' ? 'sunk' : s.status === 'ok' ? null : 'struck',
      });
    }
  }

  say(text, kind = '') {
    this.messages.push({ text, kind, at: performance.now() });
    if (this.messages.length > 6) this.messages.shift();
    this.opts.onMessage?.(text, kind);
  }

  events() {
    const B = this.B;
    const v = this.view;
    const t = this.t;
    const name = (i) => this.opts.shipName?.(B.ships[i]) || B.ships[i].type;
    while (this.evIdx < B.events.length) {
      const e = B.events[this.evIdx++];
      if (e.t < B.tick - 2) continue;
      const s = B.ships[e.i];
      switch (e.k) {
        case 'fire': {
          const d = this.G.ships[s.type];
          const g = d.guns.find((x) => x.id === e.gun);
          const arc = ((g?.arc || 0) * Math.PI) / 180;
          const a = s.h + arc;
          const off = g && g.arc !== 0 ? d.beam / 2 : d.length / 2;
          const x = s.x + Math.sin(a) * off;
          const y = s.y + Math.cos(a) * off;
          v.spark('flash', x, y, d.freeboard + 1);
          for (let k = 0; k < Math.min(4, e.n); k++) v.spark('smoke', x + (k - 1) * 2, y + k, d.freeboard + 1.5);
          const o = B.ships[e.j];
          if (e.hits < e.n) v.spark('splash', o.x + (Math.random() - 0.5) * 40, o.y + (Math.random() - 0.5) * 40, 0);
          if (e.hits > 0) v.spark('smoke', o.x, o.y, this.G.ships[o.type].freeboard + 2);
          this.opts.onSound?.('gun', Math.hypot(x - v.camera.position.x, y + v.camera.position.z), e.n);
          if (s.side === 0 && e.i === 0) this.say(t('bt.fired', { n: e.n, hits: e.hits }), 'fire');
          else if (e.j === 0) this.say(t('bt.hit_us', { hits: e.hits }), 'bad');
          break;
        }
        case 'ram': this.say(t('bt.ram')); this.opts.onSound?.('crash', 0); break;
        case 'grapple':
          this.say(t('bt.grapple', { a: name(e.i), b: name(e.j) }), 'board');
          this.opts.onSound?.('grapple', 0);
          break;
        case 'melee': {
          if (Math.random() < 0.5) {
            const o = B.ships[e.j];
            v.spark('smoke', (s.x + o.x) / 2 + (Math.random() - 0.5) * 8, (s.y + o.y) / 2 + (Math.random() - 0.5) * 8, 3);
            v.spark('shot', (s.x + o.x) / 2 + (Math.random() - 0.5) * 8, (s.y + o.y) / 2 + (Math.random() - 0.5) * 8, 3);
          }
          if (Math.random() < 0.3) this.opts.onSound?.('musket', 0);
          break;
        }
        case 'captured': {
          const by = B.ships[e.by];
          v.setFlag(e.i, by.power === 'none' ? 'default' : by.power);
          this.say(t(s.side === 0 ? 'bt.lost' : 'bt.taken', { a: name(e.i) }), s.side === 0 ? 'bad' : 'good');
          this.opts.onSound?.('cheer', 0);
          break;
        }
        case 'strike': this.say(t('bt.strike', { a: name(e.i) }), 'good'); break;
        case 'sunk': this.say(t('bt.sunk', { a: name(e.i) }), s.side === 0 ? 'bad' : 'good'); break;
        case 'fled': this.say(t('bt.fled', { a: name(e.i) })); break;
        case 'cut': this.say(t('bt.cut')); break;
        case 'signal': this.say(t('sig.sent', { sig: t(`sig.${e.sig}`), via: t(`sig.via_${e.via}`) }), 'sig'); this.opts.onSound?.(e.via === 'gun' ? 'gun' : 'whistle', 0, 1); break;
        case 'ack': this.say(t('sig.ack', { ship: name(e.i), sig: t(`sig.${e.sig}`) }), 'ack'); break;
        default: break;
      }
    }
  }

  /** What the HUD shows. */
  status() {
    const B = this.B;
    const fs = B.ships[0];
    const d = this.G.ships[fs.type];
    const grappled = fs.grapple >= 0 ? B.ships[fs.grapple] : null;
    return {
      knots: fs.v / KN, cadence: fs.cadence, sails: fs.sails, rudder: fs.rudder, hull: (100 * fs.hull) / fs.hullMax,
      morale: fs.morale, fatigue: fs.fatigue, hour: B.hour, windFrom: (B.wind.from * 180) / Math.PI, force: B.wind.force,
      night: isNight(B), lanterns: B.lanterns, freefire: B.flag.freefire, auto: B.flag.auto,
      guns: d.guns.map((g, i) => ({ id: g.id, n: g.n, ready: fs.guns[i] <= 0, left: fs.guns[i] / TPS })),
      board: grappled ? { mine: Math.round(fighters(this.G, fs)), theirs: Math.round(fighters(this.G, grappled)), posture: fs.posture, mor: Math.round(fs.morale), theirMor: Math.round(grappled.morale) } : null,
      crew: { sailors: fs.sailors, soldiers: fs.soldiers, rowers: fs.rowers },
      over: B.over, result: B.result, tick: B.tick, seconds: B.tick / TPS, pending: B.pending.length,
      speedTarget: CADENCE[fs.cadence],
    };
  }
}
