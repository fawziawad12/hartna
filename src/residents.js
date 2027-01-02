import * as THREE from 'three';
import { makeLabel } from './labels.js';
import { mulberry32, hashString, pick } from './rng.js';
import { buildPerson, mosqueLook, skinOf } from './clothes.js';
import { JUMP, SEAT, airborne, heightAt, poseJump, poseSit, straighten } from './jump.js';
import { lookOf, workNow } from './economy.js';

const hasHome = (data) => data.assets.some((a) => a.type === 'home' || a.type === 'house' || a.type === 'apartment');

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
    const skin = skinOf(rng, data.skin);
    // Start on a random street segment
    const a = Math.floor(rng() * this.graph.length);
    const b = pick(rng, this.graph[a].n);
    const w = {
      data,
      skin,
      made: null, // their 3D body, see body()
      label: null,
      working: null,
      asleep: null,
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
    // Sewn the first time somebody needs it: most people are at home asleep, and a thousand bodies that nobody sees
    // are more than a phone can hold.
    const dress = () => this._dress(w);
    Object.defineProperty(w, 'body', { get: () => (w.made ||= dress()), set: (b) => (w.made = b) });
    this.list.push(w);
    w.working = !!workNow(data);
    this._place(w, 0);
    this._setAsleep(w);
    return w;
  }

  _dress(w) {
    const { outfit, character, face, hairColor } = w.data;
    const body = buildPerson(w.skin, lookOf(outfit, character), { girl: character === 'girl', face, hair: hairColor });
    body.hit.userData.resident = w;
    body.group.position.copy(w.pos);
    body.group.rotation.y = Math.atan2(w.dir.x, w.dir.z);
    return body;
  }

  // From now on somebody plays this person: they stand where w.drive says instead of strolling by themselves.
  hold(w) {
    if (w.drive) return w.drive;
    w.drive = { x: w.pos.x, z: w.pos.z, y: 0, yaw: w.body.group.rotation.y, v: 0, jump: null };
    w.floor = 0;
    w.pause = 0;
    this._relabel(w);
    return w.drive;
  }

  // The player left: stroll on from here, back to the middle of the nearest street.
  release(w) {
    if (!w.drive) return;
    w.drive = null;
    straighten(w.body);
    this._relabel(w);
    const { x, z } = w.pos;
    this._toStreet(w, x, z);
    w.off = { x: x - w.pos.x, z: z - w.pos.z };
  }

  // onto the middle of the street nearest to a place
  _toStreet(w, x, z) {
    let best = Infinity;
    this.graph.forEach((node, a) => {
      for (const b of node.n) {
        const [A, Bp] = [node.p, this.graph[b].p];
        const [dx, dz] = [Bp.x - A.x, Bp.y - A.y];
        const t = THREE.MathUtils.clamp(((x - A.x) * dx + (z - A.y) * dz) / (dx * dx + dz * dz), 0, 0.99);
        const d = Math.hypot(A.x + dx * t - x, A.y + dz * t - z);
        if (d < best) (best = d), Object.assign(w, { from: a, to: b, t });
      }
    });
    w.off = null;
    this._place(w, 0);
  }

  // inside the mosque, or outside again: only how they look changes
  setInMosque(w, inside) {
    if (!!w.inMosque === inside) return;
    w.inMosque = inside;
    const girl = w.data.character === 'girl';
    const look = lookOf(w.data.outfit, w.data.character);
    const old = w.body;
    w.body = buildPerson(w.skin, inside ? mosqueLook(look, girl) : look, { girl, face: w.data.face, hair: w.data.hairColor, phone: !inside });
    w.body.group.position.copy(old.group.position);
    w.body.group.rotation.copy(old.group.rotation);
    w.body.hit.userData.resident = w;
    this.hits[this.hits.indexOf(old.hit)] = w.body.hit;
    straighten(old);
    this.scene.remove(old.group);
    this.scene.add(w.body.group);
    if (w.label) w.body.group.add(w.label);
  }

  // Whoever is not working is at home, asleep: nobody to see or tap on the street. When work starts they come out
  // near their home. (Without a home they stand where they are, with 😴 on the name.)
  _setAsleep(w) {
    const asleep = !w.working && !w.drive && w !== this.awake && hasHome(w.data);
    if (asleep === w.asleep) return;
    const woke = w.asleep;
    w.asleep = asleep;
    this._relabel(w);
    if (asleep) {
      if (!w.made) return;
      this.scene.remove(w.body.group);
      this.hits = this.hits.filter((h) => h !== w.body.hit);
    } else {
      const door = woke && !w.drive && this.doorOf?.(w);
      if (door) this._toStreet(w, door.x, door.z);
      this.scene.add(w.body.group);
      this.hits.push(w.body.hit);
    }
  }

  // out working and walking, or not
  _setWorking(w, working) {
    w.working = working;
    this._relabel(w);
  }

  // a green dot by the name of whoever is really here now
  _relabel(w) {
    if (w.label) {
      w.body.group.remove(w.label);
      w.label.material.map.dispose();
      w.label.material.dispose();
      w.label = null;
    }
    if (w.asleep !== false) return; // nobody sees them
    w.label = makeLabel(`${w.drive ? '🟢 ' : w.working ? '' : '😴 '}@${w.data.username}`, w.drive ? { border: 'rgba(120,235,130,0.95)' } : {});
    w.label.position.y = 2.45;
    w.body.group.add(w.label);
  }

  _drive(w, dt) {
    const d = w.drive;
    if (d.jump !== null && (d.jump += dt) >= JUMP.end) d.jump = null;
    const { x, z, y, yaw } = w.drive;
    w.pos.set(x, 0, z);
    const g = w.body.group;
    w.floor = THREE.MathUtils.lerp(w.floor, y, Math.min(1, dt * 12));
    g.position.set(x, w.floor + heightAt(d.jump) - (d.sit ? SEAT : 0), z);
    this._turn(w, yaw, dt * 12);
    w.dir.set(Math.sin(yaw), 0, Math.cos(yaw));
  }

  _turn(w, yaw, k) {
    const cur = w.body.group.rotation.y;
    let d = (yaw - cur) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    w.body.group.rotation.y = cur + d * Math.min(1, k);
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
    if (w.off) {
      // still on the way back from where a player left them
      const far = Math.hypot(w.off.x, w.off.z);
      const k = Math.max(0, 1 - (dt * 1.5) / (far || 1));
      w.off.x *= k;
      w.off.z *= k;
      w.pos.x += w.off.x;
      w.pos.z += w.off.z;
      if (!k) w.off = null;
    }
    if (w.made) {
      w.body.group.position.copy(w.pos);
      this._turn(w, Math.atan2(ux, uz), dt * 6 || 1);
    }
    w.dir.set(ux, 0, uz);
    w.len = len;
  }

  update(dt, camera) {
    const now = Date.now();
    for (const w of this.list) {
      const working = !!workNow(w.data, now);
      if (working !== w.working) this._setWorking(w, working);
      this._setAsleep(w);
      if (w.asleep) continue;
      const b = w.body;
      if (w.drive || !working || w.off) {
        w.look = Math.max(0, w.look - dt * 3);
        w.phase += dt * (w.drive ? w.drive.v * (airborne(w.drive.jump) ? 0.2 : 2.6) : w.off ? 5 : 0);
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
      if (w.drive) this._drive(w, dt);
      else this._place(w, dt);
      const walk = w.drive ? Math.min(1.3, w.drive.v / 3) : w.off ? 0.6 : !working || w.pause > 0 ? 0 : 1;
      const s = Math.sin(w.phase) * 0.55 * walk;
      const sit = !!w.drive?.sit;
      if (sit !== !!b.sat) (b.sat = sit) ? poseSit(b) : straighten(b);
      if (!sit && (!w.drive || w.drive.jump === null)) straighten(b);
      if (!sit) {
        b.legL.rotation.x = s * b.stride;
        b.legR.rotation.x = -s * b.stride;
      }
      b.armL.rotation.x = Math.max(-b.reach, sit ? -0.6 : -s * 0.8);
      // right arm holds the phone; lifts it up to look at it when paused
      b.armR.rotation.x = Math.max(-b.reach, w.inMosque ? s * 0.8 : THREE.MathUtils.lerp(-0.35 + s * 0.2, -1.25, w.look));
      if (w.drive && w.drive.jump !== null) poseJump(b, w.drive.jump, walk, Math.sin(w.phase));
      if (!w.drive) b.group.position.y = Math.abs(Math.cos(w.phase)) * 0.04 * walk;
      // keep name tags readable from afar
      if (camera) {
        const dist = camera.position.distanceTo(w.pos);
        const k = THREE.MathUtils.clamp(dist / 22, 1, 4.2);
        w.label.scale.set(w.label.userData.baseScale.x * k, w.label.userData.baseScale.y * k, 1);
        w.label.position.y = 2.3 + k * 0.25;
      }
      w.label.visible = this.labelsVisible && !w.nameless && !w.drive?.quiet;
    }
  }

  remove(w) {
    if (w.made) {
      straighten(w.body);
      this.scene.remove(w.body.group);
      this.hits = this.hits.filter((h) => h !== w.body.hit);
    }
    w.label?.material.map.dispose();
    this.list = this.list.filter((x) => x !== w);
  }

  // rebuild one person (new outfit) keeping where they are walking
  replace(w, data) {
    const { from, to, t, side, off, drive, floor } = w;
    const keep = { from, to, t, side, off, drive, floor };
    this.remove(w);
    const n = this.add(data);
    Object.assign(n, keep);
    n.home = w.home;
    if (drive) this._relabel(n);
    return n;
  }

  find(q) {
    q = q.trim().replace(/^@/, '').toLowerCase();
    if (!q) return null;
    return this.list.find((w) => w.data.username.toLowerCase() === q) || this.list.find((w) => w.data.username.toLowerCase().includes(q) || (w.data.displayName || '').includes(q));
  }
}
