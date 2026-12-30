import * as THREE from 'three';
import { Batch } from './batch.js';
import { mulberry32, hashString, pick } from './rng.js';
import { Signs, ltr } from './signs.js';

// ---- City layout constants -------------------------------------------------
export const B = 20; // block size
export const W = 6; // street width
export const S = B + W; // grid step
export const N = 3; // blocks from center to edge (7x7 grid)
export const R = N * S + B / 2 + W; // inner face of the city wall
export const NORTH_GATE = S / 2; // the street to the northern gate runs along z at this x
export const SOUQ_Z = S / 2; // the main souq street runs along x at this z

const STONE = ['#e8d5b0', '#dcc29a', '#e6cfa3', '#d4b48a', '#efe0c2', '#cdb08a', '#e2c9a0', '#f1e9da', '#e0b9a0', '#d9c3a5'];
const WOOD = ['#6b4226', '#7a4b2a', '#5a3820', '#83553a'];
const DOMES = ['#f2ece0', '#f2ece0', '#3aa39a', '#2f7f78', '#d8c7a6'];
const FABRIC = ['#c0392b', '#e67e22', '#2e86ab', '#8e44ad', '#27ae60', '#f1c40f', '#d35400', '#b03a5b'];
const SPICE = ['#c0392b', '#f1c40f', '#e67e22', '#8d5524', '#6a8d2f', '#d35400', '#7b3f00'];
const DARK = '#2a1d14';
const METAL = '#3a2e25';

// ---- Shared template geometries ---------------------------------------------
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  oct: new THREE.CylinderGeometry(1, 1, 1, 8),
  cone: new THREE.ConeGeometry(1, 1, 10),
  dome: new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
  sphere: new THREE.SphereGeometry(1, 12, 8),
  halfDisc: new THREE.CylinderGeometry(1, 1, 1, 14, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2),
};

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
export function mat(x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}
const frame = (x, z, yaw, y = 0) => mat(x, y, z, 1, 1, 1, 0, yaw, 0);
const inF = (F, ...a) => F.clone().multiply(mat(...a));

export function archGeometry(width, height, openW, springY, depth, curveSegments = 16) {
  const a = width / 2;
  const r = openW / 2;
  const s = new THREE.Shape();
  s.moveTo(-a, 0);
  s.lineTo(-r, 0);
  s.lineTo(-r, springY);
  s.absarc(0, springY, r, Math.PI, 0, true);
  s.lineTo(r, 0);
  s.lineTo(a, 0);
  s.lineTo(a, height);
  s.lineTo(-a, height);
  s.lineTo(-a, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments });
  g.translate(0, 0, -depth / 2);
  return g;
}

export function createMaterials() {
  return {
    solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }),
    gold: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.85 }),
    water: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.3 }),
    // Basic (unlit) so they glow; their brightness is driven by day/night.
    lantern: new THREE.MeshBasicMaterial({ vertexColors: true }),
    window: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
}

// ---- The builder ------------------------------------------------------------
// owners[k] = { username, color } owns house lot k+1. Lots are counted from the square
// outwards, so lot 1 is the best spot; lots 1..100 are the free homes, in join order.
// market = [{ username, color, type: 'stall' | 'shop' }], oldest first: the shops of people who live in
// an apartment, and the stalls the stall market (bazaar.js) has no place for. Each takes one place in the souq, the nearest to `marketX` first.
// flat = [{ x0, x1, z0, z1 }]: ground outside the walls kept free of dunes and palms (the stall market, the stadium).
// reserved = blocks [i, j] kept free of houses (the mall); keep them outside lots 1..100.
// open(x, z) = true where no shop of the souq may stand (in front of the mosque).
export function buildCity(scene, materials, { seed = 7, owners = [], buildings = 100, reserved = [], market = [], marketX = 0, flat = [], open = null } = {}) {
  const mainRng = mulberry32(seed);
  const added = [];
  const sceneAdd = (o) => {
    scene.add(o);
    added.push(o);
  };
  let rng = mainRng;
  const batch = new Batch();
  const plots = []; // future ownership: stalls, houses...
  const lights = []; // world positions of lanterns (some get real point lights)
  const r = () => rng();
  const box = (key, M, color) => batch.add(key, G.box, M, color);

  const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

  // Ground: desert sand outside, paving inside the walls.
  {
    const dunes = new THREE.PlaneGeometry(1400, 1400, 140, 140).rotateX(-Math.PI / 2);
    const pos = dunes.attributes.position;
    const col = [];
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const d = Math.max(Math.abs(x), Math.abs(z));
      let k = THREE.MathUtils.smoothstep(d, R + 14, R + 90);
      const away = flat.reduce((a, f) => a * THREE.MathUtils.smoothstep(Math.max(f.x0 - x, x - f.x1, f.z0 - z, z - f.z1), 12, 60), 1);
      k *= away;
      const h = (Math.sin(x * 0.021) * Math.cos(z * 0.017) * 9 + Math.sin(x * 0.05 + z * 0.03) * 3 + 6) * k;
      pos.setY(i, h - 0.05 - 0.25 * away); // level with the pavement where the market stands
      c.set('#d6b07a').lerp(new THREE.Color('#e7c48e'), 0.5 + 0.5 * Math.sin(x * 0.03 + z * 0.04));
      col.push(c.r, c.g, c.b);
    }
    dunes.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    dunes.computeVertexNormals();
    const m = new THREE.Mesh(dunes, materials.solid);
    m.receiveShadow = true;
    sceneAdd(m);
    box('solid', mat(0, -0.05, 0, R * 2 + 6, 0.1, R * 2 + 6), '#b9a07c');
  }

  // ---- Houses ---------------------------------------------------------------
  function subdivide(rc, out, depth = 0) {
    const w = rc.x1 - rc.x0;
    const d = rc.z1 - rc.z0;
    if ((w < 6.5 && d < 6.5) || (depth > 2 && w < 8 && d < 8 && r() < 0.35)) return out.push(rc);
    if (w >= d) {
      const cut = rc.x0 + w * (0.35 + r() * 0.3);
      subdivide({ ...rc, x1: cut }, out, depth + 1);
      subdivide({ ...rc, x0: cut }, out, depth + 1);
    } else {
      const cut = rc.z0 + d * (0.35 + r() * 0.3);
      subdivide({ ...rc, z1: cut }, out, depth + 1);
      subdivide({ ...rc, z0: cut }, out, depth + 1);
    }
  }

  function facade(F, L, floors, stone, opts = {}) {
    const darker = shade(stone, 0.82);
    const wood = pick(rng, WOOD);
    const doorX = (r() - 0.5) * Math.max(0, L - 3.2);
    const hasDoor = !opts.noDoor && L >= 3;
    if (hasDoor) {
      box('solid', inF(F, doorX, 1.35, 0.03, 1.7, 2.7, 0.08), shade(stone, 1.08));
      box('solid', inF(F, doorX, 1.05, 0.06, 1.15, 2.1, 0.1), wood);
      batch.add('solid', G.halfDisc, inF(F, doorX, 2.1, 0.06, 0.575, 0.575, 0.1), wood);
      if (r() < 0.6) {
        const lx = doorX + (r() < 0.5 ? -1.15 : 1.15);
        box('solid', inF(F, lx, 2.9, 0.22, 0.07, 0.07, 0.45), METAL);
        box('lantern', inF(F, lx, 2.62, 0.42, 0.26, 0.38, 0.26), '#ffb347');
        batch.add('solid', G.cone, inF(F, lx, 2.9, 0.42, 0.2, 0.18, 0.2), METAL);
        lights.push(new THREE.Vector3(lx, 2.62, 0.42).applyMatrix4(F));
      }
    }
    for (let f = 1; f < floors; f++) {
      const y = f * 3.2 + 1.3;
      const count = Math.floor((L - 1.2) / 2.6);
      for (let k = 0; k < count; k++) {
        const x = -(count - 1) * 1.3 + k * 2.6;
        if (L > 4 && r() < 0.2) {
          box('solid', inF(F, x, y - 0.1, 0.3, 1.45, 1.75, 0.6), wood);
          box('solid', inF(F, x, y + 0.86, 0.32, 1.65, 0.14, 0.72), shade(wood, 0.8));
          box('solid', inF(F, x, y - 1.05, 0.2, 1.2, 0.2, 0.4), darker);
          box(r() < 0.35 ? 'window' : 'solid', inF(F, x, y - 0.1, 0.61, 1.1, 1.2, 0.02), r() < 0.35 ? '#ffcf8a' : DARK);
        } else {
          const lit = r() < 0.32;
          const k2 = lit ? 'window' : 'solid';
          const c = lit ? '#ffc47a' : DARK;
          box(k2, inF(F, x, y, 0.03, 0.8, 1.1, 0.1), c);
          batch.add(k2, G.halfDisc, inF(F, x, y + 0.55, 0.03, 0.4, 0.4, 0.1), c);
          box('solid', inF(F, x, y - 0.62, 0.1, 1.0, 0.1, 0.22), darker);
        }
      }
    }
    return hasDoor ? doorX : null;
  }

  function house(bx, bz, rc, id, owner) {
    // every house has its own random stream, so making one taller never changes the others
    rng = mulberry32(hashString(id));
    // a small one-person house: at most HOUSE x HOUSE, kept against the street;
    // what is left of the lot becomes a little yard
    const lot = rc;
    rc = { ...rc };
    const HOUSE = 5;
    const fit = (a0, a1, edge0, edge1) => {
      if (a1 - a0 <= HOUSE) return [a0, a1];
      if (edge0) return [a0, a0 + HOUSE];
      if (edge1) return [a1 - HOUSE, a1];
      const m = (a0 + a1) / 2;
      return [m - HOUSE / 2, m + HOUSE / 2];
    };
    [rc.x0, rc.x1] = fit(rc.x0, rc.x1, rc.x0 <= -B / 2 + 0.01, rc.x1 >= B / 2 - 0.01);
    [rc.z0, rc.z1] = fit(rc.z0, rc.z1, rc.z0 <= -B / 2 + 0.01, rc.z1 >= B / 2 - 0.01);
    if (rc.x1 - rc.x0 < lot.x1 - lot.x0 - 0.01 || rc.z1 - rc.z0 < lot.z1 - lot.z0 - 0.01) {
      box('solid', mat(bx + (lot.x0 + lot.x1) / 2, 0.03, bz + (lot.z0 + lot.z1) / 2, lot.x1 - lot.x0 - 0.2, 0.06, lot.z1 - lot.z0 - 0.2), '#d9bf94');
    }
    const w = rc.x1 - rc.x0;
    const d = rc.z1 - rc.z0;
    const cx = bx + (rc.x0 + rc.x1) / 2;
    const cz = bz + (rc.z0 + rc.z1) / 2;
    // every house is the same: one floor. "كبّر بيتك" adds one floor to the owner's home.
    const floors = owner ? 1 + (owner.floors || 0) : 1;
    const h = floors * 3.2 + 0.3;
    let stone = pick(rng, STONE);
    if (owner) stone = '#f3e4c4';
    box('solid', mat(cx, h / 2, cz, w, h, d), stone);
    box('solid', mat(cx, 0.25, cz, w + 0.06, 0.5, d + 0.06), shade(stone, 0.78));
    box('solid', mat(cx, h - 0.55, cz, w + 0.18, 0.22, d + 0.18), shade(stone, 0.86));
    // parapet
    const pc = shade(stone, 0.95);
    box('solid', mat(cx, h + 0.3, rc.z0 + bz + 0.12, w, 0.6, 0.24), pc);
    box('solid', mat(cx, h + 0.3, rc.z1 + bz - 0.12, w, 0.6, 0.24), pc);
    box('solid', mat(rc.x0 + bx + 0.12, h + 0.3, cz, 0.24, 0.6, d), pc);
    box('solid', mat(rc.x1 + bx - 0.12, h + 0.3, cz, 0.24, 0.6, d), pc);
    const m = Math.min(w, d);
    if (m >= 5 && r() < 0.22) {
      const rad = m * 0.26;
      const dc = pick(rng, DOMES);
      batch.add('solid', G.cyl, mat(cx, h + 0.45, cz, rad * 1.02, 0.9, rad * 1.02), shade(stone, 0.95));
      batch.add('solid', G.dome, mat(cx, h + 0.9, cz, rad, rad * 0.95, rad), dc);
      batch.add('gold', G.cone, mat(cx, h + 0.9 + rad * 0.95 + 0.3, cz, 0.08, 0.6, 0.08), '#d4a94a');
    } else if (m >= 4 && r() < 0.25) {
      const rw = m * 0.4;
      box('solid', mat(cx + (r() - 0.5) * (w - rw) * 0.6, h + 1.2, cz + (r() - 0.5) * (d - rw) * 0.6, rw, 2.4, rw), shade(stone, 1.03));
    }
    if (r() < 0.12) {
      // little rooftop garden
      batch.add('solid', G.sphere, mat(cx + w * 0.25, h + 0.7, cz - d * 0.2, 0.7, 0.6, 0.7), '#5b8a3c');
    }
    const faces = [];
    if (Math.abs(rc.z1 - B / 2) < 0.01) faces.push({ x: cx, z: bz + rc.z1, yaw: 0, L: w });
    if (Math.abs(rc.z0 + B / 2) < 0.01) faces.push({ x: cx, z: bz + rc.z0, yaw: Math.PI, L: w });
    if (Math.abs(rc.x1 - B / 2) < 0.01) faces.push({ x: bx + rc.x1, z: cz, yaw: Math.PI / 2, L: d });
    if (Math.abs(rc.x0 + B / 2) < 0.01) faces.push({ x: bx + rc.x0, z: cz, yaw: -Math.PI / 2, L: d });
    const doors = []; // { x, z, yaw }: in the wall, looking out to the street
    faces.forEach((f, i) => {
      const along = facade(frame(f.x, f.z, f.yaw), f.L, floors, stone, { noDoor: i > 0 && r() < 0.5 });
      if (along !== null) doors.push({ x: f.x + Math.cos(f.yaw) * along, z: f.z - Math.sin(f.yaw) * along, yaw: f.yaw });
    });
    let top = h + 1;
    if (owner) {
      // flag in the owner's colour on the roof
      const fx = rc.x0 + bx + 0.6;
      const fz = rc.z0 + bz + 0.6;
      batch.add('gold', G.cyl, mat(fx, h + 2.5, fz, 0.07, 5, 0.07), '#d4a94a');
      box('solid', mat(fx + 0.9, h + 4.3, fz, 1.8, 1.1, 0.06), owner.color);
      // owner's lit band under the roof
      box('lantern', mat(cx, h - 0.95, cz, w + 0.08, 0.12, d + 0.08), owner.color);
      top = h + 5.5;
    }
    // the owner's stall (cart in the street in front of the door) and shop (annex beside the house)
    const extras = {};
    if (owner && faces.length) {
      // not on the souq street (its stalls are already there): use a quiet side street if the house has one
      const quiet = faces.filter((g) => Math.abs(g.z - SOUQ_Z) > W);
      const fs = [...quiet, ...faces.filter((g) => !quiet.includes(g))];
      faces.length = 0;
      faces.push(...fs);
      const f = faces[0];
      const F = frame(f.x, f.z, f.yaw);
      if (owner.shop) extras.shop = shopAnnex(faces[1] ? frame(faces[1].x, faces[1].z, faces[1].yaw) : F, faces[1] ? 0 : -f.L / 2 + 1.3, owner.color);
      if (owner.stall) extras.stall = cart(F, faces[1] || !owner.shop ? 0 : 1.3);
    }
    plots.push({ id, type: owner ? 'building' : 'house', x: cx, z: cz, w, d, h, top, labelY: h + 1.4, doors, ...extras, owner: owner ? owner.username : null });
    rng = mainRng;
  }

  // a small wooden market cart (بسطة) standing in the street, `along` metres along the facade
  function cart(F, along) {
    const wood = '#7a4b2a';
    const fab = FABRIC[Math.floor(r() * FABRIC.length)];
    const z = 1.35;
    box('solid', inF(F, along, 0.85, z, 1.7, 0.12, 0.95), shade(wood, 1.2));
    box('solid', inF(F, along, 0.62, z, 1.6, 0.4, 0.85), wood);
    for (const sx of [-1, 1]) batch.add('solid', G.cyl, inF(F, along + sx * 0.55, 0.32, z + 0.48, 0.3, 0.08, 0.3, 0, 0, Math.PI / 2), METAL);
    for (const [px, pz] of [[-0.78, -0.4], [0.78, -0.4], [-0.78, 0.4], [0.78, 0.4]]) box('solid', inF(F, along + px, 1.45, z + pz, 0.06, 1.2, 0.06), wood);
    box('solid', inF(F, along, 2.08, z, 1.9, 0.06, 1.15, 0.12, 0, 0), fab);
    box('solid', inF(F, along, 2.085, z, 0.4, 0.065, 1.15, 0.12, 0, 0), '#f6ead2');
    for (let g = 0; g < 3; g++) batch.add('solid', G.cone, inF(F, along - 0.5 + g * 0.5, 1.05, z, 0.2, 0.28, 0.2), pick(rng, SPICE));
    const p = new THREE.Vector3(along, 2.6, z).applyMatrix4(F);
    return { x: p.x, y: p.y, z: p.z };
  }

  // the owner's دكان: a little one-room shop with an awning, built out from the house wall
  function shopAnnex(F, along, color, goods) {
    const stone = '#ead7b3';
    const sw = 2.4;
    const sd = 1.9;
    const sh = 2.7;
    box('solid', inF(F, along, sh / 2, sd / 2, sw, sh, sd), stone);
    box('solid', inF(F, along, sh + 0.12, sd / 2, sw + 0.15, 0.24, sd + 0.1), shade(stone, 0.85));
    // open shop front with goods inside
    box('window', inF(F, along, 1.15, sd + 0.01, 1.7, 1.5, 0.04), '#ffcf8a');
    box('solid', inF(F, along, 0.45, sd + 0.15, 1.9, 0.9, 0.3), '#6b4226');
    for (let g = 0; g < 4; g++) box('solid', inF(F, along - 0.6 + g * 0.4, 1.0, sd + 0.15, 0.25, 0.2, 0.22), goods ? goods[g] : pick(rng, SPICE));
    // striped awning in the owner's colour + sign board
    box('solid', inF(F, along, 2.2, sd + 0.45, sw + 0.1, 0.06, 0.95, 0.35, 0, 0), color);
    box('solid', inF(F, along, 2.205, sd + 0.45, 0.5, 0.065, 0.95, 0.35, 0, 0), '#f6ead2');
    box('solid', inF(F, along, sh - 0.25, sd + 0.03, 1.9, 0.38, 0.06), '#5a3820');
    const p = new THREE.Vector3(along, sh + 0.9, sd / 2).applyMatrix4(F);
    return { x: p.x, y: p.y, z: p.z };
  }

  function emptyLot(l) {
    const { bx, bz, rc } = l;
    const w = rc.x1 - rc.x0 - 0.6;
    const d = rc.z1 - rc.z0 - 0.6;
    const cx = bx + (rc.x0 + rc.x1) / 2;
    const cz = bz + (rc.z0 + rc.z1) / 2;
    const c = '#cdb38c';
    box('solid', mat(cx, 0.03, cz, w, 0.06, d), '#d9bf94');
    box('solid', mat(cx, 0.15, cz - d / 2, w, 0.3, 0.3), c);
    box('solid', mat(cx, 0.15, cz + d / 2, w, 0.3, 0.3), c);
    box('solid', mat(cx - w / 2, 0.15, cz, 0.3, 0.3, d), c);
    box('solid', mat(cx + w / 2, 0.15, cz, 0.3, 0.3, d), c);
    plots.push({ id: l.id, type: 'empty', x: cx, z: cz, top: 1, owner: null });
  }

  function courtyard(bx, bz, rc) {
    const cx = bx + (rc.x0 + rc.x1) / 2;
    const cz = bz + (rc.z0 + rc.z1) / 2;
    box('solid', mat(cx, 0.04, cz, rc.x1 - rc.x0, 0.08, rc.z1 - rc.z0), '#c98f62');
    batch.add('solid', G.cyl, mat(cx, 1.2, cz, 0.18, 2.4, 0.18), '#6b4a2f');
    batch.add('solid', G.sphere, mat(cx, 3.0, cz, 1.6, 1.3, 1.6), '#4e7d35');
    batch.add('solid', G.sphere, mat(cx + 0.6, 3.5, cz - 0.4, 1.0, 0.9, 1.0), '#5f9142');
  }

  const lots = [];
  function residentialBlock(i, j) {
    const bx = i * S;
    const bz = j * S;
    const rects = [];
    subdivide({ x0: -B / 2, x1: B / 2, z0: -B / 2, z1: B / 2 }, rects);
    rects.forEach((rc, k) => {
      const touches = rc.x0 <= -B / 2 + 0.01 || rc.x1 >= B / 2 - 0.01 || rc.z0 <= -B / 2 + 0.01 || rc.z1 >= B / 2 - 0.01;
      if (touches) {
        const cx = bx + (rc.x0 + rc.x1) / 2;
        const cz = bz + (rc.z0 + rc.z1) / 2;
        lots.push({ bx, bz, rc, id: `house-${i}_${j}-${k}`, d: Math.hypot(cx, cz), big: Math.min(rc.x1 - rc.x0, rc.z1 - rc.z0) >= 4 });
      } else courtyards.push({ bx, bz, rc, block: `${i}_${j}` });
    });
  }
  const courtyards = [];

  // ---- Palm tree --------------------------------------------------------------
  function palm(x, z, hgt = 7 + r() * 3) {
    const lean = (r() - 0.5) * 0.25;
    const segs = 7;
    let px = x;
    let pz = z;
    for (let s = 0; s < segs; s++) {
      const y = (s + 0.5) * (hgt / segs);
      px = x + Math.sin(lean) * y * 0.5 * (s / segs);
      batch.add('solid', G.cyl, mat(px, y, pz, 0.26 - s * 0.015, hgt / segs + 0.05, 0.26 - s * 0.015), s % 2 ? '#8a6a45' : '#7a5c3b');
    }
    const top = new THREE.Vector3(px, hgt, pz);
    const fg = new THREE.BoxGeometry(0.55, 0.06, 3.4).translate(0, 0, 1.7);
    const n = 9;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + r() * 0.3;
      const M = new THREE.Matrix4().makeTranslation(top.x, top.y, top.z).multiply(mat(0, 0, 0, 1, 1, 1, 0, a, 0)).multiply(mat(0, 0, 0, 1, 1, 1, 0.35 + r() * 0.35, 0, 0));
      batch.add('solid', fg, M, k % 2 ? '#4f7a3a' : '#5d8c42');
    }
    batch.add('solid', G.sphere, mat(top.x, top.y - 0.2, top.z, 0.45, 0.4, 0.45), '#a36b2a');
  }

  // ---- Souq stalls (plots for the "بسطة" step) ----------------------------------
  let stallId = 0;
  const signs = new Signs();
  function stall(F, wx, wz, owner) {
    // always the same random picks, so a purchase never changes the rest of the city
    const fab = pick(rng, FABRIC);
    const wood = pick(rng, WOOD);
    const spice = Array.from({ length: 4 }, () => pick(rng, SPICE));
    const id = `stall-${++stallId}`;
    if (!owner) return; // stalls belong in the market outside the gate; only what people living in the mall bought stands here
    plots.push({ id, type: 'stall', x: wx, z: wz, top: 3.3, ownerId: owner ? owner.username : null });
    if (owner) signs.add(`${owner.type === 'shop' ? 'دكان' : 'بسطة'} ${ltr('@' + owner.username)}`, inF(F, 0, 3.05, owner.type === 'shop' ? 1.98 : 1.85), 2.88, 0.72, '#7a2e12', '#ffe9bd');
    if (owner?.type === 'shop') return void shopAnnex(F, 0, owner.color, spice);
    box('solid', inF(F, 0, 0.5, 0.75, 2.4, 1.0, 0.95), wood);
    box('solid', inF(F, 0, 1.02, 0.75, 2.5, 0.06, 1.05), shade(wood, 1.25));
    for (const [px, pz] of [[-1.2, 0.15], [1.2, 0.15], [-1.2, 1.5], [1.2, 1.5]]) box('solid', inF(F, px, 1.25, pz, 0.1, pz > 1 ? 2.2 : 2.7, 0.1), wood);
    box('solid', inF(F, 0, 2.5, 0.95, 2.75, 0.07, 2.0, 0.22, 0, 0), owner ? owner.color : fab);
    // stripes on the awning
    box('solid', inF(F, 0, 2.505, 0.95, 0.5, 0.075, 2.0, 0.22, 0, 0), '#f6ead2');
    for (let g = 0; g < 4; g++) {
      batch.add('solid', G.cone, inF(F, -0.9 + g * 0.6, 1.2, 0.72, 0.22, 0.32, 0.22), spice[g]);
    }
  }

  // ---- String lights across the souq --------------------------------------------
  const bulbs = [];
  function stringLights(x0, x1) {
    for (let x = x0; x < x1 - 2; x += 3.2) {
      const a = new THREE.Vector3(x, 5.6, SOUQ_Z - W / 2 + 0.2);
      const b = new THREE.Vector3(x + 3.2, 5.6, SOUQ_Z + W / 2 - 0.2);
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        const p = a.clone().lerp(b, t);
        p.y -= Math.sin(t * Math.PI) * 0.9;
        bulbs.push(p);
      }
    }
  }

  // ---- Lay out the blocks ---------------------------------------------------------
  for (let i = -N; i <= N; i++) {
    for (let j = -N; j <= N; j++) {
      if (i === 0 && j === 0) continue; // central square
      if (i === 0 && j === -1) continue; // the khan
      residentialBlock(i, j);
    }
  }
  // Only `buildings` lots are built (nearest to the square first); owner k gets lot k.
  // The rest of the land stays empty (marked foundations) for the city to grow into.
  const taken = new Set(reserved.map(([i, j]) => `${i * S},${j * S}`));
  const sorted = lots.filter((l) => !taken.has(`${l.bx},${l.bz}`)).sort((a, b) => a.d - b.d || a.id.localeCompare(b.id));
  const built = new Set();
  sorted.slice(0, buildings).forEach((l, k) => {
    house(l.bx, l.bz, l.rc, l.id, owners[k]);
    plots[plots.length - 1].lot = k + 1;
    built.add(`${l.bx},${l.bz}`);
  });
  for (const l of sorted.slice(buildings)) emptyLot(l);
  for (const c of courtyards) if (built.has(`${c.bx},${c.bz}`)) courtyard(c.bx, c.bz, c.rc);

  // Places along the main street for the shops of people who live in an apartment; the others stay empty
  const places = [];
  for (let i = -N; i <= N; i++) {
    for (let k = 0; k < 6; k++) {
      const x = i * S - B / 2 + 2.9 + k * 3.0;
      if (i !== 0) places.push([frame(x, B / 2, 0), x, B / 2 + 0.8]);
      if (!open?.(x, B / 2 + W + 1)) places.push([frame(x, B / 2 + W, Math.PI), x, B / 2 + W - 0.8]);
    }
  }
  // the mall's side of the street fills up first
  const far = ([, x, z]) => Math.abs(x - marketX) + (z < SOUQ_Z ? 10 : 0);
  const near = [...places].sort((a, b) => far(a) - far(b) || a[1] - b[1]);
  for (const p of places) stall(...p, market[near.indexOf(p)]);
  stringLights(-R + 2, R - 2);

  // Arches across the souq
  const archG = archGeometry(W + 1.2, 8, W - 1.6, 4.6, 1.4);
  for (const i of [-3, -2, -1, 1, 2, 3]) {
    const x = i * S - B / 2 + 0.7;
    const stone = pick(rng, STONE);
    if (open?.(x, SOUQ_Z + W)) continue; // the mosque's garden stays in sight
    batch.add('solid', archG, mat(x, 0, SOUQ_Z, 1, 1, 1, 0, Math.PI / 2, 0), stone);
    box('solid', mat(x, 8.15, SOUQ_Z, 1.7, 0.3, W + 1.6), shade(stone, 0.85));
    for (let k = -3; k <= 3; k++) box('solid', mat(x, 8.6, SOUQ_Z + k * 1.05, 1.4, 0.6, 0.5), shade(stone, 0.92));
    box('lantern', mat(x, 6.6, SOUQ_Z, 0.35, 0.5, 0.35), '#ffb347');
    box('solid', mat(x, 7.3, SOUQ_Z, 0.05, 1.0, 0.05), METAL);
    lights.push(new THREE.Vector3(x, 6.6, SOUQ_Z));
  }

  // ---- Central square --------------------------------------------------------------
  box('solid', mat(0, 0.04, 0, B, 0.08, B), '#e6d6b8');
  batch.add('solid', G.oct, mat(0, 0.07, 0, 9.5, 0.08, 9.5, 0, Math.PI / 8, 0), '#c98f62');
  batch.add('solid', G.oct, mat(0, 0.09, 0, 8.6, 0.08, 8.6, 0, Math.PI / 8, 0), '#efe3cc');
  for (const [x, z] of [[-8, -8], [8, -8], [-8, 8], [8, 8], [-8.5, 0], [8.5, 0]]) palm(x, z);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * 6.8;
    const z = Math.sin(a) * 6.8;
    box('solid', mat(x, 1.5, z, 0.16, 3, 0.16), METAL);
    box('lantern', mat(x, 3.2, z, 0.38, 0.5, 0.38), '#ffbe5c');
    batch.add('solid', G.cone, mat(x, 3.6, z, 0.3, 0.3, 0.3), METAL);
    lights.push(new THREE.Vector3(x, 3.2, z));
    if (k % 2 === 0) box('solid', mat(Math.cos(a) * 5.4, 0.45, Math.sin(a) * 5.4, 1.8, 0.18, 0.6, 0, -a + Math.PI / 2, 0), '#7a4b2a');
  }

  // ---- The khan: big domed building facing the square ---------------------------------
  {
    const cx = 0;
    const cz = -S;
    const stone = '#e4cfa6';
    box('solid', mat(cx, 3.8, cz, 17, 7.6, 17), stone);
    box('solid', mat(cx, 0.3, cz, 17.1, 0.6, 17.1), shade(stone, 0.78));
    box('solid', mat(cx, 7.1, cz, 17.4, 0.3, 17.4), shade(stone, 0.85));
    for (let k = -7; k <= 7; k++) {
      for (const sz of [-1, 1]) box('solid', mat(cx + k * 1.15, 7.9, cz + sz * 8.4, 0.6, 0.7, 0.3), shade(stone, 0.92));
      for (const sx of [-1, 1]) box('solid', mat(cx + sx * 8.4, 7.9, cz + k * 1.15, 0.3, 0.7, 0.6), shade(stone, 0.92));
    }
    batch.add('solid', G.oct, mat(cx, 8.6, cz, 5.6, 2.0, 5.6), shade(stone, 1.05));
    batch.add('solid', G.dome, mat(cx, 9.6, cz, 5.4, 5.6, 5.4), '#3aa39a');
    batch.add('gold', G.cyl, mat(cx, 15.6, cz, 0.12, 1.4, 0.12), '#d4a94a');
    batch.add('gold', G.sphere, mat(cx, 16.4, cz, 0.35, 0.35, 0.35), '#d4a94a');
    for (const [dx, dz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) {
      batch.add('solid', G.cyl, mat(cx + dx, 8.0, cz + dz, 1.7, 0.9, 1.7), shade(stone, 1.03));
      batch.add('solid', G.dome, mat(cx + dx, 8.4, cz + dz, 1.6, 1.6, 1.6), '#f2ece0');
    }
    // arcade facing the square
    const F = frame(cx, cz + 8.5, 0);
    const arcG = archGeometry(2.3, 5.2, 1.6, 3.4, 0.6);
    for (let k = -3; k <= 3; k++) {
      batch.add('solid', arcG, inF(F, k * 2.3, 0, 0.5, 1, 1, 1), shade(stone, 1.06));
      box(k === 0 ? 'solid' : 'window', inF(F, k * 2.3, 1.9, 0.04, 1.6, 3.6, 0.05), k === 0 ? '#5a3820' : '#ffbe73');
      if (k % 2 === 0) {
        box('lantern', inF(F, k * 2.3, 3.6, 0.6, 0.3, 0.42, 0.3), '#ffb347');
        lights.push(new THREE.Vector3(k * 2.3, 3.6, 0.6).applyMatrix4(F));
      }
    }
    box('solid', inF(F, 0, 5.45, 0.5, 16.3, 0.5, 0.8), shade(stone, 0.86));
    for (let k = -3; k <= 3; k++) facade(frame(cx + k * 2.3, cz - 8.5, Math.PI), 2.2, 2, stone, { noDoor: true });
    plots.push({ id: 'khan', type: 'landmark', x: cx, z: cz, top: 17, ownerId: null });
  }

  // ---- City walls ----------------------------------------------------------------------
  {
    const wallC = '#cfae80';
    const H = 9;
    const T = 2.2;
    const wall = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const yaw = Math.atan2(x1 - x0, z1 - z0);
      const mx = (x0 + x1) / 2;
      const mz = (z0 + z1) / 2;
      box('solid', mat(mx, H / 2, mz, T, H, len, 0, yaw, 0), wallC);
      box('solid', mat(mx, 0.6, mz, T + 0.3, 1.2, len, 0, yaw, 0), shade(wallC, 0.8));
      const n = Math.floor(len / 1.7);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        box('solid', mat(x0 + (x1 - x0) * t, H + 0.55, z0 + (z1 - z0) * t, T + 0.1, 1.1, 0.9, 0, yaw, 0), shade(wallC, 0.93));
      }
    };
    const Rw = R + T / 2;
    const gz0 = SOUQ_Z - W / 2 - 1.2;
    const gz1 = SOUQ_Z + W / 2 + 1.2;
    // the northern gate, wide enough for cars: the way to the university
    wall(-Rw, -Rw, NORTH_GATE - 6.2, -Rw);
    wall(NORTH_GATE + 6.2, -Rw, Rw, -Rw);
    batch.add('solid', archGeometry(16, 14, 10.4, 6.5, T + 2), mat(NORTH_GATE, 0, -Rw), '#c9a576');
    for (let k = -7; k <= 7; k++) box('solid', mat(NORTH_GATE + k * 1.05, 14.5, -Rw, 0.6, 1.0, T + 2.2), '#c09a6b');
    box('lantern', mat(NORTH_GATE, 12.7, -Rw + 2.3, 0.5, 0.7, 0.5), '#ffb347');
    wall(-Rw, Rw, Rw, Rw);
    for (const sx of [-1, 1]) {
      wall(sx * Rw, -Rw, sx * Rw, gz0);
      wall(sx * Rw, gz1, sx * Rw, Rw);
      // gate
      const gate = archGeometry(W + 6, 13, W + 0.4, 7.5, T + 2);
      batch.add('solid', gate, mat(sx * Rw, 0, SOUQ_Z, 1, 1, 1, 0, Math.PI / 2, 0), '#c9a576');
      for (let k = -5; k <= 5; k++) box('solid', mat(sx * Rw, 13.5, SOUQ_Z + k * 1.05, T + 2.2, 1.0, 0.6), '#c09a6b');
      box('lantern', mat(sx * (Rw - 1.8), 10, SOUQ_Z, 0.5, 0.7, 0.5), '#ffb347');
      lights.push(new THREE.Vector3(sx * (Rw - 1.8), 10, SOUQ_Z));
    }
    const towers = [];
    for (const a of [-Rw, -S * 1.5, S * 1.5, Rw]) for (const b of [-Rw, Rw]) towers.push([a, b], [b, a]);
    for (const [x, z] of towers) {
      batch.add('solid', G.cyl, mat(x, 6.5, z, 3.2, 13, 3.2), '#c9a576');
      batch.add('solid', G.cyl, mat(x, 13.3, z, 3.6, 0.6, 3.6), '#b8945f');
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        box('solid', mat(x + Math.cos(a) * 3.3, 14.1, z + Math.sin(a) * 3.3, 1.0, 1.0, 0.6, 0, -a, 0), '#c09a6b');
      }
    }
    // an oasis outside the walls
    for (let k = 0; k < 26; k++) {
      const a = r() * Math.PI * 2;
      const d = R + 22 + r() * 60;
      const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
      if (flat.some((f) => x > f.x0 - 4 && x < f.x1 + 4 && z > f.z0 - 4 && z < f.z1 + 4)) continue;
      palm(x, z, 6 + r() * 4);
    }
  }

  const meshes = batch.build(materials, { shadows: ['solid', 'gold'] });
  for (const m of Object.values(meshes)) sceneAdd(m);
  const signMesh = signs.list.length ? signs.build() : null;
  if (signMesh) sceneAdd(signMesh);

  // Bulbs: one instanced mesh
  const bulbGeo = new THREE.SphereGeometry(0.065, 8, 6);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const bulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbs.length);
  const bulbColors = ['#ffd27a', '#ffb347', '#ff8f6b', '#ffe8a8', '#9fe0ff'];
  bulbs.forEach((p, k) => {
    bulbMesh.setMatrixAt(k, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
    bulbMesh.setColorAt(k, new THREE.Color(bulbColors[k % bulbColors.length]));
  });
  sceneAdd(bulbMesh);

  const dispose = () => {
    for (const o of added) {
      scene.remove(o);
      o.geometry?.dispose();
    }
    signMesh?.material.map.dispose();
    signMesh?.material.dispose();
  };
  return { plots, lights, meshes, bulbMat, dispose };
}

// Walking graph: street intersections, connected to their 4 neighbours. `lanes` = the lanes of the stall
// market outside the western gate ({ xs, zs }, xs[0] nearest to the gate). closed(x, z) = true for crossings that
// something was built on (the mosque).
export function buildStreetGraph(lanes = null, closed = null) {
  const nodes = [];
  const idx = (a, b) => (a + N + 1) * (2 * N + 2) + (b + N + 1);
  for (let a = -N - 1; a <= N; a++) for (let b = -N - 1; b <= N; b++) nodes.push({ p: new THREE.Vector2((a + 0.5) * S, (b + 0.5) * S), n: [] });
  for (let a = -N - 1; a <= N; a++)
    for (let b = -N - 1; b <= N; b++) {
      const me = nodes[idx(a, b)];
      if (a < N) me.n.push(idx(a + 1, b));
      if (a > -N - 1) me.n.push(idx(a - 1, b));
      if (b < N) me.n.push(idx(a, b + 1));
      if (b > -N - 1) me.n.push(idx(a, b - 1));
    }
  if (closed) {
    const shut = nodes.map((o) => closed(o.p.x, o.p.y));
    const number = new Map();
    nodes.forEach((o, k) => shut[k] || number.set(k, number.size));
    const left = nodes.filter((o, k) => !shut[k]);
    for (const o of left) o.n = o.n.filter((k) => !shut[k]).map((k) => number.get(k));
    nodes.splice(0, nodes.length, ...left);
  }
  const street = new Map(nodes.map((o, k) => [`${o.p.x},${o.p.y}`, k]));
  const at = (x, z) => {
    const key = `${x},${z}`;
    if (!street.has(key)) street.set(key, nodes.push({ p: new THREE.Vector2(x, z), n: [] }) - 1);
    return street.get(key);
  };
  const join = (a, b) => {
    if (nodes[a].n.includes(b)) return;
    nodes[a].n.push(b);
    nodes[b].n.push(a);
  };
  if (lanes) {
    const { xs, zs } = lanes;
    xs.forEach((x, a) =>
      zs.forEach((z, b) => {
        if (a) join(at(xs[a - 1], z), at(x, z));
        if (b) join(at(x, zs[b - 1]), at(x, z));
      }),
    );
    join(at((-N - 0.5) * S, SOUQ_Z), at(xs[0], SOUQ_Z)); // through the western gate
  }
  return nodes;
}
