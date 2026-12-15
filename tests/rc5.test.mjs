import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as engine from '../engine.js';
import * as roundView from '../round-view.js';
import { toastPolicy, chatterCue } from '../banter.js';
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
function setup(narrow = false) {
  const nodes = new Map();
  const document = { createTextNode: textContent => ({ textContent }), createElement: () => new Element(), getElementById(id) {
    if (!nodes.has(id)) nodes.set(id, new Element());
    return nodes.get(id);
  }};
  class Element {
    children = [];
    get childElementCount() { return this.children.length; }
    dataset = {};
    classList = { toggle() {}, add() {}, remove() {}, contains: () => true };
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
  const diorama = { setSeason() {}, enabled: true, setEnabled(on) { this.enabled = on; } };
  const source = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const spoken = [];
  return runInNewContext(source.slice(source.indexOf('let view3dEnabled'), source.indexOf('view3dEnabled = diorama.init()')) + `
    state = gameState;
    view3dEnabled = true;
    ({ $, document, state, spoken, beginRoll, postChatMessage, showGameOver, renderHud, renderActionDock, renderCharacterPicker, renderTradeLists, openModal, closeModal, diorama })
  `, { ...engine, ...roundView, toastPolicy, chatterCue,
    window: { matchMedia: () => ({ matches: narrow }), setTimeout() {} },
    document, HTMLElement: Element, gameState: state, diorama,
    loadGameSnapshot: () => null, loadUnlockedTrophies: () => new Set(), TROPHY_DEFS: [], audio: { setSeason() {}, playClick() {}, playVoice() {}, playChatter(cue) { spoken.push(cue); } }, spoken,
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

function audioFixture(t, AudioContext, manifest) {
  globalThis.window = { AudioContext };
  t.after(() => delete globalThis.window);
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, json: async () => manifest ?? ({ reactions: { 'early-bird-safe': 'safe.mp3' } }),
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
function readModel(path) {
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
    plot.load = path => path.startsWith('trees/') ? readModel(path) : new THREE.Group();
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

for (const [screen, start, end] of [
  ['goal', 'id="sel-pace"', '</label>'],
  ['victory', 'id="gameover-title"', 'id="gameover-standings"'],
]) {
  test(screen + ' shows the tie rule', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8').split(start)[1].split(end)[0];
    assert.match(html, /Ties: most money, then most groves, then most structures, then a shared crown/);
  });
}

test('loss summary keeps personal totals separate from winner standings', () => {
  const { state, $, showGameOver } = setup();
  const [human, winner] = state.players;
  winner.bucks = 99;
  winner.groves = Array(8).fill({});
  state.winnerId = winner.id;
  human.bucks = 27;
  state.stats.insurancePremiums = 15;
  showGameOver();
  const summary = $('gameover-summary').textContent;
  assert.doesNotMatch(summary, /\$99|8 groves/);
  assert.match(summary, /Your .*1 grove.*\$27.*\$15.*\$0/);
  const top = $('gameover-standings').children[0].children[1].children[0];
  assert.equal(top.children[0].children[0].textContent, '#1 ' + winner.name);
  assert.match(top.children[1].textContent, /\$99.*8 Groves/);
});

for (const [round, bucks, reason] of [[1, 10, /plant/i], [2, 4, /need \$5/i]]) {
  test('insurance refusal explains ' + reason, () => {
    const { state, $, renderActionDock } = setup();
    state.round = round;
    state.players[0].bucks = bucks;
    const button = $('btn-insure');
    renderActionDock();
    assert.equal(button.disabled, true);
    assert.match(button.textContent, reason);
    state.round = 10;
    state.eventDeck = [engine.EVENT_TEMPLATES.find(e => e.id === 'frost')];
    state.players[0].bucks = 5;
    renderActionDock();
    assert.equal(button.disabled, false);
    assert.match(button.textContent, /\+\$6\/lost grove/);
  });
}

test('insurance button confirms coverage after spending the last $5', () => {
  const { state, $, renderActionDock } = setup();
  state.round = 10;
  state.eventDeck = [engine.EVENT_TEMPLATES.find(e => e.id === 'frost')];
  state.players[0].bucks = 5;
  engine.applyPlayerAction(state, state.players[0], { type: 'buy_insurance' });
  renderActionDock();
  assert.match($('btn-insure').textContent, /Insured.*\+\$6\/lost grove/);
});

test('insurance button explains a used action', () => {
  const { state, $, renderActionDock } = setup();
  state.round = 2;
  engine.applyPlayerAction(state, state.players[0], { type: 'extra_work' });
  renderActionDock();
  assert.match($('btn-insure').textContent, /action used/i);
});

test('winter policy states payout per lost grove and Classic ignores bonuses', () => {
  const { state, $, renderActionDock, renderHud } = setup();
  state.round = 10;
  state.eventDeck = [engine.EVENT_TEMPLATES.find(e => e.id === 'frost')];
  for (const mode of ['classic', 'living']) {
    state.mode = mode;
    renderActionDock();
    renderHud();
    const unit = engine.getStormUnit(state);
    assert.ok($('insurance-badge').textContent.includes('+$' + unit + '/lost grove'));
    if (mode === 'classic') assert.doesNotMatch($('hud-season').title, /Frost Watch|\$6/);
    assert.ok($('btn-insure').textContent.includes('+$' + unit + '/lost grove'));
  }
});

test('phone Close-Up frames the farmer after switching and resizing', () => {
  const rect = { width: 390, height: 330 };
  const stage = new Orchard3DDiorama({ getBoundingClientRect: () => rect });
  const camera = new THREE.PerspectiveCamera();
  Object.assign(stage, {
    ready: true, camera, renderer: { setSize() {} },
    motes: { material: { uniforms: { sizeLimit: {} } } },
    targetCamPos: new THREE.Vector3(), targetCamLook: new THREE.Vector3(),
  });
  stage.resize();
  stage.setCameraPreset('closeup');
  const farmers = engine.CHARACTERS.map(({ id }) => {
    const model = readModel('characters/' + id + '.glb');
    model.scale.setScalar(1.38);
    model.position.set(-3.35, 0, 1.85);
    model.rotation.y = 0.56;
    model.updateMatrixWorld(true);
    return model.children[0];
  });
  for (const height of [330, 600, 844, 290]) {
    rect.height = height;
    stage.resize();
    camera.position.copy(stage.targetCamPos);
    camera.lookAt(stage.targetCamLook);
    camera.updateMatrixWorld();
    const point = new THREE.Vector3();
    for (const mesh of farmers) {
      const positions = mesh.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld).project(camera);
        assert.ok(Math.max(Math.abs(point.x), Math.abs(point.y)) < 1, 'cropped at ' + point.toArray());
      }
    }
  }
});

function delayedAudio(t, manifest) {
  const decoded = Promise.withResolvers();
  const played = [];
  const audio = audioFixture(t, class extends Context {
    decodeAudioData() { return decoded.promise; }
    createGain() {
      return { ...super.createGain(), gain: { cancelScheduledValues() {}, setTargetAtTime() {},
        setValueAtTime() {}, linearRampToValueAtTime() {} } };
    }
    createBufferSource() { return { connect() {}, start() { played.push(this.buffer); } }; }
  }, manifest);
  audio._tone = () => played.push('synth');
  window.setTimeout = fn => { window.tick = fn; return 1; };
  globalThis.document = { hidden: false };
  t.after(() => delete globalThis.document);
  return { audio, decoded, played };
}

test('first farmer click waits for voice decode', async t => {
  const { audio, decoded, played } = delayedAudio(t, { voices: { 'early-bird': ['bird.ogg'] } });
  audio.playVoice('early-bird', { force: true });
  await new Promise(setImmediate);
  assert.deepEqual(played, []);
  decoded.resolve('bird');
  await new Promise(setImmediate);
  assert.deepEqual(played, ['bird']);
});

test('music toggle waits for recorded season loop', async t => {
  const { audio, decoded, played } = delayedAudio(t, { music: { spring: 'spring.ogg' } });
  audio.musicEnabled = true;
  audio.unlock();
  audio.toggleMusic();
  await new Promise(setImmediate);
  audio.toggleMusic();
  window.tick();
  assert.equal(audio.musicStep, 0);
  decoded.resolve('spring');
  await new Promise(setImmediate);
  assert.deepEqual(played, ['spring']);
});

test('music reenabled during decode never doubles the loop', async t => {
  const { audio, decoded, played } = delayedAudio(t, { music: { spring: 'spring.ogg' } });
  audio.toggleMusic();
  await new Promise(setImmediate);
  audio.toggleMusic();
  audio.toggleMusic();
  window.tick();
  assert.deepEqual(played, []);
  decoded.resolve('spring');
  await new Promise(setImmediate);
  assert.deepEqual(played, ['spring']);
});

test('turning music back on cancels a stale season decode', async t => {
  const { audio, decoded, played } = delayedAudio(t, { music: { spring: 'spring.ogg', summer: 'summer.ogg' } });
  audio.toggleMusic();
  decoded.resolve('spring');
  await new Promise(setImmediate);
  const summer = Promise.withResolvers();
  audio.ctx.decodeAudioData = () => summer.promise;
  audio.musicFilter.frequency.setTargetAtTime = () => {};
  audio.setSeason('summer');
  audio.toggleMusic();
  audio.setSeason('spring');
  audio.toggleMusic();
  summer.resolve('summer');
  await new Promise(setImmediate);
  assert.deepEqual(played, ['spring']);
});

test('a failed recording still allows synth music', async t => {
  const { audio, decoded, played } = delayedAudio(t, { music: { spring: 'spring.ogg' } });
  audio.toggleMusic();
  await new Promise(setImmediate);
  decoded.reject(new Error('unsupported codec'));
  await new Promise(setImmediate);
  window.tick();
  assert.ok(played.includes('synth'));
});

test('phone chatter keeps suppressed lines in the sidebar', () => {
  const { $, state, beginRoll, postChatMessage } = setup(true);
  const post = text => postChatMessage({ charId: 'wise-owl', name: 'Owl', text });
  post('first');
  post('second');
  assert.equal($('banter-toast-stack').childElementCount, 1);
  beginRoll();
  assert.equal($('banter-toast-stack').childElementCount, 0);
  post('rolling');
  assert.equal($('banter-toast-stack').childElementCount, 0);
  state.phase = 'event';
  post('result');
  assert.equal($('banter-toast-stack').childElementCount, 0);
  assert.equal($('chat-list').childElementCount, 4);
});

test('Valley Chatter speaks a farmer\'s own line, never the player\'s and never a generic reply', () => {
  const { spoken, postChatMessage } = setup();
  const line = 'Hoo-hoo, welcome to another fine round in the valley! 🦉🌿';
  postChatMessage({ charId: 'wise-owl', name: 'You', text: line, isHuman: true, toast: false });
  postChatMessage({ charId: 'wise-owl', name: 'Owl', text: 'Hear, hear! Pass the cider! 🍎', toast: false });
  assert.deepEqual([...spoken], []);
  postChatMessage({ charId: 'wise-owl', name: 'Owl', text: line, toast: false });
  assert.deepEqual([...spoken], ['wise-owl-greet']);
});

test('a line built from live game state is text only, and looking up a clip draws no random number (#48)', () => {
  const { spoken, postChatMessage } = setup();
  const pitch = "I'm chasing Apple groves over here — ping the Trade Stall anytime! 🤝";
  const random = Math.random;
  let draws = 0;
  Math.random = () => { draws += 1; return random(); };
  try {
    postChatMessage({ charId: 'trader-fox', name: 'Fox', text: pitch, toast: false });
    assert.equal(chatterCue('trader-fox', pitch), null);
    assert.equal(chatterCue('wise-owl', 'Hoo-hoo, welcome to another fine round in the valley! 🦉🌿'), 'wise-owl-greet');
  } finally { Math.random = random; }
  assert.deepEqual([...spoken], []);
  assert.equal(draws, 0);
});

test('round one shows one objective and a warning before focusing the risky card', () => {
  const { $, state, renderActionDock } = setup();
  state.eventDeck = [engine.EVENT_TEMPLATES.find(e => e.id === 'frost')];
  state.nursery[0].fruitId = 'olive';
  renderActionDock();
  assert.equal($('nursery-label').textContent, '');
  const strip = $('turn-risk-strip');
  assert.match(strip.children[0].textContent, /Hard Frost/);
  assert.equal(strip.children[1].textContent, roundView.objective(state));
  const button = $('nursery-group').children[0];
  assert.equal(button.children[1].children[2].textContent, 'Roll 4 loses this grove and $5');
  button.focus();
  assert.match(strip.children[0].textContent, /threatens 1 Olive/);
});
