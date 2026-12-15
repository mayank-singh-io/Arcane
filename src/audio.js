import './polish.js';
import { V, G, camera, clamp } from './core.js';
import { player } from './hero.js';
import { slots, spellHud, ELEMENTS } from './spells.js';
import { summonHud } from './summons.js';
import { zone } from './zone.js';

// ================= Engine =================
let A = null, OUT, REV, NB, DIST, MUS, VAR = 1;
const MUS_BASE = 0.55;
const prefs = { sfx: true, music: true };
try { Object.assign(prefs, JSON.parse(localStorage.getItem('riftbound-audio') || '{}')); } catch (e) { /* ignore */ }
const savePrefs = () => { try { localStorage.setItem('riftbound-audio', JSON.stringify(prefs)); } catch (e) { /* ignore */ } };
function curve(k) { const n = 1024, a = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / n * 2 - 1; a[i] = (1 + k) * x / (1 + k * Math.abs(x)); } return a; }
function init() {
  if (A) { if (A.state === 'suspended') A.resume(); return; }
  try {
    A = new (window.AudioContext || window.webkitAudioContext)();
    const comp = A.createDynamicsCompressor(); comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.15; comp.connect(A.destination);
    OUT = A.createGain(); OUT.gain.value = 0.8; OUT.connect(comp);
    MUS = A.createGain(); MUS.gain.value = MUS_BASE; MUS.connect(comp);
    const len = A.sampleRate * 2.6, ir = A.createBuffer(2, len, A.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    const conv = A.createConvolver(); conv.buffer = ir; const rf = A.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 250;
    REV = A.createGain(); REV.gain.value = 0.4; REV.connect(rf); rf.connect(conv); conv.connect(comp);
    DIST = A.createWaveShaper(); DIST.curve = curve(8); const dg = A.createGain(); dg.gain.value = 0.5; DIST.connect(dg); dg.connect(OUT);
    NB = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const nd = NB.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  } catch (e) { A = null; }
}
addEventListener('pointerdown', init, true); addEventListener('keydown', init, true);
function dest(pan = 0, wet = 0.3, dirt = 0) { const g = A.createGain(), p = A.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); p.connect(OUT); if (wet) { const s = A.createGain(); s.gain.value = wet; p.connect(s); s.connect(REV); } if (dirt) { const d = A.createGain(); d.gain.value = dirt; g.connect(d); d.connect(DIST); } return g; }
function env(g, t, a, v, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function N(t, d, o = {}) { const s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); s.buffer = NB; s.loop = true; f.type = o.type || 'bandpass'; f.Q.value = o.q || 1; f.frequency.setValueAtTime((o.f0 || 1000) * VAR, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, (o.f1 || o.f0 || 1000) * VAR), t + d); env(g, t, o.a || 0.004, o.v || 0.5, d); s.connect(f); f.connect(g); g.connect(dest(o.pan || 0, o.wet ?? 0.3, o.dirt || 0)); s.start(t, Math.random()); s.stop(t + d + (o.a || 0) + 0.1); }
function O(t, d, o = {}) { const os = A.createOscillator(), g = A.createGain(); os.type = o.w || 'sine'; os.frequency.setValueAtTime((o.f0 || 440) * VAR, t); os.frequency.exponentialRampToValueAtTime(Math.max(20, (o.f1 || o.f0 || 440) * VAR), t + d); if (o.det) os.detune.value = o.det; env(g, t, o.a || 0.004, o.v || 0.3, d); os.connect(g); g.connect(dest(o.pan || 0, o.wet ?? 0.3, o.dirt || 0)); os.start(t); os.stop(t + d + (o.a || 0) + 0.1); }
function FM(t, d, o) { const car = A.createOscillator(), mod = A.createOscillator(), mg = A.createGain(), g = A.createGain(); car.frequency.value = o.f * VAR; mod.frequency.value = o.f * VAR * o.ratio; mg.gain.setValueAtTime(o.idx * o.f, t); mg.gain.exponentialRampToValueAtTime(1, t + d); mod.connect(mg); mg.connect(car.frequency); env(g, t, 0.002, o.v, d); car.connect(g); g.connect(dest(o.pan || 0, o.wet ?? 0.5)); car.start(t); mod.start(t); car.stop(t + d + 0.1); mod.stop(t + d + 0.1); }
const SUB = (t, f0, f1, d, v, p = 0) => O(t, d, { f0, f1, v, wet: 0, pan: p, a: 0.003 });
const CLICK = (t, v = 0.6, p = 0) => N(t, 0.012, { type: 'highpass', f0: 2500, v, wet: 0, pan: p });
const metal = (t, f, v, d, p = 0) => [1, 2.41, 3.87, 5.13].forEach((m, i) => FM(t, d / (1 + i * 0.4), { f: f * m, ratio: 1.41, idx: 2 - i * 0.3, v: v / (1 + i * 0.6), pan: p, wet: 0.6 }));

// ================= Sound library =================
const S = {
  swing(t, p) { N(t, 0.22, { f0: 600, f1: 4200, q: 2.2, v: 0.5, pan: p - 0.3, wet: 0.2 }); N(t + 0.05, 0.18, { f0: 3500, f1: 900, q: 3, v: 0.3, pan: p + 0.3, wet: 0.2 }); },
  slashHit(t, p) { S.swing(t, p); CLICK(t + 0.05, 0.8, p); metal(t + 0.05, 1800, 0.1, 0.25, p); SUB(t + 0.05, 180, 60, 0.2, 0.6, p); },
  heavy(t, p) { N(t, 0.35, { f0: 300, f1: 3000, q: 2, v: 0.6, pan: p, wet: 0.3 }); CLICK(t + 0.1, 1, p); SUB(t + 0.1, 140, 30, 0.6, 1, p); N(t + 0.1, 0.5, { type: 'lowpass', f0: 3000, f1: 90, v: 0.8, pan: p, dirt: 0.6, wet: 0.5 }); metal(t + 0.1, 700, 0.12, 0.7, p); },
  clang(t, p) { CLICK(t, 1, p); metal(t, 980, 0.22, 1.5, p); metal(t + 0.004, 1470, 0.14, 1.1, p); N(t, 0.08, { type: 'highpass', f0: 5000, f1: 9000, v: 0.6, pan: p, wet: 0.5 }); SUB(t, 220, 110, 0.15, 0.5, p); },
  block(t, p) { CLICK(t, 0.8, p); metal(t, 600, 0.12, 0.4, p); SUB(t, 180, 70, 0.15, 0.6, p); },
  punch(t, p) { CLICK(t, 0.8, p); SUB(t, 260, 70, 0.1, 0.8, p); N(t, 0.07, { f0: 1400, f1: 500, q: 1.5, v: 0.45, pan: p, dirt: 0.5, wet: 0.15 }); },
  roll(t, p) { N(t, 0.35, { f0: 250, f1: 900, q: 1.5, v: 0.4, pan: p, wet: 0.15 }); N(t + 0.05, 0.25, { type: 'lowpass', f0: 500, f1: 150, v: 0.3, pan: p, wet: 0.1 }); },
  jump(t, p) { N(t, 0.15, { f0: 400, f1: 1600, q: 2, v: 0.25, pan: p, wet: 0.15 }); },
  hitS(t, p) { CLICK(t, 0.8, p); SUB(t, 220, 60, 0.18, 0.8, p); N(t, 0.14, { type: 'lowpass', f0: 4500, f1: 300, v: 0.5, pan: p, dirt: 0.4, wet: 0.25 }); },
  hitL(t, p) { CLICK(t, 1, p); SUB(t, 160, 32, 0.5, 1, p); N(t, 0.45, { type: 'lowpass', f0: 5000, f1: 120, v: 0.9, pan: p, dirt: 0.8, wet: 0.4 }); N(t, 0.06, { type: 'highpass', f0: 3000, f1: 7000, v: 0.6, pan: p, wet: 0.3 }); },
  kill(t, p) { S.hitS(t, p); N(t + 0.02, 0.5, { f0: 3000, f1: 600, q: 3, v: 0.3, pan: p, wet: 0.7 }); FM(t + 0.03, 0.5, { f: 1320, ratio: 1.5, idx: 1, v: 0.06, pan: p, wet: 0.8 }); },
  spawn(t, p) { N(t, 0.6, { f0: 200, f1: 1800, q: 4, v: 0.25, a: 0.3, pan: p, wet: 0.7 }); },
  hurt(t, p) { CLICK(t, 0.8, p); SUB(t, 180, 50, 0.25, 0.9, p); N(t, 0.2, { type: 'lowpass', f0: 2000, f1: 200, v: 0.5, pan: p, dirt: 0.6, wet: 0.3 }); },
  death(t) { O(t, 1.6, { w: 'sawtooth', f0: 220, f1: 55, v: 0.12, a: 0.05, wet: 0.8, dirt: 0.4 }); SUB(t, 120, 30, 1, 0.8); N(t, 1.5, { type: 'lowpass', f0: 1500, f1: 80, v: 0.4, wet: 0.8 }); },
  boom(t, p) { CLICK(t, 1, p); SUB(t, 110, 20, 1.4, 1, p); N(t, 1.6, { type: 'lowpass', f0: 3500, f1: 50, v: 1, pan: p, dirt: 1, wet: 0.7 }); for (let i = 0; i < 8; i++) N(t + 0.2 + Math.random() * 0.8, 0.05, { f0: 1200 + Math.random() * 2000, q: 4, v: 0.18, pan: Math.random() * 2 - 1, wet: 0.4 }); },
  quake(t, p) { SUB(t, 70, 24, 1.4, 1, p); N(t, 1.6, { type: 'lowpass', f0: 900, f1: 40, v: 1, pan: p, dirt: 1, wet: 0.5 }); for (let i = 0; i < 10; i++) N(t + 0.08 + i * 0.07, 0.1, { f0: 600 + Math.random() * 1200, q: 5, v: 0.35, pan: Math.random() * 2 - 1, wet: 0.3 }); },
  zap(t, p) { O(t, 0.09, { w: 'square', f0: 1800, f1: 400, v: 0.09, pan: p, dirt: 0.3, wet: 0.15 }); N(t, 0.06, { f0: 4000, f1: 1500, q: 2, v: 0.2, pan: p, wet: 0.1 }); },
  shotgun(t, p) { CLICK(t, 1, p); N(t, 0.3, { type: 'lowpass', f0: 6000, f1: 300, v: 0.9, pan: p, dirt: 0.8, wet: 0.35 }); SUB(t, 200, 50, 0.25, 0.9, p); },
  toss(t, p) { N(t, 0.25, { f0: 500, f1: 2000, q: 2, v: 0.3, pan: p, wet: 0.2 }); },
  charge(t, p, d = 0.8, dark) { O(t, d, { w: 'sawtooth', f0: dark ? 50 : 80, f1: dark ? 400 : 800, v: 0.15, a: d * 0.9, wet: 0.5, dirt: 0.4, pan: p }); N(t, d, { f0: 300, f1: 6000, q: 6, v: 0.3, a: d * 0.9, wet: 0.6, pan: p }); },
  beam(t, p, d = 1.1) { O(t, d, { w: 'sawtooth', f0: 110, f1: 95, v: 0.26, a: 0.05, dirt: 0.8, wet: 0.5, pan: p }); O(t, d, { w: 'square', f0: 165, f1: 140, v: 0.08, a: 0.05, pan: p }); N(t, d, { f0: 1400, f1: 700, q: 1.5, v: 0.35, a: 0.05, wet: 0.5, pan: p }); SUB(t, 80, 40, d, 0.7, p); },
  roar(t, p) { O(t, 1.1, { w: 'sawtooth', f0: 80, f1: 55, v: 0.25, a: 0.1, wet: 0.6, dirt: 0.6, pan: p }); O(t, 1.1, { w: 'sawtooth', f0: 121, f1: 82, v: 0.15, a: 0.1, wet: 0.6, pan: p }); N(t, 1.1, { f0: 500, f1: 250, q: 2, v: 0.4, a: 0.1, wet: 0.7, dirt: 0.4, pan: p }); },
  thunder(t, p) { CLICK(t, 1, p); N(t, 0.06, { type: 'highpass', f0: 2500, f1: 7000, v: 1, pan: p, dirt: 0.8, wet: 0.3 }); for (let i = 0; i < 8; i++) O(t + i * 0.018, 0.035, { w: 'square', f0: 800 + Math.random() * 2500, f1: 150, v: 0.12, pan: p, dirt: 0.5 }); N(t + 0.07, 1.8, { type: 'lowpass', f0: 1100, f1: 45, v: 0.9, pan: p, dirt: 0.6, wet: 0.8 }); SUB(t + 0.05, 75, 28, 1.4, 0.9, p); },
  cut(t) { N(t, 0.25, { type: 'highpass', f0: 3000, f1: 10000, v: 0.4, wet: 0.5 }); [880, 1320, 1760, 2640].forEach((f, i) => FM(t + 0.05 + i * 0.05, 1, { f, ratio: 2, idx: 1, v: 0.1, wet: 0.8, pan: (i - 1.5) * 0.5 })); SUB(t, 200, 60, 0.3, 0.6); O(t + 0.4, 0.8, { w: 'sawtooth', f0: 110, f1: 110, v: 0.1, a: 0.05, wet: 0.7, dirt: 0.4 }); },
  seal(t, p, i = 0) { CLICK(t, 0.9, i % 2 ? 0.4 : -0.4); FM(t, 0.25, { f: 880 + i * 220, ratio: 2, idx: 0.8, v: 0.1, wet: 0.5 }); N(t, 0.05, { type: 'highpass', f0: 3000, f1: 6000, v: 0.3, wet: 0.2 }); },
  poof(t, p) { N(t, 0.35, { type: 'lowpass', f0: 2000, f1: 200, v: 0.6, pan: p, wet: 0.4 }); O(t, 0.15, { f0: 300, f1: 120, v: 0.2, pan: p }); },
  summonCall(t) { SUB(t, 70, 30, 0.8, 1); N(t, 0.7, { type: 'lowpass', f0: 1500, f1: 80, v: 0.7, dirt: 0.8, wet: 0.5 }); [262, 392, 523, 784].forEach((f, i) => FM(t + 0.1 + i * 0.06, 1.2, { f, ratio: 2, idx: 1.2, v: 0.08, wet: 0.9, pan: (i - 1.5) * 0.4 })); },
  crackle(t, p, d = 1) { for (let i = 0; i < d * 50; i++) O(t + i / 50, 0.02, { w: 'square', f0: 1500 + Math.random() * 3000, f1: 400, v: 0.07, pan: p + Math.random() * 0.6 - 0.3, dirt: 0.6, wet: 0.2 }); N(t, d, { type: 'highpass', f0: 4000, f1: 6000, v: 0.22, a: d * 0.6, wet: 0.3, dirt: 0.4 }); },
  whirr(t, p, d = 1) { const os = A.createOscillator(), g = A.createGain(), l = A.createOscillator(), lg = A.createGain(); os.type = 'sawtooth'; os.frequency.value = 180; l.frequency.value = 14; lg.gain.value = 80; l.connect(lg); lg.connect(os.frequency); env(g, t, 0.1, 0.07, d); os.connect(g); g.connect(dest(p, 0.4, 0.6)); os.start(t); l.start(t); os.stop(t + d + 0.2); l.stop(t + d + 0.2); N(t, d, { f0: 400, f1: 1600, q: 3, v: 0.3, a: 0.1, wet: 0.4, pan: p }); },
  kunai(t, p) { N(t, 0.15, { f0: 2500, f1: 5000, q: 4, v: 0.35, pan: p, wet: 0.2 }); metal(t, 2600, 0.04, 0.15, p); },
  shuriken(t, p) { const os = A.createOscillator(), g = A.createGain(), l = A.createOscillator(), lg = A.createGain(); os.type = 'triangle'; os.frequency.value = 1300; l.frequency.value = 30; lg.gain.value = 300; l.connect(lg); lg.connect(os.frequency); env(g, t, 0.02, 0.05, 0.4); os.connect(g); g.connect(dest(p, 0.3)); os.start(t); l.start(t); os.stop(t + 0.5); l.stop(t + 0.5); },
  ki(t, p) { O(t, 0.12, { w: 'square', f0: 900, f1: 300, v: 0.1, pan: p, dirt: 0.4 }); N(t, 0.1, { f0: 3000, f1: 1000, q: 3, v: 0.25, pan: p }); },
  choir(t, p, d = 2) { [220, 277, 330, 440, 554].forEach((f, i) => { O(t, d, { w: 'sawtooth', f0: f, f1: f, v: 0.03, a: d * 0.6, wet: 0.95, pan: (i - 2) * 0.4 }); O(t, d, { w: 'triangle', f0: f * 2, f1: f * 2, v: 0.03, a: d * 0.6, wet: 0.95 }); }); },
  scream(t) { O(t, 1.4, { w: 'sawtooth', f0: 180, f1: 240, v: 0.2, a: 0.2, wet: 0.5, dirt: 1 }); O(t, 1.4, { w: 'sawtooth', f0: 270, f1: 350, v: 0.1, a: 0.2, dirt: 0.8 }); N(t, 1.4, { f0: 600, f1: 1800, q: 2, v: 0.45, a: 0.2, dirt: 0.6, wet: 0.5 }); SUB(t + 0.3, 60, 30, 1.2, 1); N(t + 0.3, 1.2, { type: 'lowpass', f0: 900, f1: 60, v: 0.8, dirt: 0.8, wet: 0.4 }); },
  powerup(t) { O(t, 1.2, { w: 'sawtooth', f0: 55, f1: 220, v: 0.2, a: 0.6, wet: 0.6, dirt: 0.5 }); [220, 277, 330, 440].forEach((f, i) => O(t + 0.6 + i * 0.05, 1, { w: 'square', f0: f, f1: f, v: 0.05, wet: 0.8, a: 0.02 })); N(t, 1.4, { f0: 300, f1: 3000, q: 1.5, v: 0.35, a: 1, wet: 0.6 }); S.boom(t + 0.7, 0); },
  mask(t) { CLICK(t, 1); metal(t, 420, 0.2, 1.2); N(t, 0.3, { type: 'highpass', f0: 3000, f1: 8000, v: 0.4, wet: 0.6 }); S.roar(t + 0.2, 0); O(t + 0.2, 1, { f0: 55, f1: 50, v: 0.5, wet: 0.2 }); },
  shatter(t, p) { [2600, 3300, 4100].forEach((f, i) => FM(t + i * 0.03, 0.6, { f, ratio: 2.76, idx: 1.5, v: 0.08, pan: p, wet: 0.7 })); N(t, 0.4, { type: 'highpass', f0: 3000, f1: 6000, v: 0.4, wet: 0.5, pan: p }); },
  sage(t) { O(t, 2, { f0: 110, f1: 110, v: 0.12, a: 1.1, wet: 0.9 }); O(t, 2, { f0: 165, f1: 165, v: 0.08, a: 1.2, wet: 0.9 }); [330, 440, 660].forEach((f, i) => FM(t + 0.6 + i * 0.3, 1.4, { f, ratio: 3, idx: 0.5, v: 0.05, wet: 0.95 })); N(t, 1.8, { f0: 600, f1: 2400, q: 2, v: 0.2, a: 1.4, wet: 0.9 }); S.boom(t + 1.8, 0); },
  domain(t) { O(t, 2.4, { f0: 55, f1: 55, v: 0.35, a: 0.4, wet: 0.9 }); O(t, 2.4, { w: 'sawtooth', f0: 82, f1: 78, v: 0.08, a: 0.8, wet: 0.95 }); [392, 466, 587].forEach((f, i) => FM(t + 0.4 + i * 0.25, 1.8, { f, ratio: 3.5, idx: 2, v: 0.06, wet: 0.95 })); N(t, 0.6, { f0: 200, f1: 4000, q: 3, v: 0.4, a: 0.5, wet: 0.8 }); },
  pull(t, p) { O(t, 0.9, { f0: 300, f1: 80, v: 0.3, a: 0.1, wet: 0.6, pan: p }); N(t, 0.9, { f0: 3000, f1: 200, q: 5, v: 0.4, wet: 0.7, pan: p }); },
  chain(t, p) { for (let i = 0; i < 8; i++) { metal(t + i * 0.04, 2200 + Math.random() * 800, 0.05, 0.15, p + (Math.random() - 0.5) * 0.6); CLICK(t + i * 0.04, 0.4, p); } },
  blackSpark(t, p) { CLICK(t, 1, p); for (let i = 0; i < 12; i++) O(t + i * 0.012, 0.03, { w: 'square', f0: 300 + Math.random() * 900, f1: 60, v: 0.18, dirt: 1, pan: p + Math.random() - 0.5 }); SUB(t, 120, 25, 0.8, 1, p); N(t, 0.6, { type: 'lowpass', f0: 3000, f1: 60, v: 1, dirt: 1, wet: 0.6, pan: p }); },
  heartbeat(t, p, n = 3) { for (let i = 0; i < n; i++) { SUB(t + i * 0.55, 70, 40, 0.12, 0.9); SUB(t + i * 0.55 + 0.16, 60, 35, 0.12, 0.6); } },
  heal(t) { [523, 659, 784, 1047].forEach((f, i) => FM(t + i * 0.06, 1.4, { f, ratio: 2, idx: 0.6, v: 0.08, wet: 0.9 })); },
  blink(t, p) { O(t, 0.1, { f0: 3200, f1: 300, v: 0.22, wet: 0.6, pan: p - 0.6 }); N(t, 0.1, { type: 'highpass', f0: 7000, f1: 2500, v: 0.3, wet: 0.5, pan: p - 0.6 }); O(t + 0.06, 0.08, { f0: 400, f1: 2800, v: 0.18, wet: 0.6, pan: p + 0.6 }); },
  petal(t) { [1175, 1397, 1760, 2093, 2637].forEach((f, i) => FM(t + i * 0.05, 1.3, { f, ratio: 2.76, idx: 1, v: 0.06, pan: (i - 2) * 0.35, wet: 0.9 })); N(t, 1.1, { type: 'highpass', f0: 5000, f1: 8000, v: 0.15, a: 0.2, wet: 0.9 }); },
  gong(t) { metal(t, 110, 0.25, 2.5); SUB(t, 80, 60, 1.2, 0.6); },
  victory(t) { [523, 659, 784, 1047, 1319].forEach((f, i) => { O(t + i * 0.12, 1.4, { w: 'triangle', f0: f, f1: f, v: 0.1, wet: 0.8, a: 0.02 }); FM(t + i * 0.12, 1.4, { f: f * 2, ratio: 2, idx: 0.5, v: 0.04, wet: 0.9 }); }); },
  fire(t, p, big) { N(t, big ? 1.5 : 0.9, { type: 'lowpass', f0: 3000, f1: 220, v: big ? 1 : 0.8, pan: p, dirt: 0.7, wet: 0.4 }); O(t, 0.7, { w: 'sawtooth', f0: 110, f1: 55, v: 0.18, pan: p, dirt: 0.4 }); SUB(t, 95, 40, 0.5, 0.7, p); for (let i = 0; i < (big ? 34 : 20); i++) N(t + 0.03 + Math.random() * (big ? 1.3 : 0.8), 0.015 + Math.random() * 0.02, { type: 'highpass', f0: 2500 + Math.random() * 3000, v: 0.3, pan: Math.random() * 2 - 1, wet: 0.2 }); },
  frost(t, p) { CLICK(t, 0.6, p); N(t, 0.1, { type: 'highpass', f0: 5000, f1: 8000, v: 0.6, pan: p, wet: 0.3 }); [1568, 2093, 2637, 3136, 4186].forEach((f, i) => FM(t + 0.02 + i * 0.035, 1.5, { f, ratio: 3.5, idx: 1.2, v: 0.08, pan: (i - 2) * 0.3, wet: 0.85 })); N(t + 0.02, 0.7, { f0: 7000, f1: 2500, q: 6, v: 0.25, pan: p, wet: 0.7 }); SUB(t, 140, 60, 0.3, 0.5, p); },
  storm(t, p) { S.thunder(t, p); },
  void(t, p) { O(t, 0.9, { f0: 38, f1: 95, v: 0.7, a: 0.6, wet: 0.3, pan: p }); N(t, 0.85, { f0: 150, f1: 3000, q: 4, v: 0.4, a: 0.7, pan: -0.7, wet: 0.7 }); N(t, 0.85, { f0: 170, f1: 3200, q: 4, v: 0.4, a: 0.7, pan: 0.7, wet: 0.7 }); CLICK(t + 0.85, 1, p); SUB(t + 0.85, 180, 25, 0.9, 1, p); N(t + 0.85, 0.7, { type: 'lowpass', f0: 2000, f1: 60, v: 0.7, dirt: 0.8, wet: 0.6 }); },
  light(t, p) { [523, 659, 784, 1047, 1319].forEach((f, i) => { O(t + i * 0.025, 1.8, { w: 'triangle', f0: f, v: 0.07, a: 0.15, wet: 0.95, pan: (i - 2) * 0.35 }); O(t + i * 0.025, 1.8, { f0: f * 2, v: 0.03, a: 0.2, wet: 0.95, det: 6 }); }); FM(t + 0.1, 2, { f: 2093, ratio: 2, idx: 1, v: 0.09, wet: 0.95 }); SUB(t, 200, 100, 0.3, 0.4, p); },
  earth(t, p) { SUB(t, 62, 26, 1.2, 1, p); N(t, 1.1, { type: 'lowpass', f0: 800, f1: 50, v: 0.9, pan: p, dirt: 0.9, wet: 0.35 }); for (let i = 0; i < 9; i++) { const tt = t + 0.06 + i * 0.07; N(tt, 0.09, { f0: 700 + Math.random() * 1100, f1: 300, q: 5, v: 0.45, pan: Math.random() * 1.6 - 0.8, dirt: 0.3, wet: 0.3 }); O(tt, 0.11, { w: 'triangle', f0: 240 + Math.random() * 150, f1: 80, v: 0.15, pan: Math.random() * 1.6 - 0.8 }); } },
  wind(t, p) { N(t, 1.2, { f0: 250, f1: 2800, q: 5, v: 0.55, a: 0.25, pan: -0.8, wet: 0.5 }); N(t + 0.15, 1.1, { f0: 400, f1: 3400, q: 6, v: 0.5, a: 0.25, pan: 0.8, wet: 0.5 }); O(t, 1, { f0: 650, f1: 1500, v: 0.05, a: 0.3, wet: 0.8 }); },
  water(t, p) { N(t, 0.55, { f0: 2600, f1: 450, q: 1.5, v: 0.7, pan: p, wet: 0.5 }); N(t, 0.12, { type: 'highpass', f0: 3000, f1: 6000, v: 0.45, pan: p, wet: 0.3 }); SUB(t, 120, 55, 0.3, 0.6, p); for (let i = 0; i < 14; i++) { const tt = t + 0.12 + Math.random() * 0.8, f = 420 + Math.random() * 1000; O(tt, 0.07, { f0: f, f1: f * 2.5, v: 0.12, pan: Math.random() * 1.6 - 0.8, wet: 0.6 }); } },
  nature(t, p) { for (let i = 0; i < 5; i++) { CLICK(t + i * 0.06, 0.4, (i - 2) * 0.3); O(t + i * 0.06, 0.14, { w: 'triangle', f0: 320 + i * 50, f1: 180, v: 0.18, pan: (i - 2) * 0.3 }); } N(t, 1, { f0: 3800, f1: 1400, q: 2, v: 0.35, a: 0.08, pan: p, wet: 0.5 }); [784, 988, 1175, 1568].forEach((f, i) => FM(t + 0.2 + i * 0.07, 0.8, { f, ratio: 2, idx: 0.6, v: 0.05, pan: (i - 1.5) * 0.4, wet: 0.85 })); },
  crystal(t, p) { CLICK(t, 0.6, p); [1760, 2349, 2794, 3520, 4186, 5274].forEach((f, i) => FM(t + i * 0.04, 1.6, { f, ratio: 2.76, idx: 1.5, v: 0.08, pan: (i - 2.5) * 0.3, wet: 0.9 })); N(t, 0.3, { type: 'highpass', f0: 7000, f1: 10000, v: 0.3, wet: 0.7 }); },
};
const DUCK = ['boom', 'hitL', 'thunder', 'quake', 'blackSpark', 'cut'];
function duck() { if (!MUS) return; const t = A.currentTime; MUS.gain.cancelScheduledValues(t); MUS.gain.setTargetAtTime(MUS_BASE * 0.35, t, 0.02); MUS.gain.setTargetAtTime(MUS_BASE, t + 0.2, 0.5); }
function play(name, t, pan, args) { const steady = ['seal', 'cut', 'victory', 'gong', 'heal', 'choir'].includes(name); VAR = steady ? 1 : 1 + (Math.random() - 0.5) * 0.1; try { S[name](t, pan, ...args); } catch (e) { /* ignore */ } VAR = 1; if (DUCK.includes(name)) duck(); }
export function sfx(name, pan = 0, ...args) { if (!A || !prefs.sfx || !S[name]) return; play(name, A.currentTime + 0.01, pan, args); }
export function sfxIn(delay, name, pan = 0, ...args) { if (!A || !prefs.sfx || !S[name]) return; play(name, A.currentTime + 0.01 + delay, pan, args); }

// ================= Music v2: melodies, sections, fills =================
const SCALES = { dorian: [0, 2, 3, 5, 7, 9, 10], minor: [0, 2, 3, 5, 7, 8, 10], phryg: [0, 1, 3, 5, 7, 8, 10] };
const MODES = {
  explore: { bpm: 76, root: 57, scale: 'dorian', progs: [[0, 5, 3, 4], [0, 3, 4, 0], [5, 3, 0, 4], [0, 6, 3, 4]], vol: 0.26 },
  battle: { bpm: 132, root: 57, scale: 'minor', progs: [[0, 5, 6, 4], [0, 3, 4, 4], [0, 6, 5, 4], [5, 6, 0, 0]], vol: 0.32 },
  boss: { bpm: 150, root: 56, scale: 'phryg', progs: [[0, 1, 0, 6], [0, 5, 1, 0], [0, 3, 1, 4], [5, 1, 0, 0]], vol: 0.34 },
};
let music = null, musicMode = 'off';
function stopMusic() { if (music) { music.stop = true; const g = music.g; g.gain.setTargetAtTime(0.0001, A.currentTime, 0.6); setTimeout(() => { try { g.disconnect(); } catch (e) { /* ignore */ } }, 3000); music = null; } }
function startMusic(mode) {
  stopMusic(); musicMode = mode; if (!A || mode === 'off') return;
  const M = MODES[mode], SC = SCALES[M.scale], g = A.createGain(); g.gain.value = 0.0001; g.connect(MUS); const sv = A.createGain(); sv.gain.value = 0.45; g.connect(sv); sv.connect(REV);
  g.gain.setTargetAtTime(M.vol, A.currentTime, 0.8);
  const m = { stop: false, g }; music = m;
  const mf = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const note = (deg, oct = 0) => { const L = SC.length, o = Math.floor(deg / L), d = ((deg % L) + L) % L; return M.root + SC[d] + 12 * (oct + o); };
  const sixteenth = 60 / M.bpm / 4; let nx = A.currentTime + 0.1, st = 0, prog = M.progs[0], motif = newMotif();
  function newMotif() { const out = []; let d = Math.floor(Math.random() * 3); for (let i = 0; i < 8; i++) { if (Math.random() < 0.25 && i > 0) { out.push(null); continue; } d += [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]; d = Math.max(-2, Math.min(7, d)); out.push(d); } return out; }
  function v(t, n, d, vol, type, cut = 1400, det = 1.006) { const o = A.createOscillator(), o2 = A.createOscillator(), q = A.createGain(), f = A.createBiquadFilter(); o.type = o2.type = type; o.frequency.value = mf(n); o2.frequency.value = mf(n) * det; f.type = 'lowpass'; f.frequency.value = cut; q.gain.setValueAtTime(0.0001, t); q.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.2, d * 0.25)); q.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(f); o2.connect(f); f.connect(q); q.connect(g); o.start(t); o2.start(t); o.stop(t + d + 0.05); o2.stop(t + d + 0.05); }
  function pluck(t, n, vol) { const c = A.createOscillator(), md = A.createOscillator(), mg = A.createGain(), q = A.createGain(); c.frequency.value = mf(n); md.frequency.value = mf(n) * 3; mg.gain.setValueAtTime(mf(n) * 2.5, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.4); md.connect(mg); mg.connect(c.frequency); q.gain.setValueAtTime(0.0001, t); q.gain.exponentialRampToValueAtTime(vol, t + 0.005); q.gain.exponentialRampToValueAtTime(0.0001, t + 0.9); c.connect(q); q.connect(g); c.start(t); md.start(t); c.stop(t + 1); md.stop(t + 1); }
  function lead(t, n, d, vol) { const o = A.createOscillator(), q = A.createGain(), f = A.createBiquadFilter(), l = A.createOscillator(), lg = A.createGain(); o.type = mode === 'boss' ? 'square' : 'sawtooth'; o.frequency.value = mf(n); l.frequency.value = 5.5; lg.gain.value = mf(n) * 0.012; l.connect(lg); lg.connect(o.frequency); f.type = 'lowpass'; f.frequency.value = 2600; q.gain.setValueAtTime(0.0001, t); q.gain.exponentialRampToValueAtTime(vol, t + 0.02); q.gain.setValueAtTime(vol, t + d * 0.7); q.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(f); f.connect(q); q.connect(g); o.start(t); l.start(t); o.stop(t + d + 0.05); l.stop(t + d + 0.05); }
  function kick(t, v0 = 0.9) { const o = A.createOscillator(), q = A.createGain(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15); q.gain.setValueAtTime(v0, t); q.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.connect(q); q.connect(g); o.start(t); o.stop(t + 0.25); }
  function tom(t, f0, v0) { const o = A.createOscillator(), q = A.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.5, t + 0.4); q.gain.setValueAtTime(v0, t); q.gain.exponentialRampToValueAtTime(0.001, t + 0.5); o.connect(q); q.connect(g); o.start(t); o.stop(t + 0.55); }
  function nzm(t, ty, fr, vol, d) { const s = A.createBufferSource(), f = A.createBiquadFilter(), q = A.createGain(); s.buffer = NB; f.type = ty; f.frequency.value = fr; q.gain.setValueAtTime(vol, t); q.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(f); f.connect(q); q.connect(g); s.start(t, Math.random()); s.stop(t + d + 0.02); }
  function sched() {
    if (m.stop) return;
    while (nx < A.currentTime + 0.3) {
      const s16 = st % 16, bar = Math.floor(st / 16), barIn = bar % 4, section = Math.floor(bar / 8) % 2, chordDeg = prog[barIn], t = nx;
      if (st % 64 === 0) { prog = M.progs[Math.floor(Math.random() * M.progs.length)]; if (Math.random() < 0.5) motif = newMotif(); }
      if (s16 === 0) { [0, 2, 4].forEach((k) => v(t, note(chordDeg + k), sixteenth * 16, mode === 'explore' ? 0.035 : 0.03, mode === 'explore' ? 'triangle' : 'sawtooth', mode === 'explore' ? 900 : 1500)); if (mode === 'boss') [0, 4].forEach((k) => v(t, note(chordDeg + k, 1), sixteenth * 16, 0.02, 'sawtooth', 900, 1.012)); }
      if (mode === 'explore') {
        if (s16 % 8 === 0) v(t, note(chordDeg, -1), sixteenth * 8, 0.07, 'sine', 600);
        if (section === 0 && s16 % 2 === 0) { const d = motif[(s16 / 2) % 8]; if (d !== null && Math.random() < 0.85) pluck(t, note(d + chordDeg, 1), 0.06); }
        if (section === 1 && s16 % 4 === 0 && Math.random() < 0.6) pluck(t, note(chordDeg + [0, 2, 4, 7][Math.floor(Math.random() * 4)], 2), 0.035);
      } else {
        if (s16 % 2 === 0) { const oct = (s16 % 8 === 6) ? 0 : -1; v(t, note(chordDeg, oct - 1), sixteenth * 1.8, 0.1, 'sawtooth', 700); }
        if (section === 1) { const arp = [0, 2, 4, 7]; v(t, note(chordDeg + arp[s16 % 4], 1), sixteenth * 0.9, 0.025, 'square', 2400); }
        if (section === 0 && s16 % 2 === 0) { const d = motif[(s16 / 2) % 8], vary = barIn === 3 ? 2 : 0; if (d !== null) lead(t, note(d + chordDeg + vary, 1), sixteenth * 1.8, 0.045); }
        const fill = bar % 8 === 7 && s16 >= 12;
        if (s16 === 0 || s16 === 8 || (mode === 'boss' && (s16 === 6 || s16 === 14)) || (bar % 2 === 1 && s16 === 10)) kick(t);
        if (s16 === 4 || s16 === 12 || (fill && s16 % 1 === 0)) nzm(t, 'bandpass', 1800, fill ? 0.25 : 0.4, 0.16);
        if (s16 % 2 === 0 && !fill) nzm(t, 'highpass', 8000, s16 % 4 ? 0.05 : 0.09, 0.05);
        if (mode === 'boss' && (s16 === 3 || s16 === 11)) tom(t, 90, 0.5);
        if (mode === 'boss' && s16 === 0 && barIn === 0) [0, 3, 7].forEach((k, i) => v(t + i * 0.02, note(chordDeg + (k > 4 ? 4 : k), 1), sixteenth * 32, 0.018, 'sawtooth', 1100, 1.01));
      }
      nx += sixteenth; st++;
    }
    setTimeout(sched, 60);
  }
  sched();
}

// ================= Hooks shared with techniques.js and polish.js =================
const hurtHooks = [], comboHooks = [];
export function onHurtResult(fn) { hurtHooks.push(fn); }
export function onCombo(fn) { comboHooks.push(fn); }
G.sfx = sfx; G.sfxIn = sfxIn; G.onHurtResult = onHurtResult; G.onCombo = onCombo;
function wrapGlobals() {
  if (G.hurtPlayer && !G.hurtPlayer.__wrapped) { const orig = G.hurtPlayer; const w = (src, dmg, o) => { const r = orig(src, dmg, o); try { hurtHooks.forEach((h) => h(r, src, dmg, o || {})); } catch (e) { console.error(e); } return r; }; w.__wrapped = true; G.hurtPlayer = w; }
  if (G.addCombo && !G.addCombo.__wrapped) { const orig = G.addCombo; const w = (n) => { orig(n); try { comboHooks.forEach((h) => h(n)); } catch (e) { console.error(e); } }; w.__wrapped = true; G.addCombo = w; }
}
onHurtResult((r, src) => { const p = src && src.pos ? panOf(src.pos) : 0; if (r === 'parry') sfx('clang', p); else if (r === 'block') sfx('block', p); else if (r === 'hit') sfx('hurt', p); else if (r === 'dodge') sfx('roll', p); });

// ================= Polling: sounds follow what happens in the game =================
const tmpV = new V(), camRight = new V();
function panOf(pos) { camera.getWorldDirection(tmpV); camRight.crossVectors(tmpV, camera.up).normalize(); const dx = pos.x - camera.position.x, dz = pos.z - camera.position.z; return clamp((dx * camRight.x + dz * camRight.z) / 10, -1, 1); }
let lastAct = null, lastState = '', lastHeat = 0, lastGround = true, lastBoss = null, lastActive = null, lastGolemDone = null, hitT = 0, spawnT = 0, wantMode = 'explore', modeTimer = 0;
function spellReady(which) { const H = spellHud(); if (which === 'f') return H.fusion.cd <= 0 && player.mana >= H.fusion.cost; const s = which === 'a' ? H.a : H.b, el = slots[which]; return s.cd <= 0 && player.mana >= ELEMENTS[el].cost; }
function spellSound(which) {
  if (!G.playing || G.paused || !spellReady(which)) return;
  if (which === 'f') { const name = spellHud().fusion.name; sfxIn(0.5, slots.a, 0); sfxIn(0.55, slots.b, 0); if (name.startsWith('★')) { sfx('cut'); sfxIn(0.6, 'boom'); } }
  else sfxIn(0.38, slots[which], 0);
}
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'KeyE') spellSound('a'); else if (e.code === 'KeyR') spellSound('b'); else if (e.code === 'KeyV') spellSound('f');
  else if (e.code === 'KeyM') { prefs.music = !prefs.music; savePrefs(); if (G.toast) G.toast(prefs.music ? 'Music on' : 'Music off', 1.2); }
  else if (e.code === 'KeyN') { prefs.sfx = !prefs.sfx; savePrefs(); if (G.toast) G.toast(prefs.sfx ? 'Sound effects on' : 'Sound effects off', 1.2); }
  else { const d = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code); if (d >= 0 && G.playing && !G.paused) { const s = summonHud()[d]; if (s && s.cd <= 0 && !s.busy) sfx('summonCall'); } }
}, true);
setTimeout(() => {
  [['btn-spa', 'a'], ['btn-spb', 'b'], ['btn-fuse', 'f']].forEach(([id, w]) => { const b = document.getElementById(id); if (b) b.addEventListener('pointerdown', () => spellSound(w)); });
  document.querySelectorAll('#summon-pop button').forEach((b) => b.addEventListener('pointerdown', () => { const s = summonHud().find((x) => x.key === b.dataset.s); if (s && s.cd <= 0 && !s.busy) sfx('summonCall'); }));
}, 0);
let lastNow = performance.now();
function poll(now) {
  requestAnimationFrame(poll); const dt = Math.min(0.1, (now - lastNow) / 1000); lastNow = now;
  wrapGlobals();
  if (!A) return;
  let want = 'explore';
  if (!prefs.music) want = 'off';
  else if (G.playing) { if (zone.boss && zone.boss.alive) want = 'boss'; else if (zone.active || G.enemies.some((e) => e.alive && e.pos.distanceTo(player.pos) < 30)) want = 'battle'; }
  if (want !== wantMode) { wantMode = want; modeTimer = want === 'off' || want === 'boss' ? 0 : 1.2; }
  if (modeTimer > 0) modeTimer -= dt; else if (musicMode !== wantMode) startMusic(wantMode);
  if (!G.playing || G.paused) return;
  const t = now / 1000;
  for (const e of G.enemies) {
    if (e._ah === undefined) { e._ah = e.hp; if (t - spawnT > 0.25) { spawnT = t; sfx('spawn', panOf(e.pos)); } continue; }
    if (e.hp < e._ah) { const d = e._ah - e.hp; e._ah = e.hp; if (t - hitT > 0.035) { hitT = t; sfx(d >= 25 ? 'hitL' : 'hitS', panOf(e.pos)); } }
    else if (e.hp > e._ah) e._ah = e.hp;
    if (!e.alive && !e._adead) { e._adead = true; sfx(e.T && e.T.boss ? 'boom' : 'kill', panOf(e.pos)); }
  }
  const p = player;
  if (p.state === 'action' && p.act && p.act !== lastAct) {
    lastAct = p.act; const n = p.act.name;
    if (n === 'c1' || n === 'c2') sfxIn(0.1, 'swing'); else if (n === 'c3') sfxIn(0.22, 'heavy');
    else if (n === 'wave') sfxIn(0.12, 'heavy'); else if (n === 'iai') { sfx('blink'); sfxIn(0.15, 'slashHit'); }
    else if (n === 'flurry') { [0.15, 0.35, 0.55].forEach((d) => sfxIn(d, 'swing')); sfxIn(0.86, 'heavy'); }
    else if (n === 'scatter') sfx('shotgun'); else if (n === 'beam') { sfx('charge', 0, 0.4); sfxIn(0.4, 'beam', 0, 0.5); } else if (n === 'nade') sfxIn(0.28, 'toss');
  }
  if (p.state !== 'action') lastAct = null;
  if (p.state === 'roll' && lastState !== 'roll') sfx('roll');
  if (p.state === 'dead' && lastState !== 'dead') sfx('death');
  lastState = p.state;
  if (p.heat > lastHeat + 5 && p.firing) sfx('zap', 0); lastHeat = p.heat;
  if (lastGround && !p.grounded && p.vy > 5) sfx('jump'); lastGround = p.grounded;
  if (zone.boss && zone.boss !== lastBoss && zone.boss.alive) { sfx('roar'); sfxIn(0.3, 'quake'); } lastBoss = zone.boss;
  if (zone.active && zone.active !== lastActive) sfx('gong'); lastActive = zone.active;
  if (lastGolemDone === false && zone.golemDone) sfxIn(1.5, 'victory'); lastGolemDone = !!zone.golemDone;
}
requestAnimationFrame(poll);
