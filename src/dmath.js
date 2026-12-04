// Deterministic arithmetic for the rules. JavaScript's Math.sin, cos, atan2, exp and pow may give
// different last bits on different engines (the standard lets them approximate), and a battle or
// a campaign must replay identically everywhere from its seed and its orders. So the rules use only
// + - * /, Math.sqrt (correctly rounded by IEEE 754), floor, min and max, and these functions,
// built from them. They are accurate to about 1e-7, plenty for ships.

export const PI = 3.141592653589793;
export const TAU = 6.283185307179586;
const HALF_PI = 1.5707963267948966;

/** An angle in (-PI, PI]. */
export function wrap(a) {
  let x = a - TAU * Math.floor((a + PI) / TAU);
  if (x <= -PI) x += TAU;
  return x;
}

// sin on [-PI/2, PI/2] by a Taylor series to x^15 (error below 1e-9 there).
function sinCore(x) {
  const x2 = x * x;
  let t = x;
  let s = x;
  for (let k = 1; k <= 7; k++) {
    t = (-t * x2) / ((2 * k) * (2 * k + 1));
    s += t;
  }
  return s;
}

export function sin(a) {
  let x = wrap(a);
  if (x > HALF_PI) x = PI - x;
  else if (x < -HALF_PI) x = -PI - x;
  return sinCore(x);
}

export function cos(a) { return sin(a + HALF_PI); }

// atan on [0, 1] by argument halving and a series.
function atanCore(x) {
  // atan(x) = 2 atan(x / (1 + sqrt(1 + x^2)))
  const y = x / (1 + Math.sqrt(1 + x * x));
  const z = y / (1 + Math.sqrt(1 + y * y)); // |z| <= 0.2
  const z2 = z * z;
  let t = z;
  let s = z;
  for (let k = 1; k <= 10; k++) {
    t *= -z2;
    s += t / (2 * k + 1);
  }
  return 4 * s;
}

export function atan2(y, x) {
  if (x === 0 && y === 0) return 0;
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  let a = ax >= ay ? atanCore(ay / ax) : HALF_PI - atanCore(ax / ay);
  if (x < 0) a = PI - a;
  return y < 0 ? -a : a;
}

export const hypot = (x, y) => Math.sqrt(x * x + y * y);
export const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const deg = (r) => (r * 180) / PI;
export const rad = (d) => (d * PI) / 180;

/** Rounds to 1e-6, so that states saved as JSON stay small and identical. */
export const r6 = (x) => Math.round(x * 1e6) / 1e6;
