import * as THREE from 'three';
import { Batch } from './batch.js';
import { mat, R, SOUQ_Z } from './city.js';
import { G } from './mall.js';
import { mulberry32 } from './rng.js';
import { GOLD, texture } from './signs.js';
import { archFrame, khatam, paint, pane } from './landmark.js';
import { LIGHT } from './quality.js';

// The big stadium (ملعب مدينتنا), outside the eastern gate: a full-size pitch, two tiers of seats under a ring roof,
// a white net of ribs over golden star lattices, a boulevard from the city gate, a ring road and curved car parks.
// It has finer materials than the houses: they mirror the sky, and at night the bowl is lit without extra lamps.
//
// Everything follows one closed line, the edge of the lowest row of seats. A place is (u, d): u = 0..1 along that
// line (0 east, 0.25 south, 0.5 west towards the city, 0.75 north) and d = metres outwards from it.
const HX = 43; // half of the line's width and length
const HZ = 61;
const LAST = 111; // where the car parks end
export const STADIUM_POS = { x: R + 12 + HX + LAST, z: SOUQ_Z };
const ROAD = 560; // the roads to the horizon end this far from the middle
// ground kept free of dunes and palms
export const STADIUM_GROUNDS = [
  { x0: R, x1: STADIUM_POS.x + HX + LAST + 4, z0: SOUQ_Z - HZ - LAST - 4, z1: SOUQ_Z + HZ + LAST + 4 },
  { x0: STADIUM_POS.x, x1: STADIUM_POS.x + ROAD, z0: SOUQ_Z - 12, z1: SOUQ_Z + 12 },
  { x0: STADIUM_POS.x - 12, x1: STADIUM_POS.x + 12, z0: SOUQ_Z - ROAD, z1: SOUQ_Z + ROAD },
];
export const nearStadium = (x) => x > R + 20;

// ---- The line -----------------------------------------------------------------------------------------------------
const STEPS = 4096;
const line = (() => {
  const raw = [];
  const n = 2 / 3.3;
  const M = STEPS * 4;
  const at = (a) => [HX * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** n, HZ * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** n];
  let len = 0;
  for (let k = 0; k <= M; k++) {
    const p = at((k / M) * Math.PI * 2);
    if (k) len += Math.hypot(p[0] - raw[k - 1][0], p[1] - raw[k - 1][1]);
    raw.push([...p, len]);
  }
  const out = [];
  let j = 0;
  for (let k = 0; k < STEPS; k++) {
    const want = (k / STEPS) * len;
    while (raw[j + 1][2] < want) j++;
    const t = (want - raw[j][2]) / (raw[j + 1][2] - raw[j][2] || 1);
    out.push({ x: raw[j][0] + (raw[j + 1][0] - raw[j][0]) * t, z: raw[j][1] + (raw[j + 1][1] - raw[j][1]) * t });
  }
  for (let k = 0; k < STEPS; k++) {
    const [a, b] = [out[(k + STEPS - 6) % STEPS], out[(k + 6) % STEPS]];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    out[k].nx = (b.z - a.z) / l;
    out[k].nz = -(b.x - a.x) / l;
  }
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
// the top edge waves: high over the long sides, low behind the goals
const topAt = (u) => 37 + 4.5 * Math.cos(u * Math.PI * 4);
const BASE = 5.2; // the skin floats over an open colonnade
const skin = (u, v) => bez([[37.5, BASE], [47, 9], [52, topAt(u) * 0.72], [41.5, topAt(u)]], v);
const roof = (u, v) => bez([[41.5, topAt(u)], [35, topAt(u) + 4.6], [18, topAt(u) + 1.4], [4, topAt(u) - 3.4]], v);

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
  if (surface === skin ? out.x * Math.sin(o.yaw) + out.z * Math.cos(o.yaw) < 0 : out.y < 0) out.negate();
  return { p: p.addScaledVector(out, lift), out };
}

// ---- The seats ----------------------------------------------------------------------------------------------------
const LOW = Array.from({ length: 15 }, (_, k) => ({ d: 0.5 + k * 0.86, y: 1.3 + k * 0.4 + k * k * 0.004 }));
const HIGH = Array.from({ length: 25 }, (_, k) => ({ d: 14.6 + k * 0.82, y: 12.2 + k * 0.6 + k * k * 0.006 }));
const AISLE = 1 / 56;
const DOOR = 1 / 28; // the doors into the upper tier
const SEATS = ['#0b625e', '#11766f', '#fff6e2', '#d0692c', '#7d2436'].map((c) => new THREE.Color(c));
const writing = (() => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [104, 25];
  const x = c.getContext('2d', { willReadFrequently: true });
  return { c, x };
})();
function write(text) {
  const { c, x } = writing;
  x.fillStyle = '#000';
  x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.direction = 'rtl';
  x.font = '900 29px Cairo, sans-serif';
  x.setTransform(1.3, 0, 0, 1, c.width / 2, c.height / 2 - 1);
  x.fillText(text, 0, 0);
  x.setTransform(1, 0, 0, 1, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  return (col, row) => col >= 0 && row >= 0 && col < c.width && row < c.height && d[(Math.floor(row) * c.width + Math.floor(col)) * 4] > 110;
}
const zigzag = (t) => Math.abs((((t % 1) + 1) % 1) * 2 - 1);
function seatColor(u, row, high, letters) {
  if (high) {
    for (const a of [0, 0.5]) {
      const col = (((u - a + 1.5) % 1) - 0.5) * (line.len / 0.62) + writing.c.width / 2;
      if (col > -6 && col < writing.c.width + 6) return letters(col, HIGH.length - 1 - row) ? SEATS[2] : SEATS[0];
    }
    const k = row + zigzag(u * 42) * 7;
    return k > 24 ? SEATS[4] : k > 21.5 ? SEATS[2] : k > 17.5 ? SEATS[3] : k > 16 ? SEATS[2] : SEATS[row % 7 < 4 ? 0 : 1];
  }
  const k = row + zigzag(u * 42) * 5;
  return k < 5 ? SEATS[4] : k < 6.5 ? SEATS[2] : k < 9 ? SEATS[3] : k < 10.2 ? SEATS[2] : SEATS[0];
}
const seatGeometry = () => {
  const b = new Batch();
  b.add('s', G.box, mat(0, 0.42, 0, 0.45, 0.07, 0.4));
  b.add('s', G.box, mat(0, 0.66, 0.2, 0.45, 0.46, 0.06, 0.16));
  return b.build({}).s.geometry.deleteAttribute('uv').deleteAttribute('color');
};

// ---- Pictures ------------------------------------------------------------------------------------------------------
const K = LIGHT ? 0.5 : 1;
const speckle = (x, w, h, n, light, dark, size = 1.6) => {
  const rng = mulberry32(5);
  for (let k = 0; k < n; k++) {
    x.fillStyle = rng() < 0.5 ? light : dark;
    x.fillRect(rng() * w, rng() * h, size + rng() * size, size + rng() * size);
  }
};
const FIELD = [80, 118]; // the grass, with a border around the 68 x 105 m pitch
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
  x.fillStyle = '#e9dcc3';
  x.fillRect(0, 0, W, W);
  x.strokeStyle = 'rgba(120,95,65,0.35)';
  x.lineWidth = 2 * K;
  for (let k = 0; k <= 8; k++) for (const [a, b, c, d] of [[k, 0, k, 8], [0, k, 8, k]]) x.beginPath(), x.moveTo((a * W) / 8, (b * W) / 8), x.lineTo((c * W) / 8, (d * W) / 8), x.stroke();
  khatam(x, W / 2, W / 2, W * 0.34, '#c98f62', '#8c5a38', 5 * K);
  khatam(x, W / 2, W / 2, W * 0.26, '#f4ead5', '#8c5a38', 3 * K);
  khatam(x, W / 2, W / 2, W * 0.13, '#2f8f86', '#1c5c56', 3 * K);
  for (const [a, b] of [[0, 0], [W, 0], [0, W], [W, W]]) khatam(x, a, b, W * 0.13, '#b9743f', '#8c5a38', 3 * K);
  speckle(x, W, W, 9000, 'rgba(255,255,255,0.10)', 'rgba(90,60,30,0.07)', 3);
});
const asphaltPicture = () => paint([512, 512], (x, W) => {
  x.fillStyle = '#4b4c50';
  x.fillRect(0, 0, W, W);
  speckle(x, W, W, 24000, 'rgba(205,205,210,0.13)', 'rgba(0,0,0,0.20)', 1.4);
});
const concretePicture = () => paint([512, 512], (x, W) => {
  x.fillStyle = '#e8e4da';
  x.fillRect(0, 0, W, W);
  speckle(x, W, W, 9000, 'rgba(255,255,255,0.22)', 'rgba(90,85,75,0.09)', 2);
});
// letters that shine: a band to repeat, a sign or a big screen
function letters(w, h, draw) {
  return paint([w, h], (x) => {
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.direction = 'rtl';
    draw(x);
  });
}
const bandPicture = (bg, ink) => letters(2048, 128, (x) => {
  x.fillStyle = bg;
  x.fillRect(0, 0, 2048, 128);
  x.font = '900 92px Cairo, sans-serif';
  for (let k = 0; k < 4; k++) {
    x.fillStyle = k % 2 ? '#ffffff' : ink;
    if (k % 2) {
      x.font = '700 66px Cairo, sans-serif';
      x.fillText('\u2066@madinatna.city\u2069', 256 + k * 512, 64);
      x.font = '900 92px Cairo, sans-serif';
    } else x.fillText('مدينتنا', 256 + k * 512, 58);
    khatam(x, k * 512, 64, 30, ink);
  }
  khatam(x, 2048, 64, 30, ink);
});
const screenPicture = () => letters(1600, 720, (x) => {
  const g = x.createLinearGradient(0, 0, 1600, 720);
  g.addColorStop(0, '#0b4a47');
  g.addColorStop(1, '#3a1230');
  x.fillStyle = g;
  x.fillRect(0, 0, 1600, 720);
  for (let a = 0; a <= 1600; a += 160) for (let b = 0; b <= 720; b += 144) khatam(x, a, b, 62, null, 'rgba(255,214,130,0.16)', 3);
  x.fillStyle = '#ffe2a0';
  x.font = '900 290px Cairo, sans-serif';
  x.fillText('مدينتنا', 800, 290);
  x.fillStyle = '#ffffff';
  x.font = '700 104px Cairo, sans-serif';
  x.fillText('أهلاً بكم في ملعب المدينة', 800, 555);
});
const signPicture = (text) => letters(1024, 256, (x) => {
  x.font = '700 168px "Reem Kufi", Cairo, sans-serif';
  x.fillStyle = '#ffe6ad';
  x.shadowColor = 'rgba(255,190,90,0.9)';
  x.shadowBlur = 22;
  x.fillText(text, 512, 128);
});

// ---- Cars and trees ------------------------------------------------------------------------------------------------
function carShapes() {
  const side = (pts, width) => {
    const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
    return new THREE.ExtrudeGeometry(s, { depth: width - 0.16, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2, curveSegments: 4 }).translate(0, 0, -(width - 0.16) / 2).rotateY(-Math.PI / 2);
  };
  const b = new Batch();
  b.add('body', side([[-2.05, 0.42], [-2.1, 0.8], [-1.9, 0.98], [-1.2, 1.02], [0.75, 1.0], [1.85, 0.84], [2.08, 0.66], [2.08, 0.4], [1.75, 0.3], [-1.8, 0.3]], 1.78));
  b.add('body', side([[-1.12, 1.42], [-0.95, 1.5], [0.1, 1.5], [0.28, 1.43]], 1.36));
  b.add('trim', side([[-1.78, 0.98], [-1.12, 1.42], [0.22, 1.44], [1.0, 0.98]], 1.5), null, '#0d1319');
  const tyre = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 16).rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(0.21, 0.21, 0.26, 10).rotateZ(Math.PI / 2);
  for (const sx of [-1, 1]) {
    for (const z of [-1.28, 1.32]) {
      b.add('trim', tyre, mat(sx * 0.82, 0.34, z), '#121212');
      b.add('trim', rim, mat(sx * 0.83, 0.34, z), '#b9bec4');
    }
    b.add('trim', G.box, mat(sx * 0.62, 0.72, 2.09, 0.4, 0.13, 0.12), '#f4f7ff');
    b.add('trim', G.box, mat(sx * 0.66, 0.82, -2.11, 0.36, 0.12, 0.1), '#b01818');
  }
  b.add('trim', G.box, mat(0, 0.44, 2.12, 1.2, 0.16, 0.08), '#15181b');
  const m = b.build({});
  return [m.body.geometry, m.trim.geometry];
}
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
export class Stadium {
  constructor(scene, renderer, sky) {
    this.scene = scene;
    this.renderer = renderer;
    this.sky = sky;
    this.group = new THREE.Group();
    this.group.position.set(STADIUM_POS.x, 0, STADIUM_POS.z);
    scene.add(this.group);
    this.glow = { value: 0 };
    this._materials();
    this.batch = new Batch();
    this._field();
    this._bowl();
    this._shell();
    this._gates();
    this._outside();
    const shadows = ['white', 'concrete', 'gold', 'metal', 'green'];
    for (const m of Object.values(this.batch.build(this.m, { shadows }))) {
      m.receiveShadow = !['lamp', 'line', 'pool'].includes(Object.keys(this.m).find((k) => this.m[k] === m.material));
      this.group.add(m);
    }
    this.setNight(0);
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
    this.m = {
      white: own(new THREE.MeshPhysicalMaterial({ vertexColors: true, color: '#fbfaf6', roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.25 }), 0.85, true),
      membrane: std({ color: '#fdfcf8', roughness: 0.55, side: THREE.DoubleSide }, 0.3),
      concrete: std({ map: pic(concretePicture(), 4), roughness: 0.85, side: THREE.DoubleSide }, 0.62),
      metal: std({ roughness: 0.38, metalness: 0.75, side: THREE.DoubleSide }, 0.25),
      gold: std({ roughness: 0.3, metalness: 0.9 }, 0.8, true),
      lattice: std({ map: pic(latticePicture(), 2.6), color: '#f2dcae', roughness: 0.4, metalness: 0.35, transparent: true, side: THREE.DoubleSide }, 0.7, true),
      glass: new THREE.MeshPhysicalMaterial({ vertexColors: true, color: '#31566a', roughness: 0.08, metalness: 0.55, clearcoat: 1, side: THREE.DoubleSide, emissive: '#ffb65a', emissiveIntensity: 0 }),
      clear: std({ color: '#d8eef5', roughness: 0.12, transparent: true, opacity: 0.38, side: THREE.DoubleSide }, 0.1),
      grass: std({ map: grassPicture(), roughness: 0.95 }, 0.95),
      turf: std({ roughness: 1 }, 0.55),
      green: std({ roughness: 0.95 }),
      paving: std({ map: pic(pavingPicture(), 6), roughness: 0.72 }, 0.18),
      asphalt: std({ map: pic(asphaltPicture(), 5), roughness: 0.9 }, 0.06),
      line: std({ roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 0.2),
      water: std({ roughness: 0.05, metalness: 0.35 }, 0.25),
      lamp: new THREE.MeshBasicMaterial({ vertexColors: true }),
      street: new THREE.MeshBasicMaterial({ vertexColors: true }),
      band: new THREE.MeshBasicMaterial({ map: pic(bandPicture('#07211f', '#ffcf6b'), 22, 1.15), side: THREE.DoubleSide }),
      boards: new THREE.MeshBasicMaterial({ map: bandPicture('#0b3a37', '#ffcf6b') }),
      pool: new THREE.MeshBasicMaterial({ map: paint([128, 128], (x) => {
        const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.35, '#7a7a7a');
        g.addColorStop(1, '#000000');
        x.fillStyle = g;
        x.fillRect(0, 0, 128, 128);
      }, false), color: '#000000', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }),
      net: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, wireframe: true }),
    };
    this.seat = std({ vertexColors: false, roughness: 0.45, side: THREE.DoubleSide }, 0.8);
    this.leaf = std({ roughness: 0.85, side: THREE.DoubleSide }, 0.07);
    this.paintwork = new THREE.MeshPhysicalMaterial({ roughness: 0.32, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 });
    this.trim = std({ roughness: 0.18, metalness: 0.2 });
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
    this.group.add(m);
  }

  _field() {
    this.add('turf', flat(-60, 0.4, 0.04, { n: 160 }), null, '#2f6b2c');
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
        this.box('white', x + 0.24, 1.42, z, 0.46, 0.32, 0.03, '#c5392b');
      }
      // the boards behind the goals and along the pitch
      this._board(0, s * 57.5, 60, s > 0 ? Math.PI : 0);
      this._board(s * 38.6, 0, 98, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    }
    // the benches of the teams, on the city's side
    for (const z of [-14, 14]) {
      const roof = new THREE.CylinderGeometry(2.1, 2.1, 9, 16, 1, true, Math.PI * 0.98, Math.PI * 0.56).rotateX(Math.PI / 2);
      this.add('glass', roof, mat(-40.6, 0.25, z, 1, 1, 1, 0, 0, -Math.PI / 2));
      for (let k = 0; k < 11; k++) {
        this.box('concrete', -40.9, 0.62, z - 4 + k * 0.8, 0.55, 0.12, 0.6, '#7d2436');
        this.box('concrete', -41.2, 1.0, z - 4 + k * 0.8, 0.12, 0.8, 0.6, '#7d2436');
      }
    }
  }
  _board(x, z, w, yaw) {
    const g = new THREE.PlaneGeometry(w, 1);
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * Math.round(w / 16));
    this.add('boards', g, mat(x, 0.65, z, 1, 1, 1, 0, yaw).multiply(mat(0, 0, 0.09)));
    this.box('metal', x, 0.62, z, w + 0.1, 1.08, 0.14, '#1b2226', yaw);
  }

  _bowl() {
    const steps = (rows) => {
      const p = [];
      rows.forEach(({ d, y }, k) => {
        const next = rows[k + 1] || { d: d + 1.1, y };
        p.push([d - 0.45, y], [next.d - 0.45, y]);
      });
      return p;
    };
    const cement = (points, color = '#a3a7a6', o = {}) => this.add('concrete', sheet(() => points, { sharp: true, n: 220, ...o }), null, color);
    const low = steps(LOW);
    const high = steps(HIGH);
    const [lowTop, highTop] = [low[low.length - 1], high[high.length - 1]];
    cement([[-0.45, 0], [0.05, LOW[0].y + 0.9], [0.2, LOW[0].y + 0.9], [0.2, LOW[0].y], ...low.slice(1)]);
    // boxes behind glass between the two tiers
    cement([lowTop, [lowTop[0] + 1.6, lowTop[1]]]);
    this.add('glass', sheet(() => [[lowTop[0] + 1.6, lowTop[1]], [lowTop[0] + 1.6, 11]], { n: 220 }));
    for (const u of spaced(14, 4.4)) this.add('white', G.box, put(u, lowTop[0] + 1.5, 9.2, 0.28, 4, 0.3), '#f4efe2');
    const lip = high[0][0] - 0.7;
    cement([[lowTop[0] + 1.6, 10.6], [lip, 10.6], [lip, HIGH[0].y + 0.75], [lip + 0.15, HIGH[0].y + 0.75], [lip + 0.15, HIGH[0].y], ...high], '#b4b7b5');
    this.add('band', sheet(() => [[lip - 0.06, 10.75], [lip - 0.06, 11.9]], { n: 220 }));
    // the wall at the very top
    cement([highTop, [highTop[0], highTop[1] + 3.2], [highTop[0] + 0.3, highTop[1] + 3.2], [highTop[0] + 0.3, 5]], '#f1ead9');

    // the doors into the upper tier
    const doors = Array.from({ length: Math.round(1 / DOOR) }, (_, k) => (k + 0.5) * DOOR);
    const doorRows = [4, 8];
    for (const u of doors) {
      const [a, b] = [HIGH[doorRows[0]], HIGH[doorRows[1]]];
      const y = a.y;
      this.add('concrete', G.box, put(u, a.d - 0.35, y + 1.35, 2.9, 2.7, 0.25), '#fffaf0');
      this.add('concrete', G.box, put(u, (a.d + b.d) / 2, y + 2.6, 2.9, 0.2, b.d - a.d + 0.9), '#fffaf0');
      this.add('concrete', G.box, put(u, a.d - 0.5, y + 1.1, 1.7, 2.2, 0.08), '#26313a');
    }

    // aisles with lighter steps, and the seats between them
    const letters = write('مدينتنا');
    const sectors = Array.from({ length: LIGHT ? 1 : 14 }, () => ({ at: [], color: [] }));
    for (const [rows, isHigh] of [[LOW, false], [HIGH, true]])
      rows.forEach(({ d, y }, row) => {
        if (LIGHT) {
          for (const u of spaced(d, 2.1)) sectors[0].at.push(put(u, d, y, 4.4, 1, 1)), sectors[0].color.push(seatColor(u, row, isHigh, letters));
          return;
        }
        const wide = 0.72 / line.len / (1 + d / 95); // half an aisle
        for (const u of spaced(d, 0.53)) {
          const a = Math.abs((((u / AISLE + 0.5) % 1) + 1) % 1 - 0.5) * AISLE;
          if (a < wide) continue;
          if (isHigh && row >= doorRows[0] - 1 && row <= doorRows[1] && Math.min(...doors.map((q) => Math.abs(q - u))) < 1.75 / line.len / (1 + d / 95)) continue;
          const s = sectors[Math.floor(u * sectors.length)];
          s.at.push(put(u, d, y));
          s.color.push(seatColor(u, row, isHigh, letters));
        }
        for (let k = 0; k < 1 / AISLE; k++) this.add('concrete', G.box, put(k * AISLE, d - 0.02, y + 0.1, 1.05, 0.2, 0.42), '#dcdcd6');
      });
    this.seats = sectors.reduce((n, s) => n + s.at.length, 0);
    const seat = seatGeometry();
    for (const s of sectors) this.many(seat, this.seat, s.at, s.color, false);
    if (!LIGHT) for (const [d, y] of [[lip + 0.08, HIGH[0].y + 1.05], [0.12, LOW[0].y + 1.2]]) this.add('metal', sheet(() => [[d, y], [d, y + 0.06]], { n: 220 }), null, '#e8ecee');
  }

  _shell() {
    const N = 72; // ribs each way
    const TURN = 3; // how many places a rib moves aside on its way up
    const cut = LIGHT ? 9 : 18;
    for (let k = 0; k < N; k++)
      for (const way of [-1, 1]) {
        const pts = Array.from({ length: cut + 1 }, (_, i) => on(skin, k / N + (way * TURN * i) / cut / N, i / cut, 0.35));
        this.add('white', rib(pts, 0.62, 1.05));
      }
    // golden lattice behind the ribs and glass behind that
    const lift = (dx) => (u) => Array.from({ length: 15 }, (_, k) => {
      const [d, y] = skin(u, k / 14);
      return [d - dx, y];
    });
    this.add('lattice', sheet(lift(0.25), { n: 288 }));
    this.add('glass', sheet(lift(2.1), { n: 216 }));
    // some diamonds of the net are closed with white and golden shells, more and more towards the top
    const rng = mulberry32(21);
    for (let j = 1; j <= TURN * 2 - 1; j++)
      for (let k = 0; k < N; k++) {
        const u = (k + (j % 2 ? 0.5 : 0)) / N;
        if (rng() > [0, 0.05, 0.12, 0.34, 0.62, 0.94][j]) continue;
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
    // the rings at the foot and the top of the skin
    const ring = (surface, v, w, h, key = 'white', color = '#ffffff', n = 220) => this.add(key, rib(Array.from({ length: n + 1 }, (_, k) => on(surface, k / n, v)), w, h), null, color);
    ring(skin, 0, 1.5, 1.5);
    ring(skin, 1, 1.6, 1.6);
    this.add('concrete', sheet(() => [[37.5, BASE - 0.2], [32, BASE - 0.2]], { n: 200 }), null, '#f4ecd9');
    this.add('street', sheet(() => [[36.4, BASE - 0.32], [35.9, BASE - 0.32]], { n: 200 }), null, '#ffd591');

    // the roof: cloth between radial beams, clear towards the pitch
    const BAYS_ = 56;
    const cloth = (a, b) => (u) => Array.from({ length: 11 }, (_, k) => {
      const t = a + ((b - a) * k) / 10;
      const [d, y] = roof(u, t);
      return [d, y - 0.15 + 0.95 * Math.abs(Math.sin(u * Math.PI * BAYS_)) * Math.sin(Math.PI * Math.min(1, t * 1.02))];
    });
    this.add('membrane', sheet(cloth(0, 0.8), { n: BAYS_ * (LIGHT ? 4 : 8) }));
    this.add('clear', sheet(cloth(0.8, 1), { n: BAYS_ * 4 }));
    for (let k = 0; k < BAYS_; k++) {
      const u = k / BAYS_;
      const pts = Array.from({ length: 13 }, (_, i) => on(roof, u, i / 12, 0.1));
      this.add('white', rib(pts, 0.42, 1.0));
      // the truss under the beam
      const low = Array.from({ length: 13 }, (_, i) => on(roof, u, i / 12, -0.5 - 2.3 * Math.sin((Math.PI * i) / 12)));
      this.add('metal', rib(low, 0.2, 0.2), null, '#eef1f2');
      for (let i = 1; i < 12; i++) this.add('metal', rib([pts[i], { p: low[i + (i % 2 ? 0 : 1)].p, out: at3(u) }], 0.13, 0.13), null, '#eef1f2');
    }
    ring(roof, 1, 0.9, 1.7);
    ring(roof, 0.8, 0.5, 0.6, 'metal', '#eef1f2');
    // floodlights all along the inner edge
    for (const u of spaced(4, 3.3)) {
      const y = topAt(u) - 4.7;
      this.add('metal', G.box, put(u, 4.7, y, 2.3, 0.75, 0.3, 0.75), '#2a3136');
      this.add('lamp', G.box, put(u, 4.55, y - 0.1, 2.1, 0.58, 0.16, 0.75), '#fdfdff');
    }
    this.add('lamp', sheet((u) => [[3.4, topAt(u) - 3.1], [3.4, topAt(u) - 2.85]], { n: 220 }), null, '#ffd98a');
    // two big screens behind the goals
    const face = new THREE.MeshBasicMaterial({ map: screenPicture(), color: new THREE.Color(0.95, 0.95, 0.95) });
    for (const u of [0.25, 0.75]) {
      const M = put(u, 7.5, topAt(u) - 10.6, 1, 1, 1, -0.12);
      this.add('metal', G.box, M.clone().multiply(mat(0, 0, 0.5, 21.4, 10, 0.9)), '#14191c');
      const s = new THREE.Mesh(new THREE.PlaneGeometry(20.4, 9.2).rotateY(Math.PI), face);
      s.applyMatrix4(M);
      this.group.add(s);
      for (const x of [-7, 7]) this.add('metal', G.box, M.clone().multiply(mat(x, 6.6, 0.4, 0.3, 4.4, 0.3)), '#e6eaec');
    }
    // the glass hall behind the colonnade, and the leaning columns
    this.add('glass', sheet(() => [[33.4, 0.1], [33.4, BASE]], { n: 200 }), null, '#e8f4f6');
    for (const u of spaced(33.4, 3.4)) this.add('white', G.box, put(u, 33.5, BASE / 2, 0.14, BASE, 0.18));
    for (let k = 0; k < N; k++) {
      if (fromAxis((k + 0.5) / N) < 0.02) continue;
      const foot = at((k + 0.5) / N, 39.2);
      for (const s of [0, 1]) {
        const top = at((k + s) / N, 37.7);
        const [p, q] = [new THREE.Vector3(foot.x, 0, foot.z), new THREE.Vector3(top.x, BASE, top.z)];
        this.add('white', rib([{ p, out: at3((k + 0.5) / N) }, { p: q, out: at3((k + 0.5) / N) }], 0.55, 0.55));
      }
    }
  }

  // four gates under pointed arches; the one in the west looks at the city and carries the name
  _gates() {
    for (const u of AXES) {
      const main = u === 0.5 || u === 0;
      const [r, up] = main ? [8.5, 9] : [6, 6.5];
      const M = put(u, main ? 47 : 44, 0);
      const deep = main ? 15 : 12;
      this.add('white', archFrame(r, up, 1.9, deep), M);
      const edge = M.clone().multiply(mat(0, 0, deep / 2));
      this.add('gold', archFrame(r - 0.05, up, 0.45, 0.7), edge, '#d9ac52');
      this.add('gold', archFrame(r + 1.55, up, 0.45, 0.7), edge, '#d9ac52');
      const front = M.clone().multiply(mat(0, 0, deep / 2 - 2.2));
      this.add('glass', pane(r, up), front);
      this.add('lattice', pane(r, up), front.clone().multiply(mat(0, 0, 0.25)));
      const [w, y] = main ? [13.5, 9.6] : [9.5, 7];
      this.add('white', G.box, front.clone().multiply(mat(0, y, 0.7, r * 2, w / 4 + 0.7, 0.6)), '#0f4a45');
      for (const s of [-1, 1]) this.add('gold', G.box, front.clone().multiply(mat(0, y + s * (w / 8 + 0.42), 0.75, r * 2, 0.16, 0.8)), '#d9ac52');
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: signPicture(main ? 'ملعب مدينتنا' : u === 0.25 ? 'البوابة الجنوبية' : 'البوابة الشمالية'), transparent: true }));
      sign.applyMatrix4(front.clone().multiply(mat(0, y, 1.08)));
      this.group.add(sign);
      for (let k = -2; k <= 2; k++) this.add('glass', G.box, front.clone().multiply(mat(k * r * 0.36, 1.9, 0.4, r * 0.28, 3.6, 0.1)), '#cfe4ea');
      for (let k = 0; k < 3; k++) this.add('concrete', G.box, put(u, (main ? 55.5 : 51) - k * 0.5, 0.2 + k * 0.17, r * 2 + 6 - k, 0.17, 2.4), '#fff6e4');
    }
  }

  _outside() {
    const strip = (x0, x1, z0, z1, y, key, color) => {
      const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
      const a = g.attributes.uv;
      for (let k = 0; k < a.count; k++) a.setXY(k, a.getX(k) * (x1 - x0), a.getY(k) * (z1 - z0));
      this.add(key, g, mat((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, 1, z1 - z0), color);
    };
    const lamps = [];
    const trees = [];
    const palms = [];
    const rng = mulberry32(77);
    const EDGE = HX + LAST; // the outer edge on the city's side is at x = -EDGE

    // plaza, ring road, verge, car parks
    this.add('paving', flat(30, 62, 0.16));
    this.add('asphalt', flat(61.5, 71.5, 0.1));
    for (const d of [62, 71.4]) this.add('concrete', sheet(() => [[d + 0.18, 0.05], [d + 0.18, 0.3], [d - 0.18, 0.3], [d - 0.18, 0.05]], { sharp: true, n: 260 }), null, '#ffffff');
    const crossing = (u, d) => {
      const p = at(u, d);
      return Math.abs(p.x) < 9 || Math.abs(p.z) < (p.x < 0 ? 14 : 9);
    };
    const dashes = (d, long, step, wide) => {
      for (const u of spaced(d, step)) this.add('line', G.box, put(u, d, 0.13, long, 0.04, wide), '#f4f2ea');
    };
    dashes(66.7, 2.6, 6, 0.16);
    this.add('asphalt', flat(71.4, LAST, 0.08));
    const arcs = AXES.map((a) => {
      // from one crossing road to the next, for the green strips
      let from = a;
      while (crossing(from, 90)) from += 0.0005;
      let to = a + 0.25;
      while (crossing(to, 90)) to -= 0.0005;
      return [from, to];
    });
    for (const [from, to] of arcs)
      for (const [d0, d1] of [[71.6, 74.6], [91.6, 92.8], [109.3, LAST]]) {
        this.add('green', sheet(() => [[d1, 0.05], [d1, 0.34], [d0, 0.34], [d0, 0.05]], { sharp: true, up: true, n: 60, from, to }), null, '#5c8f3d');
        this.add('concrete', sheet(() => [[d1 + 0.16, 0.05], [d1 + 0.16, 0.28], [d1, 0.28]], { sharp: true, n: 60, from, to }));
        this.add('concrete', sheet(() => [[d0, 0.28], [d0 - 0.16, 0.28], [d0 - 0.16, 0.05]], { sharp: true, n: 60, from, to }));
      }
    // bays: [middle, which way the cars look]
    const cars = { at: [], color: [] };
    const COLORS = ['#f5f5f2', '#f5f5f2', '#e9e9e6', '#17191c', '#17191c', '#8d9399', '#c3c7ca', '#8f1d22', '#1f3f6e', '#c9a65a', '#2d5a4c', '#5d3b28'].map((c) => new THREE.Color(c));
    const island = (u) => Math.abs(((u * 24 + 0.5) % 1) - 0.5) / 24; // green islands between the blocks of bays
    for (const [d, face] of [[77.2, 1], [89.1, -1], [95.3, 1], [106.8, -1]]) {
      const us = spaced(d, 2.75);
      const half = 0.5 / us.length;
      us.forEach((u) => {
        if (crossing(u, d)) return;
        if (island(u) < 0.0016 && fromAxis(u) > 0.03) return;
        for (const s of [-1, 1]) this.add('line', G.box, put(u + s * half, d, 0.12, 0.11, 0.04, 5), '#f4f2ea');
        if (rng() > 0.62) return;
        cars.at.push(put(u, d + (rng() - 0.5) * 0.35, 0.1).multiply(mat(0, 0, 0, 1, 1, 1, 0, (face > 0 ? Math.PI : 0) + (rng() - 0.5) * 0.05 + (rng() < 0.3 ? Math.PI : 0))));
        cars.color.push(COLORS[Math.floor(rng() * COLORS.length)]);
      });
      for (let k = 0; k < 24; k++) {
        const u = k / 24;
        if (crossing(u, d) || fromAxis(u) <= 0.03) continue;
        this.add('green', G.box, put(u, d, 0.2, 2.6, 0.3, 5), '#5c8f3d');
        trees.push(put(u, d, 0.3, 1.15, 1.15, 1.15));
      }
    }
    // arrows on the driving lanes
    const tip = new THREE.BufferGeometry();
    tip.setAttribute('position', new THREE.Float32BufferAttribute([-0.55, 0, 0, 0.55, 0, 0, 0, 0, -1.4], 3));
    tip.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    for (const [d, way] of [[83.2, 1], [101, -1]])
      for (const u of spaced(d, 24)) {
        if (crossing(u, d)) continue;
        const M = put(u, d, 0.14).multiply(mat(0, 0, 0, 1, 1, 1, 0, (way * Math.PI) / 2));
        this.add('line', G.box, M.clone().multiply(mat(0, 0, 0.9, 0.26, 0.03, 1.8)), '#f4f2ea');
        this.add('line', tip, M, '#f4f2ea');
      }
    const [body, trim] = carShapes();
    this.many(body, this.paintwork, cars.at, cars.color);
    this.many(trim, this.trim, cars.at);

    for (const u of spaced(73.1, 9)) if (!crossing(u, 73.1)) palms.push(put(u, 73.1, 0.3, 1, 0.85 + rng() * 0.3, 1));
    for (const u of spaced(92.2, 26)) if (!crossing(u, 92.2)) lamps.push([put(u, 92.2, 0.3), 2]);
    for (const u of spaced(110.2, 7.5)) if (!crossing(u, 110.2)) trees.push(put(u, 110.2, 0.3, 0.9 + rng() * 0.4, 0.9 + rng() * 0.4, 0.9 + rng() * 0.4));
    for (const u of spaced(61, 21)) if (!crossing(u, 61)) lamps.push([put(u, 61, 0.2), 1]);
    // round beds with trees on the plaza
    const bed = (x, z, r) => {
      this.add('white', new THREE.CylinderGeometry(r, r * 1.06, 0.7, 28), mat(x, 0.45, z), '#f7efdf');
      this.add('green', new THREE.CylinderGeometry(r - 0.3, r - 0.3, 0.1, 28), mat(x, 0.82, z), '#548a38');
      trees.push(mat(x, 0.8, z, 1.1, 1.1, 1.1, 0, x));
    };
    for (const u of spaced(57, 13)) if (fromAxis(u) > 0.045) { const p = at(u, 57); bed(p.x, p.z, 1.9); }

    // the way from the city gate: two carriageways with palms between them
    const WEST = -HX - 71.2;
    const START = R + 3 - STADIUM_POS.x;
    strip(START, WEST, -13.4, 13.4, 0.14, 'paving');
    for (const s of [-1, 1]) {
      strip(START, WEST, s * 6.4 - 3.7, s * 6.4 + 3.7, 0.2, 'asphalt');
      for (const z of [2.6, 10.2]) this.box('concrete', (START + WEST) / 2, 0.2, s * z, WEST - START, 0.32, 0.26);
      for (let x = START + 3; x < WEST - 2; x += 6) this.box('line', x, 0.23, s * 6.4, 2.6, 0.04, 0.16, '#f4f2ea');
      for (let x = START + 6; x < WEST - 4; x += 13) lamps.push([mat(x, 0.2, s * 11, 1, 1, 1, 0, s > 0 ? Math.PI : 0), 1]);
      for (let x = START + 12; x < WEST - 2; x += 6.5) trees.push(mat(x, 0.2, s * 12.4, 0.75, 0.85, 0.75, 0, x));
    }
    strip(START + 5, WEST - 3, -2.4, 2.4, 0.34, 'green', '#5c8f3d');
    for (let x = START + 8; x < WEST - 4; x += 7) palms.push(mat(x, 0.3, 0, 1.05, 1.1, 1.05, 0, x));
    // zebra crossing in front of the main gate
    for (let k = -8; k <= 8; k++) this.box('line', -HX - 66.7, 0.14, k * 1.1, 6.4, 0.04, 0.55, '#f4f2ea');

    // the other three roads cross the car parks and go on to the horizon
    for (const [u, half] of [[0, HX], [0.25, HZ], [0.75, HZ]]) {
      const yaw = [0, -Math.PI / 2, 0, Math.PI / 2][u * 4];
      const turn = mat(0, 0, 0, 1, 1, 1, 0, yaw);
      const from = half + 71.2;
      const lay = (key, x0, x1, z, w, y, color, h = 0.02) => this.add(key, G.box, turn.clone().multiply(mat((x0 + x1) / 2, y, z, x1 - x0, h, w)), color);
      const g = new THREE.PlaneGeometry(ROAD - from, 15).rotateX(-Math.PI / 2);
      const a = g.attributes.uv;
      for (let k = 0; k < a.count; k++) a.setXY(k, a.getX(k) * (ROAD - from), a.getY(k) * 15);
      this.add('asphalt', g, turn.clone().multiply(mat((from + ROAD) / 2, 0.12, 0)));
      for (const s of [-1, 1]) lay('line', from + 2, ROAD, s * 6.9, 0.16, 0.17, '#f4f2ea');
      for (let x = from + 4; x < ROAD; x += 9) for (const z of [-3.5, 3.5]) lay('line', x, x + 3, z, 0.15, 0.17, '#f4f2ea');
      lay('line', from + 4, ROAD, 0, 0.18, 0.17, '#e8b83c');
      for (let x = from + LAST - 60; x < ROAD; x += 34) for (const s of [-1, 1]) lamps.push([turn.clone().multiply(mat(x, 0, s * 8.6, 1, 1, 1, 0, s > 0 ? Math.PI : 0)), 1]);
    }

    // long pools with fountains on both sides of the main gate
    for (const s of [-1, 1]) {
      const [x, z] = [-HX - 54.4, s * 21];
      this.box('white', x, 0.42, z, 5, 0.6, 17, '#f7efdf');
      this.box('water', x, 0.74, z, 4.3, 0.06, 16.3, '#2f9fb0');
      for (let k = -3; k <= 3; k++) {
        this.add('gold', G.cyl, mat(x, 0.9, z + k * 2.3, 0.12, 0.3, 0.12), GOLD);
        this.add('water', G.cone, mat(x, 1.75, z + k * 2.3, 0.16, 1.9, 0.16), '#e9fbff');
      }
    }

    const [tree, palm] = treeShapes();
    this.many(tree, this.leaf, trees);
    this.many(palm, this.leaf, palms);
    // lamp posts with one or two arms; an arm looks to the post's +z
    for (const [M, arms] of lamps) {
      const add = (key, q, color) => this.add(key, G.box, M.clone().multiply(q), color);
      this.add('metal', G.cyl, M.clone().multiply(mat(0, 4.4, 0, 0.09, 8.8, 0.09)), '#56605f');
      for (const s of arms === 2 ? [1, -1] : [1]) {
        add('metal', mat(0, 8.75, s * 1.1, 0.12, 0.1, 2.3), '#56605f');
        add('street', mat(0, 8.68, s * 1.9, 0.34, 0.07, 0.9), '#ffe3b0');
        const p = new THREE.Vector3(0, 0, s * 2.4).applyMatrix4(M);
        this.add('pool', new THREE.PlaneGeometry(21, 21).rotateX(-Math.PI / 2), mat(p.x, 0.42, p.z));
      }
    }
  }

  // view = 1 while people look at the stadium: a clear sky with clouds instead of the city's evening haze
  setNight(t, view = 0) {
    this.view = view;
    this.night = t;
    this.glow.value = 0.05 + t * 0.95;
    const m = this.m;
    m.pool.color.set('#ffb869').multiplyScalar(0.42 * t);
    m.pool.visible = t > 0.02;
    m.lamp.color.setScalar(THREE.MathUtils.lerp(1.1, 5, t));
    m.street.color.setScalar(THREE.MathUtils.lerp(0.75, 3, t));
    m.band.color.setScalar(THREE.MathUtils.lerp(0.8, 1.5, t));
    m.boards.color.setScalar(THREE.MathUtils.lerp(0.8, 1.4, t));
    m.net.color.setScalar(THREE.MathUtils.lerp(0.9, 0.8, t));
    m.glass.emissiveIntensity = THREE.MathUtils.lerp(0.03, 1.35, t);
    const step = Math.round(t * 4) + 10 * Math.round(this.view);
    if (step !== this.mirrored) {
      this.mirrored = step;
      this.stale = true;
    }
    for (const a of [...Object.values(m), this.seat, this.leaf, this.paintwork, this.trim]) if ('envMapIntensity' in a) a.envMapIntensity = THREE.MathUtils.lerp(0.55, 0.8, t);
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
    for (const a of [...Object.values(this.m), this.seat, this.leaf, this.paintwork, this.trim]) if ('envMapIntensity' in a) a.envMap = this.mirror.texture;
    old?.dispose();
    gen.dispose();
  }
}
const at3 = (u) => {
  const { yaw } = at(u, 0);
  return new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
};
