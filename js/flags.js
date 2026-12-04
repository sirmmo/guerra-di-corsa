// The flags of the powers, drawn here in code: original, simplified drawings after period
// descriptions (docs/SHIPS.md says what each rests on, and where the evidence is thin). Each is a
// canvas, used as a texture on the ships' banners and as a picture in the panels.
//
//   venezia        crimson, the winged lion of St Mark in gold, a fringed swallowtail
//   malta          the Order of St John: a white cross on red
//   santo-stefano  the Order of Santo Stefano: a red eight-pointed cross on white
//   ottoman        red with three white crescents (the commanders' flags of the 16th century)
//   algiers        red with a white crescent, swallowtailed (Barbary flags followed the Ottoman)
//   tunis          white swallowtail with three red crescents (a Tunis galley ensign)
//   tripoli        green with a white crescent (conjectural: no period evidence found)
//   spain          the Cross of Burgundy: a red ragged saltire on white
//   genova         St George's red cross on white
//   papacy         the crossed keys in gold on red
//   france         gold lilies on blue
//   ragusa         white with LIBERTAS in red
//   uskoks         a red and white pennant (no Uskok flag is known: the game's own sign)
import * as THREE from 'three';

const W = 256;
const H = 160;
const cache = {};

function ctx2d() {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  return [c, c.getContext('2d')];
}

function crescent(g, x, y, r, col, bg, angle = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.fillStyle = col;
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = bg;
  g.beginPath(); g.arc(r * 0.32, 0, r * 0.82, 0, Math.PI * 2); g.fill();
  g.restore();
}

function star(g, x, y, r, n, col) {
  g.fillStyle = col;
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i * Math.PI) / n - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath(); g.fill();
}

function swallow(g, depth = 0.22) {
  // cuts a swallowtail out of the fly
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.moveTo(W, 0); g.lineTo(W * (1 - depth), H / 2); g.lineTo(W, H); g.closePath(); g.fill();
  g.globalCompositeOperation = 'source-over';
}

function lion(g, x, y, s) {
  // the winged lion of St Mark, passant, holding the book: a simplified silhouette
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = '#e8b830';
  g.strokeStyle = '#7a4a10';
  g.lineWidth = 2;
  g.beginPath();
  // body
  g.moveTo(-40, 10); g.quadraticCurveTo(-42, -8, -22, -10); g.lineTo(18, -10);
  g.quadraticCurveTo(30, -26, 42, -16); // mane to head
  g.lineTo(50, -12); g.lineTo(46, -4); g.lineTo(36, -4);
  g.quadraticCurveTo(34, 6, 30, 10);
  g.lineTo(32, 30); g.lineTo(26, 30); g.lineTo(22, 12); // front leg
  g.lineTo(-18, 12); g.lineTo(-22, 30); g.lineTo(-28, 30); g.lineTo(-30, 12);
  g.quadraticCurveTo(-52, 4, -58, -18); g.quadraticCurveTo(-48, -2, -40, 10); // tail
  g.closePath(); g.fill(); g.stroke();
  // wing
  g.beginPath(); g.moveTo(-6, -10); g.quadraticCurveTo(-30, -40, -6, -52); g.quadraticCurveTo(0, -36, 10, -40);
  g.quadraticCurveTo(6, -26, 14, -12); g.closePath(); g.fill(); g.stroke();
  // halo
  g.strokeStyle = '#e8b830'; g.lineWidth = 3;
  g.beginPath(); g.arc(42, -20, 10, 0, Math.PI * 2); g.stroke();
  // the open book
  g.fillStyle = '#f4ead2'; g.strokeStyle = '#7a4a10'; g.lineWidth = 1.5;
  g.fillRect(36, 2, 18, 14); g.strokeRect(36, 2, 18, 14);
  g.beginPath(); g.moveTo(45, 2); g.lineTo(45, 16); g.stroke();
  g.restore();
}

function cross8(g, x, y, r, col, edge) {
  // the eight-pointed cross (Maltese shape), used by Santo Stefano
  g.fillStyle = col;
  g.strokeStyle = edge || col;
  g.lineWidth = 2;
  for (let k = 0; k < 4; k++) {
    g.save(); g.translate(x, y); g.rotate((k * Math.PI) / 2);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-r * 0.55, -r); g.lineTo(0, -r * 0.72); g.lineTo(r * 0.55, -r); g.closePath();
    g.fill(); g.stroke();
    g.restore();
  }
}

const DRAW = {
  venezia(g) {
    g.fillStyle = '#9b1c1f'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#e8b830';
    g.fillRect(0, 0, W, 6); g.fillRect(0, H - 6, W, 6);
    lion(g, 112, 86, 1.25);
    // the tails of the gonfalon
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 3; i++) {
      const y0 = (i * H) / 3;
      g.beginPath(); g.moveTo(W, y0 + 4); g.lineTo(W - 34, y0 + H / 6); g.lineTo(W, y0 + H / 3 - 4); g.closePath(); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  },
  malta(g) {
    g.fillStyle = '#b3141d'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#ffffff';
    g.fillRect(W / 2 - 16, 0, 32, H); g.fillRect(0, H / 2 - 16, W, 32);
  },
  'santo-stefano'(g) {
    g.fillStyle = '#f6f2ea'; g.fillRect(0, 0, W, H);
    cross8(g, W / 2, H / 2, 62, '#c4161c', '#d9a420');
  },
  ottoman(g) {
    g.fillStyle = '#b8161b'; g.fillRect(0, 0, W, H);
    crescent(g, 70, 50, 24, '#ffffff', '#b8161b', -0.3);
    crescent(g, 70, 112, 24, '#ffffff', '#b8161b', -0.3);
    crescent(g, 150, 80, 28, '#ffffff', '#b8161b', -0.3);
    swallow(g, 0.18);
  },
  algiers(g) {
    g.fillStyle = '#a8191d'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#1f6b3a'; g.fillRect(0, 0, W, 18); g.fillRect(0, H - 18, W, 18);
    crescent(g, 100, 80, 40, '#ffffff', '#a8191d', -0.2);
    star(g, 150, 80, 14, 5, '#ffffff');
    swallow(g, 0.24);
  },
  tunis(g) {
    g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, W, H);
    crescent(g, 60, 80, 24, '#b8161b', '#f4f1ea', -0.3);
    crescent(g, 115, 80, 24, '#b8161b', '#f4f1ea', -0.3);
    crescent(g, 170, 80, 24, '#b8161b', '#f4f1ea', -0.3);
    swallow(g, 0.2);
  },
  tripoli(g) {
    g.fillStyle = '#2b6b3a'; g.fillRect(0, 0, W, H);
    crescent(g, 110, 80, 40, '#ffffff', '#2b6b3a', -0.2);
    swallow(g, 0.2);
  },
  spain(g) {
    g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#b8161b'; g.lineWidth = 16; g.lineCap = 'round';
    // the ragged saltire: two staves with knots
    for (const [x0, y0, x1, y1] of [[20, 14, W - 20, H - 14], [W - 20, 14, 20, H - 14]]) {
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      for (let k = 1; k < 6; k++) {
        const x = x0 + ((x1 - x0) * k) / 6; const y = y0 + ((y1 - y0) * k) / 6;
        g.fillStyle = '#b8161b';
        g.beginPath(); g.arc(x + (k % 2 ? 9 : -9), y - 8, 7, 0, Math.PI * 2); g.fill();
      }
    }
  },
  genova(g) {
    g.fillStyle = '#f6f2ea'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#c4161c';
    g.fillRect(W / 2 - 18, 0, 36, H); g.fillRect(0, H / 2 - 18, W, 36);
  },
  papacy(g) {
    g.fillStyle = '#b5181e'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#e8b830'; g.fillRect(0, 0, W / 3, H);
    g.save(); g.translate(W * 0.62, H / 2);
    for (const a of [0.7, -0.7]) {
      g.save(); g.rotate(a);
      g.fillStyle = '#f0c94a'; g.strokeStyle = '#6a4a10'; g.lineWidth = 2;
      g.fillRect(-4, -48, 8, 80); g.strokeRect(-4, -48, 8, 80);
      g.beginPath(); g.arc(0, 42, 12, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillRect(4, -46, 14, 6); g.fillRect(4, -34, 10, 6);
      g.restore();
    }
    g.restore();
  },
  france(g) {
    g.fillStyle = '#1f3f8f'; g.fillRect(0, 0, W, H);
    for (const [x, y] of [[70, 50], [186, 50], [128, 112]]) {
      g.fillStyle = '#e8c040';
      g.beginPath(); g.ellipse(x, y - 10, 7, 18, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(x - 14, y - 2, 6, 14, -0.9, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(x + 14, y - 2, 6, 14, 0.9, 0, Math.PI * 2); g.fill();
      g.fillRect(x - 16, y + 4, 32, 5);
    }
  },
  ragusa(g) {
    g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#b5181e';
    g.font = 'bold 46px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('LIBERTAS', W / 2, H / 2 + 2);
    g.fillRect(0, 0, W, 8); g.fillRect(0, H - 8, W, 8);
  },
  uskoks(g) {
    g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#b5181e'; g.fillRect(0, 0, W, H / 2);
    swallow(g, 0.35);
  },
  hafsid(g) {
    g.fillStyle = '#e9dcb0'; g.fillRect(0, 0, W, H);
    crescent(g, 120, 80, 40, '#2b6b3a', '#e9dcb0', -0.2);
  },
  mamluk(g) {
    g.fillStyle = '#e2b52a'; g.fillRect(0, 0, W, H);
    crescent(g, 120, 80, 40, '#ffffff', '#e2b52a', -0.2);
  },
  morocco(g) { g.fillStyle = '#a3161a'; g.fillRect(0, 0, W, H); },
  austria(g) {
    g.fillStyle = '#c4161c'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#ffffff'; g.fillRect(0, H / 3, W, H / 3);
  },
  hungary(g) {
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f4f1ea' : '#b5181e'; g.fillRect(0, (i * H) / 8, W, H / 8 + 1); }
  },
  savoy(g) {
    g.fillStyle = '#c4161c'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#ffffff'; g.fillRect(W / 2 - 14, 0, 28, H); g.fillRect(0, H / 2 - 14, W, 28);
  },
  england(g) {
    g.fillStyle = '#f6f2ea'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#c4161c'; g.fillRect(W / 2 - 14, 0, 28, H); g.fillRect(0, H / 2 - 14, W, 28);
  },
  dutch(g) {
    g.fillStyle = '#e07a1f'; g.fillRect(0, 0, W, H / 3);
    g.fillStyle = '#f6f2ea'; g.fillRect(0, H / 3, W, H / 3);
    g.fillStyle = '#20408f'; g.fillRect(0, (2 * H) / 3, W, H / 3 + 1);
  },
  portugal(g) {
    g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#1f3f8f'; g.fillRect(W / 2 - 30, H / 2 - 34, 60, 68);
    g.fillStyle = '#f4f1ea'; for (const [x, y] of [[0, -16], [-14, 0], [14, 0], [0, 16], [0, 0]]) g.fillRect(W / 2 + x - 5, H / 2 + y - 6, 10, 12);
  },
  none(g) {
    g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, W, H);
  },
};

export function flagIds() { return Object.keys(DRAW); }

/** The canvas of a flag (cached). */
export function flagCanvas(id) {
  const key = DRAW[id] ? id : 'none';
  if (!cache[key]) {
    const [c, g] = ctx2d();
    DRAW[key](g);
    cache[key] = c;
  }
  return cache[key];
}

const textures = {};
export function flagTexture(id) {
  const key = DRAW[id] ? id : 'none';
  if (!textures[key]) {
    const t = new THREE.CanvasTexture(flagCanvas(key));
    t.colorSpace = THREE.SRGBColorSpace;
    textures[key] = t;
  }
  return textures[key];
}

/** A small picture of a flag for the panels. */
export function flagDataUrl(id) {
  return flagCanvas(id).toDataURL();
}

/** A power's flag id (world/corsa/powers.toml `flag`), with a fallback. */
export function flagOf(G, power) {
  const p = G.world.powers[power];
  return (p && p.flag && DRAW[p.flag]) ? p.flag : (DRAW[power] ? power : 'none');
}

// The flags wave: a vertex shader bends the cloth with the wind.
const flagVertex = /* glsl */`
uniform float uTime;
uniform float uWind;
varying vec2 vUv;
varying float vShade;
void main() {
  vUv = uv;
  vec3 p = position;
  float u = uv.x;
  float w = sin(u * 7.0 - uTime * (3.0 + uWind)) * 0.12 * u + sin(u * 13.0 - uTime * 5.3) * 0.04 * u;
  p.z += w * (0.6 + uWind * 0.25);
  p.y -= u * u * (0.18 - uWind * 0.03);
  vShade = 0.82 + 0.18 * cos(u * 7.0 - uTime * (3.0 + uWind));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const flagFragment = /* glsl */`
uniform sampler2D map;
uniform float uLight;
varying vec2 vUv;
varying float vShade;
void main() {
  vec4 c = texture2D(map, vUv);
  if (c.a < 0.5) discard;
  gl_FragColor = vec4(c.rgb * vShade * uLight, 1.0);
  #include <colorspace_fragment>
}`;

export const flagUniforms = { uTime: { value: 0 }, uWind: { value: 1 }, uLight: { value: 1 } };

export function flagMaterial(id) {
  return new THREE.ShaderMaterial({
    uniforms: { ...flagUniforms, map: { value: flagTexture(id) } }, vertexShader: flagVertex, fragmentShader: flagFragment,
    side: THREE.DoubleSide,
  });
}

/** A flag of `w` metres, hanging from its hoist at the origin, flying towards +x. */
export function flagMesh(id, w) {
  const geo = new THREE.PlaneGeometry(w, w * (H / W), 12, 4);
  geo.translate(w / 2, -w * (H / W) / 2, 0);
  const m = new THREE.Mesh(geo, flagMaterial(id));
  m.userData.flag = id;
  return m;
}

export function setFlag(mesh, id) {
  if (mesh.userData.flag === id) return;
  mesh.material.uniforms.map.value = flagTexture(id);
  mesh.userData.flag = id;
}
