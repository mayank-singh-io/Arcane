import * as THREE from 'three';

// Riftbound — Stage 1 (anime / dark fantasy style).
// Toon shading with ink outlines, a moonlit forest, one hero and one enemy type.
// Built for integrated graphics: two real lights, faked glows, instanced scenery and particles.

const $ = (id) => document.getElementById(id);
const { clamp, lerp } = THREE.MathUtils;
const TAU = Math.PI * 2;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const angleDamp = (a, b, k, dt) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * (1 - Math.exp(-k * dt));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => t * t * (3 - 2 * t);
function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const rand = seeded(20261214);

const tmpV = new THREE.Vector3();
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const moveVec = new THREE.Vector3();
const tmpC = new THREE.Color();
const dummy = new THREE.Object3D();

// ---------- Look & lighting (tweak these to adjust the mood) ----------
const LOOK = {
  fog: 0x141c33, fogDensity: 0.022,
  skyTop: 0x060a17, skyMid: 0x111a33, skyHorizon: 0x1b2442,
  hemiSky: 0x5a6fa8, hemiGround: 0x0d0f18, hemi: 2.4,
  moon: 0x9fb3ff, moonI: 2.8,
  rim: 0x6f8cff, rimI: 3.0,
  exposure: 1.2,
  cyan: 0x7fe7ff, magenta: 0xff4f9a, ember: 0xffa03a,
};

// ---------- Game flags ----------
let playing = false;
let paused = false;
let pointerLocked = false;
let hitstop = 0;
let elapsed = 0;

// ---------- Save data (stored in this browser only) ----------
const SAVE_KEY = 'riftbound-save-v1';
const save = { scrap: 0, bestCombo: 0, quality: 'auto' };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { /* storage unavailable */ }
function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }

// ---------- Device mode ----------
let touchMode = window.matchMedia('(pointer: coarse)').matches;
function setTouchMode(on) {
  touchMode = on;
  document.body.classList.toggle('touch', on);
  if (on && playing) $('touch-ui').classList.remove('hidden');
}
setTouchMode(touchMode);
window.addEventListener('touchstart', () => { if (!touchMode) setTouchMode(true); }, { passive: true });

// ---------- Renderer & quality ----------
const canvas = $('game');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !touchMode, powerPreference: 'default', stencil: false });
} catch (err) {
  $('start-btn').disabled = true;
  $('save-line').textContent = 'This browser could not start 3D graphics (WebGL). Try updating it or turning on hardware acceleration.';
  throw err;
}
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = LOOK.exposure;

const QUALITY_ORDER = ['low', 'medium', 'high'];
const PIXEL_CAP = { low: 0.6, medium: 1, high: 1.5 };
if (save.quality !== 'auto' && !PIXEL_CAP[save.quality]) save.quality = 'auto';
let qualityLevel = save.quality !== 'auto' ? save.quality : (touchMode ? 'medium' : 'high');

// ---------- Materials: toon shading + ink outlines ----------
const GRAD = (() => {
  const t = new THREE.DataTexture(new Uint8Array([45, 115, 200, 255]), 4, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
})();
const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: GRAD, ...extra });
const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x07060c, side: THREE.BackSide });
function outline(mesh, s = 1.06) {
  const o = new THREE.Mesh(mesh.geometry, OUTLINE);
  o.scale.setScalar(s);
  mesh.add(o);
  return mesh;
}
const glowMat = (color, opacity = 1, additive = false) => new THREE.MeshBasicMaterial({
  color, transparent: additive || opacity < 1, opacity,
  blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !(additive || opacity < 1),
});

// ---------- Scene ----------
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(LOOK.fog, LOOK.fogDensity);
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 450);

const MOON_DIR = new THREE.Vector3(-0.5, 0.55, -0.67).normalize();
scene.add(new THREE.HemisphereLight(LOOK.hemiSky, LOOK.hemiGround, LOOK.hemi));
const moonLight = new THREE.DirectionalLight(LOOK.moon, LOOK.moonI);
moonLight.position.copy(MOON_DIR).multiplyScalar(100);
scene.add(moonLight);
const rimLight = new THREE.DirectionalLight(LOOK.rim, LOOK.rimI);
rimLight.position.set(60, 35, 70);
scene.add(rimLight);

// Sky dome with gradient, stars and a moon (follows the camera).
const sky = (() => {
  const geo = new THREE.SphereGeometry(400, 24, 12);
  const top = new THREE.Color(LOOK.skyTop), mid = new THREE.Color(LOOK.skyMid), hor = new THREE.Color(LOOK.skyHorizon);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 400;
    if (y < 0) tmpC.copy(hor);
    else if (y < 0.2) tmpC.copy(hor).lerp(mid, y / 0.2);
    else tmpC.copy(mid).lerp(top, (y - 0.2) / 0.8);
    cols.set([tmpC.r, tmpC.g, tmpC.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  mesh.renderOrder = -2;
  const starPos = [];
  for (let i = 0; i < 700; i++) {
    const a = rand() * TAU, y = 0.12 + rand() * 0.88, r = Math.sqrt(1 - y * y);
    starPos.push(Math.cos(a) * r * 380, y * 380, Math.sin(a) * r * 380);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe6ff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, depthWrite: false }));
  stars.renderOrder = -1;
  mesh.add(stars);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(18, 24, 16), new THREE.MeshBasicMaterial({ color: 0xdfe6ff, fog: false }));
  moon.position.copy(MOON_DIR).multiplyScalar(330);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(36, 24, 16), new THREE.MeshBasicMaterial({ color: 0x9fb3ff, fog: false, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.position.copy(moon.position);
  mesh.add(moon, halo);
  scene.add(mesh);
  return mesh;
})();

// ---------- Terrain ----------
const PLAY_RADIUS = 60;
function heightAt(x, z) {
  const r = Math.hypot(x, z);
  const rolling = Math.sin(x * 0.09) * Math.cos(z * 0.08) * 1.4 + Math.sin(x * 0.035 + z * 0.05) * 1.8;
  return rolling * smoothstep(22, 50, r) + smoothstep(56, 84, r) * 16;
}
{
  let geo = new THREE.PlaneGeometry(240, 240, 96, 96);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
  geo = geo.toNonIndexed();
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const greens = [0x2c3d33, 0x30433a, 0x283a30, 0x34483c].map((h) => new THREE.Color(h));
  const rocky = [0x3e4452, 0x464d5c].map((h) => new THREE.Color(h));
  const path = new THREE.Color(0x4a4f5e);
  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const r = Math.hypot(cx, cz);
    let col = greens[Math.floor(rand() * greens.length)];
    if (cy > 6.5) col = rocky[Math.floor(rand() * rocky.length)];
    else if (r > 10.8 && r < 12.6) col = path;
    for (let k = 0; k < 3; k++) colors.set([col.r, col.g, col.b], (i + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  scene.add(new THREE.Mesh(geo, toon(0xffffff, { vertexColors: true })));
}

// ---------- Collision helpers ----------
const colliders = [];
function isFree(x, z, r) {
  for (const c of colliders) if (Math.hypot(x - c.x, z - c.z) < c.r + r) return false;
  return true;
}
function pushOut(pos, r) {
  for (const c of colliders) {
    const dx = pos.x - c.x, dz = pos.z - c.z;
    const d = Math.hypot(dx, dz), min = c.r + r;
    if (d < min && d > 0.0001) { pos.x = c.x + (dx / d) * min; pos.z = c.z + (dz / d) * min; }
  }
  const d = Math.hypot(pos.x, pos.z);
  if (d > PLAY_RADIUS) { pos.x *= PLAY_RADIUS / d; pos.z *= PLAY_RADIUS / d; }
}

// ---------- Plaza and rift crystal ----------
const runeGlow = glowMat(LOOK.cyan);
const stoneMat = toon(0x5a5e6e);
const stoneDark = toon(0x3a3f4e);
const metalMat = toon(0x4a5568);
function addOutlined(geo, mat, x, y, z, parent = scene, s = 1.05) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  outline(m, s);
  return m;
}
{
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(10.5, 10), toon(0x3a3f4e));
  plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.05; scene.add(plaza);
  const border = new THREE.Mesh(new THREE.RingGeometry(10.5, 11.2, 10), toon(0x2c303c));
  border.rotation.x = -Math.PI / 2; border.position.y = 0.06; scene.add(border);
  const inner = new THREE.Mesh(new THREE.RingGeometry(3.4, 3.8, 10), runeGlow);
  inner.rotation.x = -Math.PI / 2; inner.position.y = 0.07; scene.add(inner);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    const x = Math.cos(a) * 9.6, z = Math.sin(a) * 9.6;
    addOutlined(new THREE.BoxGeometry(0.32, 2.2, 0.32), toon(0x2c303c), x, 1.1, z);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 0.5), runeGlow);
    lamp.position.set(x, 2.3, z); scene.add(lamp);
    const lampGlow = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), glowMat(LOOK.cyan, 0.12, true));
    lampGlow.position.set(x, 2.3, z); scene.add(lampGlow);
    colliders.push({ x, z, r: 0.4 });
  }
  addOutlined(new THREE.CylinderGeometry(1.5, 1.9, 0.9, 6), stoneMat, 0, 0.45, 0);
  colliders.push({ x: 0, z: 0, r: 2.0 });
}
const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), glowMat(LOOK.magenta));
crystal.position.y = 3.0; crystal.scale.set(0.8, 1.4, 0.8); scene.add(crystal);
const crystalAura = new THREE.Mesh(new THREE.SphereGeometry(1.9, 16, 12), glowMat(LOOK.magenta, 0.16, true));
crystalAura.position.y = 3.0; scene.add(crystalAura);
const crystalLight = new THREE.PointLight(LOOK.magenta, 30, 16, 2);
crystalLight.position.set(0, 3, 0); scene.add(crystalLight);
const crystalShards = new THREE.Group();
crystalShards.position.y = 3.0; scene.add(crystalShards);
for (let i = 0; i < 3; i++) {
  const s = new THREE.Mesh(new THREE.TetrahedronGeometry(0.28, 0), crystal.material);
  const a = (i / 3) * TAU;
  s.position.set(Math.cos(a) * 1.9, 0, Math.sin(a) * 1.9);
  crystalShards.add(s);
}

// ---------- Trees (instanced, with instanced outlines) ----------
{
  const count = 64;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 1.7, 7); trunkGeo.translate(0, 0.85, 0);
  const crownGeo = new THREE.IcosahedronGeometry(1.45, 1);
  const trunks = new THREE.InstancedMesh(trunkGeo, toon(0x2a1f1c), count);
  const trunkOl = new THREE.InstancedMesh(trunkGeo, OUTLINE, count);
  const crowns = new THREE.InstancedMesh(crownGeo, toon(0xffffff), count * 2);
  const crownOl = new THREE.InstancedMesh(crownGeo, OUTLINE, count * 2);
  const greens = [0x263a35, 0x2f4a3f, 0x2a4038, 0x335044].map((h) => new THREE.Color(h));
  const spirit = new THREE.Color(0x3a2d5a);
  let placed = 0, tries = 0;
  const setPair = (meshA, meshB, idx, x, y, z, sx, sy, sz, rx, ry, rz) => {
    dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
    meshA.setMatrixAt(idx, dummy.matrix);
    dummy.scale.set(sx * 1.06, sy * 1.06, sz * 1.06); dummy.updateMatrix();
    meshB.setMatrixAt(idx, dummy.matrix);
  };
  while (placed < count && tries < 3000) {
    tries++;
    const a = rand() * TAU, r = 15 + rand() * 50;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const s = 0.8 + rand() * 0.6;
    if (!isFree(x, z, 1.8 * s)) continue;
    const y = heightAt(x, z) - 0.1;
    colliders.push({ x, z, r: 0.55 * s });
    setPair(trunks, trunkOl, placed, x, y, z, s, s, s, 0, rand() * TAU, 0);
    const col = rand() < 0.08 ? spirit : greens[Math.floor(rand() * greens.length)];
    setPair(crowns, crownOl, placed * 2, x, y + 2.4 * s, z, 1.15 * s, s, 1.15 * s, rand(), rand() * TAU, rand());
    crowns.setColorAt(placed * 2, col);
    setPair(crowns, crownOl, placed * 2 + 1, x + (rand() - 0.5) * 0.6 * s, y + 3.5 * s, z + (rand() - 0.5) * 0.6 * s, 0.78 * s, 0.78 * s, 0.78 * s, rand(), rand() * TAU, rand());
    crowns.setColorAt(placed * 2 + 1, tmpC.copy(col).offsetHSL(0, 0, 0.03));
    placed++;
  }
  trunks.count = trunkOl.count = placed;
  crowns.count = crownOl.count = placed * 2;
  scene.add(trunks, trunkOl, crowns, crownOl);
}

// ---------- Rocks (instanced, outlined) ----------
{
  const count = 34;
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const rocks = new THREE.InstancedMesh(geo, toon(0xffffff), count);
  const rocksOl = new THREE.InstancedMesh(geo, OUTLINE, count);
  const greys = [0x4a5060, 0x545a6a, 0x40465a].map((h) => new THREE.Color(h));
  let placed = 0, tries = 0;
  while (placed < count && tries < 2000) {
    tries++;
    const a = rand() * TAU, r = 13 + rand() * 50;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const sx = 0.7 + rand() * 1.3;
    if (!isFree(x, z, sx + 0.8)) continue;
    colliders.push({ x, z, r: sx * 0.85 });
    const sy = 0.5 + rand() * 0.7, sz = sx * (0.8 + rand() * 0.4);
    dummy.position.set(x, heightAt(x, z) + 0.15, z);
    dummy.rotation.set(rand(), rand() * TAU, rand());
    dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
    rocks.setMatrixAt(placed, dummy.matrix);
    dummy.scale.set(sx * 1.05, sy * 1.05, sz * 1.05); dummy.updateMatrix();
    rocksOl.setMatrixAt(placed, dummy.matrix);
    rocks.setColorAt(placed, greys[Math.floor(rand() * greys.length)]);
    placed++;
  }
  rocks.count = rocksOl.count = placed;
  scene.add(rocks, rocksOl);
}

// ---------- Ruins: pillars with glowing runes, fallen panels ----------
for (let i = 0; i < 9; i++) {
  let x = 0, z = 0, ok = false;
  for (let t = 0; t < 60 && !ok; t++) {
    const a = rand() * TAU, r = 18 + rand() * 36;
    x = Math.cos(a) * r; z = Math.sin(a) * r; ok = isFree(x, z, 2.5);
  }
  if (!ok) continue;
  const h = 2 + rand() * 3.5;
  const g = new THREE.Group();
  g.position.set(x, heightAt(x, z), z); g.rotation.y = rand() * TAU; scene.add(g);
  addOutlined(new THREE.BoxGeometry(1.8, 0.4, 1.8), stoneDark, 0, 0.2, 0, g);
  addOutlined(new THREE.BoxGeometry(1.3, h, 1.3), stoneMat, 0, h / 2, 0, g, 1.04);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.16, 1.34), runeGlow); strip.position.y = h * 0.55; g.add(strip);
  const halo = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 1.6), glowMat(LOOK.cyan, 0.1, true)); halo.position.y = h * 0.55; g.add(halo);
  const broken = addOutlined(new THREE.BoxGeometry(1.1, 0.6, 1.1), stoneMat, 0.1, h + 0.2, 0, g);
  broken.rotation.set(0.2, 0.4, 0.35);
  colliders.push({ x, z, r: 1.05 });
}
for (let i = 0; i < 6; i++) {
  let x = 0, z = 0, ok = false;
  for (let t = 0; t < 60 && !ok; t++) {
    const a = rand() * TAU, r = 16 + rand() * 40;
    x = Math.cos(a) * r; z = Math.sin(a) * r; ok = isFree(x, z, 2.6);
  }
  if (!ok) continue;
  const g = new THREE.Group();
  g.position.set(x, heightAt(x, z) + 0.35, z);
  g.rotation.set((rand() - 0.5) * 0.5, rand() * TAU, (rand() - 0.5) * 0.6);
  scene.add(g);
  addOutlined(new THREE.BoxGeometry(2.8, 0.26, 1.7), metalMat, 0, 0, 0, g, 1.04);
  const seam = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 0.12), runeGlow); seam.position.y = 0.15; g.add(seam);
  colliders.push({ x, z, r: 1.4 });
}

// ---------- Grass (hidden on Low) and glowing flowers ----------
const grass = (() => {
  const count = 800;
  const geo = new THREE.ConeGeometry(0.09, 0.55, 3); geo.translate(0, 0.27, 0);
  const mesh = new THREE.InstancedMesh(geo, toon(0xffffff), count);
  const shades = [0x2f4a3f, 0x355244, 0x2a4238, 0x3b5a4a].map((h) => new THREE.Color(h));
  for (let i = 0; i < count; i++) {
    let x, z;
    do { const a = rand() * TAU, r = 3 + rand() * 58; x = Math.cos(a) * r; z = Math.sin(a) * r; } while (Math.hypot(x, z) < 11.4);
    dummy.position.set(x, heightAt(x, z), z);
    dummy.rotation.set((rand() - 0.5) * 0.4, rand() * TAU, (rand() - 0.5) * 0.4);
    dummy.scale.setScalar(0.7 + rand() * 0.8);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, shades[Math.floor(rand() * shades.length)]);
  }
  scene.add(mesh);
  return mesh;
})();
{
  const count = 70;
  const flowers = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.13, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), count);
  const cols = [0x7fe7ff, 0xb18bff, 0x9fffd8].map((h) => new THREE.Color(h));
  for (let i = 0; i < count; i++) {
    let x, z;
    do { const a = rand() * TAU, r = 12 + rand() * 48; x = Math.cos(a) * r; z = Math.sin(a) * r; } while (!isFree(x, z, 0.5));
    dummy.position.set(x, heightAt(x, z) + 0.25, z);
    dummy.rotation.set(0, rand() * TAU, 0);
    dummy.scale.set(1, 1.4, 1);
    dummy.updateMatrix();
    flowers.setMatrixAt(i, dummy.matrix);
    flowers.setColorAt(i, cols[i % cols.length]);
  }
  scene.add(flowers);
}

// ---------- Fireflies (drift around the player) ----------
const FIREFLY_COUNT = 90;
const fireflies = (() => {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(FIREFLY_COUNT * 3);
  for (let i = 0; i < FIREFLY_COUNT; i++) {
    pos[i * 3] = (rand() - 0.5) * 44; pos[i * 3 + 1] = 0.5 + rand() * 3; pos[i * 3 + 2] = (rand() - 0.5) * 44;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x9fffd8, size: 0.16, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  pts.frustumCulled = false;
  scene.add(pts);
  return pts;
})();

// ---------- Blob shadows ----------
const shadowGeo = new THREE.CircleGeometry(1, 16); shadowGeo.rotateX(-Math.PI / 2);
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false });
function makeShadow(r) {
  const m = new THREE.Mesh(shadowGeo, shadowMat);
  m.scale.setScalar(r); m.renderOrder = 1; scene.add(m);
  return m;
}

// ---------- Particles: one instanced, additive mesh for every spark ----------
const MAX_P = 420;
const pMesh = new THREE.InstancedMesh(
  new THREE.TetrahedronGeometry(1, 0),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  MAX_P,
);
pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
pMesh.frustumCulled = false;
const particles = [];
dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(0); dummy.updateMatrix();
for (let i = 0; i < MAX_P; i++) {
  particles.push({ life: 0, max: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3(), size: 0.1, grav: 0, drag: 2, rx: 0, ry: 0, spin: 0 });
  pMesh.setMatrixAt(i, dummy.matrix);
  pMesh.setColorAt(i, tmpC.set(0xffffff));
}
scene.add(pMesh);
let pCursor = 0;

function emit(pos, color, count, o = {}) {
  const speed = o.speed ?? 6, up = o.up ?? 2, life = o.life ?? 0.5, size = o.size ?? 0.1, grav = o.grav ?? 14, drag = o.drag ?? 2;
  tmpC.set(color);
  for (let n = 0; n < count; n++) {
    const i = pCursor; pCursor = (pCursor + 1) % MAX_P;
    const p = particles[i];
    p.max = p.life = life * (0.6 + Math.random() * 0.7);
    p.pos.copy(pos);
    const th = Math.random() * TAU, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u);
    p.vel.set(Math.cos(th) * s, Math.abs(u) * 0.6, Math.sin(th) * s).multiplyScalar(speed * (0.35 + Math.random() * 0.75));
    p.vel.y += up * (0.5 + Math.random() * 0.5);
    p.size = size * (0.6 + Math.random() * 0.8);
    p.grav = grav; p.drag = drag;
    p.rx = Math.random() * TAU; p.ry = Math.random() * TAU; p.spin = (Math.random() - 0.5) * 16;
    pMesh.setColorAt(i, tmpC);
  }
  pMesh.instanceColor.needsUpdate = true;
}

function updateParticles(dt) {
  if (dt <= 0) return;
  let changed = false;
  for (let i = 0; i < MAX_P; i++) {
    const p = particles[i];
    if (p.life <= 0) continue;
    p.life -= dt;
    p.vel.y -= p.grav * dt;
    p.vel.multiplyScalar(Math.exp(-p.drag * dt));
    p.pos.addScaledVector(p.vel, dt);
    const g = heightAt(p.pos.x, p.pos.z) + 0.05;
    if (p.pos.y < g) { p.pos.y = g; p.vel.y *= -0.35; p.vel.x *= 0.5; p.vel.z *= 0.5; }
    p.rx += p.spin * dt; p.ry += p.spin * 0.7 * dt;
    const k = Math.max(0, p.life / p.max);
    dummy.position.copy(p.pos);
    dummy.rotation.set(p.rx, p.ry, 0);
    dummy.scale.setScalar(p.life > 0 ? p.size * Math.min(1, k * 3) : 0);
    dummy.updateMatrix();
    pMesh.setMatrixAt(i, dummy.matrix);
    changed = true;
  }
  if (changed) pMesh.instanceMatrix.needsUpdate = true;
}

// ---------- Slash arcs, shockwaves, flashes (pooled, additive) ----------
function makeArcGeometry(inner, outer, len, segs) {
  const start = -Math.PI / 2 - len / 2;
  const g = new THREE.RingGeometry(inner, outer, segs, 1, start, len);
  const p = g.attributes.position;
  const cols = new Float32Array(p.count * 4);
  const cyan = new THREE.Color(LOOK.cyan), white = new THREE.Color(0xffffff);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const t = clamp((Math.atan2(y, x) - start) / len, 0, 1);
    const radial = (Math.hypot(x, y) - inner) / (outer - inner);
    tmpC.copy(cyan).lerp(white, Math.pow(t, 3));
    cols.set([tmpC.r, tmpC.g, tmpC.b, Math.pow(t, 1.6) * (0.25 + 0.75 * radial)], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 4));
  g.rotateX(-Math.PI / 2);
  return g;
}
const slashGeo = makeArcGeometry(0.6, 2.6, 2.6, 32);
const slashPool = Array.from({ length: 4 }, () => {
  const m = new THREE.Mesh(slashGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
  m.rotation.order = 'YXZ'; m.visible = false; m.renderOrder = 2; scene.add(m);
  return { mesh: m, life: 0, max: 0.22, dir: 1 };
});
const shockGeo = new THREE.RingGeometry(0.8, 1, 40); shockGeo.rotateX(-Math.PI / 2);
const shockPool = Array.from({ length: 3 }, () => {
  const m = new THREE.Mesh(shockGeo, new THREE.MeshBasicMaterial({ color: LOOK.cyan, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  m.visible = false; scene.add(m);
  return { mesh: m, life: 0, max: 0.38 };
});
const flashGeo = new THREE.SphereGeometry(1, 12, 8);
const flashPool = Array.from({ length: 6 }, () => {
  const m = new THREE.Mesh(flashGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  m.visible = false; scene.add(m);
  return { mesh: m, life: 0, max: 0.14, size: 1 };
});
let slashI = 0, shockI = 0, flashI = 0;

function spawnSlash(dir) {
  const s = slashPool[slashI++ % slashPool.length];
  s.life = s.max; s.dir = dir; s.mesh.visible = true;
  s.mesh.position.set(player.pos.x, player.pos.y + 1.1, player.pos.z);
  s.mesh.rotation.set(0, player.facing, dir * 0.2);
  s.mesh.scale.set(dir, 1, 1);
}
function spawnShockwave(x, y, z) {
  const s = shockPool[shockI++ % shockPool.length];
  s.life = s.max; s.mesh.visible = true; s.mesh.position.set(x, y + 0.1, z);
}
function spawnFlash(pos, color, size) {
  const f = flashPool[flashI++ % flashPool.length];
  f.life = f.max; f.size = size; f.mesh.visible = true;
  f.mesh.position.copy(pos); f.mesh.material.color.set(color);
}
function updateFx(dt) {
  if (dt <= 0) return;
  for (const s of slashPool) {
    if (s.life <= 0) continue;
    s.life -= dt;
    const k = 1 - Math.max(0, s.life) / s.max;
    s.mesh.material.opacity = 1 - k * k;
    s.mesh.scale.set(s.dir * (1 + k * 0.18), 1, 1 + k * 0.18);
    if (s.life <= 0) s.mesh.visible = false;
  }
  for (const s of shockPool) {
    if (s.life <= 0) continue;
    s.life -= dt;
    const k = 1 - Math.max(0, s.life) / s.max;
    s.mesh.scale.setScalar(1 + easeOut(k) * 4.4);
    s.mesh.material.opacity = (1 - k) * 0.9;
    if (s.life <= 0) s.mesh.visible = false;
  }
  for (const f of flashPool) {
    if (f.life <= 0) continue;
    f.life -= dt;
    const k = 1 - Math.max(0, f.life) / f.max;
    f.mesh.scale.setScalar(f.size * (0.4 + k * 1.1));
    f.mesh.material.opacity = (1 - k) * 0.8;
    if (f.life <= 0) f.mesh.visible = false;
  }
}

// ---------- Hero: silver-haired rift hunter ----------
const HIP = 0.86;
const HERO_COL = {
  skin: 0xf3cdb4, hair: 0xe9e6f2, coat: 0x26345c, coat2: 0x1c2747, pants: 0x1f1c28,
  boot: 0x2e211c, trim: 0xd9b46a, scarf: 0xb8394a, eyes: 0x7fd8ff, blade: 0xc8fbff, aura: 0x5fe0ff,
};
function buildHero() {
  const C = HERO_COL;
  const mats = {};
  const m = (c) => mats[c] || (mats[c] = toon(c));
  const root = new THREE.Group();
  const rig = new THREE.Group(); rig.position.y = HIP; root.add(rig);
  const inner = new THREE.Group(); inner.position.y = -HIP; rig.add(inner);
  const part = (geo, color, parent, x, y, z, o = {}) => {
    const mesh = new THREE.Mesh(geo, o.glow !== undefined ? o.glow : m(color));
    mesh.position.set(x, y, z);
    if (o.rot) mesh.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
    if (o.scale) mesh.scale.set(o.scale[0], o.scale[1], o.scale[2]);
    if (o.glow === undefined && o.ol !== 0) outline(mesh, o.ol || 1.07);
    parent.add(mesh);
    return mesh;
  };
  // Legs
  const legs = [];
  const legGeo = new THREE.CylinderGeometry(0.1, 0.085, 0.78, 12);
  const bootGeo = new THREE.SphereGeometry(0.12, 14, 10);
  for (const side of [1, -1]) {
    const pivot = new THREE.Group(); pivot.position.set(side * 0.13, HIP, 0); inner.add(pivot);
    part(legGeo, C.pants, pivot, 0, -0.39, 0);
    part(bootGeo, C.boot, pivot, 0, -0.76, 0.05, { scale: [1, 0.75, 1.4] });
    legs.push(pivot);
  }
  // Upper body (pivot at the waist)
  const upper = new THREE.Group(); upper.position.y = HIP; inner.add(upper);
  part(new THREE.CylinderGeometry(0.21, 0.36, 0.55, 14), C.coat2, upper, 0, -0.08, 0);
  part(new THREE.CylinderGeometry(0.24, 0.2, 0.62, 14), C.coat, upper, 0, 0.26, 0);
  part(new THREE.TorusGeometry(0.215, 0.035, 6, 24), C.trim, upper, 0, 0, 0, { rot: [Math.PI / 2, 0, 0], ol: 1.02 });
  part(new THREE.TorusGeometry(0.17, 0.07, 8, 24), C.scarf, upper, 0, 0.59, 0, { rot: [Math.PI / 2, 0, 0] });
  const tail = part(new THREE.BoxGeometry(0.12, 0.5, 0.04), C.scarf, upper, 0.08, 0.34, -0.22, { rot: [0.3, 0, 0.1] });
  // Head
  const head = new THREE.Group(); head.position.y = 0.62; upper.add(head);
  part(new THREE.SphereGeometry(0.22, 22, 16), C.skin, head, 0, 0.22, 0);
  part(new THREE.SphereGeometry(0.24, 22, 12, 0, TAU, 0, Math.PI * 0.55), C.hair, head, 0, 0.25, -0.03, { rot: [-0.35, 0, 0] });
  const spike = new THREE.ConeGeometry(0.07, 0.28, 6);
  for (let i = 0; i < 5; i++) {
    const a = -0.9 + i * 0.45;
    part(spike, C.hair, head, Math.sin(a) * 0.17, 0.14, -0.13 - Math.cos(a) * 0.05, { rot: [2.6, 0, a * 0.5] });
  }
  const bang = new THREE.ConeGeometry(0.05, 0.18, 5);
  for (let i = 0; i < 3; i++) part(bang, C.hair, head, -0.09 + i * 0.09, 0.36, 0.17, { rot: [0.6, 0, (i - 1) * 0.3] });
  const eyeMat = new THREE.MeshBasicMaterial({ color: C.eyes });
  for (const side of [1, -1]) part(new THREE.SphereGeometry(0.03, 8, 6), 0, head, side * 0.08, 0.22, 0.205, { glow: eyeMat, scale: [1, 1.4, 0.5] });
  // Arms
  const arms = [];
  const armGeo = new THREE.CylinderGeometry(0.07, 0.06, 0.55, 10);
  const handGeo = new THREE.SphereGeometry(0.075, 10, 8);
  for (const side of [1, -1]) {
    const pivot = new THREE.Group(); pivot.position.set(side * 0.3, 0.52, 0); upper.add(pivot);
    part(armGeo, C.coat, pivot, 0, -0.27, 0);
    part(handGeo, C.skin, pivot, 0, -0.58, 0);
    arms.push(pivot);
  }
  part(new THREE.SphereGeometry(0.13, 14, 10), C.trim, arms[0], 0, 0.01, 0, { scale: [1.2, 0.8, 1.1] });
  part(new THREE.TorusGeometry(0.075, 0.02, 6, 16), 0, arms[0], 0, -0.45, 0, { glow: new THREE.MeshBasicMaterial({ color: C.aura }), rot: [Math.PI / 2, 0, 0] });
  // Energy sword (extends along -y from the right hand)
  const blade = new THREE.Group(); blade.position.set(0, -0.58, 0); arms[1].add(blade);
  part(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 8), C.boot, blade, 0, 0, 0);
  part(new THREE.BoxGeometry(0.22, 0.04, 0.07), C.trim, blade, 0, -0.12, 0, { ol: 1.15 });
  part(new THREE.BoxGeometry(0.035, 0.95, 0.09), 0, blade, 0, -0.62, 0, { glow: new THREE.MeshBasicMaterial({ color: C.blade }) });
  part(new THREE.BoxGeometry(0.11, 1.02, 0.18), 0, blade, 0, -0.62, 0, { glow: glowMat(C.aura, 0.35, true) });
  const bladeLight = new THREE.PointLight(C.aura, 6, 6, 2);
  bladeLight.position.set(0, -0.6, 0);
  blade.add(bladeLight);
  scene.add(root);
  return { root, rig, inner, upper, head, tail, legL: legs[0], legR: legs[1], armL: arms[0], armR: arms[1], blade, bladeLight, shadow: makeShadow(0.5) };
}
const hero = buildHero();

const RUN_SPEED = 7;
const ROLL_TIME = 0.42;
const ROLL_SPEED = 14;
const ROLL_COST = 25;
const HURT_TIME = 0.32;
const GRAVITY = 26;
const JUMP_V = 9;
const SPAWN = new THREE.Vector3(0, 0, 6);

const ATTACKS = [
  { type: 'slash', dur: 0.42, hit: 0.16, dmg: 10, range: 2.7, cone: 0.2, push: 5, step: 5, dir: 1 },
  { type: 'slash', dur: 0.42, hit: 0.16, dmg: 12, range: 2.7, cone: 0.2, push: 5, step: 5, dir: -1 },
  { type: 'slam', dur: 0.7, hit: 0.32, dmg: 22, range: 3.4, cone: -1, push: 12, step: 3 },
];

const player = {
  pos: SPAWN.clone(), vel: new THREE.Vector3(), vy: 0, grounded: true, facing: Math.PI,
  hp: 100, maxHp: 100, stamina: 100, staminaDelay: 0, sinceHurt: 99,
  state: 'move', stateT: 0, comboIndex: -1, queued: false, hitDone: false, slashShown: false,
  rollDir: new THREE.Vector3(), invuln: 0, blink: 0, target: null, moveAmt: 0, walkPhase: 0,
};

// ---------- Camera ----------
const cam = { yaw: 0, pitch: 0.3, dist: 6.8, target: new THREE.Vector3(0, 1.4, 6), shake: 0 };
function updateCamera(dt) {
  cam.target.x = damp(cam.target.x, player.pos.x, 12, dt);
  cam.target.z = damp(cam.target.z, player.pos.z, 12, dt);
  cam.target.y = damp(cam.target.y, player.pos.y + 1.4, 8, dt);
  const cp = Math.cos(cam.pitch);
  camera.position.set(
    cam.target.x + Math.sin(cam.yaw) * cp * cam.dist,
    cam.target.y + Math.sin(cam.pitch) * cam.dist,
    cam.target.z + Math.cos(cam.yaw) * cp * cam.dist,
  );
  const floor = heightAt(camera.position.x, camera.position.z) + 0.6;
  if (camera.position.y < floor) camera.position.y = floor;
  camera.lookAt(cam.target.x, cam.target.y + 0.4, cam.target.z);
  if (cam.shake > 0.002) {
    camera.position.x += (Math.random() - 0.5) * cam.shake;
    camera.position.y += (Math.random() - 0.5) * cam.shake;
    cam.shake *= Math.exp(-10 * dt);
  }
}

// ---------- Enemies: rift wraiths ----------
const ENEMY_COUNT = 5;
const ENEMY_RADIUS = 0.6;
const enemyGeo = {
  body: new THREE.ConeGeometry(0.45, 1.0, 10), tendril: new THREE.ConeGeometry(0.08, 0.5, 5),
  core: new THREE.OctahedronGeometry(0.3, 0), aura: new THREE.SphereGeometry(0.55, 16, 12),
  shard: new THREE.DodecahedronGeometry(0.24, 0), horn: new THREE.ConeGeometry(0.09, 0.55, 6),
  eye: new THREE.SphereGeometry(0.05, 8, 6), disc: new THREE.CircleGeometry(1.1, 20),
};
enemyGeo.disc.rotateX(-Math.PI / 2);
const enemyEyeMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
const barMats = { bg: new THREE.MeshBasicMaterial({ color: 0x0b1020 }), fill: new THREE.MeshBasicMaterial({ color: 0xff4f6a }) };
const barBgGeo = new THREE.PlaneGeometry(1, 0.14);
const barFillGeo = new THREE.PlaneGeometry(0.92, 0.08); barFillGeo.translate(0.46, 0, 0);

function buildEnemy() {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const bodyMat = toon(0x1c1630, { emissive: 0x000000 });
  const shellMat = toon(0x3a2d5a, { emissive: 0x000000 });
  const coreMat = new THREE.MeshBasicMaterial({ color: LOOK.magenta });
  const auraMat = glowMat(LOOK.magenta, 0.22, true);
  const add = (geo, mat, x, y, z, parent = body, ol = 1.06) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z); parent.add(mesh);
    if (ol) outline(mesh, ol);
    return mesh;
  };
  add(enemyGeo.body, bodyMat, 0, 0.75, 0).rotation.x = Math.PI;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    add(enemyGeo.tendril, bodyMat, Math.cos(a) * 0.28, 0.35, Math.sin(a) * 0.28).rotation.set(Math.PI + Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4);
  }
  const core = add(enemyGeo.core, coreMat, 0, 1.35, 0, body, 0);
  const aura = add(enemyGeo.aura, auraMat, 0, 1.35, 0, body, 0);
  const shell = new THREE.Group(); shell.position.y = 1.35; body.add(shell);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    add(enemyGeo.shard, shellMat, Math.cos(a) * 0.6, Math.sin(i * 1.7) * 0.2, Math.sin(a) * 0.6, shell);
  }
  for (const side of [1, -1]) {
    add(enemyGeo.horn, shellMat, side * 0.32, 1.88, 0).rotation.z = -side * 0.5;
    add(enemyGeo.eye, enemyEyeMat, side * 0.12, 1.5, 0.42, body, 0);
  }
  scene.add(root);
  const glow = new THREE.Mesh(enemyGeo.disc, glowMat(LOOK.magenta, 0.28, true));
  glow.renderOrder = 1; scene.add(glow);
  const bar = new THREE.Group();
  bar.add(new THREE.Mesh(barBgGeo, barMats.bg));
  const fill = new THREE.Mesh(barFillGeo, barMats.fill); fill.position.set(-0.46, 0, 0.002); bar.add(fill);
  bar.visible = false; scene.add(bar);
  return {
    root, body, core, aura, shell, bodyMat, shellMat, coreMat, auraMat, glow, bar, barFill: fill, shadow: makeShadow(0.55),
    vel: new THREE.Vector3(), hp: 40, maxHp: 40, alive: false, state: 'idle', t: 0, cool: 0, flash: 0,
    lift: 0, vy: 0, spawnT: 0, respawn: 0, facing: 0, phase: Math.random() * 5,
    circleDir: Math.random() < 0.5 ? 1 : -1, wander: null, wanderUntil: 0, lx: 0, lz: 0, hitDone: false,
  };
}
const enemies = Array.from({ length: ENEMY_COUNT }, buildEnemy);

function findSpawnPoint() {
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * TAU, r = 16 + Math.random() * 38;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x - player.pos.x, z - player.pos.z) < 14) continue;
    if (!isFree(x, z, 1.2)) continue;
    return { x, z };
  }
  return { x: 30, z: -30 };
}
function spawnEnemy(e, instant = false) {
  const pt = findSpawnPoint();
  e.root.position.set(pt.x, heightAt(pt.x, pt.z), pt.z);
  Object.assign(e, { hp: e.maxHp, alive: true, state: 'idle', t: 0, cool: 1, flash: 0, lift: 0, vy: 0, wander: null, spawnT: instant ? 0 : 0.6 });
  e.vel.set(0, 0, 0);
  e.facing = Math.random() * TAU;
  e.root.visible = true; e.shadow.visible = true; e.glow.visible = true;
  e.root.scale.setScalar(instant ? 1 : 0.01);
  if (!instant) emit(tmpV.copy(e.root.position).setY(e.root.position.y + 1), LOOK.magenta, 16, { speed: 4, up: 3, life: 0.7, size: 0.12, grav: -2 });
}
enemies.forEach((e) => spawnEnemy(e, true));

function updateEnemy(e, dt, attackers) {
  if (!e.alive) { e.respawn -= dt; if (e.respawn <= 0) spawnEnemy(e); return; }
  const pos = e.root.position;
  e.t += dt;
  e.phase += dt;
  e.flash = Math.max(0, e.flash - dt);
  e.cool = Math.max(0, e.cool - dt);
  if (e.spawnT > 0) {
    e.spawnT -= dt;
    e.root.scale.setScalar(easeOut(1 - Math.max(0, e.spawnT) / 0.6));
    placeEnemyExtras(e);
    return;
  }
  const dx = player.pos.x - pos.x, dz = player.pos.z - pos.z;
  const dist = Math.hypot(dx, dz) || 0.001;
  const toX = dx / dist, toZ = dz / dist;
  const playerUp = player.state !== 'dead';
  let mx = 0, mz = 0, speed = 0, faceTarget = false, tilt = 0;

  switch (e.state) {
    case 'idle': {
      if (!e.wander || e.t > e.wanderUntil) {
        const a = Math.random() * TAU, r = 2 + Math.random() * 5;
        e.wander = { x: pos.x + Math.cos(a) * r, z: pos.z + Math.sin(a) * r };
        e.wanderUntil = e.t + 2 + Math.random() * 2.5;
      }
      const wx = e.wander.x - pos.x, wz = e.wander.z - pos.z;
      if (Math.hypot(wx, wz) > 0.4) { mx = wx; mz = wz; speed = 1.5; }
      if (playerUp && dist < 15) {
        e.state = 'chase'; e.t = 0;
        popNumber(tmpV.copy(pos).setY(pos.y + 2.4), '!', 'alert');
      }
      break;
    }
    case 'chase': {
      if (!playerUp || dist > 24) { e.state = 'idle'; e.t = 0; break; }
      faceTarget = true;
      if (dist < 2.6 && e.cool <= 0 && attackers.count < 2) { e.state = 'windup'; e.t = 0; attackers.count++; break; }
      if (dist < 4 && (attackers.count >= 2 || e.cool > 0)) {
        mx = -toZ * e.circleDir; mz = toX * e.circleDir;
        if (dist < 2.6) { mx -= toX; mz -= toZ; }
        speed = 2.2;
      } else { mx = toX; mz = toZ; speed = 3.6; }
      tilt = 0.15;
      break;
    }
    case 'windup':
      faceTarget = true;
      tilt = -0.35 * Math.min(1, e.t / 0.6);
      if (e.t >= 0.6) { e.state = 'lunge'; e.t = 0; e.lx = toX; e.lz = toZ; e.hitDone = false; }
      break;
    case 'lunge': {
      tilt = 0.6;
      const sp = lerp(13, 4, Math.min(1, e.t / 0.26));
      pos.x += e.lx * sp * dt; pos.z += e.lz * sp * dt;
      if (Math.random() < 0.6) emit(tmpV.copy(pos).setY(pos.y + 1.2), LOOK.magenta, 1, { speed: 1, up: 0.5, life: 0.35, size: 0.1, grav: 0 });
      if (!e.hitDone && dist < 1.35 && Math.abs(player.pos.y - pos.y) < 1.3) { e.hitDone = true; hitPlayer(e); }
      if (e.t >= 0.26) { e.state = 'recover'; e.t = 0; }
      break;
    }
    case 'recover':
      if (e.t >= 0.7) { e.state = 'chase'; e.t = 0; e.cool = 0.6 + Math.random() * 0.8; }
      break;
    case 'hurt':
      tilt = -0.45;
      if (e.t >= 0.32) { e.state = 'chase'; e.t = 0; e.cool = Math.max(e.cool, 0.3); }
      break;
  }

  if (speed > 0) {
    const l = Math.hypot(mx, mz) || 1;
    pos.x += (mx / l) * speed * dt; pos.z += (mz / l) * speed * dt;
    e.facing = angleDamp(e.facing, Math.atan2(mx, mz), 8, dt);
  }
  if (faceTarget) e.facing = angleDamp(e.facing, Math.atan2(toX, toZ), 10, dt);

  pos.x += e.vel.x * dt; pos.z += e.vel.z * dt;
  e.vel.multiplyScalar(Math.exp(-7 * dt));
  pushOut(pos, ENEMY_RADIUS);
  e.vy -= GRAVITY * dt; e.lift += e.vy * dt;
  if (e.lift < 0) { e.lift = 0; e.vy = 0; }
  pos.y = heightAt(pos.x, pos.z) + e.lift;
  e.root.rotation.y = e.facing;

  // Hover, orbiting shards, telegraph and hit flash.
  e.body.position.y = 0.12 + Math.sin(e.phase * 1.8) * 0.08;
  e.body.rotation.x = damp(e.body.rotation.x, tilt, 14, dt);
  e.shell.rotation.y += dt * (e.state === 'windup' ? 4 : 0.8);
  e.core.rotation.y += dt * 1.5;
  const windup = e.state === 'windup' || e.state === 'lunge';
  const pulse = windup ? 0.5 + 0.5 * Math.sin(e.t * 30) : 0;
  const coreHex = windup ? LOOK.ember : LOOK.magenta;
  e.coreMat.color.setHex(coreHex);
  e.auraMat.color.setHex(coreHex);
  e.glow.material.color.setHex(coreHex);
  e.aura.scale.setScalar(1 + (windup ? 0.35 + pulse * 0.3 : 0) + Math.sin(e.phase * 4) * 0.05);
  if (e.flash > 0) {
    e.bodyMat.emissive.setRGB(1, 1, 1); e.bodyMat.emissiveIntensity = 0.8;
    e.shellMat.emissive.setRGB(1, 1, 1); e.shellMat.emissiveIntensity = 0.8;
  } else if (windup) {
    e.bodyMat.emissive.setHex(LOOK.ember); e.bodyMat.emissiveIntensity = 0.2 + pulse * 0.4;
    e.shellMat.emissiveIntensity = 0;
  } else {
    e.bodyMat.emissiveIntensity = 0; e.shellMat.emissiveIntensity = 0;
  }
  placeEnemyExtras(e);
}

function placeEnemyExtras(e) {
  const pos = e.root.position;
  const gy = heightAt(pos.x, pos.z);
  const sc = e.root.scale.x;
  e.shadow.position.set(pos.x, gy + 0.04, pos.z);
  e.shadow.scale.setScalar(0.55 * sc / (1 + e.lift * 0.4));
  e.glow.position.set(pos.x, gy + 0.05, pos.z);
  e.glow.scale.setScalar(sc);
  const showBar = e.alive && e.hp < e.maxHp;
  e.bar.visible = showBar;
  if (showBar) {
    e.bar.position.set(pos.x, pos.y + 2.45, pos.z);
    e.bar.quaternion.copy(camera.quaternion);
    e.barFill.scale.x = Math.max(0.001, e.hp / e.maxHp);
  }
}

function separateEnemies() {
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j];
      if (!b.alive) continue;
      const dx = b.root.position.x - a.root.position.x, dz = b.root.position.z - a.root.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.3 && d > 0.001) {
        const push = (1.3 - d) / 2;
        a.root.position.x -= (dx / d) * push; a.root.position.z -= (dz / d) * push;
        b.root.position.x += (dx / d) * push; b.root.position.z += (dz / d) * push;
      }
    }
    const px = a.root.position.x - player.pos.x, pz = a.root.position.z - player.pos.z;
    const pd = Math.hypot(px, pz);
    if (pd < 1.0 && pd > 0.001) { a.root.position.x = player.pos.x + px / pd; a.root.position.z = player.pos.z + pz / pd; }
  }
}

// ---------- Combat ----------
const combo = { count: 0, timer: 0 };
let scrap = save.scrap;

function findTarget(want) {
  let best = null, bestScore = Infinity;
  for (const e of enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    const dx = e.root.position.x - player.pos.x, dz = e.root.position.z - player.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 5.5 || d < 0.001) continue;
    const dot = (dx * want.x + dz * want.z) / d;
    if (dot < -0.2) continue;
    const score = d - dot * 2;
    if (score < bestScore) { bestScore = score; best = e; }
  }
  return best;
}

function startAttack(i, dir, hasDir) {
  const p = player;
  p.state = 'attack'; p.stateT = 0; p.comboIndex = i;
  p.queued = false; p.hitDone = false; p.slashShown = false;
  let want;
  if (hasDir) want = tmpA.copy(dir).normalize();
  else if (!touchMode && pointerLocked) want = tmpA.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
  else want = tmpA.set(Math.sin(p.facing), 0, Math.cos(p.facing));
  p.target = findTarget(want);
  if (p.target) p.facing = Math.atan2(p.target.root.position.x - p.pos.x, p.target.root.position.z - p.pos.z);
  else p.facing = Math.atan2(want.x, want.z);
}

function performHit(A) {
  const p = player;
  const fx = Math.sin(p.facing), fz = Math.cos(p.facing);
  let hits = 0;
  for (const e of enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    const dx = e.root.position.x - p.pos.x, dz = e.root.position.z - p.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > A.range + ENEMY_RADIUS) continue;
    if (Math.abs(e.root.position.y - p.pos.y) > 2.2) continue;
    const dot = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
    if (dot < A.cone) continue;
    const nx = d > 0.01 ? dx / d : fx, nz = d > 0.01 ? dz / d : fz;
    damageEnemy(e, A.dmg, nx, nz, A.push, A.type === 'slam');
    hits++;
  }
  if (A.type === 'slam') {
    const sx = p.pos.x + fx * 1.1, sz = p.pos.z + fz * 1.1;
    const gy = heightAt(sx, sz);
    spawnShockwave(sx, gy, sz);
    emit(tmpV.set(sx, gy + 0.2, sz), LOOK.cyan, 18, { speed: 9, up: 3, life: 0.45, size: 0.09, grav: 12 });
    emit(tmpV, 0xffffff, 8, { speed: 6, up: 4, life: 0.35, size: 0.07, grav: 10 });
    spawnFlash(tmpV.set(sx, gy + 0.3, sz), LOOK.cyan, 1.4);
    cam.shake = Math.max(cam.shake, 0.28);
  }
  if (hits) {
    hitstop = A.type === 'slam' ? 0.09 : 0.055;
    cam.shake = Math.max(cam.shake, A.type === 'slam' ? 0.42 : 0.18);
    addCombo(hits);
  }
}

function damageEnemy(e, dmg, nx, nz, push, heavy) {
  const crit = Math.random() < 0.12;
  const amount = Math.round(dmg * (crit ? 1.5 : 1));
  e.hp -= amount;
  e.flash = 0.14;
  e.vel.x += nx * push; e.vel.z += nz * push;
  if (heavy) e.vy = 6;
  if (e.state !== 'lunge' || heavy) { e.state = 'hurt'; e.t = 0; }
  const hitPos = tmpB.copy(e.root.position); hitPos.y += 1.3;
  emit(hitPos, 0xffffff, heavy ? 14 : 8, { speed: heavy ? 10 : 8, up: 2, life: 0.3, size: 0.08, grav: 18 });
  emit(hitPos, LOOK.cyan, 10, { speed: 7, up: 1.5, life: 0.35, size: 0.09, grav: 10 });
  emit(hitPos, 0xb18bff, 6, { speed: 5, up: 3, life: 0.5, size: 0.12, grav: 16 });
  spawnFlash(hitPos, heavy ? 0xffe08a : LOOK.cyan, heavy ? 1.3 : 0.9);
  popNumber(hitPos, String(amount), crit ? 'big' : '');
  if (e.hp <= 0) killEnemy(e);
}

function killEnemy(e) {
  e.alive = false;
  e.root.visible = false; e.shadow.visible = false; e.glow.visible = false; e.bar.visible = false;
  e.respawn = 4 + Math.random() * 2;
  const p = tmpB.copy(e.root.position); p.y += 1.2;
  emit(p, LOOK.magenta, 24, { speed: 9, up: 4, life: 0.8, size: 0.15, grav: 16 });
  emit(p, 0xb18bff, 12, { speed: 6, up: 5, life: 1.0, size: 0.18, grav: 18 });
  emit(p, LOOK.cyan, 8, { speed: 3, up: 6, life: 1.1, size: 0.1, grav: -1 });
  spawnFlash(p, LOOK.magenta, 1.8);
  scrap += 5; save.scrap = scrap; writeSave();
  popNumber(tmpV.copy(p).setY(p.y + 0.8), '+5 shards', 'gain');
  cam.shake = Math.max(cam.shake, 0.3);
}

function hitPlayer(e) {
  const p = player;
  if (p.state === 'dead') return;
  if (p.invuln > 0) {
    if (p.state === 'roll') popNumber(tmpV.copy(p.pos).setY(p.pos.y + 2.2), 'Dodged!', 'info');
    return;
  }
  p.hp = Math.max(0, p.hp - 12);
  p.blink = 0.7; p.invuln = 0.7; p.sinceHurt = 0;
  const dx = p.pos.x - e.root.position.x, dz = p.pos.z - e.root.position.z;
  const d = Math.hypot(dx, dz) || 1;
  p.vel.x = (dx / d) * 9; p.vel.z = (dz / d) * 9;
  p.state = 'hurt'; p.stateT = 0; p.comboIndex = -1; p.queued = false;
  combo.count = 0; combo.timer = 0; $('combo').classList.remove('show');
  const hitPos = tmpB.copy(p.pos); hitPos.y += 1.2;
  emit(hitPos, 0xff4f6a, 12, { speed: 7, up: 2, life: 0.4, size: 0.1 });
  popNumber(hitPos, '-12', 'player');
  flashHurt();
  cam.shake = Math.max(cam.shake, 0.35);
  hitstop = 0.04;
  if (p.hp <= 0) { p.state = 'dead'; p.stateT = 0; showToast('Wren has fallen… returning to the plaza'); }
}

function respawnPlayer() {
  const p = player;
  p.pos.copy(SPAWN); p.vel.set(0, 0, 0); p.vy = 0;
  p.hp = p.maxHp; p.stamina = 100; p.state = 'move'; p.stateT = 0;
  p.invuln = 1.5; p.blink = 1.5; p.facing = Math.PI;
  hero.rig.rotation.x = 0;
  cam.yaw = 0;
  emit(tmpV.copy(p.pos).setY(1), LOOK.cyan, 24, { speed: 5, up: 4, life: 0.9, size: 0.12, grav: -1 });
}

function tryRoll(dir, hasDir) {
  const p = player;
  const canCancel = p.state === 'move' || (p.state === 'attack' && p.hitDone) || (p.state === 'hurt' && p.stateT > 0.15);
  if (!canCancel || !p.grounded) return;
  if (p.stamina < ROLL_COST) {
    const bar = $('st-bar'); bar.classList.remove('empty'); void bar.offsetWidth; bar.classList.add('empty');
    return;
  }
  p.stamina -= ROLL_COST; p.staminaDelay = 0.7;
  if (hasDir) p.rollDir.copy(dir).normalize();
  else p.rollDir.set(Math.sin(p.facing), 0, Math.cos(p.facing));
  p.facing = Math.atan2(p.rollDir.x, p.rollDir.z);
  p.state = 'roll'; p.stateT = 0; p.invuln = 0.34; p.comboIndex = -1; p.queued = false;
  emit(tmpV.copy(p.pos).setY(p.pos.y + 0.3), LOOK.cyan, 10, { speed: 3, up: 1.2, life: 0.45, size: 0.08, grav: 2 });
}

function addCombo(n) {
  combo.count += n; combo.timer = 2.4;
  if (combo.count >= 2) {
    const el = $('combo');
    el.textContent = `${combo.count} hits`;
    el.classList.add('show');
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  }
  if (combo.count > save.bestCombo) { save.bestCombo = combo.count; writeSave(); }
}
function updateCombo(dt) {
  if (combo.timer <= 0) return;
  combo.timer -= dt;
  if (combo.timer <= 0) { combo.count = 0; $('combo').classList.remove('show'); }
}

// ---------- Player update ----------
const keys = Object.create(null);
const input = { attack: false, dodge: false, jump: false };
const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };

function readMoveInput(out) {
  let x = 0, y = 0;
  if (keys.KeyW || keys.ArrowUp) y += 1;
  if (keys.KeyS || keys.ArrowDown) y -= 1;
  if (keys.KeyD || keys.ArrowRight) x += 1;
  if (keys.KeyA || keys.ArrowLeft) x -= 1;
  x += stick.x; y += stick.y;
  const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
  const rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
  out.set(fx * y + rx * x, 0, fz * y + rz * x);
  const len = out.length();
  if (len > 1) out.divideScalar(len);
  return out;
}

function updatePlayer(dt) {
  const p = player;
  p.stateT += dt;
  p.invuln = Math.max(0, p.invuln - dt);
  p.blink = Math.max(0, p.blink - dt);
  p.sinceHurt += dt;
  p.staminaDelay -= dt;
  if (p.staminaDelay <= 0) p.stamina = Math.min(100, p.stamina + 32 * dt);
  if (p.sinceHurt > 5 && p.state !== 'dead') p.hp = Math.min(p.maxHp, p.hp + 4 * dt);

  const dir = readMoveInput(moveVec);
  const hasDir = dir.lengthSq() > 0.01;

  if (input.jump && p.state === 'move' && p.grounded) { p.vy = JUMP_V; p.grounded = false; }
  if (input.dodge) tryRoll(dir, hasDir);
  if (input.attack) {
    if (p.state === 'move') startAttack(0, dir, hasDir);
    else if (p.state === 'attack') p.queued = true;
  }
  input.attack = input.dodge = input.jump = false;

  let tvx = 0, tvz = 0, accel = p.grounded ? 14 : 5;
  if (p.state === 'move') {
    tvx = dir.x * RUN_SPEED; tvz = dir.z * RUN_SPEED;
    if (hasDir) p.facing = angleDamp(p.facing, Math.atan2(dir.x, dir.z), 14, dt);
  } else if (p.state === 'attack') {
    const A = ATTACKS[p.comboIndex];
    const tgt = p.target && p.target.alive ? p.target : null;
    if (tgt) p.facing = angleDamp(p.facing, Math.atan2(tgt.root.position.x - p.pos.x, tgt.root.position.z - p.pos.z), 20, dt);
    let step = p.stateT < A.hit ? A.step : 0;
    if (tgt && Math.hypot(tgt.root.position.x - p.pos.x, tgt.root.position.z - p.pos.z) < 1.7) step = 0;
    tvx = Math.sin(p.facing) * step; tvz = Math.cos(p.facing) * step; accel = 20;
    if (A.type === 'slash' && !p.slashShown && p.stateT >= A.hit * 0.6) { p.slashShown = true; spawnSlash(A.dir); }
    if (!p.hitDone && p.stateT >= A.hit) { p.hitDone = true; performHit(A); }
    if (p.hitDone && p.queued && p.comboIndex < ATTACKS.length - 1 && p.stateT >= A.hit + 0.06) {
      startAttack(p.comboIndex + 1, dir, hasDir);
    } else if (p.stateT >= A.dur) {
      if (p.queued) startAttack(0, dir, hasDir);
      else { p.state = 'move'; p.comboIndex = -1; }
    }
  } else if (p.state === 'roll') {
    const sp = lerp(ROLL_SPEED, 5, Math.min(1, p.stateT / ROLL_TIME));
    tvx = p.rollDir.x * sp; tvz = p.rollDir.z * sp;
    p.vel.x = tvx; p.vel.z = tvz;
    if (Math.random() < 0.5) emit(tmpV.copy(p.pos).setY(p.pos.y + 0.5), LOOK.cyan, 1, { speed: 0.5, up: 0.3, life: 0.3, size: 0.07, grav: 0 });
    if (p.stateT >= ROLL_TIME) { p.state = 'move'; hero.rig.rotation.x = 0; }
  } else if (p.state === 'hurt') {
    accel = 6;
    if (p.stateT >= HURT_TIME) p.state = 'move';
  } else if (p.state === 'dead') {
    accel = 8;
    if (p.stateT > 1.6) respawnPlayer();
  }
  p.vel.x = damp(p.vel.x, tvx, accel, dt);
  p.vel.z = damp(p.vel.z, tvz, accel, dt);
  p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt;
  pushOut(p.pos, 0.45);

  const g = heightAt(p.pos.x, p.pos.z);
  p.vy -= GRAVITY * dt;
  p.pos.y += p.vy * dt;
  if (p.pos.y <= g || (p.grounded && p.vy <= 0 && p.pos.y - g < 0.4)) { p.pos.y = g; p.vy = 0; p.grounded = true; }
  else p.grounded = false;
}

// ---------- Hero animation (procedural) ----------
function swingCurve(t, hit, dur) {
  const a = hit * 0.55, b = hit + 0.05;
  if (t < a) return -easeOut(t / a);
  if (t < b) return -1 + 2 * easeOut((t - a) / (b - a));
  return 1 - easeInOut(clamp((t - b) / (dur - b), 0, 1));
}

function animateHero(dt) {
  const h = hero, p = player;
  const gy = heightAt(p.pos.x, p.pos.z);
  h.root.position.copy(p.pos);
  h.root.rotation.y = p.facing;
  h.shadow.position.set(p.pos.x, gy + 0.04, p.pos.z);
  h.shadow.scale.setScalar(0.5 / (1 + Math.max(0, p.pos.y - gy) * 0.3));
  h.root.visible = !(p.blink > 0 && Math.floor(p.blink * 16) % 2 === 0);
  if (dt <= 0) return;

  const speedH = Math.hypot(p.vel.x, p.vel.z);
  const moving = p.state === 'move' && p.grounded ? clamp(speedH / RUN_SPEED, 0, 1) : 0;
  p.moveAmt = damp(p.moveAmt, moving, 10, dt);
  p.walkPhase += dt * (4 + 7 * p.moveAmt);
  const s = Math.sin(p.walkPhase);

  let legL = s * 0.85 * p.moveAmt, legR = -s * 0.85 * p.moveAmt;
  let armLx = -s * 0.6 * p.moveAmt, armRx = -0.5 + s * 0.25 * p.moveAmt;
  let armLz = 0.12, armRz = -0.08, bladeX = -1.1;
  let twist = 0, lean = 0.12 * p.moveAmt, roll = 0;
  let bob = Math.abs(s) * 0.06 * p.moveAmt + Math.sin(elapsed * 2.2) * 0.012;
  let bladeGlow = 6;

  if (!p.grounded && p.state === 'move') { legL = -0.7; legR = 0.35; armLz = 0.6; armRz = -0.4; armLx = -0.4; }

  if (p.state === 'attack') {
    const A = ATTACKS[p.comboIndex], t = p.stateT;
    bladeGlow = 14;
    if (A.type === 'slash') {
      twist = swingCurve(t, A.hit, A.dur) * A.dir * 1.1;
      const raise = t < A.dur - 0.12 ? smoothstep(0, 0.07, t) : 1 - smoothstep(A.dur - 0.12, A.dur, t);
      armRx = lerp(-0.5, -1.45, raise); armRz = lerp(-0.08, -0.25, raise);
      bladeX = lerp(-1.1, -0.3, raise);
      armLx = lerp(armLx, -0.6, raise); armLz = 0.4;
      lean = 0.18 * raise; legL = 0.35 * raise; legR = -0.25 * raise;
    } else {
      const upEnd = A.hit * 0.75;
      const rec = smoothstep(A.hit + 0.12, A.dur, t);
      const overhead = -2.9;
      if (t < upEnd) armRx = lerp(-0.5, overhead, easeOut(t / upEnd));
      else armRx = lerp(overhead, -0.45, smoothstep(upEnd, A.hit, t));
      armRx = lerp(armRx, -0.5, rec);
      armLx = armRx; armLz = -0.15; armRz = 0.15;
      bladeX = lerp(-0.6, -1.1, rec);
      lean = (t < upEnd ? -0.25 * easeOut(t / upEnd) : lerp(-0.25, 0.45, smoothstep(upEnd, A.hit, t))) * (1 - rec);
      const jump = t < A.hit ? Math.sin(Math.PI * clamp(t / A.hit, 0, 1)) : 0;
      bob += jump * 0.5;
      legL = -0.5 * jump; legR = -0.2 * jump;
    }
  } else if (p.state === 'roll') {
    const k = clamp(p.stateT / ROLL_TIME, 0, 1);
    roll = easeInOut(k) * TAU;
    const tuck = Math.sin(Math.PI * k);
    legL = legR = -1.3 * tuck; armLx = armRx = -1.1 * tuck;
    bob = -0.38 * tuck; lean = 0;
  } else if (p.state === 'hurt') {
    lean = -0.35 * (1 - p.stateT / HURT_TIME); armLz = 0.5; armRz = -0.5;
  } else if (p.state === 'dead') {
    roll = -1.4 * Math.min(1, p.stateT * 3); bob = -0.5; armLz = 0.9; armRz = -0.9; bladeGlow = 1;
  }

  const k = 22;
  h.legL.rotation.x = damp(h.legL.rotation.x, legL, k, dt);
  h.legR.rotation.x = damp(h.legR.rotation.x, legR, k, dt);
  h.armL.rotation.x = damp(h.armL.rotation.x, armLx, k, dt);
  h.armR.rotation.x = damp(h.armR.rotation.x, armRx, k, dt);
  h.armL.rotation.z = damp(h.armL.rotation.z, armLz, k, dt);
  h.armR.rotation.z = damp(h.armR.rotation.z, armRz, k, dt);
  h.blade.rotation.x = damp(h.blade.rotation.x, bladeX, k, dt);
  h.upper.rotation.y = p.state === 'attack' ? twist : damp(h.upper.rotation.y, twist, 14, dt);
  h.upper.rotation.x = damp(h.upper.rotation.x, lean, 14, dt);
  h.rig.rotation.x = p.state === 'roll' ? roll : damp(h.rig.rotation.x, roll, 14, dt);
  h.inner.position.y = damp(h.inner.position.y, -HIP + bob, 25, dt);
  h.tail.rotation.x = 0.3 + p.moveAmt * 0.6 + Math.sin(elapsed * 3 + p.walkPhase) * 0.12;
  h.bladeLight.intensity = damp(h.bladeLight.intensity, bladeGlow + Math.sin(elapsed * 6) * 0.6, 12, dt);
}

// ---------- World ambience ----------
let moteTimer = 0;
function updateWorld(dt) {
  crystal.rotation.y += dt * 0.6;
  crystal.position.y = 3.0 + Math.sin(elapsed * 1.4) * 0.2;
  crystalAura.position.y = crystal.position.y;
  crystalAura.scale.setScalar(1 + Math.sin(elapsed * 2.2) * 0.06);
  crystalShards.rotation.y -= dt * 0.9;
  crystalShards.position.y = crystal.position.y;
  crystalLight.intensity = 28 + Math.sin(elapsed * 2.2) * 4;
  moteTimer -= dt;
  if (moteTimer <= 0) {
    moteTimer = 0.15;
    emit(tmpV.set((Math.random() - 0.5) * 2, 2.2 + Math.random(), (Math.random() - 0.5) * 2), LOOK.magenta, 1, { speed: 1, up: 1.2, life: 1.6, size: 0.07, grav: -0.6, drag: 0.5 });
  }
  // Fireflies wrap around the player so they're always nearby.
  const fp = fireflies.geometry.attributes.position;
  const half = 22;
  for (let i = 0; i < FIREFLY_COUNT; i++) {
    let x = fp.getX(i) + Math.sin(elapsed * 0.7 + i) * dt * 0.6;
    let z = fp.getZ(i) + Math.cos(elapsed * 0.5 + i * 1.3) * dt * 0.6;
    if (x - player.pos.x > half) x -= half * 2; else if (player.pos.x - x > half) x += half * 2;
    if (z - player.pos.z > half) z -= half * 2; else if (player.pos.z - z > half) z += half * 2;
    const y = heightAt(x, z) + 0.8 + (Math.sin(elapsed * 0.9 + i * 2.1) + 1) * 1.2;
    fp.setXYZ(i, x, y, z);
  }
  fp.needsUpdate = true;
  fireflies.material.opacity = 0.65 + Math.sin(elapsed * 2) * 0.2;
}

// ---------- Floating numbers ----------
const numbers = [];
const fxLayer = $('fx-layer');
function popNumber(pos, text, cls = '') {
  if (numbers.length > 24) { const old = numbers.shift(); old.el.remove(); }
  const el = document.createElement('div');
  el.className = `dmg ${cls}`;
  el.textContent = text;
  fxLayer.appendChild(el);
  numbers.push({ el, pos: pos.clone(), t: 0, vx: (Math.random() - 0.5) * 0.8 });
}
function updateNumbers(dt) {
  for (let i = numbers.length - 1; i >= 0; i--) {
    const n = numbers[i];
    n.t += dt;
    n.pos.y += dt * 1.6; n.pos.x += n.vx * dt;
    tmpV.copy(n.pos).project(camera);
    if (n.t > 0.85 || tmpV.z > 1) { n.el.remove(); numbers.splice(i, 1); continue; }
    const x = (tmpV.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-tmpV.y * 0.5 + 0.5) * window.innerHeight;
    const pop = n.t < 0.1 ? 1.4 - n.t * 4 : 1;
    n.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${pop})`;
    n.el.style.opacity = String(1 - Math.max(0, (n.t - 0.55) / 0.3));
  }
}

// ---------- HUD ----------
let toastTimer = 0;
function showToast(text, time = 2.4) {
  const el = $('toast');
  el.textContent = text; el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), time * 1000);
}
function flashHurt() {
  const el = $('hurt');
  el.classList.add('on');
  setTimeout(() => el.classList.remove('on'), 60);
}
function updateHud() {
  if (!playing) return;
  $('hp-fill').style.width = `${(player.hp / player.maxHp) * 100}%`;
  $('st-fill').style.width = `${player.stamina}%`;
  $('scrap').textContent = scrap;
  $('lock-hint').classList.toggle('hidden', touchMode || paused || pointerLocked);
}

// ---------- Quality ----------
function applyQuality() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PIXEL_CAP[qualityLevel]));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  grass.visible = qualityLevel !== 'low';
  document.querySelectorAll('.qbtn').forEach((b) => b.classList.toggle('active', b.dataset.q === save.quality));
}
const perf = { frames: 0, time: 0, fps: 60, grace: 2 };
function trackPerformance(raw) {
  if (raw > 0.25) return;
  perf.frames++; perf.time += raw;
  if (perf.time < 2) return;
  perf.fps = perf.frames / perf.time;
  perf.frames = 0; perf.time = 0;
  $('fps-readout').textContent = `${Math.round(perf.fps)} fps · ${qualityLevel} quality`;
  if (save.quality !== 'auto' || !playing || paused) return;
  if (perf.grace > 0) { perf.grace--; return; }
  if (perf.fps < 45) {
    const i = QUALITY_ORDER.indexOf(qualityLevel);
    if (i > 0) {
      qualityLevel = QUALITY_ORDER[i - 1];
      applyQuality();
      showToast('Graphics lowered for smoother play');
      perf.grace = 1;
    }
  }
}
document.querySelectorAll('.qbtn').forEach((btn) => btn.addEventListener('click', () => {
  save.quality = btn.dataset.q;
  qualityLevel = save.quality === 'auto' ? (touchMode ? 'medium' : 'high') : save.quality;
  perf.grace = 2;
  applyQuality();
  writeSave();
}));
applyQuality();

// ---------- Menus ----------
function updateSaveLine() {
  $('save-line').textContent = save.scrap > 0 ? `Rift shards: ${save.scrap} · Best combo: ${save.bestCombo}` : '';
}
updateSaveLine();

function setPaused(v) {
  if (!playing) return;
  paused = v;
  $('pause-screen').classList.toggle('hidden', !v);
  if (v) {
    for (const k of Object.keys(keys)) keys[k] = false;
    stick.x = stick.y = 0;
    $('pause-stats').textContent = `Rift shards: ${scrap} · Best combo: ${save.bestCombo}`;
  }
}
function requestLock() {
  if (touchMode) return;
  try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* unsupported */ }
}
$('start-btn').addEventListener('click', () => {
  playing = true;
  $('start-screen').classList.add('hidden');
  $('hud').classList.remove('hidden');
  if (touchMode) $('touch-ui').classList.remove('hidden');
  else requestLock();
  cam.yaw = player.facing + Math.PI;
  perf.grace = 2;
  showToast('Drive the wraiths from the ruins. Chain hits for combos.', 3);
});
$('resume-btn').addEventListener('click', () => { setPaused(false); requestLock(); });
$('pause-btn').addEventListener('click', () => setPaused(true));

// ---------- Desktop input ----------
document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === canvas;
  if (pointerLocked) setPaused(false);
  else if (playing && !touchMode) setPaused(true);
});
canvas.addEventListener('mousedown', (e) => {
  if (!playing || paused) return;
  if (!touchMode && !pointerLocked) { requestLock(); return; }
  if (e.button === 0) input.attack = true;
  if (e.button === 2) input.dodge = true;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('mousemove', (e) => {
  if (!pointerLocked || paused) return;
  cam.yaw -= e.movementX * 0.0024;
  cam.pitch = clamp(cam.pitch + e.movementY * 0.0022, -0.25, 1.15);
});
window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (!playing) return;
  if (e.code === 'KeyP') { setPaused(!paused); return; }
  if (paused) return;
  keys[e.code] = true;
  if (e.repeat) return;
  if (e.code === 'Space') input.jump = true;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyK') input.dodge = true;
  if (e.code === 'KeyJ') input.attack = true;
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k of Object.keys(keys)) keys[k] = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden && playing) setPaused(true); });

// ---------- Touch input ----------
{
  const stickZone = $('stick-zone'), lookZone = $('look-zone');
  const base = $('stick-base'), knob = $('stick-knob');
  const look = { id: null, x: 0, y: 0 };
  stickZone.addEventListener('pointerdown', (e) => {
    if (stick.id !== null) return;
    stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY;
    base.style.left = `${e.clientX}px`; base.style.top = `${e.clientY}px`;
    base.classList.add('active');
    stickZone.setPointerCapture(e.pointerId);
  });
  stickZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stick.id) return;
    let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy;
    const max = 55, len = Math.hypot(dx, dy);
    if (len > max) { dx *= max / len; dy *= max / len; }
    stick.x = dx / max; stick.y = -dy / max;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  const endStick = (e) => {
    if (e.pointerId !== stick.id) return;
    stick.id = null; stick.x = stick.y = 0;
    knob.style.transform = ''; base.style.left = ''; base.style.top = '';
    base.classList.remove('active');
  };
  stickZone.addEventListener('pointerup', endStick);
  stickZone.addEventListener('pointercancel', endStick);

  lookZone.addEventListener('pointerdown', (e) => {
    if (look.id !== null) return;
    look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY;
    lookZone.setPointerCapture(e.pointerId);
  });
  lookZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== look.id || paused) return;
    cam.yaw -= (e.clientX - look.x) * 0.007;
    cam.pitch = clamp(cam.pitch + (e.clientY - look.y) * 0.005, -0.25, 1.15);
    look.x = e.clientX; look.y = e.clientY;
  });
  const endLook = (e) => { if (e.pointerId === look.id) look.id = null; };
  lookZone.addEventListener('pointerup', endLook);
  lookZone.addEventListener('pointercancel', endLook);

  const bindButton = (id, action) => {
    const btn = $(id);
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); input[action] = true; btn.classList.add('down'); });
    const up = () => btn.classList.remove('down');
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', up);
  };
  bindButton('btn-attack', 'attack');
  bindButton('btn-dodge', 'dodge');
  bindButton('btn-jump', 'jump');
}

// ---------- Main loop ----------
const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  const raw = clock.getDelta();
  const dtReal = Math.min(raw, 0.05);
  elapsed += dtReal;
  trackPerformance(raw);

  const active = playing && !paused;
  let dt = 0;
  if (active) { if (hitstop > 0) hitstop -= dtReal; else dt = dtReal; }

  if (dt > 0) {
    updatePlayer(dt);
    const attackers = { count: enemies.filter((e) => e.alive && (e.state === 'windup' || e.state === 'lunge')).length };
    for (const e of enemies) updateEnemy(e, dt, attackers);
    separateEnemies();
    updateCombo(dt);
  }
  const fxDt = paused ? 0 : (hitstop > 0 ? dtReal * 0.15 : dtReal);
  animateHero(playing ? dt : dtReal);
  updateParticles(fxDt);
  updateFx(fxDt);
  if (!paused) updateWorld(dtReal);
  if (!playing) cam.yaw += dtReal * 0.12;
  updateCamera(dtReal);
  updateNumbers(dtReal);
  updateHud();
  sky.position.copy(camera.position);
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  applyQuality();
});

frame();
