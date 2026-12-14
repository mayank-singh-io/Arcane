import { THREE, V, TAU, clamp, lerp, smoothstep, easeOut, rnd, scene, camera, renderer, GEO, glowMat, toon, OUTLINE, mesh, G, LOOK, $ } from './core.js';
import { heightAt } from './world.js';

// ---------- Soft particles (custom shader: size and alpha per particle) ----------
const PV = `attribute vec3 pc; attribute float pa; attribute float ps; varying vec3 vc; varying float va; uniform float sc;
void main(){ vc=pc; va=pa; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=ps*sc/max(0.1,-mv.z); gl_Position=projectionMatrix*mv; }`;
const PF = `varying vec3 vc; varying float va;
void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=1.0-smoothstep(0.0,1.0,d); a*=a; if(a*va<0.004) discard; gl_FragColor=vec4(vc,a*va);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
function PSys(max, add) {
  const S = { max, i: 0, pos: new Float32Array(max * 3), col: new Float32Array(max * 3), al: new Float32Array(max), sz: new Float32Array(max),
    vel: new Float32Array(max * 3), life: new Float32Array(max), mx: new Float32Array(max), s0: new Float32Array(max), s1: new Float32Array(max),
    a0: new Float32Array(max), g: new Float32Array(max), dr: new Float32Array(max), rp: new Array(max) };
  for (let i = 0; i < max; i++) S.pos[i * 3 + 1] = -999;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(S.pos, 3));
  geo.setAttribute('pc', new THREE.BufferAttribute(S.col, 3));
  geo.setAttribute('pa', new THREE.BufferAttribute(S.al, 1));
  geo.setAttribute('ps', new THREE.BufferAttribute(S.sz, 1));
  S.mat = new THREE.ShaderMaterial({ uniforms: { sc: { value: 400 } }, vertexShader: PV, fragmentShader: PF, transparent: true, depthWrite: false,
    blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  S.pts = new THREE.Points(geo, S.mat); S.pts.frustumCulled = false; S.geo = geo; scene.add(S.pts);
  return S;
}
export const GL = PSys(4000, true);
export const SM = PSys(700, false);
SM.pts.renderOrder = -1;
export function setPointScale() {
  const s = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
  GL.mat.uniforms.sc.value = s; SM.mat.uniforms.sc.value = s;
}
const rmp = (...h) => h.map((x) => new THREE.Color(x));
export const R = {
  fire: rmp(0xffffff, 0xfff1a8, 0xffb347, 0xff6a2a, 0xd8281e, 0x5a1410), ember: rmp(0xfff0b0, 0xffa040, 0xff5a1a, 0x801808),
  ice: rmp(0xffffff, 0xdff8ff, 0x8fe3ff, 0x3f8fd0), storm: rmp(0xffffff, 0xeee6ff, 0xc9a8ff, 0x6a4cff), cyan: rmp(0xffffff, 0xbff8ff, 0x7fe7ff, 0x2f8fbf),
  spark: rmp(0xffffff, 0xfff6d0, 0xffe08a, 0xff9a3a), smoke: rmp(0x4a3c3a, 0x302c38, 0x1a2033), dust: rmp(0x9a9fac, 0x5a5e6a, 0x2a3040),
  mag: rmp(0xffffff, 0xffb3d6, 0xff4f9a, 0x7a1a4a), gold: rmp(0xffffff, 0xfff1b0, 0xffd060, 0xff9a2a, 0x6a2a10), spirit: rmp(0xffffff, 0xcfe0ff, 0x7fb8ff, 0x3a5aff),
  green: rmp(0xffffff, 0xc8ffc0, 0x5fd06a, 0x1f6a2a),
};
export function sp(S, x, y, z, vx, vy, vz, Rm, life, s0, s1, a0, g, dr) {
  const i = S.i; S.i = (S.i + 1) % S.max;
  S.pos[i * 3] = x; S.pos[i * 3 + 1] = y; S.pos[i * 3 + 2] = z; S.vel[i * 3] = vx; S.vel[i * 3 + 1] = vy; S.vel[i * 3 + 2] = vz;
  S.rp[i] = Rm; S.life[i] = S.mx[i] = life; S.s0[i] = s0; S.s1[i] = s1; S.a0[i] = a0; S.g[i] = g; S.dr[i] = dr;
}
export function burst(S, p, Rm, n, o = {}) {
  const spd = o.speed ?? 5, up = o.up ?? 1, life = o.life || 0.6, sz = o.size || [0.15, 0.4], a = o.alpha ?? 1, g = o.grav || 0, dr = o.drag ?? 2, spr = o.spread ?? 1, rad = o.radius || 0;
  for (let k = 0; k < n; k++) {
    let vx, vy, vz;
    if (o.dir) { const m = spd * rnd(0.6, 1.2); vx = o.dir.x * m + rnd(-spr, spr); vy = o.dir.y * m + rnd(-spr, spr) * 0.5 + up * Math.random(); vz = o.dir.z * m + rnd(-spr, spr); }
    else { const th = Math.random() * TAU, u = o.flat ? rnd(-0.15, 0.15) : Math.random() * 2 - 1, s = Math.sqrt(1 - u * u), m = spd * rnd(0.35, 1.1);
      vx = Math.cos(th) * s * m; vy = (o.flat ? u : Math.abs(u) * 0.7) * m + up * rnd(0.4, 1); vz = Math.sin(th) * s * m; }
    const th2 = Math.random() * TAU, r2 = rad * Math.sqrt(Math.random());
    sp(S, p.x + Math.cos(th2) * r2, p.y + (o.ry ? rnd(0, o.ry) : 0), p.z + Math.sin(th2) * r2, vx, vy, vz, Rm, life * rnd(0.6, 1.3), sz[0] * rnd(0.7, 1.3), sz[1] * rnd(0.7, 1.3), a, g, dr);
  }
}
export function converge(c, Rm, n, r, life, size) {
  for (let k = 0; k < n; k++) {
    const th = Math.random() * TAU, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u), x = c.x + Math.cos(th) * s * r, y = c.y + u * r, z = c.z + Math.sin(th) * s * r;
    sp(GL, x, y, z, (c.x - x) / life, (c.y - y) / life, (c.z - z) / life, Rm, life, size, size * 0.3, 1, 0, 0);
  }
}
const tcol = new THREE.Color();
function updS(S, dt) {
  for (let i = 0; i < S.max; i++) {
    if (S.life[i] <= 0) continue;
    S.life[i] -= dt; const j = i * 3;
    if (S.life[i] <= 0) { S.pos[j + 1] = -999; S.al[i] = 0; continue; }
    const dr = Math.exp(-S.dr[i] * dt);
    S.vel[j + 1] -= S.g[i] * dt; S.vel[j] *= dr; S.vel[j + 1] *= dr; S.vel[j + 2] *= dr;
    S.pos[j] += S.vel[j] * dt; S.pos[j + 1] += S.vel[j + 1] * dt; S.pos[j + 2] += S.vel[j + 2] * dt;
    const gy = heightAt(S.pos[j], S.pos[j + 2]) + 0.04;
    if (S.pos[j + 1] < gy) { S.pos[j + 1] = gy; S.vel[j + 1] *= -0.25; }
    const k = 1 - S.life[i] / S.mx[i], Rm = S.rp[i], f = k * (Rm.length - 1), ix = Math.min(Rm.length - 2, Math.floor(f));
    tcol.copy(Rm[ix]).lerp(Rm[ix + 1], f - ix);
    S.col[j] = tcol.r; S.col[j + 1] = tcol.g; S.col[j + 2] = tcol.b;
    S.sz[i] = S.s0[i] + (S.s1[i] - S.s0[i]) * k;
    S.al[i] = S.a0[i] * Math.min(1, k * 10) * (1 - smoothstep(0.5, 1, k));
  }
  for (const n of ['position', 'pc', 'pa', 'ps']) S.geo.attributes[n].needsUpdate = true;
}

// ---------- Timed effects ----------
const fxList = [], ticks = [];
export function addFx(life, fn, end) { fxList.push({ life, max: life, fn, end }); }
export function tick(d, fn, end) { ticks.push({ t: 0, d, fn, end }); }
export function after(d, fn) { tick(d, () => {}, fn); }
export const fxLight = new THREE.PointLight(0xffffff, 0, 16, 2);
scene.add(fxLight);

export function flash(p, c, s, life = 0.15) {
  const m = mesh(GEO.sph, glowMat(c, 0.8), scene, p.x, p.y, p.z);
  addFx(life, (k) => { m.scale.setScalar(s * (0.4 + k * 1.1)); m.material.opacity = (1 - k) * 0.8; }, () => scene.remove(m));
}
export function lightPulse(p, c, i, life = 0.3) {
  fxLight.position.copy(p); fxLight.color.set(c);
  addFx(life, (k) => { fxLight.intensity = i * 3 * (1 - k); });
}
export function shock(p, c, size, life = 0.4) {
  const m = mesh(GEO.ring, glowMat(c, 0.9, THREE.DoubleSide), scene, p.x, heightAt(p.x, p.z) + 0.08, p.z, { rot: [-Math.PI / 2, 0, 0] });
  addFx(life, (k) => { m.scale.setScalar(0.2 + easeOut(k) * size); m.material.opacity = (1 - k) * 0.9; }, () => scene.remove(m));
}
export function ringFacing(p, dir, c, size, life = 0.2) {
  const m = mesh(GEO.ring, glowMat(c, 0.9, THREE.DoubleSide), scene, p.x, p.y, p.z);
  m.quaternion.setFromUnitVectors(new V(0, 0, 1), dir);
  addFx(life, (k) => { m.scale.setScalar(0.1 + easeOut(k) * size); m.material.opacity = (1 - k) * 0.9; }, () => scene.remove(m));
}
export function slashMark(p, ang, c = LOOK.cyan, s = 1) {
  const a = mesh(GEO.plane, glowMat(0xffffff, 1, THREE.DoubleSide), scene, p.x, p.y, p.z), b = mesh(GEO.plane, glowMat(c, 0.7, THREE.DoubleSide), scene, p.x, p.y, p.z);
  addFx(0.22, (k) => { [a, b].forEach((m, i) => { m.quaternion.copy(camera.quaternion); m.rotateZ(ang); m.scale.set((0.3 + easeOut(k) * (2.6 + i * 0.4)) * s, ((1 - k) * (1.2 + i * 2.5) + 0.2) * s, 1); m.material.opacity = (1 - k) * (i ? 0.7 : 1); }); }, () => scene.remove(a, b));
}
export function decal(p, c, r, life, op, add = false) {
  const mat = add ? glowMat(c, op) : new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false });
  const m = mesh(GEO.flatDisc, mat, scene, p.x, heightAt(p.x, p.z) + 0.04, p.z);
  m.renderOrder = 1;
  addFx(life, (k) => { m.scale.setScalar(r * easeOut(Math.min(1, k * 6))); m.material.opacity = op * (1 - smoothstep(0.5, 1, k)); }, () => scene.remove(m));
  return m;
}
export function cracks(p, c, n = 8, len = 1.4) {
  const g = new THREE.Group(); g.position.set(p.x, heightAt(p.x, p.z) + 0.045, p.z); scene.add(g);
  const dm = new THREE.MeshBasicMaterial({ color: 0x07090f, transparent: true, opacity: 0.9, depthWrite: false }), gm = glowMat(c, 0.9);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + Math.random() * 0.4, l = len * rnd(0.6, 1.4);
    [dm, gm].forEach((mt, j) => { const m = new THREE.Mesh(GEO.plane, mt); m.rotation.set(-Math.PI / 2, 0, a); m.scale.set(l, j ? 0.7 : 2.6, 1); m.position.set(Math.cos(a) * l / 2, j * 0.005, -Math.sin(a) * l / 2); g.add(m); });
  }
  addFx(2.2, (k) => { dm.opacity = 0.9 * (1 - smoothstep(0.5, 1, k)); gm.opacity = 0.9 * (1 - smoothstep(0.15, 0.7, k)); }, () => scene.remove(g));
}
export function bolt(a, b, life, w = 1, c = 0xb18bff) {
  const N = 10, cm = glowMat(0xffffff, 1), hm = glowMat(c, 0.45), segs = [];
  for (let i = 0; i < N; i++) { const s = new THREE.Mesh(GEO.box, cm), h = new THREE.Mesh(GEO.box, hm); s.frustumCulled = h.frustumCulled = false; scene.add(s, h); segs.push([s, h]); }
  const pts = Array.from({ length: N + 1 }, () => new V()); let rg = 0; const tot = a.distanceTo(b);
  addFx(life, (k, dt) => {
    rg -= dt;
    if (rg <= 0) { rg = 0.03; for (let i = 0; i <= N; i++) { const t = i / N; pts[i].lerpVectors(a, b, t); if (i > 0 && i < N) { const j = Math.sin(Math.PI * t) * Math.min(0.8, tot * 0.1); pts[i].x += rnd(-j, j); pts[i].y += rnd(-j, j); pts[i].z += rnd(-j, j); } } }
    cm.opacity = Math.min(1, (1 - k) * 2); hm.opacity = 0.45 * (1 - k);
    for (let i = 0; i < N; i++) { const p = pts[i], q = pts[i + 1], [s, h] = segs[i], len = p.distanceTo(q) + 0.02; s.position.addVectors(p, q).multiplyScalar(0.5); h.position.copy(s.position); s.lookAt(q); h.quaternion.copy(s.quaternion); s.scale.set(0.05 * w, 0.05 * w, len); h.scale.set(0.24 * w, 0.24 * w, len); }
  }, () => segs.forEach(([s, h]) => scene.remove(s, h)));
}
export function magicCircle(parent, pos, vertical, c, life, scale = 1) {
  const g = new THREE.Group(); g.position.copy(pos); parent.add(g);
  const f = new THREE.Group(); if (!vertical) f.rotation.x = -Math.PI / 2; g.add(f);
  const mt = glowMat(c, 0.9, THREE.DoubleSide);
  f.add(new THREE.Mesh(new THREE.RingGeometry(0.62, 0.68, 48), mt), new THREE.Mesh(new THREE.RingGeometry(0.46, 0.49, 48), mt), new THREE.Mesh(new THREE.RingGeometry(0.75, 0.77, 48), mt));
  const t1 = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.44, 3), mt), t2 = t1.clone(); t2.rotation.z = Math.PI / 3; f.add(t1, t2);
  for (let i = 0; i < 10; i++) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.035, 6), mt); d.position.set(Math.cos(i / 10 * TAU) * 0.56, Math.sin(i / 10 * TAU) * 0.56, 0); f.add(d); }
  addFx(life, (k, dt) => { g.scale.setScalar(scale * lerp(0.2, 1, easeOut(Math.min(1, k * 4)))); f.rotation.z += dt * (vertical ? 3 : 2); mt.opacity = k < 0.8 ? 0.9 : (1 - k) / 0.2 * 0.9; }, () => parent.remove(g));
  return g;
}
export function beam(a, b, c = LOOK.cyan, w = 1, life = 0.35) {
  const dir = new V().subVectors(b, a), len = dir.length(); dir.normalize();
  const g = new THREE.Group(); g.position.copy(a).addScaledVector(dir, len / 2); g.quaternion.setFromUnitVectors(new V(0, 1, 0), dir); scene.add(g);
  const o = new THREE.Mesh(GEO.cyl, glowMat(c, 0.6)), i = new THREE.Mesh(GEO.cyl, glowMat(0xffffff, 1)); g.add(o, i);
  addFx(life, (k) => { const r = k < 0.15 ? easeOut(k / 0.15) : 1 - smoothstep(0.45, 1, k); o.scale.set(0.3 * r * w + 0.001, len, 0.3 * r * w + 0.001); i.scale.set(0.1 * r * w + 0.001, len, 0.1 * r * w + 0.001); }, () => scene.remove(g));
}
export function proj(obj, a, b, dur, arc, onTick, onHit, ease) {
  scene.add(obj); obj.position.copy(a);
  const p = new V(), n = new V(), at = (k, o) => { const e = ease ? ease(k) : k; o.lerpVectors(a, b, e); o.y += arc * 4 * e * (1 - e); return o; };
  addFx(dur, (k, dt) => { at(k, p); at(Math.min(1, k + 0.02), n); obj.position.copy(p); if (n.distanceToSquared(p) > 1e-6) obj.lookAt(n); onTick && onTick(p, k, dt); }, () => { scene.remove(obj); onHit && onHit(); });
}
export function groundFire(p, d, Rm = R.fire) {
  tick(d, () => {
    if (Math.random() < 0.8) { const a = Math.random() * TAU, r = Math.random() * 0.9, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; sp(GL, x, heightAt(x, z) + 0.1, z, rnd(-0.2, 0.2), rnd(1.2, 2.6), rnd(-0.2, 0.2), Rm, rnd(0.5, 0.8), rnd(0.3, 0.55), rnd(0.05, 0.15), 0.8, -1, 1); }
    if (Math.random() < 0.12) sp(SM, p.x, heightAt(p.x, p.z) + 0.8, p.z, 0, 1.2, 0, R.smoke, 1.4, 0.6, 1.8, 0.3, -0.3, 1);
  });
}
const rockG = new THREE.DodecahedronGeometry(0.2, 0);
export function debris(p, n, col = 0x4a4552) {
  const mt = toon(col);
  for (let i = 0; i < n; i++) {
    const r = new THREE.Mesh(rockG, mt), o = new THREE.Mesh(rockG, OUTLINE); o.scale.setScalar(1.12); r.add(o); r.scale.setScalar(rnd(0.6, 1.6));
    const a = Math.random() * TAU, d = rnd(3, 7), bx = p.x + Math.cos(a) * d, bz = p.z + Math.sin(a) * d, b = new V(bx, heightAt(bx, bz) + 0.15, bz);
    proj(r, new V(p.x, p.y + 0.4, p.z), b, rnd(0.8, 1.2), rnd(2.5, 4.5), () => { r.rotation.x += 0.2; }, () => burst(SM, b, R.dust, 4, { speed: 2, up: 0.6, life: 0.8, size: [0.2, 0.7], alpha: 0.45, flat: true }));
  }
}
export function bigBoom(p, P, s = 1) {
  flash(p, 0xffffff, 4 * s, 0.22); flash(p, P.c, 7 * s, 0.55); lightPulse(new V(p.x, p.y + 2, p.z), P.c, 30 * s, 1.2); G.skyFlash = 1; G.skyCol.set(P.sky || P.c);
  [0, 0.12, 0.26].forEach((d, i) => after(d, () => shock(p, i ? P.c : 0xffffff, [6, 9, 12][i] * s, 0.8)));
  cracks(p, P.c, 12, 3 * s); decal(p, 0x050203, 4 * s, 6, 0.75); decal(p, P.c, 3 * s, 2, 0.45, true);
  burst(GL, p, P.R1, Math.round(180 * s), { speed: 11 * s, up: 3, life: 1.0, size: [0.6, 2.3], drag: 2.6, grav: -1.5 });
  burst(GL, p, R.ember, 90, { speed: 15, up: 8, life: 1.8, size: [0.12, 0.05], grav: 12, drag: 0.8 });
  for (let i = 0; i < 50; i++) sp(SM, p.x + rnd(-1.2, 1.2), p.y + rnd(0, 1.2), p.z + rnd(-1.2, 1.2), rnd(-1, 1), rnd(3, 9), rnd(-1, 1), R.smoke, rnd(2.2, 3.2), rnd(1, 1.8), rnd(3.2, 5), 0.6, -0.4, 1.3);
  debris(p, 10, P.rock); G.shake = Math.max(G.shake, 0.9); G.hitstop = Math.max(G.hitstop, 0.14);
}
export function makeRibbon(color) {
  const TRN = 48, pos = new Float32Array(TRN * 6), col = new Float32Array(TRN * 6), idx = [];
  for (let i = 0; i < TRN - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.frustumCulled = false; scene.add(m);
  const tr = [], cA = new THREE.Color(color), cW = new THREE.Color(0xffffff), tmp = new THREE.Color();
  return {
    color: cA,
    update(on, a, b) {
      if (on) { tr.unshift({ a: a.clone(), b: b.clone() }); if (tr.length > 12) tr.pop(); } else if (tr.length) tr.pop();
      if (tr.length < 3) { m.visible = false; return; }
      m.visible = true;
      const c1 = new THREE.CatmullRomCurve3(tr.map((s) => s.b)), c0 = new THREE.CatmullRomCurve3(tr.map((s) => s.a)), N = Math.min(TRN, tr.length * 4);
      for (let i = 0; i < N; i++) { const u = i / (N - 1), tp = c1.getPoint(u), bp = c0.getPoint(u), f = Math.pow(1 - u, 1.3); tmp.copy(cA).lerp(cW, Math.pow(1 - u, 4));
        pos.set([bp.x, bp.y, bp.z, tp.x, tp.y, tp.z], i * 6); col.set([tmp.r * f * 0.15, tmp.g * f * 0.15, tmp.b * f * 0.15, tmp.r * f, tmp.g * f, tmp.b * f], i * 6); }
      geo.setDrawRange(0, (N - 1) * 6); geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    },
  };
}
export function ghost(src, c, life = 0.35) {
  const gh = src.clone(true), m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false });
  gh.traverse((o) => { if (o.isMesh) { if (o.material.side === THREE.BackSide) o.visible = false; else o.material = m; } if (o.isLight) o.visible = false; });
  scene.add(gh); addFx(life, (k) => { m.opacity = 0.45 * (1 - k); }, () => scene.remove(gh));
}
export function crescentGeo(R0, W, start = -1.15, len = 2.3) {
  const pos = [], idx = [], N = 36;
  for (let i = 0; i <= N; i++) { const k = i / N, th = start + len * k, w = W * Math.sin(Math.PI * k) + 0.01; pos.push(Math.cos(th) * (R0 - w), Math.sin(th) * (R0 - w), 0, Math.cos(th) * (R0 + w * 0.3), Math.sin(th) * (R0 + w * 0.3), 0); }
  for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

// ---------- Floating numbers ----------
const numbers = [], fxLayer = $('fx-layer'), nv = new V();
export function popNumber(pos, text, cls = '') {
  if (numbers.length > 30) numbers.shift().el.remove();
  const el = document.createElement('div'); el.className = `dmg ${cls}`; el.textContent = text; fxLayer.appendChild(el);
  numbers.push({ el, pos: pos.clone(), t: 0, vx: rnd(-0.4, 0.4) });
}
export function updateNumbers(dt) {
  for (let i = numbers.length - 1; i >= 0; i--) {
    const n = numbers[i]; n.t += dt; n.pos.y += dt * 1.6; n.pos.x += n.vx * dt;
    nv.copy(n.pos).project(camera);
    if (n.t > 0.9 || nv.z > 1) { n.el.remove(); numbers.splice(i, 1); continue; }
    const pop = n.t < 0.1 ? 1.4 - n.t * 4 : 1;
    n.el.style.transform = `translate(${(nv.x * 0.5 + 0.5) * innerWidth}px,${(-nv.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-50%) scale(${pop})`;
    n.el.style.opacity = String(1 - Math.max(0, (n.t - 0.6) / 0.3));
  }
}

export function updateFx(dt) {
  for (let i = ticks.length - 1; i >= 0; i--) { const k = ticks[i]; k.t += dt; k.fn(dt, Math.min(1, k.t / k.d)); if (k.t >= k.d) { ticks.splice(i, 1); k.end && k.end(); } }
  for (let i = fxList.length - 1; i >= 0; i--) { const f = fxList[i]; f.life -= dt; const k = 1 - Math.max(0, f.life) / f.max; f.fn(k, dt); if (f.life <= 0) { fxList.splice(i, 1); f.end && f.end(); } }
  updS(GL, dt); updS(SM, dt);
}
