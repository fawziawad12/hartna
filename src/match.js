import { mulberry32 } from './rng.js';

// The match in the stadium as plain numbers, without any drawing (that is players.js).
//
// It is cut into plays of SLOT seconds: one team attacks, and the play ends with a goal, a save, a shot past the post or a
// lost ball. The city decides in advance which plays end with a goal (052_match.sql: every comment «1» or «2» is a goal), and
// everything else follows from the number of the play, so that everybody sees the same match without the server sending
// a single position. Every BLOCK plays it starts again from the middle: whoever comes in works the match out from there.
export const SLOT = 30;
export const BLOCK = 6;
export const TEAMS = [
  { ar: 'مدريد', color: '#ffffff', alt: '#e9e6f5' },
  { ar: 'برشلونة', color: '#1d3f94', alt: '#a31941' },
];
const STEP = 1 / 20;
const HALF = { x: 34, z: 52.5 };
const DIR = [-1, 1]; // which way a team attacks along z
// where they stand when the ball is in the middle, for a team that attacks towards +z: a keeper, 4, 3 and 3
const SHAPE = [[0, -50], [-23, -30], [-8, -34], [8, -34], [23, -30], [-14, -13], [0, -17], [14, -13], [-21, 9], [0, 13], [21, 9]];
const KICKOFF = [[0, -50], [-22, -30], [-8, -33], [8, -33], [22, -30], [-13, -15], [0, -13], [13, -15], [-19, -4], [0, -0.7], [19, -4]];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Match {
  // outcome(slot) -> { team, goals } for a play that ends with a goal, else null
  constructor(outcome) {
    this.outcome = outcome;
    this.men = Array.from({ length: 23 }, (_, i) => ({ i, team: i < 11 ? 0 : i < 22 ? 1 : 2, nr: i % 11, x: 0, z: 0, yaw: 0, v: 0, phase: i * 1.7, kick: 9, dive: 9, side: 1, cheer: 0, was: { x: 0, z: 0, yaw: 0 } }));
    this.ball = { x: 0, y: 0.17, z: 0, was: { x: 0, y: 0.17, z: 0 } };
    this.block = null;
  }

  // now: the city's clock in seconds
  update(now) {
    const block = Math.floor(now / (SLOT * BLOCK));
    const used = this.used?.every(([s, sig]) => sig === this._sig(s));
    if (block !== this.block || !used || now - this.time > 400 || now < this.time - 1) this._start(block);
    // whoever has just come in catches up within a few pictures, without stopping the page
    const from = performance.now();
    for (let k = 1; this.time + STEP <= now; k++) {
      this._step();
      if (k % 20 === 0 && performance.now() - from > 12) break;
    }
    this.ready = this.time + STEP > now;
    this.between = (now - this.time) / STEP; // how far we are on the way to the next step
  }
  _sig(slot) {
    const o = this.outcome(slot);
    return o ? `${o.team}` : '';
  }
  // is the goal of this play in the net already?
  scored(slot) {
    return slot < this.slot || (slot === this.slot && this.after === 'goal');
  }

  _start(block) {
    this.block = block;
    this.used = [];
    this.time = block * SLOT * BLOCK;
    this.ticks = 0;
    this.slot = null;
    this.first = mulberry32(block + 77)() < 0.5 ? 0 : 1;
    for (const m of this.men) {
      const [x, z] = this._kickoff(m);
      Object.assign(m, { x, z, v: 0, kick: 9, dive: 9, cheer: 0, yaw: m.team === 2 ? 0 : DIR[m.team] > 0 ? 0 : Math.PI, was: { x, z, yaw: 0 } });
      m.was.yaw = m.yaw;
    }
    this._middle(this.first);
  }
  _middle(team) {
    this.holder = this.men[team * 11 + 9];
    this.flight = null;
    Object.assign(this.ball, { x: 0, y: 0.17, z: 0 });
    this.still = 0.8; // waits for the whistle
  }
  _kickoff(m) {
    if (m.team === 2) return [7, -4];
    const [x, z] = KICKOFF[m.nr];
    return [x * DIR[m.team], (m.nr === 9 && m.team !== this.first ? -10 : z) * DIR[m.team]];
  }

  _play(slot) {
    this.slot = slot;
    const rng = (this.rng = mulberry32(slot * 7919 + 13));
    const goal = this.outcome(slot);
    this.used.push([slot, this._sig(slot)]);
    this.attack = goal ? goal.team : rng() < 0.5 ? 0 : 1;
    const r = rng();
    this.end = goal ? 'goal' : r < 0.45 ? 'save' : r < 0.72 ? 'wide' : 'lost';
    this.last = (slot + 1) % BLOCK === 0;
    this.shotAt = 16.5 + rng() * 2 - (this.last ? 4 : 0); // time to walk back before it starts again
    this.turnAt = 2.2 + rng();
    this.after = null;
    this.since = 0;
    this.again = false;
    this.fromZ = this.ball.z;
    this.hold = 0.5 + rng() * 0.6;
  }

  _step() {
    const slot = Math.floor(this.time / SLOT + 1e-6);
    if (slot !== this.slot) this._play(slot);
    const t = this.time - slot * SLOT;
    for (const m of this.men) Object.assign(m.was, { x: m.x, z: m.z, yaw: m.yaw });
    Object.assign(this.ball.was, { x: this.ball.x, y: this.ball.y, z: this.ball.z });
    this._think(t);
    this._run(t);
    this._roll();
    this.ticks++;
    this.time = this.block * SLOT * BLOCK + this.ticks * STEP;
  }

  // ---- what happens next
  _think(t) {
    if (this.after) this.since += STEP;
    if (this.still > 0) this.still -= STEP;
    // back to the middle after a goal, and before everything starts again
    const restart = this.after === 'goal' || (this.last && t > 20);
    if (restart && !this.again && (this.after === 'goal' ? this.since > 5 : true)) {
      this.again = true;
      this.first = this.after === 'goal' ? 1 - this.attack : this.attack;
      this._fly({ x: 0, y: 0.17, z: 0 }, 2.6, 7, null);
      for (const m of this.men) m.cheer = 0;
    }
    if (this.again) return;
    if (this.after === 'goal') return;
    const h = this.holder;
    if (!h || this.flight || this.still > 0) return;
    this.hold -= STEP;
    if (this.after) {
      // somebody has the ball and the play is over: they pass it around at the back
      if (this.hold > 0) return;
      const d = DIR[h.team];
      return this._pass(h, this._mate(h, -d * (34 - this.rng() * 34)));
    }
    if (h.team !== this.attack) {
      if (t > this.turnAt) return this._pass(h, this._nearest(this.attack, { x: h.x + (this.rng() - 0.5) * 16, z: h.z + DIR[h.team] * 12 }));
      if (this.hold <= 0) this._pass(h, this._mate(h, h.z + DIR[h.team] * 5));
      return;
    }
    const d = DIR[this.attack];
    if (t >= this.shotAt) return this.end === 'lost' ? this._lose(h) : this._shoot(h);
    if (this.hold <= 0 && t < this.shotAt - 1.1) {
      const k = clamp((t + 1.2 - this.turnAt) / (this.shotAt - 1.6 - this.turnAt), 0, 1);
      this._pass(h, this._mate(h, this.fromZ + (d * 38 - this.fromZ) * k));
    }
  }
  _nearest(team, p, not) {
    return this.men.filter((m) => m.team === team && m.nr && m !== not).reduce((a, b) => (far(a, p) < far(b, p) ? a : b));
  }
  // the team mate that stands best for a ball to about this z
  _mate(h, z) {
    let best = null;
    let least = Infinity;
    for (const m of this.men) {
      if (m.team !== h.team || m === h || !m.nr) continue;
      const cost = Math.abs(m.z - z) + Math.abs(far(m, h) - 15) * 0.35 + (m === this.lastFrom ? 9 : 0) + this.rng() * 9;
      if (cost < least) (least = cost), (best = m);
    }
    return best;
  }
  _pass(h, to) {
    const d = DIR[to.team];
    const lead = this.after ? 0.5 : 2.5;
    const p = { x: clamp(to.x + (this.rng() - 0.5) * 2, -32, 32), y: 0.17, z: clamp(to.z + d * lead, -46, 46) };
    const way = far(h, p);
    this.lastFrom = h;
    h.kick = 0;
    this._fly(p, Math.max(0.45, way / (way > 24 ? 19 : 16)), way > 24 ? way * 0.13 : 0, to);
    this.hold = (this.after ? 1.1 : 0.6) + this.rng() * 1.2;
  }
  _shoot(h) {
    const d = DIR[this.attack];
    const s = this.rng() < 0.5 ? -1 : 1;
    const r = this.rng;
    const to =
      this.end === 'goal' ? { x: s * (1.5 + r() * 1.7), y: 0.35 + r() * 1.7, z: d * 54 }
      : this.end === 'save' ? { x: s * (0.6 + r() * 1.6), y: 0.5 + r() * 1.1, z: d * 51.3 }
      : r() < 0.6 ? { x: s * (4.6 + r() * 2), y: 0.3 + r(), z: d * 55.4 }
      : { x: s * r() * 3, y: 3.3 + r(), z: d * 55.4 };
    h.kick = 0;
    this.scorer = h;
    this.shot = to;
    this._fly(to, Math.max(0.5, far(h, to) / 25), 0.25, 'shot');
    const keeper = this.men[(1 - this.attack) * 11];
    keeper.side = Math.sign(to.x - keeper.x) * d || 1; // seen from the keeper, who looks the other way
    keeper.dive = this.end === 'save' || Math.abs(to.x) < 4 ? -0.18 : 9;
  }
  _lose(h) {
    this.after = 'lost';
    this.since = 0;
    this._pass(h, this._nearest(1 - this.attack, { x: h.x, z: h.z + DIR[this.attack] * 7 }));
  }
  _fly(to, T, arc, whom) {
    const b = this.ball;
    this.flight = { from: { x: b.x, y: b.y, z: b.z }, to, T, arc, t: 0, whom };
    this.holder = null;
  }
  _landed(f) {
    this.flight = null;
    const keeper = this.men[(1 - this.attack) * 11];
    if (f.whom === 'shot') {
      this.after = this.end;
      this.since = 0;
      if (this.end === 'goal') {
        this.scorer.cheer = 1;
        const mates = this.men.filter((m) => m.team === this.attack && m !== this.scorer && m.nr).sort((a, b) => far(a, this.scorer) - far(b, this.scorer));
        mates.forEach((m, k) => (m.cheer = k < 5 ? 2 + k : 1.5));
        this.party = { x: Math.sign(this.scorer.x || 1) * 24, z: DIR[this.attack] * 43 };
      } else {
        this.holder = keeper;
        this.hold = 3;
      }
    } else if (f.whom) this.holder = f.whom;
    else this._middle(this.first);
  }

  // ---- where everybody runs
  _run(t) {
    const b = this.ball;
    const f = this.flight;
    const side = this.holder ? this.holder.team : f?.whom?.team ?? this.attack;
    const press = this.holder || (f?.whom?.team !== undefined ? f.whom : null);
    const near = press ? this.men.filter((m) => m.team === 1 - press.team && m.nr).sort((a, c) => far(a, press) - far(c, press)) : [];
    for (const m of this.men) {
      m.kick += STEP;
      m.dive += STEP;
      let to;
      let top = 6.2;
      let look = b;
      const d = m.team === 2 ? 1 : DIR[m.team];
      if (this.again) {
        const [x, z] = this._kickoff(m);
        to = { x, z };
        top = 8.6;
      } else if (m.cheer) {
        const k = m.cheer;
        to = k === 1.5 ? { x: m.x * 0.98, z: m.z + d * 2 } : { x: this.party.x + (k > 1 ? Math.cos(k * 1.3) * 1.5 : 0), z: this.party.z + (k > 1 ? Math.sin(k * 1.3) * 1.5 : 0) };
        top = k === 1.5 ? 2.5 : 7.4;
        look = k > 1.5 ? this.scorer : null;
      } else if (m.team === 2) {
        to = { x: clamp(b.x * 0.7 + 9, -28, 28), z: clamp(b.z * 0.82, -40, 40) };
        top = 5.4;
      } else if (!m.nr) {
        // the keepers
        const own = -d * HALF.z;
        const close = clamp(1 - Math.abs(b.z - own) / 60, 0, 1);
        to = { x: clamp(b.x * 0.14, -2.6, 2.6), z: own + d * (7 - close * 5.6) };
        if (f?.whom === 'shot' && m.team !== this.attack) {
          const reach = this.end === 'save' ? 1 : 0.45;
          to = { x: m.x + (this.shot.x - m.x) * reach, z: own + d * 1.1 };
          top = 7;
        }
        if (this.after === 'wide' && m.team !== this.attack) to = { x: 3, z: own + d * 5 };
        top = Math.max(top, 5);
      } else if (m === this.holder) {
        // runs with the ball, past whoever stands in the way
        const aim = { x: m.x * (Math.abs(m.z) > 30 ? 0.55 : 0.94) + Math.sin(this.time * 1.3 + m.i) * 2.5, z: d * 39 };
        to = this.still > 0 || this.after ? { x: m.x, z: m.z + d * 0.5 } : aim;
        top = this.after ? 1.5 : 5.2;
        look = null;
      } else if (f && f.whom === m) {
        to = f.to;
        top = 8.4;
      } else {
        const [sx, sz] = SHAPE[m.nr];
        const mine = m.team === side;
        const bz = b.z * d;
        // the team moves with the ball, its lines close up in defence
        let z = mine ? sz * 0.72 + bz * 0.66 + 3 : Math.min(sz * 0.62 + bz * 0.62 - 7, bz + 12);
        z = clamp(z, -46, m.nr < 5 ? 14 : 45);
        const x = sx * d * (mine ? 0.98 : 0.74) + b.x * (mine ? 0.14 : 0.3);
        to = { x: clamp(x + Math.sin(this.time * 0.35 + m.i * 2.1) * 2.6, -32.5, 32.5), z: (z + Math.sin(this.time * 0.27 + m.i) * 2) * d };
        const k = near.indexOf(m);
        if (press && k >= 0 && k < 2 && !this.after) {
          const off = k ? 5 : 1.9;
          to = { x: press.x * (1 - off * 0.012) + (k ? 2 : 0), z: press.z - d * off };
          top = 6.4;
        }
      }
      this._go(m, to, top, look, t);
    }
    // nobody runs through anybody
    for (let i = 0; i < 23; i++)
      for (let j = i + 1; j < 23; j++) {
        const [a, c] = [this.men[i], this.men[j]];
        const [dx, dz] = [c.x - a.x, c.z - a.z];
        const q = dx * dx + dz * dz;
        if (q > 1 || q < 1e-6) continue;
        const k = ((1 - Math.sqrt(q)) / Math.sqrt(q)) * 0.25;
        (a.x -= dx * k), (a.z -= dz * k), (c.x += dx * k), (c.z += dz * k);
      }
  }
  _go(m, to, top, look) {
    const [dx, dz] = [to.x - m.x, to.z - m.z];
    const way = Math.hypot(dx, dz);
    const want = m.dive > 0.15 && m.dive < 1.6 ? 0 : way < 0.25 ? 0 : Math.min(top, way * 1.9);
    m.v += clamp(want - m.v, -14 * STEP, 9 * STEP);
    if (way > 0.01) {
      const s = Math.min(way, m.v * STEP);
      m.x += (dx / way) * s;
      m.z += (dz / way) * s;
    }
    m.phase += m.v * STEP * 1.75;
    // they look where they run, and at the ball when they are slow
    const yaw = m.v > 2.2 || !look ? Math.atan2(dx, dz) : Math.atan2(look.x - m.x, look.z - m.z);
    if (way < 0.05 && !look) return;
    const turn = ((yaw - m.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    m.yaw += clamp(turn, -9 * STEP, 9 * STEP);
  }

  _roll() {
    const b = this.ball;
    const f = this.flight;
    if (f) {
      f.t += STEP;
      const k = Math.min(1, f.t / f.T);
      // a pass on the grass slows down a little on its way
      const e = f.whom === 'shot' || f.arc ? k : 1 - (1 - k) ** 1.35;
      b.x = f.from.x + (f.to.x - f.from.x) * e;
      b.z = f.from.z + (f.to.z - f.from.z) * e;
      b.y = f.from.y + (f.to.y - f.from.y) * e + f.arc * 4 * k * (1 - k);
      if (k === 1) this._landed(f);
    } else if (this.after === 'goal') b.y = Math.max(0.17, b.y - 5 * STEP); // falls down in the net
    else if (this.holder) {
      const h = this.holder;
      const inHands = !h.nr && this.after === 'save' && this.hold > 0.1;
      const ahead = this.still > 0 ? 0.6 : 0.62 + Math.max(0, Math.sin(h.phase)) * 0.09 * h.v;
      const to = { x: h.x + Math.sin(h.yaw) * (inHands ? 0.42 : ahead), y: inHands ? (h.dive < 1.3 ? 0.5 : 1.15) : 0.17, z: h.z + Math.cos(h.yaw) * (inHands ? 0.42 : ahead) };
      for (const q of ['x', 'y', 'z']) b[q] += (to[q] - b[q]) * 0.5;
    }
  }
}
