import './guide.js';
import { THREE, V, TAU, rnd, G, scene, camera, renderer, toon, basic, glowMat, mesh, GEO, input } from './core.js';
import { GL, R, sp, burst, addFx, after, decal, popNumber, shock } from './fx.js';
import { heightAt } from './world.js';
import { player, hero, findTarget, wantDir } from './hero.js';
import { summonHud } from './summons.js';
import { AFX } from './animefx.js';

// ================= Safety: make sure shared shapes exist =================
if (!GEO.sph) GEO.sph = new THREE.SphereGeometry(1, 16, 12);
if (!GEO.disc) GEO.disc = new THREE.CircleGeometry(1, 40);
if (!GEO.flatDisc) GEO.flatDisc = GEO.disc.clone().rotateX(-Math.PI / 2);
if (!GEO.ring) GEO.ring = new THREE.RingGeometry(0.92, 1, 48);

const S = (...a) => { if (G.sfx) G.sfx(...a); };
const can = (f) => (G.can ? G.can(f) : true);
const DIFF = { hp: 1.5, bossHp: 1.25, dmg: 1.45, aggro: 0.6 };
const coreOf = (e) => new V(e.pos.x, e.pos.y + e.coreH, e.pos.z);
const MELEE = ['c1', 'c2', 'c3', 'flurry', 'wave', 'iai', '__custom'];
const key = (code, type = 'keydown') => window.dispatchEvent(new KeyboardEvent(type, { code }));

// ================= Styles: colour grade, hotbar, vignette =================
const style = document.createElement('style');
style.textContent = `
#game{filter:saturate(1.18) contrast(1.07)}
#hud .bars .loadout{display:none!important}
#btn-kunai,#btn-team,#btn-blink{display:none!important}
.hotbar{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);display:flex;align-items:flex-end;gap:8px;z-index:5;pointer-events:none;max-width:98vw;flex-wrap:wrap;justify-content:center}
.hb-group{display:flex;gap:4px;padding:6px 6px 4px;border-radius:12px;background:rgba(8,12,24,.6);border:1px solid rgba(159,243,255,.15)}
.hb-title{position:absolute;top:-15px;left:8px;font:800 9px Nunito,system-ui,sans-serif;letter-spacing:.12em;color:rgba(232,242,255,.55);text-transform:uppercase}
.hb-wrap{position:relative}
.hb{position:relative;width:62px;display:flex;flex-direction:column;align-items:center;gap:3px}
.hb .sq{position:relative;width:44px;height:44px;border-radius:10px;background:rgba(14,20,38,.92);border:2px solid rgba(159,243,255,.22);overflow:hidden;display:grid;place-items:center}
.hb .sq .cd{position:absolute;inset:0;background:conic-gradient(rgba(0,0,0,.72) var(--a,0deg),transparent 0)}
.hb .sq .gl{position:relative;z-index:1;width:16px;height:16px;border-radius:50%;background:var(--c,#9ff3ff);box-shadow:0 0 10px var(--c,#9ff3ff)}
.hb .ky{position:absolute;left:3px;top:1px;z-index:2;font:900 11px Nunito,system-ui,sans-serif;color:#fff;text-shadow:0 1px 2px #000,0 0 3px #000}
.hb .nm{font:800 10px/1.15 Nunito,system-ui,sans-serif;color:#e8f2ff;text-align:center;width:62px;min-height:23px;text-shadow:0 1px 3px #000;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.hb.ready .sq{border-color:var(--c,#9ff3ff);box-shadow:0 0 12px var(--c,#9ff3ff)}
.hb.locked{opacity:.35;filter:grayscale(1)}
.hb.tap{pointer-events:auto;cursor:pointer;touch-action:none}
body.touch .hotbar{left:10px;top:112px;bottom:auto;transform:none;justify-content:flex-start;max-width:58vw;gap:6px}
body.touch .hb{width:50px} body.touch .hb .sq{width:34px;height:34px;border-radius:8px} body.touch .hb .nm{width:50px;font-size:9px;min-height:20px} body.touch .hb .ky{display:none}
#fx-vignette{position:fixed;inset:0;pointer-events:none;z-index:2;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 55%,rgba(0,0,0,.38) 100%)}
`;
document.head.appendChild(style);
const vig = document.createElement('div'); vig.id = 'fx-vignette'; document.body.appendChild(vig);

// ================= Bloom (soft glow on bright effects) =================
const bloomCv = document.createElement('canvas');
bloomCv.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:3;mix-blend-mode:screen;opacity:0.55';
document.body.appendChild(bloomCv);
const bctx = bloomCv.getContext('2d'), small = document.createElement('canvas'), sctx = small.getContext('2d'), blurC = document.createElement('canvas'), blctx = blurC.getContext('2d');
let bloomOn = true; try { bloomOn = localStorage.getItem('riftbound-bloom') !== 'off'; } catch (e) { /* ignore */ }
function sizeBloom() { const w = Math.max(64, Math.round(innerWidth / 4)), h = Math.max(36, Math.round(innerHeight / 4)); small.width = blurC.width = w; small.height = blurC.height = h; bloomCv.width = w * 2; bloomCv.height = h * 2; }
sizeBloom(); addEventListener('resize', sizeBloom);
const origRender = renderer.render.bind(renderer);
let frameN = 0;
renderer.render = function (sc, cam) {
  origRender(sc, cam);
  if (!bloomOn || renderer.getPixelRatio() < 0.7) { bloomCv.style.display = 'none'; return; }
  bloomCv.style.display = ''; frameN++; if (frameN % 2) return;
  try {
    const w = small.width, h = small.height;
    sctx.filter = 'brightness(1.1) contrast(2.6) saturate(1.4)'; sctx.clearRect(0, 0, w, h); sctx.drawImage(renderer.domElement, 0, 0, w, h);
    blctx.filter = 'blur(6px)'; blctx.clearRect(0, 0, w, h); blctx.drawImage(small, 0, 0);
    bctx.clearRect(0, 0, bloomCv.width, bloomCv.height); bctx.drawImage(blurC, 0, 0, bloomCv.width, bloomCv.height);
  } catch (e) { bloomOn = false; }
};

// ================= Wren model upgrade =================
let wrenX = null;
function upgradeWren() {
  const coat = toon(0x1e2a4a, { emissive: 0x000000 }), coat2 = toon(0x2c3c66, { emissive: 0x000000 }), hair = toon(0xdfe6f2, { emissive: 0x000000 }), hair2 = toon(0xb8c2d8, { emissive: 0x000000 });
  const dark = toon(0x15182a, { emissive: 0x000000 }), glove = toon(0x22283c, { emissive: 0x000000 }), cloak = toon(0x8a2a4a, { emissive: 0x000000 }), trim = basic(0x9ff3ff);
  if (hero.mats) hero.mats.push(coat, coat2, hair, hair2, dark, glove, cloak);
  const skirt = [];
  [60, 110, 160, 200, 250, 300].forEach((deg) => { const a = deg * Math.PI / 180, g = new THREE.Group(); g.position.set(Math.sin(a) * 0.16, -0.02, Math.cos(a) * 0.13); g.rotation.y = a; hero.hips.add(g);
    mesh(new THREE.BoxGeometry(0.15, 0.56, 0.015), deg > 120 && deg < 240 ? coat : coat2, g, 0, -0.28, 0, { ol: 1.06 }); mesh(new THREE.BoxGeometry(0.15, 0.025, 0.02), trim, g, 0, -0.55, 0); skirt.push({ g, back: Math.cos(a) < 0 }); });
  mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.13, 12, 1, true), coat2, hero.spine, 0, 0.55, -0.01, { ol: 1.08 });
  const cape = new THREE.Group(); cape.position.set(0.14, 0.5, -0.06); hero.spine.add(cape); mesh(new THREE.BoxGeometry(0.3, 0.62, 0.015), cloak, cape, 0, -0.3, 0, { ol: 1.06 }); mesh(new THREE.BoxGeometry(0.3, 0.025, 0.02), trim, cape, 0, -0.6, 0);
  [hero.lArm, hero.rArm].forEach((arm) => { mesh(GEO.sph, glove, arm.hand, 0, 0.02, 0.01, { scale: [0.058, 0.062, 0.058], ol: 1.08 }); mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.03, 10), trim, arm.hand, 0, 0.08, 0); });
  mesh(new THREE.BoxGeometry(0.07, 0.07, 0.05), dark, hero.hips, 0.15, 0.0, 0.1, { ol: 1.1 });
  for (let i = 0; i < 3; i++) mesh(new THREE.BoxGeometry(0.012, 0.18, 0.006), trim, hero.spine, (i - 1) * 0.05, 0.28 + (i % 2) * 0.05, -0.155, { rot: [0, 0, (i - 1) * 0.5] });
  const head = hero.head;
  for (let i = 0; i < 9; i++) { const a = -1.6 + i * 0.4, m = mesh(new THREE.ConeGeometry(0.045, 0.3, 5), i % 2 ? hair : hair2, head, -Math.sin(a) * 0.11, -Math.abs(a) * 0.015, -Math.cos(a) * 0.1, { ol: 1.1 }); m.rotation.order = 'YXZ'; m.rotation.set(-2.1, a, 0); }
  for (const s of [1, -1]) { mesh(new THREE.ConeGeometry(0.04, 0.3, 5), hair, head, s * 0.125, -0.1, 0.06, { rot: [Math.PI, 0, s * 0.15], ol: 1.1 }); mesh(new THREE.ConeGeometry(0.03, 0.2, 5), hair2, head, s * 0.1, -0.02, 0.1, { rot: [Math.PI - 0.3, 0, s * 0.25], ol: 1.1 }); }
  mesh(new THREE.ConeGeometry(0.02, 0.16, 4), hair, head, 0.02, 0.17, 0.02, { rot: [-0.6, 0, 0.4] });
  const tail = []; let par = new THREE.Group(); par.position.set(0, 0.02, -0.13); head.add(par);
  for (let i = 0; i < 4; i++) { const s = new THREE.Group(); s.position.y = i ? -0.12 : 0; par.add(s); mesh(new THREE.ConeGeometry(0.05 - i * 0.008, 0.16, 5), i % 2 ? hair2 : hair, s, 0, -0.07, 0, { rot: [Math.PI, 0, 0], ol: 1.1 }); tail.push(s); par = s; }
  return { skirt, cape, tail };
}
function animateExtras(dt, t) {
  if (!wrenX || !wrenX.skirt) return;
  const sp1 = Math.min(1.3, (player.speed || 0) / 6.5);
  wrenX.skirt.forEach((o, i) => { o.g.rotation.x = -0.12 - sp1 * (o.back ? 0.55 : 0.2) + Math.sin(t * 6 + i) * 0.04 * (0.5 + sp1); });
  wrenX.cape.rotation.x = 0.15 + sp1 * 0.7 + Math.sin(t * 5) * 0.06; wrenX.cape.rotation.z = Math.sin(t * 3) * 0.05;
  wrenX.tail.forEach((s, i) => { s.rotation.x = 0.35 + sp1 * 0.35 + Math.sin(t * 5 - i) * 0.08; s.rotation.z = Math.sin(t * 3.5 - i * 0.7) * 0.12; });
  for (const e of G.enemies) if (e._rib) e._rib.forEach((g, i) => { g.rotation.x = -0.25 + Math.sin(t * 6 + i) * 0.25; });
}

// ================= Enemy model upgrades, difficulty, elites =================
const AFFIX = { swift: { name: 'Swift', col: 0x9ff3ff }, armored: { name: 'Armored', col: 0xc8cfdc }, volatile: { name: 'Volatile', col: 0xff7a2e }, vampiric: { name: 'Vampiric', col: 0xff3355 }, frenzied: { name: 'Frenzied', col: 0xffd27a } };
function upgradeModel(e) {
  if (e.type === 'wraith') { const C = toon(0x1c1630, { emissive: 0x000000, side: THREE.DoubleSide }); e.mats.push(C); e._rib = [];
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3, g = new THREE.Group(); g.position.set(Math.sin(a) * 0.5, 0.35, Math.cos(a) * 0.5); g.rotation.y = a; e.body.add(g); mesh(new THREE.BoxGeometry(0.12, 0.55, 0.01), C, g, 0, -0.27, 0, { ol: 1.08 }); e._rib.push(g); }
    mesh(GEO.sph, glowMat(0xff4fd8, 0.6), e.body, 0, 1.645, 0.26, { scale: [0.16, 0.05, 0.05] }); }
  else if (e.type === 'hound') { const M = toon(0x2c2248, { emissive: 0x000000 }); e.mats.push(M);
    for (let i = 0; i < 6; i++) mesh(new THREE.ConeGeometry(0.06, 0.3, 5), M, e.body, i % 2 ? 0.06 : -0.06, 1.15 - i * 0.02, 0.55 - i * 0.07, { rot: [-1.2, 0, i % 2 ? -0.3 : 0.3], ol: 1.1 });
    if (e.head) mesh(GEO.sph, glowMat(0xff4fd8, 0.55), e.head, 0, 0.05, 0.18, { scale: [0.22, 0.06, 0.05] }); }
  else if (e.type === 'brute') { const cr = toon(0x5fd06a, { emissive: 0x1f6a2a, emissiveIntensity: 0.6 });
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) mesh(new THREE.OctahedronGeometry(0.1, 0), cr, e.body, s * (0.55 + i * 0.1), 1.45 + i * 0.05, -0.1 + i * 0.08, { scale: [0.8, 2.2, 0.8], rot: [0, 0, -s * 0.4], ol: 1.08 });
    for (let i = 0; i < 4; i++) mesh(new THREE.BoxGeometry(0.03, 0.25, 0.02), glowMat(0x5fd06a, 0.8), e.body, (i - 1.5) * 0.15, 1.0 + (i % 2) * 0.1, 0.62, { rot: [0.35, 0, (i - 1.5) * 0.4] }); }
}
function initEnemy(e) {
  e._pol = true; if (e.type === 'dummy') return;
  const m = e.T.boss ? DIFF.bossHp : DIFF.hp;
  e.hp = Math.round(e.hp * m); e.maxHp = Math.round(e.maxHp * m);
  try { upgradeModel(e); } catch (err) { console.error(err); }
  if (!e.T.boss && Math.random() < 0.25) {
    const keys = Object.keys(AFFIX), k = keys[Math.floor(Math.random() * keys.length)], A = AFFIX[k]; e._affix = k;
    const ring = mesh(new THREE.RingGeometry(0.85, 1.05, 32), glowMat(A.col, 0.7, THREE.DoubleSide), scene, e.pos.x, e.pos.y + 0.05, e.pos.z, { rot: [-Math.PI / 2, 0, 0] }); ring.scale.setScalar(e.radius * 1.2 + 0.3); e._ring = ring;
    if (k === 'armored') { e.hp = Math.round(e.hp * 1.3); e.maxHp = Math.round(e.maxHp * 1.3); }
    after(0.9, () => { if (e.alive) popNumber(coreOf(e).add(new V(0, 1, 0)), A.name, 'info'); });
  }
  e._afh = e._th = e._ph = e._aph = e.hp;
}
function affixPoll(dt) {
  for (const e of G.enemies) {
    if (!e._pol) initEnemy(e);
    if (e.type === 'dummy') continue;
    if (e.alive) {
      if (e.cool !== undefined) e.cool -= dt * DIFF.aggro;
      if (e.boltCd !== undefined) e.boltCd -= dt * 0.4;
      if (e.T.boss && e.atkCd !== undefined) e.atkCd -= dt * 0.25;
      const A = e._affix; if (!A) continue;
      if (e._ring) { e._ring.position.set(e.pos.x, heightAt(e.pos.x, e.pos.z) + 0.06, e.pos.z); e._ring.rotation.z += dt * 2; }
      if (A === 'swift') { if (!e._slp) e._slp = e.pos.clone(); if (!(e.stun > 0) && e.spawnT <= 0) { e.pos.x += (e.pos.x - e._slp.x) * 0.5; e.pos.z += (e.pos.z - e._slp.z) * 0.5; } e._slp.copy(e.pos); if (Math.random() < 0.3) sp(GL, e.pos.x, e.pos.y + 0.5, e.pos.z, 0, 0.5, 0, R.cyan, 0.4, 0.15, 0.03, 1, 0, 1); }
      if (A === 'armored') { if (e.hp < e._aph) { e.hp += (e._aph - e.hp) * 0.3; burst(GL, coreOf(e), R.spark, 4, { speed: 3, life: 0.2, size: [0.1, 0.02] }); } e._aph = e.hp; }
      if (A === 'frenzied' && e.hp < e.maxHp * 0.5) { if (e.cool !== undefined) e.cool -= dt; if (Math.random() < 0.4) sp(GL, e.pos.x + rnd(-0.4, 0.4), e.pos.y + rnd(0.3, 1.6), e.pos.z + rnd(-0.4, 0.4), 0, 1.5, 0, R.fire, 0.5, 0.2, 0.04, 1, -1, 1); }
    } else if (!e._pdead) {
      e._pdead = true; if (e._ring) { scene.remove(e._ring); e._ring = null; }
      if (e._affix === 'volatile') { const p = e.pos.clone(); decal(p, 0xff3355, 3, 0.9, 0.5, true);
        after(0.9, () => { AFX.impact(50); S('boom'); burst(GL, p.clone().setY(p.y + 0.6), R.fire, 50, { speed: 8, up: 3, life: 0.6, size: [0.25, 0.6] }); shock(p, 0xff7a2e, 3.5); if (Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < 3.2 && G.hurtPlayer) G.hurtPlayer({ pos: p }, 16, { from: p, heavy: true }); }); }
    }
  }
}
function flankPoll(dt) {
  const p = player.pos, f = new V(Math.sin(player.facing), 0, Math.cos(player.facing));
  const list = G.enemies.filter((e) => e.alive && !e.T.boss && e.type !== 'dummy' && e.spawnT <= 0 && e.state === 'chase'); if (list.length < 2) return;
  for (const e of list) { const dx = e.pos.x - p.x, dz = e.pos.z - p.z, d = Math.hypot(dx, dz) || 1; if (d > 8) continue; if ((dx * f.x + dz * f.z) / d > 0.6) { const s = e.circleDir || 1; e.pos.x += -dz / d * s * 1.4 * dt; e.pos.z += dx / d * s * 1.4 * dt; } }
}

// ================= Combat feel =================
let lastAct = null;
function combatPoll(dt) {
  const p = player, melee = p.state === 'action' && p.act && MELEE.includes(p.act.name);
  if (p.state === 'action' && p.act && p.act !== lastAct) {
    lastAct = p.act; const n = p.act.name;
    if (n === 'c1' || n === 'c2' || n === 'c3') { const t = findTarget(wantDir(new V()), 5.5); if (t) { const dx = t.pos.x - p.pos.x, dz = t.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1; p.facing = Math.atan2(dx, dz); p.vel.set(0, 0, 0); if (d > 1.8) { const stop = d - 1.5, from = p.pos.clone(), dir = new V(dx / d, 0, dz / d); addFx(0.09, (k) => { p.pos.x = from.x + dir.x * stop * k; p.pos.z = from.z + dir.z * stop * k; }); } } }
    if (MELEE.includes(n)) for (const e of G.enemies) { if (!e.alive || e.T.boss || !(e.type === 'wraith' || e.type === 'hound')) continue; const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1; if (d < 3.5 && Math.random() < 0.25 && (dx * Math.sin(p.facing) + dz * Math.cos(p.facing)) / d > 0.4) { const s = Math.random() < 0.5 ? 1 : -1; e.vel.x += -dz / d * s * 9 / e.mass; e.vel.z += dx / d * s * 9 / e.mass; } }
  }
  if (p.state !== 'action') lastAct = null;
  if (!(G.hitstop > 0) && p.state === 'action' && p.act && ['c1', 'c2', 'c3'].includes(p.act.name)) p.act.t += dt * 0.3;
  for (const e of G.enemies) {
    if (e._ph === undefined) { e._ph = e.hp; continue; }
    if (e.hp < e._ph) { const d = e._ph - e.hp; e._ph = e.hp;
      if (e.alive) { const big = d >= 20; e._fl = big ? 0.22 : 0.14; e._flMax = e._fl;
        if (melee) { G.hitstop = Math.max(G.hitstop || 0, big ? 0.085 : 0.045); G.shake = Math.max(G.shake || 0, big ? 0.45 : 0.22); const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, dd = Math.hypot(dx, dz) || 1; if (!e.T.boss) { e.vel.x += dx / dd * (big ? 5 : 2.5) / e.mass; e.vel.z += dz / dd * (big ? 5 : 2.5) / e.mass; } burst(GL, coreOf(e), R.spark, big ? 14 : 7, { speed: big ? 9 : 6, life: 0.25, size: [0.14, 0.03] }); } }
    } else if (e.hp > e._ph) e._ph = e.hp;
    if (e._fl > 0 && e.alive && e.spawnT <= 0) { e._fl -= dt; const k = Math.max(0, e._fl / e._flMax), b = e.baseScale || 1; e.root.rotation.x = -0.35 * k * (e.T.boss ? 0.3 : 1); e.root.scale.set(b * (1 + 0.08 * k), b * (1 - 0.1 * k), b * (1 + 0.08 * k)); if (e._fl <= 0) { e.root.rotation.x = 0; e.root.scale.setScalar(b); } }
  }
}
function wrapDmg() {
  if (!G.hurtPlayer || G.hurtPlayer.__polish || !G.hurtPlayer.__wrapped) return;
  const orig = G.hurtPlayer, w = (src, dmg, o) => orig(src, Math.round(dmg * DIFF.dmg), o); w.__polish = true; w.__wrapped = true; G.hurtPlayer = w;
}
let hooked = false;
function hookOnce() {
  if (hooked || !G.onHurtResult) return; hooked = true;
  G.onHurtResult((r, src, dmg, o) => {
    const from = (o && o.from) || (src && src.pos);
    if (r === 'hit') { AFX.vignette('255,30,50', 0.35); G.shake = Math.max(G.shake || 0, 0.5); G.hitstop = Math.max(G.hitstop || 0, 0.06);
      if (from) { const dx = player.pos.x - from.x, dz = player.pos.z - from.z, d = Math.hypot(dx, dz) || 1; player.vel.x += dx / d * 5; player.vel.z += dz / d * 5; }
      burst(GL, player.pos.clone().setY(player.pos.y + 1.2), R.mag, 14, { speed: 6, life: 0.35, size: [0.15, 0.04] });
      if (src && src._affix === 'vampiric' && src.alive) { src.hp = Math.min(src.maxHp, src.hp + dmg * 2); burst(GL, coreOf(src), R.mag, 16, { speed: 3, up: 2, life: 0.6, size: [0.15, 0.04] }); } }
    else if (r === 'block') { burst(GL, player.pos.clone().setY(player.pos.y + 1.2), R.cyan, 12, { speed: 6, life: 0.3, size: [0.12, 0.03] }); G.shake = Math.max(G.shake || 0, 0.25); G.hitstop = Math.max(G.hitstop || 0, 0.04); }
  });
}

// ================= Telegraph "!" markers =================
const pv = new V();
AFX.hook((ctx, W, H, dt, D) => {
  if (!G.playing) return;
  for (const e of G.enemies) {
    if (!e.alive || !(e.tele > 0.35)) continue;
    pv.set(e.pos.x, e.pos.y + e.coreH + 1.2 * (e.baseScale || 1) + (e.T.boss ? 2 : 0), e.pos.z).project(camera); if (pv.z > 1) continue;
    const x = (pv.x + 1) / 2 * W, y = (1 - pv.y) / 2 * H, s = (14 + e.tele * 8) * D;
    ctx.save(); ctx.font = `900 ${s * 1.6}px Cinzel, Georgia, serif`; ctx.textAlign = 'center'; ctx.lineWidth = 4 * D; ctx.strokeStyle = '#07060c'; ctx.strokeText('!', x, y); ctx.fillStyle = e.tele > 0.8 ? '#ffffff' : '#ff3355'; ctx.fillText('!', x, y); ctx.restore();
  }
});

// ================= Simplified controls =================
let kunaiMode = false, kunaiProp = null, lastShift = 0, lastRollTap = 0, skillByRight = false;
function setKunai(on) {
  kunaiMode = on;
  if (on) { hero.blaster.scale.setScalar(0.001); if (!kunaiProp) { kunaiProp = new THREE.Group(); mesh(new THREE.ConeGeometry(0.035, 0.22, 4), toon(0xcfd6e6), kunaiProp, 0, -0.14, 0.03, { rot: [Math.PI, 0, 0], ol: 1.15 }); mesh(new THREE.TorusGeometry(0.03, 0.01, 4, 10), toon(0x2a2a3a), kunaiProp, 0, 0.0, 0.03); } hero.rArm.hand.add(kunaiProp); if (G.toast) G.toast('Kunai: tap attack for shuriken · hold for explosive kunai', 2.5); }
  else { hero.blaster.scale.setScalar(1); if (kunaiProp && kunaiProp.parent) kunaiProp.parent.remove(kunaiProp); }
}
const live = () => G.playing && !G.paused;
const busy = () => player.state === 'action';
function cycleWeapon() {
  if (!live()) return;
  if (player.weapon === 'blaster' && !kunaiMode && can('kunai')) { setKunai(true); S('kunai'); return; }
  if (kunaiMode) setKunai(false);
  input.swap = true;
}
function doubleTapBlink(e) { if (player.state === 'roll') { player.state = 'move'; player.phasing = false; } if (e) e.stopImmediatePropagation(); key('KeyT'); }
addEventListener('keydown', (e) => {
  if (e.code === 'KeyB' && !e.repeat) { bloomOn = !bloomOn; try { localStorage.setItem('riftbound-bloom', bloomOn ? 'on' : 'off'); } catch (err) { /* ignore */ } if (G.toast) G.toast(bloomOn ? 'Glow on' : 'Glow off', 1.2); return; }
  if (!live() || !e.isTrusted) return;
  if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat) { const now = performance.now(); if (now - lastShift < 280) { lastShift = 0; doubleTapBlink(e); return; } lastShift = now; }
  if (e.code === 'KeyQ' && !e.repeat) { e.stopImmediatePropagation(); cycleWeapon(); return; }
  if (kunaiMode && e.code === 'KeyJ' && !e.repeat && !busy()) { e.stopImmediatePropagation(); key('KeyH'); return; }
  const d = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code); if (d >= 0 && !e.repeat) { const s = summonHud()[d]; if (s && s.busy) { e.stopImmediatePropagation(); key('Digit8'); } }
}, true);
addEventListener('keyup', (e) => { if (kunaiMode && e.code === 'KeyJ' && e.isTrusted) { e.stopImmediatePropagation(); key('KeyH', 'keyup'); } }, true);
addEventListener('mousedown', (e) => {
  if (!live() || !e.isTrusted) return;
  // Weapon skill: hold left click, then press right click
  if (e.button === 2 && input.mouseAtk && !kunaiMode) { e.stopImmediatePropagation(); e.preventDefault(); if (player.state === 'charge') { player.state = 'move'; player.pressing = false; } input.skill = true; input.keySkill = true; skillByRight = true; return; }
  if (!kunaiMode || e.button !== 0 || busy()) return; if (!document.pointerLockElement && !G.touch) return; e.stopImmediatePropagation(); key('KeyH');
}, true);
addEventListener('mouseup', (e) => {
  if (e.button === 2 && skillByRight) { skillByRight = false; input.keySkill = false; input.mouseBlock = false; e.stopImmediatePropagation(); return; }
  if (!kunaiMode || e.button !== 0 || !e.isTrusted) return; key('KeyH', 'keyup');
}, true);
addEventListener('pointerdown', (e) => {
  if (!live() || !e.isTrusted) return; const t = e.target, id = t && t.closest ? (t.closest('button') || {}).id : '';
  if (id === 'btn-dodge') { const now = performance.now(); if (now - lastRollTap < 300 && can('blink')) { lastRollTap = 0; doubleTapBlink(e); return; } lastRollTap = now; }
  if (id === 'btn-attack' && kunaiMode && !busy()) { e.stopImmediatePropagation(); key('KeyH'); }
  const sb = t && t.closest ? t.closest('#summon-pop button') : null; if (sb && can('team')) { const s = summonHud().find((x) => x.key === sb.dataset.s); if (s && s.busy) { e.stopImmediatePropagation(); key('Digit8'); const pop = document.getElementById('summon-pop'); if (pop) pop.classList.add('hidden'); } }
}, true);
addEventListener('pointerup', (e) => { const t = e.target, id = t && t.closest ? (t.closest('button') || {}).id : ''; if (id === 'btn-attack' && kunaiMode) key('KeyH', 'keyup'); }, true);

// ================= Hotbar (full move names) =================
const $ = (id) => document.getElementById(id);
const txt = (id, fb = '') => { const el = $(id); return el && el.textContent ? el.textContent.trim() : fb; };
const frac = (id) => { const el = $(id); if (!el) return 1; const w = parseFloat(el.style.width); return Number.isFinite(w) ? Math.max(0, Math.min(1, w / 100)) : 1; };
const isReady = (id) => { const el = $(id); return !!(el && el.classList.contains('ready')); };
const techFrac = (k) => { const el = $(`tc-${k}`); if (!el) return 1; const i = el.querySelector('i'); const w = i ? parseFloat(i.style.width) : 100; return Number.isFinite(w) ? Math.max(0, Math.min(1, w / 100)) : 1; };
const techName = (k) => { const el = $(`tc-${k}`); const n = el && el.querySelector('.tn'); return n && n.textContent ? n.textContent : '—'; };
const dotCol = (id, fb) => { const el = $(id); return (el && el.style && el.style.background) || fb; };
const GROUPS = [
  { title: 'Weapon', slots: [
    { k: 'Q', tap: cycleWeapon, nm: () => (kunaiMode ? 'Kunai' : player.weapon === 'blade' ? 'Blade' : 'Blaster'), f: () => 1, r: () => true, c: () => (kunaiMode ? '#cfd6e6' : player.weapon === 'blade' ? '#9ff3ff' : '#ff4fd8') },
    { k: 'L+R', nm: () => txt('skill-name', 'Skill'), f: () => frac('skill-fill'), r: () => isReady('skill-chip'), c: () => '#9ff3ff' } ] },
  { title: 'Spells', slots: [
    { k: 'E', lock: 'spells', nm: () => txt('sa-name', 'Spell A'), f: () => frac('sa-fill'), r: () => frac('sa-fill') >= 1, c: () => dotCol('sa-dot', '#ff7a2e') },
    { k: 'R', lock: 'spells', nm: () => txt('sb-name', 'Spell B'), f: () => frac('sb-fill'), r: () => frac('sb-fill') >= 1, c: () => dotCol('sb-dot', '#8fe3ff') },
    { k: 'V', lock: 'fusion', nm: () => txt('fu-name', 'Fusion'), f: () => frac('fu-fill'), r: () => isReady('fusion-chip'), c: () => '#ffd27a' } ] },
  { title: 'Summons', slots: [
    { k: '1', lock: 'summons', nm: () => 'Moon Wolf', f: () => frac('sf-wolf'), r: () => isReady('sum-wolf'), c: () => '#9fd8ff' },
    { k: '2', lock: 'summons', nm: () => 'Dragon', f: () => frac('sf-dragon'), r: () => isReady('sum-dragon'), c: () => '#ff7a2e' },
    { k: '3', lock: 'summons', nm: () => 'Knight', f: () => frac('sf-knight'), r: () => isReady('sum-knight'), c: () => '#ffd27a' },
    { k: '4', lock: 'summons', nm: () => 'Titan', f: () => frac('sf-titan'), r: () => isReady('sum-titan'), c: () => '#c8a26a' } ] },
  { title: 'Techniques', slots: [
    { k: '5', lock: 'techs', nm: () => techName('s5'), f: () => techFrac('s5'), r: () => isReady('tc-s5'), c: () => '#ffd27a' },
    { k: '6', lock: 'techs', nm: () => techName('s6'), f: () => techFrac('s6'), r: () => isReady('tc-s6'), c: () => '#ffd27a' },
    { k: '7', lock: 'trans', nm: () => techName('s7'), f: () => techFrac('s7'), r: () => isReady('tc-s7'), c: () => '#ff7ae0' } ] },
];
const hotbar = document.createElement('div'); hotbar.className = 'hotbar'; hotbar.style.display = 'none';
const slotEls = [];
GROUPS.forEach((g) => {
  const wrap = document.createElement('div'); wrap.className = 'hb-wrap'; wrap.innerHTML = `<div class="hb-title">${g.title}</div>`;
  const box = document.createElement('div'); box.className = 'hb-group'; wrap.appendChild(box); hotbar.appendChild(wrap);
  g.slots.forEach((s) => {
    const d = document.createElement('div'); d.className = 'hb' + (s.tap ? ' tap' : '');
    d.innerHTML = `<div class="sq"><div class="cd"></div><div class="gl"></div><span class="ky">${s.k}</span></div><div class="nm"></div>`;
    if (s.tap) d.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); s.tap(); });
    box.appendChild(d); slotEls.push({ s, d, nm: d.querySelector('.nm') });
  });
});
document.body.appendChild(hotbar);
function updateHotbar() {
  const show = G.playing && !G.paused; hotbar.style.display = show ? 'flex' : 'none'; if (!show) return;
  slotEls.forEach(({ s, d, nm }) => { const locked = s.lock && !can(s.lock), f = locked ? 0 : s.f(), n = locked ? 'Locked' : s.nm(); d.style.setProperty('--a', `${Math.round((1 - f) * 360)}deg`); d.style.setProperty('--c', s.c()); d.classList.toggle('ready', !locked && s.r()); d.classList.toggle('locked', !!locked); if (nm.textContent !== n) nm.textContent = n; });
}

// ================= Loop =================
try { wrenX = upgradeWren(); } catch (e) { console.error(e); wrenX = {}; }
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now;
  wrapDmg(); hookOnce();
  try { animateExtras(dt, now / 1000); } catch (e) { console.error(e); }
  try { updateHotbar(); } catch (e) { console.error(e); }
  if (!live()) return;
  if (kunaiMode && player.weapon !== 'blaster') setKunai(false);
  try { affixPoll(dt); combatPoll(dt); flankPoll(dt); } catch (e) { console.error(e); }
}
requestAnimationFrame(loop);
