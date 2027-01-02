import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildCity, buildStreetGraph, createMaterials, R, SOUQ_Z } from './city.js';
import { Minaret } from './minaret.js';
import { Residents } from './residents.js';
import { Animals } from './animals.js';
import { Wardrobe } from './wardrobe.js';
import { Guide, GUIDED } from './guide.js';
import { createSky } from './sky.js';
import { Cinematic } from './cinematic.js';
import { makeLabel } from './labels.js';
import { Ground } from './ground.js';
import { Walker } from './walk.js';
import { Home, INSIDE } from './home.js';
import { Pan } from './pan.js';
import { Live } from './live.js';
import { CityAudio } from './audio.js';
import { callNow, testCall } from './adhan.js';
import { online, rpc } from './api.js';
import { INSTAGRAM, PREVIEW } from './config.js';
import { SKINS } from './clothes.js';
import { keepInstalledCopyFresh, inApp, openInBrowser } from './browser.js';
import { Mall, apartmentSpot, MALL_BLOCK, GARDEN_BLOCK, MALL_POS, MALL_TOP, BOARD_Y, HALF } from './mall.js';
import { Complex, COMPLEX_BLOCKS } from './complexes.js';
import { Mosque, MOSQUE_BLOCKS, closedStreet } from './mosque.js';
import { Hospital, HOSPITAL, HOSPITAL_BLOCKS, onHospital } from './hospital.js';
import { University, UNIVERSITY_GROUNDS, UNIVERSITY_POS, nearUniversity } from './university.js';
import { Worksite } from './worksite.js';
import { GiftWheel } from './gift.js';
import { Stadium, STADIUM_GROUNDS, STADIUM_POS, nearStadium } from './stadium.js';
import { ltr } from './signs.js';
import { LIGHT, restartIfLost } from './quality.js';
import { MatchDay } from './matchday.js';
import { Bazaar, BAZAAR_AREA, BAZAAR_LANES, BAZAAR_POS, PLACES, kindOf } from './bazaar.js';
import { CURRENCY, GIFTS, MENTION_REWARD, SHOP, MALL, COMPLEXES, complexOf, CLOTHES, furnitureFor, pieceOf, STYLES, EARN_RULES, EXPENSE_RULES, OVERTIME_HOURS, fmt, moneyNow, workNow, nextShift, incomePerHour, normalizeResidents, rankByWealth, wealthOf, LEADERS, lookOf, outfitName } from './economy.js';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);

// Admin mode (reels frame, clean recording, manual day/night) is hidden from visitors.
// Open the site once with ?admin=hartna-admin to switch it on in this browser, ?admin=off to switch it off.
const ADMIN_KEY = 'hartna-admin';
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
};
if (params.get('admin') === ADMIN_KEY) store.set('hartna_admin', '1');
if (params.get('admin') === 'off') store.set('hartna_admin', null);
const isAdmin = store.get('hartna_admin') === '1';
document.body.classList.toggle('admin', isAdmin);

// ---- Renderer / scene --------------------------------------------------------
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: !LIGHT, preserveDrawingBuffer: params.has('shot') });
renderer.setPixelRatio(Math.min(devicePixelRatio, [2, 1.6, 1.25][LIGHT]));
renderer.shadowMap.enabled = LIGHT < 2;
renderer.shadowMap.autoUpdate = !LIGHT; // phones draw the shadows every few frames, see frame()
restartIfLost(renderer.domElement);
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 4000);
camera.position.set(120, 85, 140);

const sky = createSky();
scene.add(sky.mesh);
scene.fog = new THREE.Fog('#e9b98a', 160, 620);

const hemi = new THREE.HemisphereLight('#ffe2b8', '#8a6a4a', 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffd29a', 2.6);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(LIGHT ? 2048 : 4096);
const sc = sun.shadow.camera;
sc.left = sc.bottom = -R - 20;
sc.right = sc.top = R + 20;
sc.near = 10;
sc.far = 600;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

const materials = createMaterials();
let city;
const graph = buildStreetGraph(BAZAAR_LANES, (x, z) => closedStreet(x, z) || onHospital(x, z));
const minaret = new Minaret(scene, materials);
const mosque = new Mosque(scene, materials);
const hospital = new Hospital(scene, materials);
const university = new University(scene, materials);
const worksite = new Worksite(scene, materials);
const stadium = new Stadium(scene, renderer, sky, { stages: isAdmin && params.has('stages') });
// the buildings that the winning ideas became: people can walk into them
const landmarks = [mosque, hospital, university];
const landmarkAt = (x, z) => landmarks.find((l) => l.zone(x, z));
let mall = null; // appears when the city data has a mall
let complexes = []; // the apartment complexes, together with the mall
let bazaar = null; // the stall market, together with the mall
let stalls = []; // what stands in it: { id, username, color }, oldest first
const residents = new Residents(scene, graph);
const animals = new Animals(scene, graph);
const cinema = new Cinematic(Number(params.get('duration')) || 60);

const pointLights = [];

// ---- Post processing ------------------------------------------------------------
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.5, 0.82);
if (LIGHT < 2) composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---- Controls / camera modes -------------------------------------------------------
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 10, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 8;
controls.maxDistance = 420;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.5;

let mode = 'orbit';
let followed = null;
const lookNow = new THREE.Vector3(0, 10, 0);

const closePanels = (except) => ['shop', 'acct', 'mall', 'rich', 'furnish'].forEach((id) => id !== except && $(id).classList.remove('show'));

function setMode(m) {
  if (m === 'follow' && followed?.asleep) return goHome(followed); // nobody to follow: they are in bed
  const wasTour = mode === 'cinema';
  if (mode === 'walk' && m !== 'walk') stopWalk();
  mode = m;
  controls.enabled = m === 'orbit';
  if (m !== 'orbit') pan.stop();
  document.body.classList.toggle('touring', m === 'cinema');
  document.body.classList.toggle('walking', m === 'walk');
  document.body.classList.toggle('watching', m === 'match');
  if (m === 'match') closePanels(), showHome(null), (watch.fresh = true);
  residents.awake = m === 'show' ? followed : null; // the one who shows their clothes
  if (document.body.classList.toggle('showing', m === 'show') === false) for (const w of residents.list) if (w.made) w.body.group.visible = true;
  if (m === 'cinema') {
    // the tour needs the whole screen: close the panels that were open
    closePanels();
    showHome(null);
  }
  if (wasTour && m === 'orbit') {
    // come back from the tour to the normal view over the city, not wherever the tour was
    camera.position.set(120, 85, 140);
    lookNow.set(0, 10, 0);
  }
  if (m === 'orbit') {
    controls.target.copy(lookNow);
  }
  if (m === 'cinema') {
    cinema.reset();
    if (params.get('ct')) cinema.t = Number(params.get('ct'));
  }
  if (m === 'follow' && !followed) {
    // somebody who is out walking, not one who stands still
    const out = residents.list.filter((w) => w.working || w.drive);
    const from = out.length ? out : residents.list;
    followed = from[Math.floor(Math.random() * from.length)];
  }
  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
  if (m === 'follow' && followed) {
    showHome(null);
    showCard(followed);
    // jump straight to them if we are far away
    if (camera.position.distanceTo(followed.pos) > 40) {
      camera.position.copy(followed.pos).addScaledVector(followed.dir, -6).add(new THREE.Vector3(0, 5, 0));
      lookNow.set(followed.pos.x, 1.6, followed.pos.z);
    }
  }
  if (m !== 'follow') hideCard();
}

// ---- Day / night -----------------------------------------------------------------------
// Day and night follow the real time in Riyadh. Only the admin can override it.
function cityNight() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === 'hour').value) + Number(parts.find((p) => p.type === 'minute').value) / 60;
  if (h >= 7 && h < 17) return 0; // day
  if (h >= 17 && h < 19) return (h - 17) / 2; // sunset
  if (h >= 5 && h < 7) return 1 - (h - 5) / 2; // sunrise
  return 1; // night
}
let manualTime = isAdmin && params.get('time') ? (params.get('time') === 'night' ? 1 : 0) : null;
let night = manualTime ?? cityNight();
let nightTarget = night;
setInterval(() => {
  if (manualTime === null) nightTarget = cityNight();
}, 60000);
let clear = 0; // 1 while we look at the stadium or the university
const C = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
const sunOffset = new THREE.Vector3();
function applyTime(t) {
  // over the stadium the day is clear, with clouds, and the sun stands on the side of its main gate
  const day = clear * (1 - t);
  const sunDir = new THREE.Vector3(0.62, THREE.MathUtils.lerp(0.32, 0.55, t), 0.42).lerp(new THREE.Vector3(-0.6, 0.62, 0.55), day).normalize();
  sunOffset.copy(sunDir).multiplyScalar(300);
  sun.color.copy(C('#ffcf94', '#9fb6ff', t)).lerp(new THREE.Color('#fff0d8'), day);
  sun.intensity = THREE.MathUtils.lerp(2.7, 0.7, t);
  hemi.color.copy(C('#ffe2b8', '#4a5a8a', t)).lerp(new THREE.Color('#dbe9f7'), day);
  hemi.groundColor.copy(C('#8a6a4a', '#1a1410', t));
  hemi.intensity = THREE.MathUtils.lerp(0.95, 0.5, t);
  sky.uniforms.top.value.copy(C('#3a72c4', '#070b1e', t)).lerp(new THREE.Color('#1f5fae'), day);
  sky.uniforms.horizon.value.copy(C('#ffb57a', '#2a2140', t)).lerp(new THREE.Color('#b9d3e6'), day);
  sky.uniforms.clouds.value = clear;
  sky.uniforms.cloud.value.copy(C('#fffaf0', '#2b2c4c', t));
  sky.uniforms.shade.value.copy(C('#93a9c4', '#12142c', t));
  sky.uniforms.bottom.value.copy(C('#e8b27a', '#120e14', t));
  sky.uniforms.sunDir.value.copy(t > 0.5 ? new THREE.Vector3(-0.5, 0.45, -0.6) : new THREE.Vector3(0.62, 0.12, 0.42).lerp(new THREE.Vector3(-0.6, 0.62, 0.55), clear));
  sky.uniforms.sunColor.value.copy(C('#fff0c0', '#cfd8ff', t)).multiplyScalar(THREE.MathUtils.lerp(1, 0.35, t));
  sky.uniforms.stars.value = THREE.MathUtils.smoothstep(t, 0.4, 1) * 0.9;
  scene.fog.color.copy(C('#eab88a', '#1c1828', t)).lerp(new THREE.Color('#c3d4e0'), day * 0.9);
  scene.fog.near = 230 + 170 * clear; // far enough to see the university from over the city
  scene.fog.far = 900 + 820 * clear;
  materials.lantern.color.setScalar(THREE.MathUtils.lerp(1.6, 4.5, t));
  materials.window.color.setScalar(THREE.MathUtils.lerp(0.13, 1.8, t));
  for (const l of landmarks) l.setNight(t);
  stadium.setNight(t, clear);
  if (city) city.bulbMat.color.setScalar(THREE.MathUtils.lerp(0.95, 2.2, t));
  setLamps();
  bloom.strength = THREE.MathUtils.lerp(0.35, 0.75, t);
  bloom.threshold = THREE.MathUtils.lerp(0.9, 0.78, t);
  renderer.toneMappingExposure = THREE.MathUtils.lerp(1.0, 1.15, t);
}

// The real lights stand around the square. While we look at the mosque or the hospital from inside, some of them light it instead:
// more lights would slow down every phone.
let lampsIn = null;
function setLamps() {
  pointLights.forEach((l, k) => {
    const at = lampsIn?.lamps[k];
    l.position.copy(at || l.userData.home);
    l.distance = at ? 26 : 14;
    l.decay = at ? 1.1 : 1.6;
    l.color.set(at ? '#ffe3bd' : '#ffae55');
    l.intensity = at ? THREE.MathUtils.lerp(9, 8, night) * lampsIn.power(k) : THREE.MathUtils.lerp(0, 22, night);
  });
}
function moveLamps() {
  const near = landmarks.find((l) => l.lit(camera.position.x, camera.position.z));
  if (near === lampsIn) return;
  lampsIn = near;
  setLamps();
}

// ---- Sizing (normal + 9:16 reels frame) ------------------------------------------------
let reels = isAdmin && params.has('reels');
function resize() {
  let w = innerWidth;
  let h = innerHeight;
  if (reels) w = Math.round(Math.min(innerWidth, (h * 9) / 16));
  stage.style.width = w + 'px';
  stage.style.height = h + 'px';
  document.body.classList.toggle('reels', reels);
  renderer.setSize(w, h);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = w < h ? 62 : 50;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---- Data -------------------------------------------------------------------------------------
const ownerLabels = [];
async function loadData() {
  const res = await fetch(params.get('data') || 'data/residents.json', { cache: 'no-store' });
  return res.json();
}

let labelsSig = null;
function placeOwnerLabels() {
  const rebuild = labelsSig !== ownersSig;
  labelsSig = ownersSig;
  if (rebuild) {
    ownerLabels.forEach((l) => {
      scene.remove(l);
      l.material.map.dispose();
      l.material.dispose();
    });
    ownerLabels.length = 0;
  }
  for (const w of residents.list) w.home = null;
  for (const plot of city.plots) {
    if (!plot.owner) continue;
    // the owner's @name in small letters over their house, and "دكان @name" over their shop
    const tag = (text, p, opts) => {
      const l = makeLabel(text, { height: 0.42, size: 40, ...opts });
      l.position.set(p.x, p.y, p.z);
      l.userData.owner = plot.owner;
      l.visible = residents.labelsVisible;
      scene.add(l);
      ownerLabels.push(l);
    };
    if (rebuild) tag('@' + plot.owner, { x: plot.x, y: plot.labelY, z: plot.z }, { bg: 'rgba(28,16,8,0.5)' });
    if (rebuild && plot.shop) tag(`🏪 دكان @${plot.owner}`, plot.shop, { bg: 'rgba(90,40,10,0.72)' });
    const w = residents.list.find((r) => r.data.username === plot.owner);
    if (!w) continue;
    const homeLot = w.data.assets.find((a) => a.type === 'home')?.plotIndex;
    if (!w.home || plot.lot === homeLot) w.home = plot;
  }
}

function updateStats(data) {
  $('followers').textContent = data.city.followers.toLocaleString('en-US');
  $('residents').textContent = residents.list.length.toLocaleString('en-US');
  // homes taken, not people: somebody living in the mall leaves their free home for the next one
  const homes = residents.list.reduce((n, w) => n + w.data.assets.filter((a) => a.type === 'home').length, 0);
  const free = Math.max(0, 100 - homes);
  $('free').textContent = free.toLocaleString('en-US');
  const dl = $('names');
  dl.innerHTML = '';
  residents.list.forEach((w) => {
    const o = document.createElement('option');
    o.value = '@' + w.data.username;
    dl.appendChild(o);
  });
}

// ---- Resident card -------------------------------------------------------------------------
function showCard(w) {
  const d = w.data;
  $('card-name').textContent = d.displayName || d.username;
  $('card-user').textContent = '@' + d.username;
  $('card-joined').textContent = `ساكن رقم ${d.number}` + (d.joinedAt ? ` · من ${d.joinedAt}` : '');
  cardResident = d;
  updateCardMoney();
  const owns = [];
  if (d.assets.some((a) => a.type === 'home')) owns.push('🏠 بيت هدية (مأجّر)');
  for (const a of d.assets) {
    const item = SHOP.find((i) => i.key === a.type);
    if (item || a.type === 'apartment' || a.type === 'mallshop') owns.push(SHOP_LABEL(a.type, a.ref));
  }
  $('card-has').textContent = '📱 موبايل' + (owns.length ? ' · ' + owns.join(' · ') : '');
  $('card-home').style.display = w.home ? '' : 'none';
  $('card-home').textContent = highlightPlot && w.home && highlightPlot.lot === w.home.lot ? '💡 طفّي الضو' : '🏠 وين بيته؟';
  const hasHouse = d.assets.some((a) => a.type === 'home' || a.type === 'house');
  const next = SHOP.find((i) => !i.soon && (i.key !== 'floor' || hasHouse) && !d.assets.some((a) => a.type === i.key));
  $('card-next').textContent = next ? `بيقدر يشتري: ${next.emoji} ${next.ar} بـ ${fmt(next.price)} ${CURRENCY.emoji}` : '';
  const mine = d.username === me?.username;
  $('card-me').hidden = !mine;
  $('card').classList.toggle('mine', mine);
  $('card').classList.add('show');
}
let cardResident = null;
const refreshCard = () => {
  if (cardResident && followed && $('card').classList.contains('show')) showCard(followed);
};
function updateCardMoney() {
  if (!cardResident) return;
  $('card-money').textContent = `${CURRENCY.emoji} ${fmt(moneyNow(cardResident))} ${CURRENCY.ar}`;
  $('card-rate').textContent = workNow(cardResident) ? `🚶 عم يشتغل، ${fmt(incomePerHour(cardResident))} ${CURRENCY.emoji} بالساعة` : `😴 نايم، دوامه بيبلّش ${clockTime(nextShift(cardResident))}، أو أول ما صاحبه يفوت المدينة`;
}
setInterval(updateCardMoney, 1000);
function hideCard() {
  $('card').classList.remove('show');
  cardResident = null;
}

// ---- Home highlight: a light beam + glowing shell over one house ---------------------------------
const highlight = new THREE.Group();
highlight.visible = false;
const beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, 0.6), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.4, 70, 24, 1, true).translate(0, 35, 0), beamMat);
const shellMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.7, 0.5), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false });
const shell = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), shellMat);
const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 0.7), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 8, 48).rotateX(Math.PI / 2), ringMat);
const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.8, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 0.7) }));
highlight.add(beam, shell, ring, arrow);
scene.add(highlight);
let highlightPlot = null;
function showHome(plot) {
  highlightPlot = plot;
  highlight.visible = !!plot;
  if (!plot) return;
  shell.visible = true;
  beam.visible = ring.visible = !plot.out; // on an apartment they would cover the names on the wall
  highlight.position.set(plot.x, 0, plot.z);
  shell.scale.set(plot.w + 0.4, plot.h + 1.2, plot.d + 0.4);
  shell.position.y = (plot.y || 0) + (plot.h + 1.2) / 2;
}
function updateHighlight(time) {
  if (!highlightPlot) return;
  const p = 0.5 + 0.5 * Math.sin(time * 4);
  shellMat.opacity = 0.15 + 0.3 * p;
  beamMat.opacity = 0.1 + 0.12 * p;
  const r = Math.max(highlightPlot.w, highlightPlot.d) * 0.8 + p * 1.5;
  ring.scale.set(r, 1, r);
  ring.position.y = 0.3 + (highlightPlot.y || 0);
  arrow.position.y = highlightPlot.top + 3 + p * 1.2;
  arrow.rotation.y = time;
}

// ---- Interaction ----------------------------------------------------------------------------------
const ray = new THREE.Raycaster();
let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
renderer.domElement.addEventListener('pointerup', (e) => {
  if (guide.isOpen) return; // its cards move the camera
  if (mode === 'walk' || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const rect = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), camera);
  const hit = ray.intersectObjects(residents.hits, false)[0];
  if (hit) {
    followed = hit.object.userData.resident;
    setMode('follow');
  } else {
    const buildings = mall ? [mall, ...complexes, ...bazaar.quarters] : [];
    const first = ray.intersectObjects(buildings.map((b) => b.hit), false)[0];
    const b = first && buildings.find((x) => x.hit === first.object);
    const l = !b && landmarks.find((x) => ray.intersectObject(x.hit).length);
    if (l) return visitLandmark(l);
    if (b) openMall(bazaar.quarters.includes(b) ? 'bazaar' : b.info?.key);
  }
});
controls.addEventListener('start', () => (controls.autoRotate = false));

document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.mode === 'follow') followed = null;
  setMode(b.dataset.mode);
  if (b.dataset.mode === 'orbit') controls.autoRotate = true;
}));
const toggleNight = () => {
  if (!isAdmin && !PREVIEW) return;
  manualTime = nightTarget > 0.5 ? 0 : 1;
  nightTarget = manualTime;
};
const toggleReels = () => {
  if (!isAdmin) return;
  reels = !reels;
  resize();
};
const toggleUI = () => isAdmin && document.body.classList.toggle('clean');
if (PREVIEW) $('btn-night').classList.remove('admin-only');
$('btn-night').onclick = toggleNight;
$('btn-reels').onclick = toggleReels;
$('btn-clean').onclick = toggleUI;
$('exit-clean').onclick = () => document.body.classList.remove('clean');
$('exit-reels').onclick = () => {
  reels = false;
  resize();
};
$('exit-tour').onclick = () => {
  setMode('orbit');
  controls.autoRotate = true;
};
// while recording, the back button hides itself after 3 s; any touch / mouse move brings it back
let idleT = null;
const wake = () => {
  document.body.classList.remove('idle');
  clearTimeout(idleT);
  idleT = setTimeout(() => document.body.classList.contains('clean') && document.body.classList.add('idle'), 3000);
};
addEventListener('pointermove', wake);
addEventListener('pointerdown', wake);
$('btn-clean').addEventListener('click', wake);
$('btn-names').onclick = () => (residents.labelsVisible = !residents.labelsVisible);
$('card-close').onclick = () => {
  setMode('orbit');
  showHome(null);
};
$('card-home').onclick = () => {
  if (!followed || !followed.home) return;
  const h = followed.home;
  // second tap turns the light off
  if (highlightPlot && highlightPlot.lot === h.lot) {
    showHome(null);
    $('card-home').textContent = '🏠 وين بيته؟';
    return;
  }
  lightHouse(followed);
};
// the camera goes to somebody's house, or to the window of their apartment, with the light on it
function lightHouse(who) {
  const h = who.home;
  setMode('orbit');
  showHome(h);
  showCard(who);
  controls.autoRotate = true;
  // on a phone the card covers the lower half, so aim lower
  lookNow.set(h.x, h.top - (camera.aspect < 1 ? 7 : 3), h.z);
  controls.target.copy(lookNow);
  camera.position.set(h.x + 16, h.top + 12, h.z + 16);
}
function lightApartment(who, n) {
  const spot = windowOf(n);
  if (!spot) return;
  setMode('orbit');
  showHome(spot);
  showCard(who);
  controls.autoRotate = false; // turning around it would go through the building
  lookNow.set(spot.x, spot.y + (camera.aspect < 1 ? -1.5 : 1), spot.z);
  controls.target.copy(lookNow);
  // where another complex or the mall stands across the street, stay on this side of its wall
  const across = [{ roof: MALL_TOP, pos: MALL_POS }, ...complexes].some((c) => c.roof > spot.y && Math.hypot(c.pos.x - spot.x - spot.out.x * 17.8, c.pos.z - spot.z - spot.out.z * 17.8) < 9);
  const back = across ? 7.5 : 15;
  camera.position.set(spot.x + spot.out.x * back, spot.y + 5, spot.z + spot.out.z * back);
}
const myself = () => residents.list.find((w) => w.data.username === me?.username);
function showMyPlayer() {
  const w = myself();
  if (!w) return;
  closePanels();
  followed = w;
  setMode('follow');
}
function showMyHome() {
  const w = myself();
  if (!w || !goHome(w)) return toast('لسا ما عندك بيت');
  closePanels();
}
function goHome(w) {
  const flat = flatOf(w);
  if (!w.home && !flat) return false;
  followed = w;
  if (w.home) lightHouse(w);
  else lightApartment(w, flat);
  return true;
}
const flatOf = (w) => Number(w.data.assets.find((a) => a.type === 'apartment')?.ref) || null;
// the middle of the building an apartment is in; null before it stands
function buildingOf(n) {
  const complex = complexOf(n);
  return complex ? complexes.find((c) => c.info === complex)?.pos : mall && MALL_POS;
}
// the window of an apartment; null before its building stands
function windowOf(n) {
  const pos = buildingOf(n);
  return pos ? apartmentSpot(n - (complexOf(n)?.first || 1), pos) : null;
}
function openAccount() {
  closePanels('acct');
  $('acct').classList.add('show');
}
$('card-me').onclick = openAccount;
$('search').addEventListener('change', (e) => {
  const w = residents.find(e.target.value);
  if (w) {
    followed = w;
    setMode('follow');
  } else {
    e.target.classList.add('miss');
    setTimeout(() => e.target.classList.remove('miss'), 700);
  }
});
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (wardrobe.isOpen) return e.key === 'Escape' ? $('wardrobe').querySelector('.w-close').click() : undefined;
  if (guide.isOpen) return e.key === 'Escape' ? guide.close() : undefined;
  const k = e.key.toLowerCase();
  if (e.key === 'Escape') {
    const recording = document.body.classList.contains('clean');
    document.body.classList.remove('clean');
    closePanels();
    if (mode === 'show') openClothes();
    if (mode === 'walk' && !recording) setMode('orbit');
  }
  if (mode === 'show') return;
  if (mode === 'walk' && k !== 'h') return; // the letters move the character
  if (k === 'h') toggleUI();
  if (k === 'n') toggleNight();
  if (k === 'r') toggleReels();
  if (k === 'c') setMode('cinema');
  if (k === 'o') setMode('orbit');
  if (k === 'f') setMode('follow');
  if (k === 'l') residents.labelsVisible = !residents.labelsVisible;
});

// ---- Shop -----------------------------------------------------------------------------------------
$('shop-items').innerHTML = SHOP.map(
  (i) => `<div class="item${i.soon ? ' soon-item' : ''}"><div class="ic">${i.emoji}</div><div class="tx"><b>${i.ar}</b><span>${i.desc}${i.once ? ' · مرة وحدة' : ''}</span>${i.incomePerHour && !i.soon ? `<em>+${fmt(i.incomePerHour)} ${CURRENCY.emoji} بكل ساعة شغل</em>` : ''}</div><div class="pr">${i.soon ? 'قريباً' : `${fmt(i.price)} ${CURRENCY.emoji}`}</div>${i.soon ? '' : `<button class="gold sm" data-buy="${i.key}" hidden>اشتري</button>`}</div>`,
).join('');
$('shop-earn').innerHTML = EARN_RULES.map((r) => `<div class="rule"><span>${r.emoji} ${r.ar}${r.note ? `<small> (${r.note})</small>` : ''}</span><b>+${fmt(r.amount)} ${CURRENCY.emoji}${r.perHour ? ' بالساعة' : ''}</b>${r.live ? '' : '<i>قريباً</i>'}</div>`).join('');
$('shop-spend').innerHTML = EXPENSE_RULES.map((r) => `<div class="rule spend"><span>${r.emoji} ${r.ar}<small> (${r.note})</small></span><b>−${fmt(r.amount)} ${CURRENCY.emoji} باليوم</b></div>`).join('');
// ---- Sound: starts on the first tap anywhere (browsers need a tap), the 🔊 button mutes it ----------------
const audio = new CityAudio();
const setSoundIcon = (on) => ($('btn-sound').firstChild.textContent = on ? '🔊' : '🔇');
async function setSound(on) {
  const r = await audio.toggle(on);
  setSoundIcon(r);
  store.set('hartna_sound', r ? '1' : '0');
}
$('btn-sound').onclick = (e) => {
  e.stopPropagation();
  setSound(!audio.on);
};
addEventListener(
  'pointerdown',
  () => {
    if (store.get('hartna_sound') !== '0' && !audio.on) setSound(true);
  },
  { once: true },
);

// ---- The call to prayer from the mosque, at the times of Makkah -------------------------------------------------
const adhanTest = isAdmin ? testCall(params.get('adhan')) : null; // ?admin&adhan=maghrib: hear it now
let adhanSeen = null;
function adhanTick() {
  const inTest = adhanTest && Date.now() < adhanTest.start + adhanTest.seconds * 1000;
  const c = inTest ? adhanTest : callNow();
  if (!c) animals.gather(null);
  else if (!animals.perches) animals.gather(mosque.perches(), Date.now() - c.start > 20000);
  const far = camera.position.distanceTo(mosque.label.position);
  audio.callToPrayer(c, THREE.MathUtils.clamp(1.15 - far / 300, 0.45, 1));
  if (!c || adhanSeen === c.id) return;
  adhanSeen = c.id;
  toast(c.text, false, 8000);
}
setInterval(adhanTick, 1000);

$('btn-shop').onclick = () => {
  closePanels('shop');
  $('shop').classList.toggle('show');
};
$('shop-close').onclick = () => $('shop').classList.remove('show');

// ---- The fitting room: everybody can try everything on, residents can buy it ----------------------------------
let trying = null; // { username, outfit }: seen in the city before it is bought, only on this screen
let showAngle = 0; // the camera goes slowly around them
const inCity = (username) => residents.list.find((x) => x.data.username === username);
const PLAYER = PREVIEW ? 'fawzi_fmd' : null; // the preview has no login
const PERSON = {
  character: ['set_character', 'p_character', 'تغيّرت شخصيتك ✅'],
  skin: ['set_skin', 'p_skin', 'تغيّر لون بشرتك ✅'],
  face: ['set_look', 'p_face', 'تغيّر وجهك ✅'],
  hair: ['set_look', 'p_hair', 'تغيّر لون شعرك ✅'],
};
const previewGift = () => PREVIEW && inCity(PLAYER)?.data.gift?.startsWith('look') && inCity(PLAYER).data;
const wardrobe = new Wardrobe($('wardrobe'), {
  // in the preview, who won a look can choose it too, on their screen only
  account: () => previewGift() ? { owned: [], worn: lookOf(previewGift().outfit, previewGift().character), money: 0, freeLook: previewGift().gift === 'look' } : me && { owned: me.assets.filter((a) => a.type === 'outfit').map((a) => a.ref), worn: lookOf(me.outfit, me.character), money: moneyNow(meNow()), freeLook: !!me.freeLook },
  save: (look, price) => act('dress', { p_outfit: outfitName(look), p_pay: price }, price ? 'مبروك اللبس الجديد 👕' : 'لبست ✅'),
  gift: async (look) => {
    if (!PREVIEW) return act('take_free_look', { p_outfit: outfitName(look) }, 'مبروك هديتك 🎁');
    const w = inCity(PLAYER);
    residents.replace(w, { ...w.data, gift: 'look:taken', outfit: outfitName(look) });
    toast('مبروك هديتك 🎁');
  },
  // the person themselves: free, and kept at once; a guest only looks
  person: (what, key) => {
    if (!me) return;
    const [fn, arg, said] = PERSON[what];
    act(fn, { [arg]: key }, said);
  },
  login: () => {
    closePanels('acct');
    $('acct').classList.add('show');
  },
  // go around them in the city with what they have on now
  onShow: (look) => {
    const username = me?.username || PLAYER;
    const w = inCity(username);
    if (!w) return;
    trying = { username, outfit: outfitName(look) };
    followed = residents.replace(w, { ...w.data, outfit: trying.outfit });
    placeOwnerLabels();
    showAngle = 0.5;
    setMode('show');
  },
  onClose: () => {
    const w = trying && inCity(trying.username);
    trying = null;
    if (w && me) residents.replace(w, { ...w.data, outfit: me.outfit });
    if (w) placeOwnerLabels();
  },
});
function openClothes() {
  const username = me?.username || PLAYER;
  const w = inCity(username);
  closePanels();
  if (mode === 'show') {
    // closing the fitting room then leaves us above this place, not on the ground
    const { x, z } = followed.pos;
    lookNow.set(x, 4, z);
    camera.position.set(x + 30, 32, z + 36);
    setMode('orbit');
  }
  // a guest dresses somebody without a name
  const who = me || w?.data;
  wardrobe.open({ skin: SKINS.find((s) => s.key === me?.skin)?.color || (w || residents.list[0])?.skin, face: who?.face, hair: who?.hairColor, look: lookOf(trying?.outfit || who?.outfit, who?.character), username: w ? username : null, girl: who?.character === 'girl' });
}
$('shop-try').onclick = $('exit-show').onclick = openClothes;

const pan = new Pan(() => mode === 'orbit' && !wardrobe.isOpen && !guide.isOpen);

// ---- Loop -----------------------------------------------------------------------------------------
const clock = new THREE.Clock();
const camGoal = new THREE.Vector3();
let frames = 0;
const manualFrames = isAdmin && params.has('shot'); // filming: no slow changes
function shadowSize(half) {
  if (sc.right === half) return;
  sc.left = sc.bottom = -half;
  sc.right = sc.top = half;
  sc.updateProjectionMatrix();
}
function frame() {
  if (LIGHT === 1 && frames++ % 4 === 0) renderer.shadowMap.needsUpdate = true;
  const dt = Math.min(clock.getDelta(), 0.05);
  if (Math.abs(night - nightTarget) > 0.001) {
    night += Math.sign(nightTarget - night) * Math.min(Math.abs(nightTarget - night), dt * 0.5);
    applyTime(night);
    if (home) bloom.strength = HOME_BLOOM;
  }
  updatePlayers(dt);
  updateMatch(dt);
  residents.update(dt, camera);
  if (home) {
    // the city waits outside
    roomOverPanel();
    home.update(camera);
    composer.render();
    return requestAnimationFrame(frame);
  }
  animals.update(dt, residents.list);
  mosqueManners();
  hospitalWelcome();
  for (const l of ownerLabels) {
    l.visible = residents.labelsVisible;
    const mine = guide.isOpen && l.userData.owner === me?.username; // the guide points at this name
    const k = THREE.MathUtils.clamp(camera.position.distanceTo(l.position) / 30, 1, 2.2) * (mine ? 2.2 : 1);
    l.scale.set(l.userData.baseScale.x * k, l.userData.baseScale.y * k, 1);
  }
  minaret.update(dt);
  bazaar?.tick(camera, night);
  for (const l of landmarks) l.tick(camera);
  moveLamps();
  // the shadows cover the city; they move over when we look at the market or the stadium outside the gates
  const north = nearUniversity(lookNow.z);
  const far = north || nearStadium(lookNow.x);
  sun.target.position.x = north ? UNIVERSITY_POS.x : far ? STADIUM_POS.x : lookNow.x < -R ? BAZAAR_POS.x + 20 : 0;
  sun.target.position.z = north ? UNIVERSITY_POS.z : 0;
  shadowSize(far ? 150 : R + 20);
  if (clear !== Number(far || !!(manualFrames && window.hartna?.clear))) {
    clear = manualFrames ? Number(far || !!window.hartna?.clear) : THREE.MathUtils.clamp(clear + (far ? dt : -dt), 0, 1);
    applyTime(night);
  }
  // on a phone it is not drawn while somebody walks in the streets on the other side of the city
  stadium.group.visible = !LIGHT || camera.position.y > 14 || camera.position.x > 30;
  stadium.tick();
  worksite.tick(clock.elapsedTime);
  sun.position.copy(sun.target.position).add(sunOffset);
  updateHighlight(clock.elapsedTime);
  if (mode === 'orbit') {
    if (pan.update(dt, camera, controls.target)) controls.autoRotate = false;
    controls.update();
    lookNow.copy(controls.target);
  } else if (mode === 'cinema') {
    lookNow.copy(cinema.apply(camera, dt));
  } else if (mode === 'match') {
    watchBall(dt);
  } else if (mode === 'follow' && followed) {
    if (followed.asleep) goHome(followed); // their work ended while we watched
    const p = followed.pos;
    camGoal.copy(p).addScaledVector(followed.dir, -6).add(new THREE.Vector3(0, 5, 0));
    camera.position.lerp(camGoal, Math.min(1, dt * 2.2));
    lookNow.lerp(new THREE.Vector3(p.x, 1.6, p.z), Math.min(1, dt * 4));
    camera.lookAt(lookNow);
    // nobody stands in front of the character that the guide shows
    if (guide.isOpen) for (const w of residents.list) if (w.made) w.body.group.visible = w === followed || w.pos.distanceTo(p) > 4;
  } else if (mode === 'show' && followed) {
    showAngle += dt * 0.3;
    const p = followed.pos;
    const a = Math.atan2(followed.dir.x, followed.dir.z) + showAngle;
    const far = camera.aspect < 1 ? 5.2 : 5.8;
    camera.position.set(p.x + Math.sin(a) * far, 2, p.z + Math.cos(a) * far);
    camera.lookAt(lookNow.set(p.x, 1.35, p.z));
    // nobody walks through the picture
    for (const w of residents.list) if (w.made) w.body.group.visible = w === followed || camera.position.distanceTo(w.pos) > 4.5;
  }
  if (!wardrobe.isOpen) composer.render(); // the fitting room covers the city
  requestAnimationFrame(frame);
}

// ---- Walking with your own character, together with whoever else is walking now -----------------------------
const walker = new Walker({ canvas: renderer.domElement, stick: $('stick'), jump: $('jump'), camera });
const live = new Live();
let ground = null; // where people can walk; drawn again after something in the city changed
const theGround = () => {
  if (ground) return ground;
  const buildings = [minaret, { group: worksite.solid }, ...landmarks, { group: hospital.posts }, { group: stadium.solid, rooms: stadium.rooms }, mall, ...complexes, ...(bazaar?.quarters || [])].filter(Boolean);
  // a building people can go into lists its `rooms`, see Ground
  return (ground = new Ground([...Object.values(city.meshes), ...buildings.map((b) => b.group)], buildings.flatMap((b) => b.rooms || [])));
};
let walkName = null; // the resident I am playing
const residentOf = (username) => residents.list.find((w) => w.data.username === username);

// The preview has no login: its pages play FAWZI's own accounts, a different one on each device.
const previewName = () => ['fawzi_fmd', 'whatif_dream', ...residents.list.map((w) => w.data.username)].find((n) => residentOf(n) && !live.people.has(n));

function startWalk() {
  const name = PREVIEW ? previewName() : me?.username;
  const w = name && residentOf(name);
  if (!w) {
    toast(online ? 'سجّل دخول أول عشان تمشي بشخصيتك 🎮' : 'المشي بيفتح لما يرجع الاتصال');
    closePanels('acct');
    $('acct').classList.add('show');
    return;
  }
  closePanels();
  showHome(null);
  walkName = name;
  // everybody starts on the souq street by the square, so that players meet
  const drive = Object.assign(residents.hold(w), { x: (Math.random() - 0.5) * 12, z: SOUQ_Z + (Math.random() - 0.5) * 2 });
  drive.yaw = drive.x > 0 ? -Math.PI / 2 : Math.PI / 2; // looking at the others
  walker.start(drive, theGround());
  setMode('walk');
  goLive();
  toast(matchMedia('(hover: hover) and (pointer: fine)').matches ? 'امشي بالأسهم أو WASD، و Shift للركض، والمسطرة (Space) للنط. عجلة الماوس للزوم، واسحب بالماوس لتلف 👀' : 'حرّك العصا لتمشي، واكبس ⬆️ لتنط، واسحب الشاشة لتلف 👀');
}

function goLive() {
  live.start(() => {
    const { x, z, yaw } = residentOf(walkName)?.drive || { x: 0, z: 0, yaw: 0 };
    return { token, username: walkName, x, z, yaw, jumpedAt: walker.jumpedAt };
  });
}

// straight to a place, for whoever doesn't want to walk that far: { x, z, yaw }, looking along yaw
function walkTo(place) {
  const w = residentOf(walkName);
  if (!w) return;
  Object.assign(w.drive, place);
  walker.start(w.drive, theGround());
}
// in front of the door of my house, or of the building my apartment is in
function myDoor() {
  const w = residentOf(walkName);
  const flat = w && flatOf(w);
  if (w?.home) {
    // the nearest free place of the four sides, looking at the house
    const h = w.home;
    const sides = [0, Math.PI / 2, Math.PI, -Math.PI / 2].map((a) => ({ x: h.x + Math.sin(a) * (h.w / 2 + 3), z: h.z + Math.cos(a) * (h.d / 2 + 3), yaw: a + Math.PI }));
    const free = (p, k) => theGround().free(p.x + Math.sin(p.yaw) * k, p.z + Math.cos(p.yaw) * k);
    const door = h.doors.map((d) => ({ x: d.x + Math.sin(d.yaw) * 2, z: d.z + Math.cos(d.yaw) * 2, yaw: d.yaw + Math.PI })).find((p) => [0, 0.8].every((k) => free(p, k)));
    if (door) return door;
    // with nothing between me and the house, such as a stall
    return sides.find((p) => [0, 1, 2].every((k) => free(p, k))) || sides.find((p) => free(p, 0)) || sides[0];
  }
  if (!flat) return null;
  const at = buildingOf(flat);
  return at && { x: at.x, z: at.z + HALF + 4.2, yaw: Math.PI };
}

// ---- Going into my own home ------------------------------------------------------------------------------------
// It is a room of its own (home.js), drawn instead of the city. Nobody else is in there: for the other players I am
// not walking until I come out again.
let home = null;
const HOME_BLOOM = 0.2; // its lamps are near the camera
let outside = null; // where I come out: { x, z, yaw }
// which of my homes I stand in front of: 'house', 'flat' or null
function atMyDoor() {
  const w = mode === 'walk' && !home && residentOf(walkName);
  if (!w?.drive) return null;
  const { x, z } = w.drive;
  const h = w.home;
  if (h && Math.hypot(Math.max(0, Math.abs(x - h.x) - h.w / 2), Math.max(0, Math.abs(z - h.z) - h.d / 2)) < 3.4) return 'house';
  const at = flatOf(w) && buildingOf(flatOf(w));
  return at && Math.hypot(x - at.x, z - at.z - HALF - 2.5) < 4.5 ? 'flat' : null;
}
function showDoorButton() {
  const at = atMyDoor();
  const text = { house: '🚪 فوت', flat: '🔑 فوت شقتي' }[at] || '';
  $('enter').hidden = !at;
  if (at && $('enter').textContent !== text) $('enter').textContent = text;
}
const blink = () => {
  $('blink').classList.remove('on');
  void $('blink').offsetWidth; // starts the animation again
  $('blink').classList.add('on');
};
function enterHome() {
  const which = atMyDoor();
  if (!which) return;
  const w = residentOf(walkName);
  const { x, z, yaw } = w.drive;
  outside = { x, z, yaw: yaw + Math.PI };
  live.stop();
  const name = ltr('@' + walkName);
  home = new Home({ girl: w.data.character === 'girl', owned: standing(), sign: which === 'flat' ? `شقة ${flatOf(w)} · ${name}` : `بيت ${name}`, night });
  renderPass.scene = home.scene;
  bloom.strength = HOME_BLOOM;
  Object.assign(w.drive, INSIDE);
  walker.start(w.drive, home.ground);
  walker.tilt = 0.5;
  walker.dist = camera.aspect < 1 ? 10.5 : 7.5;
  document.body.classList.add('at-home');
  $('enter').hidden = true;
  blink();
  toast('أهلاً فيك ببيتك 🏠 اضغط «افرش بيتك» لتزيد عليه');
}
function leaveHome() {
  if (!home) return;
  closePanels();
  tried.clear();
  roomOverPanel(true);
  home.dispose();
  home = null;
  renderPass.scene = scene;
  applyTime(night);
  document.body.classList.remove('at-home');
  blink();
  const w = residentOf(walkName);
  if (!w?.drive) return;
  scene.add(w.body.group);
  Object.assign(w.drive, outside);
  w.pos.set(outside.x, 0, outside.z);
  walker.start(w.drive, theGround());
  live.told = walker.jumpedAt; // nobody needs to hear of the jumps in there
}
// ---- Furniture: bought piece by piece, and tried in my own room before paying
const tried = new Map(); // piece => which one stands there only to look at: { bed: 'bed:royal' }
let style = 'plain'; // the design that the list shows
const pockets = new Map(); // the preview has no account: play money for each of its two people
const myData = () => (PREVIEW ? residentOf(walkName)?.data : me);
const myFurniture = () => (myData()?.assets || []).filter((a) => a.type === 'furniture').map((a) => a.ref);
const myPocket = () => (PREVIEW ? (pockets.get(walkName) ?? 3000) : me ? moneyNow(meNow()) : 0);
// Somebody can have the same piece in two designs. Which one stands in the room is remembered in this browser only,
// since nobody else sees it; otherwise it is the most expensive one.
const chosen = () => JSON.parse(store.get(`home:${walkName}`) || '{}');
const choose = (ref) => store.set(`home:${walkName}`, JSON.stringify({ ...chosen(), [ref.split(':')[0]]: ref }));
function myRoom() {
  const mine = [...myFurniture(), 'walls'];
  const pick = chosen();
  const room = {};
  for (const ref of mine.sort((a, b) => (pieceOf(a)?.price || 0) - (pieceOf(b)?.price || 0))) if (pieceOf(ref)) room[ref.split(':')[0]] = ref;
  for (const [key, ref] of Object.entries(pick)) if (mine.includes(ref)) room[key] = ref;
  return room;
}
const standing = () => Object.values({ ...myRoom(), ...Object.fromEntries(tried) });
function refurnish() {
  renderFurniture();
  if (!home) return;
  home.furnish(standing());
  const w = residentOf(walkName);
  if (w?.drive) Object.assign(w.drive, home.ground.nearest(w.drive.x, w.drive.z)); // not inside the new piece
}
const tryingAll = () => furnitureFor(myData()?.character, style).every((f) => tried.get(f.key) === f.ref || myRoom()[f.key] === f.ref);
function furnitureRows(room) {
  const owned = myFurniture();
  const stands = myRoom();
  const list = furnitureFor(myData()?.character, style);
  const tabs = `<div class="styles">${STYLES.map((s) => `<button data-style="${s.key}" aria-pressed="${s.key === style}">${s.emoji} ${s.ar}</button>`).join('')}</div>`;
  const whole = room && tried.size + list.some((f) => stands[f.key] !== f.ref) ? `<button class="ghost whole" data-whole aria-pressed="${!!tried.size && tryingAll()}">${tried.size && tryingAll() ? 'رجّع غرفتي' : `👀 شوف الغرفة كلها ${STYLES.find((s) => s.key === style).ar}`}</button>` : '';
  const rows = list.map((f) => {
    const have = !f.price || owned.includes(f.ref);
    if (!room && !f.price) return '';
    const on = tried.get(f.key) === f.ref;
    const act = have
      ? !room || (stands[f.key] === f.ref && !tried.has(f.key)) ? `<span class="own">${room ? 'محطوطة' : 'عندك'} ✅</span>` : `<button class="ghost" data-put="${f.ref}">حطّها</button>`
      : `${room ? `<button class="ghost" data-try="${f.ref}" aria-pressed="${on}">${on ? 'شيلها' : 'جرّبها'}</button>` : ''}${myData() ? `<button class="gold sm" data-furnish="${f.ref}">اشتري</button>` : ''}`;
    return `<div class="item"><div class="ic">${f.emoji}</div><div class="tx"><b>${f.ar}</b><span class="pr">${f.price ? `${fmt(f.price)} ${CURRENCY.emoji}` : 'ببلاش'}</span></div>${act}</div>`;
  });
  return tabs + whole + rows.join('');
}
function renderFurniture() {
  $('shop-furniture').innerHTML = furnitureRows(false);
  $('furnish-money').textContent = `معك ${fmt(myPocket())} ${CURRENCY.emoji}`;
  $('furnish-items').innerHTML = furnitureRows(true);
}
// the list covers the lower part of a phone, or the right side of a computer: the room moves away from it
function roomOverPanel(leaving) {
  const open = !leaving && $('furnish').classList.contains('show');
  if (open === !!camera.view?.enabled) return;
  const [w, h] = [stage.clientWidth, stage.clientHeight];
  const phone = innerWidth <= 640;
  open ? camera.setViewOffset(w, h, phone ? 0 : w * 0.13, phone ? h * 0.13 : 0, w, h) : camera.clearViewOffset();
}
let buyingPiece = false;
async function buyPiece(ref) {
  if (buyingPiece) return;
  const f = pieceOf(ref, myData()?.character);
  const said = `مبروك! ${f.ar} ببيتك هلأ ${f.emoji}`;
  const bought = () => {
    choose(ref);
    tried.delete(f.key);
    refurnish();
  };
  if (PREVIEW) {
    if (myPocket() < f.price) return toast('ما معك مصاري كفاية 🪙', true);
    pockets.set(walkName, myPocket() - f.price);
    myData().assets.push({ type: 'furniture', ref });
    bought();
    return toast(said);
  }
  buyingPiece = true;
  await act('buy', { p_type: 'furniture', p_ref: ref }, said, bought);
  buyingPiece = false;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-furnish], [data-try], [data-put], [data-style], [data-whole]');
  if (!b) return;
  const d = b.dataset;
  if (d.furnish) return buyPiece(d.furnish);
  if (d.style) {
    style = d.style;
    return renderFurniture();
  }
  if (d.put) {
    choose(d.put);
    tried.delete(d.put.split(':')[0]);
  } else if (d.try) {
    const key = d.try.split(':')[0];
    tried.get(key) === d.try ? tried.delete(key) : tried.set(key, d.try);
  } else {
    const stop = tried.size && tryingAll();
    tried.clear();
    if (!stop) for (const f of furnitureFor(myData()?.character, style)) if (myRoom()[f.key] !== f.ref) tried.set(f.key, f.ref);
  }
  refurnish();
});
$('furnish-open').onclick = () => {
  renderFurniture();
  $('furnish').classList.toggle('show');
};
$('furnish-close').onclick = () => closePanels();
// from the shop straight into my home
$('shop-home').onclick = () => {
  if (home) return closePanels();
  if (mode !== 'walk') startWalk();
  if (mode !== 'walk') return; // not logged in
  const door = myDoor();
  if (!door) return toast('لسا ما عندك بيت');
  closePanels();
  walkTo(door);
  enterHome();
  if (home) $('furnish-open').click();
};

// ---- The gift box in the square (worksite.js): walk up to it and take one random gift ------------------------------
// Open while the city says so (setting gift_until); the server decides what somebody gets.
let giftUntil = null;
const giftOpen = () => !!giftUntil && Date.parse(giftUntil) > Date.now();
const NEAR_GIFT = 6; // metres from the present
const giftWaits = () => giftOpen() && !(PREVIEW ? residentOf(walkName)?.data.gift : me?.gift);
function updateGift() {
  worksite.setOpen(giftOpen());
  const pill = $('gift-pill');
  pill.hidden = !giftWaits();
  if (pill.hidden) return;
  const hours = Math.ceil((Date.parse(giftUntil) - Date.now()) / 3600000);
  const days = Math.ceil(hours / 24);
  const left = hours <= 24 ? 'آخر يوم' : days === 2 ? 'باقي يومين' : days <= 10 ? `باقي ${days} أيام` : `باقي ${days} يوم`;
  pill.innerHTML = `<b>🎁 هديتك بنص المدينة</b><span>امشي للصندوق وخذها · ${left}</span>`;
}
function showGiftButton() {
  const w = !home && !gift.isOpen && giftWaits() && residentOf(walkName);
  $('gift-near').hidden = !(w?.drive && worksite.distance(w.drive.x, w.drive.z) < NEAR_GIFT);
}
const gift = new GiftWheel($('gift'), {
  take: async () => {
    if (!PREVIEW) return rpc('take_gift', { p_token: token });
    // the preview has no server; ?gift=look and so on tries one of them
    const won = GIFTS.find((g) => g.key === params.get('gift'))?.key || GIFTS[Math.floor(Math.random() * GIFTS.length)].key;
    residentOf(walkName).data.gift = won;
    return { gift: won };
  },
  // only once the wheel has stopped: nothing on the screen tells it before
  won: (profile) => {
    if (!PREVIEW) me = profile;
    updateGift();
    renderAccount();
    renderShopButtons();
    if (!PREVIEW) refreshCity();
  },
  go: () => {
    setMode('orbit');
    openClothes();
  },
});
$('gift-near').onclick = () => {
  $('gift-near').hidden = true;
  gift.open();
};
$('gift-pill').onclick = () => {
  startWalk();
  if (mode === 'walk') toast('الصندوق الكبير بنص الساحة 🎁 امشي لعنده وخذ هديتك', false, 7000);
};

$('enter').onclick = enterHome;
$('leave').onclick = () => {
  leaveHome();
  goLive();
};
$('go-mosque').onclick = () => walkTo(mosque.door);
$('go-hospital').onclick = () => walkTo(hospital.door);
$('go-university').onclick = () => walkTo(university.door);
$('go-stadium').onclick = () => walkTo(stadium.match ? stadium.stairs : stadium.door);
$('go-home').onclick = () => {
  const door = myDoor();
  door ? walkTo(door) : toast('لسا ما عندك بيت');
};

// shoes off, no running, no jumping and no music in the mosque; the prayers for going in and out are said once each time
let inMosque = false;
function mosqueManners() {
  for (const w of residents.list) {
    if (!w.drive && !w.inMosque && !w.nameless) continue;
    const zone = w.drive ? mosque.zone(w.pos.x, w.pos.z) : null;
    residents.setInMosque(w, zone === 'hall');
    w.nameless = !!zone; // no names over people's heads in there
  }
  const inside = mode === 'walk' && !!residentOf(walkName)?.inMosque;
  walker.calm = inside;
  $('jump').hidden = inside;
  audio.hush(inside);
  if (inside === inMosque) return;
  inMosque = inside;
  if (mode === 'walk') toast(inside ? 'اللهم افتح لي أبواب رحمتك 🤍' : 'اللهم إني أسألك من فضلك 🤍');
}

// a word of welcome to whoever comes into the hospital
let inHospital = false;
function hospitalWelcome() {
  const w = mode === 'walk' && residentOf(walkName);
  const inside = !!w && !!hospital.zone(w.pos.x, w.pos.z);
  if (inside === inHospital) return;
  inHospital = inside;
  if (inside) toast(`أهلاً فيك بـ${HOSPITAL.name} 🏥 سلامتك`);
}

function stopWalk() {
  leaveHome();
  $('enter').hidden = $('gift-near').hidden = $('sit').hidden = $('my-seat').hidden = true;
  gift.close();
  const w = residentOf(walkName);
  live.stop();
  walker.stop();
  walkName = null;
  if (!w) return;
  const out = nearStadium(w.pos.x - 16);
  if (out) w.pos.set(R - 4, 0, SOUQ_Z); // back in through the city gate
  if (nearUniversity(w.pos.z + 16)) w.pos.set(UNIVERSITY_POS.x, 0, -R + 4);
  const inside = landmarkAt(w.pos.x, w.pos.z);
  if (inside) {
    // they stroll on from its door, not through its walls
    const { x, z } = inside.door;
    w.pos.set(x, 0, z);
  }
  residents.release(w);
  // look at the city from above the place where they stopped
  lookNow.set(w.pos.x, 4, w.pos.z);
  camera.position.set(w.pos.x + 30, 32, w.pos.z + 36);
}

function updatePlayers(dt) {
  const here = live.update(dt).filter(([name]) => name !== walkName && residentOf(name));
  for (const [name, at] of here) {
    const drive = residents.hold(residentOf(name));
    drive.sit = false;
    Object.assign(drive, at, { y: ground ? ground.heightAt(at.x, at.z) : landmarkAt(at.x, at.z) ? 0.35 : 0 });
  }
  seated.clear();
  for (const w of residents.list) if (w.drive && !home) sitDown(w.drive);
  for (const w of residents.list) if (w.drive && w.data.username !== walkName && !live.people.has(w.data.username)) residents.release(w);
  const names = here.map(([name]) => name);
  const text = !live.ok ? 'عم تمشي لحالك، ما في اتصال مع باقي اللاعبين هلّق' : names.length ? `🟢 معك هلّق: ${names.slice(0, 4).map((n) => ltr('@' + n)).join('، ')}${names.length > 4 ? ` و${names.length - 4} غيرهم` : ''}` : 'ما في لاعبين غيرك هلّق';
  if ($('walk-live').textContent !== text) $('walk-live').textContent = text;
  if (names.length) $('btn-walk').dataset.live = names.length;
  else delete $('btn-walk').dataset.live;
  if (mode !== 'walk') return;
  const w = residentOf(walkName);
  if (!w) return setMode('orbit');
  if (home) {
    home.hold(w.body.group);
    w.nameless = true; // the name hangs on the wall
  }
  walker.update(dt, w.drive, home ? home.ground : theGround());
  showDoorButton();
  showGiftButton();
  showSeatButtons(w.drive);
  lookNow.copy(walker.look);
}
// ---- The match in the stadium (matchday.js) ---------------------------------------------------------------------
const matchday = new MatchDay({
  stadium,
  names: () => residents.list.map((w) => w.data.username),
  me: () => walkName || me?.username,
  changed: () => {
    ground = null;
    // whoever stands on the grass when it begins is taken to the stairs
    const d = residentOf(walkName)?.drive;
    if (stadium.match && d && !home && stadium.onGrass(d.x, d.z)) walkTo(stadium.stairs);
  },
});
const seated = new Set(); // the seats where players sit now
// whoever stands still at exactly the place of a seat sits on it; so everybody sees it without telling the server more
function sitDown(d) {
  if (d.v > 0.05 || d.jump !== null) return (d.sit = false);
  const key = d.x + ',' + d.z;
  if (d.at !== key) Object.assign(d, { at: key, seat: stadium.seatAt(d.x, d.z) });
  d.sit = !!d.seat;
  if (d.seat) seated.add(d.seat.id);
}
function takeSeat(seat) {
  if (!seat) return;
  walkTo({ x: Math.round(seat.x * 100) / 100, z: Math.round(seat.z * 100) / 100, yaw: seat.yaw });
  walker.dist = 3.6;
  walker.tilt = 0.32;
}
let freeSeat = null;
function showSeatButtons(d) {
  const inside = !home && Math.hypot(d.x - STADIUM_POS.x, d.z - STADIUM_POS.z) < 110;
  freeSeat = inside && !d.sit && theGround().tier(d.x, d.z) ? stadium.seatAt(d.x, d.z, 1.5) : null;
  if (freeSeat && seated.has(freeSeat.id)) freeSeat = null;
  $('sit').hidden = !freeSeat;
  d.quiet = d.sit; // my own name would hide the grass
  document.body.classList.toggle('sitting', !!d.sit);
  const mine = inside && !d.sit && matchday.seatOf(walkName);
  $('my-seat').hidden = !(mine && mine.row < 11);
}
$('sit').onclick = () => takeSeat(freeSeat);
$('my-seat').onclick = () => {
  const p = matchday.seatOf(walkName);
  if (p) takeSeat({ ...p, x: p.x + STADIUM_POS.x, z: p.z + STADIUM_POS.z });
};
// the camera of the match: high over the western stand, always at the height of the ball
const watch = { at: new THREE.Vector3(), fresh: true };
function watchBall(dt) {
  const tall = camera.aspect < 1;
  const b = matchday.match.ball;
  const k = watch.fresh ? 1 : Math.min(1, dt * 1.6);
  watch.at.lerp(camGoal.set(b.x * 0.8, 0.5, b.z), k);
  watch.fresh = false;
  const [x, y, back] = tall ? [-27, 12.5, 0.93] : [-47, 21, 0.7];
  camera.position.set(STADIUM_POS.x + x + watch.at.x * 0.45, y, STADIUM_POS.z + watch.at.z * back);
  camera.lookAt(lookNow.set(STADIUM_POS.x + watch.at.x, 0.5, STADIUM_POS.z + watch.at.z));
}
let pillAt = 0;
function updateMatch(dt) {
  const near = !home && Math.abs(camera.position.x - STADIUM_POS.x) < 120 && Math.abs(camera.position.z - STADIUM_POS.z) < 130;
  matchday.update(dt, camera, near || mode === 'match', seated);
  const shown = matchday.on || matchday.over;
  if (mode === 'match' && !shown) setMode('orbit');
  const now = performance.now();
  const shout = matchday.news?.html || '';
  if (now < pillAt && shout === updateMatch.shout) return;
  pillAt = now + 500;
  updateMatch.shout = shout;
  $('match-pill').hidden = !shown;
  $('match-ui').hidden = !(shown && (mode === 'match' || (mode === 'walk' && near)));
  document.body.classList.toggle('at-match', !$('match-ui').hidden);
  if (!shown) return;
  const line = matchday.on ? matchday.left() : 'انتهت المباراة';
  const put = (id, html) => $(id).dataset.was !== html && (($(id).dataset.was = html), ($(id).innerHTML = html));
  put('match-pill', `<div>${matchday.scoreHtml()}</div><span>${matchday.on ? `⚽ شوف المباراة مباشر · ${line}` : `⚽ ${line}، شوف النتيجة بالملعب`}</span>`);
  put('score', matchday.scoreHtml());
  put('match-left', line);
  put('goal', shout);
  $('goal').classList.toggle('show', !!shout);
}
$('match-pill').onclick = () => setMode('match');
$('match-exit').onclick = () => setMode('orbit');
$('match-sit').onclick = () => {
  startWalk();
  if (mode === 'walk') walkTo(stadium.stairs);
  else if (mode === 'match') setMode('orbit'); // the account box is open now: they have to sign in
};
$('btn-walk').onclick = startWalk;
$('walk-exit').onclick = () => setMode('orbit');

// where somebody comes out when their work starts
residents.doorOf = (w) => w.home || (flatOf(w) && windowOf(flatOf(w)));

// ---- City data: from Supabase when connected, else from data/residents.json -------------------------------
const colorFor = (n) => '#' + new THREE.Color().setHSL((n * 0.618) % 1, 0.65, 0.5).getHexString();
let ownersSig = null;
let cityHasMall = false;
let cityList = [];
let shownFollowers = null;

function buildTheCity(list, hasMall) {
  const owners = [];
  const market = []; // people living in an apartment have their shop in the souq by the mall
  stalls = []; // everybody's stall is in the stall market
  for (const r of list) {
    const houses = r.assets.filter((a) => (a.type === 'home' || a.type === 'house') && a.plotIndex);
    // the house they live in: the free home if they still have it, else the first house they own
    const live = houses.find((a) => a.type === 'home') || houses[0];
    const flat = r.assets.some((a) => a.type === 'apartment');
    const has = (t) => r.assets.some((a) => a.type === t);
    for (const a of r.assets) {
      const to = a.type === 'stall' && hasMall ? stalls : flat && (a.type === 'stall' || a.type === 'shop') ? market : null;
      to?.push({ id: a.id, type: a.type, username: r.username, color: colorFor(r.number) });
    }
    for (const a of houses)
      owners[a.plotIndex - 1] = { username: r.username, color: colorFor(r.number), ...(a === live ? { floors: has('floor') ? 1 : 0, stall: has('stall') && !flat && !hasMall, shop: has('shop') && !flat } : {}) };
  }
  stalls.sort((a, b) => a.id - b.id);
  market.push(...stalls.splice(PLACES.length)); // the stall market is full: the rest stand in the souq
  market.sort((a, b) => a.id - b.id); // by purchase, so nobody's place moves when somebody else buys
  const sig = Array.from(owners, (o, i) => (o ? `${i}:${o.username}:${o.floors | 0}${o.stall ? 's' : ''}${o.shop ? 'd' : ''}` : '')).join(',') + '|' + market.map((m) => m.type + m.username).join(',');
  if (city && sig === ownersSig && hasMall === cityHasMall) return;
  cityHasMall = hasMall;
  const firstBuild = !city;
  if (city) city.dispose();
  ownersSig = sig;
  ground = null;
  city = buildCity(scene, materials, { owners, buildings: Math.max(100, owners.length), reserved: [...MOSQUE_BLOCKS, ...HOSPITAL_BLOCKS, ...(hasMall ? [MALL_BLOCK, GARDEN_BLOCK, ...COMPLEX_BLOCKS] : [])], open: closedStreet, market, marketX: MALL_POS.x, flat: [BAZAAR_AREA, ...STADIUM_GROUNDS, ...UNIVERSITY_GROUNDS] });
  if (firstBuild) {
    // A few real lights around the square for the night.
    city.lights
      .filter((p) => Math.hypot(p.x, p.z) < 40)
      .slice(0, 10)
      .forEach((p) => {
        const l = new THREE.PointLight('#ffae55', 0, 14, 1.6);
        l.userData.home = p;
        scene.add(l);
        pointLights.push(l);
      });
  }
  applyTime(night);
  if (highlightPlot) showHome(city.plots.find((p) => p.lot === highlightPlot.lot) || null);
}

function syncResidents(list) {
  const byName = new Map(residents.list.map((w) => [w.data.username, w]));
  for (const r of list) {
    if (trying?.username === r.username) r.outfit = trying.outfit;
    // a list asked for just before my visit must not send my character back to bed
    if (me?.workUntil && me.username === r.username && !(Date.parse(r.workUntil) > Date.parse(me.workUntil))) r.workUntil = me.workUntil;
    const w = byName.get(r.username);
    if (!w) residents.add(r);
    else if (['outfit', 'character', 'skin', 'face', 'hairColor'].some((k) => w.data[k] !== r[k])) {
      const n = residents.replace(w, r);
      if (followed === w) followed = n;
    } else w.data = r;
  }
  for (const w of [...residents.list]) if (!list.some((r) => r.username === w.data.username)) residents.remove(w);
  placeOwnerLabels();
  if (followed) cardResident = followed.data;
}

async function fetchCity() {
  if (online) {
    const c = await rpc('get_city');
    return { followers: c.followers, instagram: c.instagram, residents: c.residents, mall: c.mall, giftUntil: c.giftUntil };
  }
  return loadData();
}

async function refreshCity() {
  const data = await fetchCity();
  const list = normalizeResidents(data.residents || []);
  const followers = Number(params.get('followers')) || data.followers || list.length;
  data.city = { followers };
  buildTheCity(list, !!data.mall);
  giftUntil = PREVIEW ? new Date(Date.now() + 7 * 86400000).toISOString() : data.giftUntil || null;
  updateMall(data.mall, list);
  syncResidents(list);
  updateGift();
  if (shownFollowers !== followers) minaret.setFollowers(followers, shownFollowers !== null);
  shownFollowers = followers;
  cityList = list;
  updateStats(data);
  audio.setPopulation(residents.list.length);
  renderRich();
  refreshCard();
}

// ---- The richest residents right now (also on the billboard over the mall) -------------------
const OWNED_ICONS = { home: '🏠', apartment: '🔑', mallshop: '🏬', ...Object.fromEntries(SHOP.map((i) => [i.key, i.emoji])) };
function renderRich() {
  const ranked = rankByWealth(cityList, mallState?.apartmentPrice);
  const html = ranked
    .slice(0, LEADERS)
    .map(({ resident: r, wealth }, k) => {
      const owns = [...new Set(r.assets.map((a) => OWNED_ICONS[a.type]).filter(Boolean))].join(' ');
      return `<button class="leader${r.username === me?.username ? ' me' : ''}" data-user="${esc(r.username)}"><i>${['🥇', '🥈', '🥉'][k] || k + 1}</i><bdi>@${esc(r.username)}</bdi><small>📱 ${owns}</small><b>${fmt(wealth)} ${CURRENCY.emoji}</b></button>`;
    })
    .join('');
  const mine = me ? ranked.findIndex((x) => x.resident.username === me.username) : -1;
  const note = mine >= LEADERS ? `<p>إنت رقم <b>${mine + 1}</b> من ${ranked.length}، وناقصك ${fmt(ranked[LEADERS - 1].wealth - ranked[mine].wealth + 1)} ${CURRENCY.emoji} لتدخل اللائحة 💪</p>` : '';
  const body = (html || '<p>لسا ما في حدا باللائحة.</p>') + note;
  if (renderRich.shown === body) return; // don't swap the buttons under somebody's finger
  renderRich.shown = body;
  $('rich-body').innerHTML = body;
  $('rich-body').querySelectorAll('[data-user]').forEach((b) => {
    b.onclick = () => {
      const w = residents.list.find((x) => x.data.username === b.dataset.user);
      if (!w) return;
      closePanels();
      followed = w;
      setMode('follow');
    };
  });
}
// a tap on the mosque or the hospital: look at its portal, where the name stands
function visitLandmark(l) {
  closePanels();
  setMode('orbit');
  showHome(null);
  controls.autoRotate = false;
  const { look, from, back } = l.view || (l === mosque ? { look: [0, 9, -12], from: [-9, 15, -48], back: -8 } : { look: [0, 9, 4], from: [-10, 14, 40], back: 12 });
  controls.target.copy(lookNow.copy(l.toWorld(...look)));
  camera.position.copy(l.toWorld(from[0], from[1], from[2] + (camera.aspect < 1 ? back : 0)));
}

function openRich() {
  renderRich();
  closePanels('rich');
  $('rich').classList.add('show');
}
$('btn-rich').onclick = () => ($('rich').classList.contains('show') ? closePanels() : openRich());
$('rich-close').onclick = () => closePanels();

// ---- The mall -----------------------------------------------------------------------------------------------
let mallState = null; // { apartments: {n: username}, shops: {n: username}, top: [...] }
function updateMall(data, list) {
  $('btn-mall').hidden = !data;
  if (!data) return;
  const owners = (type) => Object.fromEntries(list.flatMap((r) => r.assets.filter((a) => a.type === type).map((a) => [a.ref, r.username])));
  mallState = { apartments: owners('apartment'), shops: owners('mallshop'), top: [], apartmentPrice: data.apartmentPrice || 0 };
  mallState.top = rankByWealth(list, mallState.apartmentPrice).slice(0, LEADERS).map((x) => ({ username: x.resident.username, wealth: x.wealth }));
  mall ||= new Mall(scene, materials);
  mall.update(mallState, fmt);
  if (!complexes.length) complexes = COMPLEXES.map((c) => new Complex(scene, materials, c));
  for (const c of complexes) c.update(mallState.apartments);
  if (!bazaar) ground = null;
  bazaar ||= new Bazaar(scene, materials);
  bazaar.update(stalls);
  renderMall();
}

const MALL_VIEWS = {
  mall: { cam: [18, 19, 40], at: [0, MALL_TOP * 0.5, 0], phone: { cam: [14, 20, 58], at: [0, MALL_TOP * 0.15, 0] } },
  board: { cam: [6, BOARD_Y + 1, 25], at: [4, BOARD_Y - 0.5, 0], phone: { cam: [0, BOARD_Y + 1, 33.5], at: [0, BOARD_Y - 9, 0] } },
  market: { cam: [-7, 6.5, -20], at: [2.5, 2, -11], phone: { cam: [-10, 10, -26], at: [0, -3.5, -11] } },
  entrance: { cam: [5, 7, 41], at: [3, 6, 8], phone: { cam: [0, 9, 42], at: [0, -7, 8] } },
};
const COMPLEX_VIEW = { cam: [13, 17, 42], at: [2, 12.3, 0], phone: { cam: [11, 18, 56], at: [0, 2.9, 0] } };
const TALL_VIEW = { cam: [13, 30, 58], at: [2, 19, 0], phone: { cam: [11, 32, 78], at: [0, 6, 0] } }; // a complex with ten floors
const TOWER_VIEW = { cam: [15, 40, 78], at: [3, 27, 0], phone: { cam: [12, 44, 106], at: [0, 10, 0] } }; // the one with fifteen
const GATE_VIEW = { cam: [28, 52, 112], at: [6, 41, 0], phone: { cam: [18, 60, 158], at: [0, 14, 0] } }; // the tower by the gate, twenty
const BAZAAR_VIEWS = {
  bazaar: { cam: [-104, 25, 5], at: [-34, 1, 15], phone: { cam: [-116, 37, 7], at: [-12, -17, 0] } },
  'bazaar-in': { cam: [-47, 3.8, 1], at: [-37, 4, 0.8], phone: { cam: [-47, 4.2, 1], at: [-37, 1.6, 0.8] } },
};
let mallView = 'mall'; // which place the panel is about: a view of the mall, a complex's key, or 'bazaar'
function openMall(view = 'mall') {
  mallView = view === 'bazaar-in' ? 'bazaar' : view;
  renderMall();
  $('mall').scrollTop = 0;
  setMode('orbit');
  showHome(null);
  closePanels('mall');
  $('mall').classList.add('show');
  lookAtPlace(view);
}
function lookAtPlace(view) {
  const complex = complexes.find((c) => c.info.key === view);
  controls.autoRotate = false;
  // on a phone the panel covers the lower half, so aim lower
  const views = BAZAAR_VIEWS[view] || (complex ? (complex.info.apartments > 300 ? GATE_VIEW : complex.info.apartments > 200 ? TOWER_VIEW : complex.info.apartments > 100 ? TALL_VIEW : COMPLEX_VIEW) : MALL_VIEWS[view]);
  const v = camera.aspect < 1 ? views.phone : views;
  const pos = BAZAAR_VIEWS[view] ? BAZAAR_POS : complex ? complex.pos : MALL_POS;
  controls.target.set(...v.at);
  camera.position.set(...v.cam);
  for (const p of [controls.target, camera.position]) (p.x += pos.x), (p.z += pos.z);
  lookNow.copy(controls.target);
}
$('btn-mall').onclick = () => ($('mall').classList.contains('show') ? $('mall').classList.remove('show') : openMall());
// the header would cover the billboard while the mall is open
new MutationObserver(() => document.body.classList.toggle('at-mall', $('mall').classList.contains('show'))).observe($('mall'), { attributes: true, attributeFilter: ['class'] });
$('mall-close').onclick = () => $('mall').classList.remove('show');

const BAZAAR = { key: 'bazaar', emoji: '🛒', ar: 'سوق البسطات' };
const BUY_MSG = { apartment: 'مبروك الشقة الجديدة 🔑', stall: 'مبروك البسطة الجديدة 🛒' };
function renderMall() {
  if (!mallState) return;
  const { apartments, shops, top, apartmentPrice } = mallState;
  const range = (n) => Array.from({ length: n }, (_, k) => k + 1);
  const mine = me?.assets.find((a) => a.type === 'apartment');
  const total = MALL.apartments + COMPLEXES.reduce((n, c) => n + c.apartments, 0);
  const cityFull = Object.keys(apartments).length >= total;
  const howTo = cityFull
    ? 'كل شقق المدينة صار فيها سكان.'
    : apartmentPrice
      ? `سعر الشقة ${fmt(apartmentPrice)} ${CURRENCY.emoji}، واسمك بينكتب عليها.`
      : 'البيوت المجانية خلصت؟ علّق اسمك على أي ريل وبتاخد شقة باسمك. اللي عنده بيت بياخد مكافأة التعليق العادية.';
  // the apartments of one building: how many are lived in, by whom, and mine if it is here
  const flats = ({ first = 1, apartments: count }) => {
    const taken = range(count).map((k) => first + k - 1).filter((n) => apartments[n]);
    return `
    <div class="rule"><span>شقق مسكونة</span><b>${taken.length} من ${count}</b></div>
    ${mine && mine.ref >= first && mine.ref < first + count ? `<p>شقتك رقم ${mine.ref} ✅</p>` : ''}
    ${me && !mine && apartmentPrice && !cityFull ? '<button class="gold" data-buy-mall="apartment">اشتري شقة</button>' : ''}
    ${taken.length ? `<div class="units">${taken.map((n) => `<span class="on">${n}<bdi>@${esc(apartments[n])}</bdi></span>`).join('')}</div>` : ''}`;
  };
  const complex = COMPLEXES.find((c) => c.key === mallView);
  const places = `<div class="chips">${[{ key: 'mall', emoji: '🏬', ar: 'المجمع التجاري' }, ...COMPLEXES, BAZAAR]
    .map((c) => `<button class="chip ${c.key === (mallView === 'bazaar' ? 'bazaar' : complex?.key || 'mall') ? 'on' : ''}" data-view="${c.key}">${c.emoji} ${c.ar.replace('مجمّع ', '')}</button>`)
    .join('')}</div>`;
  $('mall-title').textContent = complex ? `${complex.emoji} ${complex.ar}` : '🏬 مجمّع مدينتنا';
  const wire = () => {
    $('mall-body').querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => openMall(b.dataset.view)));
    $('mall-body').querySelectorAll('[data-buy-mall]').forEach((b) => (b.onclick = () => (BUY_MSG[b.dataset.buyMall] ? act('buy', { p_type: b.dataset.buyMall, p_ref: null }, BUY_MSG[b.dataset.buyMall]) : act('buy', { p_type: 'mallshop', p_ref: b.dataset.buyMall }, 'مبروك المحل الجديد 🏬'))));
    if ($('mall-rich')) $('mall-rich').onclick = openRich;
    if ($('mall-login')) $('mall-login').onclick = () => $('btn-acct').click();
  };
  if (complex) {
    $('mall-body').innerHTML = `${places}<h3>🔑 الشقق</h3><p>${howTo}</p>${flats(complex)}`;
    return wire();
  }
  if (mallView === 'bazaar') {
    const item = SHOP.find((i) => i.key === 'stall');
    const myStall = me ? stalls.findIndex((s) => s.username === me.username) + 1 : 0;
    $('mall-title').textContent = `${BAZAAR.emoji} ${BAZAAR.ar}`;
    $('mall-body').innerHTML = `${places}
      <div class="chips"><button class="chip" data-view="bazaar">⛺ من برا</button><button class="chip" data-view="bazaar-in">🚶 من جوّا</button></div>
      <h3>${item.emoji} البسطة · ${fmt(item.price)} ${CURRENCY.emoji}</h3>
      <p>بسطة باسمك بتجيبلك ${fmt(item.incomePerHour)} ${CURRENCY.emoji} بكل ساعة شغل، وحدة لكل ساكن. اللي بيشتري أول بياخد أقرب مكان لساحة السوق. السوق قدّام مدخل المدينة، على يمين الشارع ويساره 🚪</p>
      <div class="rule"><span>بسطات مباعة</span><b>${stalls.length} من ${PLACES.length}</b></div>
      ${myStall ? `<p>بسطتك رقم ${myStall} · ${kindOf(myStall)} ✅</p>` : ''}
      ${me && !me.assets.some((a) => a.type === 'stall') ? '<button class="gold" data-buy-mall="stall">اشتري بسطة</button>' : ''}
      ${stalls.length ? `<div class="units">${stalls.map((s, k) => `<span class="on">${k + 1} · ${kindOf(k + 1)}<bdi>@${esc(s.username)}</bdi></span>`).join('')}</div>` : ''}
      ${online && !me ? '<button class="gold" id="mall-login">👤 سجّل دخول لتشتري</button>' : ''}`;
    return wire();
  }
  const canBuy = me && !me.assets.some((a) => a.type === 'mallshop');
  $('mall-body').innerHTML = `${places}
    <div class="chips"><button class="chip" data-view="board">🏆 اللوحة</button><button class="chip" data-view="market">🏪 الدكاكين</button><button class="chip" data-view="entrance">🌳 المدخل</button></div>
    <h3>🏆 أغنى ${LEADERS} بالمدينة</h3>
    ${range(3)
      .map((n) => (top[n - 1] ? `<div class="rule"><span>${n}. <bdi>@${esc(top[n - 1].username)}</bdi></span><b>${fmt(top[n - 1].wealth)} ${CURRENCY.emoji}</b></div>` : `<div class="rule"><span>${n}. لسا فاضي</span></div>`))
      .join('')}
    <p class="muted">اللوحة الكبيرة بتتجدد لحالها أول بأول. الثروة = مصاريك + سعر كل شي اشتريته.</p>
    <button class="ghost" id="mall-rich">🏆 شوف كل الـ${LEADERS}</button>
    <h3>🔑 الشقق</h3>
    <p>${howTo}</p>
    ${flats(MALL)}
    <h3>🏪 المحلات · ${fmt(MALL.shopPrice)} ${CURRENCY.emoji}</h3>
    <p>كل محل بيجيبلك ${fmt(MALL.shopIncomePerHour)} ${CURRENCY.emoji} بكل ساعة شغل واسمك فوقه. محل واحد لكل ساكن.</p>
    <div class="units">${range(MALL.shops)
      .map((n) => `<span class="${shops[n] ? 'on' : ''}">${n}<bdi>${shops[n] ? '@' + esc(shops[n]) : 'للبيع'}</bdi>${canBuy && !shops[n] ? `<button class="gold sm" data-buy-mall="${n}">اشتري</button>` : ''}</span>`)
      .join('')}</div>
    ${online && !me ? '<button class="gold" id="mall-login">👤 سجّل دخول لتشتري</button>' : ''}`;
  wire();
}

// ---- Account (login by commenting a code), profile, buying ------------------------------------------------
let token = store.get('hartna_token');
let me = null;
// a login in progress survives closing the site (comments reach us about once a day)
let pendingLogin = (() => {
  try {
    return JSON.parse(store.get('hartna_pending')) || null;
  } catch {
    return null;
  }
})();
const setPending = (v) => {
  pendingLogin = v;
  store.set('hartna_pending', v ? JSON.stringify(v) : null);
};
const toast = (msg, bad, ms = 3200) => {
  const t = $('toast');
  t.textContent = msg;
  // with the keyboard open a phone shows only a part of the page, maybe zoomed in: put the message inside that part
  const view = window.visualViewport;
  if (view) {
    t.style.top = `${view.pageTop + 18}px`;
    t.style.left = `${view.pageLeft + view.width / 2 - stage.offsetLeft}px`;
  }
  t.classList.toggle('bad', !!bad);
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), ms);
};
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Personal login link that we send by DM (#in=…). It works once, so it waits for a tap:
// a link preview, or opening the page and closing it, must not use it up.
// (?in=… is the same link after that tap, handed over from Instagram's browser to the phone's own: it logs in at once.)
const LINK = /^[0-9a-f]{32}$/;
const handedOver = !inApp && LINK.test(params.get('in') || '');
let linkKey = [location.hash.replace('#in=', ''), params.get('in')].find((k) => LINK.test(k || '')) || null;
const dropLink = () => {
  linkKey = null;
  const q = new URLSearchParams(location.search);
  q.delete('in');
  q.delete(GUIDED);
  history.replaceState(null, '', location.pathname + (q.size ? `?${q}` : ''));
};
async function useLink() {
  document.querySelectorAll('#acct-body button').forEach((b) => (b.disabled = true));
  try {
    const r = await rpc('login_link', { p_key: linkKey });
    dropLink();
    if (r.status !== 'ok') {
      toast('هالرابط خلص أو انفتح قبل. ادخل باسمك وكلمة السر', true);
      return renderAccount();
    }
    await enterAs(r);
  } catch (e) {
    toast(e.message, true);
    renderAccount();
  }
}
async function enterAs(r) {
  token = r.token;
  store.set('hartna_token', token);
  setPending(null);
  toast(`أهلاً فيك @${r.username} 🎉`);
  firstLogin = true;
  await loadMe();
  refreshCity();
}

// The personal code that we send by DM: 8 digits, «4829 1370». People may paste the whole message, or type Arabic digits.
function readCode(text) {
  const t = text.replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0);
  const m = t.match(/(?:^|\D)(\d{4})[\s-]*(\d{4})(?!\d)/);
  return m && m[1] + m[2];
}
const CODE_WRONG = {
  locked: 'في محاولات كتير غلط، استنّى ربع ساعة وجرّب كمان مرة.',
  wrong: 'الكود غلط أو خلص وقته. تأكد منه، أو اطلب واحد جديد عالخاص.',
};
async function useCode() {
  const input = $('acct-code');
  const say = (msg) => {
    input.classList.toggle('wrong', !!msg);
    $('acct-code-msg').textContent = msg;
    $('acct-code-msg').hidden = !msg;
  };
  const code = readCode(input.value);
  if (!code) return say('الكود 8 أرقام، انسخه من رسالتنا عالخاص.');
  say('');
  $('acct-code-go').disabled = true;
  try {
    if (me) {
      // «أثبت حسابي»: already in, and the code only shows that the Instagram account is theirs
      const r = await rpc('prove_me', { p_token: token, p_code: code });
      if (r.status === 'ok') {
        loginPage = null;
        me = { ...(await rpc('my_profile', { p_token: token })) };
        toast('تمام، حسابك مثبّت ✅');
        return renderAccount();
      }
      say(CODE_WRONG[r.status] || CODE_WRONG.wrong);
    } else {
      const r = await rpc('login_code', { p_code: code });
      if (r.status === 'ok') {
        askPassword = true; // they came because the old password is lost
        return await enterAs(r);
      }
      say(CODE_WRONG[r.status] || CODE_WRONG.wrong);
    }
  } catch (e) {
    say(e.message);
  }
  if ($('acct-code-go')) $('acct-code-go').disabled = false;
}

async function act(fn, args, okMsg, onOk) {
  try {
    me = await rpc(fn, { p_token: token, ...args });
    onOk?.();
    if (okMsg) toast(okMsg);
    renderAccount();
    renderShopButtons();
    refreshCity();
  } catch (e) {
    toast(e.message, true);
  }
}

async function loadMe() {
  if (online && params.get('play')) {
    try {
      const r = await rpc('login_preview', { p_key: params.get('play'), p_username: params.get('as') });
      token = r.token;
      store.set('hartna_token', token);
      setPending(null);
      toast(`داخل كـ @${r.username} 👀`);
    } catch (e) {
      toast(e.message, true);
    }
    // keep the key out of the address bar (and out of screenshots)
    history.replaceState(null, '', location.pathname);
  }
  if (online && token) {
    try {
      await visit();
    } catch (e) {
      if (e.raw === 'not logged in') {
        token = null;
        store.set('hartna_token', null);
        me = null;
      }
    }
  }
  updateNote();
  if (me && linkKey) dropLink(); // already logged in: keep the link for another browser
  renderAccount();
  renderShopButtons();
  startGuide();
}

const SHOP_LABEL = (type, ref) => {
  if (type === 'home') return '🏠 بيت هدية';
  if (type === 'apartment') return `🔑 شقة ${ref} ب${complexOf(ref)?.ar || 'المجمع'}`;
  if (type === 'mallshop') return `🏬 محل ${ref} بالمجمع`;
  if (type === 'furniture') {
    const f = pieceOf(ref, me?.character);
    return f ? `${f.emoji} ${f.ar}` : ref;
  }
  if (type === 'outfit') return `👕 ${CLOTHES.find((c) => c.key === ref)?.ar || ref}`;
  const i = SHOP.find((x) => x.key === type);
  return i ? `${i.emoji} ${i.ar}` : type;
};

// ---- Login: the Instagram name and a password, nothing else. ---------------------------------------------------
// The first time, the password they type becomes theirs. A code from our DM is only for a lost password, and for
// proving that the account is theirs.
let loginPage = null; // null = name and password, 'forgot' | 'prove' = with a code, { username, known, password } = first time
let helpOpen = false;
let askPassword = false; // came in with a code: choose a new password, also when there is an old one
const NAME_WRONG = {
  wrong: ['كلمة السر غلط. إذا نسيتها اضغط «نسيت كلمة السر».', 'acct-pw'],
  locked: ['جرّبت كتير، استنّى ربع ساعة وجرّب كمان مرة.', 'acct-pw'],
  short: ['كلمة السر لازم تكون 6 حروف أو أكثر.', 'acct-pw'],
  bad_name: ['بدنا اسم المستخدم: بالإنجليزي وبدون فراغات.', 'acct-user'],
  arabic: ['هاد اسمك الظاهر. بدنا اسم المستخدم، بالإنجليزي.', 'acct-user'],
  spaces: ['اسم المستخدم ما فيه فراغات. هاد يمكن اسمك الظاهر.', 'acct-user'],
  email: ['هاد إيميل. بدنا اسم المستخدم بالإنستغرام.', 'acct-user'],
  busy: ['في ناس كتير عم تدخل هلأ، جرّب كمان شوي.', null],
  name_first: ['اكتب اسم المستخدم هون أول، وبعدها اضغط «نسيت كلمة السر».', 'acct-user'],
  code: ['هالحساب انفتح قبل بدون كلمة سر. اضغط «نسيت كلمة السر» وبنبعتلك كود.', null],
};
// Many people type the name they show (Arabic, or with spaces) instead of their username: point at the right one.
const NAME_HINT = `<div class="ig-name"><b dir="ltr">madinatna.city ⌄</b><span class="ok">✅ هاد، فوق بصفحتك</span>
    <i></i><b>مدينتنا</b><span class="no">❌ مش هاد</span></div>`;
// They can't find their username: we see it when they write to us, and answer with it.
const askForName = () => `<a class="ghost dm ask-name" target="_blank" rel="noopener" href="https://ig.me/m/${cityInstagram()}?text=${encodeURIComponent('مش عارف اسم المستخدم')}">📩 مش عارفه؟ ابعتلنا رسالة</a>`;
const nameProblem = (v) => (/[\u0600-\u06ff]/.test(v) ? 'arabic' : /\S@\S/.test(v) ? 'email' : /\S\s+\S/.test(v) ? 'spaces' : 'bad_name');
// The username inside what they typed: a link to the profile, Arabic digits, spaces in the middle. '' = none.
function findUsername(v) {
  const s = v.normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0)
    .replace(/^\s*(https?:\/\/)?(www\.)?instagram\.com\/([^/?#\s]+).*$/i, '$3').replace(/\s+/g, '').replace(/^@/, '').toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(s) ? s : '';
}
function loginError(status) {
  if ($('acct-hint')) $('acct-hint').hidden = NAME_WRONG[status]?.[1] !== 'acct-user';
  const [msg, id] = NAME_WRONG[status] || [status, null];
  $('acct-error').textContent = msg || '';
  $('acct-error').hidden = !msg;
  // right under the box that is wrong, and in sight: many tapped «ادخل» again and again without seeing it
  if (msg && id && $(id)) {
    if (id === 'acct-user') $('acct-names').hidden = true; // says the same
    $(id).closest('label').after(...[$('acct-error'), id === 'acct-user' && $('acct-hint')].filter(Boolean));
    $(id).scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  for (const k of ['acct-user', 'acct-pw']) $(k)?.classList.toggle('wrong', !!msg && k === id);
}
// The people of the city whose name looks like what they typed. i, l and 1 look the same on a phone, and so do o and 0.
const loose = (v) => v.replace(/[._]/g, '').replace(/[l1]/g, 'i').replace(/0/g, 'o');
function lookAlikes(typed) {
  const u = findUsername(typed);
  if (u.length < 2) return [];
  const k = loose(u);
  const rank = (n) => (n === u ? 0 : n.startsWith(u) ? 1 : k && loose(n).startsWith(k) ? 2 : n.includes(u) ? 3 : 9);
  return residents.list.map((w) => w.data.username).filter((n) => rank(n) < 9)
    .sort((a, b) => rank(a) - rank(b) || a.length - b.length || a.localeCompare(b)).slice(0, 5);
}
const MINE = '⚠️ تأكد إنه الاسم إلك. إذا الحساب مش إلك، صاحبه بيقدر يرجّعه بكل سهولة.';
// p_new only after they saw their name once more and typed the password again
async function nameLogin(username, password, isNew, button) {
  loginError(null);
  button.disabled = true;
  try {
    let r = await rpc('login_name', { p_username: username, p_password: password, p_new: isNew });
    if (r.status === 'bad_name') { // sent as typed first, because a login name of their own may hold anything
      const found = findUsername(username);
      const spaced = /\S\s+\S/.test(username.trim());
      if (found && found !== username) r = await rpc('login_name', { p_username: found, p_password: password, p_new: false });
      // "taha matar" is a name, not a username: joined together it counts only when that person is in the city
      if (r.status === 'bad_name' || (spaced && r.known === false)) r = { status: nameProblem(username) };
    }
    if (r.status === 'ok') {
      loginPage = null;
      token = r.token;
      store.set('hartna_token', token);
      setPending(null);
      toast(isNew ? `أهلاً فيك بمدينتنا @${r.username} 🎉` : 'أهلاً فيك من جديد 🎉');
      await loadMe();
      if (isNew) {
        await refreshCity().catch(() => {});
        goToCity();
      }
      return;
    }
    if (r.status === 'new') {
      loginPage = { username: r.username, known: r.known, password };
      return renderAccount();
    }
    loginError(r.status);
  } catch (e) {
    loginError(e.message);
  }
  button.disabled = false;
}

const HELP = `<ol class="how">
    <li><b>اكتب أول حرفين من اسم المستخدم بالإنستغرام</b><span>بيطلعلك اسمك، اضغط عليه. إذا ما طلع، كمّل اكتبه كامل بالإنجليزي.</span>${NAME_HINT}</li>
    <li><b>اختار كلمة سر</b><span>كلمة جديدة لموقعنا. لا تكتب كلمة سر الإنستغرام.</span></li>
    <li><b>اضغط «ادخل»</b><span>وبتلاقي بيتك أو شقتك باسمك. المرة الجاي بنفس الاسم والكلمة.</span></li>
  </ol>
  <p class="muted">نسيت كلمة السر، أو حدا دخل باسمك؟ اضغط «نسيت كلمة السر» وبنرجّعلك حسابك بكود عالخاص.</p>`;

function renderLogin(el) {
  if (loginPage === 'forgot') return renderCode(el);
  if (loginPage) return renderNew(el);
  el.innerHTML = `<button class="ghost wide help" id="acct-help" aria-expanded="${helpOpen}" aria-controls="acct-how">❓ كيف أدخل؟</button>
    <div id="acct-how" ${helpOpen ? '' : 'hidden'}>${HELP}</div>
    <label>اسم المستخدم بالإنستغرام <input id="acct-user" placeholder="اكتب أول حرفين واختار اسمك" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" dir="ltr" /></label>
    <div id="acct-names" hidden></div>
    <label>كلمة سر للموقع <input id="acct-pw" type="password" placeholder="6 حروف أو أكثر" autocomplete="current-password" dir="auto" /></label>
    <label class="show-pw"><input id="acct-pw-show" type="checkbox" /> 👁️ أظهر كلمة السر</label>
    <p class="bad" id="acct-error" role="alert" hidden></p>
    <div id="acct-hint" hidden>${NAME_HINT}${askForName()}</div>
    <button class="gold wide" id="acct-login">ادخل</button>
    <p class="muted">أول مرة؟ اختار كلمة سر جديدة وبتدخل فوراً.</p>
    <button class="link" id="acct-forgot">نسيت كلمة السر؟</button>`;
  $('acct-help').onclick = () => {
    helpOpen = !helpOpen;
    $('acct-how').hidden = !helpOpen;
    $('acct-help').setAttribute('aria-expanded', helpOpen);
  };
  const go = () => {
    if (!$('acct-user').value.trim()) return loginError('bad_name');
    nameLogin($('acct-user').value, $('acct-pw').value, false, $('acct-login'));
  };
  $('acct-login').onclick = go;
  const names = $('acct-names');
  $('acct-user').oninput = (e) => {
    const typed = e.target.value;
    const arabic = nameProblem(typed) === 'arabic';
    loginError(null);
    const found = arabic ? [] : lookAlikes(typed);
    names.hidden = !arabic && findUsername(typed).length < 2;
    names.innerHTML = arabic ? `<p class="bad">${NAME_WRONG.arabic[0]}</p>${NAME_HINT}${askForName()}`
      : found.map((n) => `<button type="button" data-name="${esc(n)}"><bdi>@${esc(n)}</bdi><span>هاد أنا</span></button>`).join('')
        + `<p class="muted">${found.length ? 'مش بالقائمة؟' : 'اسمك لسا مش بالمدينة؟'} كمّل اكتبه كامل وبنضيفك.</p>`;
  };
  names.onclick = (e) => {
    const b = e.target.closest('[data-name]');
    if (!b) return;
    $('acct-user').value = b.dataset.name;
    loginError(null);
    names.innerHTML = `<p class="mine">${MINE}</p>`;
    $('acct-pw').focus();
  };
  $('acct-user').onkeydown = (e) => void (e.key === 'Enter' && $('acct-pw').focus()); // void: a handler that returns false stops the typing
  $('acct-pw').onkeydown = (e) => void (e.key === 'Enter' && go());
  $('acct-pw-show').onchange = (e) => ($('acct-pw').type = e.target.checked ? 'text' : 'password');
  $('acct-forgot').onclick = () => {
    const u = findUsername($('acct-user').value);
    if (!u) return loginError($('acct-user').value.trim() ? nameProblem($('acct-user').value) : 'name_first');
    // many people come here on their first visit: there is no password to forget yet
    const w = residents.list.find((r) => r.data.username === u);
    if (!w || w.data.verified !== false) return openCode('forgot');
    loginError(null);
    names.hidden = false;
    names.innerHTML = `<p class="mine">🔑 <b><bdi>@${esc(u)}</bdi></b> لسا ما إله كلمة سر، ما في شي تتذكره.<br />اختار كلمة سر جديدة، اكتبها تحت واضغط «ادخل».</p>`;
    $('acct-pw').focus();
  };
}

// The first time: their name once more, because a wrong letter would be somebody else, and the password a second time.
function renderNew(el) {
  const { username, known, password } = loginPage;
  el.innerHTML = `<p>هاد حسابك بالإنستغرام؟</p>
    <div class="code name"><bdi>@${esc(username)}</bdi></div>
    <p>${known ? 'مكانك بالمدينة محجوز باسمك 🎉' : 'رح نضيفك عالمدينة باسمك 🎉'}</p>
    <p class="mine">${MINE}</p>
    <p>كلمة السر اللي اخترتها: <b class="chosen"><bdi>${esc(password)}</bdi></b></p>
    <label>اكتبها كمان مرة عشان تحفظها <input id="acct-pw" type="text" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false" dir="auto" /></label>
    <p class="bad" id="acct-error" role="alert" hidden></p>
    <button class="gold wide" id="acct-new">أه أنا، دخّلني</button>
    <button class="ghost wide" id="acct-back">رجوع، بدي أغيّر الاسم أو كلمة السر</button>`;
  const go = () => {
    if ($('acct-pw').value !== password) {
      loginError('مش زي اللي فوق، اكتبها نفسها بالزبط.');
      return $('acct-pw').classList.add('wrong');
    }
    nameLogin(username, password, true, $('acct-new'));
  };
  $('acct-new').onclick = go;
  $('acct-pw').onkeydown = (e) => void (e.key === 'Enter' && go());
  $('acct-back').onclick = () => openCode(null);
}
function openCode(page) {
  loginPage = page;
  renderAccount();
}

// «نسيت كلمة السر» and «أثبت حسابي»: they write to us, we answer with 8 digits, and they type them here.
function renderCode(el) {
  const prove = loginPage === 'prove';
  const text = prove ? 'بدي أثبت حسابي' : 'نسيت كلمة السر';
  el.innerHTML = `<h3>${prove ? '✅ أثبت حسابي' : '🔑 نسيت كلمة السر'}</h3>
    ${prove ? '<p class="muted">هيك ما حدا بيقدر ياخد حسابك باسمك.</p>' : ''}
    <ol class="how">
      <li><b>ابعتلنا عالخاص «${text}»</b><span>من نفس حسابك بالإنستغرام.</span></li>
      <li><b>بنرد عليك بكود من 8 أرقام</b><span>ممكن ياخد كم ساعة.</span></li>
      <li><b>اكتب الكود هون</b></li>
    </ol>
    <a class="gold dm" id="acct-dm" target="_blank" rel="noopener" href="https://ig.me/m/${cityInstagram()}?text=${encodeURIComponent(text)}">📩 افتح الخاص</a>
    <input id="acct-code" aria-label="كودك" inputmode="numeric" autocomplete="one-time-code" placeholder="0000 0000" dir="ltr" />
    <p class="bad" id="acct-code-msg" role="alert" hidden></p>
    <button class="gold wide" id="acct-code-go">${prove ? 'أثبت حسابي' : 'ادخل وحط كلمة سر جديدة'}</button>
    <button class="ghost wide" id="acct-back">رجوع</button>`;
  // if Instagram opens the chat without the words already written, they can be pasted
  $('acct-dm').onclick = () => void navigator.clipboard?.writeText(text).catch(() => {});
  $('acct-code-go').onclick = useCode;
  $('acct-code').onkeydown = (e) => void (e.key === 'Enter' && useCode());
  $('acct-back').onclick = () => openCode(null);
}

function renderAccount() {
  const el = $('acct-body');
  if (!online) {
    el.innerHTML = `<p>تسجيل الدخول رح يفتح قريباً 🔒</p><p class="muted">لما يفتح، بتكتب اسمك بالإنستغرام وبتعلّق كود صغير على بوست، وبيصير إلك حساب.</p>`;
    return;
  }
  if (!me) {
    if (linkKey) {
      el.innerHTML = `<p>أهلاً فيك! حسابك جاهز 🎉</p>
        ${inApp ? '<p>وين بتحب تفتح المدينة؟</p>' : ''}
        <button class="gold" id="acct-link">${inApp ? 'كمّل هون' : 'ادخل لحسابي'}</button>
        ${inApp ? '<button class="ghost" id="acct-link-out">🌐 افتح بمتصفح جوالي</button><p class="muted" id="acct-link-help" hidden>ما فتح؟ اضغط <b>•••</b> فوق، واختار «فتح في متصفح خارجي».</p>' : ''}`;
      $('acct-link').onclick = useLink;
      // carry the unused link over to the phone's own browser, which then logs in by itself. Not every phone lets us out
      // (nothing reports back), and then Instagram's own menu opens this same page, link included.
      if (inApp)
        $('acct-link-out').onclick = () => {
          openInBrowser(`in=${linkKey}`);
          setTimeout(() => $('acct-link-help') && ($('acct-link-help').hidden = false), 1500);
        };
      return;
    }
    if (pendingLogin) {
      const code = pendingLogin.code;
      el.innerHTML = `<p>ابعتلنا هالكود عالخاص:</p>
        <div class="code">${esc(code)}</div>
        <a class="gold dm" id="acct-dm" target="_blank" rel="noopener" href="https://ig.me/m/${cityInstagram()}?text=${encodeURIComponent(code)}">📩 انسخ الكود وافتح الخاص</a>
        <p>✅ أول ما نقرأه بتدخل لحالك، بدون ما تستنى رد.</p>
        <p class="muted">ممكن ياخد كم ساعة. سكّر الصفحة عادي، وارجع افتحها من نفس المكان.</p>
        <button class="ghost wide" id="acct-cancel">ادخل باسمك وكلمة سر، بدون كود</button>`;
      // if Instagram opens the chat without the code already written, it can be pasted
      $('acct-dm').onclick = () => void navigator.clipboard?.writeText(code).catch(() => {});
      $('acct-cancel').onclick = () => {
        setPending(null);
        renderAccount();
      };
      return;
    }
    return renderLogin(el);
  }
  if (loginPage === 'prove') return renderCode(el);
  if (firstLogin && (!me.hasPassword || askPassword)) return renderFirstLogin(el);
  el.innerHTML = `
    <div class="me-head"><b>@${esc(me.username)}</b><span>ساكن رقم ${me.number}</span></div>
    <div class="money big" id="me-money"></div>
    <div class="muted" id="me-work"></div>
    <div class="me-btns">
      <button class="gold" id="me-info" aria-expanded="${infoOpen}">📋 معلوماتي</button>
      <button class="gold" id="me-clothes">👕 أواعي</button>
    </div>
    <div class="me-btns">
      <button class="ghost" id="me-player">🚶 وين لاعبي؟</button>
      <button class="ghost" id="me-home">🏠 وين بيتي؟</button>
    </div>
    ${infoOpen ? myInfo() : ''}
    ${me.proved === false ? '<button class="ghost wide" id="me-prove">✅ أثبت حسابي، عشان ما حدا ياخده</button>' : ''}
    ${OUTSIDE}`;
  updateMyMoney();
  if ($('me-prove')) $('me-prove').onclick = () => openCode('prove');
  wireOutside();
  $('me-player').onclick = showMyPlayer;
  $('me-home').onclick = showMyHome;
  $('me-info').onclick = () => {
    infoOpen = !infoOpen;
    saved = {};
    renderAccount();
  };
  $('me-clothes').onclick = openClothes;
  if (!infoOpen) return;
  $('me-save').onclick = () => act('update_profile', { p_name: $('me-name').value, p_age: Number($('me-age').value) || null }, null, () => (saved = { info: true }));
  el.querySelectorAll('[data-character], [data-skin]').forEach((b) => (b.onclick = async () => {
    if (b.getAttribute('aria-pressed') === 'true') return;
    // a name or age typed but not saved yet stays in its box
    const typed = ['me-name', 'me-age'].map((id) => [id, $(id).value]);
    if (b.dataset.skin) await act('set_skin', { p_skin: b.dataset.skin }, 'تغيّر لون بشرتك ✅');
    else await act('set_character', { p_character: b.dataset.character }, 'تغيّرت شخصيتك ✅');
    for (const [id, value] of typed) if ($(id)) $(id).value = value;
  }));
  wirePassword();
  $('me-pw-save').onclick = () => {
    const password = newPassword();
    if (password) act('set_login', { p_email: null, p_password: password }, null, () => (saved = { pw: true }));
  };
  $('me-logout').onclick = async () => {
    try {
      await rpc('logout', { p_token: token });
    } catch {}
    token = null;
    me = null;
    infoOpen = firstLogin = askPassword = false;
    loginPage = null;
    outKey = null;
    store.set('hartna_token', null);
    renderAccount();
    renderShopButtons();
    updateNote();
  };
}

// What «معلوماتي» opens: name and age, everything they own, and the password folded away.
let infoOpen = false;
let saved = {}; // which save just worked: it gets a ✓ next to its button

// A new password is typed twice, and can be shown while typing.
const PASSWORD = `<input id="me-pw" type="password" aria-label="كلمة السر" placeholder="كلمة السر (6 حروف أو أكثر)" autocomplete="new-password" />
      <input id="me-pw2" type="password" aria-label="أكّد كلمة السر" placeholder="أكّد كلمة السر" autocomplete="new-password" />
      <label class="show-pw"><input id="me-pw-show" type="checkbox" /> 👁️ أظهر كلمة السر</label>
      <p class="bad" id="me-error" role="alert" hidden></p>`;
function wirePassword() {
  $('me-pw-show').onchange = (e) => {
    for (const id of ['me-pw', 'me-pw2']) $(id).type = e.target.checked ? 'text' : 'password';
  };
  for (const id of ['me-email', 'me-pw', 'me-pw2']) $(id)?.addEventListener('input', () => formError(null));
}
// What is wrong stays written above the save button, with the box it is about marked in red.
function formError(msg, id) {
  $('me-error').textContent = msg || '';
  $('me-error').hidden = !msg;
  for (const k of ['me-email', 'me-pw', 'me-pw2']) $(k)?.classList.toggle('wrong', !!msg && k === id);
  if (msg) $('me-error').scrollIntoView({ block: 'nearest' });
}
function newPassword() {
  const password = $('me-pw').value;
  if (password.length < 6) formError('كلمة السر لازم تكون 6 حروف أو أكثر', 'me-pw');
  else if (password !== $('me-pw2').value) formError('كلمة السر والتأكيد مش زي بعض', 'me-pw2');
  else return password;
  return null;
}

// Inside Instagram: carry on in the phone's own browser. The login doesn't come along, so the browser gets a one-time key,
// made as soon as the button shows because an iPhone only lets us out directly inside a tap.
const OUTSIDE = inApp ? '<button class="ghost wide" id="me-out" disabled>🌐 افتحها بمتصفح جوالي</button><p class="muted" id="me-out-help" hidden>ما فتح؟ اضغط <b>•••</b> فوق، واختار «فتح في متصفح خارجي».</p>' : '';
const OUT_KEY_MS = 12 * 3600000; // it works for 3 days, unless a newer one was made
let outKey = null; // { key, at }
async function wireOutside() {
  if (!$('me-out')) return;
  $('me-out').onclick = () => {
    if (!outKey) return;
    const { key } = outKey;
    // Instagram's own menu opens the address of this page, so the key has to be in it too
    history.replaceState(null, '', `${location.pathname}#in=${key}`);
    openInBrowser(`in=${key}${guideSeen() ? `&${GUIDED}=1` : ''}`);
    setTimeout(() => $('me-out-help') && ($('me-out-help').hidden = false), 1500);
  };
  try {
    if (!outKey || Date.now() - outKey.at > OUT_KEY_MS) outKey = { key: await rpc('my_login_key', { p_token: token }), at: Date.now() };
    if ($('me-out')) $('me-out').disabled = false;
  } catch {}
}

// Right after getting in by link or code: a password (and an email if they like), then off to the city.
let firstLogin = false;
function goToCity() {
  firstLogin = askPassword = false;
  renderAccount();
  closePanels();
  setMode('orbit');
  controls.autoRotate = true;
  startGuide();
}
function renderFirstLogin(el) {
  el.innerHTML = `<p>أهلاً فيك <b><bdi>@${esc(me.username)}</bdi></b> 🎉</p>
    <p class="muted">${me.hasPassword ? 'اختار كلمة سر جديدة، والقديمة بتروح.' : 'حط كلمة سر عشان تدخل من أي جهاز.'}</p>
    <label>إيميلك، أو أي اسم بدك تدخل فيه (اختياري) <input id="me-email" maxlength="254" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" dir="auto" value="${esc(me.email || '')}" /></label>
    ${PASSWORD}
    <button class="gold" id="me-pw-save">حفظ</button>
    <button class="ghost" id="me-city">بعدين، خدني عالمدينة</button>
    ${OUTSIDE}`;
  wirePassword();
  wireOutside();
  $('me-city').onclick = goToCity;
  $('me-pw-save').onclick = async () => {
    formError(null);
    const email = $('me-email').value;
    const password = newPassword();
    if (!password) return;
    $('me-pw-save').disabled = true;
    $('me-pw-save').textContent = 'عم نحفظ…';
    try {
      me = await rpc('set_login', { p_token: token, p_email: email, p_password: password });
    } catch (e) {
      $('me-pw-save').disabled = false;
      $('me-pw-save').textContent = 'حفظ';
      const about = { 'name too long': 'me-email', 'email taken': 'me-email', 'password too short': 'me-pw' }[e.raw];
      return formError(e.raw === 'not logged in' ? 'هالصفحة طلعت من حسابك لأنك فتحته بمكان ثاني. ارجع ادخل كمان مرة.' : `ما انحفظ: ${e.message}`, about);
    }
    el.innerHTML = `<p class="ok">✓ انحفظت كلمة السر</p>
      ${me.email ? `<p class="ok">✓ انحفظ اسم الدخول <bdi>${esc(me.email)}</bdi></p>` : ''}
      <p class="muted">المرة الجاي بتدخل باسمك بالإنستغرام${me.email ? ' أو باسم الدخول' : ''} مع كلمة السر.</p>
      <button class="gold" id="me-city">🏙️ روح عالمدينة وشوفها</button>
      ${OUTSIDE}`;
    $('me-city').onclick = goToCity;
    wireOutside();
  };
}
function myInfo() {
  const owned = new Map(); // the same thing twice is one line with a count
  for (const a of me.assets) {
    const label = SHOP_LABEL(a.type, a.ref);
    owned.set(label, (owned.get(label) || 0) + 1);
  }
  const wealth = wealthOf(meNow(), mallState?.apartmentPrice);
  const mine = SKINS.find((s) => s.key === me.skin)?.color || inCity(me.username)?.skin;
  const pick = (key, label) => `<button class="ghost" data-character="${key}" aria-pressed="${(me.character || 'boy') === key}">${label}</button>`;
  return `<div class="me-info">
    <h3 id="me-char">شخصيتي</h3>
    <div class="me-btns" role="group" aria-labelledby="me-char">${pick('boy', '👦 ولد')}${pick('girl', '👧 بنت')}</div>
    <h3 id="me-skin">لون البشرة (مجاني)</h3>
    <div class="skins" role="group" aria-labelledby="me-skin">${SKINS.map((s) => `<button data-skin="${s.key}" aria-label="${s.ar}" title="${s.ar}" aria-pressed="${s.color === mine}" style="background:${s.color}"></button>`).join('')}</div>
    <label>الاسم <input id="me-name" value="${esc(me.name || '')}" maxlength="40" /></label>
    <label>العمر (اختياري) <input id="me-age" type="number" min="5" max="120" value="${esc(me.age || '')}" /></label>
    <button class="gold sm" id="me-save">حفظ</button>${saved.info ? '<span class="ok">✓ انحفظت معلوماتك</span>' : ''}
    <h3>شو بملك</h3>
    <div class="rule"><span>📱 موبايل</span></div>
    ${[...owned].map(([label, n]) => `<div class="rule"><span>${label}</span>${n > 1 ? `<b>×${n}</b>` : ''}</div>`).join('')}
    <div class="rule"><span>ثروتي كلها</span><b>${fmt(wealth)} ${CURRENCY.emoji}</b></div>
    <details ${saved.pw ? 'open' : ''}><summary>🔑 ${me.hasPassword ? 'غيّر كلمة السر' : 'حط كلمة سر'}</summary>
      ${PASSWORD}
      <button class="gold sm" id="me-pw-save">حفظ كلمة السر</button>${saved.pw ? '<span class="ok">✓ انحفظت كلمة السر</span>' : ''}</details>
    <button class="ghost" id="me-logout">تسجيل خروج</button>
  </div>`;
}

// ---- The short guide on the first visit to the account --------------------------------------------------------
const guideKey = () => `hartna_guide_${me.username}`;
const guideSeen = () => !!me && store.get(guideKey()) === '1';
const arrivedGuided = params.has(GUIDED); // seen in Instagram's browser, before coming over to this one
const guide = new Guide($('guide'), {
  show: (card) => {
    if (card === 'house') {
      lightHouse(myself());
      // close enough to read the name over it, and no light on top of the name
      const h = myself().home;
      beam.visible = shell.visible = false;
      camera.position.set(h.x + 11, h.top + 9, h.z + 11);
      controls.target.y = lookNow.y = h.top - (camera.aspect < 1 ? 3 : 0.5);
    }
    else if (card === 'apartment') lightApartment(myself(), Number(guide.home.ref));
    else if (card === 'money') {
      showHome(null);
      followed = myself();
      walkFromHome(followed);
      setMode('follow');
      camera.position.copy(followed.pos).addScaledVector(followed.dir, -6).add(new THREE.Vector3(0, 5, 0));
      lookNow.set(followed.pos.x, 1.6, followed.pos.z);
      noteClosed = true; // the note on entering says the same
      updateNote();
    } else {
      setMode('orbit');
      if (bazaar) lookAtPlace('bazaar-in');
    }
  },
  done: () => {
    store.set(guideKey(), '1');
    showHome(null);
    camera.position.set(120, 85, 140);
    lookNow.set(0, 10, 0);
    setMode('orbit');
    controls.autoRotate = true;
  },
});
// their character comes out by their door, on an open street: in the souq a tent pole may stand before the camera
function walkFromHome(w) {
  const from = guide.home?.type === 'house' ? w.home : { x: 0, z: 0 }; // from an apartment: the square, away from the awnings by the mall
  const away = (n) => Math.hypot(graph[n].p.x - from.x, graph[n].p.y - from.z);
  const inWalls = (n) => Math.abs(graph[n].p.x) < R && Math.abs(graph[n].p.y) < R;
  const nearest = (list) => list.filter(inWalls).sort((a, b) => away(a) - away(b))[0];
  const start = nearest(graph.map((_, n) => n));
  Object.assign(w, { from: start, to: nearest(graph[start].n), t: 0.3, pause: 0 });
  residents.update(0, camera);
}
async function startGuide() {
  if (!me || guide.isOpen) return;
  if (arrivedGuided) store.set(guideKey(), '1');
  if (guideSeen() || params.get('mode') || reels) return;
  // the password page comes first; its button, or closing it, leads here
  if (firstLogin && (!me.hasPassword || askPassword) && $('acct').classList.contains('show')) return;
  if (!myself()) await refreshCity().catch(() => {}); // joined a moment ago
  const w = myself();
  if (!w || guide.isOpen) return;
  const flat = w.data.assets.find((a) => a.type === 'apartment');
  closePanels();
  guide.open(w.home ? { type: 'house' } : flat && mall ? { type: 'apartment', ref: flat.ref } : null);
}

// me, with the time the balance was read: it keeps growing on the page while my character works
const meNow = () => ({ ...me, balanceAt: new Date((me._at ||= Date.now())).toISOString() });
function updateMyMoney() {
  if (!me || !$('me-money')) return;
  $('me-money').textContent = `${CURRENCY.emoji} ${fmt(moneyNow(meNow()))} ${CURRENCY.ar}`;
  const work = workNow(me);
  $('me-work').textContent = work ? `🚶 لاعبك عم يشتغل لحد ${clockTime(work.until)}، ${fmt(me.income)} ${CURRENCY.emoji} بالساعة` : `😴 لاعبك نايم بالبيت، ودوامه بيبلّش ${clockTime(nextShift(me))}`;
}
setInterval(updateMyMoney, 1000);

// ---- Visiting: opening the city sends my character out to work for a few more hours -------------------------
let visitedAt = 0;
let wokeUp = false; // this visit got my character out of bed
async function visit() {
  me = await rpc('visit', { p_token: token });
  visitedAt = Date.now();
  noteClosed = false;
  const w = myself();
  wokeUp = !!w?.asleep;
  if (w) w.data.workUntil = me.workUntil; // gets up and walks now, not at the next refresh
  updateNote();
}
const clockTime = (t) => new Date(t).toLocaleTimeString('ar-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
// a phone keeps the page open in the background: coming back to it is a visit too
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !me || Date.now() - visitedAt < 60000) return;
  await visit().catch(() => {});
  updateMyMoney();
});

// The note on entering the city. It comes back by itself when my character stops while the page is open.
let noteClosed = false;
let noteState = null;
function updateNote() {
  const work = me && workNow(me);
  const state = me ? (work ? 'work' : 'stopped') : 'guest';
  if (state === 'stopped' && noteState === 'work') noteClosed = false;
  noteState = state;
  $('note').hidden = !online || noteClosed;
  $('note-title').textContent = { work: `🚶 لاعبك ${wokeUp ? 'صحي و' : ''}طلع يشتغل لحد ${clockTime(work?.until)}`, stopped: '😴 لاعبك رجع عالبيت ونام', guest: '😴 لاعبك بينام إذا ما فتت' }[state];
  $('note-text').textContent = {
    work: `كل ما تفوت المدينة بيشتغل ${OVERTIME_HOURS} ساعات زيادة. خليك متفاعل وفوت أول بأول، عشان يضل يجمعلك مصاري.`,
    stopped: `وهو نايم ما بيجمع مصاري. رجّعه عالشغل، وبيجمعلك مصاري ${OVERTIME_HOURS} ساعات كمان.`,
    guest: `سجّل دخول، وكل ما تفوت المدينة بيتمشى وبيجمعلك مصاري ${OVERTIME_HOURS} ساعات زيادة.`,
  }[state];
  $('note-go').hidden = state === 'work';
  $('note-help').hidden = !!me;
  $('note-go').textContent = me ? '🚶 رجّعه عالشغل' : '👤 ادخل حسابي';
}
$('note-close').onclick = () => {
  noteClosed = true;
  updateNote();
};
$('note-go').onclick = () => (me ? visit().then(updateMyMoney).catch((e) => toast(e.message, true)) : openAccount());
$('note-help').onclick = () => {
  helpOpen = true;
  if (typeof loginPage !== 'object') loginPage = null;
  openAccount();
  renderAccount();
};
setInterval(() => noteState && updateNote(), 5000);

async function pollLogin() {
  if (pollLogin.running) return;
  pollLogin.running = true;
  let first = true;
  while (pendingLogin) {
    if (!first) await new Promise((r) => setTimeout(r, 60000));
    first = false;
    if (!pendingLogin) break;
    try {
      const r = await rpc('check_code', { p_username: pendingLogin.username, p_code: pendingLogin.code, ...(pendingLogin.secret && { p_secret: pendingLogin.secret }) });
      if (r.status === 'ok') {
        token = r.token;
        store.set('hartna_token', token);
        setPending(null);
        toast('أهلاً فيك بمدينتنا 🎉');
        firstLogin = true;
        await loadMe();
        refreshCity();
        break;
      }
      if (r.status === 'expired') {
        if (!pendingLogin) break; // logged in by link meanwhile
        setPending(null);
        toast('الكود خلص وقته. ادخل باسمك وكلمة سر', true);
        renderAccount();
        break;
      }
    } catch {}
  }
  pollLogin.running = false;
}
if (online && pendingLogin && !token) pollLogin();

const cityInstagram = () => INSTAGRAM;

// shop buttons (buy / wear) appear when logged in
function renderShopButtons() {
  document.querySelectorAll('[data-buy]').forEach((b) => {
    const item = SHOP.find((i) => i.key === b.dataset.buy);
    const owned = item?.once && me?.assets.some((a) => a.type === item.key);
    b.hidden = !me;
    b.disabled = !!owned;
    b.textContent = owned ? 'عندك ✅' : 'اشتري';
  });
  $('shop-login').hidden = !online || !!me;
  updateGift();
  renderFurniture();
  renderMall();
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-buy]');
  if (b && me) act('buy', { p_type: b.dataset.buy, p_ref: null }, 'مبروك 🎉');
});
$('btn-acct').onclick = () => {
  closePanels('acct');
  $('acct').classList.toggle('show');
};
$('acct-close').onclick = () => {
  $('acct').classList.remove('show');
  startGuide();
};
$('shop-login').onclick = () => {
  $('shop').classList.remove('show');
  $('acct').classList.add('show');
};

keepInstalledCopyFresh();
addEventListener('beforeinstallprompt', (e) => e.preventDefault()); // no install banner from Chrome either
if ('serviceWorker' in navigator && import.meta.env.PROD && !PREVIEW) navigator.serviceWorker.register('./sw.js').catch(() => {});

// admin tools (only in admin mode)
if (isAdmin && online) {
  const box = $('admin-tools');
  box.hidden = false;
  box.innerHTML = `<h3>🛠️ أدمن</h3>
    <input id="ad-pw" type="password" placeholder="كلمة سر الأدمن" />
    <input id="ad-user" placeholder="@username" dir="ltr" />
    <input id="ad-name" placeholder="الاسم (اختياري)" />
    <div class="chips"><button class="ghost" id="ad-add">ضيف ساكن</button><button class="ghost" id="ad-verify">وافق على دخوله</button><button class="ghost" id="ad-give">أعطيه مصاري</button><button class="ghost" id="ad-mention">📣 عمل منشن بالستوري (+${MENTION_REWARD})</button><button class="ghost" id="ad-take">اخصم مصاري (غرامة/ضريبة)</button></div>`;
  $('ad-pw').value = sessionStorage.getItem('hartna_admin_pw') || '';
  const pw = () => {
    sessionStorage.setItem('hartna_admin_pw', $('ad-pw').value);
    return $('ad-pw').value;
  };
  const run = async (fn, args, msg) => {
    try {
      await rpc(fn, { p_password: pw(), p_username: $('ad-user').value, ...args });
      toast(msg);
      refreshCity();
    } catch (e) {
      toast(e.message, true);
    }
  };
  $('ad-add').onclick = () => run('admin_add', { p_name: $('ad-name').value || null }, 'انضاف ✅');
  $('ad-verify').onclick = () => run('admin_verify', {}, 'تمت الموافقة ✅');
  $('ad-give').onclick = () => {
    const n = Number(prompt('قديش؟', '1000'));
    if (n) run('admin_give', { p_amount: n }, 'انبعتت المصاري ✅');
  };
  $('ad-mention').onclick = () => run('admin_mention', {}, `انضافله ${MENTION_REWARD} ${CURRENCY.emoji} على المنشن 📣`);
  $('ad-take').onclick = () => {
    const n = Math.abs(Number(prompt('قديش بدك تخصم؟', '100')));
    if (n) run('admin_give', { p_amount: -n }, `انخصم ${fmt(n)} ${CURRENCY.emoji}`);
  };
}

// ---- Boot ---------------------------------------------------------------------------------------------
(async () => {
  try {
    await Promise.race([document.fonts.load('700 44px Cairo'), new Promise((r) => setTimeout(r, 2500))]);
  } catch {}
  try {
    await refreshCity();
  } catch (e) {
    console.error(e);
  }
  if (params.get('mode')) setMode(params.get('mode'));
  if (PREVIEW) {
    // the preview is about the match: start in front of the stadium's gate
    manualTime = night = nightTarget = 0; // by day one sees more; the button for the night is there too
    applyTime(0);
    live.ready.catch(() => {}).then(() => {
      startWalk();
      walkTo(stadium.door);
      toast('امشي لقدّام وفوت من بوابة الملعب، واطلع الدرج واقعد 🪑', false, 9000);
    });
  }
  $('loading').classList.add('done');
  matchday.start();
  window.hartna = { renderer, matchday, watch, takeSeat, get home() { return home; }, stadium, mosque, hospital, university, worksite, animals, walker, live, get ground() { return theGround(); }, scene, camera, controls, residents, minaret, setMode, setNight: (t) => { manualTime = night = nightTarget = t; applyTime(t); }, setFollowers: (n) => minaret.setFollowers(n), get city() { return city; } };
  frame();
  loadMe().then(() => {
    // came from the DM link, or came back while waiting: show the account box right away
    if (online && !me && (linkKey || pendingLogin) && !$('acct').classList.contains('show')) $('btn-acct').click();
    if (online && !me && linkKey && handedOver) useLink();
  });
  if (online) setInterval(() => refreshCity().catch(() => {}), 20000);
})();
