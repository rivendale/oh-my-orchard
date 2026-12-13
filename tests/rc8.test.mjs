import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as engine from '../engine.js';
import * as roundView from '../round-view.js';
import * as card from '../event-card.js';
import * as banter from '../banter.js';
import * as trophies from '../trophies.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const source = read('app.js');

// Run the app's wiring, rendering and dice callbacks with a manual animation clock.
function page(game = engine.createGame({ seed: 22 })) {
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
    addEventListener(type, fn) { this[type] = () => fn({ currentTarget: this }); }
    querySelectorAll() { return []; }
    querySelector() {}
    setAttribute() {}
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
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {},
    requestAnimationFrame(fn) { frame = fn; },
    setTimeout(fn, ms) { callbacks.set(ms, fn); return ms; },
    clearTimeout(ms) { callbacks.delete(ms); },
  };
  const cues = [], reactions = [];
  const diorama = { setSeason() {}, triggerCelebrate() { cues.push('jump'); },
    triggerTilt() { cues.push('tilt'); }, triggerStormShake() {} };
  const audio = new Proxy({ muted: false }, { get: (target, name) => name in target ? target[name]
    : (...args) => name === 'playReaction' ? reactions.push(args) : cues.push(name) });
  const ui = runInNewContext(source.slice(source.indexOf('let view3dEnabled'), source.indexOf('view3dEnabled = diorama.init()')) + `
    state = game;
    wireEvents();
    ({ $, getState: () => state, persistLiveGame, presentEventOutcome, renderAll, renderActionDock,
       renderTurnRiskStrip, structurePaybackNote, refreshResumeButton, getTopOpenModalId })
  `, { ...engine, ...roundView, ...card, ...banter, ...trophies, document, window, game,
    HTMLElement: Element, performance, audio, diorama, turntable: { setVisible() {}, showCharacter() {} }, vfx: { setMode() {} } });
  return { ...ui, cues, reactions, window, audio, run: ms => callbacks.get(ms)(), land: () => frame(performance.now() + 2000) };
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
