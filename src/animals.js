import * as THREE from 'three';
import { Batch } from './batch.js';
import { mat } from './city.js';
import { mulberry32 } from './rng.js';

// The animals of the city: two camels, some cats and a flock of pigeons on the square. They only walk about; nobody
// owns them and they block nobody's way. All of one kind are drawn together, so the whole lot is nine draw calls.
// Every animal looks towards +z.

// ---- Where they walk (on the ground, free of stalls, trees and lamps) ----------------------------------------------
const square = (x, z, r) => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]];
const CAMELS = [
  { way: square(0, 0, 90.8), start: 0.63, dress: '#b3262e' }, // all the way round the city, along the wall
  { way: [[-39, 13], [65, 13], [65, -39], [-39, -39]], start: 0.13, dress: '#1f6f8b' }, // the souq, then past the hospital
];
const CATS = ['#e08a3c', '#8d8f96', '#f3ece0', '#33302f', '#c9a27a', '#e08a3c', '#6f5a49', '#f3ece0', '#8d8f96', '#33302f', '#d9b48a', '#a8653a']; // one fur each
const CAT_SIDE = 1.55; // a cat keeps this far from the middle of the street, clear of the stalls and lamps
const CAT_AREA = 70; // cats stay on the streets between the houses, not on the ring along the wall
const FLOCK = 9;
const PATCHES = [{ x0: -6, x1: 6, z0: 8, z1: 10 }, { x0: -6, x1: 6, z0: -10, z1: -8 }]; // both sides of the square
const PERCHED = 1.8; // on the mosque they are drawn larger, to be seen from the ground
const PAVED = 0.1; // the height of its paving there

const CAMEL_SPEED = 1.15;
const CAT_SPEED = 0.95;
const HIP = 1.42; // a camel's
const PAW = 0.24; // a cat's hip

// ---- What they look like -------------------------------------------------------------------------------------------
const ball = (w = 14, h = 10) => new THREE.SphereGeometry(1, w, h);
const tube = (top, bottom, h, n = 10) => new THREE.CylinderGeometry(top, bottom, h, n);
const bend = (points, r, n = 14) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), n, r, 9);

function shapes() {
  const b = new Batch();
  const FUR = '#c79a63';
  const DARK = '#8a6238';
  // camel: the cloth on its back is white here and gets its color from the animal
  b.add('camel', ball(18, 12), mat(0, 1.72, 0, 0.42, 0.46, 0.98), FUR);
  b.add('camel', ball(), mat(0, 1.7, 0.62, 0.36, 0.44, 0.42), FUR);
  b.add('camel', ball(), mat(0, 2.17, -0.08, 0.27, 0.4, 0.42), FUR);
  b.add('camel', ball(10, 8), mat(0, 2.5, -0.08, 0.16, 0.13, 0.22), DARK);
  b.add('camel', bend([[0, 1.85, -0.92], [0, 1.62, -1.08], [0, 1.2, -1.08]], 0.035, 8), null, FUR);
  b.add('camel', ball(8, 6), mat(0, 1.14, -1.08, 0.06, 0.13, 0.06), DARK);
  for (const s of [-1, 1]) for (const z of [-0.42, 0, 0.36]) b.add('camel', tube(0.012, 0.035, 0.2, 6), mat(s * 0.45, 1.54, z), '#f0c34e');
  // the cloth: over the hump and down both sides
  b.add('cloth', new THREE.CylinderGeometry(0.5, 0.5, 1.02, 20, 1, true, -Math.PI * 0.62, Math.PI * 1.24), mat(0, 1.8, -0.03, 0.96, 1, 1.02, -Math.PI / 2), '#ffffff');
  b.add('neck', bend([[0, -0.02, -0.12], [0, -0.1, 0.32], [0, 0.32, 0.62], [0, 0.92, 0.68]], 0.155), null, FUR);
  b.add('neck', ball(), mat(0, 1.0, 0.74, 0.15, 0.17, 0.2), FUR);
  b.add('neck', ball(), mat(0, 0.93, 0.98, 0.11, 0.115, 0.23, 0.15), FUR);
  b.add('neck', ball(10, 8), mat(0, 0.9, 1.15, 0.095, 0.085, 0.09), DARK);
  b.add('neck', ball(10, 8), mat(0, 1.13, 0.66, 0.1, 0.09, 0.12), DARK);
  b.add('neck', new THREE.TorusGeometry(0.125, 0.018, 6, 16), mat(0, 0.94, 0.92, 1, 1, 1, 0.15), '#b3262e');
  for (const s of [-1, 1]) {
    b.add('neck', ball(8, 6), mat(s * 0.13, 1.14, 0.62, 0.035, 0.085, 0.05, -0.3, 0, -s * 0.5), DARK);
    b.add('neck', ball(8, 6), mat(s * 0.125, 1.04, 0.84, 0.03, 0.035, 0.035), '#17100b');
  }
  b.add('hoof', ball(10, 8), mat(0, 0.02, 0, 0.15, 0.17, 0.17), FUR);
  b.add('hoof', tube(0.15, 0.085, 0.72), mat(0, -0.34, 0), FUR);
  b.add('hoof', ball(10, 8), mat(0, -0.71, 0, 0.1, 0.1, 0.1), DARK);
  b.add('hoof', tube(0.075, 0.06, 0.62), mat(0, -1.02, 0), FUR);
  b.add('hoof', ball(10, 6), mat(0, -1.36, 0.035, 0.115, 0.06, 0.15), DARK);

  // cat, white here
  b.add('cat', ball(10, 8), mat(0, 0.31, 0, 0.105, 0.115, 0.26), '#ffffff');
  b.add('cat', ball(10, 8), mat(0, 0.45, 0.3, 0.105, 0.098, 0.1), '#ffffff');
  b.add('cat', ball(6, 5), mat(0, 0.425, 0.385, 0.05, 0.036, 0.035), '#ffffff');
  b.add('cat', ball(6, 5), mat(0, 0.438, 0.42, 0.014, 0.011, 0.01), '#d98a8a');
  for (const s of [-1, 1]) {
    b.add('cat', new THREE.ConeGeometry(0.05, 0.085, 5), mat(s * 0.062, 0.548, 0.285, 1, 1, 0.7, 0, 0, -s * 0.18), '#d8d0c8');
    b.add('cat', ball(6, 5), mat(s * 0.045, 0.468, 0.386, 0.018, 0.021, 0.012), '#27331c');
  }
  for (const z of [-0.12, -0.02, 0.08]) b.add('cat', new THREE.TorusGeometry(1, 0.09, 4, 9, Math.PI), mat(0, 0.315, z, 0.096, 0.107 - Math.abs(z) * 0.06, 0.17), '#a89c92');
  b.add('tail', bend([[0, 0, 0], [0, 0.04, -0.14], [0, 0.18, -0.22], [0, 0.32, -0.19]], 0.024, 7), null, '#ffffff');
  b.add('paw', ball(6, 5), mat(0, 0, 0, 0.038, 0.05, 0.046), '#ffffff');
  b.add('paw', tube(0.036, 0.027, 0.22, 6), mat(0, -0.11, 0), '#ffffff');
  b.add('paw', ball(6, 5), mat(0, -0.215, 0.015, 0.034, 0.025, 0.045), '#ffffff');

  // pigeon
  b.add('pigeon', ball(12, 9), mat(0, 0.17, 0, 0.085, 0.085, 0.15, -0.25), '#8f99a8');
  b.add('pigeon', ball(10, 8), mat(0, 0.235, 0.105, 0.052, 0.085, 0.055, 0.25), '#3f7d6b');
  b.add('pigeon', ball(10, 8), mat(0, 0.325, 0.13, 0.043, 0.043, 0.048), '#65707f');
  b.add('pigeon', new THREE.ConeGeometry(0.014, 0.05, 6), mat(0, 0.318, 0.195, 1, 1, 1, Math.PI / 2), '#3a3330');
  b.add('pigeon', new THREE.BoxGeometry(0.09, 0.016, 0.15), mat(0, 0.135, -0.18, 1, 1, 1, -0.2), '#5b6472');
  for (const s of [-1, 1]) {
    b.add('pigeon', tube(0.008, 0.008, 0.1, 5), mat(s * 0.035, 0.05, 0.01), '#cf5a4c');
    b.add('pigeon', new THREE.BoxGeometry(0.035, 0.01, 0.06), mat(s * 0.035, 0.005, 0.025), '#cf5a4c');
    b.add('pigeon', ball(6, 5), mat(s * 0.038, 0.335, 0.142, 0.009, 0.011, 0.011), '#e8852b');
  }
  // a wing from the shoulder out to +x
  b.add('wing', ball(10, 6), mat(0.12, 0, -0.03, 0.13, 0.012, 0.09), '#a9b2bf');
  b.add('wing', ball(8, 6), mat(0.21, 0.002, -0.06, 0.07, 0.01, 0.075), '#4c5461');
  return b.build({});
}

// ---- Walking along a closed way ------------------------------------------------------------------------------------
class Way {
  constructor(points) {
    this.points = points;
    this.ends = [];
    this.length = points.reduce((sum, p, k) => {
      const q = points[(k + 1) % points.length];
      this.ends.push(sum + Math.hypot(q[0] - p[0], q[1] - p[1]));
      return this.ends[k];
    }, 0);
  }
  at(s) {
    s = ((s % this.length) + this.length) % this.length;
    const k = this.ends.findIndex((e) => s < e);
    const from = k ? this.ends[k - 1] : 0;
    const [a, b] = [this.points[k], this.points[(k + 1) % this.points.length]];
    const t = (s - from) / (this.ends[k] - from);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
  // round the corners: the middle between a bit behind and a bit ahead
  place(out, s, soft) {
    const [ax, az] = this.at(s - soft);
    const [bx, bz] = this.at(s + soft);
    out.x = (ax + bx) / 2;
    out.z = (az + bz) / 2;
    out.yaw = Math.atan2(bx - ax, bz - az);
  }
}

const smooth = (t) => t * t * (3 - 2 * t);
const turnTo = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * Math.min(1, k);

export class Animals {
  // graph: the crossings of the city's streets, as the residents use them
  constructor(scene, graph) {
    this.rng = mulberry32(41); // the camels and pigeons do the same after every load
    this.catRng = mulberry32(Math.floor(Math.random() * 2 ** 31)); // the cats are somewhere else on every visit
    this.graph = graph;
    const made = shapes();
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
    this.meshes = {};
    const count = { camel: 2, cloth: 2, neck: 2, hoof: 8, cat: CATS.length, tail: CATS.length, paw: CATS.length * 4, pigeon: FLOCK, wing: FLOCK * 2 };
    for (const [key, n] of Object.entries(count)) {
      const m = (this.meshes[key] = new THREE.InstancedMesh(made[key].geometry, key === 'cloth' || key === 'wing' ? cloth : material, n));
      m.castShadow = key !== 'tail' && key !== 'wing';
      m.frustumCulled = false; // they are all over the city
      scene.add(m);
    }
    const color = new THREE.Color();
    CAMELS.forEach((c, k) => this.meshes.cloth.setColorAt(k, color.set(c.dress)));
    CATS.forEach((c, k) => {
      color.set(c);
      this.meshes.cat.setColorAt(k, color);
      this.meshes.tail.setColorAt(k, color);
      for (let p = 0; p < 4; p++) this.meshes.paw.setColorAt(k * 4 + p, color);
    });

    this.camels = CAMELS.map((c, k) => {
      const way = new Way(c.way);
      return { way, s: c.start * way.length, phase: k * 2, x: 0, z: 0, yaw: 0 };
    });
    const homes = this._catHomes(CATS.length);
    this.cats = homes.map((node, k) => {
      const [sx, sz] = [this.catRng() < 0.5 ? -1 : 1, this.catRng() < 0.5 ? -1 : 1];
      const c = { node, sx, sz, ...this._corner(node, sx, sz), yaw: 0, phase: 0, go: 1, rest: 0, sway: k };
      this._catGoal(c);
      const t = this.catRng(); // somewhere along the street
      c.x += (c.goal.x - c.x) * t;
      c.z += (c.goal.z - c.z) * t;
      c.yaw = Math.atan2(c.goal.x - c.x, c.goal.z - c.z);
      return c;
    });
    this.patch = 0;
    this.pigeons = Array.from({ length: FLOCK }, () => ({ ...this._spot(0), y: 0, yaw: this.rng() * 6, goal: null, wait: this.rng() * 3, peck: this.rng() * 6, fly: null, flap: 0, size: 1 }));
    this.perches = null; // while there is a call to prayer: their places on the mosque
    this.update(0);
  }

  _spot(patch) {
    const p = PATCHES[patch];
    return { x: p.x0 + this.rng() * (p.x1 - p.x0), z: p.z0 + this.rng() * (p.z1 - p.z0) };
  }

  // crossings to start from, all over the city: no two next to each other while there are others left
  _catHomes(count) {
    const inside = ({ p }) => Math.abs(p.x) < CAT_AREA && Math.abs(p.y) < CAT_AREA;
    const left = this.graph.map((_, n) => n).filter((n) => inside(this.graph[n]));
    for (let k = left.length - 1; k > 0; k--) {
      const j = Math.floor(this.catRng() * (k + 1));
      [left[k], left[j]] = [left[j], left[k]];
    }
    const homes = [];
    for (const n of left) if (!this.graph[n].n.some((m) => homes.includes(m))) homes.push(n);
    return [...homes, ...left.filter((n) => !homes.includes(n))].slice(0, count);
  }

  // one of the four corners of a crossing
  _corner(node, sx, sz) {
    const { x, y } = this.graph[node].p;
    return { x: x + sx * CAT_SIDE, z: y + sz * CAT_SIDE };
  }

  // from its corner a cat goes along one of the two streets there, or crosses to another corner; not straight back
  _catGoal(c) {
    const here = this.graph[c.node];
    const ways = [
      { node: c.node, sx: -c.sx, sz: c.sz, cross: true },
      { node: c.node, sx: c.sx, sz: -c.sz, cross: true },
    ];
    for (const n of here.n) {
      const { x, y } = this.graph[n].p;
      if (Math.abs(x) > CAT_AREA || Math.abs(y) > CAT_AREA) continue;
      const [dx, dz] = [Math.sign(x - here.p.x), Math.sign(y - here.p.y)];
      if (dx === c.sx && !dz) ways.push({ node: n, sx: -c.sx, sz: c.sz });
      if (dz === c.sz && !dx) ways.push({ node: n, sx: c.sx, sz: -c.sz });
    }
    const back = (w) => c.last && w.node === c.last.node && w.sx === c.last.sx && w.sz === c.last.sz;
    const taken = (w) => !w.cross && this.cats?.some((o) => o !== c && o.node === w.node); // another cat is there
    let next = ways.filter((w) => !back(w) && !taken(w));
    if (!next.length) next = ways.filter((w) => !back(w));
    const w = next[Math.floor(this.catRng() * next.length)];
    // it lets a camel pass before it crosses
    if (w.cross && this.camels.some((m) => Math.hypot(m.x - c.x, m.z - c.z) < 7)) return false;
    c.last = { node: c.node, sx: c.sx, sz: c.sz };
    Object.assign(c, { node: w.node, sx: w.sx, sz: w.sz, goal: this._corner(w.node, w.sx, w.sz) });
    return true;
  }

  _set(key, k, parent, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1) {
    _e.set(rx, ry, rz);
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(sx, 1, 1));
    if (parent) _m.premultiply(parent);
    this.meshes[key].setMatrixAt(k, _m);
  }

  // people: the residents, who make room for a camel; pigeons fly off when a player comes too close
  update(dt, people = []) {
    this.camels.forEach((c, k) => this._camel(c, k, dt, people));
    this.cats.forEach((c, k) => this._cat(c, k, dt));
    this._flock(dt, people);
    for (const m of Object.values(this.meshes)) m.instanceMatrix.needsUpdate = true;
  }

  _camel(c, k, dt, people) {
    c.s += CAMEL_SPEED * dt;
    c.phase += dt * 2.6;
    c.way.place(c, c.s, 1.6);
    for (const w of people) if (!w.asleep && !w.drive && Math.abs(w.side) < 1.75 && Math.hypot(w.pos.x - c.x, w.pos.z - c.z) < 5) w.side += (w.side < 0 ? -1 : 1) * dt * 0.8;
    const step = Math.sin(c.phase);
    const body = _body.makeRotationY(c.yaw).setPosition(c.x, Math.abs(Math.cos(c.phase)) * 0.035, c.z);
    this._set('camel', k, body, 0, 0, 0, 0, 0, step * 0.02);
    this._set('cloth', k, body, 0, 0, 0, 0, 0, step * 0.02);
    this._set('neck', k, body, 0, 1.86, 0.88, Math.sin(c.phase * 2) * 0.045, Math.sin(c.phase * 0.23) * 0.16);
    // a camel moves both legs of one side together
    for (let l = 0; l < 4; l++) {
      const side = l % 2 ? 1 : -1;
      this._set('hoof', k * 4 + l, body, side * 0.23, HIP, l < 2 ? 0.6 : -0.6, side * step * 0.33 + (l < 2 ? 0.05 : -0.05));
    }
  }

  _cat(c, k, dt) {
    // now and then it stops and looks around
    if (c.rest > 0) c.rest -= dt;
    else if (this.catRng() < dt * 0.09) c.rest = 1.5 + this.catRng() * 3;
    c.go += ((c.rest > 0 ? 0 : 1) - c.go) * Math.min(1, dt * 5);
    const step = CAT_SPEED * c.go * dt;
    const [dx, dz] = [c.goal.x - c.x, c.goal.z - c.z];
    const far = Math.hypot(dx, dz);
    if (far > step) {
      c.x += (dx / far) * step;
      c.z += (dz / far) * step;
      c.yaw = turnTo(c.yaw, Math.atan2(dx, dz), dt * 5 * c.go);
    } else if (!this._catGoal(c)) c.rest = 1;
    c.phase += dt * 9 * c.go;
    c.sway += dt * 2;
    const body = _body.makeRotationY(c.yaw).setPosition(c.x, Math.abs(Math.sin(c.phase)) * 0.012 * c.go, c.z);
    this._set('cat', k, body, 0, 0, 0);
    this._set('tail', k, body, 0, 0.36, -0.23, 0, Math.sin(c.sway) * 0.35, Math.sin(c.sway) * 0.3);
    for (let l = 0; l < 4; l++) {
      const s = Math.sin(c.phase + (l === 0 || l === 3 ? 0 : Math.PI)) * 0.6 * c.go;
      this._set('paw', k * 4 + l, body, l % 2 ? 0.06 : -0.06, PAW, l < 2 ? 0.17 : -0.17, s);
    }
  }

  // During the call to prayer the whole flock stands on the mosque: `perches` are the places there, null sends it
  // back to the square. `already`: the call began a while ago, so they are up there from the start.
  gather(perches, already) {
    if (!!perches === !!this.perches) return;
    this.pigeons.forEach((b, k) => {
      const from = { x: b.x, y: b.y, z: b.z, size: b.size };
      const to = perches ? { ...perches[k], y: perches[k].y - PAVED, size: PERCHED } : { ...this._spot(this.patch), y: 0, size: 1 };
      if (already) return Object.assign(b, to, { fly: null, goal: null });
      // along the street of the square and then straight to the front of the mosque: not through a minaret
      const [up, down] = perches ? [to, from] : [from, to];
      b.fly = { t: -this.rng() * 0.12, from, to, turn: { x: up.x, z: down.z } };
    });
    this.perches = perches;
  }

  // on the way to the mosque or back
  _journey(b, dt) {
    const f = b.fly;
    f.t += dt / 11;
    if (f.t <= 0) return 0;
    const t = smooth(Math.min(1, f.t));
    const [ox, oz] = [b.x, b.z];
    const along = (a) => (1 - t) ** 2 * f.from[a] + 2 * t * (1 - t) * f.turn[a] + t * t * f.to[a];
    b.x = along('x');
    b.z = along('z');
    b.y = THREE.MathUtils.lerp(f.from.y, f.to.y, t) + Math.sin(t * Math.PI) ** 0.6 * 15;
    b.size = THREE.MathUtils.lerp(f.from.size, f.to.size, t);
    if (Math.hypot(b.x - ox, b.z - oz) > 0.001) b.yaw = turnTo(b.yaw, Math.atan2(b.x - ox, b.z - oz), dt * 8);
    b.flap += dt * 26;
    if (f.t >= 1) Object.assign(b, { fly: null, y: f.to.y, goal: null, wait: 1 + this.rng() });
    return Math.min(1, f.t * 30, Math.max(0, 1.01 - f.t) * 30);
  }

  _flock(dt, people) {
    const away = !this.perches && this.pigeons.every((b) => !b.fly) && people.some((w) => w.drive && this.pigeons.some((b) => Math.hypot(b.x - w.pos.x, b.z - w.pos.z) < 2.4));
    if (away) {
      this.patch = 1 - this.patch;
      const side = this.rng() < 0.5 ? -1 : 1; // round the minaret, not through it
      for (const b of this.pigeons) b.fly = { t: -this.rng() * 0.5, from: { x: b.x, z: b.z }, to: this._spot(this.patch), side: side * (8.5 + this.rng() * 2.5), up: 4.5 + this.rng() * 2 };
    }
    this.pigeons.forEach((b, k) => {
      let pitch = 0;
      let open = 0;
      if (b.fly?.turn) {
        open = this._journey(b, dt);
      } else if (this.perches) {
        b.yaw = turnTo(b.yaw, this.perches[k].yaw, dt * 4); // standing still, they look over the city
      } else if (b.fly) {
        const f = b.fly;
        f.t += dt / 4;
        if (f.t > 0) {
          const t = smooth(Math.min(1, f.t));
          const [ox, oz] = [b.x, b.z];
          b.x = f.from.x + (f.to.x - f.from.x) * t + Math.sin(t * Math.PI) * f.side;
          b.z = f.from.z + (f.to.z - f.from.z) * t;
          b.y = Math.sin(t * Math.PI) ** 0.7 * f.up;
          if (Math.hypot(b.x - ox, b.z - oz) > 0.001) b.yaw = turnTo(b.yaw, Math.atan2(b.x - ox, b.z - oz), dt * 8);
          open = Math.min(1, f.t * 12, (1.03 - f.t) * 12);
          b.flap += dt * 26;
          if (f.t >= 1) Object.assign(b, { fly: null, y: 0, goal: null, wait: 1 + this.rng() });
        }
      } else if (b.goal) {
        const [dx, dz] = [b.goal.x - b.x, b.goal.z - b.z];
        const far = Math.hypot(dx, dz);
        b.yaw = turnTo(b.yaw, Math.atan2(dx, dz), dt * 6);
        b.x += Math.sin(b.yaw) * 0.42 * dt;
        b.z += Math.cos(b.yaw) * 0.42 * dt;
        b.peck += dt * 11;
        pitch = Math.sin(b.peck) * 0.09;
        b.left -= dt;
        if (far < 0.25 || b.left < 0) (b.goal = null), (b.wait = 1 + this.rng() * 3);
      } else {
        // looking for crumbs
        b.wait -= dt;
        b.peck += dt * 5;
        pitch = Math.max(0, Math.sin(b.peck)) * 0.75;
        if (b.wait < 0) {
          const p = PATCHES[this.patch];
          const near = (v, lo, hi) => THREE.MathUtils.clamp(v + (this.rng() - 0.5) * 5, lo, hi);
          b.goal = { x: near(b.x, p.x0, p.x1), z: near(b.z, p.z0, p.z1) };
          b.left = 7;
        }
      }
      const body = _body.makeRotationFromEuler(_e.set(pitch, b.yaw, 0, 'YXZ')).scale(_s.setScalar(b.size)).setPosition(b.x, PAVED + b.y, b.z);
      _e.order = 'XYZ';
      this._set('pigeon', k, body, 0, 0, 0);
      for (const s of [0, 1]) {
        // folded along the body, or beating
        const beat = Math.sin(b.flap) * 0.9;
        const turn = THREE.MathUtils.lerp(-1.35, beat, open);
        const back = THREE.MathUtils.lerp(1.25, 0, open);
        _w.compose(_p.set((s ? 1 : -1) * 0.062, 0.215, 0.06), _q.setFromEuler(_e.set(0, 0, (s ? 1 : -1) * turn * open)), _s.set(1, 1, 1));
        _w.multiply(_m.makeRotationFromEuler(_e.set(-0.25 * (1 - open), (s ? 1 : -1) * back, 0)));
        if (!s) _w.multiply(_m.makeRotationY(Math.PI)).multiply(_m.makeScale(1, 1, -1));
        _w.premultiply(body);
        this.meshes.wing.setMatrixAt(k * 2 + s, _w);
      }
    });
  }
}
const [_m, _w, _body] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
const [_p, _s, _q, _e] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Euler()];
