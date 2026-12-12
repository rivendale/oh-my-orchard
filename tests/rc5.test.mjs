import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as engine from '../engine.js';
import { OrchardAudio } from '../audio.js';
import { Orchard3DDiorama, normalizeOriginAndHeight } from '../orchard-3d-stage.js';
import * as THREE from '../vendor/three/three.module.js';
import { meadow } from '../little-sprouts.js';

function game(seed) {
  return engine.createGame({ humanCharId: 'early-bird', playerCount: 4, pace: 'sprint', seed });
}

test('mid-round resume matches uninterrupted games', () => {
  function finish(g) {
    while (g.phase !== 'gameover' && g.round < 60) {
      engine.resolveRound(g);
      if (g.phase === 'event') engine.advanceToNextRound(g);
    }
    assert.equal(g.phase, 'gameover');
    const { savedAt, ...result } = engine.serializeState(g);
    return JSON.parse(JSON.stringify(result));
  }
  for (const seed of [2, 42, 12345, 0]) {
    const g = game(seed);
    for (let i = 0; i < 3; i++) {
      engine.resolveRound(g);
      engine.advanceToNextRound(g);
    }
    engine.applyPlayerAction(g, g.players[0], engine.chooseAiAction(g, g.players[0]));
    const resumed = engine.deserializeState(JSON.parse(JSON.stringify(engine.serializeState(g))));
    const actual = finish(resumed), expected = finish(g);
    assert.deepEqual(actual.players.map(p => p.bucks), expected.players.map(p => p.bucks), 'seed ' + seed);
    assert.deepEqual(actual, expected);
  }
});

test('legacy saves retain the round fallback and zero is a valid RNG state', () => {
  const snap = engine.serializeState(game(2));
  delete snap.rngState;
  const legacy = engine.makeRng(snap.seed ^ (snap.round * 2654435761));
  assert.equal(engine.deserializeState(snap)._rng(), legacy());
  snap.rngState = 0;
  const rng = engine.makeRng(-0x6d2b79f5);
  rng();
  assert.equal(engine.deserializeState(snap)._rng(), rng());
});

// Run the actual modal and picker handlers without booting WebGL or the page.
function setup() {
  const nodes = new Map();
  const document = { createElement: () => new Element(), getElementById(id) {
    if (!nodes.has(id)) nodes.set(id, new Element());
    return nodes.get(id);
  }};
  class Element {
    children = [];
    dataset = {};
    classList = { add() {}, remove() {}, contains: () => true };
    appendChild(child) { this.children.push(child); }
    replaceChildren() {
      if (this.children.includes(document.activeElement)) document.activeElement = null;
      this.children = [];
    }
    addEventListener(type, fn) { this[type] = fn; }
    focus() { document.activeElement = this; }
    querySelector() {}
    querySelectorAll() { return []; }
    setAttribute() {}
    removeAttribute() {}
  }
  const state = game(2);
  state.players.forEach((p, i) => {
    p.groves = [{ id: 'g' + i, fruitId: i ? 'apple' : 'pear', slot: 0 }];
  });
  const diorama = { enabled: true, setEnabled(on) { this.enabled = on; } };
  const source = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  return runInNewContext(source.slice(source.indexOf('let view3dEnabled'), source.indexOf('view3dEnabled = diorama.init()')) + `
    state = gameState;
    view3dEnabled = true;
    ({ $, document, renderCharacterPicker, renderTradeLists, openModal, closeModal, diorama })
  `, { ...engine, document, HTMLElement: Element, gameState: state, diorama,
    loadGameSnapshot: () => null, loadUnlockedTrophies: () => new Set(), audio: { playClick() {}, playVoice() {} },
    turntable: { ready: true, setVisible() {}, showCharacter() {} } });
}

for (const id of ['char-grid', 'trade-give-list', 'trade-want-list']) {
  test(id + ' restores keyboard focus after selection', () => {
    const ui = setup();
    if (id === 'char-grid') ui.renderCharacterPicker();
    else ui.renderTradeLists();
    const list = ui.$(id);
    const old = list.children.at(-1);
    old.focus();
    old.click();
    assert.notEqual(list.children.at(-1), old);
    assert.ok(ui.document.activeElement === list.children.at(-1), 'focus lost on ' + id);
  });
}

test('setup turntable suspends and restores the diorama', () => {
  const ui = setup();
  ui.openModal('start-modal');
  assert.equal(ui.diorama.enabled, false);
  ui.closeModal('start-modal');
  assert.equal(ui.diorama.enabled, true);
});

for (const action of ['clearing', 'trading']) {
  test(action + ' a plot disposes its hazard geometry and material once', async t => {
    t.mock.method(globalThis, 'fetch', async () => ({ ok: false }));
    t.mock.method(THREE.TextureLoader.prototype, 'load', () => new THREE.Texture());
    const stage = new Orchard3DDiorama();
    stage.ready = true;
    stage.clock = { getElapsedTime: () => 0 };
    stage.plotsGroup = new THREE.Group();
    stage.soilPads = Array.from({ length: 16 }, () => ({ position: new THREE.Vector3(), stake: {}, contact: {} }));
    const grove = { id: 'old', fruitId: 'apple', slot: 0 };
    await stage.syncState({ groves: [grove] });
    const { hazardRing } = stage.plotEntries.get(0);
    const disposed = [];
    for (const key of ['geometry', 'material']) hazardRing[key].addEventListener('dispose', () => disposed.push(key));
    const groves = action === 'clearing' ? [] : [{ ...grove, id: 'new', fruitId: 'pear' }];
    await stage.syncState({ groves });
    await stage.syncState({ groves });
    assert.deepEqual(disposed.sort(), ['geometry', 'material']);
  });
}

function audioFixture(t, AudioContext) {
  globalThis.window = { AudioContext };
  t.after(() => delete globalThis.window);
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, json: async () => ({ reactions: { 'early-bird-safe': 'safe.mp3' } }),
    arrayBuffer: async () => new ArrayBuffer(1),
  }));
  const audio = new OrchardAudio();
  audio.musicEnabled = audio.ambienceEnabled = false;
  audio._buildNoiseBuffers = audio.duckAmbience = () => {};
  return audio;
}

class Context {
  state = 'running';
  createGain() { return { gain: {}, connect: node => node }; }
  createBiquadFilter() { return { ...this.createGain(), frequency: {}, Q: {} }; }
  createDynamicsCompressor() {
    return { ...this.createGain(), threshold: {}, knee: {}, ratio: {}, attack: {}, release: {} };
  }
}

test('Start Growing tolerates unavailable audio and retries on a gesture', t => {
  const audio = audioFixture(t, class { constructor() { throw Error('device unavailable'); } });
  audio.unlock();
  audio.playPlant();
  assert.equal(audio.ctx, null);
  window.AudioContext = Context;
  audio.unlock();
  assert.ok(audio.ctx instanceof Context);
});

test('synchronous resume failure is retried', t => {
  let tries = 0;
  const audio = audioFixture(t, class extends Context {
    state = 'suspended';
    resume() { if (++tries === 1) throw Error('resume blocked'); return Promise.resolve(); }
  });
  audio.unlock();
  audio.unlock();
  assert.equal(tries, 2);
});

test('first unlock queues the resumed roll reaction until decoded', async t => {
  const decoded = Promise.withResolvers();
  const played = [];
  const audio = audioFixture(t, class extends Context {
    decodeAudioData() { return decoded.promise; }
    createBufferSource() { return { connect() {}, start() { played.push(this.buffer); } }; }
  });
  audio.unlock();
  audio.playReaction('early-bird', 'safe');
  await new Promise(setImmediate);
  assert.deepEqual(played, []);
  decoded.resolve('safe');
  await new Promise(setImmediate);
  assert.deepEqual(played, ['safe']);
});

// Read the shipped meshes without requiring an image decoder or a WebGL context.
function treeModel(path) {
  const bytes = readFileSync(new URL('../assets/models/' + path, import.meta.url));
  const end = 20 + bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, end));
  const positions = json.accessors[json.meshes[0].primitives[0].attributes.POSITION];
  const offset = (json.bufferViews[positions.bufferView].byteOffset || 0) + (positions.byteOffset || 0);
  const vertices = new Float32Array(bytes.buffer, bytes.byteOffset + end + 8 + offset, positions.count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  const mesh = new THREE.Mesh(geometry);
  normalizeOriginAndHeight(mesh, 1);
  return new THREE.Group().add(mesh);
}

test('390px open play keeps both mature trees on screen', async t => {
  const host = { clientWidth: 390, clientHeight: 844, append() {} };
  const stage = new Orchard3DDiorama(host);
  Object.assign(stage, {
    ready: true, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(75, 390 / 844),
    targetCamPos: new THREE.Vector3(), targetCamLook: new THREE.Vector3(),
    plotsGroup: {}, structsGroup: {}, setEnabled() {}, resize() {},
  });
  globalThis.document = { createElement: () => ({ querySelector() {}, replaceChildren() {} }) };
  t.after(() => delete globalThis.document);
  const scene = meadow({ sproutPlot(update) {
    const plot = stage.sproutPlot(update);
    plot.load = path => path.startsWith('trees/') ? treeModel(path) : new THREE.Group();
    return plot;
  } }, host);
  await Promise.resolve();
  stage.camera.position.copy(stage.targetCamPos);
  stage.camera.lookAt(stage.targetCamLook);
  const point = new THREE.Vector3();
  for (const { id: fruit } of engine.FRUITS) {
    const tree = { fruit, pats: 3, drops: 3 };
    scene.show({ ...tree, open: true, active: 0, friend: 'early-bird', other: tree });
    for (let i = 0; i < 45; i++) stage.updateSprouts(0);
    for (const height of [450, 568, 667, 740, 844, 900]) {
      host.clientHeight = height;
      stage.camera.aspect = host.clientWidth / height;
      stage.camera.updateProjectionMatrix();
      for (const time of [-Math.PI/4, Math.PI/4]) {
        stage.updateSprouts(time);
        stage.scene.updateMatrixWorld();
        let count = 0, min = Infinity, max = -Infinity;
        stage.scene.traverseVisible(mesh => {
          if (!mesh.isMesh) return;
          count++;
          const attr = mesh.geometry.attributes.position;
          for (let i = 0; i < attr.count; i++) {
            point.fromBufferAttribute(attr, i).applyMatrix4(mesh.matrixWorld).project(stage.camera);
            const x = (point.x + 1) * 195;
            min = Math.min(min, x);
            max = Math.max(max, x);
          }
        });
        assert.equal(count, 2);
        assert.ok(min >= 0 && max <= 390, fruit + ' at height ' + height + ' spans ' + min + ' to ' + max);
      }
    }
  }
});
