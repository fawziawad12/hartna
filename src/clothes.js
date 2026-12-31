import * as THREE from 'three';
import { figure, reshape } from './figure.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TAU, GOLD, box, ball, dome, tube, ring, wrap, coarsely, hand, rows, cell, FLAT, CHEST, ROBE, grow, chest, robe, front, onChest, onRobe, ARM, HAND, sleeve, sleeves, trouser, trousers, shoe, both, buttons, fur, lock, part } from './tailor.js';
import { faceParts } from './faces.js';
import { HAIRSTYLES, firstHair, hairColor } from './hair.js';
import { LOOKS } from './looks.js';
import { COLLECTION } from './collection.js';
import { WINTER } from './winter.js';
import { material } from './prints.js';
import { CLOTHES } from './economy.js';

// How the people and their clothes look. What can be bought, and for how much, is CLOTHES in economy.js;
// every key there has a drawing in PIECES here.
//
// A person is five joints: the body, two arms, two legs. A piece adds parts to any of them, and all parts of a joint
// are merged into one mesh with painted corners, so clothes cost nothing extra to draw however many people wear them.
// Faces look towards +z. Arms hang from the shoulder and legs from the hip: there y = 0 is the joint.

// Everybody can choose one for free; the keys are also in set_skin() (039_white_outfit.sql).
export const SKINS = [
  { key: 'white', ar: 'أبيض', color: '#ffdcc8' },
  { key: 'fair', ar: 'فاتح', color: '#f1c9a5' },
  { key: 'wheat', ar: 'حنطي', color: '#e0ac85' },
  { key: 'tan', ar: 'أسمر فاتح', color: '#c68b5e' },
  { key: 'brown', ar: 'أسمر', color: '#a8714a' },
  { key: 'dark', ar: 'أسمر غامق', color: '#8d5a3b' },
];
// who has not chosen keeps the color they always had, one of the last five
export const skinOf = (rng, chosen) => {
  const given = SKINS[1 + Math.floor(rng() * 5)];
  return (SKINS.find((s) => s.key === chosen) || given).color;
};

// Palestinian cross-stitch: crosses and diamonds, repeated every 8 x 8 stitches
const STITCH = ['...##...', '..#..#..', '.#.##.#.', '#.#..#.#', '#.#..#.#', '.#.##.#.', '..#..#..', '...##...'];
const stitched = (x, y) => STITCH[((y % 8) + 8) % 8][((x % 8) + 8) % 8] === '#';

// ---- The pieces ----------------------------------------------------------------------------------------
// Each one gets the colors of the skin and the hair, and returns parts by joint. bald: it brings what shows of the hair, or none. tuck: moves hair under the piece. bare: skin instead of the city's own clothes there.
const PIECES = {
  ...LOOKS, // the printed ones
  ...COLLECTION, // the many of 2026-12-29
  ...WINTER, // Santa and the snow

  // ---- on the head
  beanie: () => ({
    body: [
      part(dome(0.24, 22, 8, 0.47), (u) => (cell(u, 22) % 2 ? '#b9382f' : '#cf4a3d'), { at: [0, 1.82, -0.012], turn: [-0.14, 0, 0], size: [1, 1.12, 1] }),
      part(ring(0.222, 0.036), '#f1e7d6', { at: [0, 1.845, -0.008], turn: [Math.PI / 2 - 0.14, 0, 0] }),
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
  furcoat: (skin) => {
    // a cream jacket with a fur collar and a bow at the waist, over a pleated skirt and thick white tights
    const CREAM = '#f3e8d9';
    const COAT = [[0.318, 0.72], [0.3, 0.84], [0.268, 1.0], [0.282, 1.14], [0.292, 1.3], [0.282, 1.46], [0.205, 1.57], [0.095, 1.63]];
    const depth = 0.8;
    const SKIRT = wrap(rows([[0.36, 0.53], [0.335, 0.63], [0.285, 0.78]], 3), { n: 72 });
    const p = SKIRT.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const fold = 1 + (Math.floor(i / 4) % 3 === 0 ? -0.07 : 0.015) * Math.min(1, (0.8 - p.getY(i)) * 5);
      p.setXYZ(i, p.getX(i) * fold, p.getY(i), p.getZ(i) * fold);
    }
    SKIRT.computeVertexNormals();
    const z = (y) => front(COAT, y, depth);
    const collar = (out, drop) =>
      new THREE.CatmullRomCurve3([[0, 1.27 - drop, z(1.27) + 0.02], [-0.075 - out, 1.4, z(1.4) + 0.005], [-0.165 - out, 1.53, 0.12], [-0.165 - out, 1.6, -0.03], [0, 1.6 - out * 0.5, -0.15 - out], [0.165 + out, 1.6, -0.03], [0.165 + out, 1.53, 0.12], [0.075 + out, 1.4, z(1.4) + 0.005], [0, 1.27 - drop, z(1.27) + 0.02]].map((q) => new THREE.Vector3(...q)));
    const cuff = (s) => {
      const [x, y] = [s * Math.sin(ARM) * 0.52, -Math.cos(ARM) * 0.52];
      return fur(new THREE.CatmullRomCurve3(Array.from({ length: 8 }, (_, i) => new THREE.Vector3(x + Math.sin((i / 8) * TAU) * 0.092, y + Math.sin((i / 8) * TAU) * s * 0.012, Math.cos((i / 8) * TAU) * 0.092)), true), 60, 0.043, { closed: true });
    };
    return {
      body: [
        part(wrap(COAT, { n: 32 }), CREAM, { size: [1, 1, depth] }),
        // open at the neck, down to where the collar meets
        part(new THREE.LatheGeometry(rows(grow(COAT, 0.004), 22).slice(14).map(([r, y]) => new THREE.Vector2(r, y)), 14, -0.7, 1.4), (u, v) => (Math.abs(u - 0.5) * 2 < Math.max(0, v - 0.05) * 0.95 ? skin : CREAM), { at: [0, 0.008, 0], size: [1, 1, depth] }),
        part(SKIRT, '#fffaf2', { size: [1, 1, 0.86] }),
        ...fur(collar(0, 0), 150, 0.062),
        ...fur(collar(0.06, 0.035), 170, 0.064),
        part(tube(0.281, 0.283, 0.055, 28), '#e6d7c2', { at: [0, 1.0, 0], size: [1, 1, depth] }),
        // the bow
        part(ball(0.032, 10, 8), '#e6d7c2', { at: [0, 1.0, z(1.0) + 0.03], size: [1, 1.1, 0.8] }),
        ...[-1, 1].flatMap((s) => [
          part(ball(0.07, 12, 8), '#efe2d0', { at: [s * 0.075, 1.015, z(1.0) + 0.026], turn: [0, s * 0.25, s * 0.18], size: [1.15, 0.72, 0.5] }),
          part(box(0.042, 0.19, 0.014), '#efe2d0', { at: [s * 0.04, 0.905, z(0.9) + 0.016], turn: [-0.12, 0, s * 0.2] }),
        ]),
      ],
      armL: [...sleeve(-1, CREAM, { r: 0.095, wrist: 0.112, to: 0.94 }), ...cuff(-1)],
      armR: [...sleeve(1, CREAM, { r: 0.095, wrist: 0.112, to: 0.94 }), ...cuff(1)],
      ...trousers('#fbf6ee', { r: 0.1, hem: 0.066 }),
    };
  },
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

  whiteboots: () => ({
    ...both(() => [
      part(ball(0.1, 16, 10), '#fbf5ea', { at: [0, -0.728, 0.055], size: [0.95, 0.62, 1.62] }),
      part(tube(0.1, 0.104, 0.03, 18), '#d9c9b2', { at: [0, -0.785, 0.055], size: [0.95, 1, 1.62] }),
      part(ball(0.1, 14, 10), '#fbf5ea', { at: [0, -0.725, -0.005], size: [0.97, 0.75, 1] }),
      part(tube(0.113, 0.099, 0.38, 16), '#fbf5ea', { at: [0, -0.56, 0] }),
      part(tube(0.12, 0.119, 0.06, 16), '#ede0cd', { at: [0, -0.385, 0] }),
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
  handbag: () => {
    // a small quilted bag with a chain, in the left hand
    const [x, y] = [-HAND[0] - 0.045, HAND[1] - 0.25];
    const face = [-1, 1].flatMap((side) => [
      ...[-0.066, 0, 0.066].flatMap((d) => [-1, 1].map((t) => part(box(0.006, 0.125, 0.006), '#d8c8b0', { at: [x + d, y - 0.012, side * 0.05], turn: [0, 0, t * 0.62] }))),
    ]);
    const arc = new THREE.CatmullRomCurve3([[-0.085, 0.07], [-0.07, 0.17], [0, 0.245], [0.07, 0.17], [0.085, 0.07]].map(([a, b]) => new THREE.Vector3(x + a + (b / 0.245) * 0.045, y + b, 0)));
    return {
      armL: [
        part(box(0.215, 0.15, 0.085), '#f5ecde', { at: [x, y, 0] }),
        ...[-1, 1].map((s) => part(tube(0.0425, 0.0425, 0.15, 12), '#f5ecde', { at: [x + s * 0.107, y, 0] })),
        part(tube(0.044, 0.044, 0.235, 14), '#efe3d1', { at: [x, y + 0.072, 0], turn: [0, 0, Math.PI / 2] }),
        ...face,
        part(box(0.05, 0.034, 0.012), GOLD, { at: [x, y + 0.035, 0.052], shine: true }),
        ...[-0.022, 0.022].flatMap((dz) =>
          Array.from({ length: 17 }, (_, i) => {
            const p = arc.getPointAt(i / 16);
            return part(new THREE.TorusGeometry(0.013, 0.005, 5, 8), '#e9cf9a', { at: [p.x, p.y, dz * (1 - i % 2 * 0.1)], turn: [0, i % 2 ? Math.PI / 2 : 0, 0], shine: true });
          }),
        ),
      ],
    };
  },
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
};

const keysOf = (place) => CLOTHES.filter((c) => c.on === place).map((c) => c.key);
const WHOLE = keysOf('body'); // instead of the city's own clothes
const FOOTWEAR = keysOf('feet');
const HEADWEAR = ['beanie', 'cap', 'tarboush', 'crown', 'buckethat', 'backcap', 'gradcap', 'chefhat', 'pilotcap', 'fedora', 'turban', 'beret', 'strawhat', 'santahat', 'elfhat', 'snowhat', 'ushanka']; // press the hair to the head
const SCARVES = ['hijab', 'khimar', 'niqab', 'blushhijab', 'satinhijab', 'turbanhijab', 'snowhijab']; // cover all the hair
const LONG = ['thobe', 'abaya', 'tatreez', 'gold', 'greythobe', 'qumbaz', 'graduate', 'camelcoat', 'doctor', 'sunny', 'schoolskirt', 'santadress', 'farwa', 'parka'];
const FLOOR = ['gown', 'rosedress', 'blushdress', 'jilbab', 'princess', 'kaftan', 'lilac', 'openabaya', 'ruby', 'snowqueen']; // down to the ground
const DRAPED = ['shawl', 'khimar', 'niqab', 'waves', 'halfup', 'straight', 'longcurls']; // the arms stay behind these
// the same clothes for inside a mosque: shoes off, and a girl covers her hair
export const mosqueLook = (look, girl) => {
  const covered = !girl || look.some((k) => SCARVES.includes(k));
  return [...look.filter((k) => !FOOTWEAR.includes(k) && (covered || !keysOf('head').includes(k))), 'barefoot', ...(covered ? [] : ['hijab'])];
};

// ---- Dressing somebody --------------------------------------------------------------------------------
const JOINTS = ['body', 'armL', 'armR', 'legL', 'legR'];

function skinParts(skin, girl, face) {
  return {
    body: [
      part(tube(0.075, 0.085, 0.14), skin, { at: [0, 1.62, 0] }),
      ...faceParts(skin, girl, face),
    ],
    ...Object.fromEntries([[-1, 'armL'], [1, 'armR']].map(([s, k]) => [k, hand(s, skin)])),
  };
}
const fabric = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
const shiny = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25, side: THREE.DoubleSide });

// Everything is sewn for a head of one size; here the head and all that is on it become smaller, more and more from the neck up.
const smallerHead = (g, size) => {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < 1.52) continue;
    const t = Math.min(1, (y - 1.52) / 0.16);
    const k = 1 - (1 - size) * t * t * (3 - 2 * t);
    p.setXYZ(i, p.getX(i) * k, y < 1.6 ? y : 1.6 + (y - 1.6) * size, p.getZ(i) * k);
  }
};

// Hair stays inside a hat: what would come through is pressed to the head.
const underHat = (g) => {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i) - 1.82, p.getZ(i) + 0.01];
    if (y < 0) continue;
    const k = 0.205 / Math.hypot(x, y, z);
    if (k < 1) p.setXYZ(i, x * k, 1.82 + y * k, z * k - 0.01);
  }
  return g;
};

// The meshes' shapes for one look: for each joint one matt, one shining, and one for each print.
function sew(skin, look, { girl, face, hair }) {
  const parts = skinParts(skin, girl, face);
  for (const j of JOINTS) parts[j] ||= [];
  const has = (keys) => keys.some((k) => look.includes(k));
  const style = look.find((k) => HAIRSTYLES[k]);
  const clothes = look.filter((k) => PIECES[k]);
  const worn = [...(has(WHOLE) ? [] : [girl ? 'hartnaGirl' : 'hartna']), ...(has([...FOOTWEAR, 'barefoot']) ? [] : [girl ? 'shoesGirl' : 'shoes']), ...clothes];
  const color = hairColor(hair);
  const pieces = worn.map((key) => PIECES[key](skin, color));
  if (!pieces.some((p) => p.bald)) {
    const hat = has(HEADWEAR);
    const mine = style ? HAIRSTYLES[style](color, hat) : firstHair(girl, color, hat);
    const tuck = pieces.find((p) => p.tuck)?.tuck || (hat && underHat);
    parts.body.push(...(tuck ? mine.map(tuck) : mine));
  }
  for (const p of pieces) {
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
  const { shape } = figure(girl);
  for (const j of JOINTS) for (const g of parts[j]) reshape(g, shape[j]);
  for (const g of parts.body) smallerHead(g, girl ? 0.87 : 0.92);
  const sewn = {};
  for (const j of JOINTS) {
    sewn[j] = [];
    const cloths = new Map();
    for (const g of parts[j]) {
      const { print, shine, hair: strands } = g.userData;
      const m = strands ? material('strands') : print ? (print.draw ? material(print.name, print.draw) : material(print)) : shine ? shiny : fabric;
      cloths.set(m, [...(cloths.get(m) || []), g]);
    }
    for (const [m, some] of cloths) {
      sewn[j].push([mergeGeometries(some), m]);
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

const FAR = 14; // from here on the simpler shapes will do
const closet = new Map(); // people in the same clothes share the same shapes

// look: keys of CLOTHES. girl: long hair, and pink instead of the city's own clothes. keep = false: shapes for a moment only (the fitting room), the caller calls dispose().
export function buildPerson(skin, look = [], { girl = false, face = null, hair = null, keep = true, phone: withPhone = true } = {}) {
  const key = `${skin}|${girl}|${face}|${hair}|${[...look].sort()}`;
  let sewn = closet.get(key);
  if (!sewn) {
    const colors = { girl, face, hair };
    // the second one is for far away, only for people who stay in the city
    sewn = [sew(skin, look, colors), ...(keep ? [coarsely(() => sew(skin, look, colors))] : [])];
    if (keep) closet.set(key, sewn);
  }
  const { at: { arm: [ax, ay], leg }, size } = figure(girl);
  const at = { body: [0, 0, 0], armL: [-ax, ay, 0], armR: [ax, ay, 0], legL: [-leg, 0.8, 0], legR: [leg, 0.8, 0] };
  const group = new THREE.Group();
  const joints = {};
  for (const j of JOINTS) {
    const g = (joints[j] = new THREE.Group());
    g.position.set(...at[j]);
    if (j !== 'body') g.scale.set(...size[j.slice(0, 3)]);
    const [near, far] = sewn.map((s) => {
      const meshes = new THREE.Group();
      for (const [geometry, cloth] of s[j]) {
        const m = new THREE.Mesh(geometry, cloth);
        m.castShadow = !cloth.userData.noShadow;
        meshes.add(m);
      }
      return meshes;
    });
    g.add(far ? new THREE.LOD().addLevel(near, 0).addLevel(far, FAR) : near);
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
  const dispose = () => closet.get(key) !== sewn && sewn.forEach((s) => JOINTS.forEach((j) => s[j].forEach(([g]) => g.dispose())));
  const stride = look.some((k) => FLOOR.includes(k)) ? 0.2 : look.some((k) => LONG.includes(k)) ? (girl ? 0.5 : 0.35) : girl && !look.some((k) => WHOLE.includes(k)) ? 0.5 : 1; // shorter steps, so the legs stay inside a long dress
  const reach = look.some((k) => DRAPED.includes(k)) ? 0.1 : 2; // how far the arms go forward: not through long hair or a shawl
  return { group, ...joints, phone, hit, stride, reach, dispose };
}
