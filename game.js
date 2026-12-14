import * as THREE from 'three';

// Riftbound — Stage 1 prototype.
// Third-person melee foundation: movement, jump, dodge roll, 3-hit combo, one enemy type,
// keyboard/mouse + touch controls and automatic quality scaling for integrated graphics.
// Everything is generated in code: no textures, no models, no backend.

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

const QUALITY_ORDER = ['low', 'medium', 'high'];
const PIXEL_CAP = { low: 0.6, medium: 1, high: 1.5 };
if (save.quality !== 'auto' && !PIXEL_CAP[save.quality]) save.quality = 'auto';
let qualityLevel = save.quality !== 'auto' ? save.quality : (touchMode ? 'medium' : 'high');

// ---------- Scene ----------
const FOG_COLOR = 0xcdeeff;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(FOG_COLOR, 55, 150);
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 450);

scene.add(new THREE.HemisphereLight(0xd8f0ff, 0x7a9a55, 1.5));
const sunLight = new THREE.DirectionalLight(0xfff0d0, 2.1);
sunLight.position.set(40, 70, 25);
scene.add(sunLight);

const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });

// Sky dome with a vertical gradient (follows the camera).
const sky = (() => {
  const geo = new THREE.SphereGeometry(400, 24, 12);
  const top = new THREE.Color(0x4fa8ff), mid = new THREE.Color(0xa9dcff), hor = new THREE.Color(FOG_COLOR);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 400;
    if (y < 0) tmpC.copy(hor);
    else if (y < 0.25) tmpC.copy(hor).lerp(mid, y / 0.25);
    else tmpC.copy(mid).lerp(top, (y - 0.25) / 0.75);
    cols.set([tmpC.r, tmpC.g, tmpC.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  mesh.renderOrder = -1;
  const sun = new THREE.Mesh(new THREE.SphereGeometry(13, 14, 10), new THREE.MeshBasicMaterial({ color: 0xfff2b0, fog: false }));
  sun.position.set(140, 170, -260);
  mesh.add(sun);
  scene.add(mesh);
  return mesh;
})();

// Drifting low-poly clouds.
const clouds = new THREE.Group();
scene.add(clouds);
{
  const cloudMat = lam(0xffffff, { fog: false });
  const puff = new THREE.IcosahedronGeometry(1, 0);
  for (let i = 0; i < 10; i++) {
    const c = new THREE.Group();
    const a = rand() * TAU, r = 70 + rand() * 80;
    c.position.set(Math.cos(a) * r, 42 + rand() * 18, Math.sin(a) * r);
    const n = 3 + Math.floor(rand() * 3);
    for (let j = 0; j < n; j++) {
      const m = new THREE.Mesh(puff, cloudMat);
      m.position.set((j - n / 2) * 4.5 + rand() * 2, rand() * 2, rand() * 3);
      m.scale.setScalar(4 + rand() * 3);
      m.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      c.add(m);
    }
    clouds.add(c);
  }
}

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
  const greens = [0x86d05e, 0x7cc657, 0x93d867, 0x74bd52].map((h) => new THREE.Color(h));
  const rocky = [0xc2b48a, 0xb0a27a].map((h) => new THREE.Color(h));
  const dirt = new THREE.Color(0xd8c48f);
  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const r = Math.hypot(cx, cz);
    let col = greens[Math.floor(rand() * greens.length)];
    if (cy > 6.5) col = rocky[Math.floor(rand() * rocky.length)];
    else if (r > 10.8 && r < 12.6) col = dirt;
    for (let k = 0; k < 3; k++) colors.set([col.r, col.g, col.b], (i + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  scene.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })));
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
const glowCyan = new THREE.MeshBasicMaterial({ color: 0x5ef2ff });
const stoneMat = lam(0xe2dccd);
const stoneDark = lam(0xc9c0ab);
const metalMat = lam(0x8fa0b8);
{
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(10.5, 10), lam(0xeadfc6));
  plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.05; scene.add(plaza);
  const border = new THREE.Mesh(new THREE.RingGeometry(10.5, 11.2, 10), stoneDark);
  border.rotation.x = -Math.PI / 2; border.position.y = 0.06; scene.add(border);
  const inner = new THREE.Mesh(new THREE.RingGeometry(3.4, 3.8, 10), glowCyan);
  inner.rotation.x = -Math.PI / 2; inner.position.y = 0.07; scene.add(inner);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    const x = Math.cos(a) * 9.6, z = Math.sin(a) * 9.6;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.2, 0.32), metalMat);
    post.position.set(x, 1.1, z); scene.add(post);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 0.5), glowCyan);
    lamp.position.set(x, 2.3, z); scene.add(lamp);
    colliders.push({ x, z, r: 0.4 });
  }
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, 0.9, 6), stoneMat);
  pedestal.position.y = 0.45; scene.add(pedestal);
  colliders.push({ x: 0, z: 0, r: 2.0 });
}
const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), lam(0xd06bff, { emissive: 0x8a2be2, emissiveIntensity: 0.6 }));
crystal.position.y = 3.0; crystal.scale.set(0.8, 1.4, 0.8); scene.add(crystal);
const crystalShards = new THREE.Group();
crystalShards.position.y = 3.0; scene.add(crystalShards);
for (let i = 0; i < 3; i++) {
  const s = new THREE.Mesh(new THREE.TetrahedronGeometry(0.28, 0), crystal.material);
  const a = (i / 3) * TAU;
  s.position.set(Math.cos(a) * 1.9, 0, Math.sin(a) * 1.9);
  crystalShards.add(s);
}

// ---------- Trees (instanced) ----------
{
  const count = 64;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 1.7, 6); trunkGeo.translate(0, 0.85, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, lam(0x8a5a3b), count);
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.45, 0), lam(0xffffff), count * 2);
  const greens = [0x4fae4a, 0x5cbf52, 0x45a24a, 0x6acb5a].map((h) => new THREE.Color(h));
  const autumn = [0xf2a541, 0xf27c41].map((h) => new THREE.Color(h));
  let placed = 0, tries = 0;
  while (placed < count && tries < 3000) {
    tries++;
    const a = rand() * TAU, r = 15 + rand() * 50;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const s = 0.8 + rand() * 0.6;
    if (!isFree(x, z, 1.8 * s)) continue;
    const y = heightAt(x, z) - 0.1;
    colliders.push({ x, z, r: 0.55 * s });
    dummy.position.set(x, y, z); dummy.rotation.set(0, rand() * TAU, 0); dummy.scale.setScalar(s); dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);
    const col = rand() < 0.12 ? autumn[Math.floor(rand() * 2)] : greens[Math.floor(rand() * greens.length)];
    dummy.position.set(x, y + 2.4 * s, z); dummy.rotation.set(rand(), rand() * TAU, rand());
    dummy.scale.set(1.15 * s, s, 1.15 * s); dummy.updateMatrix();
    crowns.setMatrixAt(placed * 2, dummy.matrix); crowns.setColorAt(placed * 2, col);
    dummy.position.set(x + (rand() - 0.5) * 0.6 * s, y + 3.5 * s, z + (rand() - 0.5) * 0.6 * s);
    dummy.scale.setScalar(0.78 * s); dummy.updateMatrix();
    crowns.setMatrixAt(placed * 2 + 1, dummy.matrix); crowns.setColorAt(placed * 2 + 1, tmpC.copy(col).offsetHSL(0, 0, 0.05));
    placed++;
  }
  trunks.count = placed; crowns.count = placed * 2;
  scene.add(trunks, crowns);
}

// ---------- Rocks (instanced) ----------
{
  const count = 34;
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), lam(0xffffff), count);
  const greys = [0xa7b0bb, 0xbcc3cb, 0x949eaa].map((h) => new THREE.Color(h));
  let placed = 0, tries = 0;
  while (placed < count && tries < 2000) {
    tries++;
    const a = rand() * TAU, r = 13 + rand() * 50;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const sx = 0.7 + rand() * 1.3;
    if (!isFree(x, z, sx + 0.8)) continue;
    colliders.push({ x, z, r: sx * 0.85 });
    dummy.position.set(x, heightAt(x, z) + 0.15, z);
    dummy.rotation.set(rand(), rand() * TAU, rand());
    dummy.scale.set(sx, 0.5 + rand() * 0.7, sx * (0.8 + rand() * 0.4));
    dummy.updateMatrix();
    rocks.setMatrixAt(placed, dummy.matrix);
    rocks.setColorAt(placed, greys[Math.floor(rand() * greys.length)]);
    placed++;
  }
  rocks.count = placed;
  scene.add(rocks);
}

// ---------- Tech ruins: pillars and crashed panels ----------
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
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.4, 1.8), stoneDark); base.position.y = 0.2; g.add(base);
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.3, h, 1.3), stoneMat); pillar.position.y = h / 2; g.add(pillar);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.16, 1.34), glowCyan); strip.position.y = h * 0.55; g.add(strip);
  const broken = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 1.1), stoneMat);
  broken.position.set(0.1, h + 0.2, 0); broken.rotation.set(0.2, 0.4, 0.35); g.add(broken);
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
  g.add(new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.26, 1.7), metalMat));
  const seam = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 0.12), glowCyan); seam.position.y = 0.15; g.add(seam);
  colliders.push({ x, z, r: 1.4 });
}

// ---------- Grass tufts (instanced, hidden on Low quality) ----------
const grass = (() => {
  const count = 800;
  const geo = new THREE.ConeGeometry(0.09, 0.55, 3); geo.translate(0, 0.27, 0);
  const mesh = new THREE.InstancedMesh(geo, lam(0xffffff), count);
  const shades = [0x5fb84a, 0x6fc955, 0x4ea640, 0x82d463].map((h) => new THREE.Color(h));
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

// ---------- Blob shadows (much cheaper than real shadows) ----------
const shadowGeo = new THREE.CircleGeometry(1, 16); shadowGeo.rotateX(-Math.PI / 2);
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x1d3a1a, transparent: true, opacity: 0.28, depthWrite: false });
function makeShadow(r) {
  const m = new THREE.Mesh(shadowGeo, shadowMat);
  m.scale.setScalar(r); m.renderOrder = 1; scene.add(m);
  return m;
}

// ---------- Particles: one instanced mesh for every spark ----------
const MAX_P = 420;
const pMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_P);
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

// ---------- Slash arcs, shockwaves, flashes (pooled) ----------
function makeArcGeometry(inner, outer, len, segs) {
  const start = -Math.PI / 2 - len / 2;
  const g = new THREE.RingGeometry(inner, outer, segs, 1, start, len);
  const p = g.attributes.position;
  const cols = new Float32Array(p.count * 4);
  const cyan = new THREE.Color(0x5ef2ff), white = new THREE.Color(0xffffff);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const t = clamp((Math.atan2(y, x) - start) / len, 0, 1);
    const radial = (Math.hypot(x, y) - inner) / (outer - inner);
    tmpC.copy(cyan).lerp(white, Math.pow(t, 3));
    cols.set([tmpC.r, tmpC.g, tmpC.b, Math.pow(t, 1.6) * (0.3 + 0.7 * radial)], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 4));
  g.rotateX(-Math.PI / 2);
  return g;
}
const slashGeo = makeArcGeometry(0.7, 2.6, 2.6, 28);
const slashPool = Array.from({ length: 4 }, () => {
  const m = new THREE.Mesh(slashGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  m.rotation.order = 'YXZ'; m.visible = false; m.renderOrder = 2; scene.add(m);
  return { mesh: m, life: 0, max: 0.2, dir: 1 };
});
const shockGeo = new THREE.RingGeometry(0.85, 1, 40); shockGeo.rotateX(-Math.PI / 2);
const shockPool = Array.from({ length: 3 }, () => {
  const m = new THREE.Mesh(shockGeo, new THREE.MeshBasicMaterial({ color: 0xfff1a8, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  m.visible = false; scene.add(m);
  return { mesh: m, life: 0, max: 0.35 };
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
  s.mesh.position.set(player.pos.x, player.pos.y + 1.2, player.pos.z);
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
    s.mesh.scale.setScalar(1 + easeOut(k) * 4.2);
    s.mesh.material.opacity = (1 - k) * 0.85;
    if (s.life <= 0) s.mesh.visible = false;
  }
  for (const f of flashPool) {
    if (f.life <= 0) continue;
    f.life -= dt;
    const k = 1 - Math.max(0, f.life) / f.max;
    f.mesh.scale.setScalar(f.size * (0.4 + k * 1.1));
    f.mesh.material.opacity = (1 - k) * 0.75;
    if (f.life <= 0) f.mesh.visible = false;
  }
}

// ---------- Hero ----------
const heroMats = {
  jacket: lam(0xff8a3d), jacket2: lam(0xe8712b), pants: lam(0x3b4a63), skin: lam(0xffcfa3),
  hair: lam(0x4a2f23), boot: lam(0x2b2f3a), metal: lam(0xa9b6c8), scarf: lam(0x2f80ed),
  glow: new THREE.MeshBasicMaterial({ color: 0x5ef2ff }),
  blade: new THREE.MeshBasicMaterial({ color: 0xc8fdff }),
  bladeGlow: new THREE.MeshBasicMaterial({ color: 0x3fd9f0, transparent: true, opacity: 0.35, depthWrite: false }),
};
function buildHero() {
  const M = heroMats;
  const root = new THREE.Group();
  const rig = new THREE.Group(); rig.position.y = 0.95; root.add(rig);      // pivot for rolls
  const inner = new THREE.Group(); inner.position.y = -0.95; rig.add(inner);
  const box = (parent, w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); parent.add(m); return m;
  };
  const legs = [];
  for (const side of [1, -1]) {
    const pivot = new THREE.Group(); pivot.position.set(side * 0.18, 0.92, 0); inner.add(pivot);
    box(pivot, 0.26, 0.62, 0.3, M.pants, 0, -0.31, 0);
    box(pivot, 0.3, 0.26, 0.4, M.boot, 0, -0.76, 0.05);
    legs.push(pivot);
  }
  const upper = new THREE.Group(); upper.position.y = 0.95; inner.add(upper);
  box(upper, 0.72, 0.72, 0.44, M.jacket, 0, 0.33, 0);
  box(upper, 0.76, 0.14, 0.48, M.boot, 0, 0.0, 0);
  box(upper, 0.8, 0.16, 0.52, M.scarf, 0, 0.71, 0);
  box(upper, 0.2, 0.46, 0.08, M.scarf, 0.2, 0.5, -0.29);
  box(upper, 0.5, 0.52, 0.22, M.metal, 0, 0.36, -0.32);
  box(upper, 0.36, 0.06, 0.02, M.glow, 0, 0.44, -0.44);
  const head = new THREE.Group(); head.position.y = 0.79; upper.add(head);
  box(head, 0.5, 0.48, 0.48, M.skin, 0, 0.26, 0);
  box(head, 0.54, 0.18, 0.52, M.hair, 0, 0.5, -0.02);
  box(head, 0.54, 0.32, 0.14, M.hair, 0, 0.32, -0.21);
  box(head, 0.56, 0.11, 0.08, M.glow, 0, 0.3, 0.24);
  const arms = [];
  for (const side of [1, -1]) {
    const pivot = new THREE.Group(); pivot.position.set(side * 0.48, 0.63, 0); upper.add(pivot);
    box(pivot, 0.22, 0.66, 0.24, M.jacket2, 0, -0.32, 0);
    box(pivot, 0.2, 0.18, 0.22, M.skin, 0, -0.72, 0);
    if (side === 1) { // tech gauntlet on the left arm
      box(pivot, 0.28, 0.3, 0.3, M.metal, 0, -0.5, 0);
      box(pivot, 0.29, 0.06, 0.31, M.glow, 0, -0.42, 0);
    }
    arms.push(pivot);
  }
  const blade = new THREE.Group(); blade.position.set(0, -0.74, 0.02); arms[1].add(blade);
  box(blade, 0.1, 0.26, 0.1, M.boot, 0, 0, 0);
  box(blade, 0.32, 0.07, 0.14, M.metal, 0, -0.16, 0);
  box(blade, 0.07, 1.05, 0.16, M.blade, 0, -0.72, 0);
  box(blade, 0.16, 1.15, 0.26, M.bladeGlow, 0, -0.74, 0);
  scene.add(root);
  return { root, rig, inner, upper, head, legL: legs[0], legR: legs[1], armL: arms[0], armR: arms[1], blade, shadow: makeShadow(0.7) };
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
const cam = { yaw: 0, pitch: 0.32, dist: 7.2, target: new THREE.Vector3(0, 1.55, 6), shake: 0 };
function updateCamera(dt) {
  cam.target.x = damp(cam.target.x, player.pos.x, 12, dt);
  cam.target.z = damp(cam.target.z, player.pos.z, 12, dt);
  cam.target.y = damp(cam.target.y, player.pos.y + 1.55, 8, dt);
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

// ---------- Enemies ----------
const ENEMY_COUNT = 5;
const ENEMY_RADIUS = 0.6;
const enemyGeo = {
  shell: new THREE.IcosahedronGeometry(0.62, 0), eye: new THREE.SphereGeometry(0.2, 10, 8),
  pupil: new THREE.SphereGeometry(0.1, 8, 6), leg: new THREE.BoxGeometry(0.2, 0.36, 0.24),
  antenna: new THREE.CylinderGeometry(0.03, 0.03, 0.45, 5), tip: new THREE.OctahedronGeometry(0.11, 0),
  plate: new THREE.BoxGeometry(0.62, 0.22, 0.3), horn: new THREE.ConeGeometry(0.1, 0.32, 4),
};
const enemyShared = {
  dark: lam(0x3a3550), metal: lam(0xb8c2d2),
  eye: new THREE.MeshBasicMaterial({ color: 0xffffff }), tip: new THREE.MeshBasicMaterial({ color: 0xff4fd8 }),
  barBg: new THREE.MeshBasicMaterial({ color: 0x20304a }), barFill: new THREE.MeshBasicMaterial({ color: 0xff5d73 }),
};
const barBgGeo = new THREE.PlaneGeometry(1, 0.14);
const barFillGeo = new THREE.PlaneGeometry(0.92, 0.08); barFillGeo.translate(0.46, 0, 0);

function buildEnemy() {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const mat = lam(0x9b6bff);
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x1d1a33 });
  const add = (geo, m, x, y, z, parent = body) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
  add(enemyGeo.shell, mat, 0, 0.82, 0).scale.set(1, 0.92, 1);
  add(enemyGeo.plate, enemyShared.metal, 0, 0.55, 0.32);
  add(enemyGeo.eye, enemyShared.eye, 0, 0.92, 0.5);
  add(enemyGeo.pupil, pupilMat, 0, 0.92, 0.66);
  add(enemyGeo.antenna, enemyShared.dark, 0.12, 1.55, -0.05).rotation.z = -0.25;
  add(enemyGeo.tip, enemyShared.tip, 0.18, 1.8, -0.05);
  for (const side of [1, -1]) {
    add(enemyGeo.horn, enemyShared.metal, side * 0.42, 1.22, 0).rotation.z = -side * 0.5;
    add(enemyGeo.leg, enemyShared.dark, side * 0.26, 0.18, 0, root);
  }
  scene.add(root);
  const bar = new THREE.Group();
  bar.add(new THREE.Mesh(barBgGeo, enemyShared.barBg));
  const fill = new THREE.Mesh(barFillGeo, enemyShared.barFill); fill.position.set(-0.46, 0, 0.002); bar.add(fill);
  bar.visible = false; scene.add(bar);
  return {
    root, body, mat, pupilMat, bar, barFill: fill, shadow: makeShadow(0.75),
    vel: new THREE.Vector3(), hp: 40, maxHp: 40, alive: false, state: 'idle', t: 0, cool: 0, flash: 0,
    lift: 0, vy: 0, spawnT: 0, respawn: 0, facing: 0, hopPhase: Math.random() * 5,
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
  e.root.visible = true; e.shadow.visible = true;
  e.root.scale.setScalar(instant ? 1 : 0.01);
  if (!instant) emit(tmpV.copy(e.root.position).setY(e.root.position.y + 0.8), 0xd59bff, 14, { speed: 4, up: 3, life: 0.7, size: 0.12, grav: -2 });
}
enemies.forEach((e) => spawnEnemy(e, true));

function updateEnemy(e, dt, attackers) {
  if (!e.alive) { e.respawn -= dt; if (e.respawn <= 0) spawnEnemy(e); return; }
  const pos = e.root.position;
  e.t += dt;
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
  let mx = 0, mz = 0, speed = 0, faceTarget = false, bodyTilt = 0;

  switch (e.state) {
    case 'idle': {
      if (!e.wander || e.t > e.wanderUntil) {
        const a = Math.random() * TAU, r = 2 + Math.random() * 5;
        e.wander = { x: pos.x + Math.cos(a) * r, z: pos.z + Math.sin(a) * r };
        e.wanderUntil = e.t + 2 + Math.random() * 2.5;
      }
      const wx = e.wander.x - pos.x, wz = e.wander.z - pos.z, wd = Math.hypot(wx, wz);
      if (wd > 0.4) { mx = wx; mz = wz; speed = 1.5; }
      if (playerUp && dist < 15) {
        e.state = 'chase'; e.t = 0;
        popNumber(tmpV.copy(pos).setY(pos.y + 2.2), '!', 'alert');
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
      break;
    }
    case 'windup': {
      faceTarget = true;
      bodyTilt = -0.35 * Math.min(1, e.t / 0.6);
      if (e.t >= 0.6) { e.state = 'lunge'; e.t = 0; e.lx = toX; e.lz = toZ; e.hitDone = false; }
      break;
    }
    case 'lunge': {
      bodyTilt = 0.5;
      const sp = lerp(13, 4, Math.min(1, e.t / 0.26));
      pos.x += e.lx * sp * dt; pos.z += e.lz * sp * dt;
      if (!e.hitDone && dist < 1.35 && Math.abs(player.pos.y - pos.y) < 1.3) { e.hitDone = true; hitPlayer(e); }
      if (e.t >= 0.26) { e.state = 'recover'; e.t = 0; }
      break;
    }
    case 'recover':
      if (e.t >= 0.7) { e.state = 'chase'; e.t = 0; e.cool = 0.6 + Math.random() * 0.8; }
      break;
    case 'hurt':
      bodyTilt = -0.4;
      if (e.t >= 0.32) { e.state = 'chase'; e.t = 0; e.cool = Math.max(e.cool, 0.3); }
      break;
  }

  if (speed > 0) {
    const l = Math.hypot(mx, mz) || 1;
    pos.x += (mx / l) * speed * dt; pos.z += (mz / l) * speed * dt;
    e.facing = angleDamp(e.facing, Math.atan2(mx, mz), 8, dt);
  }
  if (faceTarget) e.facing = angleDamp(e.facing, Math.atan2(toX, toZ), 10, dt);

  // Knockback and pop-up physics.
  pos.x += e.vel.x * dt; pos.z += e.vel.z * dt;
  e.vel.multiplyScalar(Math.exp(-7 * dt));
  pushOut(pos, ENEMY_RADIUS);
  e.vy -= GRAVITY * dt; e.lift += e.vy * dt;
  if (e.lift < 0) { e.lift = 0; e.vy = 0; }
  pos.y = heightAt(pos.x, pos.z) + e.lift;
  e.root.rotation.y = e.facing;

  // Animation: hopping, squash before lunging, flashes.
  const hopping = speed > 0;
  e.hopPhase += dt * (speed > 2 ? 11 : 7);
  e.body.position.y = hopping ? Math.abs(Math.sin(e.hopPhase)) * 0.18 : damp(e.body.position.y, 0, 12, dt);
  let sx = 1, sy = 1;
  if (e.state === 'windup') { const k = Math.min(1, e.t / 0.6); sy = 1 - 0.25 * k; sx = 1 + 0.15 * k; }
  else if (e.state === 'lunge') { sy = 1.15; sx = 0.9; }
  e.body.scale.set(sx, sy, sx);
  e.body.rotation.x = damp(e.body.rotation.x, bodyTilt, 16, dt);
  if (e.flash > 0) { e.mat.emissive.setRGB(1, 1, 1); e.mat.emissiveIntensity = 0.9; }
  else if (e.state === 'windup') { e.mat.emissive.setHex(0xff7a1a); e.mat.emissiveIntensity = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(e.t * 30)); }
  else e.mat.emissiveIntensity = 0;
  e.pupilMat.color.setHex(e.state === 'windup' || e.state === 'lunge' ? 0xff3355 : 0x1d1a33);
  placeEnemyExtras(e);
}

function placeEnemyExtras(e) {
  const pos = e.root.position;
  e.shadow.position.set(pos.x, heightAt(pos.x, pos.z) + 0.04, pos.z);
  e.shadow.scale.setScalar(0.75 * e.root.scale.x / (1 + e.lift * 0.4));
  const showBar = e.alive && e.hp < e.maxHp;
  e.bar.visible = showBar;
  if (showBar) {
    e.bar.position.set(pos.x, pos.y + 2.2, pos.z);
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
    if (pd < 1.0 && pd > 0.001) { a.root.position.x = player.pos.x + (px / pd); a.root.position.z = player.pos.z + (pz / pd); }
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
    spawnShockwave(sx, heightAt(sx, sz), sz);
    emit(tmpV.set(sx, heightAt(sx, sz) + 0.2, sz), 0xe8dcb5, 16, { speed: 7, up: 2.5, life: 0.55, size: 0.14, grav: 10 });
    emit(tmpV, 0x5ef2ff, 10, { speed: 9, up: 3, life: 0.4, size: 0.08, grav: 12 });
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
  const hitPos = tmpB.copy(e.root.position); hitPos.y += 1.0;
  emit(hitPos, 0xfff3b0, heavy ? 16 : 10, { speed: heavy ? 10 : 8, up: 2, life: 0.35, size: 0.09, grav: 18 });
  emit(hitPos, 0x5ef2ff, 6, { speed: 6, up: 1, life: 0.3, size: 0.08, grav: 10 });
  emit(hitPos, 0x9b6bff, 5, { speed: 5, up: 3, life: 0.5, size: 0.12, grav: 20 });
  spawnFlash(hitPos, heavy ? 0xffe08a : 0xffffff, heavy ? 1.2 : 0.8);
  popNumber(hitPos, String(amount), crit ? 'big' : '');
  if (e.hp <= 0) killEnemy(e);
}

function killEnemy(e) {
  e.alive = false;
  e.root.visible = false; e.shadow.visible = false; e.bar.visible = false;
  e.respawn = 4 + Math.random() * 2;
  const p = tmpB.copy(e.root.position); p.y += 0.9;
  emit(p, 0x9b6bff, 22, { speed: 9, up: 4, life: 0.8, size: 0.17, grav: 20 });
  emit(p, 0xffffff, 10, { speed: 7, up: 2, life: 0.4, size: 0.08, grav: 8 });
  emit(p, 0xffd34d, 6, { speed: 4, up: 6, life: 0.9, size: 0.13, grav: 18 });
  spawnFlash(p, 0xd59bff, 1.6);
  scrap += 5; save.scrap = scrap; writeSave();
  popNumber(tmpV.copy(p).setY(p.y + 0.8), '+5 scrap', 'gain');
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
  emit(hitPos, 0xff6b6b, 10, { speed: 7, up: 2, life: 0.4, size: 0.1 });
  popNumber(hitPos, '-12', 'player');
  flashHurt();
  cam.shake = Math.max(cam.shake, 0.35);
  hitstop = 0.04;
  if (p.hp <= 0) { p.state = 'dead'; p.stateT = 0; showToast('Wren is down… returning to the plaza'); }
}

function respawnPlayer() {
  const p = player;
  p.pos.copy(SPAWN); p.vel.set(0, 0, 0); p.vy = 0;
  p.hp = p.maxHp; p.stamina = 100; p.state = 'move'; p.stateT = 0;
  p.invuln = 1.5; p.blink = 1.5; p.facing = Math.PI;
  hero.rig.rotation.x = 0;
  cam.yaw = 0;
  emit(tmpV.copy(p.pos).setY(1), 0x5ef2ff, 20, { speed: 5, up: 4, life: 0.8, size: 0.12, grav: -1 });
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
  emit(tmpV.copy(p.pos).setY(p.pos.y + 0.2), 0xe8dcb5, 8, { speed: 3, up: 1.5, life: 0.45, size: 0.12, grav: 4 });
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
  h.root.position.copy(p.pos);
  h.root.rotation.y = p.facing;
  h.shadow.position.set(p.pos.x, heightAt(p.pos.x, p.pos.z) + 0.04, p.pos.z);
  h.shadow.scale.setScalar(0.7 / (1 + Math.max(0, p.pos.y - heightAt(p.pos.x, p.pos.z)) * 0.3));
  h.root.visible = !(p.blink > 0 && Math.floor(p.blink * 16) % 2 === 0);
  if (dt <= 0) return;

  const speedH = Math.hypot(p.vel.x, p.vel.z);
  const moving = p.state === 'move' && p.grounded ? clamp(speedH / RUN_SPEED, 0, 1) : 0;
  p.moveAmt = damp(p.moveAmt, moving, 10, dt);
  p.walkPhase += dt * (4 + 7 * p.moveAmt);
  const s = Math.sin(p.walkPhase);

  let legL = s * 0.85 * p.moveAmt, legR = -s * 0.85 * p.moveAmt;
  let armLx = -s * 0.6 * p.moveAmt, armRx = -0.5 + s * 0.25 * p.moveAmt;
  let armLz = 0.08, armRz = -0.08, bladeX = -1.1;
  let twist = 0, lean = 0.12 * p.moveAmt, roll = 0;
  let bob = Math.abs(s) * 0.07 * p.moveAmt + Math.sin(elapsed * 2.2) * 0.015;

  if (!p.grounded && p.state === 'move') { legL = -0.7; legR = 0.35; armLz = 0.6; armRz = -0.4; armLx = -0.4; }

  if (p.state === 'attack') {
    const A = ATTACKS[p.comboIndex], t = p.stateT;
    if (A.type === 'slash') {
      twist = swingCurve(t, A.hit, A.dur) * A.dir * 1.1;
      const raise = t < A.dur - 0.12 ? smoothstep(0, 0.07, t) : 1 - smoothstep(A.dur - 0.12, A.dur, t);
      armRx = lerp(-0.5, -1.45, raise); armRz = lerp(-0.08, -0.25, raise);
      bladeX = lerp(-1.1, -0.3, raise);
      armLx = lerp(armLx, -0.6, raise); armLz = 0.35;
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
      bob += jump * 0.55;
      legL = -0.5 * jump; legR = -0.2 * jump;
    }
  } else if (p.state === 'roll') {
    const k = clamp(p.stateT / ROLL_TIME, 0, 1);
    roll = easeInOut(k) * TAU;
    const tuck = Math.sin(Math.PI * k);
    legL = legR = -1.3 * tuck; armLx = armRx = -1.1 * tuck;
    bob = -0.42 * tuck; lean = 0;
  } else if (p.state === 'hurt') {
    lean = -0.35 * (1 - p.stateT / HURT_TIME); armLz = 0.5; armRz = -0.5;
  } else if (p.state === 'dead') {
    roll = -1.4 * Math.min(1, p.stateT * 3); bob = -0.6; armLz = 0.9; armRz = -0.9;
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
  h.inner.position.y = damp(h.inner.position.y, bob - 0.95 + 0.95, 25, dt);
}

// ---------- World ambience ----------
let moteTimer = 0;
function updateWorld(dt) {
  crystal.rotation.y += dt * 0.6;
  crystal.position.y = 3.0 + Math.sin(elapsed * 1.4) * 0.2;
  crystalShards.rotation.y -= dt * 0.9;
  crystalShards.position.y = crystal.position.y;
  clouds.rotation.y += dt * 0.004;
  moteTimer -= dt;
  if (moteTimer <= 0) {
    moteTimer = 0.18;
    emit(tmpV.set((Math.random() - 0.5) * 2, 2.2 + Math.random(), (Math.random() - 0.5) * 2), 0xe3a6ff, 1, { speed: 1, up: 1.2, life: 1.6, size: 0.08, grav: -0.6, drag: 0.5 });
  }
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
  if (raw > 0.25) return; // tab switch or hitch, ignore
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
  $('save-line').textContent = save.scrap > 0 ? `Scrap collected: ${save.scrap} · Best combo: ${save.bestCombo}` : '';
}
updateSaveLine();

function setPaused(v) {
  if (!playing) return;
  paused = v;
  $('pause-screen').classList.toggle('hidden', !v);
  if (v) {
    for (const k of Object.keys(keys)) keys[k] = false;
    stick.x = stick.y = 0;
    $('pause-stats').textContent = `Scrap: ${scrap} · Best combo: ${save.bestCombo}`;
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
  showToast('Clear the rift-spawn! Chain hits for combos.', 3);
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
  updateWorld(dtReal);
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
