import { online, rpc } from './api.js';
import { PREVIEW } from './config.js';

// Players walking right now. Everybody's page tells the server where its own player stands and gets the
// others' last steps back in the same call (supabase/migrations/031_walk_together.sql). The server knows
// who is calling from their login, so nobody can move somebody else, and it also says how long to wait
// before the next call: short with somebody near, long when alone. Without the server the city works as before.
const RETRY = 20000; // ask this rarely when nobody is known to walk or the server does not answer

export class Live {
  constructor() {
    this.people = new Map(); // username -> { points: [[ms, x, z, yaw, when they jumped]], jumps: [ms], play }
    this.me = null; // () => ({ token, username, x, z, yaw, jumpedAt }) while walking
    this.every = 1000; // how often we hear from the server
    this.ok = false;
    this.seq = 0;
    this.told = 0; // the last jump the server heard about
    this.heard = 0;
    this.fails = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this._leave();
      this._next(0);
    });
    addEventListener('pagehide', () => this._leave());
    if (PREVIEW) this.ready = Promise.race([this._room(), new Promise((r) => setTimeout(r, 6000))]);
    else this._next(1500);
  }

  start(me) {
    this.me = me;
    this._next(0);
  }

  stop() {
    this._leave();
    this.me = null;
    this._next(0);
  }

  _leave() {
    if (!this.me) return;
    if (this.room) this.room.presence({ walk: null }).catch(() => {});
    else if (online) rpc('walk_stop', { p_token: this.me().token }, { keepalive: true }).catch(() => {});
  }

  _next(ms) {
    clearTimeout(this.timer);
    if (online && !document.hidden) this.timer = setTimeout(() => this._call(), ms);
  }

  // calls go out in step even when answers are slow; an answer that comes after a newer one is dropped
  async _call() {
    const seq = ++this.seq;
    const me = this.me?.();
    // each jump is told once: how many ms ago it started
    const jump = me && me.jumpedAt > this.told ? { p_jump: Math.round(performance.now() - me.jumpedAt) } : {};
    if (me) this.told = me.jumpedAt;
    this._next(me ? Math.max(this.wait || 1000, seq - this.heard > 3 ? 3000 : 0) : RETRY);
    try {
      const r = me ? await rpc('walk', { p_token: me.token, p_x: me.x, p_z: me.z, p_yaw: me.yaw, ...jump }) : await rpc('walkers');
      if (seq < this.heard || !!me !== !!this.me) return;
      this.heard = seq;
      this.ok = true;
      this.fails = 0;
      const sooner = !me || r.wait < this.wait;
      this.wait = r.wait;
      this.every = r.wait;
      this._hear(r.people, r.now);
      if (sooner) this._next(r.wait);
    } catch (e) {
      if (seq < this.heard) return;
      this.heard = seq;
      // one lost answer is nothing; after a few the others are not shown any more
      if (++this.fails > 2) {
        this.ok = false;
        this.people.clear();
      }
      this._next(this.me ? Math.min(RETRY, 1500 * 2 ** this.fails) : RETRY);
    }
  }

  _hear(people, now) {
    this.ahead = now - performance.now(); // the server's clock
    for (const [name, points] of people) {
      const p = this.people.get(name) || { points: [], jumps: [], play: null };
      const last = p.points.at(-1)?.[0] || 0;
      const fresh = points.filter((q) => q[0] > last);
      p.points.push(...fresh);
      p.jumps.push(...fresh.filter((q) => q[4]).map((q) => q[4]));
      p.points.splice(0, p.points.length - 40);
      this.people.set(name, p);
    }
    const here = new Set(people.map((p) => p[0]));
    for (const name of this.people.keys()) if (!here.has(name)) this.people.delete(name);
  }

  // The others are shown a moment late, walking through the points we already have, so they move smoothly.
  // Returns [username, { x, z, yaw, v }] for everybody, with jump: 0 in the moment they jump.
  update(dt) {
    const now = performance.now() + (this.ahead || 0);
    const out = [];
    for (const [name, p] of this.people) {
      const q = p.points;
      const step = q.length > 1 ? Math.min(3000, q.at(-1)[0] - q.at(-2)[0]) : 1000;
      const want = now - this.every - step - 150;
      if (p.play === null || Math.abs(want - p.play) > 8000) p.play = want;
      p.play += dt * 1000 * Math.min(1.5, Math.max(0.6, 1 + (want - p.play) / 2000));
      while (q.length > 2 && q[1][0] <= p.play) q.shift();
      const [a, b] = [q[0], q[1] || q[0]];
      let jump = {};
      while (p.jumps[0] <= p.play) if (p.play - p.jumps.shift() < 1000) jump = { jump: 0 };
      const k = b[0] > a[0] ? Math.min(1, Math.max(0, (p.play - a[0]) / (b[0] - a[0]))) : 1;
      const [dx, dz] = [b[1] - a[1], b[2] - a[2]];
      const dist = Math.hypot(dx, dz);
      const walking = k < 1 && k > 0 && dist > 0.05;
      const away = dist > 25; // came back somewhere else
      out.push([name, { x: away ? b[1] : a[1] + dx * k, z: away ? b[2] : a[2] + dz * k, yaw: walking ? Math.atan2(dx, dz) : b[3], v: walking && !away ? (dist / (b[0] - a[0])) * 1000 : 0, ...jump }]);
    }
    return out;
  }

  // The preview is a claude.ai page that can't reach the server: there the pages open right now talk to each other.
  async _room() {
    const room = await window.claude?.use('room');
    if (!room) return;
    this.room = room;
    const jumps = new Map(); // username -> their last jump, on their own clock
    const read = () => {
      this.ok = room.connected();
      const people = [];
      for (const { sameTab, presence } of room.peers()) {
        const w = presence.walk;
        if (!sameTab && w && typeof w.u === 'string' && [w.x, w.z, w.yaw].every(Number.isFinite)) {
          const jumped = jumps.has(w.u) && w.j !== jumps.get(w.u);
          jumps.set(w.u, w.j);
          people.push([w.u, [[performance.now(), w.x, w.z, w.yaw, jumped ? performance.now() : 0]]]);
        }
      }
      this._hear(people, performance.now());
    };
    this.every = 120;
    setInterval(() => {
      const me = this.me?.();
      if (me && !document.hidden) room.presence({ walk: { u: me.username, x: me.x, z: me.z, yaw: me.yaw, j: me.jumpedAt } }).catch(() => {});
      read();
    }, 120);
    // give the others' pages a moment to say who they play
    for (let k = 0; k < 20 && !room.connected(); k++) await new Promise((r) => setTimeout(r, 200));
    await new Promise((r) => setTimeout(r, 1500));
  }
}
