import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// How the people and their clothes look. What can be bought, and for how much, is CLOTHES in economy.js;
// every key there has a drawing in PIECES here.
//
// A person is five joints: the body, two arms, two legs. A piece adds parts to any of them, and all parts of a joint
// are merged into one mesh with painted corners, so clothes cost nothing extra to draw however many people wear them.
// Faces look towards +z. Arms hang from the shoulder and legs from the hip: there y = 0 is the joint.

const SKIN = ['#f1c9a5', '#e0ac85', '#c68b5e', '#a8714a', '#8d5a3b'];
export const skinOf = (rng) => SKIN[Math.floor(rng() * SKIN.length)];

const TAU = Math.PI * 2;
const HAIR = '#1c120c';
const GOLD = '#e0a92e';

// ---- Drawing helpers ------------------------------------------------------------------------------
// color: one color, or (u, v) => color to paint a pattern; every triangle gets the color of its middle.
function part(geometry, color, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], shine = false } = {}) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const n = g.attributes.position.count;
  const uv = g.attributes.uv;
  const rgb = new Float32Array(n * 3);
  const c = new THREE.Color();
  for (let i = 0; i < n; i += 3) {
    c.set(typeof color === 'function' ? color((uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3, (uv.getY(i) + uv.getY(i + 1) + uv.getY(i + 2)) / 3) : color);
    for (let k = 0; k < 3; k++) c.toArray(rgb, (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  g.deleteAttribute('uv');
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
  g.userData.shine = shine;
  return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const ball = (r, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
const dome = (r, w = 18, h = 7, down = 0.5) => new THREE.SphereGeometry(r, w, h, 0, TAU, 0, Math.PI * down);
const tube = (top, bottom, h, n = 12) => new THREE.CylinderGeometry(top, bottom, h, n);
const ring = (r, t, n = 24, arc = TAU) => new THREE.TorusGeometry(r, t, 8, n, arc);
// cloth around the body from [radius, height] points, the lowest first; open: how far it stays open at the front, to each side
const wrap = (points, { open = 0, n = 24 } = {}) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), n, open, TAU - open * 2);
// the same with even steps in height, for patterns
const rows = (points, count) => {
  const [low, high] = [points[0][1], points.at(-1)[1]];
  return Array.from({ length: count + 1 }, (_, i) => {
    const y = low + ((high - low) * i) / count;
    const k = Math.max(1, points.findIndex((p) => p[1] >= y - 1e-6));
    const [[r0, y0], [r1, y1]] = [points[k - 1], points[k]];
    return [r0 + ((r1 - r0) * (y - y0)) / (y1 - y0), y];
  });
};
const cell = (x, n) => Math.min(n - 1, Math.floor(x * n));

// ---- The parts most clothes share -------------------------------------------------------------------
const FLAT = [1, 1, 0.74]; // a chest is wider than it is deep
const CHEST = [[0.25, 0.76], [0.265, 0.95], [0.285, 1.3], [0.275, 1.46], [0.2, 1.57], [0.09, 1.63]];
const ROBE = [[0.4, 0.13], [0.36, 0.5], [0.3, 0.92], [0.29, 1.3], [0.275, 1.46], [0.2, 1.57], [0.09, 1.63]];
const grow = (points, by) => points.map(([r, y]) => [r + by, y]);
const chest = (color, { by = 0, ...o } = {}) => part(wrap(grow(CHEST, by)), color, { size: FLAT, ...o });
const robe = (color, count = 0, o = {}) => part(wrap(count ? rows(ROBE, count) : ROBE, { n: count ? 48 : 24 }), color, { size: [1, 1, 0.86], ...o });
// how far the cloth stands out at the front at this height
const front = (points, y, depth) => rows(points, 60).reduce((a, b) => (Math.abs(b[1] - y) < Math.abs(a[1] - y) ? b : a))[0] * depth;
const onChest = (y, by = 0) => front(CHEST, y, 0.74) + by;
const onRobe = (y) => front(ROBE, y, 0.86);

const ARM = 0.13; // the arms stand off the body a little
const HAND = [Math.sin(ARM) * 0.62, -Math.cos(ARM) * 0.62];
// a sleeve from the shoulder down to `to` (1 = the wrist)
const sleeve = (side, color, { r = 0.082, wrist = 0.068, to = 1, ...o } = {}) => {
  const h = 0.56 * to;
  return [
    part(tube(r, wrist, h), color, { at: [side * Math.sin(ARM) * (h / 2), (-Math.cos(ARM) * h) / 2, 0], turn: [0, 0, side * ARM], ...o }),
    part(ball(r * 1.02, 12, 8), color, o),
  ];
};
const sleeves = (color, o) => ({ armL: sleeve(-1, color, o), armR: sleeve(1, color, o) });
const trouser = (color, { r = 0.115, hem = 0.085, to = 1, ...o } = {}) => part(tube(r, hem, 0.74 * to), color, { at: [0, 0.02 - 0.37 * to, 0], ...o });
const trousers = (color, o) => ({ legL: [trouser(color, o)], legR: [trouser(color, o)] });
const shoe = (color, sole, { shine = false } = {}) => [
  part(ball(0.1, 14, 8), color, { at: [0, -0.735, 0.05], size: [0.85, 0.62, 1.5], shine }),
  part(tube(0.1, 0.105, 0.04, 16), sole, { at: [0, -0.78, 0.05], size: [0.85, 1, 1.5] }),
];
const both = (leg) => ({ legL: leg(-1), legR: leg(1) });
const buttons = (color, ys, z) => ys.map((y) => part(ball(0.014, 8, 6), color, { at: [0, y, z(y) + 0.004] }));

// Palestinian cross-stitch: crosses and diamonds, repeated every 8 x 8 stitches
const STITCH = ['...##...', '..#..#..', '.#.##.#.', '#.#..#.#', '#.#..#.#', '.#.##.#.', '..#..#..', '...##...'];
const stitched = (x, y) => STITCH[((y % 8) + 8) % 8][((x % 8) + 8) % 8] === '#';

// ---- The pieces ----------------------------------------------------------------------------------------
// Each one returns parts by joint. bald: no hair shows. bare: skin instead of the city's own clothes there.
export const PIECES = {
  // what everybody wears for free
  hartna: () => ({
    body: [chest('#2f6b5a'), part(ring(0.105, 0.022), '#245347', { at: [0, 1.605, 0], turn: [Math.PI / 2, 0, 0] }), part(box(0.05, 0.3, 0.012), '#245347', { at: [0, 1.42, onChest(1.42) - 0.004], turn: [-0.05, 0, 0] })],
    ...sleeves('#2f6b5a'),
    ...trousers('#2a2a2a'),
  }),
  shoes: () => both(() => shoe('#1d1714', '#0f0c0a')),
  // the same for a girl: a pink dress to the knee over light trousers
  hartnaGirl: () => {
    const DRESS = [[0.385, 0.46], [0.335, 0.68], [0.262, 0.98], [0.28, 1.3], [0.27, 1.46], [0.2, 1.57], [0.09, 1.63]];
    const depth = 0.8;
    return {
      body: [
        part(wrap(DRESS), '#ee7fae', { size: [1, 1, depth] }),
        part(ring(0.383, 0.02, 30), '#fff0f6', { at: [0, 0.465, 0], turn: [Math.PI / 2, 0, 0], size: [1, depth, 1] }),
        part(tube(0.27, 0.272, 0.06, 24), '#d4558c', { at: [0, 0.99, 0], size: [1, 1, depth] }),
        part(ring(0.105, 0.024), '#fff0f6', { at: [0, 1.605, 0], turn: [Math.PI / 2, 0, 0] }),
        ...buttons('#fff0f6', [1.44, 1.33, 1.22], (y) => front(DRESS, y, depth)),
      ],
      ...sleeves('#ee7fae', { r: 0.09 }),
      ...trousers('#f9d3e2', { r: 0.105 }),
      cuffs: ['#fff0f6', 0.074],
    };
  },
  shoesGirl: () => both(() => shoe('#d4558c', '#fff0f6')),

  // ---- on the head
  beanie: () => ({
    body: [
      part(dome(0.226, 22, 8, 0.47), (u) => (cell(u, 22) % 2 ? '#b9382f' : '#cf4a3d'), { at: [0, 1.82, -0.012], turn: [-0.14, 0, 0], size: [1, 1.12, 1] }),
      part(ring(0.212, 0.036), '#f1e7d6', { at: [0, 1.845, -0.008], turn: [Math.PI / 2 - 0.14, 0, 0] }),
      part(ball(0.066, 10, 8), '#f1e7d6', { at: [0, 2.09, -0.04] }),
    ],
  }),
  cap: () => ({
    body: [
      part(dome(0.226, 24, 8, 0.48), (u) => (u > 0.125 && u < 0.375 ? '#f4efe4' : '#1f4d8f'), { at: [0, 1.835, -0.008], turn: [-0.08, 0, 0] }),
      part(tube(0.2, 0.2, 0.02, 24), '#173b70', { at: [0, 1.858, 0.17], turn: [0.16, 0, 0], size: [0.92, 1, 0.95] }),
      part(ball(0.022, 8, 6), '#173b70', { at: [0, 2.058, -0.026] }),
    ],
  }),
  tarboush: () => ({
    body: [
      part(tube(0.135, 0.186, 0.24, 24), '#a3161f', { at: [0, 2.0, -0.02], turn: [-0.06, 0, 0] }),
      part(tube(0.008, 0.008, 0.16, 6), '#15110f', { at: [0.075, 2.115, -0.05], turn: [0, 0, Math.PI / 2 - 0.1] }),
      part(tube(0.012, 0.026, 0.17, 8), '#15110f', { at: [0.165, 2.03, -0.05], turn: [0, 0, 0.12] }),
    ],
  }),
  shemagh: () => {
    // red and white checks, as they are worn in Jordan, with the black cord on top
    const checks = (n, m) => (u, v) => (v < 1.2 / m ? '#f7f2ea' : (cell(u, n) + cell(v, m)) % 2 ? '#c2202a' : '#f7f2ea');
    return {
      bald: true,
      body: [
        part(wrap(rows([[0.236, 1.86], [0.215, 1.95], [0.15, 2.02], [0.002, 2.05]], 7), { n: 44 }), (u, v) => ((cell(u, 44) + cell(v, 7)) % 2 ? '#c2202a' : '#f7f2ea')),
        part(wrap(rows([[0.35, 1.3], [0.33, 1.45], [0.26, 1.6], [0.238, 1.74], [0.236, 1.86]], 18), { open: 0.82, n: 40 }), checks(40, 18), { at: [0, 0, -0.012] }),
        part(ring(0.222, 0.018), '#121010', { at: [0, 1.93, 0], turn: [Math.PI / 2 - 0.05, 0, 0] }),
        part(ring(0.216, 0.018), '#121010', { at: [0, 1.963, -0.004], turn: [Math.PI / 2 - 0.05, 0, 0] }),
      ],
    };
  },
  hijab: () => {
    // a scarf with a round opening for the face
    const color = '#8c5a7a';
    const edge = 0.158;
    const veil = new THREE.SphereGeometry(0.236, 40, 32, 0, TAU, 0, Math.PI * 0.72).toNonIndexed();
    const p = veil.attributes.position;
    const uv = veil.attributes.uv;
    const keep = [];
    for (let i = 0; i < p.count; i += 3) {
      const mid = (f) => (p[f](i) + p[f](i + 1) + p[f](i + 2)) / 3;
      if (mid('getZ') < 0 || Math.hypot(mid('getX'), (mid('getY') + 0.012) * 0.9) > edge) keep.push(i, i + 1, i + 2);
    }
    const open = new THREE.BufferGeometry();
    for (const [name, from, n] of [['position', p, 3], ['normal', veil.attributes.normal, 3], ['uv', uv, 2]])
      open.setAttribute(name, new THREE.BufferAttribute(new Float32Array(keep.flatMap((i) => [...from.array.slice(i * n, i * n + n)])), n));
    return {
      bald: true,
      body: [
        part(open, color, { at: [0, 1.8, -0.004], size: [1, 1.06, 1] }),
        part(ring(edge, 0.017, 32), '#a3708f', { at: [0, 1.789, 0.166], size: [1, 1.14, 1.2], turn: [-0.06, 0, 0] }),
        part(wrap([[0.335, 1.3], [0.325, 1.4], [0.27, 1.51], [0.215, 1.59], [0.17, 1.64]]), color, { size: [1, 1, 0.92] }),
        part(ring(0.225, 0.028), '#a3708f', { at: [0, 1.57, 0.01], turn: [Math.PI / 2 + 0.28, 0, 0], size: [1, 0.95, 1] }),
      ],
    };
  },
  crown: () => ({
    body: [
      part(new THREE.CylinderGeometry(0.222, 0.206, 0.1, 30, 1, true), GOLD, { at: [0, 1.95, -0.01], shine: true }),
      part(ring(0.208, 0.014, 30), '#f3c95a', { at: [0, 1.905, -0.01], turn: [Math.PI / 2, 0, 0], shine: true }),
      ...Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * TAU;
        const [x, z] = [Math.sin(a) * 0.222, Math.cos(a) * 0.222 - 0.01];
        return [
          part(new THREE.ConeGeometry(0.052, 0.12, 6), GOLD, { at: [x, 2.05, z], shine: true, turn: [0, a, 0], size: [1, 1, 0.4] }),
          part(ball(0.02, 8, 6), i % 2 ? '#c81e3a' : '#2f7fd6', { at: [x, 2.115, z], shine: true }),
        ];
      }).flat(),
      part(ball(0.03, 10, 8), '#c81e3a', { at: [0, 1.95, 0.205], shine: true }),
    ],
  }),

  // ---- on the body
  hoodie: () => ({
    body: [
      chest('#d9772b', { by: 0.028 }),
      part(ring(0.285, 0.03), '#b9601d', { at: [0, 0.79, 0], turn: [Math.PI / 2, 0, 0], size: [0.96, 0.72, 1] }),
      part(ring(0.15, 0.062), '#c86a22', { at: [0, 1.6, -0.03], turn: [Math.PI / 2 - 0.3, 0, 0] }), // the hood, lying on the back
      part(ball(0.15, 14, 10), '#c86a22', { at: [0, 1.5, -0.17], size: [1.15, 1, 0.62] }),
      part(box(0.3, 0.17, 0.05), '#c86a22', { at: [0, 0.96, onChest(0.96, 0.012)] }),
      ...[-1, 1].map((s) => part(tube(0.009, 0.009, 0.2, 6), '#fff3e0', { at: [s * 0.06, 1.42, onChest(1.42, 0.032)] })),
    ],
    ...sleeves('#d9772b', { r: 0.098, wrist: 0.082 }),
    ...trousers('#33527e', { hem: 0.092 }),
  }),
  football: () => {
    const stripes = (u) => (cell(u + 1 / 24, 12) % 2 ? '#f3ead8' : '#1f7a54');
    // a 10 on the back, on a green field
    const ten = [[-0.075, 0.03, 0.2, 0], [0.03, 0.03, 0.2, 0], [0.11, 0.03, 0.2, 0], [0.07, 0.1, 0.03, 0.085], [0.07, 0.1, 0.03, -0.085]];
    return {
      body: [
        part(wrap(CHEST), stripes, { size: FLAT }),
        part(box(0.3, 0.27, 0.02), '#1f7a54', { at: [0, 1.22, -onChest(1.22) + 0.002] }),
        ...ten.map(([x, w, h, y]) => part(box(w, h, 0.02), GOLD, { at: [-x, 1.22 + y, -onChest(1.22) - 0.01] })),
        part(ring(0.1, 0.02), GOLD, { at: [0, 1.61, 0], turn: [Math.PI / 2, 0, 0] }),
        part(ball(0.035, 10, 8), GOLD, { at: [0.12, 1.4, onChest(1.4) - 0.02], size: [1, 1.2, 0.4] }),
      ],
      bare: ['arms', 'legs'],
      ...sleeves('#1f7a54', { r: 0.1, wrist: 0.098, to: 0.42 }),
      ...both(() => [trouser('#f3ead8', { r: 0.13, hem: 0.135, to: 0.42 }), part(tube(0.078, 0.07, 0.3), '#1f7a54', { at: [0, -0.56, 0] }), part(tube(0.08, 0.08, 0.035), GOLD, { at: [0, -0.42, 0] })]),
    };
  },
  leather: () => ({
    body: [
      chest('#efe9df'),
      part(wrap(grow(CHEST.slice(0, 5), 0.03), { open: 0.36 }), '#221d1c', { size: FLAT, shine: true }),
      part(ring(0.292, 0.026), '#161212', { at: [0, 0.79, 0], turn: [Math.PI / 2, 0, 0], size: [0.96, 0.72, 1], shine: true }),
      ...[-1, 1].flatMap((s) => [
        part(box(0.014, 0.62, 0.014), '#c9ccd1', { at: [s * 0.107, 1.13, onChest(1.13, 0.018)], shine: true }),
        part(box(0.1, 0.2, 0.024), '#332b29', { at: [s * 0.13, 1.48, onChest(1.44, 0.012)], turn: [-0.32, 0, s * 0.35], shine: true }),
        part(box(0.09, 0.014, 0.014), '#c9ccd1', { at: [s * 0.185, 1.0, onChest(1.0, -0.018)], turn: [0, s * 0.6, s * 0.35], shine: true }),
      ]),
    ],
    ...sleeves('#221d1c', { r: 0.097, wrist: 0.08, shine: true }),
    ...trousers('#2b3a55'),
  }),
  suit: () => ({
    body: [
      chest('#fbf8f2'),
      part(wrap(grow([[0.262, 0.7], ...CHEST.slice(1, 5)], 0.022), { open: 0.27 }), '#1d2a4a', { size: FLAT }),
      part(wrap(grow([[0.262, 0.7], [0.265, 0.95], [0.276, 1.13]], 0.021)), '#1d2a4a', { size: FLAT }),
      part(box(0.05, 0.05, 0.03), '#a51d2d', { at: [0, 1.55, onChest(1.53, 0.004)] }),
      part(box(0.062, 0.36, 0.014), '#a51d2d', { at: [0, 1.33, onChest(1.33, 0.008)] }),
      ...[-1, 1].map((s) => part(box(0.075, 0.36, 0.018), '#141e38', { at: [s * 0.1, 1.33, onChest(1.33, 0.012)], turn: [0, s * 0.25, s * -0.2] })),
      part(box(0.07, 0.045, 0.014), '#fbf8f2', { at: [0.185, 1.4, onChest(1.4, -0.034)], turn: [0, 0.62, 0] }),
      ...buttons(GOLD, [1.05, 0.9], (y) => onChest(y, 0.018)),
    ],
    ...sleeves('#1d2a4a', { r: 0.09, wrist: 0.074 }),
    ...trousers('#1d2a4a'),
  }),
  thobe: () => ({
    body: [
      robe('#f6f3ec'),
      part(ring(0.1, 0.024), '#e4dfd2', { at: [0, 1.62, 0], turn: [Math.PI / 2, 0, 0] }),
      part(box(0.045, 0.42, 0.012), '#e4dfd2', { at: [0, 1.38, onRobe(1.38) - 0.002] }),
      part(box(0.09, 0.09, 0.012), '#e4dfd2', { at: [0.13, 1.36, onRobe(1.36) - 0.026], turn: [0, 0.45, 0] }),
      ...buttons('#b9ae98', [1.54, 1.44, 1.34, 1.24], (y) => onRobe(y)),
    ],
    ...sleeves('#f6f3ec', { r: 0.092, wrist: 0.088 }),
    ...trousers('#f6f3ec'),
  }),
  abaya: () => {
    const trim = (u, v) => (Math.abs(u - 0.5) > 0.479 || v < 0.045 ? GOLD : '#1b1a22');
    return {
      body: [robe(trim, 44)],
      ...sleeves('#1b1a22', { r: 0.095, wrist: 0.12 }),
      ...trousers('#1b1a22'),
      cuffs: [GOLD, 0.124],
    };
  },
  tatreez: () => {
    // the black village dress: a stitched panel on the chest, bands down the skirt and a stitched hem
    const N = 96;
    const H = 64;
    const cloth = (u, v) => {
      const x = cell(u, N);
      const y = cell(v, H);
      const off = Math.min(x, N - 1 - x); // stitches away from the middle of the front
      const red = (on) => (on ? '#d3242f' : '#17131a');
      if (y < 8) return y === 0 ? '#e9a13b' : red(stitched(x, y));
      if (y >= 40 && y < 58 && off < 10) return off === 9 || y === 40 ? '#e9a13b' : y % 8 === 3 && x % 8 === 0 ? '#3f9a5c' : red(stitched(x + 4, y));
      const band = off < 4 ? x + 4 : off >= 15 && off < 23 ? off - 15 : off >= 34 && off < 42 ? off - 34 : null;
      if (y < 38 && band !== null) return stitched(band, y) ? (y % 16 < 8 ? '#d3242f' : '#e9a13b') : '#17131a';
      return '#17131a';
    };
    return {
      body: [part(wrap(rows(ROBE, H), { n: N }), cloth, { size: [1, 1, 0.86] })],
      ...sleeves('#17131a', { r: 0.095, wrist: 0.11 }),
      ...trousers('#17131a'),
      cuffs: ['#d3242f', 0.114],
    };
  },
  gold: () => ({
    body: [
      robe((u, v) => ((cell(u, 48) + cell(v, 44)) % 4 ? '#d9a634' : '#f0cd6c'), 44, { shine: true }),
      part(ring(0.1, 0.028), '#fff1c4', { at: [0, 1.62, 0], turn: [Math.PI / 2, 0, 0], shine: true }),
      part(box(0.06, 1.3, 0.012), '#fff1c4', { at: [0, 0.88, 0.292], turn: [-0.075, 0, 0], shine: true }),
      ...buttons('#c81e3a', [1.5, 1.38, 1.26, 1.14], (y) => onRobe(y) + 0.012),
    ],
    ...sleeves('#d9a634', { r: 0.095, wrist: 0.1, shine: true }),
    ...trousers('#d9a634', { shine: true }),
    cuffs: ['#fff1c4', 0.104],
  }),

  // ---- on the feet
  sandals: (skin) => ({
    ...both(() => [
      part(ball(0.092, 14, 8), skin, { at: [0, -0.745, 0.05], size: [0.8, 0.5, 1.45] }),
      part(tube(0.1, 0.1, 0.03, 16), '#6b4022', { at: [0, -0.785, 0.05], size: [0.88, 1, 1.5] }),
      part(ring(0.078, 0.016, 14, Math.PI), '#7d4d2a', { at: [0, -0.775, 0.1], size: [1, 0.95, 2] }),
      part(ring(0.078, 0.014, 14), '#7d4d2a', { at: [0, -0.69, -0.01], turn: [Math.PI / 2, 0, 0] }),
    ]),
  }),
  sneakers: () => ({
    ...both(() => [
      part(ball(0.108, 16, 10), '#f7f5f0', { at: [0, -0.725, 0.05], size: [0.88, 0.68, 1.55] }),
      part(tube(0.108, 0.112, 0.055, 18), '#e2483d', { at: [0, -0.775, 0.05], size: [0.9, 1, 1.56] }),
      ...[-1, 1].map((s) => part(box(0.012, 0.03, 0.12), '#e2483d', { at: [s * 0.09, -0.715, 0.04], turn: [0.35, 0, 0] })),
      ...[0.1, 0.13].map((z) => part(box(0.075, 0.012, 0.014), '#e2483d', { at: [0, -0.665 - (z - 0.1) * 0.7, z], turn: [0.5, 0, 0] })),
      part(tube(0.098, 0.1, 0.05), '#f7f5f0', { at: [0, -0.665, 0] }),
    ]),
  }),
  boots: () => ({
    ...both(() => [
      ...shoe('#7a4a24', '#2b1a10'),
      part(tube(0.108, 0.098, 0.3, 14), '#7a4a24', { at: [0, -0.59, 0] }),
      part(tube(0.114, 0.114, 0.045, 14), '#c79a63', { at: [0, -0.45, 0] }),
      ...[-0.52, -0.58, -0.64].map((y) => part(box(0.08, 0.012, 0.016), '#e9d2a8', { at: [0, y, 0.1] })),
    ]),
  }),

  // no shoes, as in a mosque; nobody buys these
  barefoot: (skin) => ({
    ...both(() => [part(ball(0.088, 14, 8), skin, { at: [0, -0.75, 0.045], size: [0.8, 0.55, 1.45] }), part(tube(0.06, 0.066, 0.12), skin, { at: [0, -0.71, 0] })]),
  }),

  // ---- extras: on the face, around the neck, on the back
  sunglasses: () => ({
    body: [
      ...[-1, 1].flatMap((s) => [
        part(tube(0.066, 0.066, 0.018, 18), '#0d0d12', { at: [s * 0.078, 1.8, 0.2], turn: [Math.PI / 2, 0, s * -0.22], size: [1.05, 1, 0.88], shine: true }),
        part(ring(0.066, 0.009, 18), GOLD, { at: [s * 0.078, 1.8, 0.207], turn: [0, s * 0.22, 0], size: [1.05, 0.88, 1], shine: true }),
        part(box(0.01, 0.014, 0.2), GOLD, { at: [s * 0.186, 1.81, 0.095], turn: [0, s * -0.22, 0], shine: true }),
      ]),
      part(box(0.05, 0.012, 0.012), GOLD, { at: [0, 1.815, 0.216], shine: true }),
    ],
  }),
  kufiya: () => {
    // black and white around the neck, with its corner on the chest
    const net = (u, v, n, m) => (cell(v, m) === 0 || (cell(u, n) % 2) === (cell(v, m) % 2) ? '#17151a' : '#f7f3ea');
    return {
      body: [
        part(wrap(rows([[0.365, 1.37], [0.345, 1.46], [0.26, 1.57], [0.19, 1.64]], 7), { n: 40 }), (u, v) => net(u, v, 40, 7), { size: [1, 1, 0.9] }),
        part(new THREE.TorusGeometry(0.165, 0.05, 10, 32), (u, v) => net(u, v, 32, 10), { at: [0, 1.625, 0.01], turn: [Math.PI / 2 + 0.12, 0, 0] }),
        part(new THREE.ConeGeometry(0.21, 0.34, 32, 8, true), (u, v) => net(u, 1 - v, 32, 8), { at: [0, 1.29, 0.235], turn: [Math.PI + 0.1, 0, 0], size: [1, 1, 0.42] }),
      ],
    };
  },
  chain: () => {
    // it lies on the chest, a little out so that it also shows over thick clothes
    const links = Array.from({ length: 15 }, (_, i) => {
      const a = (i / 14) * 2 - 1;
      const x = Math.sin((a * Math.PI) / 2) * 0.17;
      const y = 1.36 + 0.25 * a * a;
      return new THREE.Vector3(x, y, 0.74 * Math.sqrt(Math.max(0, onChest(y) ** 2 / 0.5476 - x * x)) + 0.045 + 0.05 * a * a);
    });
    return {
      body: [
        part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(links), 40, 0.017, 8), GOLD, { shine: true }),
        part(tube(0.07, 0.07, 0.026, 20), GOLD, { at: [0, 1.29, 0.262], turn: [Math.PI / 2 - 0.05, 0, 0], shine: true }),
        part(ring(0.07, 0.012, 20), '#fff1c4', { at: [0, 1.29, 0.276], shine: true }),
        part(box(0.055, 0.055, 0.02), '#fff1c4', { at: [0, 1.29, 0.276], turn: [0, 0, Math.PI / 4], shine: true }),
      ],
    };
  },
  backpack: () => ({
    body: [
      part(ball(0.25, 18, 14), '#2f8f9d', { at: [0, 1.22, -0.33], size: [0.92, 1.1, 0.6] }),
      part(ball(0.16, 14, 10), '#23707b', { at: [0, 1.12, -0.44], size: [1.05, 0.85, 0.55] }),
      part(box(0.24, 0.014, 0.014), '#f2c14e', { at: [0, 1.19, -0.515] }),
      part(ring(0.05, 0.014, 14, Math.PI), '#1b5861', { at: [0, 1.49, -0.3] }),
      ...[-1, 1].map((s) => part(ring(0.2, 0.026, 22), '#23707b', { at: [s * 0.17, 1.33, -0.02], turn: [0, Math.PI / 2, 0], size: [1.28, 1.2, 1] })),
    ],
  }),
  balloons: () => ({
    body: [['#e8423f', 0.62, 2.14, -0.12, 0.17], ['#f2b632', 0.44, 2.3, -0.32, 0.16], ['#3b8fd9', 0.74, 1.92, -0.36, 0.15]].flatMap(([color, x, y, z, r]) => {
      const from = new THREE.Vector3(0.28, 1.0, -0.12);
      const to = new THREE.Vector3(x, y - r * 1.2, z);
      const line = new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 1, 0.006, 5);
      return [part(line, '#f4efe4'), part(ball(r, 16, 12), color, { at: [x, y, z], size: [1, 1.2, 1], shine: true }), part(new THREE.ConeGeometry(0.03, 0.04, 8), color, { at: [x, y - r * 1.22, z] })];
    }),
  }),
  oud: () => {
    // carried slung across the back
    const tilt = { turn: [0, 0, -0.62] };
    const lay = (x, y) => [x * Math.cos(-0.62) - y * Math.sin(-0.62), 1.16 + x * Math.sin(-0.62) + y * Math.cos(-0.62)];
    const at = (x, y, z) => [...lay(x, y), z];
    return {
      body: [
        part(ball(0.26, 20, 14), (u) => (cell(u, 20) % 2 ? '#8a4b1f' : '#b06a30'), { at: at(0, 0, -0.27), size: [0.88, 1.15, 0.55], ...tilt }),
        part(tube(0.262, 0.262, 0.02, 28), '#e3b877', { at: at(0, 0, -0.41), turn: [Math.PI / 2, -0.62, 0], size: [0.88, 1, 1.15] }),
        part(tube(0.07, 0.07, 0.026, 18), '#2a160b', { at: at(0, 0.07, -0.414), turn: [Math.PI / 2, 0, 0] }),
        part(box(0.055, 0.42, 0.04), '#3a200f', { at: at(0, 0.44, -0.4), ...tilt }),
        part(box(0.05, 0.2, 0.035), '#3a200f', { at: at(0, 0.68, -0.33), turn: [0.9, 0, -0.62] }),
        part(box(0.13, 0.025, 0.03), '#3a200f', { at: at(0, -0.17, -0.425), ...tilt }),
        ...[-0.015, 0, 0.015].map((x) => part(box(0.004, 0.8, 0.004), '#fbf4e4', { at: at(x, 0.23, -0.432), ...tilt })),
        part(ring(0.34, 0.018, 30), '#5b3216', { at: [0, 1.22, 0], turn: [0, 0, 0.75], size: [0.62, 1.12, 1] }),
      ],
    };
  },
  bisht: () => {
    // the cloak of big days, open at the front, over whatever is worn under it
    const line = grow([[0.43, 0.13], [0.39, 0.5], [0.335, 0.92], [0.32, 1.3], [0.3, 1.46], [0.215, 1.585], [0.15, 1.63]], 0.012);
    const cloth = (u, v) => (Math.min(u, 1 - u) < 0.03 ? GOLD : v > 0.955 ? GOLD : '#33241c');
    return {
      body: [part(wrap(rows(line, 40), { open: 0.42, n: 68 }), cloth, { size: [1, 1, 0.92] })],
      ...sleeves('#33241c', { r: 0.112, wrist: 0.135, to: 0.92 }),
      cuffs: [GOLD, 0.14, 0.9],
    };
  },
};

const FOOTWEAR = ['sandals', 'sneakers', 'boots'];
const HEADWEAR = ['beanie', 'cap', 'tarboush', 'shemagh', 'hijab', 'crown'];
// the same clothes for inside a mosque: shoes off, and a girl covers her hair
export const mosqueLook = (look, girl) => [...look.filter((k) => !FOOTWEAR.includes(k) && !(girl && HEADWEAR.includes(k))), 'barefoot', ...(girl ? ['hijab'] : [])];

// ---- Dressing somebody --------------------------------------------------------------------------------
const JOINTS = ['body', 'armL', 'armR', 'legL', 'legR'];

function skinParts(skin, girl) {
  const dark = '#241710';
  return {
    body: [
      part(ball(0.2, 20, 14), skin, { at: [0, 1.79, 0], size: [0.96, 1.06, 1] }),
      part(tube(0.075, 0.085, 0.14), skin, { at: [0, 1.62, 0] }),
      part(ball(0.03, 8, 6), skin, { at: [0, 1.765, 0.196], size: [0.9, 1, 1] }),
      ...[-1, 1].flatMap((s) => [
        part(ball(0.042, 8, 6), skin, { at: [s * 0.19, 1.78, 0], size: [0.5, 1, 0.8] }),
        part(ball(0.026, 10, 8), dark, { at: [s * 0.072, 1.805, 0.178], size: [0.85, 1.15, 0.6] }),
        part(ball(0.008, 6, 4), '#ffffff', { at: [s * 0.072 + 0.009, 1.816, 0.194] }),
        part(box(0.062, 0.012, 0.014), dark, { at: [s * 0.074, 1.857, 0.176], turn: [-0.3, s * 0.35, s * 0.02] }),
        ...(girl ? [part(box(0.03, 0.009, 0.012), dark, { at: [s * 0.104, 1.828, 0.176], turn: [0, s * 0.5, s * 0.6] })] : []), // lashes
      ]),
      part(ring(0.055, 0.009, 12, Math.PI * 0.7), '#6b2a22', { at: [0, 1.752, 0.186], turn: [0.3, 0, Math.PI * 1.15] }),
    ],
    ...Object.fromEntries([[-1, 'armL'], [1, 'armR']].map(([s, k]) => [k, [part(ball(0.066, 10, 8), skin, { at: [s * HAND[0], HAND[1], 0], size: [0.8, 1.15, 0.95] })]])),
  };
}
const hair = () => [part(dome(0.212, 20, 8, 0.52), HAIR, { at: [0, 1.815, -0.012], turn: [-0.42, 0, 0], size: [1, 1.03, 1.02] })];

// long, down the back, with a pink bow on the lock at each side
const longHair = () => [
  ...hair(),
  part(wrap([[0.22, 1.42], [0.25, 1.52], [0.238, 1.66], [0.214, 1.86]], { open: 1.12 }), HAIR, { at: [0, 0, -0.03] }),
  part(ball(0.22, 18, 10), HAIR, { at: [0, 1.46, -0.12], size: [1, 0.66, 0.66] }),
  ...[-1, 1].flatMap((s) => [
    part(ball(0.06, 12, 12), HAIR, { at: [s * 0.2, 1.56, 0.1], turn: [-0.12, 0, s * 0.05], size: [0.85, 4, 0.9] }), // a lock in front of the shoulder
    ...[-1, 1].map((k) => part(new THREE.ConeGeometry(0.036, 0.07, 10), '#ff6fae', { at: [s * 0.205 + k * 0.034, 1.655, 0.165], turn: [0, 0, k * Math.PI / 2], size: [1, 1, 0.6] })),
    part(ball(0.017, 8, 6), '#d4558c', { at: [s * 0.205, 1.655, 0.172] }),
  ]),
];

const fabric = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
const shiny = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25, side: THREE.DoubleSide });

// The meshes' shapes for one look, one or two (matt and shining) for each joint.
function sew(skin, look, girl) {
  const parts = skinParts(skin, girl);
  for (const j of JOINTS) parts[j] ||= [];
  const has = (keys) => keys.find((k) => look.includes(k));
  const worn = [...(has(['hoodie', 'football', 'leather', 'suit', 'thobe', 'abaya', 'tatreez', 'gold']) ? [] : [girl ? 'hartnaGirl' : 'hartna']), ...(has([...FOOTWEAR, 'barefoot']) ? [] : [girl ? 'shoesGirl' : 'shoes']), ...look];
  let bald = false;
  for (const key of worn) {
    const p = PIECES[key](skin);
    bald ||= p.bald;
    for (const j of JOINTS) if (p[j]) parts[j].push(...p[j]);
    if (p.cuffs) {
      const [color, r, to = 0.97] = p.cuffs;
      for (const [s, j] of [[-1, 'armL'], [1, 'armR']]) parts[j].push(part(tube(r, r, 0.03, 14), color, { at: [s * Math.sin(ARM) * 0.56 * to, -Math.cos(ARM) * 0.56 * to, 0], turn: [0, 0, s * ARM] }));
    }
    if (p.bare) {
      for (const [s, j] of [[-1, 'armL'], [1, 'armR']]) parts[j].push(...sleeve(s, skin, { r: 0.066, wrist: 0.056 }));
      for (const j of ['legL', 'legR']) parts[j].push(trouser(skin, { r: 0.085, hem: 0.066 }));
    }
  }
  if (!bald) parts.body.push(...(girl ? longHair() : hair()));
  const sewn = {};
  for (const j of JOINTS) {
    sewn[j] = [];
    for (const [material, some] of [[fabric, parts[j].filter((g) => !g.userData.shine)], [shiny, parts[j].filter((g) => g.userData.shine)]]) {
      if (some.length) sewn[j].push([mergeGeometries(some), material]);
      some.forEach((g) => g.dispose());
    }
  }
  return sewn;
}

const phoneGeo = new THREE.BoxGeometry(0.09, 0.16, 0.02);
const phoneMat = new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.85 });
const screenGeo = new THREE.PlaneGeometry(0.075, 0.14).translate(0, 0, 0.011);
const screenMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.1, 1.8) });
const pickGeo = new THREE.CylinderGeometry(0.5, 0.5, 2.0, 6);
const pickMat = new THREE.MeshBasicMaterial({ visible: false });

const closet = new Map(); // people in the same clothes share the same shapes

// look: keys of CLOTHES. girl: long hair, and pink instead of the city's own clothes. keep = false: shapes for a moment only (the fitting room), the caller calls dispose().
export function buildPerson(skin, look = [], { girl = false, keep = true, phone: withPhone = true } = {}) {
  const key = `${skin}|${girl}|${[...look].sort()}`;
  let sewn = closet.get(key);
  if (!sewn) {
    sewn = sew(skin, look, girl);
    if (keep) closet.set(key, sewn);
  }
  const at = { body: [0, 0, 0], armL: [-0.3, 1.49, 0], armR: [0.3, 1.49, 0], legL: [-0.115, 0.8, 0], legR: [0.115, 0.8, 0] };
  const group = new THREE.Group();
  const joints = {};
  for (const j of JOINTS) {
    const g = (joints[j] = new THREE.Group());
    g.position.set(...at[j]);
    for (const [geometry, material] of sewn[j]) {
      const m = new THREE.Mesh(geometry, material);
      m.castShadow = true;
      g.add(m);
    }
    group.add(g);
  }
  const phone = new THREE.Mesh(phoneGeo, phoneMat);
  phone.position.set(HAND[0], HAND[1] - 0.02, 0.07);
  phone.add(new THREE.Mesh(screenGeo, screenMat));
  phone.visible = withPhone;
  joints.armR.add(phone);
  const hit = new THREE.Mesh(pickGeo, pickMat);
  hit.position.y = 1;
  group.add(hit);
  const dispose = () => closet.get(key) !== sewn && JOINTS.forEach((j) => sewn[j].forEach(([g]) => g.dispose()));
  const stride = look.some((k) => ['thobe', 'abaya', 'tatreez', 'gold'].includes(k)) ? 0.5 : 1; // shorter steps, so the legs stay inside a long dress
  return { group, ...joints, phone, hit, stride, dispose };
}
