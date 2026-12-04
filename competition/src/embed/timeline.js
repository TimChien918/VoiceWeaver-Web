// One timeline drives every view (16:9 stage, ROG Phone app, close-up, mix) and the audio.
// Storyboard = VoiceWeaver's real flows: 圖卡 → 重組 → 設定(外觀) → 復健 → 報表.
// Theme and glass start from the viewer's own Settings (configure(base)) and always return to them.
import { track, step, clamp, easeInOut, springStep } from './spring.js';

export const DUR = 79;

// Gentle pacing for older viewers: slower springs, no bounce on anything that isn't a press.
const SLOW = { response: 0.9, damping: 1 };
const MID = { response: 0.65, damping: 1 };

export const CHAPTERS = [
  { id: 'intro', t0: 0, t1: 5, icon: 'appicon', label: 'VoiceWeaver' },
  { id: 'aac', t0: 5, t1: 19, icon: 'grid', label: '圖卡' },
  { id: 'compose', t0: 19, t1: 33, icon: 'chat', label: '重組' },
  { id: 'settings', t0: 33, t1: 54, icon: 'sliders', label: '設定' },
  { id: 'rehab', t0: 54, t1: 64, icon: 'mic', label: '復健' },
  { id: 'report', t0: 64, t1: 73, icon: 'chart', label: '報表' },
  { id: 'outro', t0: 73, t1: 79, icon: 'appicon', label: 'VoiceWeaver' },
];
export const chapterAt = (t) => CHAPTERS.findIndex((c) => t >= c.t0 && t < c.t1);

// Phone close-ups cut into the 16:9 master: AAC speak button, Settings (glass sliders + dark), report row expand.
// Phone close-ups are insert shots (camera pushed in on the device) — the people are out of frame there.
export const CLOSEUPS = [[11.0, 15.8], [40.0, 43.4], [67.2, 72.0]];

// 有人介紹段落 / 無人純畫面段落 — silhouettes only in these ranges (others stay clean for live-action mixing).
export const CAST_SEGMENTS = [
  { t0: 0, t1: 19.2, cast: true },     // intro + 圖卡: guided
  { t0: 19.2, t1: 33, cast: false },   // 重組: pure picture
  { t0: 33, t1: 54.2, cast: true },    // 設定: guided
  { t0: 54.2, t1: 64, cast: false },   // 復健: pure picture
  { t0: 64, t1: 79, cast: true },      // 報表 + outro: guided
];
export function castWeight(t, mode = 'auto') {
  if (mode === 'on') return 1;
  if (mode === 'off') return 0;
  let w = 0;
  for (const s of CAST_SEGMENTS) if (s.cast) w = Math.max(w, clamp(springStep(t - s.t0 + (s.t0 === 0 ? 1 : 0), SLOW) - (s.t1 >= DUR ? 0 : springStep(t - s.t1, SLOW))));
  return w;
}

// Navigation (web sidebar order / app bottom tabs + settings gear)
export const WEB_NAV = ['home', 'compose', 'aac', 'rehab', 'report', 'settings'];
export const APP_TABS = ['home', 'compose', 'rehab', 'aac', 'report'];

// Taps: key per view (web = 16:9 web lite, app = phone app). `who` = guiding silhouette.
export const TAPS = [
  { t: 5.6, web: 'nav-aac', app: 'tab-aac', who: 0 },
  { t: 7.2, web: 'aac-0', app: 'aac-0', who: 0, sfx: 'tick' },
  { t: 8.6, web: 'aac-1', app: 'aac-1', who: 0, sfx: 'tick' },
  { t: 10.0, web: 'aac-2', app: 'aac-2', who: 0, sfx: 'tick' },
  { t: 11.8, web: 'aac-speak', app: 'aac-speak', who: 1, sfx: 'speak' },
  { t: 19.6, web: 'nav-compose', app: 'tab-compose', who: 1 },
  { t: 20.3, web: 'frag', app: 'frag', who: 1 },
  { t: 23.4, web: 'compose-btn', app: 'compose-btn', who: 1, sfx: 'swoosh' },
  { t: 26.6, web: 'cand-1', app: 'cand-1', who: 1, sfx: 'tick' },
  { t: 28.0, web: 'speak-btn', app: 'speak-btn', who: 1 },
  { t: 29.8, web: 'confirm-yes', app: 'confirm-yes', who: 1, sfx: 'speak' },
  { t: 33.6, web: 'nav-settings', app: 'tab-settings', who: 2 },
  { t: 35.0, web: 'set-prefs', app: 'set-prefs', who: 2, sfx: 'swoosh' },
  { t: 36.8, web: 'mode-1', app: 'mode-1', who: 2, sfx: 'tick' },   // 不用毛玻璃 (sliders fold away)
  { t: 38.6, web: 'mode-0', app: 'mode-0', who: 2, sfx: 'tick' },   // 毛玻璃 (sliders return)
  { t: 43.8, web: 'theme-1', app: 'theme-1', who: 3, sfx: 'tick' }, // 深色
  { t: 46.0, web: 'theme-0', app: 'theme-0', who: 3, sfx: 'tick' }, // 淺色
  { t: 47.4, web: 'vision-1', app: 'vision-1', who: 3, sfx: 'tick' }, // 視覺輔助 › 色盲友善
  { t: 49.6, web: 'vision-2', app: 'vision-2', who: 3, sfx: 'tick' }, // 低視力 (black, yellow, thick borders, no glass)
  { t: 52.0, web: 'vision-0', app: 'vision-0', who: 3, sfx: 'tick' }, // 標準
  { t: 54.6, web: 'nav-rehab', app: 'tab-rehab', who: 2 },
  { t: 56.0, web: 'rehab-0', app: 'rehab-0', who: 2, sfx: 'tick' },
  { t: 57.4, web: 'rehab-mic', app: 'rehab-mic', who: 2, sfx: 'step' },
  { t: 64.6, web: 'nav-report', app: 'tab-report', who: 3 },
  { t: 67.8, web: 'row-0', app: 'row-0', who: 3, sfx: 'swoosh' },
  { t: 71.4, web: 'sheet-close', app: 'sheet-close', who: 3, sfx: 'swoosh' },
  { t: 73.6, web: 'nav-home', app: 'tab-home', who: 0 },
];

// Drags on the Settings glass sliders (透明度 = slider-a, 模糊 = slider-b). Values are relative to the base.
export const DRAGS = [
  { t0: 40.0, t1: 41.3, key: 'slider-a', to: 0.12, who: 2 },
  { t0: 41.6, t1: 42.4, key: 'slider-a', to: 0.62, who: 2 },
  { t0: 42.6, t1: 43.3, key: 'slider-b', to: 0.9, who: 2 },
];

// Material presets (Settings → 偏好 → 材質). transparency 0..1, blur 0..1
// VoiceWeaver Settings › 偏好 (contract from the app): 介面主題 淺色 / 深色 · 玻璃效果 毛玻璃 / 不用毛玻璃.
// The 透明度 / 模糊度 sliders exist only for 毛玻璃.
export const MODES = [
  { id: 'liquid', label: '毛玻璃', a: 0.45, b: 0.6 },
  { id: 'flat', label: '不用毛玻璃', a: 0, b: 0 },
];
export const THEMES = [{ id: 'light', label: '淺色', icon: 'sun' }, { id: 'dark', label: '深色', icon: 'moon' }];
// 視覺輔助 (state.settings.vision): 色盲友善 = Blue-Teal / Amber-Orange / Violet + shape & ✓ double encoding;
// 低視力 = black, white text, #ffe600 accents, 3px white borders, glass forced off.
export const VISIONS = [{ id: 'standard', label: '標準', icon: 'eye' }, { id: 'colorblind', label: '色盲友善', icon: 'swatch' }, { id: 'lowvision', label: '低視力', icon: 'contrast' }];

// ───────── Base = the viewer's own Settings (live) or the default look (renders) ─────────
let BASE = { dark: false, mode: 0, transp: 0.45, blur: 0.6, vision: 0 };
let T = {};
export function configure(base = {}) {
  BASE = { ...BASE, ...base };
  build();
}
function build() {
  const b = BASE;
  const RESET = 77.2;
  const modeKeys = [[0, b.mode], [36.85, 1], [38.65, 0], [RESET, b.mode]];
  T.modeOf = step(modeKeys);
  T.modePill = track(modeKeys, MID);
  const slider = (key, baseVal) => {
    const presets = track(modeKeys.map(([t, m]) => [t, t === 0 || t === RESET ? baseVal : key === 'slider-a' ? MODES[m].a : MODES[m].b]), SLOW);
    const drags = DRAGS.filter((d) => d.key === key);
    return (t) => {
      let v = presets(t);
      if (t >= RESET) return v;
      let prev = null;
      for (const d of drags) {
        if (t < d.t0) break;
        const from = prev ?? presets(d.t0);
        v = from + (d.to - from) * easeInOut((t - d.t0) / (d.t1 - d.t0));
        prev = d.to;
      }
      // after the last drag the value holds until RESET, then springs back to base
      return v;
    };
  };
  const sa = slider('slider-a', b.transp), sb = slider('slider-b', b.blur);
  const holdA = sa(76.99), holdB = sb(76.99);
  T.sliderA = (t) => (t < RESET ? sa(t) : holdA + (b.transp - holdA) * springStep(t - RESET, SLOW));
  T.sliderB = (t) => (t < RESET ? sb(t) : holdB + (b.blur - holdB) * springStep(t - RESET, SLOW));
  // Theme: tap 深色 then 淺色 (or the reverse when the viewer already uses dark) — always ends on the viewer's own.
  const d0 = b.dark ? 1 : 0;
  T.darkness = track([[0, d0], [43.85, 1 - d0], [46.05, d0]], { response: 1.1, damping: 1 });
  const tk = [[0, d0], [43.85, 1 - d0], [46.05, d0]];
  T.themePick = step(tk);
  T.themePos = track(tk, MID);
  // Vision: 色盲友善 → 低視力 → back to the viewer's own
  const vk = [[0, b.vision], [47.45, 1], [49.65, 2], [52.05, b.vision]];
  T.visPick = step(vk);
  T.visPos = track(vk, MID);
  T.cb = track(vk.map(([t, v]) => [t, v === 1 ? 1 : 0]), { response: 0.9, damping: 1 });
  T.lv = track(vk.map(([t, v]) => [t, v === 2 ? 1 : 0]), { response: 0.9, damping: 1 });
}
build();

// Tabs (shared by both views)
const tabs = step([[0, 'home'], [5.65, 'aac'], [19.65, 'compose'], [33.65, 'settings'], [54.65, 'rehab'], [64.65, 'report'], [73.65, 'home']]);
const webPill = track([[0, 0], [5.65, 2], [19.65, 1], [33.65, 5], [54.65, 3], [64.65, 4], [73.65, 0]], MID);
const appPill = track([[0, 0], [5.65, 3], [19.65, 1], [33.65, 1], [54.65, 2], [64.65, 4], [73.65, 0]], MID);
const appPillOn = track([[0, 1], [33.65, 0], [54.65, 1]], MID); // tab pill fades while Settings (gear) is open

// AAC: chips fly into the sentence strip, speak wave
export const AAC = [
  { w: '我', icon: 'person' }, { w: '想要', icon: 'heart' }, { w: '喝水', icon: 'cup' },
  { w: '吃飯', icon: 'bowl' }, { w: '休息', icon: 'bed' }, { w: '廁所', icon: 'door' },
  { w: '痛', icon: 'pain' }, { w: '家人', icon: 'family' }, { w: '謝謝', icon: 'smile' },
];
const AAC_TAPS = [7.25, 8.65, 10.05];
const speakWin = (t, a, b) => clamp(springStep(t - a, { response: 0.5 }) - springStep(t - b, { response: 0.7 }));

// Compose
export const FRAG = '水 休息 現在';
const TYPE_AT = 20.6, KEY_DT = 0.3;
export const CANDS = ['我想先喝點水，然後休息一下。', '我現在想喝水，也想休息。', '可以給我水嗎？我想躺一下。'];
const composeAt = 23.45, readyAt = 24.7;

// Rehab
export const REHAB = ['我想喝水', '今天天氣很好', '謝謝你來看我'];
const recAt = 57.45, recEnd = 60.0, scoreAt = 60.2;

// Report
export const WEEK = [
  { d: '週一', score: 74, says: 12 }, { d: '週二', score: 78, says: 15 }, { d: '週三', score: 77, says: 14 },
  { d: '週四', score: 83, says: 19 }, { d: '週五', score: 86, says: 18 }, { d: '週六', score: 88, says: 23 }, { d: '今天', score: 92, says: 26 },
];

const subPush = track([[0, 0], [35.05, 1, { response: 0.7, damping: 0.95 }], [54.65, 0, { response: 0.01 }]], MID);
const sheetP = track([[0, 0], [67.85, 1, { response: 0.7, damping: 0.9 }], [71.45, 0, { response: 0.65, damping: 1 }]]);
const candPill = track([[0, -1], [readyAt, 0, { response: 0.01 }], [26.65, 1], [77, -1, { response: 0.01 }]], MID);
const confirmP = track([[0, 0], [28.05, 1, { response: 0.7, damping: 0.88 }], [33.0, 0, MID]]);

export function stateAt(t) {
  const tab = tabs(t);
  const RES = 77;
  const live = t < RES;
  return {
    t,
    dk: T.darkness(t),
    // 低視力 forces 不用毛玻璃 (as the app does): glass and sliders fold away while it is on
    transp: T.sliderA(t) * (1 - clamp(T.lv(t))),
    blur: T.sliderB(t) * (1 - clamp(T.lv(t))),
    mode: T.visPick(t).v === 2 ? 1 : T.modeOf(t).v,
    modePill: Math.max(T.modePill(t), clamp(T.lv(t))),
    vision: T.visPick(t).v, visPick: T.visPick(t).v, visPos: T.visPos(t), cb: clamp(T.cb(t)), lv: clamp(T.lv(t)),
    themePick: T.themePick(t).v, themePos: T.themePos(t),
    tab: tab.v, tabSince: t - tab.at,
    webNav: webPill(t), appNav: appPill(t), appPillOn: appPillOn(t),
    // AAC
    aacChips: live ? AAC_TAPS.map((x, i) => ({ i, since: t - x })).filter((c) => c.since >= 0) : [],
    aacSpeak: speakWin(t, 11.85, 14.6),
    aacSpoken: t >= 11.85 && t < 19.65 ? t - 11.85 : -1,
    // Compose
    frag: !live || t < TYPE_AT ? '' : FRAG.slice(0, clamp(Math.floor((t - TYPE_AT) / KEY_DT) + 1, 0, FRAG.length)),
    fragFocus: t >= 20.35 && t < 23.4,
    composeLoading: t >= composeAt && t < readyAt ? (t - composeAt) / (readyAt - composeAt) : -1,
    candSince: t >= readyAt && live ? t - readyAt : -1,
    candPill: candPill(t),
    candSel: t >= 26.65 && live ? 1 : -1,
    confirm: confirmP(t),
    composeSpeak: speakWin(t, 29.85, 32.4),
    composeDone: t >= 29.85 && live ? t - 29.85 : -1,
    // Settings
    sub: subPush(t),
    // Rehab
    rehabPick: t >= 56.05 && live ? 0 : -1, rehabSince: t >= 56.05 ? t - 56.05 : -1,
    rec: t >= recAt && t < recEnd ? t - recAt : -1,
    recLevel: speakWin(t, recAt, recEnd),
    score: t >= scoreAt && live ? 92 * easeInOut((t - scoreAt) / 1.6) : 0,
    scoreSince: t >= scoreAt && live ? t - scoreAt : -1,
    // Report
    chart: t >= 64.9 && live ? easeInOut((t - 64.9) / 2.0) : 0,
    sheet: sheetP(t),
    sheetOpen: t >= 67.85 && t < 71.6, sheetRow: 0,
    muted: false,
    chapter: chapterAt(t),
  };
}

// Sound events (Web Audio, mid band only, no voice)
export function soundEvents() {
  const ev = [];
  for (const tap of TAPS) {
    ev.push({ t: tap.t, kind: 'tap' });
    if (tap.sfx) ev.push({ t: tap.t + 0.04, kind: tap.sfx });
  }
  for (const d of DRAGS) for (let x = d.t0; x < d.t1; x += 0.14) ev.push({ t: x, kind: 'detent' });
  for (let i = 0; i < FRAG.length; i++) if (FRAG[i] !== ' ') ev.push({ t: TYPE_AT + i * KEY_DT, kind: 'key' });
  for (let i = 0; i < 3; i++) ev.push({ t: readyAt + 0.12 + i * 0.16, kind: 'step' });
  ev.push({ t: scoreAt + 1.6, kind: 'success' }, { t: 32.5, kind: 'success' });
  ev.push({ t: 0.3, kind: 'chime' }, { t: 73.9, kind: 'chime' });
  return ev.sort((a, b) => a.t - b.t);
}
