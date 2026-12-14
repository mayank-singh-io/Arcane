import { THREE, G, scene, camera, canvas, glowMat } from './core.js';
import { addFx, crescentGeo } from './fx.js';

// ================= 2D overlay for anime screen effects =================
const ov = document.createElement('canvas');
ov.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:4';
document.body.appendChild(ov);
const ctx = ov.getContext('2d');
let DPR = 1;
function resize() { DPR = Math.min(devicePixelRatio || 1, 1.5); ov.width = Math.round(innerWidth * DPR); ov.height = Math.round(innerHeight * DPR); }
resize(); addEventListener('resize', resize);

const st = { lines: 0, linesMax: 1, vig: 0, vigMax: 1, vigCol: '255,40,60', tint: 0, tintCol: '90,30,160', cut: null, banners: [], seals: [], fovT: 0, fovMax: 1, fovAmt: 0, slow: 0, slowF: 1, hooks: [] };
const BASE_FOV = camera.fov;
let flashTimer = 0;
const INKGEO = crescentGeo(1, 0.32);

export const AFX = {
  impact(ms = 70) { const el = canvas || document.querySelector('canvas'); if (!el) return; el.style.filter = 'invert(1) grayscale(1) contrast(3)'; clearTimeout(flashTimer); flashTimer = setTimeout(() => { el.style.filter = ''; }, ms); },
  speedLines(d = 0.5) { st.lines = Math.max(st.lines, d); st.linesMax = Math.max(st.lines, 0.01); },
  vignette(col = '255,40,60', d = 1) { st.vigCol = col; st.vig = d; st.vigMax = d; },
  tint(col = '90,30,160', d = 4) { st.tintCol = col; st.tint = d; },
  cutIn(title, sub = '', color = '#ff7ae0') { st.cut = { t: 0, max: 1.15, title, sub, color }; },
  banner(text, color = '#ffffff', d = 1.1, size = 52) { st.banners.push({ text, color, t: 0, max: d, size }); },
  seals(n = 3) { st.seals = []; for (let i = 0; i < n; i++) st.seals.push({ s: i % 4, t: -i * 0.12 }); },
  fov(amount = 0.08, d = 0.4) { st.fovAmt = amount; st.fovT = d; st.fovMax = d; },
  slowMo(d = 1, f = 0.3) { st.slow = d; st.slowF = f; },
  hook(fn) { st.hooks.push(fn); },
  unhook(fn) { st.hooks = st.hooks.filter((h) => h !== fn); },
  inkSlash(pos, color = 0x9ff3ff, size = 1, angle = Math.random() * Math.PI * 2, life = 0.28) {
    const g = new THREE.Group();
    const ink = new THREE.Mesh(INKGEO, new THREE.MeshBasicMaterial({ color: 0x07060c, side: THREE.DoubleSide, transparent: true, depthWrite: false, opacity: 0.9 }));
    const col = new THREE.Mesh(INKGEO, glowMat(color, 0.95, THREE.DoubleSide));
    const core = new THREE.Mesh(INKGEO, glowMat(0xffffff, 0.9, THREE.DoubleSide));
    ink.scale.set(1.14, 1.25, 1); ink.renderOrder = 3; col.renderOrder = 4; core.renderOrder = 5; core.scale.set(1.0, 0.4, 1);
    g.add(ink, col, core); g.position.copy(pos); scene.add(g);
    addFx(life, (k) => { g.quaternion.copy(camera.quaternion); g.rotateZ(angle); g.scale.setScalar(size * (0.7 + 0.5 * Math.min(1, k * 4))); const o = 1 - Math.max(0, (k - 0.4) / 0.6); ink.material.opacity = 0.9 * o; col.material.opacity = 0.95 * o; core.material.opacity = 0.9 * o; },
      () => { scene.remove(g); ink.material.dispose(); col.material.dispose(); core.material.dispose(); });
  },
};

// ================= Drawing helpers =================
function portrait(x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = '#1e2a4a'; ctx.beginPath(); ctx.moveTo(-70, 120); ctx.lineTo(-50, 30); ctx.lineTo(50, 30); ctx.lineTo(70, 120); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8a2a4a'; ctx.fillRect(-34, 22, 68, 16);
  ctx.fillStyle = '#f4d9c6'; ctx.beginPath(); ctx.ellipse(0, -10, 34, 40, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(-13, -8, 8, 10, 0, 0, Math.PI * 2); ctx.ellipse(13, -8, 8, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3fb8e8'; ctx.beginPath(); ctx.ellipse(-12, -7, 5.5, 8, 0, 0, Math.PI * 2); ctx.ellipse(14, -7, 5.5, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0a1830'; ctx.beginPath(); ctx.arc(-12, -6, 3, 0, Math.PI * 2); ctx.arc(14, -6, 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-14, -10, 1.8, 0, Math.PI * 2); ctx.arc(12, -10, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e6ecf6'; ctx.beginPath(); ctx.moveTo(-40, -6);
  for (let i = 0; i <= 10; i++) ctx.lineTo(-40 + i * 8, -52 - (i % 2 ? 0 : 18) - Math.sin(i) * 4);
  ctx.lineTo(40, -6); ctx.lineTo(30, -30); ctx.lineTo(0, -22); ctx.lineTo(-30, -30); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#07060c'; ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
}
function sealGlyph(x, y, s, a) {
  ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 3 * DPR; ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 10 * DPR; ctx.beginPath();
  const r = 14 * DPR;
  if (s === 0) { ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); }
  else if (s === 1) { ctx.moveTo(0, -r); ctx.lineTo(r, r * 0.7); ctx.lineTo(-r, r * 0.7); ctx.closePath(); }
  else if (s === 2) { ctx.rect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6); ctx.moveTo(-r * 0.8, -r * 0.8); ctx.lineTo(r * 0.8, r * 0.8); }
  else { ctx.moveTo(-r, -r * 0.6); ctx.lineTo(r, -r * 0.6); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.moveTo(-r, r * 0.6); ctx.lineTo(r, r * 0.6); }
  ctx.stroke(); ctx.restore();
}

// ================= Auto effects on big moments =================
function autoFx() {
  for (const e of G.enemies) {
    if (e._afh === undefined) { e._afh = e.hp; continue; }
    if (e.hp < e._afh) { const d = e._afh - e.hp; e._afh = e.hp; if (d >= 45) { AFX.impact(45); AFX.fov(0.04, 0.22); } }
    if (!e.alive && !e._afdead) { e._afdead = true; if (e.T && e.T.boss) { AFX.slowMo(1.4, 0.25); AFX.impact(130); AFX.banner('FINISH', '#ffd27a', 1.6, 72); AFX.speedLines(1.2); } }
  }
}

// ================= Frame =================
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const W = ov.width, H = ov.height; ctx.clearRect(0, 0, W, H);
  if (G.playing) autoFx();
  if (st.slow > 0 && G.playing && !G.paused) { st.slow -= dt; if (!(G.hitstop > 0)) G.hitstop = Math.min(0.25, dt * (1 / Math.max(0.1, st.slowF) - 1)); }
  if (st.fovT > 0) { st.fovT -= dt; const k = Math.max(0, st.fovT / st.fovMax); camera.fov = BASE_FOV * (1 - st.fovAmt * Math.sin(k * Math.PI)); camera.updateProjectionMatrix(); if (st.fovT <= 0) { camera.fov = BASE_FOV; camera.updateProjectionMatrix(); } }
  if (st.tint > 0) { st.tint -= dt; ctx.fillStyle = `rgba(${st.tintCol},${Math.min(0.22, st.tint * 0.2)})`; ctx.fillRect(0, 0, W, H); }
  if (st.vig > 0) { st.vig -= dt; const a = Math.max(0, st.vig / st.vigMax) * (0.55 + 0.15 * Math.sin(now / 120)); const gr = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.7); gr.addColorStop(0, `rgba(${st.vigCol},0)`); gr.addColorStop(1, `rgba(${st.vigCol},${a})`); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); }
  if (st.lines > 0) { st.lines -= dt; const a = Math.max(0, st.lines / st.linesMax) * 0.55; ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 2 * DPR; const cx = W / 2, cy = H / 2, R0 = Math.min(W, H) * 0.28;
    for (let i = 0; i < 56; i++) { const ang = Math.random() * Math.PI * 2, r0 = R0 + Math.random() * R0 * 0.5; ctx.beginPath(); ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0); ctx.lineTo(cx + Math.cos(ang) * W, cy + Math.sin(ang) * W); ctx.stroke(); } }
  if (st.seals.length) { let alive = false; st.seals.forEach((s, i) => { s.t += dt; if (s.t < 0) { alive = true; return; } const a = Math.max(0, 1 - Math.max(0, s.t - 0.5) / 0.4); if (a > 0) alive = true; sealGlyph(W / 2 + (i - (st.seals.length - 1) / 2) * 46 * DPR, H * 0.36 - Math.min(1, s.t * 6) * 10 * DPR, s.s, a); }); if (!alive) st.seals = []; }
  st.banners = st.banners.filter((b) => { b.t += dt; const k = b.t / b.max; if (k >= 1) return false; const pop = k < 0.12 ? 1.4 - (k / 0.12) * 0.4 : 1, a = k > 0.75 ? (1 - k) / 0.25 : 1; ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, H * 0.3); ctx.scale(pop, pop); ctx.font = `900 ${b.size * DPR}px Cinzel, Georgia, serif`; ctx.textAlign = 'center'; ctx.lineWidth = 8 * DPR; ctx.strokeStyle = '#07060c'; ctx.strokeText(b.text, 0, 0); ctx.fillStyle = b.color; ctx.fillText(b.text, 0, 0); ctx.restore(); return true; });
  if (st.cut) {
    const c = st.cut; c.t += dt; const k = c.t / c.max;
    if (k >= 1) st.cut = null;
    else { const e = k < 0.18 ? k / 0.18 : k > 0.82 ? (1 - k) / 0.18 : 1, bh = H * 0.34, y0 = H * 0.33;
      ctx.save(); ctx.globalAlpha = 0.55 * e; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; ctx.translate((1 - e) * -W, 0);
      ctx.beginPath(); ctx.moveTo(0, y0 + bh * 0.1); ctx.lineTo(W, y0 - bh * 0.1); ctx.lineTo(W, y0 + bh * 0.9); ctx.lineTo(0, y0 + bh * 1.1); ctx.closePath(); ctx.fillStyle = c.color; ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, y0 + bh * 0.16); ctx.lineTo(W, y0 - bh * 0.04); ctx.lineTo(W, y0 + bh * 0.84); ctx.lineTo(0, y0 + bh * 1.04); ctx.closePath(); ctx.fillStyle = '#0b0b12'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2 * DPR; for (let j = 0; j < 16; j++) { const yy = y0 + bh * (0.15 + j * 0.045), xx = (j * 137 + c.t * 2200 * DPR) % W; ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + 160 * DPR, yy - 8 * DPR); ctx.stroke(); }
      portrait(W * 0.24 + k * 30 * DPR, y0 + bh * 0.45, bh / 230);
      ctx.textAlign = 'left'; ctx.fillStyle = '#ffffff'; ctx.font = `900 ${Math.round(bh * 0.24)}px Cinzel, Georgia, serif`; ctx.fillText(c.title, W * 0.4, y0 + bh * 0.5);
      ctx.fillStyle = c.color; ctx.font = `700 ${Math.round(bh * 0.09)}px Nunito, system-ui, sans-serif`; ctx.fillText(c.sub, W * 0.405, y0 + bh * 0.68);
      ctx.restore(); }
  }
  st.hooks.forEach((h) => { try { h(ctx, W, H, dt, DPR); } catch (e) { console.error(e); } });
}
requestAnimationFrame(frame);
