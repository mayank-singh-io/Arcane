import { THREE, V, TAU, clamp, lerp, smoothstep, damp, angleDamp, easeOut, rnd, EASE, G, LOOK, scene, camera, toon, basic, glowMat, mesh, GEO, makeShadow, input, cam, readMove, $ } from './core.js';
import { GL, SM, R, sp, burst, converge, addFx, tick, after, flash, lightPulse, shock, ringFacing, slashMark, decal, cracks, beam, proj, makeRibbon, crescentGeo, popNumber, magicCircle } from './fx.js';
import { heightAt, pushOut, colliders } from './world.js';
import { hurtEnemy } from './enemies.js';

// ================= Rig =================
const RR = [0.209, 0.231, 0.209];
function onFace(p, geo, mat, yaw, pitch, out, rz = 0, sc) {
  const m = new THREE.Mesh(geo, mat), f = 1 + out;
  m.position.set(RR[0] * Math.sin(yaw) * Math.cos(pitch) * f, RR[1] * Math.sin(pitch) * f, RR[2] * Math.cos(yaw) * Math.cos(pitch) * f);
  m.rotation.order = 'YXZ'; m.rotation.set(-pitch, yaw, rz); if (sc) m.scale.set(sc[0], sc[1], 1); p.add(m);
}
function buildHero() {
  const C = { skin: 0xf6d2bb, hair: 0xe9e6f2, coat: 0x26345c, coat2: 0x1c2747, pants: 0x1f1c28, boot: 0x2e211c, trim: 0xd9b46a, scarf: 0xb8394a };
  const M = {}, m = (c) => M[c] || (M[c] = toon(c)), O = (s = 1.07) => ({ ol: s });
  const root = new THREE.Group(), mover = new THREE.Group(); root.add(mover);
  const pivot = new THREE.Group(); pivot.position.y = 0.85; mover.add(pivot);
  const inner = new THREE.Group(); inner.position.y = -0.85; pivot.add(inner);
  const hips = new THREE.Group(); hips.position.y = 0.9; inner.add(hips);
  const leg = (s) => { const th = new THREE.Group(); th.position.set(s * 0.13, 0, 0); hips.add(th); mesh(new THREE.CylinderGeometry(0.1, 0.088, 0.45, 12), m(C.pants), th, 0, -0.22, 0, O());
    const kn = new THREE.Group(); kn.position.y = -0.44; th.add(kn); mesh(new THREE.CylinderGeometry(0.086, 0.07, 0.42, 12), m(C.pants), kn, 0, -0.2, 0, O());
    mesh(new THREE.SphereGeometry(0.115, 14, 10), m(C.boot), kn, 0, -0.42, 0.05, { scale: [1, 0.75, 1.4], ol: 1.07 }); return { th, kn }; };
  const lLeg = leg(1), rLeg = leg(-1);
  mesh(new THREE.CylinderGeometry(0.22, 0.33, 0.34, 16), m(C.coat2), hips, 0, -0.07, 0, O(1.05));
  const spine = new THREE.Group(); hips.add(spine);
  mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.6, 16), m(C.coat), spine, 0, 0.3, 0, O(1.06));
  mesh(new THREE.TorusGeometry(0.21, 0.035, 6, 24), m(C.trim), spine, 0, 0.03, 0, { rot: [Math.PI / 2, 0, 0], ol: 1.02 });
  mesh(new THREE.TorusGeometry(0.16, 0.07, 8, 24), m(C.scarf), spine, 0, 0.58, 0, { rot: [Math.PI / 2, 0, 0], ol: 1.06 });
  const tail = mesh(new THREE.BoxGeometry(0.12, 0.5, 0.04), m(C.scarf), spine, 0.08, 0.36, -0.22, { rot: [0.3, 0, 0.1], ol: 1.07 });
  mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.14, 10), m(C.skin), spine, 0, 0.64, 0);
  // Head and anime face.
  const head = new THREE.Group(); head.position.y = 0.8; spine.add(head);
  mesh(new THREE.SphereGeometry(0.22, 32, 24), m(C.skin), head, 0, 0, 0, { scale: [0.95, 1.05, 0.95], ol: 1.06 });
  const dk = basic(0x141a36), circ = (r) => new THREE.CircleGeometry(r, 24);
  for (const s of [1, -1]) {
    const y = s * 0.37;
    onFace(head, circ(0.048), dk, y, -0.04, 0.012, 0, [0.85, 1.22]); onFace(head, circ(0.034), basic(0x3fa8ff), y, -0.06, 0.022, 0, [0.85, 1.15]);
    onFace(head, circ(0.02), basic(0x8fd8ff), y, -0.1, 0.027, 0, [1.2, 0.6]); onFace(head, circ(0.016), dk, y, -0.055, 0.032, 0, [0.9, 1.1]);
    onFace(head, circ(0.012), basic(0xffffff), y + s * 0.04, 0, 0.04); onFace(head, circ(0.006), basic(0xffffff), y - s * 0.03, -0.1, 0.04);
    onFace(head, new THREE.PlaneGeometry(0.105, 0.016), dk, y, 0.085, 0.03, -s * 0.14); onFace(head, new THREE.PlaneGeometry(0.085, 0.012), basic(0x9a9fb5), s * 0.36, 0.25, 0.03, s * 0.12);
    onFace(head, circ(0.03), new THREE.MeshBasicMaterial({ color: 0xff8fa0, transparent: true, opacity: 0.35, depthWrite: false }), s * 0.56, -0.24, 0.02, 0, [1.5, 0.55]);
  }
  onFace(head, new THREE.PlaneGeometry(0.01, 0.022), basic(0xe2b195), 0.02, -0.2, 0.02); onFace(head, new THREE.PlaneGeometry(0.045, 0.009), basic(0xa45a5a), 0, -0.43, 0.02);
  const Hm = m(C.hair);
  mesh(new THREE.SphereGeometry(0.245, 28, 16, 0, TAU, 0, Math.PI * 0.52), Hm, head, 0, 0.03, -0.02, { rot: [-0.35, 0, 0], ol: 1.05 });
  mesh(new THREE.SphereGeometry(0.25, 24, 16, Math.PI, Math.PI, 0, Math.PI * 0.78), Hm, head, 0, 0, -0.01, O(1.05));
  for (let i = 0; i < 6; i++) { const x = -0.14 + i * 0.056; mesh(new THREE.ConeGeometry(0.05, 0.15 + (i % 2) * 0.03, 8), Hm, head, x, 0.125, 0.165 - Math.abs(x) * 0.35, { rot: [Math.PI - 0.4, 0, x * 1.6], ol: 1.08 }); }
  for (const s of [1, -1]) mesh(new THREE.ConeGeometry(0.05, 0.34, 8), Hm, head, s * 0.2, -0.06, 0.06, { rot: [Math.PI + 0.1, 0, -s * 0.12], ol: 1.08 });
  for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; mesh(new THREE.ConeGeometry(0.07, 0.3, 8), Hm, head, Math.sin(a) * 0.17, -0.06, -0.15 - Math.cos(a) * 0.05, { rot: [2.6, 0, a * 0.5], ol: 1.07 }); }
  mesh(new THREE.ConeGeometry(0.022, 0.16, 6), Hm, head, 0.03, 0.29, 0.02, { rot: [0.3, 0, -0.5], ol: 1.1 });
  // Arms (shoulder → elbow → hand).
  const arm = (s) => { const sh = new THREE.Group(); sh.rotation.order = 'YXZ'; sh.position.set(s * 0.3, 0.52, 0); spine.add(sh); mesh(new THREE.CylinderGeometry(0.07, 0.062, 0.3, 10), m(C.coat), sh, 0, -0.15, 0, O());
    const el = new THREE.Group(); el.position.y = -0.3; sh.add(el); mesh(new THREE.CylinderGeometry(0.062, 0.055, 0.28, 10), m(C.coat), el, 0, -0.14, 0, O());
    const hand = new THREE.Group(); hand.position.y = -0.3; el.add(hand); mesh(new THREE.SphereGeometry(0.07, 12, 10), m(C.skin), hand, 0, 0, 0, O()); return { sh, el, hand }; };
  const lArm = arm(1), rArm = arm(-1);
  mesh(new THREE.SphereGeometry(0.13, 14, 10), m(C.trim), lArm.sh, 0, 0.01, 0, { scale: [1.2, 0.8, 1.1], ol: 1.07 });
  mesh(new THREE.CylinderGeometry(0.092, 0.082, 0.2, 12), m(0x3a4256), lArm.el, 0, -0.16, 0, O());
  const gr = basic(0x5fe0ff); mesh(new THREE.TorusGeometry(0.094, 0.018, 6, 16), gr, lArm.el, 0, -0.08, 0, { rot: [Math.PI / 2, 0, 0] }); mesh(new THREE.TorusGeometry(0.088, 0.018, 6, 16), gr, lArm.el, 0, -0.24, 0, { rot: [Math.PI / 2, 0, 0] });
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, -0.08, 0); lArm.hand.add(muzzle);
  const sword = new THREE.Group(); rArm.hand.add(sword);
  mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.2, 8), m(C.boot), sword, 0, 0.02, 0, O(1.08)); mesh(new THREE.BoxGeometry(0.22, 0.04, 0.07), m(C.trim), sword, 0, -0.1, 0, O(1.15));
  mesh(new THREE.BoxGeometry(0.035, 0.95, 0.09), basic(0xc8fbff), sword, 0, -0.6, 0); const aura = mesh(new THREE.BoxGeometry(0.11, 1.0, 0.18), glowMat(0x5fe0ff, 0.35), sword, 0, -0.6, 0);
  const bladeLight = new THREE.PointLight(0x5fe0ff, 6, 6, 2); bladeLight.position.set(0, -0.6, 0); sword.add(bladeLight);
  const barrier = new THREE.Group(); barrier.position.set(0, 1.15, 0.8); barrier.visible = false; mover.add(barrier);
  const bFill = mesh(new THREE.CircleGeometry(0.95, 6), glowMat(LOOK.cyan, 0.18, THREE.DoubleSide), barrier, 0, 0, 0, { rot: [0, 0, Math.PI / 6] });
  const bEdge = mesh(new THREE.RingGeometry(0.9, 0.98, 6), glowMat(LOOK.cyan, 0.8, THREE.DoubleSide), barrier, 0, 0, 0, { rot: [0, 0, Math.PI / 6] });
  scene.add(root);
  return { root, mover, pivot, inner, hips, spine, head, tail, lLeg, rLeg, lArm, rArm, sword, aura, bladeLight, muzzle, barrier, bFill, bEdge, shadow: makeShadow(0.5), ribbon: makeRibbon(0x7fe7ff) };
}
export const hero = buildHero();

// ================= Poses =================
const X = (a, b) => Object.assign({}, a, b);
const P0 = { hipY: -0.04, spX: 0.08, spY: 0, hdX: 0, hdY: 0, lSx: -0.15, lSy: 0, lSz: 0.18, lE: -0.4, lWx: 0, rSx: -0.35, rSy: 0, rSz: -0.15, rE: -0.5, rWx: -0.2, lTx: -0.08, lK: 0.12, rTx: 0.1, rK: 0.1, fwd: 0, up: 0, spin: 0 };
const S1 = { hipY: -0.22, spY: 0.75, spX: 0.28, rSx: -0.55, rSz: 0.55, rE: -0.15, rWx: -0.55, lSx: 0.4, lSz: 0.6, lE: -0.3, lTx: -0.75, lK: 0.85, rTx: 0.45, rK: 0.45 };
const S2 = { hipY: -0.2, spY: -0.85, spX: 0.15, rSx: -1.45, rSz: -1.15, rE: -0.05, rWx: -0.25, lSx: -0.6, lSz: 0.9, lE: -0.4, rTx: -0.6, rK: 0.7, lTx: 0.4, lK: 0.35 };
const AHI = { hipY: -0.12, spY: -0.6, rSx: -2.3, rSz: -0.55, rE: -1.1, rWx: -0.4, lSx: -0.5, lSz: 0.5, lE: -0.8, lTx: -0.4, lK: 0.45, rTx: 0.3, rK: 0.3 };
const CL = { hipY: -0.16, spY: 0.9, spX: 0.12, rSx: -1.35, rSz: 1.0, rE: -0.7, rWx: -0.9, lSx: -0.3, lSz: 0.3, lE: -0.9, lTx: -0.5, lK: 0.6, rTx: 0.4, rK: 0.4 };
const LOW = { hipY: -0.32, spY: -0.3, spX: 0.3, rSx: 0.5, rSz: -0.35, rE: -0.2, rWx: -0.3, lSx: -0.6, lSz: 0.4, lE: -1.0, lTx: -0.8, lK: 1.2, rTx: -0.1, rK: 1.0 };
const UPPER = { up: 0.55, spX: -0.3, spY: 0.2, rSx: -3.0, rSz: -0.15, rE: -0.1, rWx: -0.2, lSx: -0.8, lSz: 0.8, lE: -0.3, lTx: -0.6, lK: 0.9, rTx: 0.3, rK: 0.6 };
const OVER = { hipY: -0.12, spX: -0.3, rSx: -3.0, rSz: 0, rE: -0.7, rWx: -0.5, lSx: -3.0, lSz: 0, lE: -0.7, lTx: -0.4, lK: 0.4, rTx: 0.3, rK: 0.3 };
const DOWN = { hipY: -0.3, spX: 0.55, rSx: -0.8, rSz: 0.05, rE: 0, rWx: -0.7, lSx: -0.8, lSz: -0.05, lE: 0, lTx: -0.8, lK: 1.1, rTx: 0.4, rK: 0.9, fwd: 0.3 };
const SLAM = { spin: TAU, hipY: -0.38, spX: 0.65, rSx: -0.75, rSz: 0.05, rE: 0, rWx: -0.9, lSx: -0.75, lSz: -0.05, lE: 0, lTx: -0.85, lK: 1.3, rTx: 0.35, rK: 1.4 };
const IAI = { hipY: -0.34, spY: -0.9, spX: 0.35, rSx: 0.7, rSz: -0.25, rE: -0.6, rWx: 0.9, lSx: -1.2, lSz: 0.2, lE: -0.2, lTx: -0.9, lK: 1.2, rTx: 0.4, rK: 0.9 };
const DASHED = { hipY: -0.36, spY: 0.8, spX: 0.4, rSx: -1.5, rSz: -1.3, rE: 0, rWx: -0.1, lSx: 0.3, lSz: 0.4, lE: -0.4, lTx: -0.9, lK: 1.1, rTx: 0.6, rK: 0.8, fwd: 4.0 };
const HOLDUP = { hipY: -0.12, spX: -0.05, rSx: -1.6, rSz: 0.15, rE: -1.2, rWx: -0.3, lSx: -1.4, lSz: -0.2, lE: -1.1, lTx: -0.3, lK: 0.3, rTx: 0.3, rK: 0.3 };
const BL = { hipY: -0.12, spY: -0.55, spX: 0.05, lSx: -1.55, lSy: 0.55, lSz: 0, lE: 0, rSx: 0.25, rSz: -0.3, rE: -0.35, rWx: -0.4, lTx: -0.35, lK: 0.3, rTx: 0.4, rK: 0.35, hdY: 0.2 };
const BLC = X(BL, { hipY: -0.18, rSx: -0.6, rSz: 0.3, rE: -1.2 });
const RECOIL = X(BLC, { hipY: -0.2, spX: -0.3, lSx: -1.9, lE: -0.5, fwd: -0.45 });
const PUMP = X(BL, { rSx: -1.25, rSy: 0.45, rSz: 0.25, rE: -0.7 });
const LOBW = { spY: 0.6, spX: -0.1, hipY: -0.1, lSx: 0.7, lSz: 0.3, lE: -1.3, rSx: -0.6, rSz: -0.4, rE: -0.6, lTx: -0.3, lK: 0.3, rTx: 0.3, rK: 0.3 };
const LOBT = { spY: -0.5, spX: 0.25, hipY: -0.12, lSx: -2.3, lSz: 0.1, lE: -0.1, rSx: 0.3, rSz: -0.4, rE: -0.4, lTx: -0.6, lK: 0.6, rTx: 0.4, rK: 0.4, fwd: 0.2 };
const GUARD = { hipY: -0.14, spX: 0.12, rSx: -1.2, rSz: 0.6, rE: -0.5, rWx: 0.2, lSx: -0.9, lSz: -0.35, lE: -0.6, lTx: -0.3, lK: 0.4, rTx: 0.3, rK: 0.4 };

function prep(tr) { let f = 0, s = 0; return tr.map(([t, p, e]) => { const q = { ...p }; if (q.fwd === undefined) q.fwd = f; else f = q.fwd; if (q.spin === undefined) q.spin = s; else s = q.spin; return [t, q, e]; }); }
function evalTrack(tr, t) {
  let i = 0; while (i < tr.length - 1 && t > tr[i + 1][0]) i++;
  const A = X(P0, tr[i][1]); if (i === tr.length - 1) return A;
  const B = X(P0, tr[i + 1][1]), k = EASE[tr[i + 1][2] || 'smooth'](clamp((t - tr[i][0]) / (tr[i + 1][0] - tr[i][0]), 0, 1)), o = {};
  for (const n in A) o[n] = A[n] + (B[n] - A[n]) * k; return o;
}

// ================= Player =================
export const player = {
  pos: new V(0, 0, 6), vel: new V(), vy: 0, grounded: true, facing: Math.PI, hp: 100, maxHp: 100, stamina: 100, staminaDelay: 0, sinceHurt: 99,
  weapon: 'blade', heat: 0, overheated: false, fireCd: 0, sinceShot: 99, recoil: 0, aiming: false,
  state: 'move', stateT: 0, hurtTime: 0.32, act: null, queued: false, invuln: 0, blink: 0, moveAmt: 0, walkPhase: 0, barrierFlash: 0, rollDir: new V(),
  skillCd: 0, nadeCd: 0, beamCd: 0, atkHeld: 0, skillHold: 0, skillWas: false, charge: 0, chargeKind: null, sinceRoll: 99, phasing: false, cur: { ...P0 },
};
G.player = player;
const SKILL_CD = { flurry: 4, scatter: 2.5, beam: 6 }, NADE_CD = 8;
const tmpA = new V(), tmpB = new V(), tmpD = new V(), moveVec = new V();
const fwdVec = () => tmpD.set(Math.sin(player.facing), 0, Math.cos(player.facing));

// ================= Targeting & aiming =================
function findTarget(want, range = 5.5) {
  let best = null, bs = Infinity;
  for (const e of G.enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    const dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z, d = Math.hypot(dx, dz);
    if (d > range || d < 1e-3) continue; const dot = (dx * want.x + dz * want.z) / d; if (dot < -0.2) continue;
    const s = d - dot * 2 * (range / 5.5); if (s < bs) { bs = s; best = e; }
  }
  return best;
}
function wantDir(out) {
  const d = readMove(moveVec);
  if (d.lengthSq() > 0.01) return out.copy(d).normalize();
  if (!G.touch && G.locked) return out.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
  return out.set(Math.sin(player.facing), 0, Math.cos(player.facing));
}
function faceTarget(range = 5.5) { const w = wantDir(tmpA), t = findTarget(w, range); player.facing = t ? Math.atan2(t.pos.x - player.pos.x, t.pos.z - player.pos.z) : Math.atan2(w.x, w.z); return t; }
const coreOf = (e, out = new V()) => out.set(e.pos.x, e.pos.y + e.coreH, e.pos.z);
function aimPoint(out) {
  if (!G.touch && G.locked) {
    const f = camera.getWorldDirection(tmpD); let best = null, ba = 0.09;
    for (const e of G.enemies) { if (!e.alive || e.spawnT > 0) continue; coreOf(e, tmpB).sub(camera.position); const d = tmpB.length(); if (d > 40) continue; const a = Math.acos(clamp(tmpB.dot(f) / d, -1, 1)); if (a < ba) { ba = a; best = e; } }
    return best ? coreOf(best, out) : out.copy(camera.position).addScaledVector(f, 45);
  }
  const t = findTarget(tmpD.set(Math.sin(player.facing), 0, Math.cos(player.facing)), 22);
  return t ? coreOf(t, out) : out.set(player.pos.x + Math.sin(player.facing) * 30, player.pos.y + 1.3, player.pos.z + Math.cos(player.facing) * 30);
}
function aimYaw() {
  if (!G.touch && G.locked) return cam.yaw + Math.PI;
  const t = findTarget(tmpD.set(Math.sin(player.facing), 0, Math.cos(player.facing)), 22);
  return t ? Math.atan2(t.pos.x - player.pos.x, t.pos.z - player.pos.z) : player.facing;
}

// ================= Melee =================
function melee(o) {
  const p = player, fx = Math.sin(p.facing), fz = Math.cos(p.facing); let hits = 0;
  for (const e of G.enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > o.range + e.radius || Math.abs(e.pos.y - p.pos.y) > 2.6) continue;
    const dot = d > 0.01 ? (dx * fx + dz * fz) / d : 1; if (dot < o.cone) continue;
    hurtEnemy(e, o.dmg, { kind: 'melee', dir: { x: d > 0.01 ? dx / d : fx, z: d > 0.01 ? dz / d : fz }, push: o.push, heavy: o.heavy, up: o.up, launch: o.launch, ang: o.ang, color: LOOK.cyan });
    hits++;
  }
  if (hits) { G.hitstop = Math.max(G.hitstop, o.stop || 0.05); G.shake = Math.max(G.shake, o.shake || 0.15); G.addCombo(hits); }
  return hits;
}
function slamImpact() {
  const p = player, c = p.pos.clone().addScaledVector(fwdVec(), 1.6); c.y = heightAt(c.x, c.z);
  shock(c, LOOK.cyan, 4.2); shock(c, 0xffffff, 2.2, 0.25); cracks(c, LOOK.cyan, 8, 1.4); flash(new V(c.x, c.y + 0.4, c.z), LOOK.cyan, 1.6); lightPulse(new V(c.x, c.y + 0.8, c.z), LOOK.cyan, 6);
  burst(GL, c, R.cyan, 40, { speed: 9, up: 3, life: 0.6, size: [0.15, 0.05] }); burst(SM, c, R.dust, 22, { speed: 4, up: 1.5, life: 1.2, size: [0.4, 1.4], alpha: 0.5, flat: true });
  let hits = 0;
  for (const e of G.enemies) { if (!e.alive || e.spawnT > 0) continue; const dx = e.pos.x - c.x, dz = e.pos.z - c.z, d = Math.hypot(dx, dz) || 0.01; if (d > 3.4 + e.radius) continue;
    hurtEnemy(e, 24, { kind: 'melee', dir: { x: dx / d, z: dz / d }, push: 8, heavy: true, up: 4, color: LOOK.cyan }); hits++; }
  G.hitstop = Math.max(G.hitstop, 0.1); G.shake = Math.max(G.shake, 0.45); if (hits) G.addCombo(hits);
}

// ================= Ranged: blaster, wave, beam, scatter, grenade =================
const shotGeo = new THREE.SphereGeometry(1, 8, 6), shotCore = basic(0xffffff), shotGlow = glowMat(LOOK.cyan, 0.6);
const shots = Array.from({ length: 30 }, () => { const g = new THREE.Group(), c = new THREE.Mesh(shotGeo, shotCore), s = new THREE.Mesh(GEO.box, shotGlow); c.scale.set(0.05, 0.05, 0.3); s.scale.set(0.07, 0.07, 1.0); s.position.z = -0.5; g.add(c, s); g.visible = false; scene.add(g); return { g, vel: new V(), life: 0, alive: false }; });
let shotI = 0;
function fireShot() {
  const p = player, m = hero.muzzle.getWorldPosition(tmpA), tgt = aimPoint(tmpB), dir = tmpD.subVectors(tgt, m).normalize();
  const s = shots[shotI++ % shots.length]; s.alive = true; s.life = 0.9; s.g.visible = true; s.g.position.copy(m); s.vel.copy(dir).multiplyScalar(48); s.g.lookAt(m.clone().add(dir));
  flash(m, LOOK.cyan, 0.3, 0.08); ringFacing(m, dir.clone(), LOOK.cyan, 0.4); burst(GL, m, R.cyan, 3, { dir, speed: 3, spread: 0.6, up: 0, life: 0.15, size: [0.08, 0.02] });
  p.fireCd = 0.12; p.sinceShot = 0; p.recoil = 1; p.heat += 7; G.shake = Math.max(G.shake, 0.03);
  if (p.heat >= 100) { p.heat = 100; p.overheated = true; popNumber(p.pos.clone().setY(p.pos.y + 2.3), 'Overheated', 'info'); burst(GL, m, R.dust, 12, { speed: 2, up: 3, life: 0.9, size: [0.1, 0.3] }); }
}
function shotImpact(s, pos) { s.alive = false; s.g.visible = false; burst(GL, pos, R.cyan, 5, { speed: 4, up: 1.5, life: 0.25, size: [0.08, 0.02] }); flash(pos, LOOK.cyan, 0.3); }
function updateShots(dt) {
  for (const s of shots) {
    if (!s.alive) continue; s.life -= dt; if (s.life <= 0) { s.alive = false; s.g.visible = false; continue; }
    for (let k = 0; k < 2 && s.alive; k++) {
      s.g.position.addScaledVector(s.vel, dt / 2); const pos = s.g.position;
      for (const e of G.enemies) { if (!e.alive || e.spawnT > 0) continue; if (coreOf(e, tmpB).distanceToSquared(pos) < (e.radius + 0.15) ** 2) { const n = s.vel.clone().setY(0).normalize(); hurtEnemy(e, 6, { kind: 'blaster', light: true, dir: n, push: 1.2, color: LOOK.cyan }); G.addCombo(1); shotImpact(s, pos); break; } }
      if (!s.alive) break;
      if (pos.y < heightAt(pos.x, pos.z) + 0.05) { shotImpact(s, pos); break; }
      if (pos.y < 4) for (const c of colliders) if (Math.hypot(pos.x - c.x, pos.z - c.z) < c.r) { shotImpact(s, pos); break; }
    }
  }
}
function swordWave(power) {
  const p = player, f = fwdVec().clone(), start = p.pos.clone().add(new V(0, 1.1, 0)).addScaledVector(f, 0.8);
  const g = new THREE.Group(), cg = crescentGeo(1.3 * (0.8 + power * 0.4), 0.5); cg.rotateY(-Math.PI / 2); cg.translate(0, 0, -0.9);
  const o = new THREE.Mesh(cg, glowMat(LOOK.cyan, 0.85, THREE.DoubleSide)), i = new THREE.Mesh(cg, glowMat(0xffffff, 1, THREE.DoubleSide)); i.scale.set(0.95, 0.7, 0.95); g.add(o, i);
  g.position.copy(start); g.rotation.y = p.facing; scene.add(g);
  const hitSet = new Set(), dmg = Math.round(14 + 22 * power), range = 11;
  addFx(0.65, (k) => {
    const dist = k * range; g.position.copy(start).addScaledVector(f, dist); g.scale.setScalar(1 + k * 0.6); o.material.opacity = 0.85 * (1 - smoothstep(0.6, 1, k)); i.material.opacity = 1 - smoothstep(0.5, 1, k);
    burst(GL, g.position, R.cyan, 3, { speed: 1.5, life: 0.45, size: [0.15, 0.03], radius: 0.3, ry: 1 });
    for (const e of G.enemies) { if (!e.alive || hitSet.has(e) || e.spawnT > 0) continue; const dx = e.pos.x - start.x, dz = e.pos.z - start.z, along = dx * f.x + dz * f.z, lat = Math.abs(dx * f.z - dz * f.x);
      if (along > 0 && along <= dist + 0.4 && lat < 1.8 + e.radius) { hitSet.add(e); hurtEnemy(e, dmg, { kind: 'melee', dir: f, push: 6, heavy: true, ang: 1.5, color: LOOK.cyan }); G.addCombo(1); G.hitstop = Math.max(G.hitstop, 0.05); } }
  }, () => scene.remove(g));
  flash(start, LOOK.cyan, 1.2); G.shake = Math.max(G.shake, 0.3);
}
function fireBeam(power) {
  const p = player, a = hero.muzzle.getWorldPosition(new V()), dir = aimPoint(new V()).sub(a).normalize(), len = 16, b = a.clone().addScaledVector(dir, len);
  beam(a, b, LOOK.cyan, 1 + power * 0.4, 0.4); flash(a, 0xffffff, 0.9); ringFacing(a, dir, LOOK.cyan, 1.4, 0.3); lightPulse(a, LOOK.cyan, 8);
  const dmg = Math.round(24 + 24 * power);
  for (const e of G.enemies) { if (!e.alive || e.spawnT > 0) continue; const c = coreOf(e, new V()), t = clamp(c.clone().sub(a).dot(dir), 0, len), d = a.clone().addScaledVector(dir, t).distanceTo(c);
    if (d < 1.0 + e.radius) { hurtEnemy(e, dmg, { kind: 'blaster', dir, push: 7, heavy: true, color: LOOK.cyan }); burst(GL, c, R.cyan, 25, { speed: 7, life: 0.5, size: [0.2, 0.05] }); flash(c, LOOK.cyan, 1.4); G.addCombo(1); } }
  G.hitstop = Math.max(G.hitstop, 0.08); G.shake = Math.max(G.shake, 0.45);
}
function scatterFire() {
  const p = player, a = hero.muzzle.getWorldPosition(new V()), f = aimPoint(new V()).sub(a).setY(0).normalize();
  flash(a, 0xffffff, 0.9); ringFacing(a, f, LOOK.cyan, 1.2, 0.25); lightPulse(a, LOOK.cyan, 7); burst(SM, a, R.smoke, 10, { dir: f, speed: 3, spread: 0.8, life: 1, size: [0.2, 1.0], alpha: 0.4, drag: 3 });
  for (let i = 0; i < 11; i++) { const d = f.clone().add(new V(rnd(-0.35, 0.35), rnd(-0.1, 0.12), rnd(-0.35, 0.35))).normalize(), g = new THREE.Group(), c = new THREE.Mesh(shotGeo, shotCore), s = new THREE.Mesh(GEO.box, shotGlow); c.scale.set(0.04, 0.04, 0.2); s.scale.set(0.05, 0.05, 0.8); s.position.z = -0.4; g.add(c, s); proj(g, a, a.clone().addScaledVector(d, 6.5), 0.12, 0); }
  let hits = 0;
  for (const e of G.enemies) { if (!e.alive || e.spawnT > 0) continue; const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz); if (d > 7.5) continue; if ((dx * f.x + dz * f.z) / (d || 1) < 0.8) continue;
    hurtEnemy(e, Math.max(8, Math.round(30 * (1 - d / 9))), { kind: 'blaster', dir: { x: dx / (d || 1), z: dz / (d || 1) }, push: 9, heavy: true, color: LOOK.cyan }); hits++; }
  if (hits) G.addCombo(hits); G.hitstop = Math.max(G.hitstop, 0.06); G.shake = Math.max(G.shake, 0.38);
}
function throwGrenade() {
  const p = player, a = hero.lArm.hand.getWorldPosition(new V()), t = findTarget(wantDir(new V()), 14);
  const c = t ? t.pos.clone() : p.pos.clone().addScaledVector(fwdVec(), 9); c.y = heightAt(c.x, c.z) + 0.25;
  const g = new THREE.Group(); g.add(new THREE.Mesh(GEO.sph, basic(0xffffff)), new THREE.Mesh(GEO.sph, glowMat(LOOK.magenta, 0.6))); g.children[0].scale.setScalar(0.09); g.children[1].scale.setScalar(0.2);
  proj(g, a, c, 0.6, 1.8, (q) => sp(GL, q.x, q.y, q.z, 0, 0, 0, R.mag, 0.4, 0.18, 0.02, 1, 0, 0), () => {
    const v = new THREE.Group(); v.position.copy(c); scene.add(v); v.add(new THREE.Mesh(GEO.sph, glowMat(LOOK.magenta, 0.5)));
    const ring = mesh(GEO.ring, glowMat(LOOK.magenta, 0.8, THREE.DoubleSide), v, 0, 0, 0, { rot: [-Math.PI / 2, 0, 0] });
    tick(0.6, (dt, k) => {
      v.children[0].scale.setScalar(0.3 + k * 0.4); ring.scale.setScalar(2.4 * (1 - k) + 0.3); ring.rotation.z += dt * 6;
      for (let i = 0; i < 5; i++) { const an = Math.random() * TAU, r = rnd(1, 2.6), x = c.x + Math.cos(an) * r, z = c.z + Math.sin(an) * r; sp(GL, x, c.y + rnd(0, 1), z, (c.x - x) * 2 - Math.sin(an) * 3, 0, (c.z - z) * 2 + Math.cos(an) * 3, R.mag, 0.35, 0.12, 0.04, 1, 0, 0); }
      for (const e of G.enemies) { if (!e.alive) continue; const dx = c.x - e.pos.x, dz = c.z - e.pos.z, d = Math.hypot(dx, dz); if (d < 5 && d > 0.3) { e.vel.x += dx / d * 14 * dt / e.mass; e.vel.z += dz / d * 14 * dt / e.mass; } }
    }, () => {
      scene.remove(v); flash(c, 0xffffff, 2.2, 0.15); flash(c, LOOK.magenta, 3.5, 0.4); shock(c, LOOK.magenta, 5); cracks(c, LOOK.magenta, 7, 1.2); lightPulse(c, LOOK.magenta, 10);
      burst(GL, c, R.mag, 70, { speed: 9, up: 2, life: 0.7, size: [0.3, 1.0] }); burst(SM, c, R.smoke, 14, { speed: 2, up: 2, life: 1.5, size: [0.6, 2.2], alpha: 0.5, grav: -0.5 });
      let hits = 0; for (const e of G.enemies) { if (!e.alive || e.spawnT > 0) continue; const dx = e.pos.x - c.x, dz = e.pos.z - c.z, d = Math.hypot(dx, dz) || 0.1; if (d > 4.2 + e.radius) continue;
        hurtEnemy(e, 26, { kind: 'spell', dir: { x: dx / d, z: dz / d }, push: 7, heavy: true, up: 4, color: LOOK.magenta }); hits++; }
      if (hits) G.addCombo(hits); G.hitstop = Math.max(G.hitstop, 0.08); G.shake = Math.max(G.shake, 0.5);
    });
  });
}

// ================= Actions =================
const ACTS = {
  c1: { dur: 0.5, chainAt: 0.22, cancelAt: 0.24, next: 'c2', trail: [[0.1, 0.3]], ev: [[0.19, () => melee({ range: 2.6, cone: 0.2, dmg: 10, push: 4, ang: -0.8 })]],
    track: prep([[0, {}], [0.12, AHI], [0.21, X(S1, { fwd: 0.42 }), 'snap'], [0.36, X(S1, { spY: 0.85, fwd: 0.45 })], [0.5, {}]]) },
  c2: { dur: 0.5, chainAt: 0.2, cancelAt: 0.22, next: 'c3', trail: [[0.08, 0.28]], ev: [[0.17, () => melee({ range: 2.7, cone: 0, dmg: 12, push: 4, ang: 0.1 })]],
    track: prep([[0, {}], [0.1, CL], [0.19, X(S2, { fwd: 0.33 }), 'snap'], [0.32, X(S2, { spY: -0.95, fwd: 0.36 })], [0.5, {}]]) },
  c3: { dur: 1.15, cancelAt: 0.75, trail: [[0.14, 0.62]], ev: [[0.33, () => melee({ range: 2.8, cone: -1, dmg: 8, push: 3, ang: 0.05 })], [0.59, slamImpact]],
    track: prep([[0, {}], [0.12, LOW], [0.27, { up: 0.55, spin: Math.PI * 0.9, spX: -0.1, rSx: -1.55, rSz: -1.3, rE: 0, rWx: -0.1, lSx: -1.4, lSz: 1.2, lE: 0, lTx: -0.6, lK: 1.0, rTx: -0.2, rK: 0.8, fwd: 0.2 }, 'in'],
      [0.4, { up: 0.95, spin: TAU, spX: -0.2, rSx: -1.55, rSz: -1.3, rE: 0, rWx: -0.1, lSx: -1.4, lSz: 1.2, lE: 0, lTx: -0.6, lK: 1.0, rTx: -0.3, rK: 0.9, fwd: 0.3 }, 'linear'],
      [0.5, X(OVER, { up: 1.0, fwd: 0.35, lTx: -0.9, lK: 1.2, rTx: 0.2, rK: 0.9 })], [0.59, X(SLAM, { fwd: 0.4 }), 'in'], [0.9, SLAM], [1.15, {}]]) },
  flurry: { dur: 1.6, cancelAt: 1.2, trail: [[0.06, 0.17], [0.22, 0.33], [0.38, 0.49], [0.54, 0.65], [0.74, 0.96]],
    ev: [0.14, 0.3, 0.46, 0.62].map((t, i) => [t, () => melee({ range: 2.5, cone: 0.1, dmg: 6, push: 1.2, ang: i % 2 ? 0.1 : -0.8, stop: 0.03, shake: 0.08 })])
      .concat([[0.82, () => melee({ range: 2.7, cone: 0.2, dmg: 16, push: 1.5, up: 8, heavy: true, launch: true, ang: 1.5, stop: 0.08, shake: 0.25 })]]),
    track: prep([[0, {}], [0.07, AHI], [0.15, X(S1, { fwd: 0.2 }), 'snap'], [0.23, X(CL, { fwd: 0.25 })], [0.31, X(S2, { fwd: 0.35 }), 'snap'], [0.39, X(AHI, { fwd: 0.4 })], [0.47, X(S1, { fwd: 0.5 }), 'snap'],
      [0.55, X(CL, { fwd: 0.55 })], [0.63, X(S2, { fwd: 0.65 }), 'snap'], [0.74, X(LOW, { fwd: 0.7 })], [0.84, X(UPPER, { fwd: 0.8 }), 'snap'], [1.05, X(UPPER, { up: 0.75, fwd: 0.8 })], [1.3, LOW], [1.6, {}]]) },
  iai: { dur: 0.95, cancelAt: 0.7, invuln: [0.1, 0.34], trail: [[0.12, 0.26]],
    ev: [[0.1, () => { player.dashFrom = player.pos.clone(); player.phasing = true; }], [0.2, () => { const a = player.dashFrom; for (let i = 0; i < 8; i++) { const y = rnd(0.4, 1.6), o = rnd(-0.4, 0.4), f = fwdVec(); const p1 = a.clone().add(new V(f.z * o, y, -f.x * o)).addScaledVector(f, rnd(-0.5, 1)); beam(p1, p1.clone().addScaledVector(f, 4.5), LOOK.cyan, 0.15, rnd(0.2, 0.35)); } burst(SM, a, R.dust, 16, { speed: 3, up: 1, life: 1, size: [0.3, 1.2], alpha: 0.45, flat: true }); }],
      [0.3, () => { player.phasing = false; }], [0.48, iaiCut]],
    track: prep([[0, {}], [0.12, IAI], [0.2, DASHED, 'snap'], [0.62, DASHED], [0.95, {}]]) },
  waveRelease: { dur: 0.9, cancelAt: 0.6, trail: [[0.04, 0.22]], ev: [[0.2, () => swordWave(player.chargePower)]], track: prep([[0, HOLDUP], [0.1, OVER], [0.2, DOWN, 'snap'], [0.6, DOWN], [0.9, {}]]) },
  scatter: { dur: 1.0, cancelAt: 0.6, ev: [[0.22, () => burst(GL, hero.muzzle.getWorldPosition(new V()), R.cyan, 8, { speed: 2, life: 0.3, size: [0.06, 0.02] })], [0.33, scatterFire]],
    track: prep([[0, {}], [0.12, PUMP], [0.22, X(PUMP, { rE: -1.1, lE: -0.15 })], [0.3, PUMP], [0.34, X(PUMP, { spX: -0.3, lSx: -2.1, lE: -0.6, fwd: -0.5, hipY: -0.2 }), 'snap'], [0.65, X(PUMP, { fwd: -0.5 })], [1.0, {}]]) },
  beamFire: { dur: 0.9, cancelAt: 0.6, ev: [[0.02, () => fireBeam(player.chargePower)]], track: prep([[0, BLC], [0.06, RECOIL, 'snap'], [0.4, RECOIL], [0.9, {}]]) },
  grenade: { dur: 0.75, cancelAt: 0.45, ev: [[0.27, throwGrenade]], track: prep([[0, {}], [0.18, LOBW], [0.28, LOBT, 'snap'], [0.5, LOBT], [0.75, {}]]) },
};
function iaiCut() {
  const a = player.dashFrom || player.pos, b = player.pos, ab = b.clone().sub(a), L2 = Math.max(0.01, ab.lengthSq()); let hits = 0;
  for (const e of G.enemies) { if (!e.alive || e.spawnT > 0) continue; const t = clamp(e.pos.clone().sub(a).dot(ab) / L2, 0, 1), d = a.clone().addScaledVector(ab, t).distanceTo(e.pos.clone().setY(a.y)); if (d > 1.6 + e.radius) continue;
    const c = coreOf(e); slashMark(c, 0.6, LOOK.cyan, 1.4); slashMark(c, -0.6, LOOK.cyan, 1.4); flash(c, 0xffffff, 1.4, 0.2); burst(GL, c, R.cyan, 30, { speed: 8, life: 0.5, size: [0.16, 0.04] });
    hurtEnemy(e, 30, { kind: 'melee', dir: ab.clone().normalize(), push: 3, heavy: true, color: LOOK.cyan }); hits++; }
  if (hits) { G.addCombo(hits); G.hitstop = Math.max(G.hitstop, 0.12); G.shake = Math.max(G.shake, 0.4); lightPulse(b.clone().setY(1), LOOK.cyan, 8); }
}
function startAction(name, faceRange) {
  const p = player; if (faceRange) faceTarget(faceRange);
  p.state = 'action'; p.stateT = 0; p.queued = false; p.act = { name, def: ACTS[name], t: 0, fired: new Set(), from: { ...p.cur }, fwd: 0 };
}
function startCharge(kind) {
  const p = player; p.state = 'charge'; p.chargeKind = kind; p.charge = 0; p.act = null; faceTarget(kind === 'wave' ? 8 : 22);
  if (kind === 'wave') hero.aura.material.opacity = 0.6;
}
function releaseCharge() {
  const p = player, power = clamp(p.charge / 1.0, 0, 1); p.chargePower = power; hero.aura.material.opacity = 0.35;
  if (p.chargeKind === 'wave') startAction('waveRelease', 8); else { p.beamCd = SKILL_CD.beam; startAction('beamFire'); }
}

// ================= Defense =================
function tryRoll(dir, hasDir) {
  const p = player, ok = p.state === 'move' || p.state === 'block' || p.state === 'charge' || (p.state === 'action' && p.act.t >= p.act.def.cancelAt) || (p.state === 'hurt' && p.stateT > 0.15);
  if (!ok || !p.grounded) return;
  if (p.stamina < 25) { const b = $('st-bar'); b.classList.remove('empty'); void b.offsetWidth; b.classList.add('empty'); return; }
  p.stamina -= 25; p.staminaDelay = 0.7; hero.aura.material.opacity = 0.35;
  if (hasDir) p.rollDir.copy(dir).normalize(); else p.rollDir.set(Math.sin(p.facing), 0, Math.cos(p.facing));
  p.facing = Math.atan2(p.rollDir.x, p.rollDir.z); p.state = 'roll'; p.stateT = 0; p.invuln = 0.34; p.act = null; hero.mover.rotation.y = 0;
  burst(GL, p.pos.clone().setY(p.pos.y + 0.3), R.cyan, 10, { speed: 3, up: 1.2, life: 0.45, size: [0.12, 0.03] });
}
G.hurtPlayer = (src, dmg, o = {}) => {
  const p = player; if (p.state === 'dead') return 'none';
  if (p.invuln > 0) { if (p.state === 'roll' || p.phasing) popNumber(p.pos.clone().setY(p.pos.y + 2.2), 'Dodged!', 'info'); return 'dodge'; }
  const sx = o.from ? o.from.x : src.pos.x, sz = o.from ? o.from.z : src.pos.z, dx = p.pos.x - sx, dz = p.pos.z - sz, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d;
  if (p.state === 'block' && !o.unblockable) {
    const fx = Math.sin(p.facing), fz = Math.cos(p.facing);
    if (-(nx * fx + nz * fz) > 0) {
      const sh = p.pos.clone().add(new V(fx * 0.8, 1.15, fz * 0.8));
      if (p.stateT < 0.2) {
        p.barrierFlash = 1; G.hitstop = Math.max(G.hitstop, 0.14); G.shake = Math.max(G.shake, 0.35); flash(sh, 0xffffff, 1.6); shock(sh, LOOK.cyan, 2.5);
        burst(GL, sh, R.cyan, 26, { speed: 9, life: 0.45, size: [0.12, 0.03] }); popNumber(sh.clone().setY(sh.y + 0.9), 'Parry!', 'big'); G.addCombo(1);
        if (src && src.stunFor) src.stunFor(1.6, nx, nz); return 'parry';
      }
      const cost = o.heavy ? 35 : 20; p.stamina -= cost; p.staminaDelay = 0.8; p.barrierFlash = 1;
      burst(GL, sh, R.cyan, 12, { speed: 6, life: 0.35, size: [0.1, 0.03] }); flash(sh, LOOK.cyan, 0.8); p.vel.x = nx * (o.heavy ? 8 : 4); p.vel.z = nz * (o.heavy ? 8 : 4);
      G.shake = Math.max(G.shake, 0.15); G.hitstop = Math.max(G.hitstop, 0.04);
      if (p.stamina <= 0) { p.stamina = 0; p.hp = Math.max(1, p.hp - Math.round(dmg * 0.5)); p.state = 'hurt'; p.stateT = 0; p.hurtTime = 0.65; popNumber(sh.clone().setY(sh.y + 0.8), 'Guard broken', 'player'); G.flashHurt(); }
      else { p.hp = Math.max(1, p.hp - Math.round(dmg * 0.15)); popNumber(sh.clone().setY(sh.y + 0.8), 'Blocked', 'info'); }
      return 'block';
    }
  }
  p.hp = Math.max(0, p.hp - dmg); p.blink = 0.7; p.invuln = 0.7; p.sinceHurt = 0; p.vel.x = nx * (o.heavy ? 12 : 8); p.vel.z = nz * (o.heavy ? 12 : 8);
  if (o.heavy) p.vy = 5; p.state = 'hurt'; p.stateT = 0; p.hurtTime = o.heavy ? 0.6 : 0.32; p.act = null; hero.mover.rotation.y = 0; hero.aura.material.opacity = 0.35;
  const hp = p.pos.clone().setY(p.pos.y + 1.2); burst(GL, hp, R.mag, 12, { speed: 7, life: 0.4, size: [0.12, 0.03] }); popNumber(hp, `-${dmg}`, 'player');
  G.flashHurt(); G.shake = Math.max(G.shake, o.heavy ? 0.5 : 0.35); G.hitstop = Math.max(G.hitstop, 0.04); G.resetCombo();
  if (p.hp <= 0) { p.state = 'dead'; p.stateT = 0; G.toast('Wren has fallen… returning to the plaza'); }
  return 'hit';
};
export function respawnPlayer() {
  const p = player; p.pos.set(0, 0, 6); p.vel.set(0, 0, 0); p.vy = 0; p.hp = p.maxHp; p.stamina = 100; p.heat = 0; p.overheated = false;
  p.state = 'move'; p.stateT = 0; p.invuln = 1.5; p.blink = 1.5; p.facing = Math.PI; p.act = null; hero.pivot.rotation.x = 0; hero.mover.rotation.y = 0; cam.yaw = 0;
  burst(GL, p.pos.clone().setY(1), R.cyan, 24, { speed: 5, up: 4, life: 0.9, size: [0.15, 0.03], grav: -1 });
}
export function swapWeapon() { player.weapon = player.weapon === 'blade' ? 'blaster' : 'blade'; G.toast(player.weapon === 'blade' ? 'Blade' : 'Blaster', 0.9); G.bump('weapon-chip'); }

// ================= Update =================
export function updatePlayer(dt) {
  const p = player; p.stateT += dt;
  p.invuln = Math.max(0, p.invuln - dt); p.blink = Math.max(0, p.blink - dt); p.sinceHurt += dt; p.sinceShot += dt; p.sinceRoll += dt; p.fireCd -= dt;
  p.recoil = Math.max(0, p.recoil - dt * 8); p.barrierFlash = Math.max(0, p.barrierFlash - dt * 4);
  p.skillCd = Math.max(0, p.skillCd - dt); p.nadeCd = Math.max(0, p.nadeCd - dt); p.beamCd = Math.max(0, p.beamCd - dt);
  p.staminaDelay -= dt; if (p.staminaDelay <= 0 && p.state !== 'block') p.stamina = Math.min(100, p.stamina + 32 * dt);
  if (p.sinceHurt > 5 && p.state !== 'dead') p.hp = Math.min(p.maxHp, p.hp + 4 * dt);
  if (p.overheated) { p.heat -= 45 * dt; if (p.heat <= 0) { p.heat = 0; p.overheated = false; } } else if (p.sinceShot > 0.3) p.heat = Math.max(0, p.heat - 40 * dt);

  const dir = readMove(moveVec), hasDir = dir.lengthSq() > 0.01, atkHeld = input.attackHeld, blockHeld = input.blockHeld, skillHeld = input.skillHeld;
  p.atkHeld = atkHeld ? p.atkHeld + dt : 0;
  const free = p.state === 'move' || p.state === 'block';
  const canAct = free || (p.state === 'action' && p.act.t >= p.act.def.cancelAt);

  if (input.swap && free) swapWeapon();
  if (input.jump && p.state === 'move' && p.grounded) { p.vy = 9; p.grounded = false; }
  if (input.dodge) tryRoll(dir, hasDir);
  if (input.grenade && canAct && p.nadeCd <= 0) { p.nadeCd = NADE_CD; startAction('grenade', 14); }
  if (input.skill && p.weapon === 'blade' && canAct && p.skillCd <= 0) { p.skillCd = SKILL_CD.flurry; startAction('flurry', 5.5); }
  if (input.attack && p.weapon === 'blade') {
    if ((p.state === 'roll' && p.stateT > 0.2) || (p.state === 'move' && p.sinceRoll < 0.3)) startAction('iai', 7);
    else if (p.state === 'move' || p.state === 'block') startAction('c1', 5.5);
    else if (p.state === 'action' && p.act.def.next) p.queued = true;
  }
  input.attack = input.dodge = input.jump = input.skill = input.grenade = input.swap = false;

  // Blaster skill: tap = Scatter blast, hold = Charged beam.
  if (p.weapon === 'blaster') {
    if (skillHeld) { p.skillHold += dt; if (p.skillHold > 0.3 && p.state === 'move' && p.beamCd <= 0) startCharge('beam'); }
    else if (p.skillWas) { if (p.state === 'charge' && p.chargeKind === 'beam') releaseCharge(); else if (p.skillHold <= 0.3 && canAct && p.skillCd <= 0) { p.skillCd = SKILL_CD.scatter; startAction('scatter', 9); } p.skillHold = 0; }
  } else p.skillHold = 0;
  p.skillWas = skillHeld;
  // Blade heavy: hold attack → charged sword wave.
  if (p.weapon === 'blade' && atkHeld && p.atkHeld > 0.35 && (p.state === 'move' || (p.state === 'action' && p.act.name === 'c1' && p.act.t >= 0.24))) startCharge('wave');
  if (blockHeld && p.grounded && (p.state === 'move' || (p.state === 'action' && p.act.t >= p.act.def.cancelAt))) { p.state = 'block'; p.stateT = 0; p.act = null; hero.mover.rotation.y = 0; }

  let tvx = 0, tvz = 0, accel = p.grounded ? 14 : 5;
  if (p.state === 'move') {
    tvx = dir.x * 7; tvz = dir.z * 7; if (hasDir) p.facing = angleDamp(p.facing, Math.atan2(dir.x, dir.z), 14, dt);
  } else if (p.state === 'block') {
    tvx = dir.x * 2.4; tvz = dir.z * 2.4;
    if (!G.touch && G.locked) p.facing = angleDamp(p.facing, cam.yaw + Math.PI, 16, dt);
    else { const t = findTarget(tmpA.set(Math.sin(p.facing), 0, Math.cos(p.facing)), 6); if (t) p.facing = angleDamp(p.facing, Math.atan2(t.pos.x - p.pos.x, t.pos.z - p.pos.z), 12, dt); }
    if (!blockHeld) p.state = 'move';
  } else if (p.state === 'charge') {
    p.charge += dt; tvx = dir.x * 1.5; tvz = dir.z * 1.5; p.facing = angleDamp(p.facing, aimYaw(), 10, dt);
    if (p.chargeKind === 'wave') { const a = hero.sword.localToWorld(new V(0, -0.2, 0)), b = hero.sword.localToWorld(new V(0, -1.05, 0)); converge(a.lerp(b, Math.random()), R.cyan, 2, 0.6, 0.25, 0.12); hero.bladeLight.intensity = 6 + Math.min(1, p.charge) * 10; if (p.charge > 1 && Math.random() < 0.3) burst(GL, b, R.cyan, 2, { speed: 1, life: 0.3, size: [0.1, 0.02] }); if (!atkHeld) releaseCharge(); }
    else { converge(hero.muzzle.getWorldPosition(new V()), R.cyan, 3, 0.9, 0.25, 0.12); if (!skillHeld) releaseCharge(); }
  } else if (p.state === 'action') {
    const a = p.act, d = a.def; a.t += dt; accel = 20;
    d.ev.forEach(([tm, fn], i) => { if (!a.fired.has(i) && a.t >= tm) { a.fired.add(i); fn(); } });
    if (d.invuln && a.t >= d.invuln[0] && a.t <= d.invuln[1]) p.invuln = Math.max(p.invuln, 0.03);
    if (p.state === 'action' && p.act === a) {
      const q = evalTrack(d.track, Math.min(a.t, d.dur)), df = q.fwd - a.fwd; a.fwd = q.fwd;
      if (df !== 0) { const f = fwdVec(); p.pos.x += f.x * df; p.pos.z += f.z * df; }
      if (p.queued && d.next && a.t >= d.chainAt) startAction(d.next, 5.5);
      else if (a.t >= d.dur) { p.state = 'move'; p.act = null; hero.mover.rotation.y = 0; }
    }
  } else if (p.state === 'roll') {
    const sp_ = lerp(14, 5, Math.min(1, p.stateT / 0.42)); tvx = p.rollDir.x * sp_; tvz = p.rollDir.z * sp_; p.vel.x = tvx; p.vel.z = tvz;
    if (Math.random() < 0.5) burst(GL, p.pos.clone().setY(p.pos.y + 0.5), R.cyan, 1, { speed: 0.5, life: 0.3, size: [0.08, 0.02] });
    if (p.stateT >= 0.42) { p.state = 'move'; p.sinceRoll = 0; hero.pivot.rotation.x = 0; }
  } else if (p.state === 'hurt') { accel = 6; if (p.stateT >= p.hurtTime) p.state = 'move'; }
  else if (p.state === 'dead') { accel = 8; if (p.stateT > 1.6) respawnPlayer(); }

  // Blaster: strafe toward the aim and fire while attack is held.
  p.aiming = p.weapon === 'blaster' && p.state === 'move' && (atkHeld || p.sinceShot < 0.45);
  if (p.aiming) p.facing = angleDamp(p.facing, aimYaw(), 22, dt);
  if (p.weapon === 'blaster' && atkHeld && p.state === 'move' && !p.overheated && p.fireCd <= 0) fireShot();

  p.vel.x = damp(p.vel.x, tvx, accel, dt); p.vel.z = damp(p.vel.z, tvz, accel, dt);
  p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt; pushOut(p.pos, 0.45);
  const g = heightAt(p.pos.x, p.pos.z); p.vy -= 26 * dt; p.pos.y += p.vy * dt;
  if (p.pos.y <= g || (p.grounded && p.vy <= 0 && p.pos.y - g < 0.4)) { p.pos.y = g; p.vy = 0; p.grounded = true; } else p.grounded = false;
  updateShots(dt);
}

// ================= Animation =================
function locoPose(p, dt) {
  const q = { ...P0 }, sp_ = Math.hypot(p.vel.x, p.vel.z), m = p.grounded ? clamp(sp_ / 7, 0, 1) : 0;
  p.moveAmt = damp(p.moveAmt, m, 10, dt); p.walkPhase += dt * (4 + 8 * p.moveAmt);
  const a = p.moveAmt, s = Math.sin(p.walkPhase);
  q.lTx = -0.08 + s * 0.75 * a; q.rTx = 0.1 - s * 0.75 * a; q.lK = 0.12 + (Math.max(0, -s) * 1.0 + 0.15) * a; q.rK = 0.1 + (Math.max(0, s) * 1.0 + 0.15) * a;
  q.lSx = -0.15 - s * 0.6 * a; q.rSx = -0.35 + s * 0.35 * a; q.spX = 0.08 + 0.15 * a + Math.sin(G.time * 2.2) * 0.012; q.hipY = -0.04 - Math.abs(Math.cos(p.walkPhase)) * 0.05 * a; q.spY = s * 0.12 * a;
  if (!p.grounded) { q.lTx = -0.8; q.lK = 1.2; q.rTx = 0.3; q.rK = 0.6; q.lSz = 0.6; q.rSz = -0.5; q.lSx = -0.4; }
  if (p.aiming) { q.spY = -0.45; q.lSx = -1.55; q.lSy = 0.45; q.lSz = 0; q.lE = -p.recoil * 0.45; q.hdY = 0.2; q.spX -= p.recoil * 0.04; }
  return q;
}
export function animateHero(dt) {
  const h = hero, p = player, gy = heightAt(p.pos.x, p.pos.z);
  h.root.position.copy(p.pos); h.root.rotation.y = p.facing;
  h.shadow.position.set(p.pos.x, gy + 0.04, p.pos.z); h.shadow.scale.setScalar(0.5 / (1 + Math.max(0, p.pos.y - gy) * 0.3));
  h.root.visible = !(p.blink > 0 && Math.floor(p.blink * 16) % 2 === 0);
  if (dt <= 0) return;
  let q, direct = false, roll = 0, trailOn = false;
  if (p.state === 'action') {
    const a = p.act, d = a.def; q = evalTrack(d.track, Math.min(a.t, d.dur));
    if (a.t < 0.08 && a.from) { const k = a.t / 0.08; for (const n in q) if (n !== 'fwd' && n !== 'spin') q[n] = lerp(a.from[n] ?? q[n], q[n], k); }
    direct = true; trailOn = d.trail ? d.trail.some(([s, e]) => a.t >= s && a.t <= e) : false;
  } else if (p.state === 'charge') q = { ...P0, ...(p.chargeKind === 'wave' ? HOLDUP : BLC), spX: (p.chargeKind === 'wave' ? -0.05 : 0.05) + Math.sin(G.time * 30) * 0.01 * Math.min(1, p.charge);
  } else if (p.state === 'block') { q = { ...P0, ...GUARD }; }
  else if (p.state === 'roll') { const k = clamp(p.stateT / 0.42, 0, 1), t = Math.sin(Math.PI * k); q = { ...P0, lTx: -1.3 * t, rTx: -1.3 * t, lK: 1.6 * t, rK: 1.6 * t, lSx: -1.1 * t, rSx: -1.1 * t, hipY: -0.3 * t }; roll = easeInOut(k) * TAU; }
  else if (p.state === 'hurt') { q = { ...P0, spX: -0.35 * (1 - clamp(p.stateT / p.hurtTime, 0, 1)), lSz: 0.5, rSz: -0.5 }; }
  else if (p.state === 'dead') { q = { ...P0, lSz: 0.9, rSz: -0.9, hipY: -0.5 }; roll = -1.4 * Math.min(1, p.stateT * 3); }
  else q = locoPose(p, dt);
  const c = p.cur;
  for (const n in q) c[n] = direct ? q[n] : damp(c[n] ?? q[n], q[n], n === 'spin' ? 1000 : 16, dt);
  h.hips.position.y = 0.9 + c.hipY; h.spine.rotation.set(c.spX, c.spY, 0); h.head.rotation.set(c.hdX, c.hdY - c.spY * 0.6, 0);
  h.lArm.sh.rotation.set(c.lSx, c.lSy, c.lSz); h.lArm.el.rotation.x = c.lE; h.rArm.sh.rotation.set(c.rSx, c.rSy, c.rSz); h.rArm.el.rotation.x = c.rE; h.sword.rotation.x = c.rWx;
  h.lLeg.th.rotation.x = c.lTx; h.lLeg.kn.rotation.x = c.lK; h.rLeg.th.rotation.x = c.rTx; h.rLeg.kn.rotation.x = c.rK;
  h.mover.position.y = c.up; h.mover.rotation.y = p.state === 'action' ? c.spin : 0;
  h.pivot.rotation.x = p.state === 'roll' ? roll : damp(h.pivot.rotation.x, roll, 14, dt);
  h.tail.rotation.x = 0.3 + p.moveAmt * 0.6 + Math.sin(G.time * 3 + p.walkPhase) * 0.12 + (c.up > 0.2 ? 0.6 : 0);
  h.root.updateMatrixWorld(true);
  h.ribbon.update(trailOn, h.sword.localToWorld(tmpA.set(0, -0.2, 0)), h.sword.localToWorld(tmpB.set(0, -1.1, 0)));
  if (p.state !== 'charge') h.bladeLight.intensity = damp(h.bladeLight.intensity, trailOn ? 14 : 6, 12, dt);
  const guarding = p.state === 'block';
  if (guarding && !h.barrier.visible) { h.barrier.visible = true; h.barrier.scale.setScalar(0.3); }
  if (guarding) { h.barrier.scale.setScalar(damp(h.barrier.scale.x, 1, 18, dt)); h.bFill.rotation.z += dt * 0.8; h.bFill.material.opacity = 0.16 + p.barrierFlash * 0.4 + (p.stateT < 0.2 ? 0.15 : 0); h.bEdge.material.opacity = 0.75 + p.barrierFlash * 0.25; }
  else h.barrier.visible = false;
}
// ===== Stage 3B hooks used by spells.js =====
export const POSES = { P0, X, S1, S2, AHI, CL, LOW, UPPER, OVER, DOWN, HOLDUP, BL, PUMP, LOBW, LOBT, GUARD };
export { prep, findTarget, wantDir, coreOf, faceTarget };
export function canAct() { const p = player; return p.state === 'move' || p.state === 'block' || (p.state === 'action' && p.act.t >= p.act.def.cancelAt); }
export function playAction(def, faceRange) { if (!canAct()) return false; ACTS.__custom = def; startAction('__custom', faceRange); return true; }
