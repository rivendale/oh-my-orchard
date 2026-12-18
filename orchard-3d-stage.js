/**
 * Oh! My Orchard! 2.0 — Living 3D Orchard Diorama & Character Turntable (Three.js + Meshy GLBs)
 * Zero-CDN local ES modules (./vendor/three/) — strict CSP default-src 'self' compliant.
 *
 * Visual & craft invariants (opengame-assets + opengame-lighting + opengame-look):
 *  - Reads ./assets/models/manifest.json first so missing GLBs never trigger browser 404s.
 *  - Auto-grades every imported Meshy PBR material (clamps metalness <= 0.12, roughness >= 0.68)
 *    so hand-painted clay/wood figurines and trees never look chrome or wet plastic.
 *  - Normalizes every model's Y origin to feet/base (minY = 0) and scales to targetHeightM.
 *  - Warm 3-point storybook lighting + seasonal atmosphere palettes so characters never silhouette.
 *  - Graceful fallback: if WebGL is unavailable, init() returns false and 2.5D art stays active.
 */
import * as THREE from './vendor/three/three.module.js';
import { GLTFLoader } from './vendor/three/GLTFLoader.js';
import { mergeGeometries } from './vendor/three/BufferGeometryUtils.js';

const EXPOSURE = 1;
const SAMPLE_COUNT = 120;
const LAST_TIER = 3;
const LOWER_RATIOS = [1.5, 1.25, 1, 0.85, 0.75];
const MIN_RATIO = LOWER_RATIOS.at(-1);

// Below 1 is for DPR 1 displays only: a 200% display at 0.75 renders 37.5% of native, and at ratio 1 it already
// held ~48 fps on Iris Xe (laptop on #41).
export function ratioFloor(dpr) {
  return dpr >= 1.5 ? 1 : MIN_RATIO;
}
const PARTICLE_CAP = 400;

export function tierSettings(tier) {
  return {
    post: tier === 0,
    shadow: tier < 2 ? 2048 : 1024,
    particles: tier < LAST_TIER ? PARTICLE_CAP : PARTICLE_CAP / 2,
  };
}

function medianFrameTime(samples) {
  const sorted = samples.slice(0, SAMPLE_COUNT).sort((a, b) => a - b);
  const mid = SAMPLE_COUNT / 2;
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function slowShare(samples) {
  const window = samples.slice(0, SAMPLE_COUNT);
  return window.filter(ms => ms > 20).length / window.length;
}

// A median cannot see a shortfall until half the frames are late, so the last tier also steps the
// ratio when more than 10% of frames run past 20 ms (laptop, Iris Xe at 200%: stalled at DPR 1.25).
// The tiers above it step on a late share over 25%, high enough that a loading hitch can't cost a fast
// machine its post-processing; and a DPR 1 display (see ratioFloor) may render down to 0.75 (rc10: Iris Xe at 1920x1080 ran
// the result screen at 42 fps with 40% late and a 16.7 ms median; 0.75 ran it at 55).
function slowAtLastTier(median, slow) {
  return median > 17.5 || slow > 0.1;
}

export function nextQuality(tier, ratio, median, slow = 0, floor = MIN_RATIO) {
  if (tier < LAST_TIER) {
    if (median > 20 || slow > 0.25) tier++;
  } else if (slowAtLastTier(median, slow)) {
    ratio = LOWER_RATIOS.find(step => step < ratio && step >= floor) ?? ratio;
  }
  return {tier, ratio};
}

export function nextTier(tier, samples, override) {
  if (override === 'high') return 0;
  if (override === 'low') return LAST_TIER;
  if (samples.length < SAMPLE_COUNT) return tier;
  return nextQuality(tier, 1, medianFrameTime(samples)).tier;
}

const SHADOW_NORMAL_BIAS = 0.018;
const SHADOW_RADIUS = 2;
const SHADOW_CAMERA = { left: -4.8, right: 7.4, bottom: -4, top: 8.2, near: 6, far: 20 };
const CONTACT = { size: 128, diameter: 1.14, lift: 0.004, ink: 'rgba(39,22,12,0.62)', fade: 'rgba(39,22,12,0)' };
const FARMER = { x: -3.35, z: 1.85, clearance: 0.4 };
const BED = { count: 16, initial: 12, rimBands: 1, radius: 0.46, height: 0.04, segments: 40, bands: 6, rim: 0.035, edge: 0.012, border: 0x8e603b };
const SOIL = { size: 256, seed: 7363, loam: '#895435', ridge: '#b67849', trough: '#653a28',
  rows: 6, width: 7, bend: 36, grains: 7000, fleck: 3, light: '#e8c99a30', dark: '#50281145' };
const STAKE = { width: 0.06, height: 0.23, depth: 0.04, back: -0.36, wood: 0xbc8249 };
const SCATTER = { seed: 363, cap: 360, attempts: 12, clearance: 0.2, halfWidth: 6, back: -2.2, front: 3.4,
  grassEnd: 286, flowerEnd: 344, minScale: 0.7, scaleRange: 0.6 };
// Conservative world bounds including the rotated barn and the full Bézier control hull + half stroke.
const BARN = { left: -6.1, right: -2.6, back: -5.3, front: -1.8 };
const LANE = { back: -3.8, front: -1.25 };
const GRASS = [0xcacaca, 0xffffff, 0xaaaaaa];
const GRASS_TINT = 0x92bb50;
const FROST = 0xd4eaf1;
const FLOWERS = [0xfffdf0, 0xffd34e, 0xff90b4];
const STONES = [0x908475, 0xbab0a0];
const PLANTS = { size: 64, grassWidth: 0.18, grassHeight: 0.14, flowerWidth: 0.12, flowerHeight: 0.19,
  alpha: 0.42, blades: [[16, 3, 18], [32, 26, 2], [46, 62, 13]], bladeWidth: 6,
  stem: '#69913e', stemWidth: 5, petals: 5, center: 18, petalOffset: 11, petalRadius: 8, white: '#ffffff', pollen: '#efa333' };
const ROCK = { radius: 0.09, flatten: 0.58 };
const WIND = { translationColumn: 3, speed: 1.6, amplitude: 0.16, frequency: 1.3 };
const HALF = 0.5;
const TURN = Math.PI * 2;
const GROUND_ROTATION = -Math.PI / 2;
const LCG = { multiplier: 1664525, increment: 1013904223, modulus: 4294967296 };

const SEASON_THEMES = {
  spring: {
    skyTop: '#65b9ed',
    skyMid: '#e6f4dc',
    skyBot: '#f8efd4',
    hills: '#a5bfaa', treeline: '#658e79',
    particle: 'petal', tint: 0xf7c6d4, speed: 0.44, size: 0.064,
    grassA: '#6fa44c',
    grassB: '#86ba5b',
    path: '#c9a875',
    hemiSky: 0xfff7e2,
    hemiGround: 0xad8953,
    hemiInt: 0.7, envInt: 0.62,
    keyColor: 0xffd49c,
    keyInt: 2.15,
  },
  summer: {
    skyTop: '#459ee7',
    skyMid: '#d5f0ff',
    skyBot: '#f9f1d0',
    hills: '#8bb8ba', treeline: '#477f72',
    particle: 'pollen', tint: 0xffeb8d, speed: 0.13, size: 0.034,
    grassA: '#5f9c3f',
    grassB: '#7ab64d',
    path: '#d2b27c',
    hemiSky: 0xeaf6ff,
    hemiGround: 0x9d874a,
    hemiInt: 0.73, envInt: 0.58,
    keyColor: 0xffdfa9,
    keyInt: 2.35,
  },
  autumn: {
    skyTop: '#b88e82',
    skyMid: '#f2d7b0',
    skyBot: '#f7e0be',
    hills: '#cc9174', treeline: '#995e43',
    particle: 'leaf', tint: 0xf68227, speed: 0.63, size: 0.105,
    grassA: '#9d8942',
    grassB: '#b99c4a',
    path: '#b88f5c',
    hemiSky: 0xffe4be,
    hemiGround: 0xb87c49,
    hemiInt: 0.65, envInt: 0.66,
    keyColor: 0xffcd85,
    keyInt: 2.2,
  },
  winter: {
    skyTop: '#7eacd8',
    skyMid: '#dce9f4',
    skyBot: '#eff4f8',
    hills: '#a2b7d1', treeline: '#687f99',
    particle: 'snow', tint: 0xffffff, speed: 0.55, size: 0.053,
    grassA: '#cfdce3',
    grassB: '#e4edf2',
    path: '#b4a595',
    hemiSky: 0xe4f1ff,
    hemiGround: 0x8ea3b8,
    hemiInt: 0.82, envInt: 0.55,
    keyColor: 0xffe3c6,
    keyInt: 2.05,
  },
};

export function seasonPalette(id) {
  const theme = Object.hasOwn(SEASON_THEMES, id) ? SEASON_THEMES[id] : SEASON_THEMES.spring;
  return { ...theme, fog: parseInt(theme.skyBot.slice(1), 16) };
}

// Shared model cache across Orchard3DDiorama & Character3DTurntable so each GLB downloads once.
let manifestPromise = null;
const glbCache = new Map();
const sharedLoader = new GLTFLoader();

async function getModelManifest() {
  if (!manifestPromise) {
    manifestPromise = fetch('./assets/models/manifest.json')
      .then((r) => (r.ok ? r.json() : { models: {} }))
      .catch(() => ({ models: {} }));
  }
  return manifestPromise;
}

export function gradeMeshyMaterials(root, { maxMetalness = 0.12, minRoughness = 0.68 } = {}) {
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (typeof m.metalness === 'number') m.metalness = Math.min(m.metalness, maxMetalness);
      if (typeof m.roughness === 'number') m.roughness = Math.max(m.roughness, minRoughness);
      if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
      m.needsUpdate = true;
    }
  });
}

export function normalizeOriginAndHeight(root, targetHeightM = 1.2) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  if (size.y > 0.0001) {
    const scale = targetHeightM / size.y;
    root.scale.multiplyScalar(scale);
    root.updateMatrixWorld(true);
    box.setFromObject(root);
    box.getCenter(center);
  }
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= box.min.y;
  return root;
}

async function loadSharedGlb(relPath, targetHeightM) {
  const manifest = await getModelManifest();
  if (!manifest.models || !manifest.models[relPath]) return null;
  const key = `${relPath}@${targetHeightM}`;
  if (!glbCache.has(key)) {
    const p = sharedLoader
      .loadAsync(`./assets/models/${relPath}`)
      .then((gltf) => {
        const wrapper = new THREE.Group();
        const inner = gltf.scene;
        gradeMeshyMaterials(inner);
        normalizeOriginAndHeight(inner, targetHeightM);
        wrapper.add(inner);
        return wrapper;
      })
      .catch(() => null);
    glbCache.set(key, p);
  }
  const master = await glbCache.get(key);
  return master ? master.clone(true) : null;
}

// A feathered stroke for light breaking through clouds or pooling in hollows.
function wash(ctx, x, y, w, h, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, h);
  const brush = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  brush.addColorStop(0, color);
  brush.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = brush;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function makePaintedMeadowTexture(theme) {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.scale(2, 2); // Keep lane and scatter in the original 512-unit coordinates.
  const random = seededRandom(873);
  const winter = theme.particle === 'snow';
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, theme.hills);
  grad.addColorStop(0.14, theme.grassB);
  grad.addColorStop(1, theme.grassA);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Sweeping slopes in the distance, broken patches of light nearer the beds.
  const sun = winter ? '#fffaf0' : '#ffe67e';
  const shade = winter ? '#648cc0' : '#185e63';
  for (let i = 0; i < 5; i++) {
    const band = ctx.createLinearGradient(0, 100, 0, 150);
    const color = i % 2 ? shade : sun;
    band.addColorStop(0, color + '29');
    band.addColorStop(1, color + '00');
    ctx.fillStyle = band;
    ctx.beginPath();
    ctx.moveTo(0, 160);
    for (let x = 0; x <= 512; x += 2) {
      ctx.lineTo(x, 12 + i * 26 + 14 * Math.sin(x / 52 + i * 2) + 5 * Math.cos(x / 18 + i));
    }
    ctx.lineTo(512, 160);
    ctx.fill();
  }
  for (let i = 0; i < 90; i++) {
    const x = random() * 512, y = random() * 480;
    const light = random() < 0.55 ? sun : shade;
    wash(ctx, x, y, 32 + random() * 64, 14 + random() * 38, light + '47');
    for (let j = 0; j < 12; j++) {
      wash(ctx, x + random() * 88 - 44, y + random() * 40 - 20,
        4 + random() * 14, 2 + random() * 8, light + '33');
    }
  }
  if (!winter) {
    for (let i = 0; i < 1600; i++) {
      const x = random() * 512, y = random() * 450;
      ctx.fillStyle = i % 9 === 0 ? '#ffedaf96' : i % 2 ? '#fffbbc2b' : '#355b4138';
      for (let j = 0; j < 3; j++) {
        ctx.beginPath();
        ctx.ellipse(x + random() * 5, y + random() * 4, 0.9, 0.65, j, 0, TURN);
        ctx.fill();
      }
    }
  }

  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-20, 175);
  ctx.bezierCurveTo(150, 140, 320, 215, 530, 170);
  for (const [width, color] of [[44, '#936842'], [42, theme.path], [36, '#ffdb9740'], [24, '#ffecbd38']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  for (let i = 0; i < 260; i++) {
    const t = random(), u = 1 - t;
    const cubic = (a, b, c, d) => a * u ** 3 + 3 * b * u * u * t + 3 * c * u * t * t + d * t ** 3;
    const x = cubic(-20, 150, 320, 530);
    const y = cubic(175, 140, 215, 170) + (i % 2 ? 1 : -1) * (16 + random() * 4);
    ctx.fillStyle = i % 3 ? '#80543180' : '#fff0bfaa';
    ctx.beginPath();
    ctx.ellipse(x, y, 0.6 + random() * 1.4, 0.9, random(), 0, TURN);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Only the narrow strip above the hills changes. Keep the sun and valley fixed
// while the cloud banks drift, without another scene draw or a full sky upload.
function paintClouds(ctx, theme, offset) {
  const g = ctx.createLinearGradient(0, 0, 0, 180);
  g.addColorStop(0, theme.skyTop);
  g.addColorStop(0.76, theme.skyMid);
  g.addColorStop(1, theme.skyBot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 2048, 180);
  const random = seededRandom(367);
  for (const [x, y, scale] of [[50, 72, 1.1], [374, 93, 0.5], [687, 58, 0.84],
    [1000, 86, 0.48], [1260, 78, 1.15], [1880, 54, 0.78]]) {
    ctx.save();
    ctx.translate(x + offset * scale, y);
    ctx.scale(scale, scale);
    wash(ctx, 0, -6, 200, 25, '#fff9e7bc');
    // Each puff catches a thin cream rim above a cooler belly.
    for (let i = -4; i <= 4; i++) {
      const r = (54 - 9 * Math.abs(i)) * (0.54 + random() * 0.76);
      const puff = ctx.createLinearGradient(0, -r, 0, 9);
      puff.addColorStop(0, '#fff6d9');
      puff.addColorStop(0.34, '#ffefdacc');
      puff.addColorStop(0.88, theme.skyTop + '98');
      puff.addColorStop(1, theme.skyMid + '55');
      ctx.fillStyle = puff;
      ctx.beginPath();
      ctx.ellipse(i * 35, (9 - r) / 2, 23 + r * 0.56, (9 + r) / 2, 0, 0, TURN);
      ctx.fill();
    }
    wash(ctx, 0, 6, 184, 13, theme.skyMid + '8a');
    ctx.restore();
  }
  wash(ctx, 1590, 64, 290, 160, '#ffd68c');
  wash(ctx, 1590, 64, 102, 94, '#fff3ae');
  const sun = ctx.createRadialGradient(1590, 64, 23, 1590, 64, 45);
  sun.addColorStop(0, '#ffffff');
  sun.addColorStop(0.45, '#ffffed');
  sun.addColorStop(1, '#fff4bd00');
  ctx.fillStyle = sun;
  ctx.fillRect(1545, 19, 90, 90);
}

function makeSkyTexture(theme) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1024;
  const ctx = c.getContext('2d');
  const random = seededRandom(367);
  paintClouds(ctx, theme, 0);

  // Both cameras look down. Stack two hazy ridges and a closer wooded slope
  // above row 199, fading each ridge into the horizon colour at its foot.
  for (let layer = 0; layer < 3; layer++) {
    const near = layer === 2;
    const ridge = x => 132 + layer * 28 + 12 * Math.sin(x / 124 + layer * 2)
      + 6 * Math.cos(x / 47 + layer);
    const slope = ctx.createLinearGradient(0, 114 + layer * 26, 0, near ? 342 : 182 + layer * 48);
    slope.addColorStop(0, near ? theme.treeline : theme.hills);
    slope.addColorStop(1, theme.skyBot);
    ctx.fillStyle = slope;
    ctx.globalAlpha = layer === 0 ? 0.64 : 1;
    ctx.beginPath();
    ctx.moveTo(0, c.height);
    for (let x = 0; x <= c.width; x += 4) ctx.lineTo(x, ridge(x));
    ctx.lineTo(c.width, c.height);
    ctx.fill();
    if (!near) continue;
    for (let x = -10; x < c.width + 15; x += 7) {
      const y = ridge(x);
      const h = 12 + random() * 31;
      ctx.beginPath();
      if (random() < 0.36) {
        for (let j = 0; j < 3; j++) {
          const tip = y - h + j * h * 0.28;
          ctx.moveTo(x, tip);
          ctx.lineTo(x + 5 + j * 2, tip + h / 2);
          ctx.lineTo(x - 5 - j * 2, tip + h / 2);
        }
      } else {
        ctx.ellipse(x, y, 8 + random() * 7, h * 0.58, 0, 0, TURN);
      }
      ctx.fill();
    }
  }
  for (let x = 0; x < c.width; x += 240) {
    wash(ctx, x, 210 + random() * 40, 260, 46, theme.skyBot + '39');
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

function makeValleyEnvironment(renderer) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, c.height);
  gradient.addColorStop(0, '#89bbec');
  gradient.addColorStop(0.46, '#ffedcb');
  gradient.addColorStop(0.58, '#bca965');
  gradient.addColorStop(1, '#795539');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, c.width, c.height);
  wash(ctx, 155, 38, 44, 30, '#fffce2');
  const source = new THREE.CanvasTexture(c);
  source.colorSpace = THREE.SRGBColorSpace;
  const generator = new THREE.PMREMGenerator(renderer);
  try {
    return generator.fromEquirectangular(source);
  } finally {
    generator.dispose();
    source.dispose();
  }
}

// A unit at depth d projects to height * projectionY / (2 * d) CSS pixels.
export function particleSizeLimit(height, projectionY) {
  return 12 * 2 / (height * projectionY);
}

// One draw call. Instance translations seed independent billboard trajectories.
function makeParticles(time) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      time, speed: {value: 0}, size: {value: 0}, tint: {value: new THREE.Color()},
      shape: {value: 0}, sizeLimit: {value: 0},
    },
    vertexShader: `
      uniform float time, speed, size, sizeLimit;
      uniform int shape;
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        vec3 center = instanceMatrix[3].xyz;
        float seed = center.x * 11.0 + center.z;
        float phase = seed + time * (1.1 + 0.5 * sin(seed));
        center.y = mod(center.y - time * speed * (1.0 + 0.25 * cos(seed)), 4.5);
        center.x += 0.45 * sin(phase * 0.7) + 0.2 * sin(time);
        vec4 view = modelViewMatrix * vec4(center, 1.0);
        float c = cos(phase), s = sin(phase);
        float diameter = min(size, -view.z * sizeLimit);
        vec2 offset = position.xy * diameter;
        if (shape == 1 || shape == 2) offset.x *= 0.72 + 0.28 * sin(phase * 1.6);
        view.xy += mat2(c, s, -s, c) * offset;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform int shape;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv;
        float edge = length(p);
        if (shape == 1) edge = length(p * vec2(1.45 + 0.45 * p.y, 1.0));
        if (shape == 2) edge = abs(p.x) * 1.5 + p.y * p.y;
        float alpha = 0.82 * (1.0 - smoothstep(0.68, 1.0, edge));
        vec3 color = tint * (shape == 2 && p.x < 0.0 ? 0.7 : 1.0);
        if (shape == 1) {
          color *= mix(vec3(0.92, 0.65, 0.74), vec3(1.0), smoothstep(0.0, 0.8, edge));
        }
        gl_FragColor = vec4(color, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(), material, PARTICLE_CAP);
  const random = seededRandom(367);
  // The initial front row is farther from the lens than the expanded one.
  // Drift only changes x and y, so the entire fall stays behind both rows.
  const front = slotToWorld(BED.initial - 1).z - BED.radius;
  const back = -5;
  const transform = new THREE.Matrix4();
  for (let i = 0; i < PARTICLE_CAP; i++) {
    mesh.setMatrixAt(i, transform.makeTranslation(random() * 14 - 7, random() * 4.5, back + random() * (front - back)));
  }
  mesh.frustumCulled = false;
  return mesh;
}

function dressParticles(mesh, theme) {
  const u = mesh.material.uniforms;
  u.tint.value.setHex(theme.tint);
  u.speed.value = theme.speed;
  u.size.value = theme.size;
  u.shape.value = theme.particle === 'petal' ? 1 : theme.particle === 'leaf' ? 2 : 0;
}

function buildSplitRailFence() {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8d633d, roughness: 0.88, metalness: 0.0 });
  const postGeo = new THREE.CylinderGeometry(0.055, 0.068, 0.72, 6);
  const railGeo = new THREE.BoxGeometry(1.55, 0.065, 0.06);
  for (let i = -5; i <= 5; i++) {
    const post = new THREE.Mesh(postGeo, woodMat);
    post.position.set(i * 1.45, 0.34, -2.55);
    post.castShadow = true;
    group.add(post);
    if (i < 5) {
      for (const ry of [0.24, 0.48]) {
        const rail = new THREE.Mesh(railGeo, woodMat);
        rail.position.set(i * 1.45 + 0.725, ry, -2.55);
        rail.castShadow = true;
        group.add(rail);
      }
    }
  }
  return group;
}

function createTreeSpriteFallback(fruitId) {
  const tex = new THREE.TextureLoader().load(`./assets/trees/${fruitId}.png`);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(1.35, 1.35, 1);
  sp.position.y = 0.68;
  const g = new THREE.Group();
  g.add(sp);
  return g;
}

const CAMERA_PRESETS = {
  meadow: { pos: [0, 3.65, 7.35], look: [0, 0.72, -0.35] },
  closeup: { pos: [-2.25, 2.35, 5.15], look: [-1.95, 0.78, 0.45] },
};

function slotToWorld(slot, expanded = false) {
  const cols = 4;
  const r = Math.floor(slot / cols);
  const c = slot % cols;
  const x = (c - 1.5) * 1.48 + (r % 2 === 1 ? 0.14 : -0.06);
  const zStart = expanded ? -1.45 : -1.05;
  const zStep = expanded ? 1.15 : 1.32;
  const z = zStart + r * zStep;
  return { x, z };
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * LCG.multiplier + LCG.increment) % LCG.modulus;
    return state / LCG.modulus;
  };
}

export function scatterMeadow(seed = SCATTER.seed, count = SCATTER.cap) {
  const random = seededRandom(seed);
  const beds = [false, true].flatMap(expanded =>
    Array.from({ length: BED.count }, (_, slot) => slotToWorld(slot, expanded)));
  const points = [];
  const limit = Math.min(SCATTER.cap, Math.floor(count));
  for (let attempt = 0; attempt < limit * SCATTER.attempts && points.length < limit; attempt++) {
    const x = (random() - HALF) * SCATTER.halfWidth / HALF;
    const z = SCATTER.back + random() * (SCATTER.front - SCATTER.back);
    if (x >= BARN.left && x <= BARN.right && z >= BARN.back && z <= BARN.front) continue;
    if (z >= LANE.back && z <= LANE.front) continue;
    if (Math.hypot(x - FARMER.x, z - FARMER.z) < FARMER.clearance) continue;
    if (beds.some(b => Math.hypot(x - b.x, z - b.z) <= BED.radius + SCATTER.clearance)) continue;
    const kind = points.length < SCATTER.grassEnd ? 'grass' : points.length < SCATTER.flowerEnd ? 'flower' : 'stone';
    points.push({ kind, x, z, yaw: random() * TURN, scale: SCATTER.minScale + random() * SCATTER.scaleRange, shade: random() });
  }
  return points;
}

function paintedTexture(size, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function paintContact(ctx, size) {
  const r = size * HALF;
  const gradient = ctx.createRadialGradient(r, r, 0, r, r, r);
  gradient.addColorStop(0, CONTACT.ink);
  gradient.addColorStop(1, CONTACT.fade);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
}

function paintSoil(ctx, size) {
  const random = seededRandom(SOIL.seed);
  ctx.fillStyle = SOIL.loam;
  ctx.fillRect(0, 0, size, size);
  ctx.lineWidth = SOIL.width;
  for (let row = 0; row < SOIL.rows; row++) {
    const y = (row + 0.25 + random() * 0.3) * size / SOIL.rows;
    const bend = random() * SOIL.bend;
    for (const [offset, color] of [[0, SOIL.trough], [SOIL.width, SOIL.ridge]]) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, y + offset);
      ctx.quadraticCurveTo(size * HALF, y + offset + bend, size, y + offset);
      ctx.stroke();
    }
  }
  for (let i = 0; i < SOIL.grains; i++) {
    ctx.fillStyle = random() < HALF ? SOIL.dark : SOIL.light;
    ctx.fillRect(random() * size, random() * size, SOIL.fleck, SOIL.fleck);
  }
  // Break up the furrows with clumps of earth and a sunlit lip.
  for (let i = 0; i < 150; i++) {
    const x = random() * size, y = random() * size;
    const r = 2 + random() * 6;
    ctx.fillStyle = '#4a261577';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.7, x, 0, TURN);
    ctx.fill();
    ctx.fillStyle = '#f1bc7888';
    ctx.fillRect(x, y - r * 0.5, r, r * 0.5);
  }
  // RingGeometry maps the circular bed onto the inscribed circle of the canvas.
  const mid = size / 2;
  const bevel = ctx.createRadialGradient(mid, mid, 0, mid, mid, mid);
  bevel.addColorStop(0, '#ffd18a21');
  bevel.addColorStop(0.76, '#ffd18a00');
  bevel.addColorStop(0.93, '#56291052');
  bevel.addColorStop(1, '#ffca7e80');
  ctx.fillStyle = bevel;
  ctx.fillRect(0, 0, size, size);
}

function bedSurface(inner, outer, bands) {
  const geo = new THREE.RingGeometry(inner, outer, BED.segments, bands);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const radius = Math.hypot(pos.getX(i), pos.getY(i));
    const top = BED.radius - BED.rim;
    const slope = radius / top;
    const height = radius > top
      ? BED.edge * (BED.radius - radius) / BED.rim
      : BED.height - (BED.height - BED.edge) * slope * slope;
    pos.setZ(i, height);
  }
  geo.rotateX(GROUND_ROTATION);
  geo.computeVertexNormals();
  return geo;
}

function paintPlant(ctx, size, flower) {
  const mid = size * HALF;
  ctx.fillStyle = PLANTS.white;
  if (!flower) {
    for (const [base, tip, height] of PLANTS.blades) {
      ctx.beginPath();
      ctx.moveTo(base - PLANTS.bladeWidth, size);
      ctx.lineTo(tip, height);
      ctx.lineTo(base + PLANTS.bladeWidth, size);
      ctx.fill();
    }
    return;
  }
  ctx.fillStyle = PLANTS.stem;
  ctx.fillRect(mid - PLANTS.stemWidth * HALF, PLANTS.center, PLANTS.stemWidth, size);
  function dot(x, y, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, PLANTS.petalRadius, 0, TURN);
    ctx.fill();
  }
  for (let i = 0; i < PLANTS.petals; i++) {
    const angle = TURN * i / PLANTS.petals;
    dot(mid + Math.cos(angle) * PLANTS.petalOffset, PLANTS.center + Math.sin(angle) * PLANTS.petalOffset, PLANTS.white);
  }
  dot(mid, PLANTS.center, PLANTS.pollen);
}

function crossedPlanes(width, height) {
  const a = new THREE.PlaneGeometry(width, height).translate(0, height * HALF, 0);
  const b = a.clone().rotateY(GROUND_ROTATION);
  const merged = mergeGeometries([a, b]);
  a.dispose();
  b.dispose();
  return merged;
}

function addWind(material, time) {
  material.onBeforeCompile = shader => {
    shader.uniforms.meadowTime = time;
    shader.vertexShader = `uniform float meadowTime;
      ${shader.vertexShader}`.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      transformed.x += position.y * ${WIND.amplitude} *
        sin(meadowTime * ${WIND.speed} + instanceMatrix[${WIND.translationColumn}].x * ${WIND.frequency} + instanceMatrix[${WIND.translationColumn}].z);
    `);
  };
}

export class Orchard3DDiorama {
  constructor(canvas) {
    this.canvas = canvas;
    this.ready = false;
    this.enabled = true;
    this.cameraPreset = 'meadow';
    this.seasonId = 'spring';
    this.tier = 0;
    this.frameTimes = [];
    this.slowWindows = 0;
    this.lastFrame = null;
    this.activeCharId = null;
    this.activeCharMesh = null;
    this.barnMesh = null;
    this.farmStandMesh = null;
    this.farmStandVisible = false;
    this.plotEntries = new Map(); // slot -> { groveId, fruitId, mesh, soilRing, hazardRing, bornAt }
    this.structMeshes = new Map(); // sid -> mesh
    this.nextCloudFrame = 0;
    this.reducedMotion = globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)');
    this.tiltUntil = 0;
    this.celebrateUntil = 0;
    this.stormShakeUntil = 0;
    this.rafId = null;
    this.syncSeq = 0;
  }

  init() {
    if (!this.enabled || !this.canvas) return false;
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'default',
      });
    } catch {
      return false;
    }

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = EXPOSURE;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.quality = new URLSearchParams(window.location.search).get('quality');
    this.tier = nextTier(0, [], this.quality);
    const settings = tierSettings(this.tier);
    this._createScene(settings);
    this.onPageHide = event => {
      if (!event.persisted) this.dispose();
    };
    window.addEventListener('pagehide', this.onPageHide);

    this.clock = new THREE.Clock();
    this.ready = true;
    this.resize();
    // The canvas changes size when the start modal closes and the HUD reflows, not only on window resize.
    if (typeof ResizeObserver === 'function') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas);
    }
    this._loadLandmarkBarn();
    if (settings.post) this._loadPost();
    this._loop();
    return true;
  }

  _createScene(settings) {
    this.scene = new THREE.Scene();
    const theme = seasonPalette('spring');
    this.scene.background = makeSkyTexture(theme);
    if (this.tier < LAST_TIER && this.renderer?.isWebGLRenderer && this.renderer.extensions.has('EXT_color_buffer_float')) {
      this.envRT = makeValleyEnvironment(this.renderer);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = theme.envInt;
    }
    // View-space depth in meadow view: barn through 13.12 m, ridge at
    // 15.3–15.5 m. Keep the landmarks clear and feather only the ridge.
    this.scene.fog = new THREE.Fog(theme.fog, 13.3, 22);

    this.camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 65);
    this.targetCamPos = new THREE.Vector3(...CAMERA_PRESETS.meadow.pos);
    this.targetCamLook = new THREE.Vector3(...CAMERA_PRESETS.meadow.look);
    this.currentCamLook = this.targetCamLook.clone();
    this.camera.position.copy(this.targetCamPos);
    this.camera.lookAt(this.currentCamLook);

    // Low amber key, cool fill and backlight along the farmer’s silhouette.
    this.hemi = new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, theme.hemiInt);
    this.key = new THREE.DirectionalLight(theme.keyColor, theme.keyInt);
    this.key.position.set(6.8, 6.5, 5.2);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(settings.shadow, settings.shadow);
    Object.assign(this.key.shadow.camera, SHADOW_CAMERA);
    this.key.shadow.camera.updateProjectionMatrix();
    this.key.shadow.normalBias = SHADOW_NORMAL_BIAS;
    this.key.shadow.radius = SHADOW_RADIUS;

    this.fill = new THREE.DirectionalLight(0xb8d8ff, 0.4);
    this.fill.position.set(-5.0, 3.2, 2.0);
    const rim = new THREE.DirectionalLight(0xffdfa8, 0.78);
    rim.position.set(-2, 3, -7);
    this.scene.add(rim);
    this.scene.add(this.hemi, this.key, this.fill);

    // Ground meadow + gentle backdrop hills + fence
    // The ground runs far past the sides of every camera's view (a narrow phone canvas widens the FOV), so its side
    // edges never show as a diagonal line against the sky; the back ridge stays where it was and meets the sky. The
    // painted texture keeps its 24 m footprint around the orchard, and its edge colours carry on to either side.
    const GROUND_W = 96;
    const groundGeo = new THREE.PlaneGeometry(GROUND_W, 16, 80, 14);
    const pos = groundGeo.attributes.position;
    const uv = groundGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      // Flat playable orchard basin; gently rising scenic hills behind the fence
      const hill = y > 3.2 ? Math.pow((y - 3.2) * 0.16, 1.45) + Math.sin(x * 0.45) * 0.22 : 0;
      pos.setZ(i, hill);
      uv.setX(i, (x + 12) / 24);
    }
    groundGeo.computeVertexNormals();
    this.meadowMat = new THREE.MeshStandardMaterial({
      map: makePaintedMeadowTexture(theme),
      roughness: 0.92,
      metalness: 0.0,
    });
    this.ground = new THREE.Mesh(groundGeo, this.meadowMat);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    this.fence = buildSplitRailFence();
    this.scene.add(this.fence);

    // Shared plot beds and seasonal meadow instances.
    this.plotsGroup = new THREE.Group();
    this.structsGroup = new THREE.Group();
    this.scene.add(this.plotsGroup, this.structsGroup);
    this._createDressing();
  }

  _slotToWorld(slot, expanded) {
    return slotToWorld(slot, expanded);
  }

  _createDressing() {
    this.resources = new Set();
    const own = resource => {
      this.resources.add(resource);
      return resource;
    };
    const contactGeo = own(new THREE.PlaneGeometry(CONTACT.diameter, CONTACT.diameter).rotateX(GROUND_ROTATION));
    const contactMat = own(new THREE.MeshBasicMaterial({
      map: own(paintedTexture(CONTACT.size, paintContact)), transparent: true, depthWrite: false,
    }));
    this.farmerContact = new THREE.Mesh(contactGeo, contactMat);
    this.farmerContact.visible = false;
    this.scene.add(this.farmerContact);

    const top = BED.radius - BED.rim;
    const bedGeo = own(bedSurface(0, top, BED.bands));
    const bedMat = own(new THREE.MeshStandardMaterial({ map: own(paintedTexture(SOIL.size, paintSoil)) }));
    const rimGeo = own(bedSurface(top, BED.radius, BED.rimBands));
    const rimMat = own(new THREE.MeshStandardMaterial({ color: BED.border }));
    const stakeGeo = own(new THREE.BoxGeometry(STAKE.width, STAKE.height, STAKE.depth));
    const stakeMat = own(new THREE.MeshStandardMaterial({ color: STAKE.wood }));
    this.soilPads = Array.from({ length: BED.count }, () => {
      const pad = new THREE.Mesh(bedGeo, bedMat);
      pad.receiveShadow = true;
      pad.visible = false;
      pad.stake = new THREE.Mesh(stakeGeo, stakeMat);
      pad.stake.position.set(0, STAKE.height * HALF, STAKE.back);
      pad.stake.castShadow = true;
      pad.contact = new THREE.Mesh(contactGeo, contactMat);
      pad.contact.position.y = BED.height + CONTACT.lift;
      pad.contact.visible = false;
      pad.add(new THREE.Mesh(rimGeo, rimMat), pad.stake, pad.contact);
      this.plotsGroup.add(pad);
      return pad;
    });

    this.windTime = { value: 0 };
    this.motes = own(makeParticles(this.windTime));
    own(this.motes.geometry);
    own(this.motes.material);
    dressParticles(this.motes, seasonPalette(this.seasonId));
    this.motes.count = tierSettings(this.tier).particles;
    this.scene.add(this.motes);

    this.batches = {};
    const points = scatterMeadow();
    const transform = new THREE.Object3D();
    const color = new THREE.Color();
    for (const [kind, palette] of Object.entries({ grass: GRASS, flower: FLOWERS, stone: STONES })) {
      const instances = points.filter(p => p.kind === kind);
      let geometry, material;
      if (kind === 'stone') {
        geometry = new THREE.DodecahedronGeometry(ROCK.radius).scale(1, ROCK.flatten, 1);
        material = new THREE.MeshStandardMaterial();
      } else {
        const flower = kind === 'flower';
        geometry = crossedPlanes(PLANTS[kind + 'Width'], PLANTS[kind + 'Height']);
        material = new THREE.MeshStandardMaterial({
          map: own(paintedTexture(PLANTS.size, (ctx, size) => paintPlant(ctx, size, flower))),
          alphaTest: PLANTS.alpha, side: THREE.DoubleSide,
        });
        if (!flower) {
          material.color.setHex(GRASS_TINT);
          addWind(material, this.windTime);
        }
      }
      const mesh = own(new THREE.InstancedMesh(own(geometry), own(material), instances.length));
      instances.forEach(({ x, z, yaw, scale, shade }, index) => {
        transform.position.set(x, 0, z);
        transform.rotation.y = yaw;
        transform.scale.setScalar(scale);
        transform.updateMatrix();
        mesh.setMatrixAt(index, transform.matrix);
        mesh.setColorAt(index, color.setHex(palette[Math.floor(shade * palette.length)]));
      });
      mesh.receiveShadow = true;
      this.batches[kind] = mesh;
      this.scene.add(mesh);
    }
  }

  dispose() {
    if (!this.ready) return;
    this.ready = false;
    this.syncSeq++;
    if (this.rafId) window.cancelAnimationFrame(this.rafId);
    if (this.onPageHide) window.removeEventListener('pagehide', this.onPageHide);
    this.resizeObserver?.disconnect();
    for (const slot of this.plotEntries.keys()) this._removePlot(slot);
    this.scene.background.dispose();
    this.scene.environment = null;
    this.envRT?.dispose();
    this.envRT = null;
    this.cloudStrip?.dispose();
    this.cloudStrip = null;
    this.meadowMat.map?.dispose();
    this.meadowMat.dispose();
    this.post?.dispose();
    this.ground?.geometry.dispose();
    this.key.shadow.dispose();
    // Cached GLB clones share their resources with the character turntable.
    this.fence?.traverse(obj => {
      if (obj.isMesh) {
        this.resources.add(obj.geometry);
        this.resources.add(obj.material);
      }
    });
    for (const resource of this.resources) resource.dispose();
    this.resources.clear();
    this.renderer?.dispose();
  }

  async _loadLandmarkBarn() {
    const barn = await loadSharedGlb('structures/orchard-barn.glb', 2.45);
    if (!barn || !this.ready) return;
    barn.position.set(-4.35, 0.08, -3.55);
    barn.rotation.y = 0.34;
    this.barnMesh = barn;
    this.scene.add(barn);
  }

  setSeason(seasonId) {
    if (!this.ready) return;
    if (!this.enabled) {
      this.pendingSeason = seasonId;
      return;
    }
    if (seasonId === this.seasonId) return;
    this.seasonId = seasonId;
    const t = seasonPalette(seasonId);
    this.scene.background.dispose();
    this.scene.background = makeSkyTexture(t);
    this.nextCloudFrame = 0;
    const winter = seasonId === 'winter';
    this.batches.flower.visible = !winter;
    this.batches.grass.material.color.setHex(winter ? FROST : GRASS_TINT);
    this.scene.fog.color.setHex(t.fog);
    this.hemi.color.setHex(t.hemiSky);
    this.hemi.groundColor.setHex(t.hemiGround);
    this.hemi.intensity = t.hemiInt;
    this.key.color.setHex(t.keyColor);
    this.key.intensity = t.keyInt;
    this.scene.environmentIntensity = t.envInt;
    dressParticles(this.motes, t);
    if (this.meadowMat.map) this.meadowMat.map.dispose();
    this.meadowMat.map = makePaintedMeadowTexture(t);
    this.meadowMat.needsUpdate = true;
  }

  setCameraPreset(preset) {
    this.cameraPreset = preset === 'closeup' ? 'closeup' : 'meadow';
    const p = CAMERA_PRESETS[this.cameraPreset];
    this.targetCamPos.set(...p.pos);
    this.targetCamLook.set(...p.look);
    // Once the vertical FOV is capped, aim farther left on portrait canvases.
    if (this.cameraPreset === 'closeup' && this.camera.aspect < 1) {
      this.targetCamLook.x -= (1 - this.camera.aspect) * 4;
    }
  }

  toggleCameraPreset() {
    this.setCameraPreset(this.cameraPreset === 'meadow' ? 'closeup' : 'meadow');
    return this.cameraPreset;
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    this.lastFrame = null;
    if (this.ready && this.enabled) {
      if (this.pendingSeason !== undefined) {
        this.setSeason(this.pendingSeason);
        this.pendingSeason = undefined;
      }
      if (this.tier === 0 && !this.post && !this.loadingPost) this._loadPost();
    }
    if (this.canvas) this.canvas.style.opacity = this.enabled ? '1' : '0';
    if (this.enabled && this.ready && !this.rafId) {
      this.clock.getDelta();
      this._loop();
    }
  }

  triggerCelebrate(sec = 1.4) {
    if (!this.clock) return;
    this.celebrateUntil = this.clock.getElapsedTime() + sec;
  }

  triggerTilt() {
    if (!this.clock) return;
    this.celebrateUntil = 0;
    this.tiltUntil = this.clock.getElapsedTime() + 0.8;
  }

  triggerStormShake(sec = 0.9) {
    if (!this.clock || this.reducedMotion?.matches) return;
    this.stormShakeUntil = this.clock.getElapsedTime() + sec;
  }

  // Borrow the meadow without replacing strategy trees, camera choice or farmer.
  sproutPlot(update) {
    if (!this.ready) return null;
    const { enabled, cameraPreset } = this;
    const group = new THREE.Group();
    // Anchor interactive models at the same screen coordinates as their touch targets.
    const ray = new THREE.Raycaster();
    const lawn = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const point = new THREE.Vector3();
    this.scene.add(group);
    this.setEnabled(true);
    const season = this.seasonId;
    this.setSeason('spring');
    const visibility = new Map();
    const hideStrategy = () => {
      for (const object of [this.plotsGroup, this.structsGroup, this.activeCharMesh, this.farmerContact]) {
        if (!object) continue;
        if (!visibility.has(object)) visibility.set(object, object.visible);
        object.visible = false;
      }
    };
    hideStrategy();
    this.setCameraPreset('meadow');
    this.resize();
    this.updateSprouts = t => {
      hideStrategy();
      update(t);
    };
    return {
      group, load: loadSharedGlb,
      place: (model, x, y, pixels) => {
        const camera = this.camera;
        camera.updateMatrixWorld();
        ray.setFromCamera({ x: 2*x-1, y: 1-2*y }, camera);
        if (!ray.ray.intersectPlane(lawn, model.position)) return;
        const depth = -point.copy(model.position).applyMatrix4(camera.matrixWorldInverse).z;
        model.scale.setScalar(2 * depth * Math.tan(camera.fov * Math.PI / 360) * pixels / this.canvas.clientHeight);
      },
      close: () => {
        this.updateSprouts = null;
        this.scene.remove(group);
        for (const [object, visible] of visibility) object.visible = visible;
        this.setSeason(season);
        this.setCameraPreset(cameraPreset);
        this.setEnabled(enabled);
        this.resize();
      },
    };
  }

  _removePlot(slot) {
    const entry = this.plotEntries.get(slot);
    this.plotsGroup.remove(entry.group);
    // The tree is a shared GLB clone. Only the ring belongs to this plot.
    entry.hazardRing.geometry.dispose();
    entry.hazardRing.material.dispose();
    this.plotEntries.delete(slot);
  }

  async syncState({ charId, groves, structures, endless, threatenedIds, expanded, lastPlantedId }) {
    if (!this.ready) return;
    const seq = ++this.syncSeq;
    this.expanded = Boolean(expanded);

    // 1. Sync soil pad layout
    const visibleSlots = expanded ? BED.count : BED.initial;
    const nextSlotMap = new Map();
    for (const g of groves || []) {
      if (g.slot < visibleSlots && !nextSlotMap.has(g.slot)) nextSlotMap.set(g.slot, g);
    }
    for (let s = 0; s < BED.count; s++) {
      const p = this._slotToWorld(s, expanded);
      this.soilPads[s].visible = s < visibleSlots;
      this.soilPads[s].position.set(p.x, 0, p.z);
      this.soilPads[s].stake.visible = !nextSlotMap.has(s);
      this.soilPads[s].contact.visible = nextSlotMap.has(s);
    }

    // 2. Sync active player farmer Meshy 3D figurine (front-left hero spot!)
    if (charId && charId !== this.activeCharId) {
      const fig = await loadSharedGlb(`characters/${charId}.glb`, 1.38);
      if (seq !== this.syncSeq) return;
      if (this.activeCharMesh) this.scene.remove(this.activeCharMesh);
      this.activeCharMesh = null;
      this.activeCharId = charId;
      this.farmerContact.visible = Boolean(fig);
      if (fig) {
        fig.position.set(FARMER.x, 0, FARMER.z);
        fig.rotation.y = 0.56;
        this.farmerContact.position.set(fig.position.x, CONTACT.lift, fig.position.z);
        this.activeCharMesh = fig;
        this.scene.add(fig);
      }
    }

    // 3. Sync planted fruit trees across meadow plots
    // Remove cleared/swapped plots
    for (const [slot, entry] of [...this.plotEntries.entries()]) {
      const cur = nextSlotMap.get(slot);
      if (!cur || cur.fruitId !== entry.fruitId || cur.id !== entry.groveId) {
        this._removePlot(slot);
      }
    }

    // Add or update planted plots
    const now = this.clock.getElapsedTime();
    for (const [slot, g] of nextSlotMap.entries()) {
      const pos = this._slotToWorld(slot, expanded);
      let entry = this.plotEntries.get(slot);
      if (!entry) {
        const group = new THREE.Group();
        group.position.set(pos.x, 0, pos.z);
        const treeModel = (await loadSharedGlb(`trees/${g.fruitId}.glb`, 1.52)) || createTreeSpriteFallback(g.fruitId);
        if (seq !== this.syncSeq) return;
        treeModel.rotation.y = ((slot * 1.13) % 0.7) - 0.35;
        treeModel.position.y = BED.height;
        group.add(treeModel);

        // Subtle storm hazard ring around base
        const ringGeo = new THREE.RingGeometry(0.52, 0.66, 24);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xd93829, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
        const hazardRing = new THREE.Mesh(ringGeo, ringMat);
        hazardRing.rotation.x = -Math.PI / 2;
        hazardRing.position.y = 0.03;
        hazardRing.visible = false;
        group.add(hazardRing);

        this.plotsGroup.add(group);
        entry = {
          groveId: g.id,
          fruitId: g.fruitId,
          group,
          treeModel,
          hazardRing,
          bornAt: g.id === lastPlantedId ? now : now - 5,
        };
        this.plotEntries.set(slot, entry);
      }
      entry.group.position.set(pos.x, 0, pos.z);
      entry.hazardRing.visible = Boolean(threatenedIds?.has(g.id));
    }

    // 4. Sync built Orchard Structures along the scenic right meadow edge
    const structSpots = {
      'cider-press': { pos: [3.6, 0, -1.65], rot: -0.45, h: 1.38 },
      'weather-vane': { pos: [2.45, 0, -2.25], rot: -0.25, h: 1.65 },
      scarecrow: { pos: [3.85, 0, 0.1], rot: -0.62, h: 1.48 },
    };
    const ownedSet = new Set(structures || []);
    for (const [sid, mesh] of [...this.structMeshes.entries()]) {
      if (!ownedSet.has(sid)) {
        this.structsGroup.remove(mesh);
        this.structMeshes.delete(sid);
      }
    }
    for (const sid of ownedSet) {
      if (this.structMeshes.has(sid)) continue;
      const spot = structSpots[sid];
      if (!spot) continue;
      const m = await loadSharedGlb(`structures/${sid}.glb`, spot.h);
      if (seq !== this.syncSeq) return;
      if (m) {
        m.position.set(...spot.pos);
        m.rotation.y = spot.rot;
        this.structsGroup.add(m);
        this.structMeshes.set(sid, m);
      }
    }

    // 5. Sync Endless Roadside Farm Stand front-right!
    this.farmStandVisible = Boolean(endless);
    if (this.farmStandVisible && !this.farmStandMesh) {
      const stand = await loadSharedGlb('structures/farm-stand.glb', 1.65);
      if (seq !== this.syncSeq) return;
      if (stand) {
        stand.position.set(3.55, 0, 1.85);
        stand.rotation.y = -0.58;
        this.farmStandMesh = stand;
        this.structsGroup.add(stand);
      }
    }
    if (this.farmStandMesh) {
      this.farmStandMesh.visible = this.farmStandVisible;
    }
  }

  /** Price tags are DOM elements (crisp text, screen readers): in 3D mode each sits under its own tree. */
  attachTagLayer(layerEl) {
    this.tagLayer = layerEl || null;
  }

  _placeTags() {
    if (!this.tagLayer) return;
    const tags = this.tagLayer.querySelectorAll('.tree-tag[data-slot]');
    if (!tags.length) return;
    // Read every rectangle first, then write, so a frame costs one layout.
    const cr = this.canvas.getBoundingClientRect();
    const v = this._tagVec || (this._tagVec = new THREE.Vector3());
    const out = [];
    // Widths are read while a tag is in each state: full (with the fruit name) and compact (number and price).
    const full = this._tagFullWidth || (this._tagFullWidth = new WeakMap());
    const small = this._tagSmallWidth || (this._tagSmallWidth = new WeakMap());
    for (const tag of tags) {
      const slot = Number(tag.dataset.slot);
      const entry = this.plotEntries && this.plotEntries.get(slot);
      const p = entry ? entry.group.position : this._slotToWorld(slot, this.expanded);
      v.set(p.x, 0.02, p.z + 0.42).project(this.camera);
      // sx, sy: screen position, used to compare tags; x, y: the same point in the tag's own positioned parent.
      const sx = cr.left + ((v.x + 1) / 2) * cr.width;
      const sy = cr.top + ((1 - v.y) / 2) * cr.height;
      const pr = tag.parentElement.getBoundingClientRect();
      const off = v.z > 1 || v.x < -1.05 || v.x > 1.05 || v.y < -1.05 || v.y > 1.05;
      const isCompact = tag.classList.contains('tag-compact');
      (isCompact ? small : full).set(tag, tag.offsetWidth);
      out.push({ tag, sx, sy, x: sx - pr.left, y: sy - pr.top, off, h: tag.offsetHeight,
        wFull: full.get(tag) ?? tag.offsetWidth, wSmall: small.get(tag) });
    }
    // Trees close together on screen (a narrow stage, or the far row) would overlap their tags: those tags show
    // only the number and price, and the fruit name stays in the text for screen readers. Compact tags that would
    // still touch alternate down by one tag height.
    const GAP = 4;
    const near = (a, b, wa, wb) => Math.abs(b.sy - a.sy) < Math.max(a.h, b.h) && Math.abs(b.sx - a.sx) < (wa + wb) / 2 + GAP;
    const shown = out.filter((a) => !a.off);
    for (const a of out) a.compact = shown.some((b) => b !== a && near(a, b, a.wFull, b.wFull));
    const sw = (a) => (a.compact ? (a.wSmall ?? a.wFull * 0.6) : a.wFull);
    const placed = [];
    for (const a of [...shown].sort((m, n) => m.sx - n.sx)) {
      a.drop = 0;
      const hit = placed.find((b) => Math.abs(b.sy + b.drop - a.sy) < Math.max(a.h, b.h) && Math.abs(b.sx - a.sx) < (sw(a) + sw(b)) / 2 + GAP);
      if (hit) a.drop = hit.drop ? 0 : a.h + 2;
      placed.push(a);
    }
    for (const { tag, x, y, off, compact, drop } of out) {
      tag.style.setProperty('--tag-x', `${x.toFixed(1)}px`);
      tag.style.setProperty('--tag-y', `${(y + (drop || 0)).toFixed(1)}px`);
      tag.classList.toggle('tag-offscreen', off);
      tag.classList.toggle('tag-compact', Boolean(compact));
    }
  }

  resize() {
    if (!this.ready || !this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.setCameraPreset(this.cameraPreset);
    // The scene is framed for the desktop stage (about 2.2:1) at a 36 degree vertical FOV. On narrower canvases
    // (phones, tablets) keep that horizontal view, so the farmer at the left edge and the barn stay in frame.
    const DESIGN_ASPECT = 2.2;
    const baseHalf = THREE.MathUtils.degToRad(36 / 2);
    const half = aspect < DESIGN_ASPECT ? Math.atan((Math.tan(baseHalf) * DESIGN_ASPECT) / aspect) : baseHalf;
    this.camera.fov = Math.min(75, THREE.MathUtils.radToDeg(half * 2));
    this.camera.updateProjectionMatrix();
    this.motes.material.uniforms.sizeLimit.value = particleSizeLimit(h, this.camera.projectionMatrix.elements[5]);
  }

  async _loadPost() {
    this.loadingPost = true;
    try {
      const { createPost } = await import('./orchard-post.js');
      if (this.ready && this.enabled) this.post = createPost(this.renderer, this.camera);
    } catch (error) {
      console.warn('Orchard postprocessing unavailable', error);
      this.tier = 1;
    } finally {
      this.loadingPost = false;
    }
  }

  _sampleFrame(now) {
    if (this.quality === 'high') return;
    const ratio = this.renderer.getPixelRatio();
    const floor = ratioFloor(globalThis.devicePixelRatio || 1);
    const atFloor = this.tier === LAST_TIER && ratio <= floor;
    if (atFloor && (!this.onSlowFrames || this.updateSprouts)) return;
    if (this.lastFrame !== null) this.frameTimes.push(now - this.lastFrame);
    this.lastFrame = now;
    if (this.frameTimes.length < SAMPLE_COUNT) return;

    const median = medianFrameTime(this.frameTimes);
    const slow = slowShare(this.frameTimes);
    this.frameTimes.length = 0;
    if (atFloor) {
      this.slowWindows = slowAtLastTier(median, slow) ? this.slowWindows + 1 : 0;
      if (this.slowWindows === 2) {
        this.onSlowFrames();
        this.onSlowFrames = undefined;
      }
      return;
    }
    const {tier: next, ratio: nextRatio} = nextQuality(this.tier, ratio, median, slow, floor);
    if (nextRatio !== ratio) this.renderer.setPixelRatio(nextRatio);
    if (next === this.tier) return;
    this.tier = next;
    const settings = tierSettings(next);
    if (!settings.post) {
      this.post?.dispose();
      this.post = null;
    }
    if (next === 2) {
      const shadow = this.key.shadow;
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.set(settings.shadow, settings.shadow);
    }
    if (next === LAST_TIER) {
      if (this.scene) this.scene.environment = null;
      this.envRT?.dispose();
      this.envRT = null;
    }
    this.motes.count = settings.particles;
  }

  _driftClouds(t) {
    if (this.tier > 0 || this.reducedMotion?.matches || t < this.nextCloudFrame) return;
    if (typeof this.renderer?.copyTextureToTexture !== 'function' || !this.scene?.background) return;
    if (!this.cloudStrip) {
      const strip = document.createElement('canvas');
      strip.width = 2048;
      strip.height = 112; // above the highest distant ridge
      this.cloudStrip = new THREE.CanvasTexture(strip);
      this.cloudStrip.colorSpace = THREE.SRGBColorSpace;
      this.cloudOrigin = new THREE.Vector2(0, 1024 - strip.height);
    }
    this.nextCloudFrame = t + 0.25;
    paintClouds(this.cloudStrip.image.getContext('2d'), seasonPalette(this.seasonId), 38 * Math.sin(t * 0.05));
    this.renderer.copyTextureToTexture(this.cloudStrip, this.scene.background, null, this.cloudOrigin);
  }

  _loop(now) {
    this.rafId = 0;
    if (!this.ready || !this.enabled) return;
    this.rafId = window.requestAnimationFrame(time => this._loop(time));
    if (now !== undefined && !this.loadingPost) this._sampleFrame(now);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.getElapsedTime();

    this.windTime.value = t;
    if (now !== undefined) this._driftClouds(t);

    // Smooth camera preset easing
    this.camera.position.lerp(this.targetCamPos, Math.min(1, dt * 4.5));
    this.currentCamLook.lerp(this.targetCamLook, Math.min(1, dt * 4.5));
    this.camera.lookAt(this.currentCamLook);

    // Living farmer animation (idle breath + celebratory jump/spin)
    if (this.activeCharMesh) {
      const celebrating = t < this.celebrateUntil;
      // Ease into and out of the Little Sprouts listening pose.
      const tilt = Math.max(0, this.tiltUntil - t) / 0.8;
      this.activeCharMesh.rotation.z = -0.13 * Math.sin(Math.PI * tilt);
      const hop = celebrating ? Math.abs(Math.sin(t * 14)) * 0.24 : Math.sin(t * 2.4) * 0.025;
      this.activeCharMesh.position.y = hop;
      this.activeCharMesh.rotation.y = celebrating
        ? 0.56 + Math.sin(t * 11) * 0.42
        : 0.56 + Math.sin(t * 0.85) * 0.08;
    }

    // Living orchard trees (pop-in growth + gentle breeze + storm shudder)
    const shaking = t < this.stormShakeUntil;
    for (const [slot, entry] of this.plotEntries.entries()) {
      const age = t - entry.bornAt;
      const grow = age < 0.45 ? 0.25 + 0.75 * (1 - Math.pow(1 - age / 0.45, 3)) : 1.0;
      entry.treeModel.scale.setScalar(grow);
      const swayAmp = shaking ? 0.085 : 0.022;
      const swaySpd = shaking ? 15 : 1.55;
      entry.treeModel.rotation.z = Math.sin(t * swaySpd + slot * 0.9) * swayAmp;
      if (entry.hazardRing.visible) {
        const pulse = 0.94 + Math.sin(t * 6.5) * 0.09;
        entry.hazardRing.scale.setScalar(pulse);
      }
    }

    this.updateSprouts?.(t);
    if (this.post) this.post.render(this.scene);
    else this.renderer.render(this.scene, this.camera);
    if (!this.updateSprouts) this._placeTags();
  }
}

export class Character3DTurntable {
  constructor(canvas) {
    this.canvas = canvas;
    this.ready = false;
    this.visible = false;
    this.charId = null;
    this.model = null;
    this.userYaw = 0;
    this.reducedMotion = globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)');
    this.dragging = false;
    this.lastX = 0;
    this.loadSeq = 0;
    this.rafId = null;
  }

  init() {
    if (!this.canvas) return false;
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true });
    } catch {
      return false;
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
    this.camera.position.set(0, 0.95, 2.55);
    this.camera.lookAt(0, 0.62, 0);

    const hemi = new THREE.HemisphereLight(0xfff8e6, 0x8d6e4c, 1.15);
    const key = new THREE.DirectionalLight(0xfff1d0, 1.5);
    key.position.set(2.2, 3.8, 3.0);
    const rim = new THREE.DirectionalLight(0xd9ecff, 0.55);
    rim.position.set(-2.5, 1.8, -2.2);
    this.scene.add(hemi, key, rim);

    // Warm carved wooden tabletop plinth under the figurine
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.62, 0.1, 28),
      new THREE.MeshStandardMaterial({ color: 0x9b6b3e, roughness: 0.82, metalness: 0.0 }),
    );
    plinth.position.y = -0.05;
    this.scene.add(plinth);

    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      this.canvas.setPointerCapture?.(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.userYaw += (e.clientX - this.lastX) * 0.012;
      this.lastX = e.clientX;
    });
    const stopDrag = () => { this.dragging = false; };
    this.canvas.addEventListener('pointerup', stopDrag);
    this.canvas.addEventListener('pointercancel', stopDrag);

    this.clock = new THREE.Clock();
    this.ready = true;
    this.resize();
    // The canvas changes size when the start modal closes and the HUD reflows, not only on window resize.
    if (typeof ResizeObserver === 'function') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas);
    }
    this._loop();
    return true;
  }

  setVisible(v) {
    this.visible = Boolean(v);
    if (this.visible) this.resize();
    if (this.visible && this.ready && !this.rafId) {
      this.clock.getDelta();
      this._loop();
    }
  }

  async showCharacter(charId) {
    if (!this.ready || !charId) return false;
    if (charId === this.charId && this.model) return true;
    this.charId = charId;
    const seq = ++this.loadSeq;
    const fig = await loadSharedGlb(`characters/${charId}.glb`, 1.15);
    if (seq !== this.loadSeq) return false;
    if (this.model) this.scene.remove(this.model);
    if (fig) {
      this.model = fig;
      // Keep the idle sway centred on the chosen view while the player reads.
      this.userYaw = Math.PI / 12;
      this.swayTime = 0;
      this.scene.add(fig);
      return true;
    }
    return false;
  }

  resize() {
    if (!this.ready || !this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(120, Math.floor(rect.width));
    const h = Math.max(120, Math.floor(rect.height));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _loop() {
    this.rafId = 0;
    if (!this.ready || !this.visible) return;
    this.rafId = window.requestAnimationFrame(() => this._loop());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (this.model) {
      if (!this.dragging && !this.reducedMotion?.matches) this.swayTime += dt;
      this.model.rotation.y = this.userYaw + 0.12 * Math.sin(this.swayTime * 0.7);
    }
    this.renderer.render(this.scene, this.camera);
  }
}
