import { THREE, V, TAU, clamp, rnd, easeOut, G, LOOK, scene, camera, toon, basic, glowMat, mesh, GEO } from './core.js';
import { GL, SM, R, sp, burst, converge, addFx, tick, after, flash, shock, ringFacing, decal, cracks, bolt, magicCircle, beam, proj, groundFire, debris, bigBoom, popNumber, crescentGeo, ghost } from './fx.js';
import { heightAt } from './world.js';
import { player, hero, playAction, POSES, prep, findTarget, wantDir } from './hero.js';
import { hurtEnemy } from './enemies.js';
import { applyStatus, spellHud, slots, ELEMENTS } from './spells.js';
import { summonHud, densest } from './summons.js';
import { AFX } from './animefx.js';
import { sfx, sfxIn, onHurtResult, onCombo } from './audio.js';

// ================= Ramps, poses, helpers =================
const rmp = (...h) => h.map((x) => new THREE.Color(x));
const PETAL = rmp(0xffffff, 0xffd0e8, 0xff9ad5, 0xd05a9a), DARKRED = rmp(0xff9a9a, 0xc8243a, 0x3a0a10, 0x0b0b12), SMOKE = rmp(0xffffff, 0xe0e4ee, 0xb0b6c6, 0x6a7080), WIND = rmp(0xffffff, 0xe8fff2, 0xbff5d8, 0x6fae96), VOIDR = rmp(0xffffff, 0xe0c8ff, 0x9a5cff, 0x2a1040);
const { S1, S2, AHI, CL, LOW, UPPER, OVER, DOWN, HOLDUP } = POSES;
const SEAL = { hipY: -0.08, spX: 0.1, lSx: -1.25, lSz: -0.55, lE: -1.45, rSx: -1.25, rSz: 0.55, rE: -1.45, hdX: 0.1 };
const SKY = { up: 0.05, spX: -0.25, lSx: -3.0, lSz: 0.25, lE: -0.1, rSx: -3.0, rSz: -0.25, rE: -0.1, hdX: -0.45 };
const ROAR = { hipY: -0.2, spX: -0.2, lSx: -2.0, lSz: 1.1, lE: -0.3, rSx: -2.0, rSz: -1.1, rE: -0.3, hdX: -0.5 };
const PALM = { hipY: -0.2, spY: -0.4, spX: 0.2, rSx: -1.55, rSy: 0, rSz: 0, rE: 0, rWx: 0, lSx: 0.3, lSz: 0.3, lE: -0.6, lTx: -0.7, lK: 0.8, rTx: 0.45, rK: 0.45 };
const PALMBACK = { ...PALM, rSx: 0.4, rSz: -0.5, rE: -0.7, hipY: -0.3 };
const PUNCHR = { hipY: -0.15, spY: -0.5, spX: 0.15, rSx: -1.55, rE: 0, lSx: -0.5, lSz: 0.2, lE: -1.6, lTx: -0.5, lK: 0.6, rTx: 0.3, rK: 0.4 };
const PUNCHL = { hipY: -0.15, spY: 0.5, spX: 0.15, lSx: -1.55, lE: 0, rSx: -0.5, rSz: -0.2, rE: -1.6, lTx: -0.5, lK: 0.6, rTx: 0.3, rK: 0.4 };
const TWO = { hipY: -0.22, spX: 0.25, lSx: -1.5, lSz: 0.3, lE: 0, lWx: -0.5, rSx: -1.5, rSz: -0.3, rE: 0, rWx: 0.6, lTx: -0.7, lK: 0.8, rTx: 0.45, rK: 0.45 };
const CROUCH = { hipY: -0.4, spX: 0.5, lSx: -0.4, lSz: 0.6, lE: -0.8, rSx: -0.4, rSz: -0.6, rE: -0.8, lTx: -1.2, lK: 1.6, rTx: 0.2, rK: 1.7 };
const SPIN = { hipY: -0.12, rSx: -1.5, rSz: -1.2, rE: -0.1, lSx: -1.5, lSz: 1.2, lE: -0.1 };
const MEDITATE = { ...SEAL, hipY: -0.35, lTx: -1.3, lK: 1.7, rTx: -1.3, rK: 1.7 };

const live = () => G.enemies.filter((e) => e.alive && e.spawnT <= 0);
const near = (p, r) => live().filter((e) => Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < r + e.radius);
const coreOf = (e) => new V(e.pos.x, e.pos.y + e.coreH, e.pos.z);
const ground = (p) => p.setY(heightAt(p.x, p.z));
const fwd = () => new V(Math.sin(player.facing), 0, Math.cos(player.facing));
const handR = () => hero.rArm.hand.getWorldPosition(new V());
const handL = () => hero.lArm.hand.getWorldPosition(new V());
const chest = () => player.pos.clone().add(new V(0, 1.2, 0));
const target = (r) => findTarget(wantDir(new V()), r);
function nearestTo(p, r) { let b = null, bd = r; for (const e of live()) { const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z); if (d < bd) { bd = d; b = e; } } return b; }
function hitE(e, d, col, o = {}) { if (!e || !e.alive) return; const f = o.from || player.pos, dx = e.pos.x - f.x, dz = e.pos.z - f.z, l = Math.hypot(dx, dz) || 1; hurtEnemy(e, d, { kind: o.kind || 'melee', dir: o.dir || { x: dx / l, z: dz / l }, push: o.push ?? 3, heavy: o.heavy, up: o.up, light: o.light, launch: o.launch, color: col }); }
function hits(n, stop = 0.06, shake = 0.3) { if (n) { G.addCombo(n); G.hitstop = Math.max(G.hitstop || 0, stop); G.shake = Math.max(G.shake || 0, shake); } }
function lineHits(a, dir, len, w, fn) { for (const e of live()) { const dx = e.pos.x - a.x, dz = e.pos.z - a.z, al = dx * dir.x + dz * dir.z, lat = Math.abs(dx * dir.z - dz * dir.x); if (al > -0.5 && al < len && lat < w + e.radius) fn(e); } }
function pullIn(p, r, s, dt) { for (const e of near(p, r)) { const dx = p.x - e.pos.x, dz = p.z - e.pos.z, d = Math.hypot(dx, dz) || 1; e.vel.x += dx / d * s * dt / e.mass; e.vel.z += dz / d * s * dt / e.mass; } }
function every(iv) { let t = 0; return (dt) => { t -= dt; if (t <= 0) { t += iv; if (t <= 0) t = iv; return true; } return false; }; }
const ghostTrail = () => ghost(hero.root, LOOK.cyan, 0.35);
function ghostAt(p, col = LOOK.cyan, life = 0.35) { const old = hero.root.position.clone(); hero.root.position.copy(p); hero.root.updateMatrixWorld(true); ghost(hero.root, col, life); hero.root.position.copy(old); hero.root.updateMatrixWorld(true); }
function smoke(p) { burst(SM, p.clone().setY(p.y + 1), SMOKE, 18, { speed: 3, up: 1, life: 0.8, size: [0.6, 1.6], alpha: 0.6 }); }
function auraParticles(ramp, n = 2) { const p = player.pos; for (let i = 0; i < n; i++) sp(GL, p.x + rnd(-0.5, 0.5), p.y + rnd(0, 1.8), p.z + rnd(-0.5, 0.5), 0, rnd(1.5, 3), 0, ramp, 0.6, 0.25, 0.05, 1, -1, 1); }
function auraBurst(col, d) { tick(d, () => { const p = player.pos; for (let i = 0; i < 4; i++) { const a = Math.random() * TAU; sp(GL, p.x + Math.cos(a) * 0.8, p.y + 0.1, p.z + Math.sin(a) * 0.8, 0, rnd(3, 6), 0, col === 0xc8243a ? DARKRED : col === 0x9ff3ff ? R.cyan : R.gold, 0.5, 0.3, 0.05, 1, -1, 1); } }); ringFacing(player.pos.clone().setY(player.pos.y + 0.1), new V(0, 1, 0), col, 2.5, 0.5); }
function act(track, dur, ev = [], face = 12, cancelFrac = 0.85) { return playAction({ dur, cancelAt: dur * cancelFrac, track: prep(track), ev }, face); }
const say = (txt) => popNumber(player.pos.clone().setY(player.pos.y + 2.4), txt, 'info');
const ARMG = new THREE.CylinderGeometry(1, 1, 1, 6);

// ================= Buffs (transformations) =================
const buffs = []; let applied = 1, modsRef = null;
const TRANS = ['aura', 'release', 'mask', 'sage', 'domain'];
function addBuff(id, dur, mult, o = {}) { removeBuff(id); buffs.push(Object.assign({ id, t: dur, max: dur, mult }, o)); }
function removeBuff(id) { const i = buffs.findIndex((b) => b.id === id); if (i >= 0) { const b = buffs[i]; buffs.splice(i, 1); try { if (b.end) b.end(); } catch (e) { console.error(e); } } }
const hasBuff = (id) => buffs.some((b) => b.id === id);
function updBuffs(dt) {
  for (const b of buffs.slice()) { b.t -= dt; try { if (b.tick) b.tick(dt); } catch (e) { console.error(e); } if (b.t <= 0 || player.state === 'dead') removeBuff(b.id); }
  const want = buffs.reduce((m, b) => m * b.mult, 1);
  if (G.mods !== modsRef) { modsRef = G.mods; applied = 1; }
  if (modsRef && Math.abs(want - applied) > 1e-6) { for (const k of ['melee', 'blaster', 'spell', 'summon']) modsRef[k] = (modsRef[k] || 1) * want / applied; applied = want; }
}

// ================= Technique registry =================
const TECH = {}, ORDER = [];
function def(id, o) { TECH[id] = Object.assign({ id, cd: 10, cost: 25, kind: 'tech', group: '' }, o); ORDER.push(id); }

// ---------- Sword forms ----------
def('moon', { name: 'Ten-Strike Moon Dance', group: 'Sword form', cd: 9, cost: 25, fn() {
  const tr = [[0, LOW], [0.12, { ...S2, fwd: 2.6 }, 'snap'], [0.22, S1], [0.32, S2], [0.42, AHI], [0.52, CL], [0.62, S1], [0.72, S2], [0.86, OVER], [0.98, { ...DOWN, fwd: 3 }, 'snap'], [1.35, { fwd: 3 }]];
  const ev = [];
  for (let i = 0; i < 10; i++) ev.push([0.16 + i * 0.075, () => { const c = player.pos.clone().addScaledVector(fwd(), 1.6).setY(player.pos.y + 1.1); AFX.inkSlash(c, i % 2 ? 0xbfe8ff : 0x9ff3ff, 1.1, i * 0.63); sfx('swing'); let n = 0; for (const e of near(c, 3.2)) { hitE(e, 9, 0x9ff3ff, { light: true, push: 1 }); n++; } if (n) G.addCombo(n); }]);
  ev.push([0.98, () => { const c = player.pos.clone().addScaledVector(fwd(), 1.8).setY(player.pos.y + 1.1); AFX.inkSlash(c, 0xffffff, 2, -0.4, 0.45); AFX.impact(70); AFX.fov(0.08, 0.3); sfx('heavy'); let n = 0; for (const e of near(c, 4)) { hitE(e, 26, 0xbfe8ff, { heavy: true, push: 7, up: 5 }); n++; } hits(n, 0.1, 0.5); }]);
  return act(tr, 1.35, ev, 8);
} });
def('iai', { name: 'Thunderclap Iai', group: 'Sword form', cd: 10, cost: 30, fn() {
  const marked = [];
  return act([[0, LOW], [0.4, LOW], [0.46, S2, 'snap'], [0.9, S2], [1.2, {}]], 1.2, [
    [0.02, () => { sfx('charge', 0, 0.4); AFX.speedLines(0.4); AFX.fov(0.08, 0.45); tick(0.4, () => converge(handR(), R.storm, 2, 1.2, 0.25, 0.12)); }],
    [0.45, () => { const a = player.pos.clone(), f = fwd(), d = 9, b = ground(a.clone().addScaledVector(f, d)); for (let i = 0; i < 6; i++) ghostAt(a.clone().lerp(b, i / 6)); player.pos.copy(b); player.phasing = true; after(0.3, () => { player.phasing = false; });
      beam(a.clone().setY(a.y + 1.1), b.clone().setY(b.y + 1.1), 0xffffff, 0.25, 0.4); beam(a.clone().setY(a.y + 1.1), b.clone().setY(b.y + 1.1), 0xc9a8ff, 0.7, 0.3); sfx('blink'); lineHits(a, f, d + 1, 1.6, (e) => marked.push(e)); }],
    [0.95, () => { sfx('thunder'); AFX.impact(90); AFX.fov(0.1, 0.3); G.skyFlash = Math.max(G.skyFlash || 0, 0.7); if (G.skyCol) G.skyCol.set(0x8a7ac0); let n = 0;
      for (const e of marked) { if (!e.alive) continue; const c = coreOf(e); AFX.inkSlash(c, 0xc9a8ff, 1.6, 0.8); AFX.inkSlash(c, 0xffffff, 1.6, -0.8); bolt(c.clone().setY(c.y + 8), c, 0.3, 1.2); hitE(e, 34, 0xc9a8ff, { heavy: true, push: 3 }); e.stun = Math.max(e.stun, e.T.boss ? 0.3 : 1); n++; } hits(n, 0.12, 0.5); }]], 10);
} });
function dragonRun(start, f) {
  const right = new V(f.z, 0, -f.x), segs = [], N = 18, hs = new Set(), hist = [];
  for (let i = 0; i < N; i++) { const m = mesh(GEO.sph, i < 2 ? basic(0xfff1b0) : glowMat(i % 2 ? 0xff7a2e : 0xffb347, 0.85), scene, start.x, start.y, start.z); m.scale.setScalar(i < 2 ? 0.55 : 0.5 - i * 0.018); segs.push(m); }
  addFx(1.3, (k) => { const d = k * 20, p = start.clone().addScaledVector(f, d).addScaledVector(right, Math.sin(d * 0.7) * 2.2); p.y = heightAt(p.x, p.z) + 1.2 + Math.sin(d * 0.5) * 0.8; hist.unshift(p.clone()); if (hist.length > N * 3) hist.pop();
    segs.forEach((m, i) => m.position.copy(hist[Math.min(hist.length - 1, i * 3)])); sp(GL, p.x, p.y, p.z, rnd(-1, 1), rnd(0, 2), rnd(-1, 1), R.fire, 0.5, 0.6, 0.1, 1, -1, 1);
    for (const e of near(p, 2.2)) { if (hs.has(e)) continue; hs.add(e); hitE(e, 30, 0xff7a2e, { from: p, push: 6, up: 4, heavy: true }); applyStatus(e, 'burn', 3); G.addCombo(1); AFX.inkSlash(coreOf(e), 0xff7a2e, 1.3); } },
  () => segs.forEach((m) => { burst(GL, m.position, R.fire, 6, { speed: 3, life: 0.5, size: [0.3, 0.05] }); scene.remove(m); }));
}
def('dragon', { name: 'Dragon Coil Slash', group: 'Sword form', cd: 12, cost: 35, fn() {
  return act([[0, {}], [0.25, HOLDUP], [0.4, { ...S2, fwd: 0.6 }, 'snap'], [0.9, S2], [1.2, {}]], 1.2, [[0.4, () => { sfx('roar'); sfx('fire'); AFX.speedLines(0.6); dragonRun(player.pos.clone().add(new V(0, 1.2, 0)), fwd()); }]], 12);
} });
function fallingBlade(q) {
  const g = new THREE.Group(); g.add(new THREE.Mesh(crescentGeo(0.8, 0.3), glowMat(0xff9ad5, 0.9, THREE.DoubleSide))); scene.add(g); const a = q.clone().setY(q.y + 9);
  addFx(0.35, (k) => { g.position.lerpVectors(a, q.clone().setY(q.y + 0.5), k * k); g.quaternion.copy(camera.quaternion); g.rotateZ(k * 8); }, () => { scene.remove(g); burst(GL, q.clone().setY(q.y + 0.4), PETAL, 8, { speed: 3, up: 2, life: 0.5, size: [0.12, 0.03] }); let n = 0; for (const e of near(q, 1.6)) { hitE(e, 8, 0xff9ad5, { from: q, push: 1, light: true }); n++; } if (n) { G.addCombo(n); sfx('slashHit'); } });
  for (let i = 0; i < 2; i++) sp(GL, q.x + rnd(-2, 2), q.y + rnd(3, 8), q.z + rnd(-2, 2), rnd(-0.5, 0.5), -1.5, rnd(-0.5, 0.5), PETAL, 2, 0.15, 0.1, 1, 0, 0.3);
}
def('petal', { name: 'Thousand Petal Rain', group: 'Sword form', cd: 12, cost: 35, fn() {
  const t = target(12), c0 = ground(t ? t.pos.clone() : player.pos.clone().addScaledVector(fwd(), 6));
  return act([[0, CROUCH], [0.2, { ...UPPER, up: 0.1 }, 'snap'], [0.5, OVER], [1.4, DOWN], [1.7, {}]], 1.7, [
    [0.18, () => { player.vy = 11; player.grounded = false; sfx('swing'); }],
    [0.4, () => { sfx('petal'); for (let i = 0; i < 24; i++) after(i * 0.04, () => { const a = Math.random() * TAU, r = Math.random() * 5; fallingBlade(ground(c0.clone().add(new V(Math.cos(a) * r, 0, Math.sin(a) * r)))); }); }],
    [1.45, () => { sfx('heavy'); AFX.impact(60); let n = 0; for (const e of near(c0, 6)) { hitE(e, 16, 0xff9ad5, { from: c0, push: 4, up: 4 }); n++; } hits(n, 0.08, 0.4); shock(c0, 0xff9ad5, 6); }]], 12);
} });

// ---------- Spirit sword ----------
function crescentWave(start, f) {
  const g = new THREE.Group(), geo = crescentGeo(2.6, 1.2); geo.rotateY(-Math.PI / 2); geo.translate(0, 0, -1.2);
  const red = new THREE.Mesh(geo, glowMat(0xc8243a, 0.9, THREE.DoubleSide)); red.scale.setScalar(1.06);
  const ink = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x0b0b12, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }));
  const wht = new THREE.Mesh(geo, glowMat(0xffffff, 0.6, THREE.DoubleSide)); wht.scale.set(1.1, 0.5, 1.1);
  g.add(red, ink, wht); g.rotation.y = Math.atan2(f.x, f.z); g.position.copy(start); scene.add(g); const hs = new Set();
  addFx(0.6, (k) => { const d = k * 22; g.position.copy(start).addScaledVector(f, d); for (let i = 0; i < 4; i++) sp(GL, g.position.x + rnd(-0.3, 0.3), g.position.y + rnd(-2.4, 2.4), g.position.z + rnd(-0.3, 0.3), -f.x * 3, 0, -f.z * 3, DARKRED, 0.4, 0.4, 0.1, 1, 0, 1);
    lineHits(start, f, d + 0.5, 2.6, (e) => { if (hs.has(e)) return; hs.add(e); hitE(e, 50, 0xc8243a, { dir: f, push: 8, heavy: true }); G.addCombo(1); AFX.inkSlash(coreOf(e), 0xc8243a, 1.6, 0.2); }); }, () => { scene.remove(g); ink.material.dispose(); });
}
def('crescent', { name: 'Crescent Rend', group: 'Spirit sword', cd: 11, cost: 35, fn() {
  return act([[0, {}], [0.45, HOLDUP], [0.55, { ...S2, fwd: 0.5 }, 'snap'], [1, S2], [1.3, {}]], 1.3, [[0.02, () => { sfx('charge', 0, 0.5, true); auraBurst(0xc8243a, 0.5); }], [0.55, () => { sfx('heavy'); sfx('roar'); AFX.impact(80); AFX.speedLines(0.6); crescentWave(player.pos.clone().add(new V(0, 1.2, 0)), fwd()); }]], 14);
} });
def('petalstorm', { name: 'Petal Blade Storm', group: 'Spirit sword', cd: 14, cost: 40, fn() {
  const ok = act([[0, {}], [0.3, HOLDUP], [0.6, TWO], [3.2, TWO], [3.5, {}]], 3.5, [[0.35, () => { hero.sword.scale.setScalar(0.001); sfx('petal'); burst(GL, handR(), PETAL, 60, { speed: 5, life: 0.8, size: [0.15, 0.04] }); }]], 12, 0.3);
  if (!ok) return false;
  after(3.3, () => { hero.sword.scale.setScalar(1); sfx('petal'); });
  const swarms = [0, 1, 2, 3].map((i) => ({ p: handR(), ph: i * 1.6 })), tk = every(0.2);
  after(0.35, () => tick(2.9, (dt) => {
    const tg = live().filter((e) => e.pos.distanceTo(player.pos) < 14).sort((a, b) => a.pos.distanceTo(player.pos) - b.pos.distanceTo(player.pos));
    swarms.forEach((s, i) => { const e = tg[i % Math.max(1, tg.length)], goal = e ? coreOf(e) : chest().addScaledVector(fwd(), 3); s.p.lerp(goal, Math.min(1, dt * 4)); for (let j = 0; j < 6; j++) { const a = G.time * 8 + j + s.ph, r = 0.8 + Math.random() * 0.8; sp(GL, s.p.x + Math.cos(a) * r, s.p.y + rnd(-0.6, 0.6), s.p.z + Math.sin(a) * r, -Math.sin(a) * 4, 0, Math.cos(a) * 4, PETAL, 0.4, 0.12, 0.05, 1, 0, 0.2); } });
    if (tk(dt)) { let n = 0; swarms.forEach((s) => { for (const e of near(s.p, 1.8)) { hitE(e, 4, 0xff9ad5, { light: true, push: 0.5 }); n++; } }); if (n) { G.addCombo(n); sfx('slashHit'); } } }));
  return true;
} });

// ---------- Power moves ----------
let clash = null;
def('cannon', { name: 'Rift Cannon', group: 'Power move', cd: 14, cost: 45, fn() {
  const g = G.enemies.find((e) => e.alive && e.type === 'golem' && e.pos.distanceTo(player.pos) < 28);
  if (g && !clash) return startClash(g);
  return act([[0, {}], [0.3, SEAL], [1.0, SEAL], [1.08, TWO, 'snap'], [1.9, TWO], [2.2, {}]], 2.2, [
    [0.02, () => { sfx('charge', 0, 1); AFX.fov(0.1, 1.1); tick(1, (dt, k) => { const h = handR().lerp(handL(), 0.5); converge(h, R.mag, 4, 2.5, 0.3, 0.25); sp(GL, h.x, h.y, h.z, 0, 0, 0, R.mag, 0.1, 0.3 + k * 0.6, 0.1, 1, 0, 0); }); }],
    [1.06, () => { const a = handR().lerp(handL(), 0.5), f = fwd(), b = a.clone().addScaledVector(f, 26); sfx('beam', 0, 1.2); sfx('boom'); AFX.impact(80); AFX.speedLines(1); G.shake = Math.max(G.shake || 0, 0.7); beam(a, b, 0xff7ae0, 3.2, 0.9); beam(a, b, 0xffffff, 1.4, 0.8); ringFacing(a, f, 0xff7ae0, 3, 0.4);
      let n = 0; lineHits(a, f, 26, 2.4, (e) => { hitE(e, 60, 0xff7ae0, { dir: f, push: 10, heavy: true, up: 3, kind: 'spell' }); n++; }); hits(n, 0.12, 0.6); }]], 14);
} });
def('spiral', { name: 'Spiral Core Orb', group: 'Power move', cd: 10, cost: 30, fn() {
  const orb = new THREE.Group(); mesh(GEO.sph, basic(0xe8fbff), orb).scale.setScalar(0.25); const rings = [0, 1, 2].map(() => mesh(new THREE.TorusGeometry(0.42, 0.03, 6, 24), glowMat(0x9ff3ff, 0.9), orb));
  const ok = act([[0, {}], [0.15, PALM], [0.7, PALM], [0.85, { ...PALM, fwd: 4 }, 'snap'], [1.5, { ...PALM, fwd: 4 }], [1.8, { fwd: 4 }]], 1.8, [
    [0.01, () => sfx('whirr', 0, 1.6)], [0.85, () => { sfx('swing'); ghostTrail(); }],
    [0.9, () => { const tk = every(0.07); tick(0.55, (dt) => { if (!tk(dt)) return; const c = handR(); burst(GL, c, R.cyan, 10, { speed: 6, life: 0.3, size: [0.12, 0.03] }); for (const e of near(c, 2.2)) hitE(e, 5, 0x9ff3ff, { light: true, push: 0, kind: 'spell' }); sfx('punch'); G.shake = Math.max(G.shake || 0, 0.2); }); }],
    [1.48, () => { const c = handR(); sfx('boom'); AFX.impact(70); bigBoom(c, { R1: R.cyan, c: 0x9ff3ff, sky: 0x4a6aa0, rock: 0x4a5470 }, 0.7); let n = 0; for (const e of near(c, 3.6)) { hitE(e, 32, 0x9ff3ff, { from: c, push: 9, heavy: true, up: 5, kind: 'spell' }); n++; } hits(n, 0.1, 0.5); }]], 8);
  if (!ok) return false;
  scene.add(orb); addFx(1.5, () => { orb.position.copy(handR()); rings.forEach((r, i) => r.rotation.set(G.time * 12 + i * 1.1, G.time * 9 + i * 2, 0)); }, () => scene.remove(orb));
  return true;
} });
def('fist', { name: 'Meteor Fist Barrage', group: 'Power move', cd: 10, cost: 25, fn() {
  const tr = [[0, {}], [0.1, { ...PUNCHR, fwd: 1.5 }, 'snap']]; for (let i = 0; i < 12; i++) tr.push([0.18 + i * 0.07, i % 2 ? { ...PUNCHR, fwd: 1.5 } : { ...PUNCHL, fwd: 1.5 }, 'snap']); tr.push([1.05, { ...CROUCH, fwd: 1.5 }], [1.15, { ...UPPER, fwd: 2 }, 'snap'], [1.5, { fwd: 2 }]);
  const ev = []; for (let i = 0; i < 24; i++) ev.push([0.15 + i * 0.037, () => { const c = chest().addScaledVector(fwd(), 1.4); burst(GL, c.clone().add(new V(rnd(-0.4, 0.4), rnd(-0.4, 0.4), rnd(-0.4, 0.4))), R.gold, 4, { speed: 4, life: 0.25, size: [0.12, 0.03] }); sfx('punch', rnd(-0.3, 0.3)); for (const e of near(c, 1.8)) hitE(e, 3, 0xffd27a, { light: true, push: 0.3 }); }]);
  ev.push([1.15, () => { const c = chest().addScaledVector(fwd(), 1.4); sfx('hitL'); AFX.impact(60); AFX.speedLines(0.4); let n = 0; for (const e of near(c, 2.4)) { hitE(e, 26, 0xffd27a, { heavy: true, up: 11, push: 2, launch: true }); n++; } hits(n, 0.1, 0.5); }]);
  return act(tr, 1.5, ev, 6);
} });

// ---------- Ninja arts ----------
function spawnClones(n, dur) {
  const cl = [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU + player.facing, p = ground(player.pos.clone().add(new V(Math.cos(a) * 1.8, 0, Math.sin(a) * 1.8))); const m = hero.root.clone(true); m.position.copy(p); m.rotation.y = player.facing; scene.add(m); smoke(p); cl.push({ m, p, cd: rnd(0.2, 0.6), spin: 0 }); }
  tick(dur, (dt) => { cl.forEach((o) => { const e = nearestTo(o.p, 16); if (e) { const dx = e.pos.x - o.p.x, dz = e.pos.z - o.p.z, d = Math.hypot(dx, dz) || 1; if (d > 1.6) { const s = Math.min(d - 1.5, 7 * dt); o.p.x += dx / d * s; o.p.z += dz / d * s; } o.m.rotation.y = Math.atan2(dx, dz); o.cd -= dt;
    if (o.cd <= 0 && d < 2.4) { o.cd = 0.55; o.spin = 0.25; AFX.inkSlash(coreOf(e), 0x9ff3ff, 0.9); hitE(e, 10, 0x9ff3ff, { push: 2 }); G.addCombo(1); sfx('swing'); } } ground(o.p); o.m.position.copy(o.p); if (o.spin > 0) { o.spin -= dt; o.m.rotation.y += dt * 30; } }); },
  () => { cl.forEach((o) => { smoke(o.p); scene.remove(o.m); }); sfx('poof'); });
}
def('clones', { name: 'Shadow Clone Squad', group: 'Ninja art', cd: 18, cost: 40, fn() {
  return act([[0, {}], [0.15, SEAL], [0.55, SEAL], [0.75, {}]], 0.75, [[0.02, () => { AFX.seals(2); sfx('seal', 0, 0); sfxIn(0.14, 'seal', 0, 1); }], [0.45, () => { sfx('poof'); spawnClones(4, 6); }]], 0);
} });
def('palm', { name: 'Lightning Palm Thrust', group: 'Ninja art', cd: 11, cost: 35, fn() {
  const orb = mesh(GEO.sph, basic(0xe8f6ff)); orb.scale.setScalar(0.18); const gl = mesh(GEO.sph, glowMat(0x9fd8ff, 0.5)); gl.scale.setScalar(0.4); scene.remove(orb); scene.remove(gl);
  const marked = new Set();
  const ok = act([[0, {}], [0.2, PALMBACK], [0.9, PALMBACK], [0.98, { ...PALM, fwd: 11 }, 'snap'], [1.3, { ...PALM, fwd: 11 }], [1.6, { fwd: 11 }]], 1.6, [
    [0.01, () => { sfx('crackle', 0, 0.9); AFX.fov(0.08, 0.9); }],
    [0.96, () => { player.phasing = true; sfx('thunder'); sfx('swing'); AFX.speedLines(0.5); AFX.impact(60); const a = player.pos.clone(), f = fwd(); lineHits(a, f, 12, 1.5, (e) => marked.add(e)); for (let i = 0; i < 5; i++) after(i * 0.03, ghostTrail);
      after(0.15, () => { player.phasing = false; let n = 0; marked.forEach((e) => { if (!e.alive) return; const c = coreOf(e); for (let j = 0; j < 3; j++) bolt(c, c.clone().add(new V(rnd(-1.5, 1.5), rnd(-1, 2), rnd(-1.5, 1.5))), 0.25, 0.8); hitE(e, 45, 0xc9e6ff, { dir: f, push: 8, heavy: true }); e.stun = Math.max(e.stun, e.T.boss ? 0.3 : 1); n++; }); hits(n, 0.12, 0.55); }); }]], 12);
  if (!ok) return false;
  scene.add(orb, gl); addFx(1.0, () => { const h = handR(); orb.position.copy(h); gl.position.copy(h); gl.scale.setScalar(0.4 + Math.random() * 0.15); if (Math.random() < 0.7) bolt(h, h.clone().add(new V(rnd(-0.6, 0.6), rnd(-0.6, 0.6), rnd(-0.6, 0.6))), 0.06, 0.4); }, () => scene.remove(orb, gl));
  return true;
} });
function greatFireball(start, f) {
  const g = new THREE.Group(), s1 = mesh(GEO.sph, glowMat(0xff7a2e, 0.85), g), s2 = mesh(GEO.sph, glowMat(0xffd27a, 0.9), g), s3 = mesh(GEO.sph, basic(0xfff1b0), g); scene.add(g); const hs = new Set();
  addFx(1.0, (k) => { const d = 1 + k * 13, r = 0.5 + Math.min(1, k * 2) * 2.6; g.position.copy(start).addScaledVector(f, d); s1.scale.setScalar(r); s2.scale.setScalar(r * 0.75); s3.scale.setScalar(r * 0.4);
    for (let i = 0; i < 8; i++) { const a = Math.random() * TAU, b = Math.random() * Math.PI; sp(GL, g.position.x + Math.cos(a) * Math.sin(b) * r, g.position.y + Math.cos(b) * r, g.position.z + Math.sin(a) * Math.sin(b) * r, rnd(-1, 1), rnd(0, 2), rnd(-1, 1), R.fire, 0.5, 0.8, 0.2, 1, -1, 1); }
    if (Math.random() < 0.3) groundFire(ground(g.position.clone()), 2);
    for (const e of near(g.position, r + 0.5)) { if (hs.has(e)) continue; hs.add(e); hitE(e, 35, 0xff7a2e, { from: g.position, push: 6, heavy: true, kind: 'spell' }); applyStatus(e, 'burn', 4); G.addCombo(1); } },
  () => { bigBoom(g.position.clone(), { R1: R.fire, c: 0xff7a2e, sky: 0xb05a2a, rock: 0x3a2a26 }, 0.8); scene.remove(g); });
}
def('fireball', { name: 'Great Fireball', group: 'Ninja art', cd: 11, cost: 35, fn() {
  return act([[0, {}], [0.1, SEAL], [0.45, SEAL], [0.55, { ...TWO, hdX: -0.2 }, 'snap'], [1.4, TWO], [1.6, {}]], 1.6, [[0.02, () => { AFX.seals(3); [0, 0.12, 0.24].forEach((d, i) => sfxIn(d, 'seal', 0, i)); }], [0.55, () => { sfx('fire', 0, true); AFX.fov(0.06, 0.5); greatFireball(player.pos.clone().add(new V(0, 1.5, 0)), fwd()); }]], 12);
} });

// ---------- Ki arts ----------
function kiShot(a, to, size, e, dmg, onEnd) {
  const g = new THREE.Group(); mesh(GEO.sph, basic(0xfff8d8), g).scale.setScalar(size * 0.5); mesh(GEO.sph, glowMat(0xffd27a, 0.7), g).scale.setScalar(size);
  proj(g, a, to, 0.18 + size * 0.3, 0, (q) => sp(GL, q.x, q.y, q.z, 0, 0, 0, R.gold, 0.25, size * 0.8, 0.05, 1, 0, 0), () => { burst(GL, to, R.gold, 8, { speed: 4, life: 0.35, size: [0.15, 0.04] }); if (e && e.alive && dmg) { hitE(e, dmg, 0xffd27a, { light: true, push: 1, kind: 'spell' }); G.addCombo(1); } if (onEnd) onEnd(); });
}
def('volley', { name: 'Ki Volley', group: 'Ki art', cd: 9, cost: 30, fn() {
  const tr = [[0, {}]]; for (let i = 0; i < 10; i++) tr.push([0.08 + i * 0.1, i % 2 ? PUNCHR : PUNCHL, 'snap']); tr.push([1.1, SEAL], [1.6, SEAL], [1.7, TWO, 'snap'], [2.1, {}]);
  const ev = [];
  for (let i = 0; i < 18; i++) ev.push([0.08 + i * 0.055, () => { const a = i % 2 ? handR() : handL(), tg = live().filter((e) => e.pos.distanceTo(player.pos) < 18), e = tg.length ? tg[Math.floor(Math.random() * tg.length)] : null; const to = e ? coreOf(e).add(new V(rnd(-0.4, 0.4), rnd(-0.3, 0.3), rnd(-0.4, 0.4))) : a.clone().addScaledVector(fwd(), 14); kiShot(a, to, 0.22, e, 6); sfx('ki', rnd(-0.3, 0.3)); }]);
  ev.push([1.1, () => { sfx('charge', 0, 0.55); tick(0.55, () => converge(handR().lerp(handL(), 0.5), R.gold, 3, 1.5, 0.25, 0.2)); }]);
  ev.push([1.7, () => { const a = handR().lerp(handL(), 0.5), e = target(20) || densest(player.pos, 20), to = e ? coreOf(e) : a.clone().addScaledVector(fwd(), 16);
    kiShot(a, to, 0.7, null, 0, () => { sfx('boom'); AFX.impact(60); bigBoom(to, { R1: R.gold, c: 0xffd27a, sky: 0x8a7a40, rock: 0x4a4552 }, 0.8); let n = 0; for (const x of near(to, 4)) { hitE(x, 38, 0xffd27a, { from: to, push: 8, heavy: true, up: 5, kind: 'spell' }); n++; } hits(n, 0.1, 0.5); }); }]);
  return act(tr, 2.1, ev, 18);
} });
def('worldorb', { name: 'World Orb', group: 'Ki art', cd: 40, cost: 70, fn() {
  const orb = new THREE.Group(), o1 = mesh(GEO.sph, basic(0xe8f6ff), orb), o2 = mesh(GEO.sph, glowMat(0xbfe8ff, 0.5), orb); let r = 0.2;
  const ok = act([[0, {}], [0.4, SKY], [2.6, SKY], [2.75, { ...TWO, hdX: -0.2 }, 'snap'], [3.2, TWO], [3.5, {}]], 3.5, [
    [0.05, () => { sfx('choir', 0, 2.5); sfx('charge', 0, 2.5, true); AFX.fov(-0.12, 2.6); G.darkT = 0.35; }],
    [2.72, () => { const e = densest(player.pos, 26) || target(26); const to = e ? ground(e.pos.clone()).add(new V(0, 0.5, 0)) : ground(player.pos.clone().addScaledVector(fwd(), 12)).add(new V(0, 0.5, 0)); const a = orb.position.clone(); scene.remove(orb);
      proj(orb, a, to, 0.7, 2, (q) => { for (let i = 0; i < 6; i++) sp(GL, q.x + rnd(-r, r), q.y + rnd(-r, r), q.z + rnd(-r, r), rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), R.cyan, 0.5, 0.6, 0.1, 1, 0, 1); },
        () => { G.darkT = 0; sfx('boom'); sfxIn(0.15, 'boom'); AFX.impact(120); AFX.slowMo(0.6, 0.3); bigBoom(to, { R1: R.cyan, c: 0xbfe8ff, sky: 0x6a8ac0, rock: 0x4a5470 }, 1.8); let n = 0; for (const x of near(to, 8)) { hitE(x, 90, 0xbfe8ff, { from: to, push: 12, heavy: true, up: 9, kind: 'spell' }); n++; } hits(n, 0.15, 0.8); }, (t) => t * t); }]], 0, 0.95);
  if (!ok) return false;
  scene.add(orb);
  addFx(2.72, (k) => { r = 0.2 + k * 3.8; const top = player.pos.clone().add(new V(0, 4 + r, 0)); orb.position.copy(top); o1.scale.setScalar(r * 0.7); o2.scale.setScalar(r);
    for (let i = 0; i < 5; i++) { const a = Math.random() * TAU, d = rnd(12, 25), q = top.clone().add(new V(Math.cos(a) * d, rnd(-4, 6), Math.sin(a) * d)), v = top.clone().sub(q).multiplyScalar(1.2); sp(GL, q.x, q.y, q.z, v.x, v.y, v.z, Math.random() < 0.5 ? R.cyan : R.gold, 0.8, 0.3, 0.08, 1, 0, 0); } });
  return true;
} });
def('scream', { name: 'Power Scream', group: 'Ki art', cd: 20, cost: 0, fn() {
  return act([[0, {}], [0.2, ROAR], [1.4, ROAR], [1.7, {}]], 1.7, [[0.05, () => { sfx('scream'); AFX.fov(0.1, 0.4); auraBurst(0xffd27a, 1.4); }],
    [0.35, () => { AFX.impact(70); G.shake = Math.max(G.shake || 0, 0.8); const o = ground(player.pos.clone()); [0, 0.15, 0.3].forEach((d) => after(d, () => shock(o, 0xffd27a, 8, 0.6))); cracks(o, 0xffd27a, 12, 3); debris(o, 8, 0x8a8798);
      let n = 0; for (const e of near(o, 7.5)) { hitE(e, 15, 0xffd27a, { from: o, push: 14, up: 3 }); n++; } hits(n, 0.06, 0.4); player.mana = Math.min(player.maxMana, player.mana + 40); player.stamina = 100; popNumber(player.pos.clone().setY(player.pos.y + 2.6), '+40 mana', 'gain'); }]], 0);
} });

// ---------- Dark sorcery ----------
def('azure', { name: 'Azure Pull / Crimson Repel', group: 'Dark sorcery', cd: 14, cost: 40, fn() {
  const t = target(16), p = ground(t ? t.pos.clone() : player.pos.clone().addScaledVector(fwd(), 8)), c = p.clone().setY(p.y + 1.2);
  return act([[0, {}], [0.15, PALM], [1.1, PALM], [1.2, { ...PALM, rSx: -1.7 }, 'snap'], [1.7, PALM], [1.9, {}]], 1.9, [
    [0.15, () => { sfx('pull'); const blue = new THREE.Group(); mesh(GEO.sph, basic(0xd8ecff), blue).scale.setScalar(0.35); mesh(GEO.sph, glowMat(0x4fa8ff, 0.6), blue).scale.setScalar(0.8); blue.position.copy(c); scene.add(blue);
      tick(1.0, (dt) => { pullIn(c, 10, 26, dt); for (let i = 0; i < 4; i++) { const a = Math.random() * TAU, rr = rnd(3, 9), q = c.clone().add(new V(Math.cos(a) * rr, rnd(-1, 1), Math.sin(a) * rr)), v = c.clone().sub(q).multiplyScalar(2); sp(GL, q.x, q.y, q.z, v.x, v.y, v.z, R.cyan, 0.4, 0.2, 0.05, 1, 0, 0); } blue.scale.setScalar(1 + Math.sin(G.time * 20) * 0.08); }, () => scene.remove(blue)); }],
    [1.2, () => { const a = handR(), red = new THREE.Group(); mesh(GEO.sph, basic(0xffe0e0), red).scale.setScalar(0.3); mesh(GEO.sph, glowMat(0xff3355, 0.7), red).scale.setScalar(0.7); sfx('charge', 0, 0.25);
      proj(red, a, c, 0.3, 0, (q) => sp(GL, q.x, q.y, q.z, 0, 0, 0, R.fire, 0.3, 0.5, 0.05, 1, 0, 0), () => { sfx('boom'); AFX.impact(80); bigBoom(c, { R1: R.mag, c: 0xff3355, sky: 0x8a2a3a, rock: 0x4a3a4a }, 0.9); let n = 0; for (const e of near(c, 5)) { hitE(e, 50, 0xff3355, { from: c, push: 14, heavy: true, up: 6, kind: 'spell' }); n++; } hits(n, 0.12, 0.6); }); }]], 16);
} });
function chainBind(e) {
  const a = e.pos.clone().add(new V(rnd(-3, 3), rnd(4, 6), rnd(-3, 3))), portal = new THREE.Group(); mesh(GEO.sph, basic(0x0a0410), portal).scale.set(0.8, 0.25, 0.8); mesh(new THREE.TorusGeometry(0.85, 0.06, 6, 24), glowMat(0x9a5cff, 0.9), portal, 0, 0, 0, { rot: [Math.PI / 2, 0, 0] }); portal.position.copy(a); scene.add(portal);
  const links = []; for (let i = 0; i < 10; i++) { const l = mesh(new THREE.TorusGeometry(0.12, 0.035, 5, 10), toon(0x8a86a8, { emissive: 0x4a2a8a, emissiveIntensity: 0.5 }), scene, a.x, a.y, a.z); links.push(l); }
  const lock = e.T.boss ? 1 : 3; applyStatus(e, 'root', lock); e.stun = Math.max(e.stun, lock); sfx('chain');
  addFx(lock, (k) => { const c = coreOf(e), u = Math.min(1, k * 6 * lock / 3); links.forEach((l, i) => { l.position.lerpVectors(a, c, (i + 1) / links.length * u); l.lookAt(c); if (i % 2) l.rotateZ(Math.PI / 2); }); portal.rotation.y += 0.05; },
    () => { links.forEach((l) => scene.remove(l)); scene.remove(portal); if (e.alive) { const f = player.pos.clone().sub(e.pos).setY(0).normalize(); e.vel.x += f.x * 8 / e.mass; e.vel.z += f.z * 8 / e.mass; hitE(e, 30, 0x9a5cff, { push: 0, heavy: true, kind: 'spell' }); G.addCombo(1); sfx('hitL'); } });
}
def('chains', { name: 'Cursed Chains', group: 'Dark sorcery', cd: 13, cost: 35, fn() {
  return act([[0, {}], [0.15, SEAL], [0.5, SEAL], [0.6, PALM, 'snap'], [1, {}]], 1, [[0.4, () => { const tg = live().filter((e) => e.pos.distanceTo(player.pos) < 14).slice(0, 6); if (!tg.length) { say('No targets'); return; } tg.forEach((e, i) => after(i * 0.08, () => chainBind(e))); }]], 14);
} });

// ---------- Mobility and weapon styles ----------
def('grapple', { name: 'Grapple Wire Spin', group: 'Mobility', cd: 9, cost: 20, fn() {
  const f = fwd(), start = player.pos.clone(), right = new V(f.z, 0, -f.x), anchor = start.clone().addScaledVector(f, 5).add(new V(0, 9, 0)), hs = new Map();
  const wires = [0, 1].map(() => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V(), new V()]), new THREE.LineBasicMaterial({ color: 0xcfd6e6 })); l.frustumCulled = false; return l; });
  const ok = act([[0, {}], [0.12, { ...SKY, lSx: -2.4, rSx: -2.4 }], [0.3, SPIN], [1.1, SPIN], [1.3, {}]], 1.3, [[0.02, () => { sfx('kunai'); sfx('swing'); }],
    [0.2, () => { sfx('whirr', 0, 0.9); player.phasing = true; addFx(0.9, (k) => { const p = start.clone().addScaledVector(f, k * 11); p.y = heightAt(p.x, p.z) + Math.sin(k * Math.PI) * 4; player.pos.copy(p); player.vy = 0; player.facing += 0.6; if (Math.random() < 0.6) ghostTrail();
      for (const e of near(p, 2.8)) { const lt = hs.get(e) || -9; if (G.time - lt < 0.25) continue; hs.set(e, G.time); hitE(e, 14, 0xbff5d8, { from: p, push: 4 }); G.addCombo(1); AFX.inkSlash(coreOf(e), 0xbff5d8, 1); sfx('slashHit'); } }, () => { player.phasing = false; player.facing = Math.atan2(f.x, f.z); }); }]], 0, 0.95);
  if (!ok) return false;
  wires.forEach((w) => scene.add(w));
  addFx(1.1, () => { const h = handR(); wires.forEach((w, i) => w.geometry.setFromPoints([h, anchor.clone().addScaledVector(right, (i ? 1 : -1) * 2.5)])); }, () => wires.forEach((w) => scene.remove(w)));
  return true;
} });
function stretchArm(a, b, life, thick) {
  const d = a.distanceTo(b), m = mesh(ARMG, toon(0xf4d9c6), scene, 0, 0, 0, { ol: 1.15 }), fist = mesh(GEO.sph, toon(0xf4d9c6), scene, b.x, b.y, b.z, { scale: [thick * 2.2, thick * 2.2, thick * 2.2], ol: 1.1 });
  m.position.lerpVectors(a, b, 0.5); m.lookAt(b); m.rotateX(Math.PI / 2); m.scale.set(thick, d, thick); addFx(life, () => {}, () => scene.remove(m, fist)); burst(GL, b, R.gold, 3, { speed: 3, life: 0.2, size: [0.1, 0.03] });
}
def('gatling', { name: 'Stretch Gatling Punch', group: 'Mobility', cd: 9, cost: 25, fn() {
  const t = target(9), tr = [[0, {}]]; for (let i = 0; i < 14; i++) tr.push([0.05 + i * 0.08, i % 2 ? PUNCHR : PUNCHL, 'snap']); tr.push([1.2, CROUCH], [1.3, { ...PUNCHR, rSx: -1.6 }, 'snap'], [1.6, {}]);
  const aim = () => (t && t.alive ? coreOf(t) : handR().addScaledVector(fwd(), 7));
  const ev = []; for (let i = 0; i < 28; i++) ev.push([0.06 + i * 0.04, () => { const a = i % 2 ? handR() : handL(), tt = aim().add(new V(rnd(-0.5, 0.5), rnd(-0.4, 0.4), rnd(-0.5, 0.5))); stretchArm(a, tt, 0.08, 0.09); sfx('punch', rnd(-0.3, 0.3)); for (const e of near(tt, 1.4)) hitE(e, 3, 0xffd27a, { light: true, push: 0.4 }); }]);
  ev.push([1.3, () => { const a = handR(), tt = aim(); stretchArm(a, tt, 0.3, 0.25); sfx('hitL'); AFX.impact(60); let n = 0; for (const e of near(tt, 2)) { hitE(e, 25, 0xffd27a, { heavy: true, push: 10, up: 4 }); n++; } hits(n, 0.1, 0.5); }]);
  return act(tr, 1.6, ev, 9);
} });
def('tornado', { name: 'Three-Blade Tornado', group: 'Mobility', cd: 12, cost: 30, fn() {
  const mk = () => { const b = new THREE.Group(); mesh(new THREE.BoxGeometry(0.05, 0.9, 0.012), toon(0xdff6ff, { emissive: 0x2a6aa0, emissiveIntensity: 0.4 }), b, 0, 0.45, 0, { ol: 1.08 }); return b; };
  const b1 = mk(), b2 = mk(), tk = every(0.15);
  const ok = act([[0, {}], [0.15, SPIN], [1.9, SPIN], [2.1, {}]], 2.1, [[0.05, () => sfx('whirr', 0, 1.8)], [1.85, () => { sfx('hitL'); AFX.impact(60); let n = 0; for (const e of near(player.pos, 4)) { hitE(e, 22, 0xcfd6e6, { push: 10, up: 7, heavy: true }); n++; } hits(n, 0.1, 0.5); }]], 0, 0.95);
  if (!ok) return false;
  hero.lArm.hand.add(b1); b1.rotation.x = 1.2; hero.head.add(b2); b2.position.set(0, -0.08, 0.15); b2.rotation.z = Math.PI / 2;
  tick(1.8, (dt) => { player.facing += dt * 22; const p = player.pos; for (let i = 0; i < 8; i++) { const h = rnd(0, 3), r = 1 + h * 0.6, a = Math.random() * TAU; sp(GL, p.x + Math.cos(a) * r, p.y + h, p.z + Math.sin(a) * r, -Math.sin(a) * 8, rnd(0.5, 2), Math.cos(a) * 8, Math.random() < 0.5 ? R.cyan : WIND, 0.4, 0.2, 0.05, 0.9, 0, 0.5); }
    pullIn(p, 7, 12, dt); const w = wantDir(new V()); p.x += w.x * 4 * dt; p.z += w.z * 4 * dt;
    if (tk(dt)) { let n = 0; for (const e of near(p, 3)) { hitE(e, 6, 0xcfd6e6, { light: true, push: 1 }); n++; } if (n) { G.addCombo(n); sfx('slashHit', rnd(-0.5, 0.5)); } } }, () => { if (b1.parent) b1.parent.remove(b1); if (b2.parent) b2.parent.remove(b2); });
  return true;
} });

// ---------- Transformations ----------
function buildMask() { const g = new THREE.Group(); mesh(new THREE.SphereGeometry(0.14, 16, 12, Math.PI / 2 - 1.1, 2.2, 0.3, 2.4), toon(0xf4f4f4), g, 0, 0, 0.02, { ol: 1.06 }); for (const s of [1, -1]) { mesh(new THREE.BoxGeometry(0.02, 0.16, 0.02), basic(0xd01a2a), g, s * 0.05, -0.01, 0.135); mesh(new THREE.BoxGeometry(0.045, 0.012, 0.01), basic(0x000000), g, s * 0.048, 0.01, 0.142); } return g; }
function buildSageEyes() { const g = new THREE.Group(), m = basic(0xff8a2a); for (const s of [1, -1]) { mesh(new THREE.BoxGeometry(0.035, 0.012, 0.006), m, g, s * 0.05, 0.035, 0.12); mesh(new THREE.BoxGeometry(0.008, 0.04, 0.006), m, g, s * 0.085, -0.005, 0.11); } return g; }
def('aura', { name: 'Awakened Aura', group: 'Transformation', kind: 'trans', cd: 45, cost: 0, fn() {
  return act([[0, {}], [0.2, ROAR], [0.8, ROAR], [1, {}]], 1, [[0.05, () => sfx('powerup')], [0.6, () => { AFX.impact(60); AFX.cutIn('AWAKENED', 'Aura unleashed', '#ffb347'); burst(GL, chest(), R.gold, 60, { speed: 8, life: 0.7, size: [0.25, 0.05] }); addBuff('aura', 12, 1.3, { tick: (dt) => { player.stamina = Math.min(100, player.stamina + 20 * dt); auraParticles(R.fire, 2); } }); }]], 0);
} });
def('release', { name: 'Blade Release', group: 'Transformation', kind: 'trans', cd: 50, cost: 0, fn() {
  return act([[0, {}], [0.3, HOLDUP], [0.9, HOLDUP], [1.05, S2, 'snap'], [1.4, {}]], 1.4, [[0.05, () => { sfx('charge', 0, 0.9, true); sfxIn(0.8, 'roar'); auraBurst(0x9ff3ff, 0.9); }],
    [0.95, () => { sfx('boom'); AFX.impact(90); AFX.cutIn('BLADE RELEASE', 'Rift-forged edge', '#9ff3ff'); hero.blade.scale.set(1.6, 1.6, 1.6); addBuff('release', 14, 1.25, { tick: () => { if (Math.random() < 0.5) { const p = hero.blade.localToWorld(new V(0, rnd(0, 0.9), 0)); sp(GL, p.x, p.y, p.z, 0, 0.5, 0, R.cyan, 0.4, 0.15, 0.03, 1, 0, 1); } }, end: () => hero.blade.scale.set(1, 1, 1) }); }]], 0);
} });
def('mask', { name: 'Masked Fury', group: 'Transformation', kind: 'trans', cd: 60, cost: 0, fn() {
  return act([[0, {}], [0.2, { ...SEAL, hdX: 0.4 }], [0.7, { ...SEAL, hdX: 0.4 }], [0.85, ROAR, 'snap'], [1.3, {}]], 1.3, [[0.15, () => sfx('mask')],
    [0.8, () => { AFX.impact(80); AFX.cutIn('MASKED FURY', 'Something else wakes up', '#ff2a3a'); const m = buildMask(); hero.head.add(m); addBuff('mask', 10, 1.6, { tick: (dt) => { player.hp = Math.max(1, player.hp - 2 * dt); auraParticles(DARKRED, 3); }, end: () => { hero.head.remove(m); burst(GL, player.pos.clone().setY(player.pos.y + 1.7), R.spark, 20, { speed: 4, life: 0.4, size: [0.1, 0.03] }); sfx('shatter'); } }); }]], 0);
} });
def('sage', { name: 'Sage Mode', group: 'Transformation', kind: 'trans', cd: 70, cost: 0, fn() {
  return act([[0, {}], [0.3, MEDITATE], [1.8, MEDITATE], [2.1, {}]], 2.1, [[0.05, () => { sfx('sage'); tick(1.7, () => { for (let i = 0; i < 3; i++) { const a = Math.random() * TAU, r = rnd(4, 9), p = player.pos, q = p.clone().add(new V(Math.cos(a) * r, rnd(0, 2), Math.sin(a) * r)), v = p.clone().add(new V(0, 1, 0)).sub(q).multiplyScalar(1.4); sp(GL, q.x, q.y, q.z, v.x, v.y, v.z, Math.random() < 0.5 ? R.green : R.gold, 0.7, 0.2, 0.05, 1, 0, 0); } }); }],
    [1.8, () => { AFX.impact(80); AFX.cutIn('SAGE MODE', 'Nature energy gathered', '#ffb347'); const eyes = buildSageEyes(); hero.head.add(eyes); addBuff('sage', 14, 1.4, { tick: (dt) => { player.mana = Math.min(player.maxMana, player.mana + 10 * dt); player.hp = Math.min(player.maxHp, player.hp + 3 * dt); auraParticles(R.green, 1); }, end: () => hero.head.remove(eyes) }); }]], 0, 1);
} });
def('domain', { name: 'Rift Domain', group: 'Transformation', kind: 'trans', cd: 90, cost: 60, fn() {
  return act([[0, {}], [0.2, SEAL], [1.2, SEAL], [1.4, ROAR], [1.8, {}]], 1.8, [[0.05, () => { sfx('domain'); AFX.cutIn('RIFT DOMAIN', 'Everything here belongs to Wren', '#9a5cff'); }],
    [1.3, () => { const c = ground(player.pos.clone()); AFX.impact(100); AFX.tint('90,30,160', 10); decal(c, 0x2a1040, 16, 10, 0.55); decal(c, 0x9a5cff, 16.5, 10, 0.4, true); magicCircle(scene, c.clone().setY(c.y + 0.08), false, 0x9a5cff, 10, 14); G.darkT = 0.45;
      const eye = mesh(GEO.sph, basic(0xff3355), scene, c.x, c.y + 14, c.z); eye.scale.set(2.4, 0.8, 0.5);
      addBuff('domain', 10, 1.5, { tick: () => { for (const e of near(c, 16)) applyStatus(e, 'freeze', 0.4); eye.lookAt(camera.position); if (Math.random() < 0.5) { const a = Math.random() * TAU, r = rnd(0, 16); sp(GL, c.x + Math.cos(a) * r, c.y + 0.2, c.z + Math.sin(a) * r, 0, rnd(1, 3), 0, VOIDR, 1, 0.2, 0.05, 1, 0, 1); } }, end: () => { G.darkT = 0; scene.remove(eye); } }); }]], 0);
} });

// ================= Rival Clash (Rift Cannon vs the Golem) =================
const clashTick = every(0.05);
function drawClash(ctx, W, H, dt, D) {
  if (!clash) return; const w = W * 0.4, x = W / 2 - w / 2, y = H * 0.2;
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - 4 * D, y - 4 * D, w + 8 * D, 22 * D);
  ctx.fillStyle = '#ffd27a'; ctx.fillRect(x, y, w * clash.p, 14 * D); ctx.fillStyle = '#ff7a1a'; ctx.fillRect(x + w * clash.p, y, w * (1 - clash.p), 14 * D);
  ctx.fillStyle = '#fff'; ctx.fillRect(x + w * clash.p - 2 * D, y - 4 * D, 4 * D, 22 * D);
  if (!clash.done) { ctx.font = `900 ${22 * D}px Cinzel, Georgia, serif`; ctx.textAlign = 'center'; ctx.lineWidth = 5 * D; ctx.strokeStyle = '#07060c'; ctx.strokeText('MASH ATTACK!', W / 2, y + 48 * D); ctx.fillStyle = '#fff'; ctx.fillText('MASH ATTACK!', W / 2, y + 48 * D); }
}
function startClash(g) {
  const ok = act([[0, {}], [0.3, TWO], [5.4, TWO], [5.6, {}]], 5.6, [], 28, 1);
  if (!ok) return false;
  g.stun = Math.max(g.stun, 6); clash = { g, p: 0.5, t: 4.6, delay: 0.9, done: false };
  AFX.cutIn('RIVAL CLASH', 'Mash attack to overpower!', '#ffd27a'); sfx('cut'); sfxIn(0.9, 'beam', 0, 4.2); AFX.hook(drawClash);
  return true;
}
function clashPress() { if (clash && !clash.done && clash.delay <= 0) { clash.p = Math.min(1, clash.p + 0.045); G.shake = Math.max(G.shake || 0, 0.15); sfx('punch'); } }
function updClash(dt) {
  if (!clash) return; const c = clash; if (c.delay > 0) { c.delay -= dt; return; }
  if (!c.done) {
    c.t -= dt; c.p = Math.max(0, c.p - dt * 0.1);
    if (!c.g.alive) { c.done = true; } else {
      c.g.stun = Math.max(c.g.stun, 0.5); const a = handR().lerp(handL(), 0.5), gc = coreOf(c.g), mid = a.clone().lerp(gc, c.p);
      if (clashTick(dt)) { beam(a, mid, 0xffd27a, 1.4, 0.07); beam(a, mid, 0xffffff, 0.5, 0.07); beam(gc, mid, 0xff7a1a, 1.6, 0.07); burst(GL, mid, Math.random() < 0.5 ? R.gold : R.fire, 6, { speed: 6, life: 0.3, size: [0.2, 0.05] }); G.shake = Math.max(G.shake || 0, 0.2); }
      if (c.p >= 1 || c.p <= 0 || c.t <= 0) {
        c.done = true; const win = c.p >= 0.5;
        if (win) { AFX.banner('CLASH WON', '#ffd27a', 1.5, 64); AFX.impact(140); AFX.slowMo(0.8, 0.3); sfx('boom'); sfxIn(0.1, 'boom'); bigBoom(gc, { R1: R.gold, c: 0xffd27a, sky: 0x8a7a40, rock: 0x62606b }, 1.5); hurtEnemy(c.g, 300, { kind: 'spell', heavy: true, push: 0, color: 0xffd27a }); if (c.g.alive) { c.g.poise = 1; hurtEnemy(c.g, 10, { kind: 'spell', heavy: true, push: 0 }); } G.addCombo(5); }
        else { AFX.banner('OVERPOWERED', '#ff7a1a', 1.5, 60); AFX.impact(100); sfx('boom'); G.hurtPlayer(c.g, 30, { unblockable: true, heavy: true }); }
        c.g.stun = 0; setTimeout(() => { AFX.unhook(drawClash); clash = null; }, 1500);
      }
    }
  }
}

// ================= Movement techniques =================
const mv = { blinkCd: 0, airDash: 1, sky: 2, afterCd: 0, counterCd: 0, sparkCd: 0, lastStandCd: 0, teamCd: 0, kunaiCd: 0, tagCd: 0, comboCount: 0, comboT: 0, nextCine: 30 };
const canMove = () => player.state === 'move' || player.state === 'block' || (player.state === 'action' && player.act && player.act.t >= player.act.def.cancelAt);
function flashStep() {
  if (!G.playing || G.paused || mv.blinkCd > 0 || !canMove()) return;
  if (player.stamina < 15) { say('Low stamina'); return; }
  const t = target(16), a = player.pos.clone(); let b;
  if (t) { const dir = t.pos.clone().sub(a).setY(0).normalize(); b = t.pos.clone().addScaledVector(dir, t.radius + 1.4); } else { const w = wantDir(new V()); b = a.clone().addScaledVector(w.lengthSq() > 0.01 ? w.normalize() : fwd(), 7); }
  ground(b); player.stamina -= 15; mv.blinkCd = 2.2; for (let i = 0; i < 5; i++) ghostAt(a.clone().lerp(b, i / 5));
  player.pos.copy(b); player.invuln = Math.max(player.invuln || 0, 0.25); sfx('blink'); AFX.speedLines(0.25); beam(a.clone().setY(a.y + 1), b.clone().setY(b.y + 1), 0x9ff3ff, 0.2, 0.25);
  if (t) { player.facing = Math.atan2(t.pos.x - b.x, t.pos.z - b.z); after(0.05, () => { if (!t.alive) return; AFX.inkSlash(coreOf(t), 0x9ff3ff, 1.2); hitE(t, 14, 0x9ff3ff, { push: 3 }); G.addCombo(1); sfx('slashHit'); }); }
}
function airDash() {
  if (player.grounded || player.state !== 'move' || mv.airDash <= 0) return false;
  const w = wantDir(new V()), d = w.lengthSq() > 0.01 ? w.normalize() : fwd(); mv.airDash--; player.vel.addScaledVector(d, 32); player.vy = Math.max(player.vy, 2); player.facing = Math.atan2(d.x, d.z);
  for (let i = 0; i < 3; i++) after(i * 0.04, ghostTrail); sfx('blink'); AFX.speedLines(0.2);
  const hs = new Set(); tick(0.25, () => { for (const e of near(player.pos, 1.8)) { if (hs.has(e)) continue; hs.add(e); hitE(e, 10, 0xbff5d8, { push: 4 }); G.addCombo(1); AFX.inkSlash(coreOf(e), 0xbff5d8, 1); } });
  return true;
}
function skyStep() {
  if (player.grounded || player.state !== 'move' || mv.sky <= 0) return false;
  mv.sky--; player.vy = 9.5; const p = player.pos.clone(); ringFacing(p, new V(0, 1, 0), 0xbff5d8, 1.3, 0.3); burst(GL, p, WIND, 12, { speed: 3, life: 0.4, size: [0.15, 0.03] }); sfx('jump'); sfxIn(0.02, 'blink');
  return true;
}

// ================= Kunai and shuriken =================
function shurikenMesh() { const g = new THREE.Group(), m = toon(0xcfd6e6, { emissive: 0x2a3050, emissiveIntensity: 0.3 }); for (let i = 0; i < 4; i++) { const b = mesh(new THREE.ConeGeometry(0.05, 0.22, 4), m, g, 0, 0, 0, { ol: 1.15 }); b.rotation.z = i * Math.PI / 2; b.position.set(Math.sin(i * Math.PI / 2) * -0.1, Math.cos(i * Math.PI / 2) * 0.1, 0); } return g; }
function kunaiMesh(tag) { const g = new THREE.Group(); mesh(new THREE.ConeGeometry(0.05, 0.28, 4), toon(0xcfd6e6), g, 0, 0, 0.14, { rot: [Math.PI / 2, 0, 0], ol: 1.15 }); mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 5), toon(0x2a2a3a), g, 0, 0, -0.08, { rot: [Math.PI / 2, 0, 0] }); if (tag) mesh(new THREE.BoxGeometry(0.1, 0.16, 0.005), basic(0xf4e8c8), g, 0, -0.1, -0.05); return g; }
function throwShuriken() {
  if (mv.kunaiCd > 0 || !canMove()) return; mv.kunaiCd = 0.9;
  act([[0, {}], [0.08, { ...POSES.LOBW, lSx: -1.6 }], [0.16, { ...POSES.LOBT }, 'snap'], [0.4, {}]], 0.4, [[0.14, () => {
    const tg = live().filter((e) => e.pos.distanceTo(player.pos) < 20).sort((a, b) => a.pos.distanceTo(player.pos) - b.pos.distanceTo(player.pos));
    for (let i = 0; i < 3; i++) { const e = tg[i % Math.max(1, tg.length)], a = handL(), to = e ? coreOf(e) : a.clone().addScaledVector(fwd(), 15).add(new V((i - 1) * 2, 0, 0)), s = shurikenMesh(); sfx('shuriken', (i - 1) * 0.4);
      proj(s, a, to, 0.25 + i * 0.03, 0.3, () => { s.rotation.y += 0.6; s.rotation.x = Math.PI / 2; }, () => { burst(GL, to, R.spark, 6, { speed: 3, life: 0.2, size: [0.1, 0.02] }); if (e && e.alive) { hitE(e, 7, 0xcfd6e6, { push: 1, kind: 'blaster' }); G.addCombo(1); sfx('kunai'); } }); } }]], 14, 0.6);
}
function throwTagKunai() {
  if (mv.tagCd > 0 || !canMove()) return; mv.tagCd = 6;
  act([[0, {}], [0.1, { ...POSES.LOBW }], [0.2, { ...POSES.LOBT }, 'snap'], [0.5, {}]], 0.5, [[0.18, () => {
    const e = target(18), a = handL(), to = e ? coreOf(e) : ground(a.clone().addScaledVector(fwd(), 10)).add(new V(0, 0.3, 0)), k = kunaiMesh(true); sfx('kunai');
    proj(k, a, to, 0.3, 0.4, () => k.lookAt(to), () => {
      const stuck = kunaiMesh(true); scene.add(stuck); stuck.position.copy(to); stuck.lookAt(to.clone().add(fwd())); sfx('kunai');
      const beep = every(0.25); tick(1, (dt) => { if (e && e.alive) stuck.position.copy(coreOf(e)); if (beep(dt)) { sfx('zap'); flash(stuck.position, 0xff3355, 0.4, 0.08); } sp(GL, stuck.position.x, stuck.position.y, stuck.position.z, rnd(-0.5, 0.5), 1, rnd(-0.5, 0.5), R.fire, 0.3, 0.12, 0.03, 1, 0, 1); },
        () => { const p = stuck.position.clone(); scene.remove(stuck); sfx('boom'); AFX.impact(60); bigBoom(p, { R1: R.fire, c: 0xff7a2e, sky: 0xb05a2a, rock: 0x3a2a26 }, 0.6); let n = 0; for (const x of near(p, 3.5)) { hitE(x, 35, 0xff7a2e, { from: p, push: 8, heavy: true, up: 5, kind: 'spell' }); n++; } hits(n, 0.1, 0.5); });
    }); }]], 18, 0.6);
}

// ================= Finishers and passives =================
function teamAttack() {
  if (!G.playing || G.paused || mv.teamCd > 0) return;
  if (!summonHud().some((s) => s.busy)) { say('Needs an active summon'); return; }
  const ok = act([[0, {}], [0.2, HOLDUP], [1.1, HOLDUP], [1.2, { ...S2, fwd: 0 }, 'snap'], [1.6, {}]], 1.6, [[1.15, () => {
    const e = densest(player.pos, 22); if (!e) return; const a = player.pos.clone(), dir = e.pos.clone().sub(a).setY(0).normalize(), b = ground(e.pos.clone().addScaledVector(dir, 3.5));
    for (let i = 0; i < 6; i++) ghostAt(a.clone().lerp(b, i / 6), 0x9fd8ff, 0.5); player.pos.copy(b); player.facing = Math.atan2(-dir.x, -dir.z); AFX.speedLines(0.6);
    const c = coreOf(e); AFX.inkSlash(c, 0x9fd8ff, 3, 0.8, 0.6); AFX.inkSlash(c, 0xffffff, 3, -0.8, 0.6); AFX.impact(120); sfx('slashHit'); sfx('boom'); bigBoom(c, { R1: R.spirit, c: 0x9fd8ff, sky: 0x4a6aa0, rock: 0x4a5470 }, 1);
    let n = 0; for (const x of near(e.pos, 5.5)) { hitE(x, 70, 0x9fd8ff, { from: e.pos, push: 10, heavy: true, up: 7 }); n++; } hits(n, 0.15, 0.7); }]], 22, 1);
  if (ok) { mv.teamCd = 35; AFX.cutIn('TEAM ATTACK', 'Wren and the summon strike as one', '#9fd8ff'); sfx('cut'); }
}
function releaseWave() {
  const f = fwd(), start = player.pos.clone().add(new V(0, 1.1, 0)), g = new THREE.Group(), geo = crescentGeo(1.1, 0.45); geo.rotateY(-Math.PI / 2); geo.translate(0, 0, -0.5);
  g.add(new THREE.Mesh(geo, glowMat(0x9ff3ff, 0.85, THREE.DoubleSide))); g.rotation.y = player.facing; scene.add(g); const hs = new Set();
  addFx(0.4, (k) => { g.position.copy(start).addScaledVector(f, k * 10); lineHits(start, f, k * 10 + 0.5, 1.4, (e) => { if (hs.has(e)) return; hs.add(e); hitE(e, 18, 0x9ff3ff, { dir: f, push: 4 }); G.addCombo(1); }); }, () => scene.remove(g));
}
onHurtResult((r, src) => {
  if (r === 'dodge' && player.state === 'roll' && mv.afterCd <= 0) {
    mv.afterCd = 2; const p = player.pos.clone(); ghost(hero.root, 0x9ff3ff, 1.0); say('Afterimage!'); sfx('blink');
    after(0.5, () => { burst(GL, p.clone().setY(p.y + 1), R.cyan, 40, { speed: 6, life: 0.5, size: [0.2, 0.04] }); sfx('shatter'); let n = 0; for (const e of near(p, 3)) { hitE(e, 15, 0x9ff3ff, { from: p, push: 6 }); n++; } if (n) G.addCombo(n); });
  }
  if (r === 'parry' && src && src.alive && mv.counterCd <= 0) {
    mv.counterCd = 1.2; AFX.banner('COUNTER', '#9ff3ff', 0.8, 46); AFX.impact(60);
    for (let i = 0; i < 6; i++) after(0.08 + i * 0.06, () => { if (!src.alive) return; AFX.inkSlash(coreOf(src), 0x9ff3ff, 1, Math.random() * 6); hitE(src, 8, 0x9ff3ff, { push: 1, light: true }); sfx('swing'); });
    after(0.5, () => { if (!src.alive) return; hitE(src, 20, 0x9ff3ff, { push: 6, heavy: true }); sfx('heavy'); G.addCombo(7); });
  }
});
onCombo((n) => {
  mv.comboCount += n; mv.comboT = 2.4;
  if (mv.comboCount >= mv.nextCine) {
    mv.nextCine += 30; const e = nearestTo(player.pos, 12); if (!e) return;
    AFX.slowMo(1.0, 0.25); AFX.fov(0.22, 1.2); AFX.banner('FINISH', '#ffffff', 1.2, 64); AFX.speedLines(1);
    setTimeout(() => { if (!e.alive) return; const c = coreOf(e); AFX.inkSlash(c, 0xffffff, 3.2, -0.5, 0.6); AFX.inkSlash(c, 0x9ff3ff, 2.6, 0.9, 0.5); AFX.impact(120); sfx('heavy'); sfx('boom'); hitE(e, 60, 0x9ff3ff, { heavy: true, push: 10, up: 8 }); }, 650);
  }
});
function checkBlackSpark() {
  const melee = player.state === 'action' && player.act && ['c1', 'c2', 'c3', 'flurry', 'wave', 'iai'].includes(player.act.name);
  for (const e of G.enemies) {
    if (e._th === undefined) { e._th = e.hp; continue; }
    if (e.hp < e._th) { const d = e._th - e.hp; e._th = e.hp;
      if (melee && e.alive && mv.sparkCd <= 0 && Math.random() < 0.1) { mv.sparkCd = 2.5; const c = coreOf(e); for (let i = 0; i < 6; i++) { bolt(c, c.clone().add(new V(rnd(-1.8, 1.8), rnd(-1.2, 1.8), rnd(-1.8, 1.8))), 0.35, 1.1, i % 2 ? 0x150008 : 0xff3355); } AFX.impact(110); AFX.banner('BLACK SPARK', '#ff3355', 0.9, 48); sfx('blackSpark');
        hurtEnemy(e, Math.max(10, Math.round(d * 2)), { kind: 'melee', heavy: true, push: 5, color: 0xff3355 }); e._th = e.hp; G.hitstop = Math.max(G.hitstop || 0, 0.15); } }
  }
}
function checkLastStand() {
  if (player.state === 'dead' || mv.lastStandCd > 0 || player.hp <= 0 || player.hp >= player.maxHp * 0.2) return;
  mv.lastStandCd = 120; AFX.cutIn('LAST STAND', 'Not here. Not yet.', '#ff3355'); AFX.vignette('255,40,60', 1.4); sfx('heartbeat', 0, 3); player.invuln = Math.max(player.invuln || 0, 1.4);
  setTimeout(() => { if (player.state === 'dead') return; player.hp = Math.max(player.hp, player.maxHp * 0.55); player.invuln = Math.max(player.invuln || 0, 1.5); sfx('heal'); sfx('boom'); AFX.impact(90);
    const o = ground(player.pos.clone()); shock(o, 0xffd27a, 7); for (const e of near(o, 6)) hitE(e, 20, 0xffd27a, { from: o, push: 12, up: 4 });
    addBuff('laststand', 10, 1.35, { tick: () => auraParticles(R.gold, 2) }); }, 1300);
}

// ================= Slots, HUD, picker =================
const saved = (() => { try { return JSON.parse(localStorage.getItem('riftbound-tech-v1') || '{}'); } catch (e) { return {}; } })();
const slotsT = { s5: TECH[saved.s5] ? saved.s5 : 'moon', s6: TECH[saved.s6] ? saved.s6 : 'cannon', s7: TECH[saved.s7] && TECH[saved.s7].kind === 'trans' ? saved.s7 : 'aura' };
const saveSlots = () => { try { localStorage.setItem('riftbound-tech-v1', JSON.stringify(slotsT)); } catch (e) { /* ignore */ } };
const cds = {};
function useTech(id) {
  const T = TECH[id]; if (!T || !G.playing || G.paused) return;
  if ((cds[id] || 0) > 0) { say(`${T.name} not ready`); return; }
  if (player.mana < T.cost) { say('Not enough mana'); if (G.bump) G.bump('mn-bar'); return; }
  if (T.kind === 'trans' && buffs.some((b) => TRANS.includes(b.id))) { say('Already transformed'); return; }
  let ok = false; try { ok = T.fn(); } catch (e) { console.error(e); }
  if (ok) { player.mana -= T.cost; cds[id] = T.cd; }
}
const bars = document.querySelector('#hud .bars');
const row = document.createElement('div'); row.className = 'loadout'; row.id = 'tech-row';
const chipDefs = [['s5', '5'], ['s6', '6'], ['s7', '7'], ['team', '8'], ['blink', 'T'], ['kunai', 'H']];
chipDefs.forEach(([k, key]) => { const c = document.createElement('div'); c.className = 'chip sum'; c.id = `tc-${k}`; c.innerHTML = `<span class="tn"></span><span class="meter"><i></i></span><kbd class="desktop-only">${key}</kbd>`; row.appendChild(c); });
if (bars) bars.appendChild(row);
function chip(k, name, frac, ready) { const c = document.getElementById(`tc-${k}`); if (!c) return; const n = c.querySelector('.tn'); if (n.textContent !== name) n.textContent = name; c.querySelector('i').style.width = `${clamp(frac, 0, 1) * 100}%`; c.classList.toggle('ready', ready); }
function updateHud() {
  for (const k of ['s5', 's6', 's7']) { const T = TECH[slotsT[k]], cd = cds[T.id] || 0, active = T.kind === 'trans' && hasBuff(T.id); chip(k, T.name, active ? (buffs.find((b) => b.id === T.id).t / buffs.find((b) => b.id === T.id).max) : 1 - cd / T.cd, cd <= 0 && player.mana >= T.cost); }
  chip('team', 'Team Attack', 1 - mv.teamCd / 35, mv.teamCd <= 0 && summonHud().some((s) => s.busy));
  chip('blink', 'Flash Step', 1 - mv.blinkCd / 2.2, mv.blinkCd <= 0); chip('kunai', 'Kunai', 1 - mv.tagCd / 6, mv.kunaiCd <= 0);
}
// picker
const css = (el, s) => { el.style.cssText = s; return el; };
const pk = css(document.createElement('div'), 'position:fixed;inset:0;display:none;z-index:60;background:rgba(8,12,24,.86);overflow:auto;user-select:none;-webkit-user-select:none;font-family:Nunito,system-ui,sans-serif;color:#e8f2ff');
pk.innerHTML = '<div style="max-width:900px;margin:0 auto;padding:18px"><div style="display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap"><div style="font:800 18px Cinzel,Georgia,serif;letter-spacing:.1em;color:#ffd27a">TECHNIQUES</div><div class="tp-hint" style="font-size:12px;opacity:.75"></div></div><div class="tp-cur" style="margin:8px 0 12px;font-size:13px"></div><div class="tp-grid" style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px"></div><div style="display:flex;gap:8px;justify-content:center;margin-top:14px;flex-wrap:wrap"><button data-a="s5">Set 5</button><button data-a="s6">Set 6</button><button data-a="s7">Set 7 (transform)</button><button data-a="x">Close</button></div></div>';
pk.querySelectorAll('button').forEach((b) => { b.style.cssText = 'font:800 13px Nunito,system-ui,sans-serif;padding:9px 14px;border-radius:10px;border:1px solid rgba(159,243,255,.4);background:rgba(159,243,255,.12);color:#e8f2ff;cursor:pointer;touch-action:none'; });
document.body.appendChild(pk);
const grid = pk.querySelector('.tp-grid'), cards = ORDER.map((id) => { const T = TECH[id], c = document.createElement('div'); c.style.cssText = 'padding:8px;border-radius:10px;border:2px solid rgba(159,243,255,.15);background:rgba(20,26,46,.9);cursor:pointer;touch-action:none;min-height:62px'; c.innerHTML = `<div style="font-weight:800;font-size:12px">${T.name}</div><div style="font-size:11px;opacity:.7">${T.group}</div><div style="font-size:11px;opacity:.6">${T.cd}s · ${T.cost} mana</div>`; grid.appendChild(c); return c; });
let pOpen = false, pMode = '', pSel = 0, pdx = 0, pdy = 0, pWasPaused = false;
function pRefresh() {
  cards.forEach((c, i) => { const id = ORDER[i], used = Object.values(slotsT).includes(id), on = i === pSel; c.style.borderColor = on ? '#ffd27a' : used ? 'rgba(159,243,255,.6)' : 'rgba(159,243,255,.15)'; c.style.transform = on ? 'scale(1.04)' : 'none'; });
  pk.querySelector('.tp-cur').textContent = `5: ${TECH[slotsT.s5].name} · 6: ${TECH[slotsT.s6].name} · 7: ${TECH[slotsT.s7].name}`;
}
function pAssign(which) { const id = ORDER[pSel], T = TECH[id]; if (!T) return; if (T.kind === 'trans') which = 's7'; else if (which === 's7') { say('Slot 7 takes transformations'); return; } slotsT[which] = id; saveSlots(); pRefresh(); }
const pauseShown = () => { const ps = document.getElementById('pause-screen'); return ps && !ps.classList.contains('hidden'); };
function openPicker(m) { if (pOpen || !G.playing || pauseShown() || G.paused) return; pOpen = true; pMode = m; pdx = pdy = 0; pWasPaused = !!G.paused; G.paused = true; pk.style.display = 'block'; pk.querySelector('.tp-hint').textContent = m === 'hold' ? 'Move mouse to pick · Left click = slot 5 · Right click = slot 6 · transformations go to 7 · release Y' : 'Tap a technique, then a slot'; pRefresh(); }
function closePicker() { if (!pOpen) return; pOpen = false; pk.style.display = 'none'; if (!pWasPaused && !pauseShown()) G.paused = false; }
cards.forEach((c, i) => c.addEventListener('pointerdown', (e) => { e.preventDefault(); pSel = i; pRefresh(); }));
pk.querySelectorAll('button').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (b.dataset.a === 'x') closePicker(); else pAssign(b.dataset.a); }));

// ================= Input =================
let hDown = 0;
addEventListener('keydown', (e) => {
  if (e.code === 'KeyY') { e.preventDefault(); if (!e.repeat) openPicker('hold'); return; }
  if (!G.playing || G.paused) return;
  if (clash && !clash.done && (e.code === 'KeyJ' || e.code === 'Space')) { if (!e.repeat) clashPress(); e.stopImmediatePropagation(); e.preventDefault(); return; }
  if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat && !player.grounded) { if (airDash()) { e.stopImmediatePropagation(); return; } }
  if (e.code === 'Space' && !e.repeat && !player.grounded) { if (skyStep()) { e.stopImmediatePropagation(); e.preventDefault(); return; } }
  if (e.repeat) return;
  if (e.code === 'Digit5') useTech(slotsT.s5); else if (e.code === 'Digit6') useTech(slotsT.s6); else if (e.code === 'Digit7') useTech(slotsT.s7); else if (e.code === 'Digit8') teamAttack();
  else if (e.code === 'KeyT') flashStep(); else if (e.code === 'KeyH') hDown = performance.now();
  else if (e.code === 'KeyE' || e.code === 'KeyR' || e.code === 'KeyV') sealCast(e.code === 'KeyE' ? 'a' : e.code === 'KeyR' ? 'b' : 'f');
  else { const d = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code); if (d >= 0) summonSeal(d); }
}, true);
addEventListener('keyup', (e) => {
  if (e.code === 'KeyY' && pMode === 'hold') closePicker();
  if (e.code === 'KeyH' && hDown) { const held = (performance.now() - hDown) / 1000; hDown = 0; if (!G.playing || G.paused) return; if (held >= 0.4) throwTagKunai(); else throwShuriken(); }
}, true);
addEventListener('mousemove', (e) => { if (!pOpen) return; e.stopImmediatePropagation(); if (pMode !== 'hold' || !document.pointerLockElement) return; pdx += e.movementX; pdy += e.movementY; const cols = 5; let moved = false;
  while (pdx > 70) { pdx -= 70; pSel = Math.min(ORDER.length - 1, pSel + 1); moved = true; } while (pdx < -70) { pdx += 70; pSel = Math.max(0, pSel - 1); moved = true; }
  while (pdy > 60) { pdy -= 60; pSel = Math.min(ORDER.length - 1, pSel + cols); moved = true; } while (pdy < -60) { pdy += 60; pSel = Math.max(0, pSel - cols); moved = true; } if (moved) pRefresh(); }, true);
addEventListener('mousedown', (e) => {
  if (pOpen) { if (pk.contains(e.target)) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.button === 0) pAssign('s5'); else if (e.button === 2) pAssign('s6'); return; }
  if (clash && !clash.done && e.button === 0) { e.preventDefault(); e.stopImmediatePropagation(); clashPress(); }
}, true);
addEventListener('contextmenu', (e) => { if (pOpen) e.preventDefault(); }, true);
addEventListener('blur', closePicker);
function sealCast(which) {
  const H = spellHud(), ready = which === 'f' ? H.fusion.cd <= 0 && player.mana >= H.fusion.cost : (which === 'a' ? H.a : H.b).cd <= 0 && player.mana >= ELEMENTS[slots[which]].cost;
  if (!ready || !canMove()) return; AFX.seals(which === 'f' ? 3 : 2); sfx('seal', 0, 0); sfxIn(0.1, 'seal', 0, 1); if (which === 'f') sfxIn(0.2, 'seal', 0, 2);
}
function summonSeal(i) {
  const s = summonHud()[i]; if (!s || s.cd > 0 || s.busy || !canMove()) return; const p = ground(player.pos.clone());
  magicCircle(scene, p.clone().setY(p.y + 0.08), false, 0xffd27a, 1.4, 3.2); shock(p, 0xffd27a, 4); after(0.35, () => { smoke(p); sfx('poof'); }); G.shake = Math.max(G.shake || 0, 0.3); AFX.seals(2);
}
// touch buttons
setTimeout(() => {
  const tui = document.getElementById('touch-ui'); if (!tui) return;
  const mk = (id, label, style, down, up) => { const b = document.createElement('button'); b.id = id; b.className = 'tbtn'; b.textContent = label; b.style.cssText = style; b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('down'); down(); }); b.addEventListener('pointerup', () => { b.classList.remove('down'); if (up) up(); }); b.addEventListener('pointercancel', () => b.classList.remove('down')); tui.appendChild(b); };
  mk('btn-t5', 'Tech 1', 'left:18px;bottom:200px;width:56px;height:56px;font-size:11px;border-color:#ffd27a', () => useTech(slotsT.s5));
  mk('btn-t6', 'Tech 2', 'left:18px;bottom:262px;width:56px;height:56px;font-size:11px;border-color:#ffd27a', () => useTech(slotsT.s6));
  mk('btn-t7', 'Trans', 'left:18px;bottom:324px;width:56px;height:56px;font-size:11px;border-color:#ff7ae0', () => useTech(slotsT.s7));
  mk('btn-blink', 'Blink', 'right:166px;bottom:200px;width:52px;height:52px;font-size:11px;border-color:#9ff3ff', () => flashStep());
  let kd = 0; mk('btn-kunai', 'Kunai', 'right:166px;bottom:258px;width:52px;height:52px;font-size:11px;border-color:#cfd6e6', () => { kd = performance.now(); }, () => { if (!kd) return; const held = (performance.now() - kd) / 1000; kd = 0; if (held >= 0.4) throwTagKunai(); else throwShuriken(); });
  mk('btn-team', 'Team', 'right:166px;bottom:316px;width:52px;height:52px;font-size:11px;border-color:#9fd8ff', () => teamAttack());
  mk('btn-techmenu', 'Tech', 'right:14px;top:70px;width:52px;height:40px;font-size:11px;border-radius:12px', () => { if (pOpen) closePicker(); else openPicker('tap'); });
  const jb = document.getElementById('btn-jump'); if (jb) jb.addEventListener('pointerdown', () => { if (!player.grounded) skyStep(); }, true);
  const db = document.getElementById('btn-dodge'); if (db) db.addEventListener('pointerdown', () => { if (!player.grounded) airDash(); }, true);
  const ab = document.getElementById('btn-attack'); if (ab) ab.addEventListener('pointerdown', () => clashPress(), true);
  const sa = document.getElementById('btn-spa'), sb = document.getElementById('btn-spb'), sf = document.getElementById('btn-fuse');
  if (sa) sa.addEventListener('pointerdown', () => sealCast('a'), true); if (sb) sb.addEventListener('pointerdown', () => sealCast('b'), true); if (sf) sf.addEventListener('pointerdown', () => sealCast('f'), true);
  document.querySelectorAll('#summon-pop button').forEach((b) => b.addEventListener('pointerdown', () => { const i = ['wolf', 'dragon', 'knight', 'titan'].indexOf(b.dataset.s); if (i >= 0) summonSeal(i); }, true));
}, 0);

// ================= Loop =================
let lastT = performance.now(), lastActRef = null, hinted = false;
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  if (!G.playing || G.paused) return;
  if (!hinted) { hinted = true; setTimeout(() => { if (G.toast) G.toast(G.touch ? 'New: Tech buttons, Blink and Kunai' : 'New: 5/6 techniques · 7 transform · T blink · H kunai · hold Y to equip', 4); }, 9000); }
  try {
    for (const k in cds) cds[k] = Math.max(0, cds[k] - dt);
    for (const k of ['blinkCd', 'afterCd', 'counterCd', 'sparkCd', 'lastStandCd', 'teamCd', 'kunaiCd', 'tagCd']) mv[k] = Math.max(0, mv[k] - dt);
    if (player.grounded) { mv.airDash = 1; mv.sky = 2; }
    if (mv.comboT > 0) { mv.comboT -= dt; if (mv.comboT <= 0) { mv.comboCount = 0; mv.nextCine = 30; } }
    updBuffs(dt); updClash(dt); checkLastStand(); checkBlackSpark();
    if (player.state === 'action' && player.act && player.act !== lastActRef) { lastActRef = player.act; if (hasBuff('release') && ['c1', 'c2', 'c3', 'wave', 'flurry'].includes(player.act.name)) after(0.15, releaseWave); }
    if (player.state !== 'action') lastActRef = null;
    updateHud();
  } catch (e) { console.error(e); }
}
requestAnimationFrame(loop);
