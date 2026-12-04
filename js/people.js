// The people aboard and ashore, from Kenney's Mini Characters (CC0), adapted: the heads made
// smaller and the bodies longer (grown men, not toys), dressed for the period (linen shirts and
// breeches for the rowers, a cap; the Christian soldiers' morions and breastplates; the Muslim
// crews' turbans and kaftans; the officers' dark doublets), posed (seated at the oar with the arms
// reaching for the loom, standing with a pike or a sword), and drawn as instanced meshes: one draw
// for all the rowers of a ship, one for its soldiers. Each figure has two looks: the model, near,
// and a few blocks of the model's own colours, further off (`lod`).
//
// The colours of a figure: the parts marked as cloth take each instance's colour (so the benches
// are not a uniform), the skin takes each instance's tone; the rest is fixed. Drawing only.
import * as THREE from 'three';
import { kit, bake, solid, merge } from './kit.js';

const BODY = 'characters/character-male-f';
const OLD = 'characters/character-male-b';
// bones of the mini characters: 0 root, 1-2 legs, 3 torso, 4-5 arms, 6 head; 7 here: the hat
const LEGS = new Set([1, 2]);
const ARMS = new Set([4, 5]);
const HEAD = 6;
const HAT = 7;
const ARM = 8; // what a figure holds
// grown men: longer legs and body, a smaller head
const GROWN = { 'leg-left': [1, 1.5, 1], 'leg-right': [1, 1.5, 1], torso: [1, 1.3, 1], head: [0.56, 0.56 / 1.3, 0.56] };
const SIT = { 'arm-left': [-1.25, 0, 0.12], 'arm-right': [-1.25, 0, -0.12] };
const PART = { fixed: 0, cloth: 1, skin: 2, cap: 3 };
const SKINS = [new THREE.Color('#e9b48c'), new THREE.Color('#7a4a2c')];

const cache = new Map();
const _c = new THREE.Color();
const _hsl = {};

function lum(c) { c.getHSL(_hsl); return _hsl.l; }

/**
 * A figure's geometry, its origin at the feet (standing) or at the seat (rowers), facing -z, about
 * `height` metres tall standing. kind: rower, soldier, officer, comito, sailor; dress: christian,
 * muslim, uskok; colours: { coat, hose, hat, steel } (fixed parts; the shirt is the instance's).
 */
export function figure(kind, dress = 'christian', colours = {}) {
  const key = `${kind}|${dress}|${JSON.stringify(colours)}`;
  if (cache.has(key)) return cache.get(key);
  const seated = kind === 'rower';
  const model = kind === 'comito' || kind === 'officer' ? OLD : BODY;
  const pose = seated ? 'sit' : kind === 'soldier' ? 'holding-right' : 'idle';
  const g = bake(model, { pose, scale: GROWN, rot: seated ? SIT : null }).clone();
  const bind = bake(model, { scale: GROWN });
  const pos = g.attributes.position;
  const col = g.attributes.color;
  const bone = g.attributes.bone;
  const n = pos.count;
  // the skin: the face (the head's light warm colours) and the hands (the arms' far ends)
  const bindP = bind.attributes.position;
  let armX = 0;
  for (let i = 0; i < n; i++) if (ARMS.has(bone.getX(i))) armX = Math.max(armX, Math.abs(bindP.getX(i)));
  const isSkin = (i, b, c) => {
    c.getHSL(_hsl);
    // (the old man's darker warm colours are his beard)
    const warm = _hsl.h < 0.12 && _hsl.s > 0.3 && _hsl.l > (model === OLD ? 0.56 : 0.3);
    if (b === HEAD) return warm;
    if (ARMS.has(b)) return warm && Math.abs(bindP.getX(i)) > armX * 0.74;
    return false;
  };
  const bindY = bind.attributes.position;
  const part = new Float32Array(n);
  const muslim = dress === 'muslim';
  const hose = new THREE.Color(colours.hose || (muslim ? '#e8e0cc' : kind === 'rower' ? '#6a5a44' : '#4a3a2a'));
  const coat = new THREE.Color(colours.coat || '#5a3a24');
  const steel = new THREE.Color(colours.steel || '#9aa0a8');
  const shoe = new THREE.Color(muslim ? '#a8402a' : '#3a2a1c');
  const belt = new THREE.Color('#3a2414');
  const hair = new THREE.Color(kind === 'comito' ? '#5a4a3a' : '#2a1e16');
  for (let i = 0; i < n; i++) {
    const b = bone.getX(i);
    _c.fromBufferAttribute(col, i);
    const l = lum(_c);
    const shade = Math.min(1.15, Math.max(0.72, l / 0.62));
    let to = null;
    let p = PART.fixed;
    if (isSkin(i, b, _c.clone())) { p = PART.skin; to = new THREE.Color(shade, shade, shade); }
    else if (b === HEAD) to = hair.clone().multiplyScalar(shade);
    else if (LEGS.has(b)) to = (bindY.getY(i) < 0.045 ? shoe : hose).clone().multiplyScalar(shade);
    else if (l < 0.3) to = belt.clone();
    else if (b === 3 || ARMS.has(b)) {
      // the body: a soldier's breastplate (Christian), a coat for officers and Muslim soldiers
      if (kind === 'soldier' && !muslim && dress !== 'uskok' && b === 3) to = steel.clone().multiplyScalar(shade);
      else if (kind === 'officer' || kind === 'comito' || (kind === 'soldier' && (muslim || dress === 'uskok'))) to = coat.clone().multiplyScalar(shade);
      else { p = PART.cloth; to = new THREE.Color(shade, shade, shade); }
    }
    if (to) col.setXYZ(i, to.r, to.g, to.b);
    part[i] = p;
  }
  g.setAttribute('part', new THREE.BufferAttribute(part, 1));
  // the origin: the feet, or the seat
  g.computeBoundingBox();
  const bb = g.boundingBox;
  let hip = 0;
  if (seated) {
    let s = 0; let k = 0;
    for (let i = 0; i < n; i++) if (bone.getX(i) === 3) { s += pos.getY(i); k++; }
    hip = s / k - 0.04;
  }
  g.translate(0, seated ? -hip : -bb.min.y, 0);
  // the hat on the head
  const hb = new THREE.Box3();
  for (let i = 0; i < n; i++) if (bone.getX(i) === HEAD) hb.expandByPoint(new THREE.Vector3().fromBufferAttribute(pos, i));
  const hw = (hb.max.x - hb.min.x) / 2;
  const hd = (hb.max.z - hb.min.z) / 2;
  const top = new THREE.Vector3((hb.min.x + hb.max.x) / 2, hb.max.y, (hb.min.z + hb.max.z) / 2);
  const extra = [];
  const hat = colours.hat || (muslim ? '#f1ece0' : kind === 'rower' ? '#a8322a' : dress === 'uskok' ? '#a8322a' : '#2a2422');
  const withPart = (geo, p, b = HAT) => { geo.setAttribute('part', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(p), 1)); geo.setAttribute('bone', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(b), 1)); return geo; };
  if (kind === 'soldier' && !muslim && dress !== 'uskok') {
    // the morion: a high comb on a round skull, the brim up at front and back
    const skull = solid(new THREE.SphereGeometry(hw * 1.12, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), steel).scale(1, 0.85, hd / hw * 1.1).translate(top.x, top.y - hw * 0.35, top.z);
    const brim = solid(new THREE.CylinderGeometry(hw * 1.55, hw * 1.55, hw * 0.08, 10), steel).scale(0.85, 1, 1.25).translate(top.x, top.y - hw * 0.36, top.z);
    const comb = solid(new THREE.CylinderGeometry(hw * 0.85, hw * 0.85, hw * 0.1, 10, 1, false, 0, Math.PI), steel).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(top.x, top.y + hw * 0.5, top.z);
    extra.push(withPart(skull, 0), withPart(brim, 0), withPart(comb, 0));
  } else if (muslim) {
    // the turban: a wound roll round a cap
    const roll = solid(new THREE.TorusGeometry(hw * 1.02, hw * 0.42, 4, 8), new THREE.Color(hat)).rotateX(Math.PI / 2).scale(1, 1, hd / hw).translate(top.x, top.y - hw * 0.15, top.z);
    const cap = solid(new THREE.SphereGeometry(hw * 0.95, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.Color(kind === 'officer' ? '#f1ece0' : kind === 'soldier' ? '#b8261e' : hat)).scale(1, kind === 'officer' ? 1.3 : 0.9, hd / hw).translate(top.x, top.y + hw * 0.05, top.z);
    extra.push(withPart(roll, 0), withPart(cap, 0));
  } else if (kind === 'officer') {
    // a flat black cap, worn wide (the berretta of the period's portraits)
    const crown = solid(new THREE.CylinderGeometry(hw * 1.35, hw * 1.05, hw * 0.32, 10), new THREE.Color(hat)).scale(1, 1, 1.05).translate(top.x, top.y + hw * 0.08, top.z);
    extra.push(withPart(crown, 0));
  } else {
    // a wool cap (the rowers', the sailors', the Uskoks'): red, linen or brown, man by man
    const varied = kind === 'rower' || kind === 'sailor';
    const cap = solid(new THREE.CylinderGeometry(hw * 0.72, hw * 1.0, hw * 0.6, 8), varied ? new THREE.Color(1, 1, 1) : new THREE.Color(hat)).translate(top.x, top.y + hw * 0.02, top.z);
    extra.push(withPart(cap, varied ? PART.cap : 0));
  }
  // arms: a pike or a sword in the right hand
  if (kind === 'soldier' && kit.models['characters/weapon-spear']) {
    const hand = new THREE.Box3();
    for (let i = 0; i < n; i++) if (bone.getX(i) === 5) hand.expandByPoint(new THREE.Vector3().fromBufferAttribute(pos, i));
    const hp = hand.getCenter(new THREE.Vector3());
    hp.x = hand.min.x + 0.02;
    hp.z = hand.max.z - 0.03;
    if (muslim) {
      const sw = recolourBy(bake('characters/weapon-sword'), (y) => (y > 0.02 ? '#b8bcc0' : '#4a3424'));
      const s = 0.55;
      sw.scale(s, s * 1.4, s).translate(hp.x, hp.y - 0.02, hp.z);
      extra.push(withPart(sw, 0, ARM));
    } else {
      const sp = recolourBy(bake('characters/weapon-spear'), (y) => (y > 0.42 ? '#a8acb0' : '#6a4a2a'));
      sp.scale(0.7, 2.0, 0.7).translate(hp.x, 0.03, hp.z);
      extra.push(withPart(sp, 0, ARM));
    }
  }
  const all = [g, ...extra];
  // to metres: a standing man about 1.7 m
  const k = 1.7 / (bind.boundingBox.max.y - bind.boundingBox.min.y);
  const merged = mergeParts(all);
  merged.scale(k * (seated ? 0.72 : 0.92), k * (seated ? 0.92 : 1), k * (seated ? 0.92 : 1));
  merged.rotateY(Math.PI); // Kenney's figures face +z; the ships' bow is -z
  merged.computeBoundingBox();
  const out = { hi: merged, lo: blocks(merged) };
  cache.set(key, out);
  return out;
}

/** A copy coloured by height: f(y) -> colour, shaded as the original. */
function recolourBy(geo, f) {
  const g = geo.clone();
  const p = g.attributes.position;
  const c = g.attributes.color;
  for (let i = 0; i < p.count; i++) {
    _c.fromBufferAttribute(c, i);
    const k = Math.min(1.2, Math.max(0.75, lum(_c) / 0.5));
    _c.set(f(p.getY(i))).multiplyScalar(k);
    c.setXYZ(i, _c.r, _c.g, _c.b);
  }
  return g;
}

function mergeParts(list) {
  const clean = list.map((g) => {
    const h = new THREE.BufferGeometry();
    for (const a of ['position', 'normal', 'color', 'part', 'bone']) {
      if (!g.attributes[a]) {
        if (a === 'normal') { g.computeVertexNormals(); }
        else g.setAttribute(a, new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * (a === 'color' ? 3 : 1)), a === 'color' ? 3 : 1));
      }
      h.setAttribute(a, g.attributes[a]);
    }
    h.setIndex(g.index ? g.index : [...Array(g.attributes.position.count).keys()]);
    return h;
  });
  return merge2(clean);
}

function merge2(list) {
  // like BufferGeometryUtils.mergeGeometries, for our five attributes
  let nv = 0; let ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const out = new THREE.BufferGeometry();
  const arrs = { position: new Float32Array(nv * 3), normal: new Float32Array(nv * 3), color: new Float32Array(nv * 3), part: new Float32Array(nv), bone: new Float32Array(nv) };
  const idx = new Uint32Array(ni);
  let ov = 0; let oi = 0;
  for (const g of list) {
    for (const a of Object.keys(arrs)) arrs[a].set(g.attributes[a].array.subarray(0, g.attributes[a].count * g.attributes[a].itemSize), ov * g.attributes[a].itemSize);
    const gi = g.index.array;
    for (let i = 0; i < g.index.count; i++) idx[oi + i] = gi[i] + ov;
    ov += g.attributes.position.count; oi += g.index.count;
  }
  out.setAttribute('position', new THREE.BufferAttribute(arrs.position, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(arrs.normal, 3));
  out.setAttribute('color', new THREE.BufferAttribute(arrs.color, 3));
  out.setAttribute('part', new THREE.BufferAttribute(arrs.part, 1));
  out.setAttribute('bone', new THREE.BufferAttribute(arrs.bone, 1));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

/** The far look: a box for each bone's vertices (legs, body, arms, head, hat), in their colours. */
function blocks(geo) {
  const pos = geo.attributes.position;
  const col = geo.attributes.color;
  const part = geo.attributes.part;
  const bone = geo.attributes.bone;
  const groups = new Map();
  for (let i = 0; i < pos.count; i++) {
    const b = bone.getX(i);
    // the head: skin and hair apart
    const key = b === HEAD ? `6${part.getX(i)}` : `${b}`;
    let gr = groups.get(key);
    if (!gr) { gr = { box: new THREE.Box3(), c: [0, 0, 0], n: 0, parts: [0, 0, 0, 0] }; groups.set(key, gr); }
    gr.box.expandByPoint(new THREE.Vector3().fromBufferAttribute(pos, i));
    gr.c[0] += col.getX(i); gr.c[1] += col.getY(i); gr.c[2] += col.getZ(i); gr.n++;
    gr.parts[part.getX(i)]++;
  }
  const list = [];
  for (const [key, gr] of groups) {
    if (gr.n < 6 || key === '0') continue;
    const s = gr.box.getSize(new THREE.Vector3());
    const c = gr.box.getCenter(new THREE.Vector3());
    if (key === '60' && groups.has('62')) { s.y *= 0.4; c.y = gr.box.max.y - s.y / 2; } // hair: a thin cap on the head
    if (key === '7') { s.x *= 0.62; s.z *= 0.62; } // a hat's brim would make a slab
    if (key === '8') { s.x = Math.min(s.x, 0.08); s.z = Math.min(s.z, 0.08); } // a pike is a pole
    const p = gr.parts.indexOf(Math.max(...gr.parts));
    const b = new THREE.BoxGeometry(Math.max(0.05, s.x * 0.9), Math.max(0.05, s.y), Math.max(0.05, s.z * 0.9)).translate(c.x, c.y, c.z);
    b.deleteAttribute('uv');
    const n = b.attributes.position.count;
    const cc = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { cc[i * 3] = gr.c[0] / gr.n; cc[i * 3 + 1] = gr.c[1] / gr.n; cc[i * 3 + 2] = gr.c[2] / gr.n; }
    b.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    b.setAttribute('part', new THREE.BufferAttribute(new Float32Array(n).fill(p), 1));
    b.setAttribute('bone', new THREE.BufferAttribute(new Float32Array(n).fill(Number(key[0])), 1));
    list.push(b);
  }
  return merge2(list);
}

// ------------------------------------------------------------------------------ the material

let peopleMat = null;
/**
 * Lambert with the vertex colours, where the cloth takes the instance's colour and the skin the
 * instance's tone (attribute `tone`, 0 fair to 1 dark).
 */
export function peopleMaterial() {
  if (peopleMat) return peopleMat;
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSkinA = { value: SKINS[0] };
    sh.uniforms.uSkinB = { value: SKINS[1] };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float part;\nattribute float tone;\nuniform vec3 uSkinA;\nuniform vec3 uSkinB;')
      .replace('#include <color_vertex>', `
        vColor = vec3( 1.0 );
        vColor *= color;
        #ifdef USE_INSTANCING_COLOR
          float capk = fract( tone * 5.31 );
          if ( part > 2.5 ) vColor *= capk < 0.45 ? vec3( 0.32, 0.05, 0.035 ) : capk < 0.75 ? vec3( 0.62, 0.56, 0.42 ) : vec3( 0.12, 0.08, 0.05 );
          else if ( part > 1.5 ) vColor *= mix( uSkinA, uSkinB, tone );
          else if ( part > 0.5 ) vColor *= instanceColor.xyz;
        #endif`);
  };
  m.customProgramCacheKey = () => 'people';
  return (peopleMat = m);
}

/**
 * An instanced crowd of one figure: n instances, each with a cloth colour (from `cloths`) and a
 * skin tone, the model near and the blocks further off: { hi, lo, n, setMatrixAt, lod(level) }.
 */
export function crowd(fig, n, cloths, tones = [0.08, 0.2, 0.31, 0.45, 0.52, 0.64, 0.77, 0.9], seed = 1) {
  const mk = (geo) => {
    const m = new THREE.InstancedMesh(geo, peopleMaterial(), n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    return m;
  };
  const hi = mk(fig.hi);
  const lo = mk(fig.lo);
  const tone = new Float32Array(n);
  let s = seed >>> 0;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    c.set(cloths[Math.floor(rnd() * cloths.length)]);
    hi.setColorAt(i, c); lo.setColorAt(i, c);
    tone[i] = tones[Math.floor(rnd() * tones.length)];
  }
  const ta = new THREE.InstancedBufferAttribute(tone, 1);
  hi.geometry = hi.geometry.clone(); lo.geometry = lo.geometry.clone();
  hi.geometry.setAttribute('tone', ta); lo.geometry.setAttribute('tone', ta);
  lo.visible = false;
  return {
    hi, lo, n, kenney: true,
    setMatrixAt(i, m) { hi.setMatrixAt(i, m); lo.setMatrixAt(i, m); },
    update() { hi.instanceMatrix.needsUpdate = true; lo.instanceMatrix.needsUpdate = true; },
    lod(near) { hi.visible = near; lo.visible = !near; },
  };
}
