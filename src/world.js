import { THREE, V, TAU, smoothstep, rnd, scene, LOOK, toon, OUTLINE, outline, basic, glowMat, mesh, MOON_DIR } from './core.js';

function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const rand = seeded(20261214);
const tmpC = new THREE.Color(), dummy = new THREE.Object3D();

export const PLAY_RADIUS = 60;
export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  const rolling = Math.sin(x * 0.09) * Math.cos(z * 0.08) * 1.4 + Math.sin(x * 0.035 + z * 0.05) * 1.8;
  return rolling * smoothstep(22, 50, r) + smoothstep(56, 84, r) * 16;
}
export const colliders = [];
export function isFree(x, z, r) { for (const c of colliders) if (Math.hypot(x - c.x, z - c.z) < c.r + r) return false; return true; }
export function pushOut(pos, r) {
  for (const c of colliders) { const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), min = c.r + r; if (d < min && d > 1e-4) { pos.x = c.x + dx / d * min; pos.z = c.z + dz / d * min; } }
  const d = Math.hypot(pos.x, pos.z); if (d > PLAY_RADIUS) { pos.x *= PLAY_RADIUS / d; pos.z *= PLAY_RADIUS / d; }
}

// Sky dome with stars and moon.
export const sky = (() => {
  const geo = new THREE.SphereGeometry(400, 24, 12), top = new THREE.Color(LOOK.skyTop), mid = new THREE.Color(LOOK.skyMid), hor = new THREE.Color(LOOK.skyHorizon);
  const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 400; if (y < 0) tmpC.copy(hor); else if (y < 0.2) tmpC.copy(hor).lerp(mid, y / 0.2); else tmpC.copy(mid).lerp(top, (y - 0.2) / 0.8); cols.set([tmpC.r, tmpC.g, tmpC.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); m.renderOrder = -2;
  const sp = []; for (let i = 0; i < 700; i++) { const a = rand() * TAU, y = 0.12 + rand() * 0.88, r = Math.sqrt(1 - y * y); sp.push(Math.cos(a) * r * 380, y * 380, Math.sin(a) * r * 380); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  m.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe6ff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, depthWrite: false })));
  const moon = new THREE.Mesh(new THREE.SphereGeometry(18, 24, 16), new THREE.MeshBasicMaterial({ color: 0xdfe6ff, fog: false })); moon.position.copy(MOON_DIR).multiplyScalar(330);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(36, 24, 16), new THREE.MeshBasicMaterial({ color: 0x9fb3ff, fog: false, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false })); halo.position.copy(moon.position);
  m.add(moon, halo); scene.add(m); return m;
})();

// Terrain.
{
  let geo = new THREE.PlaneGeometry(240, 240, 96, 96); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
  geo = geo.toNonIndexed(); geo.computeVertexNormals();
  const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
  const greens = [0x2c3d33, 0x30433a, 0x283a30, 0x34483c].map((h) => new THREE.Color(h)), rocky = [0x3e4452, 0x464d5c].map((h) => new THREE.Color(h)), path = new THREE.Color(0x4a4f5e);
  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3, cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3, r = Math.hypot(cx, cz);
    let col = greens[Math.floor(rand() * 4)]; if (cy > 6.5) col = rocky[Math.floor(rand() * 2)]; else if (r > 10.8 && r < 12.6) col = path;
    for (let k = 0; k < 3; k++) colors.set([col.r, col.g, col.b], (i + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  scene.add(new THREE.Mesh(geo, toon(0xffffff, { vertexColors: true })));
}

// Plaza and rift crystal.
const runeGlow = basic(LOOK.cyan), stoneMat = toon(0x5a5e6e), stoneDark = toon(0x3a3f4e), metalMat = toon(0x4a5568);
function addOutlined(geo, mat, x, y, z, parent = scene, s = 1.05) { const m = mesh(geo, mat, parent, x, y, z); outline(m, s); return m; }
{
  mesh(new THREE.CircleGeometry(10.5, 10), toon(0x3a3f4e), scene, 0, 0.05, 0, { rot: [-Math.PI / 2, 0, 0] });
  mesh(new THREE.RingGeometry(10.5, 11.2, 10), toon(0x2c303c), scene, 0, 0.06, 0, { rot: [-Math.PI / 2, 0, 0] });
  mesh(new THREE.RingGeometry(3.4, 3.8, 10), runeGlow, scene, 0, 0.07, 0, { rot: [-Math.PI / 2, 0, 0] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3, x = Math.cos(a) * 9.6, z = Math.sin(a) * 9.6;
    addOutlined(new THREE.BoxGeometry(0.32, 2.2, 0.32), toon(0x2c303c), x, 1.1, z);
    mesh(new THREE.BoxGeometry(0.5, 0.26, 0.5), runeGlow, scene, x, 2.3, z);
    mesh(new THREE.SphereGeometry(0.7, 10, 8), glowMat(LOOK.cyan, 0.12), scene, x, 2.3, z);
    colliders.push({ x, z, r: 0.4 });
  }
  addOutlined(new THREE.CylinderGeometry(1.5, 1.9, 0.9, 6), stoneMat, 0, 0.45, 0);
  colliders.push({ x: 0, z: 0, r: 2.0 });
}
const crystal = mesh(new THREE.OctahedronGeometry(1.1, 0), basic(LOOK.magenta), scene, 0, 3, 0, { scale: [0.8, 1.4, 0.8] });
const crystalAura = mesh(new THREE.SphereGeometry(1.9, 16, 12), glowMat(LOOK.magenta, 0.16), scene, 0, 3, 0);
const crystalLight = new THREE.PointLight(LOOK.magenta, 30, 16, 2); crystalLight.position.set(0, 3, 0); scene.add(crystalLight);

// Trees, rocks, ruins (instanced where possible, with outlines).
{
  const count = 64, trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 1.7, 7); trunkGeo.translate(0, 0.85, 0);
  const crownGeo = new THREE.IcosahedronGeometry(1.45, 1);
  const trunks = new THREE.InstancedMesh(trunkGeo, toon(0x2a1f1c), count), trunkOl = new THREE.InstancedMesh(trunkGeo, OUTLINE, count);
  const crowns = new THREE.InstancedMesh(crownGeo, toon(0xffffff), count * 2), crownOl = new THREE.InstancedMesh(crownGeo, OUTLINE, count * 2);
  const greens = [0x263a35, 0x2f4a3f, 0x2a4038, 0x335044].map((h) => new THREE.Color(h)), spirit = new THREE.Color(0x3a2d5a);
  const setPair = (a, b, i, x, y, z, sx, sy, sz, rx, ry, rz) => { dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); a.setMatrixAt(i, dummy.matrix); dummy.scale.multiplyScalar(1.06); dummy.updateMatrix(); b.setMatrixAt(i, dummy.matrix); };
  let placed = 0, tries = 0;
  while (placed < count && tries++ < 3000) {
    const a = rand() * TAU, r = 15 + rand() * 50, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 0.8 + rand() * 0.6;
    if (!isFree(x, z, 1.8 * s)) continue;
    const y = heightAt(x, z) - 0.1; colliders.push({ x, z, r: 0.55 * s });
    setPair(trunks, trunkOl, placed, x, y, z, s, s, s, 0, rand() * TAU, 0);
    const col = rand() < 0.08 ? spirit : greens[Math.floor(rand() * 4)];
    setPair(crowns, crownOl, placed * 2, x, y + 2.4 * s, z, 1.15 * s, s, 1.15 * s, rand(), rand() * TAU, rand()); crowns.setColorAt(placed * 2, col);
    setPair(crowns, crownOl, placed * 2 + 1, x + (rand() - 0.5) * 0.6 * s, y + 3.5 * s, z + (rand() - 0.5) * 0.6 * s, 0.78 * s, 0.78 * s, 0.78 * s, rand(), rand() * TAU, rand());
    crowns.setColorAt(placed * 2 + 1, tmpC.copy(col).offsetHSL(0, 0, 0.03)); placed++;
  }
  trunks.count = trunkOl.count = placed; crowns.count = crownOl.count = placed * 2; scene.add(trunks, trunkOl, crowns, crownOl);
}
{
  const count = 34, geo = new THREE.DodecahedronGeometry(1, 0), rocks = new THREE.InstancedMesh(geo, toon(0xffffff), count), rocksOl = new THREE.InstancedMesh(geo, OUTLINE, count);
  const greys = [0x4a5060, 0x545a6a, 0x40465a].map((h) => new THREE.Color(h)); let placed = 0, tries = 0;
  while (placed < count && tries++ < 2000) {
    const a = rand() * TAU, r = 13 + rand() * 50, x = Math.cos(a) * r, z = Math.sin(a) * r, sx = 0.7 + rand() * 1.3;
    if (!isFree(x, z, sx + 0.8)) continue; colliders.push({ x, z, r: sx * 0.85 });
    const sy = 0.5 + rand() * 0.7, sz = sx * (0.8 + rand() * 0.4);
    dummy.position.set(x, heightAt(x, z) + 0.15, z); dummy.rotation.set(rand(), rand() * TAU, rand()); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); rocks.setMatrixAt(placed, dummy.matrix);
    dummy.scale.multiplyScalar(1.05); dummy.updateMatrix(); rocksOl.setMatrixAt(placed, dummy.matrix); rocks.setColorAt(placed, greys[Math.floor(rand() * 3)]); placed++;
  }
  rocks.count = rocksOl.count = placed; scene.add(rocks, rocksOl);
}
for (let i = 0; i < 9; i++) {
  let x = 0, z = 0, ok = false; for (let t = 0; t < 60 && !ok; t++) { const a = rand() * TAU, r = 18 + rand() * 36; x = Math.cos(a) * r; z = Math.sin(a) * r; ok = isFree(x, z, 2.5); }
  if (!ok) continue;
  const h = 2 + rand() * 3.5, g = new THREE.Group(); g.position.set(x, heightAt(x, z), z); g.rotation.y = rand() * TAU; scene.add(g);
  addOutlined(new THREE.BoxGeometry(1.8, 0.4, 1.8), stoneDark, 0, 0.2, 0, g); addOutlined(new THREE.BoxGeometry(1.3, h, 1.3), stoneMat, 0, h / 2, 0, g, 1.04);
  mesh(new THREE.BoxGeometry(1.34, 0.16, 1.34), runeGlow, g, 0, h * 0.55, 0); mesh(new THREE.BoxGeometry(1.6, 0.5, 1.6), glowMat(LOOK.cyan, 0.1), g, 0, h * 0.55, 0);
  addOutlined(new THREE.BoxGeometry(1.1, 0.6, 1.1), stoneMat, 0.1, h + 0.2, 0, g).rotation.set(0.2, 0.4, 0.35);
  colliders.push({ x, z, r: 1.05 });
}
for (let i = 0; i < 6; i++) {
  let x = 0, z = 0, ok = false; for (let t = 0; t < 60 && !ok; t++) { const a = rand() * TAU, r = 16 + rand() * 40; x = Math.cos(a) * r; z = Math.sin(a) * r; ok = isFree(x, z, 2.6); }
  if (!ok) continue;
  const g = new THREE.Group(); g.position.set(x, heightAt(x, z) + 0.35, z); g.rotation.set((rand() - 0.5) * 0.5, rand() * TAU, (rand() - 0.5) * 0.6); scene.add(g);
  addOutlined(new THREE.BoxGeometry(2.8, 0.26, 1.7), metalMat, 0, 0, 0, g, 1.04); mesh(new THREE.BoxGeometry(2.4, 0.06, 0.12), runeGlow, g, 0, 0.15, 0);
  colliders.push({ x, z, r: 1.4 });
}
export const grass = (() => {
  const count = 800, geo = new THREE.ConeGeometry(0.09, 0.55, 3); geo.translate(0, 0.27, 0);
  const m = new THREE.InstancedMesh(geo, toon(0xffffff), count), shades = [0x2f4a3f, 0x355244, 0x2a4238, 0x3b5a4a].map((h) => new THREE.Color(h));
  for (let i = 0; i < count; i++) {
    let x, z; do { const a = rand() * TAU, r = 3 + rand() * 58; x = Math.cos(a) * r; z = Math.sin(a) * r; } while (Math.hypot(x, z) < 11.4);
    dummy.position.set(x, heightAt(x, z), z); dummy.rotation.set((rand() - 0.5) * 0.4, rand() * TAU, (rand() - 0.5) * 0.4); dummy.scale.setScalar(0.7 + rand() * 0.8); dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, shades[Math.floor(rand() * 4)]);
  }
  scene.add(m); return m;
})();
{
  const count = 70, fl = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.13, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), count), cols = [0x7fe7ff, 0xb18bff, 0x9fffd8].map((h) => new THREE.Color(h));
  for (let i = 0; i < count; i++) { let x, z; do { const a = rand() * TAU, r = 12 + rand() * 48; x = Math.cos(a) * r; z = Math.sin(a) * r; } while (!isFree(x, z, 0.5));
    dummy.position.set(x, heightAt(x, z) + 0.25, z); dummy.rotation.set(0, rand() * TAU, 0); dummy.scale.set(1, 1.4, 1); dummy.updateMatrix(); fl.setMatrixAt(i, dummy.matrix); fl.setColorAt(i, cols[i % 3]); }
  scene.add(fl);
}
const FF = 90;
const fireflies = (() => {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(FF * 3);
  for (let i = 0; i < FF; i++) { pos[i * 3] = (rand() - 0.5) * 44; pos[i * 3 + 1] = 1; pos[i * 3 + 2] = (rand() - 0.5) * 44; }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x9fffd8, size: 0.16, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  p.frustumCulled = false; scene.add(p); return p;
})();

let el = 0;
export function updateWorld(dt, ppos) {
  el += dt;
  crystal.rotation.y += dt * 0.6; crystal.position.y = 3 + Math.sin(el * 1.4) * 0.2; crystalAura.position.y = crystal.position.y;
  crystalAura.scale.setScalar(1 + Math.sin(el * 2.2) * 0.06); crystalLight.intensity = 28 + Math.sin(el * 2.2) * 4;
  const fp = fireflies.geometry.attributes.position, half = 22;
  for (let i = 0; i < FF; i++) {
    let x = fp.getX(i) + Math.sin(el * 0.7 + i) * dt * 0.6, z = fp.getZ(i) + Math.cos(el * 0.5 + i * 1.3) * dt * 0.6;
    if (x - ppos.x > half) x -= half * 2; else if (ppos.x - x > half) x += half * 2;
    if (z - ppos.z > half) z -= half * 2; else if (ppos.z - z > half) z += half * 2;
    fp.setXYZ(i, x, heightAt(x, z) + 0.8 + (Math.sin(el * 0.9 + i * 2.1) + 1) * 1.2, z);
  }
  fp.needsUpdate = true; fireflies.material.opacity = 0.65 + Math.sin(el * 2) * 0.2;
}
