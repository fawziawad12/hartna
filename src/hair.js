import * as THREE from 'three';
import { TAU, ball, cell, cord, dome, few, jitter, lock, part, ring, wrap } from './tailor.js';

// Hair: every design and every color is free. The keys of the colors are also in set_look() (041_new_looks.sql).
export const HAIR_COLORS = [
  { key: 'black', ar: 'أسود', color: '#161110' },
  { key: 'darkbrown', ar: 'بني غامق', color: '#33211a' },
  { key: 'brown', ar: 'بني', color: '#4d3326' },
  { key: 'chestnut', ar: 'كستنائي', color: '#6f4029' },
  { key: 'honey', ar: 'عسلي', color: '#ae7f48' },
  { key: 'blonde', ar: 'أشقر', color: '#dcbd84' },
];
export const hairColor = (key) => (HAIR_COLORS.find((c) => c.key === key) || HAIR_COLORS[0]).color;

const shadesOf = (color) => [0.82, 1.14, 1].map((k) => new THREE.Color(color).multiplyScalar(k).getStyle());

// The top of the head, from the parting down to the hairline: [degrees from the front, height] points.
const CURTAIN = [[0, 1.925], [7, 1.912], [16, 1.888], [28, 1.852], [42, 1.81], [56, 1.775], [70, 1.72], [85, 1.64], [180, 1.6]]; // falls past the eyes to the cheeks
const SWEPT = [[0, 1.93], [10, 1.924], [22, 1.908], [36, 1.882], [50, 1.856], [64, 1.838], [78, 1.826], [92, 1.79], [112, 1.69], [180, 1.62]]; // back over the ears
function crown(shades, line, { hat, full = hat ? 0.222 : 0.262, high = hat ? 0.215 : 0.275, groove: deep = hat ? 0.02 : 0.055 } = {}) {
  const lineAt = (deg) => {
    const k = line.findIndex(([d]) => d >= deg);
    if (k < 1) return line[0][1];
    const [[d0, y0], [d1, y1]] = [line[k - 1], line[k]];
    return y0 + ((y1 - y0) * (deg - d0)) / (d1 - d0);
  };
  const [AROUND, DOWN] = [few(72), few(12)];
  const MID = 1.82;
  const top = new THREE.PlaneGeometry(1, 1, AROUND, DOWN);
  const p = top.attributes.position;
  for (let j = 0; j <= DOWN; j++) {
    for (let i = 0; i <= AROUND; i++) {
      const turn = (i / AROUND) * TAU - Math.PI; // 0 is the front
      const deg = Math.abs((turn * 180) / Math.PI);
      const last = Math.acos(Math.max(-0.95, Math.min(0.95, (lineAt(deg) - MID) / high)));
      const lip = j === DOWN; // the last row turns in to the head
      const t = Math.min(1, j / (DOWN - 1));
      const down = last * t;
      const near = Math.max(0, 1 - deg / 75); // the front lies closer to the forehead
      let r = full - near * t * t * (full - 0.212);
      if (lip) r -= 0.03;
      const x = Math.sin(turn) * Math.sin(down) * r;
      const groove = 1 - deep * Math.exp(-((x / 0.022) ** 2)) * (deg < 90 ? 1 : Math.max(0, 1 - t * 2));
      p.setXYZ(j * (AROUND + 1) + i, x, MID + Math.cos(down) * high * groove, Math.cos(turn) * Math.sin(down) * r * groove - 0.012 * (1 - near));
    }
  }
  top.computeVertexNormals();
  return [part(top, (u) => shades[Math.floor(jitter(cell(u, few(72))) * 3)]), part(dome(0.206, 20, 8, 0.5), shades[0], { at: [0, 1.8, -0.02], turn: [-0.5, 0, 0] })];
}
// long waves down the back, from one ear around to the other
const downTheBack = (shades, full, { n = 13, reach = 1.32, end = 0.95 } = {}) =>
  Array.from({ length: n }, (_, i) => {
    const a = ((i - (n - 1) / 2) / ((n - 1) / 2)) * reach;
    const [sx, cz] = [Math.sin(a), -Math.cos(a)];
    const tip = end + 0.09 * Math.abs(sx) + 0.1 * jitter(i);
    return lock([[sx * 0.15, 1.95, cz * 0.13], [sx * (full - 0.035), 1.82, cz * (full - 0.04)], [sx * 0.235, 1.62, cz * 0.255 - 0.06], [sx * 0.25, 1.38, cz * 0.24 - 0.1], [sx * 0.24, tip, cz * 0.22 - 0.1]], shades[i % 3], { r: 0.066, wave: 0.04, turns: 2.4, phase: i * 0.5, steps: 20 });
  });
const behind = (color) => part(wrap([[0.27, 1.18], [0.31, 1.34], [0.315, 1.5], [0.3, 1.6], [0.25, 1.72], [0.225, 1.86]], { open: 2.2 }), color, { at: [0, 0, -0.01] });

// very long, parted in the middle: a curtain to each side of the forehead, then waves down the back and in front of both shoulders
function waves(color, hat) {
  const shades = shadesOf(color);
  const full = hat ? 0.222 : 0.262; // flat under a hat
  // in front of the shoulders the locks wave together; the thin ones hang loose along both edges
  const fall = (s, out, end, { near = 0, ...o }) =>
    lock([[s * 0.13, 1.87, 0.03], [s * (0.2 + out * 0.3), 1.77, 0.075], [s * (0.24 + out * 0.7), 1.62, 0.16], [s * (0.275 + out), 1.44, 0.23 + near], [s * (0.3 + out), 1.27, 0.23 + near], [s * (0.265 + out), end, 0.23 + near]], o.color, { turns: 3, ...o, wave: 0.041, phase: s * 1.2 + (o.late || 0) });
  const sides = [-1, 1].flatMap((s) => [
    ...[-0.055, -0.018, 0.02, 0.055].map((out, i) => fall(s, out, 1.05 + 0.05 * jitter(i * 3 + s), { r: 0.05, color: shades[i % 3], late: i * 0.18 })),
    fall(s, -0.115, 1.1, { r: 0.009, color: shades[0], near: 0.02 }),
    fall(s, 0.115, 1.13, { r: 0.009, color: shades[0] }),
    fall(s, 0.0, 0.99, { r: 0.018, color: shades[0], late: 0.5 }),
    // two hairs along the forehead
    ...[0, 0.016].map((k) => lock([[s * 0.012, 1.925 - k * 0.4, 0.172], [s * 0.07, 1.884 - k, 0.187], [s * 0.13, 1.828 - k, 0.17], [s * 0.19, 1.778 - k * 0.6, 0.118]], shades[0], { r: 0.004, wave: 0, steps: 12 })),
  ]);
  return [...crown(shades, CURTAIN, { hat }), behind(shades[0]), ...downTheBack(shades, full), ...sides];
}

// long waves with the sides twisted back over the ears
function halfUp(color, hat) {
  const shades = shadesOf(color);
  const full = hat ? 0.222 : 0.25;
  return [
    ...crown(shades, SWEPT, { hat, full }),
    behind(shades[0]),
    ...downTheBack(shades, full, { n: 11, reach: 1.2, end: 1.0 }),
    ...[-1, 1].flatMap((s) => [
      // the twist from the temple to the back of the head
      ...[0, 1].map((k) => cord(Array.from({ length: 13 }, (_, i) => {
        const t = i / 12;
        const a = s * (0.55 + t * 1.95);
        const turn = t * 9 + k * Math.PI;
        const r = 0.214 + 0.012 * Math.cos(turn);
        return [Math.sin(a) * r, 1.9 - t * 0.075 + 0.016 * Math.sin(turn), Math.cos(a) * r];
      }), 0.023, shades[k + 1], { steps: 30, sides: 6 })),
      // waves that come forward from behind the ears, over the shoulders
      ...[0, 1, 2, 3].map((i) => lock([[s * 0.19, 1.82, -0.08], [s * 0.235, 1.7, -0.055 + i * 0.01], [s * (0.275 + i * 0.02), 1.55, 0.06], [s * (0.27 + i * 0.03), 1.4, 0.17], [s * (0.29 + i * 0.028), 1.2 + 0.04 * i, 0.2]], shades[i % 3], { r: 0.045, wave: 0.036, turns: 2.6, phase: s + i * 0.4, steps: 22 })),
      lock([[s * 0.2, 1.84, 0.06], [s * 0.222, 1.76, 0.075], [s * 0.215, 1.66, 0.09], [s * 0.225, 1.6, 0.1]], shades[1], { r: 0.008, wave: 0.014, turns: 1.4, steps: 14 }),
    ]),
  ];
}

const NECK = [[0, 1.93], [10, 1.922], [24, 1.9], [40, 1.87], [58, 1.845], [78, 1.82], [95, 1.77], [120, 1.7], [180, 1.67]];
function ponytail(color, hat) {
  const shades = shadesOf(color);
  return [
    ...crown(shades, NECK, { hat, full: 0.222, high: 0.222, groove: 0 }),
    part(ring(0.036, 0.016, 16), '#d4558c', { at: [0, 1.93, -0.225], turn: [0.45, 0, 0] }),
    ...Array.from({ length: 8 }, (_, i) => {
      const x = Math.sin((i / 8) * TAU) * 0.055;
      const z = Math.cos((i / 8) * TAU) * 0.045;
      return lock([[x * 0.4, 1.925, -0.21], [x * 0.9, 1.955, -0.3 + z * 0.5], [x * 1.3, 1.82, -0.36 + z], [x * 1.5, 1.6, -0.355 + z], [x * 1.1, 1.3 + 0.06 * jitter(i), -0.34 + z]], shades[i % 3], { r: 0.05, wave: 0.022, turns: 1.6, phase: i * 0.3, steps: 22 });
    }),
    ...[-1, 1].map((s) => lock([[s * 0.12, 1.9, 0.16], [s * 0.18, 1.83, 0.125], [s * 0.205, 1.74, 0.09], [s * 0.2, 1.68, 0.09]], shades[1], { r: 0.011, wave: 0.008, steps: 14 })),
  ];
}
function bun(color, hat) {
  const shades = shadesOf(color);
  const [y, z] = hat ? [1.72, -0.225] : [1.985, -0.16];
  return [
    ...crown(shades, NECK, { hat, full: 0.22, high: 0.22, groove: 0 }),
    part(ball(0.085, 16, 12), shades[0], { at: [0, y, z] }),
    ...[0, 1, 2].map((k) => cord(Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * TAU;
      const lift = Math.sin(a * 2 + k * 2.1) * 0.035;
      return [Math.sin(a) * (0.082 + k * 0.004), y + lift + (k - 1) * 0.018, z + Math.cos(a) * (0.082 + k * 0.004)];
    }), 0.027, shades[k], { closed: true, steps: 36 })),
    ...[-1, 1].map((s) => lock([[s * 0.12, 1.9, 0.16], [s * 0.18, 1.83, 0.125], [s * 0.205, 1.74, 0.09], [s * 0.2, 1.66, 0.09]], shades[1], { r: 0.011, wave: 0.01, steps: 14 })),
  ];
}
// to the chin, turned in at the ends
function bob(color, hat) {
  const shades = shadesOf(color);
  const full = hat ? 0.222 : 0.25;
  const N = 24;
  return [
    ...crown(shades, CURTAIN, { hat, full }),
    ...Array.from({ length: N }, (_, i) => {
      const a = 0.95 + (i / (N - 1)) * (TAU - 1.9);
      const [x, z] = [Math.sin(a), Math.cos(a)];
      return lock([[x * 0.17, 1.92, z * 0.17], [x * (full - 0.01), 1.82, z * (full - 0.01)], [x * 0.262, 1.7, z * 0.262], [x * 0.26, 1.62, z * 0.26], [x * 0.215, 1.575, z * 0.215]], shades[i % 3], { r: 0.042, wave: 0, steps: 14 });
    }),
  ];
}

// ---- Short hair -----------------------------------------------------------------------------------------------
const cap = (color, y = 0) => part(dome(0.212, 20, 8, 0.52), color, { at: [0, 1.815 + y, -0.012], turn: [-0.42, 0, 0], size: [1, 1.03, 1.02] });

// thick and tousled. middle: parted in the middle, the front to both sides; otherwise it falls on the forehead.
function mop(color, hat, { middle, curl = 0.012 }) {
  const shades = shadesOf(color);
  if (hat) return [cap(shades[2]), ...fringe(color)];
  const out = [cap(shades[0])];
  for (const [layer, n] of [[0, 20], [1, 17], [2, 12]]) {
    for (let i = 0; i < n; i++) {
      const j = jitter(i * 3 + layer * 31);
      let a = ((i + 0.5 + (layer % 2) / 2) / n) * TAU - Math.PI;
      const side = a < 0 ? -1 : 1;
      const deg = Math.abs((a * 180) / Math.PI);
      if (middle && deg < 10) a = side * 0.2;
      const at = middle && deg < 75 ? a + side * 0.34 * (1 - deg / 75) : a + (j - 0.5) * 0.5; // where the tip goes
      const low = deg < 60 ? (middle ? 1.872 : 1.862) : deg < 110 ? 1.8 : 1.69; // how far down it comes
      const tip = low + layer * 0.05 + (j - 0.5) * 0.035;
      const wide = 0.225 + layer * 0.012 + j * 0.014;
      const [x0, z0] = middle && deg < 100 ? [side * 0.012, Math.cos(a) * 0.1] : [Math.sin(a) * 0.03, Math.cos(a) * 0.03];
      const lift = 0.035 + layer * 0.016;
      out.push(lock([
        [x0, 1.985 + lift * 0.6, z0],
        [Math.sin(a) * 0.135, 1.99 + lift, Math.cos(a) * 0.135],
        [Math.sin((a + at) / 2) * wide, 1.915 + layer * 0.02, Math.cos((a + at) / 2) * wide],
        [Math.sin(at) * (wide + 0.004), (1.915 + tip) / 2 - 0.004, Math.cos(at) * (wide + 0.004)],
        [Math.sin(at + side * 0.1) * (wide + 0.012), tip, Math.cos(at + side * 0.1) * (wide + 0.01)],
      ], shades[(i + layer) % 3], { r: 0.044 - layer * 0.004, wave: curl, turns: 1.6, phase: j * 6, steps: 14 }));
    }
  }
  return out;
}
// small round curls all over
function curls(color, hat) {
  const shades = shadesOf(color);
  if (hat) return [cap(shades[2]), ...fringe(color)];
  const out = [cap(shades[0])];
  const N = 95;
  for (let i = 0; i < N; i++) {
    const y = 1 - ((i + 0.5) / N) * 1.35;
    const a = i * 2.39996;
    const r = Math.sqrt(1 - y * y);
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    if (z > 0.35 && y < 0.36) continue; // the face
    if (y < 0.05 && z > -0.1) continue; // the ears
    const big = 0.042 + 0.016 * jitter(i);
    out.push(part(new THREE.TorusGeometry(big * 0.62, big * 0.5, 5, 9), shades[i % 3], { at: [x * 0.225, 1.8 + y * 0.232, z * 0.225 - 0.008], turn: [jitter(i + 0.2) * 3, jitter(i + 0.5) * 3, jitter(i + 0.7) * 3] }));
  }
  return out;
}
// combed back, high at the front and short at the sides
function combed(color, hat) {
  const shades = shadesOf(color);
  if (hat) return [cap(shades[2])];
  return [
    part(dome(0.209, 20, 8, 0.52), new THREE.Color(color).lerp(new THREE.Color('#8a6a55'), 0.28).getStyle(), { at: [0, 1.812, -0.012], turn: [-0.42, 0, 0], size: [1, 1.03, 1.02] }),
    ...Array.from({ length: 13 }, (_, i) => {
      const x = ((i - 6) / 6) * 0.145;
      const k = Math.cos((x / 0.145) * 1.35); // highest in the middle
      return lock([[x * 1.04, 1.9 + k * 0.015, 0.165 - Math.abs(x) * 0.42], [x * 1.12, 1.925 + k * 0.07, 0.14 - Math.abs(x) * 0.3], [x * 1.08 + 0.012, 1.945 + k * 0.095, 0.02], [x, 1.93 + k * 0.06, -0.12], [x * 0.75, 1.84, -0.205]], shades[i % 3], { r: 0.036 + 0.006 * jitter(i), wave: 0.012, turns: 1, phase: i * 0.4, steps: 14 });
    }),
  ];
}
// what shows on the forehead under a scarf or a cap
export function fringe(color) {
  const shades = shadesOf(color);
  return Array.from({ length: 10 }, (_, i) => {
    const s = i < 5 ? -1 : 1;
    const k = i % 5;
    const a = s * (0.05 + k * 0.15);
    const b = a + s * (0.17 - k * 0.02);
    return lock([[Math.sin(a) * 0.15, 1.955, Math.cos(a) * 0.15], [Math.sin(a) * 0.212, 1.925, Math.cos(a) * 0.212], [Math.sin(b) * 0.222, 1.89 - k * 0.006, Math.cos(b) * 0.226], [Math.sin(b + s * 0.04) * 0.219, 1.858 - k * 0.012, Math.cos(b + s * 0.04) * 0.219]], shades[i % 3], { r: 0.031, wave: 0.003, steps: 10 });
  });
}

// ---- What everybody has before they choose -----------------------------------------------------------------
const short = (color) => [cap(color)];
// long, down the back, with a pink bow on the lock at each side
const longHair = (color) => [
  ...short(color),
  part(wrap([[0.22, 1.42], [0.25, 1.52], [0.238, 1.66], [0.214, 1.86]], { open: 1.12 }), color, { at: [0, 0, -0.03] }),
  part(ball(0.22, 18, 10), color, { at: [0, 1.46, -0.12], size: [1, 0.66, 0.66] }),
  ...[-1, 1].flatMap((s) => [
    part(ball(0.06, 12, 12), color, { at: [s * 0.2, 1.56, 0.1], turn: [-0.12, 0, s * 0.05], size: [0.85, 4, 0.9] }), // a lock in front of the shoulder
    ...[-1, 1].map((k) => part(new THREE.ConeGeometry(0.036, 0.07, 10), '#ff6fae', { at: [s * 0.205 + k * 0.034, 1.655, 0.165], turn: [0, 0, k * Math.PI / 2], size: [1, 1, 0.6] })),
    part(ball(0.017, 8, 6), '#d4558c', { at: [s * 0.205, 1.655, 0.172] }),
  ]),
];
export const firstHair = (girl, color) => (girl ? longHair(color) : short(color));

// one drawing for each piece of CLOTHES in economy.js that is worn as hair
export const HAIRSTYLES = {
  waves,
  halfup: halfUp,
  ponytail,
  bun,
  bob,
  parted: (color, hat) => mop(color, hat, { middle: true }),
  tousled: (color, hat) => mop(color, hat, { middle: false, curl: 0.026 }),
  curls,
  combed,
};
