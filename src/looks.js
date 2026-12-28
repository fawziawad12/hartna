import * as THREE from 'three';
import { ARM, GOLD, HAND, ROBE, TAU, around, ball, both, box, cord, dome, front, grow, hairy, line3, part, printed, ring, robe, shoe, sleeves, surface, trousers, tube, wideAt } from './tailor.js';
import { fringe } from './hair.js';

// Clothes after FAWZI's pictures of 2026-12-28, with printed cloth (prints.js). Each one is a piece as in PIECES in clothes.js.

// ---- What several of them share --------------------------------------------------------------------------
const DEEP = 0.8;
const BUST = [[0.232, 1.0], [0.262, 1.16], [0.285, 1.32], [0.276, 1.45], [0.205, 1.57], [0.1, 1.63]]; // a narrow waist
const deeper = (v) => 0.92 - 0.12 * v; // a skirt is round at the bottom
// the top of a dress with a round neck; low: how far down the neck comes at the front
const bodice = (print, { points = BUST, low = 0.13, nu = 48 } = {}) => printed(around(points, { depth: DEEP, nu, nv: 14, neck: (a) => -0.03 - low * Math.exp(-((a / 0.62) ** 2)) }), print);
const breast = (skin, points = BUST) => part(around(grow(points, -0.007), { depth: DEEP, nu: 28, nv: 8 }), skin);
const skirt = (points, print, { folds = 14, deep = 0.03, nu = 112, nv = 14, ...o } = {}) => printed(around(points, { depth: deeper, nu, nv, fold: (a, v) => 1 + Math.sin(a * folds) * deep * (1 - v * 0.75) + Math.sin(a * 5 + 1) * deep * 0.5 * (1 - v), ...o }), print);
// a sleeve from [radius, how far down (0 the shoulder, 1 the wrist)] points, or from the elbow
const arm = (points, print, o) => (side) => {
  const g = around(points.map(([r, t]) => [r, -0.56 * t]).reverse(), { depth: 1, nu: 18, nv: 12, ...o });
  return [printed(g, print, { turn: [0, 0, side * ARM] }), printed(dome(points[0][0] * 1.01, 14, 6), print, { turn: [0, 0, side * ARM], size: [1, 0.72, 1] })];
};
const arms = (make) => ({ armL: make(-1), armR: make(1) });
const wrist = (s, t, r, h, color, o = {}) => part(tube(r, r, h, 18), color, { at: [s * Math.sin(ARM) * 0.56 * t, -Math.cos(ARM) * 0.56 * t, 0], turn: [0, 0, s * ARM], ...o });
const foreArm = (s, skin) => part(tube(0.06, 0.05, 0.3), skin, { at: [s * Math.sin(ARM) * 0.45, -Math.cos(ARM) * 0.45, 0], turn: [0, 0, s * ARM] });
const mix = (a, b) => (s) => [...a(s), ...b(s)];
const bangles = (s) => [0.88, 0.93, 0.98].map((t, i) => part(new THREE.TorusGeometry(0.066 - i * 0.002, 0.011, 7, 20), i % 2 ? '#f6d684' : GOLD, { at: [s * Math.sin(ARM) * 0.56 * t, -Math.cos(ARM) * 0.56 * t, 0], turn: [Math.PI / 2, s * ARM, 0], shine: true }));

// small gold coins along a line; out: the middle of the body, they face away from it
const coins = (points, n, r, { from = 0, to = 1, chain = 0.004 } = {}) => {
  const curve = line3(points);
  return [
    ...(chain ? [part(new THREE.TubeGeometry(curve, n, chain, 4), GOLD, { shine: true })] : []),
    ...Array.from({ length: n }, (_, i) => {
      const p = curve.getPointAt(from + ((to - from) * i) / (n - 1));
      return part(tube(r, r, 0.007, 10), i % 3 ? '#eebb4c' : '#ffdc8a', { at: [p.x, p.y - r * 0.8, p.z + 0.004], turn: [Math.PI / 2, Math.atan2(p.x, p.z), 0, 'YXZ'], shine: true });
    }),
  ];
};
// an arc on the front of a top: half: how far to each side, up: height at the ends, low: in the middle
const onFront = (points, depth, by) => (x, y) => {
  const r = wideAt(points, y) + by;
  return [x, y, Math.sqrt(Math.max(0.0004, r * r - x * x)) * depth];
};
const garland = (half, up, low, { points = BUST, depth = DEEP, by = 0.012 } = {}) => Array.from({ length: 11 }, (_, i) => {
  const t = (i / 10) * 2 - 1;
  return onFront(points, depth, by)(t * half, low + (up - low) * t * t);
});

// A scarf around the head that leaves the face free: an oval opening of [wide, high] around `at`.
// It is a little higher than the head and lies in folds that follow the face; thick: the roll at its edge.
const hood = (cover, { wide = 0.142, high = 0.172, at = 1.784, r = 0.232, tall = 1.1, folds = 0.006, thick = 0.011, edge = cover } = {}) => {
  const shape = (d, b) => {
    const up = Math.max(0, Math.cos(d));
    const k = 1 + (folds / r) * Math.sin(b * 15 + Math.sin(d * 3) * 0.7) * Math.min(1, b * 1.5);
    return [Math.sin(d) * Math.sin(b) * r * k, 1.8 + Math.cos(d) * Math.sin(b) * r * (up ? 1 + (tall - 1) * up : 1.02) * k, Math.cos(b) * r * k * (b > Math.PI / 2 ? 1.1 : 1)];
  };
  const start = (a) => {
    const [x, y] = [Math.sin(a) * wide, Math.cos(a) * high + (at - 1.8)];
    return [Math.atan2(x, y), Math.asin(Math.min(0.99, Math.hypot(x, y) / r))];
  };
  const g = surface((u, v) => {
    const [d, b] = start(u * TAU);
    return shape(d, b + (Math.PI - b) * (1 - v));
  }, 48, 26);
  return [part(g, cover), cord(Array.from({ length: 28 }, (_, i) => shape(...start((i / 28) * TAU))), thick, edge, { closed: true, steps: 44 })];
};
const CAPE = [[0.54, 0.9], [0.525, 1.0], [0.485, 1.2], [0.43, 1.38], [0.385, 1.48], [0.335, 1.555], [0.24, 1.625], [0.185, 1.67], [0.165, 1.71]]; // over the shoulders and the arms
const cape = () => printed(around(CAPE, { depth: (v) => 0.78 + 0.14 * v, nu: 88, nv: 22, hem: (a) => 0.1 * Math.cos(a) + 0.012 * Math.sin(a * 13), neck: (a) => -0.065 * Math.max(0, Math.cos(a)), fold: (a, v) => 1 + Math.sin(a * 13 + 0.6 + v * 2) * 0.03 * (1 - v) ** 0.8 }), 'night');

// the white and the red scarf with a thick cord on top; hair shows on the forehead
const scarf = (top, drape, color) => {
  const lay = (g) => (top.startsWith('#') ? part(g, top) : printed(g, top));
  // how far it is open for the face: the whole way around under the cord, then back over the shoulders
  const side = (v) => (v > 0.9 ? 0 : 0.98 + 0.62 * (1 - v) ** 1.6 - 0.2 * Math.max(0, v - 0.72) / 0.18);
  const agal = (y, r) => part(ring(r, 0.021, 40), '#141214', { at: [0, y, -0.006], turn: [Math.PI / 2 + 0.05, 0, 0], size: [0.98, 1, 1] });
  return {
    bald: true,
    body: [
      hairy(dome(0.207, 20, 8, 0.6), color, { times: 6, at: [0, 1.795, -0.012], turn: [-0.3, 0, 0] }),
      ...fringe(color),
      // on the head, close to it, down to the forehead
      lay(around([[0.24, 1.884], [0.237, 1.93], [0.222, 1.985], [0.18, 2.035], [0.1, 2.065], [0.001, 2.073]], { depth: 1.01, nu: 44, nv: 10, fold: (a, v) => 1 + 0.008 * Math.sin(a * 7 + 1) * (1 - v) })),
      // from there it falls at both sides of the face and over the shoulders
      lay(around(drape, { from: side, to: (v) => TAU - side(v), depth: (v) => 0.88 + 0.12 * v, nu: 72, nv: 24, hem: (a) => 0.02 * Math.cos(a * 2), fold: (a, v) => 1 + (Math.sin(a * 9) * 0.04 + Math.sin(a * 17 + v * 4) * 0.012) * (1 - v) })),
      agal(1.936, 0.236),
      agal(1.97, 0.232),
    ],
  };
};

const collarFlaps = (color, { y = 1.585, open = 0.3, z = 0.1 } = {}) =>
  [-1, 1].map((s) => part(surface((u, v) => {
    // from the back of the neck to the front, standing up at the neck and folded down outside
    const a = s * (Math.PI - (Math.PI - open) * u);
    const tip = u > 0.8 ? (u - 0.8) * 5 : 0;
    const r = 0.105 + (1 - v) * (0.055 + tip * 0.025);
    return [Math.sin(a) * r, y + 0.05 - (1 - v) * (0.06 + tip * 0.06), Math.cos(a) * r * 0.95 + z * (1 - v) * 0.25 * (Math.cos(a) > 0 ? Math.cos(a) : 0)];
  }, 20, 3), color));

const clutch = (s, print) => {
  const [x, y] = [s * (HAND[0] + 0.03), HAND[1] - 0.1];
  const soft = new THREE.SphereGeometry(1, 28, 16);
  const p = soft.attributes.position;
  // a box with round corners
  const round = (v, k) => Math.sign(v) * Math.pow(Math.abs(v), k);
  for (let i = 0; i < p.count; i++) p.setXYZ(i, round(p.getX(i), 0.45) * 0.13, round(p.getY(i), 0.5) * 0.074, round(p.getZ(i), 0.8) * 0.042);
  soft.computeVertexNormals();
  return [
    printed(soft, print, { at: [x, y, 0.045], turn: [0, s * 0.15, s * 0.1] }),
    part(ball(0.014, 10, 8), '#ffe3a0', { at: [x, y + 0.076, 0.045], shine: true }),
    part(box(0.2, 0.012, 0.03), '#ffdf94', { at: [x, y + 0.066, 0.045], turn: [0, s * 0.15, s * 0.1], shine: true }),
  ];
};

// ---- The pieces ------------------------------------------------------------------------------------------------
const GOWN = [[0.62, 0.035], [0.54, 0.16], [0.44, 0.42], [0.33, 0.76], [0.236, 1.03]];
const ROSES = [[0.45, 0.04], [0.4, 0.3], [0.33, 0.68], [0.24, 1.03]];
const BLUSH = [[0.54, 0.04], [0.47, 0.25], [0.355, 0.68], [0.236, 1.03]];

export const LOOKS = {
  // ---- on the body: girls
  gown: (skin) => {
    const z = (y) => onFront(GOWN, 0.9, 0.022)(0, y)[2];
    const chainDown = (x0, x1, low) => Array.from({ length: 8 }, (_, i) => {
      const t = i / 7;
      return onFront(GOWN, 0.91, 0.026)(x0 + (x1 - x0) * t, 1.0 - (1.0 - low) * t);
    });
    const puff = arm([[0.095, 0], [0.098, 0.2], [0.112, 0.5], [0.13, 0.78], [0.122, 0.88], [0.07, 0.95]], 'gownSleeve', { fold: (a, v) => 1 + Math.sin(a * 9) * 0.03 });
    return {
      body: [
        breast(skin),
        bodice('gownTop', { low: 0.16 }),
        skirt(GOWN, 'gown', { folds: 17, deep: 0.04, nu: 150 }),
        // the panel under the opening
        part(around(grow(GOWN.slice(0, 4), 0.006), { from: (v) => -0.13 + 0.09 * v, to: (v) => 0.17 - 0.11 * v, depth: 0.93, nu: 6, nv: 10 }), '#17151a'),
        // necklaces of coins, one below the other
        ...coins(garland(0.1, 1.55, 1.475), 11, 0.011),
        ...coins(garland(0.135, 1.555, 1.415), 13, 0.017),
        ...coins(garland(0.16, 1.555, 1.36), 17, 0.02),
        ...coins(garland(0.185, 1.55, 1.3), 19, 0.021),
        // the belt with a chain down the front
        cord(Array.from({ length: 24 }, (_, i) => [Math.sin((i / 24) * TAU) * 0.25, 1.03, Math.cos((i / 24) * TAU) * 0.215]), 0.012, GOLD, { closed: true, steps: 48, shine: true }),
        ...coins(Array.from({ length: 25 }, (_, i) => [Math.sin((i / 24) * TAU) * 0.262, 1.01 - 0.012 * Math.cos((i / 24) * TAU), Math.cos((i / 24) * TAU) * 0.23]), 30, 0.021, { to: 29 / 30 }),
        ...coins(chainDown(0.05, 0.16, 0.2), 26, 0.019, { chain: 0 }),
        ...coins(chainDown(-0.012, -0.05, 0.22), 40, 0.007, { chain: 0 }),
        part(ball(0.012), GOLD, { at: [0, 1.02, z(1.0) + 0.01], shine: true }),
      ],
      ...arms(mix(puff, bangles)),
      ...trousers('#121013', { r: 0.1, hem: 0.07 }),
    };
  },
  rosedress: (skin) => ({
    body: [
      breast(skin),
      bodice('rosesTop', { low: 0.12 }),
      skirt(ROSES, 'roses', { folds: 12, deep: 0.014 }),
      ...coins(garland(0.085, 1.6, 1.56, { by: 0.014 }), 9, 0.012),
      ...coins(garland(0.11, 1.575, 1.49), 11, 0.019),
      ...coins(garland(0.14, 1.56, 1.41), 15, 0.024),
      ...coins(garland(0.1, 1.44, 1.365), 9, 0.02, { chain: 0 }),
    ],
    ...arms(mix(arm([[0.092, 0], [0.09, 0.4], [0.1, 0.75], [0.104, 0.86]], 'rosesSleeve'), (s) => [foreArm(s, skin), ...bangles(s)])),
    ...trousers('#f6eddc', { r: 0.1, hem: 0.07 }),
  }),
  blushdress: (skin) => {
    // an open outer skirt over the dress, shorter at the front
    const OVER = [[0.51, 0.34], [0.435, 0.55], [0.335, 0.82], [0.244, 1.035]];
    const open = { from: (v) => 0.75 - 0.3 * v, to: (v) => TAU - 0.75 + 0.3 * v, depth: deeper, hem: (a) => 0.01 * Math.sin(a * 7), fold: (a, v) => 1 + Math.sin(a * 12) * 0.018 * (1 - v) };
    return {
      body: [
        breast(skin),
        bodice('blushTop', { low: 0.05 }),
        skirt(BLUSH, 'blush', { folds: 15, deep: 0.04 }),
        part(around(OVER, { ...open, nu: 80, nv: 10 }), '#f8dedb'),
        // gold along its edges and its hem
        cord(Array.from({ length: 70 }, (_, i) => {
          const a = open.from(0) + (i / 69) * (open.to(0) - open.from(0));
          const r = OVER[0][0] * open.fold(a, 0);
          return [Math.sin(a) * r, 0.342 + open.hem(a), Math.cos(a) * r * deeper(0)];
        }), 0.011, '#dcbd84', { steps: 110 }),
        ...[1, -1].map((s) => cord(Array.from({ length: 14 }, (_, i) => {
          const v = i / 13;
          const a = open.from(v);
          const y = 0.34 + (1 - v) * open.hem(a) + v * 0.695;
          const r = wideAt(OVER, y) * open.fold(a, v);
          return [s * Math.sin(a) * r, y, Math.cos(a) * r * deeper(v)];
        }), 0.007, '#d3b073', { steps: 40 })),
      ],
      ...arms(mix(arm([[0.094, 0], [0.095, 0.3], [0.112, 0.6], [0.15, 0.86]], 'blushSleeve', { fold: (a, v) => 1 + Math.sin(a * 7) * 0.05 * (1 - v) }), (s) => [foreArm(s, skin)])),
      ...trousers('#f6d9d4', { r: 0.1, hem: 0.07 }),
    };
  },
  jilbab: () => {
    const LONG = [[0.53, 0.035], [0.44, 0.35], [0.345, 0.75], [0.285, 1.05], [0.292, 1.3], [0.272, 1.46], [0.2, 1.57], [0.1, 1.64]];
    return {
      body: [
        printed(around(LONG, { depth: (v) => 0.92 - 0.08 * v, nu: 120, nv: 22, fold: (a, v) => 1 + Math.sin(a * 15) * 0.035 * Math.max(0, 1 - v * 1.5) }), 'nightDress'),
        part(ring(0.105, 0.02), '#201e23', { at: [0, 1.62, 0], turn: [Math.PI / 2, 0, 0] }),
      ],
      ...arms(arm([[0.094, 0], [0.092, 0.35], [0.108, 0.7], [0.14, 0.98]], 'nightSleeve', { fold: (a, v) => 1 + Math.sin(a * 8) * 0.03 * (1 - v) })),
      ...trousers('#201e23', { r: 0.1, hem: 0.07 }),
    };
  },

  // ---- what everybody has before they buy anything
  hartnaGirl: () => {
    const DRESS = [[0.43, 0.27], [0.375, 0.5], [0.3, 0.8], [0.235, 1.03]];
    const collar = (s) => part(surface((u, v) => {
      const a = s * (0.07 + u * 2.95);
      const r = 0.1 + (1 - v) * (0.075 + 0.018 * Math.sin(Math.min(1, u * 5) * Math.PI * 0.5));
      return [Math.sin(a) * r, 1.622 - (1 - v) ** 1.4 * 0.055, Math.cos(a) * r * 0.9 + 0.008];
    }, 20, 4), '#fffaf4');
    return {
      body: [
        printed(around(BUST, { depth: DEEP, nu: 40, nv: 8 }), 'posyTop'),
        skirt(DRESS, 'posy', { folds: 13, deep: 0.04, nu: 104, nv: 10 }),
        part(around([[0.41, 0.24], [0.405, 0.3]], { depth: 0.9, nu: 80, nv: 1, fold: (a) => 1 + Math.sin(a * 13) * 0.05 }), '#fffaf4'),
        collar(1),
        collar(-1),
        // a ribbon at the waist with a bow
        part(tube(0.243, 0.243, 0.05, 28), '#c9798f', { at: [0, 1.03, 0], size: [1, 1, DEEP + 0.03] }),
        part(ball(0.02, 10, 8), '#b8647c', { at: [0, 1.03, 0.212] }),
        ...[-1, 1].flatMap((s) => [
          part(ball(0.045, 12, 8), '#c9798f', { at: [s * 0.048, 1.04, 0.21], turn: [0, s * 0.2, s * 0.25], size: [1.1, 0.68, 0.4] }),
          part(box(0.028, 0.15, 0.01), '#c9798f', { at: [s * 0.026, 0.95, 0.222], turn: [-0.12, 0, s * 0.16] }),
        ]),
      ],
      ...arms(mix(arm([[0.096, 0], [0.108, 0.2], [0.112, 0.36], [0.078, 0.45]], 'posySleeve', { fold: (a) => 1 + Math.sin(a * 8) * 0.03 }), (s) => [part(tube(0.066, 0.058, 0.36), '#fffaf4', { at: [s * Math.sin(ARM) * 0.38, -Math.cos(ARM) * 0.38, 0], turn: [0, 0, s * ARM] }), wrist(s, 0.97, 0.064, 0.03, '#f3d3da')])),
      ...trousers('#fffaf4', { r: 0.09, hem: 0.066 }),
    };
  },
  hartna: () => {
    const TOP = [[0.262, 0.81], [0.285, 0.86], [0.292, 1.0], [0.3, 1.3], [0.284, 1.46], [0.208, 1.575], [0.125, 1.625]];
    const [GREEN, DEEPER, CREAM] = ['#3d7f69', '#2f6756', '#f4ecdc'];
    return {
      body: [
        printed(around(TOP, { depth: 0.78, nu: 44, nv: 12 }), 'jersey'),
        part(around([[0.262, 0.785], [0.27, 0.815], [0.266, 0.85]], { depth: 0.79, nu: 44, nv: 2 }), DEEPER),
        part(ring(0.122, 0.02, 28), DEEPER, { at: [0, 1.61, 0.004], turn: [Math.PI / 2 + 0.1, 0, 0] }),
        ...collarFlaps(CREAM, { y: 1.612, open: 0.18, z: 0.35 }),
      ],
      ...sleeves(GREEN, { r: 0.096, wrist: 0.078, to: 0.96 }),
      cuffs: [DEEPER, 0.084, 0.95],
      ...both(() => [part(tube(0.122, 0.104, 0.74, 18), '#cdb48c', { at: [0, -0.33, 0] }), part(tube(0.108, 0.108, 0.04, 18), '#b99f77', { at: [0, -0.685, 0] })]),
    };
  },
  shoesGirl: () => both(() => [
    ...shoe('#b8647c', '#8d4a5e', { shine: true }),
    part(ball(0.078, 12, 8), '#fffaf4', { at: [0, -0.712, 0.035], size: [0.85, 0.75, 1.25] }),
    part(ring(0.068, 0.012, 14, Math.PI), '#b8647c', { at: [0, -0.715, 0.055], size: [1, 1, 1.2], shine: true }),
  ]),
  shoes: () => both(() => [
    part(ball(0.104, 16, 10), '#fbf8f1', { at: [0, -0.725, 0.05], size: [0.9, 0.68, 1.52] }),
    part(tube(0.104, 0.108, 0.045, 18), '#e9e0cf', { at: [0, -0.78, 0.05], size: [0.92, 1, 1.54] }),
  ]),

  // ---- on the body: boys
  pinstripe: (skin) => {
    const SHIRT = [[0.262, 0.86], [0.272, 0.98], [0.292, 1.3], [0.28, 1.46], [0.205, 1.57], [0.1, 1.63]];
    const roll = arm([[0.096, 0], [0.098, 0.3], [0.094, 0.58]], 'pinstripeNarrow');
    const V = { depth: 0.76, nu: 60, nv: 16, neck: (a) => -0.03 - 0.2 * Math.max(0, 1 - Math.abs(a) / 0.34) };
    const wide = (g, at) => printed(g, 'pinstripeNarrow', { at });
    const leg = () => [wide(around([[0.138, -0.725], [0.128, -0.4], [0.13, 0.04]], { depth: 0.98, nu: 18, nv: 6 }), [0, 0, 0]), part(ring(0.137, 0.007, 20), '#121114', { at: [0, -0.655, 0], turn: [Math.PI / 2, 0, 0] })];
    return {
      body: [
        part(around(grow(SHIRT, -0.007), { depth: 0.76, nu: 28, nv: 8 }), skin),
        printed(around(SHIRT, V), 'pinstripe'),
        printed(around([[0.236, 0.7], [0.252, 0.76], [0.262, 0.87]], { depth: 0.8, nu: 36, nv: 2 }), 'pinstripe'),
        // the two sides of the collar, open
        ...[-1, 1].map((s) => part(surface((u, v) => {
          const y = 1.6 - u * 0.17;
          const x = 0.1 * (1 - u) + 0.028 * u + (1 - v) * (0.075 - 0.02 * u);
          const [, , z] = onFront(SHIRT, 0.76, 0.012 + 0.01 * v)(x, y - (1 - v) * 0.03);
          return [s * x, y - (1 - v) * 0.03, z];
        }, 8, 3), '#262529')),
        part(ring(0.112, 0.022, 20), '#262529', { at: [0, 1.605, -0.02], turn: [Math.PI / 2 - 0.12, 0, 0] }),
        part(box(0.03, 0.44, 0.006), '#151416', { at: [0, 1.14, onFront(SHIRT, 0.76, 0.002)(0, 1.14)[2]], turn: [-0.03, 0, 0] }),
        ...[1.33, 1.23, 1.13, 1.03].map((y) => part(ball(0.011, 8, 6), '#8f8d94', { at: [0, y, onFront(SHIRT, 0.76, 0.008)(0, y)[2]], shine: true })),
        // the belt
        part(tube(0.272, 0.27, 0.055, 32), '#0f0e10', { at: [0, 0.875, 0], size: [1, 1, 0.8] }),
        part(ring(0.034, 0.008, 4), '#cfd2d8', { at: [0, 0.875, 0.222], turn: [0, 0, Math.PI / 4], size: [1.05, 1.05, 1], shine: true }),
        part(box(0.03, 0.008, 0.01), '#cfd2d8', { at: [0.012, 0.875, 0.224], shine: true }),
      ],
      ...arms(mix(roll, (s) => [wrist(s, 0.6, 0.102, 0.06, '#2a292d'), foreArm(s, skin), part(tube(0.064, 0.058, 0.2), skin, { at: [s * Math.sin(ARM) * 0.38, -Math.cos(ARM) * 0.38, 0], turn: [0, 0, s * ARM] })])),
      ...both(leg),
    };
  },
  cableknit: () => {
    const WOOL = [[0.262, 0.83], [0.302, 0.88], [0.318, 1.0], [0.322, 1.3], [0.302, 1.46], [0.222, 1.575], [0.135, 1.625]];
    const sleeve = arm([[0.112, 0], [0.12, 0.35], [0.122, 0.68], [0.112, 0.84], [0.082, 0.9]], 'cablesSleeve');
    return {
      body: [
        printed(around(WOOL, { depth: 0.8, nu: 64, nv: 18 }), 'cables'),
        printed(around([[0.27, 0.79], [0.282, 0.825], [0.276, 0.86]], { depth: 0.8, nu: 48, nv: 3 }), 'rib'),
        printed(new THREE.TorusGeometry(0.135, 0.026, 10, 40), 'rib', { at: [0, 1.605, 0.004], turn: [Math.PI / 2 + 0.1, 0, 0] }),
        // the white shirt under it: the collar, and the tails that show below, split at the front
        ...collarFlaps('#fbfaf6', { y: 1.612, open: 0.16, z: 0.35 }),
        part(around([[0.268, 0.72], [0.262, 0.86]], { depth: 0.82, nu: 60, nv: 4, hem: (a) => 0.075 * Math.exp(-((a / 0.13) ** 2)) + 0.03 * Math.sin(a) ** 2 }), '#fbfaf6'),
      ],
      ...arms(mix(sleeve, (s) => [printed(tube(0.08, 0.078, 0.075, 20), 'rib', { at: [s * Math.sin(ARM) * 0.52, -Math.cos(ARM) * 0.52, 0], turn: [0, 0, s * ARM] })])),
      ...both(() => [part(tube(0.128, 0.134, 0.75, 18), '#1b1a1d', { at: [0, -0.34, 0] }), part(tube(0.138, 0.138, 0.045, 18), '#252428', { at: [0, -0.69, 0] })]),
    };
  },
  thobe: () => {
    const WHITE = '#f7f5f0';
    const line = '#cfcabf';
    const z = (y) => front(ROBE, y, 0.86) + 0.003;
    const seam = (points) => cord(points.map(([x, y]) => [x, y, onFront(ROBE, 0.86, 0.006)(x, y)[2]]), 0.0032, line, { steps: 20, sides: 4 });
    return {
      body: [
        robe(WHITE, 26),
        part(tube(0.108, 0.115, 0.05, 24), WHITE, { at: [0, 1.62, 0.004] }),
        part(ring(0.109, 0.005, 24), line, { at: [0, 1.645, 0.004], turn: [Math.PI / 2, 0, 0] }),
        part(box(0.005, 0.05, 0.006), line, { at: [0, 1.62, 0.118] }),
        // the seam around the buttons, with a point below, and the pocket
        seam([[-0.024, 1.56], [-0.024, 1.4], [-0.024, 1.2], [0, 1.165], [0.024, 1.2], [0.024, 1.4], [0.024, 1.56]]),
        ...[1.52, 1.44, 1.36].map((y) => part(ball(0.0075, 8, 6), '#ffffff', { at: [0, y, z(y)] })),
        seam([[0.1, 1.42], [0.1, 1.32], [0.104, 1.306], [0.14, 1.302], [0.176, 1.306], [0.18, 1.32], [0.18, 1.42]]),
        seam([[0.1, 1.42], [0.14, 1.42], [0.18, 1.42]]),
        seam([[0.1, 1.4], [0.14, 1.4], [0.18, 1.4]]),
      ],
      ...sleeves(WHITE, { r: 0.096, wrist: 0.094 }),
      ...trousers(WHITE),
      cuffs: ['#ebe7dd', 0.095],
    };
  },

  // ---- on the head
  tiara: () => ({
    body: [
      printed(surface((u, v) => {
        // it stands on the hair, a little behind the forehead
        const a = (u - 0.5) * 2.4;
        const r = 0.222 + v * 0.012;
        return [Math.sin(a) * r * 0.98, 1.975 + v * 0.118 - 0.085 * (1 - Math.cos(a)), Math.cos(a) * r - 0.012 - v * 0.035];
      }, 40, 4), 'tiara'),
      // earrings
      ...[-1, 1].flatMap((s) => [
        part(ball(0.013, 10, 8), '#ffdc8a', { at: [s * 0.214, 1.733, 0.018], shine: true }),
        part(tube(0.03, 0.03, 0.01, 14), GOLD, { at: [s * 0.217, 1.692, 0.022], turn: [Math.PI / 2, 0, s * -0.35], shine: true }),
        part(ring(0.03, 0.006, 14), '#ffdc8a', { at: [s * 0.219, 1.692, 0.026], turn: [0, s * 0.35, 0], shine: true }),
        ...[-1, 0, 1].map((k) => part(ball(0.0085, 8, 6), '#ffdc8a', { at: [s * 0.217 + k * 0.016, 1.65 - (k ? 0 : 0.008), 0.024], size: [1, 1.6, 1], shine: true })),
      ]),
    ],
  }),
  shawl: () => {
    // thin pink cloth over the hair and the shoulders; the lower arms come out at the front
    const PINKISH = '#f0cfd8';
    const HANG = [[0.49, 0.62], [0.48, 0.9], [0.48, 1.15], [0.47, 1.34], [0.42, 1.5], [0.35, 1.64], [0.325, 1.8], [0.305, 1.91], [0.25, 2.03], [0.13, 2.105], [0.012, 2.12]];
    const [LOW, HIGH] = [0.62, 1.5];
    const open = (v) => {
      const y = LOW + v * HIGH;
      if (y > 1.72) return 0.84 * Math.sqrt(1 - Math.min(1, Math.max(0, (y - 1.84) / 0.24)) ** 2); // a round frame for the hair
      if (y > 1.56) return 1.06 - 0.22 * ((y - 1.56) / 0.16);
      return 1.06 + 0.64 * Math.min(1, Math.max(0, 1.2 - y) / 0.28); // behind the hands
    };
    // hair stays under it: what would come through is moved inside
    const tuck = (g) => {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const [x, y] = [p.getX(i), p.getY(i)];
        const v = (y - LOW) / HIGH;
        if (v < 0) continue;
        const depth = 0.74 + 0.28 * Math.min(1, v * 1.25);
        const z = p.getZ(i) / depth;
        const [r, most] = [Math.hypot(x, z), wideAt(HANG, y) * 0.94 - 0.008];
        if (r > most && Math.abs(Math.atan2(x, z)) > open(Math.min(1, v)) - 0.12) p.setXYZ(i, (x * most) / r, y, ((z * most) / r) * depth);
      }
      return g;
    };
    return {
      tuck,
      body: [
        part(around(HANG, { from: open, to: (v) => TAU - open(v), depth: (v) => 0.74 + 0.28 * Math.min(1, v * 1.25), nu: 90, nv: 40, fold: (a, v) => 1 + Math.sin(a * 12 + v * 6) * 0.018 * Math.max(0, 1 - v * 1.15), hem: (a) => 0.02 * Math.sin(a * 6) }), PINKISH),
        // its edge
        ...[1, -1].map((s) => cord(Array.from({ length: 22 }, (_, i) => {
          const v = 0.01 + (i / 21) * 0.93;
          const y = LOW + v * HIGH;
          const r = wideAt(HANG, y);
          return [s * Math.sin(open(v)) * r, y, Math.cos(open(v)) * r * (0.74 + 0.28 * Math.min(1, v * 1.25))];
        }), 0.011, '#e7bcc9', { steps: 60 })),
      ],
    };
  },
  blushhijab: () => {
    const [color, dark, light] = ['#f6d8d6', '#edc6c4', '#fbe9e6'];
    // cloth that hangs around the neck and lower at the front
    const swag = (r, y, sag, t, c) => cord(Array.from({ length: 26 }, (_, i) => {
      const a = (i / 26) * TAU;
      const f = Math.max(0, Math.cos(a)) ** 1.6;
      return [Math.sin(a) * r, y - sag * f + 0.012 * Math.cos(a * 2), Math.cos(a) * r * 0.92 + 0.02 * f];
    }), t, c, { closed: true, steps: 56, sides: 8 });
    return {
      bald: true,
      body: [
        // the band under it, then the scarf itself with its own edge a little further back
        ...hood(light, { wide: 0.137, high: 0.166, at: 1.78, r: 0.224, folds: 0 }),
        ...hood(color, { wide: 0.153, high: 0.2, at: 1.79, r: 0.238, tall: 1.13, folds: 0.0065, edge: dark }),
        part(around([[0.31, 1.45], [0.295, 1.51], [0.245, 1.58], [0.195, 1.64], [0.17, 1.69]], { depth: 0.94, nu: 56, nv: 10, hem: (a) => -0.13 * Math.max(0, Math.cos(a)) ** 1.5 + 0.02, fold: (a, v) => 1 + Math.sin(a * 6 + v * 8) * 0.018 }), color),
        swag(0.188, 1.635, 0.035, 0.027, color),
        swag(0.218, 1.612, 0.055, 0.026, light),
        swag(0.246, 1.578, 0.08, 0.025, color),
        swag(0.272, 1.54, 0.1, 0.022, dark),
        // the thin veil behind, to the elbows
        printed(around([[0.47, 1.08], [0.43, 1.28], [0.36, 1.5], [0.3, 1.72], [0.265, 1.9], [0.205, 2.03], [0.06, 2.085]], { from: (v) => 1.62 - 0.35 * v, to: (v) => TAU - 1.62 + 0.35 * v, depth: (v) => 0.8 + 0.22 * v, nu: 64, nv: 20, hem: (a) => 0.02 * Math.sin(a * 9), fold: (a, v) => 1 + Math.sin(a * 12) * 0.04 * (1 - v) }), 'sheer'),
      ],
    };
  },
  khimar: () => ({ bald: true, body: [...hood('#d9c4b0', { wide: 0.137, high: 0.166, at: 1.78, r: 0.224, folds: 0 }), ...hood('#201e23', { wide: 0.148, high: 0.188, at: 1.786, r: 0.238, tall: 1.12, folds: 0.005, edge: '#2b282f' }), cape()] }),
  niqab: () => ({
    bald: true,
    body: [
      ...hood('#201e23', { wide: 0.136, high: 0.066, at: 1.81, r: 0.236, tall: 1.12, folds: 0.004, edge: '#2f2b34' }),
      // the cloth over the face hangs in soft folds, with a thin golden line on its edge
      printed(around([[0.275, 1.34], [0.262, 1.5], [0.244, 1.66], [0.236, 1.757]], { from: -1.2, to: 1.2, depth: 1.04, nu: 40, nv: 10, fold: (a, v) => 1 + Math.sin(a * 10) * 0.03 * (1 - v), hem: (a) => 0.07 * a * a }), 'veil'),
      cape(),
    ],
  }),
  shemagh: (skin, color) => scarf('checks', [[0.38, 1.4], [0.355, 1.5], [0.29, 1.62], [0.25, 1.76], [0.237, 1.9]], color),
  ghutra: (skin, color) => scarf('#fbfaf7', [[0.38, 1.42], [0.355, 1.5], [0.285, 1.62], [0.248, 1.76], [0.237, 1.9]], color),

  // ---- on the feet
  heels: (skin) => both(() => [
    part(ball(0.09, 14, 8), '#121013', { at: [0, -0.752, 0.075], size: [0.72, 0.48, 1.6], shine: true }),
    part(ball(0.075, 12, 8), skin, { at: [0, -0.725, 0.02], size: [0.78, 0.72, 1.3] }),
    part(new THREE.ConeGeometry(0.03, 0.1, 8), '#121013', { at: [0, -0.75, -0.055], turn: [Math.PI, 0, 0], shine: true }),
  ]),
  loafers: () => both(() => [
    part(ball(0.112, 18, 12), '#17151a', { at: [0, -0.715, 0.055], size: [0.95, 0.72, 1.5], shine: true }),
    part(tube(0.112, 0.116, 0.055, 20), '#0b0a0c', { at: [0, -0.775, 0.055], size: [0.97, 1, 1.52] }),
    part(ring(0.07, 0.009, 16, Math.PI), '#2f2b33', { at: [0, -0.665, 0.1], turn: [-0.5, 0, 0], size: [1, 0.35, 1], shine: true }),
  ]),

  // ---- extras
  watch: () => ({
    armR: [wrist(1, 0.93, 0.066, 0.035, '#231d1b'), part(tube(0.034, 0.034, 0.016, 18), '#cfd2d8', { at: [HAND[0] * 0.86 + 0.02, HAND[1] * 0.845, 0.066], turn: [Math.PI / 2, 0, 0], shine: true }), part(tube(0.027, 0.027, 0.02, 18), '#17202e', { at: [HAND[0] * 0.86 + 0.02, HAND[1] * 0.845, 0.066], turn: [Math.PI / 2, 0, 0], shine: true })],
    armL: Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * TAU;
      return part(ball(0.0135, 8, 6), i % 4 ? '#d8d2c6' : '#a58a5c', { at: [-Math.sin(ARM) * 0.52 + Math.sin(a) * 0.064, -Math.cos(ARM) * 0.52, Math.cos(a) * 0.064], shine: true });
    }),
  }),
  goldclutch: () => ({ armL: clutch(-1, 'quilt') }),
  misbaha: () => {
    // prayer beads of dark wood with gold ones between, hanging from the hand
    const [x, y] = [-HAND[0] - 0.035, HAND[1] - 0.045];
    const loop = line3([[x + 0.028, y, 0.05], [x + 0.05, y - 0.12, 0.06], [x + 0.034, y - 0.27, 0.05], [x + 0.004, y - 0.33, 0.045], [x - 0.03, y - 0.26, 0.045], [x - 0.036, y - 0.11, 0.05], [x - 0.02, y, 0.05]]);
    const N = 33;
    const colors = ['#4a2018', '#2a1512', '#5b2b1c'];
    return {
      armL: [
        ...Array.from({ length: N }, (_, i) => part(ball(0.0145, 8, 6), i % 5 === 2 ? '#e3b44d' : colors[i % 3], { at: loop.getPointAt(i / (N - 1)).toArray(), shine: true })),
        part(ball(0.017, 10, 8), '#e3b44d', { at: [x + 0.004, y - 0.352, 0.045], size: [1, 1.5, 1], shine: true }),
        part(new THREE.ConeGeometry(0.026, 0.1, 12), '#b9812f', { at: [x + 0.004, y - 0.42, 0.045] }),
        part(ring(0.012, 0.006, 10), '#ffdc8a', { at: [x + 0.004, y - 0.38, 0.045], turn: [Math.PI / 2, 0, 0], shine: true }),
      ],
    };
  },
  bisht: () => {
    // the black cloak of big days, open at the front, with broad gold down to the waist
    const line = grow([[0.42, 0.17], [0.385, 0.5], [0.34, 0.92], [0.325, 1.3], [0.304, 1.46], [0.222, 1.585], [0.135, 1.65]], 0.012);
    const depth = 0.92;
    const open = (v) => 0.4 + 0.2 * v ** 3;
    const at = (a, y, by = 0.006) => {
      const r = wideAt(line, y) + by;
      return [Math.sin(a) * r, y, Math.cos(a) * r * depth];
    };
    const y0 = line[0][1];
    const full = line.at(-1)[1] - y0;
    const edge = (y) => open((y - y0) / full);
    const BLACK = '#19171a';
    return {
      body: [
        part(around(line, { from: open, to: (v) => TAU - open(v), depth, nu: 64, nv: 24, fold: (a, v) => 1 + Math.sin(a * 10) * 0.012 * (1 - v) }), BLACK),
        ...[-1, 1].flatMap((s) => [
          // broad gold from the neck to the waist, narrow below
          part(surface((u, v) => {
            const y = 1.0 + 0.655 * v;
            const wide = v < 0.08 ? 0.1 + v : 0.24 + 0.1 * v;
            return at(s * (edge(y) - 0.01 + u * wide), y, 0.012);
          }, 6, 24), (u) => (u < 0.12 || u > 0.88 ? '#b9831f' : '#edb93e'), { shine: true }),
          part(surface((u, v) => {
            const y = y0 + (1.0 - y0) * v;
            return at(s * (edge(y) - 0.012 + u * 0.055), y, 0.01);
          }, 2, 16), GOLD, { shine: true }),
          // the tassels
          cord([at(s * 0.52, 1.01, 0.02), at(s * 0.53, 0.95, 0.035), at(s * 0.52, 0.88, 0.035)], 0.005, GOLD, { steps: 8, shine: true }),
          ...[0.95, 0.89].map((y) => part(ball(0.014, 10, 8), '#ffd46b', { at: at(s * 0.52, y, 0.036), shine: true })),
          part(new THREE.ConeGeometry(0.022, 0.12, 10), GOLD, { at: at(s * 0.52, 0.82, 0.036), shine: true }),
        ]),
      ],
      ...arms((s) => [
        part(tube(0.112, 0.138, 0.5, 20), BLACK, { at: [s * Math.sin(ARM) * 0.25, -Math.cos(ARM) * 0.25, 0], turn: [0, 0, s * ARM] }),
        part(ball(0.114, 14, 8), BLACK),
        wrist(s, 0.875, 0.141, 0.022, GOLD, { shine: true }),
        part(box(0.007, 0.5, 0.007), GOLD, { at: [s * (Math.sin(ARM) * 0.25 + 0.126), -Math.cos(ARM) * 0.25 - 0.002, 0.012], turn: [0, 0, s * (ARM + 0.05)], shine: true }),
      ]),
    };
  },
};
