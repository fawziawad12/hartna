import * as THREE from 'three';
import { R } from './city.js';
import { BAZAAR_AREA } from './bazaar.js';
import { STADIUM_EDGE, Stadium, nearStadium, onStadium } from './stadium.js';
import { UNIVERSITY_EDGE, onUniversity } from './university.js';

// Where a player can stand: a top view of the city in small cells, drawn from the real walls, stalls,
// trees and fountains, so anything new in the city blocks the way without a list to keep up to date.
const CELL = 0.25;
const KNEE = 0.45; // lower things (kerbs, pavements) are stepped on
const HEAD = 1.7; // higher things (awnings, arches) are walked under
const WAY_ROOF = 4.5; // lower than this one looks through the ways under the stands
const BODY = 0.3; // radius of a person
const X0 = BAZAAR_AREA.x0 - 4;
const X1 = STADIUM_EDGE.x;
const Z1 = Math.max(R + 4, STADIUM_EDGE.z);
const NX = Math.ceil((X1 - X0) / CELL);
const Z0 = Math.min(-Z1, UNIVERSITY_EDGE);
const NZ = Math.ceil((Z1 - Z0) / CELL);

const inCity = (x, z) => Math.abs(x) < R + 2.2 && Math.abs(z) < R;
const inMarket = (x, z) => x > BAZAAR_AREA.x0 - 1.5 && x < -R + 2 && z > BAZAAR_AREA.z0 && z < BAZAAR_AREA.z1;

export class Ground {
  // roots: the meshes and groups people can bump into
  // rooms: the insides people can walk into, so that the camera stays under the roof: { x0, x1, z0, z1, top,
  // doors: [{ x, z, w, h }] } in the city's own coordinates (the inner faces of the walls, the lowest part of the
  // ceiling, and the middle, width and height of each opening). The walls themselves must have the opening.
  // A room of a building that is turned has `turn`: { x, z, yaw }, and its measures are seen from there.
  constructor(roots, rooms = []) {
    this.rooms = rooms;
    this.top = new Uint8Array(NX * NZ); // 0 = free, else how high the obstacle is (in 10 cm)
    this.step = new Uint8Array(NX * NZ); // height of the pavement in cm
    const over = new Uint8Array(NX * NZ); // what stands on the walls and stalls: parapets, roofs, awnings
    for (const root of roots) {
      root.updateWorldMatrix(true, true);
      root.traverse((o) => o.isMesh && !o.isInstancedMesh && o.material.visible && this._draw(o, over));
    }
    for (let c = 0; c < over.length; c++) if (this.top[c] && over[c] > this.top[c]) this.top[c] = over[c];
  }

  _draw(mesh, over) {
    const pos = mesh.geometry.attributes.position;
    const index = mesh.geometry.index;
    const n = index ? index.count : pos.count;
    const v = [0, 1, 2].map(() => new THREE.Vector3());
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld);
      const low = Math.min(v[0].y, v[1].y, v[2].y);
      const high = Math.max(v[0].y, v[1].y, v[2].y);
      if (high < 0.02 || low > 12) continue;
      if (low > HEAD) {
        this._fill(v, over, Math.min(255, Math.ceil(high * 10)));
        continue;
      }
      if (high <= KNEE) {
        if (high - low < 0.02) this._fill(v, this.step, Math.round(high * 100));
        continue;
      }
      const part = clip(clip(v, KNEE, 1), HEAD, -1);
      if (part.length) this._fill(part, this.top, Math.min(255, Math.ceil(high * 10)));
    }
  }

  // every cell under a flat polygon, its outline included (a wall seen from above is only a line)
  _fill(poly, grid, value) {
    const set = (cx, cz) => {
      if (cx < 0 || cz < 0 || cx >= NX || cz >= NZ) return;
      const c = cz * NX + cx;
      if (grid[c] < value) grid[c] = value;
    };
    const p = poly.map((a) => [(a.x - X0) / CELL, (a.z - Z0) / CELL]);
    let area = 0;
    p.forEach(([ax, az], k) => {
      const [bx, bz] = p[(k + 1) % p.length];
      area += ax * bz - bx * az;
      const steps = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(bz - az)) * 2) || 1;
      for (let s = 0; s <= steps; s++) set(Math.floor(ax + ((bx - ax) * s) / steps), Math.floor(az + ((bz - az) * s) / steps));
    });
    if (Math.abs(area) < 2) return;
    const zs = p.map((a) => a[1]);
    for (let cz = Math.max(0, Math.floor(Math.min(...zs))); cz <= Math.min(NZ - 1, Math.max(...zs)); cz++) {
      let from = Infinity;
      let to = -Infinity;
      p.forEach(([ax, az], k) => {
        const [bx, bz] = p[(k + 1) % p.length];
        if (az > cz + 0.5 === bz > cz + 0.5) return;
        const x = ax + ((cz + 0.5 - az) / (bz - az)) * (bx - ax);
        from = Math.min(from, x);
        to = Math.max(to, x);
      });
      for (let cx = Math.max(0, Math.ceil(from - 0.5)); cx <= Math.min(NX - 1, to - 0.5); cx++) set(cx, cz);
    }
  }

  topAt(x, z) {
    const cx = Math.floor((x - X0) / CELL);
    const cz = Math.floor((z - Z0) / CELL);
    return cx < 0 || cz < 0 || cx >= NX || cz >= NZ ? 0 : this.top[cz * NX + cx] / 10;
  }

  // the rows of seats in the stadium are steps that no top view can show
  tier(x, z) {
    return nearStadium(x) ? Stadium.tier(x, z) : undefined;
  }

  heightAt(x, z) {
    const row = this.tier(x, z);
    if (row !== undefined) return row || 0;
    return (this.step[Math.floor((z - Z0) / CELL) * NX + Math.floor((x - X0) / CELL)] || 0) / 100;
  }

  free(x, z) {
    if (!inCity(x, z) && !inMarket(x, z) && !onStadium(x, z) && !onUniversity(x, z)) return false;
    const around = (k) => [x + Math.cos((k * Math.PI) / 4) * BODY, z + Math.sin((k * Math.PI) / 4) * BODY];
    if (nearStadium(x)) {
      // here one can also fall: from a row down to the way
      const level = (a, b) => {
        const row = this.tier(a, b);
        return row !== undefined ? row : this.topAt(a, b) ? null : this.heightAt(a, b);
      };
      const here = level(x, z);
      if (here === null) return false;
      for (let k = 0; k < 8; k++) {
        const there = level(...around(k));
        if (there === null || Math.abs(there - here) > 0.55) return false;
      }
      return true;
    }
    if (this.topAt(x, z)) return false;
    for (let k = 0; k < 8; k++) if (this.topAt(...around(k))) return false;
    return true;
  }

  // walk from p by (dx, dz), sliding along whatever is in the way
  move(p, dx, dz) {
    const steps = Math.ceil(Math.hypot(dx, dz) / 0.12);
    for (let s = 0; s < steps; s++) {
      if (this.free(p.x + dx / steps, p.z)) p.x += dx / steps;
      if (this.free(p.x, p.z + dz / steps)) p.z += dz / steps;
    }
  }

  // the nearest place to (x, z) where a person fits
  nearest(x, z) {
    for (let r = 0; r < 30; r += 0.25)
      for (let k = 0; k < 24; k++) {
        const a = (k * Math.PI) / 12;
        const p = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r };
        if (this.free(p.x, p.z)) return p;
        if (!r) break;
      }
    return { x, z };
  }

  // how far the camera can go back from `head` along `dir` before a wall comes in between.
  // Two lines side by side: a pole or a palm hides only one of them.
  sight(head, dir, far) {
    const flat = Math.hypot(dir.x, dir.z) || 1;
    const sx = (-dir.z / flat) * 0.35;
    const sz = (dir.x / flat) * 0.35;
    const hidden = (x, y, z) => {
      const row = this.tier(x, z);
      // higher than a man and lower than the roof one looks through the ways under the stands
      if (nearStadium(x) && Stadium.wall(x, z) > y && (y > WAY_ROOF || Stadium.wall(x, z) < WAY_ROOF)) return true;
      return (row ?? this.topAt(x, z)) > y;
    };
    far = this.indoors(head, dir, far);
    for (let d = 0.2; d <= far; d += 0.2) {
      const [x, y, z] = [head.x + dir.x * d, head.y + dir.y * d, head.z + dir.z * d];
      if (d < 0.6) continue;
      if (hidden(x + sx, y, z + sz) && hidden(x - sx, y, z - sz)) return d - 0.6;
    }
    return far;
  }

  // the same, but only for walls and roofs of rooms: a line gets in or out of a room only through its door
  indoors(from, to, far) {
    for (const m of this.rooms) {
      const [head, dir] = m.turn ? [turned(m.turn, from, 1), turned(m.turn, to, 0)] : [from, to];
      let inside = within(m, head);
      let left = Infinity; // where the line went out: the wall over the door has a thickness
      for (let d = 0.1; d <= far + 0.3; d += 0.1) {
        const [x, y, z] = [head.x + dir.x * d, head.y + dir.y * d, head.z + dir.z * d];
        const now = within(m, { x, y, z });
        const crossed = now !== inside;
        if (crossed && inside) left = d;
        inside = now;
        if ((crossed || (d > left && d < left + 1)) && !throughDoor(m, x, y, z)) far = Math.max(0, Math.min(far, Math.min(d, left) - 0.3));
      }
    }
    return far;
  }
}

// a point (place = 1) or a direction (place = 0) as a turned building sees it
const turned = ({ x, z, yaw }, p, place) => {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const [dx, dz] = [p.x - x * place, p.z - z * place];
  return { x: dx * c - dz * s, y: p.y, z: dx * s + dz * c };
};
const within = (m, p) => p.x > m.x0 && p.x < m.x1 && p.z > m.z0 && p.z < m.z1 && p.y < m.top;
const throughDoor = (m, x, y, z) => m.doors.some((o) => y < o.h - 0.2 && Math.hypot(x - o.x, z - o.z) < o.w / 2 - 0.1);

// the part of a polygon above (side 1) or below (side -1) a height
function clip(poly, y, side) {
  const out = [];
  poly.forEach((a, k) => {
    const b = poly[(k + 1) % poly.length];
    const da = (a.y - y) * side;
    const db = (b.y - y) * side;
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) out.push(new THREE.Vector3().lerpVectors(a, b, da / (da - db)));
  });
  return out;
}
