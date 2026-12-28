import * as THREE from 'three';
import { ARM } from './tailor.js';

// Clothes, hair and what one carries are sewn on one dummy (tailor.js). Here it all gets the figure of a boy or of a girl,
// after FAWZI's pictures: a boy is straight and square with broad shoulders, a girl is slender with a waist and narrow shoulders.

const between = (points, y) => {
  if (y <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [[y0, k0], [y1, k1]] = [points[i - 1], points[i]];
    if (y > y1) continue;
    const t = (y - y0) / (y1 - y0);
    return k0 + (k1 - k0) * t * t * (3 - 2 * t);
  }
  return points.at(-1)[1];
};
// from a circle to a square with round corners: how much further out in this direction
const CORNER = 3.6;
const square = (x, z) => {
  const r = Math.hypot(x, z);
  return r < 1e-5 ? 1 : 1 / (Math.abs(x / r) ** CORNER + Math.abs(z / r) ** CORNER) ** (1 / CORNER);
};

// [height, how wide compared with the dummy]
const GIRL = [[0.0, 0.97], [0.5, 0.86], [0.8, 0.74], [1.03, 0.68], [1.3, 0.73], [1.46, 0.73], [1.6, 0.84], [1.72, 1]];
const BOY = [[0.1, 0.76], [0.5, 0.83], [0.92, 0.9], [1.3, 0.92], [1.46, 0.95], [1.6, 1]];
const SHOULDERS = [[1.44, 0], [1.56, 0.8], [1.63, 0]]; // how far the cloth here is pulled out to the end of the shoulders; the collar stays
const BROAD = 0.268;
const EDGES = [[0.0, 0.75], [0.7, 0.9], [1.35, 1], [1.56, 0.7], [1.64, 0]]; // how square a boy is at this height
const DEPTH = 0.8;
const HEAD = 1.72; // from here up nothing changes
const SKIN = 0.3; // so far out the figure reaches; what hangs further out moves along but keeps its size

const girlBody = (p) => {
  const k = between(GIRL, p.y);
  const r = Math.hypot(p.x, p.z / DEPTH);
  const to = p.y > 0.95 && r > SKIN ? (r - SKIN * (1 - k)) / r : k;
  return p.set(p.x * to, p.y, p.z * to);
};
const boyBody = (p) => {
  const r = Math.hypot(p.x, p.z / DEPTH);
  const out = r < BROAD ? Math.min(1, Math.max(0, (r - 0.12) / 0.08)) * between(SHOULDERS, p.y) : 0;
  if (out) p.x *= 1 + (out * (BROAD - r)) / r;
  const k = between(BOY, p.y) * (1 + (square(p.x, p.z / DEPTH) - 1) * between(EDGES, p.y));
  return p.set(p.x * k, p.y, p.z * k);
};
// the sleeves are square too, down to the wrist
const boyArm = (side) => (p) => {
  const middle = side * Math.tan(ARM) * -p.y;
  const [x, z] = [p.x - middle, p.z];
  if (p.y < -0.565 || Math.hypot(x, z) > 0.14) return p;
  const k = 1 + (square(x, z) - 1) * 0.85;
  return p.set(middle + x * k, p.y, z * k);
};
const boyLeg = (p) => {
  if (p.y < -0.72) return p;
  const k = 1 + (square(p.x, p.z) - 1) * 0.7;
  return p.set(p.x * k, p.y, p.z * k);
};

export const figure = (girl) =>
  girl
    ? { shape: { body: girlBody }, at: { arm: [0.212, 1.452], leg: 0.088 }, size: { arm: [0.84, 0.92, 0.84], leg: [0.8, 1, 0.88] } }
    : { shape: { body: boyBody, armL: boyArm(-1), armR: boyArm(1), legL: boyLeg, legR: boyLeg }, at: { arm: [0.283, 1.475], leg: 0.113 }, size: { arm: [1, 1, 1], leg: [0.93, 1, 0.95] } };

// moves every corner of the shape and turns its light with it
export function reshape(g, move) {
  if (!move) return;
  const [at, light] = [g.attributes.position, g.attributes.normal];
  const [p, n, a, b, pa, pb] = Array.from({ length: 6 }, () => new THREE.Vector3());
  const E = 0.002;
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i);
    if (p.y > HEAD) continue;
    n.fromBufferAttribute(light, i);
    a.set(Math.abs(n.x) < 0.7 ? 1 : 0, Math.abs(n.x) < 0.7 ? 0 : 1, 0).cross(n).normalize();
    b.crossVectors(n, a);
    pa.copy(p).addScaledVector(a, E);
    pb.copy(p).addScaledVector(b, E);
    move(p);
    move(pa).sub(p);
    move(pb).sub(p);
    at.setXYZ(i, p.x, p.y, p.z);
    n.crossVectors(pa, pb).normalize();
    light.setXYZ(i, n.x, n.y, n.z);
  }
}
