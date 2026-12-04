// A harbour, built in code: the mole with its lighthouse, the quay and its warehouses, the
// arsenal's long sheds, the market's awnings, the town climbing behind with its bell tower (a
// campanile, the lion's column at Venice) or its minaret, the walls and a fortress, and galleys
// moored stern-to. Simple, but each culture of game.toml ([ports] culture) has its own look.
import * as THREE from 'three';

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
