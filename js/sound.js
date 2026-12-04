// Sounds, all made with WebAudio (no recordings): the sea's wash and the wind, the oars' beat,
// the comito's whistle, guns near and far, arquebuses in a boarding, grapples, a cheer. They can
// be switched off; they never break the game.

let ac = null;
let enabled = true;
let master = null;
let noiseBuf = null;
let sea = null;
const audio = () => {
  if (!enabled) return null;
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain();
      master.gain.value = 0.7;
      master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  } catch { return null; }
};

export function setSound(on) {
  enabled = on;
  if (!on && sea) { try { sea.g.gain.value = 0; } catch { /* */ } }
}
export const soundOn = () => enabled;

function noise(a) {
  if (noiseBuf) return noiseBuf;
  const n = a.sampleRate * 2;
  noiseBuf = a.createBuffer(1, n, a.sampleRate);
  const d = noiseBuf.getChannelData(0);
  let b = 0;
  for (let i = 0; i < n; i++) { b = 0.985 * b + 0.015 * (Math.random() * 2 - 1); d[i] = b * 6 + (Math.random() * 2 - 1) * 0.05; }
  return noiseBuf;
}

/** The sea and the wind, a loop whose loudness follows the sea state (0-4). */
export function ambience(seaState, wind) {
  const a = audio();
  if (!a) return;
  try {
    if (!sea) {
      const src = a.createBufferSource();
      src.buffer = noise(a);
      src.loop = true;
      const f = a.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 500;
      const g = a.createGain();
      g.gain.value = 0;
      const lfo = a.createOscillator();
      const lg = a.createGain();
      lfo.frequency.value = 0.12;
      lg.gain.value = 0.04;
      lfo.connect(lg); lg.connect(g.gain);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(); lfo.start();
      sea = { src, f, g };
    }
    sea.g.gain.setTargetAtTime(0.05 + 0.04 * seaState + 0.01 * wind, a.currentTime, 0.8);
    sea.f.frequency.setTargetAtTime(380 + 140 * seaState + 40 * wind, a.currentTime, 0.8);
  } catch { /* */ }
}

export function quiet() { if (sea && ac) sea.g.gain.setTargetAtTime(0, ac.currentTime, 0.3); }

function burst(a, at, dur, gain, freq, q = 0.7) {
  const src = a.createBufferSource();
  src.buffer = noise(a);
  const f = a.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = freq; f.Q.value = q;
  const g = a.createGain();
  const t0 = a.currentTime + at;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t0, Math.random()); src.stop(t0 + dur + 0.1);
}

function tone(a, at, freq, dur, gain, type = 'sine', to = null) {
  const o = a.createOscillator();
  const g = a.createGain();
  const t0 = a.currentTime + at;
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

/** A sound of the battle (or the market): kind gun | musket | grapple | cheer | whistle | crash | oar | coins; dist in metres. */
export function play(kind, dist = 0, n = 1) {
  const a = audio();
  if (!a) return;
  try {
    const far = Math.max(0.05, 1 / (1 + dist / 400));
    const delay = Math.min(4, dist / 340);
    switch (kind) {
      case 'gun':
        for (let k = 0; k < Math.min(n, 4); k++) {
          burst(a, delay + k * 0.12, 1.6, 0.9 * far, 180 + 600 * far);
          tone(a, delay + k * 0.12, 60, 0.9, 0.5 * far, 'sine', 30);
        }
        break;
      case 'musket': burst(a, delay + Math.random() * 0.3, 0.25, 0.25, 2500, 1.2); break;
      case 'grapple': for (let k = 0; k < 3; k++) burst(a, k * 0.09, 0.12, 0.3, 1800, 3); break;
      case 'crash': burst(a, 0, 1.2, 0.8, 700, 0.5); tone(a, 0, 90, 0.8, 0.4, 'triangle', 50); break;
      case 'cheer': for (let k = 0; k < 6; k++) tone(a, k * 0.05 + Math.random() * 0.2, 220 + Math.random() * 160, 0.9, 0.04, 'sawtooth', 260 + Math.random() * 200); break;
      case 'whistle': tone(a, 0, 1800, 0.25, 0.08, 'sine', 2600); tone(a, 0.3, 2600, 0.35, 0.07, 'sine', 1900); break;
      case 'oar': burst(a, 0, 0.35, 0.06 * far, 300, 0.8); break;
      case 'coins': for (let k = 0; k < 4; k++) tone(a, k * 0.06 + Math.random() * 0.03, 2400 + Math.random() * 900, 0.12, 0.05, 'triangle', 2000); break;
      default: break;
    }
  } catch { /* */ }
}
