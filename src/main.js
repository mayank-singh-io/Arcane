import { THREE, clamp, damp, G, LOOK, $, renderer, scene, camera, hemi, input, keys, stick, cam, canvas } from './core.js';
import { updateFx, updateNumbers, setPointScale } from './fx.js';
import { heightAt, grass, sky, updateWorld } from './world.js';
import { player, updatePlayer, animateHero } from './hero.js';
import { updateEnemies } from './enemies.js';
import { updateSpells, castPress, fusionPress, cycleSlot, setSlot, slots, ELEMENTS, ORDER, spellHud } from './spells.js';
import { updateSummons, summon, summonHud } from './summons.js';
import './ultimates.js';
import './fusions.js';
import { initZone, updateZone, zone, objective } from './zone.js';

// ---------- Error box (shows crashes on screen; never blocks clicks) ----------
let lastErr = '';
function showError(err, extra = '') {
  const msg = ((err && (err.stack || err.message)) || String(err)) + (extra ? '\n' + extra : ''); if (msg === lastErr) return; lastErr = msg; console.error(err, extra);
  let box = document.getElementById('err-box');
  if (!box) { box = document.createElement('pre'); box.id = 'err-box'; box.style.cssText = 'position:fixed;right:8px;bottom:80px;width:min(560px,60vw);max-height:30vh;overflow:hidden;z-index:9999;background:rgba(40,0,10,.9);color:#ffd0d8;font:11px/1.4 monospace;padding:8px 10px;border-radius:8px;white-space:pre-wrap;pointer-events:none'; document.body.appendChild(box); }
  box.textContent = 'Error (send this to Claude):\n' + msg.split('\n').slice(0, 8).join('\n');
}
function step(fn) { try { fn(); } catch (e) { showError(e); } }
addEventListener('error', (e) => showError(e.error || e.message));
addEventListener('unhandledrejection', (e) => showError(e.reason));

// ---------- Save ----------
const SAVE_KEY = 'riftbound-save-v3';
const save = { scrap: 0, bestCombo: 0, quality: 'auto', slots: { a: 'fire', b: 'frost' }, up: {}, zone: { arenas: [false, false, false], sentinel: false, golem: false } };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { /* storage unavailable */ }
const writeSave = () => { try { save.scrap = G.scrap; save.slots = { ...slots }; localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } };
G.scrap = save.scrap || 0; G.dark = 0; G.darkT = 0; G.skyFlash = G.skyFlash || 0; G.shake = G.shake || 0; G.hitstop = 0; G.time = G.time || 0; G.saveZone = writeSave;
if (save.slots && ELEMENTS[save.slots.a] && ELEMENTS[save.slots.b]) { setSlot('a', save.slots.a); setSlot('b', save.slots.b); }

// ---------- Upgrades ----------
const UPG = [
  { k: 'hp', name: 'Vitality', desc: '+15 max health' }, { k: 'mana', name: 'Wellspring', desc: '+15 max mana' },
  { k: 'melee', name: 'Blade Edge', desc: '+12% blade damage' }, { k: 'blaster', name: 'Overcharge', desc: '+12% blaster damage' },
  { k: 'spell', name: 'Arcane Focus', desc: '+12% spell damage' }, { k: 'summon', name: 'Pact Bond', desc: '+15% summon damage' },
];
const COST = [40, 80, 140, 220, 320], lv = (k) => save.up[k] || 0;
function applyUpgrades() {
  G.mods = { melee: 1 + 0.12 * lv('melee'), blaster: 1 + 0.12 * lv('blaster'), spell: 1 + 0.12 * lv('spell'), summon: 1 + 0.15 * lv('summon') };
  player.maxHp = 100 + 15 * lv('hp'); player.maxMana = 100 + 15 * lv('mana'); player.hp = Math.min(Math.max(player.hp, 1), player.maxHp);
}
const statLine = () => `Rift shards: ${G.scrap} · Best combo: ${save.bestCombo}`;
function buildUpgrades() {
  const box = $('upgrades'); if (!box) return; box.innerHTML = '';
  for (const u of UPG) {
    const l = lv(u.k), row = document.createElement('div'); row.className = 'up-row';
    const pips = Array.from({ length: 5 }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('');
    const cost = l < 5 ? COST[l] : null;
    row.innerHTML = `<div class="up-info"><b>${u.name}</b><span>${u.desc}</span><span class="pips">${pips}</span></div>`;
    const b = document.createElement('button'); b.className = 'qbtn'; b.textContent = cost ? `${cost} ◆` : 'Max'; b.disabled = !cost || G.scrap < cost;
    b.onclick = () => { if (!cost || G.scrap < cost) return; G.scrap -= cost; save.up[u.k] = l + 1; applyUpgrades(); writeSave(); buildUpgrades(); $('pause-stats').textContent = statLine(); };
    row.appendChild(b); box.appendChild(row);
  }
}
applyUpgrades();

// ---------- Device ----------
function setTouch(on) { G.touch = on; document.body.classList.toggle('touch', on); if (on && G.playing) $('touch-ui').classList.remove('hidden'); }
setTouch(matchMedia('(pointer: coarse)').matches);
addEventListener('touchstart', () => { if (!G.touch) setTouch(true); }, { passive: true });

// ---------- HUD helpers shared through G ----------
let toastTimer = 0;
G.toast = (text, time = 2.4) => { const el = $('toast'); el.textContent = text; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), time * 1000); };
G.flashHurt = () => { const el = $('hurt'); el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 60); };
G.bump = (id) => { const el = $(id); if (!el) return; el.classList.remove('bump', 'empty'); void el.offsetWidth; el.classList.add(id.endsWith('bar') ? 'empty' : 'bump'); };
const combo = { n: 0, t: 0 };
G.addCombo = (n) => { combo.n += n; combo.t = 2.4; if (combo.n >= 2) { const el = $('combo'); el.textContent = `${combo.n} hits`; el.classList.add('show'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } if (combo.n > save.bestCombo) save.bestCombo = combo.n; };
G.resetCombo = () => { combo.n = 0; combo.t = 0; $('combo').classList.remove('show'); };
G.onKill = () => { writeSave(); };
G.onVictory = () => { if (document.exitPointerLock) document.exitPointerLock(); G.paused = true; $('victory-screen').classList.remove('hidden'); $('victory-stats').textContent = statLine(); };

// ---------- Quality ----------
const QUALITY_ORDER = ['low', 'medium', 'high'], PIXEL_CAP = { low: 0.6, medium: 1, high: 1.5 };
if (save.quality !== 'auto' && !PIXEL_CAP[save.quality]) save.quality = 'auto';
let qualityLevel = save.quality !== 'auto' ? save.quality : (G.touch ? 'medium' : 'high');
function applyQuality() {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, PIXEL_CAP[qualityLevel])); renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); setPointScale(); grass.visible = qualityLevel !== 'low';
  document.querySelectorAll('.qbtn[data-q]').forEach((b) => b.classList.toggle('active', b.dataset.q === save.quality));
}
const perf = { frames: 0, time: 0, grace: 2 };
function trackPerf(raw) {
  if (raw > 0.25) return; perf.frames++; perf.time += raw; if (perf.time < 2) return;
  const fps = perf.frames / perf.time; perf.frames = 0; perf.time = 0; $('fps-readout').textContent = `${Math.round(fps)} fps · ${qualityLevel} quality`;
  if (save.quality !== 'auto' || !G.playing || G.paused) return; if (perf.grace > 0) { perf.grace--; return; }
  if (fps < 45) { const i = QUALITY_ORDER.indexOf(qualityLevel); if (i > 0) { qualityLevel = QUALITY_ORDER[i - 1]; applyQuality(); G.toast('Graphics lowered for smoother play'); perf.grace = 1; } }
}
document.querySelectorAll('.qbtn[data-q]').forEach((b) => b.addEventListener('click', () => { save.quality = b.dataset.q; qualityLevel = save.quality === 'auto' ? (G.touch ? 'medium' : 'high') : save.quality; perf.grace = 2; applyQuality(); writeSave(); }));
applyQuality(); addEventListener('resize', applyQuality);

// ---------- Zone ----------
step(() => initZone(save.zone));

// ---------- Spell picker ----------
function buildPicker() {
  for (const which of ['a', 'b']) {
    const box = $(`pick-${which}`); if (!box) continue; box.innerHTML = '';
    for (const el of ORDER) {
      const E = ELEMENTS[el], b = document.createElement('button'); b.className = 'pk' + (slots[which] === el ? ' active' : ''); b.style.color = E.css;
      b.innerHTML = `<span class="dot" style="background:${E.css}"></span><span style="color:var(--ink)">${E.name}</span>`;
      b.onclick = () => { setSlot(which, el); buildPicker(); writeSave(); }; box.appendChild(b);
    }
  }
  $('pick-fusion').textContent = `Fusion: ${spellHud().fusion.name}`;
}

// ---------- Menus ----------
$('save-line').textContent = save.scrap > 0 ? statLine() : '';
function releaseHeld() { for (const k of Object.keys(keys)) keys[k] = false; stick.x = stick.y = 0; input.mouseAtk = input.touchAtk = input.mouseBlock = input.touchBlock = input.keySkill = input.touchSkill = false; }
function setPaused(v) {
  if (!G.playing || !$('victory-screen').classList.contains('hidden')) return;
  G.paused = v; $('pause-screen').classList.toggle('hidden', !v); $('summon-pop').classList.add('hidden');
  if (v) { releaseHeld(); step(buildPicker); step(buildUpgrades); $('pause-stats').textContent = statLine(); writeSave(); }
}
function requestLock() { if (G.touch) return; try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* unsupported */ } }
$('start-btn').addEventListener('click', () => {
  G.playing = true; G.paused = false; G.hitstop = 0; $('start-screen').classList.add('hidden'); $('hud').classList.remove('hidden');
  if (G.touch) $('touch-ui').classList.remove('hidden'); else requestLock();
  cam.yaw = player.facing + Math.PI; cam.pitch = 0.35; perf.grace = 2;
  step(() => G.toast(objective(), 3.5));
});
$('resume-btn').addEventListener('click', () => { setPaused(false); requestLock(); });
$('pause-btn').addEventListener('click', () => setPaused(true));
$('victory-btn').addEventListener('click', () => { $('victory-screen').classList.add('hidden'); G.paused = false; requestLock(); G.toast('Endless rifts begin', 2.5); });
$('weapon-chip').addEventListener('click', () => { if (G.playing && !G.paused) input.swap = true; });
$('spell-a').addEventListener('click', () => { if (G.playing && !G.paused) cycleSlot('a'); });
$('spell-b').addEventListener('click', () => { if (G.playing && !G.paused) cycleSlot('b'); });
const SUM_KEYS = ['wolf', 'dragon', 'knight', 'titan'];
SUM_KEYS.forEach((k) => { const el = $(`sum-${k}`); if (el) el.addEventListener('click', () => { if (G.playing && !G.paused) summon(k); }); });

// ---------- Desktop input ----------
document.addEventListener('pointerlockchange', () => { G.locked = document.pointerLockElement === canvas; if (G.locked) { if (!document.getElementById('el-wheel-open')) setPaused(false); } else if (G.playing && !G.touch) setPaused(true); });
canvas.addEventListener('mousedown', (e) => {
  if (!G.playing || G.paused) return;
  if (!G.touch && !G.locked) requestLock();
  if (e.button === 0) { input.attack = true; input.mouseAtk = true; } if (e.button === 2) input.mouseBlock = true;
});
addEventListener('mouseup', (e) => { if (e.button === 0) input.mouseAtk = false; if (e.button === 2) input.mouseBlock = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('mousemove', (e) => {
  if (!G.playing || G.paused) return;
  if (!G.locked && !e.buttons) return; // without pointer lock: hold a mouse button and drag to look
  cam.yaw = (Number.isFinite(cam.yaw) ? cam.yaw : 0) - e.movementX * 0.0024;
  cam.pitch = clamp((Number.isFinite(cam.pitch) ? cam.pitch : 0.35) + e.movementY * 0.0022, -0.25, 1.15);
});
addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  if (!G.playing) return; if (e.code === 'KeyP') { setPaused(!G.paused); return; } if (G.paused) return;
  keys[e.code] = true; if (e.repeat) return;
  const k = e.code;
  if (k === 'Space') input.jump = true;
  if (k === 'ShiftLeft' || k === 'ShiftRight' || k === 'KeyK') input.dodge = true;
  if (k === 'KeyJ') input.attack = true;
  if (k === 'KeyQ') input.swap = true;
  if (k === 'KeyC') { input.skill = true; input.keySkill = true; }
  if (k === 'KeyG') input.grenade = true;
  if (k === 'KeyE') castPress('a');
  if (k === 'KeyR') castPress('b');
  if (k === 'KeyV') fusionPress();
  if (k === 'KeyZ') cycleSlot('a');
  if (k === 'KeyX') cycleSlot('b');
  const d = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(k); if (d >= 0) summon(SUM_KEYS[d]);
});
addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'KeyC') input.keySkill = false; });
addEventListener('blur', releaseHeld);
document.addEventListener('visibilitychange', () => { if (document.hidden && G.playing) setPaused(true); });

// ---------- Touch input ----------
{
  const sz = $('stick-zone'), lz = $('look-zone'), base = $('stick-base'), knob = $('stick-knob'), look = { id: null, x: 0, y: 0 };
  sz.addEventListener('pointerdown', (e) => { if (stick.id != null) return; stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; base.style.left = `${e.clientX}px`; base.style.top = `${e.clientY}px`; base.classList.add('active'); sz.setPointerCapture(e.pointerId); });
  sz.addEventListener('pointermove', (e) => { if (e.pointerId !== stick.id) return; let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const max = 55, l = Math.hypot(dx, dy); if (l > max) { dx *= max / l; dy *= max / l; } stick.x = dx / max; stick.y = -dy / max; knob.style.transform = `translate(${dx}px,${dy}px)`; });
  const endS = (e) => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; base.style.left = ''; base.style.top = ''; base.classList.remove('active'); };
  sz.addEventListener('pointerup', endS); sz.addEventListener('pointercancel', endS);
  lz.addEventListener('pointerdown', (e) => { if (look.id !== null) return; look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; lz.setPointerCapture(e.pointerId); });
  lz.addEventListener('pointermove', (e) => { if (e.pointerId !== look.id || G.paused) return; cam.yaw = (Number.isFinite(cam.yaw) ? cam.yaw : 0) - (e.clientX - look.x) * 0.007; cam.pitch = clamp((Number.isFinite(cam.pitch) ? cam.pitch : 0.35) + (e.clientY - look.y) * 0.005, -0.25, 1.15); look.x = e.clientX; look.y = e.clientY; });
  const endL = (e) => { if (e.pointerId === look.id) look.id = null; }; lz.addEventListener('pointerup', endL); lz.addEventListener('pointercancel', endL);
  const bind = (id, down, up = () => {}) => { const b = $(id); if (!b) return; b.addEventListener('pointerdown', (e) => { e.preventDefault(); down(); b.classList.add('down'); b.setPointerCapture(e.pointerId); }); const u = () => { up(); b.classList.remove('down'); }; b.addEventListener('pointerup', u); b.addEventListener('pointercancel', u); };
  bind('btn-attack', () => { input.attack = true; input.touchAtk = true; }, () => { input.touchAtk = false; });
  bind('btn-block', () => { input.touchBlock = true; }, () => { input.touchBlock = false; });
  bind('btn-skill', () => { input.skill = true; input.touchSkill = true; }, () => { input.touchSkill = false; });
  bind('btn-dodge', () => { input.dodge = true; }); bind('btn-jump', () => { input.jump = true; }); bind('btn-nade', () => { input.grenade = true; });
  bind('btn-spa', () => castPress('a')); bind('btn-spb', () => castPress('b')); bind('btn-fuse', () => fusionPress());
  bind('btn-summon', () => $('summon-pop').classList.toggle('hidden'));
  document.querySelectorAll('#summon-pop button').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); summon(b.dataset.s); $('summon-pop').classList.add('hidden'); }));
}

// ---------- Camera ----------
const camT = player.pos.clone(); camT.y += 1.4;
let camDist = 6.8, camYaw = player.facing + Math.PI, camPitch = 0.35;
function updateCamera(dt) {
  if (Number.isFinite(cam.yaw)) camYaw = cam.yaw; else cam.yaw = camYaw;
  if (Number.isFinite(cam.pitch)) camPitch = clamp(cam.pitch, -0.25, 1.15); cam.pitch = camPitch;
  if (!Number.isFinite(camT.x + camT.y + camT.z) || camT.distanceTo(player.pos) > 30) camT.copy(player.pos).setY(player.pos.y + 1.4);
  const kx = 1 - Math.exp(-12 * dt), ky = 1 - Math.exp(-8 * dt);
  camT.x += (player.pos.x - camT.x) * kx; camT.z += (player.pos.z - camT.z) * kx; camT.y += (player.pos.y + 1.4 - camT.y) * ky;
  const want = zone.boss && zone.boss.alive && zone.boss.type === 'golem' ? 9.5 : 6.8;
  camDist += (want - camDist) * (1 - Math.exp(-2 * dt)); if (!Number.isFinite(camDist)) camDist = 6.8;
  const cp = Math.cos(camPitch);
  camera.position.set(camT.x + Math.sin(camYaw) * cp * camDist, camT.y + Math.sin(camPitch) * camDist, camT.z + Math.cos(camYaw) * cp * camDist);
  const floor = heightAt(camera.position.x, camera.position.z) + 0.6; if (camera.position.y < floor) camera.position.y = floor;
  if (!Number.isFinite(G.shake)) G.shake = 0;
  if (G.shake > 0.002) { camera.position.x += (Math.random() - 0.5) * G.shake; camera.position.y += (Math.random() - 0.5) * G.shake; G.shake *= Math.exp(-10 * dt); }
  camera.lookAt(camT.x, camT.y + 0.4, camT.z);
  if (cam.target && cam.target.copy) cam.target.copy(camT);
}

// ---------- HUD ----------
const hud = { weapon: '', a: '', b: '', fu: '', obj: '', boss: '' };
function updateHud(dt) {
  if (!G.playing) return; const p = player;
  if (combo.t > 0) { combo.t -= dt; if (combo.t <= 0) G.resetCombo(); }
  $('hp-fill').style.width = `${clamp(p.hp / p.maxHp, 0, 1) * 100}%`; $('st-fill').style.width = `${clamp(p.stamina, 0, 100)}%`; $('scrap').textContent = G.scrap;
  const ob = objective(); if (hud.obj !== ob) { hud.obj = ob; $('objective').textContent = ob; }
  const B = zone.boss && zone.boss.alive ? zone.boss : null; $('boss').classList.toggle('hidden', !B);
  if (B) {
    if (hud.boss !== zone.bossName) { hud.boss = zone.bossName; $('boss-name').textContent = zone.bossName; }
    $('boss-fill').style.width = `${clamp(B.hp / B.maxHp, 0, 1) * 100}%`;
    $('boss-armor').style.width = `${B.state === 'kneel' ? 0 : clamp(B.poise / (B.T.poise || 1), 0, 1) * 100}%`;
  }
  if (hud.weapon !== p.weapon) { hud.weapon = p.weapon; $('weapon-name').textContent = p.weapon === 'blade' ? 'Blade' : 'Blaster'; $('heat').classList.toggle('hidden', p.weapon !== 'blaster'); $('skill-name').textContent = p.weapon === 'blade' ? 'Flurry' : 'Scatter · hold: Beam'; }
  if (p.weapon === 'blaster') { $('heat-fill').style.width = `${p.heat}%`; $('heat').classList.toggle('hot', p.overheated); }
  const sk = p.weapon === 'blade' ? 1 - p.skillCd / 4 : Math.min(1 - p.skillCd / 2.5, 1 - p.beamCd / 6);
  $('skill-fill').style.width = `${clamp(sk, 0, 1) * 100}%`; $('skill-chip').classList.toggle('ready', sk >= 1);
  const nd = 1 - p.nadeCd / 8; $('nade-fill').style.width = `${clamp(nd, 0, 1) * 100}%`; $('nade-chip').classList.toggle('ready', nd >= 1);
  const S = spellHud(); $('mn-fill').style.width = `${clamp(S.mana, 0, 1) * 100}%`;
  for (const [w, s] of [['a', S.a], ['b', S.b]]) {
    if (hud[w] !== s.spell) { hud[w] = s.spell; $(`s${w}-name`).textContent = s.spell; $(`s${w}-dot`).style.background = s.css; $(`s${w}-dot`).style.color = s.css; $(`btn-sp${w}`).style.borderColor = s.css; $(`btn-sp${w}`).textContent = s.name; }
    $(`s${w}-fill`).style.width = `${(1 - clamp(s.cd, 0, 1)) * 100}%`;
  }
  if (hud.fu !== S.fusion.name) { hud.fu = S.fusion.name; $('fu-name').textContent = S.fusion.name; }
  $('fu-fill').style.width = `${(1 - clamp(S.fusion.cd, 0, 1)) * 100}%`; $('fusion-chip').classList.toggle('ready', S.fusion.cd <= 0 && p.mana >= S.fusion.cost);
  for (const s of summonHud()) { $(`sf-${s.key}`).style.width = `${(1 - clamp(s.cd, 0, 1)) * 100}%`; $(`sum-${s.key}`).classList.toggle('ready', s.cd <= 0 && !s.busy); }
  $('crosshair').classList.toggle('hidden', !(p.weapon === 'blaster' && !G.touch && G.locked && !G.paused));
  $('lock-hint').classList.toggle('hidden', G.touch || G.paused || G.locked);
}

// ---------- Safety: repair broken state so the screen never freezes ----------
const SPAWN = new THREE.Vector3(0, 0, 6);
function sanitizeState() {
  if (!(G.hitstop >= 0) || G.hitstop > 0.3) G.hitstop = 0;
  if (!Number.isFinite(G.time)) G.time = 0;
  if (!Number.isFinite(player.pos.x + player.pos.y + player.pos.z)) { player.pos.set(SPAWN.x, heightAt(SPAWN.x, SPAWN.z), SPAWN.z); player.vel.set(0, 0, 0); player.vy = 0; showError(new Error('Player position became invalid and was reset')); }
  if (!Number.isFinite(player.vel.x + player.vel.z)) player.vel.set(0, 0, 0);
  if (!Number.isFinite(player.vy)) player.vy = 0;
}
function removeBrokenObjects() {
  const bad = [];
  scene.traverse((o) => {
    if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
    const g = o.geometry, m = o.material;
    if (!g || !m || (!o.isSprite && (!g.attributes || !g.attributes.position)) || !Number.isFinite(o.position.x + o.position.y + o.position.z) || !Number.isFinite(o.scale.x + o.scale.y + o.scale.z)) bad.push(o);
  });
  bad.forEach((o) => { if (o.parent) o.parent.remove(o); });
  return bad.length;
}
function safeRender() {
  try { renderer.render(scene, camera); }
  catch (e) {
    const n = removeBrokenObjects();
    showError(e, `Removed ${n} broken object(s) from the scene.`);
    try { renderer.render(scene, camera); } catch (e2) { showError(e2, 'Render still failing after cleanup.'); }
  }
}

// ---------- Main loop ----------
const clock = new THREE.Clock(), BG = new THREE.Color(LOOK.fog ?? 0x0b1020);
const BASE_EXP = renderer.toneMappingExposure || 1, BASE_HEMI = hemi.intensity || 2.4;
function frame() {
  requestAnimationFrame(frame);
  const raw = clock.getDelta(), real = Math.min(raw, 0.05); trackPerf(raw);
  step(sanitizeState);
  const active = G.playing && !G.paused; let dt = 0;
  if (active) { if (G.hitstop > 0) G.hitstop -= real; else dt = real; }
  if (!G.paused) G.time += real;
  if (dt > 0) { step(() => updatePlayer(dt)); step(() => updateEnemies(dt)); step(() => updateSpells(dt)); step(() => updateSummons(dt)); step(() => updateZone(dt)); }
  const fxDt = G.paused ? 0 : (G.hitstop > 0 ? real * 0.15 : real);
  step(() => updateFx(fxDt)); step(() => animateHero(G.playing ? dt : real));
  if (!G.paused) step(() => updateWorld(real, player.pos));
  if (!G.playing) cam.yaw = (Number.isFinite(cam.yaw) ? cam.yaw : 0) + real * 0.12;
  step(() => {
    G.skyFlash = Math.max(0, (G.skyFlash || 0) - real * 1.6); G.dark = damp(G.dark || 0, G.darkT || 0, 2.5, real); if (!Number.isFinite(G.dark)) G.dark = 0;
    if (scene.fog) { scene.fog.color.copy(BG); if (G.skyCol) scene.fog.color.lerp(G.skyCol, G.skyFlash * 0.4); scene.fog.color.multiplyScalar(1 - 0.75 * G.dark); }
    hemi.intensity = (BASE_HEMI + G.skyFlash * 3) * (1 - 0.7 * G.dark);
    renderer.toneMappingExposure = BASE_EXP * (1 - 0.35 * G.dark);
    if (sky.material && sky.material.color) sky.material.color.setScalar(1 - 0.8 * G.dark);
  });
  step(() => updateCamera(real)); step(() => updateNumbers(real)); step(() => updateHud(real));
  step(() => { sky.position.copy(camera.position); });
  safeRender();
}
frame();
