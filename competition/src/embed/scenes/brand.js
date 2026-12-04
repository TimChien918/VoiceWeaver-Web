// Brand motion shared by the opening and the closing: woven teal/amber sound threads + an upward sprout.
// The threads are sine "sound waves" that cross each other (a weave); drawing is done with pathLength=1 dashes.
import { h, css, f, clamp, smooth } from './common.js';

const NS = 'http://www.w3.org/2000/svg';
const P = (attrs) => { const el = document.createElementNS(NS, 'path'); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; };

export class Weave {
  // box: { w, h } of the SVG; n threads alternate teal / amber
  constructor({ w, h: hh, n = 6, cls = '' }) {
    this.w = w; this.h = hh; this.n = n;
    this.svg = h('svg', { svg: true, class: `weave ${cls}`, viewBox: `0 0 ${w} ${hh}`, width: w, height: hh });
    this.paths = [...Array(n)].map((_, i) => {
      const p = P({ fill: 'none', 'stroke-linecap': 'round', pathLength: 1, class: i % 2 ? 'th-amber' : 'th-teal' });
      this.svg.append(p);
      return p;
    });
  }
  // draw: 0..1 how much of each thread is drawn (from its start), amp: wave amplitude, cy: centre line,
  // gather: 0..1 squeeze toward the centre line (threads become one woven cord), t: time for the slow drift
  render({ t, draw = 1, amp = 90, cy = this.h / 2, gather = 0, x0 = 0, x1 = this.w, width = 7, alpha = 1, fromRight = [] }) {
    const N = 72;
    this.paths.forEach((p, i) => {
      const ph = (i * Math.PI) / (this.n / 2) + t * (0.9 + 0.08 * i);
      const fq = 2.2 + 0.35 * (i % 3);
      const a = amp * (1 - 0.82 * gather) * (0.75 + 0.25 * ((i * 7) % 4) / 3);
      let d = '';
      for (let k = 0; k <= N; k++) {
        const u = k / N;
        const x = x0 + (x1 - x0) * (fromRight.includes(i) ? 1 - u : u);
        const env = Math.sin(Math.PI * u) ** 0.6;                    // threads taper to the ends
        const y = cy + Math.sin(u * fq * Math.PI * 2 + ph) * a * env + (i - (this.n - 1) / 2) * 6 * (1 - gather);
        d += `${k ? 'L' : 'M'}${f(x, 1)} ${f(y, 1)}`;
      }
      p.setAttribute('d', d);
      const dr = clamp(draw * 1.15 - i * 0.03);
      p.setAttribute('stroke-dasharray', `${f(dr, 4)} 1`);
      p.setAttribute('stroke-width', String(f(width * (i % 2 ? 0.85 : 1), 2)));
      p.setAttribute('opacity', String(f(alpha * (dr > 0.001 ? 1 : 0), 3)));
    });
  }
}

export class Sprout {
  constructor(size = 220) {
    this.size = size;
    this.svg = h('svg', { svg: true, class: 'sprout', viewBox: '-110 -220 220 230', width: size, height: size * 230 / 220 });
    this.stem = P({ d: 'M0 0 C -4 -60 10 -110 2 -170', fill: 'none', 'stroke-linecap': 'round', 'stroke-width': 9, pathLength: 1, class: 'sp-stem' });
    this.leafL = P({ d: 'M0 0 C -30 -6 -62 -30 -70 -62 C -36 -60 -10 -36 0 0 Z', class: 'sp-leaf' });
    this.leafR = P({ d: 'M0 0 C 34 -10 66 -40 72 -78 C 36 -72 8 -42 0 0 Z', class: 'sp-leaf sp-leaf-r' });
    this.gL = document.createElementNS(NS, 'g'); this.gL.append(this.leafL);
    this.gR = document.createElementNS(NS, 'g'); this.gR.append(this.leafR);
    this.svg.append(this.stem, this.gL, this.gR);
  }
  // k: 0..1 growth
  render(k, t = 0) {
    const s = smooth(k / 0.6);
    this.stem.setAttribute('stroke-dasharray', `${f(s, 4)} 1`);
    const l = smooth((k - 0.45) / 0.35), r = smooth((k - 0.6) / 0.4);
    const sway = Math.sin(t * 1.3) * 3 * smooth(k);
    this.gL.setAttribute('transform', `translate(2 -118) rotate(${f(-8 + sway, 2)}) scale(${f(l, 4)})`);
    this.gR.setAttribute('transform', `translate(3 -150) rotate(${f(6 + sway, 2)}) scale(${f(r, 4)})`);
    css(this.svg, 'opacity', k > 0.001 ? '1' : '0');
  }
}
