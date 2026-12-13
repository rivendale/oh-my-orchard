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
  const cues = [];
  const audio = new Proxy({}, { get: (_, name) => () => cues.push(name) });
  const ui = runInNewContext(source.slice(source.indexOf('let view3dEnabled'), source.indexOf('view3dEnabled = diorama.init()')) + `
    state = game;
    wireEvents();
    ({ $, getState: () => state, persistLiveGame, presentEventOutcome, renderAll, renderActionDock,
       renderTurnRiskStrip, structurePaybackNote, refreshResumeButton, getTopOpenModalId })
  `, { ...engine, ...roundView, ...card, ...banter, ...trophies, document, window, game,
    HTMLElement: Element, performance, audio, diorama: { setSeason() {} }, turntable: { setVisible() {}, showCharacter() {} }, vfx: { setMode() {} } });
  return { ...ui, cues, run: ms => callbacks.get(ms)(), land: () => frame(performance.now() + 2000) };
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
  resumed.$('btn-resume-game').click();
  assert.equal(resumed.getTopOpenModalId(), 'gameover-modal');
  assert.equal(resumed.$('gameover-standings').children.length, g.players.length);
  assert.deepEqual(resumed.getState().winnerIds, g.winnerIds);
  resumed.$('btn-keep-endless').click();
  const next = trophies.loadGameSnapshot();
  assert.equal(next.phase, 'action');
  assert.equal(next.pace, 'endless');
  assert.equal(next.round, g.round + 1);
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
    "frame-ancestors 'self' https://opengame.io https://*.opengame.io https://*.opengame.gg");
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
