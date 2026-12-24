import * as THREE from 'three';
import { Batch } from './batch.js';
import { Signs, GOLD, ltr } from './signs.js';
import { mat, R, S, SOUQ_Z } from './city.js';
import { mulberry32, pick } from './rng.js';
import { Building, G, shade } from './mall.js';

// The stall market (سوق البسطات): an old popular souq outside the western gate, with a road leading to
// it: crowded rows, narrow alleys, cloths overhead and odds and ends everywhere. Every stall anybody
// buys stands here, whether they live in a house or an apartment.
// Its blocks continue the city's grid, so the streets between them are lanes residents walk through.
export const BAZAAR_BLOCKS = [-5, -6].flatMap((i) => [-1, 0, 1, 2].map((j) => [i, j]));
const HEART = [-5, 1]; // a little square with the lamp mast and tea tables instead of alleys
export const BAZAAR_POS = { x: -5.5 * S, z: SOUQ_Z };
// the flat ground it stands on, with the street around it
export const BAZAAR_AREA = { x0: -7 * S + 7, x1: -4 * S - 9, z0: -2 * S + 7, z1: 3 * S - 7 };
const MAST = 14;
const DETAIL = 95; // from further away the goods, signs and odds and ends are not drawn

// ---- The places ---------------------------------------------------------------
// The rows of one block, seen from its middle: [x, z, yaw]. Two rows on each long side stand back to
// back (one sells to the street, one to the alley), and a double row stands between the two alleys.
const row = (n, z, yaw) => Array.from({ length: n }, (_, k) => [(k - (n - 1) / 2) * 2.72, z, yaw]);
const ROWS = [
  ...row(7, 8.95, 0), ...row(7, 7, Math.PI), ...row(5, 0.98, 0),
  ...row(5, -0.98, Math.PI), ...row(7, -7, 0), ...row(7, -8.95, Math.PI),
  ...[-1.36, 1.36].flatMap((z) => [[8.95, z, Math.PI / 2], [-8.95, z, -Math.PI / 2]]),
];
const SQUARE = [0, 1, 2, 3].flatMap((q) => row(6, 8.95, 0).filter((_, k) => k !== 5 || q % 2).map(([x, z]) => {
  const a = (q * Math.PI) / 2;
  return [x * Math.cos(a) + z * Math.sin(a), z * Math.cos(a) - x * Math.sin(a), a];
}));

// Place n is PLACES[n - 1]; `heaps` are the spots left to odds and ends. Places are taken from the
// mast outwards, in the order people buy.
export const PLACES = [];
const heaps = [];
BAZAAR_BLOCKS.forEach(([i, j], block) => {
  const rng = mulberry32(900 + block);
  const heart = i === HEART[0] && j === HEART[1];
  const turn = !heart && (i + j) % 2 !== 0; // every other block is turned, so the alleys make a maze
  for (const [a, b, yaw] of heart ? SQUARE : ROWS) {
    const [x, z] = turn ? [b, -a] : [a, b];
    const place = { block, x: x + (rng() - 0.5) * 0.12, z: z + (rng() - 0.5) * 0.24, yaw: yaw + (turn ? Math.PI / 2 : 0) + (rng() - 0.5) * 0.14, tall: 0.94 + rng() * 0.16 };
    place.d = Math.hypot(i * S + x - BAZAAR_POS.x, j * S + z - BAZAAR_POS.z);
    (!heart && rng() < 0.12 ? heaps : PLACES).push(place);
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
    const [i, j] = BAZAAR_BLOCKS[block];
    super(scene, { ...materials, goods: materials.solid }, { x: i * S, z: j * S }, 3, S);
    this.group.add(this.hit);
    this.block = block;
    this.at = [i, j];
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
    if (this.block === 0) this._road(batch);
    for (const place of this.places) this._stall(batch, signs, place, stalls[place.n - 1]);
    for (const h of heaps) if (h.block === this.block) for (const x of [-0.65, 0.65]) pick(this.rng, PROPS)(this._put(batch, mat(h.x, 0, h.z, 1, 1, 1, 0, h.yaw).multiply(mat(x, 0, this.rng() * 0.4, 1, 1, 1, 0, this.rng() * 0.8 - 0.4))));
    if (this.at[0] === HEART[0] && this.at[1] === HEART[1]) this._square(batch);
    else this._alleys(batch);
    this._cloths(batch);
    this._gates(batch, signs);
    // goods and odds and ends are small: they throw no shadow and are left out from far away
    const meshes = batch.build(this.materials, { shadows: ['solid', 'gold'] });
    meshes.goods.receiveShadow = true;
    this.details = [meshes.goods, signs.build()];
    this.group.add(...Object.values(meshes), this.details[1], this.hit);
  }

  _put(batch, F) {
    return (key, geo, at, color) => batch.add(key, geo, F.clone().multiply(mat(...at)), color);
  }

  _stall(batch, signs, place, owner) {
    const { n } = place;
    const F = mat(place.x, 0, place.z, 1, place.tall, 1, 0, place.yaw);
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

  // the ground of the whole market, and the road from the city gate with lamps along it
  _road(batch) {
    const { x0, x1, z0, z1 } = BAZAAR_AREA;
    const [ox, oz] = [this.group.position.x, this.group.position.z];
    const box = (x, y, z, w, h, d, c, key = 'solid') => batch.add(key, G.box, mat(x - ox, y, z - oz, w, h, d), c);
    box((x0 + x1) / 2, -0.32, (z0 + z1) / 2, x1 - x0, 0.7, z1 - z0, '#dcbd8c');
    const wall = -R - 1; // under the arch of the gate
    const len = wall - x1;
    box((wall + x1) / 2, -0.33, SOUQ_Z, len, 0.7, 8.4, '#b08d62');
    box((wall + x1) / 2, -0.31, SOUQ_Z, len, 0.7, 7, '#e6d3ae');
    for (let x = x1 + 1.6; x < wall - 3; x += 5.2)
      for (const s of [-1, 1]) {
        box(x, 1.5, SOUQ_Z + s * 3.9, 0.14, 3, 0.14, '#3a2e25');
        box(x, 3.2, SOUQ_Z + s * 3.9, 0.36, 0.48, 0.36, '#ffbe5c', 'lantern');
        batch.add('solid', G.cone, mat(x - ox, 3.6, SOUQ_Z + s * 3.9 - oz, 0.3, 0.3, 0.3), '#3a2e25');
        // people sell and unload along the road too
        pick(this.rng, PROPS)(this._put(batch, mat(x + 2.4 - ox, 0, SOUQ_Z + s * 5.4 - oz, 1, 1, 1, 0, this.rng() * 6)));
      }
  }

  // things standing about in the two alleys
  _alleys(batch) {
    const turn = (this.at[0] + this.at[1]) % 2 !== 0;
    for (const s of [-1, 1])
      for (const x of [-6.6, -2.2, 2.2, 6.6]) {
        const [a, b] = [x + this.rng() * 1.6 - 0.8, s * (3.9 + this.rng() * 0.5)];
        const F = mat(turn ? b : a, 0, turn ? -a : b, 1, 1, 1, 0, this.rng() * 6);
        (this.rng() < 0.25 ? teaTable : pick(this.rng, PROPS))(this._put(batch, F));
      }
  }

  // the little square: the lamp mast with strings of lights and flags, and people's tea tables
  _square(batch) {
    batch.add('goods', G.oct, mat(0, 0.09, 0, 6.6, 0.06, 6.6, 0, Math.PI / 8), '#c98f62');
    batch.add('goods', G.oct, mat(0, 0.11, 0, 5.9, 0.06, 5.9, 0, Math.PI / 8), '#f0e4cc');
    batch.add('solid', G.oct, mat(0, 0.35, 0, 1.2, 0.7, 1.2, 0, Math.PI / 8), '#e4cfa6');
    batch.add('solid', G.cyl, mat(0, MAST / 2, 0, 0.2, MAST, 0.2), '#5a3820');
    batch.add('gold', G.sphere, mat(0, MAST + 0.2, 0, 0.4, 0.4, 0.4), GOLD);
    for (const [y, s] of [[MAST - 1.3, 1.1], [MAST - 2.9, 0.8]]) {
      batch.add('gold', G.cone, mat(0, y + s * 0.95, 0, s * 0.8, s * 0.6, s * 0.8), GOLD);
      batch.add('lantern', G.oct, mat(0, y, 0, s * 0.62, s * 1.3, s * 0.62), '#8a5a24');
    }
    for (let k = 0; k < 7; k++) teaTable(this._put(batch, mat(Math.cos(k * 0.9) * 4.2, 0.12, Math.sin(k * 0.9) * 4.2, 1, 1, 1, 0, k)));
    const bulbs = ['#ffd27a', '#ff8f6b', '#ffe8a8', '#9fe0ff'];
    const top = new THREE.Vector3(0, MAST - 0.4, 0);
    // the ends stand on the corners of the blocks around, beside the lanes
    for (const [x, z] of [[-10, -36], [10, -36], [-36, -36], [-36, -10], [-36, 10], [-36, 36], [-10, 36], [10, 36]]) {
      const end = new THREE.Vector3(x, 5.6, z);
      batch.add('solid', cyl, mat(x, 2.8, z, 0.09, 5.6, 0.09), '#5a3820');
      const n = Math.round(end.length() / 1.4);
      for (let k = 1; k < n; k++) {
        const v = top.clone().lerp(end, k / n);
        v.y -= Math.sin((k / n) * Math.PI) * 2;
        if (k % 2) batch.add('lantern', lump, mat(v.x, v.y, v.z, 0.12, 0.12, 0.12), shade(bulbs[(k >> 1) % 4], 0.45));
        else batch.add('goods', G.cone, mat(v.x, v.y - 0.2, v.z, 0.2, 0.5, 0.03, Math.PI, Math.atan2(z, -x)), FABRIC[(k >> 1) % FABRIC.length]);
      }
    }
  }

  // cloths hung over the lanes that run inside the market, with a lantern under some of them
  _cloths(batch) {
    const [i, j] = this.at;
    const inside = (a, b) => BAZAAR_BLOCKS.some(([x, y]) => x === a && y === b);
    const lanes = [];
    if (inside(i + 1, j)) lanes.push((t) => mat(S / 2, 0, t, 1, 1, 1));
    if (inside(i, j + 1)) lanes.push((t) => mat(t, 0, S / 2, 1, 1, 1, 0, Math.PI / 2));
    for (const lane of lanes)
      for (let t = -7.6; t < 9; t += 3.9 + this.rng() * 1.2) {
        const p = this._put(batch, lane(t));
        const [y, w, c] = [4.1 + this.rng() * 0.7, 1.5 + this.rng() * 0.9, pick(this.rng, FABRIC)];
        for (const x of [-3.3, 3.3]) p('solid', G.box, [x, y / 2, 0, 0.1, y, 0.1], WOOD[1]);
        // the cloth sags: two slopes that meet in the middle
        for (const s of [-1, 1]) p('solid', G.box, [s * 1.65, y - 0.28, 0, 3.4, 0.04, w, 0, 0, s * 0.17], c);
        for (const s of [-1, 1]) p('solid', G.box, [s * 1.65, y - 0.275, 0, 3.4, 0.045, w * 0.3, 0, 0, s * 0.17], CREAM);
        if (this.rng() < 0.6) p('lantern', G.box, [0, y - 0.95, 0, 0.26, 0.38, 0.26], '#c98a3c'), p('gold', cone, [0, y - 0.66, 0, 0.22, 0.2, 0.22], GOLD);
      }
  }

  // the gates where the lanes come in from the city, the name on both faces
  _gates(batch, signs) {
    for (const [i, j, x, z, yaw] of GATES) {
      if (i !== this.at[0] || j !== this.at[1]) continue;
      const F = mat(x, 0, z, 1, 1, 1, 0, yaw);
      const p = this._put(batch, F);
      for (const s of [-1, 1]) {
        p('solid', G.box, [s * 3.1, 2.9, 0, 0.45, 5.8, 0.45], '#6b4226');
        p('solid', G.box, [s * 3.1, 0.4, 0, 0.7, 0.8, 0.85], '#e4cfa6');
        p('lantern', G.box, [s * 3.1, 6.15, 0, 0.4, 0.55, 0.4], '#ffbe5c');
        p('solid', G.cone, [s * 3.1, 6.6, 0, 0.4, 0.4, 0.4], '#3a2e25');
      }
      p('solid', G.box, [0, 5, 0, 6.6, 1.7, 0.3], '#6b4226');
      for (const y of [4.1, 5.9]) p('gold', G.box, [0, y, 0, 6.8, 0.14, 0.42], GOLD);
      for (const s of [-1, 1]) signs.add('سوق البسطات', F.clone().multiply(mat(0, 5, s * 0.17, 1, 1, 1, 0, s < 0 ? Math.PI : 0)), 5.8, 1.45, '#1d4f4a', '#ffc94d');
    }
  }
}
// [block i, j, x, z from its middle, yaw]: the first one faces the city gate
const GATES = [[-5, 0, 10.6, 13, Math.PI / 2], [-6, 0, -10.6, 13, Math.PI / 2], [-6, -1, 13, -10.6, 0], [-6, 2, 13, 10.6, 0]];

export class Bazaar {
  constructor(scene, materials) {
    this.quarters = BAZAAR_BLOCKS.map((_, block) => new Quarter(scene, materials, block));
    this.stalls = [];
  }

  // stalls = [{ username, color }] in the order they were bought; stall k stands on place k + 1
  update(stalls) {
    this.stalls = stalls;
    this.waiting = this.quarters.filter((q) => q.sig !== q.sigOf(stalls));
  }

  // every frame: build one waiting block, so the city itself never waits for the market
  tick(camera) {
    this.waiting.shift()?.build(this.stalls);
    for (const q of this.quarters) {
      const near = camera.position.distanceTo(q.group.position) < DETAIL;
      for (const m of q.details) m.visible = near;
    }
  }
}
