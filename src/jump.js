import * as THREE from 'three';

// A jump as a body does it: knees bend and arms swing back, the push off, a free fall up and down, and the knees
// catch the landing. Everything follows from the seconds since the start, so every page shows the same jump.
const CROUCH = 0.16;
const GRAVITY = 9.8;
const PUSH = 3.5; // metres a second straight up: about 60 cm high
const AIR = (2 * PUSH) / GRAVITY;
const LAND = 0.42;
export const JUMP = { takeOff: CROUCH, touchDown: CROUCH + AIR, end: CROUCH + AIR + LAND };
export const airborne = (t) => t !== null && t >= JUMP.takeOff && t < JUMP.touchDown;

const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
// [seconds, value] pairs with soft turns in between
const along = (keys, t) => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [[t0, v0], [t1, v1]] = [keys[i - 1], keys[i]];
    if (t <= t1) return v0 + (v1 - v0) * smooth(t0, t1, t);
  }
  return keys.at(-1)[1];
};
const { takeOff: UP, touchDown: DOWN, end: END } = JUMP;
const TOP = (UP + DOWN) / 2;
const DROP = [[0, 0], [UP * 0.7, 0.17], [UP, 0.03], [UP + 0.05, 0], [DOWN - 0.01, 0.02], [DOWN + 0.11, 0.19], [END, 0]]; // how far the hips go down
const LEAN = [[0, 0], [UP * 0.7, 0.32], [UP + 0.08, -0.04], [TOP, 0.06], [DOWN, 0.1], [DOWN + 0.12, 0.3], [END, 0]];
const ARMS = [[0, 0], [UP * 0.7, 0.75], [UP + 0.14, -1.9], [TOP + 0.08, -1.25], [DOWN, -0.75], [DOWN + 0.12, -0.45], [END, 0]]; // minus is forward
const TUCK = [[UP, 0], [TOP, 1], [DOWN - 0.03, 0.12], [DOWN + 0.08, 0]];

export const heightAt = (t) => {
  const s = t - UP;
  return airborne(t) ? PUSH * s - (GRAVITY / 2) * s * s : 0;
};

// ---- Knees and ankles: a leg is one mesh, so for the moment of the jump it gets a copy whose corners are bent --------
const HIP = 0.8;
const KNEE = -0.36; // from the hip
const ANKLE = -0.72;

function bendAt(p, n, y, soft, angle) {
  const a = angle * (1 - smooth(y - soft, y + soft, p.y));
  if (!a) return;
  const [s, c] = [Math.sin(a), Math.cos(a)];
  const [dy, dz] = [p.y - y, p.z];
  p.set(p.x, y + dy * c - dz * s, dy * s + dz * c);
  n.set(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
}

// A trouser leg has corners only at its two ends. It needs some around the knee to bend there: every triangle that
// crosses one of these heights is cut in two or three. Done once for each shape, when somebody first jumps in it.
const CUTS = [-0.1, -0.05, 0, 0.05, 0.1].map((d) => KNEE + d);
const cutShapes = new WeakMap(); // the shape everybody shares -> the same one with more corners
function withKnee(shape) {
  if (cutShapes.has(shape)) return cutShapes.get(shape);
  const g = shape.index ? shape.toNonIndexed() : shape;
  const names = Object.keys(g.attributes);
  const sizes = names.map((k) => g.attributes[k].itemSize);
  const start = names.indexOf('position');
  const high = sizes.slice(0, start).reduce((a, b) => a + b, 0) + 1; // where a corner keeps its height
  const corner = (i) => names.flatMap((k, a) => Array.from({ length: sizes[a] }, (_, c) => g.attributes[k].getComponent(i, c)));
  let faces = [];
  for (let i = 0; i < g.attributes.position.count; i += 3) faces.push([corner(i), corner(i + 1), corner(i + 2)]);
  for (const y of CUTS)
    faces = faces.flatMap((f) => {
      const above = f.map((v) => v[high] > y);
      const alone = [0, 1, 2].find((k) => above[k] !== above[(k + 1) % 3] && above[k] !== above[(k + 2) % 3]);
      if (alone === undefined) return [f];
      const [a, b, c] = [f[alone], f[(alone + 1) % 3], f[(alone + 2) % 3]];
      const cut = (to) => a.map((v, i) => v + ((to[i] - v) * (y - a[high])) / (to[high] - a[high]));
      const [ab, ac] = [cut(b), cut(c)];
      return [[a, ab, ac], [ab, b, c], [ab, c, ac]];
    });
  const out = new THREE.BufferGeometry();
  let at = 0;
  names.forEach((k, i) => {
    const from = at;
    out.setAttribute(k, new THREE.Float32BufferAttribute(faces.flatMap((f) => f.flatMap((v) => v.slice(from, from + sizes[i]))), sizes[i]));
    at += sizes[i];
  });
  cutShapes.set(shape, out);
  return out;
}

const p = new THREE.Vector3();
const n = new THREE.Vector3();
function bend(body, joint, knee, ankle) {
  body.bent ||= new Map(); // mesh -> the shape it shares with everybody in the same clothes
  body[joint].traverse((m) => {
    if (!m.isMesh) return;
    if (!body.bent.has(m)) {
      body.bent.set(m, m.geometry);
      m.geometry = withKnee(m.geometry).clone();
    }
    const from = withKnee(body.bent.get(m)).attributes;
    const to = m.geometry.attributes;
    for (let i = 0; i < from.position.count; i++) {
      p.fromBufferAttribute(from.position, i);
      n.fromBufferAttribute(from.normal, i);
      bendAt(p, n, ANKLE, 0.03, ankle);
      bendAt(p, n, KNEE, 0.08, knee);
      to.position.setXYZ(i, p.x, p.y, p.z);
      to.normal.setXYZ(i, n.x, n.y, n.z);
    }
    to.position.needsUpdate = to.normal.needsUpdate = true;
  });
}

// back to how somebody stands
export function straighten(body) {
  if (!body.bent) return;
  for (const [m, shared] of body.bent) {
    m.geometry.dispose();
    m.geometry = shared;
  }
  body.bent = null;
  for (const [j, at] of body.rest) {
    body[j].position.copy(at);
    body[j].rotation.set(0, 0, 0);
  }
}

// On a seat: the hips go down, the thighs forward, the shins hang. Once is enough, straighten() ends it.
export const SEAT = 0.36; // how far down
export function poseSit(body) {
  straighten(body);
  body.rest ||= ['body', 'armL', 'armR', 'legL', 'legR'].map((j) => [j, body[j].position.clone().setY(j.startsWith('leg') ? HIP : body[j].position.y)]);
  for (const j of ['legL', 'legR']) {
    body[j].rotation.x = -1.5;
    bend(body, j, 1.5, 0);
  }
}

// On top of the walking pose of this frame. t: seconds since the start. walk: how fast they go, 0 to 1.3.
// step: which leg is in front now, -1 to 1.
export function poseJump(body, t, walk, step) {
  const loose = Math.min(1, 0.25 + body.stride * 0.75); // a long dress leaves the legs less room
  const going = Math.min(1, walk);
  const air = smooth(UP - 0.03, UP + 0.1, t) * (1 - smooth(DOWN - 0.06, DOWN + 0.05, t));

  const drop = along(DROP, t) * (1 - going * 0.45) * loose;
  const fold = Math.acos(1 - drop / -ANKLE); // the feet stay under the hips
  const tuck = along(TUCK, t) * loose;
  const split = air * going * (step < 0 ? -1 : 1) * body.stride; // running: one leg ahead, the other one behind
  for (const [j, side] of [['legL', 1], ['legR', -1]]) {
    const back = Math.max(0, split * side);
    const thigh = tuck * 0.55 * (1 - going * 0.5) + split * -side * 0.65;
    const knee = tuck * 1.0 * (1 - going * 0.45) + back * 0.8;
    const leg = body[j];
    leg.rotation.x = leg.rotation.x * (1 - air) - fold - thigh;
    leg.position.y = HIP - drop;
    bend(body, j, fold * 2 + knee, -fold * (1 - air) + air * 0.45); // in the air the toes point down
  }

  // the body and the arms lean together, around the hips
  body.rest ||= ['body', 'armL', 'armR', 'legL', 'legR'].map((j) => [j, body[j].position.clone().setY(j.startsWith('leg') ? HIP : body[j].position.y)]);
  const lean = along(LEAN, t) * loose * (1 - going * 0.4);
  const [s, c] = [Math.sin(lean), Math.cos(lean)];
  for (const [j, at] of body.rest) {
    if (j.startsWith('leg')) continue;
    const up = at.y - HIP;
    body[j].position.set(at.x, HIP - drop + up * c - at.z * s, up * s + at.z * c);
  }
  body.body.rotation.x = lean;
  const swing = along(ARMS, t) * (1 - going * 0.3);
  const still = 1 - Math.min(1, Math.abs(swing));
  body.armL.rotation.x = Math.max(-body.reach, body.armL.rotation.x * still + swing + lean);
  body.armR.rotation.x = Math.max(-body.reach, body.armR.rotation.x * still + swing * 0.85 + lean);
  const out = body.reach < 1 ? 0 : air * 0.28;
  body.armL.rotation.z = -out;
  body.armR.rotation.z = out;
}
