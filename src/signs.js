import * as THREE from 'three';
import { Batch } from './batch.js';
import { LIGHT, drawnOnce } from './quality.js';

export const GOLD = '#d4a94a';
export const ltr = (s) => `\u2066${s}\u2069`; // keeps the @ before the name inside Arabic text
export const texture = (canvas) => {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return drawnOnce(t);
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
    const k = [1, 0.5, 0.36][LIGHT]; // smaller on phones
    c.width = cols * cw * k;
    c.height = rows * ch * k;
    const ctx = c.getContext('2d');
    ctx.scale(k, k);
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
      for (let j = 0; j < uv.count; j++) uv.setXY(j, (x + uv.getX(j) * cw) / (cols * cw), 1 - (y + (1 - uv.getY(j)) * ch) / (rows * ch));
      batch.add('signs', g, s.M);
    });
    return batch.build({ signs: new THREE.MeshBasicMaterial({ map: texture(c), color: new THREE.Color(0.78, 0.78, 0.78) }) }).signs;
  }
}
