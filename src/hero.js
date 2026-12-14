import { THREE, V, TAU, clamp, damp, angleDamp, rnd, G, LOOK, scene, input, keys, stick, cam, toon, basic, glowMat, mesh, GEO, makeShadow } from './core.js';
import { GL, SM, R, sp, burst, converge, addFx, after, flash, shock, cracks, beam, proj, makeRibbon, ghost, crescentGeo, popNumber, ringFacing } from './fx.js';
import { heightAt, pushOut, PLAY_RADIUS } from './world.js';
import { hurtEnemy } from './enemies.js';

const CY = LOOK.cyan, MG = LOOK.magenta;

// ================= Hero model (Wren) =================
function buildHero() {
  const skin = toon(0xf4d9c6, { emissive: 0x000000 }), coat = toon(0x1e2a4a, { emissive: 0x000000 }), coat2 = toon(0x2c3c66, { emissive: 0x000000 });
  const hair = toon(0xdfe6f2, { emissive: 0x000000 }), hair2 = toon(0xb8c2d8, { emissive: 0x000000 }), dark = toon(0x15182a, { emissive: 0x000000 });
  const scarf = toon(0x8a2a4a, { emissive: 0x000000 }), metal = toon(0x9aa4b8, { emissive: 0x000000 }), trim = basic(0x9ff3ff);
  const root = new THREE.Group(); scene.add(root);
  const hips = new THREE.Group(); hips.position.y = 0.92; root.add(hips);
  mesh(GEO.sph, coat2, hips, 0, 0, 0, { scale: [0.17, 0.11, 0.12], ol: 1.06 });
  mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 12), dark, hips, 0, 0.04, 0, { ol: 1.05 });
  mesh(new THREE.BoxGeometry(0.06, 0.05, 0.02), trim, hips, 0, 0.04, 0.17);
  const leg = (s) => {
    const th = new THREE.Group(); th.position.set(s * 0.09, -0.04, 0); hips.add(th);
    mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.42, 8), dark, th, 0, -0.21, 0, { ol: 1.06 });
    const kn = new THREE.Group(); kn.position.y = -0.42; th.add(kn);
    mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.3, 8), dark, kn, 0, -0.15, 0, { ol: 1.06 });
    mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.2, 8), coat, kn, 0, -0.33, 0, { ol: 1.06 });
    mesh(new THREE.BoxGeometry(0.1, 0.07, 0.22), coat, kn, 0, -0.45, 0.04, { ol: 1.06 });
    return { th, kn };
  };
  const lLeg = leg(1), rLeg = leg(-1);
  const spine = new THREE.Group(); spine.position.y = 0.05; hips.add(spine);
  mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.42, 10), coat, spine, 0, 0.24, 0, { ol: 1.05 });
  mesh(GEO.sph, coat, spine, 0, 0.38, 0.01, { scale: [0.19, 0.13, 0.13], ol: 1.05 });
  mesh(new THREE.BoxGeometry(0.015, 0.4, 0.01), trim, spine, 0.045, 0.24, 0.155);
  mesh(new THREE.BoxGeometry(0.015, 0.4, 0.01), trim, spine, -0.045, 0.24, 0.155);
  const tails = [];
  for (const s of [1, -1]) { const t = new THREE.Group(); t.position.set(s * 0.08, 0.02, -0.12); spine.add(t); mesh(new THREE.BoxGeometry(0.13, 0.55, 0.02), coat2, t, 0, -0.27, 0, { ol: 1.06 }); mesh(new THREE.BoxGeometry(0.13, 0.03, 0.025), trim, t, 0, -0.53, 0); tails.push(t); }
  mesh(new THREE.TorusGeometry(0.1, 0.04, 8, 16), scarf, spine, 0, 0.5, 0, { rot: [Math.PI / 2, 0, 0], ol: 1.08 });
  const scarfT = new THREE.Group(); scarfT.position.set(0.06, 0.5, -0.1); spine.add(scarfT); mesh(new THREE.BoxGeometry(0.07, 0.38, 0.02), scarf, scarfT, 0, -0.18, 0, { ol: 1.08 });
  for (const s of [1, -1]) mesh(GEO.sph, coat2, spine, s * 0.21, 0.47, 0, { scale: [0.085, 0.06, 0.085], ol: 1.08 });
  const arm = (s) => {
    const sh = new THREE.Group(); sh.position.set(s * 0.22, 0.44, 0); spine.add(sh);
    mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.27, 8), coat, sh, 0, -0.135, 0, { ol: 1.07 });
    const el = new THREE.Group(); el.position.y = -0.27; sh.add(el);
    mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.25, 8), coat2, el, 0, -0.125, 0, { ol: 1.07 });
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8), trim, el, 0, -0.2, 0);
    const hand = new THREE.Group(); hand.position.y = -0.27; el.add(hand);
    mesh(GEO.sph, skin, hand, 0, 0, 0.01, { scale: [0.045, 0.05, 0.045], ol: 1.1 });
    return { sh, el, hand };
  };
  const lArm = arm(1), rArm = arm(-1);
  const neck = new THREE.Group(); neck.position.y = 0.56; spine.add(neck);
  mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 8), skin, neck, 0, 0.02, 0);
  const head = new THREE.Group(); head.position.y = 0.15; neck.add(head);
  mesh(GEO.sph, skin, head, 0, 0, 0, { scale: [0.125, 0.14, 0.13], ol: 1.05 });
  for (const s of [1, -1]) {
    mesh(GEO.sph, basic(0xffffff), head, s * 0.048, -0.005, 0.112, { scale: [0.032, 0.04, 0.012] });
    mesh(GEO.sph, basic(0x3fb8e8), head, s * 0.046, -0.009, 0.12, { scale: [0.022, 0.032, 0.01] });
    mesh(GEO.sph, basic(0x0a1830), head, s * 0.046, -0.011, 0.125, { scale: [0.012, 0.019, 0.006] });
    mesh(GEO.sph, basic(0xffffff), head, s * 0.04, 0.006, 0.129, { scale: [0.007, 0.007, 0.004] });
    mesh(new THREE.BoxGeometry(0.05, 0.01, 0.01), hair2, head, s * 0.05, 0.055, 0.118, { rot: [0, 0, -s * 0.15] });
  }
  mesh(new THREE.BoxGeometry(0.03, 0.006, 0.005), basic(0x8a4a4a), head, 0, -0.075, 0.122);
  mesh(new THREE.SphereGeometry(0.14, 16, 12, 0, TAU, 0, Math.PI * 0.55), hair, head, 0, 0.015, -0.005, { scale: [1.05, 1.05, 1.08], ol: 1.05 });
  for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4, m = mesh(new THREE.ConeGeometry(0.05, 0.24, 5), i % 2 ? hair : hair2, head, -Math.sin(a) * 0.1, 0.04 - Math.abs(a) * 0.02, -Math.cos(a) * 0.09, { ol: 1.1 }); m.rotation.order = 'YXZ'; m.rotation.set(-1.9, a, 0); }
  for (let i = 0; i < 4; i++) { const a = -0.6 + i * 0.4, m = mesh(new THREE.ConeGeometry(0.045, 0.18, 5), hair, head, -Math.sin(a) * 0.06, 0.13, -Math.cos(a) * 0.04, { ol: 1.1 }); m.rotation.order = 'YXZ'; m.rotation.set(-0.5, a, 0); }
  for (let i = -2; i <= 2; i++) mesh(new THREE.ConeGeometry(0.035, 0.13, 5), i % 2 ? hair2 : hair, head, i * 0.04, 0.075, 0.11, { rot: [Math.PI - 0.35, 0, i * 0.12], ol: 1.1 });
  for (const s of [1, -1]) mesh(new THREE.ConeGeometry(0.04, 0.2, 5), hair, head, s * 0.115, -0.02, 0.04, { rot: [Math.PI, 0, s * 0.12], ol: 1.1 });
  // Sword
  const sword = new THREE.Group(); rArm.hand.add(sword); sword.rotation.x = 1.2;
  mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 8), dark, sword, 0, -0.02, 0, { ol: 1.1 });
  mesh(new THREE.BoxGeometry(0.16, 0.03, 0.05), metal, sword, 0, 0.08, 0, { ol: 1.1 });
  const blade = new THREE.Group(); blade.position.y = 0.1; sword.add(blade);
  mesh(new THREE.BoxGeometry(0.05, 0.85, 0.012), toon(0xdff6ff, { emissive: 0x2a6aa0, emissiveIntensity: 0.4 }), blade, 0, 0.42, 0, { ol: 1.06 });
  mesh(new THREE.BoxGeometry(0.012, 0.8, 0.016), trim, blade, 0.02, 0.42, 0);
  mesh(new THREE.ConeGeometry(0.035, 0.12, 4), toon(0xdff6ff), blade, 0, 0.9, 0, { scale: [1, 1, 0.3] });
  const bladeGlow = mesh(new THREE.BoxGeometry(0.12, 0.95, 0.05), glowMat(CY, 0), blade, 0, 0.45, 0);
  // Blaster
  const blaster = new THREE.Group(); rArm.hand.add(blaster); blaster.visible = false;
  mesh(new THREE.BoxGeometry(0.06, 0.1, 0.08), dark, blaster, 0, -0.02, 0.02, { ol: 1.1 });
  mesh(new THREE.BoxGeometry(0.08, 0.28, 0.11), coat2, blaster, 0, -0.14, 0.06, { ol: 1.08 });
  mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.14, 8), metal, blaster, 0, -0.33, 0.07, { ol: 1.1 });
  mesh(new THREE.BoxGeometry(0.085, 0.2, 0.015), trim, blaster, 0, -0.14, 0.12);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, -0.42, 0.07); blaster.add(muzzle);
  return { root, hips, spine, neck, head, lArm, rArm, lLeg, rLeg, tails, scarfT, sword, blade, bladeGlow, blaster, muzzle, mats: [skin, coat, coat2, hair, hair2, dark, scarf, metal] };
}
export const hero = buildHero();
const trail = makeRibbon(CY);
const shadow = makeShadow(0.5);

// ================= Poses =================
const EZ = { linear: (t) => t, smooth: (t) => t * t * (3 - 2 * t), snap: (t) => 1 - Math.pow(1 - t, 4), in: (t) => t * t, out: (t) => 1 - (1 - t) * (1 - t) };
const KEYS = ['hipY', 'up', 'spX', 'spY', 'spZ', 'rSx', 'rSy', 'rSz', 'rE', 'rWx', 'lSx', 'lSy', 'lSz', 'lE', 'lWx', 'lTx', 'lK', 'rTx', 'rK', 'hdX', 'hdY', 'fwd'];
const P0 = {}; KEYS.forEach((k) => { P0[k] = 0; }); Object.assign(P0, { lSz: 0.1, rSz: -0.1, lE: -0.2, rE: -0.2 });
const X = {};
const S1 = { hipY: -0.06, spX: 0.1, spY: -0.7, rSx: -1.2, rSz: -1.0, rE: -0.5, lSx: -0.4, lSz: 0.4, lE: -0.8, lTx: -0.3, lK: 0.35, rTx: 0.3, rK: 0.2 };
const S2 = { hipY: -0.1, spX: 0.15, spY: 0.8, rSx: -1.4, rSy: 0.9, rSz: 0.3, rE: -0.1, lSx: 0.2, lSz: 0.3, lE: -0.4, lTx: -0.4, lK: 0.5, rTx: 0.35, rK: 0.3, fwd: 0.35 };
const AHI = { hipY: -0.04, spY: -0.4, rSx: -2.6, rSz: -0.6, rE: -0.3, lSx: -0.3, lSz: 0.5, lTx: -0.2, lK: 0.2 };
const CL = { hipY: -0.15, spX: 0.3, spY: 0.6, rSx: -0.6, rSy: 0.7, rSz: 0.4, rE: -0.1, lTx: -0.5, lK: 0.6, rTx: 0.3, rK: 0.4, fwd: 0.35 };
const LOW = { hipY: -0.25, spX: 0.4, spY: -0.5, rSx: 0.4, rSz: -0.6, rE: -0.4, lSx: -0.6, lSz: 0.3, lE: -1.0, lTx: -0.7, lK: 0.9, rTx: 0.5, rK: 0.6 };
const UPPER = { up: 0.08, spX: -0.25, spY: 0.2, rSx: -2.9, rSy: 0.3, rSz: -0.2, rE: -0.1, lSx: 0.2, lSz: 0.5, lTx: -0.4, lK: 0.3, rTx: 0.2 };
const OVER = { up: 0.05, spX: -0.2, rSx: -3.0, rSz: -0.1, rE: -0.4, lSx: -2.8, lSz: 0.2, lE: -0.6, hdX: -0.2, lTx: -0.3, lK: 0.3 };
const DOWN = { hipY: -0.3, spX: 0.55, rSx: -0.9, rSz: 0, rE: 0, lSx: -0.8, lE: -0.3, lTx: -0.9, lK: 1.1, rTx: 0.5, rK: 0.8, hdX: 0.15, fwd: 0.7 };
const HOLDUP = { hipY: -0.1, spX: -0.05, rSx: -2.7, rSz: -0.3, rE: -0.5, lSx: -2.5, lSz: 0.3, lE: -0.9, lTx: -0.3, lK: 0.3, rTx: 0.3, rK: 0.25 };
const BL = { spY: 0.25, rSx: -1.5, rSy: 0, rSz: -0.05, rE: 0, rWx: 0, lSx: -1.3, lSy: -0.5, lSz: -0.2, lE: -0.5, hdY: -0.2 };
const PUMP = { ...BL, rSx: -1.9, spX: -0.1 };
const LOBW = { spY: -0.5, spX: -0.1, lSx: -2.4, lSz: 0.4, lE: -1.0, rSx: -0.2, rSz: -0.4 };
const LOBT = { spY: 0.5, spX: 0.2, lSx: -1.3, lSz: 0.1, lE: -0.1, rSx: 0.3, rSz: -0.4, fwd: 0.1 };
const GUARD = { hipY: -0.1, spX: 0.1, rSx: -1.5, rSy: 0.9, rSz: 0.6, rE: -1.0, lSx: -1.2, lSz: -0.3, lE: -1.2, lTx: -0.3, lK: 0.35, rTx: 0.35, rK: 0.3 };
function prep(track) { return track.map(([t, p, e]) => [t, { ...P0, ...p }, e || 'smooth']); }
function evalTrack(tr, t) {
  let i = 0; while (i < tr.length - 1 && t > tr[i + 1][0]) i++;
  const A = tr[i][1]; if (i === tr.length - 1) return { ...A };
  const B = tr[i + 1][1], span = tr[i + 1][0] - tr[i][0], k = (EZ[tr[i + 1][2]] || EZ.smooth)(clamp(span > 0 ? (t - tr[i][0]) / span : 1, 0, 1)), o = {};
  for (const n of KEYS) o[n] = (A[n] ?? 0) + ((B[n] ?? 0) - (A[n] ?? 0)) * k;
  return o;
}

// ================= Player state =================
export const player = {
  pos: new V(0, 0, 6), vel: new V(), vy: 0, facing: 0, state: 'move', act: null, grounded: true, speed: 0,
  hp: 100, maxHp: 100, stamina: 100, staminaT: 0, sinceHurt: 99, invuln: 0, flashT: 0,
  weapon: 'blade', heat: 0, overheated: false, firing: false, fireT: 0, skillCd: 0, beamCd: 0, nadeCd: 0, skillHold: 0,
  dashWin: 0, dashFrom: new V(), phasing: false, blockT: 0, rollT: 0, rollDir: new V(), hurtT: 0, deadT: 0,
  charge: 0, chargeKind: 'wave', pressing: false, pressT: 0, buffer: 0,
};
player.pos.y = heightAt(0, 6); G.player = player;
const fwd = () => new V(Math.sin(player.facing), 0, Math.cos(player.facing));
const coreOf = (e) => new V(e.pos.x, e.pos.y + e.coreH, e.pos.z);

function wantDir(out) {
  let x = 0, z = 0;
  if (keys.KeyW || keys.ArrowUp) z += 1; if (keys.KeyS || keys.ArrowDown) z -= 1;
  if (keys.KeyD || keys.ArrowRight) x += 1; if (keys.KeyA || keys.ArrowLeft) x -= 1;
  x += stick.x || 0; z += stick.y || 0;
  const l = Math.hypot(x, z); if (l < 0.15) return out.set(0, 0, 0);
  const s = Math.min(1, l) / l; x *= s; z *= s;
  const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
  return out.set(fx * z + rx * x, 0, fz * z + rz * x);
}
function findTarget(dir, range = 10) {
  const p = player.pos, hasDir = dir && (dir.x * dir.x + dir.z * dir.z) > 0.01;
  const fx = hasDir ? dir.x : Math.sin(player.facing), fz = hasDir ? dir.z : Math.cos(player.facing), fl = Math.hypot(fx, fz) || 1;
  let best = null, bs = Infinity;
  for (const e of G.enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    const dx = e.pos.x - p.x, dz = e.pos.z - p.z, d = Math.hypot(dx, dz); if (d > range + e.radius) continue;
    const dot = d > 0.01 ? (dx * fx + dz * fz) / (d * fl) : 1; if (dot < -0.2 && d > 3) continue;
    const s = d * (1.6 - dot); if (s < bs) { bs = s; best = e; }
  }
  return best;
}
function faceTarget(range = 8) {
  const w = wantDir(new V()), t = findTarget(w, range);
  if (t) player.facing = Math.atan2(t.pos.x - player.pos.x, t.pos.z - player.pos.z);
  else if (w.lengthSq() > 0.01) player.facing = Math.atan2(w.x, w.z);
  return t;
}

// ================= Attacks =================
function swing(range, cos, dmg, o = {}) {
  const f = fwd(); let n = 0;
  for (const e of G.enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    const dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z, d = Math.hypot(dx, dz);
    if (d > range + e.radius || Math.abs(e.pos.y - player.pos.y) > 2.2) continue;
    if (d > 0.6 && (dx * f.x + dz * f.z) / d < cos) continue;
    hurtEnemy(e, dmg, { kind: 'melee', dir: { x: dx / (d || 1), z: dz / (d || 1) }, push: o.push ?? 3, heavy: o.heavy, up: o.up, light: o.light, launch: o.launch, ang: o.ang, color: CY }); n++;
  }
  if (n) { G.addCombo(n); G.hitstop = Math.max(G.hitstop, o.heavy ? 0.09 : 0.05); G.shake = Math.max(G.shake, o.heavy ? 0.35 : 0.18); }
  return n;
}
function swordWave() {
  const f = fwd(), start = player.pos.clone().add(new V(0, 1.1, 0)), g = new THREE.Group(), cg = crescentGeo(1.3, 0.5);
  cg.rotateY(-Math.PI / 2); cg.translate(0, 0, -0.6); g.add(new THREE.Mesh(cg, glowMat(CY, 0.9, THREE.DoubleSide)));
  g.rotation.y = player.facing; g.position.copy(start); scene.add(g); const hs = new Set();
  addFx(0.45, (k) => {
    g.position.copy(start).addScaledVector(f, k * 14); burst(GL, g.position, R.cyan, 3, { speed: 1, life: 0.4, size: [0.2, 0.04], radius: 1 });
    for (const e of G.enemies) {
      if (!e.alive || e.spawnT > 0 || hs.has(e)) continue;
      const dx = e.pos.x - start.x, dz = e.pos.z - start.z, al = dx * f.x + dz * f.z, lat = Math.abs(dx * f.z - dz * f.x);
      if (al > 0 && al < k * 14 + 0.5 && lat < 1.5 + e.radius) { hs.add(e); hurtEnemy(e, 30, { kind: 'melee', dir: f, push: 6, heavy: true, color: CY }); G.addCombo(1); }
    }
  }, () => scene.remove(g));
  G.shake = Math.max(G.shake, 0.25);
}
function iaiHit() {
  const p = player, a = p.dashFrom, b = p.pos, dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1, f = { x: dx / len, z: dz / len }; let n = 0;
  for (const e of G.enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    const ex = e.pos.x - a.x, ez = e.pos.z - a.z, al = ex * f.x + ez * f.z, lat = Math.abs(ex * f.z - ez * f.x);
    if (al > -0.5 && al < len + 1 && lat < 1.4 + e.radius) { hurtEnemy(e, 26, { kind: 'melee', dir: f, push: 4, heavy: true, ang: 0.1, color: CY }); n++; }
  }
  beam(a.clone().setY(a.y + 1), b.clone().setY(b.y + 1), CY, 0.3, 0.35);
  if (n) { G.addCombo(n); G.hitstop = Math.max(G.hitstop, 0.1); G.shake = Math.max(G.shake, 0.35); }
}
function muzzlePos() { return hero.muzzle.getWorldPosition(new V()); }
function aimDir() {
  if (!G.touch && G.locked) return new V(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
  const w = wantDir(new V()); return w.lengthSq() > 0.01 ? w.normalize() : fwd();
}
function rayHit(a, dir, maxD, width = 0.3) {
  let best = null, bt = maxD;
  for (const e of G.enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    const c = coreOf(e), t = c.clone().sub(a).dot(dir); if (t < 0 || t > bt) continue;
    if (a.clone().addScaledVector(dir, t).distanceTo(c) < e.radius + width) { bt = t; best = e; }
  }
  return { e: best, t: bt };
}
function fireShot() {
  const p = player, ad = aimDir(), t = findTarget(ad, 24);
  p.facing = t ? Math.atan2(t.pos.x - p.pos.x, t.pos.z - p.pos.z) : Math.atan2(ad.x, ad.z);
  const a = muzzlePos(), dir = (t ? coreOf(t) : a.clone().add(fwd())).sub(a).normalize();
  dir.x += rnd(-0.02, 0.02); dir.y += rnd(-0.02, 0.02); dir.normalize();
  const h = rayHit(a, dir, 30), b = a.clone().addScaledVector(dir, h.t);
  beam(a, b, CY, 0.1, 0.07); flash(a, CY, 0.5, 0.06);
  if (h.e) { hurtEnemy(h.e, 7, { kind: 'blaster', dir: { x: dir.x, z: dir.z }, push: 1.2, light: true, color: CY }); G.addCombo(1); }
  p.heat += 7; if (p.heat >= 100) { p.heat = 100; p.overheated = true; popNumber(a.clone().setY(a.y + 0.5), 'Overheated', 'info'); }
}
function scatterShot() {
  const p = player, a = muzzlePos(), f = fwd(); let n = 0;
  for (let i = 0; i < 7; i++) { const ang = p.facing + (i - 3) * 0.1, d = new V(Math.sin(ang), rnd(-0.03, 0.05), Math.cos(ang)); beam(a, a.clone().addScaledVector(d, 9), CY, 0.08, 0.1); }
  ringFacing(a, f, CY, 1.2, 0.2); flash(a, CY, 1.2, 0.1);
  for (const e of G.enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > 9 + e.radius || d < 0.01 || (dx * f.x + dz * f.z) / d < 0.82) continue;
    hurtEnemy(e, Math.round(26 * (1 - d / 13)), { kind: 'blaster', dir: { x: dx / d, z: dz / d }, push: 8, heavy: true, color: CY }); n++;
  }
  if (n) { G.addCombo(n); G.hitstop = Math.max(G.hitstop, 0.06); }
  G.shake = Math.max(G.shake, 0.25); p.heat = Math.min(100, p.heat + 15);
}
function beamCharge() { addFx(0.38, () => converge(muzzlePos(), R.cyan, 3, 1.5, 0.25, 0.15)); }
function beamFire() {
  const p = player, a = muzzlePos(), dir = fwd(), b = a.clone().addScaledVector(dir, 22); let n = 0;
  beam(a, b, CY, 1.0, 0.4); beam(a, b, 0xffffff, 0.4, 0.3); ringFacing(a, dir, CY, 2, 0.3); flash(a, 0xffffff, 1.4, 0.12);
  for (const e of G.enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    const c = coreOf(e), t = clamp(c.clone().sub(a).dot(dir), 0, 22);
    if (a.clone().addScaledVector(dir, t).distanceTo(c) < 1.0 + e.radius) { hurtEnemy(e, 40, { kind: 'blaster', dir: { x: dir.x, z: dir.z }, push: 6, heavy: true, color: CY }); n++; }
  }
  if (n) { G.addCombo(n); G.hitstop = Math.max(G.hitstop, 0.08); }
  G.shake = Math.max(G.shake, 0.4); p.vel.addScaledVector(dir, -4);
}
function nadeBoom(p) {
  flash(p.clone().setY(p.y + 0.5), MG, 2.4, 0.2); shock(p, MG, 4); cracks(p, MG, 7, 1.4);
  burst(GL, p, R.mag, 50, { speed: 8, up: 3, life: 0.7, size: [0.25, 0.7] }); burst(SM, p, R.smoke, 14, { speed: 3, up: 2, life: 1.2, size: [0.5, 1.6], alpha: 0.45, grav: -0.5 });
  G.shake = Math.max(G.shake, 0.45); let n = 0;
  for (const e of G.enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    const dx = e.pos.x - p.x, dz = e.pos.z - p.z, d = Math.hypot(dx, dz);
    if (d < 3.5 + e.radius) { hurtEnemy(e, 30, { kind: 'spell', dir: { x: dx / (d || 1), z: dz / (d || 1) }, push: 6, up: 4, heavy: true, color: MG }); n++; }
  }
  if (n) { G.addCombo(n); G.hitstop = Math.max(G.hitstop, 0.07); }
}
function throwNade() {
  const p = player, a = hero.lArm.hand.getWorldPosition(new V()), t = findTarget(wantDir(new V()), 14);
  const tgt = t ? t.pos.clone() : p.pos.clone().addScaledVector(fwd(), 8); tgt.y = heightAt(tgt.x, tgt.z) + 0.2;
  const g = new THREE.Group(); mesh(GEO.sph, toon(0x2a3050), g, 0, 0, 0, { scale: [0.14, 0.14, 0.14], ol: 1.15 });
  const gl = new THREE.Mesh(GEO.sph, glowMat(MG, 0.5)); gl.scale.setScalar(0.25); g.add(gl);
  proj(g, a, tgt, 0.6, 2.5, (q) => sp(GL, q.x, q.y, q.z, 0, 0, 0, R.mag, 0.3, 0.2, 0.03, 1, 0, 0), () => nadeBoom(tgt));
}
const ghostFx = () => ghost(hero.root, CY, 0.35);

const ACTS = {
  c1: { dur: 0.55, cancelAt: 0.3, next: 'c2', trail: [0.08, 0.28], track: prep([[0, {}], [0.1, S1], [0.22, S2, 'snap'], [0.42, S2], [0.55, {}]]), ev: [[0.16, () => swing(2.6, 0.3, 12, { ang: 0.3, push: 3 })]] },
  c2: { dur: 0.55, cancelAt: 0.3, next: 'c3', trail: [0.08, 0.28], track: prep([[0, {}], [0.1, AHI], [0.22, CL, 'snap'], [0.42, CL], [0.55, {}]]), ev: [[0.16, () => swing(2.6, 0.3, 14, { ang: -0.8, push: 3 })]] },
  c3: { dur: 0.8, cancelAt: 0.55, trail: [0.18, 0.4], track: prep([[0, {}], [0.18, OVER], [0.34, DOWN, 'snap'], [0.6, DOWN], [0.8, {}]]),
    ev: [[0.3, () => { swing(3, 0, 24, { ang: 1.5, push: 7, heavy: true }); const f = player.pos.clone().addScaledVector(fwd(), 2); f.y = heightAt(f.x, f.z); shock(f, CY, 3); cracks(f, CY, 6, 1.2); G.shake = Math.max(G.shake, 0.35); }]] },
  wave: { dur: 0.7, cancelAt: 0.45, trail: [0.05, 0.3], track: prep([[0, HOLDUP], [0.18, S2, 'snap'], [0.5, S2], [0.7, {}]]), ev: [[0.15, swordWave]] },
  iai: { dur: 0.6, cancelAt: 0.4, trail: [0, 0.22], track: prep([[0, LOW], [0.16, { ...S2, fwd: 6.5 }, 'snap'], [0.45, { ...S2, fwd: 6.5 }], [0.6, { fwd: 6.5 }]]),
    ev: [[0, () => { player.dashFrom.copy(player.pos); player.phasing = true; }], [0.05, ghostFx], [0.11, ghostFx], [0.17, iaiHit], [0.3, () => { player.phasing = false; }]] },
  flurry: { dur: 1.25, cancelAt: 1.0, trail: [0.05, 0.95], track: prep([[0, {}], [0.1, S1], [0.2, S2, 'snap'], [0.3, AHI], [0.4, CL, 'snap'], [0.5, S1], [0.6, S2, 'snap'], [0.75, LOW], [0.9, UPPER, 'snap'], [1.1, UPPER], [1.25, {}]]),
    ev: [[0.18, () => swing(2.8, 0.2, 8, { ang: 0.3, light: true })], [0.38, () => swing(2.8, 0.2, 8, { ang: -0.8, light: true })], [0.58, () => swing(2.8, 0.2, 8, { ang: 0.4, light: true })], [0.9, () => swing(2.8, 0.2, 18, { ang: -1.5, up: 9, heavy: true, launch: true })]] },
  scatter: { dur: 0.5, cancelAt: 0.3, track: prep([[0, BL], [0.06, PUMP, 'snap'], [0.3, BL], [0.5, {}]]), ev: [[0.05, scatterShot]] },
  beam: { dur: 1.1, cancelAt: 0.9, track: prep([[0, BL], [0.35, BL], [0.42, PUMP, 'snap'], [0.9, BL], [1.1, {}]]), ev: [[0.02, beamCharge], [0.4, beamFire]] },
  nade: { dur: 0.7, cancelAt: 0.45, track: prep([[0, {}], [0.2, LOBW], [0.32, LOBT, 'snap'], [0.55, LOBT], [0.7, {}]]), ev: [[0.3, throwNade]] },
};
function startAction(name, faceRange) {
  const p = player, def = ACTS[name]; if (!def) return;
  if (faceRange) faceTarget(faceRange);
  p.state = 'action'; p.act = { name, def, t: 0, ei: 0, lastFwd: 0, pose: null }; p.pressing = false; p.buffer = 0;
}
function updateAction(dt) {
  const p = player, a = p.act, d = a.def; a.t += dt;
  const q = evalTrack(d.track, Math.min(a.t, d.dur)), df = (q.fwd || 0) - a.lastFwd;
  if (df > 0) { p.pos.x += Math.sin(p.facing) * df; p.pos.z += Math.cos(p.facing) * df; }
  a.lastFwd = Math.max(a.lastFwd, q.fwd || 0); a.pose = q;
  const ev = d.ev || [];
  while (p.act === a && a.ei < ev.length && a.t >= ev[a.ei][0]) { const fn = ev[a.ei][1]; a.ei++; fn(); }
  if (p.act !== a || p.state !== 'action') return;
  if (p.buffer > 0 && d.next && a.t >= d.cancelAt) { startAction(d.next, 6); return; }
  if (a.t >= d.dur) { p.state = 'move'; p.act = null; }
}

// ================= Input handling =================
export function swapWeapon() {
  const p = player; p.weapon = p.weapon === 'blade' ? 'blaster' : 'blade';
  hero.sword.visible = p.weapon === 'blade'; hero.blaster.visible = p.weapon === 'blaster';
  const h = hero.rArm.hand.getWorldPosition(new V()); flash(h, CY, 1, 0.12); burst(GL, h, R.cyan, 14, { speed: 3, life: 0.4, size: [0.12, 0.03] });
  p.pressing = false; p.skillHold = 0;
}
function onAttackPress() {
  const p = player;
  if (p.weapon !== 'blade') return;
  if (p.dashWin > 0 && p.state === 'move') { p.dashWin = 0; startAction('iai', 9); return; }
  if (p.state === 'action') { if (p.act && p.act.def.next) p.buffer = 0.4; return; }
  if (p.state === 'move' || p.state === 'block') { p.pressing = true; p.pressT = 0; }
}
function tryRoll(w) {
  const p = player, ok = p.state === 'move' || p.state === 'block' || p.state === 'charge' || (p.state === 'action' && p.act && p.act.t >= p.act.def.cancelAt);
  if (!ok || !p.grounded || p.stamina < 12) return;
  p.stamina = Math.max(0, p.stamina - 25); p.staminaT = 0.6; p.state = 'roll'; p.rollT = 0; p.phasing = true; p.pressing = false; p.act = null;
  if (w.lengthSq() > 0.01) p.rollDir.copy(w).normalize(); else p.rollDir.copy(fwd());
  p.facing = Math.atan2(p.rollDir.x, p.rollDir.z);
  burst(SM, p.pos, R.dust, 6, { speed: 2, up: 1, life: 0.6, size: [0.3, 0.9], alpha: 0.4 });
}
function walk(w, speed, dt, turn) {
  const p = player, l = w.length();
  p.pos.x += w.x * speed * dt; p.pos.z += w.z * speed * dt;
  p.speed = damp(p.speed, l * speed, 12, dt);
  if (turn && l > 0.1) p.facing = angleDamp(p.facing, Math.atan2(w.x, w.z), 14, dt);
}
function clearOneShots() { input.attack = input.skill = input.swap = input.dodge = input.jump = input.grenade = false; }

// ================= Damage, death, respawn =================
function die() {
  const p = player; p.hp = 0; p.state = 'dead'; p.deadT = 3; p.phasing = false; p.pressing = false; p.act = null;
  if (G.resetCombo) G.resetCombo(); if (G.toast) G.toast('Wren has fallen… returning to the plaza', 2.6);
  burst(GL, p.pos.clone().setY(p.pos.y + 1), R.cyan, 40, { speed: 4, up: 3, life: 1.2, size: [0.2, 0.04] });
}
function respawn() {
  const p = player; p.pos.set(0, heightAt(0, 6), 6); p.vel.set(0, 0, 0); p.vy = 0;
  p.hp = p.maxHp; p.stamina = 100; p.state = 'move'; p.invuln = 2; p.heat = 0; p.overheated = false;
  flash(p.pos.clone().setY(p.pos.y + 1), CY, 2.4, 0.3); burst(GL, p.pos.clone().setY(p.pos.y + 1), R.cyan, 40, { speed: 4, up: 3, life: 0.9, size: [0.2, 0.04] });
}
G.hurtPlayer = (src, dmg, o = {}) => {
  const p = player; if (p.state === 'dead') return 'none';
  if (p.phasing || p.invuln > 0) { if (p.state === 'roll') popNumber(p.pos.clone().setY(p.pos.y + 2), 'Dodge', 'info'); return 'dodge'; }
  const from = o.from || (src && src.pos) || p.pos; let dx = from.x - p.pos.x, dz = from.z - p.pos.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
  const front = dx * Math.sin(p.facing) + dz * Math.cos(p.facing), chest = p.pos.clone().setY(p.pos.y + 1.2);
  if (p.state === 'block' && !o.unblockable && front > -0.2) {
    if (p.blockT < 0.2) {
      if (src && src.stunFor) src.stunFor(1.6, -dx, -dz);
      flash(chest, 0xffffff, 2.2, 0.15); ringFacing(chest.clone().add(new V(dx * 0.5, 0, dz * 0.5)), new V(dx, 0, dz), CY, 1.8, 0.3);
      burst(GL, chest, R.spark, 30, { speed: 9, life: 0.4, size: [0.14, 0.03] }); popNumber(chest.clone().setY(chest.y + 0.8), 'Parry!', 'big');
      G.hitstop = Math.max(G.hitstop, 0.12); G.shake = Math.max(G.shake, 0.3); p.stamina = Math.min(100, p.stamina + 15); return 'parry';
    }
    p.stamina -= o.heavy ? 35 : 20; p.staminaT = 0.8; p.vel.x -= dx * (o.heavy ? 6 : 3); p.vel.z -= dz * (o.heavy ? 6 : 3);
    burst(GL, chest.clone().add(new V(dx * 0.5, 0, dz * 0.5)), R.cyan, 12, { speed: 5, life: 0.3, size: [0.12, 0.03] }); G.shake = Math.max(G.shake, 0.15);
    if (p.stamina >= 0) return 'block';
    p.stamina = 0; popNumber(chest.clone().setY(chest.y + 0.8), 'Guard break', 'info'); dmg = Math.round(dmg * 0.5); o = { ...o, heavy: true };
  }
  p.hp -= dmg; p.sinceHurt = 0; p.flashT = 0.15; if (G.flashHurt) G.flashHurt(); G.shake = Math.max(G.shake, o.heavy ? 0.4 : 0.2);
  p.vel.x -= dx * (o.heavy ? 9 : 4); p.vel.z -= dz * (o.heavy ? 9 : 4);
  popNumber(chest, String(dmg), '');
  if (p.hp <= 0) { die(); return 'hit'; }
  if (o.heavy && p.state !== 'roll') { p.state = 'hurt'; p.hurtT = 0.35; p.pressing = false; p.phasing = false; p.act = null; }
  return 'hit';
};

// ================= Update =================
const tmpW = new V();
export function updatePlayer(dt) {
  const p = player;
  p.skillCd = Math.max(0, p.skillCd - dt); p.beamCd = Math.max(0, p.beamCd - dt); p.nadeCd = Math.max(0, p.nadeCd - dt);
  p.dashWin = Math.max(0, p.dashWin - dt); p.invuln = Math.max(0, p.invuln - dt); p.buffer = Math.max(0, p.buffer - dt); p.flashT = Math.max(0, p.flashT - dt); p.sinceHurt += dt;
  p.heat = Math.max(0, p.heat - dt * (p.overheated ? 40 : p.firing ? 0 : 30)); if (p.overheated && p.heat < 30) p.overheated = false;
  if (p.state === 'dead') { p.deadT -= dt; if (p.deadT <= 0) respawn(); clearOneShots(); return; }
  if (p.sinceHurt > 5) p.hp = Math.min(p.maxHp, p.hp + 6 * dt);
  p.staminaT -= dt; if (p.staminaT <= 0 && p.state !== 'block' && p.state !== 'roll') p.stamina = Math.min(100, p.stamina + 32 * dt);

  const w = wantDir(tmpW), atkHeld = !!(input.mouseAtk || input.touchAtk || keys.KeyJ), blkHeld = !!(input.mouseBlock || input.touchBlock || keys.KeyF), skHeld = !!(input.keySkill || input.touchSkill);

  if (input.swap) { input.swap = false; if (p.state === 'move' || p.state === 'block') swapWeapon(); }
  if (input.jump) { input.jump = false; if (p.grounded && (p.state === 'move' || p.state === 'block' || p.state === 'charge')) { p.vy = 9; p.grounded = false; p.state = 'move'; } }
  if (input.dodge) { input.dodge = false; tryRoll(w); }
  if (input.grenade) { input.grenade = false; if (p.nadeCd <= 0 && canAct()) { startAction('nade', 14); p.nadeCd = 8; } }
  if (input.skill) { input.skill = false; if (p.weapon === 'blade') { if (p.skillCd <= 0 && canAct()) { startAction('flurry', 6); p.skillCd = 4; } } else p.skillHold = 0.0001; }
  if (p.weapon === 'blaster') {
    if (skHeld && p.skillHold > 0) { p.skillHold += dt; if (p.skillHold >= 0.5) { p.skillHold = 0; if (p.beamCd <= 0 && canAct()) { startAction('beam', 22); p.beamCd = 6; } } }
    else if (!skHeld && p.skillHold > 0) { p.skillHold = 0; if (p.skillCd <= 0 && canAct()) { startAction('scatter', 9); p.skillCd = 2.5; } }
  } else p.skillHold = 0;
  if (input.attack) { input.attack = false; onAttackPress(); }
  if (p.pressing) {
    p.pressT += dt;
    if (!atkHeld) { p.pressing = false; if (canAct()) startAction('c1', 6); }
    else if (p.pressT > 0.22 && p.state === 'move') { p.pressing = false; p.state = 'charge'; p.chargeKind = 'wave'; p.charge = 0; }
  }
  if (blkHeld && p.state === 'move' && p.grounded) { p.state = 'block'; p.blockT = 0; }

  switch (p.state) {
    case 'move': {
      p.firing = false;
      if (p.weapon === 'blaster' && atkHeld && !p.overheated) { p.firing = true; p.fireT -= dt; if (p.fireT <= 0) { p.fireT = 0.11; fireShot(); } }
      walk(w, p.firing ? 4 : 6.5, dt, !p.firing); break;
    }
    case 'block': p.blockT += dt; p.firing = false; walk(w, 1.8, dt, false); if (!blkHeld) p.state = 'move'; break;
    case 'charge': {
      p.charge = Math.min(1, p.charge + dt / 0.9); walk(w, 2.2, dt, false);
      const t = findTarget(w, 16);
      if (t) p.facing = angleDamp(p.facing, Math.atan2(t.pos.x - p.pos.x, t.pos.z - p.pos.z), 10, dt);
      else if (w.lengthSq() > 0.01) p.facing = angleDamp(p.facing, Math.atan2(w.x, w.z), 10, dt);
      const tip = hero.blade.localToWorld(new V(0, 0.85, 0));
      if (Math.random() < 0.5 + p.charge) sp(GL, tip.x + rnd(-0.1, 0.1), tip.y, tip.z + rnd(-0.1, 0.1), 0, rnd(0.5, 1.5), 0, R.cyan, 0.4, 0.15 + p.charge * 0.2, 0.03, 1, 0, 1);
      if (p.charge >= 1 && Math.random() < 0.3) converge(tip, R.cyan, 2, 0.8, 0.25, 0.1);
      if (!atkHeld) { p.state = 'move'; startAction(p.charge >= 1 ? 'wave' : 'c1', p.charge >= 1 ? 16 : 6); }
      break;
    }
    case 'roll': {
      p.rollT += dt; const s = 11 * (1 - p.rollT / 0.45) + 3;
      p.pos.x += p.rollDir.x * s * dt; p.pos.z += p.rollDir.z * s * dt; p.speed = s;
      if (p.rollT >= 0.45) { p.state = 'move'; p.phasing = false; p.dashWin = 0.4; }
      break;
    }
    case 'hurt': p.hurtT -= dt; if (p.hurtT <= 0) p.state = 'move'; break;
    case 'action': updateAction(dt); break;
  }

  p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt; p.vel.multiplyScalar(Math.exp(-8 * dt));
  pushOut(p.pos, 0.45);
  const r = Math.hypot(p.pos.x, p.pos.z); if (r > PLAY_RADIUS - 1) { p.pos.x *= (PLAY_RADIUS - 1) / r; p.pos.z *= (PLAY_RADIUS - 1) / r; }
  const gy = heightAt(p.pos.x, p.pos.z), wasG = p.grounded;
  p.vy -= 26 * dt; p.pos.y += p.vy * dt;
  if (p.pos.y <= gy || (wasG && p.vy <= 0 && p.pos.y - gy < 0.3)) { p.pos.y = gy; p.vy = 0; p.grounded = true; } else p.grounded = false;
}

// ================= Animation =================
const cur = { ...P0 }; let walkPh = 0;
function locoPose(p, dt) {
  const a = clamp(p.speed / 6.5, 0, 1.2); if (a > 0.05) walkPh += dt * (4 + 7 * a);
  const sn = Math.sin(walkPh), q = { ...P0 };
  q.lTx = -sn * 0.75 * a; q.rTx = sn * 0.75 * a;
  q.lK = 0.1 + Math.max(0, Math.sin(walkPh - 1.4)) * 1.1 * a; q.rK = 0.1 + Math.max(0, Math.sin(walkPh + Math.PI - 1.4)) * 1.1 * a;
  q.lSx = sn * 0.6 * a; q.rSx = -sn * 0.5 * a; q.spX = 0.12 * a + Math.sin(G.time * 2) * 0.015; q.spY = sn * 0.12 * a;
  q.hipY = -Math.abs(Math.cos(walkPh)) * 0.05 * a; q.hdY = -q.spY * 0.6; q.lE = -0.25 - a * 0.4; q.rE = -0.25 - a * 0.4;
  if (p.weapon === 'blaster') { if (p.firing) Object.assign(q, BL); else { q.rSx = -0.5; q.rE = -1.0; } }
  if (!p.grounded) Object.assign(q, { lTx: -0.7, lK: 1.0, rTx: 0.2, rK: 0.6, lSz: 0.5, rSz: -0.5, lSx: -0.4, rSx: -0.3 });
  return q;
}
export function animateHero(dt) {
  const p = player, H = hero; let q, rate = 14;
  if (p.state === 'action' && p.act) { q = p.act.pose || evalTrack(p.act.def.track, p.act.t); rate = 0; }
  else if (p.state === 'charge') { q = { ...P0, ...HOLDUP, spX: -0.05 + Math.sin(G.time * 30) * 0.01 * p.charge }; }
  else if (p.state === 'block') { q = { ...P0, ...GUARD }; rate = 30; }
  else if (p.state === 'roll') { q = { ...P0, hipY: -0.35, spX: 0.9, lSx: -1.2, rSx: -1.2, lE: -1.5, rE: -1.5, lTx: -1.6, lK: 2.0, rTx: -1.5, rK: 2.0, hdX: 0.5 }; rate = 30; }
  else if (p.state === 'hurt') { q = { ...P0, spX: -0.35, hdX: -0.3, lSx: 0.3, rSx: 0.3, lSz: 0.5, rSz: -0.5, hipY: -0.05 }; rate = 25; }
  else if (p.state === 'dead') { q = { ...P0, hipY: -0.6, spX: 0.4, lTx: -1.4, lK: 1.8, rTx: -1.2, rK: 1.9, lSx: 0.4, rSx: 0.4, hdX: 0.6 }; rate = 6; }
  else q = locoPose(p, dt);
  for (const k of KEYS) cur[k] = rate === 0 ? (q[k] ?? 0) : damp(cur[k], q[k] ?? 0, rate, dt);

  H.root.position.copy(p.pos); H.root.rotation.y = p.facing;
  H.hips.position.y = 0.92 + cur.hipY + cur.up;
  H.hips.rotation.x = p.state === 'roll' ? (p.rollT / 0.45) * TAU : 0;
  H.spine.rotation.set(cur.spX, cur.spY, cur.spZ);
  H.rArm.sh.rotation.set(cur.rSx, cur.rSy, cur.rSz); H.rArm.el.rotation.x = cur.rE; H.rArm.hand.rotation.x = cur.rWx;
  H.lArm.sh.rotation.set(cur.lSx, cur.lSy, cur.lSz); H.lArm.el.rotation.x = cur.lE; H.lArm.hand.rotation.x = cur.lWx;
  H.lLeg.th.rotation.x = cur.lTx; H.lLeg.kn.rotation.x = cur.lK; H.rLeg.th.rotation.x = cur.rTx; H.rLeg.kn.rotation.x = cur.rK;
  H.head.rotation.set(cur.hdX, cur.hdY, 0);
  const sway = clamp(p.speed / 6.5, 0, 1);
  H.tails.forEach((t, i) => { t.rotation.x = 0.1 + sway * 0.6 + Math.sin(G.time * 6 + i) * 0.06; });
  H.scarfT.rotation.x = 0.2 + sway * 0.9 + Math.sin(G.time * 7) * 0.1;
  H.sword.visible = p.weapon === 'blade'; H.blaster.visible = p.weapon === 'blaster';
  H.bladeGlow.material.opacity = p.state === 'charge' ? 0.2 + p.charge * 0.5 : p.state === 'action' && p.act && p.act.def.trail ? 0.25 : 0;
  const tr = p.state === 'action' && p.act && p.act.def.trail && p.weapon === 'blade' && p.act.t >= p.act.def.trail[0] && p.act.t <= p.act.def.trail[1];
  trail.update(!!tr, H.blade.localToWorld(new V(0, 0.15, 0)), H.blade.localToWorld(new V(0, 0.95, 0)));
  const fl = p.flashT > 0; H.mats.forEach((m) => { if (fl) { m.emissive.setRGB(1, 0.3, 0.3); m.emissiveIntensity = 0.6; } else m.emissiveIntensity = 0; });
  H.root.visible = !(p.invuln > 0 && p.state !== 'roll' && Math.sin(G.time * 40) > 0.4);
  shadow.position.set(p.pos.x, heightAt(p.pos.x, p.pos.z) + 0.04, p.pos.z);
  shadow.scale.setScalar(0.5 / (1 + Math.max(0, p.pos.y - heightAt(p.pos.x, p.pos.z)) * 0.4));
}

// ===== Stage 3B hooks used by spells.js and summons.js =====
export const POSES = { P0, X, S1, S2, AHI, CL, LOW, UPPER, OVER, DOWN, HOLDUP, BL, PUMP, LOBW, LOBT, GUARD };
export { prep, findTarget, wantDir, coreOf, faceTarget };
export function canAct() { const p = player; return p.state === 'move' || p.state === 'block' || (p.state === 'action' && p.act && p.act.t >= p.act.def.cancelAt); }
export function playAction(def, faceRange) { if (!canAct()) return false; ACTS.__custom = def; startAction('__custom', faceRange); return true; }
