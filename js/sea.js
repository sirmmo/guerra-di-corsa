// The sea and the sky: a sea of Gerstner waves (four of them, turned to the wind and scaled by the
// sea state), drawn by a small shader on a grid that follows the camera; the same waves on the CPU
// give every ship its heave, pitch and roll, and the poop deck its motion. A sky dome with the sun
// (or the moon and the stars), and the light of the hour: dawn, day, dusk, night. Cheap enough
// for phones: the grid is coarser there (Sea({ segments })).
import * as THREE from 'three';

const WAVES = [
  // relative direction (radians from the wind's way), wavelength (m), steepness, share of the amplitude
  [0.0, 62, 0.55, 1.0],
  [0.45, 33, 0.5, 0.6],
  [-0.6, 18, 0.45, 0.35],
  [1.2, 9.5, 0.35, 0.18],
];

export class Waves {
  constructor() { this.set(0, 1); }
  /** windTo: where the wind blows towards (radians, clockwise from north = +z... see below); sea 0..4 */
  set(windTo, sea) {
    this.sea = sea;
    this.list = WAVES.map(([rel, L, q, share]) => {
      const k = (2 * Math.PI) / L;
      const a = windTo + rel;
      // the scene's plane: x east, z SOUTH (three.js), so north is -z
      const dx = Math.sin(a);
      const dz = -Math.cos(a);
      const amp = share * (0.08 + 0.32 * sea + 0.06 * sea * sea);
      return { dx, dz, k, c: Math.sqrt(9.81 / k), amp, q: Math.min(q, 0.9 / Math.max(0.01, k * amp * 4)) };
    });
  }
  /** Height of the sea at (x, z) at time t (seconds). */
  height(x, z, t) {
    let h = 0;
    for (const w of this.list) h += w.amp * Math.sin(w.k * (w.dx * x + w.dz * z) - w.k * w.c * t);
    return h;
  }
  uniforms() {
    return this.list.map((w) => new THREE.Vector4(w.dx, w.dz, w.k, w.amp));
  }
  speeds() { return this.list.map((w) => w.c); }
  steep() { return this.list.map((w) => w.q); }
}

const seaVertex = /* glsl */`
uniform float uTime;
uniform vec4 uW[4];
uniform float uC[4];
uniform float uQ[4];
varying vec3 vWorld;
varying vec3 vNormal;
varying float vHeight;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec3 p = wp.xyz;
  vec3 pos = p;
  vec3 n = vec3(0.0, 1.0, 0.0);
  for (int i = 0; i < 4; i++) {
    vec2 d = uW[i].xy;
    float k = uW[i].z;
    float a = uW[i].w;
    float f = k * (dot(d, p.xz) - uC[i] * uTime);
    float s = sin(f);
    float c = cos(f);
    pos.y += a * s;
    pos.x += uQ[i] * a * d.x * c;
    pos.z += uQ[i] * a * d.y * c;
    n.x -= d.x * k * a * c;
    n.z -= d.y * k * a * c;
    n.y -= uQ[i] * k * a * s;
  }
  vWorld = pos;
  vNormal = normalize(n);
  vHeight = pos.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
}`;

const seaFragment = /* glsl */`
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunPower;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uAmp;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vHeight;
void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vNormal);
  float dist = length(cameraPosition - vWorld);
  // far away the sea is flatter to the eye
  N = normalize(mix(N, vec3(0.0, 1.0, 0.0), clamp(dist / 2500.0, 0.0, 0.85)));
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 R = reflect(-V, N);
  vec3 sky = mix(uHorizon, uZenith, pow(clamp(R.y, 0.0, 1.0), 0.6));
  float up = clamp(vHeight / max(uAmp * 2.0, 0.05) * 0.5 + 0.5, 0.0, 1.0);
  vec3 water = mix(uDeep, uShallow, up * 0.6);
  vec3 col = mix(water, sky, fres);
  float spec = pow(max(dot(R, uSunDir), 0.0), 220.0) * uSunPower;
  float glit = pow(max(dot(R, uSunDir), 0.0), 18.0) * 0.12 * uSunPower;
  col += uSunColor * (spec * 2.5 + glit);
  // foam on the crests
  float foam = smoothstep(0.82, 1.0, up) * clamp(uAmp * 0.45, 0.0, 0.32) * (1.0 - clamp(dist / 1800.0, 0.0, 1.0));
  col = mix(col, vec3(0.9, 0.93, 0.95) * (0.35 + 0.55 * uSunPower + 0.1), foam);
  float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
  #include <colorspace_fragment>
}`;

const skyVertex = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const skyFragment = /* glsl */`
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uNight;
uniform float uCloud;
uniform float uTime;
varying vec3 vDir;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
  float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
  float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
  float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(h, 0.45));
  float sd = max(dot(d, uSunDir), 0.0);
  col += uSunColor * (pow(sd, 900.0) * 6.0 + pow(sd, 12.0) * 0.25 + pow(sd, 3.0) * 0.08) * (1.0 - uNight * 0.6);
  // stars at night
  if (uNight > 0.2 && d.y > 0.0) {
    vec3 cell = floor(d * 380.0);
    float s = step(0.9975, hash(cell));
    col += vec3(s) * uNight * (0.5 + 0.5 * hash(cell + 1.0)) * smoothstep(0.0, 0.3, d.y);
  }
  // high thin clouds
  if (d.y > 0.0) {
    vec2 uv = d.xz / (d.y + 0.12) * 1.4 + vec2(uTime * 0.004, uTime * 0.002);
    float n = noise(uv) * 0.6 + noise(uv * 2.3) * 0.3 + noise(uv * 5.1) * 0.1;
    float c = smoothstep(0.55 - uCloud * 0.35, 0.95, n) * smoothstep(0.0, 0.25, d.y);
    vec3 cc = mix(vec3(1.0, 0.97, 0.92), uHorizon * 0.9, 0.35) * (1.0 - uNight * 0.85);
    col = mix(col, cc, c * 0.75);
  }
  // below the horizon: the haze
  if (d.y < 0.0) col = uHorizon;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

/** The colours of the hour (0-24) and the weather (fog 0..1, cloud 0..1). */
export function palette(hour, fog = 0, cloud = 0.3) {
  const sunAng = ((hour - 6) / 12) * Math.PI;        // 0 at 6, PI at 18
  const elev = Math.sin(sunAng);                       // -1..1
  const day = THREE.MathUtils.clamp(elev * 3 + 0.25, 0, 1);
  const dusk = Math.exp(-Math.pow(elev * 4, 2)) * (elev > -0.35 ? 1 : 0);
  const night = THREE.MathUtils.clamp(-elev * 3 + 0.1, 0, 1) * (1 - day);
  const c = (r, g, b) => new THREE.Color(r, g, b);
  const zenith = c(0.16, 0.36, 0.68).lerp(c(0.02, 0.03, 0.08), night).lerp(c(0.25, 0.3, 0.5), dusk * 0.4);
  const horizon = c(0.72, 0.82, 0.9).lerp(c(0.05, 0.07, 0.13), night).lerp(c(0.98, 0.62, 0.38), dusk * 0.75);
  const sunCol = c(1.0, 0.95, 0.85).lerp(c(1.0, 0.55, 0.3), dusk);
  // the sun from the south-east in the morning to the south-west at evening (or the moon at night)
  const az = Math.PI * (0.5 + (hour - 6) / 12);
  const sunDir = new THREE.Vector3(Math.cos(az) * Math.cos(Math.asin(Math.max(elev, 0.05) * 0.85)), Math.max(elev, 0.05) * 0.85, Math.sin(az) * 0.6 + 0.3).normalize();
  const moon = night > 0.5;
  if (moon) sunDir.set(-0.4, 0.55, 0.5).normalize();
  const greyed = (col) => col.lerp(c(0.62, 0.66, 0.7).multiplyScalar(1 - night * 0.8), fog * 0.85);
  greyed(horizon);
  greyed(zenith);
  return {
    zenith, horizon, sun: moon ? c(0.5, 0.6, 0.8) : sunCol, sunDir, day, night, dusk,
    sunPower: moon ? 0.25 : day * (1 - fog * 0.8),
    deep: c(0.02, 0.12, 0.2).lerp(c(0.005, 0.015, 0.03), night),
    shallow: c(0.05, 0.3, 0.38).lerp(c(0.01, 0.03, 0.05), night),
    fogColor: horizon.clone(),
    fogDensity: 0.00022 + fog * 0.0016 + night * 0.00018,
    ambient: 0.35 + 0.55 * day + 0.06 * night,
    light: day * (1 - fog * 0.5) + 0.12 * night,
  };
}

export class Sea {
  constructor(scene, opts = {}) {
    this.waves = new Waves();
    const seg = opts.segments || 160;
    const size = opts.size || 2600;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    // more detail near the middle: squeeze the grid towards the centre
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i); const z = pos.getZ(i);
      const r = Math.sqrt(x * x + z * z) / (size / 2);
      const k = r > 0 ? Math.pow(r, 1.8) / r : 0;
      pos.setX(i, x * k); pos.setZ(i, z * k);
    }
    this.uniforms = {
      uTime: { value: 0 }, uW: { value: this.waves.uniforms() }, uC: { value: [1, 1, 1, 1] }, uQ: { value: [0.5, 0.5, 0.5, 0.5] },
      uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 1, 1) },
      uSunPower: { value: 1 }, uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0.0003 }, uAmp: { value: 0.5 },
    };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: seaVertex, fragmentShader: seaFragment }));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    // the far sea, flat, out to the horizon
    const far = new THREE.Mesh(new THREE.RingGeometry(size * 0.48, 24000, 48, 1).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: seaVertex.replace('for (int i = 0; i < 4; i++)', 'for (int i = 0; i < 0; i++)'), fragmentShader: seaFragment }));
    far.position.y = -0.05;
    far.frustumCulled = false;
    this.far = far;
    scene.add(far);
    // the sky
    this.skyU = {
      uZenith: this.uniforms.uZenith, uHorizon: this.uniforms.uHorizon, uSunDir: this.uniforms.uSunDir,
      uSunColor: this.uniforms.uSunColor, uNight: { value: 0 }, uCloud: { value: 0.3 }, uTime: this.uniforms.uTime,
    };
    const sky = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 16), new THREE.ShaderMaterial({
      uniforms: this.skyU, vertexShader: skyVertex, fragmentShader: skyFragment, side: THREE.BackSide, depthWrite: false,
    }));
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    this.sky = sky;
    scene.add(sky);
    this.step = size / seg * 2;
  }

  setWeather(windTo, seaState, hour, fog = 0, cloud = 0.3) {
    this.waves.set(windTo, seaState);
    this.uniforms.uW.value = this.waves.uniforms();
    this.uniforms.uC.value = this.waves.speeds();
    this.uniforms.uQ.value = this.waves.steep();
    this.uniforms.uAmp.value = this.waves.list[0].amp;
    this.setHour(hour, fog, cloud);
  }

  setHour(hour, fog = this.fog || 0, cloud = this.cloud ?? 0.3) {
    this.fog = fog; this.cloud = cloud;
    const p = palette(hour, fog, cloud);
    const u = this.uniforms;
    u.uDeep.value.copy(p.deep); u.uShallow.value.copy(p.shallow); u.uZenith.value.copy(p.zenith); u.uHorizon.value.copy(p.horizon);
    u.uSunDir.value.copy(p.sunDir); u.uSunColor.value.copy(p.sun); u.uSunPower.value = p.sunPower;
    u.uFogColor.value.copy(p.fogColor); u.uFogDensity.value = p.fogDensity;
    this.skyU.uNight.value = p.night; this.skyU.uCloud.value = cloud;
    this.palette = p;
    return p;
  }

  update(t, camera) {
    this.uniforms.uTime.value = t;
    // the grid follows the camera in whole steps, so the waves do not swim
    const s = this.step;
    this.mesh.position.set(Math.round(camera.position.x / s) * s, 0, Math.round(camera.position.z / s) * s);
    this.far.position.x = camera.position.x;
    this.far.position.z = camera.position.z;
    this.sky.position.copy(camera.position);
  }
}
