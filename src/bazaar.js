import * as THREE from 'three';
import { Batch } from './batch.js';
import { Signs, GOLD, ltr } from './signs.js';
import { mat, B, R, S, SOUQ_Z } from './city.js';
import { mulberry32, pick } from './rng.js';
import { Building, G, shade } from './mall.js';

// The stall market (سوق البسطات): an old popular souq under high open tents, in front of the city's western
// gate. A wide open street runs straight to the gate, and the tents stand in order on its right and left.
// The market has a low wall of its own with gates. Inside: crowded rows, narrow alleys and odds and ends
// everywhere. Every stall anybody buys stands here, whether they live in a house or an apartment.
export const BAZAAR_BLOCKS = [0, 1, 2, 3].flatMap((i) => [-2, -1, 1, 2].map((j) => [i, j])); // 4 along the street, 2 deep on both sides
const FRONT = -R - 12; // the market begins here; a free place stays before the city gate
const STREET = 14; // width of the street
const off = (j) => Math.sign(j) * (STREET / 2 + B / 2 + (Math.abs(j) - 1) * S); // from the middle of the street to the middle of a block
const posOf = ([i, j]) => ({ x: FRONT - (i + 0.5) * S, z: SOUQ_Z + off(j) });
const HEART = [1, 1]; // a little square with tea tables under the biggest tent instead of alleys
export const BAZAAR_POS = { x: FRONT - 2 * S, z: SOUQ_Z };
// its lanes: the street to the gate, those behind each row of tents, and those between the tents
export const BAZAAR_LANES = { xs: [-1.5, -S, -2 * S, -3 * S, -4 * S + 1.5].map((x) => FRONT + x), zs: [-off(2) - B / 2 - 1.6, -off(1) - S / 2, 0, off(1) + S / 2, off(2) + B / 2 + 1.6].map((z) => SOUQ_Z + z) };
// the ground, up to the city wall, and the market's own wall on it (x0..FRONT)
const DEPTH = off(2) + B / 2 + 4;
export const BAZAAR_AREA = { x0: FRONT - 4 * S, x1: -R - 2.2, z0: SOUQ_Z - DEPTH, z1: SOUQ_Z + DEPTH };
const EAVES = 14.5; // the edge of the tents, far above the stalls so that the market can be seen from outside
const DETAIL = 105; // from further away the goods, signs and odds and ends are not drawn

// ---- The places ---------------------------------------------------------------
// The rows of one block, seen from its middle: [x, z, yaw]. Two rows on each side stand back to back: one
// sells to the street, one to the wide alley in the middle.
const BIG = 1.5; // the stalls are as big as little stores
const row = (n, z, yaw, shift = 0) => Array.from({ length: n }, (_, k) => [(k - (n - 1) / 2) * 4.06 + shift, z, yaw]);
const ROWS = [...row(5, 8.4, 0), ...row(5, 5.4, Math.PI), ...row(5, -5.4, 0), ...row(5, -8.4, Math.PI)];
const SQUARE = [0, 1, 2, 3].flatMap((q) => row(4, 8.4, 0, -1.2).map(([x, z]) => {
  const a = (q * Math.PI) / 2;
  return [x * Math.cos(a) + z * Math.sin(a), z * Math.cos(a) - x * Math.sin(a), a];
}));

// Place n is PLACES[n - 1]; `heaps` are the spots left to odds and ends. Places are taken from the
// tea square outwards, in the order people buy.
export const PLACES = [];
const heaps = [];
BAZAAR_BLOCKS.forEach(([i, j], block) => {
  const rng = mulberry32(900 + block);
  const heart = i === HEART[0] && j === HEART[1];
  const [at, middle] = [posOf([i, j]), posOf(HEART)];
  // the rows run along the street, so the first one sells to the people walking to the gate
  for (const [x, z, yaw] of heart ? SQUARE : ROWS) {
    const place = { block, x: x + (rng() - 0.5) * 0.12, z: z + (rng() - 0.5) * 0.24, yaw: yaw + (rng() - 0.5) * 0.14, tall: 0.94 + rng() * 0.16 };
    place.d = Math.hypot(at.x + x - middle.x, at.z + z - middle.z);
    (!heart && rng() < 0.08 ? heaps : PLACES).push(place);
  }
});
PLACES.sort((p, q) => p.d - q.d);
PLACES.forEach((p, k) => (p.n = k + 1));

// ---- What the stalls sell --------------------------------------------------------
const lump = new THREE.IcosahedronGeometry(1, 0);
const ball = new THREE.IcosahedronGeometry(1, 1);
const cone = new THREE.ConeGeometry(1, 1, 8);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 8);
const tub = new THREE.CylinderGeometry(1, 0.78, 1, 8);
const ringGeo = new THREE.TorusGeometry(1, 0.34, 5, 9);
const arc = new THREE.CylinderGeometry(1, 1, 1, 8, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI / 2);
const jar = new THREE.LatheGeometry([[0, 0], [0.55, 0], [1, 0.8], [0.8, 1.5], [0.38, 1.9], [0.55, 2.2]].map(([x, y]) => new THREE.Vector2(x, y)), 8);

// one stripe of a tent's side: from the top (0, peak, 0) down a hollow curve to the edge at z = 1, y = 0,
// and a hanging border below it
const gores = new Map();
function gore(k, stripes, peak) {
  const key = `${k}/${stripes}/${peak}`;
  if (!gores.has(key)) {
    const [a, b] = [(2 * k) / stripes - 1, (2 * (k + 1)) / stripes - 1];
    const line = [0.02, 0.18, 0.4, 0.68, 1].map((t) => [t, peak * (1 - t) ** 1.6]);
    line.push([1, -0.7]);
    const v = [];
    for (let i = 0; i + 1 < line.length; i++) {
      const [[t, y], [u, h]] = [line[i], line[i + 1]];
      v.push(a * t, y, t, a * u, h, u, b * u, h, u, a * t, y, t, b * u, h, u, b * t, y, t);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    gores.set(key, g);
  }
  return gores.get(key);
}

const NIGHT_GLOW = new THREE.Color('#7a4316');
const FABRIC = ['#c0392b', '#2e86ab', '#e67e22', '#27ae60', '#8e44ad', '#e0a81c', '#b03a5b', '#2f8f86'];
const CREAM = '#f6ead2';
const WOOD = ['#7a4b2a', '#6b4226', '#8a5a34'];
const TOP = 0.92; // height of the counter

// three slanted crates of round things
const crates = (p, colors, size = 0.13) =>
  colors.forEach((c, i) => {
    const x = (i - 1) * 0.76;
    p('solid', G.box, [x, TOP + 0.12, 0.2, 0.7, 0.2, 0.95, 0.22], '#a9763f');
    for (let k = 0; k < 6; k++) p('solid', lump, [x + ((k % 2) - 0.5) * 0.3, TOP + 0.3 - Math.floor(k / 2) * 0.065, -0.1 + Math.floor(k / 2) * 0.3, size, size, size, k, k], c);
  });
// pots, sacks or barrels standing in a row, with a heap in each
const tubs = (p, colors, tubColor, geo = cone, h = 0.3) =>
  colors.forEach((c, i) => {
    const x = (i - (colors.length - 1) / 2) * (2.2 / colors.length);
    p('solid', tub, [x, TOP + 0.14, 0.25, 0.24, 0.28, 0.24], tubColor);
    p('solid', geo, [x, TOP + 0.26 + (geo === cone ? h / 2 : 0), 0.25, 0.21, h, 0.21], c);
  });

// p(material, geometry, [x, y, z, scale..., rotation...], color); x along the counter, z to the front
const KINDS = [
  { ar: 'خضرة', goods: (p) => crates(p, ['#c8321f', '#4f8f3a', '#e8872b']) },
  { ar: 'قهوة', goods: (p) => {
    p('solid', G.box, [0, TOP + 0.05, 0.2, 2, 0.08, 0.9], '#3a2414');
    for (const x of [-0.7, 0, 0.7]) {
      p('gold', cone, [x, TOP + 0.36, 0.05, 0.22, 0.56, 0.22], GOLD);
      p('gold', lump, [x, TOP + 0.62, 0.05, 0.11, 0.13, 0.11], GOLD);
      p('gold', cone, [x + 0.24, TOP + 0.42, 0.05, 0.06, 0.34, 0.06, 0, 0, -0.9], GOLD);
      for (const q of [-0.14, 0.14]) p('solid', tub, [x + q, TOP + 0.16, 0.5, 0.08, 0.14, 0.08], '#fbf7ee');
    }
  } },
  { ar: 'سجاد', goods: (p) => {
    ['#a3282a', '#23566f', '#b5742a'].forEach((c, i) => {
      const x = (i - 1) * 0.78;
      p('solid', G.box, [x, 0.72, 0.86, 0.7, 1.3, 0.05], c);
      p('solid', G.box, [x, 0.72, 0.89, 0.46, 1.0, 0.03], CREAM);
      p('solid', G.box, [x, 0.72, 0.91, 0.3, 0.3, 0.03, 0, 0, Math.PI / 4], c);
      p('solid', cyl, [0, TOP + 0.2 + (i === 1 ? 0.28 : 0), (i - 1) * 0.3, 0.17, 2.1, 0.17, 0, 0, Math.PI / 2], c);
    });
  } },
  { ar: 'فواكه', goods: (p) => crates(p, ['#f08a1d', '#d22f2f', '#f2cb3a'], 0.15) },
  { ar: 'فوانيس', goods: (p) => {
    ['#ff7b54', '#ffd166', '#4fd1c5', '#c77dff', '#ff9f43'].forEach((c, i) => {
      const x = (i - 2) * 0.46;
      p('lantern', G.box, [x, 1.72 - (i % 2) * 0.18, 0.78, 0.2, 0.3, 0.2], c);
      p('gold', cone, [x, 1.96 - (i % 2) * 0.18, 0.78, 0.18, 0.18, 0.18], GOLD);
      if (i % 2 === 0) p('lantern', G.oct, [x, TOP + 0.22, 0.2, 0.16, 0.36, 0.16], c), p('gold', cone, [x, TOP + 0.5, 0.2, 0.2, 0.22, 0.2], GOLD);
    });
  } },
  { ar: 'كعك', goods: (p) => {
    p('solid', G.box, [0, TOP + 0.06, 0.25, 2.1, 0.08, 0.95, 0.12], '#a9763f');
    for (let k = 0; k < 8; k++) p('solid', ringGeo, [-0.78 + (k % 4) * 0.52, TOP + 0.17 - (k > 3 ? 0.06 : 0), k > 3 ? 0.5 : 0.02, 0.17, 0.17, 0.2, Math.PI / 2 + 0.12], k % 3 ? '#c98238' : '#b06a28');
  } },
  { ar: 'بهارات', goods: (p) => (tubs(p, ['#c0392b', '#e8b31c', '#7a4a22', '#6a8d2f'], '#d9c3a0', cone, 0.36), tubs((k, g, a, c) => p(k, g, [a[0], a[1] - TOP, 1.05, ...a.slice(3)], c), ['#d35400', '#8d5524', '#f1c40f'], '#cdb08a')) },
  { ar: 'ورد', goods: (p) => {
    ['#d6336c', '#f2c14e', '#ffffff', '#8e5bd0', '#e8590c'].forEach((c, i) => {
      const x = (i - 2) * 0.46;
      p('solid', tub, [x, TOP + 0.15, i % 2 ? 0.45 : 0.05, 0.18, 0.32, 0.18], '#6f8fa0');
      p('solid', lump, [x, TOP + 0.42, i % 2 ? 0.45 : 0.05, 0.24, 0.18, 0.24], '#4e8238');
      for (const [a, b, h] of [[-0.12, 0.06, 0.53], [0.12, 0.08, 0.55], [0, -0.1, 0.62]]) p('solid', lump, [x + a, TOP + h, (i % 2 ? 0.45 : 0.05) + b, 0.11, 0.1, 0.11, i, a * 9], c);
    });
  } },
  { ar: 'كتب', goods: (p) => {
    const c = ['#8b2f2f', '#234e7d', '#5d7a3a', '#c98a2b', '#5b3a6b', '#2f8f86'];
    for (let k = 0; k < 12; k++) p('solid', G.box, [-0.95 + k * 0.173, TOP + 0.24 + (k % 3) * 0.03, -0.05, 0.14, 0.42 + (k % 3) * 0.06, 0.34], c[(k * 5) % 6]);
    for (let k = 0; k < 9; k++) p('solid', G.box, [-0.7 + (k % 3) * 0.7, TOP + 0.08 + Math.floor(k / 3) * 0.1, 0.5, 0.46, 0.09, 0.34, 0, k * 0.4], c[(k * 7 + 1) % 6]);
  } },
  { ar: 'بطيخ', goods: (p) => {
    for (const [x, y, z] of [[-0.75, 0, 0], [-0.25, 0, 0.05], [0.25, 0, 0], [-0.5, 0.36, 0.02], [0, 0.36, 0.02]]) p('solid', ball, [x, TOP + 0.24 + y, z, 0.26, 0.25, 0.26], '#2f7a35');
    for (const x of [-0.6, 0.05, 0.7]) p('solid', cyl, [x, TOP + 0.18, 0.55, 0.25, 0.1, 0.25, 0.9], '#3d8b3f'), p('solid', cyl, [x, TOP + 0.2, 0.575, 0.21, 0.1, 0.21, 0.9], '#e0393e');
    p('solid', ball, [0.8, TOP + 0.24, 0, 0.26, 0.25, 0.26], '#7fb24a');
  } },
  { ar: 'أواعي', goods: (p) => {
    p('solid', G.box, [0, 1.95, 0.72, 2.3, 0.05, 0.05], '#3a2e25');
    ['#2f6b5a', '#f4f1ea', '#b5523b', '#1f3a5f', '#d4a94a'].forEach((c, i) => {
      const x = (i - 2) * 0.46;
      p('solid', G.box, [x, 1.5, 0.72, 0.3, 0.72, 0.08], c);
      p('solid', G.box, [x, 1.74, 0.72, 0.44, 0.18, 0.08], c);
      p('solid', G.box, [x, TOP + 0.1, 0.15, 0.38, 0.18, 0.5], c);
    });
  } },
  { ar: 'عصير', goods: (p) => {
    ['#f08a1d', '#c2185b', '#f2d13a', '#6aa339'].forEach((c, i) => {
      const x = (i - 1.5) * 0.54;
      p('solid', cyl, [x, TOP + 0.32, 0, 0.19, 0.56, 0.19], c);
      p('solid', cyl, [x, TOP + 0.63, 0, 0.2, 0.07, 0.2], '#fbf7ee');
      for (const q of [-0.12, 0.12]) p('solid', tub, [x + q, TOP + 0.13, 0.5, 0.08, 0.22, 0.08], c);
    });
  } },
  { ar: 'فخار', goods: (p) => {
    [['#b5633a', 0.26], ['#c98455', 0.2], ['#2f8f86', 0.24], ['#9c4f2c', 0.18]].forEach(([c, s], i) => p('solid', jar, [(i - 1.5) * 0.55, TOP + 0.03, 0.1, s, s * 1.15, s], c));
    for (const [x, s, c] of [[-0.85, 0.32, '#a8572f'], [0.85, 0.36, '#c07a4a']]) p('solid', jar, [x, 0.06, 1.15, s, s, s], c);
  } },
  { ar: 'كنافة', goods: (p) => {
    for (const x of [-0.58, 0.58]) {
      p('gold', G.cyl, [x, TOP + 0.08, 0.2, 0.52, 0.08, 0.52], GOLD);
      p('solid', G.cyl, [x, TOP + 0.13, 0.2, 0.46, 0.08, 0.46], '#e8791c');
      for (let k = 0; k < 4; k++) p('solid', lump, [x + Math.cos(k * 1.57) * 0.22, TOP + 0.19, 0.2 + Math.sin(k * 1.57) * 0.22, 0.07, 0.04, 0.07], '#7fa33c');
    }
  } },
  { ar: 'ألعاب', goods: (p) => {
    [['#e63946', -0.85, 2.95], ['#ffd166', -1.1, 3.35], ['#3a86ff', -0.72, 3.6]].forEach(([c, x, y]) => {
      p('solid', ball, [x, y, 0.95, 0.24, 0.29, 0.24], c);
      p('solid', G.box, [(x - 0.9) / 2, (TOP + y) / 2, 0.95, 0.02, y - TOP - 0.2, 0.02, 0, 0, (-0.9 - x) * 0.4], '#fbf7ee');
    });
    ['#e63946', '#3a86ff', '#2a9d8f', '#ffd166'].forEach((c, i) => {
      p('solid', G.box, [(i - 1.5) * 0.52, TOP + 0.17, 0.05, 0.3, 0.3, 0.3, 0, i], c);
      p('solid', ball, [(i - 1.5) * 0.52, TOP + 0.17, 0.52, 0.15, 0.15, 0.15], ['#ffd166', '#e63946', '#f4f1ea', '#8e44ad'][i]);
    });
  } },
  { ar: 'زيتون', goods: (p) => (tubs(p, ['#6b7d2a', '#2e2430', '#8a9a3c', '#a33a2a'], '#8a5a34', lump, 0.12), [-0.8, 0, 0.8].forEach((x) => p('gold', cyl, [x, TOP + 0.24, -0.25, 0.12, 0.46, 0.12], '#c9a227'))) },
  { ar: 'أنتيكا', goods: (p) => {
    p('solid', G.box, [-0.75, TOP + 0.24, 0, 0.62, 0.42, 0.34], '#6b3f22'); // an old radio
    p('solid', G.box, [-0.85, TOP + 0.26, 0.18, 0.32, 0.26, 0.03], '#d9b98c');
    p('gold', cyl, [-0.55, TOP + 0.26, 0.18, 0.06, 0.04, 0.06, Math.PI / 2], GOLD);
    p('solid', G.box, [0, TOP + 0.4, -0.05, 0.36, 0.74, 0.26], '#4a2a18'); // a clock
    p('solid', cyl, [0, TOP + 0.55, 0.1, 0.14, 0.03, 0.14, Math.PI / 2], CREAM);
    p('gold', cone, [0.72, TOP + 0.52, 0.05, 0.36, 0.5, 0.36, -1.1], GOLD); // a gramophone
    p('solid', G.box, [0.72, TOP + 0.12, -0.05, 0.46, 0.2, 0.46], '#6b3f22');
    for (const [x, c] of [[-0.3, '#2f8f86'], [0.35, '#a3282a']]) p('solid', jar, [x, TOP + 0.02, 0.55, 0.1, 0.13, 0.1], c);
  } },
  { ar: 'طناجر', goods: (p) => {
    [['#b8bec4', 0.32], ['#c06a35', 0.27], ['#b8bec4', 0.22]].forEach(([c, r], i) => {
      const x = (i - 1) * 0.72;
      p('gold', cyl, [x, TOP + 0.17, 0.1, r, 0.3, r], c);
      p('gold', cyl, [x, TOP + 0.4, 0.1, r * 0.75, 0.16, r * 0.75], c);
      p('gold', lump, [x, TOP + 0.52, 0.1, 0.05, 0.05, 0.05], GOLD);
      p('gold', cyl, [x, 1.72, 0.9, 0.2, 0.05, 0.2, Math.PI / 2], c); // pans hanging in front
    });
  } },
  { ar: 'سلال', goods: (p) => {
    for (const [x, z, r, y] of [[-0.75, 0, 0.32, 0], [-0.75, 0, 0.26, 0.24], [0, 0.1, 0.36, 0], [0.75, 0, 0.3, 0], [0.75, 0, 0.24, 0.24]]) p('solid', tub, [x, TOP + 0.15 + y, z, r, 0.28, r], y ? '#b98a4a' : '#d3a660');
    for (const x of [-0.7, 0, 0.7]) p('solid', ringGeo, [x, 1.7, 0.92, 0.2, 0.2, 0.12], '#c79a55');
  } },
  { ar: 'عدة', goods: (p) => {
    p('solid', G.box, [0, 1.5, -0.55, 2.1, 0.95, 0.05], '#8a6a45'); // tools hanging on a board
    for (let k = 0; k < 6; k++) p('solid', G.box, [-0.85 + k * 0.34, 1.42, -0.5, 0.06, 0.55, 0.05, 0, 0, (k % 2 ? 1 : -1) * 0.15], '#7a4b2a'), p('gold', G.box, [-0.85 + k * 0.34, 1.7, -0.48, 0.22, 0.12, 0.08], '#aeb4ba');
    ['#c0392b', '#3a5f8a', '#e0a81c'].forEach((c, i) => p('solid', G.box, [(i - 1) * 0.7, TOP + 0.14, 0.25, 0.5, 0.24, 0.34], c));
  } },
];
export const kindOf = (n) => KINDS[(n * 7) % KINDS.length].ar;

// ---- Roofs: five ways to build a stall ------------------------------------------------
const posts = (p, wood, front, back) => {
  for (const x of [-1.15, 1.15]) {
    p('solid', G.box, [x, back / 2, -0.7, 0.09, back, 0.09], wood);
    p('solid', G.box, [x, front / 2, 0.8, 0.09, front, 0.09], wood);
  }
};
const ROOFS = [
  // striped awning, sloping to the front
  (p, c, wood) => {
    posts(p, wood, 2.2, 2.65);
    for (let k = 0; k < 5; k++) p('solid', G.box, [(k - 2) * 0.5, 2.44, 0.1, 0.5, 0.06, 2.05, 0.28], k % 2 ? CREAM : c);
    for (let k = 0; k < 5; k++) p('solid', G.box, [(k - 2) * 0.5, 2.05, 1.08, 0.5, 0.26, 0.04], k % 2 ? CREAM : c);
  },
  // a tent with two slopes
  (p, c, wood) => {
    posts(p, wood, 2.15, 2.15);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) p('solid', G.box, [s * 0.64, 2.48, (k - 1) * 0.64 + 0.05, 1.45, 0.06, 0.64, 0, 0, -s * 0.5], k === 1 ? CREAM : c);
    p('gold', lump, [0, 2.9, 0.98, 0.09, 0.09, 0.09], GOLD);
  },
  // a big round umbrella
  (p, c, wood) => {
    p('solid', cyl, [0, 1.4, -0.45, 0.06, 2.8, 0.06], wood);
    p('solid', G.oct, [0, 2.32, 0.05, 1.5, 0.12, 1.35], CREAM);
    p('solid', cone, [0, 2.68, 0.05, 1.5, 0.62, 1.35], c);
    p('solid', cone, [0, 2.83, 0.05, 0.85, 0.36, 0.77], CREAM);
    p('gold', lump, [0, 3.05, 0.05, 0.09, 0.12, 0.09], GOLD);
  },
  // a cart on wheels with a round cover
  (p, c, wood) => {
    posts(p, wood, 2.05, 2.05);
    p('solid', arc, [0, 2.02, 0.05, 1.22, 0.75, 1.75], c);
    for (const z of [-0.55, 0.65]) p('solid', arc, [0, 2.03, z, 1.25, 0.78, 0.22], CREAM);
    for (const x of [-0.75, 0.75]) p('solid', G.cyl, [x, 0.42, 0.86, 0.42, 0.08, 0.42, Math.PI / 2], '#3a2e25'), p('gold', cyl, [x, 0.42, 0.91, 0.12, 0.06, 0.12, Math.PI / 2], GOLD);
  },
  // a wooden pergola with a cloth thrown over it
  (p, c, wood) => {
    posts(p, wood, 2.4, 2.4);
    for (let k = 0; k < 6; k++) p('solid', G.box, [(k - 2.5) * 0.46, 2.45, 0.05, 0.12, 0.1, 2], shade(wood, 1.35));
    p('solid', G.box, [0, 2.54, 0.05, 1.5, 0.05, 2.1], c);
    p('solid', G.box, [0, 2.36, 1.1, 1.5, 0.38, 0.05], c);
    for (const x of [-0.5, 0.5]) p('solid', G.box, [x, 2.36, 1.12, 0.16, 0.38, 0.05], CREAM);
  },
];

// ---- Odds and ends ----------------------------------------------------------------------
// each stands at (0, 0) and takes about one square metre
const PROPS = [
  // wooden crates
  (p) => [[-0.25, 0.28, 0, 0], [0.4, 0.28, 0.15, 0.5], [0.02, 0.83, 0.05, 0.3]].forEach(([x, y, z, a], i) => p('goods', G.box, [x, y, z, 0.6, 0.54, 0.56, 0, a], ['#a9763f', '#94652f', '#b98a4a'][i])),
  // sacks of grain
  (p) => [[-0.3, 0, '#d9c3a0', '#e8b31c'], [0.3, 0.12, '#cdb08a', '#f1e3c0'], [0, -0.45, '#d3b98f', '#8d5524']].forEach(([x, z, c, g]) => (p('goods', tub, [x, 0.34, z, 0.3, 0.68, 0.3, Math.PI], c), p('goods', cone, [x, 0.77, z, 0.24, 0.2, 0.24], g))),
  // clay jars
  (p) => [[-0.35, 0.1, 0.32, '#a8572f'], [0.3, 0, 0.38, '#c07a4a'], [0, 0.55, 0.22, '#8f4526']].forEach(([x, z, r, c]) => p('goods', jar, [x, 0, z, r, r * 1.15, r], c)),
  // barrels
  (p) => [[-0.32, 0], [0.38, 0.1]].forEach(([x, z]) => (p('goods', cyl, [x, 0.45, z, 0.33, 0.9, 0.33], '#8a5a34'), p('goods', cyl, [x, 0.62, z, 0.35, 0.07, 0.35], '#3a2e25'), p('goods', cyl, [x, 0.26, z, 0.35, 0.07, 0.35], '#3a2e25'))),
  // rolled carpets leaning on each other
  (p) => ['#a3282a', '#23566f', '#b5742a', '#5d7a3a'].forEach((c, i) => p('goods', cyl, [(i - 1.5) * 0.3, 0.85, 0, 0.14, 1.75, 0.14, -0.16, 0, (i - 1.5) * 0.08], c)),
  // baskets with fruit
  (p) => [[-0.35, 0, '#d22f2f'], [0.35, 0.1, '#f08a1d'], [0, -0.5, '#6aa339']].forEach(([x, z, c]) => (p('goods', tub, [x, 0.17, z, 0.33, 0.34, 0.33], '#d3a660'), p('goods', lump, [x, 0.36, z, 0.27, 0.16, 0.27], c))),
  // a handcart full of boxes
  (p) => {
    p('goods', G.box, [0, 0.55, 0, 0.9, 0.12, 1.4], '#7a4b2a');
    for (const x of [-0.5, 0.5]) p('goods', cyl, [x, 0.34, 0.1, 0.34, 0.08, 0.34, 0, 0, Math.PI / 2], '#3a2e25');
    for (const x of [-0.35, 0.35]) p('goods', G.box, [x, 0.72, -1, 0.07, 0.07, 0.8, 0.35], '#6b4226');
    p('goods', G.box, [-0.15, 0.82, 0.3, 0.5, 0.42, 0.5, 0, 0.2], '#2f8f86'), p('goods', G.box, [0.1, 0.78, -0.3, 0.55, 0.34, 0.45, 0, -0.3], '#c98a2b');
  },
];
// a low tea table: brass tray, glasses and stools around it
const teaTable = (p) => {
  p('goods', cyl, [0, 0.25, 0, 0.1, 0.5, 0.1], '#5a3820');
  p('gold', G.cyl, [0, 0.52, 0, 0.55, 0.05, 0.55], GOLD);
  p('gold', cone, [0, 0.72, 0, 0.13, 0.34, 0.13], '#b8bec4');
  for (let k = 0; k < 4; k++) {
    const [x, z] = [Math.cos(k * 1.57 + 0.5), Math.sin(k * 1.57 + 0.5)];
    p('goods', tub, [x * 0.36, 0.6, z * 0.36, 0.05, 0.12, 0.05], '#a34a1c');
    p('goods', tub, [x * 0.98, 0.2, z * 0.98, 0.26, 0.4, 0.26, Math.PI], '#7a4b2a');
    p('goods', cyl, [x * 0.98, 0.42, z * 0.98, 0.27, 0.07, 0.27], FABRIC[k * 2]);
  }
};

// One block of the market, with the streets around it. It is built again only when one of its own
// stalls is sold.
class Quarter extends Building {
  constructor(scene, materials, block) {
    super(scene, materials, posOf(BAZAAR_BLOCKS[block]), EAVES + 6, S);
    this.group.add(this.hit);
    this.block = block;
    this.at = BAZAAR_BLOCKS[block];
    this.places = PLACES.filter((p) => p.block === block);
    this.details = [];
  }

  sigOf(stalls) {
    return JSON.stringify(this.places.map(({ n }) => stalls[n - 1]?.username || 0));
  }

  build(stalls) {
    this.sig = this.sigOf(stalls);
    this.clear();
    this.rng = mulberry32(300 + this.block);
    const batch = new Batch();
    const signs = new Signs();
    this._ground(batch);
    const gates = this.block === 0 ? new Signs() : null; // read from far away too
    if (gates) this._border(batch, gates);
    for (const place of this.places) this._stall(batch, signs, place, stalls[place.n - 1]);
    for (const h of heaps) if (h.block === this.block) for (const x of [-0.65, 0.65]) pick(this.rng, PROPS)(this._put(batch, mat(h.x, 0, h.z, BIG, BIG, BIG, 0, h.yaw).multiply(mat(x, 0, this.rng() * 0.4, 1, 1, 1, 0, this.rng() * 0.8 - 0.4))));
    if (this.at[0] === HEART[0] && this.at[1] === HEART[1]) this._square(batch);
    else this._alleys(batch);
    this._tents(batch);
    // goods and odds and ends are small: they throw no shadow and are left out from far away
    const meshes = batch.build(this.materials, { shadows: ['solid', 'gold'] });
    meshes.goods.receiveShadow = true;
    meshes.cloth.receiveShadow = true;
    this.details = [meshes.goods, signs.build()];
    this.group.add(...Object.values(meshes), this.details[1], this.hit);
    if (gates) this.group.add(gates.build());
  }

  _put(batch, F) {
    return (key, geo, at, color) => batch.add(key, geo, F.clone().multiply(mat(...at)), color);
  }

  _stall(batch, signs, place, owner) {
    const { n } = place;
    const F = mat(place.x, 0, place.z, BIG, BIG * place.tall, BIG, 0, place.yaw);
    const p = this._put(batch, F);
    const goods = (key, ...rest) => p(key === 'solid' ? 'goods' : key, ...rest);
    const wood = WOOD[n % WOOD.length];
    // the counter, open in front of the wheels when it is a cart
    p('solid', G.box, [0, 0.55, 0, 2.3, 0.6, 1.3], wood);
    p('solid', G.box, [0, TOP - 0.03, 0.12, 2.4, 0.07, 1.6], shade(wood, 1.35));
    KINDS[(n * 7) % KINDS.length].goods(goods);
    ROOFS[n % ROOFS.length](p, owner ? owner.color : FABRIC[(n * 3) % FABRIC.length], wood);
    // something left standing beside the counter
    if (this.rng() < 0.3) PROPS[Math.floor(this.rng() * 6)](this._put(batch, F.clone().multiply(mat(this.rng() < 0.5 ? -0.8 : 0.8, 0, 1.25, 0.6, 0.6, 0.6, 0, this.rng() * 3))));
    // the sign leans back, so it reads from above too
    const at = F.clone().multiply(mat(0, 2.62, 1.2, 1, 1, 1, -0.4));
    if (owner) {
      signs.add(ltr(`@${owner.username}`), at, 2.5, 0.62, '#7a2e12', '#ffe9bd');
      // somebody works here: lanterns on both sides and a flag in their colour
      for (const x of [-1.2, 1.2]) p('lantern', G.box, [x, 1.9, 1.05, 0.2, 0.3, 0.2], '#ffbe5c');
      p('gold', cyl, [-1.2, 3, -0.8, 0.04, 2.4, 0.04], GOLD);
      p('solid', G.box, [-0.75, 3.85, -0.8, 0.9, 0.55, 0.04], owner.color);
    } else signs.add(`${kindOf(n)} · للبيع`, at, 1.8, 0.45, '#cdb68c', '#5a4020');
  }

  // old paving, worn in patches; the lanes are lighter
  _ground(batch) {
    batch.add('solid', G.box, mat(0, 0.03, 0, 20, 0.05, 20), '#c4a071');
    const box = (M, color) => batch.add('goods', G.box, M, color);
    for (let k = 0; k < 26; k++) {
      const [w, d] = [1.2 + this.rng() * 2.6, 1.2 + this.rng() * 2.6];
      box(mat((this.rng() - 0.5) * (19 - w), 0.05 + k * 0.0012, (this.rng() - 0.5) * (19 - d), w, 0.03, d), pick(this.rng, ['#cfae80', '#b89363', '#d6ba8e', '#bd9a6c']));
    }
  }

  // the ground of the whole market, the street to the city gate, and the wall around it with its gates
  _border(batch, signs) {
    const { x0, x1, z0, z1 } = BAZAAR_AREA;
    const O = mat(-this.group.position.x, 0, -this.group.position.z);
    const put = (yaw, x, z) => this._put(batch, O.clone().multiply(mat(x, 0, z, 1, 1, 1, 0, yaw)));
    put(0, (x0 + x1) / 2, (z0 + z1) / 2)('solid', G.box, [0, -0.32, 0, x1 - x0, 0.7, z1 - z0], '#dcbd8c');
    const STONE = '#d2ae7c';
    // the street: paved, with a kerb and lamps on both sides, and nothing over it
    const street = put(0, 0, SOUQ_Z);
    street('solid', G.box, [(x0 + x1) / 2, 0.05, 0, x1 - x0, 0.06, STREET - 3], '#e9d3a6');
    for (const s of [-1, 1]) {
      street('solid', G.box, [(x0 + x1) / 2, 0.1, s * (STREET / 2 - 1.4), x1 - x0, 0.16, 0.3], shade(STONE, 0.8));
      for (let x = FRONT - S / 2; x > x0; x -= S / 2) {
        street('solid', G.cyl, [x, 2, s * (STREET / 2 - 1.4), 0.09, 4, 0.09], '#3a2e25');
        street('lantern', G.box, [x, 4.2, s * (STREET / 2 - 1.4), 0.4, 0.6, 0.4], '#ffbe5c');
      }
    }
    // a side of the wall, seen from outside, with an opening in its middle; `half` = half of its width,
    // `beam` = how high the beam with the sign lies over it (0 = open to the sky)
    const side = (cx, cz, yaw, len, half, beam) => {
      const p = put(yaw, cx, cz);
      const l = len / 2 - half;
      for (const s of [-1, 1]) {
        const x = s * (half + l / 2);
        p('solid', G.box, [x, 1.3, 0, l, 2.6, 0.9], STONE);
        p('solid', G.box, [x, 0.35, 0, l, 0.7, 1.15], shade(STONE, 0.8));
        p('solid', G.box, [x, 2, 0.02, l, 0.34, 0.95], '#a3282a');
        const n = Math.round(l / 1.7);
        for (let k = 0; k < n; k++) p('solid', G.box, [x - l / 2 + ((k + 0.5) * l) / n, 2.9, 0, 0.9, 0.6, 0.85], shade(STONE, 0.94));
        // lanterns on the outside
        const m = Math.max(1, Math.round(l / 8.7));
        for (let k = 0; k < m; k++) p('lantern', G.box, [x - l / 2 + ((k + 0.5) * l) / m, 1.5, 0.66, 0.3, 0.42, 0.3], '#ffbe5c');
        // the gate post
        const [at, h] = [s * (half + 0.3), beam ? beam + 1.2 : 4.6];
        p('solid', G.box, [at, h / 2, 0, 1.5, h, 1.6], shade(STONE, 1.05));
        p('solid', G.box, [at, h + 0.1, 0, 1.8, 0.35, 1.9], '#2f8f86');
        p('lantern', G.box, [at, h + 0.7, 0, 0.55, 0.8, 0.55], '#ffbe5c');
        p('solid', G.cone, [at, h + 1.4, 0, 0.6, 0.6, 0.6], '#3a2e25');
      }
      if (!beam) return;
      p('solid', G.box, [0, beam, 0, half * 2, 2, 0.7], '#6b4226');
      for (const y of [-1.05, 1.05]) p('gold', G.box, [0, beam + y, 0, half * 2, 0.16, 0.85], GOLD);
      for (const s of [-1, 1]) signs.add('سوق البسطات', O.clone().multiply(mat(cx, 0, cz, 1, 1, 1, 0, yaw)).multiply(mat(0, beam, s * 0.38, 1, 1, 1, 0, s < 0 ? Math.PI : 0)), 6.2, 1.55, '#1d4f4a', '#ffc94d');
    };
    const [mx, len, wide] = [(x0 + FRONT) / 2, FRONT - x0, z1 - z0];
    side(mx, z0, Math.PI, len, 3.6, 5.6);
    side(mx, z1, 0, len, 3.6, 5.6);
    side(x0, SOUQ_Z, -Math.PI / 2, wide, STREET / 2, 8);
    side(FRONT, SOUQ_Z, Math.PI / 2, wide, STREET / 2, 0);
    for (const x of [x0, FRONT])
      for (const z of [z0, z1]) {
        const p = put(0, x, z);
        p('solid', G.cyl, [0, 2.3, 0, 1.7, 4.6, 1.7], shade(STONE, 0.97));
        p('solid', G.cyl, [0, 4.7, 0, 1.95, 0.4, 1.95], '#2f8f86');
        p('solid', G.cone, [0, 6, 0, 1.9, 2.4, 1.9], '#a3282a');
        p('gold', G.sphere, [0, 7.3, 0, 0.2, 0.2, 0.2], GOLD);
      }
  }

  // things standing about in the middle of the alley
  _alleys(batch) {
    for (const s of [-1, 1])
      for (const x of [-6.6, -2.2, 2.2, 6.6]) {
        const [a, b] = [x + this.rng() * 1.6 - 0.8, s * (1 + this.rng() * 0.7)];
        const F = mat(a, 0, b, 1.25, 1.25, 1.25, 0, this.rng() * 6);
        (this.rng() < 0.25 ? teaTable : pick(this.rng, PROPS))(this._put(batch, F));
      }
  }

  // the little square: people's tea tables around the pole of the big tent
  _square(batch) {
    batch.add('goods', G.oct, mat(0, 0.09, 0, 6.6, 0.06, 6.6, 0, Math.PI / 8), '#c98f62');
    batch.add('goods', G.oct, mat(0, 0.11, 0, 5.9, 0.06, 5.9, 0, Math.PI / 8), '#f0e4cc');
    batch.add('solid', G.oct, mat(0, 0.35, 0, 1.2, 0.7, 1.2, 0, Math.PI / 8), '#e4cfa6');
    for (const a of [0, 1, 2, 3]) batch.add('lantern', G.oct, mat(Math.cos(a * 1.57) * 0.75, 4.6, Math.sin(a * 1.57) * 0.75, 0.3, 0.7, 0.3), '#c98a3c');
    for (let k = 0; k < 7; k++) teaTable(this._put(batch, mat(Math.cos(k * 0.9) * 4.2, 0.12, Math.sin(k * 0.9) * 4.2, 1, 1, 1, 0, k)));
  }

  // the tents over everything, flat and high up on poles: one on every block, in two straight rows with
  // the colours taking turns, light falling in between them, and the tallest over the square
  _tents(batch) {
    const heart = this.at[0] === HEART[0] && this.at[1] === HEART[1];
    const peak = heart ? 7 : 4.5;
    const color = heart ? '#d4a017' : (this.at[0] + this.at[1] + (this.at[1] > 0)) % 2 ? '#1f7a72' : '#b3262a';
    const p = this._put(batch, mat(0, 0, 0));
    const [w, stripes] = [S / 2 - 1.6, 12];
    for (let q = 0; q < 4; q++)
      for (let k = 0; k < stripes; k++) p('cloth', gore(k, stripes, peak), [0, EAVES, 0, w, 1, w, 0, (q * Math.PI) / 2], k % 2 ? CREAM : color);
    // the pole, a gold ball and a flag on top
    const top = EAVES + peak;
    p('solid', cyl, [0, top / 2, 0, 0.22, top, 0.22], '#5a3820');
    p('gold', G.cyl, [0, top + 1.2, 0, 0.08, 2.4, 0.08], GOLD);
    p('gold', lump, [0, top + 0.2, 0, 0.5, 0.5, 0.5], GOLD);
    p('solid', G.box, [0.9, top + 1.9, 0, 1.7, 0.9, 0.08], color);
    // poles under the edges, and lanterns hanging over the alleys
    for (const x of [-w, 0, w]) for (const z of [-w, 0, w]) if (x && z) p('solid', G.box, [x, EAVES / 2, z, 0.3, EAVES, 0.3], WOOD[1]);
    if (!heart) for (const x of [-6, 0, 6]) for (const z of [-2.6, 2.6]) p('lantern', G.box, [x, 5.2, z, 0.34, 0.5, 0.34], '#c98a3c'), p('solid', G.box, [x, (EAVES + 6) / 2, z, 0.03, EAVES - 5, 0.03], '#3a2e25');
  }
}

export class Bazaar {
  constructor(scene, materials) {
    // the cloth is seen from below too, and lets some light through
    const cloth = (this.cloth = materials.solid.clone());
    cloth.side = THREE.DoubleSide;
    materials = { ...materials, goods: materials.solid, cloth };
    this.quarters = BAZAAR_BLOCKS.map((_, block) => new Quarter(scene, materials, block));
    this.stalls = [];
  }

  // stalls = [{ username, color }] in the order they were bought; stall k stands on place k + 1
  update(stalls) {
    this.stalls = stalls;
    this.waiting = this.quarters.filter((q) => q.sig !== q.sigOf(stalls));
  }

  // every frame: build one waiting block, so the city itself never waits for the market
  tick(camera, night) {
    this.cloth.emissive.set('#2a1c10').lerp(NIGHT_GLOW, night); // at night the lanterns shine through

    this.waiting.shift()?.build(this.stalls);
    for (const q of this.quarters) {
      const near = camera.position.distanceTo(q.group.position) < DETAIL;
      for (const m of q.details) m.visible = near;
    }
  }
}
