import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { OrchardAudio } from '../audio.js';
import * as engine from '../engine.js';
import * as roundView from '../round-view.js';
import * as card from '../event-card.js';
import * as banter from '../banter.js';
import * as trophies from '../trophies.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const source = read('app.js');

// Run the app's wiring, rendering and dice callbacks with a manual animation clock.
function page(game = engine.createGame({ seed: 22 }), reduced = false, audioOverride) {
  class Element {
    children = [];
    style = {};
    dataset = {};
    classes = new Set(['hidden']);
    classList = {
      contains: key => this.classes.has(key),
      add: key => this.classes.add(key),
      remove: key => this.classes.delete(key),
      toggle: (key, on) => on ? this.classes.add(key) : this.classes.delete(key),
    };
    set textContent(value) { this.text = value; this.children = []; }
    get textContent() { return this.text; }
    appendChild(node) { this.children.push(node); }
    append(...nodes) { this.children.push(...nodes); }
    replaceChildren(...nodes) { this.children = nodes; }
    addEventListener(type, fn) { this[type] = () => fn({ currentTarget: this, target: this }); }
    querySelectorAll() { return []; }
    querySelector() {}
    setAttribute(key, value) { this[key] = value; }
    getAttribute() {}
    removeAttribute() {}
    remove() {}
    pause() {}
    async play() {}
    focus() {}
  }
  const nodes = new Map();
  const document = {
    createElement: () => new Element(),
    createTextNode: textContent => ({ textContent }),
    getElementById(id) {
      if (id === 'little-sprouts') return null;
      if (!nodes.has(id)) nodes.set(id, new Element());
      return nodes.get(id);
    },
  };
  const callbacks = new Map();
  let frame;
  const window = {
    matchMedia: query => ({ matches: reduced && query.includes('reduced-motion'), addEventListener() {} }),
    addEventListener(key, fn) { this[key] = fn; },
    requestAnimationFrame(fn) { frame = fn; },
    setTimeout(fn, ms) { callbacks.set(ms, fn); return ms; },
    clearTimeout(ms) { callbacks.delete(ms); },
  };
  const cues = [], reactions = [], weather = [];
  const diorama = { setEnabled(on) { this.enabled = on; }, setSeason() {}, triggerCelebrate() { cues.push('jump'); },
    triggerTilt() { cues.push('tilt'); }, triggerStormShake() {}, syncState(data) { this.data = data; } };
  const audio = audioOverride ?? new Proxy({ muted: false }, { get: (target, name) => name in target ? target[name]
    : (...args) => name === 'playReaction' ? reactions.push(args) : cues.push(name) });
  const ui = runInNewContext(source.slice(source.indexOf('let view3dEnabled'), source.indexOf('view3dEnabled = diorama.init()')) + `
    state = game;
    wireEvents();
    ({ $, showFloat, renderCharacterPicker, openInventoryModal, renderHud, getState: () => state, persistLiveGame, presentEventOutcome, renderAll, renderActionDock,
       renderTurnRiskStrip, structurePaybackNote, refreshResumeButton, getTopOpenModalId })
  `, { ...engine, ...roundView, ...card, ...banter, ...trophies, document, window, game, localStorage: Object.getOwnPropertyDescriptor(globalThis, "localStorage")?.value,
    HTMLElement: Element, performance: { now: () => 0 }, audio, diorama, turntable: { setVisible() {}, showCharacter() {} }, vfx: { setMode(id) { weather.push(id); } } });
  return { ...ui, cues, reactions, weather, window, callbacks, diorama, audio,
    frame: ms => frame(ms), run: ms => callbacks.get(ms)(), land: () => frame(2000) };
}

function storage() {
  const map = new Map();
  globalThis.localStorage = { getItem: k => map.get(k), setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k) };
  return globalThis.localStorage;
}
test.afterEach(() => { delete globalThis.localStorage; });

test('seed 22 insurance pre-roll reload preserves all rolls, groves, balances and RNG', () => {
  storage();
  const ui = page();
  ui.renderAll();
  banter.generateEmojiReply(ui.getState(), 'wave');
  ui.$('nursery-group').children[0].click();
  ui.run(650);
  ui.land();
  ui.run(820);
  ui.$('btn-next-round').click();
  assert.equal(ui.$('btn-insure').disabled, false);
  ui.$('btn-insure').click();
  const pending = trophies.loadGameSnapshot();
  assert.ok(pending.players[0].insured);
  ui.run(360);
  const result = g => ({
    players: g.players.map(({ lastRoll, groves, bucks }) => ({ lastRoll, groves, bucks })),
    rng: g._rng.getState(),
  });
  const live = result(ui.getState());
  trophies.saveGameSnapshot(pending);
  const resumed = page();
  resumed.$('btn-resume-game').click();
  assert.deepEqual(result(resumed.getState()), live);
});

for (const [name, chat] of [
  ['emoji', g => banter.generateEmojiReply(g, 'party')],
  ['insurance', g => banter.generateActionBanter(g, 'buy_insurance')],
  ['round', g => banter.generateRoundBanter(g, g.lastOutcome)],
]) test(name + ' chatter leaves gameplay RNG alone', () => {
  const g = engine.createGame();
  engine.resolveRound(g);
  const before = g._rng.getState();
  chat(g);
  assert.equal(g._rng.getState(), before);
});

test('Events test dice and Next Round leave work usable', () => {
  storage();
  const g = engine.createGame();
  engine.resolveRound(g);
  const ui = page(g);
  ui.$('btn-reel').click();
  ui.$('btn-test-dice').click();
  ui.$('btn-next-round').click();
  ui.land();
  ui.run(820);
  if (g.phase === 'event') ui.$('btn-next-round').click();
  assert.equal(g.phase, 'action');
  assert.equal(ui.$('btn-work').disabled, false);
});

test('SecurityError on storage access still lets a new game play unsaved', () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true,
    get() { throw new DOMException('Blocked storage', 'SecurityError'); } });
  const ui = page();
  ui.refreshResumeButton();
  ui.$('sel-mode').value = 'living';
  ui.$('sel-pace').value = 'sprint';
  ui.$('btn-start-game').click();
  ui.$('nursery-group').children[0].click();
  ui.run(650);
  assert.equal(ui.getState().phase, 'event');
  trophies.clearGameSnapshot();
  assert.equal(trophies.loadGameSnapshot(), null);
});

const quota = { setItem() { throw new DOMException('Full', 'QuotaExceededError'); } };
test('snapshot writes report failure and success', () => {
  assert.equal(trophies.saveGameSnapshot({}, quota), false);
  assert.equal(trophies.saveGameSnapshot({}, storage()), true);
});
test('quota failures leave one persistent note until a successful save', () => {
  globalThis.localStorage = quota;
  const ui = page();
  ui.persistLiveGame();
  ui.persistLiveGame();
  ui.renderAll();
  const note = ui.$('save-warning');
  assert.equal(note.hidden, false);
  assert.equal(read('index.html').match(/Progress could not be saved/g)?.length, 1);
  storage();
  ui.persistLiveGame();
  assert.equal(note.hidden, true);
});

function finish(human, boom = false) {
  storage();
  const g = engine.createGame({ seed: 22 });
  g.players[human ? 0 : 1].bucks = 100;
  g.targets = { groves: 1, bucks: 50, endless: false };
  engine.resolveRound(g);
  assert.equal(g.winnerId, g.players[human ? 0 : 1].id);
  const result = g.lastOutcome.results[0];
  if (boom) {
    g.lastOutcome.event = engine.EVENT_TEMPLATES.find(e => e.id === 'riches');
    result.eventDelta = 10;
  } else {
    result.lostCount = 1;
    result.totalDelta = -5;
  }
  return [page(g), g.lastOutcome];
}

test('winning even on a hit celebrates with the win cue', () => {
  const [ui, outcome] = finish(true);
  ui.presentEventOutcome(outcome);
  assert.ok(ui.cues.includes('jump'));
  assert.ok(ui.cues.includes('playWin'));
});

test('rival victory even on a boom only tilts', () => {
  const [ui, outcome] = finish(false, true);
  ui.presentEventOutcome(outcome);
  assert.deepEqual(ui.cues.filter(c => ['jump', 'tilt', 'playWin'].includes(c)), ['tilt']);
  assert.deepEqual(ui.reactions, []);
});

for (const boundary of ['rival victory', 'new game']) {
  test('deferred boom reaction is discarded on ' + boundary, async () => {
    storage();
    const g = engine.createGame({ seed: 22 });
    g.eventDeck = [event('riches')];
    const safe = g.players[0].charId + '-safe';
    const load = Promise.withResolvers();
    const played = [];
    let ready = false, requested;
    const audio = Object.assign(new OrchardAudio(), {
      unlock() {}, duckAmbience() {}, setSeason() {}, playPlant() {}, playPop() {},
      bankReady: Promise.resolve(),
      bank: {
        voiceLoads: { get(id) { requested = id; return load.promise; } },
        hasVoice: id => ready && id === safe,
        playVoice: id => played.push(id),
      },
    });
    const ui = page(g, false, audio);
    ui.presentEventOutcome(engine.resolveRound(g));
    await Promise.resolve();
    assert.equal(requested, safe);
    if (boundary === 'rival victory') {
      engine.advanceToNextRound(g);
      g.players[1].bucks = 100;
      g.targets = { groves: 1, bucks: 50, endless: false };
      ui.presentEventOutcome(engine.resolveRound(g));
      assert.equal(g.winnerId, g.players[1].id);
      ui.run(900);
      assert.equal(ui.getTopOpenModalId(), 'gameover-modal');
    } else {
      ui.$('sel-mode').value = 'living';
      ui.$('sel-pace').value = 'sprint';
      ui.$('btn-start-game').click();
      assert.notEqual(ui.getState(), g);
    }
    ready = true;
    load.resolve();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(played, []);
  });
}

test('reduced motion and Sound off suppress match effects', () => {
  for (const human of [true, false]) {
    const [ui, outcome] = finish(human, true);
    ui.window.matchMedia = () => ({ matches: true });
    ui.audio.muted = true;
    ui.presentEventOutcome(outcome);
    assert.deepEqual(ui.cues.filter(c => ['jump', 'tilt', 'playWin'].includes(c)), []);
    assert.deepEqual(ui.reactions, []);
  }
});

function deliver(reduced) {
  storage();
  const g = engine.createGame({ pace: 'endless', seed: 22 });
  g.farmStand.completedOrders = 1;
  g.farmStand.currentOrder.items = [{ fruitId: 'apple', count: 1 }];
  g.players[0].groves = [{ id: 1, fruitId: 'apple' }];
  const ui = page(g);
  ui.window.matchMedia = () => ({ matches: reduced });
  ui.renderAll();
  ui.$('farm-stand-widget').children.at(-1).children.at(-1).click();
  assert.equal(g.farmStand.completedOrders, 2);
  return ui;
}

test('delivery crossing a tier shows gold tier name, jump and chime', () => {
  const ui = deliver(false);
  const pop = ui.$('float-layer').children[0];
  assert.match(pop.textContent, /Striped Awning Stall/);
  assert.match(pop.className, /gold/);
  assert.match(read('styles.css'), /\.float-pop\.gold\s*\{[^}]*background:\s*#ffda63/);
  assert.ok(ui.cues.includes('jump'));
  assert.ok(ui.cues.includes('playWin'));
});

test('reduced motion retains the upgrade name without jumping', () => {
  const ui = deliver(true);
  assert.ok(!ui.cues.includes('jump'));
  assert.match(ui.$('float-layer').children[0].textContent, /Striped Awning Stall/);
});

test('trade badge requires an accepted income gain and available trade', () => {
  const g = engine.createGame({ seed: 22, mode: 'classic' });
  g.round = 2;
  const [human, owl, fox] = g.players;
  human.groves = [{ id: 1, fruitId: 'olive' }];
  owl.groves = [{ id: 2, fruitId: 'cherry' }];
  fox.groves = [{ id: 3, fruitId: 'apple' }];
  const ui = page(g);
  function badge() {
    const snapshot = () => structuredClone({ ...engine.serializeState(g), savedAt: 0 });
    const before = snapshot();
    ui.renderActionDock();
    assert.deepEqual(snapshot(), before);
    return ui.$('btn-trade').children.some(n => n.textContent === '+$ deal');
  }
  assert.equal(badge(), true);
  human.tradedThisRound = true;
  assert.equal(badge(), false);
  human.tradedThisRound = false;
  fox.groves = [];
  assert.equal(badge(), false); // owl accepts, human gains nothing
  owl.groves[0].fruitId = 'apple';
  human.groves[0].fruitId = 'pear';
  assert.equal(badge(), false); // profitable but refused
});

test('844x390 trade card scrolls without shrinking the grid or clipping lists', () => {
  const css = read('styles.css');
  const short = css.split('@media (max-height: 520px)')[1] || '';
  assert.match(short, /\.trade-modal-card\s*\{[^}]*overflow-y: auto/);
  assert.match(short, /\.trade-grid\s*\{[^}]*flex: none/);
  assert.match(short, /\.trade-list\s*\{[^}]*max-height: none/);
});

test('reduced motion keeps the guidance hand at the source', () => {
  const js = read('little-sprouts.js');
  const hand = { style: {}, append() {}, animate() { assert.fail('moving hand'); } };
  const fly = runInNewContext(js.slice(js.indexOf('function fly('), js.indexOf('function showHint(')) + 'fly',
    { element: () => hand, picture() {}, window: { matchMedia: () => ({ matches: true }) } });
  const host = { append(item) { this.item = item; } };
  fly(host, 'hand', { x: 10, y: 20 }, { x: 50, y: 60 }, 1600);
  assert.equal(host.item, hand);
  assert.equal(hand.style.left, '10px');
});

test('reduced motion leaves petals visible and stationary', () => {
  const css = read('little-sprouts.css').split('@media (prefers-reduced-motion: reduce)')[1] || '';
  assert.match(css, /\.sprout-petal\s*\{[^}]*animation: none/);
  assert.match(css, /\.sprout-petal\s*\{[^}]*top: [0-9]/);
});

test('reduced motion suppresses 3D storm shudder', async () => {
  const { Orchard3DDiorama } = await import('../orchard-3d-stage.js');
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  try {
    const stage = new Orchard3DDiorama(null);
    stage.clock = { getElapsedTime: () => 1 };
    stage.triggerStormShake();
    assert.equal(stage.stormShakeUntil, 0);
  } finally { delete globalThis.window; }
});

test('human finish overrides the round voice with the farmer safe line', () => {
  const [ui, outcome] = finish(true);
  ui.presentEventOutcome(outcome);
  assert.deepEqual(ui.reactions, [[outcome.results[0].charId, 'safe']]);
});

test('rival tilt ends before standings and cancels a prior jump', async () => {
  const { Orchard3DDiorama } = await import('../orchard-3d-stage.js');
  const stage = new Orchard3DDiorama(null);
  stage.clock = { getElapsedTime: () => 1 };
  stage.triggerCelebrate();
  stage.triggerTilt();
  assert.equal(stage.celebrateUntil, 0);
  assert.ok(stage.tiltUntil > 1 && stage.tiltUntil <= 1.9);
});

function rivalWin() {
  const g = engine.createGame({ seed: 22 });
  g.players[1].bucks = 100;
  g.targets = { groves: 1, bucks: 50, endless: false };
  engine.resolveRound(g);
  assert.equal(g.winnerId, g.players[1].id);
  return g;
}

test('final save survives before and after presentation, resumes standings and continues', () => {
  storage();
  const g = rivalWin();
  const ui = page(g);
  ui.persistLiveGame();
  assert.equal(trophies.loadGameSnapshot()?.phase, 'gameover');
  ui.presentEventOutcome(g.lastOutcome);
  const resumed = page();
  resumed.refreshResumeButton();
  assert.equal(resumed.$('btn-resume-game').classList.contains('hidden'), false);
  assert.match(resumed.$('btn-resume-game').textContent, /View Last Result/);
  resumed.$('btn-resume-game').click();
  assert.equal(resumed.getTopOpenModalId(), 'gameover-modal');
  assert.equal(resumed.$('gameover-standings').children.length, g.players.length);
  assert.deepEqual(resumed.getState().winnerIds, g.winnerIds);
  resumed.$('btn-keep-endless').click();
  const next = trophies.loadGameSnapshot();
  assert.equal(next.phase, 'action');
  assert.equal(next.pace, 'endless');
  assert.equal(next.round, g.round + 1);
  resumed.refreshResumeButton();
  assert.match(resumed.$('btn-resume-game').textContent, /Resume/);
});

test('resuming before the final presentation still awards the win trophy', () => {
  storage();
  const g = engine.createGame({ seed: 22 });
  g.players[0].bucks = 100;
  g.targets = { groves: 1, bucks: 50, endless: false };
  engine.resolveRound(g);
  assert.equal(g.winnerId, 'human');
  page(g).persistLiveGame();
  const resumed = page();
  resumed.$('btn-resume-game').click();
  assert.ok(trophies.loadUnlockedTrophies().has('top-orchard'));
  resumed.$('btn-play-again').click();
  assert.equal(trophies.loadGameSnapshot().phase, 'gameover');
  resumed.$('sel-mode').value = 'living';
  resumed.$('sel-pace').value = 'sprint';
  resumed.$('btn-start-game').click();
  assert.equal(trophies.loadGameSnapshot().phase, 'action');
});

test('finished saves restore shared winners and reject unqualified finishes', () => {
  const snap = engine.serializeState(rivalWin());
  snap.players[0].bucks = snap.players[1].bucks;
  snap.players[0].groves = snap.players[1].groves;
  snap.winnerIds.unshift('human');
  snap.winnerId = 'human';
  assert.deepEqual(engine.deserializeState(snap)?.winnerIds, snap.winnerIds);
  snap.targets.bucks = 1000;
  assert.equal(engine.deserializeState(snap), null);
});

test('rival victory has no win cue', () => {
  storage();
  const g = rivalWin();
  const ui = page(g);
  ui.presentEventOutcome(g.lastOutcome);
  assert.ok(!ui.cues.includes('playWin'));
});

const headers = read('scripts/build.mjs');
test('OpenGame frame ancestors', () => {
  assert.equal(headers.match(/frame-ancestors [^;]+/)[0],
    "frame-ancestors 'self' https://opengame.io https://*.opengame.io https://opengame.gg https://*.opengame.gg");
});
test('no conflicting frame deny', () => assert.ok(!headers.includes('X-Frame-Options')));

test('planting preview cannot promise insurance', () => {
  const g = engine.createGame();
  g.eventDeck = [engine.EVENT_TEMPLATES.find(e => e.id === 'frost')];
  const ui = page(g);
  ui.renderTurnRiskStrip(roundView.saplingPreview(g, 'olive', 5));
  assert.match(ui.$('turn-risk-strip').children[0].textContent, /Uninsured if planted this turn/);
});
test('Classic dock lists all main actions', () => {
  const g = engine.createGame({ mode: 'classic' });
  g.round = 2;
  const ui = page(g);
  ui.renderActionDock();
  assert.equal(ui.$('nursery-label').textContent, 'Blind events · Buy a card, insure or work');
});
const vane = engine.STRUCTURE_BY_ID['weather-vane'];
for (const [label, actual, expected] of [
  ['Vane forecast', vane.desc, 'See this round and the next two events in the forecast'],
  ['Vane bonus', page().structurePaybackNote(vane, engine.createGame().players[0]), 'Earn $1 whenever your storm roll misses'],
  ['Scarecrow', engine.STRUCTURE_BY_ID.scarecrow.desc, 'Protects one matching grove from each direct hit'],
  ['Dealmaker', trophies.TROPHY_BY_ID['master-trader'].desc, 'Complete three accepted swaps'],
  ['Open Graph', read('index.html').split('og:description')[1].split('>')[0], 'Eight animated valley events'],
  ['README', read('README.md').split('Almanac forecast')[1].split(')')[0], 'rounds'],
]) test(label, () => assert.ok(actual.includes(expected), actual));

const event = id => engine.EVENT_TEMPLATES.find(e => e.id === id);
function storm(count = 1) {
  const g = engine.createGame({ seed: 22 });
  g.eventDeck = [event('frost')];
  g.players[0].groves = Array.from({ length: count }, (_, slot) => ({ id: slot + 1, slot, fruitId: 'olive' }));
  return g;
}

for (const count of [1, 2]) test('M6 Scarecrow protects first of ' + count, () => {
  const g = storm(count), human = g.players[0];
  human.structures.push('scarecrow');
  const ui = page(g);
  ui.diorama.ready = true;
  ui.renderAll();
  const rows = engine.getOrchardSummary(human, g, g.eventDeck[0]).rows;
  assert.equal(rows.find(r => r.fruitId === 'olive').isThreatened, count > 1);
  const plots = ui.$('plots-layer').children;
  for (let i = 0; i < count; i++) {
    assert.equal(plots[i].children[1].children[0].includes('⚠'), i > 0);
    assert.equal(ui.diorama.data.threatenedIds.has(i + 1), i > 0);
  }
});

test('M7 insured pre-roll inventory shows claim', () => {
  storage();
  const ui = page(storm());
  ui.getState().round = 2;
  ui.$('btn-insure').click();
  assert.ok(ui.getState().players[0].insured);
  ui.openInventoryModal();
  const note = ui.$('inventory-exposure-note').textContent;
  assert.match(note, /insured.*\+\$5/i);
  assert.doesNotMatch(note, /penalty/);
});

for (const path of ['btn-close-reel', 'btn-test-dice', 'Escape', 'reel-modal']) {
  test('M8 restore weather on ' + path, () => {
    const g = storm();
    g.phase = 'event';
    g.currentEvent = event('sunny');
    const ui = page(g);
    ui.$('btn-reel').click();
    ui.$('reel-grid').children[0].click();
    if (path === 'Escape') ui.window.keydown({ key: path, preventDefault() {} });
    else ui.$(path).click();
    assert.equal(ui.weather.at(-1), 'sunny');
    assert.equal(ui.getTopOpenModalId(), null);
  });
}

test('M9 reduced die fades on its landing face', () => {
  const ui = page(storm(), true);
  ui.$('btn-test-dice').click();
  const cube = ui.$('dice-cube');
  ui.frame(100);
  const wrap = ui.$('dice-cube-wrap');
  const mid = cube.style.transform, opacity = Number(wrap.style.opacity);
  assert.equal(cube.style.opacity, undefined, 'opacity flattens the 3D faces');
  ui.land();
  assert.equal(mid, cube.style.transform);
  assert.ok(opacity > 0 && opacity < 1);
  assert.equal(Number(wrap.style.opacity), 1);
});

const css = read('styles.css');
test('M11 farmer list scrolls independently on short desktops', () => {
  const rules = css.match(/\.sidebar \.rival-list\s*\{([^}]*)/s)?.[1] ?? '';
  assert.match(rules, /max-height:\s*\d+vh/);
  assert.match(rules, /overflow-y:\s*auto/);
});
for (const count of [0, 1, 2]) test('M14 finite forecast with ' + count + ' cards', () => {
  const g = storm();
  g.eventDeck = Array(count).fill(event('frost'));
  if (count === 2) g.players[0].structures.push('weather-vane');
  const ui = page(g);
  ui.renderHud();
  const forecast = ui.$('hud-forecast').textContent;
  assert.match(forecast, /reshuffles soon/i);
  if (count) assert.ok(forecast.includes(event('frost').name));
});

test('N1 queued floats occupy separate rows', () => {
  const ui = page();
  ui.showFloat('one');
  ui.showFloat('two');
  ui.run(420);
  assert.equal(ui.$('float-layer').children.length, 2);
  assert.match(css.match(/\.float-layer\s*\{([^}]*)/s)[1], /flex-direction:\s*column/);
  assert.doesNotMatch(css.match(/\.float-pop\s*\{([^}]*)/s)[1], /position:\s*absolute/);
});
test('N2 new game removes mounted and pending floats', () => {
  storage();
  const ui = page();
  ui.showFloat('old');
  ui.showFloat('queued');
  ui.$('sel-mode').value = 'living';
  ui.$('sel-pace').value = 'sprint';
  ui.$('btn-start-game').click();
  assert.equal(ui.$('float-layer').children.length, 0);
  assert.ok(!ui.callbacks.has(420));
  ui.showFloat('fresh');
  assert.equal(ui.$('float-layer').children[0].textContent, 'fresh');
});
test('N5 farmer selection updates pressed state', () => {
  const ui = page();
  ui.renderCharacterPicker();
  const grid = ui.$('char-grid');
  grid.children[2].click();
  grid.children.forEach((btn, i) => assert.equal(btn['aria-pressed'], String(i === 2)));
});
test('#35.2 float stays above dice', () => {
  const z = selector => Number(css.split(selector + ' {')[1].split('}')[0].match(/z-index:\s*(\d+)/)[1]);
  assert.ok(z('.float-layer') > z('.dice-overlay'));
});
test('#35.3 app delays planting roll by 650 ms', () => {
  storage();
  const ui = page();
  ui.renderAll();
  ui.$('nursery-group').children[0].click();
  assert.ok(ui.callbacks.has(650), 'missing 650 ms callback');
  assert.equal(ui.getState().phase, 'action');
  ui.run(650);
  assert.ok(ui.cues.includes('playDiceRoll'));
});

for (const tone of ['sunny', 'riches', 'hit', 'safe', 'insured', 'receipt']) {
  test('#35 app presents ' + tone, () => {
    storage();
    const g = storm();
    const boom = ['sunny', 'riches'].includes(tone);
    if (boom) g.eventDeck = [event(tone)];
    const outcome = engine.resolveRound(g);
    const human = outcome.results[0];
    human.lostCount = Number(['hit', 'insured'].includes(tone));
    human.insured = tone === 'insured';
    const ui = page(g);
    ui.presentEventOutcome(outcome);
    if (tone === 'receipt') {
      assert.ok(human.receiptLine);
      assert.equal(ui.$('event-receipt').textContent, 'Your Round 1 Receipt: ' + human.receiptLine);
      assert.doesNotMatch(ui.$('event-receipt').className, /hidden/);
    } else assert.deepEqual(ui.reactions, [[human.charId, boom ? 'safe' : tone]]);
  });
}

test('#35.5 empty Sunny Day die stamp', () => {
  storage();
  const g = storm(0);
  g.round = 2;
  g.eventDeck = [event('sunny')];
  const ui = page(g);
  ui.$('btn-work').click();
  ui.run(360);
  ui.land();
  assert.match(ui.$('dice-verdict').textContent, /SUNNY DAY/);
});

for (const id of ['sunny', 'riches']) test('O03 ' + id + ' warns before spending the action', () => {
  const g = storm();
  g.round = 2;
  g.eventDeck = [event(id)];
  const ui = page(g);
  ui.renderActionDock();
  const button = ui.$('btn-insure');
  assert.equal(button.disabled, false);
  assert.match(button.textContent, /pays nothing this round.*main action/i);
  g.mode = 'classic';
  ui.renderActionDock();
  assert.match(button.textContent, /\+\$5\/lost grove/);
  g.mode = 'living';
  button.click();
  assert.equal(g.players[0].bucks, 5);
  assert.ok(g.players[0].actedThisRound);
  for (const node of [button, ui.$('insurance-badge'), ui.$('float-layer').children[0]]) {
    assert.match(node.textContent, /pays nothing this round/i);
  }
});

test('O04 winter sapling and unhovered safe strip', () => {
  const g = storm(0);
  g.round = 10;
  g.nursery[0].fruitId = 'olive';
  const ui = page(g);
  ui.renderActionDock();
  assert.match(ui.$('nursery-group').children[0].children[1].children[2].textContent, /Roll 4 loses this grove and \$6/);
  assert.match(ui.$('turn-risk-strip').children[0].textContent, /Current groves/);
});

test('O09 settled save names the destination round', () => {
  storage();
  const g = storm();
  engine.resolveRound(g);
  page(g).persistLiveGame();
  const ui = page();
  ui.refreshResumeButton();
  assert.match(ui.$('btn-resume-game').textContent, /Start Round 2/);
  ui.$('btn-resume-game').click();
  assert.equal(ui.getState().round, 2);
});

for (const [round, bonus, total] of [[7, '2 Autumn', 18], [4, '4 Summer', 20]]) {
  test('O10 Sunny preview round ' + round, () => {
    const g = storm(0);
    g.round = round;
    g.eventDeck = [event('sunny')];
    g.players[0].groves = Array.from({ length: 4 }, () => ({ fruitId: 'apple' }));
    const ui = page(g);
    ui.renderTurnRiskStrip();
    const text = () => ui.$('turn-risk-strip').children[0].textContent;
    assert.ok(text().includes('$8 × 2 + $' + bonus + ' = $' + total + ' harvest'), text());
    ui.renderTurnRiskStrip({ fruitId: 'apple' });
    assert.ok(text().includes('= $' + (total + (round === 4 ? 5 : 4)) + ' harvest'), text());
  });
}

test('O11 delivery survives save and appears between opening balance and action', () => {
  const g = deliver(false).getState();
  const reward = g.players[0].bucks - 10;
  engine.applyPlayerAction(g, g.players[0], { type: 'buy_nursery', nurseryIndex: 0 });
  const resumed = engine.deserializeState(JSON.parse(JSON.stringify(engine.serializeState(g))));
  const line = card.shortReceipt(engine.resolveRound(resumed).results[0].receipt);
  assert.ok(line.startsWith('$10 +$' + reward + ' stand − $5 planting'), line);
});

test('O13 First Sprout waits for result text outside the roll overlay', () => {
  storage();
  const ui = page();
  ui.renderAll();
  ui.$('nursery-group').children[0].click();
  ui.run(420);
  ui.run(650);
  const floats = ui.$('float-layer').children.map(n => n.textContent).join(' ');
  assert.doesNotMatch(floats, /Trophy/);
  ui.land();
  ui.run(820);
  assert.match(ui.$('event-trophies').textContent, /First Sprout/);
});

test('O15 Scarecrow explains winter even in spring', () => {
  const g = storm();
  const note = page(g).structurePaybackNote(engine.STRUCTURE_BY_ID.scarecrow, g.players[0]);
  assert.match(note, /Saves one matching grove and its penalty, including \$6 in winter/);
});

for (const fruit of ['Apple', 'Orange', 'Olive', 'Pear']) test('O16 Almanac ' + fruit, () => {
  for (const type of ['buy_nursery', 'buy_mystery']) {
    const g = storm();
    g.nursery[0].fruitId = g.orchardDeck.at(-1).fruitId = fruit.toLowerCase();
    engine.applyPlayerAction(g, g.players[0], { type, nurseryIndex: 0 });
    const phrase = (fruit === 'Pear' ? 'a ' : 'an ') + fruit;
    assert.ok(g.log[0].text.includes(phrase), g.log[0].text);
  }
});

for (const ev of engine.EVENT_TEMPLATES) test('O17 one Next Round click after ' + ev.name, () => {
  const g = storm();
  g.eventDeck = [ev];
  const ui = page(g);
  ui.presentEventOutcome(engine.resolveRound(g));
  ui.$('btn-next-round').click();
  assert.equal(g.round, 2);
  assert.equal(g.phase, 'action');
});

test('O18 visible result names the grove and actual capped loss', () => {
  const g = engine.createGame({ seed: 1 });
  g.eventDeck = [event('frost')];
  g.nursery[0].fruitId = 'olive';
  g.players[0].bucks = 6;
  engine.applyPlayerAction(g, g.players[0], { type: 'buy_nursery', nurseryIndex: 0 });
  const ui = page(g);
  ui.presentEventOutcome(engine.resolveRound(g));
  assert.equal(ui.$('event-loss').textContent, 'Lost 1 Olive grove to Hard Frost (−$1)', ui.$('event-summary').textContent);
});

test('O14 lighter view and keeping 3D both remember the decision', () => {
  storage();
  const ui = page();
  ui.diorama.ready = true;
  assert.equal(typeof ui.diorama.onSlowFrames, 'function');
  ui.diorama.onSlowFrames();
  assert.equal(ui.$('view-offer').classList.contains('hidden'), false);
  ui.$('use-lighter').click();
  assert.equal(ui.diorama.enabled, false);
  const fresh = page();
  assert.equal(fresh.diorama.enabled, false);
  assert.equal(fresh.diorama.onSlowFrames, undefined);
  fresh.diorama.ready = true;
  fresh.$('btn-view3d').click();
  assert.equal(fresh.diorama.enabled, true);
  assert.equal(page().diorama.onSlowFrames, undefined);
});

test('O14 declining the offer keeps the 3D board and suppresses the next offer', () => {
  storage();
  const ui = page();
  ui.diorama.ready = true;
  ui.diorama.onSlowFrames();
  ui.$('keep-3d').click();
  assert.equal(ui.diorama.enabled, true);
  assert.equal(ui.$('view-offer').classList.contains('hidden'), true);
  assert.equal(page().diorama.onSlowFrames, undefined);
});
