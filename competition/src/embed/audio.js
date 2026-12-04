// Web Audio only — no voice. Ambient pad + soft UI sounds, all forced through a 400–2000 Hz band,
// then a DynamicsCompressor and a fixed master gain so loudness is identical on every device.
// The same graph renders live (AudioContext) and offline (OfflineAudioContext → WAV for the master).
import { soundEvents, DUR } from './timeline.js';

const MASTER = 0.72;

function chain(ctx) {
  const mk = (type, freq, Q = 0.707) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.Q.value = Q; return b; };
  // Two cascaded 12 dB/oct sections each side → 24 dB/oct walls at 400 Hz and 2 kHz.
  const hp1 = mk('highpass', 400), hp2 = mk('highpass', 400), lp1 = mk('lowpass', 2000), lp2 = mk('lowpass', 2000);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -26; comp.knee.value = 10; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.22;
  const master = ctx.createGain(); master.gain.value = MASTER;
  hp1.connect(hp2).connect(lp1).connect(lp2).connect(comp).connect(master).connect(ctx.destination);
  return { input: hp1, master };
}

let noiseCache = new WeakMap();
function noise(ctx) {
  let b = noiseCache.get(ctx);
  if (b) return b;
  const n = Math.floor(ctx.sampleRate * 0.6);
  b = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = b.getChannelData(0);
  let s = 1234567; // seeded LCG → identical noise in every render
  for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) >>> 0; d[i] = (s / 4294967296) * 2 - 1; }
  noiseCache.set(ctx, b);
  return b;
}

function env(ctx, out, at, peak, attack, decay) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  g.gain.setTargetAtTime(0, at + attack, decay / 4);
  g.connect(out);
  return g;
}
function tone(ctx, out, at, freq, peak, attack, decay, type = 'sine', glide) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, at);
  if (glide) o.frequency.exponentialRampToValueAtTime(glide, at + attack + decay * 0.5);
  o.connect(env(ctx, out, at, peak, attack, decay));
  o.start(at); o.stop(at + attack + decay + 0.05);
}
function hiss(ctx, out, at, dur, peak, f0, f1, Q = 1.2) {
  const src = ctx.createBufferSource(); src.buffer = noise(ctx);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = Q;
  bp.frequency.setValueAtTime(f0, at); bp.frequency.exponentialRampToValueAtTime(f1, at + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + dur * 0.4); g.gain.linearRampToValueAtTime(0, at + dur);
  src.connect(bp).connect(g).connect(out);
  src.start(at, 0, dur + 0.02);
}

const SFX = {
  tap: (c, o, at) => { tone(c, o, at, 1180, 0.32, 0.003, 0.05); tone(c, o, at, 740, 0.18, 0.003, 0.07, 'triangle'); },
  tick: (c, o, at) => tone(c, o, at, 1650, 0.2, 0.002, 0.035, 'sine', 1350),
  swoosh: (c, o, at) => hiss(c, o, at, 0.42, 0.55, 620, 1700, 1.4),
  detent: (c, o, at) => tone(c, o, at, 1850, 0.07, 0.001, 0.014),
  key: (c, o, at) => { hiss(c, o, at, 0.03, 0.22, 1400, 1300, 3); tone(c, o, at, 1020, 0.08, 0.001, 0.02); },
  step: (c, o, at) => { tone(c, o, at, 880, 0.12, 0.004, 0.14); tone(c, o, at, 1320, 0.06, 0.004, 0.1); },
  success: (c, o, at) => [659.3, 880, 1046.5].forEach((fq, i) => tone(c, o, at + i * 0.09, fq, 0.2, 0.006, 0.55)),
  // "speaking" cue — a soft, syllable-like murmur (not a voice): five gentle tones in the 520–880 Hz band
  speak: (c, o, at) => [587, 659, 523, 698, 587].forEach((fq, i) => tone(c, o, at + i * 0.32, fq, 0.09, 0.03, 0.26, 'triangle')),
  chime: (c, o, at) => [523.3, 784, 1046.5].forEach((fq, i) => tone(c, o, at + i * 0.12, fq, 0.16, 0.01, 1.6)),
};

// Ambient pad: C major triad (all inside the band), slow breathing, fades so the loop seams.
const PAD = [523.25, 659.25, 783.99];
const padLevel = (t) => 0.028 * Math.min(1, t / 2.2) * Math.min(1, Math.max(0, (DUR - t) / 1.6));
function padVoices(ctx, out) {
  const g = ctx.createGain(); g.gain.value = 0; g.connect(out);
  const oscs = [];
  PAD.forEach((fq, i) => {
    for (const det of [-3, 3]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = fq; o.detune.value = det + i;
      const v = ctx.createGain(); v.gain.value = 0.55;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07 + i * 0.023;
      const lg = ctx.createGain(); lg.gain.value = 0.35;
      lfo.connect(lg).connect(v.gain);
      o.connect(v).connect(g); oscs.push(o, lfo);
    }
  });
  return { g, oscs };
}

// ───────── Offline render → 16-bit PCM WAV (base64) for the master mux ─────────
export async function renderWav(sampleRate = 48000, dur = DUR) {
  const ctx = new OfflineAudioContext(2, Math.ceil(dur * sampleRate), sampleRate);
  const { input } = chain(ctx);
  const pad = padVoices(ctx, input);
  for (let t = 0; t <= dur; t += 0.05) pad.g.gain.linearRampToValueAtTime(padLevel(t), t);
  pad.oscs.forEach((o) => { o.start(0); o.stop(dur); });
  for (const e of soundEvents()) SFX[e.kind]?.(ctx, input, Math.max(0, e.t));
  const buf = await ctx.startRendering();
  return toWavBase64(buf);
}
function toWavBase64(buf) {
  const ch = buf.numberOfChannels, n = buf.length, sr = buf.sampleRate;
  const bytes = new Uint8Array(44 + n * ch * 2), v = new DataView(bytes.buffer);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, sr, true);
  v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch)].map((_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const s = Math.max(-1, Math.min(1, data[c][i])); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

// ───────── Live engine: schedules timeline sounds a little ahead of the playhead ─────────
export class LiveAudio {
  // pad: ambient bed (tutorial playback only — never in iPad live-shooting mode, so it can't pollute the room mic)
  constructor({ pad = true } = {}) { this.ctx = null; this.on = false; this.events = soundEvents(); this.last = null; this.usePad = pad; }
  async enable() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      const { input, master } = chain(this.ctx);
      this.input = input; this.master = master;
      this.pad = padVoices(this.ctx, input);
      if (this.usePad) this.pad.oscs.forEach((o) => o.start());
    }
    await this.ctx.resume();
    this.on = true;
  }
  // One-shot UI sound for real touches.
  fire(kind) { if (this.on && this.ctx && this.ctx.state === 'running') SFX[kind]?.(this.ctx, this.input, this.ctx.currentTime + 0.005); }
  disable() { this.on = false; if (this.ctx) { this.pad.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); this.ctx.suspend(); } this.last = null; }
  // Called every frame with the playhead. Fires events in (last, t]; a seek or loop just resets the cursor.
  tick(t, playing) {
    if (!this.on || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.usePad) this.pad.g.gain.setTargetAtTime(playing ? padLevel(t) : 0, now, 0.08);
    if (!playing) { this.last = null; return; }
    if (this.last == null || t < this.last || t - this.last > 0.5) { this.last = t; return; }
    for (const e of this.events) if (e.t > this.last && e.t <= t) SFX[e.kind]?.(this.ctx, this.input, now + 0.01);
    this.last = t;
  }
}
