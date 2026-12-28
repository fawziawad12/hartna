import * as THREE from 'three';
import { TAU, ball, box, few, part, printed, ring, surface } from './tailor.js';

// The faces one can choose, for free. 'bright' and 'friendly' are how a girl and a boy look
// before they choose. Most are drawn on the front of the head; the keys are also in set_look() (041_new_looks.sql).
export const FACES = [
  { key: 'bright', girl: true, ar: 'عيون واسعة' },
  { key: 'calm', girl: true, ar: 'ناعم' },
  { key: 'sweet', girl: true, ar: 'خدود وردية' },
  { key: 'green', girl: true, ar: 'عيون خضر' },
  { key: 'soft', girl: true, ar: 'بسيط' },
  { key: 'friendly', girl: false, ar: 'مبتسم' },
  { key: 'stubble', girl: false, ar: 'لحية خفيفة' },
  { key: 'beard', girl: false, ar: 'لحية' },
  { key: 'strong', girl: false, ar: 'حواجب عريضة' },
  { key: 'classic', girl: false, ar: 'كرتوني' },
];
export const facesFor = (girl) => FACES.filter((f) => f.girl === girl);

// ---- Drawn faces ------------------------------------------------------------------------------------------
const SIZE = 512;
const WIDE = 0.36; // the canvas covers this much of the head, seen from the front, around MID
const MID = 1.77;
const X = (x) => (0.5 + x / WIDE) * SIZE;
const Y = (y) => (0.5 - (y - MID) / WIDE) * SIZE;
const L = (l) => (l / WIDE) * SIZE;

const curve = (g, points, width, color) => {
  g.strokeStyle = color;
  g.lineWidth = L(width);
  g.lineCap = 'round';
  g.beginPath();
  const [a, b, c] = points.map(([x, y]) => [X(x), Y(y)]);
  g.moveTo(...a);
  g.quadraticCurveTo(...b, ...c);
  g.stroke();
};
const oval = (g, x, y, rx, ry, color, turn = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(X(x), Y(y), L(rx), L(ry), turn, 0, TAU);
  g.fill();
};
const glow = (g, x, y, r, color, alpha) => {
  const s = g.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), L(r));
  s.addColorStop(0, `rgba(${color},${alpha})`);
  s.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = s;
  g.fillRect(X(x - r), Y(y + r), L(r * 2), L(r * 2));
};

// eyes: how wide and high; iris: [dark, light]; lid: how much of the eye the upper lid covers (0 to 1)
const girlFace = ({ rx = 0.032, ry = 0.034, iris, lid = 0, brow = 0, lips, mouth, blush }) => (g) => {
  const ey = 1.79;
  for (const s of [-1, 1]) {
    const ex = s * 0.078;
    glow(g, s * 0.108, 1.733, 0.05, '232,92,92', blush);
    // the white, the iris with light from below, the lid with lashes
    oval(g, ex, ey, rx * 1.12, ry * 1.02, '#fffdf9');
    g.save();
    g.beginPath();
    g.ellipse(X(ex), Y(ey), L(rx * 1.12), L(ry * 1.02), 0, 0, TAU);
    g.clip();
    oval(g, ex - s * 0.002, ey - 0.001, rx * 0.86, ry * 0.95, iris[0]);
    oval(g, ex - s * 0.002, ey - ry * 0.42, rx * 0.56, ry * 0.42, iris[1]);
    oval(g, ex - s * 0.002, ey, rx * 0.44, ry * 0.5, '#0d0807');
    oval(g, ex + 0.009, ey + ry * 0.4, rx * 0.27, ry * 0.25, '#ffffff');
    oval(g, ex - 0.009, ey - ry * 0.45, rx * 0.12, ry * 0.11, 'rgba(255,255,255,.85)');
    g.restore();
    const top = ey + ry * (1.02 - lid);
    curve(g, [[ex - s * rx * 1.12, ey + ry * 0.1], [ex - s * rx * 0.1, top + ry * 0.75], [ex + s * rx * 1.25, ey + ry * 0.35]], 0.0075, '#1c100c');
    for (const [k, len] of [[1.12, 0.013], [0.92, 0.012], [0.68, 0.009]]) curve(g, [[ex + s * rx * k, ey + ry * (0.95 - k * 0.5)], [ex + s * (rx * k + len * 0.6), ey + ry * (1 - k * 0.5) + len * 0.35], [ex + s * (rx * k + len), ey + ry * (1.05 - k * 0.5) + len]], 0.004, '#1c100c');
    curve(g, [[ex - s * rx * 0.7, ey - ry * 1.02], [ex, ey - ry * 1.18], [ex + s * rx * 0.8, ey - ry * 0.85]], 0.0022, 'rgba(60,30,22,.55)');
    curve(g, [[s * 0.043, 1.848 + brow * 0.008], [s * 0.078, 1.866 + brow * 0.004], [s * 0.118, 1.85 - brow * 0.004]], 0.0085, 'rgba(46,27,20,.92)');
  }
  // a small nose: a light spot and a soft shade under it
  glow(g, 0, 1.744, 0.012, '255,240,228', 0.6);
  curve(g, [[-0.008, 1.735], [0, 1.7305], [0.008, 1.735]], 0.0028, 'rgba(110,45,32,.45)');
  if (mouth === 'full') {
    oval(g, 0, 1.6985, 0.021, 0.0055, lips);
    oval(g, 0, 1.6915, 0.0165, 0.007, lips);
    curve(g, [[-0.023, 1.697], [0, 1.6945], [0.023, 1.697]], 0.0024, 'rgba(90,25,28,.75)');
    glow(g, 0, 1.69, 0.008, '255,230,225', 0.5);
  } else {
    curve(g, [[-0.03, 1.7015], [0, 1.6855], [0.03, 1.7015]], 0.0055, lips);
    glow(g, 0, 1.683, 0.012, '190,70,66', 0.35);
  }
};
const boysFace = ({ iris = ['#2a1712', '#6b3a28'], thick = 0.012, tilt = 0, grin = 0.034, shade = 0, beard = 0 }) => (g) => {
  if (shade || beard) {
    // the beard follows the jaw, up to the ears; around the mouth it stays open
    let seed = 3;
    const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    if (beard) {
      g.save();
      g.beginPath();
      g.moveTo(X(-0.19), Y(1.79));
      g.quadraticCurveTo(X(-0.135), Y(1.735), X(-0.07), Y(1.736));
      g.quadraticCurveTo(X(0), Y(1.745), X(0.07), Y(1.736));
      g.quadraticCurveTo(X(0.135), Y(1.735), X(0.19), Y(1.79));
      g.lineTo(X(0.19), Y(1.56));
      g.lineTo(X(-0.19), Y(1.56));
      g.fillStyle = 'rgba(30,19,14,.9)';
      g.fill();
      g.globalCompositeOperation = 'destination-out';
      oval(g, 0, 1.703, 0.043, 0.02, '#000');
      g.restore();
    }
    for (let i = 0; i < (shade ? 2600 : 900); i++) {
      const [x, y] = [(dice() - 0.5) * 0.36, 1.6 + dice() * 0.17];
      const line = 1.738 + Math.abs(x) * 0.2; // where it begins on the cheek
      if (y > line - dice() * 0.02 || Math.hypot(x / 0.04, (y - 1.7) / 0.016) < 1) continue;
      g.fillStyle = `rgba(30,18,13,${shade || 0.5})`;
      g.fillRect(X(x), Y(y), 2.2, 3.2);
    }
  }
  const ey = 1.79;
  for (const s of [-1, 1]) {
    const ex = s * 0.07;
    oval(g, ex, ey, 0.0205, 0.0265, '#fffaf4');
    oval(g, ex - s * 0.001, ey, 0.017, 0.0245, iris[0]);
    oval(g, ex - s * 0.001, ey - 0.01, 0.011, 0.011, iris[1]);
    oval(g, ex - s * 0.001, ey, 0.0085, 0.013, '#0d0807');
    oval(g, ex + 0.005, ey + 0.0105, 0.0052, 0.0065, '#ffffff');
    curve(g, [[ex - s * 0.021, ey + 0.012], [ex, ey + 0.037], [ex + s * 0.0235, ey + 0.013]], 0.006, '#1a0f0b');
    curve(g, [[s * 0.034, 1.846 - tilt * 0.01], [s * 0.066, 1.862], [s * 0.108, 1.845 + tilt * 0.004]], thick, 'rgba(28,17,12,.95)');
    glow(g, s * 0.1, 1.735, 0.036, '205,80,60', 0.16);
  }
  curve(g, [[-0.01, 1.744], [0, 1.739], [0.01, 1.744]], 0.003, 'rgba(80,35,22,.4)');
  curve(g, [[-grin, 1.7095], [0, 1.688], [grin, 1.7095]], 0.0058, 'rgba(92,36,26,.95)');
  for (const s of [-1, 1]) curve(g, [[s * grin, 1.7075], [s * (grin + 0.003), 1.71], [s * (grin + 0.004), 1.7135]], 0.004, 'rgba(92,36,26,.8)');
};
const DRAWN = {
  bright: girlFace({ iris: ['#2c1711', '#8a4f33'], lips: '#8f3a34', blush: 0.4 }),
  calm: girlFace({ rx: 0.03, ry: 0.031, iris: ['#23140f', '#6d4230'], lid: 0.12, brow: 1, mouth: 'full', lips: '#c4696a', blush: 0.34 }),
  sweet: girlFace({ rx: 0.034, ry: 0.037, iris: ['#1c1210', '#5b3428'], lips: '#b5484c', blush: 0.62 }),
  green: girlFace({ iris: ['#2f4a33', '#8bb07a'], brow: 0.6, mouth: 'full', lips: '#b8545a', blush: 0.36 }),
  friendly: boysFace({}),
  stubble: boysFace({ shade: 0.5, thick: 0.013, iris: ['#3a1c12', '#8a4a2e'] }),
  beard: boysFace({ beard: 1, thick: 0.014 }),
  strong: boysFace({ thick: 0.02, tilt: 0.8, grin: 0.03 }),
};

// the cheeks run together to a small chin
const jaw = (y) => 1 - 0.13 * Math.max(0, (1.79 - y) / 0.21) ** 2;
const skull = (wide, detail) => {
  const g = new THREE.SphereGeometry(0.2, ...detail);
  g.scale(wide / 0.2, 1.05, 1).translate(0, 1.79, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * jaw(p.getY(i)));
  g.computeVertexNormals();
  return g;
};
const onHead = (x, y, wide) => 0.2 * Math.sqrt(Math.max(0.02, 1 - (x / wide) ** 2 - ((y - 1.79) / 0.21) ** 2));
function drawnFace(key, wide) {
  const g = surface((u, v) => {
    const [a, r] = [u * TAU, v * 0.172];
    const [x, y] = [Math.sin(a) * r, MID + Math.cos(a) * r];
    return [x, y, onHead(x / jaw(y), y, wide)];
  }, 40, 14);
  const [p, uv, n] = [g.attributes.position, g.attributes.uv, g.attributes.normal];
  const out = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    uv.setXY(i, 0.5 + p.getX(i) / WIDE, 0.5 + (p.getY(i) - MID) / WIDE);
    out.set(p.getX(i) / wide ** 2, (p.getY(i) - 1.79) / 0.21 ** 2, p.getZ(i) / 0.2 ** 2).normalize();
    n.setXYZ(i, out.x, out.y, out.z);
    p.setXYZ(i, p.getX(i) + out.x * 0.0012, p.getY(i) + out.y * 0.0012, p.getZ(i) + out.z * 0.0012);
  }
  return printed(g, { name: `face-${key}`, draw: [SIZE, SIZE, DRAWN[key], { decal: true }] });
}

// ---- The first faces ---------------------------------------------------------------------------------------
// a girl's face: small dark eyes, thin brows and a light smile, with no nose
const softFace = (skin) => {
  const dark = '#1f1512';
  const at = (x, y) => 0.2 * Math.sqrt(1 - (x / 0.204) ** 2 - ((y - 1.79) / 0.21) ** 2); // the front of the head there
  const line = (points, r, color) => part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, at(x, y) + 0.001))), 12, r, 6), color);
  const lips = new THREE.Color(skin).lerp(new THREE.Color('#a03a3a'), 0.55).getStyle();
  return [
    part(ball(0.2, 28, 20), skin, { at: [0, 1.79, 0], size: [1.02, 1.05, 1] }),
    ...[-1, 1].flatMap((s) => [
      part(ball(0.02, 14, 10), dark, { at: [s * 0.074, 1.802, at(0.074, 1.802) - 0.001], turn: [0, s * 0.36, 0], size: [0.82, 1.3, 0.4] }),
      part(ball(0.0058, 8, 6), '#ffffff', { at: [s * 0.074 + 0.004, 1.815, at(0.074, 1.815) + 0.007] }),
      line([[s * 0.045, 1.846], [s * 0.066, 1.853], [s * 0.09, 1.845]], 0.0042, dark),
    ]),
    line([[-0.042, 1.729], [-0.022, 1.7205], [0, 1.7175], [0.022, 1.7205], [0.042, 1.729]], 0.0042, lips),
  ];
};

const boyFace = (skin) => {
  const dark = '#241710';
  return [
    part(ball(0.2, 20, 14), skin, { at: [0, 1.79, 0], size: [0.96, 1.06, 1] }),
    part(ball(0.03, 8, 6), skin, { at: [0, 1.765, 0.196], size: [0.9, 1, 1] }),
    ...[-1, 1].flatMap((s) => [
      part(ball(0.042, 8, 6), skin, { at: [s * 0.19, 1.78, 0], size: [0.5, 1, 0.8] }),
      part(ball(0.026, 10, 8), dark, { at: [s * 0.072, 1.805, 0.178], size: [0.85, 1.15, 0.6] }),
      part(ball(0.008, 6, 4), '#ffffff', { at: [s * 0.072 + 0.009, 1.816, 0.194] }),
      part(box(0.062, 0.012, 0.014), dark, { at: [s * 0.074, 1.857, 0.176], turn: [-0.3, s * 0.35, s * 0.02] }),
    ]),
    part(ring(0.055, 0.009, 12, Math.PI * 0.7), '#6b2a22', { at: [0, 1.752, 0.193], turn: [0.3, 0, Math.PI * 1.15] }),
  ];
};

// the head with its face; a face that is not for them is as if they never chose
export function faceParts(skin, girl, key) {
  if (!facesFor(girl).some((f) => f.key === key)) key = girl ? 'bright' : 'friendly'; // before they choose
  if (!DRAWN[key]) return girl ? softFace(skin) : boyFace(skin);
  const wide = girl ? 0.204 : 0.196;
  return [
    part(skull(wide, [few(32), few(24)]), skin),
    drawnFace(key, wide),
    ...(girl ? [-1, 1].map((s) => part(ball(0.034, 8, 6), skin, { at: [s * 0.198, 1.765, -0.005], size: [0.5, 1, 0.8] })) : [part(ball(0.022, 10, 8), skin, { at: [0, 1.755, 0.193], size: [0.95, 1.05, 0.8] }), ...[-1, 1].map((s) => part(ball(0.042, 8, 6), skin, { at: [s * 0.19, 1.78, 0], size: [0.5, 1, 0.8] }))]),
  ];
}
