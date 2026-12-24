import * as THREE from 'three';
import { makeLabel } from './labels.js';
import { mulberry32, hashString, pick } from './rng.js';
import { buildPerson, skinOf } from './clothes.js';
import { lookOf, workNow } from './economy.js';

export class Residents {
  constructor(scene, graph) {
    this.scene = scene;
    this.graph = graph;
    this.list = [];
    this.hits = [];
    this.labelsVisible = true;
  }

  add(data) {
    const rng = mulberry32(hashString(data.id + data.username));
    const skin = skinOf(rng);
    const body = buildPerson(skin, lookOf(data.outfit), { girl: data.character === 'girl' });
    // Start on a random street segment
    const a = Math.floor(rng() * this.graph.length);
    const b = pick(rng, this.graph[a].n);
    const w = {
      data,
      skin,
      body,
      label: null,
      working: null,
      from: a,
      to: b,
      t: rng(),
      speed: 1.1 + rng() * 0.7,
      side: (rng() < 0.5 ? -1 : 1) * (0.5 + rng() * 1.3),
      phase: rng() * 10,
      pause: 0,
      look: 0,
      pos: new THREE.Vector3(),
      dir: new THREE.Vector3(0, 0, 1),
    };
    body.hit.userData.resident = w;
    this.hits.push(body.hit);
    this.scene.add(body.group);
    this.list.push(w);
    this._setWorking(w, !!workNow(data));
    this._place(w, 0);
    return w;
  }

  // out working and walking, or standing still until the owner opens the city (😴 on the name)
  _setWorking(w, working) {
    w.working = working;
    if (w.label) {
      w.body.group.remove(w.label);
      w.label.material.map.dispose();
      w.label.material.dispose();
    }
    w.label = makeLabel(`${working ? '' : '😴 '}@${w.data.username}`);
    w.label.position.y = 2.45;
    w.body.group.add(w.label);
  }

  _place(w, dt) {
    const A = this.graph[w.from].p;
    const Bp = this.graph[w.to].p;
    const dx = Bp.x - A.x;
    const dz = Bp.y - A.y;
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const x = A.x + dx * w.t + -uz * w.side;
    const z = A.y + dz * w.t + ux * w.side;
    w.pos.set(x, 0, z);
    w.body.group.position.copy(w.pos);
    const yaw = Math.atan2(ux, uz);
    const cur = w.body.group.rotation.y;
    let d = yaw - cur;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    w.body.group.rotation.y = cur + d * Math.min(1, dt * 6 || 1);
    w.dir.set(ux, 0, uz);
    w.len = len;
  }

  update(dt, camera) {
    const now = Date.now();
    for (const w of this.list) {
      const b = w.body;
      const working = !!workNow(w.data, now);
      if (working !== w.working) this._setWorking(w, working);
      if (!working) {
        w.look = Math.max(0, w.look - dt * 3);
      } else if (w.pause > 0) {
        w.pause -= dt;
        w.look = Math.min(1, w.look + dt * 3);
      } else {
        w.look = Math.max(0, w.look - dt * 3);
        w.t += (w.speed * dt) / (w.len || 26);
        if (w.t >= 1) {
          const prev = w.from;
          w.from = w.to;
          const opts = this.graph[w.from].n.filter((n) => n !== prev);
          w.to = opts.length ? opts[Math.floor(Math.random() * opts.length)] : prev;
          w.t = 0;
          if (Math.random() < 0.35) w.pause = 1.5 + Math.random() * 3.5;
        } else if (Math.random() < dt * 0.02) {
          w.pause = 2 + Math.random() * 3;
        }
        w.phase += dt * w.speed * 5.2;
      }
      this._place(w, dt);
      const walk = !working || w.pause > 0 ? 0 : 1;
      const s = Math.sin(w.phase) * 0.55 * walk;
      b.legL.rotation.x = s * b.stride;
      b.legR.rotation.x = -s * b.stride;
      b.armL.rotation.x = -s * 0.8;
      // right arm holds the phone; lifts it up to look at it when paused
      b.armR.rotation.x = THREE.MathUtils.lerp(-0.35 + s * 0.2, -1.25, w.look);
      b.group.position.y = Math.abs(Math.cos(w.phase)) * 0.04 * walk;
      // keep name tags readable from afar
      if (camera) {
        const dist = camera.position.distanceTo(w.pos);
        const k = THREE.MathUtils.clamp(dist / 22, 1, 4.2);
        w.label.scale.set(w.label.userData.baseScale.x * k, w.label.userData.baseScale.y * k, 1);
        w.label.position.y = 2.3 + k * 0.25;
      }
      w.label.visible = this.labelsVisible;
    }
  }

  remove(w) {
    this.scene.remove(w.body.group);
    w.label.material.map.dispose();
    this.hits = this.hits.filter((h) => h !== w.body.hit);
    this.list = this.list.filter((x) => x !== w);
  }

  // rebuild one person (new outfit) keeping where they are walking
  replace(w, data) {
    const keep = { from: w.from, to: w.to, t: w.t, side: w.side };
    this.remove(w);
    const n = this.add(data);
    Object.assign(n, keep);
    n.home = w.home;
    return n;
  }

  find(q) {
    q = q.trim().replace(/^@/, '').toLowerCase();
    if (!q) return null;
    return this.list.find((w) => w.data.username.toLowerCase() === q) || this.list.find((w) => w.data.username.toLowerCase().includes(q) || (w.data.displayName || '').includes(q));
  }
}
