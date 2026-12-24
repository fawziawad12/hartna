import * as THREE from 'three';
import { Batch } from './batch.js';
import { Signs, GOLD, ltr } from './signs.js';
import { mat, S } from './city.js';
import { Building, G, shade } from './mall.js';

// The stall market (سوق البسطات): four blocks in the corner across the city from the mall, with rings
// of stalls around one lamp mast. Every stall anybody buys stands here, whether they live in a house
// or an apartment. The two streets between the blocks are its lanes, so residents walk through it.
export const BAZAAR_BLOCKS = [[-3, 1], [-2, 1], [-3, 2], [-2, 2]];
export const BAZAAR_POS = { x: -2.5 * S, z: 1.5 * S };
const SIZE = 46; // four blocks and the streets between them
const MAST = 13;

// ---- The places ---------------------------------------------------------------
// [radius, 1 = faces outwards / -1 = faces the middle]; two rings stand back to back, then a walkway
const RINGS = [[7.5, -1], [9.4, 1], [14.1, -1], [16, 1], [20.7, -1], [22.5, 1], [27.3, -1]];
const PITCH = 2.75;
const LANE = 4.7; // from the middle of a lane to the middle of the first stall beside it
const EDGE = 21.9;

// Place n is PLACES[n - 1]. Places are taken from the middle outwards, in the order people buy.
export const PLACES = RINGS.flatMap(([r, face]) => {
  const lo = Math.max(Math.asin(LANE / r), r > EDGE + 1 ? Math.acos(EDGE / r) : 0);
  const n = Math.floor(((Math.PI / 2 - 2 * lo) * r) / PITCH) + 1;
  const ring = [];
  for (let k = 0; k < n; k++)
    for (let q = 0; q < 4; q++) {
      const a = (q * Math.PI) / 2 + (n > 1 ? lo + (k * (Math.PI / 2 - 2 * lo)) / (n - 1) : Math.PI / 4);
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
      ring.push({ x, z, yaw: Math.atan2(face * x, face * z), a });
    }
  // number each ring around the circle, so neighbours have numbers in a row
  return ring.sort((p, q) => p.a - q.a);
});

// ---- What the stalls sell --------------------------------------------------------
const lump = new THREE.IcosahedronGeometry(1, 0);
const ball = new THREE.IcosahedronGeometry(1, 1);
const cone = new THREE.ConeGeometry(1, 1, 8);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 8);
const tub = new THREE.CylinderGeometry(1, 0.78, 1, 8);
const ringGeo = new THREE.TorusGeometry(1, 0.34, 5, 9);
const disc = new THREE.CylinderGeometry(1, 1, 1, 56);
const arc = new THREE.CylinderGeometry(1, 1, 1, 8, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI / 2);
const jar = new THREE.LatheGeometry([[0, 0], [0.55, 0], [1, 0.8], [0.8, 1.5], [0.38, 1.9], [0.55, 2.2]].map(([x, y]) => new THREE.Vector2(x, y)), 8);

const FABRIC = ['#c0392b', '#2e86ab', '#e67e22', '#27ae60', '#8e44ad', '#e0a81c', '#b03a5b', '#2f8f86'];
const CREAM = '#f6ead2';
const WOOD = ['#7a4b2a', '#6b4226', '#8a5a34'];
const TOP = 0.92; // height of the counter

// three slanted crates of round things
const crates = (p, colors, size = 0.13) =>
  colors.forEach((c, i) => {
    const x = (i - 1) * 0.76;
    p('solid', G.box, [x, TOP + 0.12, 0.2, 0.7, 0.2, 0.95, 0.22], '#a9763f');
    for (let k = 0; k < 6; k++) p('solid', lump, [x + ((k % 2) - 0.5) * 0.3, TOP + 0.3 - Math.floor(k / 2) * 0.065, -0.1 + Math.floor(k / 2) * 0.3, size, size, size, k, k], c);
  });
// pots, sacks or barrels standing in a row, with a heap in each
const heaps = (p, colors, tubColor, geo = cone, h = 0.3) =>
  colors.forEach((c, i) => {
    const x = (i - (colors.length - 1) / 2) * (2.2 / colors.length);
    p('solid', tub, [x, TOP + 0.14, 0.25, 0.24, 0.28, 0.24], tubColor);
    p('solid', geo, [x, TOP + 0.26 + (geo === cone ? h / 2 : 0), 0.25, 0.21, h, 0.21], c);
  });

// p(material, geometry, [x, y, z, scale..., rotation...], color); x along the counter, z to the front
const KINDS = [
  { ar: 'خضرة', goods: (p) => crates(p, ['#c8321f', '#4f8f3a', '#e8872b']) },
  { ar: 'قهوة', goods: (p) => {
    p('solid', G.box, [0, TOP + 0.05, 0.2, 2, 0.08, 0.9], '#3a2414');
    for (const x of [-0.7, 0, 0.7]) {
      p('gold', cone, [x, TOP + 0.36, 0.05, 0.22, 0.56, 0.22], GOLD);
      p('gold', lump, [x, TOP + 0.62, 0.05, 0.11, 0.13, 0.11], GOLD);
      p('gold', cone, [x + 0.24, TOP + 0.42, 0.05, 0.06, 0.34, 0.06, 0, 0, -0.9], GOLD);
      for (const q of [-0.14, 0.14]) p('solid', tub, [x + q, TOP + 0.16, 0.5, 0.08, 0.14, 0.08], '#fbf7ee');
    }
  } },
  { ar: 'سجاد', goods: (p) => {
    ['#a3282a', '#23566f', '#b5742a'].forEach((c, i) => {
      const x = (i - 1) * 0.78;
      p('solid', G.box, [x, 0.72, 0.86, 0.7, 1.3, 0.05], c);
      p('solid', G.box, [x, 0.72, 0.89, 0.46, 1.0, 0.03], CREAM);
      p('solid', G.box, [x, 0.72, 0.91, 0.3, 0.3, 0.03, 0, 0, Math.PI / 4], c);
      p('solid', cyl, [0, TOP + 0.2 + (i === 1 ? 0.28 : 0), (i - 1) * 0.3, 0.17, 2.1, 0.17, 0, 0, Math.PI / 2], c);
    });
  } },
  { ar: 'فواكه', goods: (p) => crates(p, ['#f08a1d', '#d22f2f', '#f2cb3a'], 0.15) },
  { ar: 'فوانيس', goods: (p) => {
    ['#ff7b54', '#ffd166', '#4fd1c5', '#c77dff', '#ff9f43'].forEach((c, i) => {
      const x = (i - 2) * 0.46;
      p('lantern', G.box, [x, 1.72 - (i % 2) * 0.18, 0.78, 0.2, 0.3, 0.2], c);
      p('gold', cone, [x, 1.96 - (i % 2) * 0.18, 0.78, 0.18, 0.18, 0.18], GOLD);
      if (i % 2 === 0) p('lantern', G.oct, [x, TOP + 0.22, 0.2, 0.16, 0.36, 0.16], c), p('gold', cone, [x, TOP + 0.5, 0.2, 0.2, 0.22, 0.2], GOLD);
    });
  } },
  { ar: 'كعك', goods: (p) => {
    p('solid', G.box, [0, TOP + 0.06, 0.25, 2.1, 0.08, 0.95, 0.12], '#a9763f');
    for (let k = 0; k < 8; k++) p('solid', ringGeo, [-0.78 + (k % 4) * 0.52, TOP + 0.17 - (k > 3 ? 0.06 : 0), k > 3 ? 0.5 : 0.02, 0.17, 0.17, 0.2, Math.PI / 2 + 0.12], k % 3 ? '#c98238' : '#b06a28');
  } },
  { ar: 'بهارات', goods: (p) => (heaps(p, ['#c0392b', '#e8b31c', '#7a4a22', '#6a8d2f'], '#d9c3a0', cone, 0.36), heaps((k, g, a, c) => p(k, g, [a[0], a[1] - TOP, 1.05, ...a.slice(3)], c), ['#d35400', '#8d5524', '#f1c40f'], '#cdb08a')) },
  { ar: 'ورد', goods: (p) => {
    ['#d6336c', '#f2c14e', '#ffffff', '#8e5bd0', '#e8590c'].forEach((c, i) => {
      const x = (i - 2) * 0.46;
      p('solid', tub, [x, TOP + 0.15, i % 2 ? 0.45 : 0.05, 0.18, 0.32, 0.18], '#6f8fa0');
      p('solid', lump, [x, TOP + 0.42, i % 2 ? 0.45 : 0.05, 0.24, 0.18, 0.24], '#4e8238');
      for (const [a, b, h] of [[-0.12, 0.06, 0.53], [0.12, 0.08, 0.55], [0, -0.1, 0.62]]) p('solid', lump, [x + a, TOP + h, (i % 2 ? 0.45 : 0.05) + b, 0.11, 0.1, 0.11, i, a * 9], c);
    });
  } },
  { ar: 'كتب', goods: (p) => {
    const c = ['#8b2f2f', '#234e7d', '#5d7a3a', '#c98a2b', '#5b3a6b', '#2f8f86'];
    for (let k = 0; k < 12; k++) p('solid', G.box, [-0.95 + k * 0.173, TOP + 0.24 + (k % 3) * 0.03, -0.05, 0.14, 0.42 + (k % 3) * 0.06, 0.34], c[(k * 5) % 6]);
    for (let k = 0; k < 9; k++) p('solid', G.box, [-0.7 + (k % 3) * 0.7, TOP + 0.08 + Math.floor(k / 3) * 0.1, 0.5, 0.46, 0.09, 0.34, 0, k * 0.4], c[(k * 7 + 1) % 6]);
  } },
  { ar: 'بطيخ', goods: (p) => {
    for (const [x, y, z] of [[-0.75, 0, 0], [-0.25, 0, 0.05], [0.25, 0, 0], [-0.5, 0.36, 0.02], [0, 0.36, 0.02]]) p('solid', ball, [x, TOP + 0.24 + y, z, 0.26, 0.25, 0.26], '#2f7a35');
    for (const x of [-0.6, 0.05, 0.7]) p('solid', cyl, [x, TOP + 0.18, 0.55, 0.25, 0.1, 0.25, 0.9], '#3d8b3f'), p('solid', cyl, [x, TOP + 0.2, 0.575, 0.21, 0.1, 0.21, 0.9], '#e0393e');
    p('solid', ball, [0.8, TOP + 0.24, 0, 0.26, 0.25, 0.26], '#7fb24a');
  } },
  { ar: 'أواعي', goods: (p) => {
    p('solid', G.box, [0, 1.95, 0.72, 2.3, 0.05, 0.05], '#3a2e25');
    ['#2f6b5a', '#f4f1ea', '#b5523b', '#1f3a5f', '#d4a94a'].forEach((c, i) => {
      const x = (i - 2) * 0.46;
      p('solid', G.box, [x, 1.5, 0.72, 0.3, 0.72, 0.08], c);
      p('solid', G.box, [x, 1.74, 0.72, 0.44, 0.18, 0.08], c);
      p('solid', G.box, [x, TOP + 0.1, 0.15, 0.38, 0.18, 0.5], c);
    });
  } },
  { ar: 'عصير', goods: (p) => {
    ['#f08a1d', '#c2185b', '#f2d13a', '#6aa339'].forEach((c, i) => {
      const x = (i - 1.5) * 0.54;
      p('solid', cyl, [x, TOP + 0.32, 0, 0.19, 0.56, 0.19], c);
      p('solid', cyl, [x, TOP + 0.63, 0, 0.2, 0.07, 0.2], '#fbf7ee');
      for (const q of [-0.12, 0.12]) p('solid', tub, [x + q, TOP + 0.13, 0.5, 0.08, 0.22, 0.08], c);
    });
  } },
  { ar: 'فخار', goods: (p) => {
    [['#b5633a', 0.26], ['#c98455', 0.2], ['#2f8f86', 0.24], ['#9c4f2c', 0.18]].forEach(([c, s], i) => p('solid', jar, [(i - 1.5) * 0.55, TOP + 0.03, 0.1, s, s * 1.15, s], c));
    for (const [x, s, c] of [[-0.85, 0.32, '#a8572f'], [0.85, 0.36, '#c07a4a']]) p('solid', jar, [x, 0.06, 1.15, s, s, s], c);
  } },
  { ar: 'كنافة', goods: (p) => {
    for (const x of [-0.58, 0.58]) {
      p('gold', G.cyl, [x, TOP + 0.08, 0.2, 0.52, 0.08, 0.52], GOLD);
      p('solid', G.cyl, [x, TOP + 0.13, 0.2, 0.46, 0.08, 0.46], '#e8791c');
      for (let k = 0; k < 4; k++) p('solid', lump, [x + Math.cos(k * 1.57) * 0.22, TOP + 0.19, 0.2 + Math.sin(k * 1.57) * 0.22, 0.07, 0.04, 0.07], '#7fa33c');
    }
  } },
  { ar: 'ألعاب', goods: (p) => {
    [['#e63946', -0.85, 2.95], ['#ffd166', -1.1, 3.35], ['#3a86ff', -0.72, 3.6]].forEach(([c, x, y]) => {
      p('solid', ball, [x, y, 0.95, 0.24, 0.29, 0.24], c);
      p('solid', G.box, [(x - 0.9) / 2, (TOP + y) / 2, 0.95, 0.02, y - TOP - 0.2, 0.02, 0, 0, (-0.9 - x) * 0.4], '#fbf7ee');
    });
    ['#e63946', '#3a86ff', '#2a9d8f', '#ffd166'].forEach((c, i) => {
      p('solid', G.box, [(i - 1.5) * 0.52, TOP + 0.17, 0.05, 0.3, 0.3, 0.3, 0, i], c);
      p('solid', ball, [(i - 1.5) * 0.52, TOP + 0.17, 0.52, 0.15, 0.15, 0.15], ['#ffd166', '#e63946', '#f4f1ea', '#8e44ad'][i]);
    });
  } },
  { ar: 'زيتون', goods: (p) => (heaps(p, ['#6b7d2a', '#2e2430', '#8a9a3c', '#a33a2a'], '#8a5a34', lump, 0.12), [-0.8, 0, 0.8].forEach((x) => p('gold', cyl, [x, TOP + 0.24, -0.25, 0.12, 0.46, 0.12], '#c9a227'))) },
];
export const kindOf = (n) => KINDS[(n * 7) % KINDS.length].ar;

// ---- Roofs: five ways to build a stall ------------------------------------------------
const posts = (p, wood, front, back) => {
  for (const x of [-1.15, 1.15]) {
    p('solid', G.box, [x, back / 2, -0.7, 0.09, back, 0.09], wood);
    p('solid', G.box, [x, front / 2, 0.8, 0.09, front, 0.09], wood);
  }
};
const ROOFS = [
  // striped awning, sloping to the front
  (p, c, wood) => {
    posts(p, wood, 2.2, 2.65);
    for (let k = 0; k < 5; k++) p('solid', G.box, [(k - 2) * 0.5, 2.44, 0.1, 0.5, 0.06, 2.05, 0.28], k % 2 ? CREAM : c);
    for (let k = 0; k < 5; k++) p('solid', G.box, [(k - 2) * 0.5, 2.05, 1.08, 0.5, 0.26, 0.04], k % 2 ? CREAM : c);
  },
  // a tent with two slopes
  (p, c, wood) => {
    posts(p, wood, 2.15, 2.15);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) p('solid', G.box, [s * 0.64, 2.48, (k - 1) * 0.64 + 0.05, 1.45, 0.06, 0.64, 0, 0, -s * 0.5], k === 1 ? CREAM : c);
    p('gold', lump, [0, 2.9, 0.98, 0.09, 0.09, 0.09], GOLD);
  },
  // a big round umbrella
  (p, c, wood) => {
    p('solid', cyl, [0, 1.4, -0.45, 0.06, 2.8, 0.06], wood);
    p('solid', G.oct, [0, 2.32, 0.05, 1.5, 0.12, 1.35], CREAM);
    p('solid', cone, [0, 2.68, 0.05, 1.5, 0.62, 1.35], c);
    p('solid', cone, [0, 2.83, 0.05, 0.85, 0.36, 0.77], CREAM);
    p('gold', lump, [0, 3.05, 0.05, 0.09, 0.12, 0.09], GOLD);
  },
  // a cart on wheels with a round cover
  (p, c, wood) => {
    posts(p, wood, 2.05, 2.05);
    p('solid', arc, [0, 2.02, 0.05, 1.22, 0.75, 1.75], c);
    for (const z of [-0.55, 0.65]) p('solid', arc, [0, 2.03, z, 1.25, 0.78, 0.22], CREAM);
    for (const x of [-0.75, 0.75]) p('solid', G.cyl, [x, 0.42, 0.86, 0.42, 0.08, 0.42, Math.PI / 2], '#3a2e25'), p('gold', cyl, [x, 0.42, 0.91, 0.12, 0.06, 0.12, Math.PI / 2], GOLD);
  },
  // a wooden pergola with a cloth thrown over it
  (p, c, wood) => {
    posts(p, wood, 2.4, 2.4);
    for (let k = 0; k < 6; k++) p('solid', G.box, [(k - 2.5) * 0.46, 2.45, 0.05, 0.12, 0.1, 2], shade(wood, 1.35));
    p('solid', G.box, [0, 2.54, 0.05, 1.5, 0.05, 2.1], c);
    p('solid', G.box, [0, 2.36, 1.1, 1.5, 0.38, 0.05], c);
    for (const x of [-0.5, 0.5]) p('solid', G.box, [x, 2.36, 1.12, 0.16, 0.38, 0.05], CREAM);
  },
];

export class Bazaar extends Building {
  constructor(scene, materials) {
    super(scene, materials, BAZAAR_POS, 3, SIZE);
  }

  // stalls = [{ username, color }] in the order they were bought; stall k stands on place k + 1
  update(stalls) {
    const sig = JSON.stringify(stalls.map((s) => s.username));
    if (sig === this.sig) return;
    this.sig = sig;
    this.clear();
    const batch = new Batch();
    const signs = new Signs();
    this._ground(batch, signs);
    PLACES.forEach((place, k) => this._stall(batch, signs, place, k + 1, stalls[k]));
    for (const m of Object.values(batch.build(this.materials, { shadows: ['solid', 'gold'] }))) this.group.add(m);
    this.group.add(signs.build(), this.hit);
  }

  _stall(batch, signs, place, n, owner) {
    const F = mat(place.x, 0, place.z, 1, 1, 1, 0, place.yaw);
    const p = (key, geo, at, color) => batch.add(key, geo, F.clone().multiply(mat(...at)), color);
    const wood = WOOD[n % WOOD.length];
    const roof = n % ROOFS.length;
    // the counter, open in front of the wheels when it is a cart
    p('solid', G.box, [0, 0.55, 0, 2.3, 0.6, 1.3], wood);
    p('solid', G.box, [0, TOP - 0.03, 0.12, 2.4, 0.07, 1.6], shade(wood, 1.35));
    KINDS[(n * 7) % KINDS.length].goods(p);
    ROOFS[roof](p, owner ? owner.color : FABRIC[(n * 3) % FABRIC.length], wood);
    // the sign leans back, so it reads from above too
    const at = F.clone().multiply(mat(0, 2.62, 1.2, 1, 1, 1, -0.4));
    if (owner) {
      signs.add(ltr(`@${owner.username}`), at, 2.5, 0.62, '#7a2e12', '#ffe9bd');
      // somebody works here: lanterns on both sides and a flag in their colour
      for (const x of [-1.2, 1.2]) p('lantern', G.box, [x, 1.9, 1.05, 0.2, 0.3, 0.2], '#ffbe5c');
      p('gold', cyl, [-1.2, 3, -0.8, 0.04, 2.4, 0.04], GOLD);
      p('solid', G.box, [-0.75, 3.85, -0.8, 0.9, 0.55, 0.04], owner.color);
    } else signs.add(`${kindOf(n)} · للبيع`, at, 1.8, 0.45, '#cdb68c', '#5a4020');
  }

  _ground(batch, signs) {
    const box = (key, M, color) => batch.add(key, G.box, M, color);
    box('solid', mat(0, 0.01, 0, SIZE, 0.04, SIZE), '#d9bf94');
    [[19.6, '#eadfc6'], [17.1, '#cda77a'], [13, '#eadfc6'], [10.5, '#cda77a'], [6.4, '#eadfc6']].forEach(([r, c], k) => batch.add('solid', disc, mat(0, 0.03 + k * 0.02, 0, r, 0.04, r), c));
    for (const yaw of [0, Math.PI / 2]) box('solid', mat(0, 0.13, 0, 4.6, 0.04, SIZE, 0, yaw), '#f0e4cc');
    batch.add('solid', G.oct, mat(0, 0.15, 0, 3.4, 0.06, 3.4, 0, Math.PI / 8), '#c98f62');
    batch.add('solid', G.oct, mat(0, 0.17, 0, 2.8, 0.06, 2.8, 0, Math.PI / 8), '#f6ecd8');

    // the mast in the middle, with lights and little flags to the gates and the corners
    batch.add('solid', G.cyl, mat(0, MAST / 2, 0, 0.17, MAST, 0.17), '#5a3820');
    batch.add('gold', G.sphere, mat(0, MAST + 0.2, 0, 0.4, 0.4, 0.4), GOLD);
    for (const [y, s] of [[MAST - 1.3, 1.1], [MAST - 2.9, 0.8]]) {
      batch.add('gold', G.cone, mat(0, y + s * 0.95, 0, s * 0.8, s * 0.6, s * 0.8), GOLD);
      batch.add('lantern', G.oct, mat(0, y, 0, s * 0.62, s * 1.3, s * 0.62), '#8a5a24');
    }
    const E = SIZE / 2;
    const ends = [];
    for (let q = 0; q < 4; q++) {
      const Q = mat(0, 0, 0, 1, 1, 1, 0, (q * Math.PI) / 2);
      const at = (...a) => Q.clone().multiply(mat(...a));
      // the gate over the lane, its name on both faces
      for (const s of [-1, 1]) {
        box('solid', at(s * 3.5, 2.9, E - 0.6, 0.5, 5.8, 0.5), '#6b4226');
        box('solid', at(s * 3.5, 0.4, E - 0.6, 0.85, 0.8, 0.85), '#e4cfa6');
        box('lantern', at(s * 3.5, 6.15, E - 0.6, 0.4, 0.55, 0.4), '#ffbe5c');
        batch.add('solid', G.cone, at(s * 3.5, 6.6, E - 0.6, 0.4, 0.4, 0.4), '#3a2e25');
        ends.push(new THREE.Vector3(s * 3.5, 6.2, E - 0.6).applyMatrix4(Q));
      }
      box('solid', at(0, 5.0, E - 0.6, 7.4, 1.7, 0.3), '#6b4226');
      for (const y of [4.1, 5.9]) box('gold', at(0, y, E - 0.6, 7.6, 0.14, 0.42), GOLD);
      for (const s of [-1, 1]) signs.add('سوق البسطات', at(0, 5.0, E - 0.6 + s * 0.17, 1, 1, 1, 0, s < 0 ? Math.PI : 0), 6, 1.5, '#1d4f4a', '#ffc94d');
      // lamp posts at the crossing, a tree and a light pole in the corner
      box('solid', at(4.1, 1.5, 4.1, 0.14, 3, 0.14), '#3a2e25');
      box('lantern', at(4.1, 3.2, 4.1, 0.36, 0.48, 0.36), '#ffbe5c');
      batch.add('solid', G.cone, at(4.1, 3.6, 4.1, 0.3, 0.3, 0.3), '#3a2e25');
      box('solid', at(22.3, 3.4, 22.3, 0.2, 6.8, 0.2), '#5a3820');
      ends.push(new THREE.Vector3(22.3, 6.8, 22.3).applyMatrix4(Q));
    }
    const top = new THREE.Vector3(0, MAST - 0.4, 0);
    const bulbs = ['#ffd27a', '#ff8f6b', '#ffe8a8', '#9fe0ff'];
    for (const end of ends) {
      const n = Math.round(end.length() / 1.3);
      for (let k = 1; k < n; k++) {
        const v = top.clone().lerp(end, k / n);
        v.y -= Math.sin((k / n) * Math.PI) * 1.6;
        if (k % 2) batch.add('lantern', lump, mat(v.x, v.y, v.z, 0.12, 0.12, 0.12), shade(bulbs[(k >> 1) % 4], 0.45));
        else batch.add('solid', G.cone, mat(v.x, v.y - 0.2, v.z, 0.2, 0.5, 0.03, Math.PI, Math.atan2(end.z, -end.x)), FABRIC[(k >> 1) % FABRIC.length]);
      }
    }
  }
}
