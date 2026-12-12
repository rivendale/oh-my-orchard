import test from 'node:test';
import assert from 'node:assert/strict';
import * as stage from '../orchard-3d-stage.js';

const slow = Array(120).fill(21);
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
  const d = new stage.Orchard3DDiorama(null);
  d.setEnabled(false);
  assert.equal(d.init(), false);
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
