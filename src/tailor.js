import * as THREE from 'three';

// The helpers that clothes, hair and faces are sewn with.

export const TAU = Math.PI * 2;
export const GOLD = '#e0a92e';

// ---- Drawing helpers ------------------------------------------------------------------------------
// color: one color, or (u, v) => color to paint a pattern; every triangle gets the color of its middle.
export function part(geometry, color, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], shine = false } = {}) {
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
// People far away are sewn with fewer corners: what is sewn inside coarsely() gets about a third of them.
let fine = true;
export const coarsely = (sew) => {
  fine = false;
  try {
    return sew();
  } finally {
    fine = true;
  }
};
export const few = (n, least = 3) => (fine ? n : Math.min(n, Math.max(least, Math.round(n * 0.4))));
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const ball = (r, w = 16, h = 12) => new THREE.SphereGeometry(r, few(w, 6), few(h, 4));
export const dome = (r, w = 18, h = 7, down = 0.5) => new THREE.SphereGeometry(r, few(w, 8), few(h, 4), 0, TAU, 0, Math.PI * down);
export const tube = (top, bottom, h, n = 12) => new THREE.CylinderGeometry(top, bottom, h, few(n, 6));
export const ring = (r, t, n = 24, arc = TAU) => new THREE.TorusGeometry(r, t, few(8), few(n, 10), arc);
// cloth around the body from [radius, height] points, the lowest first; open: how far it stays open at the front, to each side
export const wrap = (points, { open = 0, n = 24 } = {}) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), n, open, TAU - open * 2);
// the same with even steps in height, for patterns
export const rows = (points, count) => {
  const [low, high] = [points[0][1], points.at(-1)[1]];
  return Array.from({ length: count + 1 }, (_, i) => {
    const y = low + ((high - low) * i) / count;
    const k = Math.max(1, points.findIndex((p) => p[1] >= y - 1e-6));
    const [[r0, y0], [r1, y1]] = [points[k - 1], points[k]];
    return [r0 + ((r1 - r0) * (y - y0)) / (y1 - y0), y];
  });
};
export const cell = (x, n) => Math.min(n - 1, Math.floor(x * n));

// ---- The parts most clothes share -------------------------------------------------------------------
export const FLAT = [1, 1, 0.74]; // a chest is wider than it is deep
export const CHEST = [[0.25, 0.76], [0.265, 0.95], [0.285, 1.3], [0.275, 1.46], [0.2, 1.57], [0.09, 1.63]];
export const ROBE = [[0.4, 0.13], [0.36, 0.5], [0.3, 0.92], [0.29, 1.3], [0.275, 1.46], [0.2, 1.57], [0.09, 1.63]];
export const grow = (points, by) => points.map(([r, y]) => [r + by, y]);
export const chest = (color, { by = 0, ...o } = {}) => part(wrap(grow(CHEST, by)), color, { size: FLAT, ...o });
export const robe = (color, count = 0, o = {}) => part(wrap(count ? rows(ROBE, count) : ROBE, { n: count ? 48 : 24 }), color, { size: [1, 1, 0.86], ...o });
// how far the cloth stands out at the front at this height
export const front = (points, y, depth) => rows(points, 60).reduce((a, b) => (Math.abs(b[1] - y) < Math.abs(a[1] - y) ? b : a))[0] * depth;
export const onChest = (y, by = 0) => front(CHEST, y, 0.74) + by;
export const onRobe = (y) => front(ROBE, y, 0.86);

export const ARM = 0.13; // the arms stand off the body a little
export const HAND = [Math.sin(ARM) * 0.62, -Math.cos(ARM) * 0.62];
// a sleeve from the shoulder down to `to` (1 = the wrist)
export const sleeve = (side, color, { r = 0.082, wrist = 0.068, to = 1, ...o } = {}) => {
  const h = 0.56 * to;
  return [
    part(tube(r, wrist, h, 20), color, { at: [side * Math.sin(ARM) * (h / 2), (-Math.cos(ARM) * h) / 2, 0], turn: [0, 0, side * ARM], ...o }),
    part(ball(r * 1.02, 12, 8), color, { ...o, size: [1, 0.62, 1] }),
    part(ball(r, 12, 8), color, { ...o, at: [-side * 0.055, -0.008, 0], turn: [0, 0, side * -0.3], size: [1.15, 0.66, 0.96] }), // slopes up to the neck
  ];
};
export const sleeves = (color, o) => ({ armL: sleeve(-1, color, o), armR: sleeve(1, color, o) });
// a hand: the palm, the fingers together and the thumb to the front
export const hand = (side, skin) => {
  const [x, y] = [side * HAND[0], HAND[1]];
  return [
    part(ball(0.056, 12, 8), skin, { at: [x, y + 0.022, 0.004], size: [0.72, 1.1, 0.98] }),
    part(ball(0.05, 12, 8), skin, { at: [x + side * 0.002, y - 0.026, 0.004], turn: [-0.1, 0, side * 0.05], size: [0.74, 1.35, 0.98] }),
    part(ball(0.018, 8, 6), skin, { at: [x - side * 0.012, y - 0.004, 0.049], turn: [-0.35, 0, 0], size: [0.95, 1.7, 0.95] }),
  ];
};
export const trouser = (color, { r = 0.115, hem = 0.085, to = 1, ...o } = {}) => part(tube(r, hem, 0.74 * to, 20), color, { at: [0, 0.02 - 0.37 * to, 0], ...o });
export const trousers = (color, o) => ({ legL: [trouser(color, o)], legR: [trouser(color, o)] });
export const shoe = (color, sole, { shine = false } = {}) => [
  part(ball(0.1, 14, 8), color, { at: [0, -0.735, 0.05], size: [0.85, 0.62, 1.5], shine }),
  part(tube(0.1, 0.105, 0.04, 16), sole, { at: [0, -0.78, 0.05], size: [0.85, 1, 1.5] }),
];
export const both = (leg) => ({ legL: leg(-1), legR: leg(1) });
export const buttons = (color, ys, z) => ys.map((y) => part(ball(0.014, 8, 6), color, { at: [0, y, z(y) + 0.004] }));

// always the same "random" number for the same i, so a shape comes out equal every time
export const jitter = (i) => (((Math.sin(i * 127.1) * 43758.5453) % 1) + 1) % 1;
// fur along a line: a soft roll with small tufts standing out all around it, lit like the roll under them
export const fur = (curve, all, r, { color = '#fffcf6', shade = '#f1e8da', closed = false } = {}) => {
  const tufts = few(all, 30);
  const [STEPS, SIDES] = [Math.round(tufts / 6), 8];
  const roll = new THREE.TubeGeometry(curve, STEPS, r, SIDES, closed);
  const [p, side] = [roll.attributes.position, roll.attributes.normal];
  for (let i = 0; i < p.count; i++) {
    const bump = (jitter((i % (SIDES + 1) % SIDES) + (closed ? Math.floor(i / (SIDES + 1)) % STEPS : Math.floor(i / (SIDES + 1))) * SIDES) - 0.6) * r * 0.42;
    p.setXYZ(i, p.getX(i) + side.getX(i) * bump, p.getY(i) + side.getY(i) * bump, p.getZ(i) + side.getZ(i) * bump);
  }
  const out = [part(roll, (u, v) => (jitter(Math.floor(u * STEPS) * 9 + Math.floor(v * SIDES)) > 0.7 ? shade : color))];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < tufts; i++) {
    const t = (i + 0.5) / tufts;
    const along = curve.getTangentAt(t);
    const away = new THREE.Vector3(jitter(i) - 0.5, jitter(i + 0.3) - 0.5, jitter(i + 0.6) - 0.5).projectOnPlane(along).normalize();
    const lean = away.clone().addScaledVector(along, jitter(i + 0.8) - 0.5).normalize();
    const at = curve.getPointAt(t).addScaledVector(away, r * 0.85);
    const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, lean));
    const g = part(new THREE.ConeGeometry(r * 0.34, r * (0.4 + 0.3 * jitter(i + 0.9)), 4, 1, true), i % 4 ? color : shade, { at: at.toArray(), turn: [turn.x, turn.y, turn.z] });
    const n = g.attributes.normal;
    for (let k = 0; k < n.count; k++) n.setXYZ(k, away.x, away.y, away.z);
    out.push(g);
  }
  return out;
};
// Hair lies on the clothes and never inside them: how much room the thickest clothes take, [height, to the side, to the front and back] ...
export const ROOM = [[0.9, 0.31, 0.27], [1.15, 0.31, 0.285], [1.4, 0.315, 0.31], [1.52, 0.31, 0.31], [1.62, 0.29, 0.28], [1.7, 0.2, 0.2], [1.76, 0, 0]];
// ... and the sleeves. Moves a point of a lock this thick to the outside.
export const layOnTop = (p, r) => {
  if (p.y >= 1.76) return p;
  const k = Math.max(1, ROOM.findIndex(([y]) => y >= p.y));
  const [[y0, x0, z0], [y1, x1, z1]] = [ROOM[k - 1], ROOM[k]];
  const t = Math.max(0, (p.y - y0) / (y1 - y0));
  const [wide, deep] = [x0 + (x1 - x0) * t + r, z0 + (z1 - z0) * t + r];
  const d = Math.hypot(p.x / wide, p.z / deep);
  if (d < 1) p.set(p.x / d, p.y, p.z / d);
  const arm = 0.3 + Math.max(0, 1.49 - p.y) * Math.tan(ARM);
  const away = Math.hypot(Math.abs(p.x) - arm, Math.max(0, p.y - 1.49));
  const need = 0.108 + r;
  if (away < need) {
    const z = Math.sqrt(need * need - away * away);
    if (Math.abs(p.z) < z) p.z = p.z < 0 ? -z : z;
  }
  return p;
};
// Hair: the color of every corner, lighter where the light falls on the crown and at the ends, and fine strands on top (prints.js).
// along: which side of the print runs along the hair; times: how often the strands repeat.
export const hairy = (geometry, color, { along = 'v', times = 2, at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1] } = {}) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
  const [p, uv] = [g.attributes.position, g.attributes.uv];
  const rgb = new Float32Array(p.count * 3);
  const base = new THREE.Color(color);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const k = 0.86 + 0.34 * Math.exp(-(((y - 1.965) / 0.045) ** 2)) + 0.22 * Math.min(1, Math.max(0, (1.7 - y) / 0.5));
    rgb.set([base.r * k, base.g * k, base.b * k], i * 3);
    if (along === 'u') uv.setXY(i, uv.getY(i), uv.getX(i));
    uv.setX(i, uv.getX(i) * times);
  }
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  g.userData.hair = true;
  return g;
};
// a lock of hair from the first point to the last, in waves, thin at the end
export const lock = (points, color, { r = 0.04, wave = 0.022, turns = 2.5, phase = 0, steps = 28, from = 0.22 } = {}) => {
  const line = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const curve = new THREE.CatmullRomCurve3(
    Array.from({ length: 25 }, (_, i) => {
      const t = i / 24;
      const p = line.getPoint(t);
      const a = phase + t * turns * TAU;
      const w = wave * Math.min(1, Math.max(0, t - from) * 3); // smooth on the head, waves further down
      return layOnTop(p.set(p.x + Math.sin(a) * w, p.y, p.z + Math.cos(a) * w * 0.6), r * 0.9);
    }),
  );
  const [STEPS, SIDES] = [few(steps, 7), few(r > 0.02 ? 7 : 5, 4)];
  const g = new THREE.TubeGeometry(curve, STEPS, 1, SIDES);
  const at = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const middle = curve.getPointAt(t);
    const wide = r * Math.min(1, 0.4 + t * 9) * (t < 0.7 ? 0.75 + 0.25 * Math.sin((t / 0.7) * Math.PI) : 0.75 * Math.pow(Math.max(0, (1 - t) / 0.3), 0.7));
    for (let k = 0; k <= SIDES; k++) {
      const n = i * (SIDES + 1) + k;
      v.fromBufferAttribute(at, n).sub(middle).multiplyScalar(wide).add(middle);
      at.setXYZ(n, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return hairy(g, color, { along: 'u', times: r > 0.02 ? 1 : 0.2 });
};

// ---- Cloth with folds and printed cloth ------------------------------------------------------------------
// a surface from fn(u, v) => [x, y, z], both from 0 to 1; v = 1 is the top, as in a print
export const surface = (fn, across, up) => {
  const [nu, nv] = [few(across, 8), few(up, 2)];
  const g = new THREE.PlaneGeometry(1, 1, nu, nv);
  const p = g.attributes.position;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.setXYZ(j * (nu + 1) + i, ...fn(i / nu, 1 - j / nv));
  g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let j = 0; j <= nv; j++) {
    // a surface that closes shows no seam
    const [a, b] = [j * (nu + 1), j * (nu + 1) + nu];
    if (Math.hypot(p.getX(a) - p.getX(b), p.getY(a) - p.getY(b), p.getZ(a) - p.getZ(b)) > 1e-4) continue;
    const m = new THREE.Vector3().fromBufferAttribute(n, a).add(new THREE.Vector3().fromBufferAttribute(n, b)).normalize();
    n.setXYZ(a, m.x, m.y, m.z);
    n.setXYZ(b, m.x, m.y, m.z);
  }
  return g;
};
// how wide [radius, height] points are at a height
export const wideAt = (points, y) => {
  const above = points.findIndex((p) => p[1] >= y);
  const k = above < 0 ? points.length - 1 : Math.max(1, above);
  const [[r0, y0], [r1, y1]] = [points[k - 1], points[k]];
  return r0 + (r1 - r0) * Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
};
// Cloth around the body from [radius, height] points. The angle a is 0 at the front and grows to +x; from, to: where it starts and ends;
// crown: more than 1 puts more rows at the top, for cloth over a head; depth: how deep it is for its width; fold(a, v): makes it wider or narrower; hem(a), neck(a): moves the lower and the upper edge.
export const around = (points, { from = -Math.PI, to = Math.PI, depth = 0.86, nu = 48, nv = 16, fold = () => 1, hem = () => 0, neck = () => 0, crown = 1 } = {}) => {
  const [low, high] = [points[0][1], points.at(-1)[1]];
  return surface((u, row) => {
    const v = 1 - (1 - row) ** crown;
    const [f, t, d] = [from, to, depth].map((x) => (typeof x === 'function' ? x(v) : x));
    const a = f + (t - f) * u;
    const [y0, y1] = [low + hem(a), high + neck(a)];
    const y = y0 + (y1 - y0) * v;
    const r = wideAt(points, y) * fold(a, v);
    return [Math.sin(a) * r, y, Math.cos(a) * r * d];
  }, nu, nv);
};
// the same shapes with a print on them instead of one color; the prints are in prints.js
export const printed = (geometry, print, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1] } = {}) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
  g.userData.print = print;
  return g;
};
export const line3 = (points, closed = false) => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed);
// a cord or a roll of cloth through these points
export const cord = (points, r, color, { closed = false, steps = 24, sides = 6, ...o } = {}) => part(new THREE.TubeGeometry(line3(points, closed), few(steps, 6), r, few(sides), closed), color, o);
