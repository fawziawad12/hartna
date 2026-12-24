import { Batch } from './batch.js';
import { Signs, GOLD } from './signs.js';
import { archGeometry, mat, S } from './city.js';
import { COMPLEXES } from './economy.js';
import { Building, G, SIDES, BAYS, LEN, HALF, GROUND, ROOF, apartmentWall, bayX, entrance, shade } from './mall.js';

// The two apartment complexes: 100 apartments each and no shops. They stand on both sides of the
// khan, one street behind it, and look over the square. Both blocks are outside lots 1..100.
const LOOKS = {
  // white stone with blue domes
  jasmine: { block: [-1, -2], stone: '#f3ede1', trim: '#2f6aa8', dome: '#3b82c4', sign: '#1d3f6b', shutters: ['#2f6aa8', '#5b93c7', '#234e7d'] },
  // rose stone with a garden on the roof
  olive: { block: [1, -2], stone: '#e3b48f', trim: '#5d7a3a', dome: '#6f8f45', sign: '#3d5226', shutters: ['#5d7a3a', '#8a4b2a', '#7d9450'] },
};
export const COMPLEX_BLOCKS = COMPLEXES.map((c) => LOOKS[c.key].block);
export const COMPLEX_TOP = ROOF + 10;
const arcade = archGeometry(3.1, GROUND - 0.2, 2.2, 2.3, 0.5);

export class Complex extends Building {
  constructor(scene, materials, info) {
    const look = LOOKS[info.key];
    const pos = { x: look.block[0] * S, z: look.block[1] * S };
    super(scene, materials, pos, COMPLEX_TOP);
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
    const { stone, trim, dome, sign, shutters } = this.look;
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

      apartmentWall(batch, signs, at, side, apartments, { first: this.info.first, stone, shutters });
      signs.add(this.info.ar, at(0, ROOF + 1.0, 0.35), 6.4, 1.6, sign, '#ffe2a0');
    });

    if (this.info.key === 'jasmine') this._domes(batch, stone, trim, dome);
    else this._roofGarden(batch, dome);

    for (const m of Object.values(batch.build(this.materials, { shadows: ['solid', 'gold'] }))) this.group.add(m);
    this.group.add(signs.build());
  }

  // one great dome on a drum with lit windows, and a small dome on every corner tower
  _domes(batch, stone, trim, dome) {
    batch.add('solid', G.oct, mat(0, ROOF + 1.5, 0, 5.4, 3, 5.4, 0, Math.PI / 8), shade(stone, 1.02));
    batch.add('solid', G.oct, mat(0, ROOF + 3, 0, 5.7, 0.4, 5.7, 0, Math.PI / 8), trim);
    for (let k = 0; k < 8; k++) {
      const F = mat(0, ROOF, 0, 1, 1, 1, 0, (k * Math.PI) / 4).multiply(mat(0, 0, 5.0));
      batch.add('window', G.box, F.clone().multiply(mat(0, 1.4, 0, 1.2, 1.4, 0.14)), '#ffc47a');
      batch.add('window', G.halfDisc, F.clone().multiply(mat(0, 2.1, 0, 0.6, 0.55, 0.14)), '#ffc47a');
    }
    batch.add('solid', G.dome, mat(0, ROOF + 3.1, 0, 5.2, 5.2, 5.2), dome);
    batch.add('gold', G.cyl, mat(0, ROOF + 8.8, 0, 0.12, 1.4, 0.12), GOLD);
    batch.add('gold', G.sphere, mat(0, ROOF + 9.4, 0, 0.35, 0.35, 0.35), GOLD);
    for (const x of [-HALF, HALF])
      for (const z of [-HALF, HALF]) {
        batch.add('solid', G.dome, mat(x, ROOF + 1.2, z, 1.05, 1.3, 1.05), dome);
        batch.add('gold', G.cone, mat(x, ROOF + 2.8, z, 0.1, 0.8, 0.1), GOLD);
      }
  }

  // olive trees around a wooden pergola with lanterns, and pointed caps on the corner towers
  _roofGarden(batch, cap) {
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
}
