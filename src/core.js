import * as THREE from 'three';
export { THREE };

export const V = THREE.Vector3;
export const TAU = Math.PI * 2;
export const { clamp, lerp } = THREE.MathUtils;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angleDamp = (a, b, k, dt) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * (1 - Math.exp(-k * dt));
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const easeInOut = (t) => t * t * (3 - 2 * t);
export const rnd = (a, b) => a + Math.random() * (b - a);
export const EASE = { smooth: easeInOut, snap: (t) => 1 - Math.pow(1 - t, 4), in: (t) => t * t, linear: (t) => t };
export const $ = (id) => document.getElementById(id);

// Mood and lighting — tweak here.
export const LOOK = {
  fog: 0x141c33, fogDensity: 0.022, skyTop: 0x060a17, skyMid: 0x111a33, skyHorizon: 0x1b2442,
  hemiSky: 0x5a6fa8, hemiGround: 0x0d0f18, hemi: 2.4, moon: 0x9fb3ff, moonI: 2.8, rim: 0x6f8cff, rimI: 3.0, exposure: 1.2,
  cyan: 0x7fe7ff, magenta: 0xff4f9a, ember: 0xffa03a, gold: 0xffd27a,
};

// Shared game state. Modules plug callbacks in here (toast, addCombo, hurtPlayer…).
export const G = {
  playing: false, paused: false, hitstop: 0, shake: 0, skyFlash: 0, skyCol: new THREE.Color(0x5a4a8a),
  time: 0, touch: false, locked: false, player: null, enemies: [], scrap: 0, wave: 0,
  toast: () => {}, addCombo: () => {}, hurtPlayer: () => 'hit', onKill: () => {},
};

export const canvas = $('game');
let r;
try {
  r = new THREE.WebGLRenderer({ canvas, antialias: !matchMedia('(pointer: coarse)').matches, powerPreference: 'default', stencil: false });
} catch (err) {
  $('start-btn').disabled = true;
  $('save-line').textContent = 'This browser could not start 3D graphics (WebGL). Try updating it or turning on hardware acceleration.';
  throw err;
}
export const renderer = r;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = LOOK.exposure;

export const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(LOOK.fog, LOOK.fogDensity);
export const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 450);

export const MOON_DIR = new V(-0.5, 0.55, -0.67).normalize();
export const hemi = new THREE.HemisphereLight(LOOK.hemiSky, LOOK.hemiGround, LOOK.hemi);
scene.add(hemi);
const moonLight = new THREE.DirectionalLight(LOOK.moon, LOOK.moonI);
moonLight.position.copy(MOON_DIR).multiplyScalar(100);
scene.add(moonLight);
const rimLight = new THREE.DirectionalLight(LOOK.rim, LOOK.rimI);
rimLight.position.set(60, 35, 70);
scene.add(rimLight);

// Toon shading with a 4-step ramp, plus ink outlines.
const GRAD = new THREE.DataTexture(new Uint8Array([50, 120, 205, 255]), 4, 1, THREE.RedFormat);
GRAD.minFilter = GRAD.magFilter = THREE.NearestFilter;
GRAD.generateMipmaps = false;
GRAD.needsUpdate = true;
export const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: GRAD, ...extra });
export const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x07060c, side: THREE.BackSide });
export function outline(m, s = 1.06, mat = OUTLINE) { const o = new THREE.Mesh(m.geometry, mat); o.scale.setScalar(s); m.add(o); return m; }
export const basic = (c) => new THREE.MeshBasicMaterial({ color: c });
export const glowMat = (c, op = 1, side = THREE.FrontSide, fog = true) =>
  new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side, fog });
export function mesh(geo, mat, parent = scene, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (o.order) m.rotation.order = o.order;
  if (o.rot) m.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
  if (o.scale) m.scale.set(o.scale[0], o.scale[1], o.scale[2]);
  if (o.ol) outline(m, o.ol, o.olm);
  parent.add(m);
  return m;
}
export const GEO = {
  sph: new THREE.SphereGeometry(1, 16, 12), ring: new THREE.RingGeometry(0.85, 1, 48), plane: new THREE.PlaneGeometry(1, 0.07),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 16, 1, true), box: new THREE.BoxGeometry(1, 1, 1), disc: new THREE.CircleGeometry(1, 40),
};
GEO.flatDisc = GEO.disc.clone().rotateX(-Math.PI / 2);
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false });
export function makeShadow(rad) { const m = new THREE.Mesh(GEO.flatDisc, shadowMat); m.scale.setScalar(rad); m.renderOrder = 1; scene.add(m); return m; }

// Input state, filled in by main.js.
export const keys = Object.create(null);
export const input = {
  attack: false, dodge: false, jump: false, skill: false, grenade: false, swap: false,
  mouseAtk: false, touchAtk: false, mouseBlock: false, touchBlock: false, keySkill: false, touchSkill: false,
  get attackHeld() { return this.mouseAtk || this.touchAtk || !!keys.KeyJ; },
  get blockHeld() { return this.mouseBlock || this.touchBlock || !!keys.KeyF; },
  get skillHeld() { return this.keySkill || this.touchSkill; },
};
export const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
export const cam = { yaw: 0, pitch: 0.3, dist: 6.8, target: new V(0, 1.4, 6) };
export function readMove(out) {
  let x = 0, y = 0;
  if (keys.KeyW || keys.ArrowUp) y += 1;
  if (keys.KeyS || keys.ArrowDown) y -= 1;
  if (keys.KeyD || keys.ArrowRight) x += 1;
  if (keys.KeyA || keys.ArrowLeft) x -= 1;
  x += stick.x; y += stick.y;
  const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
  out.set(fx * y + rx * x, 0, fz * y + rz * x);
  if (out.length() > 1) out.normalize();
  return out;
}
