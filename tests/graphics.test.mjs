import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as stage from '../orchard-3d-stage.js';
import * as THREE from '../vendor/three/three.module.js';
import { createPost } from '../orchard-post.js';

const slow = Array(120).fill(21);
for (const [tier, ratio, median, nextTier, nextRatio] of [
  [0, 2, 33.3, 1, 2],
  [1, 2, 20, 1, 2],
  [2, 2, 33.3, 3, 2],
  [3, 2, 33.3, 3, 1.5],
  [3, 1.5, 25, 3, 1.25],
  [3, 1.25, 17.51, 3, 1],
  [3, 1.5, 17.5, 3, 1.5],
  [3, 1.25, 16, 3, 1.25],
  [3, 1.4, 25, 3, 1.25],
  [3, 1, 33.3, 3, 0.85],
  [3, 0.9, 33.3, 3, 0.85],
  [3, 0.85, 33.3, 3, 0.75],
  [3, 0.75, 33.3, 3, 0.75],
]) {
  test(`tier ${tier} at DPR ${ratio}, ${median} ms -> tier ${nextTier} at DPR ${nextRatio}`, () => {
    assert.deepEqual(stage.nextQuality(tier, ratio, median), {tier: nextTier, ratio: nextRatio});
  });
}

test('the last tier steps the ratio when over 10% of frames run past 20 ms, even with a fast median', () => {
  assert.deepEqual(stage.nextQuality(3, 1.25, 16.7, 0.34), {tier: 3, ratio: 1});
  assert.deepEqual(stage.nextQuality(3, 1.5, 16.7, 0.11), {tier: 3, ratio: 1.25});
  assert.deepEqual(stage.nextQuality(3, 1.5, 16.7, 0.1), {tier: 3, ratio: 1.5});
  assert.deepEqual(stage.nextQuality(2, 2, 16.7, 0.5), {tier: 3, ratio: 2});
  const d = new stage.Orchard3DDiorama(null);
  d.tier = 3;
  const ratios = [1.25];
  d.renderer = {getPixelRatio: () => ratios.at(-1), setPixelRatio: ratio => ratios.push(ratio)};
  let now = 0;
  d._sampleFrame(now);
  for (let i = 0; i < 120; i++) d._sampleFrame(now += i % 3 === 0 ? 33.3 : 16.7);
  assert.deepEqual(ratios, [1.25, 1]);
});

test('strategy and Sprouts share one ratio step per fresh 120-frame median', () => {
  const d = new stage.Orchard3DDiorama(null);
  d.tier = 3;
  const ratios = [2];
  d.renderer = {getPixelRatio: () => ratios.at(-1), setPixelRatio: ratio => ratios.push(ratio)};
  let now = 0;
  d._sampleFrame(now);
  function frames(count, ms) {
    for (let i = 0; i < count; i++) d._sampleFrame(now += ms);
  }
  frames(60, 19);
  frames(60, 16);
  frames(119, 25);
  assert.deepEqual(ratios, [2]);
  frames(1, 25);
  assert.deepEqual(ratios, [2, 1.5]);
  d.updateSprouts = () => {};
  frames(120, 16);
  assert.deepEqual(ratios, [2, 1.5]);
  frames(120, 18);
  d.updateSprouts = null;
  frames(240, 25);
  assert.deepEqual(ratios, [2, 1.5, 1.25, 1, 0.85]); // rc10: below 1, down to 0.75
});

test('high quality ignores sustained slow frames', () => {
  const d = new stage.Orchard3DDiorama(null);
  d.quality = 'high';
  for (let i = 0; i <= 720; i++) d._sampleFrame(i * 33);
  assert.equal(d.tier, 0);
  assert.equal(d.lastFrame, null);
});

test('post targets follow drawing buffer changes at full and half resolution', () => {
  let ratio = 2;
  const sizes = [];
  const post = createPost({
    extensions: {has: () => true},
    getDrawingBufferSize: size => size.set(Math.floor(1130 * ratio), Math.floor(669 * ratio)),
    setRenderTarget(target) {
      if (target) sizes.push([target.width, target.height]);
    },
    render() {},
  }, new THREE.PerspectiveCamera());
  post.render(new THREE.Scene());
  ratio = 1.5;
  post.render(new THREE.Scene());
  post.dispose();
  assert.deepEqual(sizes, [[2260, 1338], [1130, 669], [1695, 1003], [848, 502]]);
});

test('quality waits for 120 frames and uses the two middle times, strictly over 20 ms', () => {
  assert.equal(stage.nextTier(0, slow.slice(1)), 0);
  const samples = [...Array(60).fill(26), ...Array(59).fill(14), 1];
  const original = samples.slice();
  assert.equal(stage.nextTier(0, samples), 0);
  assert.deepEqual(samples, original);
  samples[0] = 1000;
  assert.equal(stage.nextTier(0, samples), 0);
  samples[119] = 15;
  assert.equal(stage.nextTier(0, samples), 1);
});

test('slow windows remove post, lower shadows, then halve particles and stop', () => {
  let tier = 0;
  for (const settings of [[true,2048,400], [false,2048,400], [false,1024,400], [false,1024,200]]) {
    const {post, shadow, particles} = stage.tierSettings(tier);
    assert.deepEqual([post, shadow, particles], settings);
    assert.equal(stage.nextTier(tier, Array(120).fill(16)), tier);
    tier = stage.nextTier(tier, slow);
  }
  assert.equal(tier, 3);
});

test('quality overrides pin either extreme and unknown values stay adaptive', () => {
  assert.equal(stage.nextTier(2, slow, 'high'), 0);
  assert.equal(stage.nextTier(0, [], 'low'), 3);
  assert.equal(stage.nextTier(0, slow, 'medium'), 1);
});

test('each season matches fog to its horizon, with distinct silhouettes and particles', () => {
  const palettes = ['spring','summer','autumn','winter'].map(id => stage.seasonPalette(id));
  assert.deepEqual(palettes.map(p => p.particle), ['petal','pollen','leaf','snow']);
  for (const key of ['skyTop','skyBot','hills','treeline']) {
    assert.equal(new Set(palettes.map(p => p[key])).size, 4);
  }
  for (const p of palettes) {
    assert.equal(p.fog, parseInt(p.skyBot.slice(1), 16));
    assert.notEqual(p.hills, p.treeline);
  }
});

test('unknown seasons including inherited names fall back to spring', () => {
  for (const id of [undefined,'monsoon','constructor']) {
    assert.deepEqual(stage.seasonPalette(id), stage.seasonPalette('spring'));
  }
});

test('stage measures uncapped frame intervals and releases costly resources in order', () => {
  const d = new stage.Orchard3DDiorama(null);
  let released = 0;
  d.renderer = {getPixelRatio: () => 2};
  d.post = {dispose: () => released++};
  d.key = {shadow: {mapSize: {set(w,h) { this.width = w; }}, map: {dispose: () => released++}}};
  d.motes = {count: 400};
  d._sampleFrame(0);
  for (let i = 1; i <= 360; i++) {
    d._sampleFrame(i * 60);
    assert.equal(released, i < 120 ? 0 : i < 240 ? 1 : 2);
    assert.equal(d.motes.count, i < 360 ? 400 : 200);
  }
  assert.equal(d.key.shadow.map, null);
  assert.equal(d.key.shadow.mapSize.width, 1024);
});

test('disabled stage defers seasonal texture work and skips initialization', () => {
  let requests = 0;
  const canvas = {
    style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {},
    getContext() { requests++; return null; },
  };
  const d = new stage.Orchard3DDiorama(canvas);
  d.setEnabled(false);
  assert.equal(d.init(), false);
  assert.equal(requests, 0, 'disabled stage requested a rendering context');
  d.ready = true;
  d.setSeason('autumn');
  assert.equal(d.seasonId, 'spring');
  d.rafId = 1;
  d.tier = 3;
  const applied = [];
  d.setSeason = id => applied.push(id);
  d.setEnabled(true);
  assert.deepEqual(applied, ['autumn']);
});

// Inspect the actual pass materials without requiring WebGL on the Node runner.
function renderPost() {
  const targets = [];
  const passes = [];
  const post = createPost({
    extensions: {has: () => true},
    getDrawingBufferSize: size => size.set(1100, 500),
    setRenderTarget(target) { if (target) targets.push(target); },
    render(object) {
      if (object.material) passes.push({geometry: object.geometry, material: object.material});
    },
  }, new THREE.PerspectiveCamera());
  post.render(new THREE.Scene());
  return {post, targets, passes};
}

const {post, passes} = renderPost();
const [horizontal, composite] = passes.map(pass => pass.material.fragmentShader);
post.dispose();

test('post releases both targets, the fullscreen geometry and both materials', () => {
  const {post, targets: [sceneTarget, blurTarget], passes: [first, last]} = renderPost();
  const resources = {sceneTarget, blurTarget, geometry: first.geometry, blur: first.material, finish: last.material};
  // Attach after rendering so target resize events cannot count as teardown.
  const released = [];
  for (const [name, resource] of Object.entries(resources)) {
    resource.addEventListener('dispose', () => released.push(name));
  }
  post.dispose();
  assert.deepEqual(released.sort(), Object.keys(resources).sort());
});

test('stage disposal releases its post chain', t => {
  const d = desktopStage(t);
  d.renderer.dispose = () => {};
  const dispose = t.mock.fn();
  d.post = {dispose};
  d.dispose();
  assert.equal(dispose.mock.callCount(), 1);
});

function desktopStage(t, width = 1366, height = 640) {
  const ctx = new Proxy({}, {get: () => () => ctx});
  globalThis.document = {createElement: () => ({getContext: () => ctx})};
  t.after(() => { delete globalThis.document; });
  const d = new stage.Orchard3DDiorama({getBoundingClientRect: () => ({width, height})});
  d.renderer = {setSize() {}};
  d._createScene(stage.tierSettings(0));
  d.ready = true;
  d.resize();
  d.camera.updateMatrixWorld();
  return d;
}

test('spring petals use blossom pink', () => {
  assert.equal(stage.seasonPalette('spring').tint, 0xf7c6d4);
});

test('seasonal particles stay behind the front beds in both layouts', t => {
  const d = desktopStage(t);
  const matrix = new THREE.Matrix4();
  let nearest = -Infinity;
  for (let i = 0; i < d.motes.count; i++) {
    d.motes.getMatrixAt(i, matrix);
    nearest = Math.max(nearest, matrix.elements[14]);
  }
  for (const expanded of [false, true]) {
    const backEdge = d._slotToWorld(expanded ? 15 : 11, expanded).z - 0.46;
    assert.ok(nearest < backEdge, `nearest z ${nearest} reaches front beds at ${backEdge}`);
  }
});

test('particle size limit projects to 12 pixels at any depth and canvas height', () => {
  for (const [height, projectionY] of [[640, 3], [1080, 3.08], [800, 1.3]]) {
    const limit = stage.particleSizeLimit(height, projectionY);
    for (const depth of [2, 6, 12]) {
      const pixelsPerUnit = height * projectionY / (2 * depth);
      assert.ok(Math.abs(limit * depth * pixelsPerUnit - 12) < 1e-9);
    }
  }
});

test('all four seasons cap the animated diameter on the desktop stage', t => {
  const d = desktopStage(t);
  const {uniforms, vertexShader} = d.motes.material;
  const focal = 320 * d.camera.projectionMatrix.elements[5];
  const oversized = [];
  for (const season of ['spring', 'summer', 'autumn', 'winter']) {
    d.setSeason(season);
    const size = uniforms.size.value;
    const cap = uniforms.sizeLimit?.value ?? Infinity;
    for (const depth of [2, 6, 12]) {
      const pixels = Math.min(size, cap * depth) * focal / depth;
      assert.ok(pixels > 0, `${season} at ${depth} m projects to ${pixels} px`);
      if (pixels > 12 + 1e-9) oversized.push(`${season} at ${depth} m reaches ${pixels.toFixed(2)} px`);
    }
  }
  assert.deepEqual(oversized, []);
  assert.match(vertexShader, /min\(size, -view.z \* sizeLimit\)/);
});

test('meadow fog clears the barn and the ridge leaves room for both painted layers', t => {
  const d = desktopStage(t, 1100, 500);
  d.ground.updateMatrixWorld();
  const {near, far} = d.scene.fog;
  const depth = point => -point.clone().applyMatrix4(d.camera.matrixWorldInverse).z;
  const barnBack = depth(new THREE.Vector3(-4.35, 0, -5.3));
  assert.ok(near > barnBack, `fog begins at ${near} m inside the farm`);
  const positions = d.ground.geometry.attributes.position;
  let visibleRidgePoints = 0;
  for (let i = 0; i < positions.count; i++) {
    const point = new THREE.Vector3().fromBufferAttribute(positions, i).applyMatrix4(d.ground.matrixWorld);
    const screen = point.clone().project(d.camera);
    if (Math.abs(screen.x) > 1 || point.z > -7.99) continue;
    visibleRidgePoints++;
    const fog = THREE.MathUtils.smoothstep(depth(point), near, far);
    assert.ok(fog > 0 && fog < 0.25, `ridge fog fraction ${fog}`);
    // Painted hills and treeline start by row 199 of the 1024px sky.
    assert.ok((1 - screen.y) * 512 > 199, 'ridge hides the painted layers');
  }
  assert.ok(visibleRidgePoints > 0, 'no ridge points in view');
});

test('ordinary surfaces and saturated single channels cannot seed bloom', () => {
  const [, low, high] = horizontal.match(/energy = smoothstep\(([\d.]+), ([\d.]+)/);
  assert.ok(+low >= 0.9, `bloom begins at ${low} linear intensity`);
  assert.ok(+high > +low && +high <= 1, 'the painted sun must reach the bloom range');
  assert.match(horizontal, /dot\(rgb, vec3\(0.2126, 0.7152, 0.0722\)\)/);
});

test('tilt-shift leaves the roof and front plot edges sharp and stays gentle', () => {
  const [, start, end, center] = composite.match(/defocus = smoothstep\(([\d.]+), ([\d.]+), abs\(vUv.y - ([\d.]+)/);
  // Projected meadow bounds at the desktop FOV, in bottom-up texture coordinates.
  for (const y of [0.061, 0.935]) {
    assert.ok(Math.abs(y - center) <= +start, `blur reaches the farm at y=${y}`);
  }
  assert.ok(+end > +start && +end <= 0.5);
  assert.ok(Number(composite.match(/defocus \* ([\d.]+)/)[1]) <= 0.4);
});

// rc10, laptop on Iris Xe at 1920x1080, DPR 1: the result screen ran 42 fps with ~40% of frames past 20 ms, a 16.7 ms
// median, and #29's sampler stuck at tier 1, ratio 1. Only 3D off (60 fps) or ratio 0.75 (55 fps) cleared 45.
test('a tier above the last steps down when over a quarter of frames run late, even with a fast median', () => {
  assert.deepEqual(stage.nextQuality(1, 1, 16.7, 0.41), {tier: 2, ratio: 1});
  assert.deepEqual(stage.nextQuality(0, 1, 16.7, 0.26), {tier: 1, ratio: 1});
  // a loading hitch or two must not cost a fast machine its post-processing
  assert.deepEqual(stage.nextQuality(0, 1, 16.7, 0.2), {tier: 0, ratio: 1});
  assert.deepEqual(stage.nextQuality(0, 1, 16.7, 0.25), {tier: 0, ratio: 1});
});

test('on a DPR 1 display the last tier can render below 1, down to 0.75 and no lower', () => {
  assert.deepEqual(stage.nextQuality(3, 1, 16.7, 0.4), {tier: 3, ratio: 0.85});
  assert.deepEqual(stage.nextQuality(3, 0.85, 16.7, 0.4), {tier: 3, ratio: 0.75});
  assert.deepEqual(stage.nextQuality(3, 0.75, 16.7, 0.9), {tier: 3, ratio: 0.75});
  assert.deepEqual(stage.nextQuality(3, 1, 16.7, 0.05), {tier: 3, ratio: 1});
});

test('the sampler walks a slow DPR 1 display from tier 1 down to ratio 0.75, then stops sampling', () => {
  const d = new stage.Orchard3DDiorama(null);
  d.tier = 1;
  const ratios = [1];
  d.renderer = {getPixelRatio: () => ratios.at(-1), setPixelRatio: ratio => ratios.push(ratio)};
  d.key = {shadow: {map: null, mapSize: {set() {}}}};
  d.motes = {count: 0};
  let now = 0;
  d._sampleFrame(now);
  for (let i = 0; i < 120 * 6; i++) { d._sampleFrame(now += i % 5 < 2 ? 33.3 : 16.7); }
  assert.equal(d.tier, 3);
  assert.deepEqual(ratios, [1, 0.85, 0.75]);
  const pushed = d.frameTimes.length;
  d._sampleFrame(now += 33.3);
  assert.equal(d.frameTimes.length, pushed, 'no sampling once the floor is reached');
});

// rc10 round 2, laptop on #41: on a 200% display the sub-1 steps rendered at 37.5% of native, where ratio 1 already
// held ~48 fps. Below 1 is for DPR 1 displays only.
test('a high-DPI display stops at ratio 1; a DPR 1 display may go to 0.75', () => {
  assert.equal(stage.ratioFloor(2), 1);
  assert.equal(stage.ratioFloor(1.5), 1);
  assert.equal(stage.ratioFloor(1.25), 0.75);
  assert.equal(stage.ratioFloor(1), 0.75);
  assert.deepEqual(stage.nextQuality(3, 1, 16.7, 0.4, 1), {tier: 3, ratio: 1});
  assert.deepEqual(stage.nextQuality(3, 1.25, 16.7, 0.4, 1), {tier: 3, ratio: 1});
  assert.deepEqual(stage.nextQuality(3, 1, 16.7, 0.4, 0.75), {tier: 3, ratio: 0.85});
});

test('the sampler on a DPR 2 display walks down to ratio 1 and stops there', () => {
  const before = globalThis.devicePixelRatio;
  globalThis.devicePixelRatio = 2;
  try {
    const d = new stage.Orchard3DDiorama(null);
    d.tier = 3;
    const ratios = [2];
    d.renderer = {getPixelRatio: () => ratios.at(-1), setPixelRatio: ratio => ratios.push(ratio)};
    let now = 0;
    d._sampleFrame(now);
    for (let i = 0; i < 120 * 6; i++) d._sampleFrame(now += i % 5 < 2 ? 33.3 : 16.7);
    assert.deepEqual(ratios, [2, 1.5, 1.25, 1]);
    const pushed = d.frameTimes.length;
    d._sampleFrame(now += 33.3);
    assert.equal(d.frameTimes.length, pushed, 'no sampling once the floor is reached');
  } finally {
    globalThis.devicePixelRatio = before;
  }
});

test('O14 only sustained slow frames at the floor offer lighter view once', () => {
  const d = new stage.Orchard3DDiorama(null);
  d.tier = 3;
  d.renderer = { getPixelRatio: () => .75 };
  let offers = 0, now = 0;
  d.onSlowFrames = () => offers++;
  d._sampleFrame(now);
  for (const ms of [32, 16, 32]) {
    for (let i = 0; i < 120; i++) d._sampleFrame(now += ms);
    assert.equal(offers, 0);
  }
  for (let i = 0; i < 480; i++) d._sampleFrame(now += 32);
  assert.equal(offers, 1);
});

// The model loader fetches its color textures as blob: addresses. The built game allows them; the local preview server
// did not, so every model showed plain white there and only there.
test('the local preview server lets through the same image and fetch sources as the built game', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  const sources = (text, name) => {
    const found = text.match(new RegExp(`${name} ([^;]*);`));
    assert.ok(found, `no ${name} rule`);
    return found[1].trim().split(/\s+/).sort();
  };
  const server = read('../server.py'), build = read('../scripts/build.mjs');
  for (const name of ['img-src', 'connect-src']) {
    assert.deepEqual(sources(server, name), sources(build, name), name);
  }
});
