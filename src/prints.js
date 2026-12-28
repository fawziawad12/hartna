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
  // thin cloth: what is behind it shows through
  sheer: [64, 64, (g, w, h) => plain(g, w, h, 'rgba(250,222,221,.72)'), { sheer: true }],
};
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
