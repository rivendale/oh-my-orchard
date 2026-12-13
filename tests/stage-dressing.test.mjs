import test from 'node:test';
import assert from 'node:assert/strict';
import * as stage from '../orchard-3d-stage.js';
import * as THREE from '../vendor/three/three.module.js';

const seed = 363;
const layout = new stage.Orchard3DDiorama(null);
const scatter = (...args) => stage.scatterMeadow(...args);

test('scatter reproduces the complete layout and responds to a different seed', () => {
  const points = scatter(seed);
  assert.deepEqual(points, scatter(seed));
  assert.notDeepEqual(points, scatter(seed + 1));
  assert.deepEqual(new Set(points.map(p => p.kind)), new Set(['grass', 'flower', 'stone']));
});

test('scatter caps even an oversized request and accepts zero', () => {
  assert.equal(scatter(seed, Infinity).length, 360);
  assert.equal(scatter(seed, 7).length, 7);
  assert.deepEqual(scatter(seed, 0), []);
});

test('both grid layouts keep the bed radius plus 20 cm clear', () => {
  const points = scatter(seed);
  for (const expanded of [false, true]) {
    for (let slot = 0; slot < 16; slot++) {
      const bed = layout._slotToWorld(slot, expanded);
      for (const {x, z} of points) {
        assert.ok(Math.hypot(x - bed.x, z - bed.z) >= 0.66, `inside bed ${slot}`);
      }
    }
  }
});

test('scatter avoids the rotated barn bounds and painted lane including its stroke', () => {
  for (const {x, z} of scatter(seed)) {
    assert.ok(Math.hypot(x + 3.35, z - 1.85) >= .4, 'under farmer');
    assert.ok(Math.abs(x + 4.35) > 1.6 || Math.abs(z + 3.55) > 1.65, 'inside barn');
    // Sample the canvas cubic independently in its original pixel coordinates.
    for (let i = 0; i <= 512; i++) {
      const t = i / 512, u = 1 - t;
      const cubic = (a,b,c,d) => a*u**3 + 3*b*u*u*t + 3*c*u*t*t + d*t**3;
      assert.ok(Math.hypot((x/24 + .5)*512 - cubic(-20,150,320,530),
        (z/16 + .5)*512 - cubic(175,140,215,170)) > 22, 'inside lane');
    }
  }
});

test('shared beds, contact shadows and instancing survive season and occupancy changes then dispose', async t => {
  const ctx = new Proxy({}, {get: () => () => ctx});
  t.after(() => { delete globalThis.document; });
  globalThis.document = {createElement: () => ({getContext: () => ctx})};
  const d = new stage.Orchard3DDiorama(null);
  Object.assign(d, {
    scene: new THREE.Scene(), plotsGroup: new THREE.Group(), structsGroup: new THREE.Group(),
    hemi: new THREE.HemisphereLight(), key: new THREE.DirectionalLight(),
    meadowMat: new THREE.MeshStandardMaterial(),
    clock: {getElapsedTime: () => 0}, ready: true,
  });
  d.scene.fog = new THREE.FogExp2();
  d.scene.background = new THREE.Texture();
  const watched = new Map();
  function watch(resource) {
    if (watched.has(resource)) return;
    watched.set(resource, 0);
    resource.addEventListener('dispose', () => watched.set(resource, watched.get(resource) + 1));
  }
  const springSky = d.scene.background;
  watch(springSky);
  d._createDressing();
  assert.ok(d.motes?.isInstancedMesh, 'seasonal particles share one instanced mesh');
  assert.equal(d.motes.count, 400);
  assert.equal(d.motes.material.uniforms.shape.value, 1);
  assert.equal(d.motes.material.uniforms.time, d.windTime);
  assert.equal(d.soilPads.length, 16);
  const [first, second] = d.soilPads;
  assert.equal(first.geometry, second.geometry);
  assert.equal(first.material.map, second.material.map);
  first.geometry.computeBoundingBox();
  assert.ok(Math.abs(first.geometry.boundingBox.max.y - .04) < .001);
  const batches = Object.values(d.batches);
  assert.ok(batches.length <= 4 && batches.every(m => m.isInstancedMesh && !m.castShadow));
  assert.equal(batches.reduce((n,m) => n + m.count, 0), 360);
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader };
  d.batches.grass.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.meadowTime, d.windTime);
  assert.match(shader.vertexShader, /sin\(meadowTime/);
  const tint = d.batches.grass.material.color.clone();
  d.setSeason('winter');
  assert.equal(d.motes.material.uniforms.shape.value, 0);
  assert.equal(d.motes.material.uniforms.tint.value.getHex(), 0xffffff);
  assert.equal(watched.get(springSky), 1);
  assert.equal(d.batches.flower.visible, false);
  assert.ok(!d.batches.grass.material.color.equals(tint));
  d.setSeason('spring');
  assert.equal(d.batches.flower.visible, true);
  assert.ok(d.batches.grass.material.color.equals(tint));
  const group = new THREE.Group(), hazardRing = new THREE.Mesh(new THREE.RingGeometry(), new THREE.MeshBasicMaterial());
  watch(hazardRing.geometry);
  watch(hazardRing.material);
  d.plotEntries.set(0, {group, hazardRing, groveId: 1, fruitId: 'pear'});
  await d.syncState({groves: [{slot: 0, id: 1, fruitId: 'pear'}], threatenedIds: new Set([1])});
  assert.ok(hazardRing.visible && !first.stake.visible && first.contact.visible);
  assert.equal(first.contact.material, d.farmerContact.material);
  assert.equal(first.contact.material.depthWrite, false);
  await d.syncState({groves: []});
  assert.ok(first.stake.visible && !first.contact.visible);
  for (const root of [d.plotsGroup, ...batches, d.motes, d.farmerContact]) {
    root.traverse(m => {
      if (!m.isMesh) return;
      if (m.isInstancedMesh) watch(m);
      watch(m.geometry);
      watch(m.material);
      if (m.material.map) watch(m.material.map);
    });
  }
  watch(d.scene.background);
  d.dispose();
  assert.ok([...watched.values()].every(n => n === 1));
});

for (const key of ['farmerContact', 'seasonId']) test('M13 Sprouts borrows ' + key, () => {
  const d = Object.assign(new stage.Orchard3DDiorama(null), {
    ready: true, enabled: true, scene: new THREE.Scene(), seasonId: 'winter',
    plotsGroup: new THREE.Group(), structsGroup: new THREE.Group(), farmerContact: new THREE.Mesh(),
    setEnabled() {}, setCameraPreset() {}, resize() {}, setSeason(id) { this.seasonId = id; },
  });
  d.structsGroup.visible = false;
  const plot = d.sproutPlot(() => {});
  d.updateSprouts(0);
  if (key === 'seasonId') assert.equal(d.seasonId, 'spring');
  else assert.equal(d.farmerContact.visible, false);
  plot.close();
  assert.equal(d.seasonId, 'winter');
  assert.equal(d.farmerContact.visible, true);
  assert.equal(d.structsGroup.visible, false);
});
