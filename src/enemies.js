import { THREE, V, TAU, clamp, lerp, damp, angleDamp, easeOut, rnd, G, LOOK, scene, camera, toon, basic, glowMat, mesh, GEO, makeShadow } from './core.js';
import { GL, SM, R, sp, burst, addFx, flash, shock, ringFacing, slashMark, decal, cracks, magicCircle, popNumber } from './fx.js';
import { heightAt, pushOut, isFree, PLAY_RADIUS } from './world.js';

const MG = LOOK.magenta, EMB = LOOK.ember;
const dd = (r) => new THREE.DodecahedronGeometry(r, 0);

// ================= Models =================
function buildWraith() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const C1 = toon(0x1c1630, { emissive: 0x000000, side: THREE.DoubleSide }), C2 = toon(0x2c2248, { emissive: 0x000000, side: THREE.DoubleSide }), mask = toon(0xe8e4f0, { emissive: 0x000000, side: THREE.DoubleSide });
  const cg = new THREE.ConeGeometry(0.62, 1.5, 16, 4, true), p = cg.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.74) p.setY(i, p.getY(i) + (i % 2 ? 0.3 : 0) + Math.random() * 0.06);
  cg.computeVertexNormals();
  mesh(cg, C1, body, 0, 0.95, 0, { ol: 1.03 }); mesh(GEO.sph, C2, body, 0, 1.42, 0, { scale: [0.45, 0.22, 0.34], ol: 1.05 });
  mesh(new THREE.SphereGeometry(0.34, 20, 14, 0, TAU, 0, Math.PI * 0.62), C2, body, 0, 1.66, -0.02, { rot: [-0.4, 0, 0], scale: [1, 1.15, 1.1], ol: 1.05 });
  mesh(new THREE.SphereGeometry(0.27, 16, 12), basic(0x050409), body, 0, 1.62, 0);
  mesh(new THREE.SphereGeometry(0.2, 22, 16, Math.PI / 2 - 1.0, 2.0, Math.PI * 0.25, Math.PI * 0.52), mask, body, 0, 1.6, 0.08, { scale: [1, 1.15, 0.9], ol: 1.06 });
  const eye = basic(MG);
  for (const s of [1, -1]) { mesh(new THREE.BoxGeometry(0.08, 0.022, 0.01), eye, body, s * 0.075, 1.645, 0.25, { rot: [0, s * 0.3, s * 0.35] }); mesh(new THREE.BoxGeometry(0.012, 0.08, 0.01), basic(0xb8394a), body, s * 0.08, 1.56, 0.255, { rot: [0, s * 0.3, 0] }); }
  const coreMat = basic(MG), core = mesh(new THREE.OctahedronGeometry(0.12, 0), coreMat, body, 0, 1.15, 0.26), auraMat = glowMat(MG, 0.25), aura = mesh(GEO.sph, auraMat, body, 0, 1.15, 0.26, { scale: [0.24, 0.24, 0.24] });
  const halo = new THREE.Group(); halo.position.set(0, 1.72, -0.26); body.add(halo);
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; mesh(new THREE.TetrahedronGeometry(0.06, 0), coreMat, halo, Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0); }
  mesh(new THREE.TorusGeometry(0.4, 0.008, 6, 48), glowMat(MG, 0.6), halo);
  const hands = [];
  for (const s of [1, -1]) { const h = new THREE.Group(); h.position.set(s * 0.62, 1.0, 0.25); body.add(h); mesh(GEO.sph, C1, h, 0, 0, 0, { scale: [0.09, 0.075, 0.11], ol: 1.08 });
    for (let f = 0; f < 3; f++) mesh(new THREE.ConeGeometry(0.025, 0.22, 6), C2, h, (f - 1) * 0.045, -0.04, 0.12, { rot: [Math.PI / 2 + 0.5, 0, (f - 1) * 0.15], ol: 1.12 });
    mesh(new THREE.TorusGeometry(0.08, 0.012, 6, 20), coreMat, h, 0, 0.02, -0.08); hands.push(h); }
  return { root, body, mats: [C1, C2, mask], eye, coreMat, auraMat, core, aura, halo, hands, coreH: 1.25 };
}
function buildHound() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const C1 = toon(0x1c1630, { emissive: 0x000000 }), C2 = toon(0x2c2248, { emissive: 0x000000 }), eye = basic(MG), cry = basic(MG);
  mesh(GEO.sph, C1, body, 0, 0.82, -0.05, { scale: [0.38, 0.34, 0.64], ol: 1.05 }); const chest = mesh(GEO.sph, C2, body, 0, 0.88, 0.42, { scale: [0.36, 0.38, 0.32], ol: 1.05 });
  mesh(GEO.sph, C1, body, 0, 0.8, -0.5, { scale: [0.32, 0.32, 0.32], ol: 1.05 });
  const head = new THREE.Group(); head.position.set(0, 1.1, 0.8); body.add(head);
  mesh(GEO.sph, C1, head, 0, 0, 0, { scale: [0.22, 0.19, 0.24], ol: 1.06 }); mesh(new THREE.BoxGeometry(0.2, 0.14, 0.28), C1, head, 0, -0.05, 0.24, { ol: 1.08 });
  const jaw = new THREE.Group(); jaw.position.set(0, -0.12, 0.12); head.add(jaw); mesh(new THREE.BoxGeometry(0.17, 0.06, 0.22), C2, jaw, 0, -0.02, 0.1, { ol: 1.1 });
  for (let i = 0; i < 4; i++) mesh(new THREE.ConeGeometry(0.014, 0.05, 4), basic(0xeeeaf6), head, -0.06 + i * 0.04, -0.13, 0.36, { rot: [Math.PI, 0, 0] });
  for (const s of [1, -1]) { mesh(new THREE.BoxGeometry(0.08, 0.025, 0.02), eye, head, s * 0.1, 0.05, 0.17, { rot: [0, s * 0.45, -s * 0.3] }); mesh(new THREE.ConeGeometry(0.07, 0.24, 8), C2, head, s * 0.13, 0.17, -0.06, { rot: [-0.5, 0, -s * 0.3], ol: 1.08 }); }
  const legs = [];
  for (const [x, z] of [[0.22, 0.42], [-0.22, 0.42], [0.22, -0.48], [-0.22, -0.48]]) { const l = new THREE.Group(); l.position.set(x, 0.66, z); body.add(l); mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.58, 8), C1, l, 0, -0.29, 0, { ol: 1.07 }); mesh(GEO.sph, C2, l, 0, -0.6, 0.05, { scale: [0.085, 0.05, 0.11], ol: 1.08 }); legs.push(l); }
  [[0.38, 1.12, 0.18], [0.15, 1.16, 0.24], [-0.1, 1.14, 0.2], [-0.35, 1.08, 0.16], [-0.58, 1.0, 0.12]].forEach(([z, y, s]) => mesh(new THREE.OctahedronGeometry(0.1, 0), cry, body, 0, y, z, { rot: [-0.4, 0, 0], scale: [s * 4, s * 11, s * 4] }));
  const tail = new THREE.Group(); tail.position.set(0, 0.92, -0.78); body.add(tail); mesh(new THREE.ConeGeometry(0.08, 0.5, 8), C1, tail, 0, 0.12, -0.2, { rot: [-1.15, 0, 0], ol: 1.08 });
  return { root, body, head, jaw, legs, tail, chest, mats: [C1, C2], eye, coreH: 0.95 };
}
function buildBrute() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const d1 = toon(0x30313a, { emissive: 0x000000 }), d2 = toon(0x40414c, { emissive: 0x000000 }), horn = toon(0x5fd06a, { emissive: 0x1f6a2a, emissiveIntensity: 0.55 }), eye = basic(0xffb03a);
  mesh(dd(0.56), d1, body, 0, 0.98, 0, { scale: [1.25, 1, 1.05], rot: [0.35, 0, 0], ol: 1.04 });
  for (const s of [1, -1]) { mesh(dd(0.27), d2, body, s * 0.3, 0.42, -0.22, { ol: 1.06 }); mesh(dd(0.22), d1, body, s * 0.32, 0.13, -0.08, { scale: [1, 0.6, 1.35], ol: 1.07 }); }
  const arms = [];
  for (const s of [1, -1]) { const a = new THREE.Group(); a.position.set(s * 0.66, 1.22, 0.12); body.add(a); mesh(dd(0.36), d2, a, 0, 0, 0, { ol: 1.05 }); mesh(dd(0.28), d1, a, s * 0.14, -0.4, 0.18, { scale: [0.9, 1.35, 0.9], ol: 1.06 }); const fist = mesh(dd(0.36), d2, a, s * 0.18, -0.86, 0.38, { ol: 1.05 }); arms.push({ a, fist }); }
  const head = new THREE.Group(); head.position.set(0, 1.27, 0.5); body.add(head);
  mesh(dd(0.36), d1, head, 0, 0, 0, { scale: [1.15, 0.85, 1], ol: 1.05 }); mesh(new THREE.BoxGeometry(0.52, 0.1, 0.16), d2, head, 0, 0.1, 0.27, { rot: [0.3, 0, 0], ol: 1.07 }); mesh(new THREE.BoxGeometry(0.42, 0.14, 0.24), d2, head, 0, -0.18, 0.18, { ol: 1.07 });
  for (const s of [1, -1]) { mesh(new THREE.BoxGeometry(0.11, 0.04, 0.02), eye, head, s * 0.12, 0.02, 0.32, { rot: [0, 0, s * 0.3] }); mesh(new THREE.ConeGeometry(0.09, 0.32, 6), horn, head, s * 0.27, 0.28, -0.05, { rot: [-0.45, 0, -s * 0.55], ol: 1.08 }); mesh(new THREE.ConeGeometry(0.05, 0.22, 6), horn, head, s * 0.38, 0.5, -0.14, { rot: [-0.6, 0, s * 0.15], ol: 1.1 }); }
  [[0, 1.45, -0.15], [0.18, 1.35, -0.35], [-0.16, 1.3, -0.4]].forEach(([x, y, z]) => mesh(new THREE.ConeGeometry(0.06, 0.32, 6), horn, body, x, y, z, { rot: [-0.8, 0, x], ol: 1.1 }));
  return { root, body, head, arms, mats: [d1, d2], eye, coreH: 1.25 };
}

// ================= Types =================
const TYPES = {
  wraith: { hp: 60, speed: 3.2, radius: 0.6, mass: 1, shards: 5, scale: 1, build: buildWraith, ai: aiWraith, anim: animWraith },
  hound: { hp: 36, speed: 6.5, radius: 0.55, mass: 0.8, shards: 4, scale: 0.9, build: buildHound, ai: aiHound, anim: animHound },
  brute: { hp: 150, speed: 2.4, radius: 0.95, mass: 3, shards: 10, scale: 1.15, build: buildBrute, ai: aiBrute, anim: animBrute, blasterRes: 0.4, poise: 45, upRes: 2.5, barY: 1.3, barS: 1.4 },
};
export function registerType(name, def) { TYPES[name] = def; }
const barBgGeo = new THREE.PlaneGeometry(1, 0.14), barFillGeo = new THREE.PlaneGeometry(0.92, 0.08); barFillGeo.translate(0.46, 0, 0);
const barMats = { bg: new THREE.MeshBasicMaterial({ color: 0x0b1020 }), fill: new THREE.MeshBasicMaterial({ color: 0xff4f6a }) };
export const enemies = G.enemies;

export function spawnEnemy(type, x, z, hpScale = 1) {
  const T = TYPES[type], m = T.build();
  const e = Object.assign(m, { type, T, hp: Math.round(T.hp * hpScale), maxHp: Math.round(T.hp * hpScale), radius: T.radius, mass: T.mass, alive: true, state: 'spawn', t: 0, cool: 1, flash: 0, stun: 0,
    pos: m.root.position, vel: new V(), lift: 0, vy: 0, facing: Math.random() * TAU, phase: Math.random() * 5, spawnT: 0.8, poise: T.poise || 0, circleDir: Math.random() < 0.5 ? 1 : -1,
    boltCd: rnd(1, 3), poundCd: 3, chargeCd: 4, hitDone: false, shadow: makeShadow(T.radius * 1.1) });
  e.pos.set(x, heightAt(x, z), z); e.baseScale = T.scale || 1; e.root.scale.setScalar(0.01);
  e.stunFor = (t, nx, nz) => { e.stun = Math.max(e.stun, t); e.state = 'hurt'; e.t = 0; e.hitDone = true; e.vel.x -= nx * 7 / e.mass; e.vel.z -= nz * 7 / e.mass; e.flash = 0.2; };
  const bar = new THREE.Group(); bar.add(new THREE.Mesh(barBgGeo, barMats.bg)); const fill = new THREE.Mesh(barFillGeo, barMats.fill); fill.position.set(-0.46, 0, 0.002); bar.add(fill); bar.visible = false; scene.add(bar);
  e.bar = bar; e.barFill = fill; scene.add(e.root);
  magicCircle(scene, new V(x, e.pos.y + 0.07, z), false, MG, 1.0, 1.2 * e.baseScale); burst(GL, e.pos.clone().setY(e.pos.y + 0.5), R.mag, 24, { speed: 3, up: 3, life: 0.8, size: [0.2, 0.05], grav: -2 });
  enemies.push(e); return e;
}
function removeEnemy(e) { scene.remove(e.root, e.bar, e.shadow); if (e.warn) scene.remove(e.warn); const i = enemies.indexOf(e); if (i >= 0) enemies.splice(i, 1); }
export function clearEnemies(filter) { for (const e of enemies.slice()) if (!filter || filter(e)) { e.alive = false; removeEnemy(e); } }

export function hurtEnemy(e, dmg, o = {}) {
  if (!e.alive) return;
  let amt = dmg * ((G.mods && G.mods[o.kind]) || 1), resisted = false;
  if (o.kind === 'blaster' && e.T.blasterRes) { amt *= e.T.blasterRes; resisted = true; }
  if (e.T.dmgMul) amt *= e.T.dmgMul(e);
  const crit = Math.random() < 0.12; amt = Math.max(1, Math.round(amt * (crit ? 1.5 : 1)));
  e.hp -= amt; e.flash = 0.12;
  const kb = (o.push || 0) / e.mass; if (o.dir) { e.vel.x += o.dir.x * kb; e.vel.z += o.dir.z * kb; }
  if (o.up) e.vy = o.up / (e.T.upRes || 1);
  if (e.T.poise) { e.poise -= amt * (o.heavy ? 1.5 : 1); if (e.poise <= 0 || (o.launch && !e.T.boss)) { e.poise = e.T.poise; if (e.T.onBreak) e.T.onBreak(e); else stagger(e, 0.7); } }
  else if (!o.light && ((e.state !== 'lunge' && e.state !== 'dash') || o.heavy)) stagger(e, o.heavy ? 0.5 : 0.32);
  const p = new V(e.pos.x, e.pos.y + e.coreH, e.pos.z), col = o.color || LOOK.cyan;
  burst(GL, p, R.spark, o.light ? 3 : 9, { speed: 8, life: 0.3, size: [0.1, 0.03] }); burst(GL, p, R.mag, o.light ? 2 : 6, { speed: 5, up: 2, life: 0.5, size: [0.14, 0.04], grav: 10 });
  if (!o.light) flash(p, col, 0.9); if (o.ang != null) slashMark(p, o.ang, col);
  popNumber(p, String(amt), crit ? 'big' : resisted ? 'resist' : o.light ? 'small' : '');
  if (e.hp <= 0) killEnemy(e);
}
function stagger(e, t) { e.state = 'hurt'; e.t = 0; e.hurtT = t; e.hitDone = true; if (e.warn) e.warn.material.opacity = 0; }
function killEnemy(e) {
  e.alive = false; const p = new V(e.pos.x, e.pos.y + e.coreH, e.pos.z);
  burst(GL, p, R.mag, 26, { speed: 9, up: 4, life: 0.8, size: [0.2, 0.06], grav: 14 }); burst(GL, p, R.cyan, 8, { speed: 3, up: 6, life: 1.1, size: [0.12, 0.03], grav: -1 });
  burst(SM, p, R.smoke, 8, { speed: 2, up: 2, life: 1.2, size: [0.4, 1.4], alpha: 0.4, grav: -0.5 }); flash(p, MG, 1.8);
  G.shake = Math.max(G.shake, 0.3); G.scrap += e.T.shards; popNumber(p.clone().setY(p.y + 0.8), `+${e.T.shards} shards`, 'gain'); G.onKill(e);
  if (e.warn) scene.remove(e.warn);
  addFx(0.25, (k) => e.root.scale.setScalar(e.baseScale * (1 - k) + 0.01), () => removeEnemy(e));
}

// ================= Shared AI helpers =================
function toPlayer(e) { const p = G.player, dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, d = Math.hypot(dx, dz) || 1e-3; return { d, x: dx / d, z: dz / d, alive: p.state !== 'dead' }; }
function walk(e, mx, mz, speed, dt, turn = 8) { const l = Math.hypot(mx, mz) || 1; e.pos.x += mx / l * speed * dt; e.pos.z += mz / l * speed * dt; e.facing = angleDamp(e.facing, Math.atan2(mx, mz), turn, dt); }
function face(e, x, z, k, dt) { e.facing = angleDamp(e.facing, Math.atan2(x, z), k, dt); }
function hitPlayerIf(e, range, cone, dmg, o = {}) {
  const P = toPlayer(e), fx = Math.sin(e.facing), fz = Math.cos(e.facing);
  if (P.d > range || Math.abs(G.player.pos.y - e.pos.y) > 1.6) return null;
  if (cone > -1 && (P.x * fx + P.z * fz) < cone) return null;
  return G.hurtPlayer(e, dmg, o);
}
const telegraph = (e, k) => { e.tele = k; };

// ---- Wraith ----
function aiWraith(e, dt, ctx) {
  const P = toPlayer(e); e.boltCd -= dt; let tilt = 0;
  switch (e.state) {
    case 'idle': if (P.alive && P.d < 22) { e.state = 'chase'; e.t = 0; } else walk(e, Math.sin(e.phase * 0.3), Math.cos(e.phase * 0.3), 1.2, dt); break;
    case 'chase':
      face(e, P.x, P.z, 10, dt);
      if (P.d < 2.6 && e.cool <= 0 && ctx.tokens > 0) { ctx.tokens--; e.state = 'windup'; e.t = 0; break; }
      if (P.d > 6 && P.d < 13 && e.boltCd <= 0 && ctx.tokens > 0) { ctx.tokens--; e.state = 'cast'; e.t = 0; break; }
      if (P.d < 4.5 && (e.cool > 0 || ctx.tokens <= 0)) walk(e, -P.z * e.circleDir - (P.d < 2.6 ? P.x : 0), P.x * e.circleDir - (P.d < 2.6 ? P.z : 0), 2.2, dt);
      else walk(e, P.x, P.z, e.T.speed, dt);
      tilt = 0.15; break;
    case 'windup': face(e, P.x, P.z, 10, dt); telegraph(e, e.t / 0.6); tilt = -0.35 * Math.min(1, e.t / 0.6);
      if (e.t >= 0.6) { e.state = 'lunge'; e.t = 0; e.lx = P.x; e.lz = P.z; e.hitDone = false; } break;
    case 'lunge': { tilt = 0.6; const s = lerp(13, 4, Math.min(1, e.t / 0.26)); e.pos.x += e.lx * s * dt; e.pos.z += e.lz * s * dt; telegraph(e, 1);
      if (!e.hitDone && P.d < 1.4) { e.hitDone = true; hitPlayerIf(e, 1.6, -1, 12); }
      if (e.t >= 0.26) { e.state = 'recover'; e.t = 0; } break; }
    case 'cast': face(e, P.x, P.z, 10, dt); telegraph(e, e.t / 0.8);
      if (e.t >= 0.8) { fireBolt(e); e.boltCd = rnd(4, 6); e.state = 'recover'; e.t = 0; } break;
    case 'recover': telegraph(e, 0); if (e.t >= 0.6) { e.state = 'chase'; e.t = 0; e.cool = rnd(0.6, 1.4); } break;
  }
  e.tilt = tilt;
}
function animWraith(e, dt) {
  e.body.position.y = 0.12 + Math.sin(e.phase * 1.8) * 0.08; e.body.rotation.x = damp(e.body.rotation.x, e.state === 'hurt' ? -0.45 : e.tilt || 0, 14, dt);
  e.halo.rotation.z += dt * (e.state === 'cast' ? 5 : 0.6); e.core.rotation.y += dt * 1.5;
  const raise = e.state === 'windup' || e.state === 'cast' ? 1 : 0;
  e.hands.forEach((h, i) => { h.position.y = damp(h.position.y, 1.0 + raise * 0.6 + Math.sin(e.phase * 2 + i * 1.5) * 0.06, 10, dt); h.position.z = damp(h.position.z, 0.25 + (e.state === 'lunge' ? 0.5 : 0), 12, dt); });
  const k = e.tele || 0, c = k > 0 ? EMB : MG; e.coreMat.color.setHex(c); e.auraMat.color.setHex(c); e.eye.color.setHex(k > 0.5 ? 0xffffff : MG);
  e.aura.scale.setScalar(0.24 * (1 + k * 0.8 + Math.sin(e.phase * 4) * 0.05));
}
const bolts = [];
function fireBolt(e) {
  const from = new V(e.pos.x, e.pos.y + 1.6, e.pos.z), g = new THREE.Group(); g.add(new THREE.Mesh(GEO.sph, basic(0xffd0e8)), new THREE.Mesh(GEO.sph, glowMat(MG, 0.6)));
  g.children[0].scale.setScalar(0.14); g.children[1].scale.setScalar(0.34); g.position.copy(from); scene.add(g);
  const tgt = new V(G.player.pos.x, G.player.pos.y + 1.1, G.player.pos.z), vel = tgt.sub(from).normalize().multiplyScalar(9);
  bolts.push({ g, vel, life: 3.2, owner: e, reflected: false }); ringFacing(from, vel.clone().normalize(), MG, 1, 0.25);
}
function updateBolts(dt) {
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i]; b.life -= dt; const p = b.g.position;
    if (!b.reflected) { const tgt = new V(G.player.pos.x, G.player.pos.y + 1.1, G.player.pos.z).sub(p).normalize().multiplyScalar(9); b.vel.lerp(tgt, Math.min(1, dt * 1.2)); }
    p.addScaledVector(b.vel, dt); sp(GL, p.x, p.y, p.z, 0, 0, 0, b.reflected ? R.cyan : R.mag, 0.35, 0.3, 0.04, 1, 0, 0);
    let done = b.life <= 0 || p.y < heightAt(p.x, p.z);
    if (!done && !b.reflected) {
      const pp = G.player.pos; if (Math.hypot(p.x - pp.x, p.z - pp.z) < 0.8 && Math.abs(p.y - (pp.y + 1.1)) < 1.2) {
        const r = G.hurtPlayer(b.owner, 10, { from: p.clone().sub(b.vel) });
        if (r === 'parry' && b.owner.alive) { b.reflected = true; b.life = 2; b.vel = new V(b.owner.pos.x, b.owner.pos.y + 1.2, b.owner.pos.z).sub(p).normalize().multiplyScalar(16); b.g.children[1].material.color.setHex(LOOK.cyan); popNumber(p.clone(), 'Reflected!', 'info'); }
        else if (r !== 'dodge') done = true;
      }
    }
    if (!done && b.reflected) for (const e of enemies) { if (!e.alive) continue; if (Math.hypot(p.x - e.pos.x, p.z - e.pos.z) < e.radius + 0.4 && Math.abs(p.y - (e.pos.y + e.coreH)) < 1.4) { hurtEnemy(e, 30, { kind: 'spell', dir: b.vel.clone().setY(0).normalize(), push: 6, heavy: true, color: LOOK.cyan }); G.addCombo(1); done = true; break; } }
    if (done) { burst(GL, p, b.reflected ? R.cyan : R.mag, 14, { speed: 4, life: 0.4, size: [0.14, 0.03] }); flash(p, b.reflected ? LOOK.cyan : MG, 0.8); scene.remove(b.g); bolts.splice(i, 1); }
  }
}

// ---- Hound ----
function aiHound(e, dt, ctx) {
  const P = toPlayer(e); let tilt = 0;
  switch (e.state) {
    case 'idle': if (P.alive && P.d < 26) { e.state = 'chase'; e.t = 0; } break;
    case 'chase':
      if (P.d < 5.5 && e.cool <= 0 && ctx.hTokens > 0) { ctx.hTokens--; e.state = 'windup'; e.t = 0; break; }
      if (P.d < 6) walk(e, -P.z * e.circleDir + P.x * 0.2, P.x * e.circleDir + P.z * 0.2, 5, dt, 10);
      else walk(e, P.x + Math.sin(e.phase * 3) * 0.4, P.z + Math.cos(e.phase * 3) * 0.4, e.T.speed, dt, 10);
      e.running = 1; break;
    case 'windup': face(e, P.x, P.z, 14, dt); telegraph(e, e.t / 0.45); e.running = 0; tilt = -0.25;
      if (e.t >= 0.45) { e.state = 'dash'; e.t = 0; e.lx = P.x; e.lz = P.z; e.hitDone = false; } break;
    case 'dash': e.pos.x += e.lx * 15 * dt; e.pos.z += e.lz * 15 * dt; e.running = 1.5; tilt = 0.2; telegraph(e, 1);
      if (!e.hitDone && P.d < 1.3) { e.hitDone = true; hitPlayerIf(e, 1.5, -1, 8); }
      if (e.t >= 0.3) { e.state = 'recover'; e.t = 0; } break;
    case 'recover': telegraph(e, 0); e.running = 0.5; walk(e, -P.x, -P.z, 3, dt); if (e.t >= 0.6) { e.state = 'chase'; e.t = 0; e.cool = rnd(1.2, 2.2); e.circleDir *= -1; } break;
  }
  e.tilt = tilt;
}
function animHound(e, dt) {
  const r = e.state === 'hurt' ? 0 : (e.running || 0); e.run = damp(e.run || 0, r, 8, dt); e.ph = (e.ph || 0) + dt * 14 * e.run;
  e.legs.forEach((l, i) => { const ph = e.ph + (i < 2 ? 0 : Math.PI) + (i % 2) * 0.4; l.rotation.x = Math.sin(ph) * 0.8 * Math.min(1, e.run); });
  e.body.position.y = Math.abs(Math.sin(e.ph)) * 0.06 * e.run; e.body.rotation.x = damp(e.body.rotation.x, e.state === 'hurt' ? -0.4 : e.tilt || 0, 14, dt);
  e.tail.rotation.y = Math.sin(e.phase * 8) * 0.4; e.jaw.rotation.x = damp(e.jaw.rotation.x, e.state === 'dash' || e.state === 'windup' ? 0.5 : 0, 16, dt);
  e.chest.scale.y = 0.38 * (1 + Math.sin(e.phase * 4) * 0.04); const k = e.tele || 0; e.eye.color.setHex(k > 0 ? (k > 0.6 ? 0xffffff : EMB) : MG);
}

// ---- Brute ----
function aiBrute(e, dt, ctx) {
  const P = toPlayer(e); e.poundCd -= dt; e.chargeCd -= dt;
  switch (e.state) {
    case 'idle': if (P.alive && P.d < 22) { e.state = 'chase'; e.t = 0; } break;
    case 'chase': face(e, P.x, P.z, 4, dt);
      if (P.d < 4 && e.poundCd <= 0 && ctx.tokens > 0) { ctx.tokens--; e.state = 'pound'; e.t = 0; e.warn = decal(e.pos, 0xff3355, 3.8, 1.3, 0.35, true); break; }
      if (P.d < 2.8 && e.cool <= 0 && ctx.tokens > 0) { ctx.tokens--; e.state = 'punch'; e.t = 0; break; }
      if (P.d > 6 && P.d < 11 && e.chargeCd <= 0 && ctx.tokens > 0) { ctx.tokens--; e.state = 'chargeUp'; e.t = 0; break; }
      walk(e, P.x, P.z, e.T.speed, dt, 4); e.walking = 1; break;
    case 'punch': face(e, P.x, P.z, 6, dt); telegraph(e, Math.min(1, e.t / 0.7)); e.walking = 0;
      if (e.t >= 0.82 && !e.hitDone) { e.hitDone = true; e.pos.x += Math.sin(e.facing) * 0.4; e.pos.z += Math.cos(e.facing) * 0.4; hitPlayerIf(e, 2.8, 0.3, 18, { heavy: true }); shock(new V(e.pos.x + Math.sin(e.facing) * 1.5, 0, e.pos.z + Math.cos(e.facing) * 1.5), EMB, 1.6); G.shake = Math.max(G.shake, 0.2); }
      if (e.t >= 1.5) { e.state = 'chase'; e.t = 0; e.cool = rnd(1, 2); e.hitDone = false; telegraph(e, 0); } break;
    case 'pound': telegraph(e, Math.min(1, e.t / 1.0)); e.walking = 0;
      if (e.t >= 1.0 && !e.hitDone) { e.hitDone = true; const c = e.pos.clone(); shock(c, 0xff6a3a, 5); cracks(c, 0xff6a3a, 9, 2); burst(SM, c, R.dust, 30, { speed: 6, up: 1, life: 1.2, size: [0.5, 1.6], alpha: 0.5, flat: true }); flash(c.clone().setY(c.y + 0.5), 0xff6a3a, 2); G.shake = Math.max(G.shake, 0.55);
        if (toPlayer(e).d < 3.8) G.hurtPlayer(e, 22, { heavy: true }); if (e.warn) { scene.remove(e.warn); e.warn = null; } }
      if (e.t >= 2.0) { e.state = 'chase'; e.t = 0; e.poundCd = rnd(6, 8); e.hitDone = false; telegraph(e, 0); } break;
    case 'chargeUp': face(e, P.x, P.z, 8, dt); telegraph(e, e.t / 0.7); e.walking = 0; if (e.t >= 0.7) { e.state = 'charging'; e.t = 0; e.lx = Math.sin(e.facing); e.lz = Math.cos(e.facing); e.hitDone = false; } break;
    case 'charging': e.pos.x += e.lx * 11 * dt; e.pos.z += e.lz * 11 * dt; e.walking = 2; if (Math.random() < 0.6) burst(SM, e.pos, R.dust, 1, { speed: 1, up: 1, life: 0.7, size: [0.3, 0.9], alpha: 0.4 });
      if (!e.hitDone && toPlayer(e).d < 1.6) { e.hitDone = true; G.hurtPlayer(e, 20, { heavy: true }); }
      if (e.t >= 0.9) { e.state = 'chase'; e.t = 0; e.chargeCd = rnd(7, 9); telegraph(e, 0); } break;
  }
}
function animBrute(e, dt) {
  e.wph = (e.wph || 0) + dt * 6 * (e.walking || 0);
  e.body.rotation.z = Math.sin(e.wph) * 0.06 * Math.min(1, e.walking || 0); e.body.position.y = Math.abs(Math.sin(e.wph)) * 0.05;
  let aL = 0, aR = 0, lean = 0; const t = e.t;
  if (e.state === 'punch') { aR = t < 0.7 ? 0.9 * (t / 0.7) : t < 0.85 ? lerp(0.9, -1.6, (t - 0.7) / 0.15) : -1.6 * Math.max(0, 1 - (t - 0.85) / 0.65); lean = t > 0.7 && t < 1.2 ? 0.3 : -0.1; }
  else if (e.state === 'pound') { aL = aR = t < 1.0 ? -2.6 * easeOut(t / 1.0) : lerp(-2.6, -0.3, Math.min(1, (t - 1.0) / 0.12)); lean = t < 1.0 ? -0.25 : 0.4; }
  else if (e.state === 'charging' || e.state === 'chargeUp') { aL = aR = 0.6; lean = 0.45; }
  else if (e.state === 'hurt') lean = -0.3;
  e.arms[0].a.rotation.x = damp(e.arms[0].a.rotation.x, aL, 14, dt); e.arms[1].a.rotation.x = damp(e.arms[1].a.rotation.x, aR, 14, dt);
  e.body.rotation.x = damp(e.body.rotation.x, lean, 10, dt);
  const k = e.tele || 0; e.eye.color.setHex(k > 0 ? (k > 0.7 ? 0xffffff : 0xff6a3a) : 0xffb03a);
}

// ================= Update all =================
const ATTACK_STATES = ['windup', 'lunge', 'cast', 'punch', 'pound', 'chargeUp', 'charging'];
export function updateEnemies(dt) {
  const ctx = { tokens: 3 - enemies.filter((e) => e.alive && (e.type === 'wraith' || e.type === 'brute') && ATTACK_STATES.includes(e.state)).length,
    hTokens: 3 - enemies.filter((e) => e.alive && e.type === 'hound' && ['windup', 'dash'].includes(e.state)).length };
  for (const e of enemies) {
    if (!e.alive) continue;
    e.t += dt; e.phase += dt; e.flash = Math.max(0, e.flash - dt); e.cool = Math.max(0, e.cool - dt);
    if (e.spawnT > 0) { e.spawnT -= dt; e.root.scale.setScalar(e.baseScale * easeOut(1 - Math.max(0, e.spawnT) / 0.8) + 0.01); if (e.spawnT <= 0) { e.state = 'idle'; e.t = 0; } placeExtras(e); continue; }
    if (e.stun > 0) { e.stun -= dt; telegraph(e, 0); if (Math.random() < 0.4) { const a = G.time * 8; sp(GL, e.pos.x + Math.cos(a) * 0.45, e.pos.y + e.coreH + 0.9, e.pos.z + Math.sin(a) * 0.45, 0, 0.3, 0, R.storm, 0.3, 0.12, 0.03, 1, 0, 1); } if (e.stun <= 0) { e.state = 'chase'; e.t = 0; e.cool = 0.4; } }
    else if (e.state === 'hurt') { telegraph(e, 0); if (e.t >= (e.hurtT || 0.32)) { e.state = 'chase'; e.t = 0; e.cool = Math.max(e.cool, 0.3); } }
    else e.T.ai(e, dt, ctx);
    e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt; e.vel.multiplyScalar(Math.exp(-7 * dt)); pushOut(e.pos, e.radius);
    e.vy -= 26 * dt; e.lift += e.vy * dt; if (e.lift < 0) { e.lift = 0; e.vy = 0; }
    e.pos.y = heightAt(e.pos.x, e.pos.z) + e.lift; e.root.rotation.y = e.facing;
    e.T.anim(e, dt);
    const fl = e.flash > 0, k = e.tele || 0;
    e.mats.forEach((m) => { if (fl) { m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = 0.8; } else if (k > 0) { m.emissive.setHex(EMB); m.emissiveIntensity = 0.15 + k * 0.35 * (0.6 + 0.4 * Math.sin(e.t * 30)); } else if (e.stun > 0) { m.emissive.setHex(0xc9a8ff); m.emissiveIntensity = 0.3; } else m.emissiveIntensity = 0; });
    placeExtras(e);
  }
  const pl = G.player;
  for (let i = 0; i < enemies.length; i++) { const a = enemies[i]; if (!a.alive) continue;
    for (let j = i + 1; j < enemies.length; j++) { const b = enemies[j]; if (!b.alive) continue; const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), min = a.radius + b.radius; if (d < min && d > 1e-3) { const push = (min - d) / 2, wa = b.mass / (a.mass + b.mass), wb = 1 - wa; a.pos.x -= dx / d * push * 2 * wa; a.pos.z -= dz / d * push * 2 * wa; b.pos.x += dx / d * push * 2 * wb; b.pos.z += dz / d * push * 2 * wb; } }
    if (!pl.phasing) { const px = a.pos.x - pl.pos.x, pz = a.pos.z - pl.pos.z, pd = Math.hypot(px, pz), min = a.radius + 0.45; if (pd < min && pd > 1e-3) { if (a.mass > 5) { pl.pos.x = a.pos.x - px / pd * min; pl.pos.z = a.pos.z - pz / pd * min; } else { a.pos.x = pl.pos.x + px / pd * min; a.pos.z = pl.pos.z + pz / pd * min; } } } }
  updateBolts(dt);
}
function placeExtras(e) {
  const gy = heightAt(e.pos.x, e.pos.z);
  e.shadow.position.set(e.pos.x, gy + 0.04, e.pos.z); e.shadow.scale.setScalar(e.radius * 1.1 / (1 + e.lift * 0.4));
  const show = e.alive && e.hp < e.maxHp && !e.T.noBar; e.bar.visible = show;
  if (show) { e.bar.position.set(e.pos.x, e.pos.y + e.coreH + (e.T.barY ?? 1.0), e.pos.z); e.bar.quaternion.copy(camera.quaternion); e.barFill.scale.x = Math.max(0.001, e.hp / e.maxHp); e.bar.scale.setScalar(e.T.barS ?? 1); }
  if (e.warn) e.warn.position.set(e.pos.x, gy + 0.05, e.pos.z);
}

// ================= Endless waves (after the zone is cleared) =================
const WAVES = [['wraith', 'wraith', 'wraith'], ['hound', 'hound', 'hound', 'wraith'], ['brute', 'wraith', 'wraith'], ['hound', 'hound', 'hound', 'brute'], ['wraith', 'wraith', 'brute', 'hound', 'hound']];
const W = { queue: [], spawnT: 0, between: 2.5, active: false, hp: 1 };
export function updateWaves(dt) {
  if (W.queue.length) { W.spawnT -= dt; if (W.spawnT <= 0) { W.spawnT = 0.45; const pt = spawnPoint(); spawnEnemy(W.queue.shift(), pt.x, pt.z, W.hp); } return; }
  if (W.active && enemies.every((e) => !e.alive)) { W.active = false; W.between = 4; G.toast(`Wave ${G.wave} cleared`); G.player.hp = Math.min(G.player.maxHp, G.player.hp + 20); }
  if (!W.active) { W.between -= dt; if (W.between <= 0) {
    G.wave++; const n = G.wave; let list;
    if (n <= WAVES.length) list = WAVES[n - 1].slice(); else { const pool = ['wraith', 'wraith', 'hound', 'hound', 'brute']; list = []; for (let i = 0; i < Math.min(8, 4 + Math.floor(n / 2)); i++) list.push(pool[Math.floor(Math.random() * pool.length)]); }
    W.hp = 1 + Math.max(0, n - 3) * 0.1; W.queue = list; W.spawnT = 0.2; W.active = true; G.toast(`Endless rift · wave ${n}`, 1.8);
  } }
}
function spawnPoint() {
  const p = G.player.pos;
  for (let i = 0; i < 40; i++) { const a = Math.random() * TAU, r = rnd(13, 24), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (Math.hypot(x, z) > PLAY_RADIUS - 4 || !isFree(x, z, 1.4)) continue; return { x, z }; }
  return { x: rnd(-20, 20), z: rnd(-20, 20) };
}
