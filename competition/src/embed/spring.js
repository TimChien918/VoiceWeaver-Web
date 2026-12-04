// Closed-form spring physics — deterministic, so any frame can be rendered in any order.
// Parameters follow Apple's model: `response` (seconds, ≈ perceived speed) and
// `damping` (ratio; 1 = critically damped, < 1 overshoots a little).

export function springStep(tau, { response = 0.6, damping = 1 } = {}) {
  if (tau <= 0) return 0;
  const w = (2 * Math.PI) / response;
  const z = damping;
  if (z >= 1) return 1 - (1 + w * tau) * Math.exp(-w * tau);
  const wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * tau) * (Math.cos(wd * tau) + ((z * w) / wd) * Math.sin(wd * tau));
}

// A value that springs to each new target at its key time, starting from wherever it was.
// keys: [[t, value, opts?], ...] (first key is the resting value)
export function track(keys, defaults = {}) {
  const ks = [...keys].sort((a, b) => a[0] - b[0]);
  const starts = [ks[0][1]];
  const seg = (i, t) => (i === 0 ? ks[0][1] : starts[i] + (ks[i][1] - starts[i]) * springStep(t - ks[i][0], { ...defaults, ...(ks[i][2] || {}) }));
  for (let i = 1; i < ks.length; i++) starts[i] = seg(i - 1, ks[i][0]);
  return (t) => {
    let i = 0;
    while (i + 1 < ks.length && t >= ks[i + 1][0]) i++;
    return seg(i, t);
  };
}

// Last value set at or before t: [[t, value], ...]
export function step(keys) {
  const ks = [...keys].sort((a, b) => a[0] - b[0]);
  return (t) => {
    let v = ks[0][1], at = ks[0][0];
    for (const [kt, kv] of ks) if (t >= kt) { v = kv; at = kt; }
    return { v, at };
  };
}

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const easeInOut = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
// Window weight: springs in at a, springs out at b.
export const win = (t, a, b, o = { response: 0.7 }) => clamp(springStep(t - a, o) - springStep(t - b, o));
// Seeded hash for deterministic "noise"
export const hash = (i, s = 1) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
