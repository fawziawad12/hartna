import * as THREE from 'three';
import { mat } from './city.js';
import { G } from './mall.js';
import { Landmark, signMesh } from './landmark.js';

const GOLD = '#f6bd3a'; // ribbon: painted, since real gold looks brown in the shade

// Something is being built in the middle of the city, around the foot of the minaret, and it hints at what:
// a huge wrapped present stands there, open at the top. Until the day of the gifts, scaffolding and a crane that moves rise out of it, with
// more presents around it. On that day (setOpen) the works are gone, light comes out of the present, and people walk up to it
// for their gift (gift.js).
const F = 7.3; // half of the present; the palms of the square stand outside
const H = 9.6; // how high it is
const RED = '#c4242f';
const CREAM = '#f7ead0';
const STEEL = '#e8a21c';
const PIPE = '#9aa3a8';

export class Worksite extends Landmark {
  constructor(scene, materials) {
    super(materials);
    this.solid = new THREE.Group();
    this.works = new THREE.Group(); // only while it is being built
    this.party = new THREE.Group(); // only while it is open
    this.boards = [];
    this.crane = new THREE.Group();
    scene.add(this.solid, this.works, this.crane, this.party);
    this._present();
    this._small();
    this._add(this.solid);
    this._scaffold();
    // the mast of the crane stands still, its arm turns
    for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) this.box(5.4 + x, 14, 5.4 + z, 0.16, 28, 0.16, STEEL);
    for (let k = 0; k < 18; k++) for (const [x, z, yaw] of [[0, 0.6, 0], [0, -0.6, 0], [0.6, 0, Math.PI / 2], [-0.6, 0, Math.PI / 2]]) {
      this.add('solid', G.box, mat(5.4 + x, 0.8 + k * 1.55, 5.4 + z, 1, 1, 1, 0, yaw).multiply(mat(0, 0, 0, 0.09, 1.95, 0.09, 0, 0, k % 2 ? 0.66 : -0.66)), STEEL);
    }
    this.box(5.4, 0.3, 5.4, 2.2, 0.6, 2.2, '#b9b2a4');
    this._add(this.works);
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
    for (const yaw of [0, Math.PI / 2]) this.box(0, -11.2, 11, 0.5, 2.64, 3.04, GOLD, 'solid', yaw);
    for (const s of [-1, 1]) this.add('solid', new THREE.TorusGeometry(0.42, 0.1, 6, 18), mat(s * 0.42, -9.6, 11, 1, 1, 1, 0, 0, s * 0.5), GOLD);
    this._add(this.crane);
    this._party();
    this.setOpen(false);
    this.tick(0);
  }
  setOpen(open) {
    if (this.open === open) return;
    this.open = open;
    this.works.visible = this.crane.visible = !open;
    this.party.visible = open;
    for (const [building, gifts] of this.boards) (building.visible = !open), (gifts.visible = open);
  }
  // how near somebody stands to the present: metres from its wall
  distance(x, z) {
    return Math.max(Math.abs(x), Math.abs(z)) - F;
  }
  tick(t) {
    if (this.open) {
      this.stars.rotation.y = t * 0.25;
      this.stars.position.y = Math.sin(t * 1.2) * 0.5;
      this.light.material.opacity = 0.2 + Math.sin(t * 1.7) * 0.05;
      return;
    }
    this.crane.rotation.y = Math.PI / 4 + Math.sin(t * 0.12) * 0.75; // never over the minaret
  }

  cyl(x, y, z, r, h, color, key = 'solid') {
    this.add(key, G.cyl, mat(x, y, z, r, h, r), color);
  }
  // a bow of gold ribbon on a wall that looks to +z (or, lying, on a lid)
  _bow(m, r) {
    for (const s of [-1, 1]) {
      this.add('solid', new THREE.TorusGeometry(r, r * 0.27, 8, 24), m.clone().multiply(mat(s * r * 1.15, r * 0.35, r * 0.3, 1.15, 0.78, 1.6, 0, s * -0.35, s * 0.45)), GOLD);
      this.add('solid', G.box, m.clone().multiply(mat(s * r * 0.75, -r * 1.15, r * 0.12, r * 0.5, r * 2, r * 0.1, 0, 0, s * 0.5)), GOLD);
    }
    this.add('solid', G.box, m.clone().multiply(mat(0, 0, r * 0.35, r * 0.75, r * 0.75, r * 0.7)), GOLD);
  }
  _present() {
    for (let side = 0; side < 4; side++) {
      this.turn = mat(0, 0, 0, 1, 1, 1, 0, (side * Math.PI) / 2);
      this.box(0, H / 2, F - 0.1, F * 2, H, 0.2, RED);
      // the pattern of the paper: small cream diamonds
      for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) {
        const x = -F + 0.95 + i * 1.77 + (j % 2 ? 0.35 : -0.35);
        const y = 0.9 + j * 1.58;
        if (Math.abs(x) > 1.2 && Math.abs(y - 6.6) > 0.95) this.add('solid', G.box, mat(x, y, F, 0.4, 0.4, 0.05, 0, 0, Math.PI / 4), j % 2 ? CREAM : '#e9b949');
      }
      // ribbon up and across
      this.box(0, H / 2, F + 0.03, 1.7, H + 0.02, 0.1, GOLD);
      this.box(0, 6.6, F + 0.03, F * 2 + 0.2, 1.1, 0.1, GOLD);
      this._bow(mat(0, 6.7, F + 0.1), 1.35);
      // the flap of the box stands open, and paper sticks out
      this.add('solid', G.box, mat(0, H + 0.95, F + 1.05, F * 2 - 0.3, 0.14, 2.85, -0.74), CREAM);
      this.add('solid', G.box, mat(0, H + 0.85, F + 1.14, F * 2 - 0.3, 0.1, 2.85, -0.74), RED);
      this.add('solid', G.box, mat(0, H + 0.84, F + 1.15, 1.7, 0.14, 2.87, -0.74), GOLD);
      for (let k = 0; k < 9; k++) this.add('solid', G.cone, mat(-F + 0.9 + k * 1.6, H + 0.3, F - 0.8, 1, 2.2 + (k % 3) * 0.5, 0.5, 0.12, 0, (k % 2 ? 1 : -1) * 0.16), ['#fff6e0', '#8fd0c8', '#fff6e0', '#f3b9a4'][k % 4]);
      const pair = [signMesh('ورشة بناء', 5.6, 2.13, { small: 'مفاجأة قريباً', bg: '#1f5a4c' }), signMesh('صندوق الهدايا', 5.6, 2.13, { small: 'قرّب وخذ هديتك', bg: '#1f5a4c' })];
      for (const board of pair) {
        board.applyMatrix4(this.turn.clone().multiply(mat(0, 2.5, F + 0.14)));
        this.solid.add(board);
      }
      this.boards.push(pair);
    }
    this.turn = null;
    this.box(0, H - 1.2, 0, F * 2 - 0.4, 0.1, F * 2 - 0.4, '#6d1820'); // nobody looks into it
  }
  // presents of all sizes at the corners, close to the wall so that the way around stays wide
  _small() {
    const one = (x, z, w, h, color, ribbon, yaw, y = 0) => {
      const m = mat(x, y, z, 1, 1, 1, 0, yaw);
      const key = 'solid';
      const put = (k, c, ...a) => this.add(k, G.box, m.clone().multiply(mat(...a)), c);
      put('solid', color, 0, h / 2, 0, w, h, w);
      put('solid', color, 0, h - 0.12, 0, w + 0.14, 0.26, w + 0.14);
      put(key, ribbon, 0, h / 2, 0, w * 0.17, h + 0.04, w + 0.18);
      put(key, ribbon, 0, h / 2, 0, w + 0.18, h + 0.04, w * 0.17);
      for (const s of [-1, 1]) this.add(key, new THREE.TorusGeometry(w * 0.17, w * 0.045, 6, 16), m.clone().multiply(mat(s * w * 0.17, h + w * 0.13, 0, 1, 0.8, 1.5, 0, 0, s * 0.5)), ribbon);
    };
    for (let side = 0; side < 4; side++) {
      this.turn = mat(0, 0, 0, 1, 1, 1, 0, (side * Math.PI) / 2);
      const c = [['#1f6d78', CREAM, '#2f7a4c'], ['#2f7a4c', '#d98aa0', '#1f6d78'], ['#d98aa0', '#1f6d78', CREAM], [CREAM, '#2f7a4c', '#d98aa0']][side];
      one(-5.7, F + 1, 1.7, 1.5, c[0], GOLD, 0.12);
      one(-5.6, F + 1, 1, 0.9, c[1], c[1] === CREAM ? RED : CREAM, 0.5, 1.5);
      one(-4.1, F + 0.75, 1, 1.1, c[2], c[2] === CREAM ? RED : GOLD, -0.2);
      one(5.5, F + 0.9, 1.4, 1.9, c[1], c[1] === CREAM ? RED : GOLD, -0.1);
      one(4.1, F + 0.7, 0.95, 0.8, c[0], c[0] === CREAM ? RED : CREAM, 0.25);
    }
    this.turn = null;
  }
  // light and gold stars out of the open present
  _party() {
    this.light = new THREE.Mesh(
      new THREE.CylinderGeometry(9.5, 5.6, 26, 32, 1, true).translate(0, H + 12, 0),
      new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    // brighter at the bottom, gone at the top
    const y = this.light.geometry.attributes.position;
    this.light.geometry.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: y.count * 3 }, (_, i) => (y.getY(Math.floor(i / 3)) > H + 12 ? 0 : 1)), 3));
    this.light.material.vertexColors = true;
    const star = new THREE.Shape();
    for (let k = 0; k < 10; k++) star[k ? 'lineTo' : 'moveTo'](Math.sin((k * Math.PI) / 5) * (k % 2 ? 0.42 : 1), Math.cos((k * Math.PI) / 5) * (k % 2 ? 0.42 : 1));
    const shape = new THREE.ExtrudeGeometry(star, { depth: 0.25, bevelEnabled: false }).translate(0, 0, -0.12);
    this.stars = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial({ color: '#ffd257' }), 22);
    for (let k = 0; k < 22; k++) {
      const a = k * 2.4;
      const r = 4.6 + (k % 4) * 1.2;
      const size = 0.35 + (k % 3) * 0.16;
      this.stars.setMatrixAt(k, mat(Math.sin(a) * r, H + 2.5 + k * 0.75, Math.cos(a) * r, size, size, size, 0, a, k));
    }
    this.stars.frustumCulled = false;
    this.party.add(this.light, this.stars);
  }
  // pipes and planks around the minaret, rising out of the present
  _scaffold() {
    const r = 4.3;
    const top = 20;
    for (let side = 0; side < 4; side++) {
      this.turn = mat(0, 0, 0, 1, 1, 1, 0, (side * Math.PI) / 2);
      for (const x of [-r, -r / 3, r / 3]) for (const z of [r, r + 1]) this.cyl(x, (H + top) / 2 - 0.5, z, 0.06, top - H + 1, PIPE);
      for (let k = 1; k <= 4; k++) {
        const y = H - 0.4 + k * 2.3;
        this.box(0, y, r + 0.5, r * 2 + 2, 0.1, 1.1, k % 2 ? '#b98a55' : '#a87a48');
        this.box(0, y + 0.95, r + 1, r * 2 + 2, 0.06, 0.06, PIPE);
        this.add('solid', G.box, mat(((k % 3) - 1) * (r / 1.5), y - 1.1, r + 1, 0.06, 3.5, 0.06, 0, 0, k % 2 ? 0.9 : -0.9), PIPE);
      }
      this.box(side % 2 ? -1.6 : 1.6, 15.2, r + 1.1, 5, 4.2, 0.05, '#3f7f5a'); // green cloth on part of it
    }
    this.turn = null;
  }
}
