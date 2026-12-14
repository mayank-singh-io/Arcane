import { THREE, V, TAU, clamp, lerp, easeOut, easeInOut, rnd, EASE, G, scene, camera, toon, basic, glowMat, mesh, GEO, OUTLINE, MOON_DIR } from './core.js';
import { GL, SM, R, sp, burst, converge, addFx, tick, after, flash, fxLight, shock, ringFacing, slashMark, decal, cracks, magicCircle, beam, proj, groundFire, debris, bigBoom, makeRibbon, ghost, crescentGeo, popNumber } from './fx.js';
import { heightAt } from './world.js';
import { player, playAction, POSES, prep } from './hero.js';
import { hurtEnemy } from './enemies.js';
import { slots, applyStatus } from './spells.js';

const MOONC = 0xbfe8ff, GOLD = 0xffd27a, FIRE = 0xff7a2e;
const REARTH = [0xfff1c0, 0xffc04a, 0xa0783a, 0x4a3a2a].map((h) => new THREE.Color(h));

// ---------- Helpers ----------
const live = () => G.enemies.filter((e) => e.alive && e.spawnT <= 0);
const near = (p, r) => live().filter((e) => Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < r + e.radius);
function nearestE(p, r = 30, skip) { let b = null, bd = r; for (const e of live()) { if (skip && skip.has(e)) continue; const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z); if (d < bd) { bd = d; b = e; } } return b; }
export function densest(p, r = 22) { let b = null, bn = -1; for (const e of live()) { if (Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > r) continue; const n = near(e.pos, 3.5).length; if (n > bn) { bn = n; b = e; } } return b; }
const coreOf = (e) => new V(e.pos.x, e.pos.y + e.coreH, e.pos.z);
function dmg(e, d, col, o = {}) { if (!e.alive) return; const f = o.from || player.pos, dx = e.pos.x - f.x, dz = e.pos.z - f.z, l = Math.hypot(dx, dz) || 1;
  hurtEnemy(e, d, { kind: 'summon', dir: o.dir || { x: dx / l, z: dz / l }, push: o.push ?? 4, heavy: o.heavy, up: o.up, ang: o.ang, color: col, light: o.light }); G.addCombo(1); }
function glowAt(p, c, i, life = 0.4) { fxLight.position.copy(p); fxLight.color.set(c); addFx(life, (k) => { fxLight.intensity = i * 3 * (1 - k); }); }
const fwdOf = () => new V(Math.sin(player.facing), 0, Math.cos(player.facing));
const rightOf = () => { const f = fwdOf(); return new V(-f.z, 0, f.x); };
const ground = (p) => p.setY(heightAt(p.x, p.z));
function evalK(tr, t, base) {
  let i = 0; while (i < tr.length - 1 && t > tr[i + 1][0]) i++; const A = Object.assign({}, base, tr[i][1]); if (i === tr.length - 1) return A;
  const B = Object.assign({}, base, tr[i + 1][1]), k = EASE[tr[i + 1][2] || 'smooth'](clamp((t - tr[i][0]) / (tr[i + 1][0] - tr[i][0]), 0, 1)), o = {};
  for (const n in A) o[n] = A[n] + (B[n] - A[n]) * k; return o;
}
function constellation(c, n, col, dur) {
  const lp = new Float32Array(n * 6), lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
  const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); lines.frustumCulled = false; scene.add(lines);
  const st = []; for (let i = 0; i < n; i++) { const s = mesh(GEO.sph, glowMat(0xffffff, 1)); s.scale.setScalar(0.07); st.push({ s, a: new V(c.x + rnd(-4, 4), c.y + rnd(3, 6), c.z + rnd(-4, 4)), b: new V(c.x + rnd(-0.6, 0.6), c.y + rnd(0.5, 1.4), c.z + rnd(-0.8, 0.8)) }); }
  addFx(dur, (k) => { const e = easeInOut(Math.min(1, k * 1.15)); st.forEach((q, i) => { q.s.position.lerpVectors(q.a, q.b, e); q.s.scale.setScalar(0.07 + Math.sin(k * 25 + i) * 0.025); });
    for (let i = 0; i < n; i++) { const p = st[i].s.position, q = st[(i * 7 + 3) % n].s.position; lp.set([p.x, p.y, p.z, q.x, q.y, q.z], i * 6); } lg.attributes.position.needsUpdate = true; },
  () => { st.forEach((q) => scene.remove(q.s)); scene.remove(lines); });
}

// ================= MOON WOLF =================
function buildWolf() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); scene.add(g); g.visible = false;
  const fur = toon(0xe6eeff, { emissive: 0x4a7aff, emissiveIntensity: 0.35 }), fur2 = toon(0xa8bcff, { emissive: 0x3a5aff, emissiveIntensity: 0.4 }), dk = toon(0x26346a, { emissive: 0x1a2a6a, emissiveIntensity: 0.3 }), rune = basic(0x9ff3ff), tooth = basic(0xf4f6ff);
  const M = (geo, mat, p, x, y, z, o) => mesh(geo, mat, p, x, y, z, Object.assign({ ol: 1.07 }, o || {})), S = GEO.sph;
  M(S, fur, body, 0, 0.82, -0.08, { scale: [0.29, 0.27, 0.5] }); M(S, fur, body, 0, 0.88, 0.3, { scale: [0.33, 0.35, 0.34] }); M(S, fur, body, 0, 0.86, -0.45, { scale: [0.27, 0.27, 0.28] });
  for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.06; M(new THREE.ConeGeometry(0.07, 0.28, 6), fur2, body, x, 0.68 - Math.abs(x) * 0.4, 0.56, { rot: [2.5, 0, x * 2] }); }
  for (let i = 0; i < 8; i++) M(new THREE.ConeGeometry(0.065 - i * 0.005, 0.28 - i * 0.018, 6), fur2, body, 0, 1.12 - i * 0.025, 0.5 - i * 0.15, { rot: [-0.9, 0, 0] });
  for (const s of [1, -1]) { mesh(new THREE.TorusGeometry(0.13, 0.013, 4, 24, Math.PI * 1.3), rune, body, s * 0.335, 0.88, 0.3, { rot: [0, Math.PI / 2, 0.6] }); mesh(new THREE.TorusGeometry(0.1, 0.013, 4, 20, Math.PI * 1.2), rune, body, s * 0.275, 0.86, -0.45, { rot: [0, Math.PI / 2, -0.4] }); }
  const neck = new THREE.Group(); neck.position.set(0, 0.98, 0.5); neck.rotation.x = -0.55; body.add(neck); M(new THREE.CylinderGeometry(0.13, 0.18, 0.36, 10), fur, neck, 0, 0.15, 0);
  const head = new THREE.Group(); head.position.set(0, 0.34, 0.02); head.rotation.x = 0.55; neck.add(head); M(S, fur, head, 0, 0, 0, { scale: [0.17, 0.15, 0.19] }); M(new THREE.BoxGeometry(0.26, 0.06, 0.12), fur2, head, 0, 0.08, 0.11, { rot: [0.3, 0, 0] });
  const sn = new THREE.CylinderGeometry(0.055, 0.1, 0.3, 8).rotateX(Math.PI / 2); M(sn, fur, head, 0, -0.04, 0.25); mesh(S, basic(0x101830), head, 0, -0.02, 0.4, { scale: [0.035, 0.03, 0.03] });
  const jaw = new THREE.Group(); jaw.position.set(0, -0.09, 0.08); head.add(jaw); M(new THREE.CylinderGeometry(0.04, 0.08, 0.26, 8).rotateX(Math.PI / 2), fur2, jaw, 0, -0.01, 0.14);
  for (const s of [1, -1]) { mesh(new THREE.ConeGeometry(0.013, 0.06, 4), tooth, head, s * 0.04, -0.08, 0.33, { rot: [Math.PI, 0, 0] }); mesh(new THREE.ConeGeometry(0.011, 0.045, 4), tooth, jaw, s * 0.035, 0.03, 0.22);
    M(new THREE.ConeGeometry(0.07, 0.24, 6), fur2, head, s * 0.1, 0.17, -0.04, { rot: [-0.25, 0, -s * 0.25] }); mesh(new THREE.ConeGeometry(0.035, 0.14, 5), rune, head, s * 0.1, 0.16, -0.02, { rot: [-0.25, 0, -s * 0.25] });
    mesh(new THREE.BoxGeometry(0.07, 0.022, 0.02), basic(0x9ff3ff), head, s * 0.075, 0.03, 0.16, { rot: [0, s * 0.45, -s * 0.25] }); M(new THREE.ConeGeometry(0.05, 0.18, 5), fur2, head, s * 0.15, -0.05, 0, { rot: [0, 0, -s * 1.7] }); }
  mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 14, Math.PI), basic(0xffd060), head, 0, 0.12, 0.16, { rot: [-0.3, 0, Math.PI] });
  const legs = [];
  [[0.17, 0.42, 1], [-0.17, 0.42, 1], [0.17, -0.45, 0], [-0.17, -0.45, 0]].forEach(([x, z, fr]) => { const up = new THREE.Group(); up.position.set(x, 0.82, z); body.add(up);
    if (fr) M(new THREE.CylinderGeometry(0.075, 0.06, 0.36, 8), fur, up, 0, -0.18, 0); else { M(S, fur, up, 0, -0.08, 0, { scale: [0.12, 0.2, 0.16] }); M(new THREE.CylinderGeometry(0.07, 0.055, 0.34, 8), fur, up, 0, -0.24, 0.05, { rot: [0.35, 0, 0] }); }
    const low = new THREE.Group(); low.position.set(0, -0.38, fr ? 0 : 0.1); up.add(low); M(new THREE.CylinderGeometry(0.055, 0.045, 0.36, 8), fur2, low, 0, -0.17, fr ? 0 : -0.04, { rot: [fr ? 0 : -0.25, 0, 0] });
    M(S, fur, low, 0, -0.36, 0.04, { scale: [0.065, 0.045, 0.09] }); for (let c = -1; c <= 1; c++) mesh(new THREE.ConeGeometry(0.012, 0.06, 4), dk, low, c * 0.03, -0.37, 0.12, { rot: [Math.PI / 2, 0, 0] }); legs.push({ up, low, fr }); });
  const tail = new THREE.Group(); tail.position.set(0, 0.95, -0.68); tail.rotation.x = 0.5; body.add(tail); let par = tail; const tsegs = [];
  for (let i = 0; i < 4; i++) { const s = new THREE.Group(); s.position.z = i ? -0.2 : 0; par.add(s); M(new THREE.ConeGeometry(0.1 - i * 0.02, 0.28, 7), i === 3 ? fur2 : fur, s, 0, 0, -0.1, { rot: [-Math.PI / 2, 0, 0] }); tsegs.push(s); par = s; }
  const tip = new THREE.Object3D(); tip.position.z = -0.28; par.add(tip);
  const aura = mesh(S, glowMat(0x7fb8ff, 0.12), body, 0, 0.9, 0, { scale: [0.6, 0.6, 1.1] });
  g.scale.setScalar(1.4);
  return { g, body, neck, head, jaw, legs, tsegs, tip, aura, mode: 'idle', t: 0, ph: 0, run: 0, active: false, flip: 0, air: false, t0: 0 };
}
const W = buildWolf();
function wolfAnim(dt) {
  const w = W; w.t += dt; w.ph += dt * 16 * w.run; let nk = -0.55, hd = 0.55, jw = 0;
  if (w.mode === 'howl') { nk = -1.35; hd = 0.35; jw = 0.45; } else if (w.mode === 'bite') { nk = -0.25; hd = 0.8; jw = 0.6; } else if (w.mode === 'bow') { nk = 0.1; hd = 0.9; }
  w.legs.forEach((l, i) => { let a, b; if (w.mode === 'jump') { a = l.fr ? -1.1 : 0.9; b = l.fr ? 0.3 : -0.4; } else { const ph = w.ph + (l.fr ? 0 : Math.PI) + (i % 2) * 0.35; a = Math.sin(ph) * 0.85 * w.run; b = Math.max(0, -Math.sin(ph)) * 0.9 * w.run * (l.fr ? 1 : -1); }
    l.up.rotation.x = lerp(l.up.rotation.x, a, Math.min(1, dt * 18)); l.low.rotation.x = lerp(l.low.rotation.x, b, Math.min(1, dt * 18)); });
  w.neck.rotation.x = lerp(w.neck.rotation.x, nk, Math.min(1, dt * 10)); w.head.rotation.x = lerp(w.head.rotation.x, hd, Math.min(1, dt * 10)); w.jaw.rotation.x = lerp(w.jaw.rotation.x, jw, Math.min(1, dt * 20));
  w.body.position.y = w.run * Math.abs(Math.sin(w.ph)) * 0.08; w.body.rotation.x = w.flip;
  w.tsegs.forEach((s, i) => { s.rotation.y = Math.sin(w.t * 6 - i * 0.8) * 0.28; s.rotation.x = 0.1; }); w.aura.material.opacity = 0.1 + Math.sin(w.t * 5) * 0.04;
  const tp = w.tip.getWorldPosition(new V()); sp(GL, tp.x, tp.y, tp.z, rnd(-0.3, 0.3), rnd(0.3, 0.9), rnd(-0.3, 0.3), R.spirit, 0.5, 0.22, 0.04, 1, -0.5, 1);
  if (Math.random() < 0.5) { const p = w.g.position; sp(GL, p.x + rnd(-0.7, 0.7), p.y + rnd(0.5, 1.7), p.z + rnd(-0.7, 0.7), 0, rnd(0.3, 0.8), 0, R.spirit, 0.8, 0.12, 0.02, 1, 0, 1); }
}
function wolfLeap(to, dur, arc, onLand) {
  const a = W.g.position.clone(), b = ground(to.clone()); W.mode = 'jump'; W.air = true; W.g.lookAt(b.x, W.g.position.y, b.z);
  addFx(dur, (k) => { W.g.position.lerpVectors(a, b, k); W.g.position.y += arc * 4 * k * (1 - k); }, () => { W.g.position.copy(b); W.mode = 'idle'; W.air = false; onLand && onLand(); });
}
function moonfang(e) {
  if (!e) return; const to = e.pos.clone().add(W.g.position.clone().sub(e.pos).setY(0).normalize().multiplyScalar(e.radius + 0.7));
  wolfLeap(to, 0.3, 1.2, () => { if (!e.alive) return; W.g.lookAt(e.pos.x, W.g.position.y, e.pos.z); W.mode = 'bite'; const p = coreOf(e);
    slashMark(p, 0.9, MOONC, 1.6); slashMark(p.clone().add(new V(0, 0.25, 0)), 0.9, MOONC, 1.4); dmg(e, 24, MOONC, { from: W.g.position, push: 4 }); flash(p, 0xffffff, 1.6); G.shake = Math.max(G.shake, 0.3); G.hitstop = Math.max(G.hitstop, 0.07);
    after(0.15, () => { if (e.alive) { slashMark(p, -0.9, MOONC, 1.5); dmg(e, 14, MOONC, { from: W.g.position, push: 2 }); } }); after(0.35, () => { if (W.mode === 'bite') W.mode = 'idle'; }); });
}
function wolfUpdate(dt) {
  if (!W.g.visible && !W.active) return; if (W.g.visible) wolfAnim(dt); if (!W.active) return;
  const pt = W.t0; W.t0 += dt; const c = (x) => pt < x && W.t0 >= x;
  if (!W.air && W.g.visible) W.g.position.y = heightAt(W.g.position.x, W.g.position.z);
  if (c(0.95)) { W.mode = 'howl'; const hp = W.head.getWorldPosition(new V()); for (let i = 0; i < 5; i++) after(i * 0.11, () => ringFacing(hp.clone().add(new V(0, 0.3 + i * 0.25, 0)), new V(0, 1, 0), MOONC, 1.4 + i * 0.7, 0.5));
    G.skyFlash = 0.7; G.skyCol.set(0x4a6aa0); beam(W.g.position.clone().setY(W.g.position.y + 30), W.g.position.clone(), MOONC, 2, 0.8); G.shake = Math.max(G.shake, 0.15);
    for (const e of near(W.g.position, 9)) { e.stun = Math.max(e.stun, 0.6); magicCircle(scene, ground(e.pos.clone()).setY(heightAt(e.pos.x, e.pos.z) + 0.07), false, MOONC, 1.2, 0.9); } }
  if (c(1.6)) W.mode = 'idle';
  if (c(1.75)) {
    const pts = [W.g.position.clone()], used = new Set();
    for (let i = 0; i < 3; i++) { const e = nearestE(pts[pts.length - 1], 16, used); if (!e) break; used.add(e); const prev = pts[pts.length - 1], d = e.pos.clone().sub(prev).setY(0).normalize(); pts.push(ground(e.pos.clone().addScaledVector(d, 1.4))); pts[pts.length - 1].e = e; }
    if (pts.length > 1) { const tot = 0.15 * (pts.length - 1); let gt = 0, hitI = 1; W.run = 1; W.air = true;
      tick(tot, (dt2, k) => { const f = k * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), u = f - i, p = pts[i].clone().lerp(pts[i + 1], u);
        W.g.lookAt(pts[i + 1].x, W.g.position.y, pts[i + 1].z); W.g.position.copy(p); W.g.position.y += 0.15; gt -= dt2; if (gt <= 0) { gt = 0.03; ghost(W.g, 0x7fb8ff, 0.4); }
        burst(GL, p.clone().setY(p.y + 0.8), R.spirit, 3, { speed: 1, life: 0.5, size: [0.25, 0.05] });
        while (hitI < pts.length && f >= hitI - 0.4) { const e = pts[hitI].e; if (e && e.alive) { const cc = coreOf(e); slashMark(cc, 0.7, 0x9fd8ff, 1.2); slashMark(cc, -0.7, 0x9fd8ff, 1.2); dmg(e, 16, 0x9fd8ff, { from: pts[hitI - 1], push: 6 }); G.hitstop = Math.max(G.hitstop, 0.035); G.shake = Math.max(G.shake, 0.2); } hitI++; } },
      () => { W.run = 0; W.air = false; for (let i = 1; i < pts.length; i++) beam(pts[i - 1].clone().setY(pts[i - 1].y + 0.8), pts[i].clone().setY(pts[i].y + 0.8), 0x9fd8ff, 0.35, 0.5); }); }
  }
  if (c(2.65)) moonfang(nearestE(W.g.position, 14));
  if (c(3.55)) moonfang(nearestE(W.g.position, 14));
  if (c(4.45)) {
    const tgE = densest(W.g.position, 18), tgt = tgE ? ground(tgE.pos.clone()) : ground(player.pos.clone().addScaledVector(fwdOf(), 7)), top = tgt.clone().setY(tgt.y + 6.5), a = W.g.position.clone();
    W.mode = 'jump'; W.air = true;
    addFx(0.38, (k) => { W.g.position.lerpVectors(a, top, easeOut(k)); W.flip = -k * TAU * 1.5; if (Math.random() < 0.7) ghost(W.g, 0x9fd8ff, 0.3); }, () => {
      W.flip = 0; W.g.visible = false; flash(top, 0xffffff, 2.4, 0.2);
      const grp = new THREE.Group(), o = new THREE.Mesh(crescentGeo(2.2, 0.9, 0.3 * Math.PI, 1.4 * Math.PI), glowMat(0x9fd8ff, 0.9, THREE.DoubleSide)), i2 = new THREE.Mesh(crescentGeo(2.1, 0.45, 0.3 * Math.PI, 1.4 * Math.PI), glowMat(0xffffff, 1, THREE.DoubleSide));
      grp.add(o, i2); grp.position.copy(top); scene.add(grp); let spin = 0; const imp = tgt.clone().setY(tgt.y + 0.6);
      addFx(0.55, (k, dt2) => { spin += dt2 * 14; grp.quaternion.copy(camera.quaternion); grp.rotateZ(spin); const e = k < 0.35 ? 0 : (k - 0.35) / 0.65; grp.position.lerpVectors(top, imp, e * e); grp.scale.setScalar(lerp(0.4, 1.3, easeOut(Math.min(1, k * 3)))); burst(GL, grp.position, R.spirit, 8, { speed: 3, life: 0.5, size: [0.4, 0.05], radius: 1.2 }); },
        () => { scene.remove(grp); bigBoom(imp, { R1: R.spirit, c: 0x9fd8ff, sky: 0x4a6aa0, rock: 0x4a5470 }, 0.9); for (const e of near(imp, 5)) dmg(e, 38, MOONC, { from: imp, push: 8, heavy: true, up: 7 }); });
    });
  }
  if (c(5.6)) { const s = ground(player.pos.clone().addScaledVector(rightOf(), 1.7)); converge(s.clone().setY(s.y + 0.9), R.spirit, 60, 1.5, 0.35, 0.2);
    after(0.35, () => { W.g.visible = true; W.air = false; W.g.position.copy(s); W.g.lookAt(s.x + fwdOf().x, s.y, s.z + fwdOf().z); W.mode = 'bow'; flash(s.clone().setY(s.y + 1), MOONC, 1.5); }); }
  if (c(6.5)) { const p = W.g.position.clone(); for (let i = 0; i < 80; i++) { const q = p.clone().add(new V(rnd(-0.7, 0.7), rnd(0.3, 1.6), rnd(-0.9, 0.9))), v = MOON_DIR.clone().multiplyScalar(rnd(6, 12)); sp(GL, q.x, q.y, q.z, v.x, v.y, v.z, R.spirit, 1.6, 0.2, 0.08, 1, 0, 0.2); } W.g.visible = false; W.active = false; }
}
function wolfStart() {
  W.active = true; W.t0 = 0; W.mode = 'idle'; W.run = 0; W.air = false; W.g.scale.setScalar(0.01);
  const p = ground(player.pos.clone().addScaledVector(rightOf(), 1.7));
  magicCircle(scene, p.clone().setY(p.y + 0.07), false, MOONC, 1.4, 1.7); beam(p.clone().setY(p.y + 30), p, MOONC, 3, 1.3); constellation(p, 18, 0x9fd8ff, 0.75);
  after(0.72, () => { W.g.visible = true; W.g.position.copy(p); W.g.lookAt(p.x + fwdOf().x, p.y, p.z + fwdOf().z); addFx(0.25, (k) => W.g.scale.setScalar(1.4 * easeOut(k) + 0.01)); flash(p.clone().setY(p.y + 1), 0xffffff, 2, 0.2); burst(GL, p.clone().setY(p.y + 0.9), R.spirit, 80, { speed: 5, up: 1, life: 0.8, size: [0.25, 0.04] }); shock(p, MOONC, 3.5); });
}

// ================= DRAGON =================
function buildDragon() {
  const D = { segs: [], hist: [], active: false, t: 0 }, red = toon(0xb3202f, { emissive: 0x3a0508, emissiveIntensity: 0.4 }), belly = toon(0xe8c070, { emissive: 0x5a3a10, emissiveIntensity: 0.3 }), gold = toon(0xe0b050, { emissive: 0x6a4010, emissiveIntensity: 0.35 }), horn = toon(0xeee6d0), tooth = basic(0xfff8e8), N = 34;
  for (let i = 0; i < N; i++) {
    const k = i / N, r = 0.48 * (k < 0.12 ? lerp(0.8, 1, k / 0.12) : 1 - ((k - 0.12) / 0.88) * 0.8), g = new THREE.Group();
    const m = new THREE.Mesh(GEO.sph, red); m.scale.set(r, r * 0.92, r * 1.7); const o = new THREE.Mesh(GEO.sph, OUTLINE); o.scale.set(r * 1.07, r, r * 1.78); const b = new THREE.Mesh(GEO.sph, belly); b.scale.set(r * 0.82, r * 0.5, r * 1.5); b.position.y = -r * 0.42; g.add(o, m, b);
    const f = new THREE.Mesh(new THREE.ConeGeometry(r * 0.3, r * 1.3, 5), gold); f.position.set(0, r * 0.95, 0); f.rotation.x = -0.7; g.add(f);
    if (i === 6 || i === 21) for (const s of [1, -1]) { const lg = new THREE.Group(); lg.position.set(s * r * 0.85, -r * 0.3, 0); g.add(lg); mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.14, r * 1.3, 6), red, lg, s * r * 0.3, -r * 0.45, 0, { rot: [0.4, 0, s * 0.6], ol: 1.1 }); for (let c = -1; c <= 1; c++) mesh(new THREE.ConeGeometry(r * 0.06, r * 0.4, 4), horn, lg, s * r * 0.7 + c * r * 0.12, -r * 1.05, r * 0.25, { rot: [1.2, 0, 0] }); }
    if (i === N - 1) for (let c = -1; c <= 1; c++) mesh(new THREE.ConeGeometry(0.12, 0.75, 4), gold, g, c * 0.16, 0, -0.45, { rot: [-Math.PI / 2, c * 0.45, 0], ol: 1.08 });
    g.visible = false; scene.add(g); D.segs.push(g);
  }
  const head = new THREE.Group(); scene.add(head); head.visible = false; const hs = new THREE.Group(); hs.scale.setScalar(1.25); head.add(hs);
  mesh(new THREE.BoxGeometry(0.6, 0.45, 0.7), red, hs, 0, 0, 0, { ol: 1.06 }); mesh(new THREE.BoxGeometry(0.46, 0.28, 0.62), red, hs, 0, -0.03, 0.6, { ol: 1.07 }); mesh(new THREE.BoxGeometry(0.3, 0.22, 0.16), red, hs, 0, 0, 0.94, { ol: 1.08 });
  for (const s of [1, -1]) {
    mesh(new THREE.BoxGeometry(0.22, 0.08, 0.3), gold, hs, s * 0.2, 0.25, 0.22, { rot: [0.25, 0, s * 0.2], ol: 1.08 }); mesh(new THREE.BoxGeometry(0.13, 0.05, 0.03), basic(0xffe066), hs, s * 0.24, 0.12, 0.36, { rot: [0, s * 0.35, -s * 0.25] }); mesh(GEO.sph, glowMat(0xffb040, 0.5), hs, s * 0.24, 0.12, 0.37, { scale: [0.1, 0.06, 0.04] });
    mesh(GEO.sph, basic(0x200608), hs, s * 0.08, 0.06, 1.02, { scale: [0.035, 0.03, 0.02] }); for (let j = 0; j < 4; j++) mesh(new THREE.ConeGeometry(0.025, 0.11, 4), tooth, hs, s * 0.17, -0.19, 0.42 + j * 0.15, { rot: [Math.PI, 0, 0] });
    const hg = new THREE.Group(); hg.position.set(s * 0.2, 0.25, -0.25); hs.add(hg); mesh(new THREE.ConeGeometry(0.08, 1.25, 6), horn, hg, 0, 0, 0, { rot: [-1.1, 0, -s * 0.25], ol: 1.08 }); mesh(new THREE.ConeGeometry(0.05, 0.5, 5), horn, hg, s * 0.1, 0.25, -0.3, { rot: [-0.4, 0, -s * 0.6], ol: 1.1 });
    for (let j = 0; j < 4; j++) mesh(new THREE.ConeGeometry(0.06, 0.5 - j * 0.05, 5), gold, hs, s * 0.32, 0.05 - j * 0.08, -0.1 - j * 0.12, { rot: [-1.7, 0, -s * 0.5], ol: 1.1 });
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V(s * 0.2, -0.05, 0.95), new V(s * 0.6, -0.12, 0.95), new V(s * 1.0, -0.35, 0.5), new V(s * 1.25, -0.7, 0)]), 20, 0.022, 5, false), gold, hs);
  }
  const jaw = new THREE.Group(); jaw.position.set(0, -0.2, 0.25); hs.add(jaw); mesh(new THREE.BoxGeometry(0.42, 0.12, 0.75), belly, jaw, 0, -0.04, 0.35, { ol: 1.08 });
  for (const s of [1, -1]) for (let j = 0; j < 3; j++) mesh(new THREE.ConeGeometry(0.022, 0.09, 4), tooth, jaw, s * 0.15, 0.06, 0.45 + j * 0.15);
  for (let j = 0; j < 3; j++) mesh(new THREE.ConeGeometry(0.05, 0.35, 5), gold, jaw, (j - 1) * 0.1, -0.15, 0.15, { rot: [2.6, 0, 0], ol: 1.1 });
  D.mouth = mesh(GEO.sph, glowMat(0xff8a3a, 0), hs, 0, -0.12, 0.7, { scale: [0.25, 0.15, 0.35] }); D.head = head; D.jaw = jaw; return D;
}
const DR = buildDragon();
function dpos(t, out) {
  const C = DR.center, Rv = DR.right, Fv = DR.fwd;
  if (t < 3.0) { const s = t / 3.0, th = Math.PI + s * 2.2 * Math.PI; out.copy(C).addScaledVector(Rv, Math.cos(th) * 5.8).addScaledVector(Fv, Math.sin(th) * 4.4); out.y = C.y + Math.sin(s * Math.PI * 3) * 0.8 - 1.4 * Math.sin(clamp((s - 0.38) / 0.3, 0, 1) * Math.PI); return out; }
  if (t < 3.9) { const st = dpos(2.999, new V()), u = (t - 3.0) / 0.9, rel = st.clone().sub(C), th = Math.atan2(rel.dot(Fv), rel.dot(Rv)) + u * 2.2 * Math.PI, r = lerp(5, 2.2, u); out.copy(C).addScaledVector(Rv, Math.cos(th) * r).addScaledVector(Fv, Math.sin(th) * r * 0.8); out.y = lerp(st.y, C.y + 6, easeInOut(u)); return out; }
  if (t < 4.75) { const p = dpos(3.899, new V()), x = t - 3.9; out.copy(p).addScaledVector(Rv, Math.cos(x * 4) * 0.8 - 0.8).addScaledVector(Fv, Math.sin(x * 4) * 0.8); out.y = p.y + Math.sin(x * 3) * 0.2; return out; }
  const p = dpos(4.749, new V()), x = t - 4.75; out.copy(p).addScaledVector(Rv, x * 7).addScaledVector(Fv, -x * 5); out.y = p.y + x * x * 8 + x * 2; return out;
}
function dragonUpdate(dt) {
  const d = DR; if (!d.active) return; const pt = d.t; d.t += dt; const c = (x) => pt < x && d.t >= x;
  const hp = dpos(d.t, new V()), nx = dpos(d.t + 0.03, new V()); d.head.visible = true; d.head.position.copy(hp);
  const charging = d.t > 3.9 && d.t < 4.75; if (charging) d.head.lookAt(d.focus2 || hp); else if (nx.distanceToSquared(hp) > 1e-6) d.head.lookAt(nx);
  d.hist.push({ t: d.t, p: hp.clone() }); if (d.hist.length > 900) d.hist.shift();
  let last = hp; d.segs.forEach((g, i) => { const tt = d.t - (i + 1) * 0.052; if (tt < 0) { g.visible = false; return; } let j = d.hist.length - 1; while (j > 0 && d.hist[j].t > tt) j--; g.visible = true; g.position.copy(d.hist[j].p); g.lookAt(last); g.rotation.z += Math.sin(d.t * 3 + i * 0.4) * 0.1; last = g.position; });
  const tail = d.segs[d.segs.length - 1]; if (tail.visible && Math.random() < 0.7) sp(GL, tail.position.x, tail.position.y, tail.position.z, rnd(-0.5, 0.5), rnd(0, 1), rnd(-0.5, 0.5), R.fire, 0.5, 0.3, 0.05, 1, -1, 1);
  const breath = d.t > 1.15 && d.t < 1.95; d.jaw.rotation.x = lerp(d.jaw.rotation.x, breath || charging || (d.t > 0.3 && d.t < 0.6) ? 0.6 : 0.05, Math.min(1, dt * 10)); d.mouth.material.opacity = lerp(d.mouth.material.opacity, breath || charging ? 0.7 : 0, Math.min(1, dt * 10));
  if (c(0.35)) { const n = camera.getWorldDirection(new V()).negate(); ringFacing(d.head.position, n, 0xff6a2a, 3.5, 0.45); ringFacing(d.head.position, n, 0xffffff, 2, 0.3); G.shake = Math.max(G.shake, 0.35); G.skyFlash = 0.8; G.skyCol.set(0x8a2a2a); }
  if (c(1.15)) { const e = densest(d.center, 18); d.focus = e ? e.pos.clone() : ground(d.center.clone().addScaledVector(d.fwd, 3)); }
  if (breath) {
    const u = (d.t - 1.15) / 0.8, tp = d.focus.clone().addScaledVector(d.right, lerp(-2.8, 2.8, u)).addScaledVector(d.fwd, Math.sin(u * Math.PI) * 0.6); ground(tp);
    const mouth = d.head.localToWorld(new V(0, -0.15, 1.2)), dir = tp.clone().sub(mouth).normalize();
    for (let i = 0; i < 12; i++) { const s = rnd(13, 18); sp(GL, mouth.x, mouth.y, mouth.z, dir.x * s + rnd(-1.3, 1.3), dir.y * s + rnd(-1, 1), dir.z * s + rnd(-1.3, 1.3), R.fire, rnd(0.35, 0.55), rnd(0.2, 0.35), rnd(1.2, 1.9), 0.9, -1, 1.2); }
    if (Math.random() < 0.6) sp(SM, tp.x, tp.y + 0.4, tp.z, 0, 1.4, 0, R.smoke, 1.4, 0.6, 2.2, 0.4, -0.3, 1);
    fxLight.position.copy(tp).setY(tp.y + 1); fxLight.color.set(FIRE); fxLight.intensity = 27; d.ft = (d.ft || 0) - dt;
    if (d.ft <= 0) { d.ft = 0.12; groundFire(tp.clone(), 1.8); decal(tp, 0x050203, 0.9, 3, 0.5); }
    for (const e of near(tp, 1.2)) if (!d.hitSet.has(e)) { d.hitSet.add(e); dmg(e, 22, FIRE, { from: d.head.position, push: 3 }); applyStatus(e, 'burn', 3); G.shake = Math.max(G.shake, 0.2); }
  }
  if (c(3.9)) { const e = densest(d.center, 22); d.focus2 = e ? e.pos.clone().setY(e.pos.y + 0.6) : ground(d.center.clone().addScaledVector(d.fwd, 4)).setY(heightAt(d.center.x, d.center.z) + 0.6); }
  if (charging) {
    const mouth = d.head.localToWorld(new V(0, -0.1, 1.6)), k = (d.t - 3.9) / 0.85;
    if (!d.fb) { d.fb = new THREE.Group(); d.fb.add(new THREE.Mesh(GEO.sph, basic(0xfff1a8)), new THREE.Mesh(GEO.sph, glowMat(0xff6a2a, 0.55))); scene.add(d.fb); }
    d.fb.position.copy(mouth); d.fb.children[0].scale.setScalar(0.1 + k * 0.6); d.fb.children[1].scale.setScalar(0.3 + k * 1.4 + Math.sin(d.t * 40) * 0.05);
    converge(mouth, R.fire, 6, 2.5, 0.3, 0.3); G.skyFlash = Math.max(G.skyFlash, 0.5 * k); G.skyCol.set(0x8a3a2a); fxLight.position.copy(mouth); fxLight.color.set(FIRE); fxLight.intensity = 18 + k * 30; G.shake = Math.max(G.shake, 0.04 + k * 0.1);
  }
  if (c(4.75) && d.fb) {
    const fb = d.fb; d.fb = null; const a = fb.position.clone(), tgt = d.focus2.clone(); scene.remove(fb);
    const g = new THREE.Group(); g.add(new THREE.Mesh(GEO.sph, basic(0xfff1a8)), new THREE.Mesh(GEO.sph, glowMat(0xff6a2a, 0.55))); g.children[0].scale.setScalar(0.7); g.children[1].scale.setScalar(1.7);
    proj(g, a, tgt, 0.38, 0, (p) => { for (let i = 0; i < 14; i++) sp(GL, p.x + rnd(-0.5, 0.5), p.y + rnd(-0.5, 0.5), p.z + rnd(-0.5, 0.5), rnd(-1, 1), rnd(0, 2), rnd(-1, 1), R.fire, rnd(0.4, 0.7), rnd(0.6, 0.9), 0.2, 1, -1, 1); sp(SM, p.x, p.y, p.z, 0, 0.5, 0, R.smoke, 1.6, 0.8, 2.4, 0.5, -0.2, 1); },
      () => { bigBoom(tgt, { R1: R.fire, c: FIRE, sky: 0xb05a2a, rock: 0x3a2a26 }); for (let i = 0; i < 6; i++) { const a2 = i / 6 * TAU; groundFire(ground(tgt.clone().add(new V(Math.cos(a2) * 2.5, 0, Math.sin(a2) * 2.5))), 2.5); }
        for (const e of near(tgt, 5.5)) { dmg(e, 44, FIRE, { from: tgt, push: 8, heavy: true, up: 8 }); applyStatus(e, 'burn', 3); } }, (t) => t * t);
  }
  if (d.t > 5.7) { d.active = false; d.head.visible = false; d.segs.forEach((g) => { if (g.visible) burst(GL, g.position, R.fire, 8, { speed: 2, life: 0.7, size: [0.4, 0.05] }); g.visible = false; }); }
}
function dragonStart() {
  const f = fwdOf(), r = rightOf(); DR.fwd = f; DR.right = r; DR.center = player.pos.clone().addScaledVector(f, 3); DR.center.y = player.pos.y + 3.4;
  const portal = DR.center.clone().addScaledVector(r, -5.8), g = new THREE.Group(); g.position.copy(portal); g.rotation.y = Math.atan2(r.x, r.z); scene.add(g);
  magicCircle(g, new V(), true, 0xff6a2a, 4.6, 3.8); magicCircle(g, new V(0, 0, 0.05), true, 0xffd060, 4.6, 2.7);
  const disc = new THREE.Mesh(GEO.disc, new THREE.MeshBasicMaterial({ color: 0x0a0410, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide })); g.add(disc);
  addFx(4.6, (k) => { disc.scale.setScalar(2.3 * easeOut(Math.min(1, k * 5)) * (k > 0.85 ? (1 - k) / 0.15 : 1) + 0.001); for (let i = 0; i < 5; i++) { const a = Math.random() * TAU, p = g.localToWorld(new V(Math.cos(a) * 2.4, Math.sin(a) * 2.4, 0)); sp(GL, p.x, p.y, p.z, rnd(-0.5, 0.5), rnd(-0.5, 0.5), rnd(-0.5, 0.5), R.fire, 0.5, 0.35, 0.05, 1, 0, 1); } }, () => scene.remove(g));
  G.skyCol.set(0x5a2a2a); G.skyFlash = 0.4;
  after(0.7, () => { DR.t = 0; DR.hist = []; DR.active = true; DR.hitSet = new Set(); if (DR.fb) { scene.remove(DR.fb); DR.fb = null; } });
}

// ================= PHANTOM KNIGHT =================
function buildKnight() {
  const root = new THREE.Group(); scene.add(root); root.visible = false; const mover = new THREE.Group(); root.add(mover); const g = new THREE.Group(); g.scale.setScalar(2.3); mover.add(g); const mats = [];
  const M = (c, e, ei) => { const m = toon(c, { emissive: e == null ? 0x2a4aff : e, emissiveIntensity: ei == null ? 0.45 : ei }); mats.push(m); return m; };
  const OLk = new THREE.MeshBasicMaterial({ color: 0x07060c, side: THREE.BackSide, transparent: true }); mats.push(OLk);
  const mk = (geo, mat, p, x, y, z, o) => mesh(geo, mat, p, x, y, z, Object.assign({ ol: 1.06, olm: OLk }, o || {}));
  const ar = M(0x9fb8ff), ar2 = M(0x6f86d0, 0x2a3a9a), dk = M(0x2a3470, 0x141c50, 0.4), gd = M(0xffd27a, 0x8a5a10, 0.5), glw = basic(0x9ff3ff), gem = basic(0xffe08a), S = GEO.sph;
  const body = new THREE.Group(); g.add(body);
  for (const s of [1, -1]) { mk(new THREE.CylinderGeometry(0.11, 0.095, 0.42, 8), ar, body, s * 0.15, 0.68, 0); mk(S, gd, body, s * 0.15, 0.46, 0.06, { scale: [0.085, 0.085, 0.085] }); mk(new THREE.CylinderGeometry(0.1, 0.085, 0.4, 8), ar2, body, s * 0.15, 0.24, 0); mk(new THREE.BoxGeometry(0.17, 0.1, 0.3), dk, body, s * 0.15, 0.04, 0.05); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 4; mk(new THREE.BoxGeometry(0.24, 0.3, 0.04), ar2, body, Math.sin(a) * 0.31, 0.8, Math.cos(a) * 0.31, { rot: [0, a, 0] }); }
  mesh(new THREE.TorusGeometry(0.29, 0.035, 6, 24), gd, body, 0, 0.97, 0, { rot: [Math.PI / 2, 0, 0] });
  const torso = new THREE.Group(); torso.position.y = 1.02; body.add(torso); mk(new THREE.CylinderGeometry(0.31, 0.25, 0.62, 10), ar, torso, 0, 0.3, 0); mk(new THREE.BoxGeometry(0.46, 0.36, 0.12), ar2, torso, 0, 0.38, 0.22, { rot: [-0.08, 0, 0] });
  mesh(new THREE.OctahedronGeometry(0.07, 0), gem, torso, 0, 0.4, 0.3); mesh(S, glowMat(0xffe08a, 0.4), torso, 0, 0.4, 0.3, { scale: [0.14, 0.14, 0.14] }); mk(new THREE.TorusGeometry(0.27, 0.03, 6, 20), ar2, torso, 0, 0.08, 0, { rot: [Math.PI / 2, 0, 0] }); mk(new THREE.CylinderGeometry(0.16, 0.2, 0.1, 10), ar2, torso, 0, 0.66, 0);
  for (const s of [1, -1]) { for (let i = 0; i < 3; i++) mk(new THREE.SphereGeometry(0.22 - i * 0.03, 14, 10, 0, TAU, 0, Math.PI / 2), i % 2 ? ar2 : ar, torso, s * (0.4 + i * 0.04), 0.62 - i * 0.08, 0, { rot: [0, 0, -s * (0.25 + i * 0.15)] }); mesh(new THREE.TorusGeometry(0.2, 0.018, 6, 20), gd, torso, s * 0.4, 0.6, 0, { rot: [Math.PI / 2, 0, s * 0.25] }); }
  const head = new THREE.Group(); head.position.y = 0.84; torso.add(head); mk(new THREE.CylinderGeometry(0.15, 0.17, 0.32, 10), ar, head, 0, 0, 0); mk(new THREE.BoxGeometry(0.28, 0.22, 0.08), ar2, head, 0, -0.02, 0.14);
  for (const s of [1, -1]) mesh(new THREE.BoxGeometry(0.09, 0.025, 0.02), glw, head, s * 0.06, 0.03, 0.185, { rot: [0, 0, s * 0.15] });
  mk(new THREE.BoxGeometry(0.04, 0.26, 0.32), gd, head, 0, 0.25, -0.02); for (const s of [1, -1]) mk(new THREE.ConeGeometry(0.045, 0.3, 5), gd, head, s * 0.17, 0.12, -0.02, { rot: [0, 0, -s * 1.0] });
  const plume = new THREE.Object3D(); plume.position.set(0, 0.4, -0.05); head.add(plume);
  const capes = []; for (let i = 0; i < 5; i++) { const p = new THREE.Group(); p.position.set((i - 2) * 0.13, 0.62, -0.27); torso.add(p); const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 1.5 - Math.abs(i - 2) * 0.15), M(0x2a3470, 0x141c50, 0.35)); pl.material.side = THREE.DoubleSide; pl.position.y = -0.72 + Math.abs(i - 2) * 0.07; p.add(pl); capes.push(p); }
  const arm = (s) => { const sh = new THREE.Group(); sh.position.set(s * 0.43, 0.52, 0); torso.add(sh); mk(new THREE.CylinderGeometry(0.085, 0.075, 0.36, 8), ar2, sh, 0, -0.18, 0); mk(S, gd, sh, 0, -0.38, 0, { scale: [0.075, 0.075, 0.075] }); mk(new THREE.CylinderGeometry(0.085, 0.07, 0.36, 8), ar, sh, 0, -0.58, 0); mk(new THREE.BoxGeometry(0.13, 0.14, 0.12), ar2, sh, 0, -0.82, 0.01); const hand = new THREE.Object3D(); hand.position.y = -0.86; sh.add(hand); return { sh, hand }; };
  const AR = arm(-1), AL = arm(1); const sword = new THREE.Group(); AR.hand.add(sword);
  mk(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), dk, sword, 0, 0.06, 0); mesh(new THREE.OctahedronGeometry(0.06, 0), gem, sword, 0, 0.3, 0); for (const s of [1, -1]) mk(new THREE.ConeGeometry(0.05, 0.32, 5), gd, sword, s * 0.18, -0.16, 0, { rot: [0, 0, s * 1.2] }); mk(new THREE.BoxGeometry(0.16, 0.08, 0.12), gd, sword, 0, -0.16, 0);
  const blade = new THREE.Group(); blade.position.y = -0.2; sword.add(blade); mesh(new THREE.BoxGeometry(0.13, 2.1, 0.04), basic(0xdff6ff), blade, 0, -1.05, 0); mesh(new THREE.BoxGeometry(0.02, 1.9, 0.05), glw, blade, 0, -1.0, 0);
  const bAura = mesh(new THREE.BoxGeometry(0.32, 2.25, 0.12), glowMat(0x9ff3ff, 0.32), blade, 0, -1.08, 0); for (let i = 0; i < 5; i++) mesh(new THREE.BoxGeometry(0.06, 0.025, 0.06), gem, blade, 0, -0.35 - i * 0.33, 0);
  const wings = new THREE.Group(); wings.position.set(0, 0.55, -0.25); torso.add(wings); const wmats = [];
  for (const s of [1, -1]) { const w = new THREE.Group(); w.rotation.y = s * 0.35; wings.add(w); for (let i = 0; i < 8; i++) { const fg = new THREE.PlaneGeometry(0.16, 1.4 - i * 0.08).translate(0, 0.7 - i * 0.04, 0), mt = glowMat(i % 2 ? 0xfff1b0 : 0xffd27a, 0.7, THREE.DoubleSide); wmats.push(mt); const f = new THREE.Mesh(fg, mt); f.rotation.z = -s * (0.2 + i * 0.2); w.add(f); } }
  const aura = mesh(S, glowMat(0x7f9cff, 0.12), torso, 0, 0.3, 0, { scale: [0.8, 1.3, 0.7] });
  return { root, mover, g, body, torso, head, AR, AL, sword, blade, bAura, wings, wmats, capes, plume, mats, aura, active: false, t: 0, ribbon: makeRibbon(0x9ff3ff) };
}
const KN = buildKnight();
const KB = { y: 0, spin: 0, fwd: 0, tw: 0, ln: 0, rx: -0.5, rz: -0.1, lx: -0.3, lz: 0.1, sw: 0.3, kn: 0, swS: 1, wing: 0 }, PLANT = { rx: -0.7, lx: -0.7, sw: 0.7, kn: -0.3, ln: 0.2, rz: 0.1, lz: -0.1 }, S4 = 4 * Math.PI;
const KK = [[0, { y: 7, wing: 1, rx: -0.3, lx: -0.3, sw: -0.3 }], [0.5, Object.assign({ y: 0, wing: 1 }, PLANT), 'in'], [0.8, PLANT], [0.95, { rx: -1.5, rz: -1.2, sw: -0.1, lx: -0.8, lz: 0.8, kn: -0.15 }], [1.65, { spin: S4, rx: -1.5, rz: -1.2, sw: -0.1, lx: -0.8, lz: 0.8, kn: -0.15 }, 'linear'],
  [1.8, { spin: S4, rx: -0.3, rz: 0, sw: -1.0, lx: -0.6, ln: -0.1, kn: -0.2 }], [1.98, { spin: S4, fwd: 2.4, rx: -1.5, rz: 0, sw: -0.05, lx: -0.6, ln: 0.25, kn: -0.25 }, 'snap'], [2.3, { spin: S4, fwd: 2.4, rx: -1.5, rz: 0, sw: -0.05, lx: -0.6, ln: 0.25, kn: -0.25 }],
  [2.75, { spin: S4, fwd: 2.4, rx: -3.05, rz: 0, sw: 0, lx: -3.05, ln: -0.3, swS: 1.9, wing: 1 }], [3.25, { spin: S4, fwd: 2.4, rx: -3.05, rz: 0, sw: 0, lx: -3.05, ln: -0.3, swS: 1.9, wing: 1 }], [3.4, { spin: S4, fwd: 2.4, rx: -0.9, sw: -0.6, lx: -0.9, ln: 0.55, kn: -0.45, swS: 1.9, wing: 1 }, 'snap'],
  [3.95, { spin: S4, fwd: 2.4, rx: -0.9, sw: -0.6, lx: -0.9, ln: 0.55, kn: -0.45, swS: 1.9, wing: 1 }], [4.5, { spin: S4, fwd: 2.4, rx: -0.6, sw: 0.5, lx: -0.6, ln: 0.2, kn: -0.5, swS: 1, wing: 0.6 }], [5.5, { spin: S4, fwd: 2.4, y: 0.8, rx: -0.6, sw: 0.5, lx: -0.6, ln: 0.2, kn: -0.5, wing: 0.3 }]];
function knightUpdate(dt) {
  const K = KN; if (!K.root.visible) { K.ribbon.update(false); return; }
  const pt = K.t; K.t += dt; const tt = K.t, p = evalK(KK, tt, KB);
  K.capes.forEach((c, i) => (c.rotation.x = 0.15 + Math.sin(tt * 4 + i * 0.9) * 0.12)); const pl = K.plume.getWorldPosition(new V()); sp(GL, pl.x, pl.y, pl.z, rnd(-0.3, 0.3), rnd(1, 2), rnd(-0.3, 0.3), R.spirit, 0.5, 0.35, 0.05, 1, -1, 1);
  K.g.position.y = p.y; K.body.position.y = p.kn; K.mover.position.z = p.fwd; K.mover.rotation.y = p.spin; K.torso.rotation.set(p.ln, p.tw, 0); K.AR.sh.rotation.set(p.rx, 0, p.rz); K.AL.sh.rotation.set(p.lx, 0, p.lz);
  K.sword.rotation.x = p.sw; K.blade.scale.set(1, p.swS, 1); K.bAura.material.opacity = 0.32 + (p.swS - 1) * 0.5; K.wings.scale.setScalar(Math.max(0.001, p.wing)); K.wmats.forEach((m) => (m.opacity = 0.7 * p.wing));
  K.root.updateMatrixWorld(true); const c = (x) => pt < x && tt >= x, gp = K.mover.getWorldPosition(new V()); ground(gp);
  const on = (tt > 0.95 && tt < 1.7) || (tt > 1.85 && tt < 2.05) || (tt > 3.3 && tt < 3.5); K.ribbon.update(on, K.sword.localToWorld(new V(0, -0.4, 0)), K.sword.localToWorld(new V(0, -0.2 - 2.2 * p.swS, 0)));
  if (tt < 0.5 && Math.random() < 0.8) sp(GL, gp.x + rnd(-1.5, 1.5), gp.y + rnd(2, 7), gp.z + rnd(-1.5, 1.5), 0, -2, 0, R.gold, 0.8, 0.25, 0.05, 1, 0, 1);
  if (c(0.5)) { shock(gp, GOLD, 5); cracks(gp, GOLD, 10, 2.2); burst(SM, gp, R.dust, 30, { speed: 6, up: 0.6, life: 1.2, size: [0.5, 1.8], alpha: 0.5, flat: true }); flash(gp.clone().setY(gp.y + 1.5), 0xffffff, 2.5); glowAt(gp.clone().setY(gp.y + 2), GOLD, 14, 0.6); G.shake = Math.max(G.shake, 0.5); G.hitstop = Math.max(G.hitstop, 0.07); for (const e of near(gp, 3.5)) dmg(e, 14, GOLD, { from: gp, push: 6 }); }
  if (c(1.15) || c(1.5)) { for (const e of near(gp, 5.2)) { slashMark(coreOf(e), 0.05, 0x9ff3ff, 1.5); dmg(e, 16, 0x9ff3ff, { from: gp, push: 5 }); } G.hitstop = Math.max(G.hitstop, 0.05); G.shake = Math.max(G.shake, 0.3); }
  if (tt > 0.95 && tt < 1.7 && Math.random() < 0.8) { const a = Math.random() * TAU; sp(GL, gp.x + Math.cos(a) * 2, gp.y + 0.2, gp.z + Math.sin(a) * 2, -Math.sin(a) * 6, rnd(0.5, 1.5), Math.cos(a) * 6, R.spirit, 0.4, 0.3, 0.05, 0.8, 0, 1); }
  const fw = gp.clone().sub(K.root.position).setY(0); if (fw.lengthSq() < 0.01) fw.set(Math.sin(K.root.rotation.y), 0, Math.cos(K.root.rotation.y)); fw.normalize();
  if (c(1.98)) { const tp = K.sword.localToWorld(new V(0, -2.4, 0)), dir = tp.clone().sub(K.sword.localToWorld(new V(0, -0.4, 0))).normalize(); beam(tp, tp.clone().addScaledVector(dir, 9), 0xbff8ff, 2, 0.45); ringFacing(tp, dir, 0x9ff3ff, 2, 0.3);
    for (const e of live()) { const dx = e.pos.x - gp.x, dz = e.pos.z - gp.z, al = dx * fw.x + dz * fw.z, lat = Math.abs(dx * fw.z - dz * fw.x); if (al > 0 && al < 11 && lat < 1.4 + e.radius) dmg(e, 30, 0x9ff3ff, { dir: fw, push: 7 }); } G.hitstop = Math.max(G.hitstop, 0.08); G.shake = Math.max(G.shake, 0.4); }
  if (tt > 2.75 && tt < 3.35) { const tp = K.sword.localToWorld(new V(0, -0.2 - 2.2 * p.swS, 0)); converge(tp, R.gold, 3, 2, 0.3, 0.3); if (c(2.8)) beam(tp, tp.clone().setY(tp.y + 30), GOLD, 3, 0.6); G.skyFlash = Math.max(G.skyFlash, 0.4); G.skyCol.set(0x8a7a40); }
  if (c(3.4)) { for (let d = 1; d < 10; d++) after(d * 0.045, () => { const q = ground(gp.clone().addScaledVector(fw, d)); beam(q, q.clone().setY(q.y + 9), GOLD, 1.6 - d * 0.08, 0.6); shock(q, GOLD, 1.8, 0.4); burst(GL, q.clone().setY(q.y + 0.3), R.gold, 10, { speed: 4, up: 3, life: 0.6, size: [0.2, 0.05] }); });
    const ip = ground(gp.clone().addScaledVector(fw, 3.4)).add(new V(0, 0.6, 0)); bigBoom(ip, { R1: R.gold, c: GOLD, sky: 0x8a7a40, rock: 0x4a4552 }, 0.8);
    for (const e of live()) { const dx = e.pos.x - gp.x, dz = e.pos.z - gp.z, al = dx * fw.x + dz * fw.z, lat = Math.abs(dx * fw.z - dz * fw.x); if ((al > 0 && al < 10 && lat < 1.6 + e.radius) || e.pos.distanceTo(ip) < 4 + e.radius) dmg(e, 48, GOLD, { from: gp, push: 7, heavy: true, up: 7 }); } }
  if (tt > 4.4) { const k = clamp((tt - 4.4) / 1.0, 0, 1); K.mats.forEach((m) => { m.transparent = true; m.opacity = 1 - k; }); K.aura.material.opacity = 0.12 * (1 - k); for (let i = 0; i < 4; i++) sp(GL, gp.x + rnd(-1, 1), gp.y + rnd(0.5, 5), gp.z + rnd(-1, 1), 0, rnd(1, 3), 0, R.gold, 0.9, 0.15, 0.03, 1, 0, 1); }
  if (tt > 5.5) { K.root.visible = false; K.active = false; }
}
function knightStart() {
  const K = KN, p = ground(player.pos.clone().addScaledVector(rightOf(), -1.9)); K.t = 0; K.active = true; K.root.visible = true; K.mats.forEach((m) => { m.opacity = 1; m.transparent = false; }); K.mats[K.mats.length - 1].transparent = true; K.aura.material.opacity = 0.12;
  K.root.position.copy(p); const e = densest(p, 18) || nearestE(p, 18); const tg = e ? e.pos : p.clone().addScaledVector(fwdOf(), 5); K.root.lookAt(tg.x, p.y, tg.z);
  beam(p.clone().setY(p.y + 25), p, GOLD, 5, 1.0); magicCircle(scene, p.clone().setY(p.y + 0.07), false, GOLD, 3.5, 2.6);
}

// ================= ELEMENTAL TITAN =================
const TPAL = { Earth: { rock: 0x7a7068, rock2: 0x5e564c, core: 0xffc04a, acc: 0x5f8a45, R: REARTH, eI: 0, sky: 0x8a7040 }, Fire: { rock: 0x3a2a26, rock2: 0x2a1e1c, core: 0xff6a2a, acc: 0xff8a3a, R: R.fire, eI: 0.5, sky: 0xb05a2a },
  Frost: { rock: 0xcff0ff, rock2: 0x9fd0f0, core: 0x7fe7ff, acc: 0xffffff, R: R.ice, eI: 0.2, sky: 0x5a8ab0 }, Crystal: { rock: 0x5a3fa0, rock2: 0x45307c, core: 0xff7ae0, acc: 0xb48aff, R: R.mag, eI: 0.5, sky: 0x8a3a8a } };
const EL_TO_TITAN = { fire: 'Fire', frost: 'Frost', water: 'Frost', earth: 'Earth', nature: 'Earth', wind: 'Earth', storm: 'Crystal', void: 'Crystal', light: 'Crystal', crystal: 'Crystal' };
let TI = null;
function buildTitan(el) {
  if (TI) scene.remove(TI.g); const P = TPAL[el], g = new THREE.Group(); scene.add(g); g.visible = false;
  const st = toon(P.rock), st2 = toon(P.rock2), acc = toon(P.acc, { emissive: P.acc, emissiveIntensity: P.eI }), coreM = basic(P.core), seam = glowMat(P.core, 0.9), rk = (r) => new THREE.IcosahedronGeometry(r, 0);
  const body = new THREE.Group(); g.add(body);
  for (const s of [1, -1]) { mesh(rk(0.45), st2, body, s * 0.5, 0.18, 0.12, { scale: [1.15, 0.5, 1.4], ol: 1.05 }); mesh(rk(0.5), st, body, s * 0.48, 0.65, 0, { ol: 1.04 }); mesh(rk(0.47), st2, body, s * 0.46, 1.25, 0, { ol: 1.04 }); mesh(new THREE.BoxGeometry(0.04, 0.4, 0.04), seam, body, s * 0.47, 0.95, 0.42); }
  mesh(rk(0.62), st2, body, 0, 1.7, 0, { scale: [1.45, 0.7, 1.05], ol: 1.03 });
  const torso = new THREE.Group(); torso.position.y = 2.45; body.add(torso); mesh(rk(0.95), st, torso, 0, 0, 0, { scale: [1.2, 1, 0.95], ol: 1.03 });
  [[0.55, 0.35, 0.6, 0.6], [-0.6, 0.25, 0.6, -0.5], [0.5, -0.4, 0.62, -0.4], [-0.45, -0.45, 0.6, 0.5], [0, 0.75, 0.4, 0]].forEach(([x, y, z, r]) => mesh(rk(0.32), st2, torso, x, y, z, { rot: [r, r, 0], ol: 1.06 }));
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; mesh(new THREE.BoxGeometry(0.05, 0.5, 0.03), seam, torso, Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.82, { rot: [0, 0, a + Math.PI / 2] }); }
  mesh(GEO.sph, coreM, torso, 0, 0, 0.82, { scale: [0.28, 0.28, 0.28] }); const cg = mesh(GEO.sph, glowMat(P.core, 0.45), torso, 0, 0, 0.85, { scale: [0.6, 0.6, 0.6] }); const rings = [0, 1].map((i) => mesh(new THREE.TorusGeometry(0.42 + i * 0.12, 0.025, 6, 32), coreM, torso, 0, 0, 0.85));
  for (const s of [1, -1]) { mesh(rk(0.6), st2, torso, s * 1.1, 0.55, 0, { ol: 1.04 }); for (let i = 0; i < 3; i++) mesh(new THREE.ConeGeometry(0.16, 0.75 - i * 0.15, 5), acc, torso, s * (1.0 + i * 0.25), 1.05 - i * 0.12, -0.1 + i * 0.15, { rot: [0, 0, -s * (0.3 + i * 0.25)], ol: 1.07 }); }
  const head = new THREE.Group(); head.position.set(0, 1.1, 0.2); torso.add(head); mesh(rk(0.42), st, head, 0, 0, 0, { scale: [1, 1.15, 0.9], ol: 1.05 }); mesh(new THREE.BoxGeometry(0.68, 0.15, 0.22), st2, head, 0, 0.14, 0.3, { rot: [0.25, 0, 0], ol: 1.06 });
  for (const s of [1, -1]) { mesh(new THREE.BoxGeometry(0.12, 0.045, 0.02), coreM, head, s * 0.14, 0.01, 0.4, { rot: [0, 0, s * 0.15] }); mesh(GEO.sph, glowMat(P.core, 0.5), head, s * 0.14, 0.01, 0.41, { scale: [0.12, 0.06, 0.04] }); }
  for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.4; mesh(new THREE.ConeGeometry(0.08, 0.5 - Math.abs(i - 2) * 0.08, 5), acc, head, Math.sin(a) * 0.35, 0.42, Math.cos(a) * 0.1 - 0.05, { rot: [0, 0, -a * 0.8], ol: 1.08 }); }
  const arm = (s) => { const p = new THREE.Group(); p.position.set(s * 1.3, 0.45, 0); torso.add(p); mesh(rk(0.44), st, p, 0, -0.35, 0, { ol: 1.05 }); mesh(rk(0.46), st2, p, 0, -1.0, 0.05, { ol: 1.05 }); mesh(new THREE.BoxGeometry(0.04, 0.35, 0.04), seam, p, s * 0.1, -0.68, 0.38);
    const f = new THREE.Group(); f.position.y = -1.75; p.add(f); mesh(rk(0.56), st, f, 0, 0, 0, { ol: 1.04 }); for (let i = 0; i < 3; i++) mesh(rk(0.25), st2, f, (i - 1) * 0.27, -0.22, 0.38, { ol: 1.07 }); for (let i = 0; i < 3; i++) mesh(new THREE.ConeGeometry(0.1, 0.38, 5), acc, f, (i - 1) * 0.27, 0.05, 0.5, { rot: [Math.PI / 2, 0, 0], ol: 1.08 }); return { p, f }; };
  const AL = arm(1), AR = arm(-1); const orbit = new THREE.Group(); orbit.position.y = 0.6; torso.add(orbit);
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; mesh(rk(0.17), i % 2 ? acc : st2, orbit, Math.cos(a) * 1.7, Math.sin(i * 2.1) * 0.35, Math.sin(a) * 1.1, { ol: 1.1 }); }
  const light = new THREE.PointLight(P.core, 9, 9, 2); light.position.set(0, 0, 1.4); torso.add(light);
  g.scale.setScalar(1.3); TI = { g, body, torso, head, AL, AR, cg, rings, orbit, light, P, el, t: 0, active: false, shadow: null };
}
const TB = { y: 0, aLx: -0.3, aRx: -0.3, aLz: 0.25, aRz: -0.25, ln: 0.15, hd: 0 };
const TK = [[0, { y: -7.5 }], [1.3, { y: 0 }], [1.55, { aLx: -2.4, aRx: -2.4, aLz: 0.8, aRz: -0.8, ln: -0.25, hd: -0.5 }], [2.05, { aLx: -2.4, aRx: -2.4, aLz: 0.8, aRz: -0.8, ln: -0.25, hd: -0.5 }], [2.35, { y: 0.2, aLx: -3.0, aRx: -3.0, aLz: 0.1, aRz: -0.1, ln: -0.3, hd: -0.2 }],
  [2.5, { y: -0.6, aLx: -1.05, aRx: -1.05, aLz: 0.05, aRz: -0.05, ln: 0.65, hd: 0.2 }, 'snap'], [2.9, { y: -0.6, aLx: -1.05, aRx: -1.05, aLz: 0.05, aRz: -0.05, ln: 0.65, hd: 0.2 }], [3.25, { y: -1.0, ln: 0.95, aRx: -0.6, aRz: -0.05, aLx: -0.5, aLz: 0.3, hd: 0.3 }],
  [3.7, { y: 0.1, ln: -0.25, aLx: -3.05, aRx: -3.05, aLz: 0.12, aRz: -0.12, hd: -0.3 }], [4.0, { y: 0.1, ln: -0.3, aLx: -3.05, aRx: -3.05, aLz: 0.12, aRz: -0.12, hd: -0.3 }], [4.15, { y: -0.3, ln: 0.5, aLx: -1.2, aRx: -1.2, aLz: 0.1, aRz: -0.1, hd: 0.1 }, 'snap'], [4.7, { y: -0.3, ln: 0.5, aLx: -1.2, aRx: -1.2, aLz: 0.1, aRz: -0.1, hd: 0.1 }], [6.0, { y: -8, ln: 0.3 }, 'in']];
const SPK = new THREE.ConeGeometry(0.24, 1.5, 6).translate(0, 0.75, 0), CRYS = new THREE.OctahedronGeometry(0.3, 0).scale(0.8, 3.2, 0.8).translate(0, 0.75, 0);
function elemSpike(x, z, el, s, delay, hold) {
  const P = TPAL[el], gy = heightAt(x, z), mt = toon(el === 'Frost' ? 0xbfefff : el === 'Crystal' ? 0xb48aff : P.rock, { emissive: el === 'Fire' ? 0xff4a1a : el === 'Crystal' ? 0x6a3ad0 : el === 'Frost' ? 0x2a7fb0 : 0x000000, emissiveIntensity: el === 'Earth' ? 0 : 0.5 });
  const m = mesh(el === 'Crystal' ? CRYS : SPK, mt, scene, x, gy - 0.05, z, { rot: [rnd(-0.25, 0.25), rnd(0, 3), rnd(-0.25, 0.25)], ol: 1.08 }); m.scale.set(s, 0.01, s); let done = false; const tot = delay + hold + 0.4;
  addFx(tot, (k) => { const t = k * tot - delay; let sy = 0.01; if (t > 0) { if (!done) { done = true; burst(SM, new V(x, gy + 0.1, z), R.dust, 3, { speed: 2, up: 1, life: 0.7, size: [0.2, 0.7], alpha: 0.4 }); if (el === 'Fire') groundFire(new V(x, gy, z), hold); } sy = t < 0.1 ? easeOut(t / 0.1) : t < hold ? 1 : Math.max(0.01, 1 - (t - hold) / 0.3); } m.scale.set(s, s * sy, s); }, () => scene.remove(m));
}
function makeChunk(el) {
  const P = TPAL[el], g = new THREE.Group();
  if (el === 'Crystal') { for (let i = 0; i < 5; i++) mesh(new THREE.OctahedronGeometry(0.5, 0), toon(0xb48aff, { emissive: 0x6a3ad0, emissiveIntensity: 0.6 }), g, Math.cos(i * 1.3) * 0.4, i ? 0.2 : 0, Math.sin(i * 1.3) * 0.4, { scale: [0.8, 2.4 - i * 0.25, 0.8], rot: [Math.cos(i) * 0.5, 0, Math.sin(i) * 0.5], ol: 1.06 }); }
  else if (el === 'Frost') mesh(new THREE.OctahedronGeometry(1.1, 0), toon(0xcff6ff, { emissive: 0x2a7fb0, emissiveIntensity: 0.45 }), g, 0, 0, 0, { scale: [1.1, 1.5, 1], ol: 1.05 });
  else { mesh(new THREE.IcosahedronGeometry(1.2, 0), toon(P.rock, { emissive: el === 'Fire' ? 0xff4a1a : 0x000000, emissiveIntensity: el === 'Fire' ? 0.6 : 0 }), g, 0, 0, 0, { ol: 1.05 }); if (el === 'Earth') mesh(new THREE.SphereGeometry(1.05, 12, 8, 0, TAU, 0, Math.PI / 2.5), toon(0x5f8a45), g, 0, 0.25, 0, { ol: 1.04 }); }
  mesh(GEO.sph, glowMat(P.core, 0.3), g, 0, 0, 0, { scale: [1.8, 1.8, 1.8] }); return g;
}
function titanUpdate(dt) {
  const T = TI; if (!T || !T.g.visible) return; const pt = T.t; T.t += dt; const tt = T.t, Rm = T.P.R;
  T.orbit.rotation.y += dt * 0.8; T.rings[0].rotation.x += dt * 2; T.rings[1].rotation.y += dt * 2.6;
  const p = evalK(TK, tt, TB); T.body.position.y = p.y; T.torso.rotation.x = p.ln; T.head.rotation.x = p.hd; T.AL.p.rotation.set(p.aLx, 0, p.aLz); T.AR.p.rotation.set(p.aRx, 0, p.aRz);
  T.cg.scale.setScalar(0.6 + Math.sin(tt * 6) * 0.05 + (tt > 1.5 && tt < 2.1 ? 0.5 : 0)); T.light.intensity = 9 + (tt > 1.5 && tt < 2.1 ? 20 : 0);
  const c = (x) => pt < x && tt >= x, TP = T.g.position, tp = T.torso.getWorldPosition(new V());
  if (Math.random() < 0.7) { const a = Math.random() * TAU, q = tp.clone().add(new V(Math.cos(a) * 2, rnd(-1, 2.5), Math.sin(a) * 1.5)); if (T.el === 'Fire') sp(GL, q.x, q.y, q.z, 0, rnd(1, 2), 0, R.fire, 0.6, 0.4, 0.05, 0.9, -1, 1); else if (T.el === 'Frost') sp(GL, q.x, q.y, q.z, rnd(-0.3, 0.3), -0.4, rnd(-0.3, 0.3), R.ice, 1.2, 0.12, 0.12, 1, 0.5, 1); else if (T.el === 'Crystal') sp(GL, q.x, q.y, q.z, 0, 0.4, 0, R.mag, 0.8, 0.14, 0.03, 1, 0, 1); else sp(SM, q.x, q.y, q.z, 0, -1, 0, R.dust, 1, 0.3, 0.6, 0.3, 2, 1); }
  if (tt < 1.35) { G.shake = Math.max(G.shake, 0.14); if (Math.random() < 0.8) { const a = Math.random() * TAU, r = rnd(0.5, 3.5); sp(SM, TP.x + Math.cos(a) * r, TP.y + 0.2, TP.z + Math.sin(a) * r, 0, rnd(1, 3), 0, R.dust, 1.4, 0.6, 2.2, 0.5, -0.5, 1); } }
  if (c(0.15)) for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; elemSpike(TP.x + Math.cos(a) * 3.5, TP.z + Math.sin(a) * 3.5, T.el, 1.2, i * 0.03, 1.0); }
  if (c(1.55)) { const hp = T.head.getWorldPosition(new V()), n = camera.getWorldDirection(new V()).negate(); for (let i = 0; i < 3; i++) after(i * 0.12, () => ringFacing(hp, n, T.P.core, 4 + i * 2, 0.45)); shock(TP, T.P.core, 9, 0.7); glowAt(hp, T.P.core, 16, 0.8); G.skyFlash = 0.8; G.skyCol.set(T.P.sky); G.shake = Math.max(G.shake, 0.45); burst(GL, tp, Rm, 80, { speed: 7, life: 0.9, size: [0.3, 1.0] }); for (const e of near(TP, 12)) e.stun = Math.max(e.stun, 0.7); }
  if (c(2.5)) {
    const ip = ground(T.g.localToWorld(new V(0, 0, 2.6))); shock(ip, T.P.core, 7); shock(ip, 0xffffff, 4, 0.3); cracks(ip, T.P.core, 12, 2.6); burst(SM, ip, R.dust, 40, { speed: 9, up: 0.6, life: 1.5, size: [0.7, 2.4], alpha: 0.55, flat: true }); flash(ip.clone().setY(ip.y + 0.8), T.P.core, 3, 0.3); glowAt(ip.clone().setY(ip.y + 1.5), T.P.core, 18, 0.7); debris(ip, 8, T.P.rock); G.shake = Math.max(G.shake, 0.7); G.hitstop = Math.max(G.hitstop, 0.12);
    for (const e of near(ip, 16)) { const dir = e.pos.clone().sub(ip).setY(0), len = dir.length(); dir.normalize(); for (let d = 0.8; d < len + 0.6; d += 0.5) { const q = ip.clone().addScaledVector(dir, d); elemSpike(q.x + rnd(-0.2, 0.2), q.z + rnd(-0.2, 0.2), T.el, lerp(0.6, 1.4, d / Math.max(1, len)), d * 0.05, 0.8); }
      after(len * 0.05 + 0.05, () => { if (!e.alive) return; dmg(e, 30, T.P.core, { from: ip, push: 3, up: 6 }); if (T.el === 'Fire') applyStatus(e, 'burn', 3); if (T.el === 'Frost') applyStatus(e, 'freeze', 3); }); }
  }
  if (c(3.2)) { const gp = ground(T.g.localToWorld(new V(0, 0, 2.4))); T.chunk = makeChunk(T.el); T.chunk.position.copy(gp).setY(gp.y - 1); scene.add(T.chunk); cracks(gp, T.P.core, 10, 2); burst(SM, gp, R.dust, 30, { speed: 6, up: 2, life: 1.2, size: [0.5, 1.8], alpha: 0.5 }); debris(gp, 8, T.P.rock); G.shake = Math.max(G.shake, 0.4); }
  if (T.chunk && tt > 3.2 && tt < 4.12) { const a = T.AL.f.getWorldPosition(new V()), b = T.AR.f.getWorldPosition(new V()), m = a.add(b).multiplyScalar(0.5); m.y += tt > 3.5 ? 1.2 : 0.3; T.chunk.position.lerp(m, tt < 3.35 ? 0.15 : 0.5); T.chunk.rotation.y += dt * 0.8; if (tt > 3.7) converge(T.chunk.position, Rm, 4, 2.5, 0.3, 0.3); }
  if (c(4.12) && T.chunk) {
    const ch = T.chunk; T.chunk = null; const a = ch.position.clone(), e0 = densest(TP, 26), tgt = e0 ? e0.pos.clone().setY(e0.pos.y + 0.6) : ground(T.g.localToWorld(new V(0, 0, 10))).add(new V(0, 0.6, 0)); scene.remove(ch);
    proj(ch, a, tgt, 0.55, 3, (q, k, dt2) => { ch.rotation.x += dt2 * 4; burst(GL, q, Rm, 6, { speed: 2, life: 0.5, size: [0.4, 0.1], radius: 0.8 }); },
      () => { bigBoom(tgt, { R1: Rm, c: T.P.core, sky: T.P.sky, rock: T.P.rock }); if (T.el === 'Fire') for (let i = 0; i < 6; i++) { const a2 = i / 6 * TAU; groundFire(ground(tgt.clone().add(new V(Math.cos(a2) * 2.5, 0, Math.sin(a2) * 2.5))), 2.5); } else for (let i = 0; i < 14; i++) { const a2 = i / 14 * TAU; elemSpike(tgt.x + Math.cos(a2) * 3, tgt.z + Math.sin(a2) * 3, T.el, 1.3, 0.1 + i * 0.01, 1.2); }
        for (const e of near(tgt, 6)) { dmg(e, 48, T.P.core, { from: tgt, push: 8, heavy: true, up: 8 }); if (T.el === 'Fire') applyStatus(e, 'burn', 3); if (T.el === 'Frost') applyStatus(e, 'freeze', 3); } });
  }
  if (tt > 4.8 && Math.random() < 0.7) { const a = Math.random() * TAU, r = rnd(0.5, 3); sp(SM, TP.x + Math.cos(a) * r, TP.y + 0.2, TP.z + Math.sin(a) * r, 0, rnd(1, 2.5), 0, R.dust, 1.2, 0.6, 1.8, 0.45, -0.4, 1); G.shake = Math.max(G.shake, 0.08); }
  if (tt > 6.0) { T.g.visible = false; T.active = false; }
}
function titanStart() {
  const el = EL_TO_TITAN[slots.a] || 'Earth'; if (!TI || TI.el !== el) buildTitan(el); const T = TI; T.t = 0; T.active = true; T.g.visible = true; if (T.chunk) { scene.remove(T.chunk); T.chunk = null; }
  const e = densest(player.pos, 24), dir = e ? e.pos.clone().sub(player.pos).setY(0).normalize() : fwdOf(); const pos = ground(player.pos.clone().addScaledVector(dir, -5.5));
  T.g.position.copy(pos); T.g.rotation.y = Math.atan2(dir.x, dir.z); cracks(pos, T.P.core, 12, 3.4); decal(pos, T.P.core, 3.2, 2.5, 0.45, true);
}

// ================= Summoning =================
const { P0, X } = POSES;
const CALL = { hipY: -0.12, spX: 0.15, spY: -0.3, lSx: -0.9, lSz: 0.75, lE: -0.1, lWx: -0.6, rSx: 0.2, rSz: -0.4, rE: -0.3, lTx: -0.3, lK: 0.3, rTx: 0.25, rK: 0.3, hdY: 0.4 };
const PCALL = { hipY: -0.1, spY: 0.5, spX: 0.05, lSx: -1.6, lSy: -0.9, lSz: 0, lE: -0.05, lWx: -0.3, rSx: 0.2, rSz: -0.4, rE: -0.3, lTx: -0.3, lK: 0.3, rTx: 0.3, rK: 0.3, hdY: -0.7 };
const THUP = { up: 0.05, spX: -0.2, rSx: -3.05, rSz: -0.1, rE: 0, rWx: 0, lSx: -0.3, lSz: 0.5, lE: -0.5, hdX: -0.35, lTx: -0.2, lK: 0.15, rTx: 0.25, rK: 0.15 };
const KNEEL = { hipY: -0.46, spX: 0.6, lSx: -0.65, lSz: 0.15, lE: -0.1, lWx: -0.4, rSx: 0.3, rSz: -0.6, rE: -0.3, rWx: -0.3, lTx: -1.25, lK: 1.6, rTx: 0.25, rK: 1.75, hdX: 0.2 };
export const SUMMONS = {
  wolf: { name: 'Moon Wolf', cd: 45, pose: CALL, start: wolfStart, busy: () => W.active },
  dragon: { name: 'Dragon', cd: 75, pose: PCALL, start: dragonStart, busy: () => DR.active },
  knight: { name: 'Phantom Knight', cd: 60, pose: THUP, start: knightStart, busy: () => KN.root.visible },
  titan: { name: 'Elemental Titan', cd: 90, pose: KNEEL, start: titanStart, busy: () => !!(TI && TI.g.visible) },
};
const scd = { wolf: 0, dragon: 0, knight: 0, titan: 0 };
export function summon(key) {
  const S = SUMMONS[key]; if (!S) return;
  if (scd[key] > 0 || S.busy()) { popNumber(player.pos.clone().setY(player.pos.y + 2.3), `${S.name} not ready`, 'info'); return; }
  const def = { dur: 1.3, cancelAt: 0.55, track: prep([[0, {}], [0.3, S.pose], [0.9, S.pose], [1.3, {}]]), ev: [[0.25, () => { S.start(); G.toast(S.name, 1.2); }]] };
  if (playAction(def, 20)) scd[key] = S.cd;
}
export function summonHud() { return Object.keys(SUMMONS).map((k) => ({ key: k, name: SUMMONS[k].name, cd: scd[k] / SUMMONS[k].cd, busy: SUMMONS[k].busy() })); }
export function updateSummons(dt) { for (const k in scd) scd[k] = Math.max(0, scd[k] - dt); wolfUpdate(dt); dragonUpdate(dt); knightUpdate(dt); titanUpdate(dt); }
