import { Batch } from './batch.js';
import { Signs, GOLD } from './signs.js';
import { archGeometry, mat, S } from './city.js';
import { COMPLEXES } from './economy.js';
import { Building, G, SIDES, BAYS, LEN, HALF, GROUND, CURVE, roofOf, apartmentWall, bayX, entrance, shade } from './mall.js';

// The apartment complexes: homes only, no shops. Jasmine and Olive stand on both sides of the khan, one
// street behind it; the taller Palms stands between and behind them, and Lavender, as tall as Palms, to the west of
// Jasmine, with Lemon, taller still, on its other side. The Gate Tower, the tallest of all, stands just inside the eastern gate, on
// the way to the stadium. The rest of the south-eastern corner stays free for what comes next (FAWZI: more complexes, a
// playground). All blocks are outside lots 1..100.
const LOOKS = {
  // white stone with blue, a pool on the roof
  jasmine: { block: [-1, -2], stone: '#f3ede1', trim: '#2f6aa8', sign: '#1d3f6b', shutters: ['#2f6aa8', '#5b93c7', '#234e7d'] },
  // rose stone with a garden on the roof
  olive: { block: [1, -2], stone: '#e3b48f', trim: '#5d7a3a', caps: '#6f8f45', sign: '#3d5226', shutters: ['#5d7a3a', '#8a4b2a', '#7d9450'] },
  // honey-coloured stone with the dark red of dates, and palms around a spring on the roof
  palms: { block: [0, -3], stone: '#ecd09a', trim: '#8c2f39', sign: '#5e1c27', shutters: ['#8c2f39', '#a8552f', '#6e2431'] },
  // pale stone with violet, and a field of lavender around a tent on the roof
  lavender: { block: [-2, -2], stone: '#ece3e6', trim: '#6d4a9c', sign: '#432a68', shutters: ['#6d4a9c', '#9a7cc2', '#57397f'] },
  // cream stone with lemon yellow and leaf green, and an orchard of lemon trees on the roof
  lemon: { block: [-3, -2], stone: '#f5ecd2', trim: '#dda714', sign: '#75500a', shutters: ['#dda714', '#6f9440', '#f0c93f'] },
  // sand-coloured stone with petrol blue and copper, golden belts, and a stepped crown with a spire
  gate: { block: [3, 1], stone: '#f0dcb8', trim: '#1f5566', sign: '#123845', shutters: ['#1f5566', '#b8693a', '#2f7488'], crown: 24 },
};
export const COMPLEX_BLOCKS = COMPLEXES.map((c) => LOOKS[c.key].block);
export const floorsOf = (info) => info.apartments / (SIDES.length * BAYS);
const arcade = archGeometry(3.1, GROUND - 0.2, 2.2, 2.3, 0.5, CURVE);

export class Complex extends Building {
  constructor(scene, materials, info) {
    const look = LOOKS[info.key];
    const pos = { x: look.block[0] * S, z: look.block[1] * S };
    const roof = roofOf(floorsOf(info));
    super(scene, materials, pos, roof + (look.crown || 5));
    this.roof = roof;
    this.info = info;
    this.look = look;
    this.pos = pos;
  }

  // apartments: { number: username } of the whole city
  update(apartments) {
    const { first, apartments: count } = this.info;
    const sig = JSON.stringify(Array.from({ length: count }, (_, k) => apartments[first + k] || 0));
    if (sig === this.sig) return;
    this.sig = sig;
    this.clear();
    this._building(apartments);
    this.group.add(this.hit);
  }

  _building(apartments) {
    const { stone, trim, caps, sign, shutters } = this.look;
    const floors = floorsOf(this.info);
    const ROOF = this.roof;
    const batch = new Batch();
    const signs = new Signs();
    const box = (key, M, color) => batch.add(key, G.box, M, color);

    // pavement + body
    box('solid', mat(0, 0.05, 0, 20, 0.1, 20), '#e6d6b8');
    box('solid', mat(0, ROOF / 2, 0, LEN, ROOF, LEN), stone);
    box('solid', mat(0, 0.3, 0, LEN + 0.1, 0.6, LEN + 0.1), shade(stone, 0.75));
    box('solid', mat(0, ROOF, 0, LEN + 0.4, 0.4, LEN + 0.4), shade(stone, 0.85));
    for (const x of [-HALF, HALF])
      for (const z of [-HALF, HALF]) {
        batch.add('solid', G.oct, mat(x, (ROOF + 1.2) / 2, z, 1, ROOF + 1.2, 1, 0, Math.PI / 8), shade(stone, 0.93));
        for (const y of [GROUND, ROOF]) batch.add('solid', G.oct, mat(x, y, z, 1.15, 0.35, 1.15, 0, Math.PI / 8), trim);
      }

    SIDES.forEach((yaw, side) => {
      // F: origin at the foot of this wall, z pointing out to the street
      const F = mat(0, 0, 0, 1, 1, 1, 0, yaw).multiply(mat(0, 0, HALF));
      const at = (...a) => F.clone().multiply(mat(...a));
      box('solid', at(0, GROUND, 0, LEN, 0.35, 0.4), trim);
      for (let x = -HALF + 1.6; x < HALF - 1; x += 1.2) box('solid', at(x, ROOF + 0.65, 0, 0.65, 0.9, 0.35), shade(stone, 0.95));

      // street level: the door in front, a lit arcade on the other three sides
      if (side === 0) entrance(batch, at, stone);
      else
        for (let k = 0; k < BAYS; k++) {
          const x = bayX(k);
          batch.add('solid', arcade, at(x, 0, 0.3), shade(stone, 1.03));
          box('window', at(x, 1.7, 0.06, 2.1, 3.2, 0.08), '#8f6a3c');
          for (const q of [-0.5, 0, 0.5]) box('solid', at(x + q, 1.7, 0.12, 0.07, 3.2, 0.05), trim);
          box('solid', at(x, 0.35, 0.75, 1.5, 0.5, 0.4), '#8a4b2a');
          for (const q of [-0.45, 0, 0.45]) batch.add('solid', G.sphere, at(x + q, 0.72, 0.75, 0.3, 0.28, 0.28), q ? '#5b8a3c' : '#f3ede1');
        }

      apartmentWall(batch, signs, at, side, apartments, { first: this.info.first, floors, stone, shutters });
      signs.add(this.info.ar, at(0, ROOF + 1.0, 0.35), 6.4, 1.6, sign, '#ffe2a0');
    });

    if (this.info.key === 'jasmine') this._poolTerrace(batch, stone, trim);
    else if (this.info.key === 'palms') this._oasis(batch, stone, trim);
    else if (this.info.key === 'lavender') this._lavenderField(batch, stone, trim);
    else if (this.info.key === 'lemon') this._orchard(batch, stone, trim);
    else if (this.info.key === 'gate') this._crown(batch, stone, trim);
    else this._roofGarden(batch, caps);

    for (const m of Object.values(batch.build(this.materials, { shadows: ['solid', 'gold'] }))) this.group.add(m);
    this.group.add(signs.build());
  }

  // a terrace with a pool, umbrellas, a lounge and jasmine along the edge; flat caps with a lantern on the towers
  _poolTerrace(batch, stone, trim) {
    const ROOF = this.roof;
    const box = (key, M, color) => batch.add(key, G.box, M, color);
    const y = ROOF + 0.3;
    box('solid', mat(0, y, 0, LEN - 1.6, 0.2, LEN - 1.6), '#e9d8b8');
    // the pool: a raised white rim, water, and a stripe of blue tiles
    box('solid', mat(0, y + 0.3, 1.2, 9.4, 0.5, 5.4), '#fbf7ee');
    box('solid', mat(0, y + 0.56, 1.2, 8.8, 0.06, 4.8), trim);
    box('water', mat(0, y + 0.6, 1.2, 8.3, 0.06, 4.3), '#35b5d6');
    // loungers and striped umbrellas on both sides of it
    for (const s of [-1, 1])
      for (const z of [-0.4, 2.8]) {
        batch.add('solid', G.cyl, mat(s * 6.1, y + 1.5, z, 0.07, 2.8, 0.07), '#6b4226');
        batch.add('solid', G.cone, mat(s * 6.1, y + 3.1, z, 1.45, 0.8, 1.45), trim);
        batch.add('solid', G.cone, mat(s * 6.1, y + 3.32, z, 0.95, 0.56, 0.95), '#fbf7ee');
        box('solid', mat(s * 6.1, y + 0.4, z + 1.05, 1.9, 0.18, 0.7), '#fbf7ee');
        box('solid', mat(s * 6.75, y + 0.65, z + 1.05, 0.7, 0.14, 0.7, 0, 0, s * 0.7), '#fbf7ee');
      }
    // the lounge at the back: a flat white shade on wooden posts, lamps under it
    for (const x of [-4.2, 0, 4.2]) for (const z of [-6.4, -3.4]) box('solid', mat(x, y + 1.6, z, 0.24, 3, 0.24), '#6b4226');
    box('solid', mat(0, y + 3.2, -4.9, 9.4, 0.24, 4), shade(stone, 1.03));
    box('solid', mat(0, y + 3.2, -4.9, 9.6, 0.12, 4.2), trim);
    for (const x of [-2.1, 2.1]) {
      box('lantern', mat(x, y + 2.7, -4.9, 0.34, 0.46, 0.34), '#ffbe5c');
      box('solid', mat(x, y + 0.45, -5.6, 3, 0.6, 1), trim);
    }
    // jasmine: green hedges full of white flowers
    for (const s of [-1, 1])
      for (let k = 0; k < 7; k++) {
        const z = -5.4 + k * 1.8;
        batch.add('solid', G.sphere, mat(s * 7.25, y + 0.5, z, 0.45, 0.55, 0.85), '#5b8a3c');
        for (const q of [-0.4, 0, 0.4]) batch.add('solid', G.sphere, mat(s * 7.2, y + 0.98 - Math.abs(q) * 0.3, z + q, 0.15, 0.13, 0.15), '#fffdf5');
      }
    for (const x of [-HALF, HALF])
      for (const z of [-HALF, HALF]) {
        batch.add('solid', G.oct, mat(x, ROOF + 1.35, z, 1.25, 0.3, 1.25, 0, Math.PI / 8), trim);
        box('lantern', mat(x, ROOF + 1.85, z, 0.5, 0.7, 0.5), '#ffbe5c');
        box('solid', mat(x, ROOF + 2.28, z, 0.8, 0.16, 0.8), trim);
      }
  }

  // olive trees around a wooden pergola with lanterns, and pointed caps on the corner towers
  _roofGarden(batch, cap) {
    const ROOF = this.roof;
    const box = (key, M, color) => batch.add(key, G.box, M, color);
    box('solid', mat(0, ROOF + 0.25, 0, LEN - 1.6, 0.2, LEN - 1.6), '#7c9a4e');
    box('solid', mat(0, ROOF + 0.32, 0, 7.6, 0.2, 7.6), '#e6cfa3');
    for (const x of [-3.2, 0, 3.2]) for (const z of [-3.2, 3.2]) box('solid', mat(x, ROOF + 2.2, z, 0.26, 3.8, 0.26), '#6b4226');
    for (const z of [-3.2, 3.2]) box('solid', mat(0, ROOF + 4.1, z, 7.8, 0.28, 0.3), '#6b4226');
    for (let x = -3.6; x <= 3.61; x += 0.8) box('solid', mat(x, ROOF + 4.35, 0, 0.2, 0.22, 8), '#7a4b2a');
    for (const x of [-1.8, 1.8]) for (const z of [-1.6, 1.6]) box('lantern', mat(x, ROOF + 3.7, z, 0.34, 0.46, 0.34), '#ffbe5c');
    for (const a of [-5.8, -1.9, 1.9, 5.8])
      for (const b of [-5.8, 5.8])
        for (const [x, z] of Math.abs(a) > 5 ? [[a, b]] : [[a, b], [b, a]]) {
          batch.add('solid', G.cyl, mat(x, ROOF + 1.2, z, 0.2, 2, 0.2), '#6b4a2f');
          batch.add('solid', G.sphere, mat(x, ROOF + 2.8, z, 1.3, 1.1, 1.3), '#6d8848');
          batch.add('solid', G.sphere, mat(x + 0.45, ROOF + 3.5, z - 0.25, 0.8, 0.7, 0.8), '#86a05c');
        }
    for (const x of [-HALF, HALF])
      for (const z of [-HALF, HALF]) {
        batch.add('solid', G.cone, mat(x, ROOF + 2.2, z, 1.3, 2, 1.3), cap);
        batch.add('gold', G.sphere, mat(x, ROOF + 3.3, z, 0.18, 0.18, 0.18), GOLD);
      }
  }

  // a round spring with palms full of dates around it, a striped tent on both sides, and stepped tops with
  // a lantern on the corner towers
  _oasis(batch, stone, trim) {
    const box = (key, M, color) => batch.add(key, G.box, M, color);
    const y = this.roof + 0.3;
    box('solid', mat(0, y, 0, LEN - 1.6, 0.2, LEN - 1.6), '#e3c48c');
    batch.add('solid', G.cyl, mat(0, y + 0.12, 0, 5.4, 0.12, 5.4), '#7c9a4e');
    batch.add('solid', G.cyl, mat(0, y + 0.3, 0, 3.1, 0.5, 3.1), shade(stone, 1.05));
    batch.add('water', G.cyl, mat(0, y + 0.55, 0, 2.7, 0.06, 2.7), '#35b5d6');
    for (let k = 0; k < 6; k++) {
      const a = ((k + 0.5) / 6) * Math.PI * 2;
      this._palm(batch, Math.sin(a) * 4.2, y, Math.cos(a) * 4.2, 3.6 + (k % 3) * 0.7, a);
    }
    for (const x of [-6.2, 6.2]) for (const z of [-6.2, 6.2]) this._palm(batch, x, y, z, 3, x + z);
    // the tents: a red and white cloth on four posts, cushions and a lamp under it
    for (const s of [-1, 1]) {
      const x = s * 6.4;
      for (const dx of [-0.95, 0.95]) for (const z of [-2.2, 2.2]) box('solid', mat(x + dx, y + 1.2, z, 0.14, 2.4, 0.14), '#6b4226');
      for (let k = 0; k < 7; k++) box('solid', mat(x, y + 2.45, -2.1 + k * 0.7, 2.3, 0.1, 0.7), k % 2 ? '#f6ead2' : trim);
      box('solid', mat(x, y + 0.2, 0, 2, 0.12, 4.4), shade(trim, 0.8));
      for (const z of [-1.5, 0, 1.5]) box('solid', mat(x + s * 0.55, y + 0.45, z, 0.7, 0.4, 1.2), z ? '#d9a441' : '#f6ead2');
      box('lantern', mat(x, y + 2.05, 0, 0.3, 0.42, 0.3), '#ffbe5c');
    }
    for (const x of [-HALF, HALF])
      for (const z of [-HALF, HALF]) {
        for (let k = 0; k < 3; k++) batch.add('solid', G.oct, mat(x, this.roof + 1.35 + k * 0.4, z, 1.25 - k * 0.3, 0.4, 1.25 - k * 0.3, 0, Math.PI / 8), k % 2 ? stone : trim);
        box('lantern', mat(x, this.roof + 2.7, z, 0.45, 0.65, 0.45), '#ffbe5c');
        batch.add('gold', G.cone, mat(x, this.roof + 3.25, z, 0.4, 0.45, 0.4), GOLD);
      }
  }

  // beds of lavender in rows, a pointed tent over a sitting place in the middle, and small pointed roofs with a
  // lantern under them on the corner towers
  _lavenderField(batch, stone, trim) {
    const box = (key, M, color) => batch.add(key, G.box, M, color);
    const y = this.roof + 0.3;
    box('solid', mat(0, y, 0, LEN - 1.6, 0.2, LEN - 1.6), '#e8d9c4');
    const blooms = ['#7d57b5', '#9a78cf', '#6a479f'];
    for (let row = 0; row < 8; row++) {
      const x = (row - 3.5) * 1.8;
      // the four middle rows leave room for the tent and the way to it
      const beds = Math.abs(x) < 3.5 ? [[-5.3, 3.6], [5.3, 3.6]] : [[0, 14.2]];
      for (const [z, long] of beds) {
        box('solid', mat(x, y + 0.25, z, 0.95, 0.32, long), '#8a6a45');
        box('solid', mat(x, y + 0.5, z, 0.85, 0.22, long - 0.1), '#6f8f5a');
        const n = Math.round(long / 0.6);
        for (let k = 0; k < n; k++) batch.add('solid', G.cone, mat(x + (k % 2 ? 0.18 : -0.18), y + 0.95, z + ((k + 0.5) / n - 0.5) * (long - 0.2), 0.27, 0.8, 0.27), blooms[(k + row) % 3]);
      }
    }
    // the tent: eight posts, a violet cloth with a white edge, cushions around a low table
    batch.add('solid', G.oct, mat(0, y + 0.18, 0, 3.2, 0.2, 3.2, 0, Math.PI / 8), shade(stone, 1.05));
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * Math.PI * 2;
      box('solid', mat(Math.sin(a) * 2.75, y + 1.6, Math.cos(a) * 2.75, 0.14, 2.8, 0.14), '#6b4226');
      if (k !== 0 && k !== 7) box('solid', mat(Math.sin(a) * 2.1, y + 0.5, Math.cos(a) * 2.1, 1.3, 0.42, 0.7, 0, a), k % 2 ? '#f6ead2' : '#9a78cf');
    }
    batch.add('solid', G.oct, mat(0, y + 3.05, 0, 3.15, 0.3, 3.15, 0, Math.PI / 8), '#fbf7ee');
    batch.add('solid', G.cone, mat(0, y + 4.15, 0, 3.2, 2, 3.2), trim);
    batch.add('gold', G.sphere, mat(0, y + 5.2, 0, 0.2, 0.2, 0.2), GOLD);
    batch.add('solid', G.cyl, mat(0, y + 0.5, 0, 0.7, 0.3, 0.7), '#7a4b2a');
    box('lantern', mat(0, y + 2.4, 0, 0.42, 0.58, 0.42), '#ffbe5c');
    for (const x of [-HALF, HALF])
      for (const z of [-HALF, HALF]) {
        batch.add('solid', G.oct, mat(x, this.roof + 1.35, z, 1.25, 0.3, 1.25, 0, Math.PI / 8), trim);
        box('lantern', mat(x, this.roof + 1.95, z, 0.55, 0.9, 0.55), '#ffbe5c');
        batch.add('solid', G.cone, mat(x, this.roof + 3.1, z, 1.2, 1.4, 1.2), trim);
        batch.add('gold', G.sphere, mat(x, this.roof + 3.9, z, 0.15, 0.15, 0.15), GOLD);
      }
  }

  // lemon trees full of fruit in square beds, a long table under a yellow and white cloth between them, and stepped
  // tops with a lantern on the corner towers
  _orchard(batch, stone, trim) {
    const box = (key, M, color) => batch.add(key, G.box, M, color);
    const y = this.roof + 0.3;
    box('solid', mat(0, y, 0, LEN - 1.6, 0.2, LEN - 1.6), '#dcc79c');
    for (const x of [-5.7, -2.1, 2.1, 5.7])
      for (const z of [-5.7, 5.7]) this._lemonTree(batch, x, y, z, trim, x + z);
    for (const x of [-5.7, 5.7]) this._lemonTree(batch, x, y, 0, trim, x);
    // the long table with its benches, and the cloth over it on six posts
    box('solid', mat(0, y + 0.85, 0, 5.4, 0.12, 1.1), '#8a5a32');
    for (const x of [-2.3, 2.3]) box('solid', mat(x, y + 0.45, 0, 0.16, 0.8, 0.9), '#6b4226');
    for (const z of [-1.1, 1.1]) box('solid', mat(0, y + 0.45, z, 5.2, 0.12, 0.45), '#7a4b2a');
    for (const x of [-1.6, 0, 1.6]) batch.add('solid', G.cone, mat(x, y + 1.02, 0, 0.3, 0.24, 0.3), '#f2cf2f');
    for (const x of [-3.3, 0, 3.3]) for (const z of [-2.3, 2.3]) box('solid', mat(x, y + 1.6, z, 0.16, 3.1, 0.16), '#6b4226');
    for (let k = 0; k < 9; k++) box('solid', mat(-3.2 + k * 0.8, y + 3.2, 0, 0.8, 0.1, 5), k % 2 ? '#fbf7ee' : trim);
    for (const x of [-1.7, 1.7]) box('lantern', mat(x, y + 2.75, 0, 0.34, 0.46, 0.34), '#ffbe5c');
    for (const x of [-HALF, HALF])
      for (const z of [-HALF, HALF]) {
        for (let k = 0; k < 2; k++) batch.add('solid', G.oct, mat(x, this.roof + 1.4 + k * 0.45, z, 1.3 - k * 0.35, 0.45, 1.3 - k * 0.35, 0, Math.PI / 8), k ? stone : trim);
        box('lantern', mat(x, this.roof + 2.5, z, 0.5, 0.75, 0.5), '#ffbe5c');
        box('solid', mat(x, this.roof + 2.95, z, 0.85, 0.16, 0.85), trim);
      }
  }

  // golden belts with lamps around the tower, a terrace with small trees, three square steps with lit windows, and
  // a spire with a light on top
  _crown(batch, stone, trim) {
    const box = (key, M, color) => batch.add(key, G.box, M, color);
    const ROOF = this.roof;
    for (let y = roofOf(5); y < ROOF - 1; y += roofOf(5) - GROUND)
      for (const yaw of SIDES) {
        const at = (...a) => mat(0, 0, 0, 1, 1, 1, 0, yaw).multiply(mat(0, 0, HALF)).multiply(mat(...a));
        box('gold', at(0, y + 0.1, 1.26, LEN + 1.6, 0.26, 0.12), GOLD);
        for (const x of [-HALF, HALF]) box('lantern', at(x, y + 0.75, 1.1, 0.4, 0.6, 0.4), '#ffbe5c');
      }
    const y = ROOF + 0.3;
    box('solid', mat(0, y, 0, LEN - 1.6, 0.2, LEN - 1.6), '#e3c99a');
    for (const x of [-6.4, 6.4])
      for (const z of [-6.4, -2.2, 2.2, 6.4])
        for (const [a, b] of Math.abs(z) > 5 ? [[x, z]] : [[x, z], [z, x]]) {
          box('solid', mat(a, y + 0.4, b, 1.1, 0.6, 1.1), trim);
          batch.add('solid', G.cone, mat(a, y + 1.9, b, 0.6, 2.5, 0.6), '#4f7a3a');
        }
    // each step: width, height
    let base = y;
    for (const [w, h] of [[10.4, 5.2], [7, 4.4], [4, 3.4]]) {
      box('solid', mat(0, base + h / 2, 0, w, h, w), stone);
      box('solid', mat(0, base + h, 0, w + 0.5, 0.35, w + 0.5), trim);
      box('gold', mat(0, base + h + 0.24, 0, w + 0.2, 0.14, w + 0.2), GOLD);
      const n = Math.round(w / 1.7);
      for (const yaw of SIDES)
        for (let k = 0; k < n; k++) {
          const M = (px, py, pz, ...s) => mat(0, base, 0, 1, 1, 1, 0, yaw).multiply(mat(px, py, w / 2 + pz, ...s));
          const x = (k - (n - 1) / 2) * 1.6;
          box('window', M(x, h * 0.45, 0.03, 0.85, h * 0.5, 0.1), '#ffc47a');
          batch.add('window', G.halfDisc, M(x, h * 0.7, 0.03, 0.425, 0.425, 0.1), '#ffc47a');
          box('solid', M(x, h * 0.48, 0.1, 0.07, h * 0.6, 0.05), trim);
        }
      if (w > 4)
        for (const a of [-1, 1])
          for (const b of [-1, 1]) {
            box('solid', mat((a * w) / 2, base + h + 0.7, (b * w) / 2, 0.6, 1, 0.6), stone);
            box('lantern', mat((a * w) / 2, base + h + 1.45, (b * w) / 2, 0.42, 0.55, 0.42), '#ffbe5c');
          }
      base += h + 0.3;
    }
    batch.add('solid', G.cone, mat(0, base + 1.3, 0, 2.3, 2.6, 2.3, 0, Math.PI / 4), trim);
    batch.add('gold', G.cyl, mat(0, base + 4.4, 0, 0.14, 4.6, 0.14), GOLD);
    for (const [q, r] of [[2.8, 0.42], [4.2, 0.3]]) batch.add('gold', G.sphere, mat(0, base + q, 0, r, r, r), GOLD);
    batch.add('lantern', G.sphere, mat(0, base + 6.9, 0, 0.34, 0.34, 0.34), '#ffd27a');
    for (const x of [-HALF, HALF])
      for (const z of [-HALF, HALF]) {
        for (let k = 0; k < 2; k++) batch.add('solid', G.oct, mat(x, ROOF + 1.4 + k * 0.45, z, 1.3 - k * 0.35, 0.45, 1.3 - k * 0.35, 0, Math.PI / 8), k ? stone : trim);
        box('lantern', mat(x, ROOF + 2.5, z, 0.55, 0.8, 0.55), '#ffbe5c');
        batch.add('gold', G.cone, mat(x, ROOF + 3.4, z, 0.5, 1, 0.5), GOLD);
      }
  }

  _lemonTree(batch, x, y, z, trim, turn) {
    batch.add('solid', G.box, mat(x, y + 0.4, z, 1.7, 0.6, 1.7), trim);
    batch.add('solid', G.box, mat(x, y + 0.72, z, 1.45, 0.06, 1.45), '#6b4a2f');
    batch.add('solid', G.cyl, mat(x, y + 1.4, z, 0.14, 1.4, 0.14), '#6b4a2f');
    batch.add('solid', G.sphere, mat(x, y + 2.7, z, 1.25, 1.1, 1.25), '#5d8a3a');
    for (let k = 0; k < 9; k++) {
      const a = turn + k * 2.4;
      const up = -0.55 + (k / 8) * 1.2;
      const r = Math.sqrt(1 - up * up * 0.8);
      batch.add('solid', G.box, mat(x + Math.sin(a) * r * 1.25, y + 2.7 + up * 1.1, z + Math.cos(a) * r * 1.25, 0.26, 0.32, 0.26, 0.6, a, 0.5), '#f7d62e');
    }
  }

  _palm(batch, x, y, z, height, turn) {
    for (let k = 0; k < 4; k++) batch.add('solid', G.cyl, mat(x, y + ((k + 0.5) * height) / 4, z, 0.2 - k * 0.02, height / 4 + 0.04, 0.2 - k * 0.02), k % 2 ? '#8a6a45' : '#7a5c3b');
    const top = mat(x, y + height, z);
    for (let k = 0; k < 8; k++) {
      const F = top.clone().multiply(mat(0, 0, 0, 1, 1, 1, 0, turn + (k / 8) * Math.PI * 2)).multiply(mat(0, 0, 0, 1, 1, 1, k % 2 ? 0.55 : 0.25));
      batch.add('solid', G.box, F.multiply(mat(0, 0, 0.95, 0.42, 0.06, 1.9)), k % 2 ? '#4f7a3a' : '#5d8c42');
      if (k % 2) batch.add('solid', G.sphere, top.clone().multiply(mat(Math.sin(k) * 0.3, -0.35, Math.cos(k) * 0.3, 0.16, 0.26, 0.16)), '#8c3b1f');
    }
  }
}
