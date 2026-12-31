import * as THREE from 'three';
import { Batch } from './batch.js';
import { mat } from './city.js';
import { makeLabel } from './labels.js';

// The cars people own, with the owner's name over the roof. They go round one after the other in the middle of the
// streets, stop for players and camels, and the residents make room for them (w.aside in residents.js).
// Every car looks towards +z. All of them together are four draw calls and a name each.
const WAY = [[-13, -65], [39, -65], [39, 65], [-13, 65]]; // streets with nothing in the middle, and no camel along them
const SPEED = 3.4;
const LENGTH = 3.3;
const GAP = 5.2; // from the middle of one car to the next
const PATIENCE = 6; // seconds a car waits for somebody who just stands there
const WHEEL = 0.33;
const WHEELS = [[-0.7, 1.02], [0.7, 1.02], [-0.7, -1.02], [0.7, -1.02]];
const MOST = 40;
const PAINT = ['#c8322b', '#1f78a8', '#e0a92e', '#2f8f63', '#7d3f98', '#e7e2d6', '#d9662b', '#2b3a55'];

const ends = [];
const AROUND = WAY.reduce((sum, p, k) => {
  const q = WAY[(k + 1) % WAY.length];
  ends.push(sum + Math.hypot(q[0] - p[0], q[1] - p[1]));
  return ends[k];
}, 0);
const at = (s) => {
  s = ((s % AROUND) + AROUND) % AROUND;
  const k = ends.findIndex((e) => s < e);
  const from = k ? ends[k - 1] : 0;
  const [a, b] = [WAY[k], WAY[(k + 1) % WAY.length]];
  const t = (s - from) / (ends[k] - from);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
};

function shapes() {
  const b = new Batch();
  const ball = new THREE.SphereGeometry(1, 16, 10);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const lying = new THREE.CylinderGeometry(1, 1, 1, 18).rotateZ(Math.PI / 2);
  // an old round car: the paint is white here and gets its color from the owner
  b.add('paint', new THREE.CapsuleGeometry(0.42, 2.15, 6, 16).rotateX(Math.PI / 2), mat(0, 0.66, 0, 1.55, 0.8, 1), '#ffffff');
  b.add('paint', ball, mat(0, 1.02, -0.18, 0.66, 0.56, 1.0), '#ffffff');
  for (const [x, z] of WHEELS) b.add('paint', ball, mat(x * 0.95, 0.52, z, 0.2, 0.36, 0.5), '#ffffff');
  // glass, bumpers and lamps
  b.add('trim', ball, mat(0, 1.05, -0.14, 0.62, 0.44, 1.03), '#22333f');
  b.add('trim', ball, mat(0, 1.07, -0.18, 0.69, 0.4, 0.72), '#22333f');
  b.add('trim', box, mat(0, 0.42, 1.56, 1.24, 0.12, 0.1), '#d8d8d4');
  b.add('trim', box, mat(0, 0.42, -1.56, 1.24, 0.12, 0.1), '#d8d8d4');
  b.add('trim', box, mat(0, 0.56, 1.5, 0.5, 0.16, 0.08), '#3a3a3a');
  for (const s of [-1, 1]) {
    b.add('lamp', ball, mat(s * 0.45, 0.72, 1.38, 0.15, 0.15, 0.1), '#fff3c4');
    b.add('lamp', ball, mat(s * 0.45, 0.7, -1.4, 0.1, 0.1, 0.07), '#c81e1e');
    b.add('trim', box, mat(s * 0.655, 0.8, -0.02, 0.03, 0.035, 0.2), '#d8d8d4');
  }
  b.add('wheel', lying, mat(0, 0, 0, 0.2, WHEEL, WHEEL), '#211e1c');
  b.add('wheel', lying, mat(0, 0, 0, 0.23, 0.17, 0.17), '#cfcfca');
  b.add('wheel', box, mat(0, 0, 0, 0.24, 0.06, 0.3), '#8b8b86');
  return b.build({});
}

export class Cars {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.sig = '';
  }

  // list: the residents of the city; whoever owns a car has it on the street
  set(list) {
    const owners = list.flatMap((r) => r.assets.filter((a) => a.type === 'car').map((a) => ({ id: a.id, username: r.username }))).sort((a, b) => a.id - b.id).slice(0, MOST);
    const sig = owners.map((o) => o.id + o.username).join();
    if (sig === this.sig) return;
    this.sig = sig;
    for (const c of this.list) {
      this.scene.remove(c.label);
      c.label.material.map.dispose();
      c.label.material.dispose();
    }
    if (owners.length && !this.meshes) this._make();
    const color = new THREE.Color();
    this.list = owners.map((o, k) => {
      this.meshes.paint.setColorAt(k, color.set(PAINT[o.id % PAINT.length]));
      const label = makeLabel(`🚗 @${o.username}`);
      this.scene.add(label);
      return { ...o, label, s: (k * AROUND) / owners.length + 20, v: SPEED, roll: 0, wait: 0, x: 0, z: 0, yaw: 0 };
    });
    if (!this.meshes) return;
    if (this.meshes.paint.instanceColor) this.meshes.paint.instanceColor.needsUpdate = true;
    this.meshes.paint.count = this.meshes.trim.count = this.meshes.lamp.count = owners.length;
    this.meshes.wheel.count = owners.length * 4;
  }

  _make() {
    const made = shapes();
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.15 });
    const trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
    const lamp = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.meshes = {};
    for (const [key, material, n] of [['paint', paint, MOST], ['trim', trim, MOST], ['lamp', lamp, MOST], ['wheel', trim, MOST * 4]]) {
      const m = (this.meshes[key] = new THREE.InstancedMesh(made[key].geometry, material, n));
      m.castShadow = key === 'paint';
      m.frustumCulled = false; // they are all over the city
      this.scene.add(m);
    }
  }

  // people: the residents; others: [{ x, z }] that cars stop for too
  update(dt, people, others, camera, labels) {
    if (!this.list.length) return;
    const stops = [...others];
    for (const w of people) if (w.drive) stops.push(w.drive);
    const [m, q, p, one, axis] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(1, 1, 1), new THREE.Euler()];
    const wheel = new THREE.Matrix4();
    this.list.forEach((c, k) => {
      const next = this.list[(k + 1) % this.list.length];
      const gap = next === c ? Infinity : (((next.s - c.s) % AROUND) + AROUND) % AROUND;
      const [fx, fz] = [Math.sin(c.yaw), Math.cos(c.yaw)];
      const blocked = stops.some((o) => {
        const ahead = (o.x - c.x) * fx + (o.z - c.z) * fz;
        return ahead > 0 && ahead < LENGTH / 2 + 2.2 && Math.abs((o.x - c.x) * fz - (o.z - c.z) * fx) < 1.3;
      });
      c.wait = blocked ? c.wait + dt : Math.max(0, c.wait - dt * 3);
      const goal = gap < GAP ? 0 : blocked && c.wait < PATIENCE ? 0 : blocked ? 1 : SPEED;
      c.v += (goal - c.v) * Math.min(1, dt * (goal < c.v ? 7 : 1.6));
      c.s += c.v * dt;
      c.roll += (c.v * dt) / WHEEL;
      // round the corners: the middle between a bit behind and a bit ahead
      const [ax, az] = at(c.s - 2);
      const [bx, bz] = at(c.s + 2);
      Object.assign(c, { x: (ax + bx) / 2, z: (az + bz) / 2, yaw: Math.atan2(bx - ax, bz - az) });
      m.compose(p.set(c.x, 0, c.z), q.setFromEuler(axis.set(0, c.yaw, 0)), one);
      this.meshes.paint.setMatrixAt(k, m);
      this.meshes.trim.setMatrixAt(k, m);
      this.meshes.lamp.setMatrixAt(k, m);
      WHEELS.forEach(([x, z], n) => this.meshes.wheel.setMatrixAt(k * 4 + n, wheel.copy(m).multiply(mat(x, WHEEL, z, 1, 1, 1, c.roll))));
      const far = THREE.MathUtils.clamp(camera.position.distanceTo(p) / 22, 1, 4.2);
      c.label.position.set(c.x, 2 + far * 0.25, c.z);
      c.label.scale.set(c.label.userData.baseScale.x * far, c.label.userData.baseScale.y * far, 1);
      c.label.visible = labels;
    });
    for (const mesh of Object.values(this.meshes)) mesh.instanceMatrix.needsUpdate = true;
    // whoever strolls near a car goes to the side of the street until it has passed
    for (const w of people) {
      if (w.asleep || w.drive) continue;
      const near = this.list.some((c) => Math.abs(c.x - w.pos.x) < 7 && Math.abs(c.z - w.pos.z) < 7);
      w.aside = THREE.MathUtils.clamp((w.aside || 0) + (near ? dt : -dt) * 1.6, 0, 1);
    }
  }
}
