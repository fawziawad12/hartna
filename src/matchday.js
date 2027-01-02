import { online, rpc } from './api.js';
import { PREVIEW } from './config.js';
import { BLOCK, Match, SLOT, TEAMS } from './match.js';
import { mulberry32 } from './rng.js';
import { makeLabel } from './labels.js';

// The day of the match: asks the city for the score and the goals (052_match.sql), keeps the match on the grass going with
// them, and says what the page shows. Every comment «1» is a goal for Madrid and every «2» one for Barcelona.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmt = (n) => Number(n).toLocaleString('en-US');
const AFTER = 24 * 3600; // the result stays this long
const NAMES = 7; // so many name tags over the seats

export class MatchDay {
  // changed(): the match began or is over, so people can walk somewhere else now
  constructor({ stadium, names, me, changed }) {
    Object.assign(this, { stadium, names, me, changed });
    this.data = null;
    this.goals = new Map(); // slot -> { team, goals, who }
    this.ahead = (Date.now() - performance.now()) / 1000;
    this.match = new Match((slot) => this.goals.get(slot) || null);
    this.near = false; // somebody is looking at it
    this.tags = new Map();
    this.joy = null;
    this.news = null;
  }

  get now() {
    return performance.now() / 1000 + this.ahead;
  }
  get on() {
    return !!this.data && this.now >= this.data.from && this.now < this.data.until;
  }
  get over() {
    return !!this.data && this.now >= this.data.until && this.now < this.data.until + AFTER;
  }

  start() {
    const ask = async () => {
      clearTimeout(this.timer);
      if (!document.hidden) await this._ask().catch(() => {});
      this._place();
      this.timer = setTimeout(ask, this.near ? 20000 : 60000);
    };
    this.ask = ask;
    document.addEventListener('visibilitychange', () => !document.hidden && ask());
    return ask();
  }
  async _ask() {
    if (PREVIEW) return this._pretend();
    if (!online) return;
    // who sits in the seats is a long list: only for whoever looks, and not every time
    const people = this.near && (!this.fansAt || this.now - this.fansAt > 120);
    const before = performance.now();
    const data = await rpc('get_match', { p_fans: !!people });
    if (data) this.ahead = data.now / 1000 - (before + performance.now()) / 2000;
    this._hear(data);
    if (data?.fans) this.fansAt = this.now;
  }
  _hear(data) {
    if (data) data.fans ||= this.data?.fans;
    this.data = data;
    this.goals.clear();
    for (const [slot, team, goals, who] of data?.goals || []) this.goals.set(slot, { team, goals, who });
  }
  // the private preview has no server: goals come by themselves, from people who live in its copy of the city
  _pretend() {
    const names = this.names();
    const from = Math.floor(this.now / 86400) * 86400;
    const slot = Math.floor(this.now / SLOT);
    const goals = [];
    const first = slot - BLOCK * 2;
    for (let s = first; s < slot + 3; s++) {
      const r = mulberry32(s);
      if (r() < 0.6) goals.push([s, r() < 0.5 ? 0 : 1, 1, [names[Math.floor(r() * names.length)]]]);
    }
    const base = [0, 0];
    for (let s = from / SLOT; s < first; s++) {
      const r = mulberry32(s);
      if (r() < 0.6) base[r() < 0.5 ? 0 : 1]++;
    }
    this._hear({ from, until: from + 86400, base, goals, fans: names.slice(0, 420).map((n, k) => [n, (k * 7) % 5 < 2 ? 0 : 1]) });
  }

  _place() {
    if (this.stadium.setMatch(this.on ? this.match : null)) this.changed();
  }

  score() {
    if (!this.data) return [0, 0];
    const out = [...this.data.base];
    const slot = Math.floor(this.now / SLOT);
    for (const [s, g] of this.goals) if (this.over || (this.near && this.match.ready ? this.match.scored(s) : s < slot)) out[g.team] += g.goals;
    return out;
  }
  left() {
    const s = Math.max(0, this.data.until - this.now);
    const [h, m] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60)];
    return h ? `باقي ${h} س و${m} د` : m ? `باقي ${m} د` : 'آخر دقيقة';
  }
  scoreHtml() {
    const [a, b] = this.score();
    return `<i class="t0">${TEAMS[0].ar}</i><b>${fmt(a)}</b><span>-</span><b>${fmt(b)}</b><i class="t1">${TEAMS[1].ar}</i>`;
  }
  // the seat of somebody who wrote 1 or 2
  seatOf(name) {
    return this.stadium.fans?.names.find((f) => f.name === name)?.place || null;
  }

  // near: the camera is at the stadium. sitting: ids of the seats where players sit now.
  update(dt, camera, near, sitting) {
    if (near !== this.near) {
      this.near = near;
      if (near) this.ask?.();
    }
    if (this.data && this.on !== !!this.stadium.match) this._place();
    const { players, fans, board } = this.stadium;
    if (!players) return;
    if (this.data?.fans) fans.set(this.data.fans, this.me());
    if (!near) return;
    const score = this.score();
    board.show(score, this.on ? `المباراة شغالة · ${this.left()}` : 'انتهت المباراة');
    fans.mask(sitting);
    if (this.stadium.match) {
      this.match.update(this.now);
      players.group.visible = this.match.ready;
      if (this.match.ready) players.update();
      const joy = this.match.after === 'goal' && this.match.since < 7;
      if (joy && this.joy !== this.match.slot) {
        this.joy = this.match.slot;
        const g = this.goals.get(this.joy);
        if (g) this.news = { team: g.team, until: this.now + 7, html: this._shout(g) };
      }
      fans.update(dt, this.now, joy ? this.match.attack : null);
    } else {
      const winner = score[0] === score[1] ? null : score[0] > score[1] ? 0 : 1;
      fans.update(dt, this.now, this.now % 9 < 4 ? winner : null);
    }
    if (this.news && this.now > this.news.until) this.news = null;
    this._tags(camera);
  }
  _shout({ team, goals, who }) {
    const first = who?.[0] ? `<bdi>@${esc(who[0])}</bdi>` : '';
    const more = goals - 1;
    return `<b>⚽ ${goals > 1 ? `${fmt(goals)} أهداف` : 'هدف'} لـ${TEAMS[team].ar}!</b>${first ? `<span>بتعليق ${first}${more > 0 ? ` و${fmt(more)} معه` : ''}</span>` : ''}`;
  }

  // names over the seats that are nearest to the middle of the picture
  _tags(camera) {
    if (this.now < (this.tagsAt || 0)) return;
    this.tagsAt = this.now + 0.7;
    const { x, z } = this.stadium.group.position;
    const dir = camera.getWorldDirection(camera.position.clone());
    const good = [];
    for (const f of this.stadium.fans.names) {
      const [dx, dy, dz] = [f.place.x + x - camera.position.x, f.place.y + 1 - camera.position.y, f.place.z + z - camera.position.z];
      const d = Math.hypot(dx, dy, dz);
      const c = (dx * dir.x + dy * dir.y + dz * dir.z) / d;
      if (d < 34 && d > 2 && c > 0.8) good.push([d * (2 - c), f]);
    }
    good.sort((a, b) => a[0] - b[0]);
    const want = new Map();
    for (const [, f] of good) {
      if (want.size >= NAMES) break;
      if ([...want.values()].every((o) => Math.hypot(o.place.x - f.place.x, (o.place.y - f.place.y) * 2, o.place.z - f.place.z) > 2.4)) want.set(f.name, f);
    }
    for (const [name, tag] of this.tags)
      if (!want.has(name)) {
        tag.removeFromParent();
        tag.material.map.dispose();
        tag.material.dispose();
        this.tags.delete(name);
      }
    for (const [name, { place, team }] of want) {
      if (this.tags.has(name)) continue;
      const tag = makeLabel('@' + name, { border: team ? 'rgba(230,80,120,.95)' : 'rgba(255,255,255,.95)' });
      tag.position.set(place.x, place.y + 1.95, place.z);
      this.stadium.group.add(tag);
      this.tags.set(name, tag);
    }
  }
}
