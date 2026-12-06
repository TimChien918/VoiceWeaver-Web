// iPad 實拍模式 (default): the same scenes, driven by real fingers instead of the timeline.
// Produces exactly the state shape of stateAt(t), with every spring keyed at the moment of the touch,
// so footage shot on the iPad matches the rendered 4K material frame for frame in look and motion.
import { springStep, clamp, easeInOut } from './spring.js';
import { MODES, FRAG, AAC, WEB_NAV, APP_TABS } from './timeline.js';
import * as bridge from './bridge.js';

const MID = { response: 0.65, damping: 1 };
class Spr {
  constructor(v, o = MID) { this.from = v; this.to = v; this.at = -1e9; this.o = o; }
  v(t) { return this.from + (this.to - this.from) * springStep(t - this.at, this.o); }
  set(to, t, o) { if (to === this.to && !o) return; this.from = this.v(t); this.to = to; this.at = t; if (o) this.o = o; }
  jump(v) { this.from = this.to = v; this.at = -1e9; }
}
const THEME_IDS = ['light', 'dark'];
const TYPE_DT = 0.3, LOAD = 1.25, SPEAK = 2.8, REC = 2.6;

export class LiveController {
  constructor({ sfx }) {
    this.sfx = sfx;            // (kind) => void
    this.taps = [];            // shared with scenes for press / sheen micro-interactions
    const a = bridge.current();
    this.tab = 'home'; this.tabAt = -10;
    this.webNav = new Spr(0); this.appNav = new Spr(0); this.appPillOn = new Spr(1);
    this.chips = []; this.spokenAt = -1;
    this.typeAt = -1; this.composeAt = -1; this.candSel = -1; this.confirm = new Spr(0, { response: 0.7, damping: 0.88 }); this.confirmClose = -1; this.speakAt = -1;
    this.sub = new Spr(0, { response: 0.7, damping: 0.95 });
    this.themePick = a.themeIndex; this.themePos = new Spr(a.themeIndex);
    this.dk = new Spr(a.dark ? 1 : 0, { response: 1.1, damping: 1 });  // soft — no camera exposure jump
    this.mode = a.mode; this.modePill = new Spr(a.mode);
    this.vis = a.vision; this.visPos = new Spr(a.vision);
    this.cb = new Spr(a.vision === 1 ? 1 : 0, { response: 0.9, damping: 1 }); this.lv = new Spr(a.vision === 2 ? 1 : 0, { response: 0.9, damping: 1 });
    this.transp = new Spr(a.transp, { response: 0.9 }); this.blur = new Spr(a.blur, { response: 0.9 });
    this.rehabPick = -1; this.rehabAt = -1; this.recAt = -1;
    this.sheet = new Spr(0, { response: 0.7, damping: 0.9 }); this.sheetRow = 0; this.sheetOpen = false;
    this.muted = bridge.muted.get();
    this.now = 0;
    bridge.subscribe((c) => this.fromSettings(c, this.now));
  }
  fromSettings(c, t) {
    this.dk.set(c.dark ? 1 : 0, t);
    if (c.themeIndex !== this.themePick) { this.themePick = c.themeIndex; this.themePos.set(c.themeIndex, t); }
    if (c.mode !== this.mode) { this.mode = c.mode; this.modePill.set(c.mode, t); }
    this.setVision(c.vision, t);
    if (!this.dragging) { this.transp.set(c.transp, t); this.blur.set(c.blur, t); }
  }
  setVision(i, t) {
    if (i === this.vis) return;
    this.vis = i; this.visPos.set(i, t); this.cb.set(i === 1 ? 1 : 0, t); this.lv.set(i === 2 ? 1 : 0, t);
  }
  go(tab, t) {
    if (tab === this.tab) return;
    this.tab = tab; this.tabAt = t;
    if (WEB_NAV.includes(tab)) this.webNav.set(WEB_NAV.indexOf(tab), t);
    if (APP_TABS.includes(tab)) { this.appNav.set(APP_TABS.indexOf(tab), t); this.appPillOn.set(1, t); } else this.appPillOn.set(0, t);
    if (tab !== 'settings') this.sub.set(0, t);
  }
  // A finger landed on a keyed element.
  tap(key, t) {
    this.taps.push({ t, key });
    if (this.taps.length > 40) this.taps.splice(0, this.taps.length - 40);
    const say = (k) => !this.muted && this.sfx(k);
    say('tap');
    let m;
    if ((m = key.match(/^(nav|tab|home)-(\w+)$/))) {
      const dest = { hero: 'compose', settings: 'settings' }[m[2]] || m[2];
      this.go(dest, t);
    } else if ((m = key.match(/^aac-(\d)$/))) {
      if (this.spokenAt >= 0) { this.chips = []; this.spokenAt = -1; }
      if (this.chips.length < 5) { this.chips.push({ i: +m[1], at: t }); say('tick'); }
    } else if (key === 'aac-clear') { this.chips = []; this.spokenAt = -1; }
    else if (key === 'aac-speak') { if (this.chips.length) { this.spokenAt = t; say('speak'); } }
    else if (key === 'frag') { if (this.typeAt < 0 || this.composeAt >= 0) { this.typeAt = t; this.composeAt = -1; this.candSel = -1; this.confirm.set(0, t); } }
    else if (key === 'compose-btn') {
      if (this.typeAt < 0) this.typeAt = t - FRAG.length * TYPE_DT; // fill instantly when skipped
      this.composeAt = t; this.candSel = -1; this.confirm.set(0, t); say('swoosh');
      setTimeout(() => [0, 1, 2].forEach((i) => setTimeout(() => say('step'), i * 160)), LOAD * 1000);
    } else if ((m = key.match(/^cand-(\d)$/))) { this.candSel = +m[1]; say('tick'); }
    else if (key === 'speak-btn') { if (this.candSel < 0) this.candSel = 0; this.confirm.set(1, t); this.confirmClose = -1; }
    else if (key === 'confirm-yes') { this.speakAt = t; this.confirmClose = t + SPEAK; say('speak'); }
    else if (key === 'confirm-no') { this.confirm.set(0, t); }
    else if (key === 'tab-settings') this.go('settings', t);
    else if (key === 'set-prefs') { this.sub.set(1, t); say('swoosh'); }
    else if (key === 'set-back') { this.sub.set(0, t); say('swoosh'); }
    else if ((m = key.match(/^theme-(\d)$/))) { const i = +m[1]; this.themePick = i; this.themePos.set(i, t); bridge.write({ theme: THEME_IDS[i] }); say('tick'); }
    else if ((m = key.match(/^vision-(\d)$/))) { const i = +m[1]; this.setVision(i, t); bridge.write({ vision: bridge.VIS[i] }); say('tick'); }
    else if ((m = key.match(/^mode-(\d)$/))) {
      if (this.vis === 2) return; // 低視力 keeps 不用毛玻璃
      const i = +m[1]; this.mode = i; this.modePill.set(i, t);
      if (i === 1) { this.keepA = this.transp.to; this.keepB = this.blur.to; this.transp.set(0, t); this.blur.set(0, t); }
      else { this.transp.set(this.keepA ?? MODES[0].a, t); this.blur.set(this.keepB ?? MODES[0].b, t); }
      bridge.write({ material: MODES[i].id }); say('tick');
    } else if (key === 'set-mute') { this.muted = !this.muted; bridge.muted.set(this.muted); if (!this.muted) this.sfx('tick'); }
    else if ((m = key.match(/^rehab-(\d)$/))) { this.rehabPick = +m[1]; this.rehabAt = t; this.recAt = -1; say('tick'); }
    else if (key === 'rehab-mic') {
      if (this.rehabPick < 0) { this.rehabPick = 0; this.rehabAt = t; }
      this.recAt = t; say('step');
      setTimeout(() => say('success'), (REC + 0.2 + 1.6) * 1000);
    } else if ((m = key.match(/^row-(\d)$/))) { this.sheetRow = +m[1]; this.sheet.set(1, t); this.sheetOpen = true; say('swoosh'); }
    else if (key === 'sheet-close' || key === 'scrim') { this.sheet.set(0, t); this.sheetOpen = false; say('swoosh'); }
  }
  // Slider drag: knob follows the finger 1:1 (no spring) — zero-latency at 60/120 Hz.
  drag(key, v, t, phase) {
    v = clamp(v);
    this.dragging = phase !== 'end';
    if (this.mode === 1) return; // sliders are folded away in 不用毛玻璃
    const spr = key === 'slider-a' ? this.transp : this.blur;
    spr.jump(v);
    if (!this.muted && Math.abs(v - (this._lastDetent ?? -1)) > 0.05) { this._lastDetent = v; this.sfx('detent'); }
    bridge.write(key === 'slider-a' ? { material: MODES[this.mode].id, glassTransp: Math.round(v * 100) } : { material: MODES[this.mode].id, glassBlur: Math.round(v * 100) });
  }

  state(t) {
    this.now = t;
    if (this.confirmClose > 0 && t >= this.confirmClose) { this.confirm.set(0, t); this.confirmClose = -1; }
    const typed = this.typeAt >= 0 ? FRAG.slice(0, clamp(Math.floor((t - this.typeAt) / TYPE_DT) + 1, 0, FRAG.length)) : '';
    const typingDone = this.typeAt >= 0 ? this.typeAt + FRAG.length * TYPE_DT : -1;
    const ready = this.composeAt >= 0 ? this.composeAt + LOAD : -1;
    const sw = (at, len) => (at < 0 ? 0 : clamp(springStep(t - at, { response: 0.5 }) - springStep(t - at - len, { response: 0.7 })));
    const recEnd = this.recAt >= 0 ? this.recAt + REC : -1;
    const scoreAt = this.recAt >= 0 ? recEnd + 0.2 : -1;
    return {
      t, live: true,
      dk: this.dk.v(t), transp: clamp(this.transp.v(t)) * (1 - clamp(this.lv.v(t))), blur: clamp(this.blur.v(t)) * (1 - clamp(this.lv.v(t))),
      mode: this.vis === 2 ? 1 : this.mode, modePill: Math.max(this.modePill.v(t), clamp(this.lv.v(t))),
      vision: this.vis, visPick: this.vis, visPos: this.visPos.v(t), cb: clamp(this.cb.v(t)), lv: clamp(this.lv.v(t)), themePick: this.themePick, themePos: this.themePos.v(t),
      tab: this.tab, tabSince: t - this.tabAt,
      webNav: this.webNav.v(t), appNav: this.appNav.v(t), appPillOn: this.appPillOn.v(t),
      aacChips: this.chips.map((c) => ({ i: c.i, since: t - c.at })),
      aacSpeak: sw(this.spokenAt, SPEAK), aacSpoken: this.spokenAt >= 0 ? t - this.spokenAt : -1,
      frag: typed, fragFocus: this.typeAt >= 0 && t < typingDone + 0.6 && this.composeAt < 0,
      composeLoading: this.composeAt >= 0 && t < ready ? (t - this.composeAt) / LOAD : -1,
      candSince: ready >= 0 && t >= ready ? t - ready : -1,
      candPill: Math.max(0, this.candSel), candSel: this.candSel,
      confirm: this.confirm.v(t), composeSpeak: sw(this.speakAt, SPEAK - 0.4), composeDone: this.speakAt >= 0 ? t - this.speakAt : -1,
      sub: this.sub.v(t),
      rehabPick: this.rehabPick, rehabSince: this.rehabAt >= 0 ? t - this.rehabAt : -1,
      rec: this.recAt >= 0 && t < recEnd ? t - this.recAt : -1, recLevel: sw(this.recAt, REC),
      score: scoreAt >= 0 && t >= scoreAt ? 92 * easeInOut((t - scoreAt) / 1.6) : 0, scoreSince: scoreAt >= 0 && t >= scoreAt ? t - scoreAt : -1,
      chart: this.tab === 'report' ? easeInOut((t - this.tabAt - 0.3) / 2.0) : 0,
      sheet: this.sheet.v(t), sheetOpen: this.sheetOpen, sheetRow: this.sheetRow,
      muted: this.muted, chapter: -1,
    };
  }
}

// Wire real pointers to a scene's keyed elements.
export function bindTouch(scene, ctrl, clock) {
  scene.taps = ctrl.taps;               // press / sheen now follow real touches
  const byEl = new Map(Object.entries(scene.k).map(([k, el]) => [el, k]));
  const sliders = new Set(['slider-a', 'slider-b']);
  scene.el.addEventListener('pointerdown', (e) => {
    let el = e.target;
    // slider: the whole row (≥48px) is the hit area
    const row = el.closest?.('.vw-slider');
    if (row) {
      const knob = row.querySelector('.knob'), key = byEl.get(knob), track = row.querySelector('.track');
      if (sliders.has(key)) {
        e.preventDefault();
        row.setPointerCapture?.(e.pointerId);
        const val = (ev) => { const r = track.getBoundingClientRect(); return (ev.clientX - r.left) / r.width; };
        ctrl.drag(key, val(e), clock(), 'start');
        const move = (ev) => ctrl.drag(key, val(ev), clock(), 'move');
        const up = (ev) => { ctrl.drag(key, val(ev), clock(), 'end'); row.removeEventListener('pointermove', move); row.removeEventListener('pointerup', up); row.removeEventListener('pointercancel', up); };
        row.addEventListener('pointermove', move); row.addEventListener('pointerup', up); row.addEventListener('pointercancel', up);
        return;
      }
    }
    while (el && el !== scene.el && !byEl.has(el)) el = el.parentElement;
    if (el && byEl.has(el)) ctrl.tap(byEl.get(el), clock());
    else if (e.target.classList?.contains('scrim') || e.target.classList?.contains('a-scrim')) ctrl.tap('scrim', clock());
  });
}
