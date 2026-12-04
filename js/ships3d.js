// The ships, built in code from game/ships.toml: no model files. A hull lofted from its length,
// beam, draught and freeboard (a galley long, low and narrow; a roundship full and high, with its
// castles), and on it what each type carries: for galleys the poop with its carrozza and awning,
// the corsia down the middle, the benches, the outriggers (apostis) and the oars, the rowers at
// them, the rambata at the bow with its guns, the beak (sperone), the lateen yards, the stern
// lanterns (three on a flagship) and the banners; for roundships square sails on yards, gunports,
// castles and a bowsprit. Oars and rowers are instanced and animated by the stroke; far away
// a ship shows only its hull, masts and sails (`setDetail`).
//
// Frame: the origin at the waterline amidships, the bow towards -z, starboard +x, up +y.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/three/BufferGeometryUtils.js';
import { flagMesh, flagOf, setFlag } from './flags.js';

const mats = {};
function mat(key, make) { return mats[key] || (mats[key] = make()); }
const lambert = (color, extra = {}) => mat(`l:${color}:${JSON.stringify(extra)}`, () => new THREE.MeshLambertMaterial({ color, ...extra }));
const vcol = () => mat('vcol', () => new THREE.MeshLambertMaterial({ vertexColors: true }));
const sailMat = (tint = '#efe4c8') => mat(`sail:${tint}`, () => new THREE.MeshLambertMaterial({ color: tint, side: THREE.DoubleSide }));

/** The look of a power's ships: hull band colours and the crew's dress. */
const LIVERY = {
  venezia: { side: '#231a14', band: '#9b1c1f', rail: '#c89b3c', awning: ['#b01e23', '#f1e6cc'], soldier: '#7a1d1d', cap: '#9aa0a6' },
  spain: { side: '#1d1a17', band: '#b8161b', rail: '#d8b24a', awning: ['#b8161b', '#e9d9a6'], soldier: '#5a2a1a', cap: '#a4a9ae' },
  genova: { side: '#1e1d1c', band: '#c4161c', rail: '#ddd3bf', awning: ['#c4161c', '#f6f2ea'], soldier: '#3a3a5a', cap: '#a4a9ae' },
  papacy: { side: '#211b14', band: '#d4a82a', rail: '#b5181e', awning: ['#b5181e', '#e8b830'], soldier: '#6a3a1a', cap: '#a4a9ae' },
  tuscany: { side: '#1f1a16', band: '#c4161c', rail: '#e1c070', awning: ['#c4161c', '#f6f2ea'], soldier: '#5a1a2a', cap: '#a4a9ae' },
  hospitallers: { side: '#1a1715', band: '#b3141d', rail: '#e4dccb', awning: ['#b3141d', '#f4efe4'], soldier: '#2a1a14', cap: '#9aa0a6' },
  uskoks: { side: '#4a3a28', band: '#6b3a24', rail: '#8a6a44', awning: ['#7a2a1a', '#cdbf9a'], soldier: '#6a4a2a', cap: '#7a2a1a' },
  ottoman: { side: '#2a2016', band: '#2e7d32', rail: '#c9a03a', awning: ['#b8161b', '#2e7d32'], soldier: '#a3201c', cap: '#f1ece0' },
  algiers: { side: '#2b2117', band: '#a8191d', rail: '#d8b24a', awning: ['#a8191d', '#1f6b3a'], soldier: '#8a5a2a', cap: '#f1ece0' },
  tunis: { side: '#2b2117', band: '#d8b24a', rail: '#b8161b', awning: ['#f4f1ea', '#b8161b'], soldier: '#6a4a3a', cap: '#f1ece0' },
  tripolitania: { side: '#2b2117', band: '#2b6b3a', rail: '#d8b24a', awning: ['#2b6b3a', '#e9dcb0'], soldier: '#4a5a2a', cap: '#f1ece0' },
  ragusa: { side: '#3a2c1e', band: '#e9e3d6', rail: '#b5181e', awning: ['#b5181e', '#f4f1ea'], soldier: '#4a4a4a', cap: '#8a8a8a' },
  france: { side: '#1d1c22', band: '#1f3f8f', rail: '#d8b24a', awning: ['#1f3f8f', '#e8c040'], soldier: '#2a3a6a', cap: '#a4a9ae' },
  default: { side: '#3a2c1e', band: '#6a4a2a', rail: '#a88a5a', awning: ['#8a6a44', '#e4d6b0'], soldier: '#5a4a3a', cap: '#8a8a8a' },
};
export function livery(power) { return LIVERY[power] || (/algiers|tunis|tripol|morocco|mamluk|hafsid|zayyan/.test(power) ? LIVERY.algiers : LIVERY.default); }

// ------------------------------------------------------------------------------ hull

function hullShape(d) {
  const galley = d.class === 'galley';
  const L = d.length;
  const B = d.beam;
  const F = d.freeboard;
  const draft = galley ? 1.0 + B * 0.12 : 1.6 + B * 0.22;
  return {
    L, B, F, draft, galley,
    width(u) {
      if (galley) {
        const s = Math.sin(Math.PI * Math.min(0.995, Math.max(0.005, 0.04 + u * 0.92)));
        return (B / 2) * Math.pow(s, u < 0.5 ? 0.38 : 0.5);
      }
      if (u < 0.12) return (B / 2) * (0.66 + 0.34 * Math.sqrt(u / 0.12));
      if (u > 0.62) return (B / 2) * Math.pow(Math.cos(((u - 0.62) / 0.38) * Math.PI / 2), 0.75);
      return B / 2;
    },
    deck(u) {
      if (galley) return F + 0.9 * Math.pow(1 - u, 4) + 0.5 * Math.pow(u, 5);
      return F + 1.3 * Math.pow(1 - u, 3) + 1.6 * Math.pow(u, 3);
    },
    keel(u) { return -draft * (1 - 0.55 * Math.pow(Math.abs(2 * u - 1), galley ? 6 : 3)); },
  };
}

function hullGeometry(d, liv) {
  const H = hullShape(d);
  const N = 30;
  const M = 9;
  const pos = [];
  const col = [];
  const idx = [];
  const c = new THREE.Color();
  const cSide = new THREE.Color(liv.side);
  const cBand = new THREE.Color(liv.band);
  const cRail = new THREE.Color(liv.rail);
  const cWood = new THREE.Color('#6b4a2e');
  const cBottom = new THREE.Color('#d9d2bd');
  const rows = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const z = H.L / 2 - u * H.L;
    const w = H.width(u);
    const top = H.deck(u);
    const k = H.keel(u);
    const row = [];
    for (let j = 0; j <= M; j++) {
      const th = (j / M) * (Math.PI / 2);
      let x = w * Math.pow(Math.cos(th), H.galley ? 0.9 : 0.55);
      if (!H.galley && j < 3) x *= 0.93 + 0.07 * (j / 3);
      const y = top - (top - k) * Math.sin(th);
      row.push([x, y, z]);
    }
    rows.push(row);
  }
  const colorAt = (y, top) => {
    if (y > top - 0.22) return cRail;
    if (y < 0.18) return cBottom;
    const mid = (top + 0.18) / 2;
    if (Math.abs(y - mid) < (H.galley ? 0.16 : 0.35)) return cBand;
    return H.galley ? cSide : cWood;
  };
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    rows.forEach((row, i) => {
      const top = row[0][1];
      for (const [x, y, z] of row) {
        pos.push(x * side, y, z);
        c.copy(colorAt(y, top));
        col.push(c.r, c.g, c.b);
      }
    });
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < M; j++) {
        const a = base + i * (M + 1) + j;
        const b = a + M + 1;
        if (side > 0) idx.push(a, b, a + 1, a + 1, b, b + 1);
        else idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  // the deck
  const db = pos.length / 3;
  const cDeck = new THREE.Color('#8a6a48');
  rows.forEach((row) => {
    const [x, y, z] = row[0];
    pos.push(x * 0.97, y - 0.12, z, -x * 0.97, y - 0.12, z);
    col.push(cDeck.r, cDeck.g, cDeck.b, cDeck.r, cDeck.g, cDeck.b);
  });
  for (let i = 0; i < N; i++) {
    const a = db + i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  // a transom for roundships
  if (!H.galley) {
    const tb = pos.length / 3;
    const row = rows[0];
    pos.push(0, row[0][1] * 0.5, row[0][2]);
    col.push(cWood.r, cWood.g, cWood.b);
    for (const side of [1, -1]) for (const [x, y, z] of row) { pos.push(x * side, y, z); col.push(cWood.r * 0.8, cWood.g * 0.8, cWood.b * 0.8); }
    for (let j = 0; j < M; j++) { idx.push(tb, tb + 1 + j, tb + 2 + j); idx.push(tb, tb + M + 3 + j, tb + M + 2 + j); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { geo: g, H };
}

// ------------------------------------------------------------------------------ pieces

const box = (w, h, dz, color, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dz), lambert(color));
  m.position.set(x, y, z);
  return m;
};
const cyl = (r0, r1, h, color, seg = 8) => new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), lambert(color));

let figureGeo = null;
/** A seated or standing person, low-poly: body, head, cap. */
function figureGeometry() {
  if (figureGeo) return figureGeo;
  const body = new THREE.CylinderGeometry(0.17, 0.22, 0.62, 6).translate(0, 0.31, 0);
  const head = new THREE.SphereGeometry(0.12, 6, 5).translate(0, 0.74, 0);
  const cap = new THREE.CylinderGeometry(0.1, 0.13, 0.1, 6).translate(0, 0.86, 0);
  const arm = new THREE.BoxGeometry(0.5, 0.1, 0.1).translate(0, 0.5, -0.12);
  const colour = (g, c) => {
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  };
  // colours here are multiplied by each instance's colour: body white, head skin, cap white
  figureGeo = mergeGeometries([
    colour(body.toNonIndexed(), [1, 1, 1]), colour(head.toNonIndexed(), [0.82, 0.62, 0.48]),
    colour(cap.toNonIndexed(), [1, 1, 1]), colour(arm.toNonIndexed(), [0.82, 0.62, 0.48]),
  ]);
  return figureGeo;
}

function figures(n, colors) {
  const m = new THREE.InstancedMesh(figureGeometry(), mat('fig', () => new THREE.MeshLambertMaterial({ vertexColors: true })), n);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) { c.set(colors[i % colors.length]); m.setColorAt(i, c); }
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.frustumCulled = false;
  return m;
}

function lateenSail(yard, lowY, mastZ, clewZ, billow) {
  // a triangle between the yard's ends and the clew, subdivided and bellied
  const [fx, fy, fz] = yard.fore;
  const [ax, ay, az] = yard.aft;
  const cl = [0, lowY, clewZ];
  const n = 7;
  const pos = [];
  const idx = [];
  const vid = (i, j) => (i * (i + 1)) / 2 + j;
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= i; j++) {
      // barycentric: along the yard (i), down towards the clew (j)
      const a = 1 - i / n;
      const b = (i - j) / n;
      const g = j / n;
      const x = fx * a + ax * b + cl[0] * g;
      const y = fy * a + ay * b + cl[1] * g;
      const z = fz * a + az * b + cl[2] * g;
      const belly = billow * Math.sin(Math.PI * Math.min(1, (b + g) * 1.0)) * Math.sin(Math.PI * Math.min(1, g * 1.6 + 0.0001)) * (1 - a * 0.5);
      pos.push(x + belly, y, z);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    idx.push(vid(i, j), vid(i + 1, j), vid(i + 1, j + 1));
    if (j < i) idx.push(vid(i, j), vid(i + 1, j + 1), vid(i, j + 1));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  void mastZ;
  return geo;
}

function squareSail(w, h, billow) {
  const geo = new THREE.PlaneGeometry(w, h, 6, 4);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (w / 2);
    const y = p.getY(i) / (h / 2);
    p.setZ(i, -billow * (1 - x * x) * (1 - 0.6 * y * y));
    p.setX(i, p.getX(i) * (1 - 0.12 * (1 - y) * 0.5));
  }
  geo.translate(0, -h / 2, 0);
  geo.computeVertexNormals();
  return geo;
}

function stripedTexture(a, b) {
  const key = `stripe:${a}:${b}`;
  return mat(key, () => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * 8, 0, 8, 64); }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

// ------------------------------------------------------------------------------ the ship

/**
 * Builds a ship: d is its definition (game/ships.toml), power its flag's owner. Returns a Group
 * with userData { d, power, oars, rowers, crew, sails, yards, lanterns, flags, detail, poop (the
 * captain's place on the poop: a local point), H (the hull's shape) }.
 */
export function buildShip(G, d, power, opts = {}) {
  const liv = livery(power);
  const grp = new THREE.Group();
  const ud = { d, power, sails: [], furled: [], yards: [], lanterns: [], flags: [], oarSides: [], crew: [], swing: [] };
  grp.userData = ud;
  const { geo, H } = hullGeometry(d, liv);
  ud.H = H;
  const hull = new THREE.Mesh(geo, vcol());
  grp.add(hull);
  const detail = new THREE.Group();
  ud.detail = detail;
  grp.add(detail);
  const near = new THREE.Group(); // the finest details, only close to the camera
  ud.near = near;
  grp.add(near);
  const L = H.L;
  const zAt = (u) => L / 2 - u * L;
  const flagId = flagOf(G, power);

  if (H.galley) buildGalley(G, d, grp, ud, H, liv, detail, near, zAt);
  else buildRoundship(G, d, grp, ud, H, liv, detail, near, zAt);

  // masts, yards, sails
  d.masts.forEach((m, mi) => {
    const z = zAt(m.at <= 0.5 ? 1 - m.at : 1 - m.at);
    const zz = zAt(1 - m.at);
    void z;
    const deck = H.deck(1 - m.at);
    const mast = cyl(0.1 + m.height * 0.008, 0.16 + m.height * 0.012, m.height, '#5a4128', 7);
    mast.position.set(0, deck + m.height / 2, zz);
    grp.add(mast);
    const top = deck + m.height;
    if (m.rig === 'lateen') {
      const Ly = m.yard;
      const ang = 0.42;
      const yc = deck + m.height * 0.9;
      const fore = [0, yc - Math.sin(ang) * Ly * 0.58, zz - Math.cos(ang) * Ly * 0.58];
      const aft = [0, yc + Math.sin(ang) * Ly * 0.42, zz + Math.cos(ang) * Ly * 0.42];
      const pivot = new THREE.Group();
      pivot.position.set(0, 0, zz);
      grp.add(pivot);
      const yard = cyl(0.07, 0.11, Ly, '#5a4128', 6);
      yard.position.set(0, (fore[1] + aft[1]) / 2, (fore[2] + aft[2]) / 2 - zz);
      yard.rotation.x = Math.PI / 2 - ang;
      pivot.add(yard);
      const low = Math.max(deck + 1.4, fore[1] + 0.6);
      const sgeo = lateenSail({ fore: [0, fore[1], fore[2] - zz], aft: [0, aft[1], aft[2] - zz] }, low, 0, (aft[2] - zz) * 0.55, Ly * 0.06);
      const sail = new THREE.Mesh(sgeo, sailMat(power === 'venezia' && mi === 0 && d.lanterns > 1 ? '#f0d8c8' : '#efe4c8'));
      pivot.add(sail);
      const furl = cyl(0.22, 0.3, Ly * 0.8, '#d8ccae', 6);
      furl.position.set(0, (fore[1] + aft[1]) / 2 - 0.25, (fore[2] + aft[2]) / 2 - zz);
      furl.rotation.x = Math.PI / 2 - ang;
      furl.visible = false;
      pivot.add(furl);
      ud.sails.push(sail); ud.furled.push(furl); ud.swing.push(pivot);
      // masthead pennant (fiamma)
      const pen = flagMesh(flagId, 4.5 + m.height * 0.12);
      pen.scale.y = 0.18;
      pen.position.set(0, top + 0.2, zz);
      detail.add(pen); ud.flags.push(pen);
    } else {
      const courseW = m.yard;
      const pivot = new THREE.Group();
      pivot.position.set(0, 0, zz);
      grp.add(pivot);
      for (const [hy, w, h] of [[0.62, courseW, m.height * 0.34], [0.93, courseW * 0.7, m.height * 0.26]]) {
        const yard = cyl(0.06, 0.09, w, '#5a4128', 6);
        yard.rotation.z = Math.PI / 2;
        yard.position.set(0, deck + m.height * hy, 0);
        pivot.add(yard);
        const sail = new THREE.Mesh(squareSail(w * 0.94, h, w * 0.08), sailMat());
        sail.position.set(0, deck + m.height * hy - 0.1, 0);
        pivot.add(sail);
        const furl = cyl(0.2, 0.2, w * 0.9, '#d8ccae', 6);
        furl.rotation.z = Math.PI / 2;
        furl.position.set(0, deck + m.height * hy - 0.2, 0);
        furl.visible = false;
        pivot.add(furl);
        ud.sails.push(sail); ud.furled.push(furl);
      }
      ud.swing.push(pivot);
      const pen = flagMesh(flagId, 3 + m.height * 0.1);
      pen.scale.y = 0.25;
      pen.position.set(0, top + 0.2, zz);
      detail.add(pen); ud.flags.push(pen);
    }
    // shrouds
    const pts = [];
    const w = H.width(1 - m.at) + (H.galley ? 0.5 : 0.2);
    for (let k = -2; k <= 2; k++) {
      if (k === 0) continue;
      pts.push(0, top - 0.5, zz, Math.sign(k) * w, deck + 0.3, zz + k * 0.7);
    }
    pts.push(0, top - 0.3, zz, 0, H.deck(Math.min(0.99, 1 - m.at + 0.25)) + 0.5, zz - L * 0.25);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    detail.add(new THREE.LineSegments(lg, mat('rope', () => new THREE.LineBasicMaterial({ color: '#2a2018', transparent: true, opacity: 0.7 }))));
  });
  if (d.jib) {
    const bs = cyl(0.06, 0.09, L * 0.3, '#5a4128', 6);
    bs.rotation.x = Math.PI / 2 - 0.35;
    bs.position.set(0, H.deck(1) + 1.2, zAt(1) - L * 0.12);
    grp.add(bs);
  }

  // the banner at the stern: the power's flag
  const flagW = H.galley ? 2.2 + L * 0.05 : 2.4 + L * 0.06;
  const staff = cyl(0.05, 0.06, flagW * 1.3, '#4a3424', 5);
  const sy = H.deck(0) + (H.galley ? 2.4 : 3.6);
  staff.position.set(0, sy, zAt(0) + 0.3);
  grp.add(staff);
  const banner = flagMesh(flagId, flagW);
  banner.position.set(0, sy + flagW * 0.6, zAt(0) + 0.3);
  banner.rotation.y = Math.PI / 2;
  grp.add(banner);
  ud.flags.push(banner);
  ud.banner = banner;

  ud.lamp = null;
  grp.userData.stroke = 0;
  return grp;
}

function buildGalley(G, d, grp, ud, H, liv, detail, near, zAt) {
  const L = H.L;
  const deckMid = H.deck(0.5);
  const big = d.lanterns > 1;
  const capOrMid = d.build === 'galleass';
  // the corsia: the gangway down the middle, from poop to rambata
  const cz0 = zAt(0.13);
  const cz1 = zAt(0.86);
  const corsia = box(0.95, 0.35, cz0 - cz1, '#7a5a3a', 0, deckMid + 0.45, (cz0 + cz1) / 2);
  detail.add(corsia);
  // the apostis: the outrigger frames carrying the tholes
  const halfB = d.beam / 2;
  const out = halfB + (d.build === 'barca' ? 0.1 : 0.55 + d.beam * 0.08);
  for (const s of [1, -1]) {
    const ap = box(0.22, 0.22, (cz0 - cz1) * 0.98, liv.rail, s * out, deckMid + 0.15, (cz0 + cz1) / 2);
    detail.add(ap);
  }
  // benches
  const nb = d.benches || 8;
  const benchGeo = new THREE.BoxGeometry(halfB + out - 0.6, 0.12, 0.28);
  const benches = new THREE.InstancedMesh(benchGeo, lambert('#6b4a2e'), nb * 2);
  const m4 = new THREE.Matrix4();
  const benchZ = [];
  for (let i = 0; i < nb; i++) {
    const u = 0.17 + (i / Math.max(1, nb - 1)) * 0.64;
    benchZ.push(zAt(u));
  }
  let k = 0;
  for (const s of [1, -1]) for (const z of benchZ) {
    m4.makeTranslation(s * ((halfB + out) / 2 + 0.15), deckMid + 0.1, z);
    benches.setMatrixAt(k++, m4);
  }
  detail.add(benches);

  // oars: one per bench a side (the a scaloccio oar; alla sensile three thinner oars are drawn as one)
  const oarLen = Math.max(4, d.beam * 2.1 + (d.per_oar || 1) * 0.6);
  const inboard = oarLen * 0.3;
  const oarGeo = new THREE.CylinderGeometry(0.05, 0.07, oarLen, 5).rotateZ(Math.PI / 2).translate(oarLen / 2 - inboard, 0, 0);
  const blade = new THREE.BoxGeometry(0.9, 0.03, 0.22).translate(oarLen - inboard - 0.45, 0, 0);
  const oarAll = mergeGeometries([oarGeo.toNonIndexed(), blade.toNonIndexed()]);
  const oars = new THREE.InstancedMesh(oarAll, lambert('#a08058'), nb * 2);
  oars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  oars.frustumCulled = false;
  detail.add(oars);
  ud.oars = { mesh: oars, z: benchZ, x: out, y: deckMid + 0.32, n: nb };

  // rowers: per_oar men on each oar's loom, inboard of the outrigger
  const per = Math.max(1, Math.min(5, d.per_oar || 1));
  const shirts = d.build === 'barca' ? ['#6a4a2a', '#5a3a2a', '#7a5a3a'] : ['#d9cfb8', '#b9a888', '#c8b898', '#a89070', '#e0d8c4'];
  const rowers = figures(nb * 2 * per, shirts);
  near.add(rowers);
  ud.rowers = { mesh: rowers, per, inboard: Math.max(0.8, out - 0.95) };

  // the poop: raised, with the carrozza (an arched frame) and its awning
  const pz0 = zAt(0.0) - 0.4;
  const pz1 = zAt(0.13);
  const pdeck = H.deck(0.06) + 0.5;
  const poop = box(halfB * 1.5, 0.3, pz0 - pz1, '#8a6a48', 0, pdeck - 0.15, (pz0 + pz1) / 2);
  grp.add(poop);
  ud.poop = { y: pdeck, z0: pz0, z1: pz1, w: halfB * 0.7 };
  // rails of the poop
  for (const s of [1, -1]) grp.add(box(0.08, 0.7, pz0 - pz1, liv.rail, s * halfB * 0.74, pdeck + 0.35, (pz0 + pz1) / 2));
  // the carrozza: arches and the awning over them (the tenda), striped in the power's colours,
  // over the after part of the poop; the captain stands at its forward edge
  const archR = halfB * 0.8;
  const spring = pdeck + 1.95;
  const kz0 = pz0;
  const kz1 = pz0 - (pz0 - pz1) * 0.62;
  ud.poop.eyeZ = kz1 + 0.9;
  const arches = new THREE.Group();
  for (let i = 0; i <= 4; i++) {
    const z = kz0 - ((kz0 - kz1) * i) / 4;
    const a = new THREE.Mesh(new THREE.TorusGeometry(archR, 0.05, 4, 14, Math.PI), lambert('#4a3424'));
    a.position.set(0, spring, z);
    a.scale.set(1, 0.5, 1);
    arches.add(a);
    for (const sx of [1, -1]) {
      const post = cyl(0.04, 0.05, spring - pdeck, '#4a3424', 5);
      post.position.set(sx * archR, pdeck + (spring - pdeck) / 2, z);
      arches.add(post);
    }
  }
  grp.add(arches);
  const awnTex = stripedTexture(liv.awning[0], liv.awning[1]);
  const awn = new THREE.Mesh(new THREE.CylinderGeometry(archR, archR, kz0 - kz1, 18, 1, true, -Math.PI / 2, Math.PI),
    mat(`awn:${liv.awning}`, () => new THREE.MeshLambertMaterial({ map: awnTex, emissive: '#ffffff', emissiveMap: awnTex, emissiveIntensity: 0.28, side: THREE.DoubleSide })));
  awn.rotation.x = -Math.PI / 2;
  awn.position.set(0, spring, (kz0 + kz1) / 2);
  awn.scale.set(1, 1, 0.5);
  grp.add(awn);
  ud.awning = awn;
  // the rudder and its tiller
  const rudder = box(0.14, 2.2, 1.0, '#4a3424', 0, H.deck(0) - 1.1, zAt(0) + 0.5);
  grp.add(rudder);
  // the stern post with the lanterns (fanò): one, or three on a flagship
  const nl = d.lanterns || 1;
  for (let i = 0; i < nl; i++) {
    const x = nl === 1 ? 0 : (i - 1) * 0.9;
    const post = cyl(0.04, 0.05, 1.4, '#3a2a1a', 5);
    post.position.set(x, pdeck + 2.2, pz0 + 0.5);
    grp.add(post);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 0.62, 6), new THREE.MeshLambertMaterial({ color: '#e8c46a', emissive: '#000000' }));
    lamp.position.set(x, pdeck + 3.05, pz0 + 0.5);
    grp.add(lamp);
    const capT = cyl(0.05, 0.26, 0.22, '#c89b3c', 6);
    capT.position.set(x, pdeck + 3.45, pz0 + 0.5);
    grp.add(capT);
    ud.lanterns.push(lamp);
  }
  // the rambata: the fighting platform at the bow, and the guns beneath it
  const rz0 = zAt(0.84);
  const rz1 = zAt(0.96);
  const rdeck = H.deck(0.9) + 0.9;
  grp.add(box(halfB * 1.6, 0.25, rz0 - rz1, '#7a5a3a', 0, rdeck, (rz0 + rz1) / 2));
  for (const s of [1, -1]) grp.add(box(0.1, 0.8, rz0 - rz1, liv.rail, s * halfB * 0.8, rdeck + 0.45, (rz0 + rz1) / 2));
  const guns = d.guns.filter((g) => g.arc === 0);
  let gi = 0;
  const gunsGrp = new THREE.Group();
  for (const g of guns) {
    for (let n = 0; n < g.n; n++) {
      const big2 = g.id === 'corsia';
      const len = big2 ? 3.4 : g.id === 'sagro' ? 2.6 : 1.6;
      const r = big2 ? 0.22 : 0.13;
      const gun = cyl(r * 0.8, r, len, '#2a2622', 8);
      gun.rotation.x = Math.PI / 2;
      const off = big2 ? 0 : ((gi % 2 ? 1 : -1) * (0.7 + Math.floor(gi / 2) * 0.55));
      if (!big2) gi++;
      gun.position.set(off, rdeck - 0.45, rz1 - len * 0.3);
      gunsGrp.add(gun);
    }
  }
  grp.add(gunsGrp);
  ud.gunZ = rz1 - 1.5;
  ud.gunY = rdeck - 0.45;
  // the sperone: the beak, a boarding bridge above the water
  const spL = L * 0.13;
  const sp = cyl(0.08, 0.32, spL, liv.rail, 6);
  sp.rotation.x = Math.PI / 2 - 0.12;
  sp.position.set(0, H.deck(1) + 0.2, zAt(1) - spL / 2 + 0.6);
  grp.add(sp);
  // galleass: castles at bow and stern
  if (capOrMid) {
    grp.add(box(d.beam * 0.95, 1.4, L * 0.12, liv.side, 0, rdeck + 0.6, (rz0 + rz1) / 2));
    grp.add(box(d.beam * 0.9, 1.6, L * 0.08, liv.side, 0, pdeck + 0.6, zAt(0.05)));
    ud.poop.y += 1.4;
  }
  // soldiers on the rambata and along the rails, officers on the poop
  const soldiers = Math.min(40, Math.round(d.soldiers / 5) + 2);
  const sCols = [liv.soldier, liv.soldier, '#5a4a3a', liv.cap];
  const crew = figures(soldiers + 5, sCols);
  const m = new THREE.Matrix4();
  for (let i = 0; i < soldiers; i++) {
    const onRambata = i < soldiers * 0.55;
    const x = onRambata ? ((i % 4) - 1.5) * 0.7 : (i % 2 ? 1 : -1) * (halfB * 0.55);
    const z = onRambata ? rz0 - 0.5 - Math.floor(i / 4) * 0.75 : zAt(0.2 + ((i * 0.618) % 0.6));
    const y = onRambata ? rdeck + 0.12 : deckMid + 0.62;
    m.makeRotationY(Math.PI + (i % 3 - 1) * 0.3).setPosition(x, y, z);
    crew.setMatrixAt(i, m);
  }
  // officers and the helmsman on the poop
  const offs = [[halfB * 0.6, 0.4], [-halfB * 0.62, 0.9], [0.35, 2.6], [-0.5, 3.0], [halfB * 0.5, 2.2]];
  for (let j = 0; j < 5; j++) {
    const [ox, oz] = offs[j];
    m.makeRotationY(Math.PI + ox * 0.3).setPosition(ox, pdeck, ud.poop.eyeZ + oz);
    crew.setMatrixAt(soldiers + j, m);
    crew.setColorAt(soldiers + j, new THREE.Color(j === 0 ? '#2a2a3a' : j === 4 ? liv.soldier : '#3a2a1a'));
  }
  near.add(crew);
  const base = [];
  for (let i = 0; i < soldiers; i++) { crew.getMatrixAt(i, m); const p = new THREE.Vector3().setFromMatrixPosition(m); base.push([p.x, p.y, p.z]); }
  ud.crew = { mesh: crew, n: soldiers, offs: soldiers, base, halfB, rambataZ: (rz0 + rz1) / 2 };
  // the comito, walking the corsia
  const comito = figures(1, ['#3a2a20']);
  near.add(comito);
  ud.comito = { mesh: comito, z0: cz0 - 1, z1: cz1 + 1, y: deckMid + 0.62 };
  void big;
}

function buildRoundship(G, d, grp, ud, H, liv, detail, near, zAt) {
  const L = H.L;
  const castleA = d.build === 'galeone' ? 3.6 : d.build === 'tartana' ? 0.6 : d.build === 'polacca' ? 1.2 : 2.6;
  const castleF = d.build === 'tartana' ? 0 : d.build === 'polacca' ? 0.8 : 1.8;
  const aw = H.width(0.08) * 1.8;
  const aDeck = H.deck(0.05);
  if (castleA > 0) {
    const ac = box(aw, castleA, L * 0.2, liv.side === '#231a14' ? '#5a3a24' : '#5a3e28', 0, aDeck + castleA / 2, zAt(0.1));
    grp.add(ac);
    grp.add(box(aw * 1.02, 0.25, L * 0.2, liv.band, 0, aDeck + castleA - 0.3, zAt(0.1)));
  }
  if (castleF > 0) {
    const fw = H.width(0.85) * 1.7;
    grp.add(box(fw, castleF, L * 0.14, '#5a3e28', 0, H.deck(0.86) + castleF / 2, zAt(0.86)));
  }
  ud.poop = { y: aDeck + castleA + 0.1, z0: zAt(0.02), z1: zAt(0.18), w: aw * 0.4 };
  // gunports along the sides
  const broad = d.guns.filter((g) => g.arc === 90).reduce((n, g) => n + g.n, 0);
  if (broad > 0) {
    const ports = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.45, 0.5), lambert('#140e0a'), broad * 2);
    const m = new THREE.Matrix4();
    let k = 0;
    for (const s of [1, -1]) for (let i = 0; i < broad; i++) {
      const u = 0.18 + (i / Math.max(1, broad - 1)) * 0.6;
      const w = H.width(u);
      m.makeTranslation(s * (w + 0.02), H.deck(u) - 0.9, zAt(u));
      ports.setMatrixAt(k++, m);
    }
    detail.add(ports);
  }
  // a stern lantern
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.14, 0.55, 6), new THREE.MeshLambertMaterial({ color: '#e8c46a', emissive: '#000000' }));
  lamp.position.set(0, aDeck + castleA + 1.1, zAt(0) + 0.2);
  grp.add(lamp);
  ud.lanterns.push(lamp);
  // crew on deck
  const n = Math.min(24, Math.round((d.sailors + d.soldiers) / 5) + 3);
  const crew = figures(n, [liv.soldier, '#5a4a3a', '#d9cfb8', liv.cap]);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const u = 0.15 + ((i * 0.618) % 0.7);
    const w = H.width(u) * 0.7;
    const onCastle = u < 0.2 ? castleA : u > 0.8 ? castleF : 0;
    m.makeRotationY((i % 5) * 1.3).setPosition((i % 2 ? 1 : -1) * w * ((i % 3) / 3), H.deck(u) - 0.1 + onCastle, zAt(u));
    crew.setMatrixAt(i, m);
  }
  near.add(crew);
  ud.crew = { mesh: crew, n };
}

// ------------------------------------------------------------------------------ animation

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const STROKE = [0, 0.22, 0.32, 0.42, 0.55];

/**
 * Moves what moves on a ship: the oars and the rowers by the stroke (cadence 0-4), the sails set
 * or furled and swung to the wind (rel: the wind's angle off the bow, radians), the lanterns lit.
 */
export function animateShip(grp, t, dt, s) {
  const ud = grp.userData;
  const cad = s.cadence ?? 0;
  if (ud.oars) {
    ud.stroke = (ud.stroke || 0) + dt * STROKE[cad] * Math.PI * 2;
    const ph = ud.stroke;
    const { mesh, z, x, y, n } = ud.oars;
    let k = 0;
    for (const side of [1, -1]) {
      for (let i = 0; i < n; i++) {
        let sweep = 0;
        let lift = 0.22;
        if (cad > 0 && !s.dead) {
          sweep = 0.38 * Math.cos(ph);
          lift = Math.sin(ph) > 0 ? 0.05 - 0.1 * Math.sin(ph) : 0.05 - 0.22 * Math.sin(ph) * 0.6 + 0.1;
          lift = 0.12 - 0.2 * Math.max(0, Math.sin(ph)) + 0.08 * Math.max(0, -Math.sin(ph));
        } else if (s.dead) { sweep = 0.3 * Math.sin(i * 1.7); lift = -0.1 + 0.2 * Math.sin(i); }
        _e.set(0, side > 0 ? sweep : Math.PI - sweep, side > 0 ? -lift : lift, 'YXZ');
        _q.setFromEuler(_e);
        _v.set(side * x, y, z[i]);
        _m.compose(_v, _q, _s);
        mesh.setMatrixAt(k++, _m);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (ud.rowers && ud.near.visible) {
      const r = ud.rowers;
      let j = 0;
      const lean = cad > 0 && !s.dead ? 0.45 * Math.cos(ph) : 0.05;
      for (const side of [1, -1]) {
        for (let i = 0; i < n; i++) {
          for (let p = 0; p < r.per; p++) {
            const along = 0.45 + (r.per > 1 ? (p * (r.inboard - 0.45)) / (r.per - 1) : 0);
            _e.set(lean * 0.6, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0, 'YXZ');
            _q.setFromEuler(_e);
            _v.set(side * (x - along) + side * Math.sin(-lean) * 0.25, y - 0.42, z[i] + 0.35 + Math.cos(ph) * 0.12 * (cad > 0 ? 1 : 0));
            _m.compose(_v, _q, _s);
            r.mesh.setMatrixAt(j++, _m);
          }
        }
      }
      r.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  // the boarding party: the soldiers crowd to the side of the enemy, and fall
  if (ud.crew?.base && ud.near.visible) {
    const c = ud.crew;
    const alive = Math.max(0, Math.min(c.n, Math.round(c.n * (s.soldiersFrac ?? 1))));
    const side = s.board || 0;
    const q = new THREE.Quaternion();
    for (let i = 0; i < c.n; i++) {
      const [x0, y0, z0] = c.base[i];
      let x = x0; let z = z0; let y = y0;
      if (side) {
        const k = (i * 0.618) % 1;
        x = side * (c.halfB * (0.55 + 0.5 * k)) + Math.sin(t * 6 + i) * 0.12;
        z = z0 * 0.5 + c.rambataZ * 0.1 + Math.cos(t * 4 + i * 1.3) * 0.15;
        y = Math.max(y0, ud.oars ? ud.oars.y + 0.3 : y0);
      }
      q.setFromEuler(_e.set(0, side ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : Math.PI, 0));
      _v.set(x, i < alive ? y : -50, z);
      _m.compose(_v, q, _s);
      c.mesh.setMatrixAt(i, _m);
    }
    c.mesh.instanceMatrix.needsUpdate = true;
  }
  if (ud.comito && ud.near.visible) {
    const c = ud.comito;
    const f = 0.5 + 0.5 * Math.sin(t * 0.12);
    _q.setFromEuler(_e.set(0, Math.cos(t * 0.12) > 0 ? 0 : Math.PI, 0));
    _v.set(0.15, c.y, c.z0 + (c.z1 - c.z0) * f);
    _m.compose(_v, _q, _s);
    c.mesh.setMatrixAt(0, _m);
    c.mesh.instanceMatrix.needsUpdate = true;
  }
  // sails
  const set = !!s.sails && !s.dead;
  for (const sl of ud.sails) sl.visible = set;
  for (const f of ud.furled) f.visible = !set;
  const rel = s.windRel ?? 0;
  // banners and pennants fly downwind (they hang from +x): rel is the wind's way off the bow
  for (const f of ud.flags) f.rotation.y = Math.PI / 2 - rel;
  const swing = Math.max(-0.95, Math.min(0.95, rel * 0.55));
  for (const p of ud.swing) p.rotation.y += (swing - p.rotation.y) * Math.min(1, dt * 1.5);
  for (const sl of ud.sails) sl.scale.x = rel >= 0 ? 1 : -1;
  // lanterns
  const lit = !!s.lit;
  for (const l of ud.lanterns) l.material.emissive.set(lit ? '#ffb347' : '#000000');
}

/** Near: everything; mid: no rowers or crew; far: hull, masts and sails only. */
export function setDetail(grp, level) {
  const ud = grp.userData;
  ud.near.visible = level === 0;
  ud.detail.visible = level <= 1;
}

export function setShipFlag(grp, G, power) {
  const id = flagOf(G, power);
  for (const f of grp.userData.flags) setFlag(f, id);
}
