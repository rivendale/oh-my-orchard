import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const check = (name, run) => test(name, async () => run(await import('../little-sprouts.js')));
const fruits = ['apple', 'orange', 'cherry', 'plum', 'pear', 'olive'];

check('pick a friend, fill five baskets, replay or switch', ({ start, tap, prompt }) => {
  let s = start();
  assert.equal(s.friend, 'farmhand-bunny');
  assert.equal(prompt(s), 1);
  s = tap(s, 'early-bird');
  assert.equal(s.step, 'friend');
  s = tap(s, 'play');
  for (let i = 0; i < 5; i++) {
    assert.equal(s.step, 'plant');
    assert.equal(s.baskets, i);
    s = tap(s, s.fruit);
    assert.equal(prompt(s), 10);
    s = tap(s, 'water');
    assert.deepEqual(s.feedback, [11]);
    const weather = ['sun', 'umbrella', 'scarecrow'][i % 3];
    assert.equal(prompt(s), 12 + i % 3);
    assert.equal(tap(s, 'basket').step, 'wait');
    s = tap(s, weather);
    assert.deepEqual(s.feedback, [15]);
    assert.equal(prompt(s), 16);
    s = tap(s, 'basket');
  }
  assert.equal(s.step, 'picnic');
  assert.equal(s.baskets, 5);
  assert.equal(prompt(s), 22);
  assert.equal(tap(s, 'again').friend, 'early-bird');
  assert.equal(tap(s, 'again').baskets, 0);
  assert.equal(tap(s, 'home').step, 'friend');
});

check('each plant line names a fruit among three distinct choices', ({ start, tap, prompt }) => {
  for (let i = 0; i < 6; i++) {
    const s = tap(start(), 'play', () => (i + .1) / 6);
    assert.equal(new Set(s.offer).size, 3);
    assert.equal(s.offer.length, 3);
    assert.ok(s.offer.includes(fruits[i]));
    assert.equal(prompt(s), i + 4);
  }
});

check('wrong fruit stays put, rings and recasts only the recorded plum/apple pair', ({ start, tap, prompt }) => {
  for (const fruit of fruits) for (const wrong of fruits) {
    if (fruit === wrong) continue;
    const s = { ...start(), step: 'plant', fruit, offer: [wrong, fruit, fruits.find(f => f !== wrong && f !== fruit)] };
    const next = tap(s, wrong);
    assert.equal(next.step, 'plant');
    assert.equal(next.hint, true);
    assert.equal(next.fruit, fruit);
    assert.deepEqual(next.feedback, wrong === 'plum' && fruit === 'apple' ? [20] : []);
    assert.equal(prompt(next), prompt(s));
    assert.equal(tap(next, fruit).hint, false);
  }
});

check('only apples get line seventeen', ({ start, tap }) => {
  for (const fruit of fruits) {
    const s = tap({ ...start(), step: 'harvest', fruit }, 'basket');
    assert.deepEqual(s.feedback, [fruit === 'apple' ? 17 : 21]);
  }
});

check('quiet time boundaries and manual wait', ({ timing }) => {
  assert.deepEqual(timing(6999), { hint: false, repeat: false });
  assert.deepEqual(timing(7000), { hint: true, repeat: false });
  assert.equal(timing(7999).repeat, false);
  assert.equal(timing(8000).repeat, true);
  assert.equal(timing(4999, 5).repeat, false);
  assert.equal(timing(5000, 5).repeat, true);
  assert.deepEqual(timing(1e9, 'manual'), { hint: false, repeat: false });
});

check('short gear presses refused', ({ canOpen }) => {
  assert.equal(canOpen(1499), false);
  assert.equal(canOpen(1500), true);
});

check('reject currency, prices and digits before rendering', ({ safeText }) => {
  for (const value of ['$','£','💰','Price','money','bucks','R2','８',5]) assert.throws(() => safeText(value));
  assert.equal(safeText('⭐⭐☆☆☆'), '⭐⭐☆☆☆');
});

check('focus paths and first-listen counts', ({ start, tap, prompt }) => {
  const plant = focus => tap({ ...start(), focus }, 'play', () => 0);
  let s = plant('Listen & Plant');
  assert.equal(tap(s, s.fruit, Math.random, false).listened, 0);
  s = tap(s, s.fruit);
  assert.equal(s.baskets, 1);
  assert.equal(s.listened, 1);
  s = plant('Plan Ahead');
  assert.equal(tap(tap(s, s.fruit), 'water').step, 'harvest');
  s = plant('Rhymes & Colors');
  assert.equal(prompt({ ...s, fruit: 'pear' }), 18);
  assert.equal(prompt({ ...s, fruit: 'orange' }), 19);
});

check('audio bank schedules both ducks before speech and respects quiet', ({ speak }) => {
  const events = [];
  const gain = { cancelScheduledValues() {}, setValueAtTime: (...args) => events.push(args) };
  const src = { connect() {}, start: t => events.push(['start', t]) };
  const audio = { ctx: { currentTime: 2, createBufferSource: () => src },
    bank: { voiceBus: {} }, musicDuck: { gain }, ambienceDuck: { gain } };
  for (const quiet of [false, true]) {
    events.length = 0;
    speak(audio, {}, quiet);
    const level = quiet ? 0 : 10 ** (-30 / 20);
    assert.deepEqual(events, [[level, 2], [level, 2], ['start', 2.15]]);
    src.onended();
    assert.deepEqual(events.slice(-2), Array(2).fill([quiet ? 0 : 1, 2]));
  }
});

check('all numbered narrator clips and bunny are installed', ({ start }) => {
  const manifest = kind => JSON.parse(readFileSync('assets/' + kind + '/manifest.json'));
  const lines = manifest('audio').narrator;
  assert.equal(Object.keys(lines).length, 23);
  for (let i = 1; i <= 23; i++) {
    assert.ok(lines[i].startsWith('narrator/narrator-' + String(i).padStart(2, '0') + '-'));
    assert.ok(statSync('assets/audio/' + lines[i]).size > 0);
  }
  const bunny = 'characters/' + start().friend + '.glb';
  assert.equal(manifest('models').models[bunny], statSync('assets/models/' + bunny).size);
});

// Laptop's read of #22: Chrome honors a dialog's cancel preventDefault only with user activation between presses,
// so the third Escape (or Android back) CLOSES the dialog. The mode must reopen it unless the exit was deliberate.
function fakeDialog() {
  const d = { open: true, opened: 0, returnValue: '' };
  d.showModal = () => { d.open = true; d.opened += 1; };
  d.close = () => { if (!d.open) return; d.open = false; d.onclose?.({ target: d }); };
  d.escape = (honored) => { const e = { target: d, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    d.oncancel?.(e); if (!honored || !e.defaultPrevented) d.close(); };
  return d;
}
check('Escape or back can never leave the mode on a blank screen', ({ guardDialog }) => {
  const d = fakeDialog();
  let leaving = false;
  guardDialog(d, () => leaving);
  d.escape(true); d.escape(true); d.escape(false); // the third press is not honored by the browser
  assert.equal(d.open, true, 'dialog reopened after a forced close');
  assert.equal(d.opened, 1);
  leaving = true; d.close();
  assert.equal(d.open, false, 'a deliberate exit stays closed');
  assert.equal(d.opened, 1);
});

check('all seven friends selectable with matching portraits', ({ start, tap }) => {
  for (const id of ['banker-cat','wise-owl','early-bird','trader-fox','lucky-dog','worker-bee','farmhand-bunny']) {
    assert.equal(tap(start(), id).friend, id);
    assert.ok(statSync('assets/characters/' + id + '.png').size > 0);
  }
});

for (const drag of [false, true]) {
  check((drag ? 'drag' : 'tap') + ' completes planting, pats, drops, both geese and individual fruit',
    ({ start, tap, interact, settle }) => {
      let s = tap({ ...start(), baskets: 2 }, 'play');
      const act = (id, dest) => { s = interact(s, id, drag ? dest : undefined); };
      const finish = step => {
        s = settle(s, 2000, true);
        assert.equal(s.step, step);
      };
      assert.equal(interact(s, s.fruit, 'basket'), s);
      act(s.fruit, 'hole');
      assert.equal(s.pats, 0);
      act('pat');
      assert.equal(s.pats, 1);
      act('pat');
      finish('water');
      for (let i = 1; i <= 3; i++) {
        act('water', 'tree');
        assert.equal(s.drops, i);
      }
      finish('wait');
      act('goose-b');
      assert.equal(interact(s, 'goose-b'), s);
      act('goose-a');
      finish('harvest');
      for (const id of ['right','left','top']) {
        act(id, 'basket');
        assert.equal(interact(s, id), s);
      }
      assert.equal(s.baskets, 3);
      finish('plant');
    });
}

check('celebration blocks actions and prompts until both animation and line finish',
  ({ start, interact, settle, prompt }) => {
    const s = interact({ ...start(), step: 'water', drops: 2 }, 'water');
    assert.equal(prompt(s), null);
    assert.equal(interact(s, 'water'), s);
    assert.equal(settle(s, 1999, true), s);
    assert.equal(settle(s, 4000, false), s);
    assert.equal(prompt(settle(s, 2000, true)), 12);
  });

const replay = api => api.tap({ ...api.start(), step: 'picnic', baskets: 5 }, 'again');
check('guided first basket, delayed help thereafter, open on picnic replay', api => {
  const s = api.tap(api.start(), 'play');
  assert.equal(api.guided(s), true);
  for (const baskets of [1,2,3,4]) assert.equal(api.guided({ ...s, baskets }), false);
  assert.equal(api.guided(replay(api)), false);
  assert.equal(replay(api).open, true);
});

check('plot switches move only tree data in either direction', api => {
  const meadow = replay(api);
  const planted = api.interact(meadow, 'pear');
  const next = api.selectPlot(planted, 1);
  assert.deepEqual(next.other, {
    ...meadow.other, fruit: 'pear', pats: 0, firstListen: true,
  });
  // Even a stale whole-state snapshot must not roll back shared progress.
  const shared = { baskets: 3, turns: 7, listened: 5, friend: 'wise-owl', focus: 'Plan Ahead' };
  const restored = api.selectPlot({ ...next, ...shared, other: planted }, 0);
  assert.deepEqual(restored, { ...planted, ...shared });
});

check('plot selection refuses closed, pending, picnic, current and invalid plots', api => {
  const s = replay(api);
  const closed = api.tap(api.start(), 'play');
  const pending = { ...s, pending: s };
  const picnic = { ...s, step: 'picnic' };
  for (const [state, index, reason] of [
    [closed, 1, 'closed'], [pending, 1, 'pending'], [picnic, 1, 'picnic'],
    [s, 0, 'current'], [s, -1, 'negative'], [s, 2, 'out of range'],
  ]) assert.equal(api.selectPlot(state, index), state, reason);
});

check('weather ignores blocked turns and plots that are not growing', api => {
  const s = replay(api);
  const growing = { ...s.other, step: 'growing', fruit: 'pear' };
  const closed = { ...s, ...growing, open: false };
  assert.equal(api.arrive(closed, 0, () => 0), closed, 'closed');
  for (const [reason, state] of [
    ['pending', { ...s, other: growing, pending: s }],
    ['picnic', { ...s, other: growing, step: 'picnic' }],
    ['empty', s],
  ]) assert.equal(api.arrive(state, 1, () => 0), state, reason);
  assert.equal(api.prompt({ ...s, ...growing }), null);
});

check('only offered seeds and the current action count toward a turn', api => {
  const s = api.tap(api.start(), 'play', () => 0);
  const open = replay(api);
  assert.equal(api.interact(open, 'pat'), open);
  assert.equal(api.tap(s, 'olive'), s);
  assert.equal(api.interact(s, 'olive'), s);
  const wrong = s.offer.find(id => id !== s.fruit);
  const hinted = api.interact(s, wrong);
  assert.equal(hinted.hint, true);
  const later = api.interact({ ...s, baskets: 1 }, wrong);
  assert.equal(later.hint, false);
  assert.equal(later.pats, null);
  assert.equal(api.interact(s, s.fruit, undefined, false).firstListen, false);
  const planted = api.interact(hinted, s.fruit);
  assert.equal(api.prompt(planted), 23);
  assert.equal(api.interact(planted, s.fruit), planted);
  assert.equal(api.interact(planted, 'pat', 'hole'), planted);
  const watering = api.interact(api.interact(planted, 'pat'), 'pat').pending;
  assert.equal(watering.listened, 0);
  assert.equal(api.interact(watering, 'pat'), watering);
});

check('home preserves the meadow unlock and chosen friend', api => {
  const picnic = { ...replay(api), step: 'picnic', friend: 'wise-owl', focus: 'Plan Ahead' };
  assert.equal(api.tap(picnic, 'play'), picnic);
  const home = api.tap(picnic, 'home');
  assert.equal(home.focus, 'Plan Ahead');
  assert.equal(api.tap(home, 'water'), home);
  assert.equal(home.friend, 'wise-owl');
  const open = api.tap(home, 'play');
  assert.equal(open.open, true);
  assert.equal(api.prompt(open), 2);
  assert.equal(api.tap({ ...open, step: 'water' }, 'water').step, 'growing');
  const seed = api.interact({ ...open, focus: 'Listen & Plant' }, 'pear');
  assert.equal(api.tap(seed, 'pear').step, 'water');
});

check('open plots keep independent choices and weather arrives without a tap', api => {
  const { interact, settle, selectPlot, arrive } = api;
  let s = replay(api);
  const finish = id => { s = settle(interact(s, id), 2000, true); };
  finish('pear');
  finish('pat');
  finish('pat');
  for (let i = 0; i < 3; i++) finish('water');
  assert.equal(s.step, 'growing');
  s = selectPlot(s, 1);
  finish('olive');
  s = selectPlot(arrive(s, 0, () => .5), 0);
  assert.equal(s.fruit, 'pear');
  assert.equal(s.step, 'wait');
  finish('cloud');
  assert.equal(s.step, 'harvest');
  assert.equal(selectPlot(s, 1).fruit, 'olive');
});

check('open play requires five full baskets for the next picnic', api => {
  let s = replay(api);
  const finish = id => { s = api.settle(api.interact(s, id), 2000, true); };
  for (let i = 0; i < 5; i++) {
    finish(fruits[i]);
    finish('pat');
    finish('pat');
    for (let j = 0; j < 3; j++) finish('water');
    s = api.arrive(s, s.active, () => 0);
    finish('sun');
    finish('basket');
    finish('basket');
    assert.equal(s.baskets, i);
    finish('basket');
    assert.equal(s.baskets, i + 1);
    assert.equal(s.step, i === 4 ? 'picnic' : 'plant');
  }
});

// Use Three's visibility traversal, since a falsy flag can still render a model.
async function treeFrame(meadow) {
  const { Group } = await import('../vendor/three/three.core.js');
  const group = new Group();
  const host = { clientWidth: 1366, clientHeight: 640, append() {} };
  let frame, scene;
  const stage = {
    sproutPlot(update) {
      frame = update;
      const loaded = new Set();
      return {
        group, place() {},
        load(path) {
          const model = new Group();
          if (path.startsWith('trees/')) {
            model.name = (loaded.has(path) ? 'other-' : '') + path.slice(6, -4);
            loaded.add(path);
          }
          return model;
        },
      };
    },
  };
  globalThis.document = { createElement: () => ({ querySelector() {}, replaceChildren() {} }) };
  try {
    scene = meadow(stage, host);
  } finally {
    delete globalThis.document;
  }
  await Promise.resolve();
  const visible = () => {
    const keys = [];
    group.traverseVisible(model => { if (model.name) keys.push(model.name); });
    return keys;
  };
  assert.deepEqual(visible(), [], 'trees hidden on load');
  return state => {
    scene.show(state);
    frame(0);
    return visible();
  };
}

check('no visible tree before a correct choice', async ({ meadow, start, tap, interact }) => {
  const frame = await treeFrame(meadow);
  const friend = tap(start(), 'early-bird');
  assert.deepEqual(frame(friend), []);
  const plant = tap(friend, 'play', () => 0);
  assert.deepEqual(frame(plant), []);
  assert.deepEqual(frame(interact(plant, 'orange')), []);
});

check('only the planted tree renders through each step until open play',
  async ({ meadow, start, tap, interact, settle }) => {
    const frame = await treeFrame(meadow);
    let s = tap(start(), 'play', () => 0);
    for (const sky of ['sun', 'cloud', 'goose-a', 'sun', 'cloud']) {
      const chosen = s.fruit;
      const actions = [chosen, 'pat', 'pat', 'water', 'water', 'water', sky];
      if (sky === 'goose-a') actions.push('goose-b');
      for (const id of [...actions, 'left', 'top', 'right']) {
        s = interact(s, id);
        assert.deepEqual(frame(s), [chosen], s.step + ' after ' + id);
        s = settle(s, 2000, true);
        assert.deepEqual(frame(s), id === 'right' ? [] : [chosen]);
      }
    }
    assert.equal(s.step, 'picnic');
  });

check('open play renders both planted trees', async ({ meadow, interact, selectPlot, ...api }) => {
  const frame = await treeFrame(meadow);
  const first = interact(replay(api), 'pear');
  assert.deepEqual(frame(first), ['pear']);
  assert.deepEqual(frame(interact(selectPlot(first, 1), 'olive')).sort(), ['olive', 'other-pear']);
});

for (const [step, actions] of [
  ['water', ['water', 'water', 'water']],
  ['wait', ['goose-a', 'goose-b']],
  ['harvest', ['left', 'top', 'right']],
]) check('M4 first interaction decides ' + step, ({ interact, start, tap }) => {
  for (const first of [true, false]) {
    let s = { ...tap(start(), 'play'), step, sky: 'scarecrow' };
    actions.forEach((id, i) => { s = interact(s, id, undefined, i ? !first : first); });
    assert.equal(s.pending.listened, Number(first));
  }
});

import { runInNewContext } from 'node:vm';

// Drive the actual dialogue and Web Audio callbacks without a browser or real time.
function listeningRoom(fault, extras = {}) {
  const timers = new Map();
  let now = 0, source;
  const decoded = [];
  async function advance(ms) {
    const end = now + ms;
    for (;;) {
      await new Promise(resolve => setImmediate(resolve));
      const next = [...timers].sort((a, b) => a[1] - b[1])[0];
      if (!next || next[1] > end) break;
      timers.delete(next[0]);
      now = next[1];
      next[0]();
    }
    now = end;
  }
  class Node {
    children = [];
    dataset = {};
    append(...items) { this.children.push(...items); }
    replaceChildren() { this.children = []; }
    replaceWith() {}
    remove() {}
    setAttribute(key, value) { this[key] = value; }
    style = {};
    classList = { add() {}, remove() {} };
    querySelector() {}
    animate() {}
    addEventListener() {}
    showModal() {}
    close(returnValue) { this.returnValue = returnValue; this.onclose({ target: this }); }
  }
  const document = { createElementNS: () => new Node(), createElement: () => new Node(), createComment: () => new Node(), body: new Node() };
  const bus = { gain: { cancelScheduledValues() {}, setValueAtTime() {} } };
  const audio = {
    muted: fault === 'muted', toggleMute() { this.muted = !this.muted; }, unlock() {},
    musicDuck: bus, ambienceDuck: bus,
    ctx: { currentTime: 0, createBufferSource() {
      source = { connect() {}, start() {}, stop() { this.stopped = true; } };
      return source;
    } },
    bankReady: fault === 'manifest' ? new Promise(() => {}) : Promise.resolve(),
    bank: {
      manifestReady: fault !== 'manifest', manifest: { narrator: { 1: fault === 'missing' ? null : 'file', 2: 'intro', 23: 'pat' } },
      _decodeFile: file => (decoded.push(file), 0) || fault === 'decode' ? new Promise(() => {}) : fault === 'bad' ? null : {},
    },
  };
  const code = readFileSync(new URL('../little-sprouts.js', import.meta.url), 'utf8').replaceAll('export ', '');
  const api = runInNewContext(code.replace(/render\(\);\s*}\s*$/, 'render(); return () => heard; }') + '\n({ narrator, openSprouts })', {
    ...extras, document, performance: { now: () => now },
    setTimeout(fn, delay) { timers.set(fn, now + Math.max(delay, 50)); return fn; },
    clearTimeout: fn => timers.delete(fn),
  });
  return { audio, advance, decoded, source: () => source, voice: api.narrator(audio), enter() {
    this.heard = api.openSprouts({ canvas: new Node(), sproutPlot: () => null }, audio, () => {});
    return document.body.children[0];
  } };
}

test('M1 restore speech on entry, parent choice and strategy mute on exit', async () => {
  const room = listeningRoom('muted');
  const root = room.enter();
  assert.equal(room.audio.muted, false);
  root.children[2].onkeydown({ key: 'Enter', preventDefault() {} });
  await room.advance(1500);
  const parent = descendants(root.children.at(-1));
  room.audio.muted = true;
  parent.find(n => n.textContent === 'Speech only').onclick();
  assert.equal(room.audio.muted, false);
  parent.find(n => n.textContent === 'Start screen').onclick();
  assert.equal(room.audio.muted, true);
});

for (const fault of ['muted', 'missing', 'bad', 'played', 'manifest', 'decode', 'ended']) {
  test('M2/M3 narrator reports playback within six seconds: ' + fault, async () => {
    const room = listeningRoom(fault);
    let result = 'pending';
    const playback = room.voice.say([1], false, played => { result = played; });
    await room.advance(0);
    if (fault === 'played') room.source().onended();
    await room.advance(6100);
    assert.equal(result, fault === 'played');
    assert.equal(await playback, result);
    if (fault === 'ended') assert.ok(room.source().stopped);
  });
}
test('M2 intro alone cannot earn prompt credit', async () => {
  const room = listeningRoom('missing');
  let result;
  room.voice.say([2, 1], false, played => { result = played; });
  await room.advance(0);
  room.source().onended();
  await room.advance(0);
  assert.equal(result, false);
});
test('M2 missing prompt leaves listening credit off in the game', async () => {
  const room = listeningRoom('missing');
  room.enter();
  await room.advance(0);
  assert.equal(room.heard(), false);
});

test('a stalled hint cannot time out the next narration', async () => {
  const room = listeningRoom('decode');
  room.voice.say([1], false, () => {});
  await room.advance(5100);
  room.audio.bank._decodeFile = () => ({});
  const second = room.voice.say([2], false, () => {});
  await room.advance(0);
  const source = room.source();
  assert.ok(source);
  await room.advance(900);
  assert.ok(!source.stopped, 'first timeout stopped the second source');
  source.onended();
  assert.equal(await second, true);
});

test('M3 interrupt a stalled decode without completing the old task', async () => {
  const room = listeningRoom('decode');
  const calls = [];
  room.voice.say([1], false, value => calls.push(value));
  await room.advance(0);
  room.voice.stop(false);
  room.audio.bank._decodeFile = () => ({});
  room.voice.say([1], false, value => calls.push(value));
  await room.advance(0);
  room.source().onended();
  await room.advance(6100);
  assert.deepEqual(calls, [true]);
});

function descendants(node) {
  return [node, ...node.children.flatMap(descendants)];
}
async function corner(extras) {
  const room = listeningRoom('missing', extras);
  const root = room.enter();
  root.children[2].onkeydown({ key: 'Enter', preventDefault() {} });
  await room.advance(1500);
  return descendants(root.children.at(-1));
}

test('O06 parent choices survive exit and a fresh document', async () => {
  const map = new Map();
  const extras = { localStorage: { setItem: (k,v) => map.set(k,v), getItem: k => map.get(k) } };
  const first = await corner(extras);
  const choices = ['Speech only', 'Manual', 'Plan Ahead'];
  for (const label of [...choices, 'Start screen']) first.find(n => n.textContent === label).onclick();
  const second = await corner(extras);
  assert.deepEqual(choices.map(label => second.find(n => n.textContent === label)['aria-pressed']), ['true','true','true']);
});

for (const [id, match] of [['O06', /This play session/], ['O12', /first prompt.*before.*hint/i]]) {
  test(id + ' session explanation', async () => {
    assert.match((await corner()).map(n => n.textContent).join(' '), match);
  });
}

test('O07 narrator and Replay say the soil instruction in the recorded voice and both pats fill dots', () => {
  // Nick 12-15: the soil line was read by the browser's own speech voice, not the narrator. It is clip 23 now,
  // and nothing in Little Sprouts may reach for system speech again.
  let system = 0;
  const room = listeningRoom('missing', {
    Math: Object.assign(Object.create(Math), { random: () => 0 }),
    SpeechSynthesisUtterance: class { constructor() { system++; } },
    speechSynthesis: { speak() { system++; }, cancel() { system++; } },
  });
  const root = room.enter();
  const click = id => descendants(root).find(n => n.className === 'sprout-' + id).onclick();
  const pats = () => room.decoded.filter(file => file === 'pat').length;
  click('play');
  click('apple');
  assert.equal(pats(), 1);
  click('listen');
  assert.equal(pats(), 2);
  for (const dots of ['○ ○', '● ○', '● ●']) {
    assert.ok(descendants(root).some(n => n.textContent === dots), dots);
    if (dots !== '● ●') click('soil');
  }
  assert.equal(system, 0);
});

test('O07 no narration path uses system speech', () => {
  const code = readFileSync(new URL('../little-sprouts.js', import.meta.url), 'utf8');
  assert.doesNotMatch(code, /speechSynthesis|SpeechSynthesisUtterance/);
});

test('O07 stopping the recorded soil line cancels its callback and restores quiet mode', async () => {
  let completed = 0;
  const room = listeningRoom('missing');
  const levels = [];
  room.audio.musicDuck.gain.setValueAtTime = level => levels.push(level);
  const speaking = room.voice.say([23], true, () => completed++);
  await new Promise(resolve => setImmediate(resolve));
  room.voice.stop(true);
  assert.equal(await speaking, false);
  assert.equal(room.source().stopped, true);
  assert.equal(completed, 0);
  assert.equal(levels.at(-1), 0);
});
