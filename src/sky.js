import * as THREE from 'three';

export function createSky() {
  const uniforms = {
    top: { value: new THREE.Color('#3d6fb0') },
    horizon: { value: new THREE.Color('#ffb070') },
    bottom: { value: new THREE.Color('#e8b27a') },
    sunDir: { value: new THREE.Vector3(0.6, 0.25, 0.4).normalize() },
    sunColor: { value: new THREE.Color('#fff0c0') },
    sunSize: { value: 1.0 },
    stars: { value: 0 },
    clouds: { value: 0 },
    cloud: { value: new THREE.Color('#ffffff') },
    shade: { value: new THREE.Color('#9fb0c4') },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunColor; uniform float sunSize; uniform float stars; uniform float clouds; uniform vec3 cloud; uniform vec3 shade;
      varying vec3 vDir;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
      float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0.0; float a = 0.5; for (int k = 0; k < 5; k++) { s += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = h > 0.0 ? mix(horizon, top, pow(smoothstep(0.0, 0.55, h), 0.8)) : mix(horizon, bottom, smoothstep(0.0, -0.2, h));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        col += sunColor * (pow(s, 900.0 / sunSize) * 6.0 + pow(s, 12.0) * 0.35);
        if (stars > 0.0 && h > 0.05) {
          vec3 q = floor(d * 380.0);
          float st = step(0.9965, hash(q));
          col += vec3(st) * stars * smoothstep(0.05, 0.4, h);
        }
        if (clouds > 0.0 && h > 0.0) {
          vec2 q = d.xz / (h + 0.16) * vec2(0.9, 1.5) + 4.0;
          float n = fbm(q + fbm(q * 1.7) * 0.6);
          float lit = fbm(q + normalize(sunDir).xz * 0.22 + fbm(q * 1.7) * 0.6);
          vec3 c = mix(shade, cloud, clamp(0.62 + (n - lit) * 2.6, 0.0, 1.0));
          col = mix(col, c, smoothstep(0.52, 0.8, n) * clouds * smoothstep(0.0, 0.16, h));
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}
