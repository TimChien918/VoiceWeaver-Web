// Tiny orthographic "isometric" kit (after wheresryan22/anatomy's craft rules): one camera, solids with four tones
// (top / front / side + hairline edges), painter's order by depth, text laid on faces. All output is SVG markup.
// World: x along the machine, y toward the viewer, z up. Azimuth 25°, elevation 32° shows the long side.
const PHI = (25 * Math.PI) / 180, EL = (32 * Math.PI) / 180;
const cP = Math.cos(PHI), sP = Math.sin(PHI), sE = Math.sin(EL), cE = Math.cos(EL);
export const AX = { xx: cP, xy: sP * sE, yx: -sP, yy: cP * sE, zy: -cE };
export const P = (x, y, z = 0) => [x * AX.xx + y * AX.yx, x * AX.xy + y * AX.yy + z * AX.zy];
export const depth = (x, y, z = 0) => x * sP + y * cP + z * 0.01;
const r1 = (v) => Math.round(v * 10) / 10;
const pts = (arr) => arr.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ');
const poly = (arr, cls, extra = '') => `<polygon class="${cls}" points="${pts(arr)}"${extra}/>`;

// Box with min corner (x,y,z) and size (w,d,h). tone: '' (paper) | 'ac' (teal) | 'go' (amber) | 'dk' (ink)
export function box(x, y, z, w, d, h, tone = '', extra = '') {
  const t = tone ? ` ${tone}` : '';
  const top = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)];
  const front = [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)];
  const side = [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)];
  return `<g${extra}>${poly(front, `f2${t}`)}${poly(side, `f3${t}`)}${poly(top, `f1${t}`)}</g>`;
}
// Bevelled slab: a box plus an inset rim line on its top (reads as a machined plate)
export function slab(x, y, z, w, d, h, tone = '', inset = 6) {
  const rim = [P(x + inset, y + inset, z + h), P(x + w - inset, y + inset, z + h), P(x + w - inset, y + d - inset, z + h), P(x + inset, y + d - inset, z + h)];
  return box(x, y, z, w, d, h, tone) + `<polygon class="rim" points="${pts(rim)}"/>`;
}
// Vertical cylinder: centre (cx,cy) on the floor plane z..z+h. Side = silhouette through the front half.
export function cyl(cx, cy, z, r, h, tone = '', extra = '') {
  const t = tone ? ` ${tone}` : '';
  const at = (a, zz) => P(cx + r * Math.cos(a), cy + r * Math.sin(a), zz);
  let a0 = Math.atan2(AX.yx, AX.xx);                     // silhouette extremes are a0 and a0 + π
  const front = Math.atan2(cP, sP);                       // nearest point to the viewer
  // pick the half (a0 → a0+π) that contains the front point
  const inHalf = (((front - a0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) < Math.PI;
  if (!inHalf) a0 += Math.PI;
  let d = '';
  const s0 = at(a0, z + h); d += `M${r1(s0[0])} ${r1(s0[1])}`;
  for (let i = 0; i <= 32; i++) { const p = at(a0 + (i / 32) * Math.PI, z); d += `L${r1(p[0])} ${r1(p[1])}`; }
  const s1 = at(a0 + Math.PI, z + h); d += `L${r1(s1[0])} ${r1(s1[1])}`;
  for (let i = 32; i >= 0; i--) { const p = at(a0 + (i / 32) * Math.PI, z + h); d += `L${r1(p[0])} ${r1(p[1])}`; }
  let e = '';
  for (let i = 0; i <= 48; i++) { const p = at((i / 48) * Math.PI * 2, z + h); e += `${i ? 'L' : 'M'}${r1(p[0])} ${r1(p[1])}`; }
  return `<g${extra}><path class="cy${t}" d="${d}Z"/><path class="f1${t}" d="${e}Z"/></g>`;
}
// Flat ellipse on the floor (z) — rings, dials lying down
export function floorCircle(cx, cy, z, r, cls) {
  let d = '';
  for (let i = 0; i <= 48; i++) { const a = (i / 48) * Math.PI * 2; const [sx, sy] = P(cx + r * Math.cos(a), cy + r * Math.sin(a), z); d += `${i ? 'L' : 'M'}${r1(sx)} ${r1(sy)}`; }
  return `<path class="${cls}" d="${d}Z"/>`;
}
// Circle standing in a y = const plane (facing the viewer)
export function frontCircle(cx, y, cz, r, cls, n = 40) {
  let d = '';
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; const [sx, sy] = P(cx + r * Math.cos(a), y, cz + r * Math.sin(a)); d += `${i ? 'L' : 'M'}${r1(sx)} ${r1(sy)}`; }
  return `<path class="${cls}" d="${d}Z"/>`;
}
export function line(a, b, cls) { const [x1, y1] = P(...a), [x2, y2] = P(...b); return `<line class="${cls}" x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}"/>`; }
export function dot(p, r, cls) { const [x, y] = P(...p); return `<circle class="${cls}" cx="${r1(x)}" cy="${r1(y)}" r="${r}"/>`; }
// Matrices that lay SVG text/art on a face: front (y = const), top (z = const)
export const frontM = (x, y, z) => { const [tx, ty] = P(x, y, z); return `matrix(${AX.xx.toFixed(4)} ${AX.xy.toFixed(4)} 0 ${(-AX.zy).toFixed(4)} ${r1(tx)} ${r1(ty)})`; };
export const topM = (x, y, z) => { const [tx, ty] = P(x, y, z); return `matrix(${AX.xx.toFixed(4)} ${AX.xy.toFixed(4)} ${AX.yx.toFixed(4)} ${AX.yy.toFixed(4)} ${r1(tx)} ${r1(ty)})`; };
export const sideM = (x, y, z) => { const [tx, ty] = P(x, y, z); return `matrix(${AX.yx.toFixed(4)} ${AX.yy.toFixed(4)} 0 ${(-AX.zy).toFixed(4)} ${r1(tx)} ${r1(ty)})`; };
export const shift = (dx, dy, dz) => { const [x, y] = P(dx, dy, dz); return `translate(${r1(x)} ${r1(y)})`; };
