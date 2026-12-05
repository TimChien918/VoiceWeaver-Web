// Bridge to VoiceWeaver's own Settings (設定 › 偏好): theme, material, glass transparency / blur, vision.
// Contract (VoiceWeaver-Web js/appearance.js): state.settings.{theme, material, glassTransp, glassBlur, vision},
// window.VoiceWeaverAppearance.{get,set,subscribe}, window event / postMessage "vw:appearance",
// BroadcastChannel "vw-appearance", and an iframe may ask its parent with {type:"vw:appearance?"}.
// The demo never keeps a second copy of these settings: it reads them, and in live mode writes them back.
import { MODES } from './timeline.js';

const LS = 'sml_web';                      // VoiceWeaver-Web store key (same origin when hosted in the repo)
const MATS = ['liquid', 'flat'];            // 毛玻璃 / 不用毛玻璃 (old 'frost' reads as liquid)
const DEF = { theme: 'auto', material: 'liquid', glassTransp: 45, glassBlur: 60, vision: 'standard' };
export const VIS = ['standard', 'colorblind', 'lowvision']; // 視覺輔助 (低視力 forces flat in the app)
const bc = 'BroadcastChannel' in window ? new BroadcastChannel('vw-appearance') : null;

const sysDark = () => matchMedia('(prefers-color-scheme: dark)').matches;
const parentApi = () => { try { return window.parent !== window && window.parent.VoiceWeaverAppearance; } catch { return null; } };
const selfApi = () => window.VoiceWeaverAppearance || parentApi();

function fromStore() {
  try { const s = JSON.parse(localStorage.getItem(LS) || '{}').settings || {}; return s; } catch { return {}; }
}
let cur = { ...DEF, ...pick(selfApi()?.get?.() || fromStore()) };
function pick(o = {}) {
  const r = {};
  if (['auto', 'light', 'dark'].includes(o.theme)) r.theme = o.theme;
  if (o.material === 'frost') r.material = 'liquid';
  else if (MATS.includes(o.material)) r.material = o.material;
  if (VIS.includes(o.vision)) r.vision = o.vision;
  if (o.glassTransp != null) r.glassTransp = Math.max(0, Math.min(100, +o.glassTransp));
  if (o.glassBlur != null) r.glassBlur = Math.max(0, Math.min(100, +o.glassBlur));
  return r;
}

// → demo units
export function current() {
  const dark = cur.theme === 'dark' || (cur.theme === 'auto' && sysDark());
  const vision = Math.max(0, VIS.indexOf(cur.vision));
  const mode = vision === 2 ? 1 : MATS.indexOf(cur.material);
  const flat = mode === 1;
  // 'auto' only means "not picked yet": the UI shows the resolved theme
  return { theme: cur.theme, themeIndex: dark ? 1 : 0, dark, mode, vision, transp: flat ? 0 : cur.glassTransp / 100, blur: flat ? 0 : cur.glassBlur / 100 };
}

const subs = new Set();
const emit = () => subs.forEach((fn) => fn(current()));
export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }
function accept(o) {
  const next = { ...cur, ...pick(o) };
  if (JSON.stringify(next) === JSON.stringify(cur)) return;
  cur = next; emit();
}
addEventListener('message', (e) => { if (e.data && e.data.type === 'vw:appearance') accept(e.data); });
addEventListener('vw:appearance', (e) => accept(e.detail));
bc?.addEventListener('message', (e) => accept(e.data));
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', emit);
try { parentApi()?.subscribe?.((d) => accept(d)); } catch {}
if (window.parent !== window) { try { window.parent.postMessage({ type: 'vw:appearance?' }, '*'); } catch {} }

// Live mode: write back exactly like the app's own Settings controls would.
let saveT = 0;
export function write(patch) {
  const p = pick(patch);
  // 不用毛玻璃 keeps the user's slider values (they're just hidden), like the app does
  cur = { ...cur, ...p };
  const api = selfApi();
  if (api?.set) { try { api.set(p); } catch {} }
  else bc?.postMessage(p);
  clearTimeout(saveT);
  saveT = setTimeout(() => { // persist even when the app itself is not open (same-origin store)
    try { const j = JSON.parse(localStorage.getItem(LS) || '{}'); j.settings = { ...(j.settings || {}), ...p }; localStorage.setItem(LS, JSON.stringify(j)); } catch {}
  }, 250);
  emit();
}

// Mute switch (設定 › 偏好 › 操作音效): demo-only, remembered per device.
export const muted = { get: () => { try { return localStorage.getItem('vw_demo_muted') === '1'; } catch { return false; } }, set: (v) => { try { localStorage.setItem('vw_demo_muted', v ? '1' : '0'); } catch {} } };
