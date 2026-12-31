import * as THREE from 'three';

// Cloth with a pattern: each print is drawn once on a canvas, the first time somebody wears it.
// The top of the canvas is the top of the cloth; on clothes that go all around, the middle of the canvas is the front.

const TAU = Math.PI * 2;
// always the same "random" numbers, so everybody wears the same cloth
const dice = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

// ---- Drawing helpers ------------------------------------------------------------------------------
const leaf = (g, x, y, len, angle, color, fat = 0.32) => {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.5, -len * fat, len, 0);
  g.quadraticCurveTo(len * 0.5, len * fat, 0, 0);
  g.fill();
  g.restore();
};
const flower = (g, x, y, r, [out, mid, heart], turn = 0) => {
  for (const [n, far, size, color] of [[7, 0.62, 0.46, out], [6, 0.36, 0.38, mid], [4, 0.14, 0.24, out], [1, 0, 0.17, heart]])
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * TAU + far;
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(x + Math.cos(a) * far * r, y + Math.sin(a) * far * r, size * r, size * r * 0.8, a, 0, TAU);
      g.fill();
    }
};
const stroke = (g, points, color, width) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
};
// a stem that winds upwards with leaves on both sides
const vine = (g, x, y, height, { bend = 14, step = 22, len = 24, green = ['#7f9a78', '#a9b99c'], width = 3, phase = 0 } = {}) => {
  const at = (h) => [x + Math.sin(phase + (h / height) * TAU * 1.2) * bend, y - h];
  stroke(g, Array.from({ length: 31 }, (_, i) => at((i / 30) * height)), green[0], width);
  for (let h = step / 2, i = 0; h < height; h += step, i++) leaf(g, ...at(h), len * (1 - (h / height) * 0.35), -Math.PI / 2 + (i % 2 ? 0.95 : -0.95), green[i % 2]);
};
const plain = (g, w, h, color) => {
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
};
// soft folds of cloth, lighter and darker from top to bottom
const folds = (g, w, h, n, strength, seed = 5) => {
  const r = dice(seed);
  for (let i = 0; i < n; i++) {
    const [x, wide] = [r() * w, (0.3 + r()) * (w / n)];
    const s = g.createLinearGradient(x - wide, 0, x + wide, 0);
    const c = r() > 0.5 ? '255,255,255' : '0,0,0';
    s.addColorStop(0, `rgba(${c},0)`);
    s.addColorStop(0.5, `rgba(${c},${strength})`);
    s.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = s;
    g.fillRect(x - wide, 0, wide * 2, h);
  }
};

const disc = (g, x, y, r, color) => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
};
const star = (g, x, y, r, color) => {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 16; i++) g.lineTo(x + Math.cos((i / 16) * TAU) * r * (i % 4 ? (i % 2 ? 0.26 : 0.42) : 1), y + Math.sin((i / 16) * TAU) * r * (i % 4 ? (i % 2 ? 0.26 : 0.42) : 1));
  g.fill();
};
const dashes = (g, points, color = '#e0a45c', width = 2.6, pattern = [9, 6]) => {
  g.setLineDash(pattern);
  stroke(g, points, color, width);
  g.setLineDash([]);
};
const write = (g, text, x, y, size, color, edge) => {
  g.font = `900 ${size}px system-ui, "Noto Sans Arabic", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (edge) {
    g.strokeStyle = edge;
    g.lineWidth = size * 0.13;
    g.lineJoin = 'round';
    g.strokeText(text, x, y);
  }
  g.fillStyle = color;
  g.fillText(text, x, y);
};
const pocket = (g, x, y, wide, high, color) => stroke(g, [[x - wide / 2, y], [x + wide / 2, y], [x + wide / 2, y + high * 0.8], [x, y + high], [x - wide / 2, y + high * 0.8], [x - wide / 2, y], [x - wide / 2, y + 16], [x + wide / 2, y + 16]], color, 4);
const jeans = (g, w, h, color) => {
  plain(g, w, h, color);
  folds(g, w, h, 30, 0.08);
  const r = dice(3);
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = `rgba(255,255,255,${r() * 0.1})`;
    g.fillRect(r() * w, r() * h, 2, 9);
  }
};
const shirt = (g, w, h, color) => {
  plain(g, w, h, color);
  folds(g, w, h, 30, 0.05);
  for (const d of [-14, 14]) stroke(g, [[w / 2 + d, 0], [w / 2 + d, h]], 'rgba(60,55,45,.2)', 3);
  for (let y = 70; y < h; y += 70) disc(g, w / 2, y, 5.5, '#d8d2c4');
};
const tweed = (g, w, h, base, light, dark) => {
  plain(g, w, h, base);
  for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 16) {
    const up = Math.floor(x / 16) % 2 ? 6 : -6;
    stroke(g, [[x, y], [x + 14, y + up]], (y / 8) % 2 ? light : dark, 2);
  }
};
const daisies = (g, w, h, n) => {
  plain(g, w, h, '#f3c64e');
  folds(g, w, h, 30, 0.06);
  const r = dice(23);
  const done = [];
  for (let i = 0; i < n * 6 && done.length < n; i++) {
    const [x, y] = [r() * w, r() * h];
    if (done.some(([a, b]) => Math.hypot(a - x, b - y) < 50)) continue;
    done.push([x, y]);
    const [big, turn] = [12 + r() * 6, r() * 6];
    for (let k = 0; k < 9; k++) leaf(g, x, y, big, turn + (k / 9) * TAU, '#fffdf6', 0.42);
    disc(g, x, y, big * 0.32, '#d9862b');
  }
};

// ---- The prints ------------------------------------------------------------------------------------------
const PINK = ['#efb0bd', '#f7ced5', '#d98a9d'];
const NIGHT = '#121013';
// a golden leaf of many small dots
const goldLeaf = (g, x, y, s, turn, r) => {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  for (let i = 0; i < s * 9; i++) {
    const t = r();
    const wide = Math.sin(Math.PI * Math.pow(t, 0.72)) * 0.36 * s * (0.86 + 0.14 * Math.sin(t * 40));
    const across = (r() * 2 - 1) * wide;
    if (Math.abs(across) < s * 0.018) continue; // the vein stays black
    g.fillStyle = ['#a67c45', '#c39a5d', '#8b6536', '#d9b77c'][Math.floor(r() * 4)];
    g.fillRect(across, (t - 0.5) * s, 2.4, 2.4);
  }
  g.restore();
};
const roseHem = (g, w, y, h) => {
  // gold lace: small arches
  g.fillStyle = '#ecd9b8';
  g.fillRect(0, y, w, h);
  for (let x = 0; x < w; x += 24) {
    g.strokeStyle = '#c7a76a';
    g.lineWidth = 2.4;
    for (const r of [11, 6]) {
      g.beginPath();
      g.arc(x + 12, y + h * 0.55, r, Math.PI, 0);
      g.stroke();
    }
    g.fillStyle = '#f7ecd6';
    g.fillRect(x + 10, y + h * 0.7, 4, 4);
    g.fillStyle = '#d4a9a4';
    g.fillRect(x, y + h * 0.2, 4, 4);
  }
  g.fillStyle = '#c9a968';
  g.fillRect(0, y, w, 3);
  g.fillRect(0, y + h - 4, w, 4);
};
// the black and grey lines of a cable: over it a thick strand with a light middle
const strand = (g, points, w, [dark, base, light]) => {
  stroke(g, points, dark, w);
  stroke(g, points, base, w * 0.72);
  stroke(g, points, light, w * 0.26);
};
const knit = (g, w, h, columns, colors) => {
  plain(g, w, h, colors[1]);
  for (let y = 0; y < h; y += 7)
    for (let x = (y / 7) % 2 ? 0 : 4; x < w; x += 8) {
      g.fillStyle = colors[0];
      g.globalAlpha = 0.28;
      g.fillRect(x, y, 3, 3);
      g.globalAlpha = 1;
    }
  for (const [kind, x, wide] of columns) {
    if (kind === 'braid') {
      const cross = wide * 2.5;
      const side = (s, y) => x + s * Math.cos((y / cross) * TAU * 0.5) * wide * 0.4;
      for (const s of [-1, 1]) stroke(g, [[x + s * wide * 0.72, 0], [x + s * wide * 0.72, h]], colors[0], wide * 0.1);
      for (let y = -cross / 2, k = 0; y < h; y += cross, k++)
        for (const s of k % 2 ? [1, -1] : [-1, 1]) strand(g, Array.from({ length: 15 }, (_, i) => [side(s, y + (i / 14) * cross), y + (i / 14) * cross]), wide * 0.3, colors);
      // the second pair makes diamonds with the first
      for (let y = 0; y < h; y += cross) for (const s of [-1, 1]) strand(g, [[x + s * wide * 0.12, y + cross * 0.3], [x, y + cross * 0.4], [x - s * wide * 0.12, y + cross * 0.5]], wide * 0.14, colors);
    } else {
      // small branches, one above the other
      for (let y = h + wide; y > -wide; y -= wide * 0.55) for (const s of [-1, 1]) strand(g, [[x, y], [x + s * wide * 0.42, y - wide * 0.45]], wide * 0.27, colors);
    }
  }
};
const SAGE = ['#66775c', '#8a9c7c', '#adbca0'];

// golden flowers and arches along the lower edge
const goldBorder = (g, w, h, high) => {
  const y = h - high;
  stroke(g, [[0, y], [w, y]], '#c39a5d', 3);
  stroke(g, [[0, h - 5], [w, h - 5]], '#c39a5d', 7);
  const step = w / Math.round(w / (high * 0.95));
  for (let x = step / 2; x < w; x += step) {
    for (const s of [-1, 1]) {
      leaf(g, x, h - 12, high * 0.62, -Math.PI / 2 + s * 0.7, '#b98d52', 0.3);
      leaf(g, x + (s * step) / 2, y + 8, high * 0.42, Math.PI / 2 - s * 0.9, '#8f6c3e', 0.3);
    }
    flower(g, x, y + high * 0.46, high * 0.2, ['#d9b77c', '#f1ddb4', '#a67c45'], x);
  }
};
// many small flowers, never two on top of each other
const posies = (g, w, h, n) => {
  plain(g, w, h, '#e3a0b1');
  folds(g, w, h, 30, 0.06);
  const r = dice(17);
  const done = [];
  for (let i = 0; i < n * 6 && done.length < n; i++) {
    const [x, y] = [r() * w, r() * h];
    if (done.some(([a, b]) => Math.hypot(a - x, b - y) < 46)) continue;
    done.push([x, y]);
    for (const s of [-1, 1]) leaf(g, x, y, 21, s * 0.7 + (s < 0 ? Math.PI : 0) + r(), '#8fae8a');
    flower(g, x, y, 13, i % 3 ? ['#fff7ef', '#fdeee2', '#f0c25e'] : ['#c65f7d', '#e58ea5', '#fbe3b0'], r() * 6);
  }
};

export const PRINTS = {
  // the black gown with golden leaves
  gown: [1536, 768, (g, w, h) => {
    const r = dice(77);
    plain(g, w, h, NIGHT);
    folds(g, w, h, 60, 0.09);
    for (let row = 0; row < 5; row++)
      for (let i = 0; i < 13; i++) {
        const x = ((i + (row % 2) / 2 + r() * 0.25) / 13) * w;
        if (Math.abs(x - w / 2) < w * 0.05) continue; // the panel at the front is plain
        goldLeaf(g, x, h * (0.12 + row * 0.2 + r() * 0.05), 82 + row * 11, (r() - 0.5) * 0.7, r);
      }
  }],
  gownTop: [1024, 384, (g, w, h) => {
    plain(g, w, h, NIGHT);
    const r = dice(9);
    // cloth laid over from one shoulder to the other side
    for (let i = 0; i < 26; i++) stroke(g, [[w * 0.33 + i * 5, -10], [w * 0.5 + i * 7, h * 0.55 + i * 4], [w * 0.66 + i * 6, h * 0.75 + i * 8]], i % 4 ? 'rgba(255,255,255,.05)' : 'rgba(160,120,70,.55)', i % 4 ? 3 : 4);
    for (let i = 0; i < 1200; i++) {
      const t = r();
      const s = r();
      g.fillStyle = r() > 0.4 ? '#a67c45' : '#cda66a';
      g.fillRect(w * (0.6 - t * 0.2) + (s - 0.5) * 26, h * (0.42 + t * 0.4) + (s - 0.5) * 60, 2, 2);
    }
    for (const x of [0.06, 0.2, 0.8, 0.94]) goldLeaf(g, w * x, h * 0.5, 110, 0.2, r);
  }],
  gownSleeve: [512, 512, (g, w, h) => {
    const r = dice(21);
    plain(g, w, h, NIGHT);
    folds(g, w, h, 26, 0.11);
    for (const [x, y] of [[0.16, 0.2], [0.5, 0.36], [0.84, 0.2], [0.18, 0.62], [0.52, 0.78], [0.86, 0.62]]) goldLeaf(g, w * x, h * y, 120, 0.25, r);
  }],

  // the cream dress with roses and leaves
  roses: [1536, 768, (g, w, h) => {
    plain(g, w, h, '#f6eddc');
    folds(g, w, h, 40, 0.05);
    const PANELS = 12;
    for (let i = 0; i < PANELS; i++) {
      const x = ((i + 0.5) / PANELS) * w; // seams are at i / PANELS, and the front is a seam: the middle vine covers it
      for (const s of [-1, 1]) vine(g, x + s * 26, h * (0.9 + 0.04 * s), h * 0.62, { bend: 13, step: 26, len: 27, phase: s + i });
      flower(g, x - 14, h * 0.86, 34, PINK, i);
      flower(g, x + 22, h * 0.63, 27, PINK, i + 1);
      flower(g, x - 16, h * 0.42, 22, PINK, i + 2);
      for (const [dx, dy] of [[26, 0.77], [-30, 0.7], [10, 0.33]]) flower(g, x + dx, h * dy, 11, ['#e7a0af', '#f3c4cc', '#fff0d8'], i);
      if (i !== PANELS / 2) stroke(g, [[(i / PANELS) * w, 0], [(i / PANELS) * w, h]], '#d9bd84', 3.5);
    }
    // down the middle of the front: a garland that ends in a point
    for (let k = 0; k < 13; k++) {
      const y = 12 + k * 27;
      const len = 46 * (1 - k / 17);
      for (const s of [-1, 1]) leaf(g, w / 2, y, len, Math.PI / 2 - s * 0.95, k % 2 ? '#7f9a78' : '#97ab88', 0.36);
    }
    flower(g, w / 2, 30, 26, PINK);
    g.fillStyle = '#e6d2a6';
    g.fillRect(0, h - 10, w, 10);
  }],
  rosesTop: [1024, 512, (g, w, h) => {
    plain(g, w, h, '#f6eddc');
    // the front: leaves that meet in a V, roses between them, a pink sash
    for (const s of [-1, 1]) {
      for (let k = 0; k < 9; k++) leaf(g, w / 2 + s * (14 + k * 13), h * (0.72 - k * 0.055), 44, -Math.PI / 2 + s * (0.15 + k * 0.09), k % 2 ? '#7f9a78' : '#9db08f', 0.34);
      for (let k = 0; k < 6; k++) leaf(g, w / 2 + s * (10 + k * 10), h * (0.5 - k * 0.05), 34, -Math.PI / 2 + s * 1.2, '#8aa282', 0.34);
      flower(g, w / 2 + s * 74, h * 0.62, 27, PINK, s);
      flower(g, w / 2 + s * 118, h * 0.36, 23, PINK, s);
      flower(g, w / 2 + s * 40, h * 0.3, 17, PINK, s);
      vine(g, w / 2 + s * 170, h * 0.78, h * 0.5, { len: 26 });
      vine(g, w / 2 + s * 330, h * 0.78, h * 0.5, { len: 26 });
    }
    flower(g, w / 2, h * 0.56, 24, PINK);
    plainBand(g, w, h * 0.8, h * 0.2, '#f0c4cb');
    for (let x = 0; x < w; x += 46) flower(g, x + 6, h * 0.89, 15, ['#e59bac', '#f9dde1', '#fff0d8'], x);
  }],
  rosesSleeve: [512, 512, (g, w, h) => {
    plain(g, w, h, '#f6eddc');
    for (let i = 0; i < 6; i++) {
      const x = ((i + 0.5) / 6) * w;
      vine(g, x, h * 0.94, h * 0.4, { bend: 9, step: 21, len: 24, phase: i });
      flower(g, x - 8, h * 0.78, 23, PINK, i);
      flower(g, x + 20, h * 0.62, 14, PINK, i);
    }
    plainBand(g, w, h * 0.95, h * 0.05, '#d9b566');
  }],

  // the blush dress with an embroidered chest
  blush: [1536, 768, (g, w, h) => {
    plain(g, w, h, '#f6d9d4');
    folds(g, w, h, 46, 0.07);
    for (let i = 0; i < 14; i++) {
      const x = ((i + 0.5) / 14) * w;
      stroke(g, [[(i / 14) * w, h * 0.1], [(i / 14) * w, h * 0.84]], 'rgba(205,170,120,.6)', 2);
      vine(g, x - 24, h * 0.8, h * 0.2, { bend: 7, step: 18, len: 20, green: ['#a9b8c9', '#c9b2c4'], width: 2 });
      vine(g, x + 26, h * 0.8, h * 0.16, { bend: 7, step: 18, len: 20, green: ['#b6c3a8', '#a9b8c9'], width: 2 });
      flower(g, x, h * 0.745, 38, i % 2 ? ['#e38fa3', '#f5bfc9', '#fbe6c4'] : ['#d9a0c0', '#f1cbdc', '#fbe6c4'], i);
      flower(g, x + 8, h * 0.56, 21, ['#e9a3b2', '#f7d0d5', '#fbe6c4'], i);
      flower(g, x - 20, h * 0.42, 13, ['#e7a6b6', '#f7d0d5', '#fbe6c4'], i);
    }
    roseHem(g, w, h * 0.85, h * 0.15);
  }],
  blushTop: [1024, 768, (g, w, h) => {
    plain(g, w, h, '#f6d9d4');
    // the panel: from the neck to a point at the waist, gold all along its edge
    const edge = (k) => [[-0.13 * k, 0.0], [-0.135 * k, 0.45], [-0.1 * k, 0.72], [0, 0.72 + 0.24 * k], [0.1 * k, 0.72], [0.135 * k, 0.45], [0.13 * k, 0]].map(([x, y]) => [w / 2 + x * w, y * h]);
    const shape = (k, color) => {
      g.fillStyle = color;
      g.beginPath();
      edge(k).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.fill();
    };
    shape(1.12, '#c9a968');
    shape(1.04, '#f3e2c6');
    shape(0.86, '#efd6cd');
    for (let y = 20; y < h * 0.66; y += 22) for (const s of [-1, 1]) {
      leaf(g, w / 2 + s * w * 0.126, y, 18, Math.PI / 2 + s * 0.6, '#c3a05c');
      g.fillStyle = '#ffffff';
      g.fillRect(w / 2 + s * w * 0.119 - 2, y + 4, 4, 4);
    }
    for (const s of [-1, 1]) {
      vine(g, w / 2 + s * 52, h * 0.64, h * 0.5, { bend: 15, step: 24, len: 34, green: ['#8fa6cc', '#c9a968'], phase: s });
      flower(g, w / 2 + s * 58, h * 0.33, 32, ['#d98aa6', '#f0b9c8', '#f6e3b4'], s);
      flower(g, w / 2 + s * 46, h * 0.53, 24, ['#b99cc8', '#dcc8e6', '#f6e3b4'], s);
      flower(g, w / 2 + s * 64, h * 0.14, 24, ['#e3a07f', '#f3cdb2', '#f6e3b4'], s);
      stroke(g, [[w / 2 + s * w * 0.18, 0], [w / 2 + s * w * 0.17, h]], '#d9bd84', 4);
    }
    vine(g, w / 2, h * 0.86, h * 0.74, { bend: 5, step: 26, len: 32, green: ['#8a9fce', '#b8c4e0'] });
    flower(g, w / 2, h * 0.44, 34, ['#8b9fd4', '#c3cdec', '#f6e3b4']);
    flower(g, w / 2, h * 0.72, 24, ['#d98aa6', '#f0b9c8', '#f6e3b4']);
  }],
  blushSleeve: [512, 512, (g, w, h) => {
    plain(g, w, h, '#f6d9d4');
    folds(g, w, h, 16, 0.06);
    for (let i = 0; i < 6; i++) flower(g, ((i + 0.5) / 6) * w, h * 0.72, 20, ['#e38fa3', '#f5bfc9', '#fbe6c4'], i);
    roseHem(g, w, h * 0.82, h * 0.18);
  }],

  // black cloth with a golden border, for the khimar and the dress under it
  night: [1536, 512, (g, w, h) => {
    plain(g, w, h, '#201e23');
    folds(g, w, h, 50, 0.06);
    goldBorder(g, w, h, 74);
  }],
  veil: [512, 256, (g, w, h) => {
    plain(g, w, h, '#26232a');
    folds(g, w, h, 20, 0.08);
    g.fillStyle = '#c39a5d';
    g.fillRect(0, 5, w, 4);
    goldBorder(g, w, h, 34);
  }],
  nightDress: [1536, 1024, (g, w, h) => {
    plain(g, w, h, '#201e23');
    folds(g, w, h, 60, 0.07);
    goldBorder(g, w, h, 86);
    // down the middle of the front
    for (const s of [-1, 1]) stroke(g, [[w / 2 + s * 34, 0], [w / 2 + s * 34, h - 86]], '#b98d52', 3);
    for (let y = 26; y < h - 100; y += 46) {
      for (const s of [-1, 1]) leaf(g, w / 2, y + 22, 27, -Math.PI / 2 + s * 0.85, '#c39a5d');
      flower(g, w / 2, y, 11, ['#d9b77c', '#f1ddb4', '#a67c45'], y);
    }
  }],
  nightSleeve: [512, 512, (g, w, h) => {
    plain(g, w, h, '#201e23');
    folds(g, w, h, 18, 0.08);
    goldBorder(g, w, h, 104);
  }],

  // the first dress of every girl: small flowers on dusty rose
  posy: [1536, 512, (g, w, h) => posies(g, w, h, 150)],
  posyTop: [1024, 512, (g, w, h) => posies(g, w, h, 90)],
  posySleeve: [512, 256, (g, w, h) => posies(g, w, h, 26)],

  // the first sweater of every boy
  jersey: [16, 512, (g, w, h) => {
    plain(g, w, h, '#3d7f69');
    plainBand(g, w, h * 0.28, h * 0.12, '#f4ecdc');
    plainBand(g, w, h * 0.22, h * 0.03, '#f4ecdc');
  }],

  // the black shirt and trousers with thin stripes
  pinstripe: [1024, 64, (g, w, h) => {
    plain(g, w, h, '#1d1c1f');
    for (let x = 6; x < w; x += 16) stroke(g, [[x, -5], [x, h + 5]], x % 32 < 16 ? '#5b5a60' : '#434248', 2);
  }],
  pinstripeNarrow: [320, 64, (g, w, h) => {
    plain(g, w, h, '#1d1c1f');
    for (let x = 6; x < w; x += 16) stroke(g, [[x, -5], [x, h + 5]], x % 32 < 16 ? '#5b5a60' : '#434248', 2);
  }],

  // the thick sweater
  cables: [1536, 640, (g, w, h) => {
    const columns = [];
    for (const m of [0, 0.5, 1]) columns.push(['braid', w * m, 120], ...[-1, 1].flatMap((s) => [['branch', w * m + s * 128, 56], ['branch', w * m + s * 208, 56], ['braid', w * m + s * 300, 80]]));
    knit(g, w, h, columns, SAGE);
  }, { bump: 2.5 }],
  cablesSleeve: [512, 512, (g, w, h) => knit(g, w, h, [0, 0.25, 0.5, 0.75, 1].flatMap((m, i) => [[i % 2 ? 'braid' : 'branch', w * m, 60]]), SAGE), { bump: 2.5 }],
  rib: [512, 32, (g, w, h) => {
    plain(g, w, h, SAGE[1]);
    for (let x = 0; x < w; x += 10) {
      g.fillStyle = SAGE[0];
      g.fillRect(x, 0, 4, h);
      g.fillStyle = SAGE[2];
      g.fillRect(x + 6, 0, 2, h);
    }
  }, { bump: 2 }],

  // small red and white checks; twice as many as the canvas shows
  checks: [512, 512, (g, w, h) => {
    plain(g, w, h, '#f8f3ee');
    const s = 16;
    for (let y = 0; y < h / s; y++)
      for (let x = 0; x < w / s; x++) {
        if (x % 2 && y % 2) continue;
        g.fillStyle = x % 2 || y % 2 ? '#e29aa0' : '#bf2f3d';
        g.fillRect(x * s, y * s, s, s);
      }
  }, { repeat: [3, 3] }],

  // gold that one can see through
  tiara: [1024, 256, (g, w, h) => {
    const [gold, deep, light] = ['#eab845', '#c98f27', '#ffe6a6'];
    const top = (x) => h - 34 - (h - 52) * (0.2 + 0.8 * Math.max(0, Math.cos((x / w - 0.5) * Math.PI * 1.02)) ** 1.6);
    const dot = (x, y, r, c) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    };
    const loop = (x, y, r, c, wide) => {
      g.strokeStyle = c;
      g.lineWidth = wide;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.stroke();
    };
    // rows of small golden rings, as many as fit under the edge
    for (let row = 0; row < 5; row++)
      for (let x = 20 + (row % 2) * 25; x < w; x += 50) {
        const y = h - 50 - row * 42;
        if (y - 16 < top(x)) continue;
        loop(x, y, 20, row % 2 ? gold : '#dda536', 6);
        dot(x, y, 6, light);
      }
    // the edge: arches with a pearl on each
    const N = 17;
    for (let i = 0; i < N; i++) {
      const [x0, x1] = [(i / N) * w, ((i + 1) / N) * w];
      const x = (x0 + x1) / 2;
      const y = top(x);
      g.strokeStyle = gold;
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(x0, top(x0) + 22);
      g.quadraticCurveTo(x, y - 16, x1, top(x1) + 22);
      g.stroke();
      dot(x, y, 9, light);
    }
    // the middle: a drop with leaves
    for (const s of [-1, 1]) for (const k of [0.5, 1, 1.5]) leaf(g, w / 2, h * 0.62, 70, -Math.PI / 2 + s * k, gold, 0.24);
    dot(w / 2, h * 0.55, 20, deep);
    dot(w / 2, h * 0.55, 13, light);
    plainBand(g, w, h - 32, 32, deep);
    for (let x = 12; x < w; x += 24) dot(x, h - 16, 8, light);
  }, { cut: true, shine: true }],
  // quilted gold leather
  quilt: [512, 256, (g, w, h) => {
    plain(g, w, h, '#d9a63f');
    const s = 42;
    for (let k = -h; k < w + h; k += s) for (const d of [-1, 1]) {
      const line = (dx) => [[k + dx + (d < 0 ? h : 0), 0], [k + dx + (d < 0 ? 0 : h), h]];
      stroke(g, line(3), '#f6d684', 4);
      stroke(g, line(0), '#96691c', 4);
    }
  }, { shine: true, bump: 2 }],
  // fine strands, light and dark, over the color of the hair
  strands: [256, 32, (g, w, h) => {
    plain(g, w, h, '#eeeeee');
    const r = dice(41);
    for (let x = 0; x < w; x += 2) {
      const c = Math.round(222 + 33 * (0.5 + 0.5 * Math.sin((x / w) * TAU * 6)) * r());
      g.fillStyle = `rgb(${c},${c},${c})`;
      g.fillRect(x, 0, 2, h);
    }
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.12})`;
      g.fillRect(r() * w, 0, 1 + r() * 2, h);
    }
  }, { repeat: [1, 1], strands: true }],
  sheerBlue: [64, 64, (g, w, h) => plain(g, w, h, 'rgba(208,228,250,.6)'), { sheer: true }],
  // thin cloth: what is behind it shows through
  sheer: [64, 64, (g, w, h) => plain(g, w, h, 'rgba(250,222,221,.72)'), { sheer: true }],
  // ---- the collection of 2026-12-29 (collection.js). A top is 1024 x 512: the front is at x = 512, about 560 dots for one unit of cloth
  varsity: [1024, 512, (g, w, h) => {
    plain(g, w, h, '#1f6b4a');
    folds(g, w, h, 26, 0.06);
    stroke(g, [[w / 2, 0], [w / 2, h]], '#174f37', 5);
    for (let y = 70; y < h; y += 72) disc(g, w / 2, y, 8, '#f4ecdc');
    write(g, 'م', w / 2 + 88, 150, 120, '#f4ecdc', '#c9962f');
    for (const s of [-1, 1]) stroke(g, [[w / 2 + s * 78, 330], [w / 2 + s * 118, 425]], '#f4ecdc', 12);
    write(g, 'مدينتنا', 0, 215, 74, '#f4ecdc', '#c9962f');
    write(g, 'مدينتنا', w, 215, 74, '#f4ecdc', '#c9962f');
  }],
  ribStripes: [16, 64, (g, w, h) => {
    plain(g, w, h, '#1f6b4a');
    for (const y of [0.22, 0.6]) plainBand(g, w, h * y, h * 0.18, '#f4ecdc');
  }],
  denim: [1024, 512, (g, w, h) => {
    jeans(g, w, h, '#4c74a3');
    stroke(g, [[w / 2, 0], [w / 2, h]], '#365782', 26);
    for (const d of [-13, 13]) dashes(g, [[w / 2 + d, 0], [w / 2 + d, h]]);
    for (let y = 48; y < h; y += 62) disc(g, w / 2, y, 7, '#d9a45a');
    for (const s of [-1, 1]) {
      const x = w / 2 + s * 82;
      stroke(g, [[x - 40, 165], [x + 40, 165], [x + 40, 200], [x, 222], [x - 40, 200], [x - 40, 165]], '#365782', 5);
      dashes(g, [[x - 34, 172], [x + 34, 172], [x + 34, 197], [x, 214], [x - 34, 197], [x - 34, 172]]);
      disc(g, x, 204, 5, '#d9a45a');
      for (const d of [-24, 24]) dashes(g, [[x + d, 224], [x + d * 0.4, h]]);
      dashes(g, [[x + s * 120, 0], [x + s * 90, h]]);
    }
    for (const y of [130, h - 12]) dashes(g, [[0, y], [w, y]]);
  }],
  denimPlain: [512, 256, (g, w, h) => {
    jeans(g, w, h, '#4c74a3');
    dashes(g, [[w / 2, 0], [w / 2, h]]);
    dashes(g, [[0, h - 16], [w, h - 16]]);
  }],
  darkJeans: [256, 256, (g, w, h) => {
    jeans(g, w, h, '#33435f');
    for (const x of [64, 192]) dashes(g, [[x, 0], [x, h]]);
    dashes(g, [[0, h - 14], [w, h - 14]]);
  }],
  track: [1024, 512, (g, w, h) => {
    plain(g, w, h, '#16805a');
    folds(g, w, h, 30, 0.06);
    // white over the shoulders, with a thin line below
    const shoulder = (x) => 128 + 40 * Math.abs(Math.sin((x / w) * TAU));
    g.fillStyle = '#f7f6f1';
    g.beginPath();
    g.moveTo(0, 0);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, shoulder(x));
    g.lineTo(w, 0);
    g.fill();
    stroke(g, Array.from({ length: 65 }, (_, i) => [i * 16, shoulder(i * 16) + 16]), '#f7f6f1', 5);
    stroke(g, [[w / 2, 0], [w / 2, h]], '#e8e6df', 8);
    dashes(g, [[w / 2, 0], [w / 2, h]], '#7d8a86', 5, [3, 4]);
    disc(g, w / 2 + 92, 190, 17, '#e0a92e');
    write(g, 'م', w / 2 + 92, 184, 24, '#fffaf0');
    for (const s of [-1, 1]) stroke(g, [[w / 2 + s * 90, 350], [w / 2 + s * 118, 440]], '#0e5c40', 7);
  }],
  trackSleeve: [512, 256, (g, w, h) => {
    plain(g, w, h, '#16805a');
    for (const x of [0.25, 0.75]) for (const d of [-22, 0, 22]) stroke(g, [[w * x + d, 0], [w * x + d, h]], '#f7f6f1', 10);
  }],
  scrubs: [1024, 512, (g, w, h) => {
    plain(g, w, h, '#2f8f94');
    folds(g, w, h, 30, 0.07);
    stroke(g, [[w / 2 - 52, 0], [w / 2, 118], [w / 2 + 52, 0]], '#1f6d72', 9);
  }],
  pilotShirt: [1024, 512, (g, w, h) => {
    shirt(g, w, h, '#fbfaf6');
    for (const s of [-1, 1]) pocket(g, w / 2 + s * 90, 168, 66, 76, '#d5d0c4');
    // the wings
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) leaf(g, w / 2 + 90, 146 + k * 4, 40 - k * 7, s > 0 ? -0.12 : Math.PI + 0.12, k % 2 ? '#b9831f' : '#e0a92e', 0.16);
    disc(g, w / 2 + 90, 148, 9, '#e0a92e');
  }],
  chef: [1024, 512, (g, w, h) => {
    plain(g, w, h, '#fcfbf7');
    folds(g, w, h, 30, 0.04);
    stroke(g, [[w / 2 - 62, 0], [w / 2 - 50, h]], '#cfcabd', 5);
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) disc(g, w / 2 + s * 44, 120 + k * 66, 9, '#23211f');
    write(g, 'الشيف', w / 2 + 118, 160, 26, '#b3242c');
  }],
  space: [1024, 512, (g, w, h) => {
    plain(g, w, h, '#f3f2ee');
    folds(g, w, h, 34, 0.07);
    for (const y of [150, 300, 440]) stroke(g, [[0, y], [w, y]], '#c9c8c3', 5);
    for (const s of [-1, 1]) stroke(g, [[w / 2 + s * 130, 0], [w / 2 + s * 130, h]], '#e2702b', 14);
    // the box with lights on the chest
    g.fillStyle = '#c4c9d0';
    g.fillRect(w / 2 - 78, 180, 156, 104);
    g.fillStyle = '#39424f';
    g.fillRect(w / 2 - 66, 194, 78, 42);
    ['#e2483d', '#e0a92e', '#3f9e64'].forEach((c, i) => disc(g, w / 2 + 34 + i * 16, 212, 6.5, c));
    for (let i = 0; i < 4; i++) disc(g, w / 2 - 54 + i * 36, 262, 9, i % 2 ? '#2c62a8' : '#7c8592');
    g.fillStyle = '#1f7a54';
    g.fillRect(w / 2 + 92, 120, 54, 34);
    write(g, 'مدينتنا', w / 2 + 119, 137, 17, '#fffaf0');
  }],
  spaceSleeve: [256, 256, (g, w, h) => {
    plain(g, w, h, '#f3f2ee');
    for (const y of [70, 130, 190]) stroke(g, [[0, y], [w, y]], '#c9c8c3', 5);
    plainBand(g, w, 34, 14, '#e2702b');
  }],
  polo: [1024, 512, (g, w, h) => {
    plain(g, w, h, '#1f3f6e');
    folds(g, w, h, 26, 0.06);
    plainBand(g, w, 200, 46, '#f4efe2');
    plainBand(g, w, 256, 12, '#c23b34');
    g.fillStyle = '#183258';
    g.fillRect(w / 2 - 17, 0, 34, 142);
    for (const y of [66, 104]) disc(g, w / 2, y, 6, '#f4efe2');
  }],
  palms: [1024, 512, (g, w, h) => {
    plain(g, w, h, '#187c86');
    const r = dice(33);
    for (let row = 0; row < 5; row++) for (let i = 0; i < 9; i++) {
      const [x, y] = [((i + (row % 2) / 2 + r() * 0.2) / 9) * w, (row + 0.4) * (h / 5)];
      if ((i + row) % 2) flower(g, x, y, 27, ['#f6ead0', '#f7b7a0', '#e2483d'], r() * 6);
      else for (let k = 0; k < 7; k++) leaf(g, x, y, 46, r() + (k / 7) * TAU, k % 2 ? '#7cc08a' : '#3fa06d', 0.2);
    }
    stroke(g, [[w / 2, 0], [w / 2, h]], '#0f5d65', 4);
    for (let y = 120; y < h; y += 80) disc(g, w / 2, y, 6, '#f6ead0');
  }],
  palmsSleeve: [512, 256, (g, w, h) => {
    plain(g, w, h, '#187c86');
    for (let i = 0; i < 6; i++) flower(g, ((i + 0.5) / 6) * w, i % 2 ? 80 : 180, 30, ['#f6ead0', '#f7b7a0', '#e2483d'], i);
  }],
  linen: [1024, 512, (g, w, h) => {
    shirt(g, w, h, '#a9bfa0');
    const r = dice(8);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '60,80,50'},.09)`;
      if (i % 2) g.fillRect(r() * w, r() * h, 2, 40);
      else g.fillRect(r() * w, r() * h, 40, 2);
    }
    pocket(g, w / 2 + 88, 170, 66, 74, '#8aa180');
  }],
  vest: [1024, 512, (g, w, h) => {
    tweed(g, w, h, '#6d6a66', '#8d8983', '#555250');
    stroke(g, [[w / 2, 0], [w / 2, h]], '#3f3c3a', 4);
    for (let y = 250; y < h; y += 58) disc(g, w / 2 - 10, y, 8, '#2a2726');
    for (const s of [-1, 1]) stroke(g, [[w / 2 + s * 66, 390], [w / 2 + s * 130, 372]], '#3f3c3a', 9);
    stroke(g, [[w / 2 + 10, 330], [w / 2 + 50, 372], [w / 2 + 96, 384]], '#e0a92e', 5); // the chain of the watch
  }],
  tweed: [256, 256, (g, w, h) => tweed(g, w, h, '#6d6a66', '#8d8983', '#555250')],
  qumbaz: [1024, 768, (g, w, h) => {
    plain(g, w, h, '#efe3c8');
    for (let x = 0; x < w; x += 32) {
      stroke(g, [[x + 6, 0], [x + 6, h]], '#8a2f33', 7);
      stroke(g, [[x + 16, 0], [x + 16, h]], '#c9962f', 3);
      stroke(g, [[x + 24, 0], [x + 24, h]], '#3b5a4a', 4);
    }
    // one side lies over the other
    stroke(g, [[w / 2 - 44, 0], [w / 2 + 46, 210], [w / 2 + 62, h]], '#6d2226', 11);
  }],
  qumbazSleeve: [256, 256, (g, w, h) => {
    plain(g, w, h, '#efe3c8');
    for (let x = 0; x < w; x += 32) {
      stroke(g, [[x + 6, 0], [x + 6, h]], '#8a2f33', 7);
      stroke(g, [[x + 16, 0], [x + 16, h]], '#c9962f', 3);
      stroke(g, [[x + 24, 0], [x + 24, h]], '#3b5a4a', 4);
    }
    plainBand(g, w, h - 18, 18, '#6d2226');
  }],
  silver: [512, 1024, (g, w, h) => {
    plain(g, w, h, '#8b8e94');
    folds(g, w, h, 24, 0.07);
    g.fillStyle = '#73767d';
    g.fillRect(w / 2 - 12, 0, 24, 300);
    for (const s of [-1, 1]) dashes(g, [[w / 2 + s * 15, 0], [w / 2 + s * 15, 306]], '#d6d8dc', 3, [5, 4]);
    for (let y = 60; y < 290; y += 28) leaf(g, w / 2, y + 12, 18, -Math.PI / 2, '#d6d8dc', 0.4);
  }],

  // ---- girls
  ball: [1536, 768, (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h);
    s.addColorStop(0, '#6f9fd8');
    s.addColorStop(1, '#cfe3f8');
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
    folds(g, w, h, 60, 0.13);
    const r = dice(12);
    for (let i = 0; i < 1500; i++) {
      const y = Math.pow(r(), 0.7) * h;
      disc(g, r() * w, y, 1 + r() * 2.6, r() > 0.3 ? 'rgba(255,255,255,.9)' : 'rgba(238,205,130,.95)');
    }
    for (let i = 0; i < 22; i++) for (let k = 0; k < 3; k++) star(g, ((i + 0.5 + (k % 2) / 2) / 22) * w, h - 40 - k * 105, 21 - k * 4, k % 2 ? '#fff6dc' : '#ffffff');
  }],
  ballTop: [1024, 512, (g, w, h) => {
    plain(g, w, h, '#5f91cf');
    folds(g, w, h, 30, 0.09);
    for (const s of [-1, 1]) for (let k = 0; k < 8; k++) leaf(g, w / 2 + s * (6 + k * 13), h - 30 - k * 44, 48, -Math.PI / 2 + s * 0.6, k % 2 ? '#ffffff' : '#e8d3a0', 0.26);
    const r = dice(5);
    for (let i = 0; i < 420; i++) disc(g, r() * w, r() * h, 1 + r() * 2, 'rgba(255,255,255,.85)');
    star(g, w / 2, 250, 26, '#fff6dc');
  }],
  ballSleeve: [512, 256, (g, w, h) => {
    plain(g, w, h, '#a9c8ec');
    folds(g, w, h, 18, 0.13);
    const r = dice(6);
    for (let i = 0; i < 160; i++) disc(g, r() * w, r() * h, 1.5 + r() * 2, 'rgba(255,255,255,.9)');
  }],
  kaftan: [1536, 1024, (g, w, h) => {
    plain(g, w, h, '#0f6048');
    folds(g, w, h, 60, 0.11);
    goldBorder(g, w, h, 104);
    for (const s of [-1, 1]) {
      stroke(g, [[w / 2 + s * 56, 0], [w / 2 + s * 56, h - 104]], '#d9b15c', 7);
      stroke(g, [[w / 2 + s * 44, 0], [w / 2 + s * 44, h - 104]], '#a67c45', 3);
    }
    for (let y = 40; y < h - 120; y += 62) {
      for (const s of [-1, 1]) for (const k of [0.5, 1.2]) leaf(g, w / 2, y + 24, 38, -Math.PI / 2 + s * k, k < 1 ? '#e8c77c' : '#c39a5d', 0.3);
      flower(g, w / 2, y, 14, ['#e8c77c', '#fff1c4', '#a67c45'], y);
    }
    for (let row = 0; row < 4; row++) for (let i = 0; i < 12; i++) {
      const x = ((i + (row % 2) / 2) / 12) * w;
      if (Math.abs(x - w / 2) > 100) flower(g, x, 330 + row * 150, 15, ['#c39a5d', '#e8c77c', '#0f6048'], row);
    }
  }],
  kaftanSleeve: [512, 512, (g, w, h) => {
    plain(g, w, h, '#0f6048');
    folds(g, w, h, 20, 0.1);
    goldBorder(g, w, h, 130);
  }],
  plaid: [1024, 256, (g, w, h) => {
    plain(g, w, h, '#7a2433');
    g.globalAlpha = 0.55;
    for (let x = 0; x < w; x += 64) for (const [d, wide, c] of [[0, 22, '#2b1a2b'], [36, 6, '#e8c77c']]) {
      g.fillStyle = c;
      g.fillRect(x + d, 0, wide, h);
      if (x < h) g.fillRect(0, x + d, w, wide);
    }
    g.globalAlpha = 1;
  }],
  overall: [1024, 512, (g, w, h) => {
    // white and rose stripes; the bib is sewn on top
    plain(g, w, h, '#fffaf4');
    for (let y = 20; y < h; y += 50) plainBand(g, w, y, 20, '#e58ea5');
  }],
  overallSleeve: [64, 256, (g, w, h) => {
    plain(g, w, h, '#fffaf4');
    for (let y = 12; y < h; y += 40) plainBand(g, w, y, 16, '#e58ea5');
  }],
  daisies: [1536, 512, (g, w, h) => daisies(g, w, h, 130)],
  daisiesTop: [1024, 512, (g, w, h) => daisies(g, w, h, 70)],
  daisiesSleeve: [512, 256, (g, w, h) => daisies(g, w, h, 20)],
  lilac: [1536, 768, (g, w, h) => {
    plain(g, w, h, '#c3aee0');
    folds(g, w, h, 60, 0.09);
    for (const y of [0.32, 0.64]) {
      plainBand(g, w, h * y - 12, 12, 'rgba(90,60,130,.28)');
      plainBand(g, w, h * y, 6, '#efe5fb');
    }
    for (let x = 0; x < w; x += 48) flower(g, x + 24, h - 26, 17, ['#efe5fb', '#ffffff', '#e8c77c'], x);
  }],
  lilacTop: [1024, 512, (g, w, h) => {
    plain(g, w, h, '#c3aee0');
    for (let x = 0; x < w; x += 22) stroke(g, [[x, 0], [x, h]], 'rgba(90,60,130,.16)', 4);
    for (const s of [-1, 1]) for (let k = 0; k < 6; k++) flower(g, w / 2 + s * (22 + k * 19), 120 + Math.abs(k - 5) * 8, 13, ['#efe5fb', '#ffffff', '#e8c77c'], k);
  }],
  lilacSleeve: [512, 256, (g, w, h) => {
    plain(g, w, h, '#c3aee0');
    folds(g, w, h, 18, 0.12);
  }],
  sand: [1536, 1024, (g, w, h) => {
    plain(g, w, h, '#c9ad88');
    folds(g, w, h, 60, 0.08);
    // thin embroidery at both edges of the opening and along the hem
    for (const x of [0, w]) for (const d of [16, 74]) stroke(g, [[Math.abs(x - d), 0], [Math.abs(x - d), h]], '#8d6a42', 4);
    for (const x of [45, w - 45]) for (let y = 20; y < h; y += 48) {
      for (const s of [-1, 1]) leaf(g, x, y + 20, 25, -Math.PI / 2 + s * 0.8, '#8d6a42', 0.3);
      flower(g, x, y, 10, ['#fff3dc', '#f3dfba', '#8d6a42'], y);
    }
    for (const y of [h - 14, h - 60]) stroke(g, [[0, y], [w, y]], '#8d6a42', 4);
    for (let x = 24; x < w; x += 48) flower(g, x, h - 37, 13, ['#fff3dc', '#f3dfba', '#8d6a42'], x);
  }],
  satin: [1536, 768, (g, w, h) => {
    plain(g, w, h, '#9c1730');
    folds(g, w, h, 50, 0.17);
    folds(g, w, h, 20, 0.1, 9);
  }, { shine: true }],
  satinGreen: [512, 512, (g, w, h) => {
    plain(g, w, h, '#1d6a52');
    folds(g, w, h, 22, 0.13);
  }],
  cords: [512, 32, (g, w, h) => {
    plain(g, w, h, '#e9dcc4');
    for (let x = 0; x < w; x += 16) {
      g.fillStyle = '#cdbb9a';
      g.fillRect(x, 0, 6, h);
    }
  }, { bump: 2 }],
  // winter.js: a red pullover with snowflakes, and the dress of the snow queen
  nordic: [1024, 512, (g, w, h) => nordic(g, w, h, 16)],
  nordicSleeve: [256, 512, (g, w, h) => nordic(g, w, h, 4)],
  frost: [1536, 1024, (g, w, h) => frost(g, w, h, 46, 0)],
  frostTop: [1024, 512, (g, w, h) => frost(g, w, h, 14, 0.62)],
  frostSleeve: [512, 512, (g, w, h) => frost(g, w, h, 7, 0.45)],
  straw: [256, 256, (g, w, h) => {
    plain(g, w, h, '#e6c98f');
    for (let y = 0; y < h; y += 12) for (let x = (y / 12) % 2 ? 0 : 8; x < w; x += 16) {
      g.fillStyle = x % 32 < 16 ? '#cfa965' : '#f3deb0';
      g.fillRect(x, y, 9, 8);
    }
  }, { repeat: [3, 1] }],
  football: [512, 256, (g, w, h) => {
    plain(g, w, h, '#fbfaf6');
    // black fields as on the old balls
    for (const [y, n, d] of [[0, 1, 0], [0.33, 5, 0], [0.67, 5, 0.5], [1, 1, 0]]) for (let i = 0; i < n; i++) {
      const at = ((i + 0.25 + d) / n) * w;
      const wide = n === 1 ? w : 38;
      g.fillStyle = '#1a1a1d';
      g.beginPath();
      for (let k = 0; k < 5; k++) g.lineTo((at + Math.cos((k / 5) * TAU + (d ? 0.3 : -0.3)) * wide) % (w + 40), y * h + Math.sin((k / 5) * TAU + (d ? 0.3 : -0.3)) * 32);
      g.fill();
      if (n > 1) for (let k = 0; k < 5; k++) stroke(g, [[at, y * h], [at + Math.cos((k / 5) * TAU + (d ? 0.3 : -0.3)) * 74, y * h + Math.sin((k / 5) * TAU + (d ? 0.3 : -0.3)) * 60]], '#5b5b60', 3);
    }
  }],
};
// a snowflake with six arms
function flake(g, x, y, r, color, width = r * 0.13) {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + TAU / 12;
    const at = (far, turn = 0) => [x + Math.cos(a + turn) * r * far, y + Math.sin(a + turn) * r * far];
    stroke(g, [[x, y], at(1)], color, width);
    for (const [k, out] of [[0.45, 0.72], [0.68, 0.95]]) stroke(g, [at(out, 0.36), at(k), at(out, -0.36)], color, width * 0.8);
  }
}
function nordic(g, w, h, n) {
  const [RED, WHITE] = ['#c3202b', '#f7f0e2'];
  plain(g, w, h, RED);
  const step = w / n;
  const small = (y, d = 0) => {
    for (let x = step / 4 + d; x < w; x += step / 2) g.fillRect(x - 5, y - 5, 10, 10);
  };
  const zigzag = (y, high) => stroke(g, Array.from({ length: n * 2 + 1 }, (_, i) => [(i * step) / 2, y + (i % 2 ? -high : high)]), WHITE, 8);
  plainBand(g, w, h * 0.34, h * 0.21, WHITE);
  for (let x = step / 2; x < w; x += step) flake(g, x, h * 0.445, step * 0.46, RED, 5);
  g.fillStyle = WHITE;
  for (const y of [0.3, 0.59]) small(h * y);
  zigzag(h * 0.245, 9);
  zigzag(h * 0.645, 9);
  for (let y = 0.74, k = 0; y < 1; y += 0.09, k++) small(h * y, k % 2 ? step / 4 : 0);
  for (let y = 0.17, k = 0; y > 0; y -= 0.09, k++) small(h * y, k % 2 ? step / 4 : 0);
  // stitches
  for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) {
    g.fillStyle = 'rgba(60,0,10,.13)';
    g.fillRect(x, y + ((x / 8) % 2) * 4, 3, 5);
  }
}
// white at the top, blue as ice at the bottom, with snowflakes; from: how deep the blue begins
function frost(g, w, h, n, from) {
  const s = g.createLinearGradient(0, 0, 0, h);
  s.addColorStop(0, from ? '#f4f9fd' : '#8fc4e8');
  s.addColorStop(1, from ? '#8fc4e8' : '#2f78b8');
  g.fillStyle = s;
  g.fillRect(0, 0, w, h);
  folds(g, w, h, Math.round(w / 28), 0.1);
  const r = dice(11);
  for (let i = 0; i < n; i++) flake(g, ((i + 0.5) / n) * w, h * (0.12 + 0.76 * ((i * 0.618) % 1)), 18 + r() * 26, 'rgba(255,255,255,.94)');
  for (let i = 0; i < n * 9; i++) disc(g, r() * w, r() * h, 1.5 + r() * 2.5, 'rgba(255,255,255,.85)');
}
function plainBand(g, w, y, h, color) {
  g.fillStyle = color;
  g.fillRect(0, y, w, h);
}

const made = new Map();
// the material for a print; extra: prints that are not in the list, such as faces
export function material(name, extra) {
  if (made.has(name)) return made.get(name);
  const [w, h, draw, { bump, repeat, cut, shine, sheer, decal, strands } = {}] = extra || PRINTS[name];
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: w, height: h });
  draw(canvas.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  if (repeat) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(...repeat);
  }
  const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: shine ? 0.34 : 0.85, metalness: shine ? 0.3 : 0 });
  if (bump) Object.assign(m, { bumpMap: map, bumpScale: bump });
  if (strands) Object.assign(m, { vertexColors: true, roughness: 0.58, bumpMap: map, bumpScale: 1.2 });
  if (cut) m.alphaTest = 0.4;
  if (sheer) Object.assign(m, { emissive: new THREE.Color('#6b5553'), emissiveMap: map }); // light shines through it
  if (sheer || decal) Object.assign(m, { transparent: true, depthWrite: false });
  if (decal) Object.assign(m, { side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.userData.noShadow = !!(sheer || decal);
  made.set(name, m);
  return m;
}
