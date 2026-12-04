// Kenney's CC0 models (Kenney.nl), adapted for the period: loaded once with three.js's GLTFLoader
// from models/kenney/ (tools/kenney.sh copies the few the game uses and writes the manifest), then
// baked into plain geometries with the colours in their vertices (Kenney colours a model from a
// small palette texture: each face picks one swatch), so a model can be recoloured to the period's
// palette and a power's colours, posed (the mini characters are rigged: a pose is baked from one of
// their clips), cut (a part dropped), scaled to the game's metres, merged into one mesh with the
// rest of a scene, or instanced. Everything here is drawing only: nothing touches the rules.
//
// If the models cannot be loaded the game draws everything in code, as before (`kit.ready` false).
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { mergeGeometries } from '../vendor/three/BufferGeometryUtils.js';

export const kit = { ready: false, models: {}, manifest: null };
const baked = new Map();
const pixels = new Map();

/** Loads every model of the manifest; progress(k) from 0 to 1. Resolves false if they fail. */
export async function loadKit(base = 'models/kenney/', progress = null) {
  try {
    const res = await fetch(`${base}manifest.json`);
    if (!res.ok) throw new Error(`${base}manifest.json: ${res.status}`);
    const man = await res.json();
    kit.manifest = man;
    const loader = new GLTFLoader();
    const names = Object.keys(man.models);
    let done = 0;
    await Promise.all(names.map(async (name) => {
      const gltf = await loader.loadAsync(base + man.models[name]);
      kit.models[name] = gltf;
      progress?.(++done / names.length);
    }));
    kit.ready = true;
  } catch (e) {
    console.warn('Kenney models not loaded; drawing in code', e);
    kit.ready = false;
  }
  return kit.ready;
}

export const has = (name) => kit.ready && !!kit.models[name];

// ------------------------------------------------------------------------------ colours

function imageData(tex) {
  if (pixels.has(tex)) return pixels.get(tex);
  const img = tex.image;
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const d = { w: c.width, h: c.height, data: g.getImageData(0, 0, c.width, c.height).data };
  pixels.set(tex, d);
  return d;
}

const _c = new THREE.Color();
/** The colour of a texture at (u, v), linear. */
function sample(tex, u, v, out) {
  const d = imageData(tex);
  const x = Math.min(d.w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * d.w)));
  const y = Math.min(d.h - 1, Math.max(0, Math.floor((v - Math.floor(v)) * d.h)));
  const i = (y * d.w + x) * 4;
  return out.setRGB(d.data[i] / 255, d.data[i + 1] / 255, d.data[i + 2] / 255, THREE.SRGBColorSpace);
}

// ------------------------------------------------------------------------------ baking

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();

/**
 * One model as a single indexed geometry (position, normal, color; and `bone`, the index of the
 * bone that moves each vertex most, for rigged models), in the model's own frame.
 *   pose: a clip's name and t its time (s), for the rigged characters
 *   skip: node names (or a test) to leave out, e.g. Kenney's sails and skull flags
 */
export function bake(name, { pose = null, t = 0, skip = null, rot = null, scale = null } = {}) {
  const key = `${name}|${pose}|${t}|${skip}|${JSON.stringify(rot)}|${JSON.stringify(scale)}`;
  if (baked.has(key)) return baked.get(key);
  const gltf = kit.models[name];
  if (!gltf) throw new Error(`no model ${name}`);
  const root = gltf.scene;
  let mixer = null;
  root.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.pose(); });
  if (pose) {
    const clip = gltf.animations.find((a) => a.name === pose);
    if (clip) {
      mixer = new THREE.AnimationMixer(root);
      mixer.clipAction(clip).play();
      mixer.setTime(t);
    }
  }
  // a pose of our own on top of the clip: bones turned (radians, XYZ) and scaled (the characters'
  // heads are made smaller and their bodies longer, for grown men rather than toys)
  if (rot || scale) {
    root.traverse((o) => {
      if (!o.isBone) return;
      const r = rot?.[o.name];
      if (r) o.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2])));
      const k = scale?.[o.name];
      if (k) o.scale.set(k[0], k[1], k[2]);
    });
  }
  root.updateMatrixWorld(true);
  const parts = [];
  const skipped = (o) => {
    for (let p = o; p; p = p.parent) {
      if (typeof skip === 'function' ? skip(p.name) : Array.isArray(skip) && skip.includes(p.name)) return true;
    }
    return false;
  };
  root.traverse((o) => {
    if (!o.isMesh || skipped(o)) return;
    const src = o.geometry;
    const n = src.attributes.position.count;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const bone = new Float32Array(n);
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    const uv = src.attributes.uv;
    if (o.isSkinnedMesh) o.skeleton.update();
    const si = src.attributes.skinIndex;
    const sw = src.attributes.skinWeight;
    for (let i = 0; i < n; i++) {
      if (o.isSkinnedMesh) o.getVertexPosition(i, _v);
      else _v.fromBufferAttribute(src.attributes.position, i);
      _v.applyMatrix4(o.matrixWorld);
      pos[i * 3] = _v.x; pos[i * 3 + 1] = _v.y; pos[i * 3 + 2] = _v.z;
      if (mat.map && uv) sample(mat.map, uv.getX(i), uv.getY(i), _c).multiply(mat.color);
      else _c.copy(mat.color);
      col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
      if (si) {
        let best = 0;
        for (let k = 1; k < 4; k++) if (sw.getComponent(i, k) > sw.getComponent(i, best)) best = k;
        bone[i] = si.getComponent(i, best);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('bone', new THREE.BufferAttribute(bone, 1));
    if (src.index) g.setIndex(src.index.clone());
    else g.setIndex([...Array(n).keys()]);
    if (!o.isSkinnedMesh && src.attributes.normal) {
      const nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
      const nn = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        _n.fromBufferAttribute(src.attributes.normal, i).applyMatrix3(nm).normalize();
        nn[i * 3] = _n.x; nn[i * 3 + 1] = _n.y; nn[i * 3 + 2] = _n.z;
      }
      g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
    } else g.computeVertexNormals();
    parts.push(g);
  });
  if (mixer) { mixer.stopAllAction(); mixer.uncacheRoot(root); }
  if (scale) root.traverse((o) => { if (o.isBone) o.scale.set(1, 1, 1); });
  const geo = parts.length === 1 ? parts[0] : mergeGeometries(parts);
  geo.computeBoundingBox();
  baked.set(key, geo);
  return geo;
}

/** The names of the bones of a rigged model, by index (as `bone` holds them). */
export function bones(name) {
  let sk = null;
  kit.models[name].scene.traverse((o) => { if (o.isSkinnedMesh && !sk) sk = o.skeleton; });
  return sk ? sk.bones.map((b) => b.name) : [];
}

/** The distinct colours of a geometry, as sRGB hex with their vertex counts (for tuning). */
export function palette(geo) {
  const c = geo.attributes.color;
  const out = {};
  for (let i = 0; i < c.count; i++) {
    const h = _c.setRGB(c.getX(i), c.getY(i), c.getZ(i)).getHexString();
    out[h] = (out[h] || 0) + 1;
  }
  return out;
}

/**
 * A recoloured copy: `map` turns a colour into another. It is a function (hex, i, geo) -> hex or
 * null (keep), or an object { srcHex: dstHex } matched to the nearest source within `tol`.
 */
export function recolour(geo, map, tol = 0.12) {
  const g = geo.clone();
  const c = g.attributes.color;
  const keys = typeof map === 'function' ? null : Object.keys(map).map((k) => [new THREE.Color(`#${k.replace('#', '')}`), map[k]]);
  const out = new THREE.Color();
  for (let i = 0; i < c.count; i++) {
    _c.setRGB(c.getX(i), c.getY(i), c.getZ(i));
    let to = null;
    if (keys) {
      let best = tol;
      const s = _c.clone().convertLinearToSRGB();
      for (const [k, v] of keys) {
        const kk = k.clone().convertLinearToSRGB();
        const d = Math.hypot(kk.r - s.r, kk.g - s.g, kk.b - s.b);
        if (d < best) { best = d; to = v; }
      }
    } else to = map(_c.getHexString(), i, g);
    if (to) { out.set(to); c.setXYZ(i, out.r, out.g, out.b); }
  }
  c.needsUpdate = true;
  return g;
}

/**
 * Scales, turns and moves a copy: { s (uniform), sx, sy, sz (each instead of s on its axis), rx, ry,
 * rz, x, y, z }. Kenney's models face +z; the game's ships face -z.
 */
export function transform(geo, { s = 1, sx = s, sy = s, sz = s, rx = 0, ry = 0, rz = 0, x = 0, y = 0, z = 0 } = {}) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
  return geo.clone().applyMatrix4(m);
}

/** Keeps the triangles whose centre passes `test(x, y, z)` (to cut a mast out of a hull, say). */
export function cut(geo, test) {
  const p = geo.attributes.position;
  const idx = geo.index.array;
  const keep = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i]; const b = idx[i + 1]; const c = idx[i + 2];
    const x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3;
    const y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3;
    const z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3;
    if (test(x, y, z)) keep.push(a, b, c);
  }
  const g = geo.clone();
  g.setIndex(keep);
  return g;
}

/**
 * A coarser copy, by vertex clustering: vertices in the same cell of a grid of `cell` metres (and of
 * the same colour, roughly) become one, and the triangles that collapse are dropped. Kenney's
 * models are bevelled blocks: the bevels go and the blocks stay. Normals are made flat.
 */
export function simplify(geo, cell) {
  const p = geo.attributes.position;
  const c = geo.attributes.color;
  const idx = geo.index.array;
  const map = new Map();
  const rep = new Int32Array(p.count);
  const pos = [];
  const col = [];
  for (let i = 0; i < p.count; i++) {
    const kx = Math.round(p.getX(i) / cell); const ky = Math.round(p.getY(i) / cell); const kz = Math.round(p.getZ(i) / cell);
    const kc = `${Math.round(c.getX(i) * 6)},${Math.round(c.getY(i) * 6)},${Math.round(c.getZ(i) * 6)}`;
    const key = `${kx},${ky},${kz},${kc}`;
    let k = map.get(key);
    if (k === undefined) {
      k = pos.length / 3;
      map.set(key, k);
      pos.push(kx * cell, ky * cell, kz * cell);
      col.push(c.getX(i), c.getY(i), c.getZ(i));
    }
    rep[i] = k;
  }
  const tri = [];
  const seen = new Set();
  for (let i = 0; i < idx.length; i += 3) {
    const a = rep[idx[i]]; const b = rep[idx[i + 1]]; const d = rep[idx[i + 2]];
    if (a === b || b === d || a === d) continue;
    const key = [a, b, d].sort((x, y) => x - y).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    tri.push(a, b, d);
  }
  // flat: each triangle its own three vertices
  const n = tri.length;
  const fp = new Float32Array(n * 3);
  const fc = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = tri[i];
    fp[i * 3] = pos[v * 3]; fp[i * 3 + 1] = pos[v * 3 + 1]; fp[i * 3 + 2] = pos[v * 3 + 2];
    fc[i * 3] = col[v * 3]; fc[i * 3 + 1] = col[v * 3 + 1]; fc[i * 3 + 2] = col[v * 3 + 2];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(fp, 3));
  g.setAttribute('color', new THREE.BufferAttribute(fc, 3));
  g.computeVertexNormals();
  g.setIndex([...Array(n).keys()]);
  return g;
}

/** Merges geometries made here (all with position, normal, color) into one. */
export function merge(list) {
  const clean = list.filter(Boolean).map((g) => {
    const h = new THREE.BufferGeometry();
    for (const a of ['position', 'normal', 'color']) h.setAttribute(a, g.attributes[a]);
    h.setIndex(g.index);
    return h;
  });
  return clean.length ? mergeGeometries(clean) : null;
}

/** A plain geometry of three.js (a box, a cylinder...) in one colour, ready to merge with models. */
export function solid(geo, color) {
  const g = geo.index ? geo : geo.setIndex([...Array(geo.attributes.position.count).keys()]);
  const n = g.attributes.position.count;
  const c = new THREE.Color(color);
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}

let vmat = null;
/** The one material of everything baked: Lambert with the vertex colours. */
export function kitMaterial() {
  return vmat || (vmat = new THREE.MeshLambertMaterial({ vertexColors: true }));
}
