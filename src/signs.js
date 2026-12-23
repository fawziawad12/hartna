import * as THREE from 'three';
import { Batch } from './batch.js';

export const GOLD = '#d4a94a';
export const ltr = (s) => `\u2066${s}\u2069`; // keeps the @ before the name inside Arabic text
export const texture = (canvas) => {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
// shrink the font until the text fits (Instagram names can be 30 letters long)
export function fitText(ctx, text, x, y, maxW, size, font = 'Cairo, sans-serif', weight = 700) {
  do ctx.font = `${weight} ${size}px ${font}`;
  while (ctx.measureText(text).width > maxW && (size -= 2) > 14);
  ctx.fillText(text, x, y);
}

// All the small signs share one texture, so they draw in a single call.
export class Signs {
  constructor() {
    this.list = [];
  }
  add(text, M, w, h, bg, color) {
    this.list.push({ text, M, w, h, bg, color });
  }
  build() {
    const [cols, cw, ch] = [5, 384, 96];
    const rows = Math.ceil(this.list.length / cols);
    const c = document.createElement('canvas');
    c.width = cols * cw;
    c.height = rows * ch;
    const ctx = c.getContext('2d');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';
    const batch = new Batch();
    this.list.forEach((s, i) => {
      const x = (i % cols) * cw;
      const y = Math.floor(i / cols) * ch;
      ctx.fillStyle = s.bg;
      ctx.fillRect(x, y, cw, ch);
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 5;
      ctx.strokeRect(x + 6, y + 6, cw - 12, ch - 12);
      ctx.fillStyle = s.color;
      fitText(ctx, s.text, x + cw / 2, y + ch / 2 + 5, cw - 36, 66);
      const g = new THREE.PlaneGeometry(s.w, s.h);
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (x + uv.getX(k) * cw) / c.width, 1 - (y + (1 - uv.getY(k)) * ch) / c.height);
      batch.add('signs', g, s.M);
    });
    return batch.build({ signs: new THREE.MeshBasicMaterial({ map: texture(c), color: new THREE.Color(0.78, 0.78, 0.78) }) }).signs;
  }
}
