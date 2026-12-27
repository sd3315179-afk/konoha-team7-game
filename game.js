import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ============================================================
// CONFIG & HERO STATS
// ============================================================
const ROAD_Y = 0.22;
const LANE_WIDTH = 2.15;
const LANES = [-LANE_WIDTH, 0, LANE_WIDTH];
const BEST_KEY = 'konoha_team7_best_score_v1';

const HEROES = {
  naruto: {
    name: 'Naruto',
    jutsu: 'RASENGAN',
    file: './assets/naruto.glb',
    color: 0x24d1ff,
    glow: '#24d1ff',
    speedBonus: 1.0,
    chakraGain: 1.25,
    height: 1.52,
  },
  sasuke: {
    name: 'Sasuke',
    jutsu: 'CHIDORI',
    file: './assets/sasuke.glb',
    color: 0x6ba6ff,
    glow: '#6ba6ff',
    speedBonus: 1.06,
    chakraGain: 1.05,
    height: 1.55,
  },
  sakura: {
    name: 'Sakura',
    jutsu: 'BLOSSOM SMASH',
    file: './assets/sakura.glb',
    color: 0xff6da8,
    glow: '#ff6da8',
    speedBonus: 0.98,
    chakraGain: 1.15,
    height: 1.50,
  },
  kakashi: {
    name: 'Kakashi',
    jutsu: 'LIGHTNING BLADE',
    file: './assets/kakashi.glb',
    color: 0xbef6ff,
    glow: '#bef6ff',
    speedBonus: 1.10,
    chakraGain: 1.0,
    height: 1.88,
  },
};

// ============================================================
// DOM REFERENCES
// ============================================================
const canvas = document.getElementById('game-canvas');
const loadingOverlay = document.getElementById('loading-overlay');
const loadBar = document.getElementById('load-bar');
const loadText = document.getElementById('load-text');
const menuOverlay = document.getElementById('menu-overlay');
const menuBestEl = document.getElementById('menu-best');
const hud = document.getElementById('hud');
const hudLives = document.getElementById('hud-lives');
const hudJutsuLabel = document.getElementById('hud-jutsu-label');
const hudChakraFill = document.getElementById('hud-chakra-fill');
const hudModeTag = document.getElementById('hud-mode-tag');
const hudScore = document.getElementById('hud-score');
const hudCombo = document.getElementById('hud-combo');
const hudScrolls = document.getElementById('hud-scrolls');
const roamBanner = document.getElementById('roam-banner');
const roamScrollsEl = document.getElementById('roam-scrolls');
const jutsuBanner = document.getElementById('jutsu-banner');
const pauseOverlay = document.getElementById('pause-overlay');
const gameoverOverlay = document.getElementById('gameover-overlay');
const goScore = document.getElementById('go-score');
const goBest = document.getElementById('go-best');
const goScrolls = document.getElementById('go-scrolls');
const goWave = document.getElementById('go-wave');
const goNewBest = document.getElementById('go-newbest');

// ============================================================
// WEB AUDIO SYNTH (Zero external files!)
// ============================================================
class NinjaAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.bgmTimer = null;
    this.step = 0;
  }
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }
  toggleMute() {
    this.muted = !this.muted;
    const icon = this.muted ? '🔇' : '🔊';
    document.getElementById('btn-menu-audio').textContent = icon;
    document.getElementById('btn-hud-audio').textContent = icon;
    return this.muted;
  }
  tone(freq, dur, type = 'triangle', vol = 0.08, slideTo = null) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
  playJump() { this.tone(280, 0.14, 'sine', 0.08, 620); }
  playSlide() { this.tone(220, 0.14, 'triangle', 0.07, 90); }
  playLane() { this.tone(360, 0.06, 'sine', 0.04, 480); }
  playCoin() {
    this.tone(784, 0.08, 'triangle', 0.07);
    setTimeout(() => this.tone(1046, 0.12, 'triangle', 0.06), 45);
  }
  playScroll() {
    this.tone(587, 0.09, 'sine', 0.09);
    setTimeout(() => this.tone(880, 0.11, 'sine', 0.08), 55);
    setTimeout(() => this.tone(1174, 0.18, 'triangle', 0.08), 115);
  }
  playJutsu() {
    this.tone(180, 0.35, 'sawtooth', 0.09, 760);
    setTimeout(() => this.tone(520, 0.28, 'sine', 0.10, 140), 120);
  }
  playHit() {
    this.tone(150, 0.22, 'sawtooth', 0.11, 52);
  }
  startBgm() {
    if (this.bgmTimer) return;
    // Japanese Yo/In-sen inspired pentatonic groove
    const melody = [293.66, 0, 329.63, 392.0, 440.0, 0, 392.0, 329.63, 293.66, 0, 261.63, 293.66, 392.0, 0, 440.0, 587.33];
    this.bgmTimer = setInterval(() => {
      if (this.muted || !this.ctx || state.mode === 'paused' || state.mode === 'loading') return;
      const n = melody[this.step % melody.length];
      if (n > 0) this.tone(n, 0.16, 'triangle', state.mode === 'menu' ? 0.018 : 0.028);
      if (this.step % 4 === 0) this.tone(73.42, 0.12, 'sine', 0.035, 48);
      this.step++;
    }, 210);
  }
}
const audio = new NinjaAudio();

// ============================================================
// THREE.JS SCENE SETUP
// ============================================================
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1f66dc);
scene.fog = new THREE.FogExp2(0x4b8cf0, 0.0042);

// Vivid anime sky gradient dome
function createSkyDome() {
  const skyGeo = new THREE.SphereGeometry(280, 28, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x0c34a8) },
      midColor: { value: new THREE.Color(0x2874eb) },
      bottomColor: { value: new THREE.Color(0x9bd2ff) },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      varying vec3 vPos;
      void main() {
        float h = clamp(normalize(vPos).y, 0.0, 1.0);
        vec3 col = mix(bottomColor, midColor, smoothstep(0.0, 0.22, h));
        col = mix(col, topColor, smoothstep(0.22, 0.72, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));
}
createSkyDome();

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 600);
camera.position.set(0, 2.0, 36.8);

// Lighting (golden late-afternoon sun + cool sky hemisphere)
const hemi = new THREE.HemisphereLight(0x8ec2ff, 0x3b4d2a, 0.92);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xffe0aa, 2.35);
sun.position.set(-45, 58, 36);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 170;
const sBound = 48;
sun.shadow.camera.left = -sBound;
sun.shadow.camera.right = sBound;
sun.shadow.camera.top = sBound;
sun.shadow.camera.bottom = -sBound;
sun.shadow.bias = -0.0022;
sun.shadow.normalBias = 0.08;
scene.add(sun);

const rimLight = new THREE.DirectionalLight(0x70b8ff, 0.65);
rimLight.position.set(30, 24, -40);
scene.add(rimLight);

// ============================================================
// GAME STATE
// ============================================================
const state = {
  mode: 'loading', // loading | menu | run | roam | paused | gameover
  prevMode: 'run',
  selectedHero: 'naruto',
  score: 0,
  best: Number(localStorage.getItem(BEST_KEY) || 0),
  scrolls: 0,
  lives: 3,
  wave: 1,
  combo: 1,
  comboTimer: 0,
  chakra: 35,
  jutsuActiveTimer: 0,
  invulnTimer: 0,
  speed: 14.0,
  // Runner physics
  lane: 1,
  playerX: 0,
  playerY: ROAD_Y,
  playerVelY: 0,
  isGrounded: true,
  slideTimer: 0,
  runTime: 0,
  spawnTimer: 0.7,
  gateTimer: 0,
  // Roam mode
  roamYaw: Math.PI, // facing -Z toward Hokage Mansion
  roamPitch: 0.25,
  roamPos: new THREE.Vector3(0, ROAD_Y, 34),
  roamFound: 0,
  dragging: false,
  lastPointerX: 0,
  lastPointerY: 0,
  keys: new Set(),
};
menuBestEl.textContent = state.best.toLocaleString();

// Containers
const worldGroup = new THREE.Group();
scene.add(worldGroup);

const runnerGroup = new THREE.Group(); // obstacles, coins, scrolls, track props
scene.add(runnerGroup);

const roamGroup = new THREE.Group(); // free-roam collectibles & NPC Team 7
scene.add(roamGroup);

const playerGroup = new THREE.Group();
scene.add(playerGroup);

const fxGroup = new THREE.Group();
scene.add(fxGroup);

const heroModels = {}; // heroKey -> THREE.Group template
let activeHeroMesh = null;
let jutsuAuraMesh = null;

// Runner pools
let obstacles = [];
let pickups = [];
let trackMarkers = [];
let particles = [];
let roamScrollMeshes = [];

// ============================================================
// ASSET LOADING (REAL BLENDER GLBs!)
// ============================================================
const loader = new GLTFLoader();

function loadGLB(url) {
  return new Promise((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });
}

function enableShadows(root) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

async function initAssets() {
  const tasks = [
    { key: 'world', url: './assets/konoha_world.glb', label: 'Loading Konohagakure 3D Village…' },
    { key: 'naruto', url: HEROES.naruto.file, label: 'Summoning Naruto Uzumaki…' },
    { key: 'sasuke', url: HEROES.sasuke.file, label: 'Summoning Sasuke Uchiha…' },
    { key: 'sakura', url: HEROES.sakura.file, label: 'Summoning Sakura Haruno…' },
    { key: 'kakashi', url: HEROES.kakashi.file, label: 'Summoning Kakashi Hatake…' },
  ];

  for (let i = 0; i < tasks.length; i++) {
    const t = tasks[i];
    loadText.textContent = t.label;
    loadBar.style.width = `${Math.round(((i + 0.3) / tasks.length) * 100)}%`;
    try {
      const gltf = await loadGLB(t.url);
      if (t.key === 'world') {
        enableShadows(gltf.scene);
        // Make clouds bright & unshadowed
        gltf.scene.traverse((o) => {
          if (o.isMesh && o.name.startsWith('Cloud_')) {
            o.castShadow = false;
            o.receiveShadow = false;
            if (o.material) {
              o.material = new THREE.MeshBasicMaterial({ color: 0xf7fbff });
            }
          }
        });
        worldGroup.add(gltf.scene);
      } else {
        const m = gltf.scene;
        enableShadows(m);
        // Make eyes subtly vivid & prevent overly dark shadow creases
        m.traverse((o) => {
          if (o.isMesh && o.material && o.material.name && o.material.name.includes('Eye')) {
            o.castShadow = false;
          }
        });
        heroModels[t.key] = m;
      }
    } catch (err) {
      console.error('Failed loading', t.url, err);
      loadText.textContent = `Error loading ${t.url}. Please refresh.`;
      return;
    }
    loadBar.style.width = `${Math.round(((i + 1) / tasks.length) * 100)}%`;
  }

  // Build subtle Konoha lane guide markers for Runner mode
  buildRunnerMarkers();
  // Build jutsu glow aura mesh
  buildJutsuAura();
  // Select initial hero
  setActiveHero('naruto');

  loadingOverlay.classList.remove('active');
  showMenu();
  audio.startBgm();
}

// ============================================================
// PROCEDURAL PROPS & EFFECTS
// ============================================================
function buildRunnerMarkers() {
  const matLine = new THREE.MeshBasicMaterial({ color: 0xffd268, transparent: true, opacity: 0.45 });
  const matLanternWood = new THREE.MeshStandardMaterial({ color: 0x4a2915, roughness: 0.85 });
  const matLanternGlow = new THREE.MeshBasicMaterial({ color: 0xffca62 });

  for (let i = 0; i < 12; i++) {
    const g = new THREE.Group();
    const z = -22 + i * 5.2;
    // Left & right Konoha path lanterns
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.35, 0.16), matLanternWood);
      post.position.set(side * 3.45, 0.68, 0);
      post.castShadow = true;
      g.add(post);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), matLanternGlow);
      lamp.position.set(side * 3.45, 1.48, 0);
      g.add(lamp);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.22, 4), matLanternWood);
      cap.position.set(side * 3.45, 1.76, 0);
      cap.rotation.y = Math.PI * 0.25;
      g.add(cap);
    }
    // Subtle golden dash lines separating 3 lanes
    for (const lx of [-LANE_WIDTH * 0.5, LANE_WIDTH * 0.5]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1.6), matLine);
      strip.rotation.x = -Math.PI * 0.5;
      strip.position.set(lx, 0.03, 0);
      g.add(strip);
    }
    g.position.set(0, ROAD_Y, z);
    runnerGroup.add(g);
    trackMarkers.push(g);
  }
  runnerGroup.visible = false;
}

function buildJutsuAura() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 18, 14),
    new THREE.MeshBasicMaterial({ color: 0x24d1ff, transparent: true, opacity: 0.78 })
  );
  core.position.set(0, 0.95, -0.95);
  core.name = 'auraCore';
  g.add(core);

  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.09, 10, 28),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })
  );
  ring1.position.set(0, 0.95, -0.95);
  ring1.name = 'auraRing1';
  g.add(ring1);

  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(1.18, 0.06, 10, 28),
    new THREE.MeshBasicMaterial({ color: 0x4de6ff, transparent: true, opacity: 0.75 })
  );
  ring2.position.set(0, 0.95, -0.2);
  ring2.rotation.x = Math.PI * 0.5;
  ring2.name = 'auraRing2';
  g.add(ring2);

  g.visible = false;
  playerGroup.add(g);
  jutsuAuraMesh = g;
}

function setActiveHero(heroKey) {
  state.selectedHero = heroKey;
  if (activeHeroMesh) {
    playerGroup.remove(activeHeroMesh);
    activeHeroMesh = null;
  }
  const template = heroModels[heroKey];
  if (template) {
    activeHeroMesh = template.clone(true);
    activeHeroMesh.position.set(0, 0, 0);
    activeHeroMesh.rotation.set(0, 0, 0);
    playerGroup.add(activeHeroMesh);
  }
  const info = HEROES[heroKey];
  hudJutsuLabel.textContent = info.jutsu;
  if (jutsuAuraMesh) {
    jutsuAuraMesh.getObjectByName('auraCore').material.color.setHex(info.color);
    jutsuAuraMesh.getObjectByName('auraRing2').material.color.setHex(info.color);
  }
  document.querySelectorAll('.hero-card').forEach((btn) => {
    btn.classList.toggle('selected', btn.dataset.hero === heroKey);
  });
}

function spawnParticles(pos, color, count = 12, speed = 5.5) {
  const geo = new THREE.SphereGeometry(0.11, 6, 6);
  const mat = new THREE.MeshBasicMaterial({ color });
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(pos);
    const vel = new THREE.Vector3(
      (Math.random() - 0.5) * speed,
      Math.random() * speed * 0.9 + 1.5,
      (Math.random() - 0.5) * speed
    );
    fxGroup.add(m);
    particles.push({ mesh: m, vel, life: 0.55 + Math.random() * 0.25 });
  }
}

// ============================================================
// OBSTACLE & PICKUP SPAWNER (RUNNER MODE)
// ============================================================
const matCrate = new THREE.MeshStandardMaterial({ color: 0x9b5a28, roughness: 0.85 });
const matCrateTrim = new THREE.MeshStandardMaterial({ color: 0x4b2610, roughness: 0.9 });
const matLog = new THREE.MeshStandardMaterial({ color: 0x7a421d, roughness: 0.9 });
const matBanner = new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: 0.65 });
const matCoin = new THREE.MeshStandardMaterial({ color: 0xffd53b, emissive: 0x8f5d00, metalness: 0.65, roughness: 0.25 });
const matScroll = new THREE.MeshStandardMaterial({ color: 0x20d6ff, emissive: 0x0c5e99, roughness: 0.3, metalness: 0.25 });

function makeObstacleMesh(type) {
  const g = new THREE.Group();
  if (type === 'crate') {
    // Ground wooden training crate — jump over or dodge!
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.25, 1.15), matCrate);
    box.position.y = 0.625;
    box.castShadow = true;
    g.add(box);
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.16, 1.22), matCrateTrim);
    band.position.y = 0.62;
    g.add(band);
  } else if (type === 'log') {
    // Wide low training log — jump over or dodge!
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.85, 10), matLog);
    log.rotation.z = Math.PI * 0.5;
    log.position.y = 0.42;
    log.castShadow = true;
    g.add(log);
  } else if (type === 'banner') {
    // High Konoha banner gate — SLIDE underneath!
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.35, 0.18), matCrateTrim);
      p.position.set(side * 0.85, 1.18, 0);
      p.castShadow = true;
      g.add(p);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.1, 0.22), matBanner);
    bar.position.y = 1.68;
    bar.castShadow = true;
    g.add(bar);
  }
  return g;
}

function makePickupMesh(kind) {
  const g = new THREE.Group();
  if (kind === 'scroll') {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.72, 10), matScroll);
    cyl.rotation.z = Math.PI * 0.3;
    g.add(cyl);
    const cap1 = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), matCoin);
    cap1.position.set(-0.28, 0.20, 0);
    g.add(cap1);
    const cap2 = cap1.clone();
    cap2.position.set(0.28, -0.20, 0);
    g.add(cap2);
  } else {
    // Spinning golden Ryo Coin
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.09, 14), matCoin);
    coin.rotation.x = Math.PI * 0.5;
    g.add(coin);
  }
  return g;
}

function spawnWaveRow() {
  const spawnZ = -22;
  const laneOrder = [0, 1, 2].sort(() => Math.random() - 0.5);
  const obsCount = state.wave >= 3 && Math.random() < 0.45 ? 2 : 1;

  for (let i = 0; i < obsCount; i++) {
    const laneIdx = laneOrder[i];
    const roll = Math.random();
    const type = roll < 0.45 ? 'crate' : roll < 0.78 ? 'log' : 'banner';
    const mesh = makeObstacleMesh(type);
    mesh.position.set(LANES[laneIdx], ROAD_Y, spawnZ);
    runnerGroup.add(mesh);
    obstacles.push({ mesh, lane: laneIdx, type, hit: false });
  }

  // Spawn coins or chakra scroll on the guaranteed open lane!
  const freeLane = laneOrder[obsCount];
  if (Math.random() < 0.26) {
    const m = makePickupMesh('scroll');
    m.position.set(LANES[freeLane], ROAD_Y + 0.95, spawnZ);
    runnerGroup.add(m);
    pickups.push({ mesh: m, kind: 'scroll', collected: false });
  } else {
    for (let c = 0; c < 3; c++) {
      const m = makePickupMesh('coin');
      m.position.set(LANES[freeLane], ROAD_Y + 0.75, spawnZ - c * 1.45);
      runnerGroup.add(m);
      pickups.push({ mesh: m, kind: 'coin', collected: false });
    }
  }
}

function clearRunnerEntities() {
  obstacles.forEach((o) => runnerGroup.remove(o.mesh));
  pickups.forEach((p) => runnerGroup.remove(p.mesh));
  obstacles = [];
  pickups = [];
}

// ============================================================
// FREE-ROAM VILLAGE SETUP
// ============================================================
function setupRoamWorld() {
  roamGroup.clear();
  roamScrollMeshes = [];

  // Place the other 3 Team 7 members standing together on Konoha avenue!
  const npcSpots = [
    { key: 'sakura', x: -2.0, z: 30.8, ry: 0.25 },
    { key: 'naruto', x: -0.6, z: 30.2, ry: 0.12 },
    { key: 'sasuke', x: 0.9, z: 30.2, ry: -0.15 },
    { key: 'kakashi', x: 2.2, z: 29.5, ry: -0.2 },
  ];
  for (const s of npcSpots) {
    if (s.key === state.selectedHero) continue;
    const t = heroModels[s.key];
    if (!t) continue;
    const npc = t.clone(true);
    npc.position.set(s.x, ROAD_Y, s.z);
    npc.rotation.y = s.ry;
    roamGroup.add(npc);
  }

  // 8 hidden glowing Chakra Scrolls across iconic Konoha spots!
  const spots = [
    [0, -24.5],     // In front of Hokage Mansion!
    [15.5, 13.0],   // Near Blue Dome Tower
    [-16.5, 19.0],  // Near Green Dome Tower
    [-6.2, 22.0],   // Near Orange Tower
    [29.5, 4.0],    // Red Pagoda
    [-34.0, 2.0],   // Left Pagoda
    [0, 12.0],      // Mid Main Avenue
    [-18.0, -14.0], // Near cliff forest edge
  ];
  spots.forEach(([x, z]) => {
    const m = makePickupMesh('scroll');
    m.scale.setScalar(1.35);
    m.position.set(x, ROAD_Y + 1.15, z);
    roamGroup.add(m);
    roamScrollMeshes.push({ mesh: m, basePos: new THREE.Vector3(x, ROAD_Y + 1.15, z), found: false });
  });
}

// ============================================================
// UI / MODE TRANSITIONS
// ============================================================
function updateHud() {
  hudLives.textContent = state.mode === 'roam' ? '🍃 EXPLORE' : '❤️'.repeat(Math.max(0, state.lives)) + '🖤'.repeat(Math.max(0, 3 - state.lives));
  hudScore.textContent = Math.floor(state.score).toLocaleString();
  hudScrolls.textContent = state.scrolls;
  hudModeTag.textContent = state.mode === 'roam' ? 'KONOHA VILLAGE' : `WAVE ${state.wave}`;

  const pct = Math.min(100, Math.round(state.chakra));
  hudChakraFill.style.width = `${pct}%`;
  hudChakraFill.classList.toggle('ready', state.chakra >= 100 || state.jutsuActiveTimer > 0);

  if (state.combo >= 2 && state.mode === 'run') {
    hudCombo.textContent = `x${state.combo} COMBO`;
    hudCombo.classList.remove('hidden');
  } else {
    hudCombo.classList.add('hidden');
  }
}

function showMenu() {
  state.mode = 'menu';
  clearRunnerEntities();
  runnerGroup.visible = false;
  roamGroup.visible = false;
  hud.classList.add('hidden');
  pauseOverlay.classList.remove('active');
  gameoverOverlay.classList.remove('active');
  menuOverlay.classList.add('active');
  menuBestEl.textContent = state.best.toLocaleString();

  // Stage hero proudly facing camera with Hokage Mansion + 4 Hokage Faces behind!
  playerGroup.position.set(0, ROAD_Y, 31.8);
  playerGroup.rotation.set(0, 0, 0);
  if (activeHeroMesh) {
    activeHeroMesh.position.set(0, 0, 0);
    activeHeroMesh.rotation.set(0, 0, 0);
    activeHeroMesh.scale.set(1, 1, 1);
  }
  if (jutsuAuraMesh) jutsuAuraMesh.visible = false;
  camera.position.set(0, 1.95, 36.4);
  camera.lookAt(0, 1.45, 22);
}

function startRunMode() {
  audio.unlock();
  clearRunnerEntities();
  state.mode = 'run';
  state.score = 0;
  state.scrolls = 0;
  state.lives = 3;
  state.wave = 1;
  state.combo = 1;
  state.comboTimer = 0;
  state.chakra = 45;
  state.jutsuActiveTimer = 0;
  state.invulnTimer = 0;
  state.speed = 14.0 * HEROES[state.selectedHero].speedBonus;
  state.lane = 1;
  state.playerX = 0;
  state.playerY = ROAD_Y;
  state.playerVelY = 0;
  state.isGrounded = true;
  state.slideTimer = 0;
  state.spawnTimer = 0.55;

  menuOverlay.classList.remove('active');
  pauseOverlay.classList.remove('active');
  gameoverOverlay.classList.remove('active');
  roamBanner.classList.add('hidden');
  hud.classList.remove('hidden');
  runnerGroup.visible = true;
  roamGroup.visible = false;

  playerGroup.position.set(0, ROAD_Y, 28.0);
  playerGroup.rotation.set(0, Math.PI, 0); // face -Z toward Hokage Mansion & Rock!
  if (activeHeroMesh) activeHeroMesh.scale.set(1, 1, 1);
  updateHud();
}

function startRoamMode() {
  audio.unlock();
  clearRunnerEntities();
  state.mode = 'roam';
  state.roamPos.set(0, ROAD_Y, 34.5);
  state.roamYaw = 0; // faces -Z when forward key pressed
  state.roamPitch = 0.22;
  state.roamFound = 0;
  roamScrollsEl.textContent = '0';
  setupRoamWorld();

  menuOverlay.classList.remove('active');
  pauseOverlay.classList.remove('active');
  gameoverOverlay.classList.remove('active');
  hud.classList.remove('hidden');
  roamBanner.classList.remove('hidden');
  runnerGroup.visible = false;
  roamGroup.visible = true;
  if (jutsuAuraMesh) jutsuAuraMesh.visible = false;
  if (activeHeroMesh) {
    activeHeroMesh.scale.set(1, 1, 1);
    activeHeroMesh.position.set(0, 0, 0);
    activeHeroMesh.rotation.set(0, 0, 0);
  }
  updateHud();
}

function togglePause() {
  if (state.mode === 'run' || state.mode === 'roam') {
    state.prevMode = state.mode;
    state.mode = 'paused';
    pauseOverlay.classList.add('active');
  } else if (state.mode === 'paused') {
    state.mode = state.prevMode;
    pauseOverlay.classList.remove('active');
  }
}

function triggerGameOver() {
  state.mode = 'gameover';
  const finalScore = Math.floor(state.score);
  const isNew = finalScore > state.best;
  if (isNew) {
    state.best = finalScore;
    localStorage.setItem(BEST_KEY, String(state.best));
  }
  goScore.textContent = finalScore.toLocaleString();
  goBest.textContent = state.best.toLocaleString();
  goScrolls.textContent = state.scrolls;
  goWave.textContent = state.wave;
  goNewBest.classList.toggle('hidden', !isNew);
  hud.classList.add('hidden');
  gameoverOverlay.classList.add('active');
}

// ============================================================
// PLAYER ACTIONS
// ============================================================
function moveLane(dir) {
  if (state.mode !== 'run') return;
  const next = Math.max(0, Math.min(2, state.lane + dir));
  if (next !== state.lane) {
    state.lane = next;
    audio.playLane();
  }
}

function doJump() {
  if (state.mode === 'run' && state.isGrounded) {
    state.isGrounded = false;
    state.playerVelY = 12.2;
    state.slideTimer = 0;
    audio.playJump();
    spawnParticles(new THREE.Vector3(state.playerX, ROAD_Y + 0.1, 28), 0xffefc1, 6, 3.0);
  } else if (state.mode === 'roam' && state.isGrounded) {
    state.isGrounded = false;
    state.playerVelY = 9.5;
    audio.playJump();
  }
}

function doSlide() {
  if (state.mode !== 'run') return;
  state.slideTimer = 0.62;
  if (!state.isGrounded) state.playerVelY = Math.min(state.playerVelY, -14.0);
  audio.playSlide();
}

function doJutsu() {
  if (state.mode !== 'run') return;
  if (state.chakra < 100 || state.jutsuActiveTimer > 0) return;
  state.chakra = 0;
  state.jutsuActiveTimer = 3.2;
  audio.playJutsu();
  const h = HEROES[state.selectedHero];
  jutsuBanner.textContent = `${h.jutsu}!`;
  jutsuBanner.style.textShadow = `0 0 28px ${h.glow}, 0 4px 12px rgba(0,0,0,0.8)`;
  jutsuBanner.classList.remove('hidden');
  // Restart animation cleanly
  jutsuBanner.style.animation = 'none';
  void jutsuBanner.offsetWidth;
  jutsuBanner.style.animation = '';
  spawnParticles(new THREE.Vector3(state.playerX, state.playerY + 1.0, 27.2), h.color, 22, 8.5);
  updateHud();
}

// ============================================================
// INPUT HANDLING (KEYBOARD + TOUCH + MOUSE)
// ============================================================
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  state.keys.add(k);
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();

  if (state.mode === 'run') {
    if (k === 'a' || k === 'arrowleft') moveLane(-1);
    else if (k === 'd' || k === 'arrowright') moveLane(1);
    else if (k === ' ' || k === 'w' || k === 'arrowup') doJump();
    else if (k === 's' || k === 'arrowdown') doSlide();
    else if (k === 'e' || k === 'shift') doJutsu();
  } else if (state.mode === 'roam') {
    if (k === ' ') doJump();
  }
  if (k === 'p' || k === 'escape') togglePause();
  if (k === 'm') audio.toggleMute();
});

window.addEventListener('keyup', (e) => state.keys.delete(e.key.toLowerCase()));

// Mouse drag camera look in Free-Roam + Swipe in Runner
let touchStartX = 0, touchStartY = 0;
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  touchStartX = e.clientX;
  touchStartY = e.clientY;
  state.dragging = true;
  state.lastPointerX = e.clientX;
  state.lastPointerY = e.clientY;
});
window.addEventListener('pointermove', (e) => {
  if (!state.dragging || state.mode !== 'roam') return;
  const dx = e.clientX - state.lastPointerX;
  const dy = e.clientY - state.lastPointerY;
  state.lastPointerX = e.clientX;
  state.lastPointerY = e.clientY;
  state.roamYaw -= dx * 0.0065;
  state.roamPitch = Math.max(-0.08, Math.min(0.68, state.roamPitch + dy * 0.0045));
});
window.addEventListener('pointerup', (e) => {
  if (state.mode === 'run' && state.dragging) {
    const dx = e.clientX - touchStartX;
    const dy = e.clientY - touchStartY;
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy)) {
      moveLane(dx > 0 ? 1 : -1);
    } else if (Math.abs(dy) > 36) {
      if (dy < 0) doJump();
      else doSlide();
    }
  }
  state.dragging = false;
});

// UI Button Bindings
document.querySelectorAll('.hero-card').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    audio.playLane();
    setActiveHero(btn.dataset.hero);
  });
});
document.getElementById('btn-play-run').addEventListener('click', startRunMode);
document.getElementById('btn-play-roam').addEventListener('click', startRoamMode);
document.getElementById('btn-menu-audio').addEventListener('click', () => audio.toggleMute());
document.getElementById('btn-hud-audio').addEventListener('click', () => audio.toggleMute());
document.getElementById('btn-hud-pause').addEventListener('click', togglePause);
document.getElementById('btn-hud-menu').addEventListener('click', showMenu);
document.getElementById('btn-resume').addEventListener('click', togglePause);
document.getElementById('btn-pause-menu').addEventListener('click', showMenu);
document.getElementById('btn-retry').addEventListener('click', startRunMode);
document.getElementById('btn-go-menu').addEventListener('click', showMenu);

document.getElementById('t-left').addEventListener('pointerdown', (e) => { e.stopPropagation(); moveLane(-1); });
document.getElementById('t-right').addEventListener('pointerdown', (e) => { e.stopPropagation(); moveLane(1); });
document.getElementById('t-jump').addEventListener('pointerdown', (e) => { e.stopPropagation(); doJump(); });
document.getElementById('t-slide').addEventListener('pointerdown', (e) => { e.stopPropagation(); doSlide(); });
document.getElementById('t-jutsu').addEventListener('pointerdown', (e) => { e.stopPropagation(); doJutsu(); });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ============================================================
// MAIN UPDATE LOOP
// ============================================================
const clock = new THREE.Clock();

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.vel.y -= 14.0 * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    const s = Math.max(0.01, p.life * 1.4);
    p.mesh.scale.setScalar(s);
    if (p.life <= 0) {
      fxGroup.remove(p.mesh);
      particles.splice(i, 1);
    }
  }
}

function updateMenu(dt, t) {
  if (activeHeroMesh) {
    // Gentle proud idle breathing & slight turntable showcase sway
    activeHeroMesh.position.y = Math.sin(t * 2.2) * 0.03;
    playerGroup.rotation.y = Math.sin(t * 0.7) * 0.36;
  }
  camera.position.set(Math.sin(t * 0.25) * 0.5, 1.65 + Math.sin(t * 0.4) * 0.06, 36.6);
  camera.lookAt(0, 0.95, 22);
}

function updateRun(dt, t) {
  state.runTime += dt;
  const hero = HEROES[state.selectedHero];
  const waveNew = 1 + Math.floor(state.score / 550);
  if (waveNew !== state.wave) {
    state.wave = waveNew;
    spawnParticles(new THREE.Vector3(state.playerX, ROAD_Y + 1.5, 27), 0xffcf40, 14, 6.0);
  }
  const targetSpeed = (14.5 + (state.wave - 1) * 2.2) * hero.speedBonus * (state.jutsuActiveTimer > 0 ? 1.45 : 1.0);
  state.speed = THREE.MathUtils.lerp(state.speed, Math.min(34, targetSpeed), dt * 3.5);

  // Score & passive chakra regen
  state.score += state.speed * dt * (0.9 + state.combo * 0.12);
  if (state.jutsuActiveTimer <= 0) {
    state.chakra = Math.min(100, state.chakra + dt * 4.5 * hero.chakraGain);
  } else {
    state.jutsuActiveTimer -= dt;
    if (state.jutsuActiveTimer <= 0) jutsuAuraMesh.visible = false;
  }
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 1;
  }
  if (state.invulnTimer > 0) state.invulnTimer -= dt;

  // Smooth horizontal lane interpolation
  const targetX = LANES[state.lane];
  const prevX = state.playerX;
  state.playerX = THREE.MathUtils.lerp(state.playerX, targetX, Math.min(1, dt * 14));
  const lean = (prevX - state.playerX) * 0.85;

  // Jump / gravity
  if (!state.isGrounded) {
    state.playerVelY -= 32.0 * dt;
    state.playerY += state.playerVelY * dt;
    if (state.playerY <= ROAD_Y) {
      state.playerY = ROAD_Y;
      state.playerVelY = 0;
      state.isGrounded = true;
    }
  }
  if (state.slideTimer > 0) state.slideTimer -= dt;

  // Update player transform & procedural running animation!
  playerGroup.position.set(state.playerX, state.playerY, 28.0);
  playerGroup.rotation.set(0, Math.PI, 0);

  if (activeHeroMesh) {
    const bob = state.isGrounded && state.slideTimer <= 0 ? Math.abs(Math.sin(t * state.speed * 0.95)) * 0.16 : 0;
    activeHeroMesh.position.y = bob;
    activeHeroMesh.rotation.z = THREE.MathUtils.clamp(lean, -0.28, 0.28);
    if (state.slideTimer > 0) {
      activeHeroMesh.scale.set(1.12, 0.52, 1.12);
      activeHeroMesh.rotation.x = 0.55;
    } else if (!state.isGrounded) {
      activeHeroMesh.scale.set(1, 1, 1);
      activeHeroMesh.rotation.x = -0.18;
    } else {
      activeHeroMesh.scale.set(1, 1, 1);
      activeHeroMesh.rotation.x = -0.14; // athletic forward sprint lean!
    }
    // Flash gently when invulnerable
    activeHeroMesh.visible = state.invulnTimer <= 0 || Math.floor(t * 16) % 2 === 0;
  }

  // Jutsu spinning aura FX
  if (jutsuAuraMesh) {
    jutsuAuraMesh.visible = state.jutsuActiveTimer > 0;
    if (jutsuAuraMesh.visible) {
      const r1 = jutsuAuraMesh.getObjectByName('auraRing1');
      const r2 = jutsuAuraMesh.getObjectByName('auraRing2');
      r1.rotation.z += dt * 12;
      r1.rotation.x += dt * 6;
      r2.rotation.z -= dt * 14;
      const pulse = 0.95 + Math.sin(t * 28) * 0.14;
      jutsuAuraMesh.scale.setScalar(pulse);
    }
  }

  // Scroll avenue lanterns & lane guides toward camera (+Z)
  for (const m of trackMarkers) {
    m.position.z += state.speed * dt;
    if (m.position.z > 40) m.position.z -= 12 * 5.2;
  }

  // Spawn obstacles & pickups
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    spawnWaveRow();
    state.spawnTimer = Math.max(0.68, 1.48 - state.wave * 0.085);
  }

  // Update obstacles & collision
  const isSliding = state.slideTimer > 0;
  const playerTop = state.playerY + (isSliding ? 0.72 : 1.55);
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    o.mesh.position.z += state.speed * dt;
    if (!o.hit) {
      const dz = Math.abs(o.mesh.position.z - 28.0);
      const dx = Math.abs(o.mesh.position.x - state.playerX);
      if (dz < 0.85 && dx < 0.95) {
        let hit = true;
        if ((o.type === 'crate' || o.type === 'log') && state.playerY > ROAD_Y + 0.92) hit = false;
        if (o.type === 'banner' && playerTop < ROAD_Y + 1.05) hit = false;
        if (hit) {
          o.hit = true;
          if (state.jutsuActiveTimer > 0) {
            // Smash obstacle with Jutsu!
            spawnParticles(o.mesh.position.clone().add(new THREE.Vector3(0, 0.7, 0)), hero.color, 18, 8.0);
            state.score += 120 * state.combo;
            state.combo = Math.min(8, state.combo + 1);
            state.comboTimer = 3.0;
            audio.playScroll();
            runnerGroup.remove(o.mesh);
            obstacles.splice(i, 1);
            continue;
          } else if (state.invulnTimer <= 0) {
            state.lives -= 1;
            state.invulnTimer = 1.6;
            state.combo = 1;
            audio.playHit();
            spawnParticles(new THREE.Vector3(state.playerX, state.playerY + 0.8, 28), 0xff4b4b, 14, 6.0);
            if (state.lives <= 0) {
              triggerGameOver();
              return;
            }
          }
        }
      }
    }
    if (o.mesh.position.z > 40) {
      runnerGroup.remove(o.mesh);
      obstacles.splice(i, 1);
    }
  }

  // Update pickups
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.mesh.position.z += state.speed * dt;
    p.mesh.rotation.y += dt * 3.5;
    if (!p.collected) {
      const dist = p.mesh.position.distanceTo(new THREE.Vector3(state.playerX, state.playerY + 0.85, 28.0));
      if (dist < (state.jutsuActiveTimer > 0 ? 2.4 : 1.35)) {
        p.collected = true;
        if (p.kind === 'scroll') {
          state.scrolls += 1;
          state.score += 100 * state.combo;
          state.chakra = Math.min(100, state.chakra + 28 * hero.chakraGain);
          state.combo = Math.min(8, state.combo + 1);
          state.comboTimer = 3.5;
          audio.playScroll();
          spawnParticles(p.mesh.position, 0x24d1ff, 12, 5.5);
        } else {
          state.score += 25 * state.combo;
          state.chakra = Math.min(100, state.chakra + 5 * hero.chakraGain);
          audio.playCoin();
          spawnParticles(p.mesh.position, 0xffd53b, 6, 3.8);
        }
        runnerGroup.remove(p.mesh);
        pickups.splice(i, 1);
        continue;
      }
    }
    if (p.mesh.position.z > 40) {
      runnerGroup.remove(p.mesh);
      pickups.splice(i, 1);
    }
  }

  // Dynamic chase camera framing hero + Konoha Mansion + Hokage Rock ahead!
  const camTargetX = state.playerX * 0.52;
  camera.position.x = THREE.MathUtils.lerp(camera.position.x, camTargetX, dt * 6);
  camera.position.y = THREE.MathUtils.lerp(camera.position.y, 3.4 + (state.playerY - ROAD_Y) * 0.35, dt * 6);
  camera.position.z = 34.4;
  camera.lookAt(state.playerX * 0.35, 2.05, 8.0);
  updateHud();
}

function updateRoam(dt, t) {
  const speed = state.keys.has('shift') ? 13.5 : 8.2;
  let fwd = 0, right = 0;
  if (state.keys.has('w') || state.keys.has('arrowup')) fwd += 1;
  if (state.keys.has('s') || state.keys.has('arrowdown')) fwd -= 1;
  if (state.keys.has('d') || state.keys.has('arrowright')) right += 1;
  if (state.keys.has('a') || state.keys.has('arrowleft')) right -= 1;

  const moving = fwd !== 0 || right !== 0;
  if (moving) {
    const forwardVec = new THREE.Vector3(-Math.sin(state.roamYaw), 0, -Math.cos(state.roamYaw));
    const rightVec = new THREE.Vector3(Math.cos(state.roamYaw), 0, -Math.sin(state.roamYaw));
    const moveDir = new THREE.Vector3()
      .addScaledVector(forwardVec, fwd)
      .addScaledVector(rightVec, right)
      .normalize();
    state.roamPos.addScaledVector(moveDir, speed * dt);
    // Clamp gently inside village & mountain base bounds
    state.roamPos.x = THREE.MathUtils.clamp(state.roamPos.x, -68, 68);
    state.roamPos.z = THREE.MathUtils.clamp(state.roamPos.z, -27, 46);
    playerGroup.rotation.y = Math.atan2(moveDir.x, moveDir.z);
  }

  // Jump in free roam
  if (!state.isGrounded) {
    state.playerVelY -= 26 * dt;
    state.roamPos.y += state.playerVelY * dt;
    if (state.roamPos.y <= ROAD_Y) {
      state.roamPos.y = ROAD_Y;
      state.playerVelY = 0;
      state.isGrounded = true;
    }
  }
  playerGroup.position.copy(state.roamPos);
  if (activeHeroMesh) {
    activeHeroMesh.position.y = moving && state.isGrounded ? Math.abs(Math.sin(t * 11)) * 0.12 : 0;
    activeHeroMesh.rotation.x = moving ? 0.08 : 0;
  }

  // Check hidden scrolls in Konoha Village!
  for (const s of roamScrollMeshes) {
    if (s.found) continue;
    s.mesh.rotation.y += dt * 2.2;
    s.mesh.position.y = s.basePos.y + Math.sin(t * 3 + s.basePos.x) * 0.22;
    if (s.mesh.position.distanceTo(state.roamPos.clone().add(new THREE.Vector3(0, 1, 0))) < 2.2) {
      s.found = true;
      s.mesh.visible = false;
      state.roamFound += 1;
      state.scrolls += 1;
      state.score += 250;
      roamScrollsEl.textContent = String(state.roamFound);
      audio.playScroll();
      spawnParticles(s.mesh.position, 0x24d1ff, 18, 6.5);
    }
  }

  // Orbiting third-person camera
  const dist = 7.4;
  const cx = state.roamPos.x + Math.sin(state.roamYaw) * Math.cos(state.roamPitch) * dist;
  const cy = state.roamPos.y + 1.8 + Math.sin(state.roamPitch) * dist;
  const cz = state.roamPos.z + Math.cos(state.roamYaw) * Math.cos(state.roamPitch) * dist;
  camera.position.lerp(new THREE.Vector3(cx, cy, cz), Math.min(1, dt * 10));
  camera.lookAt(state.roamPos.x, state.roamPos.y + 1.4, state.roamPos.z);
  updateHud();
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.elapsedTime;

  updateParticles(dt);
  if (state.mode === 'menu') updateMenu(dt, t);
  else if (state.mode === 'run') updateRun(dt, t);
  else if (state.mode === 'roam') updateRoam(dt, t);

  renderer.render(scene, camera);
}

animate();
initAssets();
