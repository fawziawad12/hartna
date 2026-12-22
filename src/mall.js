import * as THREE from 'three';
import { Batch } from './batch.js';
import { mat, S } from './city.js';
import { MALL } from './economy.js';

// The commercial mall (مجمّع مدينتنا): shops at street level, apartments above with the owner's
// name in front of each door, and the billboard of the week's richest residents on the roof.
// It stands on one whole block of the outer ring, along the souq street.
export const MALL_BLOCK = [2, 1];
export const MALL_POS = { x: MALL_BLOCK[0] * S, z: MALL_BLOCK[1] * S };

// a square building with four equal sides, each FLOORS x BAYS apartments over BAYS shops
const SIDES = [0, Math.PI, Math.PI / 2, -Math.PI / 2]; // street side, souq side, the two ends
const BAYS = MALL.shops / 4;
const FLOORS = MALL.apartments / MALL.shops;
const BAY = 3.1;
const LEN = BAYS * BAY + 1;
const HALF = LEN / 2;
const GROUND = 4.6; // height of the shops
const FLOOR = 2.95;
const ROOF = GROUND + FLOORS * FLOOR;
const BOARD = { w: 15, h: 7.5, y: ROOF + 6.1 };
export const MALL_TOP = BOARD.y + BOARD.h / 2;

const STONE = '#ecdcb9';
const DARK = '#2a1d14';
const WOOD = '#6b4226';
const TEAL = '#2f8f86';
const GOLD = '#d4a94a';
const AWNINGS = ['#c0392b', '#2e86ab', '#e67e22', '#27ae60', '#8e44ad'];
const DOORS = ['#2f8f86', '#8a4b2a', '#35618e', '#9c3f3f', '#5b7a3a'];
const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  oct: new THREE.CylinderGeometry(1, 1, 1, 8),
  cone: new THREE.ConeGeometry(1, 1, 10),
  dome: new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
  sphere: new THREE.SphereGeometry(1, 12, 8),
};

const bayX = (k) => (k - (BAYS - 1) / 2) * BAY;
const ltr = (s) => `\u2066${s}\u2069`; // keeps the @ before the name inside Arabic text
const texture = (canvas) => {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
// shrink the font until the text fits (Instagram names can be 30 letters long)
function fitText(ctx, text, x, y, maxW, size, font = 'Cairo, sans-serif', weight = 700) {
  do ctx.font = `${weight} ${size}px ${font}`;
  while (ctx.measureText(text).width > maxW && (size -= 2) > 14);
  ctx.fillText(text, x, y);
}

// All the small signs share one texture, so they draw in a single call.
class Signs {
  constructor() {
    this.list = [];
  }
  add(text, M, w, h, bg, color) {
    this.list.push({ text, M, w, h, bg, color });
  }
  build() {
    const [cols, cw, ch] = [5, 384, 96];
    const rows = Math.ceil(this.list.length / cols);
    const c = document.createElement('canvas');
    c.width = cols * cw;
    c.height = rows * ch;
    const ctx = c.getContext('2d');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';
    const batch = new Batch();
    this.list.forEach((s, i) => {
      const x = (i % cols) * cw;
      const y = Math.floor(i / cols) * ch;
      ctx.fillStyle = s.bg;
      ctx.fillRect(x, y, cw, ch);
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 5;
      ctx.strokeRect(x + 6, y + 6, cw - 12, ch - 12);
      ctx.fillStyle = s.color;
      fitText(ctx, s.text, x + cw / 2, y + ch / 2 + 5, cw - 36, 66);
      const g = new THREE.PlaneGeometry(s.w, s.h);
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (x + uv.getX(k) * cw) / c.width, 1 - (y + (1 - uv.getY(k)) * ch) / c.height);
      batch.add('signs', g, s.M);
    });
    return batch.build({ signs: new THREE.MeshBasicMaterial({ map: texture(c), color: new THREE.Color(0.78, 0.78, 0.78) }) }).signs;
  }
}

function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 - Math.PI / 2;
    const q = k % 2 ? r * 0.72 : r;
    ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.closePath();
}

// top = up to 3 { username, wealth }, richest first. Missing places show a question mark.
export function drawBoard(top = [], fmt = String) {
  const c = document.createElement('canvas');
  const [W, H] = [(c.width = 1600), (c.height = 800)];
  const ctx = c.getContext('2d');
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
  fitText(ctx, 'أغنى 3 سكان هالأسبوع', W / 2, 125, W - 200, 104, '"Reem Kufi", Cairo, sans-serif');

  const medals = ['#ffc94d', '#d5dbe2', '#d98a4e'];
  for (let k = 0; k < 3; k++) {
    const y = 290 + k * 180;
    const t = top[k];
    ctx.fillStyle = t ? 'rgba(255, 220, 150, 0.16)' : 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(80, y - 76, W - 160, 152);
    star(ctx, W - 175, y, 70);
    ctx.fillStyle = medals[k];
    ctx.fill();
    ctx.fillStyle = '#2a1606';
    ctx.textAlign = 'center';
    fitText(ctx, String(k + 1), W - 175, y + 6, 90, 84, 'Cairo, sans-serif', 900);
    ctx.fillStyle = t ? '#fff6e6' : 'rgba(255, 246, 230, 0.6)';
    if (t) {
      ctx.textAlign = 'right';
      ctx.direction = 'ltr';
      fitText(ctx, '@' + t.username, W - 290, y + 6, 800, 92, 'Cairo, sans-serif', 900);
      ctx.fillStyle = '#ffc94d';
      ctx.textAlign = 'left';
      ctx.direction = 'rtl';
      fitText(ctx, `${fmt(t.wealth)} قرش`, 120, y + 6, 350, 64);
      ctx.direction = 'rtl';
    } else fitText(ctx, '؟', W / 2, y + 4, 300, 110, 'Cairo, sans-serif', 900);
  }
  return c;
}

export class Mall {
  constructor(scene, materials) {
    this.materials = materials;
    this.group = new THREE.Group();
    this.group.position.set(MALL_POS.x, 0, MALL_POS.z);
    scene.add(this.group);
    // what a tap on the mall hits
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(LEN + 2, MALL_TOP, LEN + 2).translate(0, MALL_TOP / 2, 0), new THREE.MeshBasicMaterial({ visible: false }));
    this.sig = null;
  }

  // apartments / shops: { number: username }, top: the billboard
  update({ apartments, shops, top }, fmt) {
    const sig = JSON.stringify([apartments, shops, top]);
    if (sig === this.sig) return;
    this.sig = sig;
    this.clear();
    this._building(apartments, shops);
    const board = new THREE.MeshBasicMaterial({ map: texture(drawBoard(top, fmt)), color: new THREE.Color(0.8, 0.8, 0.8) });
    for (const side of [1, -1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.w, BOARD.h), board);
      m.position.set(0, BOARD.y, side * 0.31);
      if (side < 0) m.rotation.y = Math.PI;
      this.group.add(m);
    }
    this.group.add(this.hit);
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

      // shops at street level
      for (let k = 0; k < BAYS; k++) {
        const n = side * BAYS + k + 1;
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

      // apartments: an open gallery on every floor, one door per bay
      for (let f = 0; f < FLOORS; f++) {
        const y = GROUND + f * FLOOR;
        box('solid', at(0, y + 0.1, 0.6, LEN, 0.2, 1.2), shade(STONE, 0.86));
        box('solid', at(0, y + 0.55, 1.12, LEN, 0.8, 0.1), shade(STONE, 0.97));
        box('solid', at(0, y + 1.0, 1.12, LEN, 0.1, 0.2), WOOD);
        for (let k = 0; k <= BAYS; k++) batch.add('solid', G.oct, at(bayX(k) - BAY / 2, y + FLOOR / 2, 1.05, 0.11, FLOOR, 0.11), shade(STONE, 1.05));
        for (let k = 0; k < BAYS; k++) {
          const n = f * MALL.shops + side * BAYS + k + 1;
          const x = bayX(k);
          const owner = apartments[n];
          box('solid', at(x - 0.6, y + 1.35, 0.03, 1.25, 2.3, 0.08), shade(STONE, 0.7));
          box('solid', at(x - 0.6, y + 1.3, 0.06, 1.0, 2.1, 0.1), DOORS[(n * 3 + f) % DOORS.length]);
          box('gold', at(x - 0.25, y + 1.3, 0.13, 0.08, 0.16, 0.05), GOLD);
          // somebody lives here: the light is on
          box('solid', at(x + 0.75, y + 1.65, 0.03, 1.05, 1.3, 0.08), WOOD);
          box(owner ? 'window' : 'solid', at(x + 0.75, y + 1.65, 0.07, 0.85, 1.1, 0.08), owner ? '#ffc47a' : DARK);
          box('lantern', at(x + 0.05, y + 2.62, 0.5, 0.16, 0.24, 0.16), '#ffb347');
          signs.add(owner ? ltr(`@${owner}`) : `شقة ${n}`, at(x, y + 0.56, 1.19), owner ? 2.5 : 2.0, owner ? 0.62 : 0.5, owner ? '#7a2e12' : '#cdb68c', owner ? '#ffe9bd' : '#5a4020');
        }
      }
      // the name of the mall over the last floor
      signs.add('مجمّع مدينتنا', at(0, ROOF + 1.0, 0.35), 6.4, 1.6, '#1d4f4a', '#ffc94d');
    });

    // the billboard on its frame
    const { w, h, y } = BOARD;
    box('solid', mat(0, y, 0, w + 0.7, h + 0.7, 0.55), '#3a2414');
    for (const s of [-1, 1]) {
      box('gold', mat(0, y + s * (h / 2 + 0.25), 0, w + 0.9, 0.3, 0.72), GOLD);
      box('gold', mat(s * (w / 2 + 0.25), y, 0, 0.3, h + 0.7, 0.72), GOLD);
    }
    for (const x of [-5.5, 0, 5.5]) box('solid', mat(x, ROOF + 1.2, 0, 0.45, 2.4, 0.45), '#3a2e25');
    for (let k = 0; k <= 12; k++) batch.add('lantern', G.sphere, mat(-w / 2 + (k * w) / 12, y + h / 2 + 0.55, 0, 0.16, 0.16, 0.16), '#ffbe5c');

    for (const m of Object.values(batch.build(this.materials, { shadows: ['solid', 'gold'] }))) this.group.add(m);
    this.group.add(signs.build());
  }
}
