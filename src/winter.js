import * as THREE from 'three';
import { ARM, GOLD, HAND, TAU, around, ball, both, box, cord, few, fur, grow, jitter, line3, part, printed, ring, sleeves, surface, tube } from './tailor.js';
import { BUST, DEEP, arm, arms, bodice, hood, mix, onFront, round, skirt, wrist } from './looks.js';

// Winter: Santa's clothes and clothes for the snow (FAWZI, 2026-12-31). Pieces as in PIECES in clothes.js, printed cloth in prints.js.

const RED = '#c3202b';
const DARK = '#981722';
const BLACK = '#1b1a1e';
const NAVY = '#22406b';

// ---- What several of them share --------------------------------------------------------------------------
const TOP = [[0.262, 0.81], [0.285, 0.86], [0.292, 1.0], [0.3, 1.3], [0.284, 1.46], [0.208, 1.575], [0.125, 1.625]];
const FLAT = 0.78;
// fur all around the body, an arm or a leg
const furRing = (r, y, thick, n, { depth = 1, z = 0, dip = 0, ...o } = {}) => fur(line3(Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * TAU;
  return [Math.sin(a) * r, y - dip * Math.cos(a), Math.cos(a) * r * depth + z];
}), true), n, thick, { closed: true, ...o });
const furCuff = (s, r = 0.09, thick = 0.032, o) => furRing(r, 0, thick, 48, o).map((g) => g.rotateZ(s * ARM).translate(s * Math.sin(ARM) * 0.52, -Math.cos(ARM) * 0.52, 0));
const furLine = (points, thick, n, o) => fur(line3(points), n, thick, o);
// a ball of fur: small tufts all around
const pompom = (at, r, color = '#fffcf6', shade = '#ece2d2') => {
  const up = new THREE.Vector3(0, 1, 0);
  const n = few(70, 14);
  return [part(ball(r * 0.86, 12, 9), color, { at }), ...Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n;
    const a = i * 2.39996;
    const away = new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
    const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, away));
    const p = away.clone().multiplyScalar(r * 0.88);
    const g = part(new THREE.ConeGeometry(r * 0.26, r * (0.36 + 0.2 * jitter(i)), 4, 1, true), i % 3 ? color : shade, { at: [at[0] + p.x, at[1] + p.y, at[2] + p.z], turn: [turn.x, turn.y, turn.z] });
    const light = g.attributes.normal;
    for (let k = 0; k < light.count; k++) light.setXYZ(k, away.x, away.y, away.z);
    return g;
  })];
};
const bell = (at, r = 0.022) => [part(ball(r, 12, 9), GOLD, { at, shine: true }), part(box(r * 1.5, r * 0.22, r * 0.5), '#7a5316', { at: [at[0], at[1] - r * 0.25, at[2] + r * 0.78] })];
// the belt of Santa: broad and black, with a golden buckle
const bigBelt = (y, r, depth, z) => [
  part(tube(r, r, 0.085, 36), BLACK, { at: [0, y, 0], size: [1, 1, depth] }),
  part(box(0.13, 0.115, 0.018), GOLD, { at: [0, y, z], shine: true }),
  part(box(0.08, 0.065, 0.022), BLACK, { at: [0, y, z] }),
  part(box(0.016, 0.075, 0.026), '#f6d684', { at: [0.012, y, z], shine: true }),
];
const bow = (color, y, z, big = 1) => [
  part(ball(0.02 * big, 10, 8), color, { at: [0, y, z + 0.008] }),
  ...[-1, 1].map((s) => part(ball(0.045 * big, 12, 8), color, { at: [s * 0.046 * big, y, z], turn: [0, s * -0.15, s * 0.1], size: [1.05, 0.62, 0.4] })),
];
// A long pointed hat that falls to one side: [x, y, z, radius] from the head to its end.
const flop = (color, stops, { ridges = 0.03 } = {}) => {
  const middle = line3(stops.map(([x, y, z]) => [x, y, z]));
  const wide = new THREE.CatmullRomCurve3(stops.map(([, , , r], i) => new THREE.Vector3(r, i, 0)));
  const front = new THREE.Vector3(0, 0, 1);
  return part(surface((u, v) => {
    const a = u * TAU;
    const c = middle.getPoint(v);
    const along = v < 0.02 ? new THREE.Vector3(0, 1, 0) : middle.getTangent(v);
    const side = new THREE.Vector3().crossVectors(along, front).normalize();
    const ahead = new THREE.Vector3().crossVectors(side, along).normalize();
    const r = wide.getPoint(v).x * (1 + ridges * Math.sin(v * 22 + Math.cos(a) * 1.5) * Math.min(1, v * 3));
    c.addScaledVector(side, Math.sin(a) * r).addScaledVector(ahead, Math.cos(a) * r);
    return [c.x, c.y, c.z];
  }, 32, 26), color);
};
const TIP = [0.262, 1.985, 0.02];
const HAT = [[0, 1.87, -0.012, 0.226], [0.0, 1.97, -0.016, 0.214], [0.03, 2.085, -0.02, 0.158], [0.115, 2.16, -0.016, 0.1], [0.205, 2.125, 0.002, 0.06], [...TIP, 0.03]];
const tallBoot = (color, sole, { r = 0.119, o = {} } = {}) => [
  part(ball(0.106, 16, 10), color, { at: [0, -0.724, 0.052], size: [0.92, 0.66, 1.56], ...o }),
  part(tube(0.106, 0.11, 0.04, 18), sole, { at: [0, -0.78, 0.052], size: [0.92, 1, 1.56] }),
  part(tube(r, r + 0.003, 0.26, 18), color, { at: [0, -0.6, 0], ...o }),
];
// both hands in thick gloves
const mittens = (color, cuff) => arms((s) => {
  const [x, y] = [s * HAND[0], HAND[1]];
  return [
    part(ball(0.07, 14, 10), color, { at: [x, y - 0.008, 0.004], size: [0.86, 1.4, 1.08] }),
    part(ball(0.03, 10, 8), color, { at: [x - s * 0.012, y + 0.008, 0.066], turn: [-0.4, 0, 0], size: [0.95, 1.6, 0.95] }),
    ...cuff(s),
  ];
});

// Hair stays under what sits on the head and over the ears: pressed to the head on top (r) and at the sides (x), free again below.
const press = (r, x) => (g) => {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let [px, y, pz] = [p.getX(i), p.getY(i), p.getZ(i)];
    const far = Math.hypot(px, y - 1.82, pz + 0.01);
    if (y > 1.82 && far > r) [px, y, pz] = [(px * r) / far, 1.82 + ((y - 1.82) * r) / far, ((pz + 0.01) * r) / far - 0.01];
    const held = Math.min(1, Math.max(0, (y - 1.56) / 0.12)); // how much it is held at this height
    if (Math.abs(px) > x) px = Math.sign(px) * (x + (Math.abs(px) - x) * (1 - held));
    p.setXYZ(i, px, y, pz);
  }
  return g;
};

const COAT = [[0.352, 0.6], [0.33, 0.78], [0.318, 0.98], [0.322, 1.3], [0.3, 1.46], [0.216, 1.585], [0.13, 1.64]];
const PARKA = [[0.352, 0.46], [0.348, 0.72], [0.33, 0.98], [0.336, 1.3], [0.312, 1.46], [0.225, 1.585], [0.14, 1.64]];
const puffed = (n, deep) => (a, v) => 1 - deep + deep * 1.4 * Math.abs(Math.sin(v * Math.PI * n)) ** 0.45;

export const WINTER = {
  // ---- on the body: everybody
  parka: () => {
    const at = onFront(PARKA, 0.84, 0.012);
    const FUR = { color: '#e9d8bd', shade: '#dfccae' };
    const TAN = '#d9a45a';
    return {
      body: [
        part(around(PARKA, { depth: 0.84, nu: 52, nv: 18, fold: (a, v) => 1 + 0.012 * Math.sin(a * 9) * (1 - v) }), NAVY),
        part(around(grow(PARKA.slice(0, 5), 0.01), { from: -0.13, to: 0.13, depth: 0.845, nu: 4, nv: 16 }), '#1a3357'),
        cord(Array.from({ length: 24 }, (_, i) => [Math.sin((i / 24) * TAU) * 0.336, 0.98, Math.cos((i / 24) * TAU) * 0.284]), 0.011, '#152a49', { closed: true, steps: 44 }),
        // wooden buttons on loops
        ...[0.72, 0.88, 1.08, 1.26, 1.42].flatMap((y) => [
          cord([at(-0.075, y), at(0, y + 0.004), at(0.075, y)], 0.0075, '#efe3cb', { steps: 10 }),
          part(tube(0.012, 0.012, 0.062, 10), TAN, { at: [at(0, y)[0], y, at(0, y)[2] + 0.014], turn: [0, 0, Math.PI / 2] }),
        ]),
        ...[-1, 1].flatMap((s) => [
          part(surface((u, v) => onFront(PARKA, 0.84, 0.014)(s * (0.115 + 0.12 * u), 0.62 + 0.15 * v), 6, 3), '#1d3860'),
          part(surface((u, v) => onFront(PARKA, 0.84, 0.024)(s * (0.108 + 0.134 * u), 0.745 + 0.05 * v), 6, 2), '#152a49'),
        ]),
        // the hood lies on the back, with fur along its edge
        part(ball(0.2, 18, 12), NAVY, { at: [0, 1.53, -0.2], size: [1.0, 0.72, 0.62] }),
        ...furLine([[0, 1.5, 0.215], [-0.105, 1.555, 0.165], [-0.19, 1.61, 0.03], [-0.155, 1.63, -0.14], [0, 1.64, -0.215], [0.155, 1.63, -0.14], [0.19, 1.61, 0.03], [0.105, 1.555, 0.165], [0, 1.5, 0.215]], 0.05, 130, FUR),
      ],
      ...arms((s) => [...sleeves(NAVY, { r: 0.108, wrist: 0.096 })[s < 0 ? 'armL' : 'armR'], ...furCuff(s, 0.09, 0.027, FUR)]),
      ...legs('#2c2c33'),
    };
  },
  skisuit: () => {
    const [BLUE, SUN, WHITE] = ['#1f6fb8', '#f28a2e', '#f7f6f1'];
    const SUIT = [[0.288, 0.78], [0.312, 0.86], [0.322, 1.05], [0.328, 1.3], [0.306, 1.46], [0.222, 1.58], [0.14, 1.635]];
    const paint = (v) => (v > 0.65 ? SUN : v > 0.575 ? WHITE : BLUE);
    return {
      body: [
        part(around(SUIT, { depth: 0.82, nu: 48, nv: 40, fold: puffed(5, 0.035) }), (u, v) => paint(v)),
        part(around([[0.146, 1.595], [0.158, 1.64], [0.15, 1.685]], { depth: 1, nu: 30, nv: 4 }), SUN),
        part(around(grow(SUIT, 0.006), { from: -0.035, to: 0.035, depth: 0.825, nu: 2, nv: 16 }), '#22262e'),
        part(tube(0.327, 0.327, 0.05, 36), '#22262e', { at: [0, 0.89, 0], size: [1, 1, 0.835] }),
        part(box(0.06, 0.04, 0.014), '#cfd2d8', { at: [0, 0.89, 0.276], shine: true }),
        // the ticket for the mountain
        part(box(0.07, 0.095, 0.006), WHITE, { at: onFront(SUIT, 0.82, 0.02)(-0.17, 1.0), turn: [0, -0.5, 0.06] }),
        part(box(0.05, 0.02, 0.008), '#e2483d', { at: onFront(SUIT, 0.82, 0.022)(-0.17, 1.02), turn: [0, -0.5, 0.06] }),
      ],
      ...arms((s) => [
        part(around([[0.092, -0.53], [0.112, -0.42], [0.116, -0.2], [0.112, 0]], { depth: 1, nu: 18, nv: 30, fold: puffed(4, 0.06) }), (u, v) => (v > 0.6 ? SUN : v > 0.5 ? WHITE : BLUE), { turn: [0, 0, s * ARM] }),
        part(ball(0.111, 14, 10), SUN, { size: [1, 0.74, 1] }),
        wrist(s, 0.95, 0.086, 0.05, '#22262e'),
      ]),
      ...both((s) => [part(around([[0.113, -0.72], [0.124, -0.4], [0.132, 0.04]], { depth: 1, nu: 18, nv: 24, fold: puffed(4, 0.03) }), BLUE), part(box(0.012, 0.66, 0.05), SUN, { at: [s * 0.121, -0.35, 0], turn: [0, 0, s * -0.02] })]),
    };
  },
  nordic: () => ({
    body: [
      printed(around(grow(TOP, 0.016), { depth: FLAT, nu: 52, nv: 16 }), 'nordic'),
      part(around([[0.27, 0.775], [0.294, 0.82], [0.298, 0.87]], { depth: FLAT + 0.01, nu: 60, nv: 2, fold: (a) => 1 + 0.012 * Math.sin(a * 44) }), DARK),
      part(new THREE.TorusGeometry(0.128, 0.033, 10, 32), DARK, { at: [0, 1.615, 0.004], turn: [Math.PI / 2 + 0.1, 0, 0] }),
    ],
    ...arms((s) => [printed(around([[0.09, -0.52], [0.106, 0]], { depth: 1, nu: 18, nv: 8 }), 'nordicSleeve', { turn: [0, 0, s * ARM] }), part(ball(0.107, 12, 8), RED, { size: [1, 0.7, 1] }), wrist(s, 0.94, 0.09, 0.055, DARK)]),
    ...both(() => [printed(tube(0.12, 0.106, 0.75, 18), 'darkJeans', { at: [0, -0.34, 0] })]),
  }),
  elf: () => {
    const [GREEN, DEEPER] = ['#23844a', '#17613a'];
    const TUNIC = [[0.385, 0.62], [0.335, 0.8], [0.292, 1.0], [0.302, 1.3], [0.286, 1.46], [0.21, 1.575], [0.125, 1.63]];
    const teeth = (n) => (a) => Math.abs((((a / TAU) * n + 100) % 1) - 0.5) * 2;
    const striped = (g, n, o) => part(g, (u, v) => (Math.floor(v * n) % 2 ? RED : '#fbfaf6'), o);
    const COLLAR = [[0.315, 1.42], [0.268, 1.505], [0.2, 1.585], [0.125, 1.64]];
    const z = onFront(TUNIC, 0.82, 0.02);
    return {
      body: [
        part(around(TUNIC, { depth: 0.82, nu: 96, nv: 18, hem: (a) => 0.085 * teeth(12)(a) }), GREEN),
        part(around(grow(COLLAR, 0.014), { depth: 0.84, nu: 80, nv: 6, hem: (a) => 0.09 * teeth(8)(a + TAU / 16) - 0.02 }), RED),
        ...Array.from({ length: 8 }, (_, i) => (i / 8) * TAU).filter((a) => Math.cos(a) > -0.9).flatMap((a) => bell([Math.sin(a) * 0.345, 1.392, Math.cos(a) * 0.29], 0.018)),
        ...[1.26, 1.14].map((y) => part(ball(0.017, 10, 8), GOLD, { at: z(0, y), shine: true })),
        ...bigBelt(1.0, 0.302, 0.835, 0.262),
      ],
      ...arms((s) => [...sleeves(GREEN, { r: 0.1, wrist: 0.086 })[s < 0 ? 'armL' : 'armR'], wrist(s, 0.9, 0.095, 0.03, DEEPER), wrist(s, 0.95, 0.098, 0.05, RED)]),
      ...both(() => [striped(around([[0.094, -0.72], [0.108, 0.03]], { depth: 1, nu: 18, nv: 14 }), 14)]),
    };
  },

  // ---- on the body: boys
  santa: () => {
    const at = onFront(COAT, 0.83, 0.012);
    return {
      body: [
        part(around(COAT, { depth: 0.83, nu: 52, nv: 18, fold: (a, v) => 1 + 0.02 * Math.sin(a * 8) * (1 - v) ** 2 }), RED),
        ...furRing(0.352, 0.61, 0.05, 150, { depth: 0.84 }),
        ...furLine([0.66, 0.8, 0.95, 1.1, 1.25, 1.4, 1.53].map((y) => at(0, y)), 0.036, 70),
        ...bigBelt(0.985, 0.326, 0.85, 0.312),
        ...furRing(0.168, 1.6, 0.055, 90, { z: 0.004, dip: 0.035 }),
      ],
      ...arms((s) => [...sleeves(RED, { r: 0.108, wrist: 0.094 })[s < 0 ? 'armL' : 'armR'], ...furCuff(s, 0.092, 0.036)]),
      ...legs(RED),
    };
  },
  farwa: () => {
    // the winter cloak of the desert, lined with sheep's wool, over a warm thobe
    const [WOOL, WINE] = [{ color: '#f3e6cd', shade: '#ebdcc0' }, '#4a1f24'];
    const CLOAK = [[0.44, 0.15], [0.4, 0.45], [0.365, 0.85], [0.345, 1.15], [0.338, 1.33], [0.312, 1.47], [0.225, 1.59], [0.14, 1.645]];
    const open = (v) => 0.34 + 0.1 * v;
    const edge = (s, by) => [0.17, 0.4, 0.65, 0.9, 1.15, 1.35, 1.48, 1.58].map((y) => {
      const v = (y - 0.15) / 1.495;
      const k = CLOAK.findIndex((p) => p[1] >= y);
      const [[r0, y0], [r1, y1]] = [CLOAK[k - 1], CLOAK[k]];
      const r = r0 + ((r1 - r0) * (y - y0)) / (y1 - y0) + 0.006;
      const a = s * (open(v) + by);
      return [Math.sin(a) * r, y, Math.cos(a) * r * 0.86];
    });
    return {
      body: [
        part(around([[0.385, 0.12], [0.35, 0.5], [0.29, 0.92], [0.284, 1.3], [0.27, 1.46], [0.195, 1.57], [0.108, 1.635]], { depth: 0.84, nu: 44, nv: 14 }), '#e4ddcf'),
        part(tube(0.106, 0.112, 0.055, 24), '#d6cdba', { at: [0, 1.63, 0.004] }),
        ...[1.52, 1.42, 1.32].map((y) => part(ball(0.011, 8, 6), '#a08c68', { at: onFront([[0.284, 1.3], [0.27, 1.46], [0.195, 1.57]], 0.84, 0.004)(0, y) })),
        part(around(CLOAK, { from: open, to: (v) => TAU - open(v), depth: 0.86, nu: 64, nv: 20, fold: (a, v) => 1 + Math.sin(a * 10) * 0.018 * (1 - v) }), WINE),
        ...[-1, 1].flatMap((s) => [...furLine(edge(s, 0), 0.036, 90, WOOL), cord(edge(s, 0.17), 0.008, GOLD, { steps: 40, shine: true }), cord(edge(s, 0.23), 0.005, '#c9962f', { steps: 40, shine: true })]),
        ...furLine([[-0.13, 1.56, 0.15], [-0.19, 1.61, 0.02], [-0.14, 1.635, -0.13], [0, 1.645, -0.18], [0.14, 1.635, -0.13], [0.19, 1.61, 0.02], [0.13, 1.56, 0.15]], 0.056, 90, WOOL),
      ],
      ...arms((s) => [...sleeves(WINE, { r: 0.11, wrist: 0.108 })[s < 0 ? 'armL' : 'armR'], wrist(s, 0.84, 0.112, 0.012, GOLD, { shine: true }), ...furCuff(s, 0.1, 0.03, WOOL)]),
      ...legs('#e4ddcf'),
    };
  },

  // ---- on the body: girls
  santadress: () => {
    const SKIRT = [[0.5, 0.2], [0.43, 0.45], [0.33, 0.78], [0.236, 1.03]];
    const CAPELET = [[0.4, 1.33], [0.372, 1.42], [0.31, 1.525], [0.21, 1.605], [0.12, 1.645]];
    return {
      body: [
        part(around(BUST, { depth: DEEP, nu: 40, nv: 8 }), RED),
        part(around(SKIRT, { depth: (v) => 0.92 - 0.1 * v, nu: 110, nv: 12, fold: (a, v) => 1 + Math.sin(a * 13) * 0.032 * (1 - v) }), RED),
        ...furRing(0.5, 0.21, 0.05, 190, { depth: 0.92 }),
        ...bigBelt(1.03, 0.25, 0.86, 0.226),
        // a short cape over the shoulders
        part(around(CAPELET, { depth: 0.9, nu: 64, nv: 10, fold: (a, v) => 1 + Math.sin(a * 11) * 0.016 * (1 - v) }), DARK),
        ...furRing(0.4, 1.33, 0.036, 150, { depth: 0.9 }),
        ...furRing(0.135, 1.63, 0.036, 60, { dip: 0.02 }),
        ...bow('#fffaf4', 1.55, 0.262, 0.95),
        ...bell([0, 1.505, 0.305], 0.024),
      ],
      ...arms((s) => [...sleeves(RED, { r: 0.098, wrist: 0.09 })[s < 0 ? 'armL' : 'armR'], ...furCuff(s, 0.086, 0.032)]),
      ...both(() => [part(tube(0.094, 0.074, 0.76, 16), '#fbf7ef', { at: [0, -0.35, 0] })]),
    };
  },
  snowqueen: () => ({
    body: [
      bodice('frostTop', { low: 0 }),
      skirt([[0.62, 0.05], [0.56, 0.18], [0.47, 0.45], [0.36, 0.78], [0.236, 1.03]], 'frost', { folds: 17, deep: 0.04, nu: 150 }),
      ...furRing(0.61, 0.07, 0.05, 220, { depth: 0.92 }),
      part(tube(0.247, 0.247, 0.045, 28), '#dfe9f2', { at: [0, 1.03, 0], size: [1, 1, DEEP + 0.03], shine: true }),
      part(ball(0.026, 12, 8), '#8fd0ff', { at: [0, 1.03, 0.212], size: [1, 1, 0.5], shine: true }),
      // white fur around the shoulders, held by a stone
      ...furRing(0.226, 1.515, 0.054, 130, { depth: 0.82, z: 0.004, dip: 0.04 }),
      ...furRing(0.155, 1.59, 0.046, 80, { depth: 0.94, dip: 0.02 }),
      part(ball(0.026, 12, 8), '#8fd0ff', { at: [0, 1.475, 0.248], shine: true }),
      part(ring(0.03, 0.006, 20), '#eef4f9', { at: [0, 1.475, 0.252], shine: true }),
    ],
    ...arms(mix(arm([[0.094, 0], [0.09, 0.4], [0.104, 0.75], [0.12, 0.95]], 'frostSleeve'), (s) => furCuff(s, 0.108, 0.034))),
    ...both(() => [part(tube(0.1, 0.07, 0.75, 14), '#e3eef8', { at: [0, -0.35, 0] })]),
  }),

  // ---- on the head
  santahat: () => ({
    body: [flop(RED, HAT), ...furRing(0.222, 1.895, 0.05, 120, { z: -0.01, dip: -0.012 }), ...pompom(TIP, 0.062)],
  }),
  elfhat: () => ({
    body: [
      flop('#23844a', HAT),
      part(around([[0.234, 1.86], [0.245, 1.9], [0.238, 1.97]], { depth: 1.02, nu: 80, nv: 2, neck: (a) => 0.045 * Math.abs((((a / TAU) * 9 + 9) % 1) - 0.5) * 2 }), RED, { at: [0, 0, -0.012] }),
      ...bell([TIP[0] + 0.004, TIP[1] - 0.02, TIP[2]], 0.036),
    ],
  }),
  snowhat: () => {
    // knitted, with ear flaps and two plaits
    const [ICE, CREAM] = ['#2d74b5', '#f4efe4'];
    const zigzag = (u, v) => {
      const t = Math.abs(((u * 14) % 1) - 0.5) * 2;
      if (v < 0.12) return CREAM;
      if (v < 0.46) return Math.abs(v - 0.2 - t * 0.17) < 0.055 ? CREAM : ICE;
      return v > 0.52 && v < 0.6 ? '#e2483d' : v > 0.6 && v < 0.67 ? CREAM : ICE;
    };
    return {
      tuck: press(0.205, 0.215),
      body: [
        part(around(round([[0.232, 1.862], [0.24, 1.92], [0.226, 1.99], [0.175, 2.06], [0.09, 2.095], [0.001, 2.103]]), { depth: 1.02, nu: 112, nv: 24 }), zigzag, { at: [0, 0, -0.012] }),
        part(ring(0.234, 0.017, 40), CREAM, { at: [0, 1.866, -0.012], turn: [Math.PI / 2, 0, 0], size: [1, 1.02, 1] }),
        ...pompom([0, 2.135, -0.012], 0.07, CREAM, '#2d74b5'),
        ...[-1, 1].flatMap((s) => [
          part(surface((u, v) => {
            const w = 0.085 * Math.sin(Math.min(1, 0.12 + v * 1.1) * Math.PI * 0.5);
            const a = s * (Math.PI / 2 - 0.12) + ((u - 0.5) * 2 * w) / 0.24;
            const r = 0.25 + 0.006 * Math.sin(v * 3);
            return [Math.sin(a) * r, 1.665 + 0.21 * v, Math.cos(a) * r - 0.012];
          }, 10, 10), (u, v) => (v < 0.16 || u < 0.13 || u > 0.87 ? CREAM : ICE)),
          ...Array.from({ length: 7 }, (_, i) => part(ball(0.021, 8, 6), i % 2 ? CREAM : ICE, { at: [s * (0.25 + i * 0.004), 1.65 - i * 0.027, 0.02 + i * 0.012], turn: [0, 0, i % 2 ? 0.5 : -0.5], size: [0.85, 1.1, 0.85] })),
          part(new THREE.ConeGeometry(0.026, 0.06, 8), CREAM, { at: [s * 0.278, 1.445, 0.106] }),
        ]),
      ],
    };
  },
  ushanka: () => {
    const FUR = { color: '#8a6243', shade: '#7f593c' };
    return {
      tuck: press(0.205, 0.205),
      body: [
        part(around(round([[0.226, 1.87], [0.236, 1.94], [0.225, 2.02], [0.15, 2.075], [0.001, 2.09]]), { depth: 1.03, nu: 40, nv: 14 }), '#4a2f1d', { at: [0, 0, -0.012] }),
        ...furRing(0.226, 1.91, 0.052, 130, { z: -0.012, ...FUR }),
        ...furLine([[-0.15, 1.95, 0.178], [0, 1.965, 0.234], [0.15, 1.95, 0.178]], 0.056, 60, FUR),
        ...[-1, 1].flatMap((s) => [0.05, -0.025].flatMap((z) => furLine([[s * 0.232, 1.88, z], [s * 0.242, 1.78, z + 0.002], [s * 0.222, 1.67, z + 0.012]], 0.046, 42, FUR))),
        part(ball(0.026, 12, 8), GOLD, { at: [0, 1.965, 0.292], size: [1, 1, 0.4], shine: true }),
      ],
    };
  },
  earmuffs: () => ({
    tuck: press(0.27, 0.212),
    body: [
      part(ring(0.262, 0.015, 30, Math.PI), '#e3eef8', { at: [0, 1.82, -0.01], size: [1, 1, 1.7] }),
      ...[-1, 1].flatMap((s) => pompom([s * 0.262, 1.79, -0.005], 0.082, '#f7b8c8', '#ffe3ea')),
    ],
  }),
  antlers: () => ({
    tuck: press(0.27, 0.235),
    body: [
      part(ring(0.258, 0.017, 30, Math.PI), RED, { at: [0, 1.83, -0.01], size: [1, 1, 1.7] }),
      ...[-1, 1].flatMap((s) => {
        const horn = (points, r) => cord(points.map(([x, y]) => [s * x, y, -0.01]), r, '#8a5a30', { steps: 18, sides: 8 });
        return [
          horn([[0.095, 2.07], [0.12, 2.17], [0.19, 2.25], [0.2, 2.36]], 0.021),
          horn([[0.128, 2.185], [0.09, 2.23], [0.085, 2.3]], 0.017),
          horn([[0.19, 2.25], [0.25, 2.265], [0.285, 2.32]], 0.017),
          ...[[0.2, 2.36, 0.021], [0.085, 2.3, 0.017], [0.285, 2.32, 0.017]].map(([x, y, r]) => part(ball(r, 8, 6), '#a9764a', { at: [s * x, y, -0.01] })),
          part(ball(0.05, 12, 8), '#8a5a30', { at: [s * 0.215, 2.005, 0.0], turn: [0, 0, s * -0.65], size: [1.4, 0.75, 0.4] }),
          part(ball(0.034, 10, 8), '#f0b9a8', { at: [s * 0.217, 2.006, 0.012], turn: [0, 0, s * -0.65], size: [1.35, 0.7, 0.4] }),
          ...bell([s * 0.045, 2.09, 0.022], 0.02),
        ];
      }),
    ],
  }),
  snowhijab: () => {
    const [WINE, LIGHT] = ['#a3202c', '#c23b45'];
    const [wide, high, mid, r] = [0.166, 0.186, 1.776, 0.238];
    const NECK = round([[0.36, 1.36], [0.335, 1.45], [0.285, 1.545], [0.225, 1.61], [0.186, 1.66], [0.168, 1.71]]);
    return {
      bald: true,
      body: [
        ...hood('#7d1620', { wide: 0.156, high: 0.166, at: 1.772, r: 0.224, folds: 0, thick: 0.006 }),
        ...hood(WINE, { wide, high, at: mid, r, tall: 1.12, folds: 0.006, thick: 0.01, edge: LIGHT }),
        part(around(NECK, { depth: 0.94, nu: 72, nv: 34, hem: (a) => -0.14 * Math.max(0, Math.cos(a - 0.3)) ** 1.4 + 0.02, neck: (a) => -0.085 * Math.max(0, Math.cos(a)) ** 1.5, fold: (a, v) => 1 + 0.06 * (1 - Math.abs(Math.sin((v * 2.2 + a * 0.3) * Math.PI)) ** 0.8) * Math.sin(Math.min(1, v * 1.2) * Math.PI) ** 0.5 }), WINE),
        // white fur around the face
        ...fur(line3(Array.from({ length: 24 }, (_, i) => {
          const a = (i / 24) * TAU;
          const [x, y] = [Math.sin(a) * wide * 1.06, Math.cos(a) * high * 1.06 + mid - 1.8];
          return [x, 1.8 + y * (y > 0 ? 1.1 : 1.02), Math.sqrt(Math.max(0.002, r * r - x * x - y * y))];
        }), true), 100, 0.03, { closed: true }),
      ],
    };
  },

  // ---- on the face
  santabeard: () => {
    const WHITE = (i) => (i % 3 ? '#fffdf8' : '#efe7da');
    // curls from ear to ear, longer in the middle, one row over the other
    const rows = [[1.5, 1.765, 0.036, 0.198], [1.36, 1.7, 0.044, 0.205], [1.12, 1.645, 0.05, 0.212], [0.85, 1.585, 0.052, 0.222], [0.55, 1.525, 0.05, 0.235], [0.24, 1.475, 0.042, 0.248]];
    return {
      body: [
        ...rows.flatMap(([half, y, r, far], k) => {
          const n = Math.max(2, Math.round((half * 2 * far) / (r * 1.15)) + 1);
          return Array.from({ length: n }, (_, i) => {
            const a = -half + (2 * half * i) / (n - 1);
            if (k < 2 && Math.abs(a) < (k ? 0.3 : 0.95)) return null; // the mouth and the cheeks stay free
            return part(ball(r, 10, 8), WHITE(i + k), { at: [Math.sin(a) * far, y - 0.018 * Math.cos(a) * (k > 1 ? 1 : 0) + 0.006 * Math.sin(i * 2.3), Math.cos(a) * far * 1.02 - 0.006], turn: [0, a, 0.4 * Math.sin(a)], size: [0.86, 1.12, 0.62] });
          }).filter(Boolean);
        }),
        ...[-1, 1].flatMap((s) => [
          part(ball(0.04, 12, 8), '#fffdf8', { at: [s * 0.037, 1.742, 0.212], turn: [0, s * 0.2, s * -0.3], size: [1.25, 0.62, 0.62] }),
          part(ball(0.03, 12, 8), '#fffdf8', { at: [s * 0.088, 1.735, 0.196], turn: [0, s * 0.45, s * 0.35], size: [1.35, 0.55, 0.6] }),
        ]),
      ],
    };
  },
  skigoggles: () => {
    const lens = (by, half, low, high) => surface((u, v) => {
      const a = (u - 0.5) * 2 * half;
      const w = Math.min(1, (1 - Math.abs(u - 0.5) * 2) * 6) ** 0.5; // round corners
      const mid = (low + high) / 2;
      const nose = v < 0.5 ? 0.02 * Math.exp(-((a / 0.16) ** 2)) : 0;
      return [Math.sin(a) * (0.216 + by), mid + (v - 0.5) * (high - low) * (0.45 + 0.55 * w) + nose, Math.cos(a) * (0.216 + by) - 0.002];
    }, 36, 10);
    return {
      body: [
        part(lens(0, 0.98, 1.735, 1.878), '#f7f6f1'),
        part(lens(0.012, 0.88, 1.752, 1.862), (u, v) => new THREE.Color('#7a3fc0').lerp(new THREE.Color('#ff9a3d'), Math.min(1, Math.max(0, v * 0.8 + u * 0.3))), { shine: true }),
        part(tube(0.236, 0.236, 0.05, 36), '#22262e', { at: [0, 1.806, -0.022], size: [0.97, 1, 0.98] }),
      ].map((g, i) => (i === 2 ? backOnly(g) : g)),
    };
  },

  // ---- around the neck
  candyscarf: () => ({
    body: [
      part(new THREE.TorusGeometry(0.168, 0.06, 12, 48), (u) => (Math.floor(u * 24) % 2 ? '#fbf7ef' : RED), { at: [0, 1.612, 0.012], turn: [Math.PI / 2 + 0.14, 0, 0], size: [1.04, 1, 1] }),
      ...[[0.06, 1.1, 0.03], [-0.07, 1.23, -0.03]].flatMap(([x, low, lean], k) => {
        const at = (u, v) => {
          const [px, py, pz] = onFront(TOP, FLAT, 0.08 + 0.012 * k)(x + (u - 0.5) * 0.11 + lean * (1 - v), low + (1.58 - low) * v);
          return [px, py, pz + 0.006 * Math.cos(u * Math.PI * 2)];
        };
        return [
          part(surface(at, 6, 26), (u, v) => (Math.floor(v * 13) % 2 ? '#fbf7ef' : RED)),
          ...Array.from({ length: 6 }, (_, i) => {
            const [px, py, pz] = at((i + 0.5) / 6, 0);
            return part(tube(0.006, 0.008, 0.055, 6), i % 2 ? '#fbf7ef' : RED, { at: [px, py - 0.025, pz] });
          }),
        ];
      }),
    ],
  }),

  // ---- in the hand
  mittens: () => mittens(RED, (s) => furCuff(s, 0.078, 0.03)),
  candycane: () => {
    const [x, y] = [-HAND[0] - 0.004, HAND[1]];
    const line = [[x, y - 0.16, 0.055], [x, y, 0.066], [x, y + 0.2, 0.08], [x, y + 0.27, 0.105], [x, y + 0.29, 0.15], [x, y + 0.255, 0.19], [x, y + 0.2, 0.196]];
    return {
      armL: [
        part(new THREE.TubeGeometry(line3(line), few(60, 24), 0.024, 10), (u, v) => (((u * 13 + v) % 1) < 0.5 ? RED : '#fffdf8'), { shine: true }),
        part(ball(0.024, 10, 8), RED, { at: line[0], shine: true }),
        part(ball(0.024, 10, 8), RED, { at: line.at(-1), shine: true }),
      ],
    };
  },
  giftbox: () => {
    const [x, y, z] = [-HAND[0] - 0.02, HAND[1] - 0.015, 0.135];
    return {
      armL: [
        part(box(0.2, 0.17, 0.2), '#23844a', { at: [x, y, z] }),
        part(box(0.216, 0.045, 0.216), '#1b6b3b', { at: [x, y + 0.085, z] }),
        part(box(0.036, 0.215, 0.221), GOLD, { at: [x, y + 0.002, z], shine: true }),
        part(box(0.221, 0.215, 0.036), GOLD, { at: [x, y + 0.002, z], shine: true }),
        ...[0, 1, 2, 3].map((k) => part(ball(0.042, 12, 8), GOLD, { at: [x + Math.cos(k * 1.571 + 0.785) * 0.042, y + 0.132, z + Math.sin(k * 1.571 + 0.785) * 0.042], turn: [0, -(k * 1.571 + 0.785), 0.45], size: [1.15, 0.5, 0.62], shine: true })),
        part(ball(0.02, 10, 8), '#f6d684', { at: [x, y + 0.13, z], shine: true }),
      ],
    };
  },

  // ---- on the back
  santasack: () => ({
    body: [
      part(around(round([[0.02, 0.8], [0.2, 0.83], [0.285, 0.98], [0.27, 1.18], [0.17, 1.36], [0.105, 1.42]]), { depth: 0.8, nu: 44, nv: 22, fold: (a, v) => 1 + 0.035 * Math.sin(a * 9) * v + 0.02 * Math.sin(a * 4 + 1) }), '#8f5a34', { at: [0, 0, -0.5] }),
      part(around([[0.1, 1.41], [0.15, 1.47], [0.175, 1.52]], { depth: 0.85, nu: 44, nv: 4, fold: (a) => 1 + 0.09 * Math.sin(a * 9) }), '#a56b41', { at: [0, 0, -0.5] }),
      cord(Array.from({ length: 14 }, (_, i) => [Math.sin((i / 14) * TAU) * 0.112, 1.415, -0.5 + Math.cos((i / 14) * TAU) * 0.094]), 0.016, GOLD, { closed: true, steps: 28 }),
      // presents look out of it
      part(box(0.13, 0.15, 0.12), RED, { at: [-0.055, 1.54, -0.5], turn: [0.1, 0.4, 0.22] }),
      part(box(0.135, 0.155, 0.026), '#fffaf4', { at: [-0.055, 1.54, -0.5], turn: [0.1, 0.4, 0.22] }),
      part(box(0.11, 0.13, 0.11), '#2d74b5', { at: [0.07, 1.525, -0.47], turn: [-0.1, -0.3, -0.25] }),
      part(box(0.115, 0.135, 0.024), GOLD, { at: [0.07, 1.525, -0.47], turn: [-0.1, -0.3, -0.25], shine: true }),
      part(ball(0.05, 12, 9), '#23844a', { at: [0.01, 1.555, -0.57], shine: true }),
      // over both shoulders
      ...[-1, 1].map((s) => part(ring(0.2, 0.022, 22), '#6b3f22', { at: [s * 0.17, 1.33, -0.03], turn: [0, Math.PI / 2, 0], size: [1.4, 1.22, 1] })),
    ],
  }),
  skis: () => ({
    body: [
      ...[-1, 1].flatMap((s) => {
        const T = s * 0.3;
        const on = (y, z = 0) => [-y * Math.sin(T), 1.2 + y * Math.cos(T), -0.36 - (s > 0 ? 0.035 : 0) + z];
        // turned up at the tip
        const ski = surface((u, v) => {
          const y = -0.86 + 1.72 * v;
          const w = 0.052 * (v > 0.93 ? Math.sqrt(Math.max(0, 1 - ((v - 0.93) / 0.07) ** 2)) : 1);
          const x = (u - 0.5) * 2 * w;
          return [x * Math.cos(T) - y * Math.sin(T), 1.2 + x * Math.sin(T) + y * Math.cos(T), -0.36 - (s > 0 ? 0.035 : 0) - 0.12 * Math.max(0, (v - 0.86) / 0.14) ** 2];
        }, 4, 40);
        return [
          part(ski, (u, v) => (v > 0.8 || v < 0.1 ? '#f28a2e' : v > 0.75 || (v > 0.1 && v < 0.15) ? '#fbfaf6' : '#1f6fb8'), { shine: true }),
          part(box(0.08, 0.2, 0.04), '#22262e', { at: on(-0.05, -0.02), turn: [0, 0, T] }),
          cord([on(-0.7, -0.07), on(0.62, -0.07)].map(([x, y, z]) => [x + s * 0.13, y, z]), 0.011, '#cfd2d8', { steps: 2, shine: true }),
          part(tube(0.05, 0.05, 0.01, 14), '#22262e', { at: [on(-0.6)[0] + s * 0.13, on(-0.6)[1], on(-0.6, -0.07)[2]], turn: [0, 0, T] }),
          cord([on(0.5, -0.07), on(0.62, -0.07)].map(([x, y, z]) => [x + s * 0.13, y, z]), 0.018, '#22262e', { steps: 2 }),
        ];
      }),
      part(ring(0.34, 0.016, 30), '#22262e', { at: [0, 1.22, -0.01], turn: [0, 0, 0.75], size: [0.66, 1.12, 1.1] }),
    ],
  }),

  // ---- on the feet
  santaboots: () => both(() => [...tallBoot(BLACK, '#0f0e11', { o: { shine: true } }), ...furRing(0.116, -0.465, 0.034, 54), part(tube(0.121, 0.12, 0.028, 18), '#3a3840', { at: [0, -0.655, 0] }), part(box(0.04, 0.036, 0.012), GOLD, { at: [0, -0.655, 0.121], shine: true })]),
  snowboots: () => both(() => [
    part(ball(0.112, 16, 10), '#b9773f', { at: [0, -0.715, 0.055], size: [0.94, 0.72, 1.56] }),
    part(tube(0.112, 0.118, 0.055, 18), '#efe3cb', { at: [0, -0.772, 0.055], size: [0.94, 1, 1.54] }),
    part(around([[0.114, -0.72], [0.126, -0.6], [0.122, -0.5]], { depth: 1, nu: 18, nv: 14, fold: puffed(2, 0.04) }), '#c98a4e'),
    ...furRing(0.114, -0.49, 0.036, 54, { color: '#f7ecd8', shade: '#e2cfad' }),
    ...[-0.56, -0.61, -0.66].map((y) => part(box(0.085, 0.013, 0.014), '#5b3a1f', { at: [0, y, 0.125] })),
  ]),
  iceskates: () => both(() => [
    part(ball(0.1, 16, 10), '#fdfcf8', { at: [0, -0.685, 0.045], size: [0.86, 0.64, 1.5] }),
    part(tube(0.099, 0.103, 0.026, 18), '#8a5a30', { at: [0, -0.732, 0.045], size: [0.86, 1, 1.5] }),
    part(tube(0.117, 0.108, 0.23, 18), '#fdfcf8', { at: [0, -0.575, 0] }),
    part(tube(0.122, 0.121, 0.04, 18), '#bcd9ee', { at: [0, -0.46, 0] }),
    ...[-0.5, -0.545, -0.59, -0.635].map((y) => part(box(0.07, 0.011, 0.012), '#8fb8d6', { at: [0, y, 0.115] })),
    // the blade
    part(box(0.014, 0.022, 0.35), '#dfe5ec', { at: [0, -0.787, 0.05], shine: true }),
    ...[-0.05, 0.13].map((z) => part(box(0.03, 0.05, 0.04), '#c3ccd6', { at: [0, -0.758, z], shine: true })),
    part(ball(0.016, 8, 6), '#dfe5ec', { at: [0, -0.782, 0.222], shine: true }),
  ]),
};

function legs(color) {
  return both(() => [part(tube(0.122, 0.104, 0.75, 18), color, { at: [0, -0.34, 0] })]);
}
// a strap goes around the back of the head only
function backOnly(g) {
  const p = g.attributes.position;
  const keep = [];
  for (let i = 0; i < p.count; i += 3) if ([0, 1, 2].every((k) => p.getZ(i + k) < 0.13) && [0, 1, 2].some((k) => Math.hypot(p.getX(i + k), p.getZ(i + k) + 0.022) > 0.2)) keep.push(i, i + 1, i + 2);
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name];
    g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(keep.flatMap((i) => [...a.array.slice(i * a.itemSize, (i + 1) * a.itemSize)])), a.itemSize));
  }
  return g;
}
