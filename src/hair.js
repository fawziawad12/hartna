import * as THREE from 'three';
import { TAU, around, ball, dome, few, hairy, jitter, line3, lock, part, ring, wideAt } from './tailor.js';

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
  return [hairy(top, shades[2], { times: 7 }), hairy(dome(0.206, 20, 8, 0.5), shades[0], { times: 6, at: [0, 1.8, -0.02], turn: [-0.5, 0, 0] })];
}
// ---- Long hair ------------------------------------------------------------------------------------------------
// Each lock runs from the parting over the head all the way to its end, so the waves begin at the top.
const [WIDE, HIGH, DEEP] = [0.238, 0.262, 0.238];
// on the hair at this distance to the side and to the front
const over = (x, z) => [x, 1.82 + HIGH * Math.sqrt(Math.max(0.01, 1 - (x / WIDE) ** 2 - (z / DEEP) ** 2)), z];
const under = (points, hat) => (hat ? points.map(([x, y, z]) => (y > 1.78 ? [x * 0.86, 1.78 + (y - 1.78) * 0.72, z * 0.86] : [x, y, z])) : points); // flat under a hat

// from the parting to the temple; z: where it begins, from the forehead (0.2) backwards
const toTemple = (s, z, down = 0) => [over(s * 0.004, z), over(s * 0.095, z * 1.03), [s * 0.178, 1.885 - down * 0.4, z * 0.86], [s * 0.222, 1.785 - down, z * 0.62]];
function flowing(color, hat, { end = 1.06, wave = 0.056, turns = 2.4, curl = 0 } = {}) {
  const shades = shadesOf(color);
  const tip = (k) => end + 0.07 * jitter(k);
  const out = crown(shades, CURTAIN, { hat, full: hat ? 0.215 : 0.232, high: hat ? 0.212 : 0.252 });
  out.push(behind(shades[0], end + 0.14));
  for (const s of [-1, 1]) {
    // in front of the shoulder
    [0.195, 0.172, 0.14, 0.1].forEach((z, i) => {
      const x = 0.212 + i * 0.027;
      const low = tip(i + s);
      const fall = [[s * (x + 0.014), 1.64, 0.115 - i * 0.012], [s * (x + 0.024), 1.5, 0.2 - i * 0.012], ...(end < 1.4 ? [[s * (x + 0.034), 1.34, 0.245 - i * 0.01]] : []), [s * (x + 0.012 - curl), low, 0.24 - i * 0.012 - curl]];
      out.push(lock(under([...toTemple(s, z), ...fall], hat), shades[i % 3], { r: 0.052 - i * 0.003, wave, turns, phase: s * 1.4 + i * 0.35, from: 0.16, steps: 34 }));
    });
    // to the side and behind it
    [0.055, 0.01, -0.04].forEach((z, i) => {
      const back = -0.02 - i * 0.07;
      const fall = [[s * 0.25, 1.62, back], [s * 0.272, 1.46, back - 0.06], ...(end < 1.4 ? [[s * 0.262, 1.3, back - 0.1]] : []), [s * (0.235 - curl), tip(i + 5), back - 0.09 + curl]];
      out.push(lock(under([over(s * 0.004, z), over(s * 0.12, z * 1.1), [s * 0.215, 1.87, z * 0.9 - 0.01], [s * 0.24, 1.76, back * 0.6], ...fall], hat), shades[(i + 1) % 3], { r: 0.056, wave, turns, phase: s * 1.4 + 1.6 + i * 0.4, from: 0.16, steps: 30 }));
    });
    // a few fine hairs that hang loose
    out.push(lock(under([...toTemple(s, 0.196), [s * 0.205, 1.64, 0.15], [s * 0.2, 1.5, 0.235], [s * 0.21, end + 0.09, 0.25]], hat), shades[1], { r: 0.012, wave: wave * 1.1, turns, phase: s, from: 0.2, steps: 26 }));
  }
  out.push(...downTheBack(shades, { hat, end, wave, turns, curl }));
  return out;
}
// from the top of the head down the back
function downTheBack(shades, { hat, end, wave, turns, curl = 0, n = 7 }) {
  return Array.from({ length: n }, (_, i) => {
    const x = ((i - (n - 1) / 2) / ((n - 1) / 2)) * 0.17;
    return lock(under([over(x * 0.25, -0.03), over(x * 0.75, -0.15), [x * 1.05, 1.83, -0.235], [x * 1.2, 1.66, -0.262], [x * 1.3, 1.46, -0.3], ...(end < 1.4 ? [[x * 1.3, 1.26, -0.3]] : []), [x * 1.2, end - 0.03 + 0.08 * jitter(i + 9), -0.28 + curl]], hat), shades[i % 3], { r: 0.058, wave, turns, phase: i * 0.45, from: 0.2, steps: 30 });
  });
}
const BEHIND = [[0.25, 1.2], [0.29, 1.34], [0.3, 1.5], [0.27, 1.62], [0.235, 1.74], [0.215, 1.86]];
const behind = (color, end) => hairy(around([[wideAt(BEHIND, end), end], ...BEHIND.filter(([, y]) => y > end + 0.02)], { from: 2.05, to: TAU - 2.05, depth: 1, nu: 20, nv: 8, hem: (a) => 0.22 * ((Math.PI - Math.abs(a > Math.PI ? a - TAU : a)) / 1.1) ** 2 }), color, { times: 4, at: [0, 0, -0.01] });

// very long, parted in the middle: a curtain to each side of the forehead, waves down the back and in front of both shoulders
const waves = (color, hat) => flowing(color, hat);

// long waves, with the front swept back over the ears
function halfUp(color, hat) {
  const shades = shadesOf(color);
  const out = [...crown(shades, SWEPT, { hat, full: hat ? 0.215 : 0.226, high: hat ? 0.212 : 0.25 }), behind(shades[0], 1.2), ...downTheBack(shades, { hat, end: 1.02, wave: 0.036, turns: 2.6, n: 8 })];
  for (const s of [-1, 1]) {
    [0.192, 0.165, 0.13, 0.09, 0.04].forEach((z, i) => {
      const low = 1.862 + i * 0.018;
      out.push(lock(under([over(s * 0.004, z), over(s * 0.085, z * 1.04), [s * 0.17, 1.925 + i * 0.008, z * 0.8 + 0.004], [s * 0.223, low, 0.045 - i * 0.012], [s * 0.205, low - 0.03, -0.11], [s * 0.08, 1.83, -0.235], [s * 0.01, 1.8, -0.25]], hat), shades[(i + 1) % 3], { r: 0.04, wave: 0.009, turns: 1.6, phase: i, from: 0.05, steps: 26 }));
    });
    // the twist along the temple
    for (const k of [0, 1]) out.push(hairy(new THREE.TubeGeometry(line3(under(Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      const a = s * (0.72 + t * 1.85);
      const turn = t * 11 + k * Math.PI;
      const r = 0.222 + 0.012 * Math.cos(turn);
      return [Math.sin(a) * r, 1.872 - t * 0.05 + 0.014 * Math.sin(turn), Math.cos(a) * r];
    }), hat)), few(34), 0.02, few(6)), shades[k + 1], { along: 'u', times: 0.6 }));
    // waves that come forward from behind the ears, over the shoulders
    for (let i = 0; i < 4; i++) out.push(lock([[s * 0.17, 1.86, -0.12], [s * 0.232, 1.74, -0.075 + i * 0.012], [s * (0.262 + i * 0.02), 1.58, 0.0 + i * 0.012], [s * (0.285 + i * 0.026), 1.42, 0.14], [s * (0.3 + i * 0.03), 1.27, 0.19], [s * (0.27 + i * 0.03), 1.08 + 0.035 * i, 0.2]], shades[i % 3], { r: 0.046 - i * 0.003, wave: 0.034, turns: 2.7, phase: s * 1.3 + i * 0.4, steps: 28 }));
    out.push(lock([[s * 0.2, 1.86, 0.075], [s * 0.224, 1.78, 0.085], [s * 0.216, 1.68, 0.1], [s * 0.228, 1.6, 0.1]], shades[1], { r: 0.009, wave: 0.012, turns: 1.3, steps: 14 }));
  }
  return out;
}

// all the hair combed to one point at the back of the head
const NECK = [[0, 1.93], [10, 1.922], [24, 1.9], [40, 1.87], [58, 1.845], [78, 1.82], [95, 1.77], [120, 1.7], [180, 1.67]];
function gathered(shades, hat, [ty, tz]) {
  const at = (deg) => {
    const k = Math.max(1, NECK.findIndex(([d]) => d >= deg));
    const [[d0, y0], [d1, y1]] = [NECK[k - 1], NECK[k]];
    return y0 + ((y1 - y0) * (deg - d0)) / (d1 - d0);
  };
  const N = 22;
  return [
    ...crown(shades, NECK, { hat, full: 0.216, high: 0.222, groove: 0 }),
    ...Array.from({ length: N }, (_, i) => {
      const a = ((i + 0.5) / N) * TAU - Math.PI;
      const deg = Math.abs((a * 180) / Math.PI);
      const [x, z] = [Math.sin(a), Math.cos(a)];
      const y = at(deg) + 0.012;
      const mid = [x * 0.205, Math.min(2.02, (y + ty) / 2 + 0.075 * Math.max(0, z + 0.4)), z * 0.17 - 0.07];
      if (deg < 60) mid[1] = 2.035 - Math.abs(x) * 0.09;
      return lock(under([[x * 0.2, y, z * 0.198], [x * 0.21, (y + mid[1]) / 2 + 0.012, z * 0.2 - 0.02], mid, [x * 0.07, ty + (mid[1] - ty) * 0.35, tz + 0.03]], hat), shades[i % 3], { r: 0.036, wave: 0.004, steps: 14 });
    }),
    ...[-1, 1].map((s) => lock([[s * 0.11, 1.915, 0.168], [s * 0.18, 1.85, 0.135], [s * 0.21, 1.74, 0.1], [s * 0.2, 1.65, 0.1]], shades[1], { r: 0.014, wave: 0.012, turns: 1.4, steps: 16 })),
  ];
}
function ponytail(color, hat) {
  const shades = shadesOf(color);
  return [
    ...gathered(shades, hat, [1.93, -0.2]),
    part(ring(0.04, 0.018, 16), '#e7a3b5', { at: [0, 1.93, -0.235], turn: [0.45, 0, 0] }),
    ...Array.from({ length: 9 }, (_, i) => {
      const x = Math.sin((i / 9) * TAU) * 0.055;
      const z = Math.cos((i / 9) * TAU) * 0.045;
      return lock([[x * 0.4, 1.925, -0.215], [x * 0.9, 1.965, -0.31 + z * 0.5], [x * 1.4, 1.82, -0.375 + z], [x * 1.7, 1.6, -0.37 + z], [x * 1.6, 1.42, -0.36 + z], [x * 1.1, 1.2 + 0.08 * jitter(i), -0.35 + z]], shades[i % 3], { r: 0.052, wave: 0.034, turns: 2.1, phase: 1 + i * 0.12, steps: 28 });
    }),
  ];
}
function bun(color, hat) {
  const shades = shadesOf(color);
  const [y, z] = hat ? [1.72, -0.225] : [1.985, -0.17];
  return [
    ...gathered(shades, hat, [y - 0.02, z + 0.02]),
    hairy(ball(0.085, 16, 12), shades[0], { at: [0, y, z] }),
    ...[0, 1, 2].map((k) => hairy(new THREE.TubeGeometry(line3(Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * TAU;
      const lift = Math.sin(a * 2 + k * 2.1) * 0.035;
      return [Math.sin(a) * (0.082 + k * 0.004), y + lift + (k - 1) * 0.018, z + Math.cos(a) * (0.082 + k * 0.004)];
    }), true), few(36), 0.03, few(7), true), shades[k], { along: 'u', times: 1 })),
  ];
}
// to the chin, turned in at the ends
const bob = (color, hat) => flowing(color, hat, { end: 1.55, wave: 0.012, turns: 1.2, curl: 0.035 });

// ---- Short hair -----------------------------------------------------------------------------------------------
const cap = (color) => hairy(dome(0.212, 20, 8, 0.52), color, { times: 6, at: [0, 1.815, -0.012], turn: [-0.42, 0, 0], size: [1, 1.03, 1.02] });

// thick and tousled. middle: parted in the middle, the front to both sides; otherwise it falls on the forehead.
function mop(color, hat, { middle, curl = 0.012 }) {
  const shades = shadesOf(color);
  if (hat) return [cap(shades[2])];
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
  if (hat) return [cap(shades[2])];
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
    out.push(hairy(new THREE.TorusGeometry(big * 0.62, big * 0.5, 5, 9), shades[i % 3], { along: 'u', times: 0.5, at: [x * 0.225, 1.8 + y * 0.232, z * 0.225 - 0.008], turn: [jitter(i + 0.2) * 3, jitter(i + 0.5) * 3, jitter(i + 0.7) * 3] }));
  }
  return out;
}
// combed back, high at the front and short at the sides
function combed(color, hat) {
  const shades = shadesOf(color);
  if (hat) return [cap(shades[2])];
  return [
    cap(shades[0]),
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
    return lock([[Math.sin(a) * 0.165, 1.935, Math.cos(a) * 0.165], [Math.sin(a) * 0.19, 1.905, Math.cos(a) * 0.19], [Math.sin(b) * 0.216, 1.866 - k * 0.006, Math.cos(b) * 0.216], [Math.sin(b + s * 0.05) * 0.214, 1.822 - k * 0.012, Math.cos(b + s * 0.05) * 0.214]], shades[i % 3], { r: 0.029, wave: 0.003, steps: 10 });
  });
}

// ---- What everybody has before they choose -----------------------------------------------------------------
// a girl: waves to the shoulders with a small bow; a boy: short, brushed to one side
const toShoulders = (color, hat) => {
  const bow = [-1, 1].map((k) => part(ball(0.03, 10, 8), '#f2b8c6', { at: [0.2 + k * 0.004, 1.9 + k * 0.03, 0.105 - k * 0.008], turn: [0, 0.9, k * 0.5], size: [0.55, 1.15, 0.8] }));
  return [...flowing(color, hat, { end: 1.42, wave: 0.024, turns: 1.7, curl: 0.02 }), ...(hat ? [] : [...bow, part(ball(0.014, 8, 6), '#e08fa5', { at: [0.215, 1.9, 0.112] })])];
};
const brushed = (color, hat) => {
  const shades = shadesOf(color);
  if (hat) return [cap(shades[2])];
  return [
    cap(shades[0]),
    ...Array.from({ length: 22 }, (_, i) => {
      const a = ((i + 0.5) / 22) * TAU - Math.PI;
      const deg = Math.abs((a * 180) / Math.PI);
      const tip = deg < 55 ? 1.885 - 0.02 * Math.sin(a) : deg < 110 ? 1.815 : 1.71;
      const b = deg < 55 ? a + 0.3 : a;
      const j = jitter(i);
      return lock([[Math.sin(a) * 0.03 - 0.05, 2.02, Math.cos(a) * 0.04], [Math.sin(a) * 0.13 - 0.01, 2.04 + 0.012 * j, Math.cos(a) * 0.13], [Math.sin(b) * 0.215, 1.96, Math.cos(b) * 0.215], [Math.sin(b) * 0.224, tip + (j - 0.5) * 0.02, Math.cos(b) * 0.222]], shades[i % 3], { r: 0.036, wave: 0.006, steps: 11 });
    }),
  ];
};
export const firstHair = (girl, color, hat) => (girl ? toShoulders : brushed)(color, hat);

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
