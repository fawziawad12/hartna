import * as THREE from 'three';
import { Batch } from './batch.js';
import { mat, S, SOUQ_Z, W } from './city.js';
import { G, shade } from './mall.js';
import { GOLD, fitText, ltr, texture } from './signs.js';
import { makeLabel } from './labels.js';

// The mosque (مسجد كرم): the idea that got the most likes under the reel of 2026-12-24. People walk into it.
//
// - It stands in the south-western corner of the city, straight with the streets. Only its inside is turned: the
//   qibla wall, the mihrab, the minbar and the rows of the carpet face the qibla of Amman, whose time the city
//   follows (x points east and z south). What is left between that wall and the outer one is closed.
// - Mihrab in the middle of the qibla wall, minbar on its right for somebody who faces it, rows of the carpet
//   across the qibla, entrance at the back, a place for women with its own door, shoes left at the door.
// - No verses and no names of God on the walls, since people run around in here, and no pictures of living things.
// - Nothing is sold in it and it earns nothing.
const [AMMAN, MAKKAH] = [[31.9539, 35.9106], [21.4225, 39.8262]].map((p) => p.map(THREE.MathUtils.degToRad));
export const QIBLA = Math.atan2(Math.sin(MAKKAH[1] - AMMAN[1]), Math.cos(AMMAN[0]) * Math.tan(MAKKAH[0]) - Math.sin(AMMAN[0]) * Math.cos(MAKKAH[1] - AMMAN[1])); // from north, clockwise
const YAW = Math.PI - QIBLA;

export const MOSQUE = { name: 'مسجد كرم', by: 'karamabughname' };
export const MOSQUE_BLOCKS = [-3, -2].flatMap((i) => [1, 2, 3].map((j) => [i, j])); // the streets between them are closed
const LAND = { x0: -3 * S - 10, x1: -2 * S + 10, z0: S / 2 + W / 2 + 0.2, z1: 3 * S + 10 };
export const MOSQUE_POS = { x: (LAND.x0 + LAND.x1) / 2, z: 64 };
export const closedStreet = (x, z) => x > LAND.x0 && x < LAND.x1 && z > LAND.z0 && z < LAND.z1;

// ---- Measures, seen from the middle of the building ------------------------------------------------------------
const HW = 14; // half its width
const Z0 = -18; // the portal
const ZH = -5; // the front of the prayer hall
const Z1 = 23; // the back wall
const T = 0.8; // thickness of the walls
const FLOOR = 0.36;
const ROOF = 10.2;
const COURT = 6.4; // height of the courtyard's walls
const DOME = { z: 6.4, r: 6.4, y: 12.9 };
const PIER = 7; // the four piers under the dome stand this far from its middle
const INNER = HW - T; // half the width inside
const PORCH = ZH - 3.6; // the columns of the porch before the hall
const WALK = 3.3; // width of the covered walks beside the courtyard
const QZ = 17.4; // the middle of the qibla wall, where the mihrab is
const qiblaAt = (x) => QZ - x * Math.tan(YAW); // where that wall meets a line along the hall
const QHW = INNER / Math.cos(YAW); // half its length
// from the qibla wall's own directions (the wall at z = 0, the worshippers at z < 0) to the building's
const QIBLA_TURN = mat(0, 0, QZ, 1, 1, 1, 0, YAW);

const STONE = '#f4ead6';
const MARBLE = '#f7f3ea';
const TEAL = '#259aa8';
const DEEP = '#14505c';
const WOOD = '#6a3d20';
const DARKWOOD = '#4a2913';

// ---- Shapes -----------------------------------------------------------------------------------------------------
// the outline of a pointed arch: r = half its width, up = where the curve begins
function archPath(p, x, y, r, up, move = 'moveTo') {
  p[move](x - r, y);
  p.lineTo(x - r, up);
  p.bezierCurveTo(x - r, up + 0.62 * r, x - 0.5 * r, up + 1.02 * r, x, up + 1.3 * r);
  p.bezierCurveTo(x + 0.5 * r, up + 1.02 * r, x + r, up + 0.62 * r, x + r, up);
  p.lineTo(x + r, y);
  p.lineTo(x - r, y);
  return p;
}
const extrude = (shape, depth) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 7 }).translate(0, 0, -depth / 2);
// a wall in the x-y plane with arched openings [x, sill, half width, spring]
function wallWith(width, height, holes, depth = T) {
  const s = new THREE.Shape().moveTo(-width / 2, 0).lineTo(width / 2, 0).lineTo(width / 2, height).lineTo(-width / 2, height);
  for (const h of holes) {
    if (h[1] > 0) s.holes.push(archPath(new THREE.Path(), ...h));
  }
  // openings that reach the floor cut the outline itself
  const doors = holes.filter((h) => h[1] <= 0).sort((a, b) => b[0] - a[0]);
  if (!doors.length) return extrude(s, depth);
  const o = new THREE.Shape().moveTo(-width / 2, 0).lineTo(-width / 2, height).lineTo(width / 2, height).lineTo(width / 2, 0);
  for (const [x, , r, up] of doors) {
    o.lineTo(x + r, 0);
    o.lineTo(x + r, up);
    o.bezierCurveTo(x + r, up + 0.62 * r, x + 0.5 * r, up + 1.02 * r, x, up + 1.3 * r);
    o.bezierCurveTo(x - 0.5 * r, up + 1.02 * r, x - r, up + 0.62 * r, x - r, up);
    o.lineTo(x - r, 0);
  }
  o.holes = s.holes;
  return extrude(o, depth);
}
const pane = (r, h) => new THREE.ShapeGeometry(archPath(new THREE.Shape(), 0, 0, r, h), 7);
const archFrame = (r, up, wide, depth) => {
  const q = r + wide;
  const s = new THREE.Shape().moveTo(-q, 0).lineTo(-q, up);
  s.bezierCurveTo(-q, up + 0.62 * q, -0.5 * q, up + 1.02 * q, 0, up + 1.3 * q);
  s.bezierCurveTo(0.5 * q, up + 1.02 * q, q, up + 0.62 * q, q, up);
  s.lineTo(q, 0).lineTo(r, 0).lineTo(r, up);
  s.bezierCurveTo(r, up + 0.62 * r, 0.5 * r, up + 1.02 * r, 0, up + 1.3 * r);
  s.bezierCurveTo(-0.5 * r, up + 1.02 * r, -r, up + 0.62 * r, -r, up);
  s.lineTo(-r, 0);
  return extrude(s, depth);
};
// repeat a texture every (u, v) metres on a flat thing of w x h
function tiled(geometry, u, v) {
  const g = geometry.clone();
  const a = g.attributes.uv;
  for (let k = 0; k < a.count; k++) a.setXY(k, a.getX(k) * u, a.getY(k) * v);
  return g;
}
const floorPlane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const plane = new THREE.PlaneGeometry(1, 1);
const crescent = new THREE.TorusGeometry(0.42, 0.075, 8, 22, Math.PI * 1.45).rotateZ(Math.PI * 0.775);
const pointedDome = (r, h, n = 32) => new THREE.LatheGeometry([[1, 0], [1.03, 0.1], [1.02, 0.24], [0.94, 0.42], [0.8, 0.6], [0.6, 0.77], [0.36, 0.9], [0.14, 0.975], [0, 1]].map(([x, y]) => new THREE.Vector2(x * r, y * h)), n);
const tube = (r, h, n = 32) => new THREE.CylinderGeometry(r, r, h, n, 1, true);

// ---- Painted surfaces -----------------------------------------------------------------------------------------------
function paint(size, draw, repeat = true) {
  const c = document.createElement('canvas');
  [c.width, c.height] = size;
  draw(c.getContext('2d'), ...size);
  const t = texture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// the eight-pointed star: two squares, one turned
function khatam(ctx, x, y, r, fill, line, wide = 2) {
  ctx.beginPath();
  for (let k = 0; k <= 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const q = k % 2 ? r * 0.765 : r;
    ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.closePath();
  if (fill) (ctx.fillStyle = fill), ctx.fill();
  if (line) (ctx.strokeStyle = line), (ctx.lineWidth = wide), ctx.stroke();
}
const PAINT = {
  // courses of light stone, every other one a little warmer (ablaq)
  stone: () => paint([512, 512], (c, w, h) => {
    const row = h / 8;
    for (let y = 0; y < 8; y++)
      for (let x = -1; x < 5; x++) {
        const k = Math.sin(y * 12.9 + x * 78.2) * 43758.5;
        const light = 0.95 + (k - Math.floor(k)) * 0.05;
        c.fillStyle = '#' + new THREE.Color(y % 2 ? '#e9cda4' : '#fffaf0').multiplyScalar(light).getHexString();
        c.fillRect(x * (w / 4) + (y % 2) * (w / 8), y * row, w / 4 - 2, row - 2);
      }
  }),
  marble: () => paint([512, 512], (c, w, h) => {
    c.fillStyle = '#f3eee2';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#d3c4a3';
    c.lineWidth = 5;
    c.strokeRect(0, 0, w, h);
    khatam(c, w / 2, h / 2, w * 0.42, '#d9c6a0', '#a98d5b', 5);
    khatam(c, w / 2, h / 2, w * 0.3, '#f8f4ea', '#a98d5b', 4);
    khatam(c, w / 2, h / 2, w * 0.15, '#2b7f83', '#a98d5b', 4);
    for (const x of [0, w]) for (const y of [0, h]) khatam(c, x, y, w * 0.15, '#2b7f83', '#a98d5b', 4);
  }),
  tile: () => paint([256, 256], (c, w, h) => {
    c.fillStyle = '#0d3f78';
    c.fillRect(0, 0, w, h);
    for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h], [w / 2, h / 2]]) {
      khatam(c, x, y, w * 0.37, '#f4ecd8', '#d9ab4e', 6);
      khatam(c, x, y, w * 0.25, '#1b87b4', '#0b2c54', 4);
      khatam(c, x, y, w * 0.12, '#e3b34f', '#f4ecd8', 3);
    }
  }),
  // one place to pray: 0.7 m wide and 1.2 m deep, its arch towards the qibla, and the line of the row behind it
  carpet: () => paint([224, 384], (c, w, h) => {
    c.fillStyle = '#7c1c2a';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#e2b65c';
    c.fillRect(0, h - 26, w, 26);
    c.fillStyle = '#5b111d';
    c.fillRect(0, h - 20, w, 14);
    const arch = (m, fill, line) => {
      c.beginPath();
      c.moveTo(m, h - 40);
      c.lineTo(m, 150);
      c.bezierCurveTo(m, 92, w / 2 - 30, 70, w / 2, 26 + m * 0.6);
      c.bezierCurveTo(w / 2 + 30, 70, w - m, 92, w - m, 150);
      c.lineTo(w - m, h - 40);
      c.closePath();
      if (fill) (c.fillStyle = fill), c.fill();
      if (line) (c.strokeStyle = line), (c.lineWidth = 5), c.stroke();
    };
    arch(18, '#66131f', '#e2b65c');
    arch(36, '#8e2433', '#c58f42');
    khatam(c, w / 2, 160, 34, '#66131f', '#e2b65c', 4);
    khatam(c, w / 2, 160, 16, '#e2b65c');
    for (const x of [0, w]) khatam(c, x, 46, 28, '#5b111d', '#e2b65c', 4);
  }),
  lattice: () => paint([128, 128], (c, w, h) => {
    c.fillStyle = '#241106';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#9a6233';
    c.lineWidth = 11;
    for (const k of [-1, 0, 1, 2]) {
      c.beginPath();
      c.moveTo(k * w, 0), c.lineTo(k * w + w, h);
      c.moveTo(k * w + w, 0), c.lineTo(k * w, h);
      c.stroke();
    }
    for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h], [w / 2, h / 2]]) khatam(c, x, y, 24, '#b77a43');
  }),
  glass: () => paint([256, 512], (c, w, h) => {
    c.fillStyle = '#ffe9b8';
    c.fillRect(0, 0, w, h);
    const color = ['#2f8fd0', '#e8a33a', '#2fae8c', '#d2504a'];
    for (let y = 0; y <= 8; y++)
      for (let x = 0; x <= 4; x++) {
        khatam(c, x * 64, y * 64, 31, color[(x + y * 3) % 4], '#4b3115', 5);
        khatam(c, x * 64, y * 64, 13, '#fff2cf', '#4b3115', 3);
      }
  }),
  // inside of the dome: u goes around it, v from the ring to the top
  dome: () => paint([2048, 1024], (c, w, h) => {
    const g = c.createLinearGradient(0, h, 0, 0);
    g.addColorStop(0, '#0f4f66');
    g.addColorStop(0.55, '#12718a');
    g.addColorStop(1, '#e9c878');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    const n = 16;
    const d = w / n;
    for (let k = 0; k <= n; k++) {
      const x = k * d;
      // long pointed leaves that meet at the top
      c.beginPath();
      c.moveTo(x - d / 2, h * 0.8);
      c.bezierCurveTo(x - d / 2, h * 0.45, x - d * 0.2, h * 0.3, x, h * 0.08);
      c.bezierCurveTo(x + d * 0.2, h * 0.3, x + d / 2, h * 0.45, x + d / 2, h * 0.8);
      c.closePath();
      c.fillStyle = k % 2 ? 'rgba(247,238,214,0.92)' : 'rgba(18,84,104,0.95)';
      c.fill();
      c.strokeStyle = '#e6b652';
      c.lineWidth = 7;
      c.stroke();
      khatam(c, x, h * 0.6, 40, k % 2 ? '#17778c' : '#efe2bd', '#e6b652', 5);
      khatam(c, x, h * 0.44, 24, '#e6b652');
      khatam(c, x, h * 0.9, 50, '#f3e7c6', '#e6b652', 6);
      khatam(c, x, h * 0.9, 28, '#17778c', '#e6b652', 4);
      khatam(c, x + d / 2, h * 0.9, 24, '#e6b652');
    }
    c.fillStyle = '#e6b652';
    for (const y of [0.815, 0.985]) c.fillRect(0, h * y, w, 12);
    c.fillRect(0, 0, w, h * 0.07);
  }),
};

// a sign with Arabic letters: gold on deep green, or on wood
function signMesh(text, w, h, { small = null, arrow = null, bg = '#0f4a45', ink = '#ffe2a0', font = '"Reem Kufi", Cairo, sans-serif' } = {}) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = Math.round((1024 * h) / w);
  const x = c.getContext('2d');
  x.fillStyle = bg;
  x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = GOLD;
  const line = c.height * 0.035;
  x.lineWidth = line * 1.6;
  x.strokeRect(line, line, c.width - 2 * line, c.height - 2 * line);
  x.lineWidth = line * 0.5;
  x.strokeRect(line * 3, line * 3, c.width - 6 * line, c.height - 6 * line);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.direction = 'rtl';
  x.fillStyle = ink;
  if (arrow !== null) {
    x.save();
    x.translate(c.width * 0.15, c.height / 2);
    x.rotate(arrow);
    x.scale(c.height / 100, c.height / 100);
    x.fill(new Path2D('M0-26 24 0H9V26H-9V0H-24Z'));
    x.restore();
  }
  fitText(x, text, c.width * (arrow === null ? 0.5 : 0.6), c.height * (small ? 0.42 : 0.54), c.width * (arrow === null ? 0.82 : 0.62), c.height * (small ? 0.56 : 0.62), font);
  if (small) fitText(x, small, c.width / 2, c.height * 0.8, c.width * 0.8, c.height * 0.19, 'Cairo, sans-serif');
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture(c), color: new THREE.Color(0.86, 0.86, 0.86) }));
}

export class Mosque {
  constructor(scene, materials) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.house = new THREE.Group();
    this.house.position.set(MOSQUE_POS.x, 0, MOSQUE_POS.z);
    this.group.add(this.house);

    // glow: how much light it gives back in the shade; the portal looks away from the sun
    const surface = (name, { glow = 0.12, ...o } = {}) => {
      const map = PAINT[name]();
      return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: glow, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, ...o });
    };
    this.glass = new THREE.MeshBasicMaterial({ map: PAINT.glass(), vertexColors: true, side: THREE.DoubleSide });
    this.bulbs = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.materials = {
      ...materials,
      stone: surface('stone', { glow: 0.2 }),
      marble: surface('marble', { roughness: 0.35 }),
      tile: surface('tile', { roughness: 0.4 }),
      carpet: surface('carpet', { roughness: 1, glow: 0.04 }),
      lattice: surface('lattice'),
      dome: surface('dome', { roughness: 0.6, glow: 0.25 }),
      shell: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }),
      gold: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.4, emissive: '#6b4310', emissiveIntensity: 0.35 }),
      glass: this.glass,
      bulbs: this.bulbs,
    };
    this.lamps = [[0, 6.2, DOME.z], [-9.8, 5.5, 1.5], [9.8, 5.5, 1.5], [-9.8, 5.5, 12], [9.8, 5.5, 12], [0, 5.4, 12.6], [0, 5, -7]].map((p) => this.toWorld(...p));

    // for the camera of somebody who walks inside, see Ground
    // The hall, the porch in front of it and the covered walks; each door is [x, z, width, height].
    const room = (x0, x1, z0, z1, top, doors) => ({
      ...{ x0: MOSQUE_POS.x + x0, x1: MOSQUE_POS.x + x1, z0: MOSQUE_POS.z + z0, z1: MOSQUE_POS.z + z1, top },
      doors: doors.map(([x, z, w, h]) => ({ x: MOSQUE_POS.x + x, z: MOSQUE_POS.z + z, w, h: FLOOR + h })),
    });
    const bay = (INNER * 2) / 5;
    const toHall = [[0, ZH + T / 2, 3.8, 6], [10.4, ZH + T / 2, 1.9, 3.8]];
    this.rooms = [
      room(-INNER, INNER, ZH + T, Z1 - T, ROOF - 0.8, toHall),
      room(-INNER, INNER, PORCH, ZH, COURT - 0.1, [...toHall, ...[-2, -1, 0, 1, 2].map((k) => [k * bay, PORCH, bay - 0.4, 6])]),
      ...[-1, 1].map((s) => {
        const [x, z] = [s * (INNER - WALK), Z0 + WALK + 0.1];
        const long = (PORCH - z) / 2;
        return room(Math.min(x, s * INNER), Math.max(x, s * INNER), Z0 + T, PORCH, COURT - 0.6, [[s * (INNER - WALK / 2), PORCH, 4, 6], [x, (Z0 + T + z) / 2, z - Z0 - T, 6], [x, z + long / 2, long - 0.2, 5.4], [x, z + long * 1.5, long - 0.2, 5.4]]);
      }),
    ];
    this.batch = new Batch(); // what is seen from far away
    this._shell();
    this._portal();
    this._minarets();
    this._add(this.house);
    this._garden();
    this._way();
    this._add(this.group);
    // the inside is drawn only for somebody who is near
    this.inside = new THREE.Group();
    this.house.add(this.inside);
    this._courtyard();
    this._hall();
    this.turn = QIBLA_TURN;
    this._qiblaWall();
    this._mihrab();
    this._minbar();
    this.turn = null;
    this._add(this.inside);

    this.label = makeLabel(`🕌 ${MOSQUE.name}`, { height: 1.9, size: 60 });
    this.label.position.copy(this.toWorld(0, 29.5, DOME.z));
    this.group.add(this.label);
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(HW * 2, 21, Z1 - Z0).translate(0, 10.5, (Z0 + Z1) / 2), new THREE.MeshBasicMaterial({ visible: false }));
    this.house.add(this.hit);
    this.surfaces = ['stone', 'marble', 'tile', 'dome', 'lattice'].map((k) => [this.materials[k], this.materials[k].emissiveIntensity]);
    this.setNight(0);
  }

  _add(group) {
    for (const m of Object.values(this.batch.build(this.materials, { shadows: ['solid', 'gold', 'stone', 'marble', 'tile', 'carpet', 'lattice', 'dome', 'shell'] }))) group.add(m);
    this.batch = new Batch();
  }
  add(key, geometry, M, color = '#ffffff') {
    if (key === 'stone' && geometry.type === 'ExtrudeGeometry') geometry = tiled(geometry, 0.25, 0.25); // painted 4 x 4 m
    if (this.turn) M = M ? this.turn.clone().multiply(M) : this.turn;
    this.batch.add(key, geometry, M, color);
  }
  box(x, y, z, w, h, d, color, key = 'solid', yaw = 0) {
    this.add(key, G.box, mat(x, y, z, w, h, d, 0, yaw), color);
  }

  toWorld(x, y, z) {
    return new THREE.Vector3(MOSQUE_POS.x + x, y, MOSQUE_POS.z + z);
  }
  // which part of the mosque this place in the city is: 'hall', 'court' or null
  zone(x, z) {
    const [dx, dz] = [x - MOSQUE_POS.x, z - MOSQUE_POS.z];
    if (Math.abs(dx) > HW || dz < Z0 || dz > Z1) return null;
    return dz > ZH - 0.2 ? 'hall' : 'court';
  }
  // in front of the portal, looking at it
  get door() {
    const p = this.toWorld(0, 0, Z0 - 7);
    return { x: p.x, z: p.z, yaw: 0 };
  }

  setNight(t) {
    this.glass.color.setScalar(THREE.MathUtils.lerp(0.95, 1.25, t));
    this.bulbs.color.setScalar(THREE.MathUtils.lerp(1.5, 2.6, t));
    for (const [m, glow] of this.surfaces) m.emissiveIntensity = glow * (1 - t * 0.35);
  }
  tick(camera) {
    const far = Math.hypot(camera.position.x - MOSQUE_POS.x, camera.position.z - MOSQUE_POS.z);
    this.inside.visible = far < 95;
    this.label.visible = far > 34;
    const k = THREE.MathUtils.clamp(far / 90, 1, 2.6);
    this.label.scale.set(this.label.userData.baseScale.x * k, this.label.userData.baseScale.y * k, 1);
  }

  // ---- Walls, roofs and domes ---------------------------------------------------------------------------------
  _shell() {
    const side = [ZH + 2.4, ZH + 7, ZH + 11.5, ZH + 16, ZH + 20.4, ZH + 24.9];
    this.box(0, FLOOR / 2, (Z0 + Z1) / 2, HW * 2 + 1.6, FLOOR, Z1 - Z0 + 1.6, shade(STONE, 0.85));
    // the hall
    for (const s of [-1, 1]) {
      const len = Z1 - ZH;
      this.add('stone', wallWith(len, ROOF - FLOOR, side.map((z) => [(z - (Z1 + ZH) / 2) * -s, 3.1, 0.85, 5.6])), mat(s * (HW - T / 2), FLOOR, (Z1 + ZH) / 2, 1, 1, 1, 0, (s * Math.PI) / 2));
      for (const z of side) {
        this.add('glass', pane(0.85, 2.5), mat(s * (HW - T / 2), FLOOR + 3.1, z, 1, 1, 1, 0, Math.PI / 2));
        for (const o of [0, T]) this.add('solid', archFrame(0.85, 2.5, 0.2, 0.12), mat(s * (HW - o), FLOOR + 3.1, z, 1, 1, 1, 0, Math.PI / 2), o ? GOLD : MARBLE);
        this.box(s * HW, FLOOR + 3, z, 0.4, 0.18, 2.4, MARBLE);
      }
    }
    const back = [-10.6, -5.3, 0, 5.3, 10.6];
    this.add('stone', wallWith(HW * 2, ROOF - FLOOR, back.map((x) => [x, 3.1, 0.85, 5.6])), mat(0, FLOOR, Z1 - T / 2));
    for (const x of back) {
      this.add('glass', pane(0.85, 2.5), mat(x, FLOOR + 3.1, Z1 - T / 2));
      this.add('solid', archFrame(0.85, 2.5, 0.2, 0.12), mat(x, FLOOR + 3.1, Z1), MARBLE);
    }
    // its front towards the courtyard: the big door, a door for women, windows with wooden lattice
    const front = [[0, 0, 1.9, 4.1], [10.4, 0, 0.95, 2.9], [-10.4, 0.9, 0.95, 2.9], [-6, 0.9, 0.95, 2.9], [6, 0.9, 0.95, 2.9]];
    this.add('stone', wallWith(HW * 2, ROOF - FLOOR, front), mat(0, FLOOR, ZH + T / 2));
    for (const [x, sill, r, up] of front) {
      this.add('gold', archFrame(r, up - sill, 0.2, 0.14), mat(x, FLOOR + sill, ZH), GOLD);
      if (sill) this.add('lattice', pane(r, up - sill), mat(x, FLOOR + sill, ZH + T / 2));
    }
    // roof with a round opening under the dome
    const roof = new THREE.Shape().moveTo(-HW, ZH).lineTo(HW, ZH).lineTo(HW, Z1).lineTo(-HW, Z1);
    roof.holes.push(new THREE.Path().absarc(0, DOME.z, DOME.r, 0, Math.PI * 2, true));
    const slab = new THREE.ExtrudeGeometry(roof, { depth: 0.4, bevelEnabled: false, curveSegments: 24 }).rotateX(Math.PI / 2);
    this.add('solid', slab, mat(0, ROOF, 0), STONE);
    this._crenels(-HW, HW, ZH, Z1, ROOF);
    // drum with windows, and the great dome
    const drum = DOME.y - ROOF;
    this.add('shell', new THREE.CylinderGeometry(DOME.r + 0.7, DOME.r + 0.9, drum, 16, 1, true), mat(0, ROOF + drum / 2, DOME.z, 1, 1, 1, 0, Math.PI / 16), STONE);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const at = (r, y, ...o) => mat(Math.sin(a) * r, y, DOME.z + Math.cos(a) * r, 1, 1, 1, 0, a).multiply(mat(...(o.length ? o : [0, 0, 0])));
      this.add('glass', pane(0.55, 1.1), at(DOME.r + 0.74, ROOF + 0.45));
      this.add('gold', archFrame(0.55, 1.1, 0.12, 0.1), at(DOME.r + 0.76, ROOF + 0.45), GOLD);
      const b = a + Math.PI / 16;
      this.add('solid', G.cyl, mat(Math.sin(b) * (DOME.r + 0.85), ROOF + drum / 2, DOME.z + Math.cos(b) * (DOME.r + 0.85), 0.24, drum, 0.24), MARBLE);
    }
    this.add('shell', new THREE.LatheGeometry([[0.8, -0.2], [1.1, 0.25], [0.5, 0.3]].map(([x, y]) => new THREE.Vector2(DOME.r + x, y)), 32), mat(0, DOME.y, DOME.z), MARBLE);
    this.add('shell', pointedDome(DOME.r + 0.7, 8.3, 48), mat(0, DOME.y + 0.2, DOME.z), TEAL);
    // gold lines on it
    const rib = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1, 0], [1.03, 0.1], [1.02, 0.24], [0.94, 0.42], [0.8, 0.6], [0.6, 0.77], [0.36, 0.9], [0.1, 0.98]].map(([x, y]) => new THREE.Vector3(x * (DOME.r + 0.72), y * 8.3, 0))), 18, 0.075, 5);
    for (let k = 0; k < 16; k++) this.add('gold', rib, mat(0, DOME.y + 0.2, DOME.z, 1, 1, 1, 0, (k / 16) * Math.PI * 2), GOLD);
    this._finial(0, DOME.y + 8.3, DOME.z, 1.7);
    // small domes over the four corners of the hall
    for (const x of [-10.4, 10.4]) for (const z of [ZH + 3.6, Z1 - 3.6]) this._smallDome(x, ROOF, z, 2.2);
  }

  _smallDome(x, y, z, r, color = TEAL) {
    this.add('solid', G.oct, mat(x, y + 0.35, z, r * 1.08, 0.8, r * 1.08, 0, Math.PI / 8), MARBLE);
    this.add('shell', pointedDome(r, r * 1.15, 20), mat(x, y + 0.7, z), color);
    this._finial(x, y + 0.7 + r * 1.15, z, 0.6);
  }
  _finial(x, y, z, k) {
    this.add('gold', G.cyl, mat(x, y + 0.5 * k, z, 0.07 * k, 1.2 * k, 0.07 * k), GOLD);
    this.add('gold', G.sphere, mat(x, y + 0.25 * k, z, 0.3 * k, 0.24 * k, 0.3 * k), GOLD);
    this.add('gold', G.sphere, mat(x, y + 0.72 * k, z, 0.19 * k, 0.17 * k, 0.19 * k), GOLD);
    this.add('gold', crescent, mat(x, y + 1.5 * k, z, k, k, k), GOLD);
  }
  _crenels(x0, x1, z0, z1, y) {
    const one = extrude(new THREE.Shape().moveTo(-0.42, 0).lineTo(0.42, 0).lineTo(0.42, 0.45).lineTo(0.2, 0.62).lineTo(0.2, 0.85).lineTo(0, 1.1).lineTo(-0.2, 0.85).lineTo(-0.2, 0.62).lineTo(-0.42, 0.45), 0.28);
    const along = (len) => Array.from({ length: Math.floor(len / 1.25) }, (_, k, n = Math.floor(len / 1.25)) => ((k + 0.5) / n - 0.5) * len);
    for (const z of [z0, z1]) {
      this.box((x0 + x1) / 2, y + 0.02, z, x1 - x0 + 0.5, 0.4, 0.6, MARBLE);
      for (const x of along(x1 - x0)) this.add('solid', one, mat((x0 + x1) / 2 + x, y + 0.2, z), STONE);
    }
    for (const x of [x0, x1]) {
      this.box(x, y + 0.02, (z0 + z1) / 2, 0.6, 0.4, z1 - z0 + 0.5, MARBLE);
      for (const z of along(z1 - z0)) this.add('solid', one, mat(x, y + 0.2, (z0 + z1) / 2 + z, 1, 1, 1, 0, Math.PI / 2), STONE);
    }
  }

  _portal() {
    // the courtyard's walls, with the portal in the middle of the front
    const wide = HW * 2;
    const windows = [-10, -7, 7, 10];
    this.add('stone', wallWith(wide, COURT - FLOOR, [...windows.map((x) => [x, 1.3, 0.7, 3]), [0, 0, 2.2, 4]]), mat(0, FLOOR, Z0 + T / 2));
    for (const x of windows) {
      this.add('lattice', pane(0.7, 1.7), mat(x, FLOOR + 1.3, Z0 + T / 2));
      this.add('solid', archFrame(0.7, 1.7, 0.18, 0.12), mat(x, FLOOR + 1.3, Z0), MARBLE);
    }
    for (const s of [-1, 1]) {
      this.add('stone', wallWith(ZH - Z0, COURT - FLOOR, []), mat(s * (HW - T / 2), FLOOR, (Z0 + ZH) / 2, 1, 1, 1, 0, Math.PI / 2));
      this.box(s * HW, COURT, (Z0 + ZH) / 2, 0.6, 0.35, ZH - Z0, MARBLE);
    }
    this.box(0, COURT, Z0, wide, 0.35, 0.6, MARBLE);

    const H = 11.6;
    const z = Z0 - 0.5;
    this.add('stone', wallWith(9.6, H - FLOOR, [[0, 0, 2.6, 4.7]], 2.4), mat(0, FLOOR, z));
    this.add('gold', archFrame(2.6, 4.7, 0.26, 0.16), mat(0, FLOOR, z - 1.22), GOLD);
    // tiles around the arch and a gold frame around them
    const face = z - 1.21;
    const around = new THREE.Shape().moveTo(-4.1, 0).lineTo(-4.1, 8.3).lineTo(4.1, 8.3).lineTo(4.1, 0).lineTo(2.86, 0).lineTo(2.86, 4.7);
    around.bezierCurveTo(2.86, 4.7 + 0.62 * 2.86, 1.43, 4.7 + 1.02 * 2.86, 0, 4.7 + 1.3 * 2.86);
    around.bezierCurveTo(-1.43, 4.7 + 1.02 * 2.86, -2.86, 4.7 + 0.62 * 2.86, -2.86, 4.7);
    around.lineTo(-2.86, 0);
    this.add('tile', extrude(around, 0.08), mat(0, FLOOR, face));
    for (const s of [-1, 1]) {
      this.box(s * 4.2, FLOOR + 4.15, face, 0.2, 8.5, 0.2, GOLD, 'gold');
      this.add('solid', G.cyl, mat(s * 4.8, FLOOR + 5.4, z - 1.1, 0.32, 10.8, 0.32), MARBLE);
      this.add('gold', G.sphere, mat(s * 4.8, FLOOR + 11.1, z - 1.1, 0.42, 0.42, 0.42), GOLD);
    }
    for (const y of [8.35, 10.75]) this.box(0, FLOOR + y, face, 8.6, 0.2, 0.22, GOLD, 'gold');
    this.box(0, H, z, 10.2, 0.4, 3, MARBLE);
    this._crenels(-4.6, 4.6, z - 1, z + 1, H + 0.1);
    // open doors, folded back against the inside of the arch
    for (const s of [-1, 1]) {
      this.box(s * 2.42, FLOOR + 2.4, z + 0.2, 0.12, 4.7, 1.9, WOOD);
      for (const y of [0.8, 2.4, 4]) this.box(s * 2.34, FLOOR + y, z + 0.2, 0.06, 1.1, 1.4, DARKWOOD);
    }
    // steps
    this.box(0, 0.12, Z0 - 2.4, 11, 0.24, 2.2, MARBLE);
    this.box(0, 0.06, Z0 - 2.9, 12, 0.12, 2.6, MARBLE);

    const name = signMesh(MOSQUE.name, 8, 2.05, { small: `فكرة ${ltr('@' + MOSQUE.by)}` });
    name.position.set(0, FLOOR + 9.55, face - 0.06);
    name.rotation.y = Math.PI;
    this.house.add(name);
  }

  _minarets() {
    for (const x of [-12.4, 12.4]) {
      const z = Z0 + 1.2;
      this.add('stone', tiled(G.box, 0.9, 2.6), mat(x, 5.2, z, 3.6, 10.4, 3.6));
      this.box(x, 10.4, z, 4.1, 0.45, 4.1, MARBLE);
      this.add('stone', tiled(G.oct, 3, 2), mat(x, 14.8, z, 1.55, 8.6, 1.55, 0, Math.PI / 8));
      this.add('tile', tiled(tube(1.58, 1.1, 8), 8, 0.9), mat(x, 12.2, z, 1, 1, 1, 0, Math.PI / 8));
      for (const [y, r] of [[19.1, 1.55], [26, 1.15]]) {
        this.add('solid', new THREE.CylinderGeometry(r + 0.85, r, 0.9, 16), mat(x, y, z), MARBLE);
        this.add('lattice', tiled(tube(r + 0.8, 0.95, 16), 16, 1), mat(x, y + 0.9, z));
        this.add('gold', new THREE.TorusGeometry(r + 0.82, 0.07, 6, 24).rotateX(Math.PI / 2), mat(x, y + 1.4, z), GOLD);
        this.add('lantern', G.cyl, mat(x, y - 0.75, z, r + 0.06, 0.4, r + 0.06), '#ffbe5c');
      }
      this.add('stone', tiled(G.cyl, 2, 1.6), mat(x, 22.7, z, 1.15, 6.4, 1.15));
      this.add('solid', G.cyl, mat(x, 27.3, z, 0.42, 2.4, 0.42), STONE);
      for (let k = 0; k < 8; k++) this.add('solid', G.cyl, mat(x + Math.cos(k * 0.785) * 0.85, 27.6, z + Math.sin(k * 0.785) * 0.85, 0.1, 2.6, 0.1), MARBLE);
      this.add('solid', G.cyl, mat(x, 29, z, 1.15, 0.25, 1.15), MARBLE);
      this.add('shell', pointedDome(1.05, 2.4, 20), mat(x, 29.1, z), TEAL);
      this._finial(x, 31.4, z, 1);
    }
  }

  // ---- The garden between the souq street and the portal (in the city's own directions) ---------------------------
  _garden() {
    const { x0, x1, z0, z1 } = LAND;
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    this.box(cx, 0.04, cz, x1 - x0, 0.08, z1 - z0, '#eadfc6');
    const axis = this.toWorld(0, 0, Z0).x;
    this.add('marble', tiled(floorPlane, 3, 7), mat(axis, 0.09, 26, 9, 1, 21));
    this.add('marble', tiled(floorPlane, 13, 3), mat(cx, 0.095, 39.5, 42, 1, 9.4));
    // along the path: water with a stone rim, grass, cypresses and lamps
    for (const s of [-1, 1]) {
      const x = axis + s * 8.3;
      this.box(x, 0.22, 26, 3.6, 0.28, 15, MARBLE);
      this.box(x, 0.37, 26, 3, 0.03, 14.4, '#3fb6cf', 'water');
      for (const z of [20.5, 26, 31.5]) this.add('solid', new THREE.CylinderGeometry(0.42, 0.2, 0.5, 10), mat(x, 0.5, z), GOLD);
      for (const z of [18.8, 22.4, 26, 29.6, 33.2]) this._cypress(axis + s * 11.6, z, 5.4);
      for (const z of [18.5, 26, 33.5]) this._lamp(axis + s * 5.4, z);
      for (const z of [22.2, 29.8]) {
        this.box(axis + s * 5.5, 0.5, z, 0.7, 0.14, 2.4, WOOD);
        for (const q of [-0.9, 0.9]) this.box(axis + s * 5.5, 0.26, z + q, 0.6, 0.4, 0.2, MARBLE);
      }
    }
    const lawn = (a, b, c, d) => {
      this.box((a + b) / 2, 0.12, (c + d) / 2, b - a, 0.14, d - c, '#7fa552');
      for (const z of [c, d]) this.box((a + b) / 2, 0.3, z, b - a, 0.5, 0.5, '#4f7d38');
    };
    lawn(x0 + 0.6, axis - 10.6, 17.6, 34);
    lawn(axis + 10.6, x1 - 0.6, 17.6, 34);
    // the same on both sides
    for (const s of [-1, 1]) {
      const at = (d) => cx + (s * (x1 - x0)) / 2 - s * d;
      for (const [d, z, h] of [[3.5, 21, 7.6], [8, 25.8, 6.6], [3.5, 30.6, 7.6], [4, 47, 7.5], [4, 85, 7.5]]) this._palm(at(d), z, h);
      for (let z = 53; z < 82; z += 5.4) this._cypress(at(4), z, 5);
      this._lamp(cx + s * 14, 38);
    }
  }

  // ---- The way to it: marble along the souq street, from the square and from the market gate, and an arch ------------
  _way() {
    const axis = this.toWorld(0, 0, Z0).x;
    const paved = (x0, x1, z0, z1) => {
      const [w, d] = [x1 - x0, z1 - z0];
      this.add('marble', tiled(floorPlane, w / 3, d / 3), mat((x0 + x1) / 2, 0.075, (z0 + z1) / 2, w, 1, d));
    };
    const [z0, z1] = [SOUQ_Z - 1.2, SOUQ_Z + 1.2];
    const [west, east] = [-3.5 * S - W / 2, 1.2];
    paved(west, east, z0, z1);
    paved(-1.2, 1.2, 9.6, z0);
    paved(axis - 3, axis + 3, z1, 16.2);
    const edge = (x, z, w, d) => this.box(x, 0.05, z, w, 0.1, d, TEAL);
    edge((west - 1.35) / 2, z0 - 0.08, -1.35 - west, 0.16);
    edge((west + axis - 3) / 2, z1 + 0.08, axis - 3 - west, 0.16);
    edge((axis + 3 + east) / 2, z1 + 0.08, east - axis - 3, 0.16);

    const z = 17.4;
    const H = 9.6;
    this.add('stone', wallWith(9.4, H, [[0, 0, 3.1, 3.3]], 1.3), mat(axis, 0, z));
    for (const f of [-1, 1]) this.add('gold', archFrame(3.1, 3.3, 0.22, 0.14), mat(axis, 0, z + f * 0.68), GOLD);
    this.box(axis, H, z, 10, 0.4, 1.9, MARBLE);
    for (const s of [-1, 1]) {
      this.box(axis + s * 3.95, 0.5, z, 1.75, 1, 1.75, MARBLE);
      this.add('shell', pointedDome(0.95, 1.9, 20), mat(axis + s * 3.7, H + 0.2, z), TEAL);
      this.add('lantern', G.box, mat(axis + s * 3.95, 4.2, z - 0.85, 0.4, 0.6, 0.4), '#ffbe5c');
    }
    for (const f of [-1, 1]) {
      const name = signMesh(MOSQUE.name, 5.6, 1.45);
      name.position.set(axis, 8.55, z + f * 0.7);
      name.rotation.y = f < 0 ? Math.PI : 0;
      this.group.add(name);
    }
    // signposts: at the square, and at the corner of the garden
    this._signpost(-10.6, 10.5, 0);
    this._signpost(LAND.x1 + 0.6, 16.4, -Math.PI / 2);
  }
  // read by somebody who comes from the square; arrow = its turn, 0 points ahead
  _signpost(x, z, arrow) {
    this.box(x, 0.2, z, 0.6, 0.4, 0.6, MARBLE);
    this.add('solid', G.cyl, mat(x, 1.8, z, 0.08, 3.4, 0.08), DARKWOOD);
    this.box(x, 3.3, z, 0.12, 0.95, 2.9, DARKWOOD);
    const board = signMesh(MOSQUE.name, 2.8, 0.85, { arrow });
    board.position.set(x + 0.08, 3.3, z);
    board.rotation.y = Math.PI / 2;
    this.group.add(board);
  }
  _cypress(x, z, h) {
    this.add('solid', G.cyl, mat(x, 0.5, z, 0.16, 1, 0.16), '#6b4a2f');
    this.add('solid', G.sphere, mat(x, 0.7 + h * 0.36, z, 0.85, h * 0.38, 0.85), '#3f6b35');
    this.add('solid', G.cone, mat(x, 0.7 + h * 0.62, z, 0.7, h * 0.72, 0.7), '#4a7a3d');
  }
  _lamp(x, z) {
    this.box(x, 0.2, z, 0.5, 0.4, 0.5, MARBLE);
    this.add('solid', G.cyl, mat(x, 1.7, z, 0.07, 3, 0.07), '#2f3a35');
    this.box(x, 3.4, z, 0.4, 0.55, 0.4, '#ffbe5c', 'lantern');
    this.add('gold', G.cone, mat(x, 3.85, z, 0.36, 0.36, 0.36), GOLD);
  }
  _palm(x, z, h) {
    for (let k = 0; k < 6; k++) this.add('solid', G.cyl, mat(x, ((k + 0.5) * h) / 6, z, 0.28 - k * 0.018, h / 6 + 0.05, 0.28 - k * 0.018), k % 2 ? '#8a6a45' : '#7a5c3b');
    const leaf = new THREE.BoxGeometry(0.55, 0.06, 3.3).translate(0, 0, 1.65);
    for (let k = 0; k < 10; k++) {
      const M = mat(x, h, z, 1, 1, 1, 0, k * 0.628 + x).multiply(mat(0, 0, 0, 1, 1, 1, 0.3 + (k % 3) * 0.17));
      this.add('solid', leaf, M, k % 2 ? '#4f7a3a' : '#5d8c42');
    }
  }

  // ---- The courtyard ------------------------------------------------------------------------------------------------
  _column(x, y, z, h, r = 0.26, color = MARBLE) {
    this.add('solid', G.cyl, mat(x, y + h / 2, z, r, h, r), color);
    this.box(x, y + 0.15, z, r * 3, 0.3, r * 3, shade(MARBLE, 0.92));
    this.add('gold', new THREE.CylinderGeometry(r * 1.75, r * 1.05, 0.42, 8), mat(x, y + h - 0.2, z, 1, 1, 1, 0, Math.PI / 8), GOLD);
  }
  _arcade(x0, z0, x1, z1, n, h, roof) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const yaw = Math.atan2(-(z1 - z0), x1 - x0);
    const bay = len / n;
    const r = bay / 2 - 0.42;
    for (let k = 0; k <= n; k++) this._column(x0 + ((x1 - x0) * k) / n, FLOOR, z0 + ((z1 - z0) * k) / n, h);
    const one = extrude(archTop(bay, roof - h - FLOOR, r), 0.6);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      this.add('stone', one, mat(x0 + (x1 - x0) * t, FLOOR + h, z0 + (z1 - z0) * t, 1, 1, 1, 0, yaw));
    }
  }
  _courtyard() {
    const inner = INNER;
    this.add('marble', tiled(floorPlane, 9, 4), mat(0, FLOOR + 0.02, (Z0 + ZH) / 2 + 0.2, inner * 2, 1, ZH - Z0 - 0.4));
    // the porch in front of the hall, five bays with a small dome over each
    const zp = PORCH;
    this._arcade(-inner, zp, inner, zp, 5, 3.6, COURT + 0.3);
    this.box(0, COURT + 0.15, ZH - 1.75, inner * 2, 0.3, 4.2, STONE);
    for (let k = 0; k < 5; k++) this._smallDome((k - 2) * ((inner * 2) / 5), COURT + 0.1, ZH - 1.9, 1.55, k === 2 ? '#d8ae57' : TEAL);
    // covered walks on both sides
    for (const s of [-1, 1]) {
      const x = s * (inner - WALK);
      this._arcade(x, Z0 + WALK + 0.1, x, zp, 2, 3.1, COURT - 0.5);
      this.box(s * (inner - 1.6), COURT - 0.4, (Z0 + zp) / 2 + 0.4, 3.8, 0.25, zp - Z0 - 0.4, STONE);
    }
    // water to wash before praying: a basin under its own little dome
    const z = -13;
    this.add('marble', tiled(G.oct, 4, 0.5), mat(0, FLOOR + 0.45, z, 1.25, 0.9, 1.25, 0, Math.PI / 8));
    this.add('solid', new THREE.TorusGeometry(1.2, 0.12, 6, 8).rotateX(Math.PI / 2), mat(0, FLOOR + 0.92, z, 1, 1, 1, 0, Math.PI / 8), MARBLE);
    this.add('water', G.oct, mat(0, FLOOR + 0.88, z, 1.1, 0.06, 1.1, 0, Math.PI / 8), '#3fb6cf');
    this.add('solid', new THREE.CylinderGeometry(0.5, 0.12, 0.35, 12), mat(0, FLOOR + 1.3, z), MARBLE);
    this.add('solid', G.cyl, mat(0, FLOOR + 1, z, 0.1, 0.6, 0.1), MARBLE);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const [s, c] = [Math.sin(a), Math.cos(a)];
      if (k % 2) this.add('solid', G.cyl, mat(s * 1.85, FLOOR + 1.6, z + c * 1.85, 0.11, 3.2, 0.11), MARBLE);
      this.add('gold', G.cyl, mat(s * 1.3, FLOOR + 0.72, z + c * 1.3, 0.05, 0.2, 0.05, Math.PI / 2, 0, 0), GOLD);
    }
    this.add('solid', new THREE.CylinderGeometry(2.3, 2.3, 0.3, 8), mat(0, FLOOR + 3.3, z, 1, 1, 1, 0, Math.PI / 8), MARBLE);
    this.add('shell', pointedDome(2.05, 1.7, 24), mat(0, FLOOR + 3.4, z), '#d8ae57');
    this._finial(0, FLOOR + 5.1, z, 0.55);
    // shoes stay here
    for (const s of [-1, 1]) {
      const x = s * 3.9;
      this.box(x, FLOOR + 0.75, ZH - 0.3, 2.3, 1.5, 0.08, DARKWOOD);
      for (const y of [0.08, 0.55, 1.02, 1.5]) this.box(x, FLOOR + y, ZH - 0.5, 2.3, 0.07, 0.48, WOOD);
      for (let k = 0; k < 18; k++) {
        if ((k * 7) % 5 === 0) continue;
        const color = ['#1d1714', '#7a4a24', '#f1ece2', '#a83a32', '#2f4d7a', '#d4558c'][(k * 5 + (s > 0 ? 2 : 0)) % 6];
        for (const q of [-0.07, 0.07]) this.add('solid', G.sphere, mat(x - 0.92 + (k % 6) * 0.37 + q, FLOOR + 0.18 + Math.floor(k / 6) * 0.47, ZH - 0.5, 0.055, 0.06, 0.15), color);
      }
    }
    const signs = [['مكان الأحذية', 3.9, 2.05, ZH - 0.12, 1.7], ['مكان الأحذية', -3.9, 2.05, ZH - 0.12, 1.7], ['مدخل النساء', 10.4, 4.95, ZH - 0.12, 2.1]];
    for (const [text, x, y, zz, w] of signs) {
      const m = signMesh(text, w, w * 0.24, { bg: '#4a2913', font: 'Cairo, sans-serif' });
      m.position.set(x, FLOOR + y, zz);
      m.rotation.y = Math.PI;
      this.inside.add(m);
    }
  }

  // a band of tiles along the foot of a wall, with a gold line on it
  _band(x, z, len, yaw) {
    this.add('tile', tiled(plane, len / 0.9, 1.8 / 0.9), mat(x, FLOOR + 0.95, z, len, 1.9, 1, 0, yaw));
    const across = Math.abs(Math.sin(yaw)) > 0.5;
    this.box(x, FLOOR + 1.94, z, across ? 0.1 : len, 0.1, across ? len : 0.1, GOLD, 'gold');
  }

  // ---- The prayer hall -------------------------------------------------------------------------------------------------
  _hall() {
    const inner = INNER;
    const [a, b] = [ZH + T, Z1 - T];
    // carpet: every row 1.2 m, every person 0.7 m, counted from the qibla wall
    const edge = a + 1.8;
    const carpet = new THREE.ShapeGeometry(new THREE.Shape([[-inner, edge], [inner, edge], [inner, qiblaAt(inner)], [-inner, qiblaAt(-inner)]].map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2);
    const [at, back] = [new THREE.Vector3(), QIBLA_TURN.clone().invert()];
    for (let k = 0; k < carpet.attributes.uv.count; k++) {
      at.fromBufferAttribute(carpet.attributes.position, k).applyMatrix4(back);
      carpet.attributes.uv.setXY(k, -at.x / 0.7, at.z / 1.2);
    }
    this.add('carpet', carpet, mat(0, FLOOR + 0.03, 0));
    this.add('marble', tiled(floorPlane, 13, 1), mat(0, FLOOR + 0.02, (ZH + edge) / 2, inner * 2, 1, edge - ZH));

    for (const s of [-1, 1]) {
      const end = qiblaAt(s * inner);
      this._band(s * (inner - 0.02), (a + end) / 2, end - a, (-s * Math.PI) / 2);
      for (const y of [8.7, 9.5]) this.box(s * (inner - 0.05), y, (a + end) / 2, 0.16, 0.12, end - a, GOLD, 'gold');
    }
    for (const y of [8.7, 9.5]) this.box(0, y, a + 0.05, inner * 2, 0.12, 0.16, GOLD, 'gold');

    // four piers and the great arches that carry the dome
    const H = ROOF - 0.4 - FLOOR;
    for (const x of [-PIER, PIER])
      for (const z of [DOME.z - PIER, DOME.z + PIER]) {
        this.box(x, FLOOR + H / 2, z, 1.25, H, 1.25, STONE);
        this.box(x, FLOOR + 0.9, z, 1.4, 1.8, 1.4, shade(MARBLE, 0.95));
        for (const y of [1.85, 5.1]) this.box(x, FLOOR + y, z, 1.5, 0.16, 1.5, GOLD, 'gold');
        for (const [p, q] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.add('solid', G.cyl, mat(x + p * 0.62, FLOOR + 3.4, z + q * 0.62, 0.12, 3.4, 0.12), TEAL);
      }
    const great = extrude(archTop(PIER * 2, H - 5.1, PIER - 0.62, 0.6), 1);
    for (const s of [-1, 1]) {
      this.add('stone', great, mat(0, FLOOR + 5.1, DOME.z + s * PIER));
      this.add('stone', great, mat(s * PIER, FLOOR + 5.1, DOME.z, 1, 1, 1, 0, Math.PI / 2));
      for (const z of [DOME.z - PIER, DOME.z + PIER]) this.add('stone', extrude(archTop(inner - PIER, H - 5.1, (inner - PIER) / 2 - 0.6), 0.9), mat((s * (inner + PIER)) / 2, FLOOR + 5.1, z));
    }
    // wooden ceiling: beams over both sides
    for (const s of [-1, 1]) {
      this.box(s * 10.2, ROOF - 0.43, (a + b) / 2, 5.8, 0.06, b - a, '#8a5630');
      for (let z = a + 0.7; z < b; z += 1.4) this.box(s * 10.2, ROOF - 0.6, z, 5.8, 0.28, 0.24, DARKWOOD);
      for (const x of [8.5, 10.2, 11.9]) this.box(s * x, ROOF - 0.56, (a + b) / 2, 0.2, 0.2, b - a, DARKWOOD);
    }
    // the ring under the dome, the drum with its lit windows, and the painted dome
    this.add('tile', tiled(tube(DOME.r, 0.9, 48), 40, 0.9), mat(0, ROOF - 0.05, DOME.z));
    this.add('shell', tube(DOME.r - 0.01, DOME.y - ROOF - 0.35, 48), mat(0, (DOME.y + ROOF) / 2 + 0.2, DOME.z), MARBLE);
    for (const [y, t] of [[ROOF - 0.45, 0.14], [ROOF + 0.42, 0.1], [DOME.y + 0.05, 0.16]]) this.add('gold', new THREE.TorusGeometry(DOME.r - 0.04, t, 6, 48).rotateX(Math.PI / 2), mat(0, y, DOME.z), GOLD);
    for (let k = 0; k < 16; k++) {
      const o = (k / 16) * Math.PI * 2;
      const M = (r) => mat(Math.sin(o) * r, ROOF + 0.6, DOME.z + Math.cos(o) * r, 1, 1, 1, 0, o);
      this.add('glass', pane(0.5, 1), M(DOME.r - 0.12));
      this.add('gold', archFrame(0.5, 1, 0.12, 0.08), M(DOME.r - 0.13), GOLD);
    }
    this.add('dome', G.dome.clone(), mat(0, DOME.y + 0.05, DOME.z, DOME.r, 7, DOME.r));

    this._chandelier(0, 5.4, DOME.z, 2.7, DOME.y + 7, 3);
    for (const x of [-10.2, 10.2]) for (const z of [1.2, 9.6]) this._chandelier(x, 5.6, z, 1.05, ROOF - 0.5, 1);
    this._chandelier(-10.2, 5.6, 17.2, 1.05, ROOF - 0.5, 1);

    // shelves of books along the walls
    for (const s of [-1, 1])
      for (const z of [6.4, 11]) {
        const x = s * (inner - 0.26);
        this.box(s * (inner - 0.06), FLOOR + 0.95, z, 0.06, 1.9, 2.5, DARKWOOD);
        for (const y of [0.3, 0.85, 1.4, 1.92]) this.box(x, FLOOR + y, z, 0.44, 0.06, 2.5, WOOD);
        for (const q of [-1.25, 1.25]) this.box(x, FLOOR + 0.97, z + q, 0.46, 1.95, 0.08, WOOD);
        for (let k = 0; k < 42; k++) {
          const [row, at] = [Math.floor(k / 14), k % 14];
          const color = ['#1f5d45', '#7a2230', '#1f4d7a', '#8a5a1e'][(k * 3 + row) % 4];
          this.box(x, FLOOR + 0.52 + row * 0.55, z - 1.07 + at * 0.165, 0.28, 0.36, 0.12, color);
          this.box(x - s * 0.145, FLOOR + 0.56 + row * 0.55, z - 1.07 + at * 0.165, 0.01, 0.1, 0.09, GOLD);
        }
      }

    // the women's place at the back, behind a screen, with its own door
    const [x0, z1] = [5.9, 1.4];
    const screen = (x, z, len, yaw) => {
      this.add('lattice', tiled(plane, len / 0.5, 4), mat(x, FLOOR + 1.1, z, len, 2, 1, 0, yaw));
      for (const y of [0.08, 2.14]) this.box(x, FLOOR + y, z, yaw ? 0.14 : len, 0.14, yaw ? len : 0.14, WOOD);
    };
    screen((x0 + inner) / 2, z1, inner - x0, 0);
    screen(x0, (a + z1) / 2, z1 - a, Math.PI / 2);
    for (const [x, z] of [[x0, z1], [x0, a + 0.1], [x0 + 2.45, z1], [x0 + 4.9, z1], [inner - 0.1, z1], [x0, (a + z1) / 2]]) {
      this.box(x, FLOOR + 1.15, z, 0.18, 2.3, 0.18, WOOD);
      this.add('gold', G.sphere, mat(x, FLOOR + 2.4, z, 0.12, 0.14, 0.12), GOLD);
    }
  }

  _chandelier(x, y, z, r, top, rings) {
    this.add('gold', G.cyl, mat(x, (y + top) / 2 + 0.3, z, 0.035, top - y - 0.4, 0.035), GOLD);
    for (let k = 0; k < rings; k++) {
      const q = r * (1 - k * 0.3);
      const h = y + k * 0.75;
      this.add('gold', new THREE.TorusGeometry(q, 0.06, 6, 36).rotateX(Math.PI / 2), mat(x, h, z), GOLD);
      const n = Math.round(q * 8);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        this.add('bulbs', G.sphere, mat(x + Math.cos(a) * q, h + 0.17, z + Math.sin(a) * q, 0.09, 0.14, 0.09), '#ffdc9a');
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + k;
        const [from, to] = [new THREE.Vector3(x + Math.cos(a) * q, h, z + Math.sin(a) * q), new THREE.Vector3(x, h + 1.5 + r * 0.3, z)];
        this.add('gold', new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 1, 0.018, 4), null, GOLD);
      }
    }
  }

  // The wall people pray towards. It and all that belongs to it is measured in the qibla's own directions.
  _qiblaWall() {
    const windows = [-10.8, -7.2, 7.2, 10.8];
    this.add('stone', wallWith(QHW * 2, ROOF - 0.4 - FLOOR, [...windows.map((x) => [x, 3.1, 0.85, 5.6]), [0, 0.01, 1.35, 3.1]]), mat(0, FLOOR, T / 2));
    for (const x of windows) {
      this.add('glass', pane(0.85, 2.5), mat(x, FLOOR + 3.1, T / 2));
      this.add('solid', archFrame(0.85, 2.5, 0.2, 0.12), mat(x, FLOOR + 3.1, 0), GOLD);
    }
    for (const s of [-1, 1]) this._band((s * (QHW + 2.6)) / 2, -0.02, QHW - 2.6, Math.PI);
    for (const y of [8.7, 9.5]) this.box(0, y, -0.05, QHW * 2, 0.12, 0.16, GOLD, 'gold');
  }

  // The niche that shows the direction of prayer, in the middle of the qibla wall.
  _mihrab() {
    const z = 0;
    const r = 1.35;
    // marble around it, a frame of tiles and gold
    const face = new THREE.Shape().moveTo(-2.6, 0).lineTo(-2.6, 7).lineTo(2.6, 7).lineTo(2.6, 0).lineTo(r, 0).lineTo(r, 3.1);
    face.bezierCurveTo(r, 3.1 + 0.62 * r, 0.5 * r, 3.1 + 1.02 * r, 0, 3.1 + 1.3 * r);
    face.bezierCurveTo(-0.5 * r, 3.1 + 1.02 * r, -r, 3.1 + 0.62 * r, -r, 3.1);
    face.lineTo(-r, 0);
    this.add('tile', extrude(face, 0.12), mat(0, FLOOR, z - 0.04));
    this.add('gold', archFrame(r, 3.1, 0.2, 0.22), mat(0, FLOOR, z - 0.1), GOLD);
    for (const s of [-1, 1]) {
      this.box(s * 2.62, FLOOR + 3.5, z - 0.08, 0.2, 7, 0.24, GOLD, 'gold');
      this._column(s * 1.75, FLOOR, z - 0.32, 3.1, 0.15, TEAL);
    }
    this.box(0, FLOOR + 7.05, z - 0.08, 5.44, 0.24, 0.3, GOLD, 'gold');
    this.box(0, FLOOR + 5.55, z - 0.12, 4.9, 0.1, 0.1, GOLD, 'gold');
    // the niche: stripes of marble, a half dome with gold rays
    const back = z + 0.02;
    const n = 14;
    for (let k = 0; k < n; k++) this.add('shell', new THREE.CylinderGeometry(r, r, 3.1, 2, 1, true, -Math.PI / 2 + (k / n) * Math.PI, Math.PI / n), mat(0, FLOOR + 1.55, back), k % 2 ? MARBLE : DEEP);
    this.add('gold', new THREE.TorusGeometry(r - 0.03, 0.06, 6, 24, Math.PI).rotateX(Math.PI / 2), mat(0, FLOOR + 3.1, back), GOLD);
    for (let k = 0; k < n; k++) this.add('shell', new THREE.SphereGeometry(r, 2, 8, (k / n) * Math.PI, Math.PI / n, 0, Math.PI / 2), mat(0, FLOOR + 3.1, back, 1, 1.28, 1), k % 2 ? '#e7bf66' : TEAL);
    // the imam's carpet, one row ahead of everybody
    this.add('bulbs', G.sphere, mat(0, FLOOR + 3.5, back + 0.45, 0.13, 0.18, 0.13), '#ffdc9a');
    this.add('gold', G.cyl, mat(0, FLOOR + 3.95, back + 0.45, 0.015, 0.7, 0.015), GOLD);
  }

  // The pulpit, on the right of the mihrab for somebody who faces it: here that is -x.
  _minbar() {
    const x = -3.55;
    const [foot, head] = [-5.6, -1.35];
    const top = 2.5;
    const n = 9;
    const run = (head - foot) / n;
    for (let k = 0; k < n; k++) {
      const h = ((k + 1) * top) / n;
      this.box(x, FLOOR + h / 2, foot + (k + 0.5) * run, 1.1, h, run + 0.01, k % 2 ? WOOD : '#7a4826');
      this.box(x, FLOOR + h + 0.01, foot + (k + 0.5) * run, 0.8, 0.03, run, '#7c1c2a');
    }
    this.box(x, FLOOR + top / 2, head + 0.6, 1.1, top, 1.2, WOOD);
    // carved sides
    const side = new THREE.Shape().moveTo(foot - 0.1, 0).lineTo(head + 1.2, 0).lineTo(head + 1.2, top + 0.95).lineTo(head, top + 0.95).lineTo(foot - 0.1, 0.95);
    const flat = extrude(side, 0.09).rotateY(-Math.PI / 2);
    for (const s of [-1, 1]) {
      this.add('lattice', flat, mat(x + s * 0.6, FLOOR, 0));
      const rail = new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(x + s * 0.6, FLOOR + 0.98, foot - 0.1), new THREE.Vector3(x + s * 0.6, FLOOR + top + 0.98, head)), 1, 0.06, 6);
      this.add('gold', rail, null, GOLD);
      // the gate at the foot and the posts of the roof
      this.box(x + s * 0.6, FLOOR + 1.35, foot - 0.12, 0.16, 2.7, 0.16, DARKWOOD);
      for (const z of [head + 0.05, head + 1.15]) this.box(x + s * 0.56, FLOOR + top + 1.2, z, 0.12, 2.4, 0.12, DARKWOOD);
    }
    this.box(x, FLOOR + 2.75, foot - 0.12, 1.5, 0.3, 0.26, DARKWOOD);
    this.box(x, FLOOR + 2.95, foot - 0.12, 1.6, 0.1, 0.32, GOLD, 'gold');
    this.box(x, FLOOR + top + 2.45, head + 0.6, 1.4, 0.2, 1.4, DARKWOOD);
    this.add('shell', pointedDome(0.62, 1.25, 8), mat(x, FLOOR + top + 2.55, head + 0.6), TEAL);
    this._finial(x, FLOOR + top + 3.8, head + 0.6, 0.42);
  }
}

// the stone over a pointed arch, from where the curve begins (y = 0) up to `h`; flat = how high the arch is
function archTop(width, h, r, flat = 1) {
  const s = new THREE.Shape().moveTo(-width / 2, 0).lineTo(-width / 2, h).lineTo(width / 2, h).lineTo(width / 2, 0).lineTo(r, 0);
  s.bezierCurveTo(r, 0.62 * r * flat, 0.5 * r, 1.02 * r * flat, 0, 1.3 * r * flat);
  s.bezierCurveTo(-0.5 * r, 1.02 * r * flat, -r, 0.62 * r * flat, -r, 0);
  return s;
}
