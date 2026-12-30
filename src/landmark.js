import * as THREE from 'three';
import { Batch } from './batch.js';
import { mat } from './city.js';
import { G } from './mall.js';
import { LIGHT } from './quality.js';
import { GOLD, fitText, texture } from './signs.js';

// What the places that people built with their ideas have in common (the mosque, the hospital): pointed arches,
// painted surfaces, signs, and a small builder that merges everything into one mesh per material.
export const MARBLE = '#f7f3ea';
export const WOOD = '#6a3d20';
export const DARKWOOD = '#4a2913';

// ---- Shapes -----------------------------------------------------------------------------------------------------
// the outline of a pointed arch: r = half its width, up = where the curve begins
export function archPath(p, x, y, r, up, move = 'moveTo') {
  p[move](x - r, y);
  p.lineTo(x - r, up);
  p.bezierCurveTo(x - r, up + 0.62 * r, x - 0.5 * r, up + 1.02 * r, x, up + 1.3 * r);
  p.bezierCurveTo(x + 0.5 * r, up + 1.02 * r, x + r, up + 0.62 * r, x + r, up);
  p.lineTo(x + r, y);
  p.lineTo(x - r, y);
  return p;
}
export const extrude = (shape, depth) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 7 }).translate(0, 0, -depth / 2);
// a wall in the x-y plane with arched openings [x, sill, half width, spring]
export function wallWith(width, height, holes, depth = 0.8) {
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
export const pane = (r, h) => new THREE.ShapeGeometry(archPath(new THREE.Shape(), 0, 0, r, h), 7);
export const archFrame = (r, up, wide, depth) => {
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
export function tiled(geometry, u, v) {
  const g = geometry.clone();
  const a = g.attributes.uv;
  for (let k = 0; k < a.count; k++) a.setXY(k, a.getX(k) * u, a.getY(k) * v);
  return g;
}
export const floorPlane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
export const plane = new THREE.PlaneGeometry(1, 1);
export const crescent = new THREE.TorusGeometry(0.42, 0.075, 8, 22, Math.PI * 1.45).rotateZ(Math.PI * 0.775);
export const pointedDome = (r, h, n = 32) => new THREE.LatheGeometry([[1, 0], [1.03, 0.1], [1.02, 0.24], [0.94, 0.42], [0.8, 0.6], [0.6, 0.77], [0.36, 0.9], [0.14, 0.975], [0, 1]].map(([x, y]) => new THREE.Vector2(x * r, y * h)), n);
export const tube = (r, h, n = 32) => new THREE.CylinderGeometry(r, r, h, n, 1, true);

// ---- Painted surfaces and signs ----------------------------------------------------------------------
// on phones at half the size, a quarter of the memory
export function paint(size, draw, repeat = true, k = LIGHT ? 0.5 : 1) {
  const c = document.createElement('canvas');
  [c.width, c.height] = size.map((s) => Math.round(s * k));
  const x = c.getContext('2d');
  x.scale(c.width / size[0], c.height / size[1]);
  draw(x, ...size);
  const t = texture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// the eight-pointed star: two squares, one turned
export function khatam(ctx, x, y, r, fill, line, wide = 2) {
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
// a sign with Arabic letters: gold on deep green, or on wood
export function signMesh(text, w, h, { small = null, arrow = null, bg = '#0f4a45', ink = '#ffe2a0', font = '"Reem Kufi", Cairo, sans-serif' } = {}) {
  const c = document.createElement('canvas');
  c.width = LIGHT ? 512 : 1024;
  c.height = Math.round((c.width * h) / w);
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

// the stone over a pointed arch, from where the curve begins (y = 0) up to `h`; flat = how high the arch is
export function archTop(width, h, r, flat = 1) {
  const s = new THREE.Shape().moveTo(-width / 2, 0).lineTo(-width / 2, h).lineTo(width / 2, h).lineTo(width / 2, 0).lineTo(r, 0);
  s.bezierCurveTo(r, 0.62 * r * flat, 0.5 * r, 1.02 * r * flat, 0, 1.3 * r * flat);
  s.bezierCurveTo(-0.5 * r, 1.02 * r * flat, -r, 0.62 * r * flat, -r, 0);
  return s;
}

// ---- The builder -------------------------------------------------------------------------------------
export class Landmark {
  constructor(materials) {
    this.materials = materials;
    this.batch = new Batch();
    this.turn = null; // set for a while to build in the directions of something that is turned or stands elsewhere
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
}
