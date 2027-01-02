import * as THREE from 'three';
import { Batch } from './batch.js';
import { mat, R, SOUQ_Z } from './city.js';
import { G } from './mall.js';
import { mulberry32 } from './rng.js';
import { archFrame, archPath, khatam, paint as paintAny, pane } from './landmark.js';
import { LIGHT } from './quality.js';
import { makeLabel } from './labels.js';
import { Board, Fans, Players } from './players.js';

// The stadium (ملعب أحمد, the most-liked comment on the hospital reel), outside the eastern gate: a full-size pitch between four straight stands under the open
// sky, inside a rectangular wall of white ribs over golden star lattices. Its signs are painted on sackcloth, and the
// roads and the car park are pressed earth. This is how it begins; it grows later.
// It has finer materials than the houses: they mirror the sky, and at night the pitch is lit without extra lamps.
//
// What stands outside follows the foot of the wall. A place is (u, d): u = 0..1 along that line (0 east, 0.25 south,
// 0.5 west towards the city, 0.75 north) and d = metres outwards from it.
const HX = 63; // half of its width and length
const HZ = 81;
const CORNER = 9;
const LAST = 41; // where the car park ends
export const STADIUM_POS = { x: R + 14 + HX + LAST, z: SOUQ_Z };
const ROAD = 560; // the roads to the horizon end this far from the middle
// ground kept free of dunes and palms
export const STADIUM_GROUNDS = [
  { x0: R, x1: STADIUM_POS.x + HX + LAST + 4, z0: SOUQ_Z - HZ - LAST - 4, z1: SOUQ_Z + HZ + LAST + 4 },
  { x0: STADIUM_POS.x, x1: STADIUM_POS.x + ROAD, z0: SOUQ_Z - 12, z1: SOUQ_Z + 12 },
  { x0: STADIUM_POS.x - 12, x1: STADIUM_POS.x + 12, z0: SOUQ_Z - ROAD, z1: SOUQ_Z + ROAD },
];
export const nearStadium = (x) => x > R + 20;
// where people can walk: through the city gate, along the road, and everywhere up to the edge of the car park
const LOT = { x0: STADIUM_POS.x - HX - LAST, x1: STADIUM_POS.x + HX + LAST, z0: STADIUM_POS.z - HZ - LAST, z1: STADIUM_POS.z + HZ + LAST };
export const STADIUM_EDGE = { x: LOT.x1 + 2, z: Math.max(-LOT.z0, LOT.z1) + 2 };
export const onStadium = (x, z) => (x > LOT.x0 && x < LOT.x1 && z > LOT.z0 && z < LOT.z1) || (x > R && x <= LOT.x0 && Math.abs(z - SOUQ_Z) < 5.3);
// a way through the middle of each stand, from its gate to the grass
const WAY = { half: 2.7, h: 4.2 };

// ---- The line -----------------------------------------------------------------------------------------------------
const STEPS = 4096;
const line = (() => {
  const [a, b] = [HX - CORNER, HZ - CORNER];
  const arc = (Math.PI / 2) * CORNER;
  const len = 4 * (a + b + arc);
  // one quarter, from the middle of the east side to the middle of the south side: [x, z, angle of the way out]
  const quarter = (q) => {
    if (q < b) return [HX, q, 0];
    if (q < b + arc) {
      const g = (q - b) / CORNER;
      return [a + Math.cos(g) * CORNER, b + Math.sin(g) * CORNER, g];
    }
    return [a - (q - b - arc), HZ, Math.PI / 2];
  };
  const out = Array.from({ length: STEPS }, (_, k) => {
    const w = Math.floor((k * 4) / STEPS);
    const q = ((k / STEPS) * len) % (len / 4);
    const [x, z, g] = quarter(w % 2 ? len / 4 - q : q);
    const [sx, sz] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][w];
    return { x: x * sx, z: z * sz, nx: Math.cos(g) * sx, nz: Math.sin(g) * sz };
  });
  out.len = len;
  return out;
})();
function at(u, d) {
  const f = (((u % 1) + 1) % 1) * STEPS;
  const k = Math.floor(f);
  const t = f - k;
  const [a, b] = [line[k % STEPS], line[(k + 1) % STEPS]];
  const nx = a.nx + (b.nx - a.nx) * t;
  const nz = a.nz + (b.nz - a.nz) * t;
  return { x: a.x + (b.x - a.x) * t + nx * d, z: a.z + (b.z - a.z) * t + nz * d, yaw: Math.atan2(nx, nz) };
}
// a place whose own +z looks outwards
const put = (u, d, y, sx = 1, sy = 1, sz = 1, rx = 0) => {
  const p = at(u, d);
  return mat(p.x, y, p.z, 1, 1, 1, 0, p.yaw).multiply(mat(0, 0, 0, sx, sy, sz, rx));
};
// places every `step` metres along the line d metres out (the corners are longer there than on the line itself)
function spaced(d, step) {
  const M = 2048;
  const sum = [0];
  let p = at(0, d);
  for (let k = 1; k <= M; k++) {
    const q = at(k / M, d);
    sum.push(sum[k - 1] + Math.hypot(q.x - p.x, q.z - p.z));
    p = q;
  }
  const n = Math.round(sum[M] / step);
  const out = [];
  for (let k = 0, j = 0; k < n; k++) {
    const want = ((k + 0.5) / n) * sum[M];
    while (sum[j + 1] < want) j++;
    out.push((j + (want - sum[j]) / (sum[j + 1] - sum[j])) / M);
  }
  return out;
}
const AXES = [0, 0.25, 0.5, 0.75];
const fromAxis = (u) => Math.min(...AXES.map((a) => Math.abs(((u - a + 1.5) % 1) - 0.5)));
// a box whose uvs are metres
function tiledBox(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * size[k >> 2][0], uv.getY(k) * size[k >> 2][1]);
  return g;
}

// A surface along the line: profile(u) = [[d, y], ...] from the side people see first to the other one.
// `up`: the side seen first is the other one (floors). Sharp surfaces (steps) get hard edges between the parts of the profile. The uvs are metres.
function sheet(profile, { n = 256, from = 0, to = 1, sharp = false, up = false, color = null } = {}) {
  const pos = [];
  const uv = [];
  const idx = [];
  const col = [];
  const rows = profile(from).length;
  const parts = sharp ? Array.from({ length: rows - 1 }, (_, k) => [k, k + 1]) : [Array.from({ length: rows }, (_, k) => k)];
  const length = line.len * (to - from) * 1.25;
  const rings = Array.from({ length: n + 1 }, (_, i) => profile(from + ((to - from) * i) / n));
  for (const part of parts) {
    const first = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const u = from + ((to - from) * i) / n;
      let v = 0;
      part.forEach((k, m) => {
        const [d, y] = rings[i][k];
        const p = at(u, d);
        if (m) v += Math.hypot(d - rings[i][part[m - 1]][0], y - rings[i][part[m - 1]][1]);
        pos.push(p.x, y, p.z);
        uv.push((i / n) * length, v);
        if (color) col.push(...color(u, k));
      });
    }
    const w = part.length;
    for (let i = 0; i < n; i++)
      for (let m = 0; m + 1 < w; m++) {
        const a = first + i * w + m;
        if (up) idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
        else idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const flat = (d0, d1, y, o) => sheet(() => [[d1, y], [d0, y]], { n: 200, up: true, ...o });

const bez = (p, t) => {
  const q = 1 - t;
  return [0, 1].map((k) => q * q * q * p[0][k] + 3 * q * q * t * p[1][k] + 3 * q * t * t * p[2][k] + t * t * t * p[3][k]);
};
const BASE = 3.8; // the skin floats over an open colonnade
const TOP = 19;
const skin = (u, v) => bez([[0, BASE], [2.4, 8], [2.6, 14], [0.6, TOP]], v);

// a rib with a square section along points { p, out }: `out` is the direction away from the surface
function rib(points, wide, deep) {
  const pos = [];
  const idx = [];
  const [t, s] = [new THREE.Vector3(), new THREE.Vector3()];
  const faces = [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]; // each side has its own corners, so edges stay sharp
  for (const f of faces) {
    const first = pos.length / 3;
    points.forEach(({ p, out }, k) => {
      t.copy(points[Math.min(k + 1, points.length - 1)].p).sub(points[Math.max(k - 1, 0)].p).normalize();
      s.crossVectors(t, out).normalize();
      for (let c = 0; c < 4; c += 2) {
        const [a, b] = [(f[c] * wide) / 2, (f[c + 1] * deep) / 2];
        pos.push(p.x + s.x * a + out.x * b, p.y + s.y * a + out.y * b, p.z + s.z * a + out.z * b);
      }
      if (k) {
        const a = first + k * 2;
        idx.push(a - 2, a - 1, a, a, a - 1, a + 1);
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// points on the skin or roof, with the way out of the surface there
function on(surface, u, v, lift = 0) {
  const e = 0.004;
  const v3 = (a, b) => {
    const [d, y] = surface(a, b);
    const p = at(a, d);
    return new THREE.Vector3(p.x, y, p.z);
  };
  const p = v3(u, v);
  const du = v3(u + e, v).sub(v3(u - e, v));
  const dv = v3(u, Math.min(1, v + e)).sub(v3(u, Math.max(0, v - e)));
  const out = new THREE.Vector3().crossVectors(dv, du).normalize();
  const o = at(u, 0);
  if (out.x * Math.sin(o.yaw) + out.z * Math.cos(o.yaw) < 0) out.negate();
  return { p: p.addScaledVector(out, lift), out };
}

// ---- The stands ----------------------------------------------------------------------------------------------------
// 22 straight rows with a walkway in the middle; z = metres back from the first row
const HALFWAY = 11;
const ROWS = Array.from({ length: 22 }, (_, k) => ({ z: k * 0.86 + (k < HALFWAY ? 0 : 1.7), y: 1.3 + k * 0.5 + (k < HALFWAY ? 0 : 2.3) }));
const STANDS = [
  { yaw: Math.PI / 2, from: 39, width: 108 },
  { yaw: -Math.PI / 2, from: 39, width: 108 },
  { yaw: 0, from: 57.5, width: 72 },
  { yaw: Math.PI, from: 57.5, width: 72 },
];
const BACK = ROWS[ROWS.length - 1].z + 1.5; // the outside of the wall behind the last row
const FEET = []; // of the columns under the outer wall
const PITCHED = 0.53; // a seat every so many metres
const AISLE = 12;
const SEATS = ['#2c6f69', '#377d76', '#efe4cb', '#b8764a', '#7c3f41'].map((c) => new THREE.Color(c));
const zigzag = (t) => Math.abs((((t % 1) + 1) % 1) * 2 - 1);
function seatColor(x, row) {
  const k = row + zigzag(x / 12) * 6;
  return k < 6 ? SEATS[4] : k < 7.5 ? SEATS[2] : k < 11 ? SEATS[3] : k < 12.5 ? SEATS[2] : SEATS[row % 6 < 3 ? 0 : 1];
}
// From the way through a stand, where it has no roof yet, two stairs lead up to the first row. From there people walk
// along the rows of the lower half and up to the walkway in its middle.
const STAIR = { in: WAY.half - 1.3, out: WAY.half - 0.1, low: 4.5, top: 0.45 };
const WALKWAY = ROWS[HALFWAY - 1].z + 1.75;
// how high people stand here in the seats: undefined = not in the stands, null = nobody can stand there
function tierAt(x, z) {
  const [dx, dz] = [x - STADIUM_POS.x, z - STADIUM_POS.z];
  for (const { yaw, from, width } of STANDS) {
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const a = Math.abs(dx * c - dz * s);
    const b = dx * s + dz * c - from;
    if (b < -0.45 || b > BACK || a > width / 2 + 0.5) continue;
    if (a < STAIR.in) return undefined;
    if (b < STAIR.top && a <= WAY.half + 0.6) return ROWS[0].y; // past the end of the wall, onto the first row
    if (a <= STAIR.out) return b > STAIR.low ? undefined : 0.11 + ((STAIR.low - b) / (STAIR.low - STAIR.top)) * (ROWS[0].y - 0.11);
    if (a < WAY.half + 0.5 || a > width / 2 - 0.4 || b > WALKWAY) return null;
    return ROWS[THREE.MathUtils.clamp(Math.floor((b + 0.43) / 0.86), 0, HALFWAY - 1)].y;
  }
  return undefined;
}
// how high the walls in the stands are, for the camera: behind the walkway, beside the stairs, in front of the first row
function wallAt(x, z) {
  const [dx, dz] = [x - STADIUM_POS.x, z - STADIUM_POS.z];
  for (const { yaw, from, width } of STANDS) {
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const a = Math.abs(dx * c - dz * s);
    const b = dx * s + dz * c - from;
    if (b < -0.8 || b > BACK || a > width / 2 || a < STAIR.in) continue;
    if (b < -0.45) return 2.1;
    if (b > WALKWAY && (a > WAY.half || b > ROWS[6].z)) return 10.5;
    if (a > STAIR.out && a < WAY.half + 0.4 && b > STAIR.top && b < ROWS[6].z) return 3.2;
  }
  return 0;
}
// every second seat is a place for somebody, so that there is room for the shoulders
const PLACES = STANDS.flatMap(({ yaw, from, width }, stand) => {
  const aisles = Math.round(width / AISLE);
  const many = Math.floor(width / PITCHED);
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  return ROWS.flatMap(({ z, y }, row) => {
    const out = [];
    for (let k = 1; k < many; k += 2) {
      const x = (k + 0.5 - many / 2) * (width / many);
      if (Math.abs(x) < WAY.half + 0.8) continue;
      const a = ((x / (width - 1.2) + 0.5) * aisles + 0.5) % 1;
      if ((Math.abs(a - 0.5) * (width - 1.2)) / aisles < 0.85) continue;
      const q = from + z;
      out.push({ id: `${stand}.${row}.${k}`, stand, row, x: x * c + q * s, z: -x * s + q * c, y, yaw: yaw + Math.PI });
    }
    return out;
  });
});
const seatGeometry = () => {
  const b = new Batch();
  b.add('s', G.box, mat(0, 0.42, 0, 0.45, 0.07, 0.4));
  b.add('s', G.box, mat(0, 0.66, 0.2, 0.45, 0.46, 0.06, 0.16));
  return b.build({}).s.geometry.deleteAttribute('uv').deleteAttribute('color');
};

const K = LIGHT ? 0.5 : 1;
const paint = (size, draw, repeat) => paintAny(size, draw, repeat, 1); // these are made smaller here already
const speckle = (x, w, h, n, light, dark, size = 1.6) => {
  const rng = mulberry32(5);
  for (let k = 0; k < n; k++) {
    x.fillStyle = rng() < 0.5 ? light : dark;
    x.fillRect(rng() * w, rng() * h, size + rng() * size, size + rng() * size);
  }
};
const FIELD = [76, 113]; // the grass, with a border around the 68 x 105 m pitch
function grassPicture() {
  return paint([FIELD[0] * 26 * K, FIELD[1] * 26 * K], (x, W, H) => {
    const m = W / FIELD[0];
    x.fillStyle = '#3f8f35';
    x.fillRect(0, 0, W, H);
    // mown in bands both ways
    for (let k = 0; k < 20; k++) {
      x.fillStyle = k % 2 ? 'rgba(18,70,16,0.30)' : 'rgba(150,215,95,0.16)';
      x.fillRect(0, H / 2 + (k - 10) * 5.25 * m, W, 5.25 * m);
    }
    for (let k = 0; k < 14; k++) {
      x.fillStyle = k % 2 ? 'rgba(18,70,16,0.13)' : 'rgba(170,225,110,0.07)';
      x.fillRect(W / 2 + (k - 7) * 5.667 * m, 0, 5.667 * m, H);
    }
    speckle(x, W, H, 260000 * K, 'rgba(190,235,130,0.10)', 'rgba(10,50,10,0.13)', 2 * K + 0.5);
    x.translate(W / 2, H / 2);
    x.scale(m, m);
    x.strokeStyle = x.fillStyle = '#f6faf2';
    x.lineWidth = 0.14;
    x.strokeRect(-34, -52.5, 68, 105);
    x.beginPath();
    x.moveTo(-34, 0);
    x.lineTo(34, 0);
    x.stroke();
    const dot = (px, py) => (x.beginPath(), x.arc(px, py, 0.2, 0, 7), x.fill());
    x.beginPath();
    x.arc(0, 0, 9.15, 0, 7);
    x.stroke();
    dot(0, 0);
    for (const s of [-1, 1]) {
      x.save();
      x.scale(1, s);
      x.strokeRect(-20.16, 36, 40.32, 16.5);
      x.strokeRect(-9.16, 47, 18.32, 5.5);
      dot(0, 41.5);
      x.beginPath();
      x.arc(0, 41.5, 9.15, -Math.PI / 2 - 0.926, -Math.PI / 2 + 0.926);
      x.stroke();
      for (const q of [-1, 1]) {
        x.beginPath();
        x.arc(q * 34, 52.5, 1, 0, 7);
        x.save();
        x.clip();
        x.strokeRect(-34, -52.5, 68, 105);
        x.beginPath();
        x.arc(q * 34, 52.5, 1, q > 0 ? Math.PI : -Math.PI / 2, q > 0 ? Math.PI * 1.5 : 0);
        x.stroke();
        x.restore();
      }
      x.restore();
    }
  }, false);
}
// the lattice of eight-pointed stars, with real holes
function latticePicture() {
  return paint([512, 512], (x, W) => {
    x.clearRect(0, 0, W, W);
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, W, W);
    x.globalCompositeOperation = 'destination-out';
    const h = W / 2;
    for (const [a, b] of [[h, h], [0, 0], [W, 0], [0, W], [W, W]]) khatam(x, a, b, W * 0.235, '#000');
    for (const [a, b] of [[h, 0], [0, h], [h, W], [W, h]]) {
      x.save();
      x.translate(a, b);
      x.rotate(Math.PI / 4);
      x.fillRect(-W * 0.085, -W * 0.085, W * 0.17, W * 0.17);
      x.restore();
    }
    x.globalCompositeOperation = 'source-over';
    for (const [a, b] of [[h, h], [0, 0], [W, 0], [0, W], [W, W]]) khatam(x, a, b, W * 0.12, '#ffffff');
  });
}
const pavingPicture = () => paint([1024 * K, 1024 * K], (x, W) => {
  x.fillStyle = '#dcc9a4';
  x.fillRect(0, 0, W, W);
  const rng = mulberry32(3);
  for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) {
    x.fillStyle = `rgba(${rng() < 0.5 ? '255,244,215' : '120,88,50'},${(rng() * 0.16).toFixed(2)})`;
    x.fillRect((a * W) / 8, (b * W) / 8, W / 8, W / 8);
  }
  x.strokeStyle = 'rgba(105,78,46,0.45)';
  x.lineWidth = 3 * K;
  for (let k = 0; k <= 8; k++) for (const [a, b, c, d] of [[k, 0, k, 8], [0, k, 8, k]]) x.beginPath(), x.moveTo((a * W) / 8, (b * W) / 8), x.lineTo((c * W) / 8, (d * W) / 8), x.stroke();
  khatam(x, W / 2, W / 2, W * 0.24, '#c9a87a', '#9a7647', 4 * K);
  khatam(x, W / 2, W / 2, W * 0.15, '#e6d6b6', '#9a7647', 3 * K);
  speckle(x, W, W, 12000, 'rgba(255,250,235,0.12)', 'rgba(90,60,30,0.10)', 3);
});
// pressed earth with fine gravel: something between sand and asphalt
const earthPicture = () => paint([1024 * K, 1024 * K], (x, W) => {
  x.fillStyle = '#b2966f';
  x.fillRect(0, 0, W, W);
  const rng = mulberry32(9);
  for (let k = 0; k < 90; k++) {
    const [a, b, r] = [rng() * W, rng() * W, W * (0.05 + rng() * 0.13)];
    for (const dx of [-W, 0, W]) for (const dy of [-W, 0, W]) {
      const g = x.createRadialGradient(a + dx, b + dy, 0, a + dx, b + dy, r);
      const c = k % 2 ? '205,178,136' : '104,86,66';
      g.addColorStop(0, `rgba(${c},0.17)`);
      g.addColorStop(1, `rgba(${c},0)`);
      x.fillStyle = g;
      x.fillRect(a + dx - r, b + dy - r, 2 * r, 2 * r);
    }
  }
  speckle(x, W, W, 60000 * K, 'rgba(235,215,180,0.26)', 'rgba(62,48,34,0.26)', 1.6);
});
const concretePicture = () => paint([512, 512], (x, W) => {
  x.fillStyle = '#e8e4da';
  x.fillRect(0, 0, W, W);
  speckle(x, W, W, 9000, 'rgba(255,255,255,0.22)', 'rgba(90,85,75,0.09)', 2);
});
// letters painted by hand on sackcloth
function sackcloth(w, h, texts, ink = '#5a2418') {
  return paint([w * K, h * K], (x) => {
    x.scale(K, K);
    x.fillStyle = '#b8935c';
    x.fillRect(0, 0, w, h);
    const rng = mulberry32(w + h);
    for (let a = 0; a < w; a += 5) (x.fillStyle = `rgba(${a % 10 ? '88,60,28' : '236,208,152'},${(0.12 + rng() * 0.2).toFixed(2)})`), x.fillRect(a, 0, 2.4, h);
    for (let b = 0; b < h; b += 5) (x.fillStyle = `rgba(${b % 10 ? '88,60,28' : '236,208,152'},${(0.12 + rng() * 0.2).toFixed(2)})`), x.fillRect(0, b, w, 2.4);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.direction = 'rtl';
    x.fillStyle = ink;
    x.font = `700 ${Math.round(h * 0.6)}px "Reem Kufi", Cairo, sans-serif`;
    texts.forEach((t, k) => x.fillText(t, ((k + 0.5) * w) / texts.length, h * 0.5));
    // the weave shows through the paint
    x.globalAlpha = 0.35;
    for (let a = 0; a < w; a += 5) (x.fillStyle = '#c7a267'), x.fillRect(a, 0, 1.3, h);
    for (let b = 0; b < h; b += 5) x.fillRect(0, b, w, 1.3);
    x.globalAlpha = 1;
    x.strokeStyle = '#6b4a24'; // the seam
    x.lineWidth = h * 0.018;
    x.setLineDash([h * 0.07, h * 0.05]);
    x.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9);
  });
}
// a cloth that hangs from its upper corners
function hanging(w, h, sag = 0.05) {
  const g = new THREE.PlaneGeometry(w, h, 24, 6);
  const p = g.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const t = (p.getX(k) / w) * 2;
    const down = 0.5 - p.getY(k) / h;
    p.setY(k, p.getY(k) - (1 - t * t) * h * sag * 2);
    p.setZ(k, Math.sin(t * 9) * 0.07 * (0.4 + down) + Math.sin(t * 4 + 1) * 0.08 * down);
  }
  g.computeVertexNormals();
  return g;
}

// ---- Trees ------------------------------------------------------------------------------------------------------------
function treeShapes() {
  const rng = mulberry32(11);
  const b = new Batch();
  b.add('tree', new THREE.CylinderGeometry(0.13, 0.22, 2.4, 8), mat(0, 1.2, 0), '#6b4a2f');
  const greens = ['#4e7f35', '#5f9440', '#41702c', '#6da149'];
  for (let k = 0; k < 9; k++) {
    const leaf = new THREE.SphereGeometry(1, LIGHT ? 7 : 14, LIGHT ? 5 : 10);
    const p = leaf.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const q = 1 + 0.13 * Math.sin(x * 9 + k) * Math.sin(y * 8 + k * 2) * Math.cos(z * 10);
      p.setXYZ(i, x * q, y * q, z * q);
    }
    leaf.computeVertexNormals();
    const a = k * 2.4;
    const w = k ? 0.95 : 0;
    b.add('tree', leaf, mat(Math.cos(a) * w, 3.1 + (k % 3) * 0.72, Math.sin(a) * w, 1.05 + rng() * 0.35, 0.85 + rng() * 0.3, 1.05 + rng() * 0.35), greens[k % 4]);
  }
  // a palm with bent leaves
  for (let k = 0; k < 9; k++) b.add('palm', new THREE.CylinderGeometry(0.21, 0.27, 0.98, 9), mat(0, 0.45 + k * 0.9, 0, 1.15 - k * 0.045, 1, 1.15 - k * 0.045), k % 2 ? '#8a6a45' : '#765838');
  for (let k = 0; k < 18; k++) {
    const pos = [];
    const idx = [];
    const droop = 0.5 + (k % 3) * 0.55;
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      const w = 0.42 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.12)) + 0.03;
      const y = 1.25 * t * (1.9 - droop) - 2.5 * t * t * droop * 0.72;
      pos.push(-w, y - w * 0.5, t * 3.5, 0, y, t * 3.5, w, y - w * 0.5, t * 3.5);
      if (i) for (const c of [0, 1]) idx.push(i * 3 - 3 + c, i * 3 + c, i * 3 - 2 + c, i * 3 - 2 + c, i * 3 + c, i * 3 + 1 + c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    b.add('palm', g, mat(0, 8.1, 0, 1, 1, 1, 0, k * 2.399), greens[k % 4]);
  }
  const m = b.build({});
  return [m.tree.geometry, m.palm.geometry];
}

// ---- The stadium ----------------------------------------------------------------------------------------------------
const WOOD = '#6b4528';
const STONE = '#d9c39a';
export class Stadium {
  // for Ground: see tierAt
  static tier = tierAt;
  static wall = wallAt;
  // stages: every step of the building stays a group of its own, to be put together piece by piece for a film
  constructor(scene, renderer, sky, { stages = false } = {}) {
    this.scene = scene;
    this.renderer = renderer;
    this.sky = sky;
    this.group = new THREE.Group();
    this.group.position.set(STADIUM_POS.x, 0, STADIUM_POS.z);
    scene.add(this.group);
    this.glow = { value: 0 };
    this.posts = []; // lanterns and trees, for whoever walks there
    FEET.length = 0;
    this._materials();
    // what people bump into: simple boxes that are never drawn, see Ground
    this.solid = new THREE.Group();
    this.solid.position.copy(this.group.position);
    this.stages = {};
    this.batch = new Batch();
    this.into = this.group;
    for (const step of ['field', 'stands', 'wall', 'gates', 'masts', 'outside']) {
      if (stages) this.group.add((this.into = this.stages[step] = new THREE.Group()));
      this['_' + step]();
      if (stages) this._build(true);
    }
    if (!stages) this._build();
    this._solids();
    this.setNight(0);
  }
  _build(pieces = false) {
    for (const m of Object.values(this.batch.build(this.m, { shadows: ['white', 'concrete', 'stone', 'rock', 'gold', 'metal', 'wood', 'lattice'], pieces }))) {
      m.receiveShadow = ![this.m.lamp, this.m.pool].includes(m.material);
      this.into.add(m);
    }
  }

  // the way in for whoever does not want to walk that far
  get door() {
    return { x: STADIUM_POS.x - HX - 22, z: STADIUM_POS.z, yaw: Math.PI / 2 };
  }
  // in the way through the western stand, where the stairs to the seats are
  get stairs() {
    return { x: STADIUM_POS.x - 46.5, z: STADIUM_POS.z, yaw: Math.PI / 2 };
  }
  onGrass(x, z) {
    return Math.abs(x - STADIUM_POS.x) < 38.3 && Math.abs(z - STADIUM_POS.z) < 56.8;
  }
  // the roofs over the ways through the stands, for the camera
  get rooms() {
    const { x, z } = STADIUM_POS;
    return STANDS.map(({ yaw, from }) => {
      const turn = { x: x + Math.sin(yaw) * from, z: z + Math.cos(yaw) * from, yaw };
      const [z0, z1] = [ROWS[6].z - 0.4, BACK + 0.6];
      return { x0: -WAY.half, x1: WAY.half, z0, z1, top: WAY.h, turn, doors: [z0, z1].map((q) => ({ x: 0, z: q, w: WAY.half * 2 + 1, h: WAY.h + 0.4 })) };
    });
  }
  // somebody at exactly the place of a seat sits on it
  seatAt(x, z, near = 0.03) {
    const [a, b] = [x - STADIUM_POS.x, z - STADIUM_POS.z];
    if (Math.abs(a) > HX || Math.abs(b) > HZ) return null;
    let best = null;
    for (const p of PLACES) {
      const d = Math.hypot(p.x - a, p.z - b);
      if (d < near && p.row < HALFWAY && !(near > 0.1 && this.fans?.taken?.has(p.id))) (near = d), (best = p);
    }
    return best && { ...best, x: best.x + STADIUM_POS.x, z: best.z + STADIUM_POS.z };
  }

  // The match begins or is over. During it nobody can walk onto the grass: a fence closes the ways at the end of the stairs.
  setMatch(match) {
    if (!!match === !!this.match) return false;
    this.match = match;
    if (match && !this.players) {
      this.players = new Players(this.group, match, this.glow);
      const { lit } = this.players;
      // the best places of each team: low, near the middle of its half, first on the side that the camera sees
      const good = (team) => PLACES.filter((p) => p.z > 0 === !team && Math.abs(p.z) > 3.5)
        .map((p) => ({ ...p, worth: p.row * 1.5 + Math.abs(Math.abs(p.z) - 15) * 0.3 + [0, 13, 22, 22][p.stand], matrix: mat(p.x, p.y, p.z, 1, 1, 1, 0, p.yaw) }))
        .sort((a, b) => a.worth - b.worth);
      this.fans = new Fans(this.group, [good(0), good(1)], lit);
      const back = ROWS[ROWS.length - 1];
      this.board = new Board(this.group, STANDS.slice(2).map(({ yaw, from }) => mat(Math.sin(yaw) * from, 0, Math.cos(yaw) * from, 1, 1, 1, 0, yaw).multiply(mat(0, back.y + 7.6, back.z + 0.6, 1, 1, 1, 0, Math.PI))), lit);
      const b = new Batch();
      this.fence = new THREE.Group();
      // across the four ways, and across the gaps between the stands in the corners: [where, how wide]
      const gaps = [
        ...STANDS.map(({ yaw, from }) => [mat(Math.sin(yaw) * from, 0, Math.cos(yaw) * from, 1, 1, 1, 0, yaw).multiply(mat(0, 0, -0.62)), STAIR.in * 2, WAY.half * 2]),
        ...[-1, 1].flatMap((x) => [-1, 1].map((z) => [mat(x * 37.35, 0, z * 55.6, 1, 1, 1, 0, Math.atan2(x * 2.2, z * 1.8)), 3.2, 3.6])),
      ];
      for (const [F, w] of gaps) {
        b.add('wood', G.box, F.clone().multiply(mat(0, 1.15, 0, w, 0.1, 0.12)), '#8a5a34');
        b.add('wood', G.box, F.clone().multiply(mat(0, 0.65, 0, w, 0.1, 0.08)), '#8a5a34');
        for (const x of [-1, 0, 1]) b.add('wood', G.box, F.clone().multiply(mat(x * (w / 2 - 0.06), 0.62, 0, 0.12, 1.24, 0.12)), WOOD);
      }
      for (const m of Object.values(b.build({ wood: this.m.wood }))) this.fence.add(m);
      for (const { yaw, from } of STANDS)
        for (const s of [-1, 1]) {
          const tag = makeLabel('⬆️ المدرجات', { height: 0.42 });
          tag.position.set(Math.sin(yaw) * (from + 3) + Math.cos(yaw) * s * 1.9, 2.9, Math.cos(yaw) * (from + 3) - Math.sin(yaw) * s * 1.9);
          this.fence.add(tag);
        }
      this.group.add(this.fence);
      this.bar = new THREE.Group();
      for (const [F, , w] of gaps) {
        const m = new THREE.Mesh(G.box);
        m.applyMatrix4(F.clone().multiply(mat(0, 0.9, 0, w, 1.6, 0.25)));
        this.bar.add(m);
      }
    }
    if (this.players) this.players.group.visible = this.fence.visible = !!match;
    if (match) this.solid.add(this.bar);
    else this.bar?.removeFromParent();
    this.solid.updateMatrixWorld(true);
    return true;
  }

  _solids() {
    const box = (F, x, y, z, w, h, d) => {
      const m = new THREE.Mesh(G.box);
      m.applyMatrix4(F.clone().multiply(mat(x, y + h / 2, z, w, h, d)));
      this.solid.add(m);
    };
    const O = mat(0, 0, 0);
    for (const { yaw, from, width } of STANDS) {
      const F = mat(Math.sin(yaw) * from, 0, Math.cos(yaw) * from, 1, 1, 1, 0, yaw);
      for (const s of [-1, 1]) {
        const side = width / 2 - WAY.half;
        for (let k = 0; k < 5; k++) box(F, s * (WAY.half + side / 2), 0, -0.75 + (k + 0.5) * 4.46, side, [2.4, 4.8, 9, 12.5, 15.5][k], 4.46);
      }
    }
    // the gates between their doors
    for (const u of AXES) {
      const M = put(u, 1.5, 0);
      for (const s of [-1, 1]) {
        box(M, s * 7.2, 0, 0, 1.6, 9, 9);
        box(M, s * 6.1, 0, 2, 0.8, 4.4, 1.9);
        box(M, s * 2.05, 0, 2, 0.8, 4.4, 1.9);
        box(M, s * 9, 0, 4.9, 0.4, 3, 0.4);
      }
    }
    for (const p of FEET) box(O, p.x, 0, p.z, 0.6, 3.8, 0.6);
    for (const x of [-1, 1]) for (const z of [-1, 1]) box(O, x * (HX - 10), 0, z * (HZ - 10), 5.2, 20, 5.2);
    for (const s of [-1, 1]) {
      for (const q of [-1, 1]) {
        box(O, q * 16.5, 0, s * 56, 27, 1.15, 0.15);
        box(O, s * 37.6, 0, q * 26, 0.15, 1.15, 46);
        box(O, q * 3.66, 0, s * 53.5, 0.1, 2.4, 2);
        box(O, -36.7, 0, q * 14, 1, 2.2, 9);
      }
      box(O, 0, 0, s * 54.5, 7.4, 2.4, 0.1);
    }
    for (const m of this.posts) box(m, 0, 0, 0, 0.5, 4, 0.5);
    // the floors, to stand on
    const [a, b] = [HX + 9, HZ + 9];
    for (const s of [-1, 1]) box(O, s * (HX + 4), 0, 0, 10, 0.14, b * 2), box(O, 0, 0, s * (HZ + 4), a * 2, 0.14, 10);
    box(O, 0, 0, 0, HX * 2, 0.06, HZ * 2);
    box(O, 0, 0, 0, FIELD[0], 0.12, FIELD[1]);
    this.solid.updateMatrixWorld(true);
  }

  _materials() {
    // lit = how much a surface shines in its own colour while the floodlights are on
    // foot = the light comes from the ground and gets weaker on the way up
    const own = (m, lit = 0, foot = false) => {
      if (lit)
        m.onBeforeCompile = (s) => {
          s.uniforms.uGlow = this.glow;
          s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = position.y;');
          s.fragmentShader = s.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform float uGlow; varying float vUp;')
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uGlow * ${lit.toFixed(2)}${foot ? ' * (0.12 + exp(-vUp / 13.0)) * vec3(1.0, 0.8, 0.56)' : ''};`);
        };
      m.customProgramCacheKey = () => 'stadium' + lit + foot;
      return m;
    };
    const std = (o, lit, foot) => own(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), lit, foot);
    const pic = (t, u, v = u) => (t.repeat.set(1 / u, 1 / v), t);
    const foot = (o, lit) => std(o, lit, true);
    const pool = paint([128, 128], (x) => {
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, '#7a7a7a');
      g.addColorStop(1, '#000000');
      x.fillStyle = g;
      x.fillRect(0, 0, 128, 128);
    }, false);
    this.m = {
      white: own(new THREE.MeshPhysicalMaterial({ vertexColors: true, color: '#fbfaf6', roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.3 }), 0.5, true),
      concrete: std({ map: pic(concretePicture(), 4), roughness: 0.85 }, 0.4),
      stone: foot({ map: pic(concretePicture(), 4), roughness: 0.9 }, 0.4),
      rock: std({ roughness: 1 }),
      metal: std({ roughness: 0.45, metalness: 0.6 }, 0.12),
      wood: std({ roughness: 0.8 }, 0.14),
      gold: foot({ roughness: 0.38, metalness: 0.8 }, 0.45),
      lattice: foot({ map: pic(latticePicture(), 2.6), color: '#efd9ab', roughness: 0.45, metalness: 0.3, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide }, 0.5),
      grass: std({ map: grassPicture(), roughness: 0.95 }, 0.6),
      turf: std({ roughness: 1 }, 0.35),
      paving: foot({ map: pic(pavingPicture(), 6), roughness: 0.85 }, 0.16),
      earth: std({ map: pic(earthPicture(), 9), roughness: 1 }),
      chalk: std({ roughness: 1, transparent: true, opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      boards: std({ map: sackcloth(2048, 128, ['مدينتنا', '\u2066@madinatna.city\u2069', 'مدينتنا', '\u2066@madinatna.city\u2069']), roughness: 1, side: THREE.DoubleSide }, 0.45),
      lamp: new THREE.MeshBasicMaterial({ vertexColors: true }),
      pool: new THREE.MeshBasicMaterial({ map: pool, color: '#000000', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }),
      net: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, wireframe: true }),
    };
    this.seat = std({ vertexColors: false, roughness: 0.55, side: THREE.DoubleSide }, 0.5);
    this.leaf = std({ roughness: 0.85, side: THREE.DoubleSide }, 0.05);
    this.own = [...Object.values(this.m), this.seat, this.leaf].filter((m) => 'envMapIntensity' in m);
  }
  // a sackcloth sign with ropes at its corners; M = its middle, looking to +z
  _cloth(text, w, h, M) {
    const cloth = new THREE.MeshStandardMaterial({ map: sackcloth(1024, Math.round((1024 * h) / w), [text]), roughness: 1, side: THREE.DoubleSide, emissiveIntensity: 0 });
    cloth.emissiveMap = cloth.map;
    cloth.emissive.set('#ffffff');
    this.cloths = [...(this.cloths || []), cloth];
    const m = new THREE.Mesh(hanging(w, h), cloth);
    m.applyMatrix4(M);
    m.castShadow = m.receiveShadow = true;
    this.into.add(m);
    this.add('wood', G.cyl, M.clone().multiply(mat(0, h / 2 + 0.05, -0.05, 0.09, w + 0.9, 0.09, 0, 0, Math.PI / 2)), WOOD);
    for (const s of [-1, 1]) for (const y of [0.42, 0]) this.add('wood', G.cyl, M.clone().multiply(mat(s * (w / 2 + 0.02), h * y, 0, 0.05, 0.4, 0.05)), '#c9ab74');
  }

  add(key, g, M, color = '#ffffff') {
    this.batch.add(key, g, M, color);
  }
  box(key, x, y, z, w, h, d, color = '#ffffff', yaw = 0) {
    this.add(key, G.box, mat(x, y, z, w, h, d, 0, yaw), color);
  }
  many(geometry, material, matrices, colors = null, shadow = true) {
    if (!matrices.length) return;
    const m = new THREE.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((q, k) => {
      m.setMatrixAt(k, q);
      if (colors) m.setColorAt(k, colors[k]);
    });
    m.castShadow = shadow;
    m.receiveShadow = true;
    this.into.add(m);
  }

  _field() {
    this.box('stone', 0, 0.02, 0, HX * 2 - 1, 0.08, HZ * 2 - 1, STONE);
    this.box('turf', 0, 0.05, 0, 76.4, 0.08, 113.4, '#3b6b33');
    const g = new THREE.PlaneGeometry(...FIELD).rotateX(-Math.PI / 2);
    this.add('grass', g, mat(0, 0.12, 0));
    for (const s of [-1, 1]) {
      // the goal: posts, bar and net
      const z = s * 52.5;
      for (const x of [-3.66, 3.66]) this.add('white', G.cyl, mat(x, 1.34, z, 0.07, 2.44, 0.07));
      this.add('white', G.cyl, mat(0, 2.56, z, 0.07, 7.46, 0.07, 0, 0, Math.PI / 2));
      for (const x of [-3.66, 3.66]) this.add('metal', G.cyl, mat(x, 1.3, z + s * 2, 0.035, 2.3, 0.035), '#dfe3e6');
      this.add('net', new THREE.PlaneGeometry(7.32, 2.44, 30, 10), mat(0, 1.34, z + s * 2));
      this.add('net', new THREE.PlaneGeometry(7.32, 2, 30, 8).rotateX(Math.PI / 2), mat(0, 2.5, z + s));
      for (const x of [-3.66, 3.66]) this.add('net', new THREE.PlaneGeometry(2, 2.44, 8, 10).rotateY(Math.PI / 2), mat(x, 1.34, z + s));
      for (const x of [-34, 34]) {
        this.add('white', G.cyl, mat(x, 0.85, z, 0.025, 1.5, 0.025), '#ffe27a');
        this.box('white', x + 0.24, 1.42, z, 0.46, 0.32, 0.03, '#b8764a');
      }
      // the boards behind the goals and along the pitch
      for (const q of [-1, 1]) {
        this._board(q * 16.5, s * 56, 27, s > 0 ? Math.PI : 0);
        this._board(s * 37.6, q * 26, 46, s > 0 ? -Math.PI / 2 : Math.PI / 2);
      }
    }
    // the benches of the teams, under little roofs of cloth
    for (const z of [-14, 14]) {
      for (const [x, y] of [[-37.4, 2.3], [-35.4, 2.0]]) for (const a of [-4.4, 4.4]) this.add('wood', G.cyl, mat(x, y / 2, z + a, 0.06, y, 0.06), WOOD);
      this.box('wood', -36.4, 2.18, z, 2.5, 0.06, 9.4, '#c4a06a');
      this.box('wood', -36.8, 0.5, z, 0.5, 0.09, 8, WOOD);
      this.box('wood', -37.1, 0.95, z, 0.07, 0.5, 8, WOOD);
    }
  }
  _board(x, z, w, yaw) {
    const g = new THREE.PlaneGeometry(w, 1);
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * Math.round(w / 16));
    this.add('boards', g, mat(x, 0.65, z, 1, 1, 1, 0, yaw).multiply(mat(0, 0, 0.09)));
    for (let k = 0; k <= Math.round(w / 6); k++) this.add('wood', G.cyl, mat(x, 0.6, z, 1, 1, 1, 0, yaw).multiply(mat((k / Math.round(w / 6) - 0.5) * w, 0, 0, 0.05, 1.2, 0.05)), WOOD);
  }

  _stands() {
    const seat = seatGeometry();
    this.seats = 0;
    for (const { yaw, from, width } of STANDS) {
      const F = mat(Math.sin(yaw) * from, 0, Math.cos(yaw) * from, 1, 1, 1, 0, yaw);
      const box = (key, x, y, z, w, h, d, color) => this.add(key, tiledBox(w, h, d), F.clone().multiply(mat(x, y, z)), color);
      // a wall or a row across the stand, with the way to the pitch left open
      const row = (y, z, h, d, color) => {
        const side = width / 2 - WAY.half;
        for (const s of [-1, 1]) box('concrete', s * (WAY.half + side / 2), y, z, side, h, d, color);
        if (y + h / 2 > WAY.h + 0.4) box('concrete', 0, (WAY.h + y + h / 2) / 2, z, WAY.half * 2, y + h / 2 - WAY.h, d, color);
      };
      const named = width > 100;
      const back = ROWS[ROWS.length - 1];
      const at = [];
      const color = [];
      const aisles = Math.round(width / AISLE);
      const doors = named ? [-3, -1, 1, 3] : [-2, 0, 2];
      const doorX = (k) => (k * width) / (named ? 9 : 6);
      ROWS.forEach(({ z, y }, n) => {
        row(y / 2, z, y, 0.87, n % 2 ? '#cbb68f' : '#c5af87');
        for (let k = 0; k <= aisles; k++) if (k * 2 !== aisles || y > WAY.h + 0.4) box('concrete', (k / aisles - 0.5) * (width - 1.2), y + 0.12, z - 0.24, 1.1, 0.24, 0.4, '#e4d6b8');
        const many = Math.floor(width / (LIGHT ? 2.16 : PITCHED));
        for (let k = 0; k < many; k++) {
          const x = (k + 0.5 - many / 2) * (width / many);
          if (y < WAY.h + 0.4 && Math.abs(x) < WAY.half + (LIGHT ? 1.1 : 0.4)) continue;
          const a = ((x / (width - 1.2) + 0.5) * aisles + 0.5) % 1;
          if (!LIGHT && (Math.abs(a - 0.5) * (width - 1.2)) / aisles < 0.85) continue;
          at.push(F.clone().multiply(mat(x, y, z, LIGHT ? 4.6 : 1, 1, 1)));
          color.push(seatColor(x, n));
        }
      });
      // the wall in front, the walkway with its doors, the wall behind
      row(1.05, -0.62, 2.1, 0.25, '#efe5cc');
      const mid = ROWS[HALFWAY - 1];
      const wallZ = ROWS[HALFWAY].z - 0.55;
      row(mid.y / 2, mid.z + 1.2, mid.y, 1.7, '#dccba6');
      row((ROWS[HALFWAY].y + 0.5) / 2, wallZ, ROWS[HALFWAY].y + 0.5, 0.25, '#efe5cc');
      for (const k of doors) {
        this.add('wood', pane(0.62, 1.5), F.clone().multiply(mat(doorX(k), mid.y, wallZ - 0.15, 1, 1, 1, 0, Math.PI)), '#4b2f1b');
        this.add('white', archFrame(0.62, 1.5, 0.2, 0.2), F.clone().multiply(mat(doorX(k), mid.y, wallZ - 0.13)), '#fbf3df');
      }
      row((back.y + 1.1) / 2, back.z + 0.95, back.y + 1.1, 1.1, '#d8c49c');
      this._way(F, box);
      for (let k = 0; k < width / 4; k++) box('concrete', (k + 0.5) * 4 - width / 2, back.y + 1.4, back.z + 0.95, 1.9, 0.62, 1.1, '#d8c49c');
      if (named) this._cloth('مدينتنا', 19, 4.4, F.clone().multiply(mat(0, back.y + 2.5, back.z + 0.2, 1, 1, 1, 0, Math.PI)));
      // the slanted cheeks at both ends
      const slope = new THREE.Shape([[-0.75, 0], [-0.75, 2.1], [mid.z + 0.4, mid.y + 1], [ROWS[HALFWAY].z, ROWS[HALFWAY].y + 1], [back.z + 1.5, back.y + 1.1], [back.z + 1.5, 0]].map(([a, b]) => new THREE.Vector2(a, b)));
      const cheek = new THREE.ExtrudeGeometry(slope, { depth: 0.5, bevelEnabled: false }).rotateY(-Math.PI / 2);
      for (const s of [-1, 1]) this.add('stone', cheek, F.clone().multiply(mat((s * width) / 2 + 0.25, 0, 0)), '#e2d1ab');
      this.seats += at.length;
      this.many(seat, this.seat, at, color, false);
    }
  }

  // the way through a stand: smooth walls with warm lamps, a paved floor and a frame at both ends
  _way(F, box) {
    const { half, h } = WAY;
    const [z0, z1] = [ROWS[6].z - 0.44, BACK];
    for (const s of [-1, 1]) {
      box('white', s * (half - 0.06), h / 2, (z0 + z1) / 2, 0.12, h, z1 - z0, '#f1e6cd');
      box('gold', s * (half - 0.14), 1.25, (z0 + z1) / 2, 0.05, 0.1, z1 - z0, '#cfa556');
      // beside the open part in front, with the opening from the stairs to the first row
      box('white', s * (half + 0.15), 1.6, (z0 + STAIR.top) / 2, 0.36, 3.2, z0 - STAIR.top, '#f1e6cd');
      box('white', s * (half + 0.15), 1.05, -0.6, 0.36, 2.1, 0.3, '#f1e6cd');
      const steps = 7;
      const [wide, deep] = [STAIR.out - STAIR.in + 0.1, (STAIR.low - STAIR.top) / steps];
      for (let k = 0; k < steps; k++) {
        const up = 0.11 + ((k + 1) / steps) * (ROWS[0].y - 0.11);
        box('concrete', s * (STAIR.in + wide / 2), up / 2, STAIR.low - (k + 0.5) * deep, wide, up, deep, k % 2 ? '#e4d6b8' : '#d8c8a6');
      }
      box('concrete', s * (STAIR.in + wide / 2), ROWS[0].y / 2, (STAIR.top - 0.45) / 2, wide, ROWS[0].y, STAIR.top + 0.45, '#e4d6b8');
      box('white', s * (STAIR.in + wide / 2), 1.05, -0.6, wide, 2.1, 0.3, '#f1e6cd');
      const slope = Math.atan2(ROWS[0].y - 0.11, STAIR.low - STAIR.top);
      box('gold', s * (STAIR.in - 0.02), ROWS[0].y + 0.85, 0, 0.07, 0.07, 0.9, '#cfa556');
      this.add('gold', G.box, F.clone().multiply(mat(s * (STAIR.in - 0.02), (ROWS[0].y + 0.11) / 2 + 0.85, (STAIR.low + STAIR.top) / 2, 0.07, 0.07, Math.hypot(STAIR.low - STAIR.top, 1.2), slope)), '#cfa556');
      for (const [z, y] of [[STAIR.low - 0.1, 0.1], [STAIR.top, ROWS[0].y]]) box('gold', s * (STAIR.in - 0.02), y + 0.42, z, 0.07, 0.86, 0.07, '#cfa556');
      for (const z of [z0, z1]) box('white', s * (half + 0.2), h / 2, z, 0.6, h, 0.5, '#fbf3df');
      for (let z = z0 + 2.2; z < z1; z += 4) box('lamp', s * (half - 0.2), 2.7, z, 0.16, 0.5, 0.3, '#ffb65c');
    }
    box('white', 0, h - 0.04, (z0 + z1) / 2, half * 2, 0.08, z1 - z0, '#f1e6cd');
    for (const z of [z0, z1]) box('white', 0, h + 0.2, z, half * 2 + 1, 0.6, 0.5, '#fbf3df'), box('gold', 0, h + 0.55, z, half * 2 + 1.2, 0.12, 0.56, '#cfa556');
    box('paving', 0, 0.06, (z1 - 1.6) / 2, half * 2, 0.1, z1 + 2.4);
  }

  _wall() {
    const N = 64; // ribs each way
    const TURN = 1.5; // how many places a rib moves aside on its way up
    const cut = LIGHT ? 6 : 12;
    for (let k = 0; k < N; k++)
      for (const way of [-1, 1]) {
        const pts = Array.from({ length: cut + 1 }, (_, i) => on(skin, k / N + (way * TURN * i) / cut / N, i / cut, 0.3));
        this.add('white', rib(pts, 0.5, 0.8));
      }
    // the golden lattice behind them; the light falls through
    this.add('lattice', sheet((u) => Array.from({ length: 9 }, (_, k) => {
      const [d, y] = skin(u, k / 8);
      return [d - 0.2, y];
    }), { n: 320 }));
    // some diamonds of the net are closed with white and golden shells, more and more towards the top
    const rng = mulberry32(21);
    for (let j = 1; j < TURN * 2; j++)
      for (let k = 0; k < N; k++) {
        const u = (k + (j % 2 ? 0.5 : 0)) / N;
        if (rng() > [0, 0.1, 0.42][j]) continue;
        const v = j / (TURN * 2);
        const q = 0.86;
        const c = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([a, b]) => on(skin, u + (a * q) / 2 / N, v + (b * q) / TURN / 2, 0.15).p);
        const mid = on(skin, u, v, 0.95).p; // a shallow pyramid catches the light on four sides
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 3].flatMap((e) => [...mid, ...c[(e + 1) % 4], ...c[e]]), 3));
        g.computeVertexNormals();
        const golden = rng() < 0.26;
        this.add(golden ? 'gold' : 'white', g, null, golden ? '#d9ac52' : '#f3eee2');
      }
    for (const [v, w] of [[0, 1.1], [1, 1.2]]) this.add('white', rib(Array.from({ length: 321 }, (_, k) => on(skin, k / 320, v)), w, w));
    // it stands on leaning columns
    for (let k = 0; k < N; k++) {
      const u = (k + 0.5) / N;
      if (fromAxis(u) < 0.016) continue;
      const foot = at(u, 0.6);
      FEET.push({ x: foot.x, z: foot.z });
      const out = new THREE.Vector3(Math.sin(foot.yaw), 0, Math.cos(foot.yaw));
      for (const s of [0, 1]) {
        const top = at((k + s) / N, 0);
        this.add('white', rib([{ p: new THREE.Vector3(foot.x, 0, foot.z), out }, { p: new THREE.Vector3(top.x, BASE, top.z), out }], 0.45, 0.45));
      }
    }
  }

  // four gates under pointed arches; the one in the west looks at the city and carries the name
  _gates() {
    for (const u of AXES) {
      const [r, up, deep] = [6.4, 6.4, 9];
      const M = put(u, 1.5, 0);
      this.add('white', archFrame(r, up, 1.6, deep), M);
      const edge = M.clone().multiply(mat(0, 0, deep / 2));
      this.add('gold', archFrame(r - 0.05, up, 0.4, 0.5), edge, '#cfa556');
      const front = M.clone().multiply(mat(0, 0, deep / 2 - 1.6));
      this.add('lattice', new THREE.ShapeGeometry(archPath(new THREE.Shape(), 0, 0, r, up - 4.4), 7), front.clone().multiply(mat(0, 4.4, 0)));
      this.add('wood', G.box, front.clone().multiply(mat(0, 4.35, 0.1, r * 2, 0.35, 0.4)), WOOD);
      // three doors, always open: two leaves each, folded back into the gate
      const leaf = (x, y, z, w, h, d, color) => this.add('wood', G.box, front.clone().multiply(mat(x, y, z, w, h, d)), color);
      for (const x of [-6.12, -2.05, 2.05, 6.12]) leaf(x, 2.15, 0.1, 0.56, 4.3, 0.4, WOOD);
      for (const k of [-1, 0, 1])
        for (const s of [-1, 1]) {
          const x = k * 4.1 + s * 1.74;
          leaf(x, 2.1, -0.9, 0.12, 4.1, 1.7, '#7a5130');
          for (const y of [0.9, 2.1, 3.3]) leaf(x - s * 0.08, y, -0.9, 0.06, 0.16, 1.6, '#50331c');
          for (const z of [-1.65, -0.9, -0.15]) leaf(x - s * 0.08, 2.1, z, 0.05, 4, 0.08, '#3d2614');
        }
      const name = { 0: 'البوابة الشرقية', 0.25: 'البوابة الجنوبية', 0.5: 'ملعب أحمد', 0.75: 'البوابة الشمالية' }[u];
      this._cloth(name, 12.4, 3.1, M.clone().multiply(mat(0, 7.6, deep / 2 + 0.45)));
      for (let k = 0; k < 2; k++) this.add('stone', G.box, put(u, 7 - k * 0.5, 0.18 + k * 0.16, r * 2 + 4 - k, 0.16, 2.2), STONE);
      for (const s of [-1, 1]) this._lantern(M.clone().multiply(mat(s * (r + 2.6), 0, deep / 2 + 0.4)), 3);
    }
  }
  // a wooden post with one warm lantern
  _lantern(M, h = 4) {
    if (h > 4) this.posts.push(M);
    this.add('wood', G.cyl, M.clone().multiply(mat(0, h / 2, 0, 0.09, h, 0.09)), WOOD);
    this.add('wood', G.cone, M.clone().multiply(mat(0, h + 0.55, 0, 0.3, 0.26, 0.3)), '#3a2a1c');
    this.add('lamp', G.box, M.clone().multiply(mat(0, h + 0.2, 0, 0.26, 0.42, 0.26)), '#ffb65c');
    const p = new THREE.Vector3().applyMatrix4(M);
    this.add('pool', new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2), mat(p.x, 0.32, p.z));
  }

  // a floodlight in each corner, on a stone tower like those of the city wall
  _masts() {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const [x, z] = [sx * (HX - 10), sz * (HZ - 10)];
        this.add('stone', new THREE.CylinderGeometry(2.6, 3, 20, 28), mat(x, 10, z), STONE);
        this.add('stone', new THREE.CylinderGeometry(3.1, 3.1, 0.6, 28), mat(x, 20.2, z), '#c5ab7e');
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          this.box('stone', x + Math.cos(a) * 2.7, 21, z + Math.sin(a) * 2.7, 0.7, 1, 0.9, STONE, -a);
        }
        const M = mat(x, 0, z, 1, 1, 1, 0, Math.atan2(-x, -z));
        for (const s of [-1, 1]) this.add('metal', G.cyl, M.clone().multiply(mat(s * 1.1, 24.5, 0, 0.12, 8.6, 0.12)), '#6d6a62');
        for (let k = 0; k < 4; k++) this.add('metal', G.box, M.clone().multiply(mat(0, 22 + k * 1.8, 0, 2.2, 0.1, 0.1)), '#6d6a62');
        const P = M.clone().multiply(mat(0, 29.4, 0.2, 1, 1, 1, 0.42));
        this.add('metal', G.box, P.clone().multiply(mat(0, 0, -0.15, 4.6, 2.5, 0.2)), '#4a4842');
        for (let a = 0; a < 4; a++) for (let b = 0; b < 2; b++) this.add('lamp', G.cyl, P.clone().multiply(mat((a - 1.5) * 1.1, (b - 0.5) * 1.1, 0.05, 0.4, 0.2, 0.4, Math.PI / 2)), '#fff0d2');
      }
  }

  _outside() {
    const trees = [];
    const palms = [];
    const rng = mulberry32(77);
    this.add('paving', flat(-1, 9, 0.14));
    this.add('stone', sheet(() => [[9.3, 0.04], [9.3, 0.24], [8.9, 0.24], [8.9, 0.04]], { sharp: true, up: true, n: 200 }), null, STONE);
    // the way round it and the car park: pressed earth, bays drawn with chalk
    this.add('earth', flat(9, LAST, 0.07));
    const crossing = (u, d) => {
      const p = at(u, d);
      return Math.abs(p.x) < 9 || Math.abs(p.z) < 9;
    };
    for (const d of [21.5, 35.5]) {
      const us = spaced(d, 2.9);
      for (const u of us) if (!crossing(u, d)) this.add('chalk', G.box, put(u + 0.5 / us.length, d, 0.1, 0.13, 0.02, 5), '#f6ecd6');
    }
    // its edge: a low row of rough stones
    const pebble = new THREE.IcosahedronGeometry(1, 1);
    for (const d of [18.2, LAST])
      for (const u of spaced(d, 2.4)) if (!crossing(u, d)) this.add('rock', pebble, put(u, d + rng() * 0.3, 0.16, 0.4 + rng() * 0.3, 0.26 + rng() * 0.14, 0.32 + rng() * 0.2), rng() < 0.5 ? STONE : '#c0a679');
    for (const u of spaced(28.5, 62)) if (!crossing(u, 28.5)) this._lantern(put(u, 28.5, 0.1), 4.4);

    // the road from the city gate, and three more that go on to the horizon
    const soft = (from, to, yaw) => {
      const g = new THREE.PlaneGeometry(to - from, 11, 60, 1).rotateX(-Math.PI / 2);
      const [a, p] = [g.attributes.uv, g.attributes.position];
      for (let k = 0; k < a.count; k++) {
        a.setXY(k, a.getX(k) * (to - from), a.getY(k) * 11);
        p.setZ(k, p.getZ(k) + Math.sin(p.getX(k) * 0.31 + p.getZ(k)) * 0.35); // no straight edge
      }
      this.add('earth', g, mat(0, 0, 0, 1, 1, 1, 0, yaw).multiply(mat((from + to) / 2, 0.09, 0)));
      // two tracks where the wheels run
      for (const z of [-1.15, 1.15]) this.add('earth', new THREE.PlaneGeometry(to - from, 0.85).rotateX(-Math.PI / 2), mat(0, 0, 0, 1, 1, 1, 0, yaw).multiply(mat((from + to) / 2, 0.11, z)), '#e2d9ca');
    };
    const GATE = STADIUM_POS.x - R - 3;
    soft(HX + 9, GATE, Math.PI);
    for (const [half, yaw] of [[HX, 0], [HZ, -Math.PI / 2], [HZ, Math.PI / 2]]) soft(half + 9, ROAD, yaw);
    for (let x = HX + 14; x < GATE - 4; x += 5) for (const s of [-1, 1]) this.add('rock', pebble, mat(-x, 0.16, s * 6.3, 0.5, 0.32, 0.4, 0, x), STONE);
    for (const s of [-1, 1]) {
      for (const x of [HX + 22, HX + 45]) this._lantern(mat(-x, 0.1, s * 7.4), 4.4);
      for (const x of [HX + 33]) palms.push(mat(-x, 0, s * 7.8, 1, 1.05, 1, 0, x * s));
      palms.push(mat(-HX - 13, 0, s * 13, 1.05, 1.15, 1.05, 0, s));
      trees.push(mat(-HX - 14, 0, s * 38, 1, 1, 1, 0, s), mat(HX + 14, 0, s * 44, 1.1, 1, 1.1, 0, s * 2));
      palms.push(mat(s * (HX + 26), 0, HZ + 18, 1, 1, 1, 0, 1), mat(s * (HX + 26), 0, -HZ - 18, 1, 0.9, 1, 0, 2));
    }
    const [tree, palm] = treeShapes();
    this.posts.push(...trees, ...palms);
    this.many(tree, this.leaf, trees);
    this.many(palm, this.leaf, palms);
  }

  // view = 1 while people look at the stadium: a clear sky with clouds instead of the city's evening haze
  setNight(t, view = 0) {
    this.view = view;
    this.glow.value = 0.04 + t * 0.96;
    this.m.pool.color.set('#ffab58').multiplyScalar(0.34 * t);
    this.m.pool.visible = t > 0.02;
    this.m.lamp.color.setScalar(THREE.MathUtils.lerp(0.85, 2.3, t));
    this.m.net.color.setScalar(THREE.MathUtils.lerp(0.9, 0.7, t));
    for (const c of this.cloths) c.emissiveIntensity = 0.3 * t;
    const step = Math.round(t * 4) + 10 * Math.round(this.view);
    if (step !== this.mirrored) {
      this.mirrored = step;
      this.stale = true;
    }
    for (const a of this.own) a.envMapIntensity = THREE.MathUtils.lerp(0.55, 0.8, t);
  }

  // before the picture is drawn: the sky that its surfaces mirror
  tick() {
    if (!this.stale) return;
    this.stale = false;
    const gen = new THREE.PMREMGenerator(this.renderer);
    const dome = new THREE.Scene();
    dome.add(new THREE.Mesh(this.sky.mesh.geometry, this.sky.mesh.material));
    const old = this.mirror;
    this.mirror = gen.fromScene(dome, 0, 1, 3000);
    for (const a of this.own) a.envMap = this.mirror.texture;
    old?.dispose();
    gen.dispose();
  }
}
