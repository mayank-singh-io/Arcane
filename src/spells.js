import { THREE, V, TAU, clamp, lerp, rnd, G, scene, camera, toon, basic, glowMat, mesh, GEO, OUTLINE } from './core.js';
import { GL, SM, R, sp, burst, converge, addFx, tick, after, flash, fxLight, shock, ringFacing, decal, cracks, bolt, magicCircle, beam, proj, groundFire, debris, crescentGeo, popNumber } from './fx.js';
import { heightAt } from './world.js';
import { player, hero, playAction, POSES, prep, findTarget, wantDir, coreOf } from './hero.js';
import { hurtEnemy } from './enemies.js';

// ---------- Colour ramps ----------
const rmp = (...h) => h.map((x) => new THREE.Color(x));
const RV = rmp(0xffffff, 0xe0c8ff, 0x9a5cff, 0x4a1a8a, 0x14081f), RW = rmp(0xffffff, 0xc8ecff, 0x4fa8ff, 0x1a4a9a), RWIND = rmp(0xffffff, 0xe8fff2, 0xbff5d8, 0x6fae96);
const REARTH = rmp(0xfff1c0, 0xd8b880, 0xa0783a, 0x4a3a2a), RCRY = rmp(0xffffff, 0xffd0f4, 0xff7ae0, 0x8a3ad0), RP = rmp(0xffffff, 0xffd0e8, 0xff9ad5, 0xd05a9a);
const RSTEAM = rmp(0xffffff, 0xe8eef4, 0xb0bcc8, 0x5a6472), RBLK = rmp(0x3a1a5a, 0x1e0e30, 0x100818, 0x141a2e), RCLOUD = rmp(0x3a3a50, 0x2a2a3e, 0x1a2033), RMIST = rmp(0xe8fbff, 0x9fd8f0, 0x34507a);

// ---------- Elements ----------
export const ELEMENTS = {
  fire: { name: 'Fire', spell: 'Flame Burst', color: 0xff7a2e, css: '#ff7a2e', cost: 28, ramp: R.fire },
  frost: { name: 'Frost', spell: 'Frost Nova', color: 0x8fe3ff, css: '#8fe3ff', cost: 32, ramp: R.ice },
  storm: { name: 'Storm', spell: 'Chain Lightning', color: 0xc9a8ff, css: '#c9a8ff', cost: 30, ramp: R.storm },
  void: { name: 'Void', spell: 'Gravity Well', color: 0x9a5cff, css: '#9a5cff', cost: 30, ramp: RV },
  light: { name: 'Light', spell: 'Radiant Lance', color: 0xffd27a, css: '#ffd27a', cost: 26, ramp: R.gold },
  earth: { name: 'Earth', spell: 'Stone Spikes', color: 0xc8a26a, css: '#c8a26a', cost: 28, ramp: REARTH },
  wind: { name: 'Wind', spell: 'Gale Blades', color: 0xbff5d8, css: '#bff5d8', cost: 24, ramp: RWIND },
  water: { name: 'Water', spell: 'Tidal Wave', color: 0x4fa8ff, css: '#4fa8ff', cost: 30, ramp: RW },
  nature: { name: 'Nature', spell: 'Thorn Bloom', color: 0x6fd36a, css: '#6fd36a', cost: 28, ramp: R.green },
  crystal: { name: 'Crystal', spell: 'Prism Shards', color: 0xff7ae0, css: '#ff7ae0', cost: 26, ramp: RCRY },
};
export const ORDER = Object.keys(ELEMENTS);
export const slots = { a: 'fire', b: 'frost' };
const pairKey = (a, b) => [a, b].sort().join('+');
player.mana = 100; player.maxMana = 100;
const cd = {}, fcd = {};
let sinceCast = 99, pending = null, power = 1, powerT = 0;

// ---------- Helpers ----------
const live = () => G.enemies.filter((e) => e.alive && e.spawnT <= 0);
const inRadius = (c, r) => live().filter((e) => Math.hypot(e.pos.x - c.x, e.pos.z - c.z) < r + e.radius);
const nearest = (c, r) => { let b = null, bd = r; for (const e of live()) { const d = Math.hypot(e.pos.x - c.x, e.pos.z - c.z); if (d < bd) { bd = d; b = e; } } return b; };
function inCone(o, dir, range, cos) { return live().filter((e) => { const dx = e.pos.x - o.x, dz = e.pos.z - o.z, d = Math.hypot(dx, dz); return d < range + e.radius && d > 0.01 && (dx * dir.x + dz * dir.z) / d > cos; }); }
function onLine(a, dir, len, w) { return live().filter((e) => { const dx = e.pos.x - a.x, dz = e.pos.z - a.z, al = dx * dir.x + dz * dir.z, lat = Math.abs(dx * dir.z - dz * dir.x); return al > -0.5 && al < len && lat < w + e.radius; }); }
function hit(e, dmg, col, o = {}) {
  if (!e.alive) return; const f = o.from || player.pos, dx = e.pos.x - f.x, dz = e.pos.z - f.z, d = Math.hypot(dx, dz) || 1;
  hurtEnemy(e, Math.round(dmg * power), { kind: 'spell', dir: o.dir || { x: dx / d, z: dz / d }, push: o.push ?? 3, heavy: o.heavy, up: o.up, light: o.light, color: col });
}
function hits(n, stop = 0.06, shake = 0.25) { if (n) { G.addCombo(n); G.hitstop = Math.max(G.hitstop, stop); G.shake = Math.max(G.shake, shake); } }
function glowAt(p, c, i, life = 0.4) { fxLight.position.copy(p); fxLight.color.set(c); addFx(life, (k) => { fxLight.intensity = i * 3 * (1 - k); }); }
function sky(c, k = 1) { G.skyFlash = Math.max(G.skyFlash, k); G.skyCol.set(c); }
function pull(e, dx, dz) { e.pos.x += dx; e.pos.z += dz; if (e._lp) { e._lp.x += dx; e._lp.z += dz; } }
const handL = () => hero.lArm.hand.getWorldPosition(new V());
function makeCtx(range) {
  const w = wantDir(new V()), t = findTarget(w, range), f = new V(Math.sin(player.facing), 0, Math.cos(player.facing));
  const pt = t ? t.pos.clone() : player.pos.clone().addScaledVector(f, Math.min(range, 8)); pt.y = heightAt(pt.x, pt.z);
  return { t, pt, f, hand: handL() };
}
function bigImpact(p, col, ramp, s = 1) {
  shock(p, 0xffffff, 3 * s, 0.3); shock(p, col, 6 * s, 0.6); cracks(p, col, 10, 2.2 * s); flash(p.clone().setY(p.y + 0.6), col, 2.6 * s, 0.3); glowAt(p.clone().setY(p.y + 1.5), col, 12 * s, 0.6);
  burst(GL, p, ramp, 70 * s, { speed: 9, up: 3, life: 0.8, size: [0.25, 0.9] }); burst(SM, p, R.dust, 30, { speed: 7, up: 1, life: 1.3, size: [0.5, 1.8], alpha: 0.5, flat: true });
  debris(p, 6, 0x4a4552); G.shake = Math.max(G.shake, 0.55); G.hitstop = Math.max(G.hitstop, 0.1);
}

// ---------- Status effects (burn, freeze, root, poison, wet, black flame) ----------
const st = (e) => e.st || (e.st = { burn: 0, freeze: 0, root: 0, poison: 0, wet: 0, dark: 0, tick: 0.5, spread: 1 });
export function applyStatus(e, k, t) { if (!e.alive) return; const s = st(e); s[k] = Math.max(s[k], t); if (k === 'root' && !s.rootFx) s.rootFx = rootRing(); }
function rootRing() {
  const g = new THREE.Group(), m = toon(0x3f6a2a); scene.add(g);
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, c = mesh(new THREE.ConeGeometry(0.08, 0.9, 5), m, g, Math.cos(a) * 0.55, 0.35, Math.sin(a) * 0.55, { rot: [Math.sin(a) * -0.5, 0, Math.cos(a) * 0.5], ol: 1.1 }); c.userData.a = a; }
  return g;
}
const SPIKE = new THREE.ConeGeometry(0.22, 1.4, 6).translate(0, 0.7, 0), iceM = toon(0xbfefff, { emissive: 0x2a7fb0, emissiveIntensity: 0.5 }), rockM = toon(0x6e665c), thornM = toon(0x3f6a2a);
function spike(x, z, s, a, delay, hold, mat = iceM, tilt = 0.4, onUp) {
  const m = mesh(SPIKE, mat, scene, x, heightAt(x, z) - 0.05, z, { rot: [Math.sin(a) * tilt, rnd(0, TAU) * 0, -Math.cos(a) * tilt], ol: 1.08 }); m.scale.set(s, 0.01, s);
  let up = false; const tot = delay + hold + 0.35;
  addFx(tot, (k) => { const t = k * tot - delay; let sy = 0.01; if (t > 0) { if (!up) { up = true; onUp && onUp(); } sy = t < 0.1 ? Math.min(1, t / 0.1) : t < hold ? 1 : Math.max(0.01, 1 - (t - hold) / 0.3); } m.scale.set(s, s * sy, s); },
    () => { scene.remove(m); if (mat === iceM) burst(GL, new V(x, heightAt(x, z) + 0.6 * s, z), R.ice, 4, { speed: 4, up: 3, life: 0.6, size: [0.1, 0.03], grav: 14 }); });
}
function iceShell(e, t) { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; spike(e.pos.x + Math.cos(a) * (e.radius + 0.1), e.pos.z + Math.sin(a) * (e.radius + 0.1), 0.6 + e.radius * 0.4, a, 0, t, iceM, 0.5); } }
function dot(e, amt, col) { hurtEnemy(e, amt, { kind: 'spell', light: true, color: col }); }
function updStatuses(dt) {
  for (const e of G.enemies) {
    if (!e.alive) { if (e.st && e.st.rootFx) { scene.remove(e.st.rootFx); e.st.rootFx = null; } continue; }
    if (!e._lp) e._lp = e.pos.clone();
    const s = e.st;
    if (s) {
      const f = s.root > 0 ? 0 : s.freeze > 0 ? 0.35 : 1;
      if (f < 1) { e.pos.x = e._lp.x + (e.pos.x - e._lp.x) * f; e.pos.z = e._lp.z + (e.pos.z - e._lp.z) * f; e.pos.y = heightAt(e.pos.x, e.pos.z) + e.lift; }
      for (const k of ['burn', 'freeze', 'root', 'poison', 'wet', 'dark']) s[k] = Math.max(0, s[k] - dt);
      s.tick -= dt;
      if (s.tick <= 0) { s.tick = 0.5; if (s.burn > 0) dot(e, 3, 0xff7a2e); if (s.poison > 0) dot(e, 4, 0x6fd36a); if (s.dark > 0) dot(e, 6, 0x9a5cff); }
      if (s.dark > 0) { s.spread -= dt; if (s.spread <= 0) { s.spread = 1; for (const o of inRadius(e.pos, 3)) if (o !== e && (!o.st || o.st.dark <= 0)) { applyStatus(o, 'dark', 4); bolt(coreOf(e), coreOf(o), 0.2, 0.6, 0x8a3aff); } } }
      const c = coreOf(e);
      if (s.burn > 0 && Math.random() < 0.6) sp(GL, c.x + rnd(-0.4, 0.4), c.y + rnd(-0.6, 0.5), c.z + rnd(-0.4, 0.4), 0, rnd(1, 2), 0, R.fire, 0.5, rnd(0.2, 0.35), 0.05, 0.9, -1, 1);
      if (s.freeze > 0 && Math.random() < 0.25) sp(GL, c.x + rnd(-0.5, 0.5), c.y + 0.3, c.z + rnd(-0.5, 0.5), 0, 0.3, 0, R.ice, 0.8, 0.08, 0.08, 1, 2, 1);
      if (s.poison > 0 && Math.random() < 0.3) sp(GL, c.x + rnd(-0.4, 0.4), c.y + rnd(-0.3, 0.5), c.z + rnd(-0.4, 0.4), 0, 0.8, 0, R.green, 0.6, 0.1, 0.18, 0.9, 0, 1);
      if (s.wet > 0 && Math.random() < 0.3) sp(GL, c.x + rnd(-0.4, 0.4), c.y + rnd(-0.3, 0.6), c.z + rnd(-0.4, 0.4), 0, -1.5, 0, RW, 0.5, 0.07, 0.05, 1, 6, 0.5);
      if (s.dark > 0) { if (Math.random() < 0.5) sp(SM, c.x + rnd(-0.4, 0.4), c.y + rnd(-0.6, 0.4), c.z + rnd(-0.4, 0.4), 0, rnd(1, 2), 0, RBLK, 0.7, 0.35, 0.1, 0.85, -1, 1); if (Math.random() < 0.3) sp(GL, c.x + rnd(-0.4, 0.4), c.y, c.z + rnd(-0.4, 0.4), 0, 1.5, 0, RV, 0.5, 0.15, 0.03, 1, -1, 1); }
      if (s.rootFx) { if (s.root > 0) { s.rootFx.position.set(e.pos.x, heightAt(e.pos.x, e.pos.z), e.pos.z); s.rootFx.scale.setScalar(Math.min(1, s.root * 4) * (0.8 + e.radius * 0.5)); } else { scene.remove(s.rootFx); s.rootFx = null; } }
      if (e.flash <= 0 && !(e.tele > 0) && !(e.stun > 0)) {
        let hex = 0, i = 0;
        if (s.freeze > 0) { hex = 0x6fd8ff; i = 0.45; } else if (s.dark > 0) { hex = 0x8a3aff; i = 0.4; } else if (s.burn > 0) { hex = 0xff6a2a; i = 0.3 + Math.random() * 0.15; }
        else if (s.poison > 0) { hex = 0x5fd06a; i = 0.3; } else if (s.root > 0) { hex = 0x5f8a45; i = 0.25; } else if (s.wet > 0) { hex = 0x3f8fd0; i = 0.2; }
        if (i > 0) e.mats.forEach((m) => { m.emissive.setHex(hex); m.emissiveIntensity = i; });
      }
    }
    e._lp.copy(e.pos);
  }
}

// ---------- Cast poses ----------
const { P0, X } = POSES;
const GATH = { hipY: -0.18, spY: -0.75, spX: 0.1, rSx: 0.25, rSz: -0.1, rE: -1.4, rWx: 0.6, lSx: -0.35, lSz: 0.75, lE: -1.5, lTx: -0.4, lK: 0.45, rTx: 0.35, rK: 0.4, hdY: 0.5 };
const THR = { hipY: -0.22, spY: 0.15, spX: 0.2, rSx: -1.5, rSy: 0.12, rSz: 0, rE: 0, rWx: 0.6, lSx: -1.5, lSy: -0.12, lSz: 0, lE: 0, lTx: -0.7, lK: 0.8, rTx: 0.45, rK: 0.45, fwd: 0.3 };
const RAISE = { up: 0.06, spX: -0.15, lSx: -3.0, lSz: 0.25, lE: -0.2, rSx: -0.2, rSz: -0.5, rE: -0.4, hdX: -0.3 };
const KNEEL = { hipY: -0.46, spX: 0.6, lSx: -0.65, lSz: 0.15, lE: -0.1, lWx: -0.4, rSx: 0.3, rSz: -0.6, rE: -0.3, rWx: -0.3, lTx: -1.25, lK: 1.6, rTx: 0.25, rK: 1.75, hdX: 0.2, fwd: 0.15 };
const SKY = { up: 0.05, spY: -0.35, spX: -0.2, lSx: -3.05, lSz: 0.1, lE: 0, rSx: 0.25, rSz: -0.3, rE: -0.3, hdX: -0.35, lTx: -0.2, lK: 0.15, rTx: 0.25, rK: 0.15 };
const POINT = { hipY: -0.15, spY: -0.5, spX: 0.25, lSx: -1.45, lSy: 0.5, lSz: 0, lE: 0, rSx: 0.4, rSz: -0.35, rE: -0.3, lTx: -0.5, lK: 0.5, rTx: 0.4, rK: 0.4 };
const SPREAD = { up: 0.05, spX: -0.15, lSx: -0.5, lSz: 1.3, lE: -0.2, rSx: -0.5, rSz: -1.3, rE: -0.2, rWx: 0.2, hdX: -0.15 };
const PALMW = { hipY: -0.15, spY: 0.65, spX: 0.05, lSx: 0.35, lSz: 0.35, lE: -1.5, lWx: -0.4, rSx: -0.6, rSz: -0.5, rE: -0.5, lTx: -0.3, lK: 0.35, rTx: 0.35, rK: 0.4 };
const PALMT = { hipY: -0.2, spY: -0.7, spX: 0.2, lSx: -1.55, lSy: 0.6, lSz: 0, lE: 0, lWx: -0.5, rSx: 0.3, rSz: -0.4, rE: -0.3, lTx: -0.7, lK: 0.8, rTx: 0.45, rK: 0.45, fwd: 0.25 };
const TWOUP = { up: 0.05, spX: -0.25, lSx: -2.9, lSz: 0.35, lE: -0.1, rSx: -2.9, rSz: -0.35, rE: -0.1, rWx: 0, hdX: -0.45, lTx: -0.15, lK: 0.1, rTx: 0.2, rK: 0.1 };
const FUSE = { hipY: -0.22, spX: 0.25, lSx: -1.5, lSz: 0.3, lE: 0, lWx: -0.5, rSx: -1.5, rSz: -0.3, rE: 0, rWx: 0.6, lTx: -0.7, lK: 0.8, rTx: 0.45, rK: 0.45, fwd: 0.3 };
const T = {
  thrust: [[[0, {}], [0.28, GATH], [0.36, GATH, 'linear'], [0.44, THR, 'snap'], [0.9, THR], [1.3, {}]], 0.44, 1.3],
  slam: [[[0, {}], [0.28, RAISE], [0.34, RAISE, 'linear'], [0.43, KNEEL, 'snap'], [0.95, KNEEL], [1.45, {}]], 0.43, 1.45],
  sky: [[[0, {}], [0.32, SKY], [0.38, SKY, 'linear'], [0.46, POINT, 'snap'], [0.9, POINT], [1.3, {}]], 0.46, 1.3],
  palm: [[[0, {}], [0.25, PALMW], [0.32, PALMW, 'linear'], [0.4, PALMT, 'snap'], [0.8, PALMT], [1.15, {}]], 0.4, 1.15],
  quick: [[[0, {}], [0.14, PALMW], [0.22, PALMT, 'snap'], [0.55, PALMT], [0.85, {}]], 0.22, 0.85],
  spread: [[[0, {}], [0.3, SPREAD], [0.4, SPREAD, 'linear'], [0.48, POINT, 'snap'], [0.9, POINT], [1.25, {}]], 0.48, 1.25],
  fuse: [[[0, {}], [0.4, TWOUP], [0.5, TWOUP, 'linear'], [0.6, FUSE, 'snap'], [1.05, FUSE], [1.5, {}]], 0.6, 1.5],
};

// ---------- Base spells ----------
function voidOrb() {
  const g = new THREE.Group(), core = new THREE.Mesh(GEO.sph, basic(0x000000)), rim = new THREE.Mesh(GEO.sph, glowMat(0x9a5cff, 0.4)), acc = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.9, 48), glowMat(0x9a5cff, 0.7, THREE.DoubleSide));
  g.add(core, rim, acc); let s = 0.35;
  const o = { g, set(v) { s = v; core.scale.setScalar(v); rim.scale.setScalar(v * 1.15); acc.scale.setScalar(v); }, spin() { acc.quaternion.copy(camera.quaternion); acc.rotateX(1.15); acc.rotateZ(G.time * 3); } };
  o.set(s); return o;
}
function windBlade(start, yaw) {
  const f = new V(Math.sin(yaw), 0, Math.cos(yaw)), g = new THREE.Group(), cg = crescentGeo(0.9, 0.35); cg.rotateY(-Math.PI / 2); cg.translate(0, 0, -0.6);
  g.add(new THREE.Mesh(cg, glowMat(0xbff5d8, 0.85, THREE.DoubleSide))); g.rotation.order = 'YXZ'; g.rotation.set(0, yaw, Math.PI / 2); g.position.copy(start); scene.add(g);
  const hs = new Set(); let n = 0;
  addFx(0.5, (k) => { const d = k * 12; g.position.copy(start).addScaledVector(f, d); burst(GL, g.position, RWIND, 2, { speed: 1, life: 0.4, size: [0.15, 0.03], radius: 0.6 });
    for (const e of live()) { if (hs.has(e)) continue; const dx = e.pos.x - start.x, dz = e.pos.z - start.z, al = dx * f.x + dz * f.z, lat = Math.abs(dx * f.z - dz * f.x); if (al > 0 && al < d + 0.4 && lat < 1.3 + e.radius) { hs.add(e); hit(e, 12, 0xbff5d8, { dir: f, push: 10 }); n++; G.addCombo(1); } } }, () => scene.remove(g));
}
function shard(from, e, fwd, delay) {
  after(delay, () => {
    const g = new THREE.Group(); mesh(new THREE.OctahedronGeometry(0.12, 0), toon(0xff9aea, { emissive: 0xff7ae0, emissiveIntensity: 0.6 }), g, 0, 0, 0, { scale: [0.7, 0.7, 2.4], ol: 1.1 }); g.add(new THREE.Mesh(GEO.sph, glowMat(0xff7ae0, 0.4))); g.children[1].scale.setScalar(0.25);
    const to = e && e.alive ? coreOf(e) : from.clone().addScaledVector(fwd, 9);
    proj(g, from, to, 0.3, 0.9, (p) => sp(GL, p.x, p.y, p.z, 0, 0, 0, RCRY, 0.3, 0.2, 0.02, 1, 0, 0), () => { burst(GL, to, RCRY, 14, { speed: 4, life: 0.4, size: [0.12, 0.03] }); flash(to, 0xff7ae0, 0.6); if (e && e.alive) { hit(e, 9, 0xff7ae0, { push: 2 }); G.addCombo(1); } });
  });
}
const BASE = {
  fire: { pose: 'thrust', range: 7, fn(c) {
    flash(handL(), 0xffb347, 1.3); const f = c.f;
    tick(0.45, (dt, k) => { const o = handL(); for (let i = 0; i < 7; i++) { const s = rnd(7, 11); sp(GL, o.x, o.y, o.z, f.x * s + rnd(-1, 1) * (1 + k * 1.5), rnd(-0.4, 1), f.z * s + rnd(-1, 1) * (1 + k * 1.5), R.fire, rnd(0.4, 0.6), rnd(0.18, 0.3), rnd(1.1, 1.6), 0.9, -2.5, 1.6); }
      if (Math.random() < 0.5) { const s = rnd(6, 8); sp(SM, o.x, o.y, o.z, f.x * s, 1.2, f.z * s, R.smoke, 1.2, 0.5, 2.2, 0.4, -0.6, 1.8); } fxLight.position.copy(o).addScaledVector(f, 3); fxLight.color.set(0xff7a2e); fxLight.intensity = 20; }, () => { fxLight.intensity = 0; });
    after(0.12, () => { let n = 0; for (const e of inCone(player.pos, f, 7.2, 0.55)) { hit(e, 14, 0xff7a2e, { push: 4 }); applyStatus(e, 'burn', 3); groundFire(e.pos.clone(), 1.8); n++; } hits(n); });
  } },
  frost: { pose: 'slam', range: 6, fn() {
    const p = handL(); p.y = heightAt(p.x, p.z);
    magicCircle(scene, p.clone().setY(p.y + 0.07), false, 0x8fe3ff, 1.1, 1.6); decal(p, 0xcff6ff, 4.6, 2.4, 0.45);
    [[0.9, 9], [1.9, 13], [3, 17]].forEach(([r, n]) => { for (let i = 0; i < n; i++) { const a = i / n * TAU + Math.random() * 0.3, rr = r + rnd(0, 0.35); spike(p.x + Math.cos(a) * rr, p.z + Math.sin(a) * rr, (0.55 + Math.random() * 0.5) * (1.15 - r * 0.08), a, rr * 0.07, 0.85); } });
    shock(p, 0xdff8ff, 5.2, 0.5); flash(p.clone().setY(p.y + 0.5), 0x8fe3ff, 1.8); burst(GL, p, RMIST, 30, { speed: 7, up: 0.5, life: 1, size: [0.5, 1.8], alpha: 0.5, flat: true }); burst(GL, p, R.ice, 40, { speed: 9, up: 3, life: 0.7, size: [0.1, 0.03], grav: 8 });
    let n = 0; for (const e of inRadius(p, 5.4)) { hit(e, 12, 0x8fe3ff, { push: 5 }); applyStatus(e, 'freeze', 3); n++; } hits(n, 0.07, 0.35);
  } },
  storm: { pose: 'sky', range: 14, fn(c) {
    sky(0x8a7ac0); const hand = handL(); bolt(hand, hand.clone().add(new V(0, 8, 0)), 0.15, 0.9);
    const first = c.t && c.t.alive ? c.t : findTarget(c.f, 14);
    if (!first) { const to = c.pt.clone().setY(c.pt.y + 0.1); bolt(new V(to.x, to.y + 10, to.z), to, 0.35, 1.5); shock(to, 0xc9a8ff, 2.2); for (const e of inRadius(to, 2.2)) hit(e, 12, 0xc9a8ff); return; }
    const chain = [first], anyWet = live().some((e) => e.st && e.st.wet > 0), max = anyWet ? 7 : 4;
    while (chain.length < max) { const last = chain[chain.length - 1]; let nx = null, bd = 6.5; for (const e of live()) { if (chain.includes(e)) continue; const d = e.pos.distanceTo(last.pos) - (e.st && e.st.wet > 0 ? 2 : 0); if (d < bd) { bd = d; nx = e; } } if (!nx) break; chain.push(nx); }
    let from = new V(first.pos.x, first.pos.y + 10, first.pos.z);
    chain.forEach((e, n) => after(n * 0.08, () => { if (!e.alive) return; const to = coreOf(e), wet = e.st && e.st.wet > 0; bolt(from.clone(), to, 0.4, n ? 1.1 : 1.7); flash(to, 0xc9a8ff, 1.2); shock(e.pos, 0xc9a8ff, 2); burst(GL, to, R.storm, 24, { speed: 6, life: 0.45, size: [0.12, 0.03] });
      hit(e, Math.round([18, 14, 12, 10, 9, 8, 8][n] * (wet ? 1.6 : 1)), 0xc9a8ff, { push: 2 }); e.stun = Math.max(e.stun, 1); if (wet) popNumber(to.clone().setY(to.y + 0.6), 'Conducted!', 'info'); from = to; G.addCombo(1); G.shake = Math.max(G.shake, 0.25); }));
    G.hitstop = Math.max(G.hitstop, 0.05);
  } },
  void: { pose: 'palm', range: 12, fn(c) {
    const a = handL(), pt = c.pt.clone().setY(c.pt.y + 1), orb = voidOrb();
    proj(orb.g, a, pt, 0.35, 0.6, () => orb.spin(), () => { scene.add(orb.g); orb.g.position.copy(pt);
      tick(1.6, (dt, k) => { orb.set(0.35 + k * 0.3); orb.spin(); for (let i = 0; i < 4; i++) { const an = Math.random() * TAU, r = rnd(1.5, 4), x = pt.x + Math.cos(an) * r, z = pt.z + Math.sin(an) * r; sp(GL, x, pt.y + rnd(-1, 1), z, (pt.x - x) * 1.8 - Math.sin(an) * 2, 0, (pt.z - z) * 1.8 + Math.cos(an) * 2, RV, 0.45, 0.2, 0.04, 1, 0, 0); }
        for (const e of inRadius(pt, 6)) { const dx = pt.x - e.pos.x, dz = pt.z - e.pos.z, d = Math.hypot(dx, dz) || 1; e.vel.x += dx / d * 16 * dt / e.mass; e.vel.z += dz / d * 16 * dt / e.mass; } },
      () => { scene.remove(orb.g); flash(pt, 0x9a5cff, 2.4, 0.25); flash(pt, 0xffffff, 1.2, 0.12); shock(pt, 0x9a5cff, 4); burst(GL, pt, RV, 60, { speed: 8, life: 0.6, size: [0.25, 0.6] }); glowAt(pt, 0x9a5cff, 8);
        let n = 0; for (const e of inRadius(pt, 3.5)) { hit(e, 24, 0x9a5cff, { from: pt, push: 6, heavy: true, up: 3 }); n++; } hits(n, 0.08, 0.4); }); });
  } },
  light: { pose: 'quick', range: 18, fn(c) {
    const a = handL(), dir = (c.t && c.t.alive ? coreOf(c.t) : a.clone().add(c.f)).sub(a).normalize(), b = a.clone().addScaledVector(dir, 18);
    beam(a, b, 0xffd27a, 1.3, 0.45); beam(a, b, 0xffffff, 0.5, 0.3); flash(a, 0xffffff, 1); ringFacing(a, dir, 0xffd27a, 1.5, 0.3); glowAt(a, 0xffd27a, 8, 0.3);
    let n = 0; for (const e of live()) { const cc = coreOf(e), t = clamp(cc.clone().sub(a).dot(dir), 0, 18), d = a.clone().addScaledVector(dir, t).distanceTo(cc);
      if (d < 0.9 + e.radius) { hit(e, 24, 0xffd27a, { dir: { x: dir.x, z: dir.z }, push: 4 }); e.stun = Math.max(e.stun, 0.4); burst(GL, cc, R.gold, 20, { speed: 6, life: 0.5, size: [0.15, 0.04] }); n++; } } hits(n);
  } },
  earth: { pose: 'slam', range: 10, fn(c) {
    const o = player.pos.clone(), f = c.t && c.t.alive ? c.t.pos.clone().sub(o).setY(0).normalize() : c.f.clone();
    for (let d = 1; d < 10; d += 0.55) { const q = o.clone().addScaledVector(f, d); spike(q.x + rnd(-0.25, 0.25), q.z + rnd(-0.25, 0.25), lerp(0.8, 1.4, d / 10), Math.atan2(f.z, f.x), d * 0.035, 0.7, rockM, 0.25, () => burst(SM, q, R.dust, 2, { speed: 2, up: 1, life: 0.7, size: [0.2, 0.7], alpha: 0.4 })); }
    const hs = new Set(); tick(0.4, (dt, k) => { const reach = k * 10; for (const e of onLine(o, f, 10, 1.3)) { if (hs.has(e)) continue; const al = (e.pos.x - o.x) * f.x + (e.pos.z - o.z) * f.z; if (al <= reach) { hs.add(e); hit(e, 20, 0xc8a26a, { dir: f, push: 2, up: 6, heavy: true }); G.addCombo(1); G.shake = Math.max(G.shake, 0.2); } } });
    G.shake = Math.max(G.shake, 0.3);
  } },
  wind: { pose: 'quick', range: 10, fn() { const o = player.pos.clone().add(new V(0, 1.1, 0)); [-0.3, 0, 0.3].forEach((off, i) => after(i * 0.05, () => windBlade(o.clone(), player.facing + off))); burst(GL, o, RWIND, 20, { speed: 5, life: 0.5, size: [0.2, 0.04] }); } },
  water: { pose: 'thrust', range: 9, fn(c) {
    const f = c.f.clone(), right = new V(f.z, 0, -f.x), start = player.pos.clone().addScaledVector(f, 1), g = new THREE.Group();
    const wm = toon(0x4fa8ff, { emissive: 0x1a4a9a, emissiveIntensity: 0.4, transparent: true, opacity: 0.8 }); mesh(new THREE.BoxGeometry(6, 2.2, 0.7), wm, g, 0, 1.1, 0, { ol: 1.03 }); mesh(new THREE.BoxGeometry(6.1, 0.25, 0.9), glowMat(0xffffff, 0.6), g, 0, 2.2, 0.1);
    g.rotation.y = player.facing; scene.add(g); const hs = new Set();
    addFx(0.9, (k) => { const d = k * 10; g.position.copy(start).addScaledVector(f, d); g.position.y = heightAt(g.position.x, g.position.z); g.scale.set(1, Math.sin(Math.PI * Math.min(1, k * 1.2)) + 0.05, 1);
      for (let i = 0; i < 6; i++) { const q = g.position.clone().addScaledVector(right, rnd(-3, 3)); sp(GL, q.x, q.y + 2.1 * g.scale.y, q.z, f.x * 4 + rnd(-1, 1), rnd(1, 3), f.z * 4 + rnd(-1, 1), RW, 0.5, 0.15, 0.05, 1, 8, 1); }
      for (const e of live()) { if (hs.has(e)) continue; const dx = e.pos.x - start.x, dz = e.pos.z - start.z, al = dx * f.x + dz * f.z, lat = Math.abs(dx * f.z - dz * f.x); if (al > 0 && al < d + 0.5 && lat < 3.2 + e.radius) { hs.add(e); hit(e, 14, 0x4fa8ff, { dir: f, push: 12 }); applyStatus(e, 'wet', 6); G.addCombo(1); } } },
    () => { scene.remove(g); burst(GL, g.position.clone().setY(g.position.y + 1), RW, 40, { speed: 5, up: 3, life: 0.7, size: [0.15, 0.04], grav: 10, radius: 3 }); });
  } },
  nature: { pose: 'slam', range: 10, fn(c) {
    const p = c.pt.clone(); magicCircle(scene, p.clone().setY(p.y + 0.07), false, 0x6fd36a, 1.6, 2.2);
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + rnd(0, 0.4), r = rnd(0.3, 3.2); spike(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, rnd(0.6, 1.2), a, i * 0.03, 2.2, thornM, 0.5); }
    burst(GL, p, R.green, 40, { speed: 5, up: 2, life: 0.8, size: [0.15, 0.04], radius: 2.5 });
    let n = 0; for (const e of inRadius(p, 3.6)) { hit(e, 10, 0x6fd36a, { push: 0, up: 2 }); applyStatus(e, 'root', 2.5); applyStatus(e, 'poison', 4); n++; } hits(n);
  } },
  crystal: { pose: 'spread', range: 14, fn(c) {
    const tg = live().sort((a, b) => a.pos.distanceTo(player.pos) - b.pos.distanceTo(player.pos)).slice(0, 6), o = player.pos.clone().add(new V(0, 1.6, 0));
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; shard(o.clone().add(new V(Math.cos(a), Math.sin(a) * 0.4 + 0.3, Math.sin(a))), tg.length ? tg[i % tg.length] : null, c.f, i * 0.06); }
    burst(GL, o, RCRY, 20, { speed: 3, life: 0.4, size: [0.15, 0.03] });
  } },
};

// ---------- Fusions (first 12) ----------
const FUSIONS = {
  'fire+frost': { name: 'Thermal Shock', cost: 50, cd: 7, range: 10, fn(c) {
    const p = c.pt.clone(); shock(p, 0x8fe3ff, 6); decal(p, 0xcff6ff, 6, 2, 0.4); const tg = inRadius(p, 6);
    tg.forEach((e) => { applyStatus(e, 'root', 1.2); applyStatus(e, 'freeze', 1.2); iceShell(e, 0.85); });
    after(0.9, () => { let n = 0; tg.forEach((e) => { if (!e.alive) return; const cc = coreOf(e); flash(cc, 0xffffff, 1.6, 0.12); flash(cc, 0xff7a2e, 2.4, 0.3); burst(GL, cc, R.fire, 40, { speed: 8, life: 0.6, size: [0.3, 1.0] }); burst(GL, cc, R.ice, 30, { speed: 9, up: 3, life: 0.7, size: [0.12, 0.04], grav: 12 });
      hit(e, 32, 0xff7a2e, { from: p, push: 7, heavy: true, up: 4 }); applyStatus(e, 'burn', 3); n++; }); shock(p, 0xff7a2e, 7); glowAt(p.clone().setY(1.5), 0xff7a2e, 12, 0.5); hits(n, 0.1, 0.5); });
  } },
  'fire+storm': { name: 'Plasma Lance', cost: 55, cd: 8, range: 20, fn(c) {
    const a = handL(), dir = (c.t && c.t.alive ? coreOf(c.t) : a.clone().add(c.f)).sub(a).normalize(), b = a.clone().addScaledVector(dir, 20);
    beam(a, b, 0xff5aa0, 2.2, 0.6); beam(a, b, 0xffa03a, 1.2, 0.6); beam(a, b, 0xffffff, 0.6, 0.45); flash(a, 0xffffff, 1.5); ringFacing(a, dir, 0xff7a2e, 2.5, 0.35); glowAt(a, 0xff7a2e, 14, 0.5); sky(0x8a3a5a, 0.6);
    for (let d = 2; d < 20; d += 1.5) { const q = a.clone().addScaledVector(dir, d); q.y = heightAt(q.x, q.z); after(d * 0.01, () => { groundFire(q.clone(), 1.5); if (Math.random() < 0.5) bolt(q.clone().setY(q.y + 0.2), q.clone().add(new V(rnd(-1.5, 1.5), 0.1, rnd(-1.5, 1.5))), 0.25, 0.5, 0xff9a5a); }); }
    let n = 0; for (const e of live()) { const cc = coreOf(e), t = clamp(cc.clone().sub(a).dot(dir), 0, 20), d = a.clone().addScaledVector(dir, t).distanceTo(cc); if (d < 1.3 + e.radius) { hit(e, 40, 0xff7a2e, { dir: { x: dir.x, z: dir.z }, push: 8, heavy: true }); applyStatus(e, 'burn', 3); e.stun = Math.max(e.stun, 0.6); n++; } } hits(n, 0.1, 0.5);
  } },
  'fire+wind': { name: 'Firestorm', cost: 55, cd: 10, range: 10, fn(c) {
    const pos = c.pt.clone(); let hitT = 0;
    tick(4, (dt) => { const tg = nearest(pos, 10); if (tg) { const dx = tg.pos.x - pos.x, dz = tg.pos.z - pos.z, d = Math.hypot(dx, dz) || 1; pos.x += dx / d * Math.min(d, 3.5 * dt); pos.z += dz / d * Math.min(d, 3.5 * dt); } pos.y = heightAt(pos.x, pos.z);
      for (let i = 0; i < 10; i++) { const h = rnd(0, 5), r = 0.4 + h * 0.35, an = G.time * 8 + Math.random() * TAU; sp(GL, pos.x + Math.cos(an) * r, pos.y + h, pos.z + Math.sin(an) * r, -Math.sin(an) * r * 6, rnd(1, 3), Math.cos(an) * r * 6, R.fire, rnd(0.3, 0.5), rnd(0.3, 0.6), 0.1, 0.9, -1, 0.5); }
      if (Math.random() < 0.3) sp(SM, pos.x, pos.y + 5, pos.z, rnd(-1, 1), 1, rnd(-1, 1), R.smoke, 1.5, 1, 3, 0.4, -0.3, 1);
      fxLight.position.copy(pos).setY(pos.y + 2); fxLight.color.set(0xff7a2e); fxLight.intensity = 24;
      for (const e of inRadius(pos, 4)) { const dx = pos.x - e.pos.x, dz = pos.z - e.pos.z, d = Math.hypot(dx, dz) || 1; e.vel.x += (dx / d * 8 - dz / d * 6) * dt / e.mass; e.vel.z += (dz / d * 8 + dx / d * 6) * dt / e.mass; }
      hitT -= dt; if (hitT <= 0) { hitT = 0.3; let n = 0; for (const e of inRadius(pos, 3)) { hit(e, 6, 0xff7a2e, { light: true, push: 0 }); applyStatus(e, 'burn', 2); n++; } if (n) G.addCombo(n); } }, () => { fxLight.intensity = 0; });
  } },
  'fire+water': { name: 'Steam Geysers', cost: 50, cd: 8, range: 10, fn(c) {
    const pts = inRadius(c.pt, 7).slice(0, 5).map((e) => e.pos.clone()); while (pts.length < 5) { const a = Math.random() * TAU, r = rnd(1, 4); pts.push(c.pt.clone().add(new V(Math.cos(a) * r, 0, Math.sin(a) * r))); }
    pts.forEach((q, i) => after(i * 0.15, () => { q.y = heightAt(q.x, q.z); decal(q, 0x3a6aa0, 1.4, 1.5, 0.4, true);
      tick(0.25, () => burst(SM, q, RSTEAM, 1, { speed: 1, up: 1, life: 0.4, size: [0.2, 0.5], alpha: 0.4 }), () => {
        shock(q, 0xdff6ff, 2.5); for (let j = 0; j < 30; j++) sp(SM, q.x + rnd(-0.4, 0.4), q.y + 0.2, q.z + rnd(-0.4, 0.4), rnd(-0.8, 0.8), rnd(8, 14), rnd(-0.8, 0.8), RSTEAM, rnd(1, 1.6), 0.5, 2.4, 0.7, 4, 1.2);
        burst(GL, q, R.fire, 16, { speed: 3, up: 8, life: 0.6, size: [0.2, 0.6] }); burst(GL, q, RW, 20, { speed: 4, up: 9, life: 0.8, size: [0.1, 0.03], grav: 10 });
        let n = 0; for (const e of inRadius(q, 1.8)) { hit(e, 18, 0xdff6ff, { from: q, push: 1, up: 7, heavy: true }); applyStatus(e, 'wet', 6); applyStatus(e, 'burn', 2); n++; } hits(n, 0.04, 0.25); }); }));
  } },
  'frost+storm': { name: 'Shatterstorm', cost: 55, cd: 10, range: 10, fn(c) {
    const p = c.pt.clone(); let strikeT = 0.2; decal(p, 0xcff6ff, 5.5, 3.2, 0.3); sky(0x5a6a9a, 0.5);
    tick(3.2, (dt) => { for (let i = 0; i < 8; i++) { const an = Math.random() * TAU, r = rnd(0, 5.5); sp(GL, p.x + Math.cos(an) * r, p.y + rnd(0.2, 6), p.z + Math.sin(an) * r, -Math.sin(an) * 6, -2, Math.cos(an) * 6, R.ice, 0.6, 0.1, 0.1, 1, 0, 0.3); }
      if (Math.random() < 0.25) sp(SM, p.x + rnd(-4, 4), p.y + rnd(1, 4), p.z + rnd(-4, 4), rnd(-2, 2), 0, rnd(-2, 2), RMIST, 1.6, 1.5, 3, 0.3, 0, 1);
      for (const e of inRadius(p, 5.5)) applyStatus(e, 'freeze', 0.5);
      strikeT -= dt; if (strikeT <= 0) { strikeT = 0.38; const pool = inRadius(p, 5.5); if (pool.length) { const e = pool[Math.floor(Math.random() * pool.length)], to = coreOf(e), frozen = e.st && e.st.freeze > 0;
        bolt(new V(to.x + rnd(-1, 1), to.y + 9, to.z + rnd(-1, 1)), to, 0.3, 1.3); flash(to, 0xc9a8ff, 1.2); hit(e, 12 + (frozen ? 10 : 0), 0xc9a8ff, { push: 1 }); e.stun = Math.max(e.stun, 0.5);
        if (frozen) burst(GL, to, R.ice, 20, { speed: 7, up: 3, life: 0.6, size: [0.12, 0.03], grav: 12 }); G.addCombo(1); G.shake = Math.max(G.shake, 0.18); sky(0x7a7aaa, 0.6); } } });
  } },
  'earth+frost': { name: 'Glacier Crush', cost: 55, cd: 9, range: 12, fn(c) {
    const p = c.pt.clone(); decal(p, 0x000000, 4, 0.8, 0.5); const slab = new THREE.Group();
    mesh(new THREE.BoxGeometry(4, 1.6, 4), toon(0xcff6ff, { emissive: 0x2a7fb0, emissiveIntensity: 0.4 }), slab, 0, 0, 0, { ol: 1.04 }); for (let i = 0; i < 6; i++) mesh(new THREE.OctahedronGeometry(0.4, 0), iceM, slab, rnd(-1.6, 1.6), 0.9, rnd(-1.6, 1.6), { scale: [1, 2, 1], ol: 1.08 });
    slab.rotation.set(0.1, rnd(0, TAU), 0.08);
    proj(slab, p.clone().setY(p.y + 14), p.clone().setY(p.y + 0.8), 0.45, 0, (q) => burst(GL, q, R.ice, 4, { speed: 1, life: 0.4, size: [0.2, 0.05], radius: 2 }), () => {
      scene.add(slab); slab.position.copy(p).setY(p.y + 0.6); bigImpact(p, 0x8fe3ff, R.ice); sky(0x5a8ab0, 0.6);
      let n = 0; for (const e of inRadius(p, 4.5)) { hit(e, 38, 0x8fe3ff, { from: p, push: 8, heavy: true, up: 3 }); applyStatus(e, 'freeze', 3); n++; } hits(n, 0.12, 0.6);
      after(1.2, () => { scene.remove(slab); burst(GL, p.clone().setY(p.y + 0.8), R.ice, 70, { speed: 8, up: 4, life: 0.8, size: [0.15, 0.04], grav: 12 }); });
    }, (t) => t * t);
  } },
  'storm+water': { name: 'Conductive Rain', cost: 50, cd: 9, range: 10, fn(c) {
    const p = c.pt.clone(), top = p.y + 6.5; sky(0x3a4a6a, 0.6);
    tick(3.2, () => { for (let i = 0; i < 2; i++) { const a = Math.random() * TAU, r = rnd(0, 5.5); sp(SM, p.x + Math.cos(a) * r, top + rnd(-0.5, 0.5), p.z + Math.sin(a) * r, rnd(-0.5, 0.5), 0, rnd(-0.5, 0.5), RCLOUD, 1.4, 2.4, 3.4, 0.8, 0, 1); }
      for (let i = 0; i < 10; i++) { const a = Math.random() * TAU, r = rnd(0, 6); sp(GL, p.x + Math.cos(a) * r, top - 0.5, p.z + Math.sin(a) * r, 0, -16, 0, RW, 0.45, 0.06, 0.05, 1, 0, 0); }
      for (const e of inRadius(p, 6)) applyStatus(e, 'wet', 4); });
    [1.1, 2.3].forEach((tm) => after(tm, () => { const wet = live().filter((e) => e.st && e.st.wet > 0 && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < 8); sky(0x8a8ac0, 1); let prev = null;
      wet.forEach((e) => { const to = coreOf(e); bolt(new V(to.x, top, to.z), to, 0.35, 1.2); if (prev) bolt(coreOf(prev), to, 0.3, 0.8); flash(to, 0xc9a8ff, 1.2); hit(e, 20, 0xc9a8ff, { push: 1 }); e.stun = Math.max(e.stun, 0.8); prev = e; }); hits(wet.length, 0.06, 0.35); }));
  } },
  'earth+void': { name: 'Singularity Pit', cost: 55, cd: 10, range: 10, fn(c) {
    const p = c.pt.clone(); decal(p, 0x05030a, 4.5, 3.2, 0.95); decal(p, 0x9a5cff, 4.8, 3.2, 0.4, true);
    const rocks = []; for (let i = 0; i < 8; i++) { const r = mesh(new THREE.DodecahedronGeometry(rnd(0.25, 0.5), 0), toon(0x4a4552), scene, p.x, p.y, p.z, { ol: 1.08 }); rocks.push({ r, a: i / 8 * TAU, h: rnd(0.5, 2) }); }
    let dmgT = 0;
    tick(2.8, (dt, k) => { rocks.forEach((o, i) => { o.a += dt * 3; const rad = 2.6 - k * 0.8; o.r.position.set(p.x + Math.cos(o.a) * rad, p.y + o.h + Math.sin(G.time * 3 + i) * 0.2, p.z + Math.sin(o.a) * rad); o.r.rotation.x += dt * 3; });
      for (let i = 0; i < 4; i++) { const an = Math.random() * TAU, r = rnd(1, 5), x = p.x + Math.cos(an) * r, z = p.z + Math.sin(an) * r; sp(GL, x, p.y + 0.2, z, (p.x - x) * 1.5, 0.2, (p.z - z) * 1.5, RV, 0.6, 0.15, 0.03, 1, 0, 0); }
      for (const e of inRadius(p, 6)) { const dx = p.x - e.pos.x, dz = p.z - e.pos.z, d = Math.hypot(dx, dz) || 1, s = Math.min(d, 3 * dt); pull(e, dx / d * s, dz / d * s); applyStatus(e, 'root', 0.3); }
      dmgT -= dt; if (dmgT <= 0) { dmgT = 0.3; for (const e of inRadius(p, 2.5)) hit(e, 8, 0x9a5cff, { light: true, push: 0 }); } },
    () => { rocks.forEach((o) => scene.remove(o.r)); bigImpact(p, 0x9a5cff, RV); let n = 0; for (const e of inRadius(p, 3.5)) { hit(e, 26, 0x9a5cff, { from: p, push: 6, heavy: true, up: 6 }); n++; } hits(n, 0.1, 0.5); });
  } },
  'crystal+light': { name: 'Prism Ray', cost: 55, cd: 9, range: 14, fn(c) {
    const o = player.pos.clone().addScaledVector(c.f, 1.6).add(new V(0, 1.7, 0)), prism = mesh(new THREE.OctahedronGeometry(0.45, 0), toon(0xffe0fa, { emissive: 0xff7ae0, emissiveIntensity: 0.5 }), scene, o.x, o.y, o.z, { scale: [1, 1.5, 1], ol: 1.06 });
    const tg = live().filter((e) => e.pos.distanceTo(player.pos) < 14).sort((a, b) => a.pos.distanceTo(player.pos) - b.pos.distanceTo(player.pos)).slice(0, 5), cols = [0xff5a5a, 0xffb347, 0xfff36a, 0x6fd36a, 0x4fa8ff, 0xb48aff]; let t = 0;
    tick(1.1, (dt) => { prism.rotation.y += dt * 4; beam(handL(), o, 0xffffff, 0.4, 0.06); t -= dt; if (t > 0) return; t = 0.12;
      if (!tg.length) { beam(o, o.clone().addScaledVector(c.f, 12), 0xffffff, 0.6, 0.14); return; }
      tg.forEach((e, i) => { if (!e.alive) return; const to = coreOf(e); beam(o, to, cols[i], 0.55, 0.14); burst(GL, to, R.spark, 3, { speed: 3, life: 0.3, size: [0.1, 0.03] }); hit(e, 6, cols[i], { light: true, push: 1 }); }); G.addCombo(1); },
    () => { scene.remove(prism); burst(GL, o, RCRY, 30, { speed: 5, life: 0.5, size: [0.15, 0.04] }); flash(o, 0xffffff, 1.2); });
    glowAt(o, 0xffe0fa, 10, 1.1);
  } },
  'earth+nature': { name: 'Titan Roots', cost: 55, cd: 10, range: 10, fn(c) {
    const tg = inRadius(c.pt, 6.5), pts = tg.length ? tg.map((e) => e) : [null, null, null];
    pts.forEach((e, i) => after(i * 0.12, () => { const q = e ? e.pos.clone() : c.pt.clone().add(new V(rnd(-2, 2), 0, rnd(-2, 2))); q.y = heightAt(q.x, q.z);
      const g = new THREE.Group(); g.position.copy(q); g.rotation.set(rnd(-0.3, 0.3), rnd(0, TAU), rnd(-0.3, 0.3)); scene.add(g);
      mesh(new THREE.CylinderGeometry(0.12, 0.55, 4, 8), toon(0x5a3a24), g, 0, 2, 0, { rot: [0, 0, 0.25], ol: 1.05 }); for (let j = 0; j < 4; j++) mesh(new THREE.ConeGeometry(0.2, 0.5, 5), toon(0x4f8a3a), g, rnd(-0.4, 0.4), 1 + j * 0.7, rnd(-0.4, 0.4), { rot: [rnd(-1, 1), 0, rnd(-1, 1)], ol: 1.1 });
      g.scale.set(1, 0.01, 1); addFx(1.6, (k) => { const s = k < 0.1 ? k / 0.1 : k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25; g.scale.set(1, Math.max(0.01, s), 1); }, () => scene.remove(g));
      cracks(q, 0x6fd36a, 6, 1.4); burst(SM, q, R.dust, 14, { speed: 4, up: 2, life: 1, size: [0.4, 1.2], alpha: 0.5 }); burst(GL, q, R.green, 20, { speed: 5, up: 4, life: 0.7, size: [0.12, 0.04] }); G.shake = Math.max(G.shake, 0.3);
      if (e && e.alive) { hit(e, 26, 0x6fd36a, { from: q, push: 1, up: 9, heavy: true }); after(0.8, () => applyStatus(e, 'root', 2)); G.addCombo(1); } }));
    G.hitstop = Math.max(G.hitstop, 0.06);
  } },
  'nature+wind': { name: 'Petal Storm', cost: 45, cd: 9, range: 6, fn() {
    let hitT = 0;
    tick(3.2, (dt) => { const p = player.pos; for (let i = 0; i < 10; i++) { const an = G.time * 5 + Math.random() * TAU, r = rnd(1, 3.2); sp(GL, p.x + Math.cos(an) * r, p.y + rnd(0.2, 2.4), p.z + Math.sin(an) * r, -Math.sin(an) * 7, rnd(-0.5, 0.5), Math.cos(an) * 7, RP, 0.5, 0.14, 0.1, 1, 0, 0.2); }
      hitT -= dt; if (hitT <= 0) { hitT = 0.25; let n = 0; for (const e of inRadius(p, 3.3)) { hit(e, 4, 0xff9ad5, { light: true, push: 2 }); applyStatus(e, 'poison', 3); n++; } if (n) G.addCombo(n); } });
  } },
  'fire+void': { name: 'Black Flame', cost: 50, cd: 8, range: 14, fn(c) {
    const a = handL(), e0 = c.t && c.t.alive ? c.t : findTarget(c.f, 14), tgt = e0 ? coreOf(e0) : c.pt.clone().setY(c.pt.y + 1);
    const g = new THREE.Group(); g.add(new THREE.Mesh(GEO.sph, basic(0x0a0410)), new THREE.Mesh(GEO.sph, glowMat(0x8a3aff, 0.5))); g.children[0].scale.setScalar(0.22); g.children[1].scale.setScalar(0.45);
    proj(g, a, tgt, 0.35, 0.4, (p) => { sp(SM, p.x, p.y, p.z, rnd(-0.3, 0.3), 0.6, rnd(-0.3, 0.3), RBLK, 0.6, 0.4, 0.1, 0.85, -1, 1); sp(GL, p.x, p.y, p.z, 0, 0, 0, RV, 0.3, 0.3, 0.05, 1, 0, 0); },
      () => { flash(tgt, 0x8a3aff, 1.6); burst(SM, tgt, RBLK, 24, { speed: 3, up: 2, life: 1, size: [0.4, 1.2], alpha: 0.8, grav: -1 }); burst(GL, tgt, RV, 30, { speed: 5, life: 0.6, size: [0.15, 0.04] });
        let n = 0; for (const e of inRadius(tgt, 2.5)) { hit(e, 16, 0x8a3aff); applyStatus(e, 'dark', 5); n++; } hits(n); });
  } },
};
export function fusionName() { const a = slots.a, b = slots.b; if (a === b) return `Empowered ${ELEMENTS[a].spell}`; const F = FUSIONS[pairKey(a, b)]; return F ? F.name : 'Unstable fusion'; }
export function fusionCost() { const a = slots.a, b = slots.b; if (a === b) return Math.round(ELEMENTS[a].cost * 1.5); const F = FUSIONS[pairKey(a, b)]; return F ? F.cost : Math.round((ELEMENTS[a].cost + ELEMENTS[b].cost) * 0.7); }

// ---------- Casting ----------
function castFx(colors, release, mid) {
  const p = player.pos;
  colors.forEach((c, i) => magicCircle(scene, new V(p.x, heightAt(p.x, p.z) + 0.07 + i * 0.01, p.z), false, c, release + 0.6, 1.4 + i * 0.4));
  tick(release, () => { const h = handL(); colors.forEach((c, i) => { const ramp = Object.values(ELEMENTS).find((e) => e.color === c)?.ramp || R.cyan; converge(h, ramp, 2, 0.9, 0.25, 0.14);
    if (mid) { const a = G.time * 6 + i * Math.PI, q = p.clone().add(new V(Math.cos(a) * 0.9, 1.5, Math.sin(a) * 0.9)); sp(GL, q.x, q.y, q.z, 0, 0, 0, ramp, 0.3, 0.35, 0.05, 1, 0, 0); } }); });
}
function buildDef(poseKey, fn, colors, range, mid) {
  const [tr, rel, dur] = T[poseKey];
  return { dur, cancelAt: rel + 0.12, track: prep(tr), ev: [[0.01, () => castFx(colors, rel, mid)], [rel, () => { fn(makeCtx(range)); sinceCast = 0; }]] };
}
function noMana() { popNumber(player.pos.clone().setY(player.pos.y + 2.3), 'Not enough mana', 'info'); G.bump('mn-bar'); }
function castBase(el, pw = 1) {
  const E = ELEMENTS[el], B = BASE[el], cost = Math.round(E.cost * (pw > 1 ? 1.5 : 1));
  if ((cd[el] || 0) > 0) return; if (player.mana < cost) return noMana();
  if (playAction(buildDef(B.pose, (c) => { power = pw; powerT = 3; B.fn(c); }, [E.color], B.range), B.range)) { player.mana -= cost; cd[el] = 1.1; }
}
function castFusion() {
  const a = slots.a, b = slots.b, key = pairKey(a, b);
  if (a === b) { if ((fcd[key] || 0) > 0) return; const before = player.mana; castBase(a, 1.6); if (player.mana < before) fcd[key] = 6; return; }
  if ((fcd[key] || 0) > 0) return; const F = FUSIONS[key], cost = fusionCost(); if (player.mana < cost) return noMana();
  const colors = [ELEMENTS[a].color, ELEMENTS[b].color];
  const fn = F ? (c) => { power = 1; F.fn(c); } : (c) => { power = 0.8; powerT = 3; popNumber(player.pos.clone().setY(player.pos.y + 2.4), 'Unstable fusion', 'info'); BASE[a].fn(c); BASE[b].fn(c); };
  if (playAction(buildDef('fuse', fn, colors, F ? F.range : 10, true), F ? F.range : 10)) { player.mana -= cost; fcd[key] = F ? F.cd : 6; G.toast(F ? F.name : 'Unstable fusion', 1.2); }
}
export function castPress(slot) { if (pending && pending.slot !== slot) { pending = null; castFusion(); } else pending = { slot, t: 0.14 }; }
export function fusionPress() { pending = null; castFusion(); }
export function setSlot(which, el) { slots[which] = el; }
export function cycleSlot(which) { slots[which] = ORDER[(ORDER.indexOf(slots[which]) + 1) % ORDER.length]; G.bump(which === 'a' ? 'spell-a' : 'spell-b'); }
export function spellHud() {
  const key = pairKey(slots.a, slots.b), F = FUSIONS[key];
  return { a: { ...ELEMENTS[slots.a], cd: (cd[slots.a] || 0) / 1.1 }, b: { ...ELEMENTS[slots.b], cd: (cd[slots.b] || 0) / 1.1 },
    fusion: { name: fusionName(), cd: (fcd[key] || 0) / (slots.a === slots.b ? 6 : F ? F.cd : 6), cost: fusionCost() }, mana: player.mana / player.maxMana };
}
export function updateSpells(dt) {
  sinceCast += dt; if (sinceCast > 1 && player.state !== 'dead') player.mana = Math.min(player.maxMana, player.mana + 9 * dt);
  if (player.state === 'dead') player.mana = player.maxMana;
  for (const k in cd) cd[k] = Math.max(0, cd[k] - dt); for (const k in fcd) fcd[k] = Math.max(0, fcd[k] - dt);
  if (pending) { pending.t -= dt; if (pending.t <= 0) { const s = pending.slot; pending = null; castBase(slots[s]); } }
  if (powerT > 0) { powerT -= dt; if (powerT <= 0) power = 1; }
  updStatuses(dt);
}


// ===== Stage 3C hooks used by ultimates.js =====
export function registerFusion(key, def) { FUSIONS[key] = def; }
