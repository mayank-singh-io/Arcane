import { THREE, V, TAU, clamp, lerp, damp, angleDamp, easeOut, rnd, G, LOOK, scene, camera, toon, basic, glowMat, mesh, GEO } from './core.js';
import { GL, SM, R, sp, burst, converge, addFx, tick, after, flash, shock, ringFacing, decal, cracks, beam, proj, debris, bigBoom, magicCircle, popNumber } from './fx.js';
import { heightAt, colliders } from './world.js';
import { player } from './hero.js';
import { spawnEnemy, registerType, hurtEnemy, clearEnemies, updateWaves, enemies } from './enemies.js';

const MG = LOOK.magenta, CY = LOOK.cyan;
const ground = (p) => p.setY(heightAt(p.x, p.z));
function toP(e) { const p = player.pos, dx = p.x - e.pos.x, dz = p.z - e.pos.z, d = Math.hypot(dx, dz) || 1e-3; return { d, x: dx / d, z: dz / d }; }
function faceTo(e, P, k, dt) { e.facing = angleDamp(e.facing, Math.atan2(P.x, P.z), k, dt); }
function move(e, x, z, s, dt) { const l = Math.hypot(x, z) || 1; e.pos.x += x / l * s * dt; e.pos.z += z / l * s * dt; }
const playerIn = (p, r) => Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < r;
const hurtP = (src, d, o = {}) => G.hurtPlayer(src, d, o);
function warning(p, r, dur) {
  const y = heightAt(p.x, p.z), fill = mesh(GEO.flatDisc, glowMat(0xff3355, 0.25), scene, p.x, y + 0.06, p.z), ring = mesh(GEO.ring, glowMat(0xff3355, 0.85, THREE.DoubleSide), scene, p.x, y + 0.07, p.z, { rot: [-Math.PI / 2, 0, 0] });
  fill.renderOrder = ring.renderOrder = 1; ring.scale.setScalar(r);
  addFx(dur, (k) => { fill.scale.setScalar(r * k + 0.01); fill.material.opacity = 0.18 + 0.12 * Math.sin(k * 30); }, () => scene.remove(fill, ring));
}

// ================= CRYSTAL SENTINEL (elite) =================
function buildSentinel() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const A = toon(0x2a2238, { emissive: 0x000000 }), A2 = toon(0x3c3156, { emissive: 0x000000 }), cry = toon(0xb07bff, { emissive: 0x6a2ab0, emissiveIntensity: 0.6 }), vis = basic(MG);
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; mesh(new THREE.OctahedronGeometry(0.12, 0), cry, body, Math.cos(a) * 0.12, 0.5, Math.sin(a) * 0.12, { scale: [0.8, 2.2, 0.8], rot: [Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3], ol: 1.07 }); }
  mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.26, 8), A2, body, 0, 0.86, 0, { ol: 1.06 }); mesh(new THREE.OctahedronGeometry(0.48, 0), A, body, 0, 1.26, 0, { scale: [1, 0.85, 0.7], ol: 1.04 });
  mesh(new THREE.BoxGeometry(0.34, 0.06, 0.04), vis, body, 0, 1.06, 0.3, { rot: [0.4, 0, 0] });
  const coreMat = basic(MG), core = mesh(new THREE.OctahedronGeometry(0.11, 0), coreMat, body, 0, 1.3, 0.3), aura = mesh(GEO.sph, glowMat(MG, 0.25), body, 0, 1.3, 0.3, { scale: [0.22, 0.22, 0.22] });
  for (const s of [1, -1]) { mesh(new THREE.SphereGeometry(0.2, 16, 10, 0, TAU, 0, Math.PI / 2), A2, body, s * 0.5, 1.48, 0, { scale: [1.2, 0.9, 1.1], ol: 1.06 });
    [[0, 0.25, 0.5], [0.12, 0.18, 0.3], [-0.1, 0.16, 0.28]].forEach(([dx, dy, sc]) => mesh(new THREE.OctahedronGeometry(0.14, 0), cry, body, s * (0.52 + dx), 1.55 + dy, dx * 0.5, { scale: [sc * 2, sc * 5, sc * 2], rot: [0, 0, -s * 0.35], ol: 1.07 })); }
  mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.3, 6), A, body, 0, 1.8, 0, { ol: 1.06 }); mesh(new THREE.BoxGeometry(0.24, 0.045, 0.03), vis, body, 0, 1.82, 0.175);
  for (const s of [1, -1]) mesh(new THREE.OctahedronGeometry(0.06, 0), cry, body, s * 0.12, 2.02, -0.02, { scale: [0.7, 2.4, 0.7], rot: [0, 0, -s * 0.3], ol: 1.1 });
  const arms = [];
  for (const s of [1, -1]) { const a = new THREE.Group(); a.position.set(s * 0.78, 1.1, 0.05); body.add(a); mesh(new THREE.BoxGeometry(0.17, 0.34, 0.17), A2, a, 0, 0.18, 0, { rot: [0, 0, s * 0.2], ol: 1.07 });
    const fist = new THREE.Group(); fist.position.set(s * 0.04, -0.2, 0.05); a.add(fist); mesh(new THREE.BoxGeometry(0.26, 0.26, 0.28), A, fist, 0, 0, 0, { ol: 1.06 }); mesh(new THREE.BoxGeometry(0.27, 0.035, 0.29), vis, fist, 0, 0.06, 0); arms.push({ a, fist }); }
  return { root, body, arms, core, coreMat, aura, mats: [A, A2], eye: vis, coreH: 1.7 };
}
const shardsP = [];
function launchFist(e, i) {
  const f = e.arms[i].fist, a = f.getWorldPosition(new V()); f.visible = false;
  const g = new THREE.Group(); mesh(new THREE.BoxGeometry(0.34, 0.34, 0.36), toon(0x2a2238), g, 0, 0, 0, { ol: 1.06 }); mesh(GEO.sph, glowMat(MG, 0.4), g, 0, 0, 0, { scale: [0.45, 0.45, 0.45] }); g.position.copy(a); scene.add(g);
  const tgt = player.pos.clone().add(new V(0, 1.1, 0)), dir = tgt.clone().sub(a).normalize(), end = tgt.clone().addScaledVector(dir, 2.5); let hit = false;
  addFx(0.5, (k) => { g.position.lerpVectors(a, end, easeOut(k)); g.rotation.z += 0.4; sp(GL, g.position.x, g.position.y, g.position.z, 0, 0, 0, R.mag, 0.3, 0.4, 0.05, 1, 0, 0);
    if (!hit && g.position.distanceTo(player.pos.clone().add(new V(0, 1.1, 0))) < 1.2) { hit = true; hurtP(e, 14, { from: g.position.clone().sub(dir) }); } },
  () => { const back = g.position.clone(); addFx(0.4, (k) => { g.position.lerpVectors(back, f.getWorldPosition(new V()), k); }, () => { scene.remove(g); f.visible = true; }); });
}
function fireShard(e, i) {
  const a = new V(e.pos.x, e.pos.y + 2.3, e.pos.z).add(new V(Math.cos(i * 1.3) * 0.9, 0.3, Math.sin(i * 1.3) * 0.9)), g = new THREE.Group();
  mesh(new THREE.OctahedronGeometry(0.14, 0), toon(0xb07bff, { emissive: 0x6a2ab0, emissiveIntensity: 0.7 }), g, 0, 0, 0, { scale: [0.7, 0.7, 2.2], ol: 1.1 }); g.position.copy(a); scene.add(g);
  const vel = player.pos.clone().add(new V(0, 1.1, 0)).sub(a).normalize().multiplyScalar(10); shardsP.push({ g, vel, life: 3, owner: e, reflected: false });
}
function updateShards(dt) {
  for (let i = shardsP.length - 1; i >= 0; i--) {
    const s = shardsP[i], p = s.g.position; s.life -= dt;
    if (!s.reflected) s.vel.lerp(player.pos.clone().add(new V(0, 1.1, 0)).sub(p).normalize().multiplyScalar(10), Math.min(1, dt * 1.5));
    p.addScaledVector(s.vel, dt); s.g.lookAt(p.clone().add(s.vel)); sp(GL, p.x, p.y, p.z, 0, 0, 0, s.reflected ? R.cyan : R.mag, 0.3, 0.25, 0.03, 1, 0, 0);
    let done = s.life <= 0 || p.y < heightAt(p.x, p.z);
    if (!done && !s.reflected && p.distanceTo(player.pos.clone().add(new V(0, 1.1, 0))) < 0.9) {
      const r = hurtP(s.owner, 8, { from: p.clone().sub(s.vel) });
      if (r === 'parry' && s.owner.alive) { s.reflected = true; s.life = 2; s.vel = new V(s.owner.pos.x, s.owner.pos.y + s.owner.coreH, s.owner.pos.z).sub(p).normalize().multiplyScalar(18); popNumber(p.clone(), 'Reflected!', 'info'); } else if (r !== 'dodge') done = true;
    }
    if (!done && s.reflected && s.owner.alive && p.distanceTo(new V(s.owner.pos.x, s.owner.pos.y + s.owner.coreH, s.owner.pos.z)) < s.owner.radius + 0.6) { hurtEnemy(s.owner, 30, { kind: 'spell', dir: s.vel.clone().setY(0).normalize(), push: 2, heavy: true, color: CY }); G.addCombo(1); done = true; }
    if (done) { burst(GL, p, s.reflected ? R.cyan : R.mag, 12, { speed: 4, life: 0.4, size: [0.12, 0.03] }); scene.remove(s.g); shardsP.splice(i, 1); }
  }
}
function erupt(e, p) {
  const m = mesh(new THREE.OctahedronGeometry(0.6, 0), toon(0xb07bff, { emissive: 0x6a2ab0, emissiveIntensity: 0.6 }), scene, p.x, p.y, p.z, { scale: [0.8, 0.01, 0.8], ol: 1.06 });
  addFx(1.2, (k) => { const s = k < 0.1 ? k / 0.1 : k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25; m.scale.set(0.8, Math.max(0.01, 3.2 * s), 0.8); m.position.y = p.y + 1.6 * s; }, () => scene.remove(m));
  burst(GL, p, R.mag, 30, { speed: 6, up: 5, life: 0.6, size: [0.15, 0.04] }); shock(p, MG, 2.2); G.shake = Math.max(G.shake, 0.25);
  if (playerIn(p, 1.7)) hurtP(e, 20, { heavy: true, from: p });
}
function aiSentinel(e, dt) {
  const P = toP(e), t = e.t, c = (x) => t - dt < x && t >= x; e.atkCd = (e.atkCd ?? 2) - dt; e.n = e.n || 0;
  switch (e.state) {
    case 'idle': if (P.d < 26) { e.state = 'chase'; e.t = 0; } break;
    case 'chase': faceTo(e, P, 6, dt);
      if (P.d > 7) move(e, P.x, P.z, e.T.speed, dt); else if (P.d < 3.2) move(e, -P.x, -P.z, 1.6, dt); else move(e, -P.z * e.circleDir, P.x * e.circleDir, 1.3, dt);
      if (e.atkCd <= 0) { e.n++; e.t = 0; e.state = e.n % 3 === 0 ? 'erupt' : P.d < 4 ? 'smash' : (Math.random() < 0.5 ? 'fists' : 'shards'); } break;
    case 'smash': faceTo(e, P, 6, dt); e.tele = Math.min(1, t / 0.8); if (c(0.02)) warning(e.pos.clone(), 3.4, 0.78);
      if (c(0.8)) { e.tele = 0; shock(e.pos, MG, 4); cracks(e.pos, MG, 8, 1.8); burst(GL, e.pos.clone().setY(e.pos.y + 0.5), R.mag, 40, { speed: 7, up: 2, life: 0.6, size: [0.2, 0.6] }); G.shake = Math.max(G.shake, 0.45); if (P.d < 3.4) hurtP(e, 18, { heavy: true }); }
      if (t > 1.5) { e.state = 'recover'; e.t = 0; } break;
    case 'fists': faceTo(e, P, 8, dt); e.tele = Math.min(1, t / 0.6); if (c(0.6)) launchFist(e, 0); if (c(0.82)) launchFist(e, 1); if (t > 1.9) { e.tele = 0; e.state = 'recover'; e.t = 0; } break;
    case 'shards': faceTo(e, P, 8, dt); e.tele = Math.min(1, t / 0.5); for (let i = 0; i < 5; i++) if (c(0.5 + i * 0.12)) fireShard(e, i); if (t > 1.5) { e.tele = 0; e.state = 'recover'; e.t = 0; } break;
    case 'erupt': e.tele = 0.5; for (let i = 0; i < 3; i++) if (c(0.2 + i * 0.5)) { const p = ground(player.pos.clone()); warning(p, 1.7, 0.9); after(0.9, () => { if (e.alive) erupt(e, p); }); } if (t > 2.4) { e.tele = 0; e.state = 'recover'; e.t = 0; } break;
    case 'recover': if (t > 0.7) { e.state = 'chase'; e.t = 0; e.atkCd = rnd(1.3, 2.3); } break;
  }
}
function animSentinel(e, dt) {
  e.body.position.y = 0.2 + Math.sin(e.phase * 1.4) * 0.1; e.core.rotation.y += dt * 1.5;
  e.arms.forEach((a, i) => { a.a.position.y = 1.1 + Math.sin(e.phase * 1.4 + 0.6 + i * Math.PI) * 0.08; a.a.rotation.x = damp(a.a.rotation.x, e.state === 'smash' && e.t < 0.8 ? -2.2 : e.state === 'fists' && e.t < 0.6 ? -1.4 : 0, 10, dt); });
  const k = e.tele || 0; e.coreMat.color.setHex(k > 0 ? LOOK.ember : MG); e.aura.scale.setScalar(0.22 * (1 + k * 0.8 + Math.sin(e.phase * 4) * 0.08)); e.eye.color.setHex(k > 0.6 ? 0xffffff : MG);
}
registerType('sentinel', { hp: 480, speed: 2, radius: 1.1, mass: 6, shards: 60, scale: 1.3, build: buildSentinel, ai: aiSentinel, anim: animSentinel, poise: 140, blasterRes: 0.7, upRes: 99, noBar: true, boss: 'Crystal Sentinel' });

// ================= STONE GOLEM (boss) =================
function buildGolem() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const st = toon(0x7a7882, { emissive: 0x000000 }), st2 = toon(0x62606b, { emissive: 0x000000 }), moss = toon(0x4f7a45), lavaMat = glowMat(0xff7a1a, 0), rk = (r) => new THREE.IcosahedronGeometry(r, 0);
  for (const s of [1, -1]) { mesh(rk(0.4), st2, body, s * 0.46, 0.14, 0.14, { scale: [1.15, 0.5, 1.4], ol: 1.05 }); mesh(rk(0.42), st, body, s * 0.42, 0.55, 0, { ol: 1.04 }); mesh(rk(0.42), st2, body, s * 0.4, 1.12, 0.02, { ol: 1.04 }); }
  mesh(rk(0.58), st2, body, 0, 1.55, 0, { scale: [1.45, 0.7, 1.05], ol: 1.03 });
  const torso = new THREE.Group(); torso.position.y = 2.3; body.add(torso);
  mesh(rk(0.9), st, torso, 0, 0, 0, { scale: [1.2, 1, 0.95], ol: 1.03 });
  const core = mesh(GEO.sph, basic(0xffa23a), torso, 0, 0.02, 0.66, { scale: [0.3, 0.3, 0.3] }); mesh(GEO.sph, basic(0xfff0c0), torso, 0, 0.02, 0.82, { scale: [0.15, 0.15, 0.15] });
  const cg = mesh(GEO.sph, glowMat(0xff7a1a, 0.35), torso, 0, 0.02, 0.7, { scale: [0.6, 0.6, 0.6] });
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; mesh(rk(0.17), st2, torso, Math.cos(a) * 0.44, Math.sin(a) * 0.44, 0.72, { rot: [a, a, 0], ol: 1.08 }); }
  [[0.55, 0.45, 0.55, 0.5], [-0.6, -0.3, 0.6, -0.7], [0.5, -0.45, 0.62, 0.9], [-0.45, 0.5, 0.55, -0.4], [0.1, -0.7, 0.5, 0.2]].forEach(([x, y, z, r]) => mesh(new THREE.BoxGeometry(0.04, 0.4, 0.03), lavaMat, torso, x, y, z, { rot: [0, 0, r] }));
  mesh(new THREE.SphereGeometry(0.55, 14, 10, 0, TAU, 0, Math.PI / 2), moss, torso, 0.35, 0.65, -0.1, { scale: [1.3, 0.45, 1.1], ol: 1.04 });
  const arms = [];
  for (const s of [1, -1]) { const sh = new THREE.Group(); sh.position.set(s * 1.12, 0.5, 0); torso.add(sh); mesh(rk(0.58), st, sh, 0, 0, 0, { ol: 1.04 }); mesh(new THREE.SphereGeometry(0.5, 14, 10, 0, TAU, 0, Math.PI / 2), moss, sh, 0, 0.32, 0, { scale: [1.05, 0.5, 1.05], ol: 1.04 });
    mesh(rk(0.38), st2, sh, s * 0.15, -0.6, 0.05, { ol: 1.05 }); mesh(rk(0.42), st, sh, s * 0.25, -1.2, 0.12, { ol: 1.05 });
    const fist = new THREE.Group(); fist.position.set(s * 0.3, -1.85, 0.2); sh.add(fist); mesh(rk(0.45), st2, fist, 0, 0, 0, { ol: 1.04 }); mesh(rk(0.26), st, fist, s * 0.25, 0.15, 0.3, { ol: 1.07 }); mesh(rk(0.24), st, fist, -s * 0.15, 0.2, 0.32, { ol: 1.07 }); mesh(rk(0.24), st, fist, 0.05, -0.2, 0.32, { ol: 1.07 });
    arms.push({ sh, fist }); }
  const head = new THREE.Group(); head.position.set(0, 1.05, 0.15); torso.add(head); mesh(rk(0.42), st, head, 0, 0, 0, { scale: [1, 1.15, 0.9], ol: 1.05 }); mesh(new THREE.BoxGeometry(0.66, 0.15, 0.22), st2, head, 0, 0.12, 0.3, { rot: [0.25, 0, 0], ol: 1.06 });
  const eye = basic(0xffa23a); for (const s of [1, -1]) mesh(new THREE.BoxGeometry(0.11, 0.035, 0.02), eye, head, s * 0.14, 0.01, 0.4, { rot: [0, 0, s * 0.15] }); mesh(rk(0.3), st2, head, 0, -0.3, 0.12, { scale: [1.2, 0.7, 1], ol: 1.06 });
  const light = new THREE.PointLight(0xff8a2a, 9, 12, 2); light.position.set(0, 0, 1.4); torso.add(light);
  return { root, body, torso, arms, head, core, cg, lavaMat, light, mats: [st, st2], eye, coreH: 4.6 };
}
function ringWave(e, c, maxR, dur, d) {
  const m = mesh(GEO.ring, glowMat(0xffa23a, 0.9, THREE.DoubleSide), scene, c.x, c.y + 0.15, c.z, { rot: [-Math.PI / 2, 0, 0] }); let hit = false;
  addFx(dur, (k) => { const r = 0.5 + k * maxR; m.scale.setScalar(r); m.material.opacity = 0.9 * (1 - k * 0.6); const a = Math.random() * TAU; sp(SM, c.x + Math.cos(a) * r, c.y + 0.2, c.z + Math.sin(a) * r, 0, 1, 0, R.dust, 0.7, 0.4, 1.0, 0.5, 0, 1);
    if (!hit) { const pd = Math.hypot(player.pos.x - c.x, player.pos.z - c.z), onGround = player.pos.y - heightAt(player.pos.x, player.pos.z) < 0.35; if (Math.abs(pd - r) < 0.7 && onGround) { hit = true; hurtP(e, d, { unblockable: true, from: c }); } } }, () => scene.remove(m));
}
function fallRock(e, p) {
  const r = mesh(new THREE.IcosahedronGeometry(0.8, 0), toon(0x62606b), scene, 0, 0, 0, { ol: 1.06 }); scene.remove(r);
  proj(r, p.clone().setY(p.y + 14), p.clone().setY(p.y + 0.5), 0.45, 0, (q) => { r.rotation.x += 0.2; sp(SM, q.x, q.y, q.z, 0, 0.5, 0, R.dust, 0.6, 0.3, 0.8, 0.4, 0, 1); },
    () => { shock(p, 0xffa23a, 2.2); burst(SM, p, R.dust, 12, { speed: 4, up: 2, life: 1, size: [0.3, 1.2], alpha: 0.5 }); debris(p, 3, 0x62606b); G.shake = Math.max(G.shake, 0.3); if (playerIn(p, 1.9)) hurtP(e, 16, { heavy: true, from: p }); }, (t) => t * t);
}
function roarFx(e, pushR, d) {
  const hp = e.head.getWorldPosition(new V()), n = camera.getWorldDirection(new V()).negate(); for (let i = 0; i < 3; i++) after(i * 0.12, () => ringFacing(hp, n, 0xffa23a, 5 + i * 2.5, 0.5));
  G.shake = Math.max(G.shake, 0.5); G.skyFlash = 0.8; if (G.skyCol) G.skyCol.set(0x8a4a2a);
  if (pushR > 0 && playerIn(e.pos, pushR)) { const P = toP(e); player.vel.x += P.x * 14; player.vel.z += P.z * 14; if (d) hurtP(e, d, { heavy: true, unblockable: true }); }
}
function golemBreak(e) {
  e.state = 'kneel'; e.t = 0; e.tele = 0; G.toast('Armor broken! Strike the core!', 2.5); debris(e.pos.clone().setY(e.pos.y + 3), 10, 0x62606b);
  burst(GL, e.core.getWorldPosition(new V()), R.fire, 60, { speed: 8, life: 0.8, size: [0.3, 1.0] }); G.shake = Math.max(G.shake, 0.6); G.hitstop = Math.max(G.hitstop, 0.15);
}
function aiGolem(e, dt) {
  const P = toP(e), ph = e.ph2 ? 1.3 : 1, t = e.t, c = (x) => t - dt < x && t >= x, fw = new V(Math.sin(e.facing), 0, Math.cos(e.facing));
  e.atkCd = (e.atkCd ?? 2.5) - dt * ph; e.fallCd = (e.fallCd ?? 9) - dt;
  if (!e.ph2 && e.hp < e.maxHp * 0.5 && e.state === 'chase') { e.ph2 = true; e.state = 'roar'; e.t = 0; }
  switch (e.state) {
    case 'idle': e.state = 'intro'; e.t = 0; break;
    case 'intro': if (c(0.6)) roarFx(e, 0, 0); if (t > 2.4) { e.state = 'chase'; e.t = 0; } break;
    case 'roar': if (c(0.6)) { roarFx(e, 7, 10); G.toast('The Golem burns hotter!', 2); } if (t > 2.0) { e.state = 'chase'; e.t = 0; e.atkCd = 1; } break;
    case 'chase': faceTo(e, P, 2.2 * ph, dt); if (P.d > 5.5) move(e, P.x, P.z, e.T.speed * ph, dt);
      if (e.atkCd <= 0) { e.t = 0; if (e.ph2 && e.fallCd <= 0) { e.state = 'rockfall'; e.fallCd = 12; } else if (P.d < 7.5) e.state = Math.random() < 0.55 ? 'slam' : 'sweep'; else e.state = 'throw'; } break;
    case 'slam': if (t < 0.9) faceTo(e, P, 1.5, dt); e.tele = Math.min(1, t / 1.1);
      if (c(0.05)) { e.slamP = ground(e.pos.clone().addScaledVector(fw, 3.5)); warning(e.slamP, 5.5, 1.05); }
      if (c(1.1)) { e.tele = 0; const p = ground(e.pos.clone().addScaledVector(fw, 3.5)); shock(p, 0xff7a1a, 6); shock(p, 0xffffff, 3, 0.3); cracks(p, 0xff7a1a, 12, 3); burst(SM, p, R.dust, 40, { speed: 9, up: 1, life: 1.4, size: [0.7, 2.4], alpha: 0.55, flat: true }); debris(p, 8, 0x62606b); flash(p.clone().setY(p.y + 1), 0xff7a1a, 3, 0.3); G.shake = Math.max(G.shake, 0.8);
        if (playerIn(p, 5.5)) hurtP(e, 28, { heavy: true, from: p }); ringWave(e, p, 16, 1.3, 14); }
      if (t > 2.2) { e.state = 'recover'; e.t = 0; } break;
    case 'sweep': if (t < 0.8) faceTo(e, P, 2, dt); e.tele = Math.min(1, t / 0.8);
      if (c(0.9)) { e.tele = 0; if (P.d < 7.4 && (P.x * fw.x + P.z * fw.z) > -0.3) hurtP(e, 22, { heavy: true }); burst(SM, ground(e.pos.clone().addScaledVector(fw, 3)), R.dust, 24, { speed: 8, up: 1, life: 1, size: [0.5, 1.8], alpha: 0.5, flat: true }); G.shake = Math.max(G.shake, 0.45); }
      if (t > 1.8) { e.state = 'recover'; e.t = 0; } break;
    case 'throw': faceTo(e, P, 2.5, dt); e.tele = t < 1.15 ? t / 1.15 : 0;
      if (c(0.5)) { e.boulder = mesh(new THREE.IcosahedronGeometry(1.2, 0), toon(0x62606b), scene, 0, 0, 0, { ol: 1.05 }); burst(SM, ground(e.pos.clone().addScaledVector(fw, 2.5)), R.dust, 20, { speed: 5, up: 2, life: 1, size: [0.5, 1.6], alpha: 0.5 }); }
      if (e.boulder && t < 1.15) { e.arms[1].fist.getWorldPosition(e.boulder.position); e.boulder.position.y += 0.6; }
      if (c(1.15) && e.boulder) { const b = e.boulder; e.boulder = null; const tgt = ground(player.pos.clone().add(player.vel.clone().multiplyScalar(0.5))); warning(tgt, 3, 1.0); const a = b.position.clone(); scene.remove(b);
        proj(b, a, tgt.clone().setY(tgt.y + 0.8), 1.0, 6, (q, k, dt2) => { b.rotation.x += dt2 * 3; if (Math.random() < 0.5) sp(SM, q.x, q.y, q.z, 0, 0.3, 0, R.dust, 0.8, 0.4, 1, 0.4, 0, 1); },
          () => { shock(tgt, 0xffa23a, 4); cracks(tgt, 0xff7a1a, 8, 1.8); debris(tgt, 6, 0x62606b); burst(SM, tgt, R.dust, 26, { speed: 6, up: 2, life: 1.2, size: [0.5, 1.8], alpha: 0.5 }); G.shake = Math.max(G.shake, 0.5); if (playerIn(tgt, 3)) hurtP(e, 24, { heavy: true, from: tgt }); }); }
      if (t > 2.0) { e.state = 'recover'; e.t = 0; } break;
    case 'rockfall': if (c(0.6)) { roarFx(e, 0, 0); const pts = [ground(player.pos.clone())]; for (let i = 0; i < 8; i++) { const a = Math.random() * TAU, r = rnd(1.5, 7); pts.push(ground(player.pos.clone().add(new V(Math.cos(a) * r, 0, Math.sin(a) * r)))); }
        pts.forEach((p, i) => { warning(p, 1.9, 1.2 + i * 0.06); after(1.2 + i * 0.06, () => { if (e.alive) fallRock(e, p); }); }); }
      if (t > 2.8) { e.state = 'recover'; e.t = 0; } break;
    case 'kneel': if (t > 4.5) { e.state = 'rise'; e.t = 0; } break;
    case 'rise': if (c(0.5)) { shock(e.pos, 0xffa23a, 6); if (playerIn(e.pos, 5)) hurtP(e, 10, { heavy: true }); G.shake = Math.max(G.shake, 0.4); } if (t > 0.9) { e.state = 'chase'; e.t = 0; e.atkCd = 1.2; } break;
    case 'recover': if (t > 0.9 / ph) { e.state = 'chase'; e.t = 0; e.atkCd = rnd(1.2, 2.2); } break;
  }
}
function animGolem(e, dt) {
  const t = e.t; let aLx = -0.2, aRx = -0.2, aLz = 0.15, aRz = -0.15, lean = 0, tw = 0, by = 0, hx = 0;
  switch (e.state) {
    case 'intro': case 'roar': { const u = Math.min(1, t / 0.6); aLx = aRx = -1.6 * u; aLz = 1.0 * u; aRz = -1.0 * u; hx = -0.4 * u; lean = -0.2 * u; break; }
    case 'slam': if (t < 1.1) { const u = easeOut(t / 1.1); aLx = aRx = -2.8 * u; lean = -0.3 * u; } else { aLx = aRx = -0.5; lean = 0.55; by = -0.15; } break;
    case 'sweep': aRz = -1.3; aRx = -0.6; tw = t < 0.8 ? -0.9 * easeOut(t / 0.8) : lerp(-0.9, 1.0, Math.min(1, (t - 0.8) / 0.25)); break;
    case 'throw': if (t < 0.5) { aRx = -0.3; lean = 0.5; by = -0.2; } else if (t < 1.15) { aRx = -3.0; aLx = -0.6; lean = -0.25; } else { aRx = -1.2; lean = 0.35; } break;
    case 'rockfall': aLx = aRx = -2.6; aLz = 0.4; aRz = -0.4; hx = -0.5; break;
    case 'kneel': by = -0.55; lean = 0.6; aLx = aRx = -0.6; hx = 0.3; break;
    case 'rise': by = -0.55 * (1 - Math.min(1, t / 0.6)); aLx = aRx = -1.4; aLz = 0.9; aRz = -0.9; break;
    case 'chase': e.wph = (e.wph || 0) + dt * 4; by = Math.abs(Math.sin(e.wph)) * 0.05; tw = Math.sin(e.wph) * 0.08; break;
  }
  const A = e.arms, k = 12;
  A[0].sh.rotation.x = damp(A[0].sh.rotation.x, aLx, k, dt); A[1].sh.rotation.x = damp(A[1].sh.rotation.x, aRx, k, dt); A[0].sh.rotation.z = damp(A[0].sh.rotation.z, aLz, k, dt); A[1].sh.rotation.z = damp(A[1].sh.rotation.z, aRz, k, dt);
  e.torso.rotation.x = damp(e.torso.rotation.x, lean, 10, dt); e.torso.rotation.y = e.state === 'sweep' ? tw : damp(e.torso.rotation.y, tw, 10, dt); e.body.position.y = damp(e.body.position.y, by, 10, dt); e.head.rotation.x = damp(e.head.rotation.x, hx, 10, dt);
  const kneel = e.state === 'kneel', pulse = 0.5 + 0.5 * Math.sin(G.time * (kneel ? 10 : 2.4));
  e.cg.scale.setScalar(0.6 + pulse * 0.15 + (kneel ? 0.35 : 0)); e.cg.material.opacity = 0.3 + pulse * 0.2 + (kneel ? 0.3 : 0); e.light.intensity = 9 + pulse * 6 + (kneel ? 20 : 0);
  e.lavaMat.opacity = damp(e.lavaMat.opacity, e.ph2 ? 0.9 : 0, 2, dt);
  if (Math.random() < 0.3) { const c = e.core.getWorldPosition(new V()); sp(GL, c.x + rnd(-0.5, 0.5), c.y + rnd(-0.5, 0.5), c.z + rnd(-0.5, 0.5), 0, rnd(0.5, 1.5), 0, R.ember, 1, 0.12, 0.04, 1, -0.5, 1); }
}
registerType('golem', { hp: 2600, speed: 1.6, radius: 2.6, mass: 60, shards: 300, scale: 2.0, build: buildGolem, ai: aiGolem, anim: animGolem, poise: 420, blasterRes: 0.6, upRes: 99, noBar: true, boss: 'Stone Golem', onBreak: golemBreak, dmgMul: (e) => (e.state === 'kneel' ? 2.2 : 1) });

// ================= Arenas, lair and zone flow =================
const ARENA_DEF = [
  { at: [30, -12], name: 'Rift Arena I', waves: [['wraith', 'wraith', 'wraith'], ['hound', 'hound', 'hound'], ['brute', 'wraith', 'wraith']] },
  { at: [-28, -20], name: 'Rift Arena II', waves: [['hound', 'hound', 'hound', 'hound'], ['brute', 'brute'], ['wraith', 'wraith', 'wraith', 'hound', 'hound']] },
  { at: [6, 34], name: 'Rift Arena III', waves: [['wraith', 'wraith', 'wraith', 'wraith'], ['brute', 'hound', 'hound', 'hound'], ['brute', 'brute', 'wraith', 'wraith']] },
];
const LAIR = { gate: new V(0, 0, -30), center: new V(0, 0, -45), r: 14 };
export const zone = { arenas: [], state: 'arenas', boss: null, bossName: '', active: null };
let saveRef = null;
function persist() { if (!saveRef) return; saveRef.arenas = zone.arenas.map((a) => a.state === 'cleared'); saveRef.sentinel = zone.sentinelDone; saveRef.golem = zone.golemDone; if (G.saveZone) G.saveZone(); }
function makeMarker(p, color) {
  const g = new THREE.Group(); g.position.copy(p); scene.add(g);
  const b = mesh(new THREE.CylinderGeometry(0.6, 1.4, 60, 16, 1, true), glowMat(color, 0.12, THREE.DoubleSide), g, 0, 30, 0); b.renderOrder = 2;
  const ring = mesh(new THREE.RingGeometry(1.6, 2.0, 40), glowMat(color, 0.6, THREE.DoubleSide), g, 0, 0.08, 0, { rot: [-Math.PI / 2, 0, 0] });
  return { g, b, ring };
}
function buildArena(def, i, cleared) {
  const pos = ground(new V(def.at[0], 0, def.at[1])), a = { ...def, i, pos, r: 11, state: cleared ? 'cleared' : 'dormant', waveI: 0, queue: [], spawnT: 0, list: [] };
  const rift = new THREE.Group(); rift.position.copy(pos).setY(pos.y + 2.6); scene.add(rift);
  mesh(new THREE.TorusGeometry(1.6, 0.12, 8, 40), toon(0x3a2d5a, { emissive: 0x6a2ab0, emissiveIntensity: 0.5 }), rift, 0, 0, 0, { ol: 1.04 });
  a.disc = mesh(GEO.disc, new THREE.MeshBasicMaterial({ color: 0x0a0410, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }), rift); a.disc.scale.setScalar(1.5);
  a.swirl = mesh(GEO.disc, glowMat(MG, 0.35, THREE.DoubleSide), rift, 0, 0, 0.02); a.swirl.scale.setScalar(1.2);
  a.rift = rift; a.marker = makeMarker(pos, MG);
  a.barrier = mesh(new THREE.CylinderGeometry(a.r, a.r, 5, 64, 1, true), glowMat(CY, 0, THREE.DoubleSide), scene, pos.x, pos.y + 2.5, pos.z); a.barrier.visible = false;
  if (cleared) { rift.visible = false; a.marker.g.visible = false; }
  return a;
}
function buildLair() {
  const gp = ground(LAIR.gate.clone()), stone = toon(0x5a5e6e);
  for (const s of [1, -1]) { const x = gp.x + s * 3; mesh(new THREE.BoxGeometry(1.2, 6, 1.2), stone, scene, x, gp.y + 3, gp.z, { ol: 1.04 }); mesh(new THREE.BoxGeometry(1.25, 0.2, 1.25), basic(MG), scene, x, gp.y + 4.2, gp.z); colliders.push({ x, z: gp.z, r: 0.9 }); }
  mesh(new THREE.BoxGeometry(7.4, 1, 1.4), stone, scene, gp.x, gp.y + 6.3, gp.z, { ol: 1.04 });
  zone.gateWall = mesh(new THREE.PlaneGeometry(4.8, 5.8), glowMat(MG, 0.35, THREE.DoubleSide), scene, gp.x, gp.y + 3, gp.z);
  zone.gateMarker = makeMarker(gp, 0xffd27a); zone.gateMarker.g.visible = false;
  const c = ground(LAIR.center.clone()); zone.lairRing = mesh(new THREE.RingGeometry(LAIR.r - 0.4, LAIR.r, 64), glowMat(0xff7a1a, 0.35, THREE.DoubleSide), scene, c.x, c.y + 0.08, c.z, { rot: [-Math.PI / 2, 0, 0] });
  zone.lairBarrier = mesh(new THREE.CylinderGeometry(LAIR.r, LAIR.r, 6, 64, 1, true), glowMat(0xff7a1a, 0, THREE.DoubleSide), scene, c.x, c.y + 3, c.z); zone.lairBarrier.visible = false;
  zone.lairC = c; zone.gateP = gp;
}
export function initZone(saved) {
  saveRef = saved; zone.sentinelDone = !!saved.sentinel; zone.golemDone = !!saved.golem;
  zone.arenas = ARENA_DEF.map((d, i) => buildArena(d, i, saved.arenas && saved.arenas[i]));
  buildLair();
  zone.state = zone.golemDone ? 'endless' : zone.sentinelDone ? 'lairOpen' : zone.arenas.every((a) => a.state === 'cleared') ? 'gate' : 'arenas';
  if (zone.sentinelDone) zone.gateWall.visible = false;
  if (zone.state === 'gate') zone.gateMarker.g.visible = true;
}
function confine(c, r) { const dx = player.pos.x - c.x, dz = player.pos.z - c.z, d = Math.hypot(dx, dz); if (d > r - 0.6) { player.pos.x = c.x + dx / d * (r - 0.6); player.pos.z = c.z + dz / d * (r - 0.6); } }
function arenaSpawnPoint(a) { for (let i = 0; i < 30; i++) { const ang = Math.random() * TAU, r = rnd(2, a.r - 2.5), x = a.pos.x + Math.cos(ang) * r, z = a.pos.z + Math.sin(ang) * r; if (Math.hypot(x - player.pos.x, z - player.pos.z) > 4.5) return { x, z }; } return { x: a.pos.x, z: a.pos.z }; }
function updateArena(a, dt) {
  a.rift.rotation.y += dt * 0.4; a.swirl.rotation.z -= dt * 2; a.marker.ring.rotation.z += dt;
  if (a.state === 'dormant') {
    if (Math.random() < 0.3) sp(GL, a.pos.x + rnd(-1.5, 1.5), a.pos.y + 2.6 + rnd(-1.5, 1.5), a.pos.z + rnd(-0.3, 0.3), 0, 0.5, 0, R.mag, 0.8, 0.15, 0.03, 1, 0, 1);
    if (zone.state === 'arenas' && player.state !== 'dead' && playerIn(a.pos, a.r - 1.5)) {
      a.state = 'active'; a.waveI = 0; zone.active = a; a.barrier.visible = true; addFx(0.5, (k) => { a.barrier.material.opacity = 0.22 * k; });
      G.toast(a.name, 2); magicCircle(scene, a.pos.clone().setY(a.pos.y + 0.07), false, MG, 2, a.r * 1.3); G.shake = Math.max(G.shake, 0.3); startWave(a);
    }
  } else if (a.state === 'active') {
    confine(a.pos, a.r); a.barrier.material.opacity = 0.16 + Math.sin(G.time * 3) * 0.05;
    if (a.queue.length) { a.spawnT -= dt; if (a.spawnT <= 0) { a.spawnT = 0.5; const p = arenaSpawnPoint(a); a.list.push(spawnEnemy(a.queue.shift(), p.x, p.z, 1 + a.i * 0.15)); } }
    else if (a.list.every((e) => !e.alive)) { if (a.waveI < a.waves.length) startWave(a); else clearArena(a); }
    if (player.state === 'dead') resetArena(a);
  }
}
function startWave(a) { a.queue = a.waves[a.waveI].slice(); a.list = []; a.spawnT = 0.6; a.waveI++; G.wave = a.waveI; G.toast(`${a.name} · wave ${a.waveI}/${a.waves.length}`, 1.6); }
function resetArena(a) { clearEnemies((e) => a.list.includes(e)); a.state = 'dormant'; a.queue = []; a.list = []; a.barrier.visible = false; zone.active = null; G.wave = 0; }
function clearArena(a) {
  a.state = 'cleared'; zone.active = null; G.wave = 0; addFx(0.6, (k) => { a.barrier.material.opacity = 0.2 * (1 - k); }, () => { a.barrier.visible = false; });
  const rp = a.rift.position.clone(); flash(rp, 0xffffff, 3, 0.3); burst(GL, rp, R.mag, 80, { speed: 8, life: 0.8, size: [0.25, 0.06] }); burst(GL, rp, R.cyan, 40, { speed: 4, up: 3, life: 1.2, size: [0.2, 0.04] }); shock(a.pos, CY, 10);
  addFx(0.5, (k) => a.rift.scale.setScalar(1 - k + 0.01), () => { a.rift.visible = false; }); a.marker.g.visible = false;
  G.scrap += 40; player.hp = player.maxHp; popNumber(player.pos.clone().setY(player.pos.y + 2.4), '+40 shards', 'gain');
  const left = zone.arenas.filter((x) => x.state !== 'cleared').length;
  G.toast(left ? `Rift sealed · ${left} remaining` : 'All rifts sealed · the lair gate awakens', 3);
  if (!left) { zone.state = 'gate'; zone.gateMarker.g.visible = true; }
  persist();
}
function updateLair(dt) {
  if (zone.gateWall.visible) zone.gateWall.material.opacity = 0.3 + Math.sin(G.time * 3) * 0.08;
  if (zone.state === 'gate' && playerIn(zone.gateP, 16) && player.state !== 'dead') {
    zone.state = 'sentinel'; zone.gateMarker.g.visible = false; const p = zone.gateP.clone().add(new V(0, 0, 5));
    zone.boss = spawnEnemy('sentinel', p.x, p.z); zone.bossName = 'Crystal Sentinel'; G.toast('The Crystal Sentinel guards the lair', 2.5);
  }
  if (zone.state === 'sentinel' && zone.boss && !zone.boss.alive) {
    zone.sentinelDone = true; zone.boss = null; zone.state = 'lairOpen'; G.scrap += 60; persist();
    addFx(0.8, (k) => { zone.gateWall.material.opacity = 0.35 * (1 - k); }, () => { zone.gateWall.visible = false; }); G.toast('The lair is open', 2.5);
  }
  zone.lairRing.material.opacity = zone.state === 'lairOpen' ? 0.3 + Math.sin(G.time * 3) * 0.1 : 0.12;
  if (zone.state === 'lairOpen' && player.state !== 'dead' && playerIn(zone.lairC, LAIR.r - 2)) {
    zone.state = 'golem'; zone.lairBarrier.visible = true; addFx(0.6, (k) => { zone.lairBarrier.material.opacity = 0.2 * k; });
    const c = zone.lairC; cracks(c, 0xff7a1a, 14, 4); G.shake = Math.max(G.shake, 0.6); G.toast('The Stone Golem awakens', 3);
    after(0.8, () => { zone.boss = spawnEnemy('golem', c.x, c.z); zone.bossName = 'Stone Golem'; zone.boss.stunFor = () => { zone.boss.poise -= 90; popNumber(new V(zone.boss.pos.x, zone.boss.pos.y + 5, zone.boss.pos.z), 'Parried!', 'info'); }; });
  }
  if (zone.state === 'golem') {
    confine(zone.lairC, LAIR.r); zone.lairBarrier.material.opacity = 0.15 + Math.sin(G.time * 3) * 0.05;
    if (player.state === 'dead') { clearEnemies((e) => e === zone.boss); zone.boss = null; zone.state = 'lairOpen'; zone.lairBarrier.visible = false; }
    else if (zone.boss && !zone.boss.alive) {
      const p = zone.boss.pos.clone().setY(zone.boss.pos.y + 3); bigBoom(p, { R1: R.fire, c: 0xffa23a, sky: 0xb05a2a, rock: 0x62606b }, 1.6);
      zone.golemDone = true; zone.boss = null; zone.state = 'endless'; zone.lairBarrier.visible = false; persist(); after(2.2, () => { if (G.onVictory) G.onVictory(); });
    }
  }
}
export function objective() {
  if (zone.active) return `${zone.active.name} · wave ${zone.active.waveI}/${zone.active.waves.length}`;
  switch (zone.state) {
    case 'arenas': return `Seal the rift arenas (${zone.arenas.filter((a) => a.state === 'cleared').length}/3) · follow the magenta beams`;
    case 'gate': return 'Go to the lair gate · follow the gold beam';
    case 'sentinel': return 'Defeat the Crystal Sentinel';
    case 'lairOpen': return 'Enter the lair';
    case 'golem': return 'Defeat the Stone Golem';
    default: return 'Endless rifts';
  }
}
export function updateZone(dt) {
  zone.arenas.forEach((a) => updateArena(a, dt)); updateLair(dt); updateShards(dt);
  if (zone.state === 'endless') updateWaves(dt);
}
