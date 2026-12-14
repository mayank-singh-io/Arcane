// ---------- Main loop ----------
const clock = new THREE.Clock(), BG = new THREE.Color(LOOK.fog ?? 0x0b1020);
const BASE_EXP = renderer.toneMappingExposure || 1, BASE_HEMI = hemi.intensity || 2.4;
let lastErr = '';
function showError(err) {
  const msg = (err && (err.stack || err.message)) || String(err); if (msg === lastErr) return; lastErr = msg; console.error(err);
  let box = document.getElementById('err-box');
  if (!box) { box = document.createElement('pre'); box.id = 'err-box'; box.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;max-height:40vh;overflow:auto;z-index:9999;background:rgba(40,0,10,.92);color:#ffd0d8;font:12px/1.4 monospace;padding:10px;border-radius:8px;white-space:pre-wrap'; document.body.appendChild(box); }
  box.textContent = 'Error (send this to Claude):\n' + msg.split('\n').slice(0, 6).join('\n');
}
function step(fn) { try { fn(); } catch (e) { showError(e); } }
addEventListener('error', (e) => showError(e.error || e.message));
addEventListener('unhandledrejection', (e) => showError(e.reason));

function frame() {
  requestAnimationFrame(frame);
  const raw = clock.getDelta(), real = Math.min(raw, 0.05); trackPerf(raw);
  const active = G.playing && !G.paused; let dt = 0;
  if (active) { if (G.hitstop > 0) G.hitstop -= real; else dt = real; }
  if (!G.paused) G.time += real;
  if (dt > 0) { step(() => updatePlayer(dt)); step(() => updateEnemies(dt)); step(() => updateSpells(dt)); step(() => updateSummons(dt)); step(() => updateZone(dt)); }
  const fxDt = G.paused ? 0 : (G.hitstop > 0 ? real * 0.15 : real);
  step(() => updateFx(fxDt)); step(() => animateHero(G.playing ? dt : real));
  if (!G.paused) step(() => updateWorld(real, player.pos));
  if (!G.playing) cam.yaw += real * 0.12;
  step(() => {
    G.skyFlash = Math.max(0, (G.skyFlash || 0) - real * 1.6); G.dark = damp(G.dark || 0, G.darkT || 0, 2.5, real);
    if (scene.fog) { scene.fog.color.copy(BG); if (G.skyCol) scene.fog.color.lerp(G.skyCol, G.skyFlash * 0.4); scene.fog.color.multiplyScalar(1 - 0.75 * G.dark); }
    hemi.intensity = (BASE_HEMI + G.skyFlash * 3) * (1 - 0.7 * G.dark);
    renderer.toneMappingExposure = BASE_EXP * (1 - 0.35 * G.dark);
    if (sky.material && sky.material.color) sky.material.color.setScalar(1 - 0.8 * G.dark);
  });
  step(() => updateCamera(real)); step(() => updateNumbers(real)); step(() => updateHud(real));
  step(() => { sky.position.copy(camera.position); renderer.render(scene, camera); });
}
frame();
