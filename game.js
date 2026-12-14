import * as THREE from 'three';

// Arcane Awakening — a self-contained, procedural Three.js adventure.
// No backend or asset downloads are required beyond the pinned Three.js CDN module.

const $ = (id) => document.getElementById(id);
const canvas = $('game-canvas');
const loadingNote = $('loading-note');

const ELEMENTS = {
  fire:   { label: 'FIRE',   glyph: '♨', color: 0xff743b, css: 'fire',   desc: 'Burning force' },
  frost:  { label: 'FROST',  glyph: '❄', color: 0x7bd7ff, css: 'frost',  desc: 'Cold precision' },
  storm:  { label: 'STORM',  glyph: 'ϟ', color: 0xb292ff, css: 'storm',  desc: 'Focused energy' },
  nature: { label: 'NATURE', glyph: '❋', color: 0x8be28d, css: 'nature', desc: 'Living magic' },
};
const ELEMENT_KEYS = ['fire', 'frost', 'storm', 'nature'];
const COMBOS = {
  'fire+fire':   ['FLAME BOLT', 'A focused lance of living flame.'],
  'frost+frost': ['GLACIAL SPEAR', 'A piercing shard that chills its target.'],
  'storm+storm': ['ARC LIGHTNING', 'A crackling bolt with a volatile impact.'],
  'nature+nature': ['VERDANT PULSE', 'A living seed that bursts with wild energy.'],
  'fire+frost':  ['STEAM NOVA', 'A scalding burst that staggers nearby foes.'],
  'fire+storm':  ['TEMPEST SPARK', 'A charged bolt that erupts on impact.'],
  'fire+nature': ['WILDFIRE BLOOM', 'A spreading flare of hungry green flame.'],
  'frost+storm': ['SHATTERSTORM', 'An icy shockwave threaded with lightning.'],
  'frost+nature':['CRYSTAL BLOOM', 'A crystalline burst that restores vitality.'],
  'nature+storm':['THUNDERROOT', 'A grounded surge that lashes the area.'],
};
const pairKey = (a, b) => [a, b].sort().join('+');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111a2d);
scene.fog = new THREE.FogExp2(0x111a2d, 0.00335);
const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.1, 520);
camera.position.set(0, 1.72, 20);
camera.rotation.order = 'YXZ';
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;

const clock = new THREE.Clock();
const raycaster = new THREE.Raycaster();
const screenCenter = new THREE.Vector2(0, 0);
const worldUp = new THREE.Vector3(0, 1, 0);
const tmpV1 = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpV3 = new THREE.Vector3();

const ambient = new THREE.HemisphereLight(0x93b8db, 0x25301f, 1.0);
scene.add(ambient);
const moonLight = new THREE.DirectionalLight(0xc2d3ff, 1.45);
moonLight.position.set(-80, 120, 60);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(2048, 2048);
moonLight.shadow.camera.left = -170;
moonLight.shadow.camera.right = 170;
moonLight.shadow.camera.top = 170;
moonLight.shadow.camera.bottom = -170;
moonLight.shadow.bias = -0.00025;
scene.add(moonLight);
const fillLight = new THREE.DirectionalLight(0xffbd8b, 0.38);
fillLight.position.set(90, 35, -80);
scene.add(fillLight);

const mats = {
  grass: new THREE.MeshStandardMaterial({ color: 0x263b35, roughness: 1 }),
  grassLight: new THREE.MeshStandardMaterial({ color: 0x40513c, roughness: 1 }),
  dirt: new THREE.MeshStandardMaterial({ color: 0x342d2d, roughness: 1 }),
  stone: new THREE.MeshStandardMaterial({ color: 0x454b5b, roughness: 0.92 }),
  stoneLight: new THREE.MeshStandardMaterial({ color: 0x72798b, roughness: 0.82 }),
  bark: new THREE.MeshStandardMaterial({ color: 0x30251f, roughness: 1 }),
  leaves: new THREE.MeshStandardMaterial({ color: 0x273e35, roughness: 1 }),
  leaves2: new THREE.MeshStandardMaterial({ color: 0x405646, roughness: 1 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xb79560, metalness: 0.62, roughness: 0.42 }),
};

function seededRandom(seed = 123456) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const rand = seededRandom(481516);

function addMesh(geometry, material, parent = scene, position = null) {
  const mesh = new THREE.Mesh(geometry, material);
  if (position) mesh.position.copy(position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function makeGlowMaterial(color, opacity = 0.7) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
}

// ---------- Procedural island ----------
const water = addMesh(new THREE.CircleGeometry(235, 96), new THREE.MeshStandardMaterial({ color: 0x101f36, roughness: 0.35, metalness: 0.18 }));
water.rotation.x = -Math.PI / 2;
water.position.y = -5.4;
const island = addMesh(new THREE.CylinderGeometry(180, 171, 9, 112, 1), [mats.grass, mats.dirt]);
island.position.y = -4.5;
island.receiveShadow = true;
const ground = addMesh(new THREE.CircleGeometry(180, 112), mats.grass);
ground.rotation.x = -Math.PI / 2;
ground.position.y = 0.02;
ground.receiveShadow = true;

// A few mossy patches and winding path stones.
for (let i = 0; i < 70; i++) {
  const a = rand() * Math.PI * 2;
  const r = 16 + rand() * 153;
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  if (Math.hypot(x, z + 112) < 26 || Math.hypot(x, z - 20) < 15) continue;
  const size = 1.1 + rand() * 3.1;
  const patch = addMesh(new THREE.CircleGeometry(size, 7), rand() > 0.5 ? mats.grassLight : mats.dirt);
  patch.rotation.x = -Math.PI / 2;
  patch.rotation.z = rand() * Math.PI;
  patch.position.set(x, 0.045 + rand() * 0.015, z);
  patch.scale.set(1.8, 0.8, 1);
}

// Distant moon and star field.
const moon = addMesh(new THREE.SphereGeometry(15, 32, 32), new THREE.MeshBasicMaterial({ color: 0xd4d8e8 }));
moon.position.set(-95, 94, -215);
const moonHalo = addMesh(new THREE.SphereGeometry(22, 24, 24), makeGlowMaterial(0x99b7ff, 0.12));
moonHalo.position.copy(moon.position);
const starPositions = [];
for (let i = 0; i < 900; i++) {
  const a = rand() * Math.PI * 2;
  const y = 25 + rand() * 190;
  const r = 205 + rand() * 65;
  starPositions.push(Math.cos(a) * r, y, Math.sin(a) * r);
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xd9e5ff, size: 0.75, transparent: true, opacity: 0.72, sizeAttenuation: true }));
scene.add(stars);

// Temple at the northern edge of the island.
const temple = new THREE.Group();
temple.position.set(0, 0, -145);
scene.add(temple);
const templeBase = addMesh(new THREE.CylinderGeometry(23, 25, 2.2, 12), mats.stone, temple, new THREE.Vector3(0, 0.9, 0));
const innerBase = addMesh(new THREE.CylinderGeometry(18, 20, 1.0, 12), mats.stoneLight, temple, new THREE.Vector3(0, 2.25, 0));
const sanctumFloor = addMesh(new THREE.CylinderGeometry(14, 15, 0.55, 12), new THREE.MeshStandardMaterial({ color: 0x4d5265, roughness: 0.85 }), temple, new THREE.Vector3(0, 3.0, 0));
for (let i = 0; i < 8; i++) {
  const angle = (i / 8) * Math.PI * 2;
  const x = Math.cos(angle) * 17;
  const z = Math.sin(angle) * 17;
  const pillar = addMesh(new THREE.CylinderGeometry(1.25, 1.7, 13, 7), mats.stoneLight, temple, new THREE.Vector3(x, 9.5, z));
  pillar.rotation.z = (rand() - 0.5) * 0.055;
  addMesh(new THREE.CylinderGeometry(2.0, 2.0, 1.0, 7), mats.stone, temple, new THREE.Vector3(x, 16.3, z));
  const runeBand = addMesh(new THREE.TorusGeometry(1.5, 0.1, 6, 16), new THREE.MeshStandardMaterial({ color: 0x8b7353, emissive: 0x30200d, metalness: 0.6 }), temple, new THREE.Vector3(x, 12.0, z));
  runeBand.rotation.x = Math.PI / 2;
}
const templeRing = addMesh(new THREE.TorusGeometry(22, 0.38, 9, 64), mats.gold, temple, new THREE.Vector3(0, 17.2, 0));
templeRing.rotation.x = Math.PI / 2;
const portalFrame = addMesh(new THREE.TorusGeometry(7, 0.42, 10, 48), new THREE.MeshStandardMaterial({ color: 0xb9a174, metalness: 0.65, roughness: 0.34, emissive: 0x3c2d19 }), temple, new THREE.Vector3(0, 10.3, -7));
portalFrame.rotation.y = Math.PI;
const portalGlow = addMesh(new THREE.CircleGeometry(6.5, 48), makeGlowMaterial(0x4a72d4, 0.18), temple, new THREE.Vector3(0, 10.3, -7.05));
portalGlow.rotation.y = Math.PI;
const portalLight = new THREE.PointLight(0x6e8cff, 2.4, 38, 2);
portalLight.position.set(0, 10, -7);
temple.add(portalLight);

// Broken columns and ruins scattered near the shrine.
for (let i = 0; i < 18; i++) {
  const a = rand() * Math.PI * 2;
  const r = 28 + rand() * 24;
  const x = Math.cos(a) * r;
  const z = -145 + Math.sin(a) * r;
  const h = 2.5 + rand() * 6;
  const ruin = addMesh(new THREE.CylinderGeometry(0.85, 1.25, h, 7), mats.stone, scene, new THREE.Vector3(x, h / 2, z));
  ruin.rotation.x = (rand() - 0.5) * 0.12;
  ruin.rotation.z = (rand() - 0.5) * 0.3;
}

// Forest trees. Meshes are intentionally low-poly for good browser performance.
function addTree(x, z, scale = 1) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  tree.scale.setScalar(scale);
  scene.add(tree);
  const h = 4.5 + rand() * 2.3;
  const trunk = addMesh(new THREE.CylinderGeometry(0.38, 0.62, h, 7), mats.bark, tree, new THREE.Vector3(0, h / 2, 0));
  trunk.rotation.z = (rand() - 0.5) * 0.09;
  for (let j = 0; j < 4; j++) {
    const crown = addMesh(new THREE.IcosahedronGeometry(2.2 + rand() * 0.9, 1), j % 2 ? mats.leaves : mats.leaves2, tree,
      new THREE.Vector3((rand() - 0.5) * 1.7, h - 0.6 + j * 0.85, (rand() - 0.5) * 1.7));
    crown.scale.set(1.15 + rand() * 0.4, 0.9 + rand() * 0.45, 1.1 + rand() * 0.4);
  }
  return tree;
}
let treeCount = 0;
for (let i = 0; i < 78; i++) {
  const a = rand() * Math.PI * 2;
  const r = 28 + rand() * 137;
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  if (Math.hypot(x, z + 145) < 40) continue;
  if (Math.hypot(x, z - 20) < 16) continue;
  if (Math.abs(x) < 10 && z < -50 && z > -125) continue;
  addTree(x, z, 0.7 + rand() * 0.8);
  treeCount++;
}

// Scatter rocks and glowing flora.
for (let i = 0; i < 72; i++) {
  const a = rand() * Math.PI * 2;
  const r = 10 + rand() * 160;
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  if (Math.hypot(x, z + 145) < 25) continue;
  const rock = addMesh(new THREE.DodecahedronGeometry(0.65 + rand() * 1.7, 0), mats.stone, scene, new THREE.Vector3(x, 0.5 + rand() * 0.25, z));
  rock.rotation.set(rand() * 2, rand() * 3, rand() * 2);
  rock.scale.y = 0.55 + rand() * 0.6;
}

const flora = [];
for (let i = 0; i < 32; i++) {
  const a = rand() * Math.PI * 2;
  const r = 18 + rand() * 145;
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  scene.add(group);
  const color = [0x6c88ff, 0xb18bff, 0x72e4d0][i % 3];
  const stem = addMesh(new THREE.CylinderGeometry(0.07, 0.12, 1.0, 5), mats.leaves, group, new THREE.Vector3(0, 0.5, 0));
  const bloom = addMesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.3, roughness: 0.25 }), group, new THREE.Vector3(0, 1.15, 0));
  const halo = addMesh(new THREE.SphereGeometry(0.7, 9, 9), makeGlowMaterial(color, 0.1), group, new THREE.Vector3(0, 1.15, 0));
  flora.push({ group, bloom, phase: rand() * 8 });
}

// Light pillars guide the eye toward each lost rune.
const runes = [];
const runeSpecs = [
  { name: 'Ember Runestone', pos: new THREE.Vector3(-42, 0, -38), color: 0xff8c54 },
  { name: 'Glacier Runestone', pos: new THREE.Vector3(52, 0, -82), color: 0x82dfff },
  { name: 'Tempest Runestone', pos: new THREE.Vector3(-48, 0, -126), color: 0xb89aff },
];
function createRunePedestal(spec, index) {
  const g = new THREE.Group();
  g.position.copy(spec.pos);
  scene.add(g);
  addMesh(new THREE.CylinderGeometry(2.5, 3.1, 1.2, 8), mats.stone, g, new THREE.Vector3(0, 0.6, 0));
  addMesh(new THREE.CylinderGeometry(1.8, 2.3, 0.45, 8), mats.gold, g, new THREE.Vector3(0, 1.42, 0));
  const coreMat = new THREE.MeshStandardMaterial({ color: spec.color, emissive: spec.color, emissiveIntensity: 1.85, metalness: 0.18, roughness: 0.22 });
  const crystal = addMesh(new THREE.OctahedronGeometry(1.55, 0), coreMat, g, new THREE.Vector3(0, 3.5, 0));
  crystal.scale.set(0.8, 1.5, 0.8);
  const halo = addMesh(new THREE.TorusGeometry(2.2, 0.08, 8, 36), makeGlowMaterial(spec.color, 0.7), g, new THREE.Vector3(0, 3.5, 0));
  halo.rotation.x = Math.PI / 2;
  const beam = addMesh(new THREE.CylinderGeometry(0.08, 1.05, 24, 12, 1, true), makeGlowMaterial(spec.color, 0.10), g, new THREE.Vector3(0, 12.5, 0));
  const light = new THREE.PointLight(spec.color, 3.6, 30, 2);
  light.position.set(0, 4, 0);
  g.add(light);
  const ring2 = addMesh(new THREE.TorusGeometry(3.0, 0.055, 6, 32), makeGlowMaterial(spec.color, 0.52), g, new THREE.Vector3(0, 1.95, 0));
  ring2.rotation.x = Math.PI / 2;
  runes.push({ group: g, crystal, halo, light, spec, index, collected: false, ring2 });
}
runeSpecs.forEach(createRunePedestal);

// Small lanterns around a winding pilgrimage route.
for (let i = 0; i < 10; i++) {
  const z = 5 - i * 13;
  const x = Math.sin(i * 0.78) * 10;
  const post = new THREE.Group();
  post.position.set(x, 0, z);
  scene.add(post);
  addMesh(new THREE.CylinderGeometry(0.18, 0.27, 3.2, 7), mats.bark, post, new THREE.Vector3(0, 1.6, 0));
  addMesh(new THREE.BoxGeometry(1.1, 0.22, 0.22), mats.gold, post, new THREE.Vector3(0, 3.15, 0));
  const flame = addMesh(new THREE.SphereGeometry(0.28, 9, 9), new THREE.MeshBasicMaterial({ color: 0xffb766 }), post, new THREE.Vector3(0, 3.55, 0));
  flame.scale.set(0.65, 1.35, 0.65);
  const light = new THREE.PointLight(0xffa45f, 1.0, 11, 2);
  light.position.set(0, 3.5, 0);
  post.add(light);
}

// ---------- First-person magical hand ----------
const handRig = new THREE.Group();
camera.add(handRig);
scene.add(camera);
const armMat = new THREE.MeshStandardMaterial({ color: 0x24344a, roughness: 0.62, metalness: 0.2 });
const gloveMat = new THREE.MeshStandardMaterial({ color: 0x131b2c, roughness: 0.55, metalness: 0.32 });
const cuffMat = new THREE.MeshStandardMaterial({ color: 0xb89562, roughness: 0.4, metalness: 0.72 });
const handArm = addMesh(new THREE.CylinderGeometry(0.105, 0.16, 0.65, 8), armMat, handRig, new THREE.Vector3(0.46, -0.43, -0.55));
handArm.rotation.z = -0.48;
const cuff = addMesh(new THREE.TorusGeometry(0.135, 0.035, 6, 16), cuffMat, handRig, new THREE.Vector3(0.37, -0.23, -0.56));
cuff.rotation.z = -0.48;
const palm = addMesh(new THREE.SphereGeometry(0.17, 12, 10), gloveMat, handRig, new THREE.Vector3(0.52, -0.12, -0.7));
palm.scale.set(0.78, 1.0, 0.62);
const palmRune = addMesh(new THREE.OctahedronGeometry(0.12, 0), new THREE.MeshStandardMaterial({ color: 0xffb66f, emissive: 0xff7838, emissiveIntensity: 1.8 }), handRig, new THREE.Vector3(0.53, -0.09, -0.78));
const fingerMeshes = [];
for (let i = 0; i < 3; i++) {
  const f = addMesh(new THREE.CapsuleGeometry(0.045, 0.15, 3, 6), gloveMat, handRig, new THREE.Vector3(0.45 + i * 0.1, -0.28 + Math.abs(i - 1) * 0.025, -0.75));
  f.rotation.x = -0.5;
  fingerMeshes.push(f);
}

// ---------- Enemies, pickups and combat ----------
const enemies = [];
const projectiles = [];
const effects = [];
const pickups = [];
let activeBoss = null;
let gameStarted = false;
let gameWon = false;
let isLocked = false;
let yaw = 0;
let pitch = 0;
let verticalVelocity = 0;
let grounded = true;
let attackCooldown = 0;
let castCooldown = 0;
let score = 0;
let xp = 0;
let level = 1;
let health = 100;
let mana = 100;
let damageTimer = 0;
let toastTimer = 0;
let toastText = '';
let nearestRune = null;
let primaryElement = 'fire';
let secondaryElement = 'storm';
let bobTime = 0;
const keys = Object.create(null);
const playerRadius = 1.4;
const playerMaxHealth = 100;
const playerMaxMana = 100;
const islandLimit = 169;
const enemyMeshRefs = new Map();

function createWraith(x, z, opts = {}) {
  const boss = !!opts.boss;
  const group = new THREE.Group();
  scene.add(group);
  const scale = boss ? 3.3 : 1;
  const mainColor = boss ? 0x9e3d78 : 0x506aa9;
  const glowColor = boss ? 0xff6595 : 0x92b7ff;
  const bodyMat = new THREE.MeshStandardMaterial({ color: mainColor, emissive: boss ? 0x3c0927 : 0x101d42, emissiveIntensity: 1.1, roughness: 0.28, metalness: 0.18, transparent: true, opacity: 0.94 });
  const core = addMesh(new THREE.IcosahedronGeometry(boss ? 1.55 : 0.78, 1), bodyMat, group, new THREE.Vector3(0, boss ? 3.2 : 1.8, 0));
  core.scale.set(0.9, 1.2, 0.8);
  const orbMat = new THREE.MeshBasicMaterial({ color: glowColor });
  const orb = addMesh(new THREE.SphereGeometry(boss ? 0.55 : 0.23, 12, 12), orbMat, group, new THREE.Vector3(0, boss ? 3.15 : 1.82, boss ? 1.05 : 0.62));
  const eyeGeo = new THREE.SphereGeometry(boss ? 0.16 : 0.075, 8, 8);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd7c4 });
  addMesh(eyeGeo, eyeMat, group, new THREE.Vector3(boss ? -0.42 : -0.2, boss ? 3.45 : 1.98, boss ? 1.2 : 0.73));
  addMesh(eyeGeo, eyeMat, group, new THREE.Vector3(boss ? 0.42 : 0.2, boss ? 3.45 : 1.98, boss ? 1.2 : 0.73));
  const halo = addMesh(new THREE.TorusGeometry(boss ? 2.05 : 1.02, boss ? 0.09 : 0.045, 7, 28), makeGlowMaterial(glowColor, 0.7), group, new THREE.Vector3(0, boss ? 3.0 : 1.7, 0));
  halo.rotation.x = Math.PI / 2.7;
  const light = new THREE.PointLight(glowColor, boss ? 3.4 : 1.1, boss ? 32 : 13, 2);
  light.position.set(0, boss ? 3.1 : 1.8, 0);
  group.add(light);
  // Shards orbit the wraith as a readable silhouette.
  const shards = [];
  const shardCount = boss ? 8 : 4;
  for (let i = 0; i < shardCount; i++) {
    const shard = addMesh(new THREE.ConeGeometry(boss ? 0.26 : 0.12, boss ? 1.35 : 0.7, 5), bodyMat, group,
      new THREE.Vector3(Math.cos(i / shardCount * Math.PI * 2) * (boss ? 2.1 : 0.9), boss ? 2.6 : 1.2, Math.sin(i / shardCount * Math.PI * 2) * (boss ? 2.1 : 0.9)));
    shard.rotation.z = Math.PI;
    shards.push(shard);
  }
  group.position.set(x, 0, z);
  group.scale.setScalar(scale);
  const enemy = {
    group, core, halo, light, shards, boss,
    hp: boss ? 620 : 72,
    maxHp: boss ? 620 : 72,
    speed: boss ? 2.05 : 2.9 + rand() * 0.6,
    damage: boss ? 17 : 9,
    attackTimer: 0.6 + rand() * 0.8,
    phase: rand() * 8,
    slowTimer: 0,
    stunTimer: 0,
    burnTimer: 0,
    alive: true,
    hitFlash: 0,
    radius: boss ? 4.5 : 1.2,
  };
  enemies.push(enemy);
  enemyMeshRefs.set(core, enemy);
  return enemy;
}

function spawnPickup(position, amount = 12) {
  const group = new THREE.Group();
  scene.add(group);
  const c = addMesh(new THREE.OctahedronGeometry(0.38, 0), new THREE.MeshStandardMaterial({ color: 0x8be6c7, emissive: 0x40b98d, emissiveIntensity: 1.7, metalness: 0.25 }), group);
  const halo = addMesh(new THREE.TorusGeometry(0.56, 0.04, 6, 18), makeGlowMaterial(0x73f5c7, 0.7), group);
  halo.rotation.x = Math.PI / 2;
  group.position.copy(position);
  group.position.y = 1.2;
  pickups.push({ group, amount, phase: rand() * 8, alive: true });
}

createWraith(-21, -24);
createWraith(28, -48);
createWraith(68, -101);
createWraith(-75, -73);
createWraith(25, 42);

function setToast(message, duration = 2.5) {
  toastText = message;
  toastTimer = duration;
  const el = $('toast');
  el.textContent = message;
  el.classList.add('show');
}
function showDamageFlash() {
  const el = $('damage-flash');
  el.classList.add('flash');
  window.setTimeout(() => el.classList.remove('flash'), 160);
}
function addXp(amount) {
  xp += amount;
  const needed = level * 100;
  if (xp >= needed) {
    xp -= needed;
    level++;
    health = Math.min(playerMaxHealth, health + 24);
    mana = playerMaxMana;
    setToast(`ARCANE MASTERY INCREASED · LEVEL ${level}`, 3);
  }
}
function defeatEnemy(enemy) {
  if (!enemy.alive) return;
  enemy.alive = false;
  scene.remove(enemy.group);
  enemyMeshRefs.delete(enemy.core);
  score += enemy.boss ? 250 : 35;
  addXp(enemy.boss ? 180 : 24);
  spawnPickup(enemy.group.position.clone().add(new THREE.Vector3(0, 1, 0)), enemy.boss ? 80 : 12);
  if (enemy.boss) {
    gameWon = true;
    $('final-score').textContent = String(score).padStart(3, '0');
    $('victory-screen').classList.remove('hidden');
    document.exitPointerLock?.();
    setToast('THE HOLLOW WARDEN HAS FALLEN', 5);
  } else {
    setToast('WRAITH DISPELLED · ESSENCE RELEASED', 1.6);
  }
}

function spawnBoss() {
  if (activeBoss) return;
  activeBoss = createWraith(0, -145, { boss: true });
  $('boss-panel').classList.remove('hidden');
  $('quest-title').textContent = 'Defeat the Hollow Warden';
  $('quest-progress').innerHTML = 'Sanctuary guardian <b>AWAKENED</b>';
  setToast('THE SANCTUARY STIRS · THE HOLLOW WARDEN AWAKENS', 4);
}

function collectRune(rune) {
  if (rune.collected) return;
  rune.collected = true;
  rune.group.visible = false;
  score += 50;
  addXp(35);
  health = Math.min(playerMaxHealth, health + 12);
  mana = Math.min(playerMaxMana, mana + 35);
  setToast(`${rune.spec.name.toUpperCase()} ATTUNED`, 2.5);
  const collected = runes.filter(r => r.collected).length;
  $('quest-progress').innerHTML = `Runestones attuned <b>${collected} / 3</b>`;
  if (collected === 3) spawnBoss();
}

function getFusion() {
  const key = pairKey(primaryElement, secondaryElement);
  const [name, desc] = COMBOS[key];
  return { key, name, desc, combo: primaryElement !== secondaryElement };
}
function updateSpellUI() {
  const p = ELEMENTS[primaryElement];
  const s = ELEMENTS[secondaryElement];
  $('primary-name').textContent = p.label;
  $('primary-desc').textContent = p.desc;
  $('primary-glyph').textContent = p.glyph;
  $('primary-glyph').className = `rune-glyph ${p.css}`;
  $('secondary-name').textContent = s.label;
  $('secondary-desc').textContent = s.desc;
  $('secondary-glyph').textContent = s.glyph;
  $('secondary-glyph').className = `rune-glyph ${s.css}`;
  const fusion = getFusion();
  $('fusion-name').textContent = fusion.name;
  $('fusion-desc').textContent = fusion.desc;
}
updateSpellUI();

function castSpell() {
  if (!gameStarted || gameWon || !isLocked || castCooldown > 0) return;
  const fusion = getFusion();
  const cost = fusion.combo ? 19 : 12;
  if (mana < cost) {
    setToast('NOT ENOUGH MANA', 1.2);
    return;
  }
  mana -= cost;
  castCooldown = fusion.combo ? 0.58 : 0.42;
  $('cast-status').textContent = 'CHANNELING';
  const direction = new THREE.Vector3();
  camera.getWorldDirection(direction);
  raycaster.setFromCamera(screenCenter, camera);
  const liveMeshes = enemies.filter(e => e.alive).map(e => e.core);
  const hits = raycaster.intersectObjects(liveMeshes, false);
  let destination;
  if (hits.length) destination = hits[0].point.clone();
  else destination = camera.position.clone().addScaledVector(direction, 46);
  const colorA = new THREE.Color(ELEMENTS[primaryElement].color);
  const colorB = new THREE.Color(ELEMENTS[secondaryElement].color);
  const spellColor = colorA.clone().lerp(colorB, 0.48);
  const material = new THREE.MeshStandardMaterial({ color: spellColor, emissive: spellColor, emissiveIntensity: 2.4, roughness: 0.18, metalness: 0.1 });
  const projectile = addMesh(new THREE.IcosahedronGeometry(fusion.combo ? 0.43 : 0.32, 1), material);
  projectile.position.copy(camera.position).addScaledVector(direction, 1.25).add(new THREE.Vector3(0, -0.08, 0));
  const glow = addMesh(new THREE.SphereGeometry(fusion.combo ? 0.72 : 0.52, 10, 10), makeGlowMaterial(spellColor, 0.24));
  glow.position.copy(projectile.position);
  projectiles.push({ mesh: projectile, glow, start: projectile.position.clone(), destination, age: 0, duration: 0.34 + Math.min(0.42, projectile.position.distanceTo(destination) / 95), color: spellColor, fusion, primary: primaryElement, secondary: secondaryElement, damage: fusion.combo ? 68 : 46 });
  // Recoil the visible casting hand.
  handRig.userData.castKick = 0.18;
  $('cast-status').textContent = 'READY';
}

function spawnImpact(position, color, strong = false) {
  const sphere = addMesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: strong ? 0.42 : 0.28, side: THREE.DoubleSide, depthWrite: false }));
  sphere.position.copy(position);
  sphere.scale.setScalar(0.5);
  const ring = addMesh(new THREE.TorusGeometry(1, 0.045, 6, 40), makeGlowMaterial(color, 0.85));
  ring.position.copy(position);
  ring.rotation.x = Math.PI / 2;
  const particleGeo = new THREE.SphereGeometry(0.09, 5, 5);
  const particles = [];
  const count = strong ? 32 : 19;
  for (let i = 0; i < count; i++) {
    const p = addMesh(particleGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 }));
    p.position.copy(position);
    const v = new THREE.Vector3(rand() - 0.5, rand() * 0.9, rand() - 0.5).normalize().multiplyScalar(5 + rand() * (strong ? 13 : 8));
    particles.push({ mesh: p, velocity: v });
  }
  const light = new THREE.PointLight(color, strong ? 4.5 : 2.4, strong ? 18 : 10, 2);
  light.position.copy(position);
  scene.add(light);
  effects.push({ sphere, ring, particles, light, age: 0, duration: 0.58, color });
}

function applySpellImpact(projectile) {
  const fusion = projectile.fusion;
  const isCombo = fusion.combo;
  const radius = isCombo ? 12.5 : 5.2;
  const impact = projectile.destination.clone();
  spawnImpact(impact, projectile.color, isCombo);
  let hitCount = 0;
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    const target = enemy.group.position.clone().add(new THREE.Vector3(0, enemy.boss ? 3.1 : 1.6, 0));
    const distance = target.distanceTo(impact);
    if (distance > radius + (enemy.boss ? 3 : 0)) continue;
    const falloff = Math.max(0.45, 1 - distance / (radius * 1.5));
    let damage = projectile.damage * falloff;
    if (projectile.primary === 'fire' || projectile.secondary === 'fire') {
      enemy.burnTimer = Math.max(enemy.burnTimer, 3.5);
    }
    if (projectile.primary === 'frost' || projectile.secondary === 'frost') {
      enemy.slowTimer = Math.max(enemy.slowTimer, 2.8);
    }
    if (projectile.primary === 'storm' || projectile.secondary === 'storm') {
      enemy.stunTimer = Math.max(enemy.stunTimer, isCombo ? 0.8 : 0.35);
    }
    if ((projectile.primary === 'nature' || projectile.secondary === 'nature') && isCombo) {
      health = Math.min(playerMaxHealth, health + 3.5);
    }
    enemy.hp -= damage;
    enemy.hitFlash = 0.18;
    hitCount++;
    if (enemy.hp <= 0) defeatEnemy(enemy);
  }
  // Nature magic offers a small restorative pulse on a successful impact.
  if (projectile.primary === 'nature' || projectile.secondary === 'nature') {
    health = Math.min(playerMaxHealth, health + (isCombo ? 7 : 2));
  }
  if (isCombo && hitCount > 1) setToast(`${fusion.name} · ${hitCount} FOES STRUCK`, 1.4);
  else setToast(fusion.name, 1.1);
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.age += dt;
    const t = Math.min(1, p.age / p.duration);
    const eased = t * t * (3 - 2 * t);
    p.mesh.position.lerpVectors(p.start, p.destination, eased);
    p.glow.position.copy(p.mesh.position);
    p.mesh.rotation.x += dt * 7;
    p.mesh.rotation.y += dt * 9;
    const pulse = 0.85 + Math.sin(p.age * 30) * 0.14;
    p.glow.scale.setScalar(pulse);
    if (t >= 1) {
      applySpellImpact(p);
      scene.remove(p.mesh, p.glow);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
      p.glow.geometry.dispose();
      p.glow.material.dispose();
      projectiles.splice(i, 1);
    }
  }
}

function updateEffects(dt) {
  for (let i = effects.length - 1; i >= 0; i--) {
    const fx = effects[i];
    fx.age += dt;
    const t = Math.min(1, fx.age / fx.duration);
    fx.sphere.scale.setScalar(0.5 + t * 9.5);
    fx.sphere.material.opacity = (1 - t) * 0.36;
    fx.ring.scale.setScalar(0.5 + t * 5.4);
    fx.ring.material.opacity = (1 - t) * 0.8;
    fx.ring.rotation.z += dt * 2.5;
    fx.light.intensity = (1 - t) * 4;
    for (const particle of fx.particles) {
      particle.mesh.position.addScaledVector(particle.velocity, dt);
      particle.velocity.y -= dt * 7;
      particle.mesh.material.opacity = 1 - t;
      particle.mesh.scale.setScalar(1 - t * 0.65);
    }
    if (t >= 1) {
      scene.remove(fx.sphere, fx.ring, fx.light);
      fx.sphere.geometry.dispose(); fx.sphere.material.dispose();
      fx.ring.geometry.dispose(); fx.ring.material.dispose();
      fx.light.dispose?.();
      for (const particle of fx.particles) { scene.remove(particle.mesh); particle.mesh.geometry.dispose(); particle.mesh.material.dispose(); }
      effects.splice(i, 1);
    }
  }
}

function updateEnemies(dt, elapsed) {
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    enemy.phase += dt;
    enemy.attackTimer -= dt;
    enemy.slowTimer = Math.max(0, enemy.slowTimer - dt);
    enemy.stunTimer = Math.max(0, enemy.stunTimer - dt);
    enemy.burnTimer = Math.max(0, enemy.burnTimer - dt);
    enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
    if (enemy.burnTimer > 0 && Math.random() < dt * 1.8) {
      enemy.hp -= 2.4;
      if (enemy.hp <= 0) { defeatEnemy(enemy); continue; }
    }
    const pos = enemy.group.position;
    const toPlayer = tmpV1.copy(camera.position).sub(pos);
    toPlayer.y = 0;
    const distance = toPlayer.length();
    if (distance > 0.001) toPlayer.normalize();
    const attackRange = enemy.boss ? 8.4 : 3.0;
    if (distance > attackRange && enemy.stunTimer <= 0) {
      const speedFactor = enemy.slowTimer > 0 ? 0.48 : 1;
      pos.addScaledVector(toPlayer, enemy.speed * speedFactor * dt);
    }
    pos.y = Math.sin(enemy.phase * (enemy.boss ? 1.2 : 2.1)) * (enemy.boss ? 0.42 : 0.28);
    enemy.group.lookAt(camera.position.x, pos.y + (enemy.boss ? 3 : 1.6), camera.position.z);
    enemy.halo.rotation.z += dt * (enemy.boss ? 0.55 : 1.1);
    enemy.core.rotation.y += dt * (enemy.boss ? 0.25 : 0.7);
    enemy.light.intensity = (enemy.boss ? 3.3 : 1.1) + Math.sin(elapsed * 4 + enemy.phase) * 0.35;
    if (enemy.hitFlash > 0) enemy.core.material.emissiveIntensity = 2.8;
    else enemy.core.material.emissiveIntensity = enemy.boss ? 1.1 : 0.8;
    enemy.shards.forEach((shard, i) => { shard.rotation.y += dt * (i % 2 ? 1.3 : -1.1); shard.position.y = (enemy.boss ? 2.6 : 1.2) + Math.sin(enemy.phase * 2 + i) * 0.28; });
    if (distance < attackRange && enemy.attackTimer <= 0 && enemy.stunTimer <= 0) {
      enemy.attackTimer = enemy.boss ? 1.45 : 1.7;
      const damage = enemy.damage * (enemy.boss ? 1 : 1);
      health = Math.max(0, health - damage);
      damageTimer = 0.25;
      showDamageFlash();
      if (health <= 0) {
        health = playerMaxHealth;
        mana = Math.max(45, mana);
        camera.position.set(0, 1.72, 20);
        setToast('THE SANCTUARY RETURNS YOU · REGAIN YOUR BEARINGS', 3.2);
      } else {
        setToast(enemy.boss ? 'THE WARDEN STRIKES' : 'YOU HAVE BEEN STRUCK', 0.8);
      }
    }
  }
}

function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const pickup = pickups[i];
    if (!pickup.alive) continue;
    pickup.phase += dt;
    pickup.group.rotation.y += dt * 1.4;
    pickup.group.position.y = 1.1 + Math.sin(pickup.phase * 2.2) * 0.22;
    const distance = pickup.group.position.distanceTo(camera.position);
    if (distance < 2.6) {
      score += pickup.amount;
      mana = Math.min(playerMaxMana, mana + pickup.amount * 0.9);
      addXp(7);
      pickup.alive = false;
      scene.remove(pickup.group);
      setToast(`+${pickup.amount} ESSENCE`, 1.1);
      pickups.splice(i, 1);
    }
  }
}

function interact() {
  if (!gameStarted || !isLocked) return;
  let closest = null;
  let best = 7;
  for (const rune of runes) {
    if (rune.collected) continue;
    const d = camera.position.distanceTo(rune.spec.pos);
    if (d < best) { best = d; closest = rune; }
  }
  if (closest) collectRune(closest);
  else if (activeBoss && activeBoss.alive && camera.position.distanceTo(activeBoss.group.position) < 10) {
    setToast('THE WARDEN ANSWERS ONLY TO ELEMENTAL MAGIC', 1.8);
  }
}

// ---------- Controls and UI ----------
function requestLock() {
  canvas.requestPointerLock?.();
}
function startGame() {
  if (gameStarted) return;
  gameStarted = true;
  $('boot-screen').classList.add('hidden');
  $('hud').classList.remove('hidden');
  loadingNote.classList.add('hidden');
  requestLock();
  setToast('FIND THE THREE RUNESTONES · THE ISLAND IS OPEN', 3.5);
}
$('start-button').addEventListener('click', startGame);
$('resume-button').addEventListener('click', () => { $('pause-screen').classList.add('hidden'); requestLock(); });
$('again-button').addEventListener('click', () => window.location.reload());
$('help-button').addEventListener('click', () => $('controls-modal').classList.remove('hidden'));
$('close-help').addEventListener('click', () => $('controls-modal').classList.add('hidden'));
$('close-help-button').addEventListener('click', () => $('controls-modal').classList.add('hidden'));

document.addEventListener('pointerlockchange', () => {
  isLocked = document.pointerLockElement === canvas;
  if (gameStarted && !isLocked && !gameWon) $('pause-screen').classList.remove('hidden');
  if (isLocked) $('pause-screen').classList.add('hidden');
});
document.addEventListener('pointerlockerror', () => setToast('CLICK THE GAME TO CAPTURE THE MOUSE', 2.2));
document.addEventListener('mousemove', (event) => {
  if (!isLocked) return;
  yaw -= event.movementX * 0.0022;
  pitch -= event.movementY * 0.0020;
  pitch = THREE.MathUtils.clamp(pitch, -Math.PI / 2.15, Math.PI / 2.15);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
});
canvas.addEventListener('mousedown', (event) => {
  if (!gameStarted || !isLocked || $('controls-modal').classList.contains('hidden') === false) return;
  if (event.button === 0) castSpell();
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
window.addEventListener('keydown', (event) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  keys[event.code] = true;
  if (event.repeat) return;
  if (event.code === 'KeyE') interact();
  if (event.code === 'Escape') return;
  const elementIndex = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(event.code);
  if (elementIndex >= 0 && gameStarted) {
    const element = ELEMENT_KEYS[elementIndex];
    if (event.shiftKey) secondaryElement = element;
    else primaryElement = element;
    updateSpellUI();
  }
  if (event.code === 'Space' && grounded && isLocked) {
    verticalVelocity = 7.2;
    grounded = false;
  }
});
window.addEventListener('keyup', (event) => { keys[event.code] = false; });
window.addEventListener('blur', () => { for (const key of Object.keys(keys)) keys[key] = false; });

function updatePlayer(dt) {
  if (!isLocked || gameWon) return;
  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);
  forward.y = 0;
  forward.normalize();
  const right = new THREE.Vector3().crossVectors(forward, worldUp).normalize();
  const movement = new THREE.Vector3();
  if (keys.KeyW || keys.ArrowUp) movement.add(forward);
  if (keys.KeyS || keys.ArrowDown) movement.sub(forward);
  if (keys.KeyD || keys.ArrowRight) movement.add(right);
  if (keys.KeyA || keys.ArrowLeft) movement.sub(right);
  const moving = movement.lengthSq() > 0;
  if (moving) movement.normalize();
  const speed = keys.ShiftLeft || keys.ShiftRight ? 13.8 : 8.4;
  camera.position.addScaledVector(movement, speed * dt);
  const radial = Math.hypot(camera.position.x, camera.position.z);
  if (radial > islandLimit) {
    const factor = islandLimit / radial;
    camera.position.x *= factor;
    camera.position.z *= factor;
  }
  verticalVelocity -= 18.5 * dt;
  camera.position.y += verticalVelocity * dt;
  if (camera.position.y <= 1.72) {
    camera.position.y = 1.72;
    verticalVelocity = 0;
    grounded = true;
  }
  bobTime += dt * (moving ? (speed > 10 ? 13 : 9) : 2.2);
  const bob = moving && grounded ? Math.sin(bobTime) * 0.035 : 0;
  camera.position.y += bob;
  const kick = handRig.userData.castKick || 0;
  handRig.userData.castKick = Math.max(0, kick - dt * 0.9);
  handRig.position.y = Math.sin(bobTime) * (moving ? 0.012 : 0.004) - kick;
  handRig.rotation.x = kick * 0.65;
}

function updateRunes(dt, elapsed) {
  nearestRune = null;
  let best = 999;
  for (const rune of runes) {
    if (rune.collected) continue;
    const d = camera.position.distanceTo(rune.spec.pos);
    if (d < best) { best = d; nearestRune = rune; }
    rune.crystal.rotation.y += dt * 0.6;
    rune.crystal.position.y = 3.5 + Math.sin(elapsed * 1.6 + rune.index) * 0.18;
    rune.halo.rotation.z += dt * 0.6;
    rune.ring2.rotation.z -= dt * 0.4;
    rune.light.intensity = 3.2 + Math.sin(elapsed * 3 + rune.index) * 0.7;
  }
  if (nearestRune && best < 6.5) {
    $('interact-hint').classList.remove('hidden');
    $('interact-hint').querySelector('span').textContent = `Attune ${nearestRune.spec.name}`;
  } else {
    $('interact-hint').classList.add('hidden');
  }
}

function updateHud(dt) {
  $('health-fill').style.width = `${Math.max(0, health / playerMaxHealth * 100)}%`;
  $('mana-fill').style.width = `${Math.max(0, mana / playerMaxMana * 100)}%`;
  $('health-text').textContent = `${Math.ceil(health)} / ${playerMaxHealth}`;
  $('mana-text').textContent = `${Math.floor(mana)} / ${playerMaxMana}`;
  $('score-value').textContent = String(score).padStart(3, '0');
  $('level-value').textContent = level === 1 ? 'ADEPT' : level === 2 ? 'SPELLBINDER' : level === 3 ? 'ARCHMAGE' : 'ARCANE SOVEREIGN';
  $('level-xp').textContent = `${xp} / ${level * 100} XP`;
  if (activeBoss?.alive) $('boss-fill').style.width = `${Math.max(0, activeBoss.hp / activeBoss.maxHp * 100)}%`;
  castCooldown = Math.max(0, castCooldown - dt);
  $('cooldown-fill').style.transform = `scaleX(${Math.max(0, 1 - castCooldown / 0.58)})`;
  $('cast-status').textContent = castCooldown > 0.05 ? 'CHANNELING' : mana < (getFusion().combo ? 19 : 12) ? 'LOW MANA' : 'READY';
  mana = Math.min(playerMaxMana, mana + dt * 5.5);
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) $('toast').classList.remove('show');
  }
}

function drawMiniMap() {
  const c = $('mini-map');
  const ctx = c.getContext('2d');
  const w = c.width, h = c.height;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.beginPath(); ctx.arc(0, 0, 60, 0, Math.PI * 2); ctx.fillStyle = 'rgba(17,35,43,.82)'; ctx.fill();
  ctx.strokeStyle = 'rgba(228,208,165,.42)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 35, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(202,220,221,.13)'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-58, 0); ctx.lineTo(58, 0); ctx.moveTo(0, -58); ctx.lineTo(0, 58); ctx.strokeStyle = 'rgba(202,220,221,.12)'; ctx.stroke();
  const mapScale = 0.34;
  const cos = Math.cos(-yaw), sin = Math.sin(-yaw);
  function mapPoint(worldX, worldZ) {
    const dx = worldX - camera.position.x;
    const dz = worldZ - camera.position.z;
    const rx = dx * cos - dz * sin;
    const rz = dx * sin + dz * cos;
    return { x: rx * mapScale, y: rz * mapScale };
  }
  for (const rune of runes) {
    if (rune.collected) continue;
    const p = mapPoint(rune.spec.pos.x, rune.spec.pos.z);
    if (Math.hypot(p.x, p.y) < 57) {
      ctx.beginPath(); ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2); ctx.fillStyle = '#f0cf8b'; ctx.shadowColor = '#f0cf8b'; ctx.shadowBlur = 8; ctx.fill(); ctx.shadowBlur = 0;
    }
  }
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    const p = mapPoint(enemy.group.position.x, enemy.group.position.z);
    if (Math.hypot(p.x, p.y) < 57) { ctx.beginPath(); ctx.arc(p.x, p.y, enemy.boss ? 4 : 2.5, 0, Math.PI * 2); ctx.fillStyle = enemy.boss ? '#ff6d94' : '#b28cff'; ctx.fill(); }
  }
  // Player marker points toward current facing direction.
  ctx.rotate(yaw);
  ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(-5, 5); ctx.lineTo(0, 2); ctx.lineTo(5, 5); ctx.closePath(); ctx.fillStyle = '#fff0c8'; ctx.fill();
  ctx.restore();
}

// ---------- Main loop ----------
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.04);
  const elapsed = clock.elapsedTime;
  if (gameStarted && isLocked && !gameWon) {
    updatePlayer(dt);
    updateRunes(dt, elapsed);
    updateEnemies(dt, elapsed);
    updateProjectiles(dt);
    updateEffects(dt);
    updatePickups(dt);
    updateHud(dt);
    if (Math.floor(elapsed * 3) % 4 === 0) drawMiniMap();
  } else {
    // Keep the scene alive behind title/pause screens.
    runes.forEach((r, i) => { if (!r.collected) { r.crystal.rotation.y += dt * 0.35; r.halo.rotation.z += dt * 0.2; } });
    flora.forEach((f) => { f.bloom.position.y = 1.15 + Math.sin(elapsed * 1.2 + f.phase) * 0.12; });
    if (gameStarted && !gameWon) updateEffects(dt);
  }
  flora.forEach((f) => { f.bloom.position.y = 1.15 + Math.sin(elapsed * 1.2 + f.phase) * 0.12; f.group.rotation.y = Math.sin(elapsed * 0.3 + f.phase) * 0.12; });
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
});

// Reveal any import/WebGL failure in-page instead of silently showing a blank canvas.
try {
  renderer.compile(scene, camera);
  loadingNote.textContent = 'THE REALM IS READY';
  window.setTimeout(() => { if (!gameStarted) loadingNote.classList.add('hidden'); }, 1800);
  animate();
} catch (error) {
  console.error(error);
  loadingNote.textContent = 'Unable to initialise 3D graphics. Try a browser with WebGL enabled.';
}
