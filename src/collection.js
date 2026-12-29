import * as THREE from 'three';
import { ARM, GOLD, HAND, TAU, around, ball, both, box, cord, dome, grow, line3, onChest, part, printed, ring, shoe, sleeves, surface, tube, wideAt } from './tailor.js';
import { BUST, DEEP, arm, arms, bodice, breast, coins, collarFlaps, foreArm, garland, hood, mix, onFront, round, skirt, wrist } from './looks.js';

// The collection of 2026-12-29: jackets, uniforms, dresses and everything that goes with them. Pieces as in PIECES in clothes.js, printed cloth in prints.js.

// ---- What several of them share --------------------------------------------------------------------------
const TOP = [[0.262, 0.81], [0.285, 0.86], [0.292, 1.0], [0.3, 1.3], [0.284, 1.46], [0.208, 1.575], [0.125, 1.625]];
const FLAT = 0.78;
const top = (cloth, { by = 0, points = TOP, depth = FLAT, ...o } = {}) => {
  const g = around(grow(points, by), { depth, nu: 52, nv: 16, ...o });
  return cloth.startsWith('#') ? part(g, cloth) : printed(g, cloth);
};
const belt = (cloth, y, r, h = 0.06, o = {}) => part(tube(r, r, h, 32), cloth, { at: [0, y, 0], size: [1, 1, FLAT + 0.02], ...o });
const legs = (cloth, { r = 0.122, hem = 0.106, cuff, to = 0.75 } = {}) => both(() => {
  const g = tube(r, hem, to, 18);
  const at = [0, 0.035 - to / 2, 0];
  return [cloth.startsWith('#') ? part(g, cloth, { at }) : printed(g, cloth, { at }), ...(cuff ? [part(tube(hem + 0.004, hem + 0.004, 0.04, 18), cuff, { at: [0, 0.055 - to, 0] })] : [])];
});
const crew = (color, r = 0.122, thick = 0.02) => part(ring(r, thick, 28), color, { at: [0, 1.61, 0.004], turn: [Math.PI / 2 + 0.1, 0, 0] });
const lay = (points, depth, by) => onFront(points, depth, by);
// the turned back edges of a jacket: from the neck down to `low`, meeting there
const lapels = (points, depth, color, { by = 0.012, low = 1.16, high = 1.575, wide = 0.085, gap = 0.012, notch = true, shine = false } = {}) => [-1, 1].map((s) => part(surface((u, v) => {
  const y = low + (high - low) * v;
  const inner = gap + (0.088 - gap) * v ** 0.9;
  const w = wide * Math.min(1, v * 2.2) * (notch && v > 0.74 && v < 0.82 ? 0.72 : 1) * (v > 0.82 ? 0.9 : 1);
  return lay(points, depth, by + 0.012 * Math.sin(u * Math.PI))(s * (inner + w * u), y - u * 0.012);
}, 5, 24), color, { shine }));
const onArm = (s, t, out = 0) => [s * (Math.sin(ARM) * 0.56 * t + out), -Math.cos(ARM) * 0.56 * t, 0];
// a long coat that stays open at the front
const COAT = [[0.385, 0.36], [0.35, 0.7], [0.318, 1.0], [0.322, 1.3], [0.304, 1.46], [0.22, 1.585], [0.135, 1.64]];
const coat = (color, { points = COAT, open = (v) => 0.3 + 0.12 * v, depth = 0.82, by = 0 } = {}) => part(around(grow(points, by), { from: open, to: (v) => TAU - open(v), depth, nu: 60, nv: 20, fold: (a, v) => 1 + Math.sin(a * 9) * 0.012 * (1 - v) }), color);
const sit = (s, y, x, points, depth, by) => lay(points, depth, by)(s * x, y);
const tie = (color, points, depth, by, { low = 1.12, stripe } = {}) => {
  const at = lay(points, depth, by);
  return [
    part(box(0.046, 0.044, 0.03), color, { at: at(0, 1.555), turn: [-0.4, 0, 0] }),
    part(surface((u, v) => {
      const y = low + (1.535 - low) * v;
      const w = v < 0.12 ? 0.034 * (v / 0.12) : 0.034 - 0.014 * v;
      return at((u - 0.5) * 2 * w, y);
    }, 2, 24), stripe ? (u, v) => (Math.floor((v * 9 + u * 0.8)) % 2 ? stripe : color) : color),
  ];
};
const bow = (color, y, z, big = 1, o = {}) => [
  part(ball(0.02 * big, 10, 8), color, { at: [0, y, z + 0.008], ...o }),
  ...[-1, 1].map((s) => part(ball(0.045 * big, 12, 8), color, { at: [s * 0.046 * big, y, z], turn: [0, s * -0.15, s * 0.1], size: [1.05, 0.62, 0.4], ...o })),
];
const heel = (s, color, skin, o) => [
  part(ball(0.09, 14, 8), color, { at: [0, -0.752, 0.075], size: [0.72, 0.48, 1.6], ...o }),
  part(ball(0.075, 12, 8), skin, { at: [0, -0.725, 0.02], size: [0.78, 0.72, 1.3] }),
  part(new THREE.ConeGeometry(0.03, 0.1, 8), color, { at: [0, -0.75, -0.055], turn: [Math.PI, 0, 0], ...o }),
  part(ring(0.07, 0.009, 16), color, { at: [0, -0.665, 0.0], turn: [Math.PI / 2, 0, 0], ...o }),
];
const strap = (points, r, color, o) => cord(points, r, color, { steps: 30, ...o });

const EVENING = [[0.64, 0.035], [0.6, 0.14], [0.52, 0.42], [0.41, 0.74], [0.236, 1.03]];
const SLIM = [[0.46, 0.035], [0.37, 0.25], [0.3, 0.6], [0.29, 0.85], [0.236, 1.03]];
const KNEE = [[0.45, 0.28], [0.39, 0.5], [0.31, 0.8], [0.236, 1.03]];

export const COLLECTION = {
  // ---- on the body: everybody
  varsity: () => ({
    body: [
      top('varsity', { by: 0.016 }),
      printed(around([[0.27, 0.775], [0.285, 0.815], [0.288, 0.865]], { depth: FLAT + 0.01, nu: 44, nv: 2 }), 'ribStripes'),
      printed(new THREE.TorusGeometry(0.132, 0.026, 8, 32), 'ribStripes', { at: [0, 1.612, 0.004], turn: [Math.PI / 2 + 0.1, 0, 0] }),
    ],
    ...arms((s) => [...sleeves('#f2e9d8', { r: 0.106, wrist: 0.088, to: 0.93 })[s < 0 ? 'armL' : 'armR'], printed(tube(0.084, 0.08, 0.07, 20), 'ribStripes', { at: onArm(s, 0.94), turn: [0, 0, s * ARM] })]),
    ...legs('darkJeans'),
  }),
  puffer: () => {
    // rolls of down, one above the other
    const PUFF = [[0.292, 0.8], [0.318, 0.9], [0.33, 1.1], [0.335, 1.3], [0.312, 1.46], [0.225, 1.58], [0.14, 1.635]];
    const roll = (v) => Math.abs(Math.sin(v * Math.PI * 6.5)) ** 0.45;
    const RED = '#c0392f';
    return {
      body: [
        part(around(PUFF, { depth: 0.84, nu: 48, nv: 52, fold: (a, v) => 0.93 + 0.085 * roll(v) }), RED),
        part(around([[0.152, 1.6], [0.168, 1.645], [0.158, 1.69]], { depth: 1, nu: 32, nv: 6, fold: (a, v) => 1 + 0.08 * Math.sin(v * Math.PI) }), RED),
        part(around(grow(PUFF, 0.007), { from: -0.045, to: 0.045, depth: 0.845, nu: 2, nv: 16 }), '#2a1512'),
        belt('#9c2a22', 0.795, 0.285, 0.05),
      ],
      ...arms((s) => [
        part(around([[0.092, -0.52], [0.112, -0.45], [0.118, -0.2], [0.114, 0]], { depth: 1, nu: 18, nv: 40, fold: (a, v) => 0.88 + 0.14 * Math.abs(Math.sin(v * Math.PI * 5)) ** 0.45 }), RED, { turn: [0, 0, s * ARM] }),
        part(ball(0.112, 14, 10), RED, { size: [1, 0.75, 1] }),
        wrist(s, 0.95, 0.082, 0.05, '#9c2a22'),
      ]),
      ...legs('#23232a', { hem: 0.1, cuff: '#2f2f38' }),
    };
  },
  camelcoat: () => {
    const CAMEL = '#c49a6a';
    const at = (s, y, x, by = 0.012) => sit(s, y, x, COAT, 0.82, by);
    return {
      body: [
        top('#23201f'),
        part(tube(0.108, 0.122, 0.09, 24), '#23201f', { at: [0, 1.64, 0.004] }),
        coat(CAMEL, { open: (v) => 0.1 + 0.32 * v ** 2.2 }),
        ...lapels(COAT, 0.82, '#b2885a', { low: 1.1, wide: 0.12, gap: 0.02 }),
        belt('#a87d50', 1.0, 0.326, 0.06, { size: [1, 1, 0.835] }),
        part(ring(0.042, 0.009, 4), '#5b3a1f', { at: [0, 1.0, 0.282], turn: [0, 0, Math.PI / 4], shine: true }),
        part(box(0.05, 0.22, 0.012), '#a87d50', { at: [0.07, 0.89, 0.285], turn: [-0.08, 0, 0.22] }),
        ...[-1, 1].flatMap((s) => [0.88, 1.1].map((y) => part(ball(0.017, 8, 6), '#5b3a1f', { at: at(s, y, 0.1), shine: true }))),
      ],
      ...sleeves(CAMEL, { r: 0.106, wrist: 0.096 }),
      cuffs: ['#a87d50', 0.1, 0.9],
      ...legs('#23201f', { hem: 0.1 }),
    };
  },
  denimjacket: () => ({
    body: [
      top('denim', { by: 0.014, neck: (a) => -0.05 * Math.max(0, Math.cos(a)) ** 3 }),
      top('#fbfaf6', { by: -0.012 }),
      crew('#ece8de', 0.108, 0.013),
      printed(around([[0.284, 0.79], [0.29, 0.86]], { depth: FLAT + 0.01, nu: 44, nv: 1 }), 'denimPlain'),
      ...collarFlaps('#3f6592', { y: 1.612, open: 0.3, z: 0.35 }),
    ],
    ...arms((s) => {
      const g = around([[0.082, -0.53], [0.102, 0]], { depth: 1, nu: 18, nv: 6 });
      return [printed(g, 'denimPlain', { turn: [0, 0, s * ARM] }), part(ball(0.104, 12, 8), '#4c74a3', { size: [1, 0.68, 1] }), wrist(s, 0.93, 0.087, 0.05, '#3f6592')];
    }),
    ...legs('#26262b', { hem: 0.1 }),
  }),
  tracksuit: () => ({
    body: [
      top('track', { by: 0.008 }),
      part(tube(0.125, 0.14, 0.075, 28), '#f7f6f1', { at: [0, 1.635, 0.004] }),
      part(tube(0.128, 0.128, 0.018, 28), '#16805a', { at: [0, 1.655, 0.004] }),
      belt('#0e5c40', 0.815, 0.272, 0.05),
    ],
    ...arms((s) => {
      const g = around([[0.078, -0.53], [0.098, 0]], { depth: 1, nu: 18, nv: 6 });
      return [printed(g, 'trackSleeve', { turn: [0, 0, s * ARM] }), part(ball(0.1, 12, 8), '#16805a', { size: [1, 0.68, 1] }), wrist(s, 0.95, 0.08, 0.05, '#0e5c40')];
    }),
    ...both((s) => [part(tube(0.12, 0.096, 0.74, 18), '#16805a', { at: [0, -0.33, 0] }), ...[-0.022, 0.008].map((z) => part(box(0.008, 0.7, 0.012), '#f7f6f1', { at: [s * 0.107, -0.33, z], turn: [0, 0, s * -0.032] })), part(tube(0.098, 0.096, 0.05, 18), '#0e5c40', { at: [0, -0.68, 0] })]),
  }),
  doctor: (skin) => {
    const WHITE = '#fbfbf8';
    const at = (s, y, x, by = 0.012) => sit(s, y, x, COAT, 0.82, by);
    const hang = (s) => [[s * 0.1, 1.62, -0.06], at(s, 1.56, 0.115, 0.03), at(s, 1.45, 0.125, 0.03), at(s, 1.33, 0.09, 0.034), at(s, 1.24, 0.03, 0.036)];
    return {
      body: [
        part(around(grow(TOP, -0.007), { depth: FLAT, nu: 28, nv: 8 }), skin),
        top('scrubs', { neck: (a) => -0.02 - 0.12 * Math.max(0, 1 - Math.abs(a) / 0.3) }),
        coat(WHITE, { open: (v) => 0.24 + 0.24 * v }),
        ...lapels(COAT, 0.82, '#eceae3', { low: 1.2, wide: 0.075, gap: 0.075 }),
        // the pockets, and pens in the upper one
        ...[-1, 1].map((s) => part(box(0.13, 0.13, 0.012), '#eceae3', { at: at(s, 0.86, 0.2, 0.016), turn: [-0.08, s * 0.66, 0] })),
        part(box(0.085, 0.085, 0.01), '#eceae3', { at: at(1, 1.3, 0.185, 0.012), turn: [0, 0.6, 0] }),
        ...['#2c62a8', '#c23b34'].map((c, i) => part(box(0.011, 0.06, 0.011), c, { at: at(1, 1.35, 0.175 + i * 0.024, 0.014), turn: [0, 0.6, 0] })),
        // the stethoscope
        ...[-1, 1].map((s) => strap(hang(s), 0.009, '#20242b')),
        strap([at(1, 1.24, 0.03, 0.036), at(1, 1.17, 0.01, 0.036), at(-1, 1.12, 0.045, 0.036)], 0.009, '#20242b'),
        part(tube(0.034, 0.034, 0.018, 18), '#cfd2d8', { at: at(-1, 1.1, 0.05, 0.04), turn: [Math.PI / 2, 0, 0], shine: true }),
      ],
      ...sleeves(WHITE, { r: 0.106, wrist: 0.096, to: 0.97 }),
      ...legs('#2f8f94', { hem: 0.108 }),
    };
  },
  pilot: () => ({
    body: [
      top('pilotShirt'),
      ...collarFlaps('#ffffff', { y: 1.612, open: 0.16, z: 0.35 }),
      ...tie('#17171b', TOP, FLAT, 0.016),
      belt('#17171b', 0.85, 0.29, 0.05),
      part(box(0.05, 0.04, 0.012), GOLD, { at: [0, 0.85, 0.236], shine: true }),
      // golden stripes on the shoulders
      ...[-1, 1].flatMap((s) => [part(box(0.13, 0.016, 0.075), '#17213a', { at: [s * 0.215, 1.592, 0], turn: [0, 0, s * -0.3] }), ...[0, 1, 2, 3].map((k) => part(box(0.013, 0.019, 0.077), GOLD, { at: [s * (0.178 + k * 0.026), 1.6035 - k * 0.008, 0], turn: [0, 0, s * -0.3], shine: true }))]),
    ],
    ...sleeves('#fbfaf6', { r: 0.098, wrist: 0.084 }),
    cuffs: ['#ebe7dd', 0.086],
    ...legs('#17213a', { hem: 0.104 }),
  }),
  graduate: () => {
    // the black gown of the day of graduation, with a golden sash
    const GOWN = [[0.42, 0.24], [0.385, 0.55], [0.34, 0.95], [0.325, 1.3], [0.302, 1.46], [0.215, 1.585], [0.125, 1.64]];
    const at = lay(GOWN, 0.86, 0.012);
    return {
      body: [
        part(around(GOWN, { depth: 0.86, nu: 72, nv: 20, fold: (a, v) => 1 + Math.sin(a * 14) * 0.022 * (1 - v * 0.8) }), '#1c1b20'),
        part(box(0.007, 1.1, 0.006), '#3a3840', { at: [0, 0.98, 0.294], turn: [-0.055, 0, 0] }),
        ...[-1, 1].map((s) => part(surface((u, v) => {
          const y = 0.78 + (1.6 - 0.78) * v;
          const inner = 0.052 + 0.04 * v ** 5;
          const p = at(s * (inner + 0.085 * u), y - (v < 0.06 ? (0.5 - Math.abs(u - 0.5)) * 0.07 : 0));
          return p;
        }, 4, 24), (u, v) => (u < 0.2 || u > 0.8 ? '#b9831f' : v < 0.12 ? '#8a2f33' : '#e8b84a'))),
        part(ring(0.128, 0.03, 26), '#e8b84a', { at: [0, 1.605, -0.02], turn: [Math.PI / 2 - 0.25, 0, 0], size: [1.1, 1, 0.7] }),
        ...collarFlaps('#fbfaf6', { y: 1.625, open: 0.12, z: 0.25 }),
      ],
      ...arms((s) => [part(tube(0.1, 0.152, 0.5, 22), '#1c1b20', { at: onArm(s, 0.45), turn: [0, 0, s * ARM] }), part(ball(0.104, 14, 8), '#1c1b20'), wrist(s, 0.885, 0.154, 0.024, '#e8b84a'), part(tube(0.062, 0.058, 0.2, 14), '#fbfaf6', { at: onArm(s, 0.8), turn: [0, 0, s * ARM] })]),
      ...legs('#1c1b20', { hem: 0.1 }),
    };
  },
  chef: () => ({
    body: [
      top('chef', { by: 0.006 }),
      part(around([[0.315, 0.42], [0.302, 0.7], [0.294, 0.95]], { from: -1.5, to: 1.5, depth: 0.84, nu: 30, nv: 6 }), '#23211f'),
      belt('#23211f', 0.95, 0.302, 0.045),
      part(new THREE.TorusGeometry(0.128, 0.032, 10, 28), '#b3242c', { at: [0, 1.605, 0.006], turn: [Math.PI / 2 + 0.16, 0, 0] }),
      ...[-1, 1].map((s) => part(new THREE.ConeGeometry(0.032, 0.11, 10), '#b3242c', { at: [s * 0.03, 1.525, 0.19], turn: [-0.35, 0, s * 0.45], size: [1, 1, 0.5] })),
    ],
    ...sleeves('#fcfbf7', { r: 0.1, wrist: 0.088 }),
    cuffs: ['#23211f', 0.096, 0.95],
    ...legs('tweed', { hem: 0.108 }),
  }),
  astronaut: () => {
    const WHITE = '#f3f2ee';
    const SUIT = grow(TOP, 0.034);
    return {
      body: [
        top('space', { by: 0.034, depth: 0.86 }),
        part(tube(0.158, 0.172, 0.05, 30), '#b9bfc8', { at: [0, 1.625, 0.004], shine: true }),
        part(ring(0.165, 0.014, 30), '#2c62a8', { at: [0, 1.655, 0.004], turn: [Math.PI / 2, 0, 0] }),
        belt('#8d95a1', 0.86, 0.33, 0.055, { size: [1, 1, 0.87] }),
        part(box(0.075, 0.05, 0.016), '#dfe3e8', { at: [0, 0.86, 0.29], shine: true }),
        // the air on the back
        part(box(0.36, 0.5, 0.16), '#e3e3df', { at: [0, 1.25, -0.34] }),
        part(box(0.28, 0.1, 0.02), '#2c62a8', { at: [0, 1.4, -0.425] }),
        ...[-1, 1].flatMap((s) => [part(tube(0.055, 0.055, 0.4, 14), '#e2702b', { at: [s * 0.1, 1.17, -0.42] }), strap([[s * 0.15, 1.05, -0.3], [s * 0.36, 1.0, -0.12], [s * 0.32, 1.04, 0.13], onFront(SUIT, 0.86, 0.016)(s * 0.2, 1.1), onFront(SUIT, 0.86, 0.008)(s * 0.1, 1.17)], 0.015, '#2c62a8')]),
      ],
      ...arms((s) => [
        printed(around([[0.1, -0.52], [0.116, -0.3], [0.118, 0]], { depth: 1, nu: 18, nv: 30, fold: (a, v) => 1 + 0.035 * Math.sin(v * 34) }), 'spaceSleeve', { turn: [0, 0, s * ARM] }),
        part(ball(0.12, 14, 10), WHITE, { size: [1, 0.72, 1] }),
        wrist(s, 0.92, 0.106, 0.03, '#2c62a8', { shine: true }),
        part(ball(0.064, 12, 8), '#8d95a1', { at: [s * HAND[0], HAND[1] - 0.012, 0.004], size: [0.9, 1.4, 1.05] }),
      ]),
      ...both(() => [part(around([[0.118, -0.71], [0.13, -0.5], [0.138, 0.04]], { depth: 1, nu: 18, nv: 30, fold: (a, v) => 1 + 0.03 * Math.sin(v * 40) }), WHITE), part(tube(0.126, 0.126, 0.03, 18), '#e2702b', { at: [0, -0.62, 0] })]),
    };
  },

  // ---- on the body: boys
  tuxedo: () => {
    const JACKET = grow(TOP, 0.02);
    return {
      body: [
        top('#fdfcf9'),
        ...[1.42, 1.32, 1.22].map((y) => part(ball(0.011, 8, 6), '#17171b', { at: onFront(TOP, FLAT, 0.004)(0, y), shine: true })),
        part(around(JACKET, { from: (v) => 0.03 + 0.36 * Math.max(0, v - 0.36) ** 0.8, to: (v) => TAU - 0.03 - 0.36 * Math.max(0, v - 0.36) ** 0.8, depth: FLAT, nu: 56, nv: 22 }), '#17171c'),
        ...lapels(JACKET, FLAT, '#3a3a46', { by: 0.01, low: 1.09, wide: 0.075, gap: 0.004, notch: false, shine: true }),
        ...collarFlaps('#fdfcf9', { y: 1.618, open: 0.14, z: 0.3 }),
        ...bow('#17171c', 1.545, 0.212, 1.15, { shine: true }),
        part(ball(0.012, 8, 6), '#17171c', { at: onFront(JACKET, FLAT, 0.01)(0.01, 1.02), shine: true }),
        part(box(0.06, 0.022, 0.01), '#fdfcf9', { at: onFront(JACKET, FLAT, 0.008)(0.165, 1.36), turn: [0, 0.55, 0.06] }),
        // a rose
        part(ball(0.022, 10, 8), '#b3242c', { at: onFront(JACKET, FLAT, 0.026)(-0.13, 1.4) }),
      ],
      ...sleeves('#17171c', { r: 0.1, wrist: 0.086, to: 0.94 }),
      cuffs: ['#fdfcf9', 0.08, 0.97],
      ...both((s) => [part(tube(0.12, 0.104, 0.75, 18), '#17171c', { at: [0, -0.34, 0] }), part(box(0.008, 0.72, 0.03), '#3a3a46', { at: [s * 0.111, -0.34, 0], turn: [0, 0, s * -0.02], shine: true })]),
    };
  },
  vest: (skin) => {
    const SHIRT = '#fbfaf5';
    return {
      body: [
        top(SHIRT),
        top('vest', { by: 0.012, points: TOP.slice(0, 6), neck: (a) => 0.01 - 0.35 * Math.max(0, 1 - Math.abs(a) / 0.42) }),
        ...collarFlaps(SHIRT, { y: 1.612, open: 0.16, z: 0.35 }),
        ...tie('#7a2433', TOP, FLAT, 0.01, { low: 1.24 }),
      ],
      ...arms((s) => [...sleeves(SHIRT, { r: 0.1, wrist: 0.092, to: 0.6 })[s < 0 ? 'armL' : 'armR'], wrist(s, 0.6, 0.099, 0.055, '#ebe7dc'), foreArm(s, skin), part(tube(0.064, 0.058, 0.2), skin, { at: onArm(s, 0.68), turn: [0, 0, s * ARM] })]),
      ...legs('tweed', { hem: 0.108 }),
    };
  },
  polo: (skin) => ({
    body: [
      top('polo'),
      ...collarFlaps('#f4efe2', { y: 1.612, open: 0.2, z: 0.35 }),
    ],
    bare: ['arms'],
    ...arms((s) => [...sleeves('#1f3f6e', { r: 0.104, wrist: 0.1, to: 0.46 })[s < 0 ? 'armL' : 'armR'], wrist(s, 0.45, 0.103, 0.028, '#f4efe2')]),
    ...legs('#d3bf9a', { cuff: '#bda77f' }),
  }),
  summer: (skin) => ({
    body: [
      part(around(grow(TOP, -0.007), { depth: FLAT, nu: 28, nv: 8 }), skin),
      top('palms', { by: 0.01, neck: (a) => -0.03 - 0.12 * Math.max(0, 1 - Math.abs(a) / 0.3) }),
      ...collarFlaps('#1b8a95', { y: 1.605, open: 0.36, z: 0.3 }),
    ],
    bare: ['arms', 'legs'],
    ...arms((s) => [printed(around([[0.108, -0.29], [0.102, 0]], { depth: 1, nu: 18, nv: 6 }), 'palmsSleeve', { turn: [0, 0, s * ARM] }), part(ball(0.104, 12, 8), '#187c86', { size: [1, 0.68, 1] })]),
    ...both(() => [part(tube(0.128, 0.134, 0.4, 18), '#efe4cd', { at: [0, -0.17, 0] }), part(tube(0.137, 0.137, 0.03, 18), '#dccdab', { at: [0, -0.355, 0] })]),
  }),
  linen: (skin) => ({
    body: [
      part(around(grow(TOP, -0.007), { depth: FLAT, nu: 28, nv: 8 }), skin),
      top('linen', { by: 0.004, points: [[0.285, 0.74], ...TOP.slice(1)], neck: (a) => -0.03 - 0.13 * Math.max(0, 1 - Math.abs(a) / 0.26), hem: (a) => 0.04 * Math.sin(a) ** 2 }),
      ...collarFlaps('#9bb292', { y: 1.605, open: 0.3, z: 0.3 }),
    ],
    ...arms((s) => [...sleeves('#a9bfa0', { r: 0.1, wrist: 0.096, to: 0.62 })[s < 0 ? 'armL' : 'armR'], wrist(s, 0.62, 0.103, 0.055, '#93aa89'), foreArm(s, skin), part(tube(0.064, 0.058, 0.2), skin, { at: onArm(s, 0.68), turn: [0, 0, s * ARM] })]),
    ...legs('#f1e9d8', { hem: 0.112 }),
  }),
  qumbaz: () => ({
    // the striped robe of the old markets, with a broad sash and a short waistcoat
    body: [
      printed(around([[0.4, 0.14], [0.36, 0.5], [0.3, 0.92], [0.29, 1.3], [0.275, 1.46], [0.2, 1.57], [0.11, 1.635]], { depth: 0.86, nu: 52, nv: 16 }), 'qumbaz'),
      ...[0, 1, 2, 3].map((k) => part(ring(0.292 + 0.004 * (k % 2), 0.026, 36), k % 2 ? '#c9962f' : '#8a2f33', { at: [0, 0.95 + k * 0.034, 0], turn: [Math.PI / 2 + (k % 2 ? 0.05 : -0.03), 0, 0], size: [1, 0.87, 1] })),
      part(box(0.07, 0.24, 0.02), '#8a2f33', { at: [-0.15, 0.85, 0.262], turn: [-0.1, -0.4, -0.08] }),
      part(around(grow([[0.284, 1.07], [0.29, 1.3], [0.278, 1.46], [0.205, 1.575], [0.13, 1.63]], 0.016), { from: 0.36, to: TAU - 0.36, depth: 0.87, nu: 44, nv: 12 }), '#24372f'),
      ...[-1, 1].map((s) => cord([1.07, 1.2, 1.35, 1.47, 1.56].map((y) => {
        const r = wideAt(TOP, y) + 0.012;
        return [s * Math.sin(0.37) * r, y, Math.cos(0.37) * r * 0.9 + 0.012];
      }), 0.01, GOLD, { shine: true })),
    ],
    ...arms((s) => [printed(around([[0.112, -0.54], [0.096, 0]], { depth: 1, nu: 18, nv: 6 }), 'qumbazSleeve', { turn: [0, 0, s * ARM] }), part(ball(0.102, 12, 8), '#24372f', { size: [1, 0.7, 1] })]),
    ...legs('#efe3c8', { hem: 0.1 }),
  }),
  greythobe: () => ({
    body: [
      printed(around([[0.4, 0.13], [0.36, 0.5], [0.3, 0.92], [0.292, 1.3], [0.277, 1.46], [0.2, 1.57], [0.11, 1.635]], { depth: 0.86, nu: 48, nv: 16 }), 'silver'),
      part(tube(0.108, 0.115, 0.055, 24), '#73767d', { at: [0, 1.625, 0.004] }),
      part(ring(0.109, 0.006, 24), '#d6d8dc', { at: [0, 1.652, 0.004], turn: [Math.PI / 2, 0, 0] }),
    ],
    ...sleeves('#8b8e94', { r: 0.096, wrist: 0.094 }),
    ...legs('#8b8e94', { hem: 0.1 }),
    cuffs: ['#73767d', 0.097],
  }),

  // ---- on the body: girls
  princess: (skin) => ({
    body: [
      breast(skin),
      bodice('ballTop', { low: 0.1 }),
      skirt(EVENING, 'ball', { folds: 19, deep: 0.045, nu: 160 }),
      belt('#e8d3a0', 1.03, 0.25, 0.035, { shine: true }),
      ...coins(garland(0.1, 1.585, 1.52), 11, 0.011),
      part(ball(0.018, 10, 8), '#8fc3f5', { at: onFront(BUST, DEEP, 0.022)(0, 1.495), shine: true }),
      // thin cloth from the shoulders down the back
      printed(around([[0.6, 0.12], [0.44, 0.7], [0.33, 1.2], [0.29, 1.5]], { from: 1.9, to: TAU - 1.9, depth: 1.02, nu: 40, nv: 14, fold: (a, v) => 1 + Math.sin(a * 13) * 0.03 * (1 - v) }), 'sheerBlue'),
    ],
    ...arms(mix(arm([[0.098, 0], [0.118, 0.16], [0.12, 0.3], [0.074, 0.4]], 'ballSleeve', { fold: (a) => 1 + Math.sin(a * 8) * 0.035 }), (s) => [part(tube(0.066, 0.058, 0.34), skin, { at: onArm(s, 0.66), turn: [0, 0, s * ARM] }), part(tube(0.071, 0.062, 0.24), '#fbfdff', { at: onArm(s, 0.79), turn: [0, 0, s * ARM] })])),
    ...legs('#cfe3f8', { r: 0.1, hem: 0.07 }),
  }),
  kaftan: () => ({
    body: [
      printed(around([[0.5, 0.035], [0.42, 0.35], [0.335, 0.75], [0.27, 1.05], [0.288, 1.3], [0.272, 1.46], [0.2, 1.57], [0.105, 1.635]], { depth: (v) => 0.92 - 0.08 * v, nu: 110, nv: 22, fold: (a, v) => 1 + Math.sin(a * 14) * 0.03 * Math.max(0, 1 - v * 1.6) }), 'kaftan'),
      belt(GOLD, 1.05, 0.286, 0.075, { size: [1, 1, 0.87], shine: true }),
      ...[-1, 1].map((k) => part(ring(0.287, 0.006, 40), '#fff1c4', { at: [0, 1.05 + k * 0.034, 0], turn: [Math.PI / 2, 0, 0], size: [1, 0.87, 1], shine: true })),
      part(ball(0.04, 14, 8), '#1d8a66', { at: [0, 1.05, 0.25], size: [1, 0.8, 0.4], shine: true }),
      ...Array.from({ length: 10 }, (_, i) => part(ball(0.009, 8, 6), '#fff1c4', { at: [Math.sin((i / 10) * TAU) * 0.05, 1.05 + Math.cos((i / 10) * TAU) * 0.041, 0.253], shine: true })),
      part(ring(0.106, 0.012, 26), GOLD, { at: [0, 1.625, 0.002], turn: [Math.PI / 2 + 0.08, 0, 0], shine: true }),
    ],
    ...arms(arm([[0.096, 0], [0.1, 0.35], [0.126, 0.7], [0.168, 0.97]], 'kaftanSleeve', { fold: (a, v) => 1 + Math.sin(a * 7) * 0.03 * (1 - v) })),
    ...legs('#0f6048', { r: 0.1, hem: 0.07 }),
  }),
  blazer: () => {
    const JACKET = [[0.33, 0.7], [0.314, 0.86], [0.306, 1.05], [0.312, 1.3], [0.294, 1.46], [0.215, 1.58], [0.13, 1.635]];
    const ROSE = '#d9b8a6';
    return {
      body: [
        top('#fdfaf4', { by: -0.012 }),
        crew('#f3ece0', 0.112, 0.012),
        part(around(JACKET, { from: (v) => 0.03 + 0.42 * Math.max(0, v - 0.42) ** 0.8, to: (v) => TAU - 0.03 - 0.42 * Math.max(0, v - 0.42) ** 0.8, depth: FLAT + 0.02, nu: 56, nv: 22 }), ROSE),
        ...lapels(JACKET, FLAT + 0.02, '#c9a390', { by: 0.01, low: 1.1, wide: 0.09, gap: 0.004 }),
        ...[1.04, 0.95].flatMap((y) => [-1, 1].map((s) => part(ball(0.015, 8, 6), GOLD, { at: onFront(JACKET, FLAT + 0.02, 0.008)(s * 0.05, y), shine: true }))),
        ...[-1, 1].map((s) => part(box(0.1, 0.028, 0.012), '#c9a390', { at: onFront(JACKET, FLAT + 0.02, 0.002)(s * 0.2, 0.86), turn: [0, s * 0.7, s * -0.05] })),
      ],
      ...sleeves(ROSE, { r: 0.1, wrist: 0.088 }),
      cuffs: ['#c9a390', 0.09, 0.95],
      ...both(() => [part(tube(0.124, 0.146, 0.76, 18), ROSE, { at: [0, -0.35, 0] }), part(box(0.006, 0.74, 0.006), '#c9a390', { at: [0, -0.35, 0.136], turn: [-0.028, 0, 0] })]),
    };
  },
  schoolskirt: () => {
    const SKIRT = [[0.43, 0.36], [0.375, 0.6], [0.3, 0.86]];
    return {
      body: [
        top('cords', { by: 0.008 }),
        part(around([[0.268, 0.785], [0.29, 0.82], [0.284, 0.86]], { depth: FLAT + 0.01, nu: 44, nv: 2 }), '#cdbb9a'),
        printed(around(SKIRT, { depth: 0.88, nu: 144, nv: 8, fold: (a, v) => 1 + (((a / TAU) * 24 + 48) % 1) * 0.1 * (1 - v * 0.7) }), 'plaid'),
        ...collarFlaps('#fffdf8', { y: 1.618, open: 0.12, z: 0.35 }),
        ...bow('#7a2433', 1.548, 0.2, 0.9),
      ],
      ...sleeves('#e2d3b7', { r: 0.102, wrist: 0.09, to: 0.95 }),
      cuffs: ['#cdbb9a', 0.086, 0.95],
      ...legs('#2b2430', { r: 0.095, hem: 0.068 }),
    };
  },
  overall: () => {
    const JEAN = '#4c74a3';
    const at = onFront(TOP, FLAT, 0.014);
    return {
      body: [
        top('overall'),
        crew('#e58ea5', 0.118, 0.014),
        printed(around([[0.268, 0.72], [0.288, 0.86], [0.29, 1.03]], { depth: FLAT + 0.02, nu: 44, nv: 4 }), 'denimPlain'),
        printed(surface((u, v) => at((u - 0.5) * (0.34 - 0.06 * v), 1.0 + 0.36 * v), 10, 8), 'denimPlain'),
        part(surface((u, v) => {
          const [x, y, z] = at((u - 0.5) * 0.14, 1.12 + 0.13 * v);
          return [x, y, z + 0.006];
        }, 4, 3), '#3f6592'),
        ...[-1, 1].flatMap((s) => [
          strap([at(s * 0.13, 1.33), at(s * 0.135, 1.46), [s * 0.14, 1.575, 0.03], [s * 0.13, 1.5, -0.2], [s * 0.06, 1.25, -0.248], [s * -0.02, 1.02, -0.25]], 0.019, JEAN, { sides: 6 }),
          part(ball(0.018, 10, 8), GOLD, { at: onFront(TOP, FLAT, 0.034)(s * 0.13, 1.33), size: [1, 1, 0.6], shine: true }),
        ]),
        part(ball(0.017, 10, 8), '#e2483d', { at: onFront(TOP, FLAT, 0.03)(0, 1.19), size: [1.1, 1, 0.5] }),
      ],
      ...arms((s) => [printed(around([[0.086, -0.5], [0.1, 0]], { depth: 1, nu: 18, nv: 6 }), 'overallSleeve', { turn: [0, 0, s * ARM] }), part(ball(0.102, 12, 8), '#fffaf4', { size: [1, 0.7, 1] }), wrist(s, 0.93, 0.08, 0.05, '#e58ea5')]),
      ...legs('denimPlain', { hem: 0.118, cuff: '#a9c0dc' }),
    };
  },
  sunny: () => ({
    body: [
      printed(around(BUST, { depth: DEEP, nu: 40, nv: 8 }), 'daisiesTop'),
      skirt(KNEE, 'daisies', { folds: 13, deep: 0.04, nu: 104, nv: 10 }),
      part(around([[0.44, 0.25], [0.435, 0.31]], { depth: 0.9, nu: 80, nv: 1, fold: (a) => 1 + Math.sin(a * 13) * 0.05 }), '#fffdf6'),
      ...collarFlaps('#fffdf6', { y: 1.608, open: 0.1, z: 0.2 }),
      belt('#8a5a30', 1.03, 0.247, 0.045, { size: [1, 1, 0.83] }),
      part(ring(0.026, 0.007, 16), GOLD, { at: [0, 1.03, 0.212], shine: true }),
    ],
    ...arms(mix(arm([[0.096, 0], [0.108, 0.25], [0.112, 0.7], [0.078, 0.92]], 'daisiesSleeve', { fold: (a) => 1 + Math.sin(a * 8) * 0.03 }), (s) => [wrist(s, 0.94, 0.074, 0.05, '#fffdf6')])),
    ...legs('#fffdf6', { r: 0.09, hem: 0.066 }),
  }),
  lilac: () => ({
    body: [
      printed(around(BUST, { depth: DEEP, nu: 40, nv: 8 }), 'lilacTop'),
      skirt([[0.52, 0.06], [0.47, 0.34], [0.43, 0.36], [0.385, 0.64], [0.345, 0.66], [0.236, 1.03]], 'lilac', { folds: 18, deep: 0.05, nu: 150, nv: 28 }),
      belt('#9a7fc4', 1.03, 0.247, 0.05, { size: [1, 1, 0.83] }),
      ...bow('#9a7fc4', 1.03, 0.215),
      part(around([[0.108, 1.6], [0.128, 1.655]], { depth: 1, nu: 60, nv: 1, fold: (a) => 1 + Math.sin(a * 16) * 0.06 }), '#efe5fb'),
    ],
    ...arms(mix(arm([[0.096, 0], [0.112, 0.2], [0.13, 0.6], [0.128, 0.8], [0.07, 0.92]], 'lilacSleeve', { fold: (a) => 1 + Math.sin(a * 9) * 0.03 }), (s) => [wrist(s, 0.95, 0.07, 0.04, '#efe5fb')])),
    ...legs('#efe5fb', { r: 0.09, hem: 0.066 }),
  }),
  openabaya: () => {
    const LONG = [[0.5, 0.04], [0.42, 0.4], [0.35, 0.85], [0.325, 1.1], [0.318, 1.3], [0.296, 1.46], [0.216, 1.58], [0.135, 1.635]];
    const open = (v) => 0.36 + 0.12 * v;
    return {
      body: [
        part(around([[0.42, 0.05], [0.34, 0.5], [0.28, 0.95], [0.28, 1.3], [0.268, 1.46], [0.2, 1.57], [0.105, 1.635]], { depth: 0.84, nu: 60, nv: 16, fold: (a, v) => 1 + Math.sin(a * 11) * 0.02 * (1 - v) }), '#f7efe1'),
        part(ring(0.108, 0.013, 24), '#e6d9c2', { at: [0, 1.625, 0.002], turn: [Math.PI / 2, 0, 0] }),
        printed(around(LONG, { from: open, to: (v) => TAU - open(v), depth: 0.9, nu: 90, nv: 22, fold: (a, v) => 1 + Math.sin(a * 13) * 0.026 * (1 - v) }), 'sand'),
        belt('#8d6a42', 1.02, 0.29, 0.04, { size: [1, 1, 0.87] }),
      ],
      ...arms((s) => [part(tube(0.1, 0.15, 0.53, 22), '#c9ad88', { at: onArm(s, 0.47), turn: [0, 0, s * ARM] }), part(ball(0.104, 14, 8), '#c9ad88', { size: [1, 0.8, 1] }), wrist(s, 0.92, 0.152, 0.035, '#8d6a42'), part(tube(0.066, 0.062, 0.2, 14), '#f7efe1', { at: onArm(s, 0.82), turn: [0, 0, s * ARM] })]),
      ...legs('#f7efe1', { r: 0.1, hem: 0.07 }),
    };
  },
  ruby: () => ({
    body: [
      printed(around(BUST, { depth: DEEP, nu: 48, nv: 14, neck: (a) => 0.005 - 0.03 * Math.max(0, Math.cos(a)) ** 4 }), 'satin'),
      skirt(SLIM, 'satin', { folds: 9, deep: 0.035, nu: 120 }),
      // cloth gathered at the side of the waist
      ...[0, 1, 2, 3].map((k) => cord(Array.from({ length: 15 }, (_, i) => {
        const a = -1.5 + (i / 14) * 2.5;
        return [Math.sin(a) * 0.258, 1.09 - k * 0.032 - (a + 1.5) * 0.012 * (k - 1.5), Math.cos(a) * 0.258 * 0.85];
      }), 0.017, '#8a1329', { shine: true })),
      part(ball(0.034, 12, 8), '#fff1c4', { at: [0.215, 1.045, 0.125], size: [0.8, 1.1, 0.8], shine: true }),
      ...Array.from({ length: 7 }, (_, i) => part(ball(0.013, 8, 6), GOLD, { at: [0.217 + Math.cos((i / 7) * TAU) * 0.025, 1.045 + Math.sin((i / 7) * TAU) * 0.045, 0.13 - Math.cos((i / 7) * TAU) * 0.03], shine: true })),
      part(around([[0.108, 1.6], [0.122, 1.65]], { depth: 1, nu: 30, nv: 1 }), '#8a1329', { shine: true }),
    ],
    ...sleeves('#96152d', { r: 0.092, wrist: 0.07, shine: true }),
    ...legs('#8a1329', { r: 0.1, hem: 0.07 }),
  }),

  // ---- on the head
  buckethat: () => ({
    body: [
      part(around([[0.31, 1.832], [0.262, 1.87], [0.232, 1.905], [0.226, 1.96], [0.205, 2.045], [0.17, 2.062], [0.001, 2.066]], { depth: 1.02, nu: 40, nv: 18 }), '#7c8c55', { at: [0, 0, -0.008] }),
      ...[1.85, 1.872].map((y, i) => part(ring(0.29 - i * 0.026, 0.003, 40), '#a9b784', { at: [0, y, -0.008], turn: [Math.PI / 2, 0, 0] })),
      part(ring(0.232, 0.007, 40), '#5c6a3c', { at: [0, 1.912, -0.008], turn: [Math.PI / 2, 0, 0] }),
      part(box(0.075, 0.05, 0.006), '#f4ecdc', { at: [0, 1.985, 0.21], turn: [-0.2, 0, 0] }),
      part(box(0.05, 0.02, 0.008), '#c23b34', { at: [0, 1.985, 0.212], turn: [-0.2, 0, 0] }),
    ],
  }),
  backcap: () => ({
    body: [
      part(dome(0.226, 24, 8, 0.48), '#1a1a1f', { at: [0, 1.835, -0.008], turn: [0.06, 0, 0] }),
      part(tube(0.2, 0.2, 0.02, 24), '#c23b34', { at: [0, 1.85, -0.185], turn: [-0.2, 0, 0], size: [0.92, 1, 0.95] }),
      part(ball(0.022, 8, 6), '#c23b34', { at: [0, 2.058, 0.006] }),
      part(ring(0.05, 0.009, 16, Math.PI), '#c23b34', { at: [0, 1.875, 0.215], turn: [-0.12, 0, 0] }),
      part(ring(0.223, 0.011, 40), '#c23b34', { at: [0, 1.852, -0.006], turn: [Math.PI / 2, 0, 0] }),
    ],
  }),
  headphones: () => ({
    body: [
      part(ring(0.268, 0.019, 30, Math.PI), '#23242a', { at: [0, 1.82, -0.01], size: [1, 1.1, 1.9] }),
      part(ring(0.28, 0.012, 24, Math.PI * 0.6), '#e2483d', { at: [0, 1.82, -0.01], turn: [0, 0, Math.PI * 0.2], size: [1, 1.1, 1.6] }),
      ...[-1, 1].flatMap((s) => [
        part(tube(0.07, 0.07, 0.05, 22), '#23242a', { at: [s * 0.264, 1.79, -0.005], turn: [0, 0, Math.PI / 2] }),
        part(ring(0.058, 0.02, 22), '#3a3c45', { at: [s * 0.238, 1.79, -0.005], turn: [0, Math.PI / 2, 0] }),
        part(tube(0.047, 0.047, 0.012, 22), '#e2483d', { at: [s * 0.291, 1.79, -0.005], turn: [0, 0, Math.PI / 2], shine: true }),
      ]),
    ],
  }),
  gradcap: () => ({
    body: [
      part(tube(0.213, 0.222, 0.1, 28), '#1c1b20', { at: [0, 1.935, -0.012] }),
      part(dome(0.213, 24, 6), '#1c1b20', { at: [0, 1.975, -0.012], size: [1, 0.32, 1] }),
      part(box(0.44, 0.018, 0.44), '#232228', { at: [0, 2.052, -0.012], turn: [0.05, Math.PI / 4, 0] }),
      part(ball(0.018, 10, 8), GOLD, { at: [0, 2.066, -0.012], shine: true }),
      cord([[0, 2.066, -0.012], [0.12, 2.07, 0.05], [0.225, 2.06, 0.1], [0.236, 1.98, 0.105], [0.236, 1.92, 0.105]], 0.006, GOLD),
      part(new THREE.ConeGeometry(0.022, 0.1, 10), '#f0c04f', { at: [0.236, 1.87, 0.105] }),
    ],
  }),
  chefhat: () => ({
    body: [
      part(tube(0.216, 0.212, 0.13, 30), '#fdfcf8', { at: [0, 1.95, -0.012] }),
      part(around([[0.206, 1.99], [0.27, 2.06], [0.292, 2.13], [0.25, 2.2], [0.13, 2.235], [0.001, 2.24]], { depth: 1, nu: 66, nv: 18, fold: (a, v) => 1 + Math.sin(a * 11) * 0.055 * Math.sin(Math.min(1, v * 1.15) * Math.PI) }), '#fdfcf8', { at: [0, 0, -0.012] }),
      part(ring(0.214, 0.005, 36), '#d8d2c4', { at: [0, 2.0, -0.012], turn: [Math.PI / 2, 0, 0] }),
    ],
  }),
  pilotcap: () => ({
    body: [
      part(tube(0.224, 0.212, 0.085, 32), '#17213a', { at: [0, 1.925, -0.012] }),
      part(around([[0.222, 1.96], [0.285, 2.03], [0.27, 2.055], [0.001, 2.075]], { depth: 1.02, nu: 36, nv: 12 }), '#fbfaf6', { at: [0, 0, -0.016], turn: [-0.04, 0, 0] }),
      part(ring(0.284, 0.007, 40), '#d8d2c4', { at: [0, 2.032, -0.016], turn: [Math.PI / 2 - 0.04, 0, 0], size: [1, 1.02, 1] }),
      part(tube(0.2, 0.2, 0.014, 26), '#121318', { at: [0, 1.88, 0.095], turn: [0.3, 0, 0], size: [0.98, 1, 0.95], shine: true }),
      part(ring(0.219, 0.009, 26, Math.PI), GOLD, { at: [0, 1.895, -0.008], turn: [Math.PI / 2, 0, 0], shine: true }),
      part(ball(0.026, 12, 8), GOLD, { at: [0, 1.955, 0.216], size: [1, 1.1, 0.4], shine: true }),
      ...[-1, 1].map((s) => part(ball(0.036, 12, 6), GOLD, { at: [s * 0.045, 1.95, 0.208], turn: [0, s * 0.2, s * 0.25], size: [1.1, 0.35, 0.3], shine: true })),
    ],
  }),
  fedora: () => ({
    body: [
      part(around([[0.226, 1.895], [0.223, 1.925], [0.214, 2.03], [0.19, 2.085], [0.1, 2.098], [0.001, 2.1]], { depth: 1.06, nu: 44, nv: 18, fold: (a, v) => 1 - 0.3 * Math.max(0, v - 0.55) * Math.max(0, Math.cos(a)) ** 6 }), '#6b4a30', { at: [0, 0, -0.01] }),
      // the brim, turned up at the sides
      part(surface((u, v) => {
        const a = u * TAU;
        const r = 0.222 + 0.13 * (1 - v);
        return [Math.sin(a) * r, 1.9 + (1 - v) * (0.045 * Math.sin(a) ** 2 - 0.022 * Math.cos(a) ** 2), Math.cos(a) * r * 1.06 - 0.01];
      }, 48, 4), '#6b4a30'),
      part(tube(0.229, 0.234, 0.05, 32), '#2c1d14', { at: [0, 1.935, -0.01], size: [1, 1, 1.04] }),
      part(new THREE.ConeGeometry(0.02, 0.13, 8), '#c9962f', { at: [0.226, 1.99, 0.03], turn: [0.1, 0, -0.18], size: [0.4, 1, 1] }),
    ],
  }),
  turban: () => ({
    body: [
      part(dome(0.215, 24, 8, 0.5), '#7a5132', { at: [0, 1.87, -0.012], size: [1, 1, 1] }),
      // the long cloth goes around the head again and again
      ...Array.from({ length: 6 }, (_, k) => cord(Array.from({ length: 20 }, (_, i) => {
        const a = (i / 20) * TAU;
        const tilt = (k % 2 ? 1 : -1) * 0.05;
        const r = 0.214 - Math.max(0, k - 2) * 0.017 + 0.006 * Math.sin(a * 3 + k);
        return [Math.sin(a) * r, 1.9 + k * 0.034 + tilt * Math.sin(a) + 0.018 * Math.cos(a + k), Math.cos(a) * r * 1.02 - 0.012];
      }), 0.037, ['#8a5f3b', '#7a5132', '#956a45'][k % 3], { closed: true, steps: 60, sides: 8 })),
      part(ball(0.05, 12, 8), '#956a45', { at: [0.03, 1.985, 0.222], turn: [0, 0, 0.7], size: [1.5, 0.75, 0.6] }),
      part(surface((u, v) => [0.13 + (u - 0.5) * 0.1, 1.9 - 0.48 * (1 - v), -0.19 - 0.12 * Math.sin((1 - v) * 1.7) - 0.01 * Math.cos(u * 6)], 6, 12), '#8a5f3b'),
    ],
  }),
  satinhijab: () => {
    const [GREEN, LIGHT] = ['#1d6a52', '#2f8a6d'];
    const NECK = round([[0.36, 1.36], [0.335, 1.45], [0.285, 1.545], [0.225, 1.61], [0.186, 1.66], [0.168, 1.71]]);
    return {
      bald: true,
      body: [
        ...hood('#144d3b', { wide: 0.158, high: 0.162, at: 1.77, r: 0.224, folds: 0, thick: 0.006 }),
        ...hood(GREEN, { wide: 0.168, high: 0.184, at: 1.772, r: 0.237, tall: 1.12, folds: 0.007, thick: 0.01, edge: LIGHT }),
        part(around(NECK, { depth: 0.94, nu: 72, nv: 40, hem: (a) => -0.16 * Math.max(0, Math.cos(a - 0.3)) ** 1.4 + 0.02, neck: (a) => -0.085 * Math.max(0, Math.cos(a)) ** 1.5, fold: (a, v) => 1 + 0.06 * (1 - Math.abs(Math.sin((v * 2.4 + a * 0.32) * Math.PI)) ** 0.8) * Math.sin(Math.min(1, v * 1.2) * Math.PI) ** 0.5 }), GREEN),
        part(ball(0.017, 10, 8), GOLD, { at: [0.158, 1.655, 0.115], shine: true }),
      ],
    };
  },
  turbanhijab: () => ({
    bald: true,
    body: [
      part(around([[0.115, 1.58], [0.118, 1.66], [0.15, 1.69]], { from: 0.9, to: TAU - 0.9, depth: 1, nu: 30, nv: 6 }), '#c98a92'),
      part(around(round([[0.17, 1.66], [0.218, 1.74], [0.238, 1.85], [0.234, 1.95], [0.19, 2.05], [0.1, 2.095], [0.001, 2.11]]), { from: (v) => (v > 0.58 ? 0 : 1.32 - 0.1 * v), to: (v) => TAU - (v > 0.58 ? 0 : 1.32 - 0.1 * v), depth: 1.05, nu: 60, nv: 30 }), '#c98a92', { at: [0, 0, -0.014] }),
      // two rolls that cross above the forehead
      ...[-1, 1].flatMap((s) => [0, 1, 2].map((k) => cord([[s * 0.225, 1.8 + k * 0.035, 0.03 - k * 0.02], [s * 0.196, 1.875 + k * 0.034, 0.13 - k * 0.012], [s * 0.1, 1.918 + k * 0.03, 0.212 - k * 0.016], [0, 1.938 + k * 0.026, 0.236 - k * 0.018], [s * -0.09, 1.99 + k * 0.022, 0.19 - k * 0.02], [s * -0.16, 2.04 + k * 0.008, 0.07 - k * 0.02]], 0.03, k % 2 ? '#d9a0a6' : '#c98a92', { steps: 32, sides: 8 }))),
      part(ball(0.02, 10, 8), GOLD, { at: [0, 1.955, 0.27], shine: true }),
      ...[-1, 1].map((s) => part(ball(0.018, 10, 8), GOLD, { at: [s * 0.205, 1.715, 0.03], shine: true })),
    ],
  }),
  flowercrown: () => ({
    body: Array.from({ length: 15 }, (_, i) => {
      const a = ((i - 7) / 7) * 1.75;
      const [x, y, z] = [Math.sin(a) * 0.236, 1.945 - 0.02 * (1 - Math.cos(a)), Math.cos(a) * 0.236 - 0.012];
      const [c, heart] = [['#f2a7b8', '#fff1c4'], ['#fffaf4', '#e0a92e'], ['#e58ea5', '#fff1c4'], ['#c3aee0', '#fff1c4']][i % 4];
      const big = 0.026 + 0.008 * ((i * 7) % 3) / 2;
      return [
        ...Array.from({ length: 5 }, (_, k) => part(ball(big * 0.62, 8, 6), c, { at: [x + Math.cos(a) * Math.cos((k / 5) * TAU) * big * 0.8, y + Math.sin((k / 5) * TAU) * big * 0.8, z - Math.sin(a) * Math.cos((k / 5) * TAU) * big * 0.8] })),
        part(ball(big * 0.42, 8, 6), heart, { at: [x * 1.09, y, z * 1.09 + 0.002] }),
        ...[-1, 1].map((k) => part(ball(0.02, 8, 5), k > 0 ? '#6f9a68' : '#8fae8a', { at: [x + Math.cos(a) * k * big * 1.35, y - k * 0.012, z - Math.sin(a) * k * big * 1.35], turn: [0, a, k * 0.6], size: [1.2, 0.5, 0.4] })),
      ];
    }).flat(),
  }),
  beret: () => ({
    body: [
      part(ball(0.2, 28, 16), '#a5243a', { at: [0.045, 1.995, -0.03], turn: [-0.1, 0, -0.26], size: [1.28, 0.46, 1.25] }),
      part(ring(0.208, 0.016, 36), '#7f182b', { at: [0, 1.925, -0.012], turn: [Math.PI / 2 - 0.1, 0.06, 0] }),
      part(tube(0.007, 0.01, 0.045, 8), '#7f182b', { at: [0.07, 2.1, -0.035], turn: [0, 0, -0.35] }),
      part(ball(0.017, 8, 6), GOLD, { at: [-0.13, 1.94, 0.178], shine: true }),
    ],
  }),
  strawhat: () => ({
    body: [
      printed(around([[0.43, 1.872], [0.33, 1.9], [0.235, 1.905], [0.224, 1.93], [0.212, 2.03], [0.15, 2.075], [0.001, 2.085]], { depth: 1.02, nu: 52, nv: 26, hem: (a) => 0.02 * Math.sin(a * 3 + 1) }), 'straw', { at: [0, 0, -0.012] }),
      part(tube(0.224, 0.23, 0.05, 32), '#e58ea5', { at: [0, 1.935, -0.012], size: [1, 1, 1.02] }),
      ...[-1, 1].flatMap((s) => [part(ball(0.045, 12, 8), '#e58ea5', { at: [0.165 + s * 0.028, 1.94 + s * 0.012, 0.165 - s * 0.028], turn: [0, 0.78, s * 0.2], size: [1.2, 0.75, 0.4] })]),
    ],
  }),

  // ---- on the feet
  hightops: () => both(() => [
    part(ball(0.108, 16, 10), '#c23b34', { at: [0, -0.725, 0.05], size: [0.88, 0.68, 1.5] }),
    part(ball(0.07, 12, 8), '#fbf8f1', { at: [0, -0.742, 0.142], size: [1.05, 0.62, 1.05] }),
    part(tube(0.108, 0.112, 0.055, 18), '#fbf8f1', { at: [0, -0.775, 0.05], size: [0.9, 1, 1.54] }),
    part(tube(0.119, 0.117, 0.17, 18), '#c23b34', { at: [0, -0.63, 0.002] }),
    part(ring(0.119, 0.009, 18), '#fbf8f1', { at: [0, -0.547, 0.002], turn: [Math.PI / 2, 0, 0] }),
    ...[-0.57, -0.61, -0.65].map((y, i) => part(box(0.072, 0.012, 0.012), '#fbf8f1', { at: [0, y, 0.12] })),
  ]),
  runners: () => both((s) => [
    part(ball(0.108, 18, 12), '#1f9e6c', { at: [0, -0.728, 0.05], size: [0.88, 0.66, 1.58] }),
    part(tube(0.107, 0.118, 0.065, 20), '#fbfaf6', { at: [0, -0.77, 0.05], size: [0.88, 1, 1.58] }),
    part(tube(0.119, 0.119, 0.014, 20), '#d6f04a', { at: [0, -0.797, 0.05], size: [0.88, 1, 1.58] }),
    ...[-1, 1].map((k) => part(box(0.01, 0.022, 0.13), '#d6f04a', { at: [k * 0.09, -0.717, 0.05], turn: [0.32, 0, 0] })),
    ...[0.09, 0.12, 0.15].map((z) => part(box(0.07, 0.011, 0.012), '#fbfaf6', { at: [0, -0.664 - (z - 0.09) * 0.6, z], turn: [0.5, 0, 0] })),
    part(tube(0.086, 0.09, 0.045, 18), '#14724d', { at: [0, -0.665, -0.002] }),
  ]),
  chelsea: () => both(() => [
    ...shoe('#9a6a3c', '#3a2415'),
    part(tube(0.119, 0.118, 0.2, 18), '#9a6a3c', { at: [0, -0.62, 0] }),
    ...[-1, 1].map((k) => part(box(0.014, 0.14, 0.07), '#2c1d14', { at: [k * 0.115, -0.61, 0] })),
    part(ring(0.119, 0.007, 18), '#7d5229', { at: [0, -0.522, 0], turn: [Math.PI / 2, 0, 0] }),
  ]),
  goldheels: (skin) => both((s) => heel(s, '#e9bb55', skin, { shine: true })),
  flats: (skin) => both(() => [
    part(ball(0.09, 14, 8), '#e58ea5', { at: [0, -0.76, 0.055], size: [0.8, 0.46, 1.6] }),
    part(ball(0.08, 12, 8), skin, { at: [0, -0.735, 0.03], size: [0.8, 0.6, 1.3] }),
    part(tube(0.092, 0.094, 0.018, 16), '#b8647c', { at: [0, -0.79, 0.055], size: [0.82, 1, 1.6] }),
    ...bow('#fffaf4', -0.725, 0.15, 0.62),
    ...[-0.56, -0.62, -0.68].map((y, i) => part(ring(0.074 - i * 0.002, 0.006, 16), '#e58ea5', { at: [0, y, 0], turn: [Math.PI / 2 + (i % 2 ? 0.35 : -0.35), 0, 0] })),
  ]),
  platforms: () => both(() => [
    part(ball(0.104, 16, 10), '#fdfcf8', { at: [0, -0.7, 0.05], size: [0.88, 0.62, 1.52] }),
    part(tube(0.106, 0.11, 0.085, 18), '#fdfcf8', { at: [0, -0.757, 0.05], size: [0.9, 1, 1.52] }),
    part(tube(0.111, 0.111, 0.012, 18), '#f2a7b8', { at: [0, -0.735, 0.05], size: [0.9, 1, 1.52] }),
    part(tube(0.092, 0.094, 0.05, 18), '#f2a7b8', { at: [0, -0.645, 0] }),
    ...[0.1, 0.13].map((z) => part(box(0.072, 0.012, 0.013), '#f2a7b8', { at: [0, -0.643 - (z - 0.1) * 0.7, z], turn: [0.5, 0, 0] })),
  ]),

  // ---- in the hand
  coffee: () => {
    const [x, y] = [-HAND[0] - 0.012, HAND[1]];
    return {
      armL: [
        part(tube(0.05, 0.038, 0.13, 20), '#fbf6ec', { at: [x, y, 0.082] }),
        part(tube(0.049, 0.043, 0.06, 20), '#8a5a30', { at: [x, y, 0.082], size: [1.03, 1, 1.03] }),
        part(tube(0.05, 0.053, 0.018, 20), '#2c1d14', { at: [x, y + 0.072, 0.082] }),
      ],
    };
  },
  book: () => {
    const [x, y] = [-HAND[0] - 0.02, HAND[1] + 0.02];
    const tilt = { turn: [0, 0.12, 0.06] };
    return {
      armL: ['#1f6b4a', '#a5243a'].flatMap((c, i) => {
        const at = (dx, dy, dz) => [x + dx - i * 0.05, y + dy + i * 0.012, 0.03 + dz];
        return [part(box(0.012, 0.25, 0.18), c, { at: at(-0.018, 0, 0), ...tilt }), part(box(0.012, 0.25, 0.18), c, { at: at(0.018, 0, 0), ...tilt }), part(box(0.03, 0.235, 0.17), '#fbf3df', { at: at(0, 0, 0.004), ...tilt }), part(box(0.044, 0.25, 0.012), c, { at: at(0, 0, -0.088), ...tilt }), part(box(0.003, 0.05, 0.09), GOLD, { at: at(-0.026, 0.05, 0), ...tilt, shine: true })];
      }),
    };
  },
  bouquet: () => {
    const [x, y] = [-HAND[0] - 0.01, HAND[1] - 0.01];
    return {
      armL: [
        part(new THREE.ConeGeometry(0.095, 0.24, 18, 1, true), '#fbeee2', { at: [x, y + 0.045, 0.09], turn: [Math.PI + 0.35, 0, 0] }),
        ...bow('#e58ea5', y - 0.01, 0.122, 0.7).map((g) => g.translate(x, 0, 0)),
        ...Array.from({ length: 13 }, (_, i) => {
          const a = i * 2.4;
          const r = 0.024 * Math.sqrt(i);
          const c = ['#e2546d', '#fffaf4', '#f2a7b8', '#f3c64e'][i % 4];
          const at = [x + Math.cos(a) * r, y + 0.19 - r * 0.35, 0.135 + Math.sin(a) * r];
          return [part(ball(0.03, 10, 7), c, { at }), part(ball(0.017, 8, 6), i % 4 === 3 ? '#8a5a30' : '#ffe9c0', { at: [at[0], at[1] + 0.014, at[2] + 0.014] })];
        }).flat(),
        ...[0, 1, 2, 3, 4].map((i) => part(ball(0.04, 8, 5), '#6f9a68', { at: [x + Math.cos(i * 1.26) * 0.085, y + 0.145, 0.125 + Math.sin(i * 1.26) * 0.075], turn: [0, -i * 1.26, 0.6], size: [1.1, 0.35, 0.6] })),
      ],
    };
  },
  briefcase: () => {
    const [x, y] = [-HAND[0] - 0.02, HAND[1] - 0.18];
    return {
      armL: [
        part(box(0.085, 0.21, 0.32), '#6b3f22', { at: [x, y, 0] }),
        part(box(0.09, 0.014, 0.325), '#4a2a15', { at: [x, y + 0.035, 0] }),
        part(ring(0.045, 0.01, 16, Math.PI), '#4a2a15', { at: [x, y + 0.1, 0], turn: [0, Math.PI / 2, 0], size: [1.1, 1, 1] }),
        ...[-0.09, 0.09].map((z) => part(box(0.094, 0.034, 0.026), GOLD, { at: [x, y + 0.035, z], shine: true })),
        ...[-1, 1].flatMap((a) => [-1, 1].map((b) => part(box(0.09, 0.03, 0.03), '#8a5a30', { at: [x, y + a * 0.092, b * 0.147] }))),
      ],
    };
  },
  ball: () => ({ armL: [printed(new THREE.SphereGeometry(0.115, 24, 16), 'football', { at: [-HAND[0] - 0.075, HAND[1] + 0.03, 0.03], turn: [0.5, 0.4, 0.3] })] }),
  tote: () => {
    const [x, y] = [-HAND[0] - 0.03, HAND[1] - 0.24];
    return {
      armL: [
        part(box(0.07, 0.25, 0.27), '#f1e6d0', { at: [x, y, 0] }),
        part(box(0.074, 0.06, 0.274), '#c98a92', { at: [x, y - 0.096, 0] }),
        part(ball(0.045, 12, 8), '#e2546d', { at: [x - 0.034, y + 0.03, 0.02], size: [0.25, 1, 1] }),
        part(ball(0.045, 12, 8), '#e2546d', { at: [x - 0.034, y + 0.03, -0.02], size: [0.25, 1, 1] }),
        part(new THREE.ConeGeometry(0.052, 0.075, 12), '#e2546d', { at: [x - 0.034, y - 0.018, 0], turn: [Math.PI, 0, 0], size: [0.25, 1, 1.1] }),
        ...[-0.025, 0.025].map((d) => cord([[x + d, y + 0.12, -0.07], [x + d * 0.7, y + 0.22, -0.035], [x + d * 0.7, y + 0.22, 0.035], [x + d, y + 0.12, 0.07]], 0.008, '#8a5a30')),
      ],
    };
  },
  goldwatch: () => {
    const at = (z) => [HAND[0] * 0.86 + 0.02, HAND[1] * 0.845, z];
    return {
      armR: [
        ...Array.from({ length: 14 }, (_, i) => {
          const a = (i / 14) * TAU;
          return part(box(0.03, 0.036, 0.014), i % 2 ? '#f3cf74' : '#d19a2c', { at: [Math.sin(ARM) * 0.52 + Math.sin(a) * 0.063, -Math.cos(ARM) * 0.52, Math.cos(a) * 0.063], turn: [0, a, 0], shine: true });
        }),
        part(tube(0.038, 0.038, 0.018, 22), '#e0a92e', { at: at(0.068), turn: [Math.PI / 2, 0, 0], shine: true }),
        part(tube(0.029, 0.029, 0.022, 20), '#174f37', { at: at(0.068), turn: [Math.PI / 2, 0, 0], shine: true }),
        ...[[0, 0.008], [0.007, 0]].map(([dx, dy]) => part(box(dx ? 0.018 : 0.003, dy ? 0.02 : 0.003, 0.003), '#fff1c4', { at: [at(0)[0] + dx, at(0)[1] + dy, 0.081] })),
      ],
    };
  },

  // ---- on the face
  glasses: () => ({
    body: [
      ...[-1, 1].flatMap((s) => [
        part(ring(0.043, 0.0062, 26), '#2c1d14', { at: [s * 0.074, 1.793, 0.2], turn: [0, s * 0.24, 0], shine: true }),
        cord([[s * 0.116, 1.8, 0.188], [s * 0.19, 1.806, 0.09], [s * 0.205, 1.8, -0.01]], 0.0055, '#2c1d14', { shine: true }),
      ]),
      part(ring(0.024, 0.0055, 12, Math.PI), '#2c1d14', { at: [0, 1.788, 0.21], size: [1.3, 0.8, 1], shine: true }),
    ],
  }),
  aviators: () => ({
    body: [
      ...[-1, 1].flatMap((s) => {
        const drop = Array.from({ length: 16 }, (_, i) => {
          const a = (i / 16) * TAU;
          return [Math.cos(a) * 0.055 + s * 0.008 * Math.sin(a), Math.sin(a) * (Math.sin(a) < 0 ? 0.055 : 0.036)];
        });
        const lens = new THREE.ShapeGeometry(new THREE.Shape(drop.map(([x, y]) => new THREE.Vector2(x, y))));
        const o = { at: [s * 0.075, 1.8, 0.208], turn: [-0.04, s * 0.24, 0], shine: true };
        return [part(lens, '#2f5a48', o), cord(drop.map(([x, y]) => [x, y, 0.001]), 0.0052, GOLD, { closed: true, steps: 40, ...o }), cord([[s * 0.13, 1.815, 0.19], [s * 0.19, 1.812, 0.09], [s * 0.205, 1.8, -0.01]], 0.005, GOLD, { shine: true })];
      }),
      ...[1.812, 1.829].map((y) => part(box(0.05, 0.007, 0.007), GOLD, { at: [0, y, 0.214], shine: true })),
    ],
  }),
  hearts: () => ({
    body: [-1, 1].flatMap((s) => {
      const heart = Array.from({ length: 26 }, (_, i) => {
        const t = (i / 26) * TAU;
        return [0.0037 * 16 * Math.sin(t) ** 3 * 0.98, 0.0035 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))];
      });
      const o = { at: [s * 0.074, 1.8, 0.21], turn: [0, s * 0.24, 0] };
      return [
        part(new THREE.ShapeGeometry(new THREE.Shape(heart.map(([x, y]) => new THREE.Vector2(x, y)))), '#d6336c', { ...o, shine: true }),
        cord(heart.map(([x, y]) => [x, y, 0.001]), 0.0066, '#ff8fb3', { closed: true, steps: 52, ...o, shine: true }),
        cord([[s * 0.13, 1.81, 0.19], [s * 0.19, 1.812, 0.09], [s * 0.205, 1.8, -0.01]], 0.006, '#ff8fb3'),
      ];
    }).concat([part(box(0.034, 0.009, 0.009), '#ff8fb3', { at: [0, 1.808, 0.217] })]),
  }),

  // ---- around the neck
  woolscarf: () => ({
    body: [
      part(new THREE.TorusGeometry(0.168, 0.058, 12, 40), (u) => (Math.floor(u * 20) % 4 === 0 ? '#f4ecdc' : '#1f6b4a'), { at: [0, 1.615, 0.012], turn: [Math.PI / 2 + 0.14, 0, 0], size: [1.04, 1, 1] }),
      ...[[-0.075, 1.15, 0.1], [-0.14, 1.27, -0.02]].map(([x, low, lean], k) => part(surface((u, v) => {
        const y = low + (1.58 - low) * v;
        const [px, py, pz] = onFront(TOP, FLAT, 0.04 + 0.012 * k)(x + (u - 0.5) * 0.1 + lean * (1 - v) * 0.2, y);
        return [px, py, pz + 0.006 * Math.cos(u * Math.PI * 2)];
      }, 6, 20), (u, v) => (v < 0.06 ? (Math.floor(u * 6) % 2 ? '#f4ecdc' : '#1f6b4a') : Math.floor(v * 10) % 4 === 1 ? '#f4ecdc' : '#1f6b4a'))),
    ],
  }),
  pearls: () => ({
    body: [[0.12, 1.6, 1.525, 0.0125, 23], [0.16, 1.585, 1.44, 0.015, 29]].flatMap(([half, up, low, r, n]) => {
      const c = line3(garland(half, up, low, { by: 0.022 }));
      return Array.from({ length: n }, (_, i) => part(ball(r, 10, 8), i % 6 === 2 ? '#f3e3d3' : '#fdf8f0', { at: c.getPointAt(i / (n - 1)).toArray(), shine: true }));
    }),
  }),
  medal: () => ({
    body: [
      ...[-1, 1].map((s) => part(surface((u, v) => onFront(TOP, FLAT, 0.03)(s * (0.012 + 0.105 * v) + (u - 0.5) * 0.034, 1.26 + 0.32 * v), 2, 14), (u) => (u < 0.5 ? '#1f6b4a' : '#c23b34'))),
      part(tube(0.056, 0.056, 0.018, 26), GOLD, { at: [0, 1.225, onChest(1.225) + 0.045], turn: [Math.PI / 2 - 0.05, 0, 0], shine: true }),
      part(ring(0.05, 0.007, 26), '#fff1c4', { at: [0, 1.225, onChest(1.225) + 0.055], shine: true }),
      part(ball(0.024, 5, 4), '#fff1c4', { at: [0, 1.225, onChest(1.225) + 0.053], size: [1, 1, 0.4], shine: true }),
    ],
  }),
  camera: () => {
    const z = onChest(1.17) + 0.075;
    return {
      body: [
        part(box(0.19, 0.115, 0.075), '#26272c', { at: [0, 1.17, z] }),
        part(box(0.192, 0.036, 0.078), '#c9ccd1', { at: [0, 1.225, z], shine: true }),
        part(box(0.06, 0.03, 0.05), '#c9ccd1', { at: [0, 1.255, z], shine: true }),
        part(tube(0.045, 0.048, 0.06, 22), '#17171b', { at: [0, 1.165, z + 0.055], turn: [Math.PI / 2, 0, 0], shine: true }),
        part(tube(0.032, 0.032, 0.064, 20), '#3c5a86', { at: [0, 1.165, z + 0.056], turn: [Math.PI / 2, 0, 0], shine: true }),
        part(ball(0.011, 8, 6), '#e2483d', { at: [0.065, 1.247, z], shine: true }),
        ...[-1, 1].map((s) => cord([[s * 0.095, 1.21, z - 0.01], onFront(TOP, FLAT, 0.03)(s * 0.145, 1.4), onFront(TOP, FLAT, 0.03)(s * 0.135, 1.53), [s * 0.12, 1.625, -0.03], [0, 1.64, -0.13]], 0.011, '#6b3f22')),
      ],
    };
  },

  // ---- on the back
  wings: () => ({
    // three rows of white feathers on each side
    body: [-1, 1].flatMap((s) => [[13, 0.62, 0.0, '#ffffff'], [11, 0.44, 0.022, '#fbf3e8'], [8, 0.27, 0.042, '#f3e6d6']].flatMap(([n, long, out, color]) => Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1);
      const [x, y] = [s * (0.07 + 0.42 * Math.sin(t * 1.5)), 1.3 + 0.33 * t - 0.12 * t * t]; // along the arm of the wing
      const a = s * (0.1 + t * 1.15);
      const l = long * (0.62 + 0.38 * Math.sin(0.5 + t * 2));
      return part(ball(0.5, 8, 10), color, { at: [x + Math.sin(a) * l * 0.42, y - Math.cos(a) * l * 0.42, -0.3 - out - 0.1 * t], turn: [0.1, 0, a], size: [0.105, l, 0.028] });
    })).concat([cord([[s * 0.05, 1.27, -0.3], [s * 0.27, 1.5, -0.38], [s * 0.5, 1.53, -0.42]], 0.032, '#ffffff', { sides: 8 })])),
  }),
  cape: () => {
    const CAPE = [[0.5, 0.3], [0.45, 0.7], [0.385, 1.15], [0.355, 1.4], [0.32, 1.51], [0.22, 1.6], [0.14, 1.645]];
    const edge = (v) => 1.75 - 1.05 * Math.max(0, (v - 0.78) / 0.22) ** 1.5;
    return {
      body: [
        part(around(CAPE, { from: edge, to: (v) => TAU - edge(v), depth: 1, nu: 64, nv: 24, fold: (a, v) => 1 + Math.sin(a * 10) * 0.045 * (1 - v), hem: (a) => 0.02 * Math.sin(a * 5) }), '#b3242c'),
        ...[-1, 1].map((s) => part(ball(0.026, 12, 8), GOLD, { at: [s * 0.115, 1.6, 0.13], size: [1, 1, 0.6], shine: true })),
        cord([[-0.115, 1.6, 0.14], [0, 1.555, 0.2], [0.115, 1.6, 0.14]], 0.009, GOLD, { shine: true }),
      ],
    };
  },
  guitar: () => {
    const T = -0.55;
    const at = (x, y, z) => [x * Math.cos(T) - y * Math.sin(T), 1.1 + x * Math.sin(T) + y * Math.cos(T), z];
    const flat = { turn: [Math.PI / 2, T, 0] };
    const on = { turn: [0, 0, T] };
    return {
      body: [
        ...[[0, 0.2], [0.24, 0.155]].flatMap(([y, r]) => [part(tube(r, r, 0.1, 28), '#8a3f1c', { at: at(0, y, -0.33), ...flat }), part(tube(r - 0.004, r - 0.004, 0.012, 28), '#e0a55c', { at: at(0, y, -0.384), ...flat })]),
        part(box(0.23, 0.18, 0.1), '#8a3f1c', { at: at(0, 0.13, -0.33), ...on }),
        part(box(0.226, 0.18, 0.012), '#e0a55c', { at: at(0, 0.13, -0.384), ...on }),
        part(tube(0.058, 0.058, 0.004, 22), '#2a160b', { at: at(0, 0.17, -0.391), ...flat }),
        part(ring(0.064, 0.006, 24), '#5b3216', { at: at(0, 0.17, -0.391) }),
        part(box(0.05, 0.46, 0.035), '#3a200f', { at: at(0, 0.6, -0.385), ...on }),
        part(box(0.085, 0.14, 0.03), '#5b3216', { at: at(0, 0.88, -0.38), ...on }),
        part(box(0.12, 0.025, 0.02), '#3a200f', { at: at(0, -0.06, -0.393), ...on }),
        ...[-1.5, -0.5, 0.5, 1.5].map((k) => part(box(0.0035, 0.92, 0.0035), '#fbf4e4', { at: at(k * 0.01, 0.4, -0.407), ...on })),
        ...[-1, 1].flatMap((s) => [0.84, 0.88, 0.92].map((y) => part(ball(0.012, 8, 6), '#e9d9b0', { at: at(s * 0.052, y, -0.38) }))),
        part(ring(0.34, 0.016, 30), '#a5243a', { at: [0, 1.22, 0], turn: [0, 0, 0.75], size: [0.62, 1.12, 1] }),
      ],
    };
  },
  schoolbag: () => ({
    body: [
      part(box(0.38, 0.42, 0.14), '#a5673a', { at: [0, 1.2, -0.33] }),
      part(box(0.392, 0.23, 0.155), '#8a5128', { at: [0, 1.31, -0.332] }),
      part(box(0.26, 0.13, 0.05), '#b87848', { at: [0, 1.08, -0.41] }),
      ...[-1, 1].flatMap((s) => [
        part(box(0.036, 0.26, 0.012), '#5f3517', { at: [s * 0.1, 1.24, -0.414] }),
        part(box(0.05, 0.036, 0.016), GOLD, { at: [s * 0.1, 1.17, -0.418], shine: true }),
        part(ring(0.2, 0.024, 22), '#5f3517', { at: [s * 0.17, 1.33, -0.02], turn: [0, Math.PI / 2, 0], size: [1.28, 1.2, 1] }),
      ]),
      part(ring(0.05, 0.013, 14, Math.PI), '#5f3517', { at: [0, 1.42, -0.33] }),
    ],
  }),
};
