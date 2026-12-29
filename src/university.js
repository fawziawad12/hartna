import * as THREE from 'three';
import { mat, S } from './city.js';
import { G, shade } from './mall.js';
import { Landmark, MARBLE, WOOD, archFrame, archTop, extrude, floorPlane, khatam, paint, pane, signMesh, tiled } from './landmark.js';
import { GOLD, ltr } from './signs.js';
import { makeLabel } from './labels.js';

// The university (جامعة الشام): the idea that got the most likes under the reel of 2026-12-28.
//
// - It fills three blocks along the southern wall and has its garden across the street, on a block of its own.
// - Everything here is seen from the middle of the building with the front towards +z; the whole group is turned, so
//   that the front looks at the city (north).
// - Striped stone, as in the old houses of Damascus: basalt, cream and rose.
// - Its doors are still closed: FAWZI opens it later, and then everybody studies. Only the garden can be walked now.
// - The clock on the tower shows the time of the city (Riyadh).
export const UNIVERSITY = { name: 'جامعة الشام', by: 'ha_alhusein' };
export const UNIVERSITY_BLOCKS = [[0, 3], [1, 3], [2, 3], [1, 2]];
export const UNIVERSITY_POS = { x: S, z: 3 * S };
// the building's own land (the garden stands between streets that stay open)
export const onUniversity = (x, z) => Math.abs(x - UNIVERSITY_POS.x) < 36.5 && Math.abs(z - UNIVERSITY_POS.z) < 10.5;

// ---- Measures ----------------------------------------------------------------------------------------------------
const FLOOR = 0.42; // three low steps
const MAIN = { x: 22, z0: -10, z1: -1.6, h: 12.4 }; // the long middle part
const WING = { x0: 22, x1: 36, z0: -10, z1: 9.4, h: 14 }; // a pavilion at each end that comes forward to the street
const FLOORS = [[1.2, 1.55], [5.5, 1.35], [9.1, 1.35]]; // [sill, height to the curve] of the windows on each floor
const PORTAL = { x: 6.6, z: 2.6, h: 18.2 };
const TOWER = { r: 3.7, z: -5.6, h: 29.6 };
const GARDEN = { x: 10, z0: 16, z1: 36 };

const CREAM = '#f6ecd8';
const ROSE = '#d99a78';
const BASALT = '#4b4a50';
const NAVY = '#1c3358';
const PETROL = '#1f6d78';
const GREEN = '#4f7d38';
const GRASS = '#7fa552';

const noise = (k) => (k = Math.sin(k) * 43758.5) - Math.floor(k);
// courses of stone, 4 x 4 m: one colour for each of the eight rows
const courses = (rows) => paint([512, 512], (c, w, h) => {
  const row = h / 8;
  c.fillStyle = '#b9a88c';
  c.fillRect(0, 0, w, h);
  for (let y = 0; y < 8; y++)
    for (let x = -1; x < 5; x++) {
      c.fillStyle = '#' + new THREE.Color(rows[y]).multiplyScalar(0.92 + noise(y * 12.9 + x * 78.2) * 0.08).getHexString();
      c.fillRect(x * (w / 4) + (y % 2) * (w / 8), y * row, w / 4 - 2, row - 2);
    }
});
const PAINT = {
  // the ground floor: strong stripes
  marble: () => courses([CREAM, BASALT, CREAM, ROSE, CREAM, BASALT, CREAM, ROSE]),
  // the floors above: cream with a line of rose now and then
  stone: () => courses([CREAM, CREAM, CREAM, ROSE, CREAM, CREAM, CREAM, '#ead3b4']),
  // inlaid stars
  tile: () => paint([256, 256], (c, w) => {
    c.fillStyle = NAVY;
    c.fillRect(0, 0, w, w);
    for (const [x, y] of [[0, 0], [w, 0], [0, w], [w, w]]) khatam(c, x, y, w * 0.3, PETROL, '#e2bd6a', 6);
    khatam(c, w / 2, w / 2, w * 0.43, '#f6ecd8', '#e2bd6a', 7);
    khatam(c, w / 2, w / 2, w * 0.27, '#b8583f', '#e2bd6a', 5);
    khatam(c, w / 2, w / 2, w * 0.12, '#f6ecd8');
  }),
  // paving
  paving: () => paint([512, 512], (c, w) => {
    c.fillStyle = '#e9dfcb';
    c.fillRect(0, 0, w, w);
    c.strokeStyle = '#c9b796';
    c.lineWidth = 4;
    c.strokeRect(0, 0, w, w);
    khatam(c, w / 2, w / 2, w * 0.3, '#d9b596', '#8f8374', 5);
    khatam(c, w / 2, w / 2, w * 0.17, '#5d5b60');
    for (const [x, y] of [[0, 0], [w, 0], [0, w], [w, w]]) khatam(c, x, y, w * 0.13, '#5d5b60');
  }),
};
const cylX = G.cyl.clone().rotateZ(Math.PI / 2);
const cylZ = G.cyl.clone().rotateX(Math.PI / 2);
// a box with the courses of stone in their true size on every side
function stoneBox(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) * size[k >> 2][0]) / 4, (uv.getY(k) * size[k >> 2][1]) / 4);
  return g;
}

export class University extends Landmark {
  constructor(scene, materials) {
    super(materials);
    this.group = new THREE.Group();
    this.group.position.set(UNIVERSITY_POS.x, 0, UNIVERSITY_POS.z);
    this.group.rotation.y = Math.PI;
    scene.add(this.group);

    // the front never gets the sun, so its stone shines a little by itself
    const surface = (name, glow, o = {}) => {
      const map = PAINT[name]();
      return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#fff1dc', emissiveIntensity: glow, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, ...o });
    };
    this.shine = { value: 0 };
    const plain = (key) => {
      const m = materials[key].clone();
      m.onBeforeCompile = (sh) => {
        sh.uniforms.shine = this.shine;
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float shine;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * shine;');
      };
      return m;
    };
    this.glass = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.materials = {
      ...materials,
      solid: plain('solid'),
      gold: plain('gold'),
      stone: surface('stone', 0.34),
      marble: surface('marble', 0.34),
      tile: surface('tile', 0.3, { roughness: 0.4 }),
      paving: surface('paving', 0.12, { roughness: 0.6 }),
      glass: this.glass,
      dial: new THREE.MeshBasicMaterial({ vertexColors: true }),
    };
    this.surfaces = ['stone', 'marble', 'tile', 'paving'].map((k) => [this.materials[k], this.materials[k].emissiveIntensity]);
    this.lamps = [];

    this._ground();
    this._main();
    for (const s of [-1, 1]) this._wing(s);
    this._portal();
    this._tower();
    this._observatory();
    this._greenhouse();
    this._garden();
    this._add(this.group);
    this._clock();

    this.label = makeLabel(`🎓 ${UNIVERSITY.name}`, { height: 1.9, size: 60 });
    this.label.position.set(0, TOWER.h + 12, TOWER.z);
    this.group.add(this.label);
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(72, 15, 20).translate(0, 7.5, 0), new THREE.MeshBasicMaterial({ visible: false }));
    this.group.add(this.hit);
    this.setNight(0);
  }

  toWorld(x, y, z) {
    return new THREE.Vector3(UNIVERSITY_POS.x - x, y, UNIVERSITY_POS.z - z);
  }
  // nobody can be inside yet
  zone() {
    return null;
  }
  lit() {
    return false;
  }
  // where the camera stands after a tap
  get view() {
    return { look: [0, 9, 2], from: [-15, 13, 46], back: 26 };
  }
  // between the garden and the gate, looking at the gate
  get door() {
    const p = this.toWorld(0, 0, 13.4); // on the street: the fountain would stand in front of the camera
    return { x: p.x, z: p.z, yaw: 0 };
  }

  setNight(t) {
    this.glass.color.set('#dceaf0').lerp(new THREE.Color(2.5, 1.2, 0.48), t);
    this.materials.dial.color.setScalar(THREE.MathUtils.lerp(0.95, 0.74, t));
    this.shine.value = 0.3 * (1 - t * 0.62);
    for (const [m, glow] of this.surfaces) m.emissiveIntensity = glow * (1 - t * 0.62);
  }
  tick(camera) {
    const far = Math.hypot(camera.position.x - UNIVERSITY_POS.x, camera.position.z - UNIVERSITY_POS.z);
    this.label.visible = far > 44;
    const k = THREE.MathUtils.clamp(far / 90, 1, 2.6);
    this.label.scale.set(this.label.userData.baseScale.x * k, this.label.userData.baseScale.y * k, 1);
    const minute = Math.floor(Date.now() / 6e4);
    if (minute === this.minute) return;
    this.minute = minute;
    const m = (minute + 180) % 720; // Riyadh is three hours ahead, all year
    for (const [hand, turn] of this.hands) hand.rotation.z = -turn(m);
  }

  // ---- Small parts ------------------------------------------------------------------------------------------------
  wall(x0, x1, y0, y1, z0, z1, key = 'stone') {
    this.add(key, stoneBox(x1 - x0, y1 - y0, z1 - z0), mat((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  }
  cyl(x, y, z, r, h, color, key = 'solid') {
    this.add(key, G.cyl, mat(x, y, z, r, h, r), color);
  }
  ball(x, y, z, r, color, key = 'solid') {
    this.add(key, G.sphere, mat(x, y, z, r, r, r), color);
  }
  sign(text, w, h, x, y, z, yaw = 0, o = {}) {
    const m = signMesh(text, w, h, { bg: NAVY, ...o });
    m.position.set(x, y, z);
    m.rotation.y = yaw;
    this.group.add(m);
  }
  // a band of inlaid stars on a wall; it looks towards `yaw`
  frieze(x, y, z, w, h, yaw = 0) {
    this.add('tile', tiled(new THREE.PlaneGeometry(w, h), Math.max(1, Math.round(w / h)), 1), mat(x, y, z, 1, 1, 1, 0, yaw));
  }
  // a window on a wall that looks towards `yaw`
  _window(x, y, z, yaw, r, h, k = 0) {
    const F = mat(x, y, z, 1, 1, 1, 0, yaw);
    const on = (...a) => F.clone().multiply(mat(...a));
    this.add('glass', pane(r, h), on(0, 0, 0.03), noise(k * 3.7 + y) > 0.25 ? '#86b7c6' : '#6b8ea0');
    this.add('solid', archFrame(r, h, 0.2, 0.26), on(0, 0, 0.06), k % 2 ? CREAM : ROSE);
    this.add('solid', G.box, on(0, (h + r) / 2, 0.05, 0.07, h + r, 0.06), WOOD);
    this.add('solid', G.box, on(0, h * 0.62, 0.05, r * 2, 0.07, 0.06), WOOD);
    this.add('solid', G.box, on(0, -0.09, 0.14, r * 2 + 0.6, 0.18, 0.4), MARBLE);
  }
  // a door that is still closed, with the name of its faculty
  _door(x, z, yaw, text, [y, out] = [4.28, 0.2]) {
    const F = mat(x, FLOOR, z, 1, 1, 1, 0, yaw);
    const on = (...a) => F.clone().multiply(mat(...a));
    this.add('solid', pane(1.15, 2), on(0, 0, 0.05), WOOD);
    for (const s of [-1, 1]) for (const y of [0.55, 1.45]) this.add('solid', G.box, on(s * 0.55, y, 0.08, 0.78, 0.7, 0.06), '#865532');
    this.add('solid', G.box, on(0, 1.6, 0.09, 0.05, 3.2, 0.05), '#4a2913');
    for (const s of [-1, 1]) this.add('gold', G.sphere, on(s * 0.16, 1.1, 0.14, 0.07, 0.07, 0.07), GOLD);
    this.add('solid', archFrame(1.15, 2, 0.3, 0.4), on(0, 0, 0.1), BASALT);
    this.add('gold', archFrame(1.45, 2, 0.08, 0.3), on(0, 0, 0.1), GOLD);
    const p = new THREE.Vector3(0, y, out).applyMatrix4(F);
    this.sign(text, 3.1, 0.78, p.x, p.y, p.z, yaw, { font: 'Cairo, sans-serif' });
  }
  // the edge of a roof: a cornice and stepped merlons along x or z
  _edge(x0, x1, z0, z1, y, sides) {
    const run = (ax, az, bx, bz) => {
      const len = Math.hypot(bx - ax, bz - az);
      const yaw = Math.abs(bz - az) > 0.1 ? Math.PI / 2 : 0;
      this.box((ax + bx) / 2, y + 0.16, (az + bz) / 2, len + 0.7, 0.34, 0.7, MARBLE, 'solid', yaw);
      const n = Math.round(len / 1.5);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const [x, z] = [ax + (bx - ax) * t, az + (bz - az) * t];
        this.box(x, y + 0.6, z, 0.95, 0.56, 0.4, k % 2 ? CREAM : ROSE, 'solid', yaw);
        this.box(x, y + 1.02, z, 0.45, 0.32, 0.4, k % 2 ? CREAM : ROSE, 'solid', yaw);
      }
    };
    if (sides.includes('f')) run(x0, z1, x1, z1);
    if (sides.includes('b')) run(x0, z0, x1, z0);
    if (sides.includes('l')) run(x0, z0, x0, z1);
    if (sides.includes('r')) run(x1, z0, x1, z1);
  }

  // ---- The ground: a terrace with three steps, and the paving in front -----------------------------------------------
  _ground() {
    for (let k = 0; k < 3; k++) this.box(0, 0.07 + k * 0.14, -0.3 - k * 0.2, 73.4 - k * 0.8, 0.14, 20.6 - k * 0.8, shade('#e8dcc4', 1 - k * 0.03));
    this.add('paving', tiled(floorPlane, 29, 7), mat(0, FLOOR + 0.012, 4.2, 43.6, 1, 10.4));
    // lawns with roses, and trees that do not hide the front
    for (const s of [-1, 1]) {
      const x = s * 14.2;
      this.box(x, FLOOR + 0.1, 5.6, 11, 0.2, 5, GRASS);
      for (const z of [3.1, 8.1]) this.box(x, FLOOR + 0.28, z, 11.3, 0.5, 0.36, GREEN);
      for (const q of [-5.6, 5.6]) this.box(x + q, FLOOR + 0.28, 5.6, 0.36, 0.5, 5.2, GREEN);
      for (let k = 0; k < 26; k++) this.ball(x - 5 + noise(k * 5.1) * 10, FLOOR + 0.32, 3.7 + noise(k * 9.7) * 3.8, 0.2, ['#c63d5a', '#f4b6c2', '#fff4ec'][k % 3]);
      for (const q of [-3.6, 3.6]) this._cypress(x + q, 5.6, 4.6);
      this._lamp(s * 7.6, 8.6);
      this._lamp(s * 20.8, 8.6);
      // long pennants in the colours of the university
      this.cyl(s * 9.6, 5.4, 9.2, 0.09, 10, '#d8d2c4');
      this.ball(s * 9.6, 10.5, 9.2, 0.2, GOLD, 'gold');
      this.box(s * 9.6 + 0.85, 8, 9.2, 1.5, 4.4, 0.05, s > 0 ? NAVY : PETROL);
      this.add('gold', khatamShape, mat(s * 9.6 + 0.85, 8.6, 9.24, 0.5, 0.5, 1), GOLD);
      this.add('gold', khatamShape, mat(s * 9.6 + 0.85, 8.6, 9.16, 0.5, 0.5, 1, 0, Math.PI), GOLD);
    }
  }

  // ---- The long middle part, with an arcade along its foot ------------------------------------------------------------
  _main() {
    const { x, z0, z1, h } = MAIN;
    this.wall(-x, x, 0, 4.8, z0, z1, 'marble');
    this.wall(-x, x, 4.8, h, z0, z1);
    this.box(0, h + 0.05, (z0 + z1) / 2, x * 2, 0.1, z1 - z0, '#dccba8');
    this._edge(-x, x, z0, z1, h, 'fb');
    for (const s of [-1, 1]) {
      this.frieze(s * 14.3, 8.45, z1 + 0.03, 15.2, 0.66);
      for (let k = 0; k < 6; k++) {
        const q = s * (8.1 + k * 2.42);
        for (const [y, up] of FLOORS.slice(1)) this._window(q, y, z1, 0, 0.72, up, k + (s > 0 ? 0 : 9));
      }
      // the arcade: slender columns, a roof to stand on
      const bays = 5;
      const w = 15.4 / bays;
      for (let k = 0; k < bays; k++) {
        const q = s * (6.6 + w * (k + 0.5));
        this.add('marble', tiled(extrude(archTop(w, 1.95, w / 2 - 0.2, 0.95), 0.5), 0.25, 0.25), mat(q, 2.75, 1.1));
        if (k === 2) this._door(q, z1, 0, s > 0 ? 'كلية العلوم' : 'كلية الآداب', [4.78, 2.95]); // in front of the arcade
        else this._window(q, FLOORS[0][0], z1, 0, 0.72, FLOORS[0][1], k);
        this.box(q, 3.6, 0.5, 0.3, 0.42, 0.3, '#ffbe5c', 'lantern');
        this.cyl(q, 4.2, 0.5, 0.02, 0.8, '#3a2e25');
      }
      for (let k = 0; k <= bays; k++) {
        const q = s * (6.6 + w * k);
        this.cyl(q, 1.6, 1.1, 0.2, 2.3, MARBLE);
        this.box(q, 0.56, 1.1, 0.56, 0.3, 0.56, BASALT);
        this.box(q, 2.68, 1.1, 0.58, 0.18, 0.58, GOLD, 'gold');
      }
      this.box(s * 14.3, 4.78, -0.15, 15.4, 0.2, 3.1, MARBLE);
      this.box(s * 14.3, 5.62, 1.2, 15.4, 0.1, 0.16, WOOD);
      for (let k = 0; k < 20; k++) this.cyl(s * (6.9 + k * 0.79), 5.22, 1.2, 0.055, 0.8, CREAM);
    }
    // the side towards the city wall
    for (let k = 0; k < 15; k++) for (const [y, up] of FLOORS) this._window(-19.6 + k * 2.8, y, z0, Math.PI, 0.72, up, k);
  }

  // ---- The pavilions ---------------------------------------------------------------------------------------------------
  _wing(s) {
    const { x0, x1, z0, z1, h } = WING;
    const [a, b] = s > 0 ? [x0, x1] : [-x1, -x0];
    const mid = (a + b) / 2;
    this.wall(a, b, 0, 4.8, z0, z1, 'marble');
    this.wall(a, b, 4.8, h, z0, z1);
    this.box(mid, h + 0.05, (z0 + z1) / 2, b - a, 0.1, z1 - z0, '#dccba8');
    this._edge(a, b, z0, z1, h, 'fblr');
    for (const y of [4.8, 8.45]) {
      this.frieze(mid, y, z1 + 0.03, 13, 0.66);
      this.frieze(s * (x1 + 0.03), y, 0, 18, 0.66, (s * Math.PI) / 2);
      this.frieze(s * (x0 - 0.03), y, 4.6, 8.6, 0.66, (-s * Math.PI) / 2);
    }
    // the front: a door, and over it one tall window through two floors
    this._door(mid, z1, 0, s > 0 ? 'كلية الهندسة' : 'كلية الطب');
    for (const q of [-4.4, 4.4]) for (const [k, [y, up]] of FLOORS.entries()) this._window(mid + q, y, z1, 0, 0.95, up, k + (q > 0 ? 1 : 0));
    this.add('glass', pane(1.75, 4.6), mat(mid, 5.6, z1 + 0.04), '#86b7c6');
    this.add('solid', archFrame(1.75, 4.6, 0.32, 0.34), mat(mid, 5.6, z1 + 0.08), BASALT);
    this.add('gold', archFrame(2.07, 4.6, 0.1, 0.3), mat(mid, 5.6, z1 + 0.08), GOLD);
    for (const q of [-0.6, 0.6]) this.box(mid + q, 8.3, z1 + 0.08, 0.08, 5.4, 0.08, WOOD);
    for (const y of [7.2, 8.8, 10.2]) this.box(mid, y, z1 + 0.08, 3.5, 0.08, 0.08, WOOD);
    // the sides
    for (let k = 0; k < 6; k++) for (const [y, up] of FLOORS) this._window(s * x1, y, -7.6 + k * 2.95, (s * Math.PI) / 2, 0.8, up, k);
    for (let k = 0; k < 3; k++) for (const [y, up] of FLOORS) this._window(s * x0, y, 2.3 + k * 2.4, (-s * Math.PI) / 2, 0.72, up, k + 1);
    for (let k = 0; k < 4; k++) for (const [y, up] of FLOORS) this._window(mid - 4.5 + k * 3, y, z0, Math.PI, 0.8, up, k);
    // corner pillars with small turquoise hats
    for (const x of [a, b]) for (const z of [z0, z1]) {
      this.add('solid', G.oct, mat(x, h / 2 + 0.9, z, 0.62, h + 1.8, 0.62, 0, Math.PI / 8), CREAM);
      for (const y of [4.8, 8.45, h]) this.add('solid', G.oct, mat(x, y, z, 0.72, 0.3, 0.72, 0, Math.PI / 8), BASALT);
      this.add('solid', G.cone, mat(x, h + 2.7, z, 0.85, 1.7, 0.85), PETROL);
      this.ball(x, h + 3.65, z, 0.15, GOLD, 'gold');
    }
  }

  // ---- The gate -----------------------------------------------------------------------------------------------------------
  _portal() {
    const { x, z, h } = PORTAL;
    const r = 3.4;
    const up = 6.2;
    const back = MAIN.z1;
    // two strong sides, the arch between them, and the niche behind it
    for (const s of [-1, 1]) this.wall(Math.min(s * r, s * x), Math.max(s * r, s * x), 0, up, back, z, 'marble');
    this.add('marble', tiled(extrude(archTop(x * 2, h - up, r), z - back), 0.25, 0.25), mat(0, up, (z + back) / 2));
    this.add('solid', archFrame(r, up - FLOOR, 0.36, 0.3), mat(0, FLOOR, z), BASALT);
    this.add('gold', archFrame(r + 0.36, up - FLOOR, 0.14, 0.34), mat(0, FLOOR, z), GOLD);
    this.add('tile', tiled(pane(r, up - FLOOR), 1.1, 1.1), mat(0, FLOOR, back + 0.03));
    // rows of small niches that close the arch from behind
    for (let row = 0; row < 4; row++) {
      const y = 8.9 - row * 0.62;
      const half = r - Math.max(0, y - up) * 0.42;
      const n = 9 - (row % 2);
      for (let k = 0; k < n; k++) {
        const q = -half + ((k + 0.5) * half * 2) / n;
        this.add('solid', G.cone, mat(q, y, back + 1.6 - row * 0.42, half / n + 0.04, 0.72, 0.5, Math.PI), (k + row) % 2 ? CREAM : ROSE);
      }
      this.box(0, y + 0.42, back + 1.3 - row * 0.42, half * 2, 0.12, 1.4, k0(row));
    }
    // the big doors
    this.add('solid', pane(2.05, 3.4), mat(0, FLOOR, back + 0.12), WOOD);
    this.add('solid', archFrame(2.05, 3.4, 0.3, 0.5), mat(0, FLOOR, back + 0.16), CREAM);
    this.box(0, FLOOR + 2.7, back + 0.2, 0.08, 5.4, 0.08, '#3a200f');
    for (const s of [-1, 1]) {
      for (const y of [0.9, 2.4, 3.9]) {
        this.box(s * 1, FLOOR + y, back + 0.16, 1.5, 1.2, 0.08, '#865532');
        this.add('gold', khatamShape, mat(s * 1, FLOOR + y, back + 0.215, 0.42, 0.42, 1), GOLD);
      }
      this.add('gold', new THREE.TorusGeometry(0.2, 0.045, 6, 16), mat(s * 0.3, FLOOR + 1.7, back + 0.26), GOLD);
      // stone benches and lanterns in the niche, as in the old schools
      this.box(s * 2.9, FLOOR + 0.3, back + 2, 0.9, 0.6, 2.6, MARBLE);
      this.box(s * 4.9, 5.2, z + 0.3, 0.42, 0.75, 0.42, '#ffbe5c', 'lantern');
      this.add('gold', G.cone, mat(s * 4.9, 5.75, z + 0.3, 0.36, 0.4, 0.36), GOLD);
      this.add('solid', G.cyl, mat(s * x, h / 2, z, 0.42, h, 0.42), MARBLE);
      for (const y of [0.7, 4.8, 10.6, h]) this.add('gold', G.cyl, mat(s * x, y, z, 0.5, 0.2, 0.5), GOLD);
      this.ball(s * x, h + 0.55, z, 0.5, GOLD, 'gold');
      // two inlaid panels on both sides of the arch
      this.frieze(s * 4.95, 8.1, z + 0.03, 1.9, 1.9);
    }
    this.sign(UNIVERSITY.name, 11.4, 3.1, 0, 13.75, z + 0.12, 0, { small: `فكرة ${ltr('@' + UNIVERSITY.by)}` });
    this.box(0, 13.75, z + 0.03, 11.8, 3.5, 0.12, GOLD, 'gold');
    this.frieze(0, 16.6, z + 0.03, 12.2, 1.3);
    this.box(0, h, (z + back) / 2, x * 2 + 0.9, 0.44, z - back + 0.9, MARBLE);
    for (let k = -4; k <= 4; k++) if (Math.abs(k) > 1) this.box(k * 1.42, h + 0.62, z - 0.1, 0.85, 0.8, 0.5, k % 2 ? CREAM : ROSE);
    // not open yet: a cloth between the lanterns
    this.sign('الافتتاح قريباً', 5.4, 1.15, 0, 7.55, z + 0.2, 0, { bg: '#e9d7ae', ink: '#7a2f22' });
    this.sign('الافتتاح قريباً', 5.4, 1.15, 0, 7.55, z + 0.16, Math.PI, { bg: '#e9d7ae', ink: '#7a2f22' });
    this._emblem(0, h + 0.25, z - 1, 0.86);
  }
  // an open book with a graduate's cap on it
  _emblem(x, y, z, k) {
    for (const s of [-1, 1]) {
      const M = mat(x, y + 0.75, z, k, k, k, 0.5).multiply(mat(0, 0, 0, 1, 1, 1, 0, 0, s * 0.2));
      this.add('solid', G.box, M.clone().multiply(mat(s * 1.35, 0, 0, 2.7, 0.16, 2.6)), '#a5372f');
      this.add('solid', G.box, M.clone().multiply(mat(s * 1.28, 0.2, 0, 2.5, 0.28, 2.36)), '#fff9ea');
      for (let k = 0; k < 5; k++) this.add('solid', G.box, M.clone().multiply(mat(s * 1.3, 0.35, -0.8 + k * 0.4, 1.8, 0.02, 0.09)), '#8d8a80');
    }
    const C = mat(x, y + 2.3, z - 0.2, k, k, k, 0.16, 0.12, 0.06);
    const on = (key, g, m, c) => this.add(key, g, C.clone().multiply(m), c);
    on('solid', new THREE.CylinderGeometry(1.05, 1.15, 0.95, 24), mat(0, 0, 0), '#24457c');
    on('gold', new THREE.CylinderGeometry(1.17, 1.17, 0.14, 24), mat(0, -0.38, 0), GOLD);
    on('solid', G.box, mat(0, 0.55, 0, 3.1, 0.17, 3.1, 0, Math.PI / 4), '#2d5596');
    on('gold', G.sphere, mat(0, 0.7, 0, 0.17, 0.1, 0.17), GOLD);
    on('gold', G.box, mat(0.78, 0.66, 0.5, 1.9, 0.06, 0.09, 0, -0.57), GOLD);
    on('gold', G.cyl, mat(1.62, 0.1, 1.02, 0.05, 1.1, 0.05), GOLD);
    on('gold', G.cone, mat(1.62, -0.6, 1.02, 0.17, 0.6, 0.17), GOLD);
  }

  // ---- The clock tower -------------------------------------------------------------------------------------------------
  _tower() {
    const { r, z, h } = TOWER;
    this.wall(-r, r, MAIN.h, h, z - r, z + r);
    const faces = [0, 1, 2, 3].map((k) => (k * Math.PI) / 2);
    const on = (yaw, ...a) => mat(0, 0, z, 1, 1, 1, 0, yaw).multiply(mat(...a));
    for (const s of [-1, 1]) for (const q of [-1, 1]) {
      this.add('solid', G.oct, mat(s * r, (MAIN.h + h) / 2 + 0.6, z + q * r, 0.5, h - MAIN.h + 1.2, 0.5, 0, Math.PI / 8), CREAM);
      this.add('solid', G.cone, mat(s * r, h + 2, z + q * r, 0.62, 1.7, 0.62), PETROL);
      this.ball(s * r, h + 2.95, z + q * r, 0.13, GOLD, 'gold');
    }
    for (const y of [20.9, h]) this.box(0, y, z, r * 2 + 1, 0.42, r * 2 + 1, MARBLE);
    for (const yaw of faces) {
      const T = mat(0, 0, z, 1, 1, 1, 0, yaw);
      const put = (key, g, m, c) => this.add(key, g, T.clone().multiply(m), c);
      // the clock: a pale face in rings of basalt and gold on a panel of stars
      put('tile', tiled(new THREE.PlaneGeometry(6.2, 6.2), 4, 4), mat(0, 25.6, r + 0.03));
      put('solid', cylZ, mat(0, 25.6, r + 0.1, 2.7, 2.7, 0.2), BASALT);
      put('gold', new THREE.TorusGeometry(2.6, 0.14, 8, 40), mat(0, 25.6, r + 0.2), GOLD);
      put('dial', new THREE.CircleGeometry(2.45, 40), mat(0, 25.6, r + 0.22), '#fff6e0');
      for (let k = 0; k < 12; k++) {
        const a = (k * Math.PI) / 6;
        put('solid', G.box, mat(Math.sin(a) * 2.05, 25.6 + Math.cos(a) * 2.05, r + 0.24, k % 3 ? 0.1 : 0.2, k % 3 ? 0.36 : 0.6, 0.04, 0, 0, -a), NAVY);
      }
      // under the clock, seen over the roofs
      for (const q of [-1.5, 1.5]) {
        put('glass', pane(0.62, 1.7), mat(q, 15.2, r + 0.03), '#86b7c6');
        put('solid', archFrame(0.62, 1.7, 0.18, 0.2), mat(q, 15.2, r + 0.05), BASALT);
      }
      // the open room at the top
      put('stone', extrude(archTop(5.4, 2.4, 1.7), 0.5), mat(0, h + 2.4, 2.45));
      for (const q of [-2.2, 2.2]) put('stone', G.box, mat(q, h + 1.3, 2.45, 1, 2.3, 0.5));
    }
    this.box(0, h + 4.95, z, 6.4, 0.35, 6.4, MARBLE);
    this.box(0, h + 2.6, z, 0.9, 1.2, 0.9, '#ffbe5c', 'lantern');
    // a turquoise roof with eight sides and a golden star
    this.add('solid', new THREE.CylinderGeometry(0.15, 3.3, 5, 8, 1).rotateY(Math.PI / 8), mat(0, h + 7.6, z), PETROL);
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + Math.PI / 8;
      this.add('gold', G.box, mat(Math.sin(a) * 1.72, h + 7.6, z + Math.cos(a) * 1.72, 1, 1, 1, 0, a).multiply(mat(0, 0, 0, 0.1, 5.9, 0.1, -0.56)), GOLD);
    }
    this.cyl(0, h + 10.7, z, 0.07, 1.6, GOLD, 'gold');
    for (const yaw of [0, Math.PI]) this.add('gold', khatamShape, on(yaw, 0, h + 11.7, 0.02, 0.75, 0.75, 1), GOLD);
  }
  _clock() {
    this.hands = [];
    const ink = new THREE.MeshBasicMaterial({ color: '#16233f' });
    for (let k = 0; k < 4; k++) {
      const face = new THREE.Group();
      face.position.set(0, 0, TOWER.z);
      face.rotation.y = (k * Math.PI) / 2;
      for (const [len, wide, turn] of [[1.25, 0.2, (m) => (m / 720) * Math.PI * 2], [1.9, 0.13, (m) => ((m % 60) / 60) * Math.PI * 2]]) {
        const hand = new THREE.Mesh(new THREE.BoxGeometry(wide, len, 0.05).translate(0, len / 2 - 0.2, 0), ink);
        hand.position.set(0, 25.6, TOWER.r + 0.32);
        face.add(hand);
        this.hands.push([hand, turn]);
      }
      this.group.add(face);
    }
  }

  // ---- On the roofs of the pavilions: an observatory, and a glasshouse for plants -----------------------------------------
  _observatory() {
    const y = WING.h;
    const [x, z] = [29, -1];
    this.add('solid', new THREE.CylinderGeometry(4.3, 4.3, 2.2, 28), mat(x, y + 1.2, z), CREAM);
    this.add('gold', new THREE.CylinderGeometry(4.42, 4.42, 0.24, 28), mat(x, y + 2.3, z), GOLD);
    // the dome is open towards the sky in front, and the telescope looks out of it
    this.add('solid', new THREE.SphereGeometry(4.2, 28, 12, Math.PI * 0.6, Math.PI * 1.8, 0, Math.PI / 2), mat(x, y + 2.4, z), '#dfe7ea');
    this.add('solid', new THREE.SphereGeometry(4.05, 28, 12, Math.PI * 0.6, Math.PI * 1.8, 0, Math.PI / 2).scale(-1, 1, 1).rotateY(0), mat(x, y + 2.4, z, -1, 1, 1), NAVY);
    const T = mat(x, y + 3.2, z, 1, 1, 1, 0, 0).multiply(mat(0, 0, 0, 1, 1, 1, -0.7));
    this.add('solid', cylZ, T.clone().multiply(mat(0, 0, 1.6, 0.62, 0.62, 5.4)), NAVY);
    this.add('gold', cylZ, T.clone().multiply(mat(0, 0, 4.2, 0.74, 0.74, 0.4)), GOLD);
    this.add('gold', cylZ, T.clone().multiply(mat(0, 0, 1.4, 0.7, 0.7, 0.25)), GOLD);
    this.add('glass', new THREE.CircleGeometry(0.55, 20), T.clone().multiply(mat(0, 0, 4.42)), '#9fd8ec');
  }
  _greenhouse() {
    const y = WING.h;
    const [x, z] = [-29, -1];
    this.box(x, y + 0.35, z, 8.6, 0.7, 13, CREAM);
    // plants first, then the ribs around them; no glass, so that they stay visible
    for (let k = 0; k < 22; k++) {
      const [a, b] = [x - 3 + (k % 4) * 2, z - 5.4 + Math.floor(k / 4) * 2.1];
      this.ball(a, y + 1.2 + noise(k) * 0.5, b, 0.75, ['#4f8a45', '#6da04a', '#3c7238'][k % 3]);
      if (k % 3 === 0) this.ball(a + 0.4, y + 1.9, b + 0.2, 0.24, ['#f0b429', '#e4525b', '#f4b6c2'][(k / 3) % 3]);
    }
    const rib = new THREE.TorusGeometry(4.1, 0.09, 5, 20, Math.PI);
    for (let k = 0; k <= 6; k++) this.add('solid', rib, mat(x, y + 0.7, z - 6.3 + k * 2.1), '#ffffff');
    for (const a of [0.35, 0.9, Math.PI / 2, Math.PI - 0.9, Math.PI - 0.35]) this.box(x + Math.cos(a) * 4.1, y + 0.7 + Math.sin(a) * 4.1, z, 0.09, 0.09, 12.6, '#ffffff');
  }

  // ---- The garden across the street ----------------------------------------------------------------------------------------
  _garden() {
    const { x, z0, z1 } = GARDEN;
    const mid = (z0 + z1) / 2;
    this.box(0, 0.05, mid, x * 2, 0.1, z1 - z0, '#e4dcc9');
    this.add('paving', tiled(floorPlane, 4, 13), mat(0, 0.112, mid, 6, 1, z1 - z0));
    this.add('paving', tiled(floorPlane, 13, 4), mat(0, 0.108, mid, x * 2, 1, 6));
    for (const s of [-1, 1]) for (const q of [-1, 1]) {
      const [cx, cz] = [s * 6.4, mid + q * 6.4];
      this.box(cx, 0.17, cz, 6, 0.16, 6, GRASS);
      for (const e of [-1, 1]) {
        this.box(cx, 0.34, cz + e * 3, 6.3, 0.5, 0.34, GREEN);
        this.box(cx + e * 3, 0.34, cz, 0.34, 0.5, 6.3, GREEN);
      }
      // an orange tree in the middle and jasmine around it
      this.cyl(cx, 1.3, cz, 0.17, 2.4, '#6b4a2f');
      this.ball(cx, 3.1, cz, 1.45, GREEN);
      this.ball(cx + 0.7, 2.7, cz + 0.4, 0.95, '#5d8c42');
      for (let k = 0; k < 11; k++) this.ball(cx + Math.cos(k * 2.4) * 1.32, 2.6 + (k % 4) * 0.35, cz + Math.sin(k * 2.4) * 1.32, 0.15, '#f08a24');
      for (let k = 0; k < 18; k++) this.ball(cx + Math.cos(k * 2.4) * (1.6 + (k % 3) * 0.35), 0.36, cz + Math.sin(k * 2.4) * (1.6 + (k % 3) * 0.35), 0.17, k % 4 ? '#fffdf4' : '#f4d35e');
      this._lamp(s * 3.6, mid + q * 8.6);
      // benches along the way
      this.box(s * 3.75, 0.52, mid + q * 5.6, 0.7, 0.13, 2.2, WOOD);
      for (const e of [-0.8, 0.8]) this.box(s * 3.75, 0.28, mid + q * 5.6 + e, 0.55, 0.4, 0.2, MARBLE);
    }
    // the fountain, with the rings the old astronomers read the sky with
    const basin = (r, h, y, c, key = 'solid') => this.add(key, new THREE.CylinderGeometry(r, r, h, 8).rotateY(Math.PI / 8), mat(0, y, mid), c);
    basin(2.5, 0.7, 0.4, MARBLE);
    basin(2.56, 0.16, 0.42, BASALT);
    basin(2.2, 0.04, 0.76, '#4fb3c4', 'water');
    this.cyl(0, 1.2, mid, 0.32, 1.4, MARBLE);
    this.box(0, 1.95, mid, 0.9, 0.16, 0.9, BASALT);
    for (const [r, a, b] of [[1.25, 0, 0], [1.2, Math.PI / 2, 0], [1.15, 0.45, Math.PI / 2], [1.1, Math.PI / 2 - 0.4, 0.5]]) this.add('gold', new THREE.TorusGeometry(r, 0.06, 6, 36), mat(0, 3.3, mid, 1, 1, 1, a, b), GOLD);
    this.ball(0, 3.3, mid, 0.36, '#2f7fb0');
    this.add('gold', G.cyl, mat(0, 3.3, mid, 0.04, 3, 0.04, 0.4), GOLD);
    // the arch where one comes in from the city
    for (const s of [-1, 1]) {
      this.wall(Math.min(s * 2.6, s * 4), Math.max(s * 2.6, s * 4), 0, 3.6, z1 - 1.4, z1 - 0.2, 'marble');
      this.ball(s * 3.5, 6.95, z1 - 0.8, 0.32, GOLD, 'gold');
      this.box(s * 7.1, 0.75, z1 - 0.8, 5.6, 1.3, 0.5, CREAM);
      this.box(s * 7.1, 1.45, z1 - 0.8, 5.8, 0.16, 0.7, MARBLE);
    }
    this.add('marble', tiled(extrude(archTop(8, 2.8, 2.6, 0.45), 1.2), 0.25, 0.25), mat(0, 3.6, z1 - 0.8));
    this.box(0, 6.5, z1 - 0.8, 8.6, 0.3, 1.7, MARBLE);
    this.sign(UNIVERSITY.name, 4.6, 0.92, 0, 5.82, z1 - 0.18);
    this.sign(UNIVERSITY.name, 4.6, 0.92, 0, 5.82, z1 - 1.42, Math.PI);
  }
}
// the bands between the rows of niches
const k0 = (row) => (row % 2 ? PETROL : GOLD);
// the eight-pointed star as a flat shape, 1 = its radius
const khatamShape = (() => {
  const s = new THREE.Shape();
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const q = k % 2 ? 0.765 : 1;
    s[k ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q);
  }
  return new THREE.ShapeGeometry(s);
})();
