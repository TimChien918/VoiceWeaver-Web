// Deterministic speech-analysis pipeline for the 復健分析 scene: a synthetic 「我想喝水」 (harmonic vowels with
// formants + band-limited fricatives), then real FFT → mel filterbank → log → DCT (MFCC) → DTW against a template.
export const SR = 8000, N = 256, HOP = 80, NMEL = 20, NCEP = 13;

// Syllables: time (s), f0 glide (Hz), formants (Hz), optional fricative onset [dur, lo, hi]
const SYL = [
  { t0: 0.10, t1: 0.42, f0: [190, 170], F: [450, 880, 2500] },                       // 我 (uo)
  { t0: 0.50, t1: 0.82, f0: [175, 205], F: [620, 1800, 2600], fr: [0.07, 2400, 3600] }, // 想 (x-iang)
  { t0: 0.90, t1: 1.16, f0: [215, 200], F: [560, 1150, 2450], fr: [0.06, 900, 2200] },  // 喝 (h-e)
  { t0: 1.24, t1: 1.56, f0: [205, 150], F: [340, 2050, 2800], fr: [0.08, 2000, 3600] }, // 水 (sh-ui)
];
const DUR = 1.68;

function lcg(seed) { let s = seed >>> 0; return () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296); }

export function synth({ warp = (t) => t, f0k = 1, seed = 11 } = {}) {
  const n = Math.round(DUR * SR), x = new Float32Array(n);
  const rnd = lcg(seed);
  for (const sy of SYL) {
    const t0 = warp(sy.t0), t1 = warp(sy.t1);
    let ph = 0;
    const i0 = Math.floor(t0 * SR), i1 = Math.ceil(t1 * SR);
    const fric = sy.fr ? [...Array(36)].map(() => ({ f: sy.fr[1] + rnd() * (sy.fr[2] - sy.fr[1]), p: rnd() * 6.283 })) : null;
    for (let i = i0; i < i1 && i < n; i++) {
      const t = i / SR, u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
      const f0 = (sy.f0[0] + (sy.f0[1] - sy.f0[0]) * u) * f0k;
      ph += (2 * Math.PI * f0) / SR;
      const env = Math.sin((Math.PI / 2) * Math.min(1, u / 0.18)) * (u > 0.72 ? Math.cos(((u - 0.72) / 0.28) * Math.PI / 2) : 1) * (1 - 0.25 * Math.sin(Math.PI * u) * Math.sin(u * 9));
      let v = 0;
      for (let k = 1; k * f0 < 3800; k++) {
        const fk = k * f0;
        let g = 0.03 / k;
        sy.F.forEach((F, j) => { const bw = 90 + j * 60; g += [1, 0.6, 0.25][j] * Math.exp(-(((fk - F) / bw) ** 2)); });
        v += g * Math.sin(k * ph);
      }
      x[i] += 0.55 * env * v;
    }
    if (fric) {
      const fd = sy.fr[0];
      const j0 = Math.floor((t0 - fd * 0.6) * SR), j1 = Math.floor((t0 + fd * 0.4) * SR);
      for (let i = Math.max(0, j0); i < j1 && i < n; i++) {
        const t = i / SR, u = (i - j0) / (j1 - j0), env = Math.sin(Math.PI * u) * 0.22;
        let v = 0; for (const c of fric) v += Math.sin(2 * Math.PI * c.f * t + c.p);
        x[i] += (env * v) / 6;
      }
    }
  }
  let m = 0; for (const v of x) m = Math.max(m, Math.abs(v));
  for (let i = 0; i < n; i++) x[i] /= m || 1;
  return x;
}
export const SYLLABLES = SYL.map((s, i) => ({ ch: '我想喝水'[i], t0: s.t0, t1: s.t1 }));
export const DURATION = DUR;

// Radix-2 FFT magnitude of one real frame (length N)
export function fftMag(frame) {
  const re = Float64Array.from(frame), im = new Float64Array(N);
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } }
  for (let len = 2; len <= N; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < N; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
      }
    }
  }
  const out = new Float64Array(N / 2 + 1);
  for (let k = 0; k <= N / 2; k++) out[k] = Math.hypot(re[k], im[k]);
  return out;
}

export const hann = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
const mel = (f) => 2595 * Math.log10(1 + f / 700), imel = (m) => 700 * (10 ** (m / 2595) - 1);
// Triangular mel filters over the N/2+1 bins: [{ lo, mid, hi } in Hz, weights]
export const MEL = (() => {
  const m0 = mel(100), m1 = mel(3800);
  const pts = [...Array(NMEL + 2)].map((_, i) => imel(m0 + ((m1 - m0) * i) / (NMEL + 1)));
  return [...Array(NMEL)].map((_, j) => {
    const [lo, mid, hi] = [pts[j], pts[j + 1], pts[j + 2]];
    const w = new Float64Array(N / 2 + 1);
    for (let k = 0; k <= N / 2; k++) { const fk = (k * SR) / N; w[k] = fk <= lo || fk >= hi ? 0 : fk <= mid ? (fk - lo) / (mid - lo) : (hi - fk) / (hi - mid); }
    return { lo, mid, hi, w };
  });
})();

export function analyse(x) {
  const F = Math.floor((x.length - N) / HOP) + 1;
  const frames = [], spec = [], melE = [], mfcc = [];
  for (let f = 0; f < F; f++) {
    const fr = new Float64Array(N);
    for (let i = 0; i < N; i++) fr[i] = x[f * HOP + i] * hann[i];
    const mag = fftMag(fr);
    const pw = Array.from(mag, (m) => m * m);
    const me = MEL.map((m) => Math.log(1e-4 + m.w.reduce((s, w, k) => s + w * pw[k], 0)));
    const c = [...Array(NCEP)].map((_, q) => me.reduce((s, v, j) => s + v * Math.cos((Math.PI * q * (j + 0.5)) / NMEL), 0) * (q ? Math.SQRT2 : 1) / Math.sqrt(NMEL));
    frames.push(f); spec.push(mag); melE.push(me); mfcc.push(c);
  }
  // cepstral mean & variance normalisation per coefficient
  const mu = [...Array(NCEP)].map((_, q) => mfcc.reduce((s, c) => s + c[q], 0) / F);
  const sd = [...Array(NCEP)].map((_, q) => Math.sqrt(mfcc.reduce((s, c) => s + (c[q] - mu[q]) ** 2, 0) / F) || 1);
  const norm = mfcc.map((c) => c.map((v, q) => (v - mu[q]) / sd[q]));
  return { F, spec, melE, mfcc: norm };
}

export function dtw(a, b) {
  const n = a.length, m = b.length;
  const cost = [...Array(n)].map((_, i) => Float64Array.from({ length: m }, (_, j) => Math.sqrt(a[i].reduce((s, v, q) => s + (v - b[j][q]) ** 2, 0) / a[i].length)));
  const D = [...Array(n)].map(() => new Float64Array(m).fill(Infinity));
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const best = i === 0 && j === 0 ? 0 : Math.min(i ? D[i - 1][j] : Infinity, j ? D[i][j - 1] : Infinity, i && j ? D[i - 1][j - 1] : Infinity);
    D[i][j] = cost[i][j] + best;
  }
  const path = [[n - 1, m - 1]];
  let i = n - 1, j = m - 1;
  while (i > 0 || j > 0) {
    const c = [i && j ? [D[i - 1][j - 1], i - 1, j - 1] : null, i ? [D[i - 1][j], i - 1, j] : null, j ? [D[i][j - 1], i, j - 1] : null].filter(Boolean).sort((p, q) => p[0] - q[0])[0];
    i = c[1]; j = c[2]; path.push([i, j]);
  }
  path.reverse();
  return { cost, path, d: D[n - 1][m - 1] / path.length };
}
