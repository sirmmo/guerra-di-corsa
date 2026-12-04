// A harbour: the mole with its lighthouse, the quay with its jetties, warehouses and boats, the
// arsenal's long sheds, the market's stalls, the town climbing behind with its bell tower (a
// campanile, the lion's column at Venice) or its minaret, the walls and a fortress on the point,
// the rocks and cliffs of the shore, and galleys moored stern-to. Each culture of game.toml
// ([ports] culture) has its own look: terracotta roofs over ochre and plaster (christian), brick
// and Istrian stone with the funnel chimneys and the green spire (venetian), pale limestone
// (ragusan), whitewash, flat roofs, a square minaret and palms (muslim).
//
// Built from Kenney's CC0 kits (castle, town, pirate, nature, survival: js/kit.js), recoloured for
// the Mediterranean, scaled to metres and merged into a few meshes; in code alone if they are not
// loaded (buildCodePort, the first version).
import * as THREE from 'three';
import { kit, bake, recolour, transform, merge, kitMaterial, solid } from './kit.js';

const lam = {};
const L = (c) => lam[c] || (lam[c] = new THREE.MeshLambertMaterial({ color: c }));

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function house(w, h, d, wall, roof, flat) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), L(wall));
  b.position.y = h / 2;
  g.add(b);
  if (flat) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.4, d + 0.3), L(wall));
    p.position.y = h + 0.2;
    g.add(p);
  } else {
    const r = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.75, h * 0.35 + 1.2, 4), L(roof));
    r.position.y = h + (h * 0.35 + 1.2) / 2;
    r.rotation.y = Math.PI / 4;
    r.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    g.add(r);
  }
  // windows: dark slits
  const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, 0.9, 0.06), L('#2a2018'));
  win.position.set(0, h * 0.62, d / 2 + 0.02);
  g.add(win);
  return g;
}

/** Builds the harbour of port `id` (culture: christian, venetian, ragusan, muslim) into a Group. */
export function buildPort(id, culture, opts = {}) {
  if (kit.ready && opts.kenney !== false) return buildKenneyPort(id, culture, opts);
  return buildCodePort(id, culture, opts);
}

/** The harbour drawn in code alone, when Kenney's models are not loaded. */
function buildCodePort(id, culture, opts = {}) {
  const g = new THREE.Group();
  let seed = 0;
  for (const ch of id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const r = rng(seed);
  const muslim = culture === 'muslim';
  const venetian = culture === 'venetian';
  const wallCols = muslim ? ['#e9e4d8', '#f1ede4', '#ddd6c6', '#e6dccb'] : venetian ? ['#d9a88a', '#c98a6a', '#e0c2a0', '#d4b48c', '#b86a50'] : ['#d8c4a0', '#cdb48a', '#e2d2b0', '#c8a878'];
  const roofCols = ['#a8503a', '#9a4632', '#b8644a'];
  // the land: a shelf of ground rising behind the quay
  const ground = new THREE.Mesh(new THREE.BoxGeometry(900, 30, 400), L(muslim ? '#cbb994' : '#a89a72'));
  ground.position.set(0, -13, -260);
  g.add(ground);
  const hill = new THREE.Mesh(new THREE.ConeGeometry(320, 120, 7), L(muslim ? '#bfa87e' : '#7d8a5a'));
  hill.position.set(-60, 20, -420);
  hill.scale.set(1.6, 1, 0.8);
  g.add(hill);
  // the quay
  const quay = new THREE.Mesh(new THREE.BoxGeometry(420, 3, 24), L('#b9ab8e'));
  quay.position.set(0, 0.6, -60);
  g.add(quay);
  // the mole, curving out to sea, and the lighthouse at its end
  const mole = new THREE.Group();
  for (let i = 0; i < 12; i++) {
    const a = (i / 11) * 1.2;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(14, 3.2, 26), L('#a8997a'));
    seg.position.set(200 + Math.sin(a) * 120, 0.7, -60 + 30 - Math.cos(a) * 0 + i * 22);
    seg.rotation.y = -a * 0.6;
    mole.add(seg);
  }
  g.add(mole);
  const tower = new THREE.Group();
  const t1 = new THREE.Mesh(new THREE.CylinderGeometry(4, 5, 22, 10), L('#d8ccb0'));
  t1.position.y = 11;
  const t2 = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.5, 6, 10), L('#c8bca0'));
  t2.position.y = 25;
  const lampMat = new THREE.MeshLambertMaterial({ color: '#ffe2a0', emissive: '#7a5a20' });
  const t3 = new THREE.Mesh(new THREE.CylinderGeometry(2, 2.6, 3, 8), lampMat);
  t3.position.y = 29.5;
  tower.add(t1, t2, t3);
  tower.position.set(330, 2, 200);
  g.add(tower);
  // warehouses along the quay
  for (let i = 0; i < 12; i++) {
    const w = 14 + r() * 10;
    const h = 7 + r() * 6;
    const hs = house(w, h, 12, wallCols[i % wallCols.length], roofCols[i % 3], muslim);
    hs.position.set(-190 + i * 30 + r() * 4, 2, -86);
    g.add(hs);
  }
  // the arsenal: long sheds with gabled roofs, open to the water
  const ars = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const shed = new THREE.Group();
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 60, 3, 1, false), L(muslim ? '#8a6a48' : '#9a4632'));
    roof.rotation.x = Math.PI / 2;
    roof.rotation.y = Math.PI / 2;
    roof.position.y = 12;
    shed.add(roof);
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9, 1.4), L('#c8b898'));
      pillar.position.set(s * 6.5, 4.5, -26 + k * 13);
      shed.add(pillar);
    }
    shed.position.set(-260 + i * 15.5, 2, -40);
    ars.add(shed);
  }
  ars.position.set(-60, 0, -10);
  g.add(ars);
  // the market's awnings on the quay
  const awnCols = ['#b8402a', '#e0c070', '#3a6a8a', '#c87a2a', '#6a8a4a'];
  for (let i = 0; i < 9; i++) {
    const a = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(6, 0.2, 5), L(awnCols[i % awnCols.length]));
    top.position.y = 3.2;
    top.rotation.z = 0.12;
    a.add(top);
    for (const [x, z] of [[-2.8, -2.3], [2.8, -2.3], [-2.8, 2.3], [2.8, 2.3]]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.2, 0.2), L('#5a4128'));
      p.position.set(x, 1.6, z);
      a.add(p);
    }
    const goods = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 3), L(['#8a6a3a', '#c8a060', '#6a4a2a'][i % 3]));
    goods.position.y = 0.5;
    a.add(goods);
    a.position.set(40 + (i % 5) * 9, 2, -66 - Math.floor(i / 5) * 8);
    g.add(a);
  }
  // barrels and crates on the quay
  const barrel = new THREE.CylinderGeometry(0.5, 0.5, 1.1, 8);
  const crate = new THREE.BoxGeometry(1.1, 1.1, 1.1);
  for (let i = 0; i < 40; i++) {
    const m = new THREE.Mesh(i % 2 ? barrel : crate, L(i % 2 ? '#7a5434' : '#9a7a4a'));
    m.position.set(-150 + r() * 300, 2.6, -55 - r() * 14);
    m.rotation.y = r() * 3;
    g.add(m);
  }
  // the town climbing behind
  for (let i = 0; i < 70; i++) {
    const w = 8 + r() * 10;
    const h = 6 + r() * 10;
    const hs = house(w, h, 8 + r() * 6, wallCols[Math.floor(r() * wallCols.length)], roofCols[Math.floor(r() * 3)], muslim);
    const row = Math.floor(i / 14);
    hs.position.set(-230 + (i % 14) * 34 + r() * 10, 2 + row * 9, -115 - row * 30 - r() * 8);
    g.add(hs);
  }
  // the town's landmark
  if (muslim) {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(14, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), L('#ebe6da'));
    dome.position.set(-30, 30, -190);
    g.add(dome);
    const base = new THREE.Mesh(new THREE.BoxGeometry(30, 16, 30), L('#e6dfd0'));
    base.position.set(-30, 22, -190);
    g.add(base);
    const min = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 46, 8), L('#f1ece2'));
    min.position.set(-5, 37, -180);
    g.add(min);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.8, 7, 8), L('#6a8a6a'));
    cap.position.set(-5, 63, -180);
    g.add(cap);
    const gal = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 1.2, 8), L('#e0d8c8'));
    gal.position.set(-5, 52, -180);
    g.add(gal);
  } else {
    const camp = new THREE.Mesh(new THREE.BoxGeometry(7, 48, 7), L(venetian ? '#b8604a' : '#c8b08a'));
    camp.position.set(-20, 30, -170);
    g.add(camp);
    const belfry = new THREE.Mesh(new THREE.BoxGeometry(8, 6, 8), L('#e8dcc4'));
    belfry.position.set(-20, 57, -170);
    g.add(belfry);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(5.5, 12, 4), L(venetian ? '#4a6a5a' : '#8a5a3a'));
    spire.position.set(-20, 66, -170);
    spire.rotation.y = Math.PI / 4;
    g.add(spire);
    const church = house(26, 16, 40, '#e2d6bc', '#9a4632', false);
    church.position.set(-50, 8, -175);
    g.add(church);
    if (venetian) {
      // the column of St Mark on the quay
      const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 16, 10), L('#c8c0b0'));
      col.position.set(90, 10, -66);
      g.add(col);
      const lion = new THREE.Mesh(new THREE.BoxGeometry(3, 1.8, 1.4), L('#6a7a5a'));
      lion.position.set(90, 19, -66);
      g.add(lion);
    }
  }
  // the walls and a fortress on the point
  const wall = new THREE.Mesh(new THREE.BoxGeometry(500, 10, 4), L(muslim ? '#d8ccb0' : '#bfae8a'));
  wall.position.set(0, 7, -100);
  g.add(wall);
  for (let i = 0; i < 6; i++) {
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(6, 7, 16, 8), L(muslim ? '#d0c4a8' : '#b8a680'));
    tw.position.set(-240 + i * 96, 10, -100);
    g.add(tw);
  }
  const fort = new THREE.Mesh(new THREE.BoxGeometry(60, 20, 50), L('#b8a680'));
  fort.position.set(260, 8, -80);
  g.add(fort);
  const bast = new THREE.Mesh(new THREE.CylinderGeometry(20, 24, 22, 5), L('#b0a078'));
  bast.position.set(300, 9, -50);
  g.add(bast);
  // flagpole with the owner's flag goes at the fort: added by the caller (opts.flag)
  if (opts.flag) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 16, 6), L('#4a3424'));
    pole.position.set(260, 26, -80);
    g.add(pole);
    opts.flag.position.set(260, 33.5, -80);
    opts.flag.scale.setScalar(1);
    g.add(opts.flag);
  }
  g.userData.lamp = lampMat;
  return g;
}

// ------------------------------------------------------------------------------ Kenney's harbour

const _hsl = {};
const _c = new THREE.Color();
function hslOf(hex) { _c.set(`#${hex}`).getHSL(_hsl); return _hsl; }
/** `to` with the lightness of the source swatch against `mid`, to keep Kenney's shading. */
function shade(hex, to, mid = 0.6) {
  const k = Math.max(0.72, Math.min(1.2, hslOf(hex).l / mid));
  return _c.set(to).multiplyScalar(k).getHex();
}
const isWood = (h) => h.h < 0.11 && h.s > 0.35 && h.l < 0.66; // Kenney's warm orange-brown
const isCool = (h) => h.h > 0.5 || h.s < 0.18; // his lavender plaster, greys, metal

/** The palette of a culture: walls, stone, roofs, wood, shutters. */
function palette(culture) {
  if (culture === 'muslim') return { walls: ['#efe9dc', '#e8e0cf', '#f3efe6', '#e2d6bf', '#eadcc0'], stone: '#ddd0b4', roof: '#b8a27e', wood: '#6a4a30', shutter: '#3e6a7a', tile: '#4a7a5a' };
  if (culture === 'venetian') return { walls: ['#d9a88a', '#c98a6a', '#e0c2a0', '#d4b48c', '#b86a50', '#e4cfae'], stone: '#e8e0d0', brick: '#a8644a', roof: '#a8503a', wood: '#5a3e28', shutter: '#3e5a3a', tile: '#5a8a74' };
  if (culture === 'ragusan') return { walls: ['#e2d8c2', '#d8ccb0', '#e8dfcb', '#cfc0a0'], stone: '#ddd2b8', roof: '#b0583e', wood: '#5a3e28', shutter: '#4a5a3a', tile: '#5a8a74' };
  return { walls: ['#d8c4a0', '#cdb48a', '#e2d2b0', '#c8a878', '#d9a87a', '#e6d8bc'], stone: '#cbbd9a', roof: '#a8503a', wood: '#5a3e28', shutter: '#4a5a40', tile: '#5a8a74' };
}

const cache = new Map();
/** A Kenney piece recoloured by `f(hex, h, y)` (h: its HSL), cached by `key`. */
function piece(name, key, f) {
  const k = `${name}|${key}`;
  if (cache.has(k)) return cache.get(k);
  const src = bake(name);
  const p = src.attributes.position;
  const g = recolour(src, (hex, i) => f(hex, hslOf(hex), p.getY(i)));
  cache.set(k, g);
  return g;
}

function buildKenneyPort(id, culture, opts) {
  const g = new THREE.Group();
  let seed = 0;
  for (const ch of id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const r = rng(seed);
  const muslim = culture === 'muslim';
  const venetian = culture === 'venetian';
  const P = palette(culture);
  const parts = [];
  /** A piece placed: in metres, ry turning it, s its scale (sx, sy, sz apart). */
  const put = (geo, o) => parts.push(transform(geo, o));

  // recolourings
  const stone = (name, col = P.stone) => piece(name, `stone${col}`, (hex, h) => (isCool(h) ? shade(hex, '#4a4440', 0.5) : _c.set(col).multiplyScalar(0.84 + 0.2 * Math.min(1, Math.max(0, (h.l - 0.55) / 0.3))).getHex()));
  const wallPiece = (name, wall) => piece(name, `wall${wall}`, (hex, h) => (isCool(h) ? shade(hex, wall, 0.72) : shade(hex, P.shutter, 0.55)));
  const plainWall = (name, wall) => piece(name, `plain${wall}`, (hex) => shade(hex, wall, 0.62));
  const roofPiece = (name, col) => piece(name, `roof${col}`, (hex, h) => (h.l < 0.3 ? shade(hex, P.wood, 0.3) : shade(hex, col, 0.5)));
  const wood = (name, col = P.wood) => piece(name, `wood${col}`, (hex, h) => (isCool(h) && h.l > 0.75 ? shade(hex, '#e4d8bc', 0.85) : isCool(h) ? shade(hex, '#3a3430', 0.5) : shade(hex, col, 0.6)));
  const leafy = (name, leaf, trunk) => piece(name, `leaf${leaf}`, (hex, h) => (h.h > 0.2 && h.h < 0.55 ? shade(hex, leaf, 0.55) : shade(hex, trunk, 0.6)));
  const rock = (name, col) => piece(name, `rock${col}`, (hex, h) => (h.h > 0.2 && h.h < 0.55 && h.s > 0.25 ? shade(hex, muslim ? '#b8a878' : '#7a8a5a', 0.55) : shade(hex, col, 0.7)));

  // the land: a shelf of ground rising behind the quay, and the hill
  const ground = solid(new THREE.BoxGeometry(900, 30, 400), muslim ? '#cbb994' : '#a89a72').translate(0, -13, -260);
  parts.push(ground);
  const hill = solid(new THREE.ConeGeometry(320, 120, 7), muslim ? '#bfa87e' : '#7d8a5a').scale(1.6, 1, 0.8).translate(-60, 20, -420);
  parts.push(hill);
  // the quay, its edge of dressed stone
  parts.push(solid(new THREE.BoxGeometry(420, 3, 24), '#b9ab8e').translate(0, 0.6, -60));
  parts.push(solid(new THREE.BoxGeometry(420, 0.6, 1.2), '#cfc2a4').translate(0, 2.3, -48.4));

  // the shore beyond the quay: a rocky point on either side, the rocks into the sea
  const rocks = ['nature/rock_largeA', 'nature/rock_largeB', 'nature/rock_tallA', 'nature/stone_largeA', 'nature/cliff_half_rock'];
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const x = sx * (228 + i * 13 + r() * 10);
      const k = 14 + r() * 16;
      put(rock(rocks[Math.floor(r() * rocks.length)], muslim ? '#c8b48c' : '#a89878'), { s: k, sy: k * (0.5 + r() * 0.8), x, y: -3, z: -50 - r() * 18, ry: r() * 6 });
    }
  }
  // the town's terraces, climbing the hill
  for (let row = 1; row < 5; row++) parts.push(solid(new THREE.BoxGeometry(520, row * 9, 30), muslim ? '#cbb994' : '#a89a72').translate(0, 2 + (row * 9) / 2 - 0.2, -133 - row * 30));
  // the mole, curving out to sea from the quay's end to the lighthouse: stone, a parapet on the
  // seaward side, rocks heaped against it
  const moleAt = (t) => ({ x: 200 + 130 * t * t, z: -50 + 250 * t });
  for (let i = 0; i < 12; i++) {
    const p0 = moleAt(i / 12); const p1 = moleAt((i + 1) / 12);
    const len = Math.hypot(p1.x - p0.x, p1.z - p0.z) + 2;
    const a = Math.atan2(p1.x - p0.x, p1.z - p0.z);
    const mx = (p0.x + p1.x) / 2; const mz = (p0.z + p1.z) / 2;
    parts.push(solid(new THREE.BoxGeometry(14, 3.2, len), '#a8997a').rotateY(a).translate(mx, 0.7, mz));
    // the parapet, on the side away from the harbour
    put(stone('castle/wall-half'), { sx: 3, sy: 2.4, sz: len, ry: a, x: mx + Math.cos(a) * 5.5, y: 2.2, z: mz - Math.sin(a) * 5.5 });
    for (let k = 0; k < 2; k++) put(rock(k ? 'nature/rock_largeA' : 'nature/rock_largeB', '#8a7c66'), { s: 7 + r() * 5, x: mx + Math.cos(a) * 11 + (r() - 0.5) * 4, y: -2, z: mz - Math.sin(a) * 11 + (k - 0.5) * len * 0.5, ry: r() * 6 });
  }
  // the lighthouse at its end: a stone tower (square; octagonal in the Maghreb) and its lantern
  const lx = 330; const lz = 200;
  if (muslim) {
    put(stone('castle/tower-hexagon-base'), { s: 12, x: lx, y: 2, z: lz });
    for (let k = 0; k < 3; k++) put(stone('castle/tower-hexagon-mid'), { s: 11, x: lx, y: 2 + 15.7 + k * 5.06, z: lz });
    put(stone('castle/tower-hexagon-top'), { s: 11.5, x: lx, y: 2 + 15.7 + 15.2, z: lz });
  } else {
    put(stone('castle/tower-square-base', venetian ? P.brick : P.stone), { s: 9, x: lx, y: 2, z: lz });
    for (let k = 0; k < 3; k++) put(stone(k === 2 ? 'castle/tower-square-mid-windows' : 'castle/tower-square-mid', venetian ? P.brick : P.stone), { s: 8, x: lx, y: 11 + k * 8, z: lz });
    put(stone('castle/tower-square-top'), { s: 9, x: lx, y: 35, z: lz });
  }
  const lampMat = new THREE.MeshLambertMaterial({ color: '#ffe2a0', emissive: '#7a5a20' });
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(2, 2.4, 3.4, 8), lampMat);
  lamp.position.set(lx, 39, lz);
  g.add(lamp);
  const lampRoof = solid(new THREE.ConeGeometry(3, 2.6, 8), muslim ? P.tile : '#5a6a6a').translate(lx, 42, lz);
  parts.push(lampRoof);

  // jetties off the quay, and boats along them
  for (const jx of [-110, -10, 120]) {
    for (let k = 0; k < 3; k++) put(wood('pirate/structure-platform-dock', '#9a7a56'), { s: 3, sy: 2, x: jx, y: -0.4, z: -44 + k * 7.4 });
    for (const [bx, bz, br] of [[jx - 7, -38, 0.1], [jx + 7.5, -34, -0.15]]) {
      put(wood(r() < 0.5 ? 'pirate/boat-row-small' : 'pirate/boat-row-large', '#4a3424'), { s: 2.1, x: bx, y: -0.3, z: bz + r() * 4, ry: br + Math.PI / 2 * (r() < 0.5 ? 1 : -1) });
    }
  }

  // houses: walls of the town kit round each storey, the front (towards the sea) with windows
  // and a door, a pitched terracotta roof or (Muslim) a flat one with a parapet
  const U = 4.2; // a bay, metres
  const ST = 3.8; // a storey
  const houses = new Map();
  const houseGeo = (cw, cd, st, wall, flat, door = true) => {
    const key = `${cw}${cd}${st}${wall}${flat}${door}`;
    if (houses.has(key)) return houses.get(key);
    const hp = [];
    const face = (geo, x, y, z, ry) => hp.push(transform(geo, { sx: U, sy: ST, sz: U, x: x * U, y: y * ST, z: z * U, ry }));
    for (let s = 0; s < st; s++) {
      for (let i = 0; i < cw; i++) {
        const x = i - (cw - 1) / 2;
        // (the shuttered windows, heavier, only on the first floor of the Christian houses)
        const front = door && s === 0 && i === Math.floor(cw / 2) ? 'town/wall-door' : !muslim && s === 1 && i % 2 === 0 ? 'town/wall-window-shutters' : 'town/wall-window-small';
        face(wallPiece(front, wall), x, s, (cd - 1) / 2, -Math.PI / 2);
        face(plainWall('town/wall', wall), x, s, -(cd - 1) / 2, Math.PI / 2);
      }
      for (let j = 0; j < cd; j++) {
        const z = j - (cd - 1) / 2;
        face(s > 0 && !muslim ? wallPiece('town/wall-window-small', wall) : plainWall('town/wall', wall), (cw - 1) / 2, s, z, 0);
        face(plainWall('town/wall', wall), -(cw - 1) / 2, s, z, Math.PI);
      }
    }
    for (let i = 0; i < cw; i++) for (let j = 0; j < cd; j++) {
      const x = (i - (cw - 1) / 2) * U; const z = (j - (cd - 1) / 2) * U;
      if (flat) hp.push(transform(plainWall('town/roof-flat', wall), { sx: U, sy: 2, sz: U, x, y: st * ST, z }));
      else hp.push(transform(roofPiece('town/roof-gable', P.roof), { sx: U * 0.96, sy: U * 0.9, sz: U * 0.96, x, y: st * ST, z, ry: Math.PI / 2 }));
    }
    if (flat) hp.push(solid(new THREE.BoxGeometry(cw * U + 0.6, 0.9, cd * U + 0.6), wall).translate(0, st * ST + 0.3, 0)); // the parapet's top
    if (venetian && cw > 1) hp.push(transform(plainWall('town/chimney', '#b86a50'), { sx: U, sy: ST * 0.7, sz: U, x: -U * 0.4, y: st * ST + 0.6, z: 0 }), solid(new THREE.CylinderGeometry(0.9, 0.35, 1.4, 6), '#b86a50').translate(-U * 0.4 + 1.3, st * ST + 3.6, 0));
    const geo = merge(hp);
    houses.set(key, geo);
    return geo;
  };
  const house = (x, y, z, cw, cd, st, door = false) => put(houseGeo(cw, cd, st, P.walls[Math.floor(r() * P.walls.length)], muslim, door), { x, y, z });

  // warehouses along the quay: two storeys, three bays
  for (let i = 0; i < 11; i++) house(-190 + i * 30 + r() * 4, 2, -88, 3, 2, 2, true);
  // the town climbing behind
  for (let i = 0; i < 64; i++) {
    const row = Math.floor(i / 13);
    house(-230 + (i % 13) * 36 + r() * 10, 2 + row * 9, -118 - row * 30 - r() * 8, 1 + Math.floor(r() * 3), 1 + Math.floor(r() * 2), 1 + Math.floor(r() * (muslim ? 2 : 3)));
  }

  // the arsenal: long sheds open to the water, tiled roofs on stone piers
  for (let i = 0; i < 6; i++) {
    const x = -320 + i * 15.5;
    for (let k = 0; k < 5; k++) {
      put(roofPiece('town/roof-gable', muslim ? '#9a8060' : P.roof), { sx: 15.5, sy: 9, sz: 12.4, x, y: 11.5, z: -76 + k * 12.4 });
      for (const sx of [-1, 1]) put(stone('town/pillar-stone'), { sx: 12, sy: 11.6, sz: 12, x: x + sx * 6.6, y: 0, z: -76 + k * 12.4 - 6 });
    }
  }
  // the market's stalls on the quay, the awnings in many colours
  const awn = ['#b8402a', '#e0c070', '#3a6a8a', '#c87a2a', '#6a8a4a'];
  for (let i = 0; i < 9; i++) {
    const col = awn[i % awn.length];
    const st = piece(i % 2 ? 'town/stall-red' : 'town/stall-green', `stall${col}`, (hex, h, y) => (y > 0.85 ? shade(hex, col, 0.55) : shade(hex, P.wood, 0.55)));
    put(st, { s: 4.4, x: 40 + (i % 5) * 9, y: 2.1, z: -64 - Math.floor(i / 5) * 8, ry: Math.PI });
  }
  // cargo on the quay: crates, casks and bales
  // (opts.cargo: the shares of crates, casks and bales, from the goods the port's market trades)
  const mix = opts.cargo || { crate: 0.4, cask: 0.4, bale: 0.2 };
  for (let i = 0; i < 46; i++) {
    const x = -150 + r() * 300; const z = -53 - r() * 14;
    const kind = r();
    if (kind < mix.crate) put(wood('pirate/crate', '#8a6a42'), { s: 1.4, x, y: 2.1, z, ry: r() * 3 });
    else if (kind < mix.crate + mix.cask) put(wood('pirate/barrel', '#7a5434'), { s: 0.9, x, y: 2.1, z, ry: r() * 3 });
    else put(wood('survival/box-large', '#b8a27a'), { s: 4, x, y: 2.1, z, ry: r() * 3 });
  }
  // lanterns along the quay
  for (let i = 0; i < 8; i++) put(stone('town/lantern', '#3a3430'), { s: 3.2, x: -170 + i * 46, y: 2.1, z: -49.5 });

  // trees: palms in the Maghreb, cypresses and pines on the Christian shore
  for (let i = 0; i < 26; i++) {
    const x = -260 + r() * 520; const z = -110 - r() * 150; const y = 2 + Math.max(0, (-110 - z) / 30) * 9;
    if (muslim) put(leafy(r() < 0.6 ? 'nature/tree_palmTall' : 'nature/tree_palmBend', '#5a7a3a', '#8a6a4a'), { s: 9 + r() * 4, x, y, z, ry: r() * 6 });
    else if (!venetian || i % 3 === 0) { const k = 8 + r() * 5; put(leafy(r() < 0.6 ? 'nature/tree_cone' : 'nature/tree_pineRoundA', '#3a5a32', '#5a4030'), { s: k, sx: k * 0.8, sz: k * 0.8, x, y, z, ry: r() * 6 }); }
  }

  // the town's landmark
  if (muslim) {
    // the great mosque: a whitewashed prayer hall, its dome, an arcade, and the square minaret of
    // the Maghreb with its small lantern
    parts.push(solid(new THREE.BoxGeometry(34, 16, 30), '#ece6d8').translate(-30, 22, -190));
    parts.push(solid(new THREE.SphereGeometry(13, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#efe9dc').translate(-30, 30, -190));
    parts.push(solid(new THREE.CylinderGeometry(1.2, 1.2, 4, 6), P.tile).translate(-30, 44.5, -190));
    for (let k = 0; k < 6; k++) put(stone('town/pillar-stone', '#e6dccb'), { sx: 8, sy: 7, sz: 8, x: -46 + k * 6.4, y: 14, z: -173 });
    parts.push(solid(new THREE.BoxGeometry(36, 1.4, 6), '#ece6d8').translate(-30, 21.6, -172));
    const mx = -5; const mz = -180;
    put(stone('castle/tower-square-base', '#efe9dc'), { s: 7, x: mx, y: 14, z: mz });
    for (let k = 0; k < 4; k++) put(stone(k === 3 ? 'castle/tower-square-mid-windows' : 'castle/tower-square-mid', '#efe9dc'), { s: 6.6, x: mx, y: 21 + k * 6.6, z: mz });
    put(stone('castle/tower-square-top', '#e6dccb'), { s: 7, x: mx, y: 47.4, z: mz });
    put(stone('castle/tower-square-mid', '#efe9dc'), { s: 3.2, x: mx, y: 48.4, z: mz });
    put(roofPiece('town/roof-point', P.tile), { s: 3.8, x: mx, y: 51.6, z: mz });
    parts.push(solid(new THREE.SphereGeometry(0.5, 6, 4), '#c8a040').translate(mx, 54.2, mz));
  } else {
    // the bell tower: the campanile of stone (brick at Venice, with its green pyramid spire)
    const cx = -20; const cz = -170;
    const body = venetian ? P.brick : '#c8b08a';
    put(stone('castle/tower-square-base', body), { s: 7.4, x: cx, y: 6, z: cz });
    for (let k = 0; k < 5; k++) put(stone(k === 4 ? 'castle/tower-square-mid-windows' : 'castle/tower-square-mid', k === 4 ? '#e8dcc4' : body), { s: 7.4, x: cx, y: 13.4 + k * 7.4, z: cz });
    put(stone('castle/tower-square-top', '#e8dcc4'), { s: 7.6, x: cx, y: 50.4, z: cz });
    put(roofPiece('town/roof-high-point', venetian ? P.tile : '#8a5a3a'), { s: 7.2, sy: 12, x: cx, y: 51.4, z: cz });
    // the church: a nave with its tiled roof, an apse of stone
    put(houseGeo(3, 5, 3, '#e2d6bc', false), { x: -52, y: 8, z: -178 });
    if (venetian) {
      // the column of St Mark on the quay, the lion on top
      parts.push(solid(new THREE.CylinderGeometry(1.1, 1.3, 16, 10), '#c8c0b0').translate(90, 10, -66));
      parts.push(solid(new THREE.BoxGeometry(3, 1.8, 1.4), '#6a7a5a').translate(90, 19, -66));
    }
  }

  // the walls behind the quay, with towers, and the fortress on the point
  const wallCol = muslim ? '#ddd0b0' : venetian ? '#c8a888' : P.stone;
  const wallH = culture === 'ragusan' ? 13 : 8; // Ragusa's walls stand high over its harbour
  for (let i = 0; i < 40; i++) put(stone('castle/wall', wallCol), { sx: 12.6, sy: wallH, sz: 4, x: -245 + i * 12.6, y: 2, z: -100 });
  for (let i = 0; i < 6; i++) {
    put(stone('castle/tower-base', wallCol), { s: 13, sy: wallH * 1.4, x: -240 + i * 96, y: 2, z: -100 });
    put(stone('castle/tower-top', wallCol), { s: 13.6, x: -240 + i * 96, y: 2 + wallH * 1.4 * 1.31, z: -100 });
  }
  // the fortress: a square of walls with corner towers and a keep (the Peñón, the Lanterna's
  // bastions, St Elmo...), on a base of rock
  const fx = 262; const fz = -78;
  put(rock('castle/rocks-large', '#9a8c74'), { s: 46, sy: 14, x: fx, y: -4, z: fz });
  for (let i = 0; i < 5; i++) {
    for (const [dx, dz, ry] of [[-26 + i * 13, 22, 0], [-26 + i * 13, -22, Math.PI], [-31, -18 + i * 9, Math.PI / 2], [31, -18 + i * 9, -Math.PI / 2]]) {
      put(stone('castle/wall', wallCol), { sx: 13, sy: 10, sz: 5, x: fx + dx, y: 3, z: fz + dz, ry });
    }
  }
  for (const [dx, dz] of [[-31, 22], [31, 22], [-31, -22], [31, -22]]) {
    put(stone('castle/tower-square-base', wallCol), { s: 10, x: fx + dx, y: 3, z: fz + dz });
    put(stone('castle/tower-square-mid', wallCol), { s: 10, x: fx + dx, y: 13, z: fz + dz });
    put(stone('castle/tower-square-top', wallCol), { s: 10.5, x: fx + dx, y: 23, z: fz + dz });
  }
  put(stone('castle/tower-base', wallCol), { s: 18, sy: 15, x: fx, y: 3, z: fz });
  put(stone('castle/tower-top', wallCol), { s: 18.6, x: fx, y: 22.6, z: fz });
  put(stone('castle/gate', '#5a4030'), { s: 8, x: fx, y: 3, z: fz + 24.6, ry: Math.PI / 2 });
  // the bastion on the sea
  parts.push(solid(new THREE.CylinderGeometry(20, 24, 22, 5), muslim ? '#d8ccb0' : '#b0a078').translate(300, 9, -50));
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    put(stone('castle/wall-half', wallCol), { sx: 22, sy: 3, sz: 3, x: 300 + Math.sin(a + Math.PI / 5) * 17.5, y: 20, z: -50 + Math.cos(a + Math.PI / 5) * 17.5, ry: a + Math.PI / 5 + Math.PI / 2 });
  }

  // all of it, one mesh
  g.add(new THREE.Mesh(merge(parts), kitMaterial()));
  if (opts.flag) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 16, 6), L('#4a3424'));
    pole.position.set(fx, 37, fz);
    g.add(pole);
    opts.flag.position.set(fx, 44.5, fz);
    opts.flag.scale.setScalar(1);
    g.add(opts.flag);
  }
  g.userData.lamp = lampMat;
  return g;
}
