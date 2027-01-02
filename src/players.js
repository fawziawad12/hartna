import * as THREE from 'three';
import { Batch } from './batch.js';
import { mat } from './city.js';
import { G } from './mall.js';
import { paint } from './landmark.js';
import { LIGHT } from './quality.js';
import { TEAMS } from './match.js';
import { CHEST, FLAT, ball, tube, part, wrap } from './tailor.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// What one sees of the match: two teams and a referee, the ball, the people in the seats and the scoreboards.
// Every part of the body is one mesh for all 23, so the whole match costs about a dozen draw calls.
const HIP = 0.86;
const KNEE = 0.4;
const SKINS = ['#ffdcc8', '#f1c9a5', '#e0ac85', '#c68b5e', '#a8714a', '#8d5a3b'];
const HAIR = ['#17110d', '#2b1a10', '#4a2d18', '#17110d', '#6e4a25'];
const KITS = [
  { shirt: '#fbfbfd', shorts: '#f6f6fa', socks: '#fbfbfd', ink: '#1c2350' },
  { shirt: null, shorts: '#1c3272', socks: '#1c3272', ink: '#f6c944' },
  { shirt: '#15161a', shorts: '#15161a', socks: '#15161a', ink: '#15161a' },
  { shirt: '#1f9a57', shorts: '#177a45', socks: '#1f9a57', ink: '#ffffff' }, // the keepers
  { shirt: '#f08a24', shorts: '#cf6f12', socks: '#f08a24', ink: '#22201c' },
];
const kitOf = (m) => KITS[m.team === 2 ? 2 : m.nr ? m.team : 3 + m.team];

// all shirts on one picture, 6 x 4: the front is at both edges of a shirt, the back with the number in the middle
const [COLS, ROWS] = [6, 4];
const shirts = (men) => paint([1536, 1024], (x, W, H) => {
  const [w, h] = [W / COLS, H / ROWS];
  for (const m of men) {
    const kit = kitOf(m);
    x.save();
    x.translate((m.i % COLS) * w, Math.floor(m.i / COLS) * h);
    x.beginPath();
    x.rect(0, 0, w, h);
    x.clip();
    if (kit.shirt) {
      x.fillStyle = kit.shirt;
      x.fillRect(0, 0, w, h);
      if (!m.team && m.nr) for (const a of [0.25, 0.75]) (x.fillStyle = '#d9b24a'), x.fillRect(w * a - 3, 0, 6, h);
    } else
      for (let k = 0; k < 14; k++) {
        x.fillStyle = k % 2 ? '#c01f4e' : '#2450b8';
        x.fillRect((k * w) / 14, 0, w / 14 + 1, h);
      }
    if (m.team < 2) {
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillStyle = kit.ink;
      x.font = '900 118px Cairo, sans-serif';
      const nr = String(m.nr + 1);
      if (!kit.shirt) (x.strokeStyle = '#121c40'), (x.lineWidth = 12), (x.lineJoin = 'round'), x.strokeText(nr, w / 2, h * 0.47);
      x.fillText(nr, w / 2, h * 0.47);
      x.font = '900 46px Cairo, sans-serif';
      for (const a of [0.07, 1.07, -0.93]) x.fillText(nr, w * a, h * 0.42);
    }
    x.restore();
  }
}, false);

const plain = (gs) => {
  const g = mergeGeometries(gs.map((a) => (a.index ? a.toNonIndexed() : a)));
  g.computeBoundingSphere();
  return g;
};
const one = (gs) => plain(gs.map((g) => (g.deleteAttribute('uv'), g)));
const at = (g, M) => g.clone().applyMatrix4(M);

function shapes() {
  const white = '#ffffff';
  const body = new THREE.LatheGeometry([[0.2, 0.84], [0.235, 0.9], [0.235, 1.05], [0.262, 1.3], [0.262, 1.44], [0.19, 1.55], [0.08, 1.6]].map(([r, y]) => new THREE.Vector2(r, y - HIP)), 20).scale(1, 1, 0.72);
  // around the head: skin, and what is always dark on it
  const head = [
    part(ball(0.185, 20, 16), white, { at: [0, 1.8 - HIP, 0], size: [0.95, 1.08, 0.98] }),
    part(tube(0.07, 0.085, 0.16), white, { at: [0, 1.6 - HIP, 0] }),
    part(ball(0.03, 8, 6), white, { at: [0, 1.775 - HIP, 0.185], size: [0.8, 1, 0.8] }),
    ...[-1, 1].map((s) => part(ball(0.04, 8, 6), white, { at: [s * 0.178, 1.79 - HIP, 0], size: [0.5, 1, 0.8] })),
  ];
  const marks = [];
  for (const s of [-1, 1]) {
    marks.push(part(ball(0.032, 10, 8), '#fffdf9', { at: [s * 0.068, 1.82 - HIP, 0.157], size: [0.9, 1.1, 0.5] }));
    marks.push(part(ball(0.019, 8, 6), '#22130d', { at: [s * 0.066, 1.82 - HIP, 0.171], size: [0.9, 1.15, 0.5] }));
  }
  marks.push(part(ball(0.03, 8, 6), '#8d3b32', { at: [0, 1.715 - HIP, 0.163], size: [1.3, 0.3, 0.4] }));
  const hair = [
    part(new THREE.SphereGeometry(0.198, 20, 9, 0, Math.PI * 2, 0, Math.PI * 0.47), white, { at: [0, 1.83 - HIP, -0.018], turn: [-0.28, 0, 0], size: [0.98, 1.08, 1] }),
    ...[-1, 1].map((s) => part(ball(0.03, 8, 6), white, { at: [s * 0.068, 1.872 - HIP, 0.158], turn: [0, 0, s * -0.1], size: [1.2, 0.28, 0.5] })),
  ];
  // an arm hangs from the shoulder, its elbow bent as runners do
  const fore = mat(0, -0.27, 0, 1, 1, 1, -1.15);
  const arm = [
    part(tube(0.05, 0.045, 0.28), white, { at: [0, -0.14, 0] }),
    part(ball(0.047, 10, 8), white, { at: [0, -0.27, 0] }),
    at(part(tube(0.045, 0.035, 0.25), white, { at: [0, -0.125, 0] }), fore),
    at(part(ball(0.05, 10, 8), white, { at: [0, -0.28, 0], size: [0.75, 1.2, 1] }), fore),
  ];
  const sleeve = [part(tube(0.075, 0.072, 0.2, 14), white, { at: [0, -0.1, 0] }), part(ball(0.078, 12, 8), white, {})];
  // a leg hangs from the hip; the lower half hangs from the knee
  const thigh = [part(tube(0.085, 0.064, KNEE, 14), white, { at: [0, -KNEE / 2, 0] }), part(ball(0.064, 10, 8), white, { at: [0, -KNEE, 0.004] })];
  const shorts = [part(tube(0.118, 0.13, 0.29, 16), white, { at: [0, -0.1, 0] })];
  const sock = [part(tube(0.06, 0.046, 0.34, 14), white, { at: [0, -0.2, -0.004] }), part(ball(0.06, 10, 6), white, { at: [0, -0.1, -0.022], size: [1, 1.7, 1] })];
  const boot = [part(ball(0.075, 12, 8), white, { at: [0, -0.385, 0.045], size: [0.78, 0.66, 1.75] })];
  const waist = [part(wrap([[0.19, 0.99 - HIP], [0.225, 0.95 - HIP], [0.235, 0.84 - HIP], [0.2, 0.74 - HIP], [0.0, 0.73 - HIP]].reverse(), { n: 18 }), white, { size: [1, 1, 0.74] })];
  return { body, ...Object.fromEntries(Object.entries({ head, marks, hair, arm, sleeve, thigh, shorts, sock, boot, waist }).map(([k, v]) => [k, one(v)])) };
}
// how many of each part one person has
const PARTS = { body: 1, head: 1, marks: 1, hair: 1, waist: 1, arm: 2, sleeve: 2, thigh: 2, shorts: 2, sock: 2, boot: 2 };

// somebody who sits and watches; the clothes have the colour of the team
function fanShapes() {
  const white = '#ffffff';
  const cloth = [];
  const rest = [];
  const few = (w, h) => (LIGHT ? [Math.ceil(w * 0.7), Math.ceil(h * 0.7)] : [w, h]);
  cloth.push(part(new THREE.LatheGeometry([[0.2, 0.42], [0.25, 0.9], [0.2, 1.12], [0.07, 1.18]].map(([r, y]) => new THREE.Vector2(r, y)), few(10, 1)[0]), white, { size: FLAT }));
  for (const s of [-1, 1]) {
    cloth.push(part(new THREE.CylinderGeometry(0.07, 0.06, 0.34, 6), white, { at: [s * 0.27, 0.92, 0.07], turn: [-0.5, 0, s * 0.18] }));
    rest.push(part(new THREE.CylinderGeometry(0.05, 0.045, 0.3, 6), '#e0ac85', { at: [s * 0.25, 0.72, 0.28], turn: [-1.25, 0, 0] }));
    rest.push(part(new THREE.CylinderGeometry(0.085, 0.075, 0.42, 6), '#2f3a52', { at: [s * 0.12, 0.5, 0.2], turn: [Math.PI / 2, 0, 0] }));
    rest.push(part(new THREE.CylinderGeometry(0.07, 0.055, 0.42, 6), '#2f3a52', { at: [s * 0.12, 0.27, 0.4] }));
    rest.push(part(new THREE.SphereGeometry(0.08, 6, 4), '#f0ece2', { at: [s * 0.12, 0.05, 0.45], size: [0.8, 0.6, 1.5] }));
  }
  rest.push(part(new THREE.SphereGeometry(0.185, ...few(12, 9)), '#e0ac85', { at: [0, 1.36, 0], size: [0.95, 1.08, 0.98] }));
  rest.push(part(new THREE.SphereGeometry(0.2, ...few(12, 5), 0, Math.PI * 2, 0, Math.PI * 0.47), '#22150e', { at: [0, 1.39, -0.02], turn: [-0.28, 0, 0] }));
  for (const s of [-1, 1]) rest.push(part(new THREE.SphereGeometry(0.02, 5, 4), '#1a100b', { at: [s * 0.066, 1.38, 0.172] }));
  return [one(cloth), one(rest)];
}

const M = new THREE.Matrix4();
const e = new THREE.Euler();
const q = new THREE.Quaternion();
const v = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);
const joint = (out, parent, x, y, z, rx = 0, ry = 0, rz = 0) => out.multiplyMatrices(parent, M.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), ONE));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

export class Players {
  // parent: the stadium's own group; glow: how strong the floodlights are
  constructor(parent, match, glow) {
    this.match = match;
    this.group = new THREE.Group();
    parent.add(this.group);
    const lit = (o = {}) => {
      const m = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide, ...o });
      // under the floodlights everything on the grass is bright, like the grass itself
      m.onBeforeCompile = (s) => {
        s.uniforms.uGlow = glow;
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uGlow * 0.45;');
      };
      m.customProgramCacheKey = () => 'player' + Object.keys(o);
      return m;
    };
    this.lit = lit;
    const cloth = lit({ vertexColors: true });
    const shirt = lit({ map: shirts(match.men) });
    const glowing = shirt.onBeforeCompile;
    shirt.onBeforeCompile = (s) => {
      glowing(s);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cell;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = (uv * 0.98 + 0.01 + cell) / vec2(${COLS}.0, ${ROWS}.0);`);
    };
    shirt.customProgramCacheKey = () => 'shirt';
    const g = shapes();
    this.parts = {};
    const n = match.men.length;
    for (const [key, each] of Object.entries(PARTS)) {
      const m = (this.parts[key] = new THREE.InstancedMesh(g[key], key === 'body' ? shirt : cloth, n * each));
      m.castShadow = key !== 'marks';
      m.frustumCulled = false;
      this.group.add(m);
    }
    g.body.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(match.men.flatMap((m) => [m.i % COLS, ROWS - 1 - Math.floor(m.i / COLS)])), 2));
    const c = new THREE.Color();
    for (const m of match.men) {
      const kit = kitOf(m);
      const skin = SKINS[(m.i * 5 + 2) % SKINS.length];
      const paintAll = (key, color) => {
        for (let k = 0; k < PARTS[key]; k++) this.parts[key].setColorAt(m.i * PARTS[key] + k, c.set(color));
      };
      for (const key of ['head', 'arm', 'thigh']) paintAll(key, skin);
      paintAll('hair', HAIR[(m.i * 3) % HAIR.length]);
      paintAll('sleeve', kit.shirt || '#2450b8');
      paintAll('shorts', kit.shorts);
      paintAll('waist', kit.shorts);
      paintAll('sock', kit.socks);
      paintAll('boot', ['#f4f4f4', '#e8402a', '#16181c', '#ffd23e'][m.i % 4]);
    }
    const leather = lit({ map: paint([512, 256], (x, w, h) => {
      x.fillStyle = '#fbfbf8';
      x.fillRect(0, 0, w, h);
      x.fillStyle = '#15171c';
      for (let a = 0; a < 5; a++) for (let b = 0; b < 3; b++) {
        x.beginPath();
        for (let k = 0; k < 5; k++) x.lineTo(((a + (b % 2) / 2 + 0.25) * w) / 5 + Math.cos(k * 1.2566) * 22, ((b + 0.5) * h) / 3 + Math.sin(k * 1.2566) * 20);
        x.fill();
      }
    }, false) });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), leather);
    this.ball.castShadow = true;
    this.group.add(this.ball);
    // a soft dark spot under everybody, so that they stand on the grass also where no shadow is drawn
    const spot = paint([64, 64], (x) => {
      const s = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      s.addColorStop(0, 'rgba(0,0,0,.5)');
      s.addColorStop(1, 'rgba(0,0,0,0)');
      x.clearRect(0, 0, 64, 64);
      x.fillStyle = s;
      x.fillRect(0, 0, 64, 64);
    }, false);
    this.spots = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: spot, transparent: true, depthWrite: false }), n + 1);
    this.spots.frustumCulled = false;
    this.group.add(this.spots);
    this.J = Array.from({ length: 6 }, () => new THREE.Matrix4());
  }

  update() {
    const k = Math.min(1, this.match.between);
    for (const m of this.match.men) this._pose(m, k);
    for (const p of Object.values(this.parts)) p.instanceMatrix.needsUpdate = true;
    const b = this.match.ball;
    const [x, y, z] = ['x', 'y', 'z'].map((a) => mix(b.was[a], b[a], k));
    const way = Math.hypot(x - this.ball.position.x, z - this.ball.position.z);
    if (way > 1e-4 && way < 3) this.ball.rotateOnWorldAxis(v.set(z - this.ball.position.z, 0, this.ball.position.x - x).normalize(), way / 0.17);
    this.ball.position.set(x, GRASS + y, z);
    this.spots.setMatrixAt(this.match.men.length, M.makeScale(0.6, 1, 0.6).setPosition(x, GRASS + 0.02, z));
    this.spots.instanceMatrix.needsUpdate = true;
  }

  _pose(m, k) {
    const { parts, J } = this;
    const [root, limb, low] = J;
    const x = mix(m.was.x, m.x, k);
    const z = mix(m.was.z, m.z, k);
    const yaw = mix(m.was.yaw, m.yaw, k);
    const run = Math.min(1, m.v / 6);
    const phase = m.phase + m.v * 0.05 * 1.75 * k;
    const t = this.match.time;
    let [lean, roll, up] = [run * 0.2, 0, Math.abs(Math.cos(phase)) * 0.07 * run];
    let armUp = 0;
    let crouch = m.v < 0.6 ? 0.1 : 0;
    // a keeper throws himself to the side
    const dive = m.dive > 0 && m.dive < 1.7 ? smooth(0, 0.28, m.dive) * (1 - smooth(1.15, 1.7, m.dive)) : 0;
    if (dive) {
      roll = -m.side * 1.35 * dive;
      up = 0.2 * dive + Math.sin(Math.min(1, m.dive / 0.5) * Math.PI) * 0.45;
      armUp = dive;
    }
    if (m.cheer) {
      armUp = 1;
      if (m.v < 2) up = Math.abs(Math.sin(t * 6 + m.i)) * 0.32;
    }
    root.compose(v.set(x, GRASS + HIP + up - crouch * 0.25, z), q.setFromEuler(e.set(lean, yaw, roll, 'YXZ')), ONE);
    for (const key of ['body', 'head', 'marks', 'hair', 'waist']) parts[key].setMatrixAt(m.i, root);
    e.order = 'XYZ';
    const swing = Math.sin(phase);
    const kick = m.kick < 0.5 ? m.kick / 0.5 : 1;
    for (const s of [0, 1]) {
      const side = s ? 1 : -1;
      const a = swing * side;
      // the thigh swings, and the knee bends most while the leg comes forward again
      let hip = -a * (0.15 + run * 0.75) * Math.min(1, m.v) - run * 0.22 + crouch * -1.4;
      let knee = (0.2 + run * 0.35 + Math.max(0, Math.cos(phase) * side) * (0.5 + run * 0.9)) * Math.min(1, m.v) + crouch * 2.6;
      if (s && kick < 1) {
        // back, and then through the ball
        const c = Math.sin(kick * Math.PI);
        hip = mix(hip, -1.15, c);
        knee = mix(knee, kick < 0.25 ? 1.2 : 0.1, c);
      }
      if (dive) (hip = mix(hip, s ? -0.5 : -0.1, dive)), (knee = mix(knee, s ? 0.9 : 0.3, dive));
      joint(limb, root, side * 0.105, 0, 0, hip - lean, 0, side * 0.03);
      parts.thigh.setMatrixAt(m.i * 2 + s, limb);
      parts.shorts.setMatrixAt(m.i * 2 + s, limb);
      joint(low, limb, 0, -KNEE, 0, knee);
      parts.sock.setMatrixAt(m.i * 2 + s, low);
      parts.boot.setMatrixAt(m.i * 2 + s, low);
      const wave = a * (0.15 + run * 0.85) + 0.15;
      joint(limb, root, side * 0.27, 1.45 - HIP, 0, mix(wave, -2.75 + Math.sin(t * 9 + m.i) * 0.15 * (m.cheer ? 1 : 0), armUp), 0, side * mix(0.16 + (1 - run) * 0.06, 0.25, armUp));
      parts.arm.setMatrixAt(m.i * 2 + s, limb);
      parts.sleeve.setMatrixAt(m.i * 2 + s, limb);
    }
    this.spots.setMatrixAt(m.i, M.makeScale(1.3, 1, 1.3).setPosition(x, GRASS + 0.015, z));
  }
}
const GRASS = 0.125;

// ---- The people in the seats -----------------------------------------------------------------------------------------
// Everybody who wrote 1 or 2 has a seat on the side of their team: real people, in the order in which they came.
export class Fans {
  constructor(parent, places, lit) {
    this.places = places; // for each team: [Matrix4, ...], the best seats first
    this.cheer = { value: new THREE.Vector3() }; // team 0, team 1, the time
    const [cloth, rest] = fanShapes();
    this.max = LIGHT === 2 ? 250 : LIGHT ? 700 : 3000;
    const moves = (o) => {
      const m = lit(o);
      const before = m.onBeforeCompile;
      m.onBeforeCompile = (s) => {
        before(s);
        s.uniforms.uCheer = this.cheer;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uCheer;').replace('#include <begin_vertex>', `#include <begin_vertex>
          float seat = instanceMatrix[3][0] * 3.7 + instanceMatrix[3][2] * 2.3;
          float joy = instanceMatrix[3][2] > 0.0 ? uCheer.x : uCheer.y;
          transformed.y += joy * (0.12 + abs(sin(uCheer.z * 5.5 + seat)) * 0.34) + (1.0 - joy) * max(0.0, sin(uCheer.z * 1.3 + seat)) * 0.015 * position.y;`);
      };
      m.customProgramCacheKey = () => 'fan';
      return m;
    };
    const m = moves({ vertexColors: true });
    this.meshes = [cloth, rest].map((g) => {
      const mesh = new THREE.InstancedMesh(g, m, this.max);
      mesh.count = 0;
      mesh.frustumCulled = false;
      parent.add(mesh);
      return mesh;
    });
    this.names = [];
  }

  // people: [[username, team], ...] in the order they came
  // A phone draws only the first hundreds, but always `me`, whoever looks at the page.
  set(people, me) {
    const sig = people.length + (people.at(-1)?.[0] || '') + '/' + me;
    if (sig === this.sig) return;
    this.sig = sig;
    const next = [0, 0];
    this.names = [];
    this.taken = new Set();
    const c = new THREE.Color();
    for (const [name, team] of people) {
      const place = this.places[team][next[team]++];
      if (!place || (this.names.length >= this.max - 1 && name !== me)) continue;
      const k = this.names.length;
      for (const mesh of this.meshes) mesh.setMatrixAt(k, place.matrix);
      this.meshes[0].setColorAt(k, c.set(team ? (next[1] % 2 ? '#2450b8' : '#bd1d4c') : next[0] % 5 ? '#fbfbfd' : '#e4dcf3'));
      this.meshes[1].setColorAt(k, c.set('#ffffff'));
      this.names.push({ name, team, place });
      this.taken.add(place.id);
    }
    for (const mesh of this.meshes) {
      mesh.count = this.names.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  // seats where a player sits now: the one who waited there for them gets up
  mask(ids) {
    const sig = this.sig + [...ids].join();
    if (sig === this.masked) return;
    this.masked = sig;
    this.names.forEach((f, k) => {
      const away = ids.has(f.place.id);
      if (away === !!f.away) return;
      f.away = away;
      for (const mesh of this.meshes) {
        mesh.setMatrixAt(k, away ? M.makeScale(0, 0, 0) : f.place.matrix);
        mesh.instanceMatrix.needsUpdate = true;
      }
    });
  }

  update(dt, time, joy) {
    const c = this.cheer.value;
    c.x += ((joy === 0 ? 1 : 0) - c.x) * Math.min(1, dt * 5);
    c.y += ((joy === 1 ? 1 : 0) - c.y) * Math.min(1, dt * 5);
    c.z = time % 1000;
  }
}

// ---- The two big scoreboards -----------------------------------------------------------------------------------------
export class Board {
  constructor(parent, spots, lit) {
    this.canvas = Object.assign(document.createElement('canvas'), { width: 1024, height: 320 });
    this.map = new THREE.CanvasTexture(this.canvas);
    this.map.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.MeshBasicMaterial({ map: this.map, toneMapped: false });
    const b = new Batch();
    for (const P of spots) {
      b.add('wood', G.box, P.clone().multiply(mat(0, 0, -0.25, 20.8, 7, 0.4)), '#4a2f1b');
      for (const s of [-1, 1]) b.add('wood', G.box, P.clone().multiply(mat(s * 8, -5, -0.3, 0.5, 6, 0.5)), '#6b4528');
      const m = new THREE.Mesh(new THREE.PlaneGeometry(20, 6.25), face);
      m.applyMatrix4(P);
      parent.add(m);
    }
    for (const m of Object.values(b.build({ wood: lit({ vertexColors: true }) }))) parent.add(m);
  }
  show(score, line) {
    const sig = score + line;
    if (sig === this.sig) return;
    this.sig = sig;
    const x = this.canvas.getContext('2d');
    x.direction = 'rtl';
    x.fillStyle = '#1b120b';
    x.fillRect(0, 0, 1024, 320);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    TEAMS.forEach((t, k) => {
      const mid = k ? 220 : 804;
      x.fillStyle = k ? '#a31941' : '#f4f3fa';
      x.fillRect(mid - 200, 22, 400, 78);
      if (k) (x.fillStyle = '#1d3f94'), x.fillRect(mid - 200, 22, 200, 78);
      x.fillStyle = k ? '#ffe08a' : '#1c2350';
      x.font = '900 56px Cairo, sans-serif';
      x.fillText(t.ar, mid, 64);
      x.fillStyle = '#ffcf63';
      const text = String(score[k]);
      x.font = `900 ${text.length > 4 ? 100 : 140}px Cairo, sans-serif`;
      x.fillText(text, mid, 180);
    });
    x.fillStyle = '#fff4d8';
    x.font = '900 90px Cairo, sans-serif';
    x.fillText('-', 512, 172);
    x.font = '700 40px Cairo, sans-serif';
    x.fillText(line, 512, 284);
    this.map.needsUpdate = true;
  }
}
