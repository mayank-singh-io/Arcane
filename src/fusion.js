import { THREE, V, TAU, clamp, rnd, easeOut, G, scene, toon, basic, glowMat, mesh, GEO } from './core.js';
import { GL, SM, R, sp, burst, converge, addFx, tick, after, flash, shock, decal, cracks, bolt, magicCircle, beam, proj, groundFire, debris, bigBoom, popNumber } from './fx.js';
import { heightAt } from './world.js';
import { player, hero } from './hero.js';
import { hurtEnemy } from './enemies.js';
import { registerFusion, applyStatus, slots, setSlot, ELEMENTS, ORDER, fusionName } from './spells.js';
import { densest } from './summons.js';

// ================= Helpers =================
const rmp = (...h) => h.map((x) => new THREE.Color(x));
const RV = rmp(0xffffff, 0xe0c8ff, 0x9a5cff, 0x4a1a8a, 0x14081f), RW = rmp(0xffffff, 0xc8ecff, 0x4fa8ff, 0x1a4a9a), RWIND = rmp(0xffffff, 0xe8fff2, 0xbff5d8, 0x6fae96);
const REARTH = rmp(0xfff1c0, 0xd8b880, 0xa0783a, 0x4a3a2a), RCRY = rmp(0xffffff, 0xffd0f4, 0xff7ae0, 0x8a3ad0), RBLK = rmp(0x3a1a5a, 0x1e0e30, 0x100818, 0x141a2e);
const RCLOUD = rmp(0x3a3a50, 0x2a2a3e, 0x1a2033), RMIST = rmp(0xe8fbff, 0x9fd8f0, 0x34507a), RTOX = rmp(0xe0ffb0, 0x9adf4a, 0x6a3aa0, 0x2a1438), RHOLY = rmp(0xfff6d8, 0xffe8a8, 0xb8a070);
const live = () => G.enemies.filter((e) => e.alive && e.spawnT <= 0);
const near = (p, r) => live().filter((e) => Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < r + e.radius);
const coreOf = (e) => new V(e.pos.x, e.pos.y + e.coreH, e.pos.z);
const ground = (p) => p.setY(heightAt(p.x, p.z));
function nearestTo(p, r) { let b = null, bd = r; for (const e of live()) { const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z); if (d < bd) { bd = d; b = e; } } return b; }
function hit(e, d, col, o = {}) { if (!e || !e.alive) return; const f = o.from || player.pos, dx = e.pos.x - f.x, dz = e.pos.z - f.z, l = Math.hypot(dx, dz) || 1; hurtEnemy(e, d, { kind: 'spell', dir: o.dir || { x: dx / l, z: dz / l }, push: o.push ?? 3, heavy: o.heavy, up: o.up, light: o.light, color: col }); }
function hits(n, stop = 0.06, shake = 0.25) { if (n) { G.addCombo(n); G.hitstop = Math.max(G.hitstop || 0, stop); G.shake = Math.max(G.shake || 0, shake); } }
function sky(c, k) { G.skyFlash = Math.max(G.skyFlash || 0, k); if (G.skyCol) G.skyCol.set(c); }
function heal(n) { player.hp = Math.min(player.maxHp, player.hp + n); }
function every(iv) { let t = 0; return (dt) => { t -= dt; if (t <= 0) { t += iv; if (t <= 0) t = iv; return true; } return false; }; }
function pullIn(p, r, str, dt) { for (const e of near(p, r)) { const dx = p.x - e.pos.x, dz = p.z - e.pos.z, d = Math.hypot(dx, dz) || 1; e.vel.x += dx / d * str * dt / e.mass; e.vel.z += dz / d * str * dt / e.mass; } }
function chase(pos, r, speed, dt) { const t = nearestTo(pos, r); if (t) { const dx = t.pos.x - pos.x, dz = t.pos.z - pos.z, d = Math.hypot(dx, dz) || 1; pos.x += dx / d * Math.min(d, speed * dt); pos.z += dz / d * Math.min(d, speed * dt); } ground(pos); }
function swirl(pos, r, h, ramp, n = 8, spd = 6) { for (let i = 0; i < n; i++) { const y = rnd(0, h), rr = r * (0.3 + 0.7 * y / h), a = Math.random() * TAU; sp(GL, pos.x + Math.cos(a) * rr, pos.y + y, pos.z + Math.sin(a) * rr, -Math.sin(a) * rr * spd, rnd(1, 3), Math.cos(a) * rr * spd, ramp, 0.5, 0.35, 0.15, 0.9, 0, 0.5); } }
function segDist(p, a, b) { const abx = b.x - a.x, abz = b.z - a.z, l2 = abx * abx + abz * abz || 1; const t = clamp(((p.x - a.x) * abx + (p.z - a.z) * abz) / l2, 0, 1); return Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t)); }
const SPK = new THREE.ConeGeometry(0.24, 1.5, 6).translate(0, 0.75, 0), iceM = toon(0xbfefff, { emissive: 0x2a7fb0, emissiveIntensity: 0.5 });
function spikeAt(x, z, mat, s, hold) { const y = heightAt(x, z), m = mesh(SPK, mat, scene, x, y - 0.05, z, { rot: [rnd(-0.3, 0.3), 0, rnd(-0.3, 0.3)], ol: 1.08 }); m.scale.set(s, 0.01, s); const tot = hold + 0.4; addFx(tot, (k) => { const t = k * tot, sy = t < 0.1 ? t / 0.1 : t < hold ? 1 : Math.max(0.01, 1 - (t - hold) / 0.3); m.scale.set(s, s * sy, s); }, () => scene.remove(m)); }
function crystalMesh(p, s, c) { return mesh(new THREE.OctahedronGeometry(1, 0), toon(c, { emissive: c, emissiveIntensity: 0.5 }), scene, p.x, p.y, p.z, { scale: [s, s * 1.8, s], ol: 1.06 }); }
function flower(p, pc, cc) { const g = new THREE.Group(); g.position.copy(p); scene.add(g); mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.6, 5), toon(0x3f6a2a), g, 0, 0.3, 0); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; mesh(new THREE.OctahedronGeometry(0.14, 0), toon(pc, { emissive: pc, emissiveIntensity: 0.4 }), g, Math.cos(a) * 0.18, 0.65, Math.sin(a) * 0.18, { scale: [0.6, 0.6, 1.6], rot: [0, -a, 0], ol: 1.1 }); } mesh(GEO.sph, basic(cc), g, 0, 0.65, 0, { scale: [0.09, 0.09, 0.09] }); return g; }
function makeTree(p, s, tc, lc, gc) { const g = new THREE.Group(); g.position.copy(p); scene.add(g); mesh(new THREE.CylinderGeometry(0.25 * s, 0.4 * s, 2.6 * s, 8), toon(tc), g, 0, 1.3 * s, 0, { ol: 1.05 }); [[0, 3, 0, 1.3], [0.8, 2.6, 0.3, 0.9], [-0.7, 2.7, -0.4, 0.9], [0.1, 3.6, -0.5, 0.8]].forEach(([x, y, z, r]) => mesh(GEO.sph, toon(lc, { emissive: lc, emissiveIntensity: 0.25 }), g, x * s, y * s, z * s, { scale: [r * s, r * s * 0.85, r * s], ol: 1.04 })); mesh(GEO.sph, glowMat(gc, 0.25), g, 0, 3 * s, 0, { scale: [2 * s, 1.7 * s, 2 * s] }); return g; }
function rootSpike(q) { const g = new THREE.Group(); g.position.copy(q); g.rotation.set(rnd(-0.3, 0.3), rnd(0, TAU), rnd(-0.3, 0.3)); scene.add(g); mesh(new THREE.CylinderGeometry(0.12, 0.5, 3.5, 8), toon(0x5a3a24), g, 0, 1.75, 0, { rot: [0, 0, 0.25], ol: 1.05 }); for (let j = 0; j < 3; j++) mesh(new THREE.ConeGeometry(0.2, 0.5, 5), toon(0x4f8a3a), g, rnd(-0.4, 0.4), 1 + j * 0.8, rnd(-0.4, 0.4), { rot: [rnd(-1, 1), 0, rnd(-1, 1)], ol: 1.1 }); g.scale.set(1, 0.01, 1); addFx(1.4, (k) => { const s = k < 0.1 ? k / 0.1 : k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25; g.scale.set(1, Math.max(0.01, s), 1); }, () => scene.remove(g)); burst(GL, q, R.green, 16, { speed: 4, up: 4, life: 0.6, size: [0.12, 0.04] }); }
function riftPortal(p, r, life) { const g = new THREE.Group(); g.position.copy(p); g.rotation.x = -Math.PI / 2; scene.add(g); const d = mesh(GEO.disc, new THREE.MeshBasicMaterial({ color: 0x0a0410, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }), g); d.scale.setScalar(r); const s = mesh(GEO.disc, glowMat(0x9a5cff, 0.4, THREE.DoubleSide), g, 0, 0, 0.02); s.scale.setScalar(r * 1.15); addFx(life, (k) => { g.rotation.z += 0.05; g.scale.setScalar(Math.min(1, k * 6) * (k > 0.85 ? (1 - k) / 0.15 : 1) + 0.01); }, () => scene.remove(g)); }
function tentacle(q) { const g = new THREE.Group(); g.position.copy(q); scene.add(g); let par = g; for (let i = 0; i < 5; i++) { const s = new THREE.Group(); s.position.y = i ? 0.5 : 0; par.add(s); mesh(new THREE.ConeGeometry(0.28 - i * 0.05, 0.6, 6), toon(0x14203a, { emissive: 0x1a2a6a, emissiveIntensity: 0.4 }), s, 0, 0.3, 0, { ol: 1.08 }); s.rotation.z = 0.25; par = s; } g.scale.set(1, 0.01, 1); addFx(1.2, (k) => { const s = k < 0.25 ? k / 0.25 : k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3; g.scale.set(1, Math.max(0.01, s), 1); g.rotation.y += 0.05; }, () => scene.remove(g)); for (const e of near(q, 1.6)) { hit(e, 10, 0x4fa8ff, { from: q, push: 2, up: 4 }); G.addCombo(1); } }
function feather(a, e) { const m = mesh(new THREE.PlaneGeometry(0.15, 0.6), glowMat(0xfff1b0, 0.9, THREE.DoubleSide), scene, a.x, a.y, a.z); scene.remove(m); const to = e && e.alive ? coreOf(e) : a.clone().add(new V(rnd(-5, 5), -1, rnd(-5, 5))); proj(m, a, to, 0.3, 1, (q) => sp(GL, q.x, q.y, q.z, 0, 0, 0, R.gold, 0.3, 0.15, 0.02, 1, 0, 0), () => { burst(GL, to, R.gold, 8, { speed: 3, life: 0.3, size: [0.1, 0.03] }); if (e && e.alive) { hit(e, 10, 0xffd27a, { push: 1 }); G.addCombo(1); } }); }
function wave(f, color, ramp, onHit, iceTrail) {
  const start = player.pos.clone().addScaledVector(f, 1), right = new V(f.z, 0, -f.x), g = new THREE.Group();
  mesh(new THREE.BoxGeometry(6, 2.2, 0.7), toon(color, { emissive: color, emissiveIntensity: 0.3, transparent: true, opacity: 0.85 }), g, 0, 1.1, 0, { ol: 1.03 }); mesh(new THREE.BoxGeometry(6.1, 0.25, 0.9), glowMat(0xffffff, 0.6), g, 0, 2.2, 0.1);
  g.rotation.y = Math.atan2(f.x, f.z); scene.add(g); const hs = new Set(); let lastT = 0;
  addFx(0.9, (k) => { const d = k * 10; g.position.copy(start).addScaledVector(f, d); ground(g.position); g.scale.set(1, Math.sin(Math.PI * Math.min(1, k * 1.2)) + 0.05, 1);
    for (let i = 0; i < 5; i++) { const q = g.position.clone().addScaledVector(right, rnd(-3, 3)); sp(GL, q.x, q.y + 2.1 * g.scale.y, q.z, f.x * 4 + rnd(-1, 1), rnd(1, 3), f.z * 4 + rnd(-1, 1), ramp, 0.5, 0.15, 0.05, 1, 8, 1); }
    if (iceTrail && d - lastT > 1) { lastT = d; for (let s = -2; s <= 2; s += 2) { const q = g.position.clone().addScaledVector(right, s); spikeAt(q.x, q.z, iceM, 0.8, 1.5); } }
    for (const e of live()) { if (hs.has(e)) continue; const dx = e.pos.x - start.x, dz = e.pos.z - start.z, al = dx * f.x + dz * f.z, lat = Math.abs(dx * f.z - dz * f.x); if (al > 0 && al < d + 0.5 && lat < 3.2 + e.radius) { hs.add(e); onHit(e); G.addCombo(1); } } }, () => scene.remove(g));
}

// ================= The 31 fusions =================
const F = {};
F['fire+light'] = { name: 'Solar Flare', cost: 55, cd: 9, range: 14, fn(c) {
  const p = c.pt.clone(), sun = p.clone().setY(p.y + 6), orb = mesh(GEO.sph, glowMat(0xffe08a, 0.9), scene, sun.x, sun.y, sun.z), halo = mesh(GEO.sph, glowMat(0xff9a3a, 0.35), scene, sun.x, sun.y, sun.z);
  addFx(0.7, (k) => { orb.scale.setScalar(0.2 + k * 1.1); halo.scale.setScalar(0.5 + k * 2.4); converge(sun, R.gold, 3, 4, 0.3, 0.3); }, () => {
    scene.remove(orb, halo); flash(sun, 0xffffff, 3, 0.2); sky(0xb08a3a, 0.8); shock(p, 0xffd27a, 6);
    const tg = near(p, 8); (tg.length ? tg : [null]).forEach((e, i) => after(i * 0.05, () => { const q = e ? coreOf(e) : p.clone(); beam(sun, q, 0xffd27a, 0.9, 0.35); beam(sun, q, 0xffffff, 0.35, 0.25); groundFire(ground(q.clone()), 2); if (e && e.alive) { hit(e, 30, 0xffd27a, { from: sun, push: 4 }); applyStatus(e, 'burn', 3); } }));
    hits(tg.length, 0.08, 0.4); }); } };
F['fire+nature'] = { name: 'Wildfire', cost: 50, cd: 9, range: 12, fn(c) {
  const p = c.pt.clone(), hs = new Set(); magicCircle(scene, p.clone().setY(p.y + 0.07), false, 0x9adf4a, 1.5, 2);
  tick(1.6, (dt, k) => { const r = 0.5 + k * 7; for (let i = 0; i < 3; i++) { const a = Math.random() * TAU, q = ground(p.clone().add(new V(Math.cos(a) * r, 0, Math.sin(a) * r))); if (Math.random() < 0.35) groundFire(q, 2.5); sp(GL, q.x, q.y + 0.2, q.z, 0, rnd(1, 3), 0, Math.random() < 0.5 ? R.fire : R.green, 0.6, 0.3, 0.05, 1, -1, 1); }
    for (const e of near(p, r)) { if (hs.has(e)) continue; hs.add(e); hit(e, 14, 0xff7a2e, { from: p, push: 2 }); applyStatus(e, 'burn', 4); applyStatus(e, 'poison', 4); G.addCombo(1); } }); } };
F['crystal+fire'] = { name: 'Prism Inferno', cost: 55, cd: 10, range: 12, fn(c) {
  const p = c.pt.clone().setY(c.pt.y + 1.4), pr = crystalMesh(p, 0.5, 0xff9a5a), tk = every(0.15), dr = every(0.07);
  tick(2.2, (dt) => { pr.rotation.y += dt * 3; const base = G.time * 2.2, hn = tk(dt), dn = dr(dt); let n = 0;
    for (let i = 0; i < 6; i++) { const a = base + i * TAU / 6, d = new V(Math.cos(a), 0, Math.sin(a)); if (dn) beam(p, p.clone().addScaledVector(d, 8), i % 2 ? 0xff7a2e : 0xff7ae0, 0.25, 0.08);
      if (hn) for (const e of live()) { const ex = e.pos.x - p.x, ez = e.pos.z - p.z, al = ex * d.x + ez * d.z, lat = Math.abs(ex * d.z - ez * d.x); if (al > 0 && al < 8 && lat < 0.6 + e.radius) { hit(e, 5, 0xff7a2e, { light: true, push: 0 }); applyStatus(e, 'burn', 2); n++; } } }
    if (n) G.addCombo(n); }, () => { scene.remove(pr); burst(GL, p, R.fire, 40, { speed: 6, life: 0.6, size: [0.2, 0.6] }); flash(p, 0xff9a5a, 2); }); } };
F['frost+void'] = { name: '★ Absolute Zero', cost: 80, cd: 55, range: 20, fn(c) {
  const p = ground(((densest(c.pt, 20) || { pos: c.pt }).pos).clone()); sky(0x2a4a8a, 1); G.darkT = 0.6;
  const orb = mesh(GEO.sph, basic(0x050816), scene, p.x, p.y + 3, p.z), rim = mesh(GEO.sph, glowMat(0x8fe3ff, 0.4), scene, p.x, p.y + 3, p.z); magicCircle(scene, p.clone().setY(p.y + 0.07), false, 0x8fe3ff, 3, 9);
  tick(1.3, (dt, k) => { orb.scale.setScalar(0.3 + k * 1.2); rim.scale.setScalar(0.4 + k * 1.5); pullIn(p, 10, 14, dt); for (let i = 0; i < 5; i++) { const a = Math.random() * TAU, r = rnd(3, 9), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; sp(GL, x, p.y + rnd(0, 3), z, (p.x - x) * 1.5, 0.5, (p.z - z) * 1.5, R.ice, 0.6, 0.2, 0.04, 1, 0, 0); } }, () => {
    scene.remove(orb, rim); flash(p.clone().setY(p.y + 2), 0xffffff, 4, 0.25); shock(p, 0x8fe3ff, 12, 0.9); decal(p, 0xcff6ff, 10, 4, 0.5);
    for (let i = 0; i < 36; i++) { const a = Math.random() * TAU, r = rnd(1, 9); spikeAt(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, iceM, rnd(0.8, 1.8), 2.2); }
    const tg = near(p, 10); tg.forEach((e) => { applyStatus(e, 'root', 3); applyStatus(e, 'freeze', 5); hit(e, 15, 0x8fe3ff, { light: true, push: 0 }); });
    after(1.8, () => { G.darkT = 0; tg.forEach((e) => { if (!e.alive) return; const cc = coreOf(e); burst(GL, cc, R.ice, 40, { speed: 9, up: 3, life: 0.8, size: [0.15, 0.04], grav: 12 }); flash(cc, 0xcff6ff, 1.6); hit(e, 55, 0x8fe3ff, { from: p, push: 6, heavy: true, up: 5 }); }); hits(tg.length, 0.12, 0.6); shock(p, 0xffffff, 10, 0.5); }); }); } };
F['frost+light'] = { name: 'Aurora Veil', cost: 50, cd: 12, range: 6, fn() {
  const g = new THREE.Group(); scene.add(g); const cols = [0x6fffd0, 0x8fe3ff, 0xc9a8ff, 0xff9ad5], cur = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, m = mesh(new THREE.PlaneGeometry(2.6, 4), glowMat(cols[i % 4], 0, THREE.DoubleSide), g, Math.cos(a) * 4.5, 2, Math.sin(a) * 4.5); m.rotation.y = -a + Math.PI / 2; cur.push(m); }
  const tk = every(0.4);
  tick(6, (dt, k) => { g.position.copy(player.pos); cur.forEach((m, i) => { m.material.opacity = Math.min(1, k * 6, (1 - k) * 6) * (0.28 + Math.sin(G.time * 3 + i) * 0.08); m.position.y = 2 + Math.sin(G.time * 2 + i) * 0.2; }); heal(4 * dt);
    if (tk(dt)) { let n = 0; for (const e of near(player.pos, 5)) { applyStatus(e, 'freeze', 1); hit(e, 4, 0x8fe3ff, { light: true, push: 2 }); n++; } if (n) G.addCombo(n); } }, () => scene.remove(g)); } };
F['frost+wind'] = { name: 'Blizzard', cost: 55, cd: 11, range: 12, fn(c) {
  const pos = c.pt.clone(), tk = every(0.3);
  tick(4, (dt) => { chase(pos, 12, 2.5, dt); swirl(pos, 5, 4, R.ice, 10, 4); if (Math.random() < 0.3) sp(SM, pos.x + rnd(-4, 4), pos.y + rnd(1, 3), pos.z + rnd(-4, 4), rnd(-2, 2), 0, rnd(-2, 2), RMIST, 1.5, 1.4, 3, 0.3, 0, 1);
    for (const e of near(pos, 5)) applyStatus(e, 'freeze', 0.5); if (tk(dt)) { let n = 0; for (const e of near(pos, 5)) { hit(e, 5, 0x8fe3ff, { light: true, push: 0 }); n++; } if (n) G.addCombo(n); } }); } };
F['frost+water'] = { name: 'Frozen Tide', cost: 50, cd: 9, range: 10, fn(c) { wave(c.f.clone(), 0xbfefff, R.ice, (e) => { hit(e, 20, 0x8fe3ff, { dir: c.f, push: 6 }); applyStatus(e, 'root', 2); applyStatus(e, 'freeze', 4); }, true); } };
F['frost+nature'] = { name: 'Frostbloom', cost: 45, cd: 8, range: 10, fn(c) {
  const tg = near(c.pt, 7); (tg.length ? tg : [null]).forEach((e, i) => after(i * 0.08, () => { const p = e ? ground(e.pos.clone()) : c.pt.clone(), fl = flower(p, 0xbfefff, 0x8fe3ff);
    addFx(0.6, (k) => fl.scale.setScalar(0.2 + k), () => { scene.remove(fl); burst(GL, p.clone().setY(p.y + 0.6), R.ice, 30, { speed: 7, up: 3, life: 0.7, size: [0.12, 0.03], grav: 10 }); shock(p, 0x8fe3ff, 2.4); if (e && e.alive) { hit(e, 22, 0x8fe3ff, { from: p, push: 2, up: 3 }); applyStatus(e, 'freeze', 3); G.addCombo(1); } }); })); } };
F['crystal+frost'] = { name: 'Diamond Dust', cost: 50, cd: 10, range: 12, fn(c) {
  const p = c.pt.clone(), tk = every(0.2);
  tick(2.5, (dt) => { for (let i = 0; i < 10; i++) { const a = Math.random() * TAU, r = rnd(0, 5); sp(GL, p.x + Math.cos(a) * r, p.y + rnd(0.2, 3.5), p.z + Math.sin(a) * r, rnd(-0.5, 0.5), rnd(-0.3, 0.3), rnd(-0.5, 0.5), Math.random() < 0.5 ? R.ice : RCRY, 0.7, 0.1, 0.02, 1, 0, 1); }
    if (tk(dt)) { let n = 0; for (const e of near(p, 5)) { hit(e, 4, 0xcff6ff, { light: true, push: 0 }); applyStatus(e, 'freeze', 0.6); n++; } if (n) G.addCombo(n); } },
  () => { shock(p, 0xff7ae0, 5); flash(p.clone().setY(p.y + 1), 0xffffff, 2); let n = 0; for (const e of near(p, 5)) { hit(e, 18, 0xff7ae0, { from: p, push: 5 }); applyStatus(e, 'freeze', 3); burst(GL, coreOf(e), RCRY, 20, { speed: 6, life: 0.5, size: [0.12, 0.03] }); n++; } hits(n, 0.08, 0.35); }); } };
F['storm+void'] = { name: 'Rift Bolt', cost: 50, cd: 8, range: 14, fn(c) {
  const p = c.pt.clone(), top = p.clone().setY(p.y + 8); riftPortal(top, 2.2, 1.5); sky(0x5a3a8a, 0.6); const tg = near(p, 7).slice(0, 6);
  (tg.length ? tg : [null, null, null]).forEach((e, i) => after(0.35 + i * 0.12, () => { const to = e && e.alive ? coreOf(e) : ground(p.clone().add(new V(rnd(-3, 3), 0, rnd(-3, 3)))); bolt(top.clone(), to, 0.35, 1.4, 0xb48aff); flash(to, 0x9a5cff, 1.4); shock(ground(to.clone()), 0x9a5cff, 2);
    if (e && e.alive) { hit(e, 20, 0x9a5cff, { from: top, push: 0 }); e.vel.x += (p.x - e.pos.x) * 1.5 / e.mass; e.vel.z += (p.z - e.pos.z) * 1.5 / e.mass; e.stun = Math.max(e.stun, 0.5); G.addCombo(1); } G.shake = Math.max(G.shake || 0, 0.25); })); } };
F['light+storm'] = { name: '★ Judgment', cost: 80, cd: 55, range: 20, fn(c) {
  const p = ground(((densest(c.pt, 20) || { pos: c.pt }).pos).clone()); magicCircle(scene, p.clone().setY(p.y + 0.07), false, 0xffd27a, 1.6, 7); magicCircle(scene, p.clone().setY(p.y + 0.09), false, 0xffffff, 1.6, 4.5); sky(0x8a7a40, 1);
  const sw = new THREE.Group(); mesh(new THREE.BoxGeometry(1.2, 14, 0.3), glowMat(0xfff1b0, 0.9), sw, 0, 7, 0); mesh(new THREE.BoxGeometry(0.4, 13, 0.35), basic(0xffffff), sw, 0, 7, 0); mesh(new THREE.BoxGeometry(5, 0.8, 0.6), glowMat(0xffd27a, 0.9), sw, 0, -0.2, 0); mesh(GEO.sph, glowMat(0xffd27a, 0.5), sw, 0, -1.2, 0);
  sw.rotation.x = Math.PI; const top = p.clone().setY(p.y + 32), mid = p.clone().setY(p.y + 16), end = p.clone().setY(p.y + 13.5); sw.position.copy(top); scene.add(sw);
  tick(1.6, (dt, k) => { if (k < 0.6) sw.position.lerpVectors(top, mid, easeOut(k / 0.6)); else { const u = (k - 0.6) / 0.4; sw.position.lerpVectors(mid, end, u * u); } if (Math.random() < 0.8) converge(p.clone().setY(p.y + 1), R.gold, 2, 6, 0.4, 0.3); }, () => {
    bigBoom(p.clone().setY(p.y + 0.6), { R1: R.gold, c: 0xffd27a, sky: 0x8a7a40, rock: 0x4a4552 }, 1.4);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, q = ground(p.clone().add(new V(Math.cos(a) * 6, 0, Math.sin(a) * 6))); bolt(q.clone().setY(q.y + 10), q, 0.4, 1.2); }
    let n = 0; for (const e of near(p, 7.5)) { hit(e, 70, 0xffd27a, { from: p, push: 8, heavy: true, up: 7 }); e.stun = Math.max(e.stun, 1.5); n++; } hits(n, 0.15, 0.7);
    after(0.8, () => addFx(0.5, (k2) => sw.scale.setScalar(1 - k2 + 0.01), () => scene.remove(sw))); }); } };
F['earth+storm'] = { name: 'Magnetic Quake', cost: 50, cd: 9, range: 10, fn() {
  const o = ground(player.pos.clone());
  [4, 7, 10].forEach((r, i) => after(i * 0.35, () => { shock(o, 0xc9a8ff, r, 0.5); cracks(o, 0xc9a8ff, 8 + i * 3, r * 0.4); debris(o, 4, 0x6e665c); G.shake = Math.max(G.shake || 0, 0.35);
    for (let j = 0; j < 6; j++) { const a = Math.random() * TAU, q = ground(o.clone().add(new V(Math.cos(a) * r, 0, Math.sin(a) * r))); bolt(q.clone().setY(q.y + 0.1), q.clone().add(new V(rnd(-1, 1), rnd(1, 2.5), rnd(-1, 1))), 0.25, 0.7); }
    let n = 0; for (const e of near(o, r)) { hit(e, 16, 0xc9a8ff, { from: o, push: 3, up: 6 }); e.stun = Math.max(e.stun, 1); n++; } hits(n, 0.06, 0.3); })); } };
F['storm+wind'] = { name: '★ Hurricane', cost: 80, cd: 50, range: 18, fn(c) {
  const pos = c.pt.clone(), tk = every(0.25), st = every(0.3); sky(0x4a5a7a, 1); G.darkT = 0.35;
  tick(5, (dt) => { const t = densest(pos, 14); if (t) { const dx = t.pos.x - pos.x, dz = t.pos.z - pos.z, d = Math.hypot(dx, dz) || 1; pos.x += dx / d * Math.min(d, 1.5 * dt); pos.z += dz / d * Math.min(d, 1.5 * dt); } ground(pos);
    swirl(pos, 6, 10, RWIND, 16, 3); swirl(pos, 6, 10, R.storm, 4, 3); if (Math.random() < 0.5) sp(SM, pos.x + rnd(-5, 5), pos.y + rnd(6, 10), pos.z + rnd(-5, 5), rnd(-3, 3), 0, rnd(-3, 3), RCLOUD, 2, 3, 5, 0.6, 0, 1);
    for (const e of near(pos, 9)) { const dx = pos.x - e.pos.x, dz = pos.z - e.pos.z, d = Math.hypot(dx, dz) || 1; e.vel.x += (dx / d * 12 - dz / d * 10) * dt / e.mass; e.vel.z += (dz / d * 12 + dx / d * 10) * dt / e.mass; if (d < 4) e.vy = Math.max(e.vy, 2); }
    if (tk(dt)) { let n = 0; for (const e of near(pos, 6)) { hit(e, 4, 0xbff5d8, { light: true, push: 0 }); n++; } if (n) G.addCombo(n); }
    if (st(dt)) { const pool = near(pos, 6); if (pool.length) { const e = pool[Math.floor(Math.random() * pool.length)], to = coreOf(e); bolt(to.clone().setY(to.y + 10), to, 0.3, 1.3); flash(to, 0xc9a8ff, 1.2); hit(e, 14, 0xc9a8ff, { push: 1 }); G.addCombo(1); sky(0x8a8ac0, 0.6); } } },
  () => { G.darkT = 0; let n = 0; for (const e of near(pos, 7)) { hit(e, 30, 0xbff5d8, { from: pos, push: 10, heavy: true, up: 12 }); n++; } burst(GL, pos.clone().setY(pos.y + 2), RWIND, 80, { speed: 12, up: 4, life: 0.8, size: [0.3, 0.05] }); shock(pos, 0xbff5d8, 9); hits(n, 0.1, 0.5); }); } };
F['nature+storm'] = { name: 'Thunder Tree', cost: 50, cd: 12, range: 10, fn(c) {
  const p = c.pt.clone(), tree = makeTree(p, 0.9, 0x5a3a24, 0x6fd36a, 0xc9a8ff), sh = every(0.45); tree.scale.setScalar(0.01); addFx(0.4, (k) => tree.scale.setScalar(0.1 + k * 0.9));
  tick(5, (dt) => { if (sh(dt)) { const e = nearestTo(p, 9); if (e) { const to = coreOf(e); bolt(p.clone().setY(p.y + 3.2), to, 0.3, 1.1); flash(to, 0xc9a8ff, 1); hit(e, 14, 0xc9a8ff, { from: p, push: 1 }); e.stun = Math.max(e.stun, 0.4); G.addCombo(1); } }
    if (Math.random() < 0.3) sp(GL, p.x + rnd(-1.5, 1.5), p.y + rnd(2, 4), p.z + rnd(-1.5, 1.5), 0, 0.3, 0, R.storm, 0.6, 0.15, 0.03, 1, 0, 1); },
  () => { addFx(0.4, (k) => tree.scale.setScalar(1 - k + 0.01), () => scene.remove(tree)); burst(GL, p.clone().setY(p.y + 2), R.green, 30, { speed: 4, life: 0.6, size: [0.15, 0.04] }); }); } };
F['crystal+storm'] = { name: 'Tesla Prism', cost: 50, cd: 11, range: 12, fn(c) {
  const p = c.pt.clone(), py = []; for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + player.facing, q = ground(p.clone().add(new V(Math.cos(a) * 3.5, 0, Math.sin(a) * 3.5))).add(new V(0, 1, 0)); py.push({ m: crystalMesh(q, 0.45, 0xc9a8ff), q }); }
  const tk = every(0.2), dr = every(0.08);
  tick(4, (dt) => { py.forEach((o) => { o.m.rotation.y += dt * 2; }); if (dr(dt)) for (let i = 0; i < 3; i++) bolt(py[i].q, py[(i + 1) % 3].q, 0.1, 0.6);
    if (tk(dt)) { let n = 0; for (const e of live()) for (let i = 0; i < 3; i++) { if (segDist(e.pos, py[i].q, py[(i + 1) % 3].q) < 0.8 + e.radius) { hit(e, 8, 0xc9a8ff, { light: true, push: 0 }); e.stun = Math.max(e.stun, 0.3); n++; break; } } if (n) G.addCombo(n); } },
  () => py.forEach((o) => { scene.remove(o.m); burst(GL, o.q, RCRY, 20, { speed: 5, life: 0.5, size: [0.12, 0.03] }); })); } };
F['void+wind'] = { name: 'Vacuum', cost: 45, cd: 8, range: 12, fn(c) {
  const p = c.pt.clone(); decal(p, 0x14081f, 4, 1.8, 0.6);
  tick(1.5, (dt, k) => { pullIn(p, 8, 30, dt); swirl(p, 3.5 * (1 - k * 0.6), 2.5, Math.random() < 0.5 ? RV : RWIND, 10, 8); },
  () => { flash(p.clone().setY(p.y + 1), 0x9a5cff, 2.2); shock(p, 0xbff5d8, 5); burst(GL, p.clone().setY(p.y + 1), RV, 50, { speed: 9, life: 0.6, size: [0.2, 0.5] }); let n = 0; for (const e of near(p, 3.5)) { hit(e, 35, 0x9a5cff, { from: p, push: 6, heavy: true, up: 4 }); n++; } hits(n, 0.08, 0.4); }); } };
F['void+water'] = { name: '★ Abyssal Maelstrom', cost: 80, cd: 55, range: 18, fn(c) {
  const p = ground(((densest(c.pt, 18) || { pos: c.pt }).pos).clone()), tk = every(0.3); sky(0x1a2a5a, 1); G.darkT = 0.5; decal(p, 0x05030a, 8, 5.2, 0.85); decal(p, 0x4fa8ff, 8.5, 5.2, 0.35, true);
  tick(5, (dt) => { for (let i = 0; i < 14; i++) { const a = Math.random() * TAU, r = rnd(1, 8); sp(GL, p.x + Math.cos(a) * r, p.y + 0.2, p.z + Math.sin(a) * r, -Math.sin(a) * r * 2 - Math.cos(a) * 2, 0.3, Math.cos(a) * r * 2 - Math.sin(a) * 2, Math.random() < 0.6 ? RW : RV, 0.6, 0.3, 0.08, 1, 0, 0); }
    for (const e of near(p, 10)) { const dx = p.x - e.pos.x, dz = p.z - e.pos.z, d = Math.hypot(dx, dz) || 1; e.vel.x += (dx / d * 10 - dz / d * 14) * dt / e.mass; e.vel.z += (dz / d * 10 + dx / d * 14) * dt / e.mass; applyStatus(e, 'wet', 2); }
    if (tk(dt)) { let n = 0; for (const e of near(p, 8)) { hit(e, 6, 0x4fa8ff, { light: true, push: 0 }); n++; } if (n) G.addCombo(n); }
    if (Math.random() < 0.15) { const a = Math.random() * TAU, r = rnd(2, 6); tentacle(ground(p.clone().add(new V(Math.cos(a) * r, 0, Math.sin(a) * r)))); } },
  () => { G.darkT = 0; const q = p.clone().setY(p.y + 0.5); for (let i = 0; i < 50; i++) sp(GL, q.x + rnd(-2, 2), q.y, q.z + rnd(-2, 2), rnd(-2, 2), rnd(10, 18), rnd(-2, 2), Math.random() < 0.6 ? RW : RV, 1.2, 0.4, 0.1, 1, 14, 0.5);
    bigBoom(q, { R1: RW, c: 0x4fa8ff, sky: 0x1a2a5a, rock: 0x1a2033 }, 1.2); let n = 0; for (const e of near(p, 8.5)) { hit(e, 60, 0x4fa8ff, { from: p, push: 8, heavy: true, up: 10 }); n++; } hits(n, 0.12, 0.6); }); } };
F['nature+void'] = { name: 'Withering Blight', cost: 45, cd: 10, range: 12, fn(c) {
  const p = c.pt.clone(), tk = every(0.5); decal(p, 0x2a1438, 6, 6, 0.6); decal(p, 0x6fd36a, 6.3, 6, 0.25, true);
  tick(6, (dt) => { if (Math.random() < 0.6) { const a = Math.random() * TAU, r = rnd(0, 6); sp(SM, p.x + Math.cos(a) * r, p.y + 0.2, p.z + Math.sin(a) * r, 0, rnd(0.5, 1), 0, RBLK, 1.2, 0.4, 1, 0.6, -0.3, 1); sp(GL, p.x + Math.cos(a) * r, p.y + 0.3, p.z + Math.sin(a) * r, 0, 0.8, 0, RTOX, 0.8, 0.12, 0.03, 1, 0, 1); }
    if (tk(dt)) { let n = 0; for (const e of near(p, 6)) { applyStatus(e, 'poison', 2); applyStatus(e, 'dark', 2); applyStatus(e, 'freeze', 0.6); hit(e, 4, 0x7a3aa0, { light: true, push: 0 }); n++; } if (n) G.addCombo(n); } }); } };
F['crystal+void'] = { name: 'Crystal Prison', cost: 50, cd: 10, range: 14, fn(c) {
  const tg = live().filter((e) => e.pos.distanceTo(c.pt) < 6).slice(0, 4); if (c.t && c.t.alive && !tg.includes(c.t)) tg.unshift(c.t);
  tg.slice(0, 4).forEach((e, i) => after(i * 0.1, () => { if (!e.alive) return; applyStatus(e, 'root', 3); e.stun = Math.max(e.stun, 3); const cage = new THREE.Group(); scene.add(cage);
    for (let j = 0; j < 6; j++) { const a = j / 6 * TAU, r = e.radius + 0.4; mesh(new THREE.OctahedronGeometry(0.3, 0), toon(0xb48aff, { emissive: 0x6a3ad0, emissiveIntensity: 0.6 }), cage, Math.cos(a) * r, 0.9, Math.sin(a) * r, { scale: [0.8, 4, 0.8], ol: 1.06 }); }
    cage.position.copy(e.pos); cage.scale.set(1, 0.01, 1); addFx(0.25, (k) => cage.scale.set(1, k + 0.01, 1)); burst(GL, coreOf(e), RCRY, 30, { speed: 5, life: 0.5, size: [0.15, 0.04] });
    after(3, () => { scene.remove(cage); const cc = coreOf(e); flash(cc, 0x9a5cff, 2); burst(GL, cc, RCRY, 50, { speed: 9, life: 0.7, size: [0.15, 0.05] }); burst(GL, cc, RV, 30, { speed: 6, life: 0.6, size: [0.2, 0.4] }); if (e.alive) { hit(e, 40, 0xb48aff, { push: 4, heavy: true }); G.addCombo(1); } G.shake = Math.max(G.shake || 0, 0.3); }); })); } };
F['earth+light'] = { name: 'Sacred Monolith', cost: 50, cd: 14, range: 10, fn(c) {
  const p = c.pt.clone(), m = new THREE.Group(); m.position.copy(p); scene.add(m); mesh(new THREE.BoxGeometry(1.2, 4.5, 1.2), toon(0xe8e0c8), m, 0, 2.25, 0, { ol: 1.04 }); mesh(new THREE.BoxGeometry(1.25, 0.25, 1.25), basic(0xffd27a), m, 0, 3.6, 0);
  const glow = mesh(GEO.sph, glowMat(0xffd27a, 0.4), m, 0, 4.8, 0, { scale: [0.6, 0.6, 0.6] }); m.scale.set(1, 0.01, 1); addFx(0.3, (k) => m.scale.set(1, k + 0.01, 1)); cracks(p, 0xffd27a, 8, 2); G.shake = Math.max(G.shake || 0, 0.3); const pl = every(1);
  tick(6, (dt) => { glow.scale.setScalar(0.6 + Math.sin(G.time * 5) * 0.1); if (pl(dt)) { shock(p, 0xffd27a, 6, 0.5); let n = 0; for (const e of near(p, 6)) { hit(e, 12, 0xffd27a, { from: p, push: 4 }); n++; } if (n) G.addCombo(n);
    if (Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < 6) { heal(6); popNumber(player.pos.clone().setY(player.pos.y + 2.2), '+6', 'gain'); } } },
  () => { addFx(0.4, (k) => m.scale.set(1, 1 - k + 0.01, 1), () => scene.remove(m)); burst(SM, p, R.dust, 20, { speed: 4, up: 2, life: 1, size: [0.5, 1.5], alpha: 0.5 }); }); } };
F['light+wind'] = { name: 'Seraph Wings', cost: 45, cd: 9, range: 10, fn(c) {
  const wings = new THREE.Group(); for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const f = mesh(new THREE.PlaneGeometry(0.18, 1.3 - i * 0.1).translate(0, 0.65, 0), glowMat(i % 2 ? 0xfff1b0 : 0xffd27a, 0.8, THREE.DoubleSide), wings, s * 0.15, 0, 0); f.rotation.z = -s * (0.3 + i * 0.22); }
  hero.spine.add(wings); wings.position.set(0, 0.45, -0.2); const a = player.pos.clone(), f = c.f.clone(), hs = new Set(); player.phasing = true;
  addFx(0.3, (k) => { const d = easeOut(k) * 9; player.pos.x = a.x + f.x * d; player.pos.z = a.z + f.z * d; sp(GL, player.pos.x, player.pos.y + 1.2, player.pos.z, rnd(-1, 1), rnd(0, 1), rnd(-1, 1), R.gold, 0.5, 0.25, 0.04, 1, 0, 1);
    for (const e of live()) { if (hs.has(e)) continue; const ex = e.pos.x - a.x, ez = e.pos.z - a.z, al = ex * f.x + ez * f.z, lat = Math.abs(ex * f.z - ez * f.x); if (al > 0 && al < d + 0.5 && lat < 1.5 + e.radius) { hs.add(e); hit(e, 28, 0xffd27a, { dir: f, push: 6 }); G.addCombo(1); } } },
  () => { player.phasing = false; const tg = live().sort((x, y) => x.pos.distanceTo(player.pos) - y.pos.distanceTo(player.pos)).slice(0, 6); for (let i = 0; i < 6; i++) { const e = tg.length ? tg[i % tg.length] : null; after(i * 0.06, () => feather(player.pos.clone().add(new V(rnd(-1, 1), 1.8, rnd(-1, 1))), e)); } after(1.2, () => hero.spine.remove(wings)); }); } };
F['light+water'] = { name: 'Holy Rain', cost: 45, cd: 12, range: 10, fn(c) {
  const p = c.pt.clone(), top = p.y + 7, tk = every(0.4); decal(p, 0xffd27a, 6, 4, 0.25, true);
  tick(4, (dt) => { for (let i = 0; i < 8; i++) { const a = Math.random() * TAU, r = rnd(0, 6); sp(GL, p.x + Math.cos(a) * r, top, p.z + Math.sin(a) * r, 0, -14, 0, Math.random() < 0.5 ? R.gold : RW, 0.5, 0.08, 0.06, 1, 0, 0); }
    if (Math.random() < 0.3) sp(SM, p.x + rnd(-5, 5), top + 0.5, p.z + rnd(-5, 5), rnd(-0.5, 0.5), 0, rnd(-0.5, 0.5), RHOLY, 1.4, 2, 3, 0.5, 0, 1);
    if (tk(dt)) { let n = 0; for (const e of near(p, 6)) { hit(e, 5, 0xffd27a, { light: true, push: 0 }); applyStatus(e, 'wet', 2); n++; } if (n) G.addCombo(n); }
    if (Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < 6) heal(3 * dt); }); } };
F['light+nature'] = { name: '★ World Tree', cost: 80, cd: 55, range: 14, fn(c) {
  const p = c.pt.clone(), tree = makeTree(p, 2.4, 0x6a4a2a, 0x7fe07a, 0xffd27a); sky(0x6a8a4a, 0.8); tree.scale.setScalar(0.01); addFx(1.0, (k) => tree.scale.setScalar(easeOut(k) + 0.01)); cracks(p, 0xffd27a, 14, 4); G.shake = Math.max(G.shake || 0, 0.6);
  popNumber(player.pos.clone().setY(player.pos.y + 2.4), 'Blessed', 'gain');
  near(p, 11).forEach((e, i) => after(0.4 + i * 0.08, () => { if (!e.alive) return; rootSpike(ground(e.pos.clone())); hit(e, 30, 0x7fe07a, { from: p, push: 1, up: 6, heavy: true }); after(0.7, () => applyStatus(e, 'root', 3)); G.addCombo(1); }));
  tick(4, (dt) => { heal(10 * dt); if (Math.random() < 0.6) { const a = Math.random() * TAU, r = rnd(0, 5); sp(GL, p.x + Math.cos(a) * r, p.y + rnd(5, 8), p.z + Math.sin(a) * r, rnd(-0.5, 0.5), -1, rnd(-0.5, 0.5), Math.random() < 0.5 ? R.green : R.gold, 2.5, 0.15, 0.1, 1, 0, 0.5); } },
  () => addFx(0.8, (k) => tree.scale.setScalar(1 - k + 0.01), () => scene.remove(tree))); } };
F['earth+wind'] = { name: 'Sandstorm', cost: 45, cd: 9, range: 12, fn(c) {
  const pos = player.pos.clone().addScaledVector(c.f, 2), f = c.f.clone(), tk = every(0.25);
  tick(3, (dt) => { pos.addScaledVector(f, 4 * dt); ground(pos); swirl(pos, 3.5, 4, REARTH, 10, 4); if (Math.random() < 0.7) sp(SM, pos.x + rnd(-3, 3), pos.y + rnd(0.5, 3), pos.z + rnd(-3, 3), rnd(-3, 3), 0.5, rnd(-3, 3), R.dust, 1.2, 0.8, 2.2, 0.5, 0, 1); pullIn(pos, 4, 6, dt);
    if (tk(dt)) { let n = 0; for (const e of near(pos, 3.5)) { hit(e, 5, 0xc8a26a, { light: true, push: 1 }); if (Math.random() < 0.3) e.stun = Math.max(e.stun, 0.4); n++; } if (n) G.addCombo(n); } }); } };
F['earth+water'] = { name: 'Mudslide', cost: 45, cd: 8, range: 10, fn(c) { wave(c.f.clone(), 0x6a4a2a, REARTH, (e) => { hit(e, 18, 0x8a6a3a, { dir: c.f, push: 10, heavy: true }); applyStatus(e, 'wet', 5); applyStatus(e, 'freeze', 3); }, false); } };
F['crystal+earth'] = { name: 'Geode Burst', cost: 50, cd: 9, range: 12, fn(c) {
  const p = c.pt.clone(), g = mesh(new THREE.IcosahedronGeometry(1.1, 0), toon(0x6e665c), scene, p.x, p.y - 1, p.z, { ol: 1.05 }); addFx(0.35, (k) => { g.position.y = p.y - 1 + k * 1.8; }); cracks(p, 0xff7ae0, 8, 1.6);
  after(0.8, () => { scene.remove(g); const q = p.clone().setY(p.y + 0.9); flash(q, 0xff7ae0, 2.5); shock(p, 0xff7ae0, 6); debris(q, 6, 0x6e665c);
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, tx = q.x + Math.cos(a) * 6, tz = q.z + Math.sin(a) * 6, s = crystalMesh(q, 0.15, 0xff9aea); scene.remove(s); proj(s, q.clone(), new V(tx, heightAt(tx, tz) + 0.3, tz), 0.35, 0.6, () => {}, () => {}); }
    let n = 0; for (const e of near(p, 6)) { hit(e, 30, 0xff7ae0, { from: p, push: 6, heavy: true, up: 3 }); n++; } hits(n, 0.08, 0.45); }); } };
F['water+wind'] = { name: 'Waterspout', cost: 50, cd: 10, range: 12, fn(c) {
  const pos = c.pt.clone(), tk = every(0.3), lift = every(1);
  tick(4, (dt) => { chase(pos, 10, 2, dt); swirl(pos, 3, 7, RW, 14, 5); pullIn(pos, 6, 10, dt); const up = lift(dt);
    for (const e of near(pos, 3)) { applyStatus(e, 'wet', 3); if (up) e.vy = Math.max(e.vy, 5); }
    if (tk(dt)) { let n = 0; for (const e of near(pos, 3)) { hit(e, 5, 0x4fa8ff, { light: true, push: 0 }); n++; } if (n) G.addCombo(n); } }); } };
F['crystal+wind'] = { name: 'Shard Cyclone', cost: 45, cd: 10, range: 10, fn() {
  const sh = []; for (let i = 0; i < 8; i++) sh.push(crystalMesh(player.pos, 0.15, 0xff9aea)); const tk = every(0.2);
  tick(4, (dt) => { sh.forEach((m, i) => { const a = G.time * 5 + i / 8 * TAU; m.position.set(player.pos.x + Math.cos(a) * 2.5, player.pos.y + 1.2 + Math.sin(G.time * 3 + i) * 0.3, player.pos.z + Math.sin(a) * 2.5); m.rotation.y = a; }); if (Math.random() < 0.5) swirl(player.pos, 2.5, 2, RWIND, 2, 6);
    if (tk(dt)) { let n = 0; for (const e of near(player.pos, 3.2)) { hit(e, 6, 0xff7ae0, { light: true, push: 3 }); n++; } if (n) G.addCombo(n); } },
  () => { const tg = live().sort((x, y) => x.pos.distanceTo(player.pos) - y.pos.distanceTo(player.pos)).slice(0, 8);
    sh.forEach((m, i) => { const e = tg.length ? tg[i % tg.length] : null, a = m.position.clone(), to = e ? coreOf(e) : a.clone().add(new V(rnd(-6, 6), 0, rnd(-6, 6))); scene.remove(m);
      proj(m, a, to, 0.3, 0.5, () => {}, () => { burst(GL, to, RCRY, 10, { speed: 4, life: 0.4, size: [0.12, 0.03] }); if (e && e.alive) { hit(e, 12, 0xff7ae0, { push: 2 }); G.addCombo(1); } }); }); }); } };
F['nature+water'] = { name: 'Toxic Bog', cost: 45, cd: 10, range: 12, fn(c) {
  const p = c.pt.clone(), tk = every(0.5), gr = every(1.5); decal(p, 0x2a4a1a, 6, 6, 0.7); decal(p, 0x6fd36a, 6.3, 6, 0.3, true);
  tick(6, (dt) => { if (Math.random() < 0.7) { const a = Math.random() * TAU, r = rnd(0, 6); sp(GL, p.x + Math.cos(a) * r, p.y + 0.15, p.z + Math.sin(a) * r, 0, rnd(0.3, 1), 0, RTOX, 0.8, 0.15, 0.3, 0.9, 0, 1); }
    const grab = gr(dt); if (tk(dt)) { let n = 0; for (const e of near(p, 6)) { applyStatus(e, 'poison', 3); applyStatus(e, 'wet', 2); applyStatus(e, 'freeze', 0.6); if (grab) applyStatus(e, 'root', 0.8); hit(e, 3, 0x6fd36a, { light: true, push: 0 }); n++; } if (n) G.addCombo(n); } }); } };
F['crystal+water'] = { name: 'Mirror Tide', cost: 45, cd: 10, range: 8, fn() {
  player.invuln = Math.max(player.invuln || 0, 1.2); const shell = mesh(GEO.sph, glowMat(0xbfe8ff, 0.35), scene, player.pos.x, player.pos.y + 1.1, player.pos.z);
  addFx(1.2, (k) => { shell.position.copy(player.pos).setY(player.pos.y + 1.1); shell.scale.setScalar(1.4 + Math.sin(k * 20) * 0.05); shell.material.opacity = 0.35 * (1 - k); }, () => scene.remove(shell));
  [0, 0.25, 0.5].forEach((d) => after(d, () => { const c0 = ground(player.pos.clone()); shock(c0, 0x9fe8ff, 8, 0.5); burst(GL, c0.clone().setY(c0.y + 0.5), RW, 30, { speed: 8, life: 0.5, size: [0.12, 0.03] });
    let n = 0; for (const e of near(c0, 8)) { hit(e, 12, 0x9fe8ff, { from: c0, push: 8 }); applyStatus(e, 'wet', 4); n++; } hits(n, 0.04, 0.2); })); } };
F['crystal+nature'] = { name: 'Crystal Garden', cost: 50, cd: 12, range: 10, fn(c) {
  const p = c.pt.clone(), fl = []; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + rnd(0, 0.4), r = rnd(1.5, 5), q = ground(p.clone().add(new V(Math.cos(a) * r, 0, Math.sin(a) * r))), f = flower(q, 0xff9aea, 0x6fd36a); f.scale.setScalar(0.01); addFx(0.4, (k) => f.scale.setScalar(k + 0.01)); fl.push({ f, q, cd: rnd(0.3, 1) }); }
  tick(5, (dt) => { fl.forEach((o) => { o.cd -= dt; if (o.cd > 0) return; o.cd = 1; const e = nearestTo(o.q, 9); if (!e) return; const a = o.q.clone().setY(o.q.y + 0.8), to = coreOf(e), s = crystalMesh(a, 0.1, 0xff9aea); scene.remove(s);
    proj(s, a, to, 0.25, 0.4, () => {}, () => { if (e.alive) { hit(e, 8, 0xff7ae0, { push: 1 }); applyStatus(e, 'poison', 2); G.addCombo(1); } burst(GL, to, RCRY, 8, { speed: 3, life: 0.3, size: [0.1, 0.03] }); }); }); },
  () => fl.forEach((o) => addFx(0.3, (k) => o.f.scale.setScalar(1 - k + 0.01), () => scene.remove(o.f)))); } };
for (const k in F) registerFusion(k, F[k]);

// ================= Element wheel (switch elements without the pause menu) =================
const css = (el, s) => { el.style.cssText = s; return el; };
const wheel = css(document.createElement('div'), 'position:fixed;inset:0;display:none;z-index:60;background:radial-gradient(circle at 50% 50%,rgba(8,12,24,.45),rgba(8,12,24,.88));user-select:none;-webkit-user-select:none');
const ringEl = css(document.createElement('div'), 'position:absolute;left:50%;top:50%;width:0;height:0'); wheel.appendChild(ringEl);
const wbtns = ORDER.map((el) => { const E = ELEMENTS[el], b = document.createElement('button');
  b.style.cssText = `position:absolute;transform:translate(-50%,-50%);width:92px;padding:7px 4px;border-radius:14px;border:2px solid ${E.css}44;background:rgba(12,16,32,.92);color:#e8f2ff;font:800 12px Nunito,system-ui,sans-serif;cursor:pointer;touch-action:none;transition:transform .08s`;
  b.innerHTML = `<div style="width:20px;height:20px;border-radius:50%;margin:0 auto 4px;background:${E.css};box-shadow:0 0 12px ${E.css}"></div>${E.name}<div style="font-weight:700;font-size:10px;opacity:.7">${E.spell}</div>`; ringEl.appendChild(b); return b; });
const center = css(document.createElement('div'), 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:230px;text-align:center;color:#e8f2ff;font:700 12px Nunito,system-ui,sans-serif');
center.innerHTML = '<div style="font:800 14px Cinzel,Georgia,serif;letter-spacing:.1em;color:#ffd27a">ELEMENTS</div><div class="wh-cur" style="margin:6px 0"></div><div class="wh-prev" style="min-height:32px;opacity:.9"></div><div style="display:flex;gap:6px;justify-content:center;margin-top:8px"><button data-s="a">Set A</button><button data-s="b">Set B</button><button data-s="x">✕</button></div><div class="wh-hint" style="margin-top:8px;font-size:11px;opacity:.65"></div>';
center.querySelectorAll('button').forEach((b) => { b.style.cssText = 'font:800 12px Nunito,system-ui,sans-serif;padding:8px 12px;border-radius:10px;border:1px solid rgba(159,243,255,.4);background:rgba(159,243,255,.12);color:#e8f2ff;cursor:pointer;touch-action:none'; });
wheel.appendChild(center); document.body.appendChild(wheel);

let open = false, mode = '', sel = -1, vx = 0, vy = 0, wasPaused = false;
const pairName = (a, b) => { const sa = slots.a, sb = slots.b; slots.a = a; slots.b = b; const n = fusionName(); slots.a = sa; slots.b = sb; return n; };
function layout() { const Rr = Math.min(190, Math.min(innerWidth, innerHeight) * 0.36); wbtns.forEach((b, i) => { const a = -Math.PI / 2 + i / wbtns.length * TAU; b.style.left = `${Math.cos(a) * Rr}px`; b.style.top = `${Math.sin(a) * Rr}px`; }); }
function refresh() {
  wbtns.forEach((b, i) => { const el = ORDER[i], E = ELEMENTS[el], on = i === sel, used = slots.a === el || slots.b === el; b.style.transform = `translate(-50%,-50%) scale(${on ? 1.18 : 1})`; b.style.borderColor = on ? E.css : used ? E.css + 'aa' : E.css + '44'; b.style.boxShadow = on ? `0 0 18px ${E.css}` : 'none'; });
  const A = ELEMENTS[slots.a], B = ELEMENTS[slots.b];
  center.querySelector('.wh-cur').innerHTML = `A: <b style="color:${A.css}">${A.name}</b> · B: <b style="color:${B.css}">${B.name}</b><br>Fusion: <b>${fusionName()}</b>`;
  center.querySelector('.wh-prev').innerHTML = sel < 0 ? '' : `As A → ${pairName(ORDER[sel], slots.b)}<br>As B → ${pairName(slots.a, ORDER[sel])}`;
}
function assign(which) { if (sel < 0) return; setSlot(which, ORDER[sel]); if (G.bump) G.bump(which === 'a' ? 'spell-a' : 'spell-b'); if (G.saveZone) G.saveZone(); refresh(); }
function pauseScreenShown() { const ps = document.getElementById('pause-screen'); return ps && !ps.classList.contains('hidden'); }
function openWheel(m) { if (open || !G.playing || pauseScreenShown()) return; open = true; mode = m; sel = -1; vx = vy = 0; wasPaused = !!G.paused; G.paused = true; layout(); wheel.style.display = 'block';
  center.querySelector('.wh-hint').textContent = m === 'hold' ? 'Move mouse to pick · Left click = Slot A · Right click = Slot B · release Tab' : 'Tap an element, then Set A or Set B'; refresh(); }
function closeWheel() { if (!open) return; open = false; wheel.style.display = 'none'; if (!wasPaused && !pauseScreenShown()) G.paused = false; }

addEventListener('keydown', (e) => { if (e.code === 'Tab') { e.preventDefault(); if (!e.repeat) openWheel('hold'); } }, true);
addEventListener('keyup', (e) => { if (e.code === 'Tab' && mode === 'hold') closeWheel(); }, true);
addEventListener('blur', closeWheel);
addEventListener('mousemove', (e) => { if (!open) return; e.stopImmediatePropagation(); if (mode !== 'hold' || !document.pointerLockElement) return;
  vx += e.movementX; vy += e.movementY; const l = Math.hypot(vx, vy); if (l > 140) { vx *= 140 / l; vy *= 140 / l; }
  if (l > 30) { const n = ORDER.length; let i = Math.round((Math.atan2(vy, vx) + Math.PI / 2) / TAU * n) % n; if (i < 0) i += n; if (i !== sel) { sel = i; refresh(); } } }, true);
addEventListener('mousedown', (e) => { if (!open || wheel.contains(e.target)) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.button === 0) assign('a'); else if (e.button === 2) assign('b'); }, true);
addEventListener('contextmenu', (e) => { if (open) e.preventDefault(); }, true);
wbtns.forEach((b, i) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); sel = i; refresh(); }));
center.querySelectorAll('button').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); const s = b.dataset.s; if (s === 'x') closeWheel(); else assign(s); }));
wheel.addEventListener('pointerdown', (e) => { if (e.target === wheel && mode === 'tap') closeWheel(); });

const tui = document.getElementById('touch-ui');
if (tui) { const b = document.createElement('button'); b.id = 'btn-elem'; b.className = 'tbtn'; b.textContent = 'Elem'; b.style.cssText = 'right:98px;bottom:316px;width:52px;height:52px;font-size:11px;border-color:#9ff3ff'; b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (open) closeWheel(); else openWheel('tap'); }); tui.appendChild(b); }

let hinted = false;
const hintTimer = setInterval(() => { if (G.playing && !G.paused && !hinted) { hinted = true; clearInterval(hintTimer); setTimeout(() => { if (G.toast) G.toast(G.touch ? 'Tap Elem to switch elements' : 'Hold Tab to switch elements', 3); }, 4500); } }, 500);
