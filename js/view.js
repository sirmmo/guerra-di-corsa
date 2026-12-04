// The 3D view: the renderer, the sea and sky, the ships on the water, and the three ways of
// looking: from the poop deck of your capitana (first person: you look about, walk the poop, raise
// the telescope, and the deck heaves and rolls under you), from above the fleet (the tactical
// view), and a slow orbit (harbours, the title). Gunsmoke, flashes and splashes come from a small
// pool of sprites. Phones get a lower resolution, a coarser sea and fewer details at a distance.
import * as THREE from 'three';
import { Sea } from './sea.js';
import { buildShip, animateShip, setDetail, setShipFlag } from './ships3d.js';
import { flagUniforms } from './flags.js';

const EYE = 1.62;

function softTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}

export class View {
  constructor(canvas, opts = {}) {
    this.phone = !!opts.phone;
    this.G = opts.G;
    const r = new THREE.WebGLRenderer({ canvas, antialias: !this.phone, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.phone ? 1.5 : 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = r;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, 1, 0.3, 30000);
    this.camera.rotation.order = 'YXZ';
    this.sea = new Sea(this.scene, { segments: this.phone ? 96 : 170, size: 2600 });
    this.hemi = new THREE.HemisphereLight('#cfe3ff', '#3a3226', 0.8);
    this.sun = new THREE.DirectionalLight('#fff4e0', 1.6);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.lamp = new THREE.PointLight('#ffb050', 0, 30, 1.6);
    this.scene.add(this.lamp);
    this.ships = new Map();
    this.mode = 'orbit';
    this.look = { yaw: 0, pitch: -0.04, x: 0, z: 0 };
    this.tac = { az: 0.6, pol: 0.9, dist: 240, cx: 0, cz: 0 };
    this.orbit = { cx: 0, cz: 0, r: 140, h: 40, a: 0, speed: 0.03, look: 6 };
    this.zoom = 1;
    this.zoomTarget = 1;
    this.follow = null;
    this.t = 0;
    this.windFrom = 0;
    this.windForce = 2;
    this.fx = [];
    this.fxTex = softTexture();
    this.extra = new THREE.Group();
    this.scene.add(this.extra);
    this.setWeather({ windFrom: 330, force: 2, sea: 1, hour: 10, fog: 0 });
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const c = this.renderer.domElement;
    const w = c.clientWidth || window.innerWidth;
    const h = c.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    // a phone held upright sees as wide as a screen held sideways
    this.baseFov = this.camera.aspect < 1 ? 84 : 68;
    this.camera.updateProjectionMatrix();
  }

  /** windFrom in degrees (where the wind comes from), force 0-6, sea 0-4, hour 0-24, fog 0-1. */
  setWeather({ windFrom, force, sea, hour, fog = 0, cloud = 0.3 }) {
    this.windFrom = (windFrom * Math.PI) / 180;
    this.windForce = force;
    this.seaState = sea;
    this.hour = hour;
    const to = this.windFrom + Math.PI;
    this.sea.setWeather(to, sea, hour, fog, cloud);
    this.applyLight();
  }

  setHour(hour) {
    if (Math.abs(hour - this.hour) < 0.02) return;
    this.hour = hour;
    this.sea.setHour(hour);
    this.applyLight();
  }

  applyLight() {
    const p = this.sea.palette;
    this.hemi.intensity = 0.25 + p.ambient * 0.9;
    this.hemi.color.copy(p.zenith).lerp(new THREE.Color('#ffffff'), 0.5);
    this.sun.intensity = 0.15 + p.light * 1.8;
    this.sun.color.copy(p.sun);
    this.sun.position.copy(p.sunDir).multiplyScalar(1000);
    this.night = p.night;
    flagUniforms.uLight.value = 0.35 + 0.65 * Math.max(p.day, 0.15);
    flagUniforms.uWind.value = this.windForce;
  }

  clearShips() {
    for (const s of this.ships.values()) this.scene.remove(s.grp);
    this.ships.clear();
  }

  addShip(id, type, power) {
    const d = this.G.ships[type];
    const grp = buildShip(this.G, d, power, { phone: this.phone });
    this.scene.add(grp);
    const rec = { id, grp, d, power, x: 0, y: 0, h: 0, px: 0, py: 0, ph: 0, sink: 0, state: {} };
    this.ships.set(id, rec);
    return rec;
  }

  removeShip(id) {
    const s = this.ships.get(id);
    if (s) { this.scene.remove(s.grp); this.ships.delete(id); }
  }

  setFlag(id, power) {
    const s = this.ships.get(id);
    if (s && s.power !== power) { s.power = power; setShipFlag(s.grp, this.G, power); }
  }

  /** Places a ship: x east and y north (metres), h heading (radians clockwise from north). */
  place(id, x, y, h, state = {}) {
    const s = this.ships.get(id);
    if (!s) return;
    s.x = x; s.y = y; s.h = h;
    s.state = state;
  }

  /** The sea's height at a point of the battle plane. */
  waveAt(x, y) { return this.sea.waves.height(x, -y, this.t); }

  poseShip(s, dt) {
    const g = s.grp;
    const L = s.d.length;
    const B = s.d.beam;
    const sh = Math.sin(s.h);
    const ch = Math.cos(s.h);
    const w = this.sea.waves;
    const t = this.t;
    // the sea under bow, stern and either side
    const hb = w.height(s.x + sh * L * 0.4, -(s.y + ch * L * 0.4), t);
    const hs = w.height(s.x - sh * L * 0.4, -(s.y - ch * L * 0.4), t);
    const hp = w.height(s.x - ch * B, -(s.y + sh * B), t);
    const hst = w.height(s.x + ch * B, -(s.y - sh * B), t);
    const heave = (hb + hs + hp + hst) / 4;
    let roll = Math.atan2(hst - hp, B * 2) * 0.9;
    const pitch = Math.atan2(hb - hs, L * 0.8) * 0.85;
    // sailing ships heel to the wind
    if (s.state.sails && s.d.class === 'sail') {
      const rel = Math.sin(this.windFrom - s.h);
      roll += rel * 0.06 * Math.min(1.5, this.windForce / 3);
    }
    if (s.state.dead === 'sunk') {
      s.sink = Math.min(1, s.sink + dt / 25);
    }
    g.position.set(s.x, heave - s.sink * (s.d.freeboard + 4), -s.y);
    g.rotation.set(0, 0, 0);
    g.rotation.order = 'YXZ';
    g.rotation.y = -s.h;
    g.rotation.x = pitch + s.sink * 0.35;
    g.rotation.z = roll + s.sink * 0.5;
    const rel = Math.atan2(Math.sin(this.windFrom + Math.PI - s.h), Math.cos(this.windFrom + Math.PI - s.h));
    animateShip(g, t, dt, { ...s.state, windRel: rel });
  }

  // ------------------------------------------------------------------ effects

  spark(kind, x, y, h = 2) {
    const color = kind === 'flash' ? '#ffb24a' : kind === 'splash' ? '#e8f2f6' : kind === 'shot' ? '#ffd27a' : '#d8d4cc';
    let sp = this.fx.find((f) => !f.on);
    if (!sp) {
      if (this.fx.length > (this.phone ? 50 : 90)) return;
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.fxTex, transparent: true, depthWrite: false }));
      sp = { m, on: false };
      this.fx.push(sp);
      this.extra.add(m);
    }
    sp.on = true;
    sp.kind = kind;
    sp.age = 0;
    sp.life = kind === 'flash' ? 0.18 : kind === 'splash' ? 1.4 : kind === 'shot' ? 0.12 : 7 + Math.random() * 3;
    sp.m.material.color.set(color);
    sp.m.material.opacity = kind === 'smoke' ? 0.75 : 1;
    sp.m.position.set(x, h, -y);
    sp.x = x; sp.y = y; sp.h = h;
    sp.m.visible = true;
  }

  updateFx(dt) {
    const drift = 1.2 + this.windForce * 0.8;
    const dx = Math.sin(this.windFrom + Math.PI) * drift;
    const dz = -Math.cos(this.windFrom + Math.PI) * drift;
    for (const f of this.fx) {
      if (!f.on) continue;
      f.age += dt;
      const k = f.age / f.life;
      if (k >= 1) { f.on = false; f.m.visible = false; continue; }
      if (f.kind === 'smoke') {
        const s = 3 + 14 * Math.sqrt(k);
        f.m.scale.set(s, s, 1);
        f.m.material.opacity = 0.7 * (1 - k);
        f.m.position.x += dx * dt;
        f.m.position.z += dz * dt;
        f.m.position.y += dt * 0.8;
      } else if (f.kind === 'flash') {
        const s = 6 * (1 - k) + 2;
        f.m.scale.set(s, s, 1);
      } else if (f.kind === 'splash') {
        f.m.scale.set(2.5 + k * 2, 9 * Math.sin(Math.PI * k) + 0.5, 1);
        f.m.position.y = 3 * Math.sin(Math.PI * k);
        f.m.material.opacity = 1 - k;
      } else {
        f.m.scale.set(1.5, 1.5, 1);
      }
    }
  }

  // ------------------------------------------------------------------ cameras

  setMode(mode) { this.mode = mode; if (mode !== 'deck') this.zoomTarget = 1; }

  /** A point on the poop of ship `id`, in the world, for the deck camera. */
  deckCamera(dt) {
    const s = this.ships.get(this.follow);
    if (!s) return;
    const ud = s.grp.userData;
    const P = ud.poop;
    // walk the poop: within its rectangle
    const base = P.eyeZ ?? (P.z0 + P.z1) / 2;
    const lx = Math.max(-P.w, Math.min(P.w, this.look.x));
    const lz = Math.max(P.z1 + 0.4, Math.min(P.z0 - 0.3, base + this.look.z));
    this.look.x = lx;
    this.look.z = lz - base;
    const local = new THREE.Vector3(lx, P.y + EYE, lz);
    s.grp.updateMatrixWorld();
    const pos = local.applyMatrix4(s.grp.matrixWorld);
    this.camera.position.copy(pos);
    const q = s.grp.quaternion.clone();
    const lookQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.look.pitch, this.look.yaw, 0, 'YXZ'));
    // the eye keeps half the deck's roll: a man on deck steadies himself
    const ship = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    const steady = new THREE.Quaternion().setFromEuler(new THREE.Euler(ship.x * 0.6, ship.y, ship.z * 0.55, 'YXZ'));
    this.camera.quaternion.copy(steady).multiply(lookQ);
    // the telescope
    this.zoom += (this.zoomTarget - this.zoom) * Math.min(1, dt * 6);
    const fov = (this.baseFov || 68) / this.zoom;
    if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    // the lamp: the lanterns light the poop at night
    this.lamp.position.copy(new THREE.Vector3(0, P.y + 3, P.z0 + 0.5).applyMatrix4(s.grp.matrixWorld));
    this.lamp.intensity = s.state.lit && this.night > 0.3 ? 3.5 : 0;
  }

  tacticalCamera(dt) {
    const s = this.ships.get(this.follow);
    if (s) {
      this.tac.cx += (s.x - this.tac.cx) * Math.min(1, dt * 1.5);
      this.tac.cz += (-s.y - this.tac.cz) * Math.min(1, dt * 1.5);
    }
    const { az, pol, dist, cx, cz } = this.tac;
    this.camera.position.set(cx + Math.sin(az) * Math.sin(pol) * dist, Math.cos(pol) * dist + 10, cz + Math.cos(az) * Math.sin(pol) * dist);
    this.camera.lookAt(cx, 0, cz);
    if (this.camera.fov !== 55) { this.camera.fov = 55; this.camera.updateProjectionMatrix(); }
    this.lamp.intensity = 0;
  }

  orbitCamera(dt) {
    const o = this.orbit;
    o.a += dt * o.speed;
    this.camera.position.set(o.cx + Math.sin(o.a) * o.r, o.h + Math.sin(this.t * 0.4) * 0.4, o.cz + Math.cos(o.a) * o.r);
    this.camera.lookAt(o.cx, o.look, o.cz);
    if (this.camera.fov !== 55) { this.camera.fov = 55; this.camera.updateProjectionMatrix(); }
  }

  /** Projects a world point (battle plane x, y north, height h) to the screen: {x, y, on}. */
  screen(x, y, h = 0) {
    const v = new THREE.Vector3(x, h, -y).project(this.camera);
    const c = this.renderer.domElement;
    return { x: (v.x * 0.5 + 0.5) * c.clientWidth, y: (-v.y * 0.5 + 0.5) * c.clientHeight, on: v.z < 1 && v.x > -1.1 && v.x < 1.1 && v.y > -1.1 && v.y < 1.1 };
  }

  /** The ship nearest the centre of the view, within `cone` radians, or null. */
  centred(cone = 0.05, exclude = null) {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    let best = null;
    let bestA = cone;
    for (const s of this.ships.values()) {
      if (s.id === exclude) continue;
      const to = new THREE.Vector3(s.x, s.d.freeboard + 4, -s.y).sub(this.camera.position);
      const dist = to.length();
      const a = dir.angleTo(to.normalize());
      if (a < bestA) { bestA = a; best = { s, dist }; }
    }
    return best;
  }

  frame(dt) {
    this.t += dt;
    flagUniforms.uTime.value = this.t;
    // ships
    const cam = this.camera.position;
    for (const s of this.ships.values()) {
      this.poseShip(s, dt);
      const d = Math.hypot(s.x - cam.x, -s.y - cam.z);
      const near = this.phone ? 140 : 220;
      const mid = this.phone ? 700 : 1300;
      const own = s.id === this.follow && this.mode === 'deck';
      setDetail(s.grp, own ? 0 : d < near ? 0 : d < mid ? 1 : 2, own || d < (this.phone ? 30 : 40), own);
      s.grp.visible = d < (this.phone ? 6000 : 9000);
      // through the telescope you look past your own rigging
      if (s.id === this.follow && this.mode === 'deck' && this.zoom > 2.2) s.grp.visible = false;
    }
    if (this.mode === 'deck') this.deckCamera(dt);
    else if (this.mode === 'tactical') this.tacticalCamera(dt);
    else this.orbitCamera(dt);
    this.updateFx(dt);
    this.sea.update(this.t, this.camera);
    this.renderer.render(this.scene, this.camera);
  }
}
