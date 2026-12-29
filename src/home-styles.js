import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mat } from './city.js';
import { G, shade } from './mall.js';
import { LIGHT } from './quality.js';

// The furniture in its other designs: modern, heritage (dark wood with mother-of-pearl) and royal (marble, velvet and
// gold). The plain design is in home.js. A piece stands on the same place in every design, so they can be mixed freely.
// Names and prices: FURNITURE and STYLES in economy.js.
const COLORS = {
  modern: {
    boy: { body: '#3a3f47', top: '#c79a6b', cloth: '#5f7488', soft: '#e9ebec', accent: '#2f9ec4', trim: '#9aa3ab', glow: '#2aa6ff', leaf: '#4f8a55' },
    girl: { body: '#f4f1f3', top: '#e6cdb8', cloth: '#b99fdc', soft: '#fdf8fb', accent: '#f08fb0', trim: '#d9b3a0', glow: '#ff5fb0', leaf: '#74a878' },
  },
  heritage: {
    boy: { body: '#552c17', top: '#6e3d20', cloth: '#93282b', soft: '#f0e2c2', accent: '#1f6e66', trim: '#d0983c', glow: '#ffbf66', leaf: '#5d8a3e' },
    girl: { body: '#6b3626', top: '#874a33', cloth: '#b8446e', soft: '#f8e6d6', accent: '#2f948e', trim: '#d9a54a', glow: '#ffc27a', leaf: '#6f9a4a' },
  },
  royal: {
    boy: { body: '#f2ebdd', top: '#fbf8f1', cloth: '#1c3a78', soft: '#fffaf0', accent: '#7c1f3a', trim: '#e2b03c', glow: '#ffe0a0', leaf: '#3f7a48' },
    girl: { body: '#fbf1f0', top: '#fffaf8', cloth: '#a8488f', soft: '#fff5fa', accent: '#5d3f9e', trim: '#e6b94f', glow: '#ffe0b8', leaf: '#5f9a68' },
  },
};
const PEARL = '#efe9dc';

// what the room itself looks like: only these colours change, home.js builds it. accent: the mat. bands: rows of stone on the walls
export const ROOMS = {
  modern: {
    boy: { wall: '#6f7c88', low: '#59646f', trim: '#2f343b', plank: ['#a9a39b', '#b3ada5', '#9f9991'], glow: '#2aa6ff', accent: '#2f343b' },
    girl: { wall: '#d9cbe8', low: '#f1eaf6', trim: '#ffffff', plank: ['#e8e2de', '#efe9e5', '#e0d9d5'], glow: '#ff5fb0', accent: '#b99fdc' },
  },
  heritage: {
    boy: { wall: '#e6d3ae', low: '#6e3d20', trim: '#552c17', tiles: ['#ead9b6', '#6f9c92', '#93282b'], bands: '#57616a', accent: '#93282b' },
    girl: { wall: '#f3dfc6', low: '#874a33', trim: '#6b3626', tiles: ['#f6e6d2', '#8dbfb8', '#b8446e'], bands: '#c98a86', accent: '#b8446e' },
  },
  royal: {
    boy: { wall: '#27407a', low: '#f4eee1', trim: '#e2b03c', tiles: ['#f7f3ea', '#2b2f3c', '#e2b03c'], accent: '#7c1f3a' },
    girl: { wall: '#d9a3cb', low: '#fff6f6', trim: '#e6b94f', tiles: ['#fffaf7', '#c98fbe', '#e6b94f'], accent: '#5d3f9e' },
  },
};

const rounded = new Map();
function pillow(w, h, d, r) {
  const k = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  const key = [w, h, d, k].join();
  if (!rounded.has(key)) rounded.set(key, new RoundedBoxGeometry(w, h, d, LIGHT ? 1 : 3, k));
  return rounded.get(key);
}
const ring = new THREE.TorusGeometry(1, 0.08, 8, 28);
const disc = new THREE.CylinderGeometry(1, 1, 1, 48);
const shadeGeo = new THREE.CylinderGeometry(0.6, 1, 1, 18);
// a flat plate with a round top, width 1 and its straight part 1 high, standing on y = 0
const arch = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0).lineTo(-0.5, 1).absarc(0, 1, 0.5, Math.PI, 0, true).lineTo(0.5, 0);
  return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: LIGHT ? 8 : 18 });
})();

const Q = Math.PI / 2;

// Draws in a frame of its own: x along the wall, y up, z out into the room.
class Pen {
  constructor(home, where, x, z, turn = 0, y = 0) {
    this.batch = home.parts[where];
    this.at = mat(x, y, z, 1, 1, 1, 0, turn);
  }
  put(geo, x, y, z, w, h, d, color, key = 'solid', ...turn) {
    this.batch.add(key, geo, this.at.clone().multiply(mat(x, y, z, w, h, d, ...turn)), color);
  }
  box(...a) { this.put(G.box, ...a); }
  ball(...a) { this.put(G.sphere, ...a); }
  // a round bar: r thick, h long
  bar(x, y, z, r, h, color, key, ...turn) { this.put(G.cyl, x, y, z, r, h, r, color, key, ...turn); }
  soft(x, y, z, w, h, d, color, r = 0.08, ...turn) { this.put(pillow(w, h, d, r), x, y, z, 1, 1, 1, color, 'solid', ...turn); }
  // a frame of four bars around a rectangle that looks into the room
  frame(x, y, z, w, h, t, color, key = 'metal') {
    for (const q of [-1, 1]) {
      this.box(x + (q * w) / 2, y, z, t, h + t, t, color, key);
      this.box(x, y + (q * h) / 2, z, w + t, t, t, color, key);
    }
  }
  // mother-of-pearl: a row of diamonds with thin lines beside it. up: the row goes up instead of along
  inlay(x, y, z, long, up = false, size = 0.075) {
    const n = Math.max(1, Math.round(long / (size * 2.3)));
    for (let k = 0; k < n; k++) {
      const t = ((k + 0.5) / n - 0.5) * long;
      this.box(x + (up ? 0 : t), y + (up ? t : 0), z, size, size, 0.012, PEARL, 'solid', 0, 0, Math.PI / 4);
    }
    for (const q of [-1, 1]) this.box(x + (up ? q * size : 0), y + (up ? 0 : q * size), z, up ? 0.012 : long, up ? long : 0.012, 0.012, PEARL);
  }
  // an eight-pointed star, flat on a wall (or on the floor with flat)
  star(x, y, z, r, color, flat = false, key = 'solid') {
    for (const a of [0, Math.PI / 4]) this.box(x, y, z, r * 1.42, flat ? 0.012 : r * 1.42, flat ? r * 1.42 : 0.012, color, key, 0, flat ? a : 0, flat ? 0 : a);
  }
  crown(x, y, z, k, c) {
    this.put(G.cyl, x, y, z, 0.2 * k, 0.09 * k, 0.1 * k, c.trim, 'metal');
    for (let q = -2; q <= 2; q++) {
      const h = (0.22 + (2 - Math.abs(q)) * 0.05) * k;
      this.put(G.cone, x + q * 0.085 * k, y + h / 2, z, 0.05 * k, h, 0.05 * k, c.trim, 'metal', 0, 0, -q * 0.12);
      this.ball(x + q * 0.1 * k, y + h + 0.02 * k, z, 0.03 * k, 0.03 * k, 0.03 * k, q % 2 ? c.accent : c.soft);
    }
  }
}

// One piece in one design. home: the Home it goes into.
export function drawStyled(home, key, style) {
  const c = COLORS[style][home.girl ? 'girl' : 'boy'];
  const pen = (where, x, z, turn, y) => new Pen(home, where, x, z, turn, y);
  PIECES[key](pen, c, style, home);
}

const [W, D] = [5.2, 4.2]; // as in home.js

const PIECES = {
  walls() {}, // home.js builds the room in the colours of ROOMS

  bed(pen, c, style, { girl }) {
    const p = pen('floor', -3.75, -D);
    const linen = (y, puff = 0.28) => {
      p.soft(0, y, 1.4, 1.84, 0.3, 2.36, c.soft, 0.1);
      p.soft(0, y + 0.09, 1.82, 1.97, puff, 1.6, c.cloth, 0.1);
      p.soft(0, y + 0.11, 1.05, 1.99, puff, 0.32, c.soft, 0.1);
    };
    if (style === 'modern') {
      // low and floating, with light under it and behind it
      p.box(0, 0.09, 1.35, 1.7, 0.1, 2.3, c.glow, 'glow');
      p.soft(0, 0.23, 1.4, 2.3, 0.2, 2.7, c.body, 0.05);
      p.box(0, 0.85, 0.05, 2.46, 1.34, 0.03, c.glow, 'glow');
      for (let k = 0; k < 4; k++) p.soft(-0.87 + k * 0.58, 0.85, 0.15, 0.56, 1.3, 0.16, k % 2 ? shade(c.cloth, 0.94) : c.cloth, 0.05);
      linen(0.44);
      p.soft(0, 0.555, 2.3, 2.0, 0.28, 0.5, c.accent, 0.1);
      for (const q of [-1, 1]) {
        p.soft(q * 0.45, 0.74, 0.55, 0.8, 0.42, 0.2, c.soft, 0.1, -0.5);
        p.soft(q * 0.4, 0.72, 0.85, 0.5, 0.34, 0.16, q < 0 ? c.accent : c.body, 0.08, -0.6);
      }
    } else if (style === 'heritage') {
      p.box(0, 0.3, 1.42, 2.1, 0.32, 2.6, c.body);
      for (const x of [-1, 1]) for (const z of [0.14, 2.68]) {
        const h = z < 1 ? 1.75 : 1;
        p.bar(x, h / 2, z, 0.075, h, c.top);
        for (const y of [0.35, h - 0.16]) p.ball(x, y, z, 0.11, 0.07, 0.11, c.body);
        p.ball(x, h + 0.06, z, 0.09, 0.1, 0.09, c.trim, 'metal');
      }
      p.put(arch, 0, 0.3, 0.06, 1.9, 0.85, 0.1, c.top);
      p.put(arch, 0, 0.5, 0.14, 1.45, 0.72, 0.04, c.body);
      p.star(0, 1.32, 0.19, 0.3, PEARL);
      p.star(0, 1.32, 0.2, 0.19, c.accent);
      p.star(0, 1.32, 0.21, 0.09, c.trim);
      for (const q of [-1, 1]) p.inlay(q * 0.55, 1, 0.19, 0.85, true);
      p.box(0, 0.62, 2.7, 1.9, 0.5, 0.08, c.top);
      p.inlay(0, 0.68, 2.75, 1.7);
      p.box(0, 0.88, 2.7, 1.95, 0.05, 0.12, c.trim, 'metal');
      linen(0.55);
      for (let k = 0; k < 7; k++) p.soft(-0.81 + k * 0.27, 0.665, 2.15, 0.15, 0.285, 0.75, [c.trim, c.accent, c.soft][k % 3], 0.06);
      for (const q of [-1, 1]) {
        p.soft(q * 0.45, 0.88, 0.5, 0.78, 0.45, 0.2, c.soft, 0.1, -0.35);
        p.bar(q * 0.42, 0.83, 0.86, 0.13, 0.72, q < 0 ? c.accent : c.trim, 'solid', 0, 0, Q);
      }
    } else {
      // a palace bed: high tufted head, golden posts, a crown on top
      p.soft(0, 0.32, 1.45, 2.24, 0.34, 2.8, c.body, 0.05);
      for (const y of [0.18, 0.47]) p.box(0, y, 1.46, 2.28, 0.045, 2.82, c.trim, 'metal');
      p.put(arch, 0, 0.4, 0.05, 2.3, 1.1, 0.1, c.trim, 'metal');
      p.put(arch, 0, 0.45, 0.12, 2.06, 1.0, 0.1, c.cloth);
      for (let row = 0; row < 4; row++) for (let k = -3 + (row % 2); k <= 3; k += 2) {
        const [x, y] = [k * 0.26, 0.85 + row * 0.27];
        if (Math.hypot(x, Math.max(0, y - 1.05)) < 0.92) p.ball(x, y, 0.23, 0.035, 0.035, 0.02, c.trim, 'metal');
      }
      p.crown(0, 1.97, 0.12, 0.9, c);
      for (const x of [-1.1, 1.1]) for (const z of [0.16, 2.82]) {
        const h = z < 1 ? 2.1 : 1.15;
        p.bar(x, h / 2, z, 0.05, h, c.trim, 'metal');
        for (let y = 0.25; y < h; y += 0.3) p.ball(x, y, z, 0.085, 0.06, 0.085, c.trim, 'metal');
        p.ball(x, h + 0.09, z, 0.11, 0.13, 0.11, c.glow, 'glow');
      }
      p.soft(0, 0.7, 2.83, 2.05, 0.55, 0.12, c.cloth, 0.06);
      p.box(0, 0.99, 2.83, 2.1, 0.05, 0.13, c.trim, 'metal');
      linen(0.62, 0.3);
      p.soft(0, 0.735, 2.2, 2.02, 0.3, 0.55, c.accent, 0.1);
      for (const z of [1.92, 2.48]) p.box(0, 0.88, z, 1.86, 0.015, 0.035, c.trim, 'metal');
      for (const q of [-1, 1]) {
        p.soft(q * 0.46, 1.02, 0.42, 0.85, 0.6, 0.22, c.soft, 0.1, -0.3);
        p.soft(q * 0.42, 0.96, 0.7, 0.6, 0.45, 0.2, c.cloth, 0.1, -0.4);
      }
      p.bar(0, 0.92, 0.98, 0.13, 0.8, c.trim, 'metal', 0, 0, Q);
    }
    if (girl) p.ball(0, style === 'royal' ? 1.15 : 0.95, 1.05, 0.12, 0.12, 0.08, c.accent);
  },

  desk(pen, c, style, { girl }) {
    const p = pen('floor', 0.15, -D);
    const top = 0.86;
    if (style === 'modern') {
      p.soft(0, top, 0.45, 2.3, 0.07, 0.85, c.top, 0.03);
      p.box(0, top - 0.05, 0.86, 2.2, 0.02, 0.02, c.glow, 'glow');
      for (const q of [-1, 1]) {
        p.box(q * 1.02, 0.42, 0.25, 0.07, 0.84, 0.07, c.body, 'solid', 0.2);
        p.box(q * 1.02, 0.42, 0.65, 0.07, 0.84, 0.07, c.body, 'solid', -0.2);
      }
      // two screens, and the computer with its lights
      for (const q of [-1, 1]) {
        p.box(q * 0.45, 1.27, 0.38, 0.84, 0.5, 0.04, '#17181c', 'solid', 0, -q * 0.22);
        p.box(q * 0.45, 1.27, 0.405, 0.79, 0.45, 0.01, q < 0 ? c.glow : c.accent, 'glow', 0, -q * 0.22);
        p.box(q * 0.45, 0.97, 0.38, 0.05, 0.16, 0.05, '#17181c');
      }
      p.box(0, 0.91, 0.62, 0.66, 0.03, 0.2, c.body);
      for (let k = 0; k < 6; k++) p.box(-0.26 + k * 0.105, 0.93, 0.62, 0.08, 0.01, 0.15, k % 2 ? c.glow : c.accent, 'glow');
      p.box(1.0, 1.13, 0.4, 0.22, 0.46, 0.5, '#1d1f24');
      for (const y of [1.02, 1.23]) p.put(ring, 1, y, 0.66, 0.075, 0.075, 0.1, c.glow, 'glow');
    } else {
      const royal = style === 'royal';
      const wood = c.body;
      p.soft(0, top, 0.45, 2.2, 0.09, 0.88, c.top, 0.03);
      if (royal) p.box(0, top - 0.02, 0.45, 2.24, 0.04, 0.92, c.trim, 'metal');
      for (const q of [-1, 1]) {
        p.box(q * 0.8, 0.45, 0.45, 0.5, 0.74, 0.74, wood);
        for (let k = 0; k < 3; k++) {
          const y = 0.21 + k * 0.24;
          if (royal) p.frame(q * 0.8, y, 0.83, 0.4, 0.17, 0.018, c.trim);
          else p.inlay(q * 0.8, y, 0.826, 0.4, false, 0.05);
          p.ball(q * 0.8, y, 0.85, 0.03, 0.03, 0.03, c.trim, 'metal');
        }
        for (const dx of [-0.2, 0.2]) p.ball(q * 0.8 + dx, 0.05, 0.76, 0.06, 0.06, 0.06, c.trim, 'metal');
      }
      // a green-shaded or crystal lamp, a book, a feather in its ink
      p.bar(0.72, 1.06, 0.35, 0.025, 0.36, c.trim, 'metal');
      p.bar(0.72, 0.92, 0.35, 0.1, 0.03, c.trim, 'metal');
      p.put(shadeGeo, 0.72, 1.3, 0.35, 0.2, 0.18, 0.2, royal ? c.glow : c.accent, royal ? 'glow' : 'solid');
      if (!royal) p.bar(0.72, 1.2, 0.35, 0.17, 0.01, c.glow, 'glow');
      for (const q of [-1, 1]) p.box(q * 0.15 - 0.05, 0.935, 0.55, 0.3, 0.03, 0.4, '#fbf3dd', 'solid', 0, 0, q * 0.08);
      p.box(-0.05, 0.915, 0.55, 0.66, 0.015, 0.44, c.cloth);
      p.bar(-0.55, 0.95, 0.4, 0.05, 0.09, c.accent);
      p.put(G.cone, -0.52, 1.13, 0.4, 0.035, 0.36, 0.012, royal ? '#ffffff' : c.soft, 'solid', 0, 0, -0.25);
      for (let k = 0; k < 4; k++) p.box(-0.85, 0.935 + k * 0.06, 0.4, 0.36 - k * 0.02, 0.055, 0.27, [c.cloth, c.accent, c.trim, c.soft][k], 'solid', 0, k * 0.1);
      if (royal) {
        p.ball(0.3, 1.08, 0.28, 0.13, 0.13, 0.13, girl ? c.accent : '#3f7fb0'); // a globe
        p.put(ring, 0.3, 1.08, 0.28, 0.16, 0.16, 0.16, c.trim, 'metal', 0, 0.4, 0);
        p.bar(0.3, 0.92, 0.28, 0.08, 0.03, c.trim, 'metal');
      }
    }
    // the chair, seen from behind
    const z = 1.35;
    if (style === 'modern') {
      p.soft(0, 0.52, z, 0.64, 0.14, 0.6, c.body, 0.06);
      p.soft(0, 1.05, z + 0.3, 0.6, 0.95, 0.12, c.body, 0.06, 0.12);
      for (const q of [-1, 1]) p.soft(q * 0.25, 1.05, z + 0.29, 0.12, 0.9, 0.2, c.accent, 0.05, 0.12);
      p.bar(0, 0.28, z, 0.04, 0.4, c.trim, 'metal');
      for (let k = 0; k < 5; k++) p.box(Math.sin(k * 1.257) * 0.16, 0.08, z + Math.cos(k * 1.257) * 0.16, 0.05, 0.05, 0.34, c.trim, 'metal', 0, k * 1.257);
    } else {
      const royal = style === 'royal';
      p.soft(0, 0.55, z, 0.7, 0.16, 0.64, c.cloth, 0.07);
      p.box(0, 0.46, z, 0.7, 0.06, 0.64, royal ? c.trim : c.body, royal ? 'metal' : 'solid');
      p.put(arch, 0, 0.5, z + 0.27, 0.72, royal ? 0.6 : 0.5, 0.08, royal ? c.trim : c.body, royal ? 'metal' : 'solid');
      for (const s of [-0.02, 0.06]) p.put(arch, 0, 0.6, z + 0.27 + s, 0.56, royal ? 0.5 : 0.4, 0.06, c.cloth);
      if (!royal) p.star(0, 1.12, z + 0.405, 0.13, PEARL);
      else p.crown(0, 1.4, z + 0.31, 0.6, c);
      for (const x of [-0.3, 0.3]) for (const dz of [-0.26, 0.26]) p.bar(x, 0.23, z + dz, 0.035, 0.46, royal ? c.trim : c.body, royal ? 'metal' : 'solid');
    }
  },

  majlis(pen, c, style) {
    const seat = (p, long, corner) => {
      const n = 3;
      const step = long / n;
      if (style === 'modern') {
        p.box(0, 0.05, 0.55, long - 0.2, 0.06, 0.8, c.glow, 'glow');
        p.soft(0, 0.2, 0.55, long, 0.22, 1.02, c.body, 0.05);
        for (let k = 0; k < n; k++) {
          const x = -long / 2 + (k + 0.5) * step;
          p.soft(x, 0.42, 0.58, step - 0.02, 0.26, 0.94, c.cloth, 0.09);
          p.soft(x, 0.75, 0.2, step - 0.04, 0.55, 0.28, shade(c.cloth, 1.08), 0.11, -0.12);
        }
        for (const [t, col] of [[-0.36, c.accent], [0.3, c.soft]]) p.soft(t * long, 0.72, 0.48, 0.48, 0.44, 0.16, col, 0.09, -0.35, 0, 0.12);
      } else if (style === 'heritage') {
        p.box(0, 0.18, 0.5, long, 0.34, 0.95, c.body);
        p.inlay(0, 0.19, 0.985, long - 0.2);
        p.soft(0, 0.44, 0.5, long - 0.03, 0.22, 0.93, c.cloth, 0.08);
        for (let k = 0; k < 9; k++) p.box(-long / 2 + ((k + 0.5) * long) / 9, 0.505, 0.55, 0.13, 0.1, 0.8, [c.trim, c.soft, c.accent][k % 3]);
        p.box(0, 0.95, 0.04, long, 0.8, 0.06, c.top);
        p.inlay(0, 1.27, 0.08, long - 0.15);
        for (let k = 0; k < n; k++) {
          const x = -long / 2 + (k + 0.5) * step;
          p.soft(x, 0.82, 0.22, step - 0.1, 0.56, 0.24, c.cloth, 0.09, -0.14);
          p.star(x, 0.84, 0.345, 0.17, c.trim);
          p.star(x, 0.84, 0.355, 0.1, c.soft);
          if (k) p.bar(x - step / 2, 0.66, 0.55, 0.12, 0.62, c.accent, 'solid', Q);
        }
      } else {
        p.soft(0, 0.24, 0.52, long, 0.24, 1, c.body, 0.05);
        for (const y of [0.13, 0.36]) p.box(0, y, 0.52, long + 0.02, 0.035, 1.02, c.trim, 'metal');
        for (const x of [-long / 2 + 0.12, 0, long / 2 - 0.12]) p.ball(x, 0.06, 0.95, 0.07, 0.07, 0.07, c.trim, 'metal');
        p.box(0, 0.95, 0.07, long, 1.05, 0.08, c.trim, 'metal');
        for (let k = 0; k < n; k++) {
          const x = -long / 2 + (k + 0.5) * step;
          p.soft(x, 0.47, 0.55, step - 0.02, 0.24, 0.92, c.cloth, 0.09);
          p.soft(x, 0.98, 0.17, step - 0.08, 0.92, 0.2, c.cloth, 0.08);
          for (const dx of [-0.25, 0, 0.25]) for (const y of [0.86, 1.18]) p.ball(x + dx + (y > 1 ? 0.12 : 0), y, 0.275, 0.028, 0.028, 0.02, c.trim, 'metal');
          p.soft(x, 0.74, 0.46, 0.5, 0.42, 0.18, k % 2 ? c.soft : c.accent, 0.09, -0.3, 0, k % 2 ? 0 : 0.6);
        }
        if (!corner) p.crown(0, 1.52, 0.08, 1, c);
        for (const q of [-1, 1]) p.ball((q * long) / 2, 1.5, 0.08, 0.08, 0.1, 0.08, c.trim, 'metal');
      }
    };
    seat(pen('floor', 3.4, -D), 3.4);
    seat(pen('floor', W, -1.55, -Q), 3.1, true);
  },

  tray(pen, c, style) {
    const p = pen('floor', 3, -1.75);
    let y;
    if (style === 'modern') {
      y = 0.4;
      p.bar(0, 0.05, 0, 0.36, 0.03, c.glow, 'glow');
      p.put(disc, 0, 0.2, 0, 0.42, 0.28, 0.42, c.body);
      p.put(disc, 0, 0.37, 0, 0.66, 0.06, 0.66, c.top);
      p.put(disc, 0.35, 0.28, 0.42, 0.3, 0.5, 0.3, c.accent);
    } else if (style === 'heritage') {
      // an eight-sided table with mother-of-pearl
      y = 0.47;
      p.put(G.oct, 0, 0.22, 0, 0.44, 0.44, 0.44, c.body);
      for (let k = 0; k < 8; k++) {
        const a = (k + 0.5) * (Math.PI / 4);
        p.box(Math.sin(a) * 0.415, 0.26, Math.cos(a) * 0.415, 0.13, 0.13, 0.015, PEARL, 'solid', 0, a, 0);
        p.box(Math.sin(a) * 0.42, 0.1, Math.cos(a) * 0.42, 0.17, 0.02, 0.015, PEARL, 'solid', 0, a, 0);
      }
      p.put(G.oct, 0, 0.45, 0, 0.62, 0.05, 0.62, c.top);
      p.star(0, 0.478, 0, 0.42, PEARL, true);
      p.star(0, 0.483, 0, 0.3, c.accent, true);
      y = 0.49;
    } else {
      y = 0.45;
      for (let k = 0; k < 4; k++) {
        const a = k * Q + Math.PI / 4;
        p.bar(Math.sin(a) * 0.36, 0.2, Math.cos(a) * 0.36, 0.035, 0.4, c.trim, 'metal');
        p.ball(Math.sin(a) * 0.36, 0.05, Math.cos(a) * 0.36, 0.07, 0.05, 0.07, c.trim, 'metal');
      }
      p.put(disc, 0, 0.39, 0, 0.74, 0.04, 0.74, c.trim, 'metal');
      p.put(disc, 0, 0.42, 0, 0.7, 0.05, 0.7, c.top);
      p.put(ring, 0, 0.45, 0, 0.42, 0.42, 0.12, c.trim, 'metal', Q);
    }
    // the pot, the cups and something sweet
    const metal = style === 'modern' ? ['#f2f2f0', 'solid'] : [c.trim, 'metal'];
    p.ball(0, y + 0.13, 0, 0.13, 0.14, 0.13, ...metal);
    p.put(G.cone, 0, y + 0.32, 0, 0.07, 0.14, 0.07, ...metal);
    p.bar(0.16, y + 0.17, 0, 0.022, 0.17, ...metal, 0, 0, -0.9);
    p.put(ring, -0.15, y + 0.15, 0, 0.08, 0.08, 0.1, ...metal);
    for (let k = 0; k < 4; k++) {
      const a = k * 1.35 + 0.4;
      p.bar(Math.sin(a) * 0.38, y + 0.06, Math.cos(a) * 0.38, 0.05, 0.1, k % 2 ? c.cloth : c.soft);
      p.bar(Math.sin(a) * 0.38, y + 0.012, Math.cos(a) * 0.38, 0.085, 0.015, ...metal);
    }
    for (let k = 0; k < 5; k++) p.ball(-0.28 + (k % 3) * 0.07, y + 0.05 + (k > 2 ? 0.06 : 0), -0.3 + (k > 2 ? 0.03 : 0), 0.045, 0.045, 0.045, k % 2 ? '#c98a3c' : '#8a4a22');
  },

  kitchen(pen, c, style, { girl }) {
    const p = pen('floor', -W, 1.98, Q); // x goes towards the back of the room
    const w = pen('left', -W, 1.98, Q);
    const royal = style === 'royal';
    const heritage = style === 'heritage';
    const metal = c.trim;
    // the fridge
    const cold = style === 'modern' ? '#c9ced3' : royal ? c.body : c.accent;
    w.soft(1.26, 1.08, 0.42, 0.88, 2.16, 0.82, cold, 0.06);
    w.box(1.26, 1.35, 0.832, 0.86, 0.02, 0.012, shade(cold, 0.6));
    for (const y of [1.65, 0.95]) w.box(0.95, y, 0.86, 0.04, 0.45, 0.04, metal, 'metal');
    if (style === 'modern') w.box(1.32, 1.7, 0.84, 0.3, 0.36, 0.01, c.glow, 'glow');
    if (royal) {
      w.frame(1.26, 1.72, 0.84, 0.7, 0.56, 0.025, metal);
      w.frame(1.26, 0.7, 0.84, 0.7, 1.05, 0.025, metal);
      w.crown(1.26, 1.7, 0.86, 0.7, c);
    }
    if (heritage) w.star(1.3, 1.75, 0.84, 0.2, PEARL);
    // the counter
    p.box(-0.42, 0.48, 0.4, 2.42, 0.84, 0.74, c.body);
    p.box(-0.42, 0.04, 0.36, 2.36, 0.08, 0.7, style === 'modern' ? c.glow : shade(c.body, 0.6), style === 'modern' ? 'glow' : 'solid');
    p.box(-0.42, 0.94, 0.42, 2.48, 0.08, 0.84, heritage ? '#e9dcc0' : c.top);
    if (royal) p.box(-0.42, 0.895, 0.43, 2.5, 0.03, 0.85, metal, 'metal');
    for (let k = 0; k < 4; k++) {
      const x = -1.33 + k * 0.6;
      if (style === 'modern') {
        p.box(x, 0.5, 0.78, 0.57, 0.72, 0.02, k % 2 ? shade(c.body, 1.12) : c.body);
        p.box(x, 0.84, 0.795, 0.5, 0.015, 0.02, metal, 'metal');
      } else {
        p.box(x, 0.48, 0.775, 0.54, 0.74, 0.02, c.top);
        if (royal) p.frame(x, 0.48, 0.79, 0.42, 0.6, 0.02, metal);
        else {
          p.star(x, 0.52, 0.79, 0.15, PEARL);
          p.star(x, 0.52, 0.797, 0.08, c.accent);
        }
        p.ball(x + 0.2, 0.75, 0.81, 0.03, 0.03, 0.03, metal, 'metal');
      }
    }
    // the stove with a pot on it, and the sink
    p.box(0.3, 0.985, 0.42, 0.7, 0.02, 0.6, '#1f2023');
    for (const dx of [-0.17, 0.17]) for (const dz of [-0.14, 0.14]) p.put(ring, 0.3 + dx, 1, 0.42 + dz, 0.085, 0.085, 0.1, style === 'modern' ? '#ff5a3a' : metal, style === 'modern' ? 'glow' : 'metal', Q);
    p.bar(0.13, 1.1, 0.28, 0.15, 0.2, heritage ? '#c77b3a' : c.accent, 'metal');
    p.bar(0.13, 1.21, 0.28, 0.16, 0.025, metal, 'metal');
    p.ball(0.13, 1.24, 0.28, 0.03, 0.03, 0.03, metal, 'metal');
    p.box(-0.95, 0.985, 0.42, 0.6, 0.012, 0.46, royal ? metal : '#a9b1b5', 'metal');
    p.bar(-0.95, 1.15, 0.12, 0.024, 0.36, metal, 'metal');
    p.bar(-0.95, 1.33, 0.22, 0.02, 0.22, metal, 'metal', Q);
    // behind and above it
    if (style === 'modern') {
      w.box(-0.42, 1.3, 0.012, 2.42, 0.62, 0.02, c.soft);
      w.box(-0.42, 1.68, 0.2, 2.42, 0.03, 0.3, c.glow, 'glow');
      for (let k = 0; k < 3; k++) w.soft(-1.22 + k * 0.81, 2.1, 0.2, 0.79, 0.78, 0.38, k === 1 ? c.top : c.body, 0.02);
      p.bar(-0.35, 1.13, 0.3, 0.07, 0.3, c.body); // coffee machine
      p.box(-0.35, 1.29, 0.36, 0.2, 0.1, 0.3, c.body);
      p.box(-0.35, 1.3, 0.515, 0.1, 0.03, 0.01, c.glow, 'glow');
    } else if (heritage) {
      const tile = [c.soft, c.accent, c.cloth];
      for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) {
        const x = -1.49 + i * 0.268;
        w.box(x, 1.14 + j * 0.268, 0.012, 0.255, 0.255, 0.02, tile[(i + j) % 2]);
        w.box(x, 1.14 + j * 0.268, 0.025, 0.11, 0.11, 0.01, (i + j) % 2 ? c.soft : tile[2], 'solid', 0, 0, Math.PI / 4);
      }
      for (const y of [1.75, 2.3]) {
        w.box(-0.42, y, 0.18, 2.3, 0.06, 0.34, c.body);
        w.inlay(-0.42, y - 0.09, 0.05, 2.1, false, 0.04);
        for (let k = 0; k < 5; k++) {
          const x = -1.3 + k * 0.44;
          if (y < 2) {
            w.put(disc, x, y + 0.2, 0.1, 0.17, 0.025, 0.17, k % 2 ? '#c77b3a' : metal, 'metal', Q - 0.14);
            w.put(disc, x, y + 0.2, 0.12, 0.09, 0.03, 0.09, k % 2 ? c.accent : c.cloth, 'solid', Q - 0.14);
          } else w.ball(x, y + 0.15, 0.18, 0.1, 0.13, 0.1, [c.accent, c.cloth, metal][k % 3]);
        }
      }
    } else {
      w.box(-0.42, 1.32, 0.012, 2.42, 0.66, 0.02, c.top);
      for (let k = 0; k < 4; k++) w.box(-1.3 + k * 0.6, 1.32, 0.025, 0.5, 0.012, 0.008, '#c9c0b2', 'solid', 0, 0, 0.7 - (k % 2) * 0.35);
      for (const q of [-1, 1]) {
        w.soft(-0.42 + q * 0.83, 2.1, 0.2, 0.74, 0.85, 0.38, c.body, 0.03);
        w.frame(-0.42 + q * 0.83, 2.1, 0.4, 0.58, 0.68, 0.025, metal);
      }
      // a golden hood over the stove
      w.put(shadeGeo, -0.42, 1.98, 0.3, 0.42, 0.45, 0.28, metal, 'metal');
      w.bar(-0.42, 2.4, 0.2, 0.17, 0.5, metal, 'metal');
      w.crown(-0.42, 2.02, 0.56, 0.6, c);
      p.bar(-0.35, 1.04, 0.35, 0.18, 0.03, metal, 'metal');
      for (let k = 0; k < 6; k++) p.ball(-0.35 + Math.sin(k) * 0.09, 1.1 + (k > 3 ? 0.08 : 0), 0.35 + Math.cos(k) * 0.09, 0.065, 0.065, 0.065, ['#c8382e', '#e3a02f', '#8fb040'][k % 3]);
    }
    if (girl) for (let k = 0; k < 5; k++) p.ball(-1.42 + Math.sin(k * 1.3) * 0.07, 1.28 + (k % 2) * 0.07, 0.3 + Math.cos(k * 1.3) * 0.07, 0.07, 0.06, 0.07, k % 2 ? c.accent : c.cloth);
    p.bar(-1.42, 1.09, 0.3, 0.075, 0.22, style === 'modern' ? '#ffffff' : metal, style === 'modern' ? 'solid' : 'metal');
  },

  wardrobe(pen, c, style) {
    const p = pen('left', -W, -0.62, Q);
    if (style === 'modern') {
      p.soft(0, 1.3, 0.35, 1.56, 2.6, 0.68, c.body, 0.03);
      p.box(0.36, 1.3, 0.7, 0.72, 2.48, 0.02, '#a9c3cf');
      p.box(0.5, 1.5, 0.713, 0.05, 1.5, 0.004, '#e9f6fb', 'solid', 0, 0, -0.25);
      p.box(-0.38, 1.3, 0.7, 0.74, 2.48, 0.02, c.top);
      p.box(-0.01, 1.3, 0.715, 0.03, 2.48, 0.02, c.glow, 'glow');
      p.box(0, 2.62, 0.36, 1.4, 0.03, 0.55, c.glow, 'glow');
    } else {
      const royal = style === 'royal';
      const m = royal ? 'metal' : 'solid';
      const line = royal ? c.trim : c.top;
      p.box(0, 1.27, 0.35, 1.54, 2.3, 0.66, c.body);
      for (const y of [0.13, 2.42]) p.box(0, y, 0.37, 1.64, 0.1, 0.76, line, m);
      p.put(arch, 0, 2.45, 0.2, 1.1, 0.2, 0.32, royal ? c.trim : c.body, m);
      if (royal) p.crown(0, 2.72, 0.36, 0.9, c);
      else p.star(0, 2.58, 0.53, 0.1, PEARL);
      for (const q of [-1, 1]) {
        p.put(arch, q * 0.38, 0.35, 0.67, 0.64, 1.45, 0.03, line, m);
        p.put(arch, q * 0.38, 0.41, 0.68, 0.52, 1.4, 0.035, royal ? c.cloth : c.body);
        if (royal) for (let k = 0; k < 6; k++) p.ball(q * 0.38 + (k % 2 ? 0.09 : -0.09), 0.62 + k * 0.23, 0.72, 0.028, 0.028, 0.018, c.trim, 'metal');
        else {
          p.star(q * 0.38, 1.65, 0.722, 0.2, PEARL);
          p.star(q * 0.38, 1.65, 0.73, 0.12, c.accent);
          p.inlay(q * 0.38, 0.95, 0.722, 0.85, true, 0.09);
        }
        p.ball(q * 0.07, 1.2, 0.74, 0.035, 0.05, 0.035, c.trim, 'metal');
        p.bar(q * 0.76, 1.27, 0.7, 0.05, 2.25, line, m);
        p.ball(q * 0.7, 0.05, 0.62, 0.08, 0.06, 0.08, c.trim, 'metal');
      }
    }
  },

  lamps(pen, c, style) {
    const a = pen('floor', -1.95, -D);
    const b = pen('floor', W - 0.32, -D + 0.32);
    if (style === 'modern') {
      a.soft(0, 0.32, 0.42, 0.62, 0.5, 0.56, c.body, 0.06);
      a.box(0, 0.32, 0.705, 0.5, 0.02, 0.01, c.glow, 'glow');
      a.ball(0, 0.77, 0.4, 0.2, 0.2, 0.2, c.glow, 'glow');
      a.bar(0, 0.585, 0.4, 0.11, 0.03, c.trim, 'metal');
      b.bar(0, 0.03, 0, 0.2, 0.05, c.body);
      b.box(0, 1.2, 0, 0.06, 2.35, 0.06, c.body);
      b.box(-0.035, 1.25, 0.035, 0.05, 2.1, 0.05, c.glow, 'glow');
    } else if (style === 'heritage') {
      // brass lanterns with coloured glass
      const lantern = (p, x, y, z, k) => {
        p.put(G.oct, x, y, z, 0.17 * k, 0.32 * k, 0.17 * k, c.glow, 'glow');
        for (let n = 0; n < 8; n++) {
          const t = n * (Math.PI / 4);
          p.bar(x + Math.sin(t) * 0.17 * k, y, z + Math.cos(t) * 0.17 * k, 0.014 * k, 0.34 * k, c.trim, 'metal');
          const u = t + Math.PI / 8;
          p.box(x + Math.sin(u) * 0.163 * k, y, z + Math.cos(u) * 0.163 * k, 0.07 * k, 0.07 * k, 0.012, n % 2 ? c.cloth : c.accent, 'solid', 0, u, 0);
        }
        for (const q of [-1, 1]) p.put(G.oct, x, y + q * 0.18 * k, z, 0.2 * k, 0.04 * k, 0.2 * k, c.trim, 'metal');
        p.put(G.dome, x, y + 0.2 * k, z, 0.16 * k, 0.17 * k, 0.16 * k, c.trim, 'metal');
        p.ball(x, y + 0.4 * k, z, 0.03 * k, 0.05 * k, 0.03 * k, c.trim, 'metal');
      };
      a.box(0, 0.33, 0.42, 0.62, 0.64, 0.56, c.body);
      a.star(0, 0.35, 0.705, 0.17, PEARL);
      a.star(0, 0.35, 0.712, 0.09, c.accent);
      a.box(0, 0.67, 0.42, 0.68, 0.05, 0.62, c.top);
      lantern(a, 0, 0.92, 0.4, 1);
      b.bar(0, 0.03, 0, 0.2, 0.05, c.trim, 'metal');
      b.bar(0, 0.95, 0, 0.03, 1.85, c.trim, 'metal');
      lantern(b, 0, 2.1, 0, 1.25);
    } else {
      a.soft(0, 0.35, 0.42, 0.66, 0.6, 0.6, c.body, 0.04);
      for (const y of [0.22, 0.48]) a.frame(0, y, 0.725, 0.5, 0.19, 0.02, c.trim);
      a.box(0, 0.67, 0.42, 0.74, 0.05, 0.68, c.trim, 'metal');
      const arms = (p, x, y, z, n, r) => {
        for (let k = 0; k < n; k++) {
          const t = (k * Math.PI * 2) / n;
          const [dx, dz] = [Math.sin(t) * r, Math.cos(t) * r];
          p.bar(x + dx / 2, y, z + dz / 2, 0.015, r, c.trim, 'metal', Q, 0, -t);
          p.put(G.cone, x + dx, y + 0.03, z + dz, 0.05, 0.08, 0.05, c.trim, 'metal', Math.PI);
          p.bar(x + dx, y + 0.12, z + dz, 0.024, 0.13, '#fffaf0');
          p.ball(x + dx, y + 0.23, z + dz, 0.035, 0.065, 0.035, c.glow, 'glow');
          p.ball(x + dx, y - 0.09, z + dz, 0.025, 0.05, 0.025, '#e4f3ff', 'metal');
        }
      };
      a.bar(0, 0.71, 0.4, 0.12, 0.04, c.trim, 'metal');
      a.bar(0, 0.9, 0.4, 0.03, 0.4, c.trim, 'metal');
      arms(a, 0, 1.05, 0.4, 4, 0.17);
      b.bar(0, 0.04, 0, 0.22, 0.07, c.trim, 'metal');
      b.bar(0, 1, 0, 0.035, 2, c.trim, 'metal');
      for (const y of [0.4, 1, 1.6]) b.ball(0, y, 0, 0.08, 0.07, 0.08, c.trim, 'metal');
      arms(b, 0, 1.85, 0, 6, 0.27);
      arms(b, 0, 2.2, 0, 4, 0.15);
    }
  },

  curtains(pen, c, style) {
    const p = pen('back', 0.15, -D, 0, 2.15);
    const [w, h] = [1.9, 1.5];
    if (style === 'modern') {
      p.box(0, h / 2 + 0.22, 0.12, w + 1.1, 0.12, 0.16, c.body);
      p.box(0, h / 2 + 0.15, 0.13, w + 0.95, 0.025, 0.12, c.glow, 'glow');
      for (const q of [-1, 1]) for (let k = 0; k < 6; k++) p.box(q * (w / 2 + 0.02 + k * 0.085), -0.1, 0.12 + (k % 2) * 0.03, 0.08, h + 0.55, 0.04, k % 2 ? c.cloth : c.soft);
      return;
    }
    const royal = style === 'royal';
    // hangings that are tied in the middle
    for (const q of [-1, 1]) for (let k = 0; k < 5; k++) {
      const x = q * (w / 2 + k * 0.1 - 0.02);
      const tied = q * (w / 2 + 0.28 + k * 0.025);
      const color = k % 2 ? c.cloth : shade(c.cloth, 0.86);
      const lean = Math.atan2(tied - x, 1.05);
      p.bar((x + tied) / 2, 0.42, 0.14 + (k % 2) * 0.03, 0.062, 1.1, color, 'solid', 0, 0, lean);
      p.bar((x + tied) / 2, -0.62, 0.14 + (k % 2) * 0.03, 0.062, 1.05, color, 'solid', 0, 0, -lean);
    }
    for (const q of [-1, 1]) {
      p.put(G.cyl, q * (w / 2 + 0.33), -0.1, 0.15, 0.13, 0.08, 0.09, c.trim, 'metal');
      p.put(G.cone, q * (w / 2 + 0.33), -0.28, 0.24, 0.05, 0.24, 0.05, c.trim, 'metal');
    }
    p.bar(0, h / 2 + 0.3, 0.16, 0.04, w + 1.3, c.trim, 'metal', 0, 0, Q);
    for (const q of [-1, 1]) p.ball(q * (w / 2 + 0.68), h / 2 + 0.3, 0.16, 0.08, 0.08, 0.08, c.trim, 'metal');
    // the short cloth across the top
    const n = 5;
    for (let k = 0; k < n; k++) {
      const x = -w / 2 - 0.3 + ((k + 0.5) * (w + 0.6)) / n;
      p.put(G.halfDisc, x, h / 2 + 0.27, 0.2, 0.25, royal ? 0.34 : 0.22, 0.05, k % 2 ? c.cloth : c.accent, 'solid', 0, 0, Math.PI);
      p.ball(x, h / 2 + (royal ? -0.1 : 0.02), 0.22, 0.035, 0.05, 0.035, c.trim, 'metal');
    }
    if (royal) p.crown(0, h / 2 + 0.33, 0.24, 0.9, c);
  },

  rug(pen, c, style) {
    const p = pen('floor', -0.4, 0.75);
    if (style === 'modern') {
      p.put(pillow(3.5, 0.03, 2.4, 0.015), 0, 0.015, 0, 1, 1, 1, c.soft);
      p.put(disc, -0.7, 0.022, 0.15, 0.85, 0.028, 0.85, c.cloth);
      p.put(disc, 0.6, 0.026, -0.3, 0.6, 0.028, 0.6, c.accent);
      p.put(disc, 0.95, 0.03, 0.55, 0.34, 0.028, 0.34, c.body);
      for (const [x, z, long, a] of [[0, 0.8, 2.2, 0.35], [-0.3, -0.75, 1.9, -0.2]]) p.box(x, 0.032, z, long, 0.028, 0.03, c.trim, 'solid', 0, a);
    } else if (style === 'heritage') {
      const layers = [[3.7, 2.5, c.body], [3.5, 2.3, c.cloth], [3.1, 1.9, c.soft], [2.95, 1.75, c.accent]];
      layers.forEach(([w, d, col], k) => p.box(0, 0.012 + k * 0.004, 0, w, 0.022, d, col));
      for (let k = 0; k < 12; k++) for (const q of [-1, 1]) p.box(-1.54 + k * 0.28, 0.024, q * 1.05, 0.12, 0.022, 0.12, c.trim, 'solid', 0, Math.PI / 4);
      p.star(0, 0.034, 0, 0.8, c.trim, true);
      p.star(0, 0.04, 0, 0.66, c.cloth, true);
      p.star(0, 0.046, 0, 0.36, c.soft, true);
      for (const x of [-1.15, 1.15]) for (const z of [-0.55, 0.55]) p.star(x, 0.034, z, 0.24, c.soft, true);
      for (const q of [-1, 1]) for (let k = 0; k < 18; k++) p.box(q * 1.92, 0.01, -1.19 + k * 0.14, 0.14, 0.012, 0.03, c.soft);
    } else {
      p.put(disc, 0, 0.012, 0, 1.9, 0.024, 1.35, c.trim, 'metal');
      p.put(disc, 0, 0.018, 0, 1.83, 0.026, 1.28, c.cloth);
      p.put(disc, 0, 0.023, 0, 1.5, 0.028, 0.98, c.trim, 'metal');
      p.put(disc, 0, 0.028, 0, 1.45, 0.029, 0.93, c.soft);
      for (let k = 0; k < 16; k++) {
        const a = (k * Math.PI) / 8;
        p.put(disc, Math.sin(a) * 1.66, 0.026, Math.cos(a) * 1.13, 0.08, 0.026, 0.08, c.trim, 'metal');
        p.put(disc, Math.sin(a) * 0.72, 0.034, Math.cos(a) * 0.45, 0.3, 0.026, 0.09, k % 2 ? c.cloth : c.trim, k % 2 ? 'solid' : 'metal', 0, a - Q);
      }
      p.star(0, 0.05, 0, 0.3, c.accent, true);
      p.star(0, 0.055, 0, 0.18, c.trim, true, 'metal');
    }
  },

  plant(pen, c, style) {
    const p = pen('floor', W - 0.62, D - 0.62);
    if (style === 'modern') {
      // broad leaves in a tall pot
      p.put(shadeGeo, 0, 0.3, 0, 0.27, 0.6, 0.27, c.body, 'solid', Math.PI);
      for (let k = 0; k < 9; k++) {
        const a = k * 2.4;
        const r = 0.12 + (k % 3) * 0.1;
        const y = 1 + (k % 4) * 0.22;
        p.bar(Math.sin(a) * r * 0.5, y / 2 + 0.25, Math.cos(a) * r * 0.5, 0.012, y - 0.4, shade(c.leaf, 0.7), 'solid', Math.cos(a) * 0.15, 0, -Math.sin(a) * 0.15);
        p.put(G.sphere, Math.sin(a) * (r + 0.1), y, Math.cos(a) * (r + 0.1), 0.2, 0.025, 0.28, k % 2 ? c.leaf : shade(c.leaf, 1.2), 'solid', 0.6, a, 0);
      }
    } else if (style === 'heritage') {
      // a small lemon tree in a blue-green jar
      p.ball(0, 0.27, 0, 0.32, 0.3, 0.32, c.accent);
      p.bar(0, 0.54, 0, 0.22, 0.08, c.trim, 'metal');
      for (let k = 0; k < 8; k++) p.ball(Math.sin(k * 0.785) * 0.31, 0.29, Math.cos(k * 0.785) * 0.31, 0.05, 0.05, 0.03, c.soft);
      p.bar(0, 0.9, 0, 0.04, 0.7, '#6b4226');
      for (const [x, y, z, r] of [[0, 1.5, 0, 0.38], [0.2, 1.35, 0.12, 0.26], [-0.2, 1.38, -0.08, 0.27], [0.03, 1.75, 0.04, 0.24]]) p.ball(x, y, z, r, r * 0.9, r, r > 0.3 ? c.leaf : shade(c.leaf, 1.12));
      for (let k = 0; k < 9; k++) p.ball(Math.sin(k * 2.4) * 0.38, 1.25 + (k % 4) * 0.13, Math.cos(k * 2.4) * 0.36, 0.055, 0.065, 0.055, '#f4cf3a');
    } else {
      // roses in a golden vase on a marble column
      p.box(0, 0.05, 0, 0.55, 0.1, 0.55, c.top);
      p.bar(0, 0.38, 0, 0.19, 0.6, c.body);
      for (const y of [0.13, 0.66]) p.put(ring, 0, y, 0, 0.2, 0.2, 0.3, c.trim, 'metal', Q);
      p.box(0, 0.72, 0, 0.5, 0.08, 0.5, c.top);
      p.ball(0, 0.95, 0, 0.17, 0.2, 0.17, c.trim, 'metal');
      p.put(shadeGeo, 0, 1.15, 0, 0.14, 0.14, 0.14, c.trim, 'metal', Math.PI);
      for (let k = 0; k < 22; k++) {
        const y = 1 - (k / 21) * 1.15;
        const r = Math.sqrt(1 - Math.min(1, y * y)) * 0.34;
        p.ball(Math.sin(k * 2.4) * r, 1.45 + y * 0.28, Math.cos(k * 2.4) * r, 0.11, 0.1, 0.11, k % 5 === 4 ? c.leaf : [c.accent, '#f3d9e4', '#d2456a'][k % 3]);
      }
    }
  },

  // his cups or her butterflies, over the bed
  wall(pen, c, style, { girl }) {
    const p = pen('back', -3.75, -D, 0, 2.62);
    if (style === 'modern') {
      if (girl) {
        // a heart of light
        for (let k = 0; k < 40; k++) {
          const t = (k / 40) * Math.PI * 2;
          p.ball((16 * Math.sin(t) ** 3) * 0.028, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 0.026, 0.07, 0.04, 0.04, 0.03, c.glow, 'glow');
        }
        for (const q of [-1, 1]) p.star(q * 0.85, 0.12 * q, 0.05, 0.13, c.accent, false, 'glow');
      } else {
        // honeycombs of light
        for (const [x, y, on] of [[-0.62, 0.1, 1], [-0.31, -0.08, 0], [0, 0.1, 2], [0.31, -0.08, 1], [0.62, 0.1, 0], [0, -0.26, 0], [0.31, 0.28, 2], [-0.31, 0.28, 1]])
          p.put(new THREE.CylinderGeometry(0.185, 0.185, 0.05, 6), x, y, 0.04, 1, 1, 1, [c.accent, c.glow, '#8a6cff'][on], 'glow', Q);
      }
    } else if (style === 'heritage') {
      // brass plates around an eight-pointed star
      p.star(0, 0, 0.03, 0.42, c.body);
      p.star(0, 0, 0.045, 0.36, PEARL);
      p.star(0, 0, 0.055, 0.29, c.accent);
      p.star(0, 0, 0.065, 0.15, c.trim, false, 'metal');
      for (const [x, y, r] of [[-0.72, 0.1, 0.24], [0.72, 0.1, 0.24]]) {
        p.put(disc, x, y, 0.04, r, 0.03, r, c.trim, 'metal', Q);
        p.put(disc, x, y, 0.05, r * 0.72, 0.035, r * 0.72, girl ? c.cloth : c.accent, 'solid', Q);
        p.put(disc, x, y, 0.06, r * 0.3, 0.04, r * 0.3, c.trim, 'metal', Q);
      }
    } else {
      // a painting of the city in a golden frame, with a light on each side
      p.box(0, 0, 0.03, 1.2, 0.72, 0.03, girl ? '#f4c6b4' : '#7fb0d8');
      p.put(disc, 0.32, 0.17, 0.05, 0.09, 0.01, 0.09, '#fff1b8', 'solid', Q);
      [[-0.45, 0.3], [-0.24, 0.44], [0, 0.34], [0.22, 0.24], [0.45, 0.38]].forEach(([x, h], k) => {
        p.box(x, -0.34 + h / 2, 0.055, 0.2, h, 0.015, ['#d9b27a', '#c99a63', '#e7cb98'][k % 3]);
        if (k % 2) p.put(G.halfDisc, x, -0.34 + h, 0.055, 0.09, 0.09, 0.015, c.accent);
      });
      for (const [k, t] of [[0, 0.09], [0.1, 0.04]]) p.frame(0, 0, 0.06, 1.24 + k, 0.76 + k, t, c.trim);
      p.crown(0, 0.45, 0.08, 0.75, c);
      for (const q of [-1, 1]) {
        p.bar(q * 0.86, -0.08, 0.1, 0.03, 0.26, c.trim, 'metal');
        p.put(shadeGeo, q * 0.86, 0.13, 0.12, 0.09, 0.18, 0.09, c.glow, 'glow');
      }
    }
  },

  // things to play with, by the door
  hobby(pen, c, style, { girl }) {
    const p = pen('floor', -2.5, 3.5);
    if (style === 'modern') {
      if (girl) {
        // an electric piano with a stool
        p.box(0, 0.8, 0.25, 1.5, 0.12, 0.4, '#f7f4f6');
        for (let k = 0; k < 20; k++) p.box(-0.67 + k * 0.0705, 0.868, 0.14, 0.064, 0.02, 0.2, '#ffffff');
        for (let k = 0; k < 19; k++) if (![2, 6].includes(k % 7)) p.box(-0.635 + k * 0.0705, 0.885, 0.19, 0.036, 0.03, 0.12, '#26232b');
        p.box(0, 0.87, 0.38, 1.4, 0.015, 0.03, c.glow, 'glow');
        for (const q of [-1, 1]) for (const a of [-1, 1]) p.bar(q * 0.6, 0.38, 0.25, 0.025, 0.82, c.trim, 'metal', a * 0.4);
        p.put(disc, 0, 0.42, -0.35, 0.24, 0.1, 0.24, c.accent);
        p.bar(0, 0.2, -0.35, 0.035, 0.4, c.trim, 'metal');
      } else {
        // a basketball ring by the door, its ball, and weights on a stand
        const f = pen('front', -2.1, D, Math.PI);
        f.box(0, 2.7, 0.05, 1, 0.7, 0.05, '#f4f6f8');
        f.frame(0, 2.62, 0.09, 0.36, 0.28, 0.025, c.accent, 'solid');
        f.frame(0, 2.7, 0.08, 1, 0.7, 0.03, c.body, 'solid');
        f.put(ring, 0, 2.45, 0.34, 0.24, 0.24, 0.2, '#f0662c', 'solid', Q);
        for (let k = 0; k < 10; k++) f.bar(Math.sin(k * 0.628) * 0.2, 2.28, 0.34 + Math.cos(k * 0.628) * 0.2, 0.008, 0.36, '#ffffff', 'solid', Math.cos(k * 0.628) * 0.2, 0, -Math.sin(k * 0.628) * 0.2);
        p.ball(0.95, 0.2, -0.35, 0.2, 0.2, 0.2, '#e0702c');
        p.put(ring, 0.95, 0.2, -0.35, 0.195, 0.195, 0.08, '#2a1c14');
        p.put(ring, 0.95, 0.2, -0.35, 0.195, 0.195, 0.08, '#2a1c14', 'solid', 0, Q);
        for (const y of [0.25, 0.6]) {
          p.box(-0.6, y, 0.3, 1.1, 0.05, 0.32, c.body);
          for (let k = 0; k < 3; k++) for (const q of [-1, 1]) p.bar(-0.95 + k * 0.35, y + 0.11, 0.3 + q * 0.12, 0.085, 0.09, k % 2 ? c.accent : '#24262b', 'solid', Q);
          for (let k = 0; k < 3; k++) p.bar(-0.95 + k * 0.35, y + 0.11, 0.3, 0.025, 0.22, c.trim, 'metal', Q);
        }
        for (const q of [-1, 1]) p.box(-0.6 + q * 0.53, 0.35, 0.3, 0.05, 0.7, 0.32, c.body);
      }
    } else if (style === 'heritage') {
      // an oud on its stand, and a backgammon table
      const o = pen('floor', -3.6, 3.55, 0.5);
      o.put(G.sphere, 0, 0.55, 0, 0.3, 0.4, 0.16, c.body);
      o.put(G.sphere, 0, 0.55, 0.06, 0.28, 0.38, 0.12, c.top);
      o.put(disc, 0, 0.62, 0.185, 0.09, 0.01, 0.09, c.body, 'solid', Q);
      o.put(ring, 0, 0.62, 0.187, 0.095, 0.095, 0.05, PEARL);
      o.box(0, 1.1, 0.08, 0.07, 0.5, 0.04, c.body);
      o.box(0, 1.38, 0, 0.07, 0.22, 0.04, c.body, 'solid', -1);
      for (const x of [-0.018, 0, 0.018]) o.box(x, 0.9, 0.185, 0.004, 0.85, 0.004, PEARL, 'solid', -0.1);
      for (const q of [-1, 1]) o.bar(q * 0.18, 0.12, 0, 0.025, 0.3, c.trim, 'metal', 0, 0, q * 0.4);
      p.box(0.5, 0.5, 0, 1.0, 0.1, 0.7, c.body);
      for (const q of [-1, 1]) {
        p.box(0.5 + q * 0.235, 0.556, 0, 0.44, 0.015, 0.6, c.soft);
        for (let k = 0; k < 6; k++) for (const s of [-1, 1]) p.put(G.cone, 0.5 + q * 0.235 - 0.18 + k * 0.072, 0.566, s * 0.18, 0.033, 0.22, 0.008, (k + (s > 0)) % 2 ? c.cloth : c.accent, 'solid', s * -Q);
      }
      for (let k = 0; k < 8; k++) p.bar(0.14 + (k % 4) * 0.2, 0.585, k < 4 ? 0.2 : -0.22, 0.032, 0.025, k % 2 ? '#ffffff' : '#2a1c14');
      for (const x of [0.08, 0.92]) for (const z of [-0.27, 0.27]) p.bar(x, 0.23, z, 0.035, 0.46, c.top);
      p.inlay(0.5, 0.5, -0.355, 0.85, false, 0.03);
      p.soft(-0.35, 0.2, 0, 0.55, 0.38, 0.55, c.cloth, 0.14);
    } else if (girl) {
      // a golden harp and a velvet stool
      const o = pen('floor', -3.2, 3.45, Math.PI - 0.35);
      o.soft(0, 0.1, 0, 1, 0.18, 0.45, c.body, 0.05);
      o.bar(-0.42, 1.1, 0, 0.05, 1.9, c.trim, 'metal');
      o.bar(0.15, 0.85, 0, 0.075, 1.65, c.trim, 'metal', 0, 0, -0.42);
      for (let k = 0; k < 9; k++) {
        const t = k / 8;
        o.ball(-0.42 + t * 0.92, 2.05 - Math.sin(t * Math.PI) * 0.32 - t * 0.42, 0, 0.085, 0.075, 0.07, c.trim, 'metal');
        if (k && k < 8) {
          const x = -0.42 + t * 0.85;
          const top = 2.05 - Math.sin(t * Math.PI) * 0.32 - t * 0.42;
          const low = Math.max(0.2, 0.1 + (x + 0.19) * 2.2);
          o.box(x, (top + low) / 2, 0, 0.007, top - low, 0.007, '#fffaf0');
        }
      }
      o.crown(-0.42, 2.1, 0, 0.8, c);
      p.put(disc, 0.3, 0.46, 0, 0.3, 0.16, 0.3, c.cloth);
      p.put(disc, 0.3, 0.36, 0, 0.31, 0.05, 0.31, c.trim, 'metal');
      for (let k = 0; k < 4; k++) p.bar(0.3 + Math.sin(k * Q + 0.8) * 0.22, 0.17, Math.cos(k * Q + 0.8) * 0.22, 0.03, 0.34, c.trim, 'metal');
    } else {
      // chess with golden pieces on a marble table
      p.put(disc, 0, 0.6, 0, 0.55, 0.06, 0.55, c.top);
      p.put(disc, 0, 0.56, 0, 0.58, 0.04, 0.58, c.trim, 'metal');
      p.bar(0, 0.3, 0, 0.09, 0.5, c.trim, 'metal');
      p.put(disc, 0, 0.04, 0, 0.32, 0.07, 0.32, c.trim, 'metal');
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
        const [x, z] = [(i - 3.5) * 0.09, (j - 3.5) * 0.09];
        p.box(x, 0.638, z, 0.09, 0.015, 0.09, (i + j) % 2 ? c.cloth : '#fffaf0');
        if (j > 1 && j < 6) continue;
        const tall = j % 7 ? 0.08 : 0.11 + (3.5 - Math.abs(i - 3.5)) * 0.018;
        const col = j < 4 ? [c.trim, 'metal'] : ['#f3f3f5', 'metal'];
        p.put(G.cone, x, 0.645 + tall / 2, z, 0.03, tall, 0.03, ...col);
        p.ball(x, 0.65 + tall, z, 0.02, 0.02, 0.02, ...col);
      }
      for (const q of [-1, 1]) {
        p.put(disc, q * 0.95, 0.44, 0, 0.27, 0.15, 0.27, c.cloth);
        p.put(disc, q * 0.95, 0.35, 0, 0.28, 0.05, 0.28, c.trim, 'metal');
        p.bar(q * 0.95, 0.18, 0, 0.05, 0.34, c.trim, 'metal');
        p.put(disc, q * 0.95, 0.03, 0, 0.2, 0.05, 0.2, c.trim, 'metal');
      }
    }
  },

  // his television, or her mirror
  corner(pen, c, style, home) {
    const { girl } = home;
    const p = pen('floor', W, 1.75, -Q);
    const w = pen('right', W, 1.75, -Q);
    const royal = style === 'royal';
    const long = 2.3;
    // what stands under it
    if (style === 'modern') {
      p.soft(0, 0.42, 0.3, long, 0.34, 0.54, c.body, 0.04);
      p.box(0, 0.22, 0.28, long - 0.2, 0.03, 0.4, c.glow, 'glow');
      p.box(0, 0.42, 0.575, long - 0.1, 0.015, 0.01, c.trim, 'metal');
    } else {
      p.box(0, 0.36, 0.3, long, 0.6, 0.54, c.body);
      p.box(0, 0.68, 0.31, long + 0.08, 0.06, 0.62, c.top);
      if (royal) p.box(0, 0.645, 0.31, long + 0.1, 0.03, 0.64, c.trim, 'metal');
      for (let k = -1; k <= 1; k++) {
        if (royal) p.frame(k * 0.74, 0.36, 0.58, 0.6, 0.42, 0.022, c.trim);
        else {
          p.star(k * 0.74, 0.36, 0.578, 0.2, PEARL);
          p.star(k * 0.74, 0.36, 0.585, 0.12, c.accent);
          if (k < 1) p.inlay(k * 0.74 + 0.37, 0.36, 0.578, 0.5, true, 0.045);
        }
        p.ball(k * 0.74, 0.36, 0.6, 0.03, 0.03, 0.03, c.trim, 'metal');
      }
      for (const q of [-1, 1]) p.ball(q * 1.05, 0.05, 0.48, 0.07, 0.06, 0.07, c.trim, 'metal');
    }
    const base = style === 'modern' ? 0.6 : 0.71;
    if (girl) {
      const glass = '#d3e4ea';
      if (style === 'modern') {
        w.put(arch, 0, 0.75, 0.02, 1.24, 1.3, 0.03, c.glow, 'glow');
        w.put(arch, 0, 0.8, 0.04, 1.1, 1.25, 0.03, glass);
      } else {
        w.put(arch, 0, 0.75, 0.02, 1.34, 1.15, 0.06, royal ? c.trim : c.body, royal ? 'metal' : 'solid');
        w.put(arch, 0, 0.84, 0.05, 1.1, 1.08, 0.05, glass);
        if (royal) {
          w.crown(0, 2.48, 0.08, 1.2, c);
          for (let k = 0; k <= 8; k++) w.ball(-Math.cos((k * Math.PI) / 8) * 0.615, 1.9 + Math.sin((k * Math.PI) / 8) * 0.615, 0.1, 0.045, 0.045, 0.045, c.glow, 'glow');
        } else for (const q of [-1, 1]) w.inlay(q * 0.61, 1.35, 0.087, 1, true, 0.04);
      }
      w.box(0.15, 1.6, 0.106, 0.06, 0.9, 0.003, '#f4fbff', 'solid', 0, 0, -0.5);
      // bottles, brushes, a box of jewels
      [[-0.95, 0.24, c.cloth], [-0.8, 0.16, c.accent], [-0.67, 0.12, c.soft], [0.72, 0.14, c.accent], [0.86, 0.22, c.cloth]].forEach(([x, h, col]) => {
        p.bar(x, base + h / 2, 0.32, 0.055, h, col);
        p.ball(x, base + h + 0.03, 0.32, 0.035, 0.045, 0.035, c.trim, 'metal');
      });
      p.box(0.4, base + 0.07, 0.36, 0.28, 0.13, 0.2, royal ? c.trim : c.top, royal ? 'metal' : 'solid');
      for (let k = 0; k < 4; k++) p.ball(0.31 + k * 0.06, base + 0.15, 0.36, 0.028, 0.028, 0.028, ['#e84a7a', '#58b8e8', '#6fce8f', '#ffd35a'][k]);
      p.put(disc, 0, 0.5, 1.25, 0.34, 0.17, 0.34, c.cloth);
      p.put(disc, 0, 0.4, 1.25, 0.35, 0.05, 0.35, c.trim, 'metal');
      p.bar(0, 0.2, 1.25, 0.05, 0.38, c.trim, 'metal');
      p.put(disc, 0, 0.03, 1.25, 0.24, 0.05, 0.24, c.trim, 'metal');
    } else {
      const [sw, sh] = style === 'modern' ? [2.6, 1.42] : [2.2, 1.24];
      const y = style === 'modern' ? 1.72 : 1.65;
      if (style === 'modern') w.box(0, y, 0.02, sw + 0.16, sh + 0.16, 0.02, c.glow, 'glow');
      w.box(0, y, 0.07, sw, sh, 0.08, '#141518');
      w.box(0, y, 0.113, sw - 0.1, sh - 0.1, 0.01, '#3f9a52', 'glow');
      home._pitch(W - 0.122, y, 1.75);
      if (royal) {
        for (const [k, t] of [[0.06, 0.1], [0.2, 0.045]]) w.frame(0, y, 0.08, sw + k, sh + k, t, c.trim);
        w.crown(0, y + sh / 2 + 0.12, 0.1, 1.2, c);
      } else if (style === 'heritage') {
        w.frame(0, y, 0.07, sw + 0.12, sh + 0.12, 0.13, c.body, 'solid');
        for (const q of [-1, 1]) {
          w.inlay(0, y + q * (sh / 2 + 0.06), 0.14, sw, false, 0.045);
          w.inlay(q * (sw / 2 + 0.06), y, 0.14, sh, true, 0.045);
        }
      }
      // the game, its two controllers, and where one sits
      p.soft(0.75, base + 0.05, 0.3, 0.42, 0.09, 0.3, '#f4f4f2', 0.03);
      for (const q of [0, 1]) p.soft(-0.45 + q * 0.32, base + 0.03, 0.36, 0.2, 0.06, 0.13, q ? c.accent : c.cloth, 0.03, 0, 0.3);
      if (style === 'modern') {
        p.soft(0, 0.3, 2.3, 0.75, 0.2, 0.7, c.accent, 0.08);
        p.soft(0, 0.75, 2.66, 0.72, 1.0, 0.16, c.accent, 0.08, 0.2);
        for (const q of [-1, 1]) p.soft(q * 0.36, 0.5, 2.36, 0.12, 0.3, 0.62, c.body, 0.05);
        p.bar(0, 0.1, 2.3, 0.3, 0.12, c.body);
      } else if (royal) {
        // a golden throne to play from
        p.soft(0, 0.44, 2.3, 0.86, 0.2, 0.74, c.cloth, 0.08);
        p.box(0, 0.32, 2.3, 0.9, 0.07, 0.78, c.trim, 'metal');
        p.put(arch, 0, 0.35, 2.62, 0.92, 0.72, 0.08, c.trim, 'metal');
        p.put(arch, 0, 0.5, 2.58, 0.72, 0.55, 0.16, c.cloth);
        p.crown(0, 1.42, 2.66, 0.75, c);
        for (const q of [-1, 1]) {
          p.box(q * 0.44, 0.68, 2.32, 0.09, 0.07, 0.68, c.trim, 'metal');
          p.ball(q * 0.44, 0.7, 1.97, 0.07, 0.07, 0.07, c.trim, 'metal');
          for (const z of [2, 2.6]) p.bar(q * 0.4, 0.15, z, 0.045, 0.3, c.trim, 'metal');
        }
      } else {
        p.soft(0, 0.2, 2.2, 0.95, 0.36, 0.95, c.cloth, 0.12);
        p.star(0, 0.385, 2.2, 0.3, c.trim, true);
        p.star(0, 0.392, 2.2, 0.19, c.soft, true);
      }
    }
  },
};
