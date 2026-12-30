import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LIGHT, sentOnce } from './quality.js';

// Collects thousands of small static pieces (walls, windows, domes...) and merges them
// into one mesh per material, so the whole city draws in a handful of calls.
const KEEP = ['position', 'normal', 'uv', 'color'];

// The same normals and colours in 12 bytes instead of 24, for phones. Four numbers each, as graphics chips want them.
function pack(g) {
  const { normal, color } = g.attributes;
  const n = normal.count;
  const small = new Int8Array(n * 4);
  const tint = new Uint16Array(n * 4).fill(65535);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) {
      small[i * 4 + k] = Math.round(normal.array[i * 3 + k] * 127);
      tint[i * 4 + k] = Math.round(Math.min(1, Math.max(0, color.array[i * 3 + k])) * 65535);
    }
  g.setAttribute('normal', new THREE.BufferAttribute(small, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(tint, 4, true));
}

export class Batch {
  constructor() {
    this.groups = new Map();
  }

  add(key, geo, matrix, color = 0xffffff) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const name of Object.keys(g.attributes)) if (!KEEP.includes(name)) g.deleteAttribute(name);
    const n = g.attributes.position.count;
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    const c = color instanceof THREE.Color ? color : new THREE.Color(color);
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.clearGroups();
    g.morphAttributes = {};
    if (matrix) g.applyMatrix4(matrix);
    if (!this.groups.has(key)) this.groups.set(key, []);
    this.groups.get(key).push(g);
  }

  // pieces: remember where each piece begins, for a building that is put together in front of the camera
  build(materials, { shadows = [], pieces = false } = {}) {
    const meshes = {};
    for (const [key, geos] of this.groups) {
      const sizes = pieces && geos.map((g) => g.attributes.position.count);
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      // only a material with a picture on it reads the uvs; without them the city takes a sixth less memory
      if (materials[key] && !materials[key].map) merged.deleteAttribute('uv');
      if (LIGHT && materials[key]) pack(merged);
      merged.computeBoundingSphere();
      if (materials[key]) for (const name of ['normal', 'color', 'uv']) sentOnce(merged.attributes[name]);
      const mesh = new THREE.Mesh(merged, materials[key]);
      if (shadows.includes(key)) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
      if (pieces) mesh.userData.sizes = sizes;
      meshes[key] = mesh;
    }
    this.groups.clear();
    return meshes;
  }
}
