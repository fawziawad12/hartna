import * as THREE from 'three';
import { buildPerson, SKINS } from './clothes.js';
import { facesFor } from './faces.js';
import { HAIR_COLORS } from './hair.js';
import { CLOTHES, CLOTHES_PLACES, CURRENCY, change, clothesIn, fits, fmt, outfitName, priceOf } from './economy.js';

// The fitting room: a big character that turns, and every piece of clothing to try on.

// where the camera looks for the picture of a piece: height, distance, turn of the person
const VIEW = {
  body: [1.0, 3.5, 0.45],
  head: [1.86, 1.3, 0.5],
  hair: [1.68, 1.75, 0.45],
  hand: [0.74, 1.7, 1.25],
  feet: [0.14, 1.15, 0.75],
  face: [1.8, 1.05, 0.4],
  mine: [1.77, 1.2, 0.18], // the faces one can choose
  neck: [1.5, 1.6, 0.35],
  back: [1.25, 2.9, 2.6],
};
const SPECIAL = { watch: [0.98, 1.3, -1.1], gown: [1.0, 3.9, 0.45], waves: [1.55, 2.2, 0.45], halfup: [1.55, 2.2, 0.6], ponytail: [1.68, 1.9, 2.0], bun: [1.78, 1.6, 0.9], shawl: [1.35, 3, 0.45], khimar: [1.4, 2.6, 0.4], niqab: [1.4, 2.6, 0.4], blushhijab: [1.65, 2.1, 0.6], whiteboots: [0.3, 1.5, 0.75], balloons: [1.5, 3.9, 0.4], bisht: [1.0, 3.5, 0.45], football: [1.0, 3.5, 2.75], backpack: [1.25, 2.4, 2.5] };

const ME = { key: 'me', ar: 'شخصيتي', emoji: '🧍' };
const isHair = (key) => CLOTHES.find((c) => c.key === key).on === 'hair';
const pressed = (on) => `aria-pressed="${!!on}"`;
const dots = (what, list, on) => `<div class="w-dots" role="group">${list.map((c) => `<button data-${what}="${c.key}" aria-label="${c.ar}" title="${c.ar}" ${pressed(on(c))} style="background:${c.color}"></button>`).join('')}</div>`;

// account(): what the person trying things on has: { owned, worn, money }, or null when nobody is logged in.
// save(look, price): buy what is missing for this price and put it all on.
// person(what, key): another character, skin, face or hair color was chosen ('character', 'skin', 'face' or 'hair'); it is free.
export class Wardrobe {
  constructor(el, { account, save, person, login, onShow, onClose }) {
    this.el = el;
    this.account = account;
    this.isOpen = false;
    this.place = ME.key;
    this.pictures = new Map();
    el.innerHTML = `
      <div class="w-stage"><canvas></canvas>
        <button class="w-close" aria-label="سكّر">✕</button>
        <div class="w-who"><b>غرفة القياس</b><bdi></bdi></div>
        <span class="w-hint">اسحب لتلفّ الشخصية</span>
      </div>
      <div class="w-side">
        <div class="w-tabs" role="tablist">${[ME, ...CLOTHES_PLACES].map((p) => `<button role="tab" data-place="${p.key}">${p.emoji}<span>${p.ar}</span></button>`).join('')}</div>
        <div class="w-items"></div>
        <div class="w-foot"><div class="w-sum"></div><button class="ghost" data-do="clear">شيل الكل</button><button class="ghost" data-do="show">شوفني بالمدينة</button><button class="gold" data-do="save"></button></div>
      </div>`;
    this.canvas = el.querySelector('canvas');
    el.querySelector('.w-close').onclick = () => {
      this.close();
      onClose();
    };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.place) {
        this.place = b.dataset.place;
        el.querySelector('.w-items').scrollTop = 0;
        this.renderItems();
      } else if (b.dataset.piece) {
        this.look = change(this.look, b.dataset.piece);
        this.dress(b.dataset.piece);
      } else if (b.dataset.skin) {
        this._change({ skin: SKINS.find((s) => s.key === b.dataset.skin).color });
        person('skin', b.dataset.skin);
      } else if (b.dataset.face) {
        this._change({ face: b.dataset.face }, false);
        person('face', b.dataset.face);
      } else if (b.dataset.hair) {
        this._change({ hair: b.dataset.hair });
        person('hair', b.dataset.hair);
      } else if (b.dataset.character) {
        const who = b.dataset.character;
        if ((who === 'girl') === this.girl) return;
        this._change({ girl: who === 'girl', look: this.look.filter((k) => fits(CLOTHES.find((c) => c.key === k), who)) });
        person('character', who);
      } else if (b.dataset.do === 'plain-hair') {
        this.look = this.look.filter((k) => !isHair(k));
        this.dress();
      } else if (b.dataset.do === 'clear') {
        this.look = this.look.filter(isHair);
        this.dress();
      } else if (b.dataset.do === 'show') {
        const look = this.look;
        this.close();
        onShow(look);
      } else if (b.dataset.do === 'save') {
        if (!this.account()) {
          this.close();
          onClose();
          return login();
        }
        this.busy = true;
        this.renderFoot();
        save(this.look, this.missing()).finally(() => {
          this.busy = false;
          if (this.isOpen) this.renderItems();
        });
      }
    });
    let grab = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      grab = e.clientX;
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (grab == null) return;
      this.goal = this.yaw += (e.clientX - grab) * 0.012;
      grab = e.clientX;
      this.idle = -4;
    });
    for (const t of ['pointerup', 'pointercancel']) this.canvas.addEventListener(t, () => (grab = null));
  }

  _setup() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight('#fff1dc', '#9a7452', 1.9));
    const key = new THREE.DirectionalLight('#ffe3bd', 3);
    key.position.set(-2.5, 4.5, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 2.8, bottom: -1.2, near: 1, far: 12 });
    key.shadow.normalBias = 0.02;
    const rim = new THREE.DirectionalLight('#9fd0ff', 1.6);
    rim.position.set(3, 3, -4);
    this.scene.add(key, rim);
    // a round stone step to stand on
    this.step = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.92, 0.12, 48).translate(0, -0.06, 0), new THREE.MeshStandardMaterial({ color: '#d9b98c', roughness: 0.9 }));
    this.step.receiveShadow = true;
    this.scene.add(this.step);
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
  }

  // another skin, face, hair color or character; pictures: whether the small pictures change with it
  _change(what, pictures = true) {
    Object.assign(this, what);
    if (pictures) this.pictures.clear();
    this.goal = -0.35; // the face to the front
    this.yaw %= Math.PI * 2;
    this.idle = -3;
    this.dress();
  }

  open({ skin, look, username, face = null, hair = null, girl = false }) {
    if (!this.renderer) this._setup();
    if (this.skin !== skin || this.girl !== girl || this.hair !== hair || this.face !== face) this.pictures.clear();
    Object.assign(this, { skin, girl, face, hair, look, isOpen: true, yaw: -0.35, goal: -0.35, idle: 0, time: 0 });
    this.el.hidden = false;
    this.el.querySelector('.w-who bdi').textContent = username ? '@' + username : '';
    this.el.querySelector('[data-do=show]').hidden = !username;
    this.dress();
    this.last = performance.now();
    requestAnimationFrame(this._frame);
  }

  close() {
    this.isOpen = false;
    this.el.hidden = true;
    this._undress();
  }

  _undress() {
    if (!this.person) return;
    this.scene.remove(this.person.group);
    this.person.dispose();
    this.person = null;
  }

  dress(piece) {
    this._undress();
    this.person = buildPerson(this.skin, this.look, { girl: this.girl, face: this.face, hair: this.hair, keep: false, phone: false });
    this.scene.add(this.person.group);
    // what hangs on the back is seen from the back
    if (piece) {
      const back = this.look.includes(piece) && ['backpack', 'oud', 'football', 'ponytail'].includes(piece);
      this.goal = back ? Math.PI - 0.45 : -0.35;
      this.yaw %= Math.PI * 2;
      this.idle = -3;
    }
    this.renderItems();
  }

  // small pictures of the clothes, taken one by one on this same person when first needed
  _picture(c) {
    const [y, far, turn] = SPECIAL[c.key] || VIEW[c.on];
    const p = buildPerson(this.skin, c.look || [c.key], { girl: this.girl, face: c.face || this.face, hair: this.hair, keep: false, phone: false });
    if (this.person) this.person.group.visible = false;
    this.step.visible = false;
    p.group.rotation.y = turn;
    this.scene.add(p.group);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(220, 220, false);
    this.camera.aspect = 1;
    this.camera.position.set(0, y + 0.08 * far, far);
    this.camera.lookAt(0, y, 0);
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
    this.pictures.set(c.key, this.canvas.toDataURL('image/webp', 0.9));
    this.scene.remove(p.group);
    p.dispose();
    this.step.visible = true;
    if (this.person) this.person.group.visible = true;
  }

  renderItems() {
    const character = this.girl ? 'girl' : 'boy';
    const show = (cards) => cards.filter((c) => !this.pictures.has(c.key)).forEach((c) => this._picture(c));
    const card = (c, data, on, below) => `<button class="w-item" ${data} ${pressed(on)}><img src="${this.pictures.get(c.key)}" alt="" /><b>${c.ar}</b>${below}</button>`;
    const FREE = '<span class="own">مجاني</span>';
    const owned = this.account()?.owned || [];
    const pieces = clothesIn(this.place, character);
    let html = '';
    if (this.place === ME.key) {
      const faces = facesFor(this.girl).map((f) => ({ ...f, face: f.key, key: `face-${f.key}`, on: 'mine', look: this.look.filter(isHair) }));
      faces.forEach((f) => this.pictures.delete(f.key)); // they show the hair that is on now
      show(faces);
      const mine = faces.find((f) => f.face === this.face) || faces[0];
      html = `<div class="w-two">${[['boy', '👦 ولد'], ['girl', '👧 بنت']].map(([k, ar]) => `<button data-character="${k}" ${pressed(k === character)}>${ar}</button>`).join('')}</div>
        <h4>لون البشرة</h4>${dots('skin', SKINS, (s) => s.color === this.skin)}
        <h4>الوجه</h4>${faces.map((f) => card(f, `data-face="${f.face}"`, f === mine, FREE)).join('')}`;
    } else {
      const plain = { key: 'plain-hair', ar: this.girl ? 'ضفيرتين' : 'قصير', on: 'hair', look: [] };
      const hair = this.place === 'hair';
      show(hair ? [plain, ...pieces] : pieces);
      if (hair) html = `<h4>لون الشعر</h4>${dots('hair', HAIR_COLORS, (c) => c.key === (this.hair || 'black'))}<h4>التسريحة</h4>${card(plain, 'data-do="plain-hair"', !pieces.some((c) => this.look.includes(c.key)), FREE)}`;
      html += pieces.map((c) => card(c, `data-piece="${c.key}"`, this.look.includes(c.key), !c.price ? FREE : owned.includes(c.key) ? '<span class="own">عندك ✅</span>' : `<span>${fmt(c.price)} ${CURRENCY.emoji}</span>`)).join('');
    }
    this._size();
    this.el.querySelectorAll('[data-place]').forEach((b) => b.setAttribute('aria-selected', b.dataset.place === this.place));
    this.el.querySelector('.w-items').innerHTML = html;
    this.renderFoot();
  }

  // the price of what they have on and don't own yet
  missing() {
    const owned = this.account()?.owned || [];
    return priceOf(this.look.filter((k) => !owned.includes(k)));
  }

  renderFoot() {
    const mine = this.account();
    const price = this.missing();
    const names = CLOTHES.filter((c) => this.look.includes(c.key)).map((c) => c.ar);
    const worn = !!mine && outfitName([...mine.worn].sort()) === outfitName([...this.look].sort());
    const short = mine ? Math.ceil(price - mine.money) : 0;
    this.el.querySelector('.w-sum').innerHTML = `<b>${price ? `${fmt(price)} ${CURRENCY.emoji}` : names.length ? 'كله عندك' : 'لبس مدينتنا'}</b><span>${names.join(' + ') || 'مجاني لكل الساكنين. اختار قطعة لتجرّبها'}</span>${mine ? `<span>معك ${fmt(mine.money)} ${CURRENCY.emoji}</span>` : ''}`;
    this.el.querySelector('[data-do=clear]').disabled = this.look.every(isHair);
    const b = this.el.querySelector('[data-do=save]');
    b.disabled = this.busy || worn || short > 0;
    b.textContent = !mine ? 'سجّل دخول لتشتري' : this.busy ? 'لحظة…' : worn ? 'لابسه' : short > 0 ? `ناقصك ${fmt(short)} ${CURRENCY.emoji}` : price ? `اشتري والبس · ${fmt(price)}` : 'البس';
  }

  _size() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.shown = `${w}x${h}`;
    this.camera.aspect = w / h;
    // the whole person with balloons fits in, also on a narrow screen
    const far = Math.max(5.6, 3.1 / (w / h));
    this.camera.position.set(0, 1.5, far);
    this.camera.lookAt(0, 1.2, 0);
    this.camera.updateProjectionMatrix();
  }

  _frame = (now) => {
    if (!this.isOpen) return;
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    this.time += dt;
    this.idle += dt;
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement;
    if (this.shown !== `${w}x${h}`) this._size();
    if (this.idle > 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches) this.goal += dt * 0.35; // turn slowly when nobody touches it
    this.yaw += (this.goal - this.yaw) * Math.min(1, dt * 7);
    const p = this.person;
    p.group.rotation.y = this.yaw;
    const breath = Math.sin(this.time * 1.8);
    p.armL.rotation.x = breath * 0.04;
    p.armR.rotation.x = -breath * 0.04;
    p.group.position.y = 0.006 + breath * 0.004;
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this._frame);
  };
}
