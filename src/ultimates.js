import { THREE, V, TAU, lerp, easeOut, easeInOut, rnd, G, scene, camera, toon, basic, glowMat, mesh, GEO, OUTLINE, MOON_DIR } from './core.js';
import { GL, SM, R, sp, burst, converge, addFx, tick, after, fxLight, shock, cracks, magicCircle, proj, groundFire, bigBoom } from './fx.js';
import { heightAt } from './world.js';
import { hero } from './hero.js';
import { hurtEnemy } from './enemies.js';
import { registerFusion, applyStatus } from './spells.js';
import { densest } from './summons.js';

const RV = [0xffffff, 0xe0c8ff, 0x9a5cff, 0x4a1a8a, 0x14081f].map((h) => new THREE.Color(h));
const live = () => G.enemies.filter((e) => e.alive && e.spawnT <= 0);
const near = (p, r) => live().filter((e) => Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < r + e.radius);
const skyPoint = (d) => camera.position.clone().addScaledVector(MOON_DIR, d);
function slam(p, r, d, col, extra) { let n = 0; for (const e of near(p, r)) { const dx = e.pos.x - p.x, dz = e.pos.z - p.z, l = Math.hypot(dx, dz) || 1; hurtEnemy(e, d, { kind: 'spell', dir: { x: dx / l, z: dz / l }, push: 9, heavy: true, up: 9, color: col }); extra && extra(e); n++; } if (n) G.addCombo(n); }
const nofog = (c, op, side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side, fog: false });

// ================= ★ ECLIPSE (Void + Light) =================
function eclipse(c) {
  const fe = densest(c.pt, 22), focus = (fe ? fe.pos : c.pt).clone(); focus.y = heightAt(focus.x, focus.z);
  const orb = new THREE.Group(), core = new THREE.Mesh(GEO.sph, new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })), rim = new THREE.Mesh(GEO.sph, nofog(0x9a5cff, 0.35)), acc = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.9, 64), nofog(0x9a5cff, 0.75, THREE.DoubleSide));
  orb.add(core, rim, acc); scene.add(orb);
  const start = hero.lArm.hand.getWorldPosition(new V()).add(new V(0, 0.6, 0)); let t = 0, r = 0.25, spin = 1, corona = null, ast = null, launched = false;
  magicCircle(scene, focus.clone().setY(focus.y + 0.07), false, 0x9a5cff, 5.2, 4);
  const setOrb = () => { core.scale.setScalar(r); rim.scale.setScalar(r * 1.14); acc.quaternion.copy(camera.quaternion); acc.rotateX(1.15); acc.rotateZ(G.time * 2 * spin); acc.scale.setScalar(r); };
  tick(5.0, (dt) => {
    t += dt; const S = skyPoint(318);
    if (t < 1.4) { const e = easeInOut(t / 1.4); orb.position.lerpVectors(start, S, e); r = lerp(0.25, 19.5, e * e * e); if (Math.random() < 0.8) sp(GL, orb.position.x, orb.position.y, orb.position.z, 0, -1, 0, Math.random() < 0.5 ? RV : R.gold, 0.6, 0.3 + r * 0.05, 0.05, 1, 0, 1); }
    else if (t < 3.6) orb.position.copy(S);
    if (t >= 1.4 && !corona) {
      G.darkT = 1; G.shake = Math.max(G.shake, 0.15); corona = new THREE.Group();
      corona.add(new THREE.Mesh(new THREE.RingGeometry(1.0, 1.45, 64), nofog(0xffc060, 0, THREE.DoubleSide)), new THREE.Mesh(new THREE.RingGeometry(1.0, 2.6, 64), nofog(0xfff1b0, 0, THREE.DoubleSide)));
      const rays = new THREE.Group(); for (let i = 0; i < 18; i++) { const pg = new THREE.PlaneGeometry(1, 0.05).translate(0.5, 0, 0), m = new THREE.Mesh(pg, nofog(0xffc060, 0, THREE.DoubleSide)); m.rotation.z = i / 18 * TAU; m.position.set(Math.cos(i / 18 * TAU) * 1.1, Math.sin(i / 18 * TAU) * 1.1, 0); m.scale.set(rnd(1.5, 3.2), 1, 1); rays.add(m); }
      corona.add(rays); scene.add(corona);
    }
    if (corona) {
      corona.position.copy(skyPoint(316)); corona.quaternion.copy(camera.quaternion); corona.scale.setScalar(Math.max(0.01, r) * (1 + Math.sin(G.time * 8) * 0.04)); corona.children[2].rotation.z += dt * 0.4;
      const fade = t < 1.9 ? (t - 1.4) / 0.5 : t < 3.2 ? 1 : Math.max(0, 1 - (t - 3.2) / 0.6);
      corona.children[0].material.opacity = fade; corona.children[1].material.opacity = 0.3 * fade; corona.children[2].children.forEach((m) => (m.material.opacity = 0.8 * fade));
    }
    if (t > 2.0 && t < 3.2) {
      spin = 1 + (t - 2.0) * 6; const vd = camera.getWorldDirection(new V());
      for (let i = 0; i < 6; i++) { const u = new V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), p = S.clone().addScaledVector(u, rnd(35, 70)), v = S.clone().sub(p).multiplyScalar(1.1).add(new V().crossVectors(u, vd).multiplyScalar(30)); sp(GL, p.x, p.y, p.z, v.x, v.y, v.z, Math.random() < 0.6 ? R.gold : RV, 0.85, 4, 1, 1, 0, 0); }
      for (let i = 0; i < 4; i++) { const a = Math.random() * TAU, rr = rnd(0.5, 8), p = new V(focus.x + Math.cos(a) * rr, 0, focus.z + Math.sin(a) * rr); p.y = heightAt(p.x, p.z) + 0.1; const v = S.clone().sub(p).normalize().multiplyScalar(14); sp(GL, p.x, p.y, p.z, v.x, v.y, v.z, Math.random() < 0.5 ? R.gold : RV, 2.4, 0.22, 0.1, 1, 0, 0); }
      for (const e of near(focus, 9)) { e.vy = Math.max(e.vy, 2.5); const dx = focus.x - e.pos.x, dz = focus.z - e.pos.z; e.vel.x += dx * dt * 0.8; e.vel.z += dz * dt * 0.8; }
      if (Math.random() < 0.12) { const a = Math.random() * TAU, rr = rnd(1, 7), p = new V(focus.x + Math.cos(a) * rr, 0, focus.z + Math.sin(a) * rr); p.y = heightAt(p.x, p.z) + 0.2;
        const rk = mesh(new THREE.DodecahedronGeometry(rnd(0.2, 0.45), 0), toon(0x4a4552), scene, p.x, p.y, p.z, { ol: 1.1 }), to = p.clone().add(S.clone().sub(p).normalize().multiplyScalar(30)); scene.remove(rk);
        proj(rk, p, to, 1.4, 0, (q, k) => { rk.scale.setScalar(1 - k * 0.8); rk.rotation.x += 0.1; }, null, (x) => x * x); }
      G.shake = Math.max(G.shake, 0.08 + (t - 2.0) * 0.08);
    }
    if (t >= 3.2 && !ast) {
      ast = new THREE.Group(); const cm = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), toon(0x2a1e2a, { emissive: 0xffa030, emissiveIntensity: 0, fog: false })), ol = new THREE.Mesh(cm.geometry, new THREE.MeshBasicMaterial({ color: 0x07060c, side: THREE.BackSide, fog: false }));
      ol.scale.setScalar(1.07); cm.add(ol); const s1 = new THREE.Mesh(GEO.sph, nofog(0xffc060, 0)), s2 = new THREE.Mesh(GEO.sph, nofog(0x9a5cff, 0)); s1.scale.setScalar(1.5); s2.scale.setScalar(1.9); ast.add(cm, s1, s2); ast.userData = { cm, s1, s2 }; scene.add(ast);
    }
    if (ast && !launched) {
      const k = Math.min(1, (t - 3.2) / 0.6); r = lerp(19.5, 0.01, easeInOut(k)); ast.position.copy(skyPoint(300)); ast.scale.setScalar(lerp(2, 15, easeOut(k)));
      ast.userData.cm.material.emissiveIntensity = 1.3 * k; ast.userData.s1.material.opacity = 0.4 * k; ast.userData.s2.material.opacity = 0.3 * k; ast.userData.cm.rotation.y += dt;
      for (let i = 0; i < 4; i++) { const u = new V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), p = ast.position.clone().addScaledVector(u, ast.scale.x * 1.4); sp(GL, p.x, p.y, p.z, u.x * 8, u.y * 8, u.z * 8, Math.random() < 0.55 ? R.gold : RV, 0.6, 5, 1, 1, 0, 1); }
      if (t >= 3.8) {
        launched = true; G.darkT = 0.75; const a = ast.position.clone(), s0 = ast.scale.x, tgt = focus.clone().setY(focus.y + 0.8); scene.remove(orb, corona); orb.visible = false;
        addFx(0.8, (k2, dt2) => { const e = k2 * k2; ast.position.lerpVectors(a, tgt, e); ast.scale.setScalar(lerp(s0, 1.8, e)); ast.userData.cm.rotation.x += dt2 * 5; const p = ast.position, sz = ast.scale.x;
          for (let i = 0; i < 16; i++) sp(GL, p.x + rnd(-0.6, 0.6) * sz, p.y + rnd(-0.6, 0.6) * sz, p.z + rnd(-0.6, 0.6) * sz, rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), Math.random() < 0.6 ? R.gold : RV, rnd(0.5, 0.8), sz * 0.6, sz * 0.25, 1, 0, 1.5);
          for (let i = 0; i < 3; i++) sp(SM, p.x, p.y, p.z, rnd(-0.5, 0.5), 0.5, rnd(-0.5, 0.5), R.smoke, 1.8, sz * 0.5, sz * 1.5, 0.5, -0.2, 1); fxLight.position.copy(p); fxLight.color.set(0xffc060); fxLight.intensity = 40; },
        () => { scene.remove(ast); fxLight.intensity = 0; bigBoom(tgt, { R1: R.gold, c: 0xffc060, sky: 0x8a5ad0, rock: 0x3a2e3a }, 1.3); after(0.05, () => shock(focus, 0x9a5cff, 13, 1.0)); cracks(focus, 0x9a5cff, 12, 4); slam(focus, 8, 70, 0xffc060); G.darkT = 0; });
      }
    }
    if (orb.visible) setOrb();
  }, () => { if (!launched) { scene.remove(orb, corona, ast); G.darkT = 0; } });
}

// ================= ★ METEOR (Fire + Earth) =================
function meteor(c) {
  const fe = densest(c.pt, 20), focus = (fe ? fe.pos : c.pt).clone(); focus.y = heightAt(focus.x, focus.z); const tgt = focus.clone().setY(focus.y + 0.6);
  magicCircle(scene, focus.clone().setY(focus.y + 13), false, 0xff7a2e, 2.0, 5.5); magicCircle(scene, focus.clone().setY(focus.y + 12.8), false, 0xffc04a, 2.0, 3.8); magicCircle(scene, focus.clone().setY(focus.y + 0.07), false, 0xff3a2a, 1.8, 3);
  G.skyCol.set(0x7a3a2a); tick(1.4, (dt, k) => { G.skyFlash = Math.max(G.skyFlash, 0.5 * k); });
  after(0.6, () => {
    const a = focus.clone().add(new V(-10, 26, -18)), g = new THREE.Group(), cm = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 1), toon(0x3a2a26, { emissive: 0xff4a1a, emissiveIntensity: 0.7, fog: false })), ol = new THREE.Mesh(cm.geometry, new THREE.MeshBasicMaterial({ color: 0x07060c, side: THREE.BackSide, fog: false }));
    ol.scale.setScalar(1.07); cm.add(ol); const sh = new THREE.Mesh(GEO.sph, nofog(0xff6a2a, 0.5)); sh.scale.setScalar(2); g.add(cm, sh);
    proj(g, a, tgt, 0.9, 0, (p, k, dt) => { cm.rotation.x += dt * 4; cm.rotation.y += dt * 3;
      for (let i = 0; i < 18; i++) sp(GL, p.x + rnd(-0.8, 0.8), p.y + rnd(-0.8, 0.8), p.z + rnd(-0.8, 0.8), rnd(-1.5, 1.5), rnd(0, 2.5), rnd(-1.5, 1.5), R.fire, rnd(0.5, 0.8), rnd(0.8, 1.2), rnd(0.2, 0.6), 1, -1, 1);
      for (let i = 0; i < 4; i++) sp(SM, p.x, p.y, p.z, rnd(-0.5, 0.5), 0.6, rnd(-0.5, 0.5), R.smoke, 2.2, 0.9, 3, 0.55, -0.2, 1); sp(GL, p.x, p.y, p.z, rnd(-4, 4), rnd(-2, 4), rnd(-4, 4), R.ember, 1, 0.1, 0.04, 1, 6, 1); fxLight.position.copy(p); fxLight.color.set(0xff7a2e); fxLight.intensity = 30; },
    () => { fxLight.intensity = 0; bigBoom(tgt, { R1: R.fire, c: 0xff7a2e, sky: 0xb05a2a, rock: 0x3a2a26 }, 1.3); for (let i = 0; i < 8; i++) { const a2 = i / 8 * TAU, rr = rnd(2, 4.5), q = new V(focus.x + Math.cos(a2) * rr, 0, focus.z + Math.sin(a2) * rr); q.y = heightAt(q.x, q.z); groundFire(q, 3.2); }
      slam(focus, 7.5, 55, 0xff7a2e, (e) => applyStatus(e, 'burn', 3.5)); }, (t) => t * t);
  });
}

registerFusion('light+void', { name: '★ Eclipse', cost: 80, cd: 60, range: 22, fn: eclipse });
registerFusion('earth+fire', { name: '★ Meteor', cost: 70, cd: 45, range: 20, fn: meteor });
