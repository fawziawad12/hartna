import * as THREE from 'three';
import { Batch } from './batch.js';
import { Signs, fitText, ltr, texture, GOLD } from './signs.js';
import { archGeometry, mat, S } from './city.js';
import { HONOURS, LEADERS, MALL } from './economy.js';
import { LIGHT } from './quality.js';

// The commercial mall (مجمّع مدينتنا): shops at street level, apartments above with the owner's
// name in front of each door, and the billboard of the richest residents on the roof.
// It stands on one whole block of the outer ring, along the souq street.
export const MALL_BLOCK = [2, 1];
// the block across the street from the entrance is its garden
export const GARDEN_BLOCK = [2, 2];
export const MALL_POS = { x: MALL_BLOCK[0] * S, z: MALL_BLOCK[1] * S };

// a square building with four equal sides, each FLOORS x BAYS apartments over the street level
// (the apartment complexes in complexes.js have the same measures, some of them with more floors)
export const SIDES = [0, Math.PI, Math.PI / 2, -Math.PI / 2]; // street side, souq side, the two ends
export const BAYS = MALL.shops / (SIDES.length - 1); // the front has the entrance instead of shops
export const FLOORS = MALL.apartments / (SIDES.length * BAYS);
const BAY = 3.1;
export const LEN = BAYS * BAY + 1;
export const HALF = LEN / 2;
export const GROUND = 4.6; // height of the shops
const FLOOR = 2.95;
export const roofOf = (floors) => GROUND + floors * FLOOR;
export const ROOF = roofOf(FLOORS);
// one line for each of the richest, tall enough to be read on a phone
const BOARD = { w: 16, h: 13, y: ROOF + 8.85 };
export const BOARD_Y = BOARD.y;
export const MALL_TOP = BOARD.y + BOARD.h / 2;

const STONE = '#ecdcb9';
const DARK = '#2a1d14';
const WOOD = '#6b4226';
const TEAL = '#2f8f86';
const AWNINGS = ['#c0392b', '#2e86ab', '#e67e22', '#27ae60', '#8e44ad'];
const SHUTTERS = ['#2f8f86', '#8a4b2a', '#35618e', '#9c3f3f', '#5b7a3a'];
export const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  oct: new THREE.CylinderGeometry(1, 1, 1, 8),
  cone: new THREE.ConeGeometry(1, 1, 10),
  dome: new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
  sphere: new THREE.SphereGeometry(1, 12, 8),
  halfDisc: new THREE.CylinderGeometry(1, 1, 1, 14, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2),
};
// Shapes that every apartment repeats. There are hundreds of them, so phones get them with fewer corners.
export const CURVE = LIGHT ? 6 : 16;
const archWindow = archGeometry(1.8, 2.0, 1.5, 1.25, 0.1, CURVE);
const windowTop = LIGHT ? new THREE.CylinderGeometry(1, 1, 1, 6, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2) : G.halfDisc;
const post = LIGHT ? new THREE.CylinderGeometry(1, 1, 1, 6, 1, true) : G.oct; // its ends are inside the floors
const portal = archGeometry(5.6, 4.3, 3.4, 2.3, 1.7);
const sideArch = archGeometry(2.6, 3.4, 1.9, 1.9, 0.3);

export const bayX = (k) => (k - (BAYS - 1) / 2) * BAY;
function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 - Math.PI / 2;
    const q = k % 2 ? r * 0.72 : r;
    ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.closePath();
}

// top = up to LEADERS { username, wealth }, richest first. Missing places show a question mark.
export function drawBoard(top = [], fmt = String) {
  const c = document.createElement('canvas');
  const [W, H] = [1600, 1300];
  const k = LIGHT ? 0.5 : 1;
  [c.width, c.height] = [W * k, H * k];
  const ctx = c.getContext('2d');
  ctx.scale(k, k);
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0f3f3c');
  bg.addColorStop(1, '#2a1238');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255, 205, 120, 0.1)';
  ctx.lineWidth = 3;
  for (let x = 50; x < W; x += 125) for (let y = 50; y < H; y += 117) star(ctx, x, y, 50), ctx.stroke();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 12;
  ctx.strokeRect(20, 20, W - 40, H - 40);
  ctx.lineWidth = 3;
  ctx.strokeRect(38, 38, W - 76, H - 76);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.direction = 'rtl';
  ctx.fillStyle = '#ffc94d';
  fitText(ctx, `أغنى ${LEADERS} بالمدينة`, W / 2, 112, W - 200, 108, '"Reem Kufi", Cairo, sans-serif');

  const medals = ['#ffc94d', '#d5dbe2', '#d98a4e'];
  const row = (H - 60 - 185) / LEADERS;
  for (let k = 0; k < LEADERS; k++) {
    const y = 185 + (k + 0.5) * row;
    const t = top[k];
    ctx.fillStyle = !t ? 'rgba(255, 255, 255, 0.06)' : k < 3 ? 'rgba(255, 220, 150, 0.26)' : 'rgba(255, 220, 150, 0.12)';
    ctx.fillRect(60, y - row / 2 + 4, W - 120, row - 8);
    if (k < 3) {
      star(ctx, W - 135, y, 50);
      ctx.fillStyle = medals[k];
      ctx.fill();
    }
    ctx.fillStyle = k < 3 ? '#2a1606' : '#ffc94d';
    ctx.textAlign = 'center';
    fitText(ctx, String(k + 1), W - 135, y + 5, 90, k < 3 ? 62 : 74, 'Cairo, sans-serif', 900);
    ctx.fillStyle = t ? '#fff6e6' : 'rgba(255, 246, 230, 0.6)';
    if (t) {
      ctx.textAlign = 'right';
      ctx.direction = 'ltr';
      fitText(ctx, '@' + t.username, W - 215, y + 5, 960, 86, 'Cairo, sans-serif', 900);
      ctx.fillStyle = '#ffc94d';
      ctx.textAlign = 'left';
      ctx.direction = 'rtl';
      fitText(ctx, `${fmt(t.wealth)} قرش`, 90, y + 5, 320, 70);
      ctx.direction = 'rtl';
    } else fitText(ctx, '؟', W / 2, y + 4, 300, 76, 'Cairo, sans-serif', 900);
  }
  return c;
}

// One big door in a stone portal, with lit arches on both sides. at() is the front wall's frame.
export function entrance(batch, at, stone = STONE) {
  const box = (key, M, color) => batch.add(key, G.box, M, color);
  batch.add('solid', portal, at(0, 0, 0.85), shade(stone, 1.06));
  box('gold', at(0, 4.35, 0.9, 5.9, 0.18, 1.9), GOLD);
  // the double door, light above it
  for (const s of [-1, 1]) {
    box('solid', at(s * 0.82, 1.2, 0.12, 1.58, 2.4, 0.16), WOOD);
    for (const y of [0.7, 1.75]) box('solid', at(s * 0.82, y, 0.22, 1.1, 0.75, 0.06), shade(WOOD, 1.5));
    box('gold', at(s * 0.16, 1.25, 0.26, 0.08, 0.5, 0.1), GOLD);
  }
  batch.add('window', G.halfDisc, at(0, 2.42, 0.12, 1.68, 1.55, 0.1), '#d79a55');
  for (const a of [-0.6, 0, 0.6]) box('solid', at(Math.sin(a) * 0.8, 2.42 + Math.cos(a) * 0.75, 0.2, 0.07, 1.5, 0.06, 0, 0, -a), WOOD);
  // steps
  for (let k = 0; k < 2; k++) box('solid', at(0, 0.12 + k * 0.1, 2.1 - k * 0.4, 5.2 - k * 0.5, 0.2, 1.2), shade(stone, 1.08 - k * 0.08));
  for (const s of [-1, 1]) {
    // lanterns on the portal
    box('lantern', at(s * 2.25, 2.9, 1.85, 0.28, 0.45, 0.28), '#ffb347');
    batch.add('solid', G.cone, at(s * 2.25, 3.25, 1.85, 0.24, 0.24, 0.24), '#3a2e25');
    for (const x of [4.25, 6.35]) {
      batch.add('solid', sideArch, at(s * x, 0, 0.15, 0.72, 1, 1), shade(stone, 1.02));
      box('window', at(s * x, 1.35, 0.06, 1.3, 1.5, 0.08), '#8f6a3c');
      batch.add('window', G.halfDisc, at(s * x, 2.1, 0.06, 0.65, 0.65, 0.08), '#8f6a3c');
      box('solid', at(s * x, 0.35, 0.5, 1.7, 0.6, 0.6), '#8a4b2a');
      for (const q of [-0.5, 0, 0.5]) batch.add('solid', G.sphere, at(s * x + q, 0.8, 0.5, 0.36, 0.34, 0.34), q ? '#5b8a3c' : '#c0507a');
    }
  }
}

// One side of a building: a balcony and a wide window for each apartment, the owner's name on the
// balcony. at() is the wall's frame, `first` the number of the building's first apartment.
export function apartmentWall(batch, signs, at, side, apartments, { first = 1, floors = FLOORS, stone = STONE, shutters = SHUTTERS } = {}) {
  const box = (key, M, color) => batch.add(key, G.box, M, color);
  for (let f = 0; f < floors; f++) {
    const y = GROUND + f * FLOOR;
    box('solid', at(0, y + 0.1, 0.6, LEN, 0.2, 1.2), shade(stone, 0.86));
    box('solid', at(0, y + 0.55, 1.12, LEN, 0.8, 0.1), shade(stone, 0.97));
    box('solid', at(0, y + 1.0, 1.12, LEN, 0.1, 0.2), WOOD);
    for (let k = 0; k <= BAYS; k++) batch.add('solid', post, at(bayX(k) - BAY / 2, y + FLOOR / 2, 1.05, 0.11, FLOOR, 0.11), shade(stone, 1.05));
    for (let k = 0; k < BAYS; k++) {
      const n = f * SIDES.length * BAYS + side * BAYS + k + first;
      const x = bayX(k);
      const owner = apartments[n];
      const honour = HONOURS[owner];
      if (honour) honourHome(batch, signs, (...a) => at(x + a[0], y + a[1], ...a.slice(2)), honour);
      // somebody lives here: the light is on
      const key = owner ? 'window' : 'solid';
      const glass = owner ? '#ffc47a' : '#35506b';
      batch.add('solid', archWindow, at(x, y + 0.75, 0.05), shade(stone, 0.72));
      box(key, at(x, y + 1.45, 0.06, 1.5, 1.1, 0.1), glass);
      batch.add(key, windowTop, at(x, y + 2.0, 0.06, 0.75, 0.55, 0.1), glass);
      for (const q of [-0.38, 0, 0.38]) box('solid', at(x + q, y + 1.6, 0.13, 0.06, 1.4, 0.05), WOOD);
      box('solid', at(x, y + 2.0, 0.13, 1.5, 0.07, 0.05), WOOD);
      // coloured shutters
      for (const q of [-1, 1]) box('solid', at(x + q * 1.08, y + 1.5, 0.1, 0.42, 1.25, 0.08), shutters[(n * 3 + f) % shutters.length]);
      box('lantern', at(x + BAY / 2 - 0.3, y + 2.6, 0.7, 0.16, 0.24, 0.16), '#ffb347');
      signs.add(owner ? ltr(`@${owner}`) : `شقة ${n}`, at(x, y + 0.56, 1.19), owner ? 2.5 : 2.0, owner ? 0.62 : 0.5, honour ? '#0f5a54' : owner ? '#7a2e12' : '#cdb68c', owner ? '#ffe9bd' : '#5a4020');
    }
  }
}

// The one home of its kind: a gold arch around the balcony, turquoise cloth, lamps and flowers, and the reason
// written over it. at() counts from the middle of the apartment's floor.
const honourArch = archGeometry(3.3, 3.05, 2.75, 1.3, 0.3);
function honourHome(batch, signs, at, text) {
  const box = (key, M, color) => batch.add(key, G.box, M, color);
  batch.add('solid', honourArch, at(0, 0.1, 1.2), '#e9b440');
  for (const s of [-1, 1]) {
    // posts with a lamp on top
    batch.add('solid', G.oct, at(s * 1.62, 1.7, 1.42, 0.16, 3.4, 0.16), TEAL);
    for (const y of [0.15, 1.2, 3.3]) batch.add('solid', G.oct, at(s * 1.62, y, 1.42, 0.23, 0.14, 0.23), '#e9b440');
    box('lantern', at(s * 1.62, 3.72, 1.42, 0.28, 0.42, 0.28), '#ffd27a');
    batch.add('solid', G.cone, at(s * 1.62, 4.15, 1.42, 0.3, 0.36, 0.3), '#e9b440');
    // curtains tied to the sides
    for (let k = 0; k < 3; k++) box('solid', at(s * (1.3 - k * 0.13), 1.95 + k * 0.17, 1.0, 0.12, 1.5 - k * 0.34, 0.1, 0, 0, s * 0.1 * k), k % 2 ? '#f6ead2' : TEAL);
  }
  // little lamps on a string and a box of flowers on the rail
  for (let k = -5; k <= 5; k++) batch.add('lantern', G.sphere, at(k * 0.25, 2.42 + (k * k) * 0.012, 1.46, 0.06, 0.08, 0.06), k % 2 ? '#ffd27a' : '#8fe0d8');
  box('solid', at(0, 1.1, 1.3, 2.7, 0.2, 0.3), '#8a4b2a');
  for (let k = -6; k <= 6; k++) batch.add('solid', G.sphere, at(k * 0.2, 1.3 + (k % 2 ? 0.05 : 0), 1.32, 0.16, 0.16, 0.16), ['#5b8a3c', '#e0527a', '#f3f0e6', '#f2b632'][(k + 6) % 4]);
  // the sign over it
  box('solid', at(0, 3.52, 1.42, 3.05, 0.86, 0.12), '#e9b440');
  signs.add(text, at(0, 3.52, 1.5), 2.9, 0.725, '#0f5a54', '#ffe2a0');
}

// Where the window of the k-th apartment (from 0) of the building at pos is, numbered as in apartmentWall
export function apartmentSpot(k, pos) {
  const yaw = SIDES[Math.floor(k / BAYS) % SIDES.length];
  const out = { x: Math.sin(yaw), z: Math.cos(yaw) };
  const x = bayX(k % BAYS);
  const y = GROUND + Math.floor(k / (SIDES.length * BAYS)) * FLOOR;
  return { x: pos.x + out.x * HALF + out.z * x, z: pos.z + out.z * HALF - out.x * x, y: y + 0.9, w: 2.4, d: 2.4, h: 1.2, top: y + 3, out };
}

// A building that stands on a block of its own and is built again when its owners change.
export class Building {
  constructor(scene, materials, pos, top, size = LEN + 2) {
    this.materials = materials;
    this.group = new THREE.Group();
    this.group.position.set(pos.x, 0, pos.z);
    scene.add(this.group);
    // what a tap on the building hits
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(size, top, size).translate(0, top / 2, 0), new THREE.MeshBasicMaterial({ visible: false }));
    this.sig = null;
  }

  clear() {
    const shared = Object.values(this.materials);
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      if (o === this.hit) continue;
      o.geometry.dispose();
      if (!shared.includes(o.material)) {
        o.material.map?.dispose();
        o.material.dispose();
      }
    }
  }
}

export class Mall extends Building {
  constructor(scene, materials) {
    super(scene, materials, MALL_POS, MALL_TOP);
  }

  // apartments / shops: { number: username }, top: the billboard
  update({ apartments, shops, top }, fmt) {
    // the amounts on the billboard grow all day: draw only the billboard again, not the building
    const boardSig = JSON.stringify(top);
    const sig = JSON.stringify([apartments, shops]);
    if (sig === this.sig) {
      if (boardSig === this.boardSig) return;
      this.boardSig = boardSig;
      this.board.map.dispose();
      this.board.map = texture(drawBoard(top, fmt));
      return;
    }
    this.sig = sig;
    this.boardSig = boardSig;
    this.clear();
    this._building(apartments, shops);
    // dim enough that the letters do not glow at night
    const board = (this.board = new THREE.MeshBasicMaterial({ map: texture(drawBoard(top, fmt)), color: new THREE.Color(0.6, 0.6, 0.6) }));
    for (const side of [1, -1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.w, BOARD.h), board);
      m.position.set(0, BOARD.y, side * 0.31);
      if (side < 0) m.rotation.y = Math.PI;
      this.group.add(m);
    }
    this.group.add(this.hit);
  }

  _building(apartments, shops) {
    const batch = new Batch();
    const signs = new Signs();
    const box = (key, M, color) => batch.add(key, G.box, M, color);

    // pavement + body
    box('solid', mat(0, 0.05, 0, 20, 0.1, 20), '#e6d6b8');
    box('solid', mat(0, ROOF / 2, 0, LEN, ROOF, LEN), STONE);
    box('solid', mat(0, 0.3, 0, LEN + 0.1, 0.6, LEN + 0.1), shade(STONE, 0.75));
    box('solid', mat(0, ROOF, 0, LEN + 0.4, 0.4, LEN + 0.4), shade(STONE, 0.85));
    // corner towers with little domes
    for (const x of [-HALF, HALF])
      for (const z of [-HALF, HALF]) {
        batch.add('solid', G.oct, mat(x, (ROOF + 1.6) / 2, z, 1, ROOF + 1.6, 1, 0, Math.PI / 8), shade(STONE, 0.93));
        for (const y of [GROUND, ROOF]) batch.add('solid', G.oct, mat(x, y, z, 1.15, 0.35, 1.15, 0, Math.PI / 8), TEAL);
        batch.add('solid', G.dome, mat(x, ROOF + 1.6, z, 1.05, 1.3, 1.05), '#3aa39a');
        batch.add('gold', G.cone, mat(x, ROOF + 3.2, z, 0.1, 0.8, 0.1), GOLD);
      }

    SIDES.forEach((yaw, side) => {
      // F: origin at the foot of this wall, z pointing out to the street
      const F = mat(0, 0, 0, 1, 1, 1, 0, yaw).multiply(mat(0, 0, HALF));
      const at = (...a) => F.clone().multiply(mat(...a));
      box('solid', at(0, GROUND, 0, LEN, 0.35, 0.4), TEAL);
      for (let x = -HALF + 1.6; x < HALF - 1; x += 1.2) box('solid', at(x, ROOF + 0.65, 0, 0.65, 0.9, 0.35), shade(STONE, 0.95));

      // street level: the entrance in front, shops on the other three sides
      if (side === 0) entrance(batch, at);
      else for (let k = 0; k < BAYS; k++) {
        const n = (side - 1) * BAYS + k + 1;
        const x = bayX(k);
        const owner = shops[n];
        const col = AWNINGS[(n - 1) % AWNINGS.length];
        box('solid', at(x, 1.6, 0.04, 2.7, 3.0, 0.1), shade(WOOD, 0.7));
        box('window', at(x, 1.75, 0.1, 2.4, 2.3, 0.06), '#8f6a3c');
        box('solid', at(x, 1.75, 0.14, 0.08, 2.3, 0.04), WOOD);
        box('solid', at(x, 0.45, 0.35, 2.2, 0.7, 0.55), WOOD);
        for (let g = 0; g < 5; g++) batch.add('solid', G.cone, at(x - 0.8 + g * 0.4, 0.95, 0.35, 0.17, 0.3, 0.17), AWNINGS[(g + n) % 5]);
        box('solid', at(x, 3.0, 0.65, 2.8, 0.07, 1.4, 0.35), col);
        for (const q of [-0.9, 0, 0.9]) box('solid', at(x + q, 3.006, 0.65, 0.4, 0.075, 1.4, 0.35), '#f6ead2');
        signs.add(owner ? `محل ${ltr('@' + owner)}` : `محل ${n} · للبيع`, at(x, 3.93, 0.2), 2.2, 0.55, owner ? '#7a2e12' : '#3a2a1c', owner ? '#ffe9bd' : '#d9c6a0');
      }

      apartmentWall(batch, signs, at, side, apartments);
      // the name of the mall over the last floor
      signs.add('مجمّع مدينتنا', at(0, ROOF + 1.0, 0.35), 6.4, 1.6, '#1d4f4a', '#ffc94d');
    });

    this._garden(batch);

    // the billboard on its frame
    const { w, h, y } = BOARD;
    box('solid', mat(0, y, 0, w + 0.7, h + 0.7, 0.55), '#3a2414');
    for (const s of [-1, 1]) {
      box('gold', mat(0, y + s * (h / 2 + 0.25), 0, w + 0.9, 0.3, 0.72), GOLD);
      box('gold', mat(s * (w / 2 + 0.25), y, 0, 0.3, h + 0.7, 0.72), GOLD);
    }
    for (const x of [-5.5, 0, 5.5]) box('solid', mat(x, ROOF + 1.2, 0, 0.55, 2.4, 0.55), '#3a2e25');
    for (let k = 0; k <= 12; k++) batch.add('lantern', G.sphere, mat(-w / 2 + (k * w) / 12, y + h / 2 + 0.55, 0, 0.1, 0.1, 0.1), '#ffbe5c');

    for (const m of Object.values(batch.build(this.materials, { shadows: ['solid', 'gold'] }))) this.group.add(m);
    this.group.add(signs.build());
  }

  // The walkway to the entrance: from the garden block, over the street, between two rows of trees.
  _garden(batch) {
    const box = (key, M, color) => batch.add(key, G.box, M, color);
    const cy = GARDEN_BLOCK[1] * S - MALL_POS.z; // centre of the garden block
    const end = cy + 10;
    box('solid', mat(0, 0.03, cy, 20, 0.06, 20), '#7c9a4e');
    box('solid', mat(0, 0.06, (10 + end) / 2, 4.4, 0.12, end - 10), '#d9b98c');
    box('solid', mat(0, 0.08, (10 + end) / 2, 3.6, 0.12, end - 10), '#f0e4cc');
    for (let z = 11; z < end; z += 1.6) box('solid', mat(0, 0.1, z, 3.6, 0.1, 0.12), '#c98f62');
    const tree = (x, z, k) => {
      batch.add('solid', G.cyl, mat(x, 1.1 * k, z, 0.17 * k, 2.2 * k, 0.17 * k), '#6b4a2f');
      batch.add('solid', G.sphere, mat(x, 3.0 * k, z, 1.25 * k, 1.15 * k, 1.25 * k), '#4e7d35');
      batch.add('solid', G.sphere, mat(x + 0.4 * k, 3.7 * k, z - 0.2, 0.8 * k, 0.75 * k, 0.8 * k), '#5f9142');
    };
    for (const s of [-1, 1]) {
      for (let z = cy - 8.2, k = 0; z < end; z += 3.3, k++) {
        tree(s * 4.2, z, 0.95 + (k % 2) * 0.12);
        // tall cypresses behind
        batch.add('solid', G.cone, mat(s * 7.4, 3.1, z + 1.4, 0.95, 5.6, 0.95), k % 2 ? '#3f6b34' : '#47763a');
        batch.add('solid', G.cyl, mat(s * 7.4, 0.3, z + 1.4, 0.16, 0.6, 0.16), '#6b4a2f');
      }
      for (let z = cy - 6.5; z < end; z += 6.6) {
        box('solid', mat(s * 2.5, 1.2, z, 0.12, 2.4, 0.12), '#3a2e25');
        box('lantern', mat(s * 2.5, 2.55, z, 0.3, 0.42, 0.3), '#ffbe5c');
        batch.add('solid', G.cone, mat(s * 2.5, 2.9, z, 0.26, 0.24, 0.26), '#3a2e25');
      }
      for (const z of [cy - 1.6, cy + 5]) box('solid', mat(s * 2.7, 0.45, z, 0.6, 0.16, 1.8), '#7a4b2a');
      // clipped hedge along the block's edges
      box('solid', mat(s * 9.6, 0.45, cy, 0.6, 0.9, 19.6), '#4a7535');
      box('solid', mat(s * 6.3, 0.45, cy + 9.6, 7, 0.9, 0.6), '#4a7535');
    }
  }
}
