import { KEYS } from './walk.js';
import { R } from './city.js';
import { BAZAAR_AREA } from './bazaar.js';

// Arrow keys / WASD slide the view over the whole city, in the directions of the screen.
export class Pan {
  // allowed: whether the keys belong to the city now, not to a panel or a walking character
  constructor(allowed) {
    this.keys = new Set();
    addEventListener('keydown', (e) => {
      if (!allowed() || e.target.closest?.('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (KEYS[e.code]) this.keys.add(e.code);
      this.fast = e.shiftKey;
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      this.fast = e.shiftKey;
    });
    addEventListener('blur', () => this.stop());
  }

  stop() {
    this.keys.clear();
  }

  // moves the camera and what it looks at together
  update(dt, camera, target) {
    let [x, y] = [0, 0];
    for (const code of this.keys) (x += KEYS[code][0]), (y += KEYS[code][1]);
    if (!x && !y) return false;
    const [fx, fz] = [target.x - camera.position.x, target.z - camera.position.z];
    const flat = Math.hypot(fx, fz) || 1;
    // the further away, the faster
    const step = (Math.max(12, camera.position.distanceTo(target) * 0.6) * (this.fast ? 2 : 1) * dt) / Math.hypot(x, y) / flat;
    const within = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const nx = within(target.x + (fx * y - fz * x) * step, BAZAAR_AREA.x0, R);
    const nz = within(target.z + (fz * y + fx * x) * step, -R, R);
    camera.position.x += nx - target.x;
    camera.position.z += nz - target.z;
    target.x = nx;
    target.z = nz;
    return true;
  }
}
