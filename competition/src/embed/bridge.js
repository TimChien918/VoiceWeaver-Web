// Bridge to VoiceWeaver's own Settings (設定 › 偏好): theme, material, glass transparency / blur.
// Contract (VoiceWeaver-Web js/appearance.js): state.settings.{theme, material, glassTransp, glassBlur},
// window.VoiceWeaverAppearance.{get,set,subscribe}, window event / postMessage "vw:appearance",
// BroadcastChannel "vw-appearance", and an iframe may ask its parent with {type:"vw:appearance?"}.
// The demo never keeps a second copy of these settings: it reads them, and in live mode writes them back.
import { MODES } from './timeline.js';

const LS = 'sml_web';                      // VoiceWeaver-Web store key (same origin when hosted in the repo)
const MATS = ['liquid', 'frost', 'flat'];
const DEF = { theme: 'auto', material: 'liquid', glassTransp: 45, glassBlur: 60 };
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
  if (MATS.includes(o.material)) r.material = o.material;
  if (o.glassTransp != null) r.glassTransp = Math.max(0, Math.min(100, +o.glassTransp));
  if (o.glassBlur != null) r.glassBlur = Math.max(0, Math.min(100, +o.glassBlur));
  return r;
}

// → demo units
export function current() {
  const dark = cur.theme === 'dark' || (cur.theme === 'auto' && sysDark());
  const mode = MATS.indexOf(cur.material);
  const flat = mode === 2;
  return { theme: cur.theme, themeIndex: ['auto', 'light', 'dark'].indexOf(cur.theme), dark, mode, transp: flat ? 0 : cur.glassTransp / 100, blur: flat ? 0 : cur.glassBlur / 100 };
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
  if (p.material && !('glassTransp' in p)) { const m = MODES[MATS.indexOf(p.material)]; p.glassTransp = Math.round(m.a * 100); p.glassBlur = Math.round(m.b * 100); }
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
