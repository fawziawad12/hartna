import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Batch } from './batch.js';
import { mat } from './city.js';
import { Ground } from './ground.js';
import { Signs } from './signs.js';
import { G, shade } from './mall.js';
import { LIGHT } from './quality.js';
import { drawStyled, ROOMS } from './home-styles.js';

// A home from the inside: one room, a scene of its own that is drawn instead of the city. Every home is the same,
// house or apartment. It starts with a few simple things; the furniture is bought piece by piece (FURNITURE in economy.js),
// and each piece looks different for boys and for girls. This file has the plain design; the others are in home-styles.js.
// There is no ceiling, and a wall between the camera and the room is not drawn, like in a doll's house.
// The room lies around (0, 0): x from -W to W, z from -D to D, the door in the front wall (+z).
const W = 5.2;
const D = 4.2;
const H = 3.5;
const DOOR = 1.5; // width

export const INSIDE = { x: 0, z: D - 1.1, yaw: Math.PI }; // just come in, looking at the room

const SETS = {
  boy: {
    wall: '#8fb0b5', low: '#f0e8d8', trim: '#6b4226', plank: ['#b98a5a', '#ad7d4e', '#c2946a'],
    wood: '#7a4b2a', light: '#c99a63', cloth: '#27476e', soft: '#e9dfc9', accent: '#c8643a', second: '#d9a441', curtain: '#33587f',
  },
  girl: {
    wall: '#efc9cb', low: '#fdf6f0', trim: '#fffaf4', plank: ['#d9b892', '#cfab83', '#e2c4a1'],
    wood: '#fbf3ec', light: '#ecd3bf', cloth: '#d9839d', soft: '#fff3f0', accent: '#a98ad0', second: '#e3b45c', curtain: '#f7e3ea',
  },
};

const rounded = new Map(); // the same cushion many times is one shape
function soft(w, h, d, r) {
  const key = [w, h, d, r].join();
  if (!rounded.has(key)) rounded.set(key, new RoundedBoxGeometry(w, h, d, LIGHT ? 1 : 3, r));
  return rounded.get(key);
}
const lampshade = new THREE.CylinderGeometry(0.15, 0.23, 0.3, 18);
const disc = new THREE.CylinderGeometry(1, 1, 1, 48);
const torus = new THREE.TorusGeometry(1, 0.09, 8, 28);

export class Home {
  // girl: whose furniture; owned: the pieces that stand in it, see furnish(); sign: what hangs on the wall; night: 0..1
  constructor({ girl, owned, sign, night }) {
    this.set = SETS[girl ? 'girl' : 'boy'];
    Object.assign(this, { girl, sign, night });
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#1d120c');
    this.materials = {
      solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
      metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.35 }),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color().setScalar(1.25) }),
    };
    this._lights(night);
    this.furnish(owned);
  }

  // Build the room with these pieces, also in place of how it was. pieces: at most one of each kind, in the plain design
  // ('bed') or in another one ('bed:royal').
  furnish(pieces) {
    this._clear();
    this.has = new Map(pieces.map((ref) => [...ref.split(':'), 'plain'].slice(0, 2)));
    this.room = new THREE.Group();
    // things on or against a wall go away together with it
    this.parts = { floor: new Batch(), back: new Batch(), left: new Batch(), right: new Batch(), front: new Batch() };
    this.signs = new Signs();

    this._shell(this.night);
    this._simple();
    this._shared(this.sign);
    if (this.girl) this._girl();
    else this._boy();
    for (const [key, style] of this.has) if (style !== 'plain') drawStyled(this, key, style);

    this.walls = {};
    for (const [name, batch] of Object.entries(this.parts)) {
      const g = new THREE.Group();
      for (const m of Object.values(batch.build(this.materials, { shadows: ['solid', 'metal'] }))) g.add(m);
      this.room.add(g);
      this.walls[name] = g;
    }
    this.walls.back.add(this.signs.build(), this.view);
    this.scene.add(this.room);
    const lamps = this.has.has('lamps');
    this.lamps.forEach((l, k) => {
      l.position.set(...(lamps ? [[-1.95, 1.75, -3.1], [4.5, 2.3, -3.4]] : [[-1.95, 0.9, -3.3], [0, 2.6, 0]])[k]);
      l.intensity = 1.2 + this.night * (lamps ? 2 : 1);
    });

    this.ground = new Ground([this.room]);
    this.ground.sight = (head, dir, far) => far; // nothing hides the room from the camera
  }

  plain(key) {
    return this.has.get(key) === 'plain';
  }

  _clear() {
    if (!this.room) return;
    this.scene.remove(this.room);
    const ours = Object.values(this.materials);
    this.room.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      if (ours.includes(o.material)) return;
      o.material.map?.dispose();
      o.material.dispose();
    });
  }

  // who: the group of the person who lives here. It is another one after they changed their clothes.
  hold(who) {
    if (this.who === who && (!who || who.parent === this.scene)) return;
    if (this.who && this.who !== who) this.scene.remove(this.who);
    this.who = who;
    if (who) this.scene.add(who);
  }

  update(camera) {
    const { x, z } = camera.position;
    this.walls.back.visible = z > -D;
    this.walls.front.visible = z < D;
    this.walls.left.visible = x > -W;
    this.walls.right.visible = x < W;
  }

  dispose() {
    this.hold(null);
    this._clear();
    for (const m of Object.values(this.materials)) m.dispose();
    this.sun.dispose();
  }

  _lights(night) {
    this.scene.add(new THREE.HemisphereLight('#fff1dc', '#8a6a52', 1.5));
    const sun = (this.sun = new THREE.DirectionalLight('#ffe6c4', 1.9 - night * 0.6));
    sun.position.set(5, 11, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(LIGHT ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 26 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 4;
    this.scene.add(sun, sun.target);
    // always two, so that a new piece never makes the graphics chip prepare everything again
    this.lamps = [0, 1].map(() => {
      const l = new THREE.PointLight('#ffb765', 1, 6, 1.4);
      this.scene.add(l);
      return l;
    });
  }

  // ---- small helpers: where = which part of the room it belongs to
  _box(where, x, y, z, w, h, d, color, key = 'solid', ...turn) {
    this.parts[where].add(key, G.box, mat(x, y, z, w, h, d, ...turn), color);
  }
  _soft(where, x, y, z, w, h, d, color, r = 0.08, ...turn) {
    this.parts[where].add('solid', soft(w, h, d, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), mat(x, y, z, 1, 1, 1, ...turn), color);
  }
  _shape(where, geo, x, y, z, w, h, d, color, key = 'solid', ...turn) {
    this.parts[where].add(key, geo, mat(x, y, z, w, h, d, ...turn), color);
  }

  // ---- floor, walls, door and window
  _shell(night) {
    const s = { ...this.set, ...ROOMS[this.has.get('walls')]?.[this.girl ? 'girl' : 'boy'] };
    this._box('floor', 0, -0.16, 0, 2 * W + 0.4, 0.3, 2 * D + 0.4, shade(s.trim, 0.7));
    if (s.tiles) this._tiles(s.tiles);
    const rows = s.tiles ? 0 : 17;
    for (let k = 0; k < rows; k++) {
      const z = -D + ((k + 0.5) * 2 * D) / rows;
      let x = -W;
      for (let n = 0; x < W - 0.01; n++) {
        const long = Math.min(W - x, n ? 2.6 : 0.9 + (k % 4) * 0.55);
        this._box('floor', x + long / 2, -0.005, z, long - 0.015, 0.02, (2 * D) / rows - 0.015, shade(s.plank[(k * 2 + n) % 3], 0.94 + ((k * 7 + n * 5) % 5) * 0.03));
        x += long;
      }
    }
    // a wall: `along` = its length, and how to put something on it, seen from inside
    const wall = (where, along, at, gap) => {
      const put = (x, y, z, w, h, d, color) => this.parts[where].add('solid', G.box, at.clone().multiply(mat(x, y, z, w, h, d)), color);
      const piece = (x, w, y0, y1) => {
        if (y0 < 1) {
          put(x, 0.5, -0.1, w, 1, 0.2, s.low);
          put(x, 1.02, 0.02, w, 0.07, 0.08, s.trim);
          put(x, 0.09, 0.02, w, 0.18, 0.07, s.trim);
          const n = Math.max(1, Math.round(w / 1.05));
          for (let k = 0; k < n; k++) put(x - w / 2 + ((k + 0.5) * w) / n, 0.56, 0.006, w / n - 0.24, 0.6, 0.015, shade(s.low, 0.94));
          y0 = 1;
        }
        put(x, (y0 + y1) / 2, -0.1, w, y1 - y0, 0.2, s.wall);
        if (s.bands) for (let y = 1.25; y < H - 0.2; y += 0.56) if (y > y0) put(x, y + 0.14, -0.095, w, 0.28, 0.2, s.bands);
      };
      if (gap) {
        const side = (along - gap) / 2;
        for (const q of [-1, 1]) piece((q * (gap + side)) / 2, side, 0, H);
        piece(0, gap, 2.55, H);
      } else piece(0, along, 0, H);
      put(0, H - 0.08, 0.03, along, 0.16, 0.1, s.trim);
      if (s.glow) this.parts[where].add('glow', G.box, at.clone().multiply(mat(0, H - 0.2, 0.03, along, 0.04, 0.05)), s.glow);
      put(0, H + 0.03, -0.1, along + 0.4, 0.07, 0.26, shade(s.trim, 0.9));
    };
    wall('back', 2 * W, mat(0, 0, -D));
    wall('left', 2 * D, mat(-W, 0, 0, 1, 1, 1, 0, Math.PI / 2));
    wall('right', 2 * D, mat(W, 0, 0, 1, 1, 1, 0, -Math.PI / 2));
    wall('front', 2 * W, mat(0, 0, D, 1, 1, 1, 0, Math.PI), DOOR);

    // the door and its frame
    const f = 'front';
    const wood = this.girl ? '#c98fa0' : '#5a3820';
    this._box(f, 0, 1.25, D + 0.08, DOOR, 2.5, 0.08, wood);
    for (const y of [0.65, 1.75]) for (const x of [-0.34, 0.34]) this._box(f, x, y, D + 0.03, 0.5, 0.85, 0.04, shade(wood, 1.3));
    for (const x of [-1, 1]) this._box(f, x * (DOOR / 2 + 0.06), 1.3, D - 0.02, 0.14, 2.6, 0.14, s.trim);
    this._box(f, 0, 2.6, D - 0.02, DOOR + 0.26, 0.14, 0.14, s.trim);
    this._shape(f, G.sphere, 0.6, 1.2, D - 0.02, 0.06, 0.06, 0.06, '#d4a94a', 'metal');
    this._soft('floor', 0, 0.02, D - 0.65, 1.35, 0.03, 0.75, s.accent, 0.015); // the mat

    // the window over the desk, with the city in it
    const [x, y, w, h] = [0.15, 2.15, 1.9, 1.5];
    this.view = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: cityView(night) }));
    this.view.position.set(x, y, -D + 0.02);
    for (const q of [-1, 0, 1]) this._box('back', x + (q * w) / 2, y, -D + 0.05, q ? 0.1 : 0.05, h + 0.1, 0.1, s.trim);
    for (const q of [-1, 1]) this._box('back', x, y + (q * h) / 2, -D + 0.05, w + 0.1, 0.1, 0.1, s.trim);
    this._box('back', x, y, -D + 0.05, w, 0.05, 0.08, s.trim);
    this._box('back', x, y - h / 2 - 0.08, -D + 0.12, w + 0.4, 0.07, 0.26, s.trim);
    if (!this.plain('curtains')) return;
    this._shape('back', G.cyl, x, y + h / 2 + 0.22, -D + 0.16, 0.035, w + 1.2, 0.035, '#d4a94a', 'metal', 0, 0, Math.PI / 2);
    for (const q of [-1, 1])
      for (let k = 0; k < 5; k++) this._shape('back', G.cyl, x + q * (w / 2 - 0.02 + k * 0.1), y - 0.05, -D + 0.15 + (k % 2) * 0.035, 0.065, h + 0.5, 0.065, k % 2 ? s.curtain : shade(s.curtain, 0.92));
  }

  // stone tiles instead of planks: [stone, the other stone, the small squares between them]
  _tiles([one, other, small]) {
    const [nx, nz] = [13, 10];
    const [w, d] = [(2 * W) / nx, (2 * D) / nz];
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const [x, z] = [-W + (i + 0.5) * w, -D + (j + 0.5) * d];
        this._box('floor', x, -0.005, z, w - 0.012, 0.02, d - 0.012, shade((i + j) % 2 ? other : one, 0.96 + ((i * 5 + j * 3) % 4) * 0.025));
        if (i && j) this._box('floor', x - w / 2, -0.004, z - d / 2, 0.17, 0.022, 0.17, small, 'solid', 0, Math.PI / 4);
      }
  }

  // ---- what everybody has from the first day, until something better takes its place
  _simple() {
    const s = this.set;
    if (!this.has.has('bed')) {
      // a mattress on the floor
      this._soft('floor', -3.9, 0.12, -2.85, 1.35, 0.22, 2.4, '#e6dcc8', 0.08);
      this._soft('floor', -3.9, 0.19, -2.3, 1.45, 0.16, 1.35, s.cloth, 0.07);
      this._soft('floor', -3.9, 0.3, -3.7, 0.85, 0.17, 0.45, '#fffaf0', 0.08);
    }
    if (!this.has.has('lamps')) {
      // a wooden box with a candle, and a bare bulb
      this._box('floor', -2.55, 0.24, -3.65, 0.55, 0.46, 0.5, '#b98a55');
      for (const y of [0.1, 0.25, 0.4]) this._box('floor', -2.55, y, -3.39, 0.57, 0.1, 0.03, '#a87846');
      this._shape('floor', G.cyl, -2.55, 0.49, -3.65, 0.13, 0.02, 0.13, '#d9d2c4');
      this._shape('floor', G.cyl, -2.55, 0.59, -3.65, 0.05, 0.18, 0.05, '#fff6e2');
      this._shape('floor', G.sphere, -2.55, 0.74, -3.65, 0.025, 0.06, 0.025, '#ffc766', 'glow');
    }
    if (!this.has.has('kitchen')) {
      // a small table with one gas ring, a pot and a glass
      this._box('floor', -W + 0.5, 0.72, 1.9, 0.75, 0.06, 1.1, '#b98a55');
      for (const x of [0.2, 0.8]) for (const z of [1.45, 2.35]) this._box('floor', -W + x, 0.35, z, 0.07, 0.7, 0.07, '#a87846');
      this._box('floor', -W + 0.5, 0.79, 1.7, 0.42, 0.08, 0.42, '#4a4a4e');
      this._shape('floor', G.cyl, -W + 0.5, 0.93, 1.7, 0.15, 0.18, 0.15, '#a9adb0', 'metal');
      this._shape('floor', G.cyl, -W + 0.5, 0.82, 2.2, 0.05, 0.14, 0.05, '#cfe4ea');
    }
    if (!this.has.has('majlis')) this._soft('floor', 2.6, 0.13, -2.6, 0.85, 0.24, 0.85, s.accent, 0.1); // one cushion to sit on
  }

  // ---- what both sets have, in their own colours
  _shared(sign) {
    const s = this.set;
    if (this.plain('majlis')) {
      // the sitting corner: low cushions along two walls, with a tray of tea
      const seat = (x, z, w, d) => {
        this._soft('floor', x, 0.14, z, w, 0.28, d, shade(s.light, 0.9), 0.04);
        this._soft('floor', x, 0.38, z, w - 0.04, 0.24, d - 0.04, s.cloth, 0.09);
      };
      const [bx, rz] = [3.4, -1.55];
      seat(bx, -D + 0.5, 3.4, 0.95);
      seat(W - 0.5, rz, 0.95, 3.3);
      for (let k = 0; k < 3; k++) {
        const c = [s.accent, s.soft, s.second][k];
        this._soft('floor', 2.3 + k * 1.05, 0.78, -D + 0.24, 0.92, 0.58, 0.24, c, 0.1, -0.16);
        this._soft('floor', W - 0.24, 0.78, -2.45 + k * 1.0, 0.24, 0.58, 0.88, [s.soft, s.accent, s.second][k], 0.1, 0, 0, 0.16 * -1);
      }
    }
    if (this.plain('tray')) {
      this._shape('floor', G.cyl, 3, 0.19, -1.75, 0.34, 0.34, 0.34, s.wood);
      this._shape('floor', G.cyl, 3, 0.38, -1.75, 0.62, 0.05, 0.62, '#d9ac4c', 'metal');
      this._shape('floor', torus, 3, 0.41, -1.75, 0.6, 0.6, 0.3, '#c7963a', 'metal', Math.PI / 2);
      this._shape('floor', G.sphere, 3, 0.54, -1.8, 0.14, 0.14, 0.14, '#e9e4da', 'metal');
      this._shape('floor', G.cone, 3, 0.7, -1.8, 0.06, 0.1, 0.06, '#d9ac4c', 'metal');
      this._shape('floor', G.cyl, 3.17, 0.57, -1.8, 0.022, 0.16, 0.022, '#e9e4da', 'metal', 0, 0, -0.9);
      for (const [x, z] of [[2.72, -1.6], [3.24, -1.52], [2.8, -2.05]]) {
        this._shape('floor', G.cyl, x, 0.46, z, 0.05, 0.1, 0.05, '#a8481f');
        this._shape('floor', G.cyl, x, 0.42, z, 0.085, 0.015, 0.085, '#fffaf0');
      }
    }
    if (this.plain('lamps')) {
      // a tall lamp in the corner behind it
      this._shape('floor', G.cyl, W - 0.3, 1, -D + 0.3, 0.03, 2, 0.03, '#d4a94a', 'metal');
      this._shape('floor', lampshade, W - 0.3, 2.1, -D + 0.3, 1.1, 1.1, 1.1, '#e8b878', 'glow');
    }
    // whose home it is
    this.signs.add(sign, mat(3.0, 2.35, -D + 0.09), 2.7, 0.68, this.girl ? '#8d4f6b' : '#23405f', '#ffe9bd');
    this._box('back', 3.0, 2.35, -D + 0.04, 2.84, 0.82, 0.08, '#d4a94a', 'metal');

    if (this.plain('lamps')) {
      // bedside table with a lamp
      this._soft('floor', -1.95, 0.34, -D + 0.42, 0.62, 0.66, 0.56, s.light, 0.04);
      this._box('floor', -1.95, 0.42, -D + 0.71, 0.5, 0.03, 0.02, shade(s.light, 0.7));
      for (const y of [0.29, 0.55]) this._shape('floor', G.sphere, -1.95, y, -D + 0.72, 0.03, 0.03, 0.03, '#d4a94a', 'metal');
      this._shape('floor', G.cyl, -1.95, 0.82, -D + 0.4, 0.05, 0.3, 0.05, '#d4a94a', 'metal');
      this._shape('floor', lampshade, -1.95, 1.08, -D + 0.4, 1, 1, 1, '#e8b878', 'glow');
    }
    if (this.plain('kitchen')) {
      // the kitchen along the left wall: fridge, counter with a sink and a stove, a shelf with plates
      const kx = -W + 0.42;
      this._soft('left', kx, 1.05, 0.72, 0.8, 2.1, 0.86, shade(s.soft, 0.96), 0.07);
      this._box('left', kx + 0.405, 1.35, 0.72, 0.012, 0.025, 0.84, shade(s.soft, 0.6));
      for (const y of [1.65, 0.95]) this._box('left', kx + 0.43, y, 0.42, 0.04, 0.42, 0.04, '#b9b4ab', 'metal');
      for (const [y, z, c] of [[1.75, 0.8, s.accent], [1.62, 0.95, s.second], [1.85, 0.98, s.cloth]]) this._box('left', kx + 0.41, y, z, 0.02, 0.1, 0.1, c);
      this._box('floor', kx, 0.45, 2.38, 0.76, 0.9, 2.4, s.wood);
      this._box('floor', kx + 0.02, 0.93, 2.38, 0.84, 0.07, 2.44, '#efe9df');
      for (let k = 0; k < 4; k++) {
        this._box('floor', kx + 0.385, 0.48, 1.48 + k * 0.6, 0.02, 0.7, 0.54, shade(s.wood, s.wood === '#7a4b2a' ? 1.25 : 0.95));
        this._box('floor', kx + 0.41, 0.72, 1.48 + k * 0.6, 0.03, 0.03, 0.22, '#d4a94a', 'metal');
      }
      this._box('floor', kx, 0.975, 1.75, 0.6, 0.03, 0.72, '#2b2a2c');
      for (const dx of [-0.14, 0.14]) for (const dz of [-0.18, 0.18]) this._shape('floor', torus, kx + dx, 0.995, 1.75 + dz, 0.085, 0.085, 0.1, '#77716c', 'metal', Math.PI / 2);
      this._shape('floor', G.cyl, kx - 0.14, 1.1, 1.93, 0.15, 0.2, 0.15, s.accent);
      this._shape('floor', G.cyl, kx - 0.14, 1.21, 1.93, 0.16, 0.03, 0.16, shade(s.accent, 0.8));
      this._shape('floor', G.sphere, kx - 0.14, 1.25, 1.93, 0.03, 0.03, 0.03, '#2b2a2c');
      this._box('floor', kx, 0.968, 2.85, 0.5, 0.012, 0.6, '#a9b1b5', 'metal');
      this._shape('floor', G.cyl, kx - 0.28, 1.13, 2.85, 0.022, 0.34, 0.022, '#cfd4d6', 'metal');
      this._shape('floor', G.cyl, kx - 0.18, 1.3, 2.85, 0.02, 0.22, 0.02, '#cfd4d6', 'metal', 0, 0, Math.PI / 2);
      for (const [y, n] of [[1.75, 5], [2.3, 4]]) {
        this._box('left', -W + 0.17, y, 2.4, 0.34, 0.05, 2.1, s.light);
        for (let k = 0; k < n; k++) {
          const z = 1.6 + k * 0.4;
          if (y < 2) this._shape('left', G.cyl, -W + 0.1, y + 0.19, z, 0.16, 0.025, 0.16, [s.soft, s.accent, s.second, s.soft, s.cloth][k], 'solid', 0, 0, Math.PI / 2 - 0.12);
          else this._shape('left', G.cyl, -W + 0.18, y + 0.14, z, 0.09, 0.24, 0.09, [s.second, '#a8481f', '#6a8d2f', s.accent][k]);
        }
      }
    }
    if (this.plain('wardrobe')) {
      // the wardrobe between the bed and the kitchen
      this._soft('left', -W + 0.36, 1.25, -0.62, 0.7, 2.5, 1.5, s.light, 0.04);
      for (const q of [-1, 1]) {
        this._box('left', -W + 0.72, 1.28, -0.62 + q * 0.37, 0.03, 2.2, 0.68, shade(s.light, 1.12));
        this._box('left', -W + 0.74, 1.28, -0.62 + q * 0.37, 0.015, 1.9, 0.48, s.wood);
        this._box('left', -W + 0.76, 1.25, -0.62 + q * 0.08, 0.04, 0.32, 0.035, '#d4a94a', 'metal');
      }
    }
    // a plant by the door
    if (this.plain('plant')) this._plant(W - 0.6, D - 0.6, 1);
  }

  _plant(x, z, k) {
    this._shape('floor', new THREE.CylinderGeometry(0.27, 0.19, 0.42, 16), x, 0.21 * k, z, k, k, k, this.set.accent);
    for (let n = 0; n < 11; n++) {
      const a = n * 2.4;
      const lean = 0.25 + (n % 4) * 0.22;
      const M = mat(x, 0.42 * k, z, 1, 1, 1, 0, a).multiply(mat(0, 0, 0, 1, 1, 1, lean)).multiply(mat(0, 0.5 * k, 0, 0.13 * k, 0.55 * k, 0.03));
      this.parts.floor.add('solid', G.sphere, M, n % 2 ? '#4f7a3a' : '#6a9a4a');
    }
  }

  // ---- his room: a wooden bed, a desk with a computer, a television with a game, a football
  _boy() {
    const s = this.set;
    const [x, tz] = [-3.75, 1.75]; // the middle of the bed, and of the television
    if (this.plain('rug')) this._kilim(-0.4, 0.75, 3.4, 2.3);
    if (this.plain('bed')) {
      // bed
      this._box('floor', x, 0.24, -2.85, 2.0, 0.26, 2.6, s.wood);
      for (const dx of [-0.9, 0.9]) for (const z of [-4.05, -1.65]) this._box('floor', x + dx, 0.1, z, 0.14, 0.2, 0.14, shade(s.wood, 0.7));
      this._box('floor', x, 0.8, -D + 0.1, 2.1, 1.2, 0.12, s.wood);
      for (let k = 0; k < 5; k++) this._box('floor', x - 0.76 + k * 0.38, 0.95, -D + 0.18, 0.3, 0.75, 0.05, shade(s.wood, 1.35));
      this._soft('floor', x, 0.5, -2.8, 1.86, 0.3, 2.4, '#f6f1e6', 0.1);
      this._soft('floor', x, 0.58, -2.38, 1.98, 0.28, 1.62, s.cloth, 0.1);
      for (const z of [-2.75, -2.2, -1.9]) this._soft('floor', x, 0.6, z, 2.0, 0.265, z < -2.5 ? 0.34 : 0.1, z < -2.5 ? s.soft : s.accent, 0.08);
      for (const q of [-1, 1]) this._soft('floor', x + q * 0.44, 0.75, -3.7, 0.78, 0.2, 0.5, q < 0 ? '#ffffff' : s.second, 0.1, 0.3);
    }
    if (this.plain('desk')) {
      // desk, screen, chair
      this._box('floor', 0.15, 0.86, -D + 0.42, 2.0, 0.07, 0.8, s.light);
      for (const q of [-1, 1]) this._box('floor', 0.15 + q * 0.92, 0.42, -D + 0.42, 0.08, 0.84, 0.72, '#33302f');
      this._box('floor', 0.15, 1.24, -D + 0.25, 1.0, 0.56, 0.05, '#1c1d21');
      this._box('floor', 0.15, 1.24, -D + 0.28, 0.93, 0.49, 0.01, '#2c6f9f', 'glow');
      for (const [dx, dy, w, c] of [[-0.24, 0.12, 0.3, '#bfe6ff'], [-0.18, 0.02, 0.42, '#7fc0ea'], [-0.28, -0.08, 0.22, '#ffcf7a']]) this._box('floor', 0.15 + dx, 1.24 + dy, -D + 0.288, w, 0.035, 0.005, c, 'glow');
      this._box('floor', 0.15, 0.94, -D + 0.24, 0.12, 0.12, 0.08, '#1c1d21');
      this._box('floor', 0.1, 0.91, -D + 0.6, 0.62, 0.03, 0.2, '#33302f');
      this._soft('floor', 0.62, 0.91, -D + 0.6, 0.09, 0.04, 0.14, s.accent, 0.02);
      this._chair(0.15, -D + 1.3, '#33302f', s.accent);
      for (let k = 0; k < 5; k++) this._box('floor', -0.72 + k * 0.075, 1.04 + (k % 2) * 0.02, -D + 0.25, 0.06, 0.3 + (k % 2) * 0.04, 0.22, [s.accent, s.cloth, s.second, '#5f8a5a', '#8a3b3b'][k]);
    }
    if (this.plain('corner')) {
      // television with a game, on the right
      this._box('floor', W - 0.3, 0.3, tz, 0.5, 0.5, 2.2, s.wood);
      for (const q of [-1, 0, 1]) this._box('floor', W - 0.56, 0.3, tz + q * 0.71, 0.03, 0.38, 0.64, shade(s.wood, 1.35));
      this._box('right', W - 0.06, 1.55, tz, 0.08, 1.12, 1.94, '#16171a');
      this._box('right', W - 0.105, 1.55, tz, 0.01, 1.02, 1.84, '#3f9a52', 'glow');
      this._pitch(W - 0.115, 1.55, tz);
      this._soft('floor', W - 0.35, 0.6, tz + 0.65, 0.32, 0.09, 0.42, '#f4f4f2', 0.03);
      for (const q of [0, 1]) this._soft('floor', W - 0.42, 0.59, tz - 0.4 + q * 0.32, 0.13, 0.06, 0.2, q ? s.accent : s.cloth, 0.03, 0, 0.4);
      this._shape('floor', G.sphere, 2.7, 0.3, tz, 0.56, 0.36, 0.56, s.accent);
      this._shape('floor', G.sphere, 2.42, 0.56, tz, 0.3, 0.42, 0.46, shade(s.accent, 0.92));
    }
    if (this.plain('hobby')) {
      // a football, weights and a skateboard
      this._ball(-1.6, 0.19, 2.9);
      for (const z of [-0.18, 0.18]) this._shape('floor', G.cyl, -2.6, 0.13, 3.75 + z, 0.13, 0.12, 0.13, '#33353b', 'solid', Math.PI / 2);
      this._shape('floor', G.cyl, -2.6, 0.13, 3.75, 0.028, 0.4, 0.028, '#a9adb3', 'metal', Math.PI / 2);
      this._soft('front', 1.75, 0.68, D - 0.17, 0.32, 1.25, 0.05, s.second, 0.02, 0.12);
      for (const y of [0.3, 1.02]) for (const q of [-1, 1]) this._shape('front', G.cyl, 1.75 + q * 0.12, y, D - 0.25 + (y - 0.68) * 0.12, 0.05, 0.05, 0.05, '#f4efe4', 'solid', 0, 0, Math.PI / 2);
    }
    if (this.plain('wall')) {
      // cups on a shelf over the bed, and a scarf on the wall
      this._box('back', x, 1.98, -D + 0.18, 1.7, 0.06, 0.34, s.wood);
      for (const [dx, k] of [[-0.55, 0.8], [0, 1.1], [0.55, 0.8]]) {
        this._shape('back', G.cyl, x + dx, 2.05, -D + 0.18, 0.1 * k, 0.08, 0.1 * k, '#4a2d1a');
        this._shape('back', G.cyl, x + dx, 2.14, -D + 0.18, 0.025, 0.14, 0.025, '#e0b34a', 'metal');
        this._shape('back', new THREE.CylinderGeometry(0.13, 0.05, 0.22, 16), x + dx, 2.29 + (k - 0.8) * 0.1, -D + 0.18, k, k, k, '#e0b34a', 'metal');
        this._shape('back', torus, x + dx, 2.31 + (k - 0.8) * 0.1, -D + 0.18, 0.15 * k, 0.08 * k, 0.12, '#e0b34a', 'metal');
      }
      for (let k = 0; k < 8; k++) this._box('back', x - 0.7 + k * 0.2, 2.88, -D + 0.02, 0.2, 0.3, 0.03, k % 2 ? s.soft : s.accent);
    }
  }

  // ---- her room: a bed under a canopy, a dressing table with a lit mirror, flowers, fairy lights
  _girl() {
    const s = this.set;
    const [x, tz] = [-3.75, 1.75]; // the middle of the bed, and of the dressing table
    if (this.plain('rug')) {
      // a round rug with a flower
      this._shape('floor', disc, -0.4, 0.012, 0.8, 1.65, 0.024, 1.65, s.soft);
      this._shape('floor', disc, -0.4, 0.018, 0.8, 1.45, 0.028, 1.45, s.cloth);
      this._shape('floor', disc, -0.4, 0.023, 0.8, 1.3, 0.03, 1.3, '#f8dde2');
      for (let k = 0; k < 8; k++) this._shape('floor', G.cyl, -0.4 + Math.sin((k * Math.PI) / 4) * 0.62, 0.026, 0.8 + Math.cos((k * Math.PI) / 4) * 0.62, 0.3, 0.03, 0.3, k % 2 ? '#c9b2e2' : '#f1b5c4');
      this._shape('floor', G.cyl, -0.4, 0.03, 0.8, 0.34, 0.03, 0.34, s.second);
    }
    if (this.plain('bed')) {
      // bed, with a canopy of cloth on four posts
      this._soft('floor', x, 0.24, -2.85, 2.0, 0.3, 2.6, s.wood, 0.06);
      this._soft('floor', x, 0.85, -D + 0.13, 2.0, 1.2, 0.18, s.cloth, 0.09);
      for (let a = -2; a <= 2; a++) this._shape('floor', G.sphere, x + a * 0.36, 1.38 + (2 - Math.abs(a)) * 0.08, -D + 0.13, 0.24, 0.24, 0.1, s.cloth);
      for (let a = -2; a <= 2; a++) for (const y of [0.95, 1.25]) this._shape('floor', G.sphere, x + a * 0.36 + (y > 1 ? 0 : 0.09), y, -D + 0.23, 0.03, 0.03, 0.02, s.second, 'metal');
      this._soft('floor', x, 0.52, -2.8, 1.86, 0.3, 2.4, '#ffffff', 0.12);
      this._soft('floor', x, 0.6, -2.33, 2.0, 0.3, 1.7, '#f6c3cf', 0.12);
      this._soft('floor', x, 0.62, -3.0, 2.02, 0.3, 0.4, '#ffffff', 0.12);
      this._soft('floor', x, 0.625, -1.85, 2.03, 0.3, 0.45, s.accent, 0.12);
      for (const q of [-1, 1]) this._soft('floor', x + q * 0.45, 0.83, -3.78, 0.8, 0.5, 0.2, '#ffffff', 0.1, -0.35);
      this._heart(x, 0.88, -3.5, 0.24, s.accent);
      for (const dx of [-0.98, 0.98]) for (const z of [-D + 0.12, -1.6]) {
        this._shape('floor', G.cyl, x + dx, 1.45, z, 0.045, 2.9, 0.045, s.second, 'metal');
        this._shape('floor', G.sphere, x + dx, 2.95, z, 0.08, 0.08, 0.08, s.second, 'metal');
      }
      for (const z of [-D + 0.12, -1.6]) this._shape('floor', G.cyl, x, 2.86, z, 0.03, 1.96, 0.03, s.second, 'metal', 0, 0, Math.PI / 2);
      for (const dx of [-0.98, 0.98]) this._shape('floor', G.cyl, x + dx, 2.86, -2.84, 0.03, 2.48, 0.03, s.second, 'metal', Math.PI / 2);
      for (let k = 0; k < 5; k++) this._soft('floor', x, 2.82 - Math.abs(Math.sin((k * Math.PI) / 2)) * 0.07, -3.85 + k * 0.5, 1.96, 0.04, 0.52, k % 2 ? '#fbe6ec' : '#ffffff', 0.02);
      // the cloth hangs down at the head, and is tied at the feet
      for (const dx of [-0.96, 0.96]) {
        for (let k = 0; k < 4; k++) this._shape('floor', G.cyl, x + dx, 1.6, -D + 0.24 + k * 0.1, 0.06, 2.45, 0.06, k % 2 ? '#fbe6ec' : '#ffffff');
        this._shape('floor', G.cone, x + dx, 2.3, -1.66, 0.17, 1.15, 0.17, '#fbe6ec', 'solid', Math.PI);
        this._shape('floor', G.cone, x + dx, 1.2, -1.66, 0.15, 1.1, 0.15, '#ffffff');
        this._shape('floor', G.sphere, x + dx, 1.75, -1.66, 0.09, 0.07, 0.09, s.cloth);
      }
      this._bear(x + 0.1, 0.77, -2.35);
    }
    if (this.plain('desk')) {
      // a white desk with flowers and books, and a pink chair
      this._soft('floor', 0.15, 0.86, -D + 0.42, 2.0, 0.08, 0.8, s.wood, 0.035);
      for (const q of [-1, 1]) for (const z of [0.12, 0.72]) this._shape('floor', G.cyl, 0.15 + q * 0.9, 0.42, -D + z, 0.04, 0.84, 0.04, s.second, 'metal');
      this._soft('floor', 0.15, 0.73, -D + 0.42, 1.8, 0.16, 0.7, shade(s.wood, 0.95), 0.03);
      this._shape('floor', G.sphere, 0.15, 0.73, -D + 0.79, 0.035, 0.035, 0.035, s.second, 'metal');
      this._box('floor', 0.1, 0.915, -D + 0.5, 0.52, 0.03, 0.36, '#f7dbe4');
      this._box('floor', 0.1, 1.09, -D + 0.3, 0.52, 0.34, 0.025, '#e9c3cf', 'solid', -0.2);
      this._box('floor', 0.1, 1.095, -D + 0.32, 0.47, 0.29, 0.01, '#b79adf', 'glow', -0.2);
      this._flowers(0.92, 0.9, -D + 0.35);
      for (let k = 0; k < 4; k++) this._box('floor', -0.6, 0.93 + k * 0.055, -D + 0.42, 0.34 - k * 0.02, 0.05, 0.26, [s.cloth, s.accent, s.second, '#9cc7b4'][k], 'solid', 0, k * 0.12);
      this._chair(0.15, -D + 1.3, s.second, s.cloth, 'metal');
    }
    if (this.plain('corner')) {
      // the dressing table on the right, a round mirror with little lamps around it
      this._soft('floor', W - 0.36, 0.8, tz, 0.62, 0.14, 1.7, s.wood, 0.05);
      for (const q of [-1, 1]) {
        this._soft('floor', W - 0.36, 0.4, tz + q * 0.62, 0.56, 0.72, 0.42, s.wood, 0.04);
        for (const y of [0.22, 0.45, 0.66]) this._shape('floor', G.sphere, W - 0.66, y, tz + q * 0.62, 0.03, 0.03, 0.03, s.second, 'metal');
      }
      this._shape('right', G.cyl, W - 0.05, 1.68, tz, 0.72, 0.06, 0.72, s.second, 'metal', 0, 0, Math.PI / 2);
      this._shape('right', new THREE.CylinderGeometry(1, 1, 1, 32), W - 0.09, 1.68, tz, 0.62, 0.03, 0.62, '#d3e4ea', 'solid', 0, 0, Math.PI / 2);
      this._box('right', W - 0.108, 1.72, tz + 0.12, 0.004, 0.75, 0.07, '#f4fbff', 'solid', 0.6);
      for (let k = 0; k < 12; k++) this._shape('right', G.sphere, W - 0.12, 1.68 + Math.cos((k * Math.PI) / 6) * 0.68, tz + Math.sin((k * Math.PI) / 6) * 0.68, 0.045, 0.045, 0.045, '#fff0cf', 'glow');
      for (const [dz, h, c] of [[-0.6, 0.22, s.cloth], [-0.46, 0.16, s.accent], [-0.33, 0.12, s.second], [0.45, 0.14, '#ffffff'], [0.6, 0.2, s.cloth]]) {
        this._shape('floor', G.cyl, W - 0.35, 0.87 + h / 2, tz + dz, 0.05, h, 0.05, c);
        this._shape('floor', G.cyl, W - 0.35, 0.89 + h, tz + dz, 0.03, 0.05, 0.03, s.second, 'metal');
      }
      this._shape('floor', G.cyl, 3.85, 0.22, tz, 0.05, 0.42, 0.05, s.second, 'metal');
      this._shape('floor', G.cyl, 3.85, 0.03, tz, 0.24, 0.04, 0.24, s.second, 'metal');
      this._shape('floor', new THREE.CylinderGeometry(0.33, 0.31, 0.2, 22), 3.85, 0.5, tz, 1, 1, 1, s.cloth);
    }
    if (this.plain('wall')) {
      // butterflies over the bed
      for (const [dx, y, k] of [[-0.6, 2.2, 1], [-0.1, 2.5, 0.8], [0.45, 2.25, 1.1]])
        for (const q of [-1, 1]) {
          this._shape('back', G.sphere, x + dx + q * 0.09 * k, y + 0.05 * k, -D + 0.05, 0.1 * k, 0.12 * k, 0.02, s.accent, 'solid', 0, q * 0.5, q * -0.4);
          this._shape('back', G.sphere, x + dx + q * 0.07 * k, y - 0.08 * k, -D + 0.05, 0.07 * k, 0.08 * k, 0.02, s.cloth, 'solid', 0, q * 0.5, 0);
        }
    }
    if (this.plain('hobby')) {
      // fairy lights along the wall and a pouf
      for (let k = 0; k <= 34; k++) {
        const t = k / 34;
        this._shape('back', G.sphere, -W + 0.2 + t * (2 * W - 0.4), 3.28 - Math.abs(Math.sin(t * Math.PI * 4)) * 0.2, -D + 0.1, 0.032, 0.032, 0.032, k % 3 ? '#ffe3a8' : '#ffc4d6', 'glow');
      }
      this._soft('floor', -2.4, 0.22, 3.55, 0.75, 0.42, 0.75, s.accent, 0.18); // a pouf
    }
    if (this.plain('kitchen')) this._flowers(-W + 0.4, 0.97, 3.35);
  }

  // ---- single things
  _chair(x, z, frame, cloth, key = 'solid') {
    this._soft('floor', x, 0.55, z, 0.62, 0.13, 0.6, cloth, 0.06);
    this._soft('floor', x, 1.02, z + 0.3, 0.58, 0.62, 0.1, cloth, 0.05, 0.1);
    for (const dx of [-0.24, 0.24]) {
      for (const dz of [-0.22, 0.24]) this._shape('floor', G.cyl, x + dx, 0.25, z + dz, 0.03, 0.5, 0.03, frame, key);
      this._shape('floor', G.cyl, x + dx, 0.75, z + 0.29, 0.025, 0.45, 0.025, frame, key);
    }
  }

  _kilim(x, z, w, d) {
    const s = this.set;
    this._box('floor', x, 0.012, z, w, 0.024, d, s.cloth);
    for (let k = 0; k < 11; k++) {
      const c = [s.accent, s.soft, s.cloth, s.second][k % 4];
      this._box('floor', x - w / 2 + ((k + 0.5) * w) / 11, 0.017, z, w / 11, 0.026, d - 0.2, c);
      if (k % 2) for (let q = -2; q <= 2; q++) this._box('floor', x - w / 2 + ((k + 0.5) * w) / 11, 0.022, z + q * 0.42, 0.17, 0.026, 0.17, q % 2 ? s.accent : s.cloth, 'solid', 0, Math.PI / 4);
    }
    for (const q of [-1, 1]) for (let k = 0; k < 16; k++) this._box('floor', x + q * (w / 2 + 0.06), 0.012, z - d / 2 + ((k + 0.5) * d) / 16, 0.13, 0.012, 0.03, s.soft);
  }

  // the football game on the television
  _pitch(x, y, z) {
    const line = (dy, dz, h, w) => this._box('right', x, y + dy, z + dz, 0.004, h, w, '#dff5df', 'glow');
    line(0, 0, 0.9, 0.02);
    for (const q of [-1, 1]) {
      line(q * 0.45, 0, 0.02, 1.7);
      line(0, q * 0.85, 0.9, 0.02);
      line(0, q * 0.62, 0.44, 0.02);
    }
    this._shape('right', torus, x, y, z, 0.17, 0.17, 0.02, '#dff5df', 'glow', 0, Math.PI / 2);
    for (const [dy, dz, c] of [[0.2, -0.4, '#ff6b4a'], [-0.25, -0.2, '#ff6b4a'], [0.05, 0.3, '#ff6b4a'], [0.28, 0.45, '#ffffff'], [-0.2, 0.5, '#ffffff'], [-0.05, -0.65, '#ffffff']]) this._box('right', x - 0.004, y + dy, z + dz, 0.004, 0.08, 0.05, c, 'glow');
  }

  _ball(x, y, z) {
    this._shape('floor', G.sphere, x, y, z, 0.19, 0.19, 0.19, '#fafafa');
    for (const [a, b] of [[0, 1.5], [0, 0.35], [1.26, 0.35], [2.5, 0.35], [3.77, 0.35], [5, 0.35]]) {
      const n = new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b));
      this._shape('floor', G.sphere, x + n.x * 0.15, y + n.y * 0.15, z + n.z * 0.15, 0.062, 0.062, 0.062, '#22242a');
    }
  }

  _heart(x, y, z, k, color) {
    for (const q of [-1, 1]) this._shape('floor', G.sphere, x + q * 0.42 * k, y + 0.28 * k, z, 0.62 * k, 0.95 * k, 0.4 * k, color, 'solid', -0.3, 0, q * 0.72);
  }

  _bear(x, y, z) {
    const [fur, light] = ['#b98256', '#ecd2b0'];
    this._shape('floor', G.sphere, x, y + 0.17, z, 0.17, 0.2, 0.15, fur);
    this._shape('floor', G.sphere, x, y + 0.16, z + 0.08, 0.11, 0.14, 0.09, light);
    this._shape('floor', G.sphere, x, y + 0.46, z, 0.15, 0.14, 0.14, fur);
    this._shape('floor', G.sphere, x, y + 0.43, z + 0.12, 0.065, 0.05, 0.05, light);
    this._shape('floor', G.sphere, x, y + 0.45, z + 0.17, 0.02, 0.016, 0.014, '#2a1d18');
    for (const q of [-1, 1]) {
      this._shape('floor', G.sphere, x + q * 0.12, y + 0.57, z, 0.055, 0.055, 0.03, fur);
      this._shape('floor', G.sphere, x + q * 0.055, y + 0.49, z + 0.128, 0.016, 0.016, 0.012, '#2a1d18');
      this._shape('floor', G.sphere, x + q * 0.19, y + 0.22, z + 0.05, 0.055, 0.12, 0.055, fur, 'solid', -0.5, 0, q * 0.5);
      this._shape('floor', G.sphere, x + q * 0.12, y + 0.05, z + 0.17, 0.07, 0.07, 0.12, fur);
    }
  }

  _flowers(x, y, z) {
    this._shape('floor', new THREE.CylinderGeometry(0.09, 0.07, 0.24, 14), x, y + 0.12, z, 1, 1, 1, '#ffffff');
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4;
      const r = k ? 0.09 + (k % 3) * 0.03 : 0;
      const top = y + 0.44 - r * 0.6 + (k % 2) * 0.04;
      this._shape('floor', G.cyl, x + Math.sin(a) * r * 0.6, y + 0.3, z + Math.cos(a) * r * 0.6, 0.008, 0.24, 0.008, '#5b8a3c', 'solid', Math.cos(a) * r * 2, 0, -Math.sin(a) * r * 2);
      this._shape('floor', G.sphere, x + Math.sin(a) * r, top, z + Math.cos(a) * r, 0.065, 0.055, 0.065, [this.set.cloth, '#fff3f0', this.set.accent][k % 3]);
      this._shape('floor', G.sphere, x + Math.sin(a) * r, top + 0.045, z + Math.cos(a) * r, 0.022, 0.02, 0.022, this.set.second);
    }
  }
}

// what one sees through the window: the old city under the sky of this hour
function cityView(night) {
  const c = document.createElement('canvas');
  [c.width, c.height] = [512, 404];
  const ctx = c.getContext('2d');
  const mix = (a, b) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), night).getHexString();
  const sky = ctx.createLinearGradient(0, 0, 0, 404);
  sky.addColorStop(0, mix('#6fb2e6', '#0a1236'));
  sky.addColorStop(1, mix('#fbe3bd', '#3a2f5c'));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 404);
  if (night > 0.5) {
    ctx.fillStyle = '#fff6da';
    for (let k = 0; k < 46; k++) ctx.fillRect((k * 197) % 512, (k * 71) % 210, 2 + (k % 3), 2 + (k % 3));
  }
  ctx.fillStyle = mix('#fff4cf', '#f6f0dc');
  ctx.beginPath();
  ctx.arc(400, 84, 28, 0, 7);
  ctx.fill();
  const houses = [[0, 90, 130], [80, 70, 185], [140, 100, 120], [230, 80, 165], [300, 110, 110], [400, 70, 190], [460, 60, 140]];
  houses.forEach(([x, w, h], k) => {
    ctx.fillStyle = mix(['#e2c393', '#d3ad79', '#ecd3a6'][k % 3], ['#3a2c3f', '#2f2438', '#453449'][k % 3]);
    ctx.fillRect(x, 404 - h, w, h);
    if (k % 3 === 1) {
      ctx.beginPath();
      ctx.arc(x + w / 2, 404 - h, w * 0.36, Math.PI, 0);
      ctx.fillStyle = mix('#3aa39a', '#1f4f58');
      ctx.fill();
    }
    ctx.fillStyle = night > 0.4 ? '#ffc870' : '#7a5636';
    for (let y = 404 - h + 24; y < 390; y += 38) for (let q = x + 14; q < x + w - 16; q += 28) if ((q + y + k) % 3) ctx.fillRect(q, y, 11, 17);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
