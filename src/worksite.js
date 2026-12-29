import * as THREE from 'three';
import { mat } from './city.js';
import { G } from './mall.js';
import { Landmark, MARBLE, WOOD, signMesh } from './landmark.js';
import { GOLD } from './signs.js';

// Something is being built in the middle of the city, around the foot of the minaret: a painted fence, scaffolding, a
// crane that moves. FAWZI (2026-12-29): after the next reel a tree with presents stands here, and people come and take
// their free outfit. Take this file out then.
const F = 7.3; // half of the fenced square; the palms of the square stand outside
const STEEL = '#e8a21c';
const PIPE = '#9aa3a8';

export class Worksite extends Landmark {
  constructor(scene, materials) {
    super(materials);
    this.solid = new THREE.Group();
    this.crane = new THREE.Group();
    scene.add(this.solid, this.crane);
    this._fence();
    this._scaffold();
    this._things();
    // the mast of the crane stands still, its arm turns
    for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) this.box(5.4 + x, 14, 5.4 + z, 0.16, 28, 0.16, STEEL);
    for (let k = 0; k < 18; k++) for (const [x, z, yaw] of [[0, 0.6, 0], [0, -0.6, 0], [0.6, 0, Math.PI / 2], [-0.6, 0, Math.PI / 2]]) {
      this.add('solid', G.box, mat(5.4 + x, 0.8 + k * 1.55, 5.4 + z, 1, 1, 1, 0, yaw).multiply(mat(0, 0, 0, 0.09, 1.95, 0.09, 0, 0, k % 2 ? 0.66 : -0.66)), STEEL);
    }
    this.box(5.4, 0.3, 5.4, 2.2, 0.6, 2.2, '#b9b2a4');
    this._add(this.solid);
    this.crane.position.set(5.4, 28, 5.4);
    this.box(0, 0.3, 0, 1.7, 0.6, 1.7, '#3a4347');
    this.box(0.95, 1.2, 0.5, 1.1, 1.5, 1.3, '#f4f1e6');
    this.box(1.1, 1.35, 1.17, 0.8, 0.8, 0.06, '#5b9fb0');
    this.box(0, 2.6, 0, 0.3, 4.6, 0.3, STEEL);
    for (const x of [-0.45, 0.45]) this.box(x, 1.1, 5.4, 0.12, 0.12, 17.4, STEEL);
    this.box(0, 1.9, 5.8, 0.12, 0.12, 16.4, STEEL);
    for (let k = 0; k < 15; k++) for (const s of [-1, 1]) this.add('solid', G.box, mat(s * 0.23, 1.5, -1.6 + k * 1.04, 0.07, 1.25, 0.07, k % 2 ? 0.75 : -0.75, 0, s * 0.5), STEEL);
    this.box(0, 0.8, -3, 1.7, 1.5, 1, '#6d7072'); // the counterweight
    this.add('solid', G.box, mat(0, 3.4, 6, 0.05, 0.05, 12.4, 0.245), '#3a4347');
    this.box(0, -4.4, 11, 0.05, 10.6, 0.05, '#3a4347');
    // what hangs on it: a big wrapped box, and nobody says what is in it
    this.box(0, -11.2, 11, 3, 2.6, 3, '#1f6d78');
    for (const yaw of [0, Math.PI / 2]) this.box(0, -11.2, 11, 0.5, 2.64, 3.04, GOLD, 'gold', yaw);
    for (const s of [-1, 1]) this.add('gold', new THREE.TorusGeometry(0.42, 0.1, 6, 18), mat(s * 0.42, -9.6, 11, 1, 1, 1, 0, 0, s * 0.5), GOLD);
    this._add(this.crane);
    this.tick(0);
  }
  tick(t) {
    this.crane.rotation.y = Math.PI / 4 + Math.sin(t * 0.12) * 0.75; // never over the minaret
  }

  cyl(x, y, z, r, h, color, key = 'solid') {
    this.add(key, G.cyl, mat(x, y, z, r, h, r), color);
  }
  _fence() {
    for (let side = 0; side < 4; side++) {
      const yaw = (side * Math.PI) / 2;
      this.turn = mat(0, 0, 0, 1, 1, 1, 0, yaw);
      const n = 16;
      const w = (F * 2) / n;
      for (let k = 0; k < n; k++) this.box(-F + (k + 0.5) * w, 1.25, F, w - 0.04, 2.3, 0.1, ['#1f6d78', '#f2e6cc', '#d99a78', '#f2e6cc'][k % 4]);
      for (const y of [0.45, 2.05]) this.box(0, y, F - 0.1, F * 2, 0.12, 0.1, WOOD);
      // yellow and black along the top
      for (let k = 0; k < 24; k++) this.box(-F + (k + 0.5) * ((F * 2) / 24), 2.52, F, (F * 2) / 24, 0.24, 0.16, k % 2 ? '#23282a' : '#f5c22b');
      for (const s of [-1, 1]) {
        this.box(s * F, 1.4, F, 0.24, 2.8, 0.24, WOOD);
        this.box(s * F, 3, F, 0.3, 0.4, 0.3, '#ff9a3c', 'lantern');
        this.add('solid', G.cone, mat(s * 4.6, 0.42, F + 0.9, 0.26, 0.8, 0.26), '#f0672a');
        this.cyl(s * 4.6, 0.48, F + 0.9, 0.17, 0.16, '#ffffff');
      }
      const board = signMesh('ورشة بناء', 4.6, 1.75, { small: 'مفاجأة قريباً', bg: '#7a2f22' });
      board.applyMatrix4(this.turn.clone().multiply(mat(0, 1.42, F + 0.09)));
      this.solid.add(board);
    }
    this.turn = null;
  }
  // pipes and planks around the foot of the minaret
  _scaffold() {
    const r = 4.3;
    for (let side = 0; side < 4; side++) {
      this.turn = mat(0, 0, 0, 1, 1, 1, 0, (side * Math.PI) / 2);
      for (const x of [-r, -r / 3, r / 3]) for (const z of [r, r + 1]) this.cyl(x, 6.2, z, 0.06, 12.4, PIPE);
      for (let k = 1; k <= 5; k++) {
        this.box(0, k * 2.2, r + 0.5, r * 2 + 2, 0.1, 1.1, k % 2 ? '#b98a55' : '#a87a48');
        this.box(0, k * 2.2 + 0.95, r + 1, r * 2 + 2, 0.06, 0.06, PIPE);
        this.add('solid', G.box, mat(((k % 3) - 1) * (r / 1.5), k * 2.2 - 1.1, r + 1, 0.06, 3.5, 0.06, 0, 0, k % 2 ? 0.9 : -0.9), PIPE);
      }
      // green cloth on part of it
      this.box(side % 2 ? -1.6 : 1.6, 7.7, r + 1.1, 5, 4.2, 0.05, '#3f7f5a');
    }
    this.turn = null;
  }
  _things() {
    this.add('solid', G.cone, mat(-6.1, 0.65, 6.1, 1.1, 1.3, 1.1), '#d9b27a');
    for (let k = 0; k < 18; k++) this.box(-6.3 + (k % 3) * 0.5, 0.2 + Math.floor(k / 9) * 0.3, -6.5 + (Math.floor(k / 3) % 3) * 0.36, 0.46, 0.26, 0.3, k % 2 ? '#b9603c' : '#a65233');
    for (let k = 0; k < 5; k++) this.box(6.2, 0.2 + k * 0.13, -5.6, 0.9, 0.1, 2.8, k % 2 ? '#c79a62' : '#b98a55');
    this.box(3, 0.1, -6.3, 1.4, 0.2, 0.8, MARBLE);
  }
}
