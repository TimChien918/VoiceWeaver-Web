// VoiceWeaver 比賽演示與無障礙教學系統 — one page, three modes.
//
//   (default)        iPad 實拍模式: the real product UI, full-bleed, driven by your fingers.
//                    No toolbar, no silhouettes, no ambient sound. Landscape → 網頁版 B, portrait → App 版 A.
//   ?mode=tutorial   In-app tutorial: the scripted render(t) timeline plays live (auto-loop; tap for play/pause + scrubber).
//                    Theme and glass come from VoiceWeaver's own Settings. Raster capped at 1080p / DPR 1.5.
//   ?mode=render     Frame-by-frame renderer contract (motion-showreel): window.DUR / render(t) / READY / renderAudio().
//                    &view=mix|stage|closeup|phone|web  &cast=auto|on|off  &frame=1 (transparent, for ProRes 4444)  &layer=figures|device (分層素材)
import './styles.css';
import './ui.css';
import './web.css';
import './app.css';
import './stage.css';
import { DUR, stateAt, configure } from './timeline.js';
import { makeView, applyRoot, opts as stageOpts } from './stage.js';
import { renderWav, LiveAudio } from './audio.js';
import { Player } from './player.js';
import { LiveController, bindTouch } from './live.js';
import * as bridge from './bridge.js';
import { FilmView } from './filmview.js';
import { FILM_DUR, filmSounds } from './film.js';

const q = new URLSearchParams(location.search);
const MODE = q.get('render') === '1' ? 'render' : q.get('mode') || 'live';
const framed = q.get('frame') === '1';
if (q.get('transparent') === '1' || framed) document.body.classList.add('transparent');
if (['figures', 'device'].includes(q.get('layer'))) document.body.classList.add(`layer-${q.get('layer')}`);
document.body.dataset.mode = MODE;
stageOpts.cast = ['on', 'off'].includes(q.get('cast')) ? q.get('cast') : 'auto';

const root = document.getElementById('root');
const outer = document.createElement('div');
outer.className = 'outer';
root.append(outer);
const portrait = () => innerHeight > innerWidth * 1.05;

let view;
function mount(name, opts) {
  view = makeView(name, opts);
  outer.replaceChildren(view.el);
  return view;
}

// Fit a design box to the window. capped: raster ≤ 1080p and DPR ≤ 1.5 (tutorial player only).
function fitBox(capped) {
  const W = innerWidth, H = innerHeight;
  const fit = Math.min(W / view.W, H / view.H);
  let a = fit, b = 1;
  if (capped) {
    const dpr = window.devicePixelRatio || 1;
    const cap = view.W >= view.H ? 1920 / view.W : 1080 / view.W;
    const r = Math.min(fit * Math.min(dpr, 1.5), cap);
    a = Math.min(fit, r / dpr); b = fit / a;
  }
  view.el.style.transform = `scale(${a})`;
  outer.style.width = `${view.W * a}px`;
  outer.style.height = `${view.H * a}px`;
  outer.style.transform = `translate(${(W - view.W * fit) / 2}px, ${(H - view.H * fit) / 2}px) scale(${b})`;
}
// Fluid design height: keep the design width, let the height follow the real screen (20.4:9, iPad 4:3, …).
function fluid() {
  const W = innerWidth, H = innerHeight;
  if (view.W === 412 || view.W === 600) view.setHeight(Math.round((view.W * H) / W));
  else view.setHeight(Math.max(720, Math.round((1280 * H) / W)));
}

// ───────── render mode ─────────
if (MODE === 'render') {
  const name = q.get('view') || 'mix';
  const FILM = q.get('film') === '1'; // the 297 s competition film (film.js); otherwise the 79 s demo plates
  mount(name, { framed, touch: q.get('touch') !== '0' });
  if (name === 'web' && !framed) view.setHeight(720);
  if (FILM) {
    const film = new FilmView(view, { portrait: view.W < view.H, b3d: q.get('b3d') || '', fps: Number(q.get('fps')) || 60, only: q.get('only') || '' });
    outer.replaceChildren(film.el);
    window.__demoView = view;
    view = film;
    window.DUR = FILM_DUR;
    window.render = (t) => film.render(t);
    window.__settle = () => film.settle();
    window.renderAudio = () => renderWav(48000, FILM_DUR, filmSounds((id) => film.scenes[id].sounds()));
  } else {
    window.DUR = DUR;
    window.render = (t) => { t = ((t % DUR) + DUR) % DUR; const s = stateAt(t); applyRoot(s, 1); view.render(t, s); };
    window.renderAudio = () => renderWav(48000, DUR);
  }
  window.__view = view; // read-only handle for scripts/check-frames.mjs
  // Segment fingerprint for the renderer's cache: everything that can reach the pixels (visible elements'
  // inline style, classes, text, image sources, plus the root's tokens). Deterministic, unlike GPU raster.
  window.frameState = () => {
    const out = [document.documentElement.getAttribute('style') || '', JSON.stringify(document.documentElement.dataset), document.body.className];
    const walk = (el) => {
      if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return;
      out.push(`${el.tagName}.${[...el.classList].sort().join('.')}[${el.getAttribute('style') || ''}]${el.getAttribute('src') || ''}${el.getAttribute('d') || ''}${el.childElementCount ? '' : el.textContent}`);
      for (const c of el.children) walk(c);
    };
    walk(document.body);
    return out.join('\n');
  };
  window.READY = false;
  (async () => {
    window.render(Number(q.get('t')) || 0);
    try { await document.fonts.ready; } catch {}
    await Promise.all([...document.images].map((im) => (im.decode ? im.decode().catch(() => {}) : null)));
    window.render(Number(q.get('t')) || 0);
    window.READY = true;
  })();
}

// ───────── tutorial (in-app, auto-loop) ─────────
else if (MODE === 'tutorial') {
  const sync = () => { const c = bridge.current(); configure({ dark: c.dark, mode: c.mode, transp: c.transp, blur: c.blur, vision: c.vision }); };
  sync(); bridge.subscribe(sync);
  const pick = () => q.get('view') || (portrait() ? 'phone' : 'mix');
  const layout = () => { if (view.setHeight && view.W === 412) fluid(); fitBox(true); };
  mount(pick(), { touch: true });
  layout();
  addEventListener('resize', () => { const n = pick(); if ((n === 'phone') !== (view.W === 412)) mount(n, { touch: true }); layout(); });
  const render = (t) => { t = ((t % DUR) + DUR) % DUR; const s = stateAt(t); applyRoot(s, 1); view.render(t, s); };
  new Player({ render, dur: DUR, start: Number(q.get('t')) || 0, audio: new LiveAudio(), cast: stageOpts, surface: root });
}

// ───────── iPad 實拍模式 (default) ─────────
else {
  const audio = new LiveAudio();
  const ctrl = new LiveController({ sfx: (k) => audio.fire(k) });
  const t0 = performance.now();
  const clock = () => (performance.now() - t0) / 1000;
  const want = () => (portrait() ? 'app' : 'web');
  let cur = '';
  const build = () => {
    cur = want();
    mount(cur, { touch: false });
    if (cur === 'app') { view.W = innerWidth <= 520 ? 412 : 600; view.el.style.width = `${view.W}px`; view.app.el.classList.add('live'); }
    bindTouch(view.scene, ctrl, clock);
  };
  const layout = () => { if (want() !== cur) build(); fluid(); fitBox(false); };
  build(); layout();
  addEventListener('resize', layout);
  addEventListener('orientationchange', () => setTimeout(layout, 120));
  // Sound starts on the first touch (iOS needs a gesture); off entirely when 操作音效 is switched off.
  addEventListener('pointerdown', () => { if (!ctrl.muted && !audio.on) audio.enable(); }, { passive: true });
  const loop = () => {
    const t = clock();
    const s = ctrl.state(t);
    applyRoot(s, 1);
    view.render(t, s);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  // Keep the screen awake while filming (where supported).
  try { navigator.wakeLock?.request('screen').catch(() => {}); } catch {}
  document.addEventListener('visibilitychange', () => { if (!document.hidden) try { navigator.wakeLock?.request('screen').catch(() => {}); } catch {} });
  window.__vw = { ctrl };
}

// PWA: installable full-screen (加入主畫面). Offline cache is a nicety, never a blocker.
if (MODE !== 'render' && 'serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
