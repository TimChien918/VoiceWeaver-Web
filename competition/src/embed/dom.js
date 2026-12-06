// Tiny DOM builder + a style setter that skips unchanged writes (keeps 60 fps cheap).
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(tag === 'svg' || attrs.svg ? 'http://www.w3.org/2000/svg' : 'http://www.w3.org/1999/xhtml', tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'svg' || v == null || v === false) continue;
    if (k === 'class') el.setAttribute('class', v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('data-') || k === 'viewBox' || k === 'd' || el instanceof SVGElement) el.setAttribute(k, v);
    else el[k] = v;
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
const cache = new WeakMap();
export function css(el, prop, val) {
  let m = cache.get(el);
  if (!m) cache.set(el, (m = {}));
  if (m[prop] === val) return;
  m[prop] = val;
  if (prop.startsWith('--')) el.style.setProperty(prop, val);
  else el.style[prop] = val;
}
export function txt(el, s) { if (el.textContent !== s) el.textContent = s; }
export function cls(el, name, on) { if (el.classList.contains(name) !== !!on) el.classList.toggle(name, !!on); }
export const f = (x, d = 3) => +x.toFixed(d);
