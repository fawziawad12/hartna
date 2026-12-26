import * as THREE from 'three';
import { mat, S } from './city.js';
import { G, shade } from './mall.js';
import { DARKWOOD, Landmark, MARBLE, WOOD, archFrame, extrude, floorPlane, khatam, paint, pane, signMesh, tiled, wallWith } from './landmark.js';
import { GOLD, ltr } from './signs.js';
import { makeLabel } from './labels.js';

// The hospital (مستشفى عبدالله): the idea that got the most likes under the reel of 2026-12-25. People walk into it.
//
// - It stands in the north-eastern corner of the city and looks at the city's middle (towards +z).
// - A high hall with a glass roof; six rooms open to it, three on each side. The upper floors are only seen.
// - Its sign is a heart with a pulse: the red cross and the red crescent are protected and not ours to use.
// - No patients in the beds: everybody in the city is a real resident.
// - Nothing is sold in it and it earns nothing.
export const HOSPITAL = { name: 'مستشفى عبدالله', by: 'abdal_lh8699' };
export const HOSPITAL_BLOCKS = [2, 3].flatMap((i) => [[i, -3], [i, -2]]); // the streets between them are closed
const LAND = { x0: 2 * S - 10, x1: 3 * S + 10, z0: -3 * S - 10, z1: -2 * S + 10 };
export const HOSPITAL_POS = { x: (LAND.x0 + LAND.x1) / 2, z: (LAND.z0 + LAND.z1) / 2 };
export const onHospital = (x, z) => x > LAND.x0 && x < LAND.x1 && z > LAND.z0 && z < LAND.z1;

// ---- Measures, seen from the middle of its land ----------------------------------------------------------------
const HW = 17; // half its width
const Z0 = -19; // the back wall
const Z1 = 5; // the front
const T = 0.5; // thickness of the walls
const FLOOR = 0.3;
const CEIL = 4.9; // over the rooms
const ROOF = 12.4;
const EDGE = 23; // half the land
const HALL = 6.5; // half the width of the hall
const [IN0, IN1] = [Z0 + T, Z1 - T];
const DEEP = (IN1 - IN0 - 0.6) / 3; // of a room
const roomZ = [0, 1, 2].map((k) => IN1 - DEEP / 2 - k * (DEEP + 0.3)); // the middles of the rooms, from the front
const ROOM_X = (HALL + 0.3 + HW - T) / 2;
const DOOR = { r: 1.35, up: 1.8 };
const ER = 11.6; // the emergency room's own door
const SKY = { x: 5, z0: -14.5, z1: 0.5 }; // the glass in the roof

const STONE = '#f6f1e4';
const TEAL = '#1f8f95';
const DARKTEAL = '#125a61';
const RED = '#cf2f3a';
const WHITE = '#f7f9f8';
const STEEL = '#aab6bb';
const GREEN = '#4f7d38';

const PAINT = {
  // white stone with a thin turquoise line in every fourth course
  stone: () => paint([512, 512], (c, w, h) => {
    const row = h / 8;
    for (let y = 0; y < 8; y++)
      for (let x = -1; x < 5; x++) {
        const k = Math.sin(y * 12.9 + x * 78.2) * 43758.5;
        const light = 0.95 + (k - Math.floor(k)) * 0.05;
        c.fillStyle = '#' + new THREE.Color(y % 4 === 3 ? '#e6d3ae' : '#fdf9ef').multiplyScalar(light).getHexString();
        c.fillRect(x * (w / 4) + (y % 2) * (w / 8), y * row, w / 4 - 2, row - 2);
      }
    c.fillStyle = '#4fa3a6';
    for (const y of [3, 7]) c.fillRect(0, y * row - 5, w, 8);
  }),
  // polished floor: large pale tiles with a small star where four meet
  floor: () => paint([512, 512], (c, w, h) => {
    c.fillStyle = '#e9eeea';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#c3cfca';
    c.lineWidth = 5;
    c.strokeRect(0, 0, w, h);
    for (const x of [0, w]) for (const y of [0, h]) khatam(c, x, y, w * 0.17, '#2b8f93', '#d9b25a', 6);
    khatam(c, w / 2, h / 2, w * 0.12, '#d7e5e0', '#9dbdb6', 4);
  }),
  // the star in the middle of the hall
  star: () => paint([1024, 1024], (c, w) => {
    c.fillStyle = '#e9eeea';
    c.fillRect(0, 0, w, w);
    const m = w / 2;
    for (const [r, fill, line] of [[0.48, '#1f7f86', '#d9b25a'], [0.4, '#f4f1e6', '#d9b25a'], [0.31, '#2b9aa0', '#d9b25a'], [0.2, '#f4f1e6', '#d9b25a']]) khatam(c, m, m, w * r, fill, line, 12);
    heartPath(c, m, m - 8, 120);
    c.fillStyle = '#cf2f3a';
    c.fill();
  }, false),
};
// a heart, drawn on a canvas; r = half its width
function heartPath(c, x, y, r) {
  c.beginPath();
  c.moveTo(x, y + r);
  c.bezierCurveTo(x - r * 1.5, y + r * 0.1, x - r, y - r, x, y - r * 0.35);
  c.bezierCurveTo(x + r, y - r, x + r * 1.5, y + r * 0.1, x, y + r);
  c.closePath();
}
const heart = (() => {
  const s = new THREE.Shape().moveTo(0, -1);
  s.bezierCurveTo(-1.5, -0.1, -1, 1, 0, 0.35);
  s.bezierCurveTo(1, 1, 1.5, -0.1, 0, -1);
  return s;
})();
const PULSE = [[-1.35, 0], [-0.5, 0], [-0.3, 0.32], [-0.02, -0.5], [0.26, 0.42], [0.45, 0], [1.35, 0]];
const cylX = G.cyl.clone().rotateZ(Math.PI / 2);
const cylZ = G.cyl.clone().rotateX(Math.PI / 2);

export class Hospital extends Landmark {
  constructor(scene, materials) {
    super(materials);
    this.group = new THREE.Group();
    this.group.position.set(HOSPITAL_POS.x, 0, HOSPITAL_POS.z);
    scene.add(this.group);

    const surface = (name, { glow = 0.12, ...o } = {}) => {
      const map = PAINT[name]();
      return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: glow, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, ...o });
    };
    this.glass = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.skylight = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.45, depthWrite: false });
    this.screens = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.materials = {
      ...materials,
      stone: surface('stone', { glow: 0.18 }),
      tile: surface('floor', { roughness: 0.35, glow: 0.1 }),
      star: surface('star', { roughness: 0.35, glow: 0.1 }),
      glass: this.glass,
      skylight: this.skylight,
      screens: this.screens,
    };
    this.surfaces = ['stone', 'tile', 'star'].map((k) => [this.materials[k], this.materials[k].emissiveIntensity]);
    this.lamps = [[0, 8.5, 0], [0, 8.5, -11], ...roomZ.flatMap((z) => [[ROOM_X, 4.2, z], [-ROOM_X, 4.2, z]])].map((p) => this.toWorld(...p));

    // for the camera of somebody who walks inside, see Ground
    const { x, z } = HOSPITAL_POS;
    const inner = roomZ.flatMap((q) => [1, -1].map((s) => ({ x: x + s * HALL, z: z + q, w: DOOR.r * 2, h: FLOOR + 3.2 })));
    const er = { x: x + ER, z: z + Z1 - T / 2, w: 2.4, h: FLOOR + 3 };
    this.rooms = [
      { x0: x - HALL, x1: x + HALL, z0: z + IN0, z1: z + IN1, top: ROOF - 0.4, doors: [{ x, z: z + Z1 - T / 2, w: 5.6, h: FLOOR + 4.6 }, ...inner] },
      ...roomZ.flatMap((q, k) => [1, -1].map((s) => ({
        x0: x + (s > 0 ? HALL + 0.3 : -HW + T), x1: x + (s > 0 ? HW - T : -HALL - 0.3), z0: z + q - DEEP / 2, z1: z + q + DEEP / 2, top: CEIL - 0.1,
        doors: [inner[k * 2 + (s > 0 ? 0 : 1)], ...(k === 0 && s > 0 ? [er] : [])],
      }))),
    ];

    // first what is seen from far away
    this._shell();
    this._portal();
    this._roof();
    this._plaza();
    this._add(this.group);
    // the inside is drawn only for somebody who is near
    this.inside = new THREE.Group();
    this.group.add(this.inside);
    this._hall();
    const wards = [[this._pharmacy, this._emergency], [this._ward, this._surgery], [this._children, this._laboratory]];
    wards.forEach((pair, k) => pair.forEach((fit, side) => {
      // each room is seen from its own middle, with the door towards +z
      const s = side ? 1 : -1;
      this.turn = mat(s * ROOM_X, FLOOR, roomZ[k], 1, 1, 1, 0, -s * (Math.PI / 2));
      fit.call(this);
    }));
    this.turn = null;
    this._add(this.inside);
    this._signposts(scene);

    this.label = makeLabel(`🏥 ${HOSPITAL.name}`, { height: 1.9, size: 60 });
    this.label.position.set(0, 25, 3);
    this.group.add(this.label);
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(HW * 2, 17, Z1 - Z0 + 2).translate(0, 8.5, (Z0 + Z1) / 2 + 1), new THREE.MeshBasicMaterial({ visible: false }));
    this.group.add(this.hit);
    this.setNight(0);
  }

  toWorld(x, y, z) {
    return new THREE.Vector3(HOSPITAL_POS.x + x, y, HOSPITAL_POS.z + z);
  }
  // 'in' for a place inside the building
  zone(x, z) {
    const [dx, dz] = [x - HOSPITAL_POS.x, z - HOSPITAL_POS.z];
    return Math.abs(dx) < HW && dz > Z0 && dz < Z1 + 0.2 ? 'in' : null;
  }
  // its lamps are on for somebody who looks in from the gate too
  lit(x, z) {
    const [dx, dz] = [x - HOSPITAL_POS.x, z - HOSPITAL_POS.z];
    return !!this.zone(x, z) || (Math.abs(dx) < HW && dz > 0 && dz < 24);
  }
  // how strong its lamp `k` is: two in the high hall, one in each low, white room
  power(k) {
    return k < 2 ? 0.7 : 0.4;
  }
  // in front of the entrance, looking at it
  get door() {
    const p = this.toWorld(0, 0, 15);
    return { x: p.x, z: p.z, yaw: Math.PI };
  }

  setNight(t) {
    this.glass.color.set('#d5eef2').lerp(new THREE.Color(1.9, 1.35, 0.75), t);
    this.skylight.color.set('#dff6fa').lerp(new THREE.Color(1.5, 1.2, 0.8), t);
    this.screens.color.setScalar(THREE.MathUtils.lerp(1, 1.25, t));
    for (const [m, glow] of this.surfaces) m.emissiveIntensity = glow * (1 - t * 0.35);
  }
  tick(camera) {
    const far = Math.hypot(camera.position.x - HOSPITAL_POS.x, camera.position.z - HOSPITAL_POS.z);
    this.inside.visible = far < 90;
    this.label.visible = far > 34;
    const k = THREE.MathUtils.clamp(far / 90, 1, 2.6);
    this.label.scale.set(this.label.userData.baseScale.x * k, this.label.userData.baseScale.y * k, 1);
  }

  cyl(x, y, z, r, h, color, key = 'solid') {
    this.add(key, G.cyl, mat(x, y, z, r, h, r), color);
  }
  ball(x, y, z, r, color, key = 'solid') {
    this.add(key, G.sphere, mat(x, y, z, r, r, r), color);
  }
  sign(group, text, w, h, x, y, z, yaw = 0, o = {}) {
    const m = signMesh(text, w, h, o);
    m.position.set(x, y, z);
    m.rotation.y = yaw;
    group.add(m);
  }
  // the hospital's sign: a red heart with a white pulse, `r` = half its width, looking towards +z
  _heart(x, y, z, r, yaw = 0) {
    const M = mat(x, y, z, r, r, r, 0, yaw);
    const on = (key, g, m, c) => this.add(key, g, M.clone().multiply(m), c);
    on('solid', extrude(heart, 0.3), mat(0, 0, 0, 1.12, 1.12, 0.8), WHITE);
    on('screens', extrude(heart, 0.34), mat(0, 0, 0), RED);
    for (let k = 1; k < PULSE.length; k++) {
      const [[ax, ay], [bx, by]] = [PULSE[k - 1], PULSE[k]].map(([px, py]) => [px * 0.72, py]);
      const len = Math.hypot(bx - ax, by - ay) + 0.07;
      for (const f of [-1, 1]) on('screens', G.box, mat((ax + bx) / 2, (ay + by) / 2, f * 0.19, len, 0.09, 0.05, 0, 0, Math.atan2(by - ay, bx - ax)), '#ffffff');
    }
  }

  // ---- Walls and windows ----------------------------------------------------------------------------------------
  _window(x, y, z, yaw, r, h) {
    this.add('glass', pane(r, h), mat(x, y, z, 1, 1, 1, 0, yaw), '#8fc9d6');
    const F = mat(x, y, z, 1, 1, 1, 0, yaw);
    const on = (...a) => F.clone().multiply(mat(...a));
    for (const f of [-1, 1]) this.add('solid', archFrame(r, h, 0.17, 0.12), on(0, 0, f * (T / 2)), TEAL);
    this.add('solid', G.box, on(0, (h + r) / 2, 0, 0.07, h + r, 0.1), WHITE);
    this.add('solid', G.box, on(0, h, 0, r * 2, 0.07, 0.1), WHITE);
    this.add('solid', G.box, on(0, -0.08, 0, r * 2 + 0.5, 0.16, T + 0.35), MARBLE);
  }
  _shell() {
    const mid = (Z0 + Z1) / 2;
    const H = ROOF - FLOOR;
    this.box(0, FLOOR / 2, mid, HW * 2 + 1.2, FLOOR, Z1 - Z0 + 1.2, shade(STONE, 0.85));
    const rows = [[1.1, 1.3], [5.5, 1.3], [9, 1.3]]; // [sill, height to the curve] of the windows on each floor
    const r = 0.8;
    // both ends and the back; two windows for each room
    const side = roomZ.flatMap((z) => [z - 1.9, z + 1.9]);
    for (const s of [-1, 1]) {
      const yaw = (s * Math.PI) / 2;
      this.add('stone', wallWith(Z1 - Z0, H, side.flatMap((z) => rows.map(([y, h]) => [(z - mid) * -s, y, r, y + h])), T), mat(s * (HW - T / 2), FLOOR, mid, 1, 1, 1, 0, yaw));
      for (const z of side) for (const [y, h] of rows) this._window(s * (HW - T / 2), FLOOR + y, z, yaw, r, h);
    }
    const back = [-14.2, -11.6, -9, 9, 11.6, 14.2];
    this.add('stone', wallWith(HW * 2, H, back.flatMap((x) => rows.slice(1).map(([y, h]) => [x, y, r, y + h])), T), mat(0, FLOOR, Z0 + T / 2));
    for (const x of back) for (const [y, h] of rows.slice(1)) this._window(x, FLOOR + y, Z0 + T / 2, 0, r, h);
    // the front: the big entrance, the emergency door, windows
    const low = [-14.2, -11.6, -9];
    const holes = [[0, 0, 3.2, 4.4], [ER, 0, 1.2, 1.9], ...low.map((x) => [x, rows[0][0], r, rows[0][0] + rows[0][1]]), ...back.flatMap((x) => rows.slice(1).map(([y, h]) => [x, y, r, y + h]))];
    this.add('stone', wallWith(HW * 2, H, holes, T), mat(0, FLOOR, Z1 - T / 2));
    for (const x of low) this._window(x, FLOOR + rows[0][0], Z1 - T / 2, 0, r, rows[0][1]);
    for (const x of back) for (const [y, h] of rows.slice(1)) this._window(x, FLOOR + y, Z1 - T / 2, 0, r, h);
    // bands along the floors and the edge of the roof
    for (const [y, h, o, c] of [[CEIL + 0.15, 0.3, 0.16, TEAL], [ROOF, 0.45, 0.4, MARBLE]]) {
      for (const z of [Z0, Z1]) for (const s of [-1, 1]) this.box(s * (HW / 2 + 3.5), y, z, HW - 7 + o, h, o, c);
      for (const s of [-1, 1]) this.box(s * HW, y, mid, o, h, Z1 - Z0 + o, c);
    }
    this.box(0, CEIL + 0.15, Z0, 14.2, 0.3, 0.16, TEAL);
    // corner pillars
    for (const x of [-HW, HW]) for (const z of [Z0, Z1]) {
      this.add('solid', G.oct, mat(x, ROOF / 2 + 0.6, z, 0.75, ROOF + 1.2, 0.75, 0, Math.PI / 8), MARBLE);
      this.add('solid', G.cone, mat(x, ROOF + 1.8, z, 0.95, 1.2, 0.95), TEAL);
      this.ball(x, ROOF + 2.5, z, 0.16, GOLD, 'gold');
    }
  }

  // the high gate in the middle of the front
  _portal() {
    const H = 16.4;
    const z = Z1 + 0.6;
    this.add('stone', wallWith(13.4, H - FLOOR, [[0, 0, 3.2, 4.4]], 1.7), mat(0, FLOOR, z));
    const face = z + 0.86;
    this.add('solid', archFrame(3.2, 4.4, 0.9, 0.1), mat(0, FLOOR, face), TEAL);
    this.add('gold', archFrame(3.2, 4.4, 0.2, 0.2), mat(0, FLOOR, face + 0.03), GOLD);
    this.add('gold', archFrame(4.1, 4.4, 0.12, 0.2), mat(0, FLOOR, face), GOLD);
    for (const s of [-1, 1]) {
      this.add('solid', G.cyl, mat(s * 6.7, H / 2, z + 0.7, 0.36, H, 0.36), MARBLE);
      this.ball(s * 6.7, H + 0.3, z + 0.7, 0.45, GOLD, 'gold');
      this.box(s * 5.4, FLOOR + 3.6, face + 0.2, 0.34, 0.6, 0.34, '#ffbe5c', 'lantern');
      this.add('gold', G.cone, mat(s * 5.4, FLOOR + 4.05, face + 0.2, 0.28, 0.3, 0.28), GOLD);
    }
    this.box(0, H, z, 14.2, 0.45, 2.3, MARBLE);
    for (let k = -5; k <= 5; k++) this.box(k * 1.24, H + 0.6, z, 0.72, 0.8, 1.1, k % 2 ? MARBLE : TEAL);
    // glass over the doors, and the two doors slid open
    this.add('glass', pane(3.2, 0.01), mat(0, FLOOR + 4.4, Z1 - T / 2), '#8fc9d6');
    this.box(0, FLOOR + 4.4, Z1 - T / 2, 6.4, 0.16, 0.3, WHITE);
    for (const x of [-1.6, 0, 1.6]) this.box(x, FLOOR + 4.4 + (x ? 1.55 : 2), Z1 - T / 2, 0.09, x ? 3.1 : 4, 0.12, WHITE);
    for (const s of [-1, 1]) {
      this.box(s * 2.85, FLOOR + 2.2, Z1 - T / 2, 0.62, 4.4, 0.06, '#8fc9d6', 'glass');
      this.box(s * 2.52, FLOOR + 2.2, Z1 - T / 2, 0.08, 4.4, 0.14, WHITE);
    }
    this.sign(this.group, HOSPITAL.name, 10.6, 2.6, 0, 12.55, face + 0.04, 0, { small: `فكرة ${ltr('@' + HOSPITAL.by)}`, bg: '#0f5a61' });
    this._heart(0, 20, z, 2.5);
    for (const s of [-1, 1]) this.box(s * 0.7, 17.5, z, 0.16, 1.8, 0.16, STEEL);
    // the emergency door with its canopy
    this.add('solid', archFrame(1.2, 1.9, 0.2, 0.14), mat(ER, FLOOR, Z1), RED);
    this.box(ER, 4.35, Z1 + 1.9, 6.4, 0.3, 3.8, WHITE);
    this.box(ER, 4.35, Z1 + 3.8, 6.4, 0.62, 0.1, RED);
    for (const s of [-1, 1]) {
      this.cyl(ER + s * 2.9, 2.1, Z1 + 3.5, 0.13, 4.2, STEEL);
      this.box(ER + s * 3.2, 4.35, Z1 + 1.9, 0.1, 0.62, 3.8, RED);
    }
    this.sign(this.group, 'الطوارئ', 3.6, 0.9, ER, 5.2, Z1 + 3.86, 0, { bg: '#b3202c', ink: '#ffffff', font: 'Cairo, sans-serif' });
    for (const s of [-1, 1]) this.box(ER + s * 1.5, 4.75, Z1 + 3.8, 0.1, 0.5, 0.1, STEEL);
  }

  // ---- The roof: glass over the hall, a landing place with a helicopter, a garden for the patients -------------
  _roof() {
    const y = ROOF;
    const mid = (Z0 + Z1) / 2;
    const s = new THREE.Shape().moveTo(-HW, -Z1).lineTo(HW, -Z1).lineTo(HW, -Z0).lineTo(-HW, -Z0);
    s.holes.push(new THREE.Path().moveTo(-SKY.x, -SKY.z1).lineTo(-SKY.x, -SKY.z0).lineTo(SKY.x, -SKY.z0).lineTo(SKY.x, -SKY.z1));
    this.add('solid', new THREE.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: false }).rotateX(-Math.PI / 2), mat(0, y - 0.4, 0), STONE);
    for (const z of [Z0 + 0.15, Z1 - 0.15]) this.box(0, y + 0.45, z, HW * 2, 0.9, 0.3, STONE);
    for (const q of [-1, 1]) this.box(q * (HW - 0.15), y + 0.45, mid, 0.3, 0.9, Z1 - Z0, STONE);
    // the glass roof: a long ridge
    const [len, zc] = [SKY.z1 - SKY.z0, (SKY.z0 + SKY.z1) / 2];
    const slope = Math.hypot(SKY.x, 2.6);
    for (const q of [-1, 1]) {
      const M = mat((q * SKY.x) / 2, y + 1.6, zc, 1, 1, 1, 0, 0, q * -Math.atan2(2.6, SKY.x));
      this.add('skylight', floorPlane, M.clone().multiply(mat(0, 0, 0, slope, 1, len)), '#8fd0e0');
      for (let k = 0; k <= 6; k++) this.add('solid', G.box, M.clone().multiply(mat(0, 0, (k / 6 - 0.5) * len, slope, 0.12, 0.12)), WHITE);
      this.box(q * SKY.x, y + 0.2, zc, 0.3, 0.6, len, WHITE);
    }
    this.box(0, y + 2.9, zc, 0.2, 0.2, len, WHITE);
    const gable = new THREE.ShapeGeometry(new THREE.Shape().moveTo(-SKY.x, 0).lineTo(SKY.x, 0).lineTo(0, 2.6));
    for (const z of [SKY.z0, SKY.z1]) {
      this.add('skylight', gable, mat(0, y + 0.3, z), '#8fd0e0');
      this.box(0, y + 0.2, z, SKY.x * 2, 0.6, 0.3, WHITE);
    }

    // where the helicopter lands
    const [hx, hz] = [11.3, -7];
    this.cyl(hx, y + 0.12, hz, 5.1, 0.24, '#5d676b');
    this.add('solid', new THREE.RingGeometry(4.3, 4.65, 40).rotateX(-Math.PI / 2), mat(hx, y + 0.26, hz), '#ffffff');
    for (let k = 0; k < 12; k++) this.ball(hx + Math.cos((k * Math.PI) / 6) * 4.9, y + 0.32, hz + Math.sin((k * Math.PI) / 6) * 4.9, 0.12, '#ffbe5c', 'lantern');
    this.turn = mat(hx, y + 0.25, hz + 0.4, 1, 1, 1, 0, -0.5);
    this._helicopter();
    this.turn = null;

    // the garden: grass, orange trees, benches in the shade
    this.box(-11.2, y + 0.06, mid, 10.4, 0.12, 21, '#7fa552');
    this.box(-11.2, y + 0.1, mid, 2, 0.12, 21, '#e6d3ae');
    for (const x of [-14.6, -7.8]) for (const z of [-16, -11.5, -2.5, 2]) this._orange(x, y, z);
    for (const x of [-13.6, -8.8]) for (const z of [-9.2, -4.8]) this.box(x, y + 0.5, z, 0.6, 0.14, 2, WOOD);
    for (const x of [-14.4, -8]) for (const z of [-9.4, -4.6]) this.box(x, y + 1.5, z, 0.16, 2.8, 0.16, DARKWOOD);
    for (let k = 0; k < 7; k++) this.box(-11.2, y + 2.95, -9.4 + k * 0.8, 7.2, 0.1, 0.4, k % 2 ? TEAL : MARBLE);
  }
  _orange(x, y, z) {
    this.cyl(x, y + 0.8, z, 0.13, 1.5, '#6b4a2f');
    this.ball(x, y + 2, z, 0.95, GREEN);
    for (let k = 0; k < 7; k++) this.ball(x + Math.cos(k * 2.4) * 0.85, y + 1.7 + (k % 3) * 0.35, z + Math.sin(k * 2.4) * 0.85, 0.13, '#f08a24');
  }
  // seen from its middle, nose towards +z
  _helicopter() {
    this.add('solid', G.sphere, mat(0, 1.6, 0.3, 1.15, 1.1, 1.9), WHITE);
    this.add('glass', G.sphere, mat(0, 1.75, 0.95, 1.0, 0.85, 1.42), '#5b9fb0');
    this.box(0, 1.35, -0.2, 2.34, 0.28, 2, RED);
    this.add('solid', new THREE.CylinderGeometry(0.42, 0.16, 4.2, 10).rotateX(Math.PI / 2).rotateY(Math.PI), mat(0, 1.95, -3.2), WHITE);
    this.box(0, 2.6, -5.2, 0.14, 1.5, 0.8, RED);
    this.box(0, 1.95, -4.7, 1.8, 0.1, 0.5, RED);
    this.cyl(0, 2.85, 0, 0.14, 0.6, STEEL);
    for (const a of [0.4, 0.4 + Math.PI / 2]) this.add('solid', G.box, mat(0, 3.15, 0, 8, 0.05, 0.3, 0, a), '#3a4347');
    for (const s of [-1, 1]) {
      this.add('solid', cylZ, mat(s * 0.95, 0.12, 0.2, 0.07, 0.07, 3), '#3a4347');
      for (const z of [-0.6, 0.9]) this.box(s * 0.9, 0.5, z, 0.09, 0.8, 0.09, '#3a4347');
      this._heart(s * 1.2, 2.02, -0.25, 0.36, (s * Math.PI) / 2);
    }
  }

  // ---- The garden between the street and the gate -------------------------------------------------------------
  _plaza() {
    this.box(0, 0.04, 0, EDGE * 2, 0.08, EDGE * 2, '#e4dcc9');
    this.add('tile', tiled(floorPlane, 4, 7), mat(0, 0.095, (Z1 + EDGE) / 2 + 0.3, 8, 1, EDGE - Z1 - 0.6));
    // the ambulance's road on the right, from the street to the emergency door
    this.box(ER, 0.05, (Z1 + EDGE) / 2, 6.6, 0.1, EDGE - Z1, '#6d7072');
    for (const z of [10.5, 13.5, 16.5, 19.5]) this.box(ER, 0.105, z, 0.2, 0.01, 1.4, '#ffffff');
    this.turn = mat(ER, 0.1, 15.2);
    this._ambulance();
    this.turn = null;
    // the way: lamps, benches, low hedges
    for (const s of [-1, 1]) {
      for (const z of [8.8, 14.6, 20.4]) this._lamp(s * 4.9, z);
      for (const z of [11.7, 17.5]) {
        this.box(s * 4.9, 0.5, z, 0.7, 0.14, 2.4, WOOD);
        for (const q of [-0.9, 0.9]) this.box(s * 4.9, 0.26, z + q, 0.6, 0.4, 0.2, MARBLE);
      }
    }
    const lawn = (a, b, c, d) => {
      this.box((a + b) / 2, 0.12, (c + d) / 2, b - a, 0.14, d - c, '#7fa552');
      for (const z of [c, d]) this.box((a + b) / 2, 0.3, z, b - a, 0.5, 0.4, GREEN);
      for (const x of [a, b]) this.box(x, 0.3, (c + d) / 2, 0.4, 0.5, d - c, GREEN);
    };
    lawn(-21.6, -6.6, 8, 21.6);
    lawn(16.4, 21.6, 8, 21.6);
    // a heart of red and white flowers in the big lawn, tipped a little towards the street
    for (let k = 0; k < 150; k++) {
      const a = k * 2.39996;
      const q = Math.sqrt((k + 0.5) / 150);
      const [u, v] = [16 * Math.sin(a) ** 3, 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)];
      this.ball(-14.1 + u * q * 0.27, 0.42, 14.6 - v * q * 0.27, 0.26, q > 0.86 ? '#fff6ee' : k % 3 ? RED : '#e4525b');
    }
    for (const [x, z] of [[-20, 9.8], [-20, 20], [-8.4, 20], [19, 9.8], [19, 20]]) this._palm(x, z, 6.6);
    for (const s of [-1, 1]) for (const z of [-17, -11.5, -6, -0.5]) this._cypress(s * 20.4, z, 5);
    for (const x of [-15, -7.5, 0, 7.5, 15]) this._cypress(x, -21.2, 5);
  }
  // seen from its middle, driving towards the building (-z)
  _ambulance() {
    this.box(0, 1.55, 0.7, 2.1, 2.1, 3.6, WHITE);
    this.box(0, 1.2, -1.9, 2, 1.4, 1.7, WHITE);
    this.add('glass', G.box, mat(0, 2.05, -1.55, 1.86, 0.85, 1.1, 0.0), '#5b9fb0');
    this.box(0, 2.52, -1.5, 1.95, 0.1, 1.2, WHITE);
    for (const s of [-1, 1]) {
      this.box(s * 1.04, 1.1, 0.2, 0.06, 0.3, 4.6, RED);
      for (const z of [-1.7, 1.5]) {
        this.add('solid', cylX, mat(s * 0.95, 0.42, z, 0.26, 0.42, 0.42), '#23282a');
        this.add('solid', cylX, mat(s * 0.97, 0.42, z, 0.27, 0.2, 0.2), STEEL);
      }
      this._heart(s * 1.08, 1.95, 1.4, 0.42, (s * Math.PI) / 2);
      this.box(s * 0.55, 2.72, 0.2 - 1.2, 0.7, 0.24, 0.34, s > 0 ? '#ff4a4a' : '#5a8cff', 'lantern');
      this.box(s * 0.7, 1.05, -2.78, 0.36, 0.22, 0.06, '#fff2c9', 'lantern');
      this.box(s * 0.8, 1.2, 2.52, 0.24, 0.3, 0.05, '#ff4a4a', 'lantern');
      this.sign(this.group, 'إسعاف', 1.5, 0.55, ER + s * 1.07, 2.05, 15.2 - 0.1, (s * Math.PI) / 2, { bg: '#ffffff', ink: '#b3202c', font: 'Cairo, sans-serif' });
    }
    for (const x of [-0.52, 0.52]) this.box(x, 1.6, 2.52, 0.96, 1.8, 0.05, '#e6ecec');
  }

  // ---- The hall ---------------------------------------------------------------------------------------------------
  _hall() {
    const long = IN1 - IN0;
    const mid = (IN0 + IN1) / 2;
    this.add('tile', tiled(floorPlane, 16.5, 11.5), mat(0, FLOOR + 0.012, mid, (HW - T) * 2, 1, long));
    this.add('star', floorPlane, mat(0, FLOOR + 0.024, 0, 6.4, 1, 6.4));
    const holes = (s) => roomZ.map((z) => [(z - mid) * -s, 0, DOOR.r, DOOR.up]);
    const wall = '#f1f5f1';
    for (const s of [-1, 1]) {
      // the wall with the three doors, and over it the two upper floors with their galleries
      this.add('solid', wallWith(long, CEIL - FLOOR, holes(s), 0.3), mat(s * (HALL + 0.15), FLOOR, mid, 1, 1, 1, 0, (s * Math.PI) / 2), wall);
      this.box(s * (HALL + 0.15), (CEIL + ROOF) / 2, mid, 0.3, ROOF - CEIL, long, '#dfeae6');
      this.box(s * (HALL - 0.02), CEIL + 0.1, mid, 0.14, 0.34, long, TEAL);
      for (const y of [5.3, 8.9]) {
        for (let k = 0; k < 8; k++) {
          const z = IN0 + ((k + 0.5) * long) / 8;
          this.add('glass', pane(0.95, 1.6), mat(s * (HALL - 0.01), y + 0.1, z, 1, 1, 1, 0, (-s * Math.PI) / 2), k % 3 ? '#a8d3da' : '#e9d9a8');
          this.add('solid', archFrame(0.95, 1.6, 0.16, 0.12), mat(s * HALL, y + 0.1, z, 1, 1, 1, 0, Math.PI / 2), k % 2 ? TEAL : GOLD);
          this.box(s * (HALL - 0.5), y + 0.55, z - long / 16, 0.08, 1, 0.08, WHITE);
        }
        this.box(s * (HALL - 0.28), y - 0.04, mid, 0.56, 0.16, long, WHITE);
        this.box(s * (HALL - 0.5), y + 1.05, mid, 0.12, 0.1, long, WOOD);
        this.box(s * (HALL - 0.5), y + 0.5, mid, 0.03, 0.8, long, '#9fcdd4');
      }
      for (const z of roomZ) this.add('solid', archFrame(DOOR.r, DOOR.up, 0.18, 0.42), mat(s * (HALL + 0.15), FLOOR, z, 1, 1, 1, 0, Math.PI / 2), TEAL);
      // walls between the rooms, their ceilings with flat lights
      for (const k of [0, 1]) this.box(s * ROOM_X, (FLOOR + CEIL) / 2, (roomZ[k] + roomZ[k + 1]) / 2, HW - T - HALL, CEIL - FLOOR, 0.3, wall);
      this.box(s * ROOM_X, CEIL + 0.02, mid, HW - T - HALL, 0.16, long, '#fbfcfa');
      for (const z of roomZ) for (const q of [-2, 2]) this.box(s * ROOM_X + q, CEIL - 0.08, z, 1.5, 0.06, 3.2, '#ffffff', 'screens');
      // rails and a coloured foot along the rooms' outer walls
      this.box(s * (HW - T - 0.03), FLOOR + 0.45, mid, 0.06, 0.9, long, '#bfe0dc');
      this.box(s * (HW - T - 0.05), FLOOR + 0.92, mid, 0.1, 0.08, long, WOOD);
    }
    const names = [['الصيدلية', 'الطوارئ'], ['غرف المرضى', 'العمليات'], ['قسم الأطفال', 'المختبر']];
    const colors = [['#2c7d4f', RED], ['#1f6f9c', '#0f7a74'], ['#c2621b', '#6a4aa0']];
    names.forEach((pair, k) => pair.forEach((text, side) => {
      const s = side ? 1 : -1;
      this.sign(this.inside, text, 2.9, 0.72, s * (HALL - 0.04), FLOOR + 4.05, roomZ[k], (-s * Math.PI) / 2, { bg: colors[k][side], ink: '#ffffff', font: 'Cairo, sans-serif' });
      // a line on the floor shows the way from the entrance to every room
      const x = s * (3.6 + k * 0.3);
      const y = FLOOR + 0.03 + k * 0.004;
      this.box(x, y, (IN1 + roomZ[k]) / 2, 0.2, 0.01, IN1 - roomZ[k] + 0.2, colors[k][side]);
      this.box((x + s * (HALL + 0.3)) / 2, y, roomZ[k], HALL + 0.3 - Math.abs(x), 0.01, 0.2, colors[k][side]);
    }));

    // the reception: a round desk with a wooden top and three screens
    const z = -7.2;
    const desk = (r, h, color, y, tall = 1) => this.add(tall ? 'solid' : 'gold', new THREE.CylinderGeometry(r, r, h, 28, 1, false, -Math.PI * 0.62, Math.PI * 1.24), mat(0, y, z), color);
    desk(2.5, 1.05, WHITE, FLOOR + 0.53);
    desk(2.54, 0.34, TEAL, FLOOR + 0.5);
    desk(2.72, 0.1, WOOD, FLOOR + 1.1);
    this._heart(0, FLOOR + 0.62, z + 2.56, 0.34);
    for (const a of [-0.75, 0, 0.75]) this._screen(Math.sin(a) * 2, FLOOR + 1.15, z + Math.cos(a) * 2, a + Math.PI, '#2f7fa8');
    this.sign(this.inside, 'الاستقبال', 3.4, 0.85, 0, FLOOR + 3.5, z + 0.6, 0, { bg: '#0f5a61' });
    for (const s of [-1, 1]) this.cyl(s * 1.5, 7.4, z + 0.6, 0.025, 6.4, STEEL);
    this.sign(this.inside, 'سلامتكم تهمّنا', 3.4, 0.85, 0, FLOOR + 3.5, z + 0.52, Math.PI, { bg: '#0f5a61' });
    this.box(0, FLOOR + 3.5, z + 0.56, 3.5, 0.95, 0.06, WHITE);

    // the back: two lifts, and the big heart over them
    for (const s of [-1, 1]) {
      this.box(s * 2.4, FLOOR + 1.45, IN0 + 0.08, 2.3, 2.9, 0.16, WHITE);
      for (const q of [-0.48, 0.48]) this.box(s * 2.4 + q, FLOOR + 1.3, IN0 + 0.18, 0.93, 2.5, 0.08, STEEL);
      this.box(s * 2.4, FLOOR + 2.72, IN0 + 0.18, 0.7, 0.2, 0.06, '#ffbe5c', 'screens');
      this.box(0, FLOOR + 1.3, IN0 + 0.1, 0.24, 0.4, 0.1, STEEL);
      this._plant(s * 5.4, IN0 + 1.1, 1.25);
    }
    this.box(0, 8.1, IN0 + 0.06, 9.4, 5.4, 0.12, DARKTEAL);
    this.box(0, 8.1, IN0 + 0.04, 9.8, 5.8, 0.1, GOLD, 'gold');
    this._heart(0, 8.2, IN0 + 0.35, 1.9);
    for (const s of [-1, 1]) this.box(s * 3.4, 8.2, IN0 + 0.16, 1.7, 0.12, 0.05, '#ffffff', 'screens');

    // seats on both sides of the entrance and flowers
    for (const s of [-1, 1]) {
      for (const q of [-1.8, -3.15]) {
        this.box(s * 5.75, FLOOR + 0.45, q, 0.75, 0.12, 1.15, TEAL);
        this.box(s * 6.15, FLOOR + 0.85, q, 0.1, 0.75, 1.15, TEAL);
        for (const p of [-0.45, 0.45]) this.box(s * 5.75, FLOOR + 0.2, q + p, 0.5, 0.4, 0.08, STEEL);
      }
      this._plant(s * 5.7, IN1 - 0.8, 1);
    }
    // the lamp in the middle: three rings
    for (const [y, r] of [[8.6, 1.9], [9.3, 1.35], [10, 0.8]]) {
      this.add('gold', new THREE.TorusGeometry(r, 0.07, 6, 40).rotateX(Math.PI / 2), mat(0, y, 0), GOLD);
      this.add('screens', new THREE.TorusGeometry(r, 0.055, 6, 40).rotateX(Math.PI / 2), mat(0, y - 0.09, 0), '#fff3d2');
    }
    for (let k = 0; k < 3; k++) this.cyl(Math.cos(k * 2.09) * 0.8, 11.4, Math.sin(k * 2.09) * 0.8, 0.02, 2.8, GOLD);
  }

  // ---- What stands in the rooms. A `turn` puts them in place; the door is towards +z, the windows towards -z ----
  _plant(x, z, k) {
    const y = this.turn ? 0 : FLOOR;
    this.add('solid', new THREE.CylinderGeometry(0.42 * k, 0.3 * k, 0.7 * k, 10), mat(x, y + 0.35 * k, z), MARBLE);
    for (let i = 0; i < 9; i++) this.add('solid', G.sphere, mat(x, y + 0.7 * k, z, 1, 1, 1, 0, i * 0.7).multiply(mat(0, 0.55 * k, 0.25 * k, 0.13 * k, 0.6 * k, 0.05, 0.35 + (i % 3) * 0.2)), i % 2 ? '#4f8a45' : '#3c7238');
  }
  // a screen on a foot that looks towards `yaw`
  _screen(x, y, z, yaw, color) {
    const M = mat(x, y, z, 1, 1, 1, 0, yaw);
    const on = (key, m, c) => this.add(key, G.box, M.clone().multiply(m), c);
    on('solid', mat(0, 0.1, 0, 0.1, 0.24, 0.1), '#3a4347');
    on('solid', mat(0, 0.42, 0, 0.78, 0.5, 0.06), '#23282a');
    on('screens', mat(0, 0.42, 0.035, 0.7, 0.42, 0.01), color);
    on('screens', mat(0, 0.44, 0.045, 0.56, 0.03, 0.01), '#eafff2');
    on('screens', mat(-0.05, 0.47, 0.045, 0.04, 0.22, 0.01, 0, 0, 0.3), '#eafff2');
  }
  // a bed with its head towards -z; k = its size
  _bed(x, z, blanket, k = 1) {
    this.box(x, 0.42 * k, z, 1.05 * k, 0.12, 2.1 * k, STEEL);
    this.box(x, 0.58 * k, z, 1 * k, 0.22, 2.02 * k, WHITE);
    this.box(x, 0.66 * k, z + 0.32 * k, 1.04 * k, 0.2, 1.4 * k, blanket);
    this.box(x, 0.76 * k, z - 0.72 * k, 0.72 * k, 0.16, 0.42 * k, '#ffffff');
    this.box(x, 0.72 * k, z - 1.06 * k, 1.1 * k, 0.9 * k, 0.09, WOOD);
    this.box(x, 0.6 * k, z + 1.06 * k, 1.1 * k, 0.6 * k, 0.09, WOOD);
    for (const a of [-0.45, 0.45]) for (const b of [-0.9, 0.9]) this.cyl(x + a * k, 0.2 * k, z + b * k, 0.05, 0.4 * k, '#3a4347');
  }
  _drip(x, z) {
    this.cyl(x, 0.95, z, 0.03, 1.9, STEEL);
    this.cyl(x, 0.05, z, 0.28, 0.06, STEEL);
    this.box(x, 1.9, z, 0.5, 0.04, 0.04, STEEL);
    this.box(x + 0.2, 1.68, z, 0.18, 0.34, 0.08, '#d6f1f5');
  }
  _table(x, z, w, d, h = 0.95, top = WHITE) {
    this.box(x, h, z, w, 0.08, d, top);
    this.box(x, h / 2, z, w - 0.1, h - 0.1, d - 0.1, '#d5e3e0');
  }
  _curtain(x, z, len, color) {
    this.box(x, 2.55, z, 0.05, 0.05, len, STEEL);
    for (let k = 0; k < 6; k++) this.box(x + (k % 2 ? 0.04 : -0.04), 1.4, z - len / 2 + 0.17 + k * 0.33, 0.07, 2.2, 0.33, k % 2 ? color : shade(color, 0.9));
  }

  _emergency() {
    // the emergency door is in the wall on the left of somebody who comes in: keep that side free
    [0.2, 2.55].forEach((x, k) => {
      this._bed(x, -3.4, '#e06b70');
      this._drip(x + 0.75, -4.2);
      this._screen(x - 0.8, 1.05, -4.25, 0, '#1c7a4d');
      this.box(x - 0.8, 0.52, -4.25, 0.5, 1.05, 0.5, WHITE);
      this._curtain(x - 1.25, -3.6, 2, k ? '#9fd4d1' : '#f0c9a8');
    });
    // a stretcher that has just come in
    this.box(-1.9, 0.8, 1.6, 0.75, 0.12, 2.1, '#f2a33a');
    this.box(-1.9, 0.92, 0.85, 0.5, 0.12, 0.35, WHITE);
    for (const a of [-0.3, 0.3]) for (const b of [-0.8, 0.8]) this.cyl(-1.9 + a, 0.4, 1.6 + b, 0.035, 0.8, STEEL);
    this._table(2.9, 2.6, 1.4, 1.8);
    for (let k = 0; k < 6; k++) this.box(2.6 + (k % 2) * 0.5, 1.1, 2 + Math.floor(k / 2) * 0.55, 0.32, 0.22, 0.3, k % 2 ? RED : WHITE);
  }
  _ward() {
    [-2.75, -0.92, 0.92, 2.75].forEach((x, k) => {
      this._bed(x, -3.5, ['#7fb8d6', '#9fd4b2', '#7fb8d6', '#9fd4b2'][k]);
      this.box(x + 0.82, 0.4, -4.35, 0.45, 0.8, 0.5, WOOD);
      this.ball(x + 0.82, 0.98, -4.35, 0.16, k % 2 ? '#e4525b' : '#f0b429');
      this.cyl(x + 0.82, 0.86, -4.35, 0.08, 0.14, WHITE);
      if (k % 2) this._drip(x - 0.72, -4.1);
    });
    for (const s of [-1, 1]) {
      // two armchairs for visitors
      this.box(s * 2.7, 0.4, 2.9, 1, 0.5, 1, TEAL);
      this.box(s * 3.2, 0.75, 2.9, 0.22, 1, 1, TEAL);
      this.box(s * 2.7, 0.6, 3.4, 1, 0.5, 0.18, TEAL);
    }
    this._plant(3.1, 1.5, 0.9);
    this._plant(-3.1, 1.5, 0.9);
  }
  _children() {
    // stripes of the rainbow on both walls
    ['#e4525b', '#f08a24', '#f5cf3f', '#5fae57', '#3f8fc9', '#8a63b8'].forEach((c, k) => {
      for (const s of [-1, 1]) this.add('solid', new THREE.TorusGeometry(2.1 - k * 0.22, 0.11, 5, 24, Math.PI).rotateY(Math.PI / 2), mat(s * (DEEP / 2 - 0.03), 1.1, -0.4), c);
    });
    ['#f5cf3f', '#7fc4e0', '#f2a0b9'].forEach((c, k) => {
      const x = (k - 1) * 2.3;
      this._bed(x, -3.7, c, 0.82);
      // balloons over every bed
      [[-0.2, 0], [0.15, 0.3], [0.3, -0.05]].forEach(([dx, dy], i) => {
        this.add('solid', G.sphere, mat(x + 0.75 + dx, 2.5 + dy, -4.3, 0.2, 0.25, 0.2), ['#e4525b', '#3f8fc9', '#f5cf3f'][(i + k) % 3]);
        this.cyl(x + 0.75 + dx * 0.5, 1.55 + dy / 2, -4.3, 0.008, 1.7 + dy, '#ffffff');
      });
    });
    // a carpet to play on: blocks, a ball, a little table
    this.cyl(1.7, 0.03, 1.5, 1.5, 0.03, '#7fc4e0');
    this.cyl(1.7, 0.036, 1.5, 1.05, 0.03, '#f5cf3f');
    this.ball(2.5, 0.32, 0.9, 0.3, '#e4525b');
    [[1.2, 0.2, 2], [1.55, 0.2, 2.1], [1.36, 0.54, 2.05]].forEach(([x, y, z], k) => this.box(x, y, z, 0.32, 0.32, 0.32, ['#5fae57', '#3f8fc9', '#f08a24'][k]));
    this.cyl(-2.4, 0.5, 2, 0.6, 0.07, '#f2a0b9');
    this.cyl(-2.4, 0.25, 2, 0.08, 0.5, WHITE);
    for (const a of [0.5, 2.6, 4.7]) this.cyl(-2.4 + Math.cos(a) * 0.9, 0.17, 2 + Math.sin(a) * 0.9, 0.2, 0.34, ['#5fae57', '#3f8fc9', '#f08a24'][Math.floor(a / 2)]);
  }
  _surgery() {
    // the table under the big lamp
    this.cyl(0, 0.4, -1.6, 0.28, 0.8, STEEL);
    this.box(0, 0.86, -1.6, 0.8, 0.14, 2.2, '#2d6f6a');
    this.box(0, 0.98, -2.45, 0.5, 0.12, 0.35, WHITE);
    this.cyl(0, 3.9, -1.6, 0.06, 1.1, STEEL);
    this.add('solid', new THREE.CylinderGeometry(0.4, 1.05, 0.32, 20), mat(0, 3.2, -1.6), WHITE);
    for (let k = 0; k < 7; k++) this.cyl(k ? Math.cos(k * 1.047) * 0.64 : 0, 3.03, -1.6 + (k ? Math.sin(k * 1.047) * 0.64 : 0), 0.22, 0.04, '#fffbe0', 'screens');
    // machines and tools on both sides
    for (const s of [-1, 1]) {
      this.box(s * 1.8, 0.65, -2.5, 0.65, 1.3, 0.6, WHITE);
      this._screen(s * 1.8, 1.3, -2.5, -s * 0.5, s > 0 ? '#1c7a4d' : '#2f5fa8');
      this.box(s * 1.35, 0.85, -0.7, 0.6, 0.05, 0.9, STEEL);
      this.cyl(s * 1.35, 0.42, -0.7, 0.04, 0.84, STEEL);
      for (let k = 0; k < 4; k++) this.box(s * 1.35 - 0.18 + k * 0.12, 0.89, -0.7, 0.03, 0.02, 0.5, '#e8eef0');
      this._table(s * 3.1, 1.4, 1, 2.4);
    }
    // pictures of bones on a lit board
    this.box(0, 1.95, -4.75, 1.2, 0.05, 0.2, STEEL);
    for (const s of [-1, 1]) {
      const x = s * (DEEP / 2 - 0.05);
      this.box(x, 2.1, -1.6, 0.08, 1.1, 2.6, '#23282a');
      for (const z of [-2.2, -1]) {
        this.box(x - s * 0.05, 2.1, z, 0.02, 0.95, 1.05, '#bfe6f2', 'screens');
        this.box(x - s * 0.065, 2.1, z, 0.02, 0.7, 0.09, '#3f7f99', 'screens');
        for (let k = 0; k < 4; k++) this.box(x - s * 0.065, 2.32 - k * 0.15, z, 0.02, 0.05, 0.6 - k * 0.06, '#5f9db5', 'screens');
      }
    }
  }
  _laboratory() {
    this._table(0, -4.2, 6.6, 0.9);
    this._table(0, -0.9, 3.4, 1.2);
    const glass = ['#e4525b', '#3f8fc9', '#5fae57', '#f0b429', '#8a63b8'];
    const flask = (x, z, k) => {
      this.add('solid', G.cone, mat(x, 1.17, z, 0.15, 0.36, 0.15), glass[k % 5]);
      this.cyl(x, 1.36, z, 0.045, 0.2, '#d6f1f5');
    };
    for (let k = 0; k < 5; k++) flask(-1.3 + k * 0.38, -0.75, k);
    for (let k = 0; k < 12; k++) this.cyl(0.75 + (k % 6) * 0.13, 1.12, -1.15 + Math.floor(k / 6) * 0.16, 0.035, 0.26, glass[k % 5]);
    this.box(1.08, 1.06, -1.07, 0.95, 0.14, 0.34, WOOD);
    // microscopes along the windows
    for (const x of [-2.6, -0.9, 0.9, 2.6]) {
      this.box(x, 1.03, -4.15, 0.34, 0.08, 0.44, '#23282a');
      this.box(x, 1.25, -4.3, 0.09, 0.45, 0.1, WHITE);
      this.add('solid', G.cyl, mat(x, 1.45, -4.14, 0.055, 0.42, 0.055, 0.5), '#23282a');
      this.cyl(x, 0.35, -3.35, 0.24, 0.7, TEAL);
    }
    this._screen(1.75, 1, -4.25, 0, '#6a4aa0');
    this._screen(-1.75, 1, -4.25, 0, '#2f7fa8');
    this._shelves(-3.1, 1.9, glass);
    this._shelves(3.1, 1.9, glass);
  }
  _pharmacy() {
    // the counter between the door and the shelves
    this._table(0, 0.6, 5.2, 0.8, 1.05, WOOD);
    this._heart(0, 0.55, 1.05, 0.3);
    this._screen(1.4, 1.1, 0.55, Math.PI, '#2c7d4f');
    this.box(-1.4, 1.2, 0.6, 0.5, 0.24, 0.35, '#f0b429');
    const pills = ['#e4525b', '#f7f9f8', '#3f8fc9', '#5fae57', '#f0b429', '#f2a0b9'];
    for (const z of [-3.6, -1.7]) for (const s of [-1, 1]) this._shelves(s * 3.35, z, pills);
    // and under the windows
    for (let row = 0; row < 2; row++) {
      this.box(0, 0.3 + row * 0.5, -4.6, 5.4, 0.06, 0.5, WOOD);
      for (let k = 0; k < 18; k++) this.box(-2.5 + k * 0.29, 0.5 + row * 0.5, -4.6, 0.2, 0.3 + ((k * 7) % 3) * 0.05, 0.3, pills[(k * 5 + row) % 6]);
    }
  }
  // shelves full of boxes along a side wall, 1.8 m long
  _shelves(x, z, colors) {
    const s = Math.sign(x);
    const wall = s * (DEEP / 2 - 0.25);
    this.box(wall + s * 0.2, 1.3, z, 0.06, 2.6, 1.8, WHITE);
    for (const q of [-0.9, 0.9]) this.box(wall, 1.3, z + q, 0.46, 2.6, 0.06, WOOD);
    for (let row = 0; row < 5; row++) {
      this.box(wall, 0.15 + row * 0.5, z, 0.46, 0.05, 1.8, WOOD);
      if (row === 4) break;
      for (let k = 0; k < 7; k++) this.box(wall, 0.33 + row * 0.5, z - 0.72 + k * 0.24, 0.26, 0.28 + ((k + row) % 3) * 0.05, 0.17, colors[(k * 3 + row) % colors.length]);
    }
  }

  // ---- Signposts: at the square, and where the way turns ---------------------------------------------------------
  _signposts(scene) {
    const street = -1.5 * S; // the street in front of the hospital
    const posts = new THREE.Group();
    scene.add(posts);
    this.posts = posts;
    const post = (x, z, arrow, yaw) => {
      this.box(x, 0.2, z, 0.6, 0.4, 0.6, MARBLE);
      this.cyl(x, 1.8, z, 0.08, 3.4, DARKWOOD);
      this.box(x, 3.3, z, 3, 0.95, 0.12, DARKWOOD, 'solid', yaw);
      for (const f of [0, 1]) this.sign(posts, HOSPITAL.name, 2.9, 0.85, x + Math.sin(yaw + f * Math.PI) * 0.08, 3.3, z + Math.cos(yaw + f * Math.PI) * 0.08, yaw + f * Math.PI, f ? { bg: '#0f5a61' } : { arrow, bg: '#0f5a61' });
    };
    post(10.6, -10.6, 0, 0); // go on to the north
    post(S / 2 + 2.6, street + 2.6, Math.PI / 2, 0); // then turn right
    this._add(posts);
  }
}
