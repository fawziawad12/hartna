import * as THREE from 'three';
import { JUMP, airborne, heightAt } from './jump.js';

// The player's own character: arrow keys / WASD on a computer, a thumb stick on a phone.
// Space or a button jumps.
// Dragging the picture turns the camera, which stays behind the character.
const WALK = 3.4; // metres a second
const RUN = 6.5;
export const KEYS = { ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const TILTS = [0, 0.15, 0.3, 0.45, 0.6, 0.8, 1, 1.2]; // look from higher up when a house is in the way

export class Walker {
  // stick: the thumb stick's element, with its knob inside; jump: the button
  constructor({ canvas, stick, jump, camera }) {
    this.camera = camera;
    this.on = false;
    this.keys = new Set();
    this.thumb = [0, 0];
    this.yaw = 0; // where the camera looks
    this.tilt = 0.34;
    this.up = 0; // looking up, at a dome or a minaret
    this.calm = false; // no running, in a mosque
    this.dist = 7.5;
    this.look = new THREE.Vector3();
    this.pace = [0, 0]; // metres a second along x and z
    this.wish = 0; // seconds that a wish to jump still counts
    this.jumpedAt = 0;

    addEventListener('keydown', (e) => {
      if (!this.on || e.target.closest?.('input') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (KEYS[e.code] || e.code === 'Space') e.preventDefault();
      if (e.code === 'Space' && !e.repeat) this.jump();
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => {
      if (this.on && e.code === 'Space' && !e.target.closest?.('input')) e.preventDefault(); // Space would also press the last button
      this.keys.delete(e.code);
    });
    jump.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.jump();
    });
    addEventListener('blur', () => this._letGo());

    let drag = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (this.on && !drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    addEventListener('pointermove', (e) => {
      if (drag?.id !== e.pointerId) return;
      if (this.on) {
        this.yaw -= (e.clientX - drag.x) * 0.006;
        // below the lowest place behind the character, the camera starts to look up
        const tilt = THREE.MathUtils.clamp(this.tilt - this.up + (e.clientY - drag.y) * 0.004, 0.12 - 0.85, 1.2);
        this.tilt = Math.max(0.12, tilt);
        this.up = this.tilt - tilt;
        this.turned = 1.5; // leave the camera where the player put it for a moment
      }
      Object.assign(drag, { x: e.clientX, y: e.clientY });
    });
    // the mouse wheel zooms (some browsers count it in lines instead of pixels)
    canvas.addEventListener('wheel', (e) => {
      if (this.on) this.dist = THREE.MathUtils.clamp(this.dist * Math.exp(e.deltaY * (e.deltaMode ? 33 : 1) * 0.0015), 3, 24);
    }, { passive: true });

    const knob = stick.firstElementChild;
    let finger = null;
    this._centre = () => {
      finger = null;
      this.thumb = [0, 0];
      knob.style.transform = '';
    };
    const push = (e) => {
      const box = stick.getBoundingClientRect();
      const r = box.width / 2;
      let x = (e.clientX - box.left - r) / r;
      let y = (e.clientY - box.top - r) / r;
      const len = Math.hypot(x, y);
      if (len > 1) (x /= len), (y /= len);
      knob.style.transform = `translate(${x * r * 0.6}px, ${y * r * 0.6}px)`;
      this.thumb = len < 0.18 ? [0, 0] : [x, -y];
    };
    stick.addEventListener('pointerdown', (e) => {
      if (finger !== null) return;
      e.preventDefault();
      finger = e.pointerId;
      push(e);
    });
    addEventListener('pointermove', (e) => e.pointerId === finger && push(e));
    for (const end of ['pointerup', 'pointercancel'])
      addEventListener(end, (e) => {
        if (e.pointerId === finger) this._centre();
        if (e.pointerId === drag?.id) drag = null;
      });
  }

  _letGo() {
    this.keys.clear();
    this._centre();
  }

  // drive: the resident's { x, z, y, yaw, v }, see Residents.hold
  start(drive, ground) {
    this.on = true;
    this.fresh = true;
    this.yaw = drive.yaw;
    this.tilt = 0.34;
    this.up = 0;
    this.dist = 7.5;
    this.turned = 0;
    this.pace = [0, 0];
    this.wish = 0;
    drive.jump = null;
    Object.assign(drive, ground.nearest(drive.x, drive.z));
  }

  stop() {
    this.on = false;
    this._letGo();
  }

  // Space or the jump button. A press just before the landing counts for the next jump.
  jump() {
    if (this.on && !this.calm) this.wish = 0.25;
  }

  update(dt, drive, ground) {
    this.wish = this.calm ? 0 : Math.max(0, this.wish - dt);
    if (this.wish && drive.jump === null) {
      this.wish = 0;
      drive.jump = 0;
      this.jumpedAt = performance.now();
    }
    let [x, y] = this.thumb;
    let speed = Math.hypot(x, y) * RUN;
    for (const code of this.keys) if (KEYS[code]) (x += KEYS[code][0]), (y += KEYS[code][1]);
    if (!this.thumb[0] && !this.thumb[1]) speed = x || y ? (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? RUN : WALK) : 0;
    if (this.calm) speed = Math.min(speed, WALK);
    // the knees take the landing before the next steps
    if (drive.jump >= JUMP.touchDown) speed *= 0.55 + (0.45 * (drive.jump - JUMP.touchDown)) / (JUMP.end - JUMP.touchDown);
    const len = Math.hypot(x, y);
    if (len) (x /= len), (y /= len);
    const [s, c] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const to = [(s * y - c * x) * speed, (c * y + s * x) * speed];
    // in the air one flies on; the player can only steer a little
    if (airborne(drive.jump)) for (const k of [0, 1]) this.pace[k] += (to[k] - this.pace[k]) * Math.min(1, dt * 2);
    else this.pace = to;
    const [vx, vz] = this.pace;
    drive.v = 0;
    if (Math.hypot(vx, vz) > 0.05) {
      const from = [drive.x, drive.z];
      ground.move(drive, vx * dt, vz * dt);
      drive.yaw = Math.atan2(vx, vz);
      // against a wall the legs stop too
      if (dt) drive.v = Math.hypot(drive.x - from[0], drive.z - from[1]) / dt;
      if (drive.v < 0.3) drive.v = 0;
    }
    if (len && speed) {
      // walking to the side with the thumb slowly brings the camera round; with keys the view stays, so that
      // left and right are always the screen's
      if (this.turned > 0) this.turned -= dt;
      else if (this.thumb[0] || this.thumb[1]) this.yaw -= x * dt * 1.1;
    }
    drive.y = ground.heightAt(drive.x, drive.z);
    this._camera(dt, drive, ground);
  }

  _camera(dt, drive, ground) {
    // the camera goes up only part of the way, so that the jump is seen
    const head = new THREE.Vector3(drive.x, drive.y + 1.7 + heightAt(drive.jump) * 0.4, drive.z);
    const ease = this.fresh ? 1 : Math.min(1, dt * 12);
    this.look.lerp(head, ease);
    const chest = new THREE.Vector3(drive.x, drive.y + 1, drive.z);
    // the first tilt that sees the whole way, else the one that sees most
    let best = null;
    for (const more of TILTS) {
      const tilt = Math.min(1.45, this.tilt + more);
      const dir = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(tilt), Math.sin(tilt), -Math.cos(this.yaw) * Math.cos(tilt));
      const far = Math.max(0.5, ground.sight(chest, dir, this.dist));
      if (!best || far > best.far + 0.5) best = { far, tilt };
      if (far >= this.dist) break;
    }
    if (this.fresh) this.view = { ...best };
    const slow = Math.min(1, dt * 6);
    this.view.tilt += (best.tilt - this.view.tilt) * slow;
    this.view.far += (best.far - this.view.far) * (best.far < this.view.far ? Math.min(1, dt * 14) : slow);
    const { tilt } = this.view;
    const dir = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(tilt), Math.sin(tilt), -Math.cos(this.yaw) * Math.cos(tilt));
    // gliding from one view to the next must not cut through a roof
    const far = (this.view.far = ground.indoors(this.look, dir, this.view.far));
    this.camera.position.copy(this.look).addScaledVector(dir, far);
    // from a seat one looks over one's own head at what happens in front
    const seat = (this.seated = THREE.MathUtils.lerp(this.seated || 0, drive.sit ? 1 : 0, this.fresh ? 1 : Math.min(1, dt * 5)));
    this.camera.lookAt(this.look.x + Math.sin(this.yaw) * 16 * seat, this.look.y - (0.5 + drive.y * 0.45) * seat, this.look.z + Math.cos(this.yaw) * 16 * seat);
    this.camera.rotateX(this.up);
    this.fresh = false;
  }
}
