import { THREE, V, G, scene, cam, toon, basic, glowMat, mesh, GEO } from './core.js';
import { GL, R, burst, popNumber } from './fx.js';
import { heightAt } from './world.js';
import { player } from './hero.js';
import { spawnEnemy, registerType, clearEnemies } from './enemies.js';
import { zone } from './zone.js';
import { spellHud } from './spells.js';
import { summonHud } from './summons.js';

const S = (...a) => { if (G.sfx) G.sfx(...a); };
const key = (code, type = 'keydown') => window.dispatchEvent(new KeyboardEvent(type, { code }));
const live = () => G.playing && !G.paused;
const coreOf = (e) => new V(e.pos.x, e.pos.y + e.coreH, e.pos.z);

// ================= Unlocks =================
const FEATURES = {
  spells: { name: 'Spells', keys: 'E · R', tkeys: 'A · B', desc: 'E casts your first element, R your second. Each element has its own spell.', tdesc: 'A casts your first element, B your second.' },
  fusion: { name: 'Fusion', keys: 'V', tkeys: 'Fuse', desc: 'V combines both equipped elements into one bigger spell. The bottom bar shows which fusion you have.', tdesc: 'Fuse combines both elements into one bigger spell.' },
  wheel: { name: 'Element wheel', keys: 'Hold Tab', tkeys: 'Elem', desc: 'Hold Tab and move the mouse to an element. Left click puts it in slot A, right click in slot B.', tdesc: 'Tap Elem, tap an element, then Set A or Set B.' },
  blink: { name: 'Flash Step', keys: 'Shift ×2', tkeys: 'Roll ×2', desc: 'Double-tap Shift to blink behind the nearest enemy and slash.', tdesc: 'Double-tap Roll to blink behind the nearest enemy.' },
  summons: { name: 'Summons', keys: '1 · 2 · 3 · 4', tkeys: 'Summon', desc: 'Call the Moon Wolf, Dragon, Phantom Knight or Elemental Titan. Each has its own cooldown.', tdesc: 'Tap Summon and pick one.' },
  kunai: { name: 'Kunai', keys: 'Q', tkeys: 'Weapon slot', desc: 'Q now cycles Blade, Blaster and Kunai. With the Kunai, tap attack to throw shuriken and hold it for an explosive kunai (this replaces grenades).', tdesc: 'Tap the weapon slot to cycle to the Kunai. Tap Strike for shuriken, hold for an explosive kunai.' },
  air: { name: 'Air moves', keys: 'Space · Shift (in the air)', tkeys: 'Jump · Roll (in the air)', desc: 'While airborne, Space again is Sky Step (two extra jumps) and Shift is Air Dash.', tdesc: 'While airborne, Jump again for Sky Step and Roll for Air Dash.' },
  techs: { name: 'Techniques', keys: '5 · 6 · hold Y', tkeys: 'Tech 1 · Tech 2 · Tech', desc: '5 and 6 fire your two equipped techniques. Hold Y to pick different ones.', tdesc: 'Tech 1 and Tech 2 fire your techniques. Tap Tech (top right) to pick different ones.' },
  trans: { name: 'Transformations', keys: '7', tkeys: 'Trans', desc: '7 activates your transformation, like Awakened Aura or Masked Fury. Pick it in the Y menu.', tdesc: 'Trans activates your transformation.' },
  team: { name: 'Team Attack', keys: 'Summon key again', tkeys: 'Summon again', desc: 'While a summon is out, press its key again and Wren strikes together with it.', tdesc: 'While a summon is out, tap it again in the Summon menu.' },
  ultimates: { name: '★ Ultimates', keys: 'V', tkeys: 'Fuse', desc: '★ fusions like Eclipse, Meteor and Judgment can now be cast.', tdesc: '★ fusions like Eclipse and Meteor can now be cast.' },
};
const STAGES = { tutorial: ['spells'], arena1: ['fusion', 'wheel', 'blink'], arena2: ['summons', 'kunai', 'air'], arena3: ['techs'], sentinel: ['trans', 'team', 'ultimates'] };
const WHEN = { tutorial: 'after training', arena1: 'after Rift Arena I', arena2: 'after Rift Arena II', arena3: 'after Rift Arena III', sentinel: 'after the Crystal Sentinel' };
const STAGE_OF = {}; for (const s in STAGES) STAGES[s].forEach((f) => { STAGE_OF[f] = s; });
const GK = 'riftbound-guide-v1', st = { unl: [], tut: false, hints: true };
try { Object.assign(st, JSON.parse(localStorage.getItem(GK) || '{}')); } catch (e) { /* ignore */ }
const unl = new Set(st.unl);
const saveG = () => { st.unl = [...unl]; try { localStorage.setItem(GK, JSON.stringify(st)); } catch (e) { /* ignore */ } };
export const can = (f) => unl.has(f);
G.can = can;
const lockedMsg = (f) => `${FEATURES[f].name} unlocks ${WHEN[STAGE_OF[f]]}`;

// ================= UI =================
const style = document.createElement('style');
style.textContent = `
.g-panel{position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:20;width:min(560px,92vw);background:rgba(8,12,24,.88);border:1px solid rgba(255,210,122,.45);border-radius:14px;padding:10px 14px;color:#e8f2ff;font:700 14px/1.45 Nunito,system-ui,sans-serif;display:none;pointer-events:auto}
.g-panel .g-step{font:800 11px Nunito,system-ui,sans-serif;letter-spacing:.14em;color:#ffd27a;text-transform:uppercase;margin-bottom:3px}
.g-panel .g-skip{float:right;margin-left:12px;font:800 11px Nunito,system-ui,sans-serif;padding:4px 10px;border-radius:8px;border:1px solid rgba(159,243,255,.4);background:rgba(159,243,255,.1);color:#e8f2ff;cursor:pointer}
.g-card{position:fixed;inset:0;z-index:70;display:none;place-items:center;background:rgba(4,6,14,.62)}
.g-card .box{width:min(460px,88vw);max-height:84vh;overflow:auto;background:#0b1020;border:1px solid rgba(255,210,122,.5);border-radius:16px;padding:18px 20px;color:#e8f2ff;text-align:center;font:600 14px/1.5 Nunito,system-ui,sans-serif}
.g-card .kick{font:800 11px Nunito,system-ui,sans-serif;letter-spacing:.16em;color:#ffd27a}
.g-card h3{font:800 22px Cinzel,Georgia,serif;margin:12px 0 4px}
.g-card .keys{display:inline-block;margin:2px 0 6px;padding:3px 10px;border-radius:8px;border:1px solid rgba(159,243,255,.5);font:800 13px Nunito,system-ui,sans-serif}
.g-card p{margin:0 0 6px}
.g-card .cont{margin-top:12px;font-size:12px;opacity:.7}
.g-hint{position:fixed;left:50%;bottom:122px;transform:translateX(-50%);z-index:20;background:rgba(8,12,24,.85);border:1px solid rgba(159,243,255,.35);border-radius:999px;padding:6px 16px;color:#e8f2ff;font:800 13px Nunito,system-ui,sans-serif;opacity:0;transition:opacity .25s;pointer-events:none;max-width:92vw;text-align:center}
.g-hint.show{opacity:1}
body.touch .g-hint{bottom:auto;top:160px}
.g-locked{opacity:.3!important;filter:grayscale(1)}
#btn-nade{display:none!important}
`;
document.head.appendChild(style);
const panel = document.createElement('div'); panel.className = 'g-panel'; document.body.appendChild(panel);
const card = document.createElement('div'); card.className = 'g-card'; card.innerHTML = '<div class="box"></div>'; document.body.appendChild(card);
const hintEl = document.createElement('div'); hintEl.className = 'g-hint'; document.body.appendChild(hintEl);

function touchify(s) {
  if (!G.touch) return s;
  return s.replace(/hold right click/gi, 'hold Guard').replace(/right click/gi, 'Guard').replace(/Shift/g, 'Roll').replace(/Space/g, 'Jump').replace(/Press V/g, 'Tap Fuse').replace(/press 1–4/gi, 'tap Summon').replace(/Press 5/g, 'Tap Tech 1').replace(/Press 7/g, 'Tap Trans').replace(/Hold Tab/g, 'Tap Elem');
}
let hintT = 0, hintGap = 0;
function hint(text, force) {
  if (!force && (!st.hints || hintGap > 0)) return;
  hintEl.textContent = touchify(text); hintEl.classList.add('show'); hintT = force ? 2.2 : 3.6; hintGap = force ? 1.5 : 7;
}

// ---- Unlock cards ----
const cardQ = []; let cardOpen = false, cardWasPaused = false, cardClosedAt = 0;
function showCard(stage) {
  const fs = STAGES[stage];
  card.querySelector('.box').innerHTML = `<div class="kick">NEW ${fs.length > 1 ? 'ABILITIES' : 'ABILITY'}</div>` +
    fs.map((f) => { const F = FEATURES[f]; return `<h3>${F.name}</h3><div class="keys">${G.touch ? F.tkeys : F.keys}</div><p>${G.touch && F.tdesc ? F.tdesc : F.desc}</p>`; }).join('') +
    `<div class="cont">${G.touch ? 'Tap anywhere' : 'Press Enter or click'} to continue</div>`;
  card.style.display = 'grid'; cardOpen = true; cardWasPaused = !!G.paused; G.paused = true; S('cut');
}
function closeCard() {
  if (!cardOpen) return; cardOpen = false; cardClosedAt = performance.now(); card.style.display = 'none';
  const ps = document.getElementById('pause-screen'); if (!cardWasPaused && (!ps || ps.classList.contains('hidden'))) G.paused = false;
}
function unlockStage(stage, show) {
  let any = false; STAGES[stage].forEach((f) => { if (!unl.has(f)) { unl.add(f); any = true; } });
  if (any) { saveG(); if (show) cardQ.push(stage); applyLocks(); }
}
const BTN_LOCK = { 'btn-spa': 'spells', 'btn-spb': 'spells', 'btn-fuse': 'fusion', 'btn-elem': 'wheel', 'btn-summon': 'summons', 'btn-t5': 'techs', 'btn-t6': 'techs', 'btn-techmenu': 'techs', 'btn-t7': 'trans' };
function applyLocks() { for (const id in BTN_LOCK) { const b = document.getElementById(id); if (b) b.classList.toggle('g-locked', !can(BTN_LOCK[id])); } }

// ---- Start screen: full list, kept up to date ----
function updateStartScreen() {
  const d = document.querySelector('#start-screen .controls.desktop-only'), t = document.querySelector('#start-screen .controls.touch-only');
  const row = (k, l, later) => `<span><kbd>${k}</kbd> ${l}${later ? ' <i style="opacity:.55;font-style:normal">· unlocks later</i>' : ''}</span>`;
  if (d) d.innerHTML = [row('WASD', 'Move'), row('Mouse', 'Camera'), row('Click', 'Combo · hold: Wave'), row('Click + Right click', 'Weapon skill'), row('Right click', 'Guard · tap: Parry'), row('Shift', 'Roll · double-tap: Flash Step'),
    row('Space', 'Jump'), row('Q', 'Blade / Blaster / Kunai'), row('E / R', 'Spells'), row('V', 'Fusion', true), row('Hold Tab', 'Element wheel', true), row('1 – 4', 'Summons · again: Team Attack', true),
    row('5 / 6', 'Techniques', true), row('7', 'Transformation', true), row('Hold Y', 'Choose techniques', true), row('Esc', 'Pause · upgrades'), row('M / N / B / I', 'Music · Sound · Glow · Hints')].join('');
  if (t) t.innerHTML = [row('Left thumb', 'Move'), row('Right thumb', 'Camera'), row('Strike', 'Tap: combo · hold: Wave'), row('Skill', 'Weapon skill'), row('Guard', 'Hold: guard · tap: Parry'), row('Roll', 'Roll · double-tap: Flash Step'),
    row('Jump', 'Jump'), row('Weapon slot', 'Blade / Blaster / Kunai'), row('A / B', 'Spells'), row('Fuse', 'Fusion', true), row('Elem', 'Element wheel', true), row('Summon', 'Summons', true), row('Tech 1 / 2', 'Techniques', true), row('Trans', 'Transformation', true)].join('');
}
updateStartScreen();

// ================= Training dummy =================
function buildDummy() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const wood = toon(0x6a4a2a, { emissive: 0x000000 }), straw = toon(0xc8a86a, { emissive: 0x000000 }), cloth = toon(0x2c3c66, { emissive: 0x000000 });
  mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.9, 8), wood, body, 0, 0.95, 0, { ol: 1.08 });
  mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.8, 10), straw, body, 0, 1.15, 0, { ol: 1.05 });
  mesh(new THREE.BoxGeometry(1.1, 0.1, 0.1), wood, body, 0, 1.35, 0, { ol: 1.08 });
  mesh(GEO.sph, straw, body, 0, 1.8, 0, { scale: [0.22, 0.24, 0.22], ol: 1.06 });
  mesh(new THREE.TorusGeometry(0.2, 0.04, 6, 20), basic(0xff3355), body, 0, 1.15, 0.31);
  mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 16), basic(0xffffff), body, 0, 1.15, 0.32);
  mesh(new THREE.BoxGeometry(0.5, 0.3, 0.02), cloth, body, 0, 1.48, 0.3);
  return { root, body, mats: [wood, straw, cloth], coreH: 1.2 };
}
registerType('dummy', { hp: 5000, speed: 0, radius: 0.5, mass: 999, shards: 0, scale: 1, build: buildDummy, ai() {}, anim(e) { e.body.rotation.z = e.flash > 0 ? Math.sin(G.time * 60) * 0.08 : e.body.rotation.z * 0.9; }, noBar: true, upRes: 99 });

// ================= Tutorial =================
const T = { on: false, i: 0, started: false, seen: {}, data: {}, dummy: null, orbT: 0, orbs: [], marker: null };
function spawnDummy() {
  if (T.dummy && T.dummy.alive) return;
  const f = new V(Math.sin(player.facing), 0, Math.cos(player.facing)), p = player.pos.clone().addScaledVector(f, 4);
  const e = spawnEnemy('dummy', p.x, p.z); e._pol = true; T.dummy = e;
}
function marker(p) {
  const g = new THREE.Group(); g.position.copy(p); scene.add(g);
  mesh(new THREE.RingGeometry(1.0, 1.25, 40), glowMat(0xffd27a, 0.8, THREE.DoubleSide), g, 0, 0.08, 0, { rot: [-Math.PI / 2, 0, 0] });
  mesh(new THREE.CylinderGeometry(1, 1, 6, 24, 1, true), glowMat(0xffd27a, 0.14, THREE.DoubleSide), g, 0, 3, 0);
  return g;
}
const STEPS = [
  { d: 'Move with WASD and walk into the glowing ring.', t: 'Move with the left stick and walk into the glowing ring.',
    start() { const p = player.pos.clone().add(new V(5, 0, -3)); p.y = heightAt(p.x, p.z); T.data.goal = p; T.marker = marker(p); },
    check() { return Math.hypot(player.pos.x - T.data.goal.x, player.pos.z - T.data.goal.z) < 1.5; }, end() { if (T.marker) { scene.remove(T.marker); T.marker = null; } } },
  { d: 'Move the mouse to look around.', t: 'Drag on the right side of the screen to look around.',
    start() { T.data.acc = 0; T.data.last = cam.yaw; }, check() { T.data.acc += Math.abs((cam.yaw || 0) - T.data.last); T.data.last = cam.yaw || 0; return T.data.acc > 2; } },
  { d: 'Click to attack the dummy. Keep clicking for the full 3-hit combo.', t: 'Tap Strike to attack the dummy. Keep tapping for the full 3-hit combo.', start() { spawnDummy(); }, check() { return !!T.seen.c3; } },
  { d: 'Hold click, then let go to fire a sword wave.', t: 'Hold Strike, then let go to fire a sword wave.', check() { return !!T.seen.wave; } },
  { d: 'Hold click and press right click for your weapon skill.', t: 'Tap Skill for your weapon skill.', check() { return !!T.seen.flurry; } },
  { d: 'Press Shift to roll. Rolling through an attack avoids it.', t: 'Tap Roll. Rolling through an attack avoids it.', check() { return player.state === 'roll'; } },
  { d: 'The dummy throws orbs now. Hold right click to guard and block one.', t: 'The dummy throws orbs now. Hold Guard to block one.', start() { T.data.throwing = true; T.orbT = 0.6; }, check() { return !!T.data.blocked; } },
  { d: 'Tap right click just before an orb hits to PARRY it.', t: 'Tap Guard just before an orb hits to PARRY it.', check() { return !!T.data.parried; }, end() { T.data.throwing = false; } },
  { d: 'Press Space to jump.', t: 'Tap Jump.', check() { return !player.grounded; } },
  { d: 'Press Q to switch to the blaster, then hold click to fire.', t: 'Tap the weapon slot to switch to the blaster, then hold Strike to fire.', check() { return player.weapon === 'blaster' && player.heat > 15; } },
  { d: 'Spells unlocked! Press E and R to cast your two elements at the dummy.', t: 'Spells unlocked! Tap A and B to cast your two elements at the dummy.',
    start() { unlockStage('tutorial', true); T.data.casts = 0; T.data.lastMana = player.mana; },
    check() { if (player.mana < T.data.lastMana - 10) T.data.casts++; T.data.lastMana = player.mana; return T.data.casts >= 2; } },
];
function renderPanel() {
  const s = STEPS[T.i]; if (!s) return;
  panel.innerHTML = `<button class="g-skip">Skip training${G.touch ? '' : ' (Enter)'}</button><div class="g-step">Training · ${T.i + 1} / ${STEPS.length}</div><div>${G.touch ? s.t : s.d}</div>`;
  panel.querySelector('.g-skip').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); finishTutorial(true); });
  panel.style.display = 'block';
}
function startTutorial() {
  if (T.on) return; T.on = true; T.i = 0; T.started = false; T.data = {}; T.seen = {}; panel.style.display = 'block';
  if (G.toast) G.toast('Training ground', 2);
}
function finishTutorial(skipped) {
  if (!T.on) return; T.on = false; panel.style.display = 'none';
  if (T.marker) { scene.remove(T.marker); T.marker = null; }
  T.orbs.forEach((o) => scene.remove(o.g)); T.orbs = []; clearEnemies((e) => e.type === 'dummy'); T.dummy = null;
  st.tut = true; saveG(); unlockStage('tutorial', skipped);
  if (G.toast) G.toast(skipped ? 'Training skipped. Follow the magenta beams to the rift arenas.' : 'Training complete! Follow the magenta beams to the rift arenas.', 3.5);
  S('victory');
}
function throwOrb() {
  if (!T.dummy || !T.dummy.alive) return;
  const a = coreOf(T.dummy).add(new V(0, 0.3, 0)), g = new THREE.Group();
  mesh(GEO.sph, basic(0xffd0e8), g, 0, 0, 0).scale.setScalar(0.14); mesh(GEO.sph, glowMat(0xff4fd8, 0.6), g, 0, 0, 0).scale.setScalar(0.32);
  g.position.copy(a); scene.add(g); T.orbs.push({ g, life: 4 }); S('ki');
}
function tutLoop(dt) {
  if (!T.on) return;
  if (player.state === 'action' && player.act) T.seen[player.act.name] = true;
  const s = STEPS[T.i]; if (!s) { finishTutorial(false); return; }
  if (!T.started) { T.started = true; T.seen = {}; if (s.start) s.start(); renderPanel(); }
  if (T.dummy) { if (T.dummy.alive) { T.dummy.hp = T.dummy.maxHp; T.dummy.facing = Math.atan2(player.pos.x - T.dummy.pos.x, player.pos.z - T.dummy.pos.z); } else T.dummy = null; }
  if (T.data.throwing) { T.orbT -= dt; if (T.orbT <= 0) { T.orbT = 2.2; throwOrb(); } }
  for (let i = T.orbs.length - 1; i >= 0; i--) {
    const o = T.orbs[i], p = o.g.position, tgt = player.pos.clone().add(new V(0, 1.1, 0)), d = tgt.clone().sub(p); o.life -= dt;
    const dist = d.length(); p.addScaledVector(d.normalize(), Math.min(dist, 6.5 * dt));
    if (dist < 0.8) { const r = G.hurtPlayer(T.dummy || { pos: p.clone() }, 3, { from: p.clone() }); if (r === 'block') T.data.blocked = true; if (r === 'parry') { T.data.parried = true; T.data.blocked = true; } burst(GL, p, R.mag, 10, { speed: 4, life: 0.3, size: [0.12, 0.03] }); scene.remove(o.g); T.orbs.splice(i, 1); continue; }
    if (o.life <= 0) { scene.remove(o.g); T.orbs.splice(i, 1); }
  }
  if (s.check()) { if (s.end) s.end(); S('heal'); popNumber(player.pos.clone().setY(player.pos.y + 2.4), 'Nice!', 'gain'); T.i++; T.started = false; }
}

// ================= Context prompts =================
const nearE = (r) => G.enemies.filter((e) => e.alive && e.spawnT <= 0 && e.type !== 'dummy' && e.pos.distanceTo(player.pos) < r);
const readyEl = (id) => { const el = document.getElementById(id); return !!(el && el.classList.contains('ready')); };
const techName = (k) => { const el = document.getElementById(`tc-${k}`); const n = el && el.querySelector('.tn'); return n ? n.textContent : 'technique'; };
const RULES = [
  ['core', 20, () => zone.boss && zone.boss.alive && zone.boss.state === 'kneel', 'Armor broken: hit the glowing core!'],
  ['ring', 25, () => zone.boss && zone.boss.alive && zone.boss.type === 'golem' && zone.boss.state === 'slam', 'Jump over the shockwave ring with Space'],
  ['lowhp', 45, () => player.hp < player.maxHp * 0.3 && player.state !== 'dead', 'Low health: back off, it regenerates after 5 seconds'],
  ['surround', 40, () => nearE(5).length >= 3, 'Surrounded: roll out with Shift'],
  ['tele', 50, () => nearE(5).some((e) => e.tele > 0.6), 'Enemy winding up (!): hold right click to guard, or tap it right before the hit to parry'],
  ['fusion', 30, () => { if (!can('fusion') || !nearE(14).length) return false; const H = spellHud(); return H.fusion.cd <= 0 && player.mana >= H.fusion.cost && (can('ultimates') || !H.fusion.name.startsWith('★')); }, () => `Press V: ${spellHud().fusion.name} is ready`],
  ['summon', 70, () => can('summons') && nearE(14).length >= 3 && summonHud().some((s) => s.cd <= 0 && !s.busy), 'Summons are ready: press 1–4'],
  ['team', 60, () => can('team') && summonHud().some((s) => s.busy) && nearE(12).length >= 2, "Press your summon's key again for a Team Attack"],
  ['tech', 45, () => can('techs') && nearE(12).length >= 2 && readyEl('tc-s5'), () => `Press 5: ${techName('s5')} is ready`],
  ['trans', 90, () => can('trans') && zone.boss && zone.boss.alive && readyEl('tc-s7'), () => `Press 7: ${techName('s7')} for the boss fight`],
  ['wheel', 150, () => can('wheel') && nearE(20).length === 0, 'Hold Tab to change your elements'],
  ['arena', 120, () => zone.state === 'arenas' && !zone.active && nearE(25).length === 0, 'Follow a magenta beam to the next rift arena'],
];
const ruleCd = {}; let ruleTick = 0;
function hintLoop(dt) {
  hintT -= dt; hintGap -= dt; if (hintT <= 0) hintEl.classList.remove('show');
  for (const k in ruleCd) ruleCd[k] -= dt;
  if (T.on || !st.hints || hintGap > 0) return;
  ruleTick -= dt; if (ruleTick > 0) return; ruleTick = 0.5;
  for (const [id, cd, test, text] of RULES) { if ((ruleCd[id] || 0) > 0) continue; let ok = false; try { ok = test(); } catch (e) { ok = false; } if (ok) { ruleCd[id] = cd; hint(typeof text === 'function' ? text() : text); break; } }
}

// ================= Input gating =================
let lastE = 0, lastR = 0;
addEventListener('keydown', (e) => {
  if (cardOpen) { e.stopImmediatePropagation(); if (['Enter', 'Space', 'Escape'].includes(e.code)) { e.preventDefault(); closeCard(); } return; }
  if (T.on && e.code === 'Enter' && e.isTrusted) { e.preventDefault(); finishTutorial(true); return; }
  if (e.code === 'KeyI' && e.isTrusted && !e.repeat) { st.hints = !st.hints; saveG(); if (G.toast) G.toast(st.hints ? 'Hints on' : 'Hints off', 1.2); return; }
  if (!live()) return;
  const c = e.code, deny = (f) => { e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat) hint(lockedMsg(f), true); };
  if ((c === 'KeyE' || c === 'KeyR') && !can('spells')) return deny('spells');
  if ((c === 'KeyE' || c === 'KeyR') && e.isTrusted && !e.repeat) { const now = performance.now(), other = c === 'KeyE' ? lastR : lastE; if (c === 'KeyE') lastE = now; else lastR = now; if (now - other < 170) { e.stopImmediatePropagation(); setTimeout(() => key(c), 180); return; } }
  if (c === 'KeyV' && !can('fusion')) return deny('fusion');
  if (c === 'KeyV' && spellHud().fusion.name.startsWith('★') && !can('ultimates')) return deny('ultimates');
  if (c === 'Tab' && !can('wheel')) { deny('wheel'); key('Tab', 'keyup'); return; }
  if ((c === 'KeyZ' || c === 'KeyX') && !can('wheel')) return deny('wheel');
  if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(c) && !can('summons')) return deny('summons');
  if ((c === 'Digit5' || c === 'Digit6' || c === 'KeyY') && !can('techs')) return deny('techs');
  if (c === 'Digit7' && !can('trans')) return deny('trans');
  if (c === 'Digit8' && !can('team')) return deny('team');
  if (c === 'KeyT' && !can('blink')) return deny('blink');
  if (c === 'KeyG') { e.stopImmediatePropagation(); if (!e.repeat) hint(can('kunai') ? 'Grenades are now the Kunai: Q to Kunai, then hold attack' : 'Grenades return with the Kunai after Rift Arena II', true); return; }
  if ((c === 'ShiftLeft' || c === 'ShiftRight' || c === 'Space') && !player.grounded && !can('air')) { e.stopImmediatePropagation(); }
}, true);
addEventListener('pointerdown', (e) => {
  if (cardOpen) { e.stopImmediatePropagation(); e.preventDefault(); closeCard(); return; }
  if (!live()) return;
  const b = e.target && e.target.closest ? e.target.closest('button') : null; if (!b) return;
  const deny = (f) => { e.stopImmediatePropagation(); e.preventDefault(); hint(lockedMsg(f), true); };
  const f = BTN_LOCK[b.id]; if (f && !can(f)) return deny(f);
  if (b.id === 'btn-fuse' && spellHud().fusion.name.startsWith('★') && !can('ultimates')) return deny('ultimates');
  if (b.closest('#summon-pop') && !can('team')) { const s = summonHud().find((x) => x.key === b.dataset.s); if (s && s.busy) return deny('team'); }
  if ((b.id === 'btn-jump' || b.id === 'btn-dodge') && !player.grounded && !can('air')) e.stopImmediatePropagation();
}, true);
addEventListener('mousedown', (e) => { if (cardOpen || performance.now() - cardClosedAt < 300) { e.stopImmediatePropagation(); e.preventDefault(); closeCard(); } }, true);

// ---- Replay training from the pause menu ----
setTimeout(() => {
  const resume = document.getElementById('resume-btn'); if (!resume) return;
  const b = document.createElement('button'); b.className = 'qbtn'; b.textContent = 'Replay training'; b.style.marginTop = '10px';
  b.addEventListener('click', () => { resume.click(); setTimeout(startTutorial, 150); });
  resume.insertAdjacentElement('afterend', b);
}, 0);

// ================= Loop =================
let synced = false, lastCleared = -1, lastSent = null, last = performance.now(), lockTick = 0;
const clearedCount = () => (zone.arenas ? zone.arenas.filter((a) => a.state === 'cleared').length : 0);
function sync(show) {
  const c = clearedCount(), sd = !!(zone.sentinelDone || zone.golemDone);
  if (st.tut || c > 0 || sd) unlockStage('tutorial', false);
  if (c >= 1) unlockStage('arena1', show); if (c >= 2) unlockStage('arena2', show); if (c >= 3) unlockStage('arena3', show); if (sd) unlockStage('sentinel', show);
  lastCleared = c; lastSent = sd;
}
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now;
  lockTick -= dt; if (lockTick <= 0) { lockTick = 1; applyLocks(); }
  if (!G.playing) return;
  if (!synced) { synced = true; sync(false); if (clearedCount() > 0 && !st.tut) { st.tut = true; saveG(); } if (!st.tut) startTutorial(); }
  else if (clearedCount() !== lastCleared || !!(zone.sentinelDone || zone.golemDone) !== lastSent) sync(true);
  if (!cardOpen && cardQ.length && !G.paused) showCard(cardQ.shift());
  try { if (live()) tutLoop(dt); hintLoop(dt); } catch (e) { console.error(e); }
}
requestAnimationFrame(loop);
