// The 297 s competition film (DIRECTOR.md): opening → demo pieces interleaved with full-bleed scenes → closing.
// `demo(a,b)` plays the 79 s operation demo (timeline.js) at 1×; while a scene plays, the demo clock holds at its
// last value, so returning to the demo resumes on the exact frame it left. Everything is a pure function of T.
import { DUR as DEMO_DUR, soundEvents as demoSounds } from './timeline.js';

export const FPS = 60;
// [kind, id | demo range, seconds]. Durations of scenes must match each scene's static dur.
export const SHOTS = [
  { scene: 'opening', dur: 21.2 }, // 12–20 Blender flight, 20–21.2 landed hold
  { demo: [1.2, 19] },        // enter after the stage's own fade-in, so the landed 3D display matches 1:1
  { scene: 'context', dur: 28 },
  { scene: 'gaze', dur: 26 },
  { demo: [19, 33] },
  { scene: 'how', dur: 28 },
  { demo: [33, 54.2] },
  { scene: 'a11y', dur: 26 },
  { demo: [54.2, 64] },
  { scene: 'analysis', dur: 44 },
  { demo: [64, 73] },
  { scene: 'crisis', dur: 20 },
  { demo: [73, 77.8] },       // stop before the demo's own loop fade
  { scene: 'closing', dur: 27.2 },
];
let acc = 0;
for (const s of SHOTS) {
  s.dur = s.demo ? s.demo[1] - s.demo[0] : s.dur;
  s.t0 = acc; acc += s.dur; s.t1 = acc;
}
export const FILM_DUR = Math.round(acc * 1000) / 1000;
export const FILM_FRAMES = Math.round(FILM_DUR * FPS);
if (FILM_DUR < 295 || FILM_DUR > 300) throw new Error(`film length ${FILM_DUR}s is outside 295–300 s`);

// Transition at the start of each shot (except the first): 'weave' = the teal/amber thread wipe (0.9 s),
// 'land' = 3D device lands flat → crossfade into the 2D stage (opening → demo, demo → closing).
export const XF = 0.9;
export function transitionOf(i) {
  if (i === 0) return null;
  const a = SHOTS[i - 1], b = SHOTS[i];
  if (a.scene === 'opening' || b.scene === 'closing') return 'land';
  return 'weave';
}

export function shotAt(T) {
  T = Math.min(Math.max(T, 0), FILM_DUR - 1e-6);
  let i = SHOTS.findIndex((s) => T >= s.t0 && T < s.t1);
  if (i < 0) i = SHOTS.length - 1;
  return { i, shot: SHOTS[i], lt: T - SHOTS[i].t0 };
}
// Demo clock at film time T (holds during scenes)
export function demoTime(T) {
  let d = SHOTS.find((s) => s.demo).demo[0]; // before the first demo shot: its first frame
  for (const s of SHOTS) {
    if (T < s.t0) break;
    if (s.demo) d = Math.min(s.demo[1], s.demo[0] + (T - s.t0));
  }
  return d;
}
// Film time of a demo time (for mapping the demo's sound events)
export function filmTimeOfDemo(d) {
  for (const s of SHOTS) if (s.demo && d >= s.demo[0] && d < s.demo[1]) return s.t0 + (d - s.demo[0]);
  return null;
}

// Keyframes for segmented rendering: every shot boundary, plus the demo's own keys mapped into film time.
export function filmKeys(demoKeys = []) {
  const k = new Set([0, FILM_DUR]);
  for (const s of SHOTS) { k.add(s.t0); k.add(s.t1); }
  for (const d of demoKeys) { const T = filmTimeOfDemo(d); if (T != null) k.add(T); }
  return [...k].map((x) => Math.round(x * 100) / 100).sort((a, b) => a - b);
}

export function filmSounds(sceneSounds) {
  const ev = [];
  for (const e of demoSounds()) { const T = filmTimeOfDemo(e.t); if (T != null) ev.push({ ...e, t: T }); }
  SHOTS.forEach((s, i) => {
    if (s.scene) for (const e of sceneSounds(s.scene)) if (e.t >= 0 && e.t < s.dur) ev.push({ ...e, t: s.t0 + e.t });
    if (transitionOf(i) === 'weave') ev.push({ t: s.t0 - XF * 0.45, kind: 'swoosh' });
  });
  return ev.sort((a, b) => a.t - b.t);
}
