// The listening game. All state transitions are independent of clocks, audio and rendering.
const fruits = ['apple', 'orange', 'cherry', 'plum', 'pear', 'olive'];
const friends = ['farmhand-bunny', 'banker-cat', 'wise-owl', 'early-bird', 'trader-fox', 'lucky-dog', 'worker-bee'];
const weather = ['sun', 'umbrella', 'scarecrow'];
const focuses = ['All Play', 'Listen & Plant', 'Plan Ahead', 'Rhymes & Colors'];

export function start() {
  return { step: 'friend', friend: friends[0], focus: focuses[0], baskets: 0,
    listened: 0, turns: 0, hint: false, feedback: [] };
}

function emptyPlot() {
  return { step: 'plant', fruit: null, offer: fruits, pats: null, drops: 0,
    sky: null, firstListen: null, cleared: [], picked: [], hint: false };
}

function plant(s, random) {
  s = { ...s, ...emptyPlot() };
  if (s.open) return s;
  const pool = [...fruits];
  const draw = () => pool.splice(Math.floor(random() * pool.length), 1)[0];
  const fruit = draw();
  const offer = [draw(), draw()];
  offer.splice(Math.floor(random() * 3), 0, fruit);
  return { ...s, step: 'plant', fruit, offer };
}

export function prompt(s) {
  if (s.pending || s.step === 'growing') return null;
  if (s.step === 'plant' && s.pats != null) return 'Pat the dirt twice';
  if (s.open && s.step === 'plant') return 2;
  switch (s.step) {
    case 'friend': return 1;
    case 'plant':
      if (s.focus === 'Rhymes & Colors') {
        if (s.fruit === 'pear') return 18;
        if (s.fruit === 'orange') return 19;
      }
      return 4 + fruits.indexOf(s.fruit);
    case 'water': return 10;
    case 'wait': return 12 + weather.indexOf(answer(s));
    case 'harvest': return 16;
    case 'picnic': return 22;
  }
}

function answer(s) {
  return { plant: s.fruit, water: 'water', wait: s.sky || weather[s.baskets % weather.length], harvest: 'basket' }[s.step];
}

function openMeadow(s) {
  return { ...s, ...emptyPlot(), open: true, active: 0, other: emptyPlot(), feedback: [] };
}

export function tap(s, action, random = Math.random, listened = true) {
  if (s.step === 'friend') {
    if (friends.includes(action)) return { ...s, friend: action };
    if (action === 'play' && s.unlocked) return openMeadow(s);
    return action === 'play' ? plant({ ...s, feedback: [2, 3] }, random) : s;
  }
  if (s.step === 'picnic') {
    const fresh = { ...start(), focus: s.focus, friend: s.friend };
    if (action === 'again') return openMeadow(fresh);
    return action === 'home' ? { ...fresh, unlocked: true } : s;
  }
  if (action !== answer(s)) {
    if (s.step !== 'plant' || !s.offer.includes(action)) return s;
    return { ...s, hint: true, feedback: action === 'plum' && s.fruit === 'apple' ? [20] : [] };
  }
  const next = { ...s, turns: s.turns + 1, listened: s.listened + Number(listened && !s.hint),
    firstListen: null, hint: false, feedback: [] };
  if (s.step === 'plant' && (s.open || s.focus !== 'Listen & Plant')) return { ...next, step: 'water' };
  if (s.step === 'water') {
    return { ...next, step: s.open ? 'growing' : s.focus === 'Plan Ahead' ? 'harvest' : 'wait', feedback: [11] };
  }
  if (s.step === 'wait') return { ...next, step: 'harvest', feedback: [15] };
  next.feedback = [s.fruit === 'apple' ? 17 : 21];
  next.baskets++;
  return next.baskets === 5 ? { ...next, step: 'picnic' } : plant(next, random);
}

export const guided = s => !s.open && s.baskets === 0;

// Only plot fields travel with the tree. Stars, friend and listening history are shared.
export function selectPlot(s, index) {
  if (!s.open || s.pending || s.step === 'picnic' || index === s.active || ![0, 1].includes(index)) return s;
  const keys = Object.keys(emptyPlot());
  const plot = source => Object.fromEntries(keys.map(key => [key, source[key]]));
  return { ...s, ...plot(s.other), active: index, other: plot(s), feedback: [] };
}

export function arrive(s, index, random = Math.random) {
  if (!s.open || s.pending || s.step === 'picnic') return s;
  const plot = index === s.active ? s : s.other;
  if (plot.step !== 'growing') return s;
  const next = { ...plot, step: 'wait', sky: weather[Math.floor(random() * weather.length)] };
  return s === plot ? next : { ...s, other: next };
}

export const celebration = 2000;
export function settle(s, elapsed, finished) {
  return s.pending && elapsed >= celebration && finished ? s.pending : s;
}

const positions = ['left', 'top', 'right'];
function remaining(s) {
  if (s.step === 'harvest') return positions.filter(id => !s.picked.includes(id));
  const sky = { sun: ['sun'], umbrella: ['cloud'], scarecrow: ['goose-a', 'goose-b'] };
  return sky[answer(s)].filter(id => !s.cleared.includes(id));
}

// A drag supplies a destination. Taps use the same action and the active plot.
export function interact(s, id, destination, listened = true) {
  if (s.pending) return s;
  if (destination !== undefined) {
    const goal = fruits.includes(id) ? 'hole' : id === 'water' ? 'tree'
      : positions.includes(id) ? 'basket' : weather.includes(id) ? 'sky' : null;
    if (!goal || destination !== goal) return s;
  }
  const current = { ...s, firstListen: s.firstListen ?? (listened && !s.hint), feedback: [] };
  switch (s.step) {
    case 'plant':
      if (s.pats == null) {
        if (!s.offer.includes(id)) return s;
        if (!s.open && id !== s.fruit) {
          return guided(s) ? tap(s, id) : { ...s, feedback: [] };
        }
        return { ...current, fruit: id, pats: 0, hint: false };
      }
      if (id !== 'pat') return s;
      current.pats++;
      if (current.pats < 2) return current;
      break;
    case 'water':
      if (id !== 'water') return s;
      current.drops++;
      if (current.drops < 3) return current;
      break;
    case 'wait':
    case 'harvest': {
      const targets = remaining(s);
      const hit = id === answer(s) ? targets[0] : id;
      if (!targets.includes(hit)) return s;
      const key = s.step === 'wait' ? 'cleared' : 'picked';
      current[key] = [...s[key], hit];
      if (targets.length > 1) return current;
      break;
    }
    default: return tap(s, id);
  }
  const pending = tap(current, answer(current), Math.random, current.firstListen);
  return { ...current, pending, feedback: pending.feedback, baskets: pending.baskets };
}

export function timing(ms, wait = 8) {
  if (wait === 'manual') return { hint: false, repeat: false };
  const limit = wait * 1000;
  return { hint: ms >= limit - 1000, repeat: ms >= limit };
}

export const canOpen = ms => ms >= 1500;

export function safeText(text) {
  if (typeof text !== 'string' || /[\p{N}\p{Sc}💰💵💸🪙💲💶💴💷]|\b(prices?|costs?|money|bucks?|dollars?|coins?|cash|usd)\b/iu.test(text)) {
    throw new Error('Unexpected strategy or numeric label');
  }
  return text;
}

function background(audio, level, at = audio.ctx?.currentTime) {
  if (!audio.ctx) return;
  for (const bus of [audio.musicDuck, audio.ambienceDuck]) {
    bus.gain.cancelScheduledValues(at);
    bus.gain.setValueAtTime(level, at);
  }
}

export function speak(audio, buffer, quiet) {
  const source = audio.ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.bank.voiceBus);
  const now = audio.ctx.currentTime;
  background(audio, quiet ? 0 : 10 ** (-30 / 20), now);
  source.onended = () => background(audio, quiet ? 0 : 1);
  source.start(now + 0.15);
  return source;
}

const pictures = { play: '▶', again: '↻', home: '⌂' };
const leaf = ['#81b943', 'M47 28Q45 5 76 8Q71 30 47 28Z'];
const stems = ['none', 'M50 39Q50 20 37 13'];
const art = {
  water: [
    ['none', 'M68 42C98 16 99 74 71 69M36 40C27 2 76 2 67 42'],
    ['#58bcca', 'M32 39H75V79Q56 91 32 79V65L8 38L18 32L32 46Z'],
    ['#ace9e6', 'M4 40L19 25L24 30L9 45ZM33 39H75V47H33Z'],
    ['#fff3bb', 'M54 51Q35 75 54 75Q73 75 54 51Z'],
  ],
  sun: [
    ['#ffc14e', 'M50 4L61 21L82 16L79 38L96 50L79 61L83 83L61 79L50 96L38 79L17 83L21 61L4 50L21 38L17 17L38 21Z'],
    ['#ffe879', 'M24 50a26 26 0 1 0 52 0a26 26 0 1 0-52 0'],
    ['none', 'M39 45v3M61 45v3M42 56q8 10 16 0'],
  ],
  umbrella: [
    ['none', 'M50 9V78Q50 96 34 86L32 80'],
    ['#ed7355', 'M6 55C8 2 92 2 94 55Q80 44 66 55Q50 44 34 55Q20 44 6 55Z'],
    ['#ffda75', 'M34 55Q35 24 50 16Q65 24 66 55Q50 44 34 55Z'],
  ],
  listen: [
    ['#50b8af', 'M10 36H27L51 16V84L27 64H10Z'],
    ['none', 'M64 34Q81 50 64 66M76 22Q103 50 76 78'],
  ],
  basket: [
    ['none', 'M20 55C20 1 80 1 80 55'],
    ['#df913c', 'M10 48H90L79 85Q50 93 21 85Z'],
    ['#ffd17a', 'M8 43H92V55H8ZM17 66H83L81 73H19Z'],
    ['none', 'M32 57L37 86M50 57V87M68 57L63 86'],
  ],
  cloud: [
    ['#ecfaff', 'M23 65C1 65 1 33 23 33C31 6 68 9 72 34C101 29 103 65 78 65Z'],
    ['#70cfea', 'M30 72Q15 91 30 91Q45 91 30 72ZM66 72Q51 91 66 91Q81 91 66 72Z'],
  ],
  goose: [
    ['#fffcef', 'M9 52Q18 60 45 51Q55 50 54 32C52 6 87 7 84 32Q70 34 71 55C72 88 21 91 9 52Z'],
    ['#ffc150', 'M81 26L96 34L81 36ZM41 79V89H50M55 78V88H64'],
    ['none', 'M72 25v1M27 61Q43 74 54 59'],
  ],
  butterfly: [
    ['#ffbd61', 'M50 51C7 -17 -10 58 26 56C-4 85 41 98 50 60C59 98 104 85 74 56C110 58 93 -17 50 51Z'],
    ['none','M50 66V40L39 27M50 40L61 27'],
  ],
  hand: [['#ffe1a4','M30 68L12 49Q7 33 23 40L35 49V14Q42 1 49 14V40Q53 28 62 36Q74 32 76 43Q90 39 86 61L77 88H42Z']],
  drop: [['#69d8ff', 'M50 7Q-12 88 50 90Q112 88 50 7Z']],
  cherry: [leaf, ['none','M23 66Q50 47 50 22L73 66'], ['#cf2542','M8 66a18 18 0 1 0 36 0a18 18 0 1 0-36 0M55 68a18 18 0 1 0 36 0a18 18 0 1 0-36 0']],
  pear: [stems, leaf, ['#c0db42','M31 41C35 18 65 18 69 41C72 57 90 60 81 80C70 99 30 99 19 80C10 60 28 57 31 41Z']],
};
for (const [id, color] of Object.entries({ apple: '#f45042', plum: '#a36ac4', olive: '#8baf46', orange: '#ff9a22' })) {
  art[id] = [stems, leaf, [color, id === 'apple'
    ? 'M50 31C-3 8 9 91 40 90L50 88L60 90C91 91 103 8 50 31Z'
    : 'M50 27a' + (id === 'olive' ? '24 33' : '33 33') + ' 0 1 0 .1 0Z'],
    ['#fff4af', 'M34 50Q36 40 44 40Q41 50 34 50Z']];
}
function element(tag, className, text = '') {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = safeText(text);
  return el;
}

function button(label, text, click) {
  const b = element('button', '', text);
  b.type = 'button';
  b.setAttribute('aria-label', safeText(label));
  b.onclick = click;
  return b;
}

function picture(id, tree = false) {
  if (friends.includes(id) || tree || id === 'scarecrow') {
    const img = element('img', '');
    img.alt = '';
    img.draggable = false;
    const folder = tree ? 'trees' : id === 'scarecrow' ? 'structures' : 'characters';
    img.src = './assets/' + folder + '/' + id + '.png';
    return img;
  }
  if (pictures[id]) return element('span', '', pictures[id]);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('aria-hidden', 'true');
  for (const [color, shape] of art[id]) {
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('fill', color);
    path.setAttribute('d', shape);
    svg.append(path);
  }
  return svg;
}

// Each new action cancels the entire old queue, including pending decodes.
function narrator(audio) {
  let version = 0, source, utterance, cancelWait;
  // Bound each wait and release it immediately when a new action interrupts speech.
  function bounded(promise) {
    let timer;
    return new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Speech timeout')), 6000);
      cancelWait = () => resolve(false);
      Promise.resolve(promise).then(resolve, reject);
    }).finally(() => clearTimeout(timer));
  }
  function silence(quiet) {
    if (utterance) {
      speechSynthesis.cancel();
      utterance = null;
    }
    if (source) {
      source.onended = null;
      source.stop();
      source = null;
    }
    background(audio, quiet ? 0 : 1);
  }
  function stop(quiet) {
    version++;
    cancelWait?.();
    silence(quiet);
  }
  async function say(lines, quiet, done) {
    // Automatic hints can replace speech without going through pause().
    if (cancelWait) stop(quiet);
    const request = version;
    let played = false;
    try {
      // unlock() already started the bank. Never start a second preload.
      if (lines.some(Number.isInteger) && audio.bank && !audio.bank.manifestReady) {
        await bounded(audio.bankReady);
        if (version !== request) return false;
      }
      for (const id of lines) {
        // The prompt is last. Earlier feedback cannot earn listening credit.
        played = false;
        // The recorded bank has no soil instruction. Keep system speech on the
        // same cancellation, ducking and timeout path as the recorded lines.
        if (typeof id === 'string') {
          if (audio.muted || !globalThis.speechSynthesis || !globalThis.SpeechSynthesisUtterance) continue;
          utterance = new SpeechSynthesisUtterance(id);
          utterance.lang = 'en-US';
          background(audio, quiet ? 0 : 10 ** (-30 / 20));
          played = await bounded(new Promise(resolve => {
            utterance.onend = () => resolve(!audio.muted);
            utterance.onerror = () => resolve(false);
            speechSynthesis.speak(utterance);
          }));
          if (version !== request) return false;
          utterance = null;
          background(audio, quiet ? 0 : 1);
          continue;
        }
        const file = audio.bank?.manifest?.narrator?.[id];
        if (!file || audio.muted) continue;
        const buffer = await bounded(audio.bank._decodeFile(file));
        if (version !== request) return false;
        if (!buffer || audio.muted) continue;
        source = speak(audio, buffer, quiet);
        played = await bounded(new Promise(resolve => {
          source.onended = () => resolve(!audio.muted);
        }));
        if (version !== request) return false;
        source = null;
        background(audio, quiet ? 0 : 1);
      }
    } catch {
      // A broken clip or stalled audio device must never lock the next task.
      if (version === request) silence(quiet);
    } finally {
      if (version === request) {
        cancelWait = null;
        done(played);
      }
    }
    return played;
  }
  return { say, stop };
}

function anchor(node, x, y) {
  node.style.left = x * 100 + '%';
  node.style.top = y * 100 + '%';
  return node;
}

function plotCenter(state, index = state.active) {
  return state.open ? (index ? .74 : .26) : .5;
}

function treeSize(host, state) {
  const { clientWidth: width, clientHeight: height } = host;
  // Perspective magnifies the near side of each canopy more on shorter screens.
  const limit = state.open ? Math.min(width * .32, width * .14 + height * .08) : width * .66;
  return Math.min(height * .34, limit);
}

export function meadow(stage, host) {
  const models = new Map();
  const layer = element('div', 'sprout-models');
  host.append(layer);
  let state, listening, dancing = -Infinity, walking = 0;
  let x = .18, y = .64;
  const plot = stage.sproutPlot(t => {
    const time = performance.now();
    const width = host.clientWidth, height = host.clientHeight;
    const narrow = width < 800;
    const lineup = ['friend', 'picnic'].includes(state.step);
    for (const [key, model] of models) {
      const friend = friends.includes(key);
      const selected = key === state.friend;
      const index = friends.indexOf(key);
      const tree = !friend && (key.startsWith('other-') ? state.other : state);
      // Three.js only skips literal false. The other plot is absent until open play.
      model.visible = friend ? lineup || selected :
        !lineup && tree?.fruit === key.replace('other-', '') && tree.pats != null;
      if (!model.visible) continue;
      if (friend) {
        const row = narrow && index >= 4;
        const lanes = narrow ? row ? 3 : 4 : 7;
        const lane = ((row ? index - 4 : index) + .5) / lanes;
        const center = narrow ? lane : .03 + .94 * lane;
        const size = lineup ? Math.min(width / lanes * .68, height * .28) : Math.min(width * .23, height * .22);
        plot.place(model, lineup ? center : x, lineup ? narrow ? row ? .62 : .46 : .64 : y, size);
        const phase = selected ? Math.min(1, (time - dancing) / 1000) : 1;
        const hop = state.step === 'picnic' ? Math.abs(Math.sin(t*5 + index)) : Math.sin(Math.PI * phase);
        model.position.y += model.scale.x * (hop * .24 + (time < walking ? Math.abs(Math.sin(t*15)) * .07 : 0));
        model.rotation.y = .15 + Math.sin(t*2)*.07 + phase * Math.PI * 2;
        model.rotation.z = selected && listening ? -.13 : 0;
      } else {
        const active = tree === state;
        const center = plotCenter(state, active ? state.active : 1-state.active);
        const goal = .4 + tree.drops * .2;
        model.userData.growth = Math.min(goal, (model.userData.growth || .4) + .014);
        plot.place(model, center, .62, treeSize(host, state) * model.userData.growth);
        model.rotation.z = Math.sin(t * 2) * .026;
      }
    }
  });
  async function load(id, folder, key = id) {
    const model = await plot.load(folder + '/' + id + '.glb', 1);
    if (!model) return;
    model.visible = false;
    models.set(key, model);
    plot.group.add(model);
    layer.querySelector('.fallback-' + key)?.remove();
  }
  if (plot) {
    friends.forEach(id => load(id, 'characters'));
    fruits.forEach(id => {
      load(id, 'trees');
      load(id, 'trees', 'other-' + id);
    });
  }
  function show(next) {
    if (next.open && !state?.open) {
      x = .5;
      // Keep the farmer between the two plots, above the wrapped fruit tray.
      y = .60;
    }
    state = next;
    layer.replaceChildren();
    if (['friend', 'picnic'].includes(state.step)) {
      friends.forEach(id => {
        if (models.has(id)) return;
        const img = picture(id);
        img.className = 'fallback-' + id;
        layer.append(img);
      });
      return;
    }
    if (!models.has(state.friend)) {
      const img = picture(state.friend);
      img.className = 'fallback-' + state.friend;
      layer.append(anchor(img, x, y));
    }
    for (const tree of [state, state.other]) {
      if (tree?.pats == null) continue;
      const key = (tree === state ? '' : 'other-') + tree.fruit;
      if (models.has(key)) continue;
      const img = picture(tree.fruit, true);
      img.className = 'fallback-' + key;
      img.style.width = treeSize(host, state) + 'px';
      img.style.height = treeSize(host, state) * (.4 + tree.drops*.2) + 'px';
      layer.append(anchor(img, plotCenter(state, tree === state ? state.active : 1-state.active), .62));
    }
  }
  function move(target, px = x, py = y) {
    x = Math.max(.13, Math.min(.87, px));
    y = Math.max(.42, Math.min(.74, py));
    anchor(target, x, y);
    const fallback = layer.querySelector('.fallback-' + state.friend);
    if (fallback) anchor(fallback, x, y);
    if (arguments.length > 1) walking = performance.now() + 140;
  }
  function dance() {
    dancing = performance.now();
    layer.querySelector('.fallback-' + state.friend)?.animate([
      { rotate: '0deg' }, { rotate: '180deg', top: '40%' }, { rotate: '360deg' },
    ], 1000);
  }
  return { show, move, dance, tilt: value => { listening = value; }, close: () => plot?.close() };
}

function center(node) {
  const r = node.getBoundingClientRect();
  return { x: r.left + r.width/2, y: r.top + r.height/2 };
}

function fly(host, id, from, to, duration) {
  const item = element('div', 'sprout-flight');
  item.append(picture(id));
  item.style.left = from.x + 'px';
  item.style.top = from.y + 'px';
  host.append(item);
  if (id === 'hand' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return item;
  const dx = to.x - from.x, dy = to.y - from.y;
  const animation = item.animate([
    { transform: 'translate(0,0)' },
    { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.65)' },
  ], { duration, easing: 'ease-in-out', iterations: id === 'hand' ? Infinity : 1 });
  animation.onfinish = () => item.remove();
  return item;
}

function showHint(host, source, target) {
  source.classList.add('hint');
  const start = center(source);
  return fly(host, 'hand', start, target ? center(target) : { ...start, y: start.y + 24 }, 1600);
}

// Capture on the source so a small finger can stray outside the button.
function draggable(source, release, move) {
  source.classList.add('sprout-drag');
  let start, ghost, moved;
  function cancel() {
    ghost?.remove();
    ghost = start = null;
  }
  source.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    source.setPointerCapture(e.pointerId);
    start = { x: e.clientX, y: e.clientY };
    moved = false;
  };
  source.onpointermove = e => {
    if (!start || !e.isPrimary) return;
    if (!moved && Math.hypot(e.clientX-start.x, e.clientY-start.y) < 9) return;
    moved = true;
    if (move) return move(e);
    if (!ghost) {
      ghost = element('div', 'sprout-flight');
      ghost.append(...Array.from(source.children, child => child.cloneNode(true)));
      source.closest('.sprouts').append(ghost);
    }
    ghost.style.left = e.clientX + 'px';
    ghost.style.top = e.clientY + 'px';
  };
  source.onpointerup = e => {
    if (!start || !e.isPrimary) return;
    cancel();
    if (moved) release(e);
  };
  source.onlostpointercapture = source.onpointercancel = cancel;
  source.addEventListener('click', e => {
    if (moved && e.detail) e.stopImmediatePropagation();
  }, true);
}

function parentGear(open) {
  const gear = button('Hold for parent corner', '⚙', null);
  gear.className = 'sprout-gear';
  let timer;
  function cancel() {
    clearTimeout(timer);
    timer = null;
  }
  function hold() {
    if (timer) return;
    const since = performance.now();
    function check() {
      const elapsed = performance.now() - since;
      if (!canOpen(elapsed)) {
        timer = setTimeout(check, 1500 - elapsed);
        return;
      }
      cancel();
      open();
    }
    timer = setTimeout(check, 1500);
  }
  gear.onpointerdown = e => {
    if (e.button !== 0) return;
    gear.setPointerCapture(e.pointerId);
    hold();
  };
  gear.onpointerup = gear.onpointercancel = gear.onlostpointercapture = gear.onblur = cancel;
  gear.oncontextmenu = e => e.preventDefault();
  gear.onkeydown = e => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) hold();
    }
  };
  gear.onkeyup = cancel;
  return gear;
}

const counts = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');

const settingsKey = 'omo_sprouts_preferences';

function loadSettings() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(settingsKey)); } catch { /* use defaults */ }
  return {
    quiet: saved?.quiet === true,
    wait: [5, 8, 'manual'].includes(saved?.wait) ? saved.wait : 8,
    focus: focuses.includes(saved?.focus) ? saved.focus : focuses[0],
  };
}

function parentCorner(root, state, settings, setQuiet, resume, exit) {
  const card = element('dialog', 'sprout-parent');
  const content = element('div', 'sprout-settings');
  const footer = element('footer', 'sprout-parent-actions');
  card.append(content, footer);
  content.append(element('h2', '', 'Parent corner'));
  function choices(title, key, options, labels) {
    const group = element('fieldset', '');
    group.append(element('legend', '', title));
    const buttons = options.map((value, i) => {
      const b = button(labels[i], labels[i], () => {
        settings[key] = value;
        try { localStorage.setItem(settingsKey, JSON.stringify(settings)); } catch { /* session only */ }
        if (key === 'quiet') setQuiet(value);
        buttons.forEach(other => other.setAttribute('aria-pressed', String(other === b)));
      });
      b.setAttribute('aria-pressed', String(settings[key] === value));
      group.append(b);
      return b;
    });
    content.append(group);
  }
  choices('Quiet mode', 'quiet', [true, false], ['Speech only', 'Music & speech']);
  choices('Wait time', 'wait', [5, 8, 'manual'], ['Five seconds', 'Eight seconds', 'Manual']);
  choices('Focus', 'focus', focuses, focuses);
  content.append(element('h3', '', 'This play session'));
  content.append(element('p', '', 'Baskets · ' + counts[state.baskets] + '   •   Listened first on ' +
    counts[state.listened] + ' of ' + counts[state.turns] + ' turns'));
  content.append(element('p', '', 'Listened first counts turns when your child heard the whole first prompt before making the first move, without a hint or replay first.'));
  footer.append(button('Back to play', 'Back to play', () => card.close()),
    button('Start screen', 'Start screen', () => card.close('exit')));
  card.onclose = () => {
    card.remove();
    if (card.returnValue === 'exit') exit();
    else resume();
  };
  root.append(card);
  card.showModal();
}

// A child pressing Escape or Android back must not leave the mode. Chrome honors the cancel's preventDefault only
// with user activation between presses, so a forced close reopens the dialog unless the exit is deliberate.
export function guardDialog(root, leaving) {
  root.oncancel = e => { if (e.target === root) e.preventDefault(); };
  root.onclose = e => { if (e?.target === root && !leaving()) root.showModal(); };
}

export function openSprouts(stage, audio, exit) {
  const root = element('dialog', 'sprouts');
  root.id = 'little-sprouts';
  root.setAttribute('aria-label', safeText('Little Sprouts'));
  let leaving = false;
  guardDialog(root, () => leaving);
  const stars = element('div', 'sprout-stars');
  const dock = element('div', 'sprout-dock');
  const gear = parentGear(parent);
  const canvas = stage.canvas;
  const slot = document.createComment('meadow');
  canvas.replaceWith(slot);
  root.append(canvas, stars, gear, dock);
  document.body.append(root);
  root.showModal();

  const settings = loadSettings();
  let state = { ...start(), focus: settings.focus };
  const scene = meadow(stage, root);
  const strategyMuted = audio.muted;
  function enableSpeech() {
    if (audio.muted) audio.toggleMute();
    else audio.unlock();
  }
  enableSpeech();
  const voice = narrator(audio);
  const field = element('div', 'sprout-field');
  root.append(field);
  let timer, celebrationTimer, pour, rain, hand, correct, destination, heard, idle, paused = false;
  const weatherDue = new Map();

  function clearHint() {
    hand?.remove();
    hand = null;
    correct?.classList.remove('hint');
    clearTimeout(timer);
  }
  function pause() {
    clearHint();
    clearTimeout(rain);
    clearTimeout(celebrationTimer);
    clearTimeout(pour);
    idle = false;
    voice.stop(settings.quiet);
    scene.tilt(false);
  }
  function parent() {
    pause();
    paused = true;
    parentCorner(root, state, settings, quiet => {
      enableSpeech();
      voice.stop(quiet);
    }, () => {
      paused = false;
      state = { ...state, focus: settings.focus };
      if (state.pending) state.pending = { ...state.pending, focus: settings.focus };
      render();
    }, () => {
      voice.stop(false);
      if (audio.muted !== strategyMuted) audio.toggleMute();
      slot.replaceWith(canvas);
      leaving = true;
      root.close();
      root.remove();
      scene.close();
      exit();
    });
  }

  function scheduleHint() {
    clearHint();
    if (!idle || !correct || settings.wait === 'manual') return;
    const delay = settings.wait * 1000 - (guided(state) ? 1000 : 0);
    timer = setTimeout(() => {
      hand = showHint(root, correct, destination);
      const line = prompt(state);
      if (line) {
        heard = false;
        timer = setTimeout(() => voice.say([line], settings.quiet, () => {}), guided(state) ? 1000 : 0);
      }
    }, delay);
  }
  root.addEventListener('pointermove', scheduleHint);
  root.addEventListener('pointerdown', scheduleHint, true);

  function narrate(lines, first = true) {
    pause();
    heard = false;
    const since = performance.now();
    voice.say(lines, settings.quiet, played => {
      if (state.pending) {
        function finish() {
          const elapsed = performance.now() - since;
          const next = settle(state, elapsed, true);
          if (next === state) {
            celebrationTimer = setTimeout(finish, celebration - elapsed);
            return;
          }
          state = { ...next, feedback: [] };
          render();
        }
        finish();
        return;
      }
      heard = first && played;
      if (state.step === 'picnic' && !settings.quiet && audio.ctx && !audio.muted) audio.playWin();
      if (!correct) return;
      scene.tilt(true);
      idle = true;
      if (state.hint) hand = showHint(root, correct, destination);
      else scheduleHint();
    });
  }

  function scheduleWeather() {
    if (!state.open || state.step === 'picnic') {
      weatherDue.clear();
      return;
    }
    if (state.pending) return;
    for (const index of [0, 1]) {
      const plot = index === state.active ? state : state.other;
      if (plot.step === 'growing' && !weatherDue.has(index)) weatherDue.set(index, performance.now() + 2500);
    }
    if (!weatherDue.size) return;
    const [index, due] = weatherDue.entries().next().value;
    rain = setTimeout(() => {
      weatherDue.delete(index);
      state = arrive(state, index);
      if (index === state.active) render();
      else {
        // Leave an in-progress drag and the current narrator line alone.
        field.querySelector('.other-plot')?.append(weatherPicture(state.other));
        scheduleWeather();
      }
    }, Math.max(0, due - performance.now()));
  }

  function weatherPicture(plot) {
    return picture({ umbrella: 'cloud', scarecrow: 'goose', sun: 'sun' }[plot.sky]);
  }

  function switchPlot(index) {
    const next = selectPlot(state, index);
    if (next === state) return;
    state = next;
    render();
  }

  function choose(id, target, goal, index) {
    if (paused || state.pending) return;
    if (id === 'listen') {
      narrate([prompt(state)], false);
      scheduleWeather();
      return;
    }
    const previous = index == null ? state : selectPlot(state, index);
    const next = interact(previous, id, goal, heard);
    if (next === previous) return;
    state = next;
    if (friends.includes(id) || state.pending) scene.dance();
    if (previous.step === 'plant' && previous.pats == null && state.pats == null) {
      target.animate([{ rotate: '-6deg' }, { rotate: '6deg' }, { rotate: '0deg' }], 400);
      if (guided(state)) {
        narrate(state.feedback.length ? state.feedback : [prompt(state)], false);
      }
      return;
    }
    const middle = { x: root.clientWidth * plotCenter(state), y: root.clientHeight*.62 - treeSize(root, state)*.45 };
    if (id === 'water') {
      fly(root, 'drop', { ...middle, y: middle.y - 110 }, middle, 350);
    } else if (previous.step === 'harvest') {
      const fruit = field.querySelector('.sprout-' + state.picked.at(-1));
      fly(root, state.fruit, center(fruit), center(dock.querySelector('.sprout-basket')), 410);
    } else if (previous.step === 'wait') {
      const sky = field.querySelector('.sprout-' + state.cleared.at(-1));
      const from = center(sky);
      fly(root, sky.dataset.icon, from, { x: from.x + 120, y: -80 }, 640);
    }
    render(id);
    if (id === 'water' && goal === 'tree' && !state.pending) {
      pour = setTimeout(() => choose('water', null, 'tree'), 420);
    }
  }

  function dragTo(source, id, targets, goal) {
    draggable(source, e => {
      for (const target of targets) {
        const r = target.getBoundingClientRect();
        if (e.clientX < r.left-18 || e.clientX > r.right+18 || e.clientY < r.top-18 || e.clientY > r.bottom+18) continue;
        if (goal === 'sky') choose(target.skyId, target);
        else choose(id, source, goal, target.plotIndex);
        return;
      }
    });
  }

  function control(id, icon = id, action) {
    const label = { listen: 'Listen again', again: 'Play again', home: 'Switch friends',
      pat: 'Pat soil', 'goose-a': 'Goose', 'goose-b': 'Goose' }[id] || id.replaceAll('-', ' ');
    const b = button(label, '', action || (() => choose(id, b)));
    b.className = 'sprout-' + id;
    if (icon) {
      b.dataset.icon = icon;
      b.append(picture(icon));
    }
    return b;
  }

  function render(action) {
    pause();
    scene.show(state);
    stars.textContent = safeText(state.step === 'friend' ? '' : '⭐'.repeat(state.baskets) + '☆'.repeat(5 - state.baskets));
    field.replaceChildren();
    dock.replaceChildren();
    dock.inert = false;
    correct = destination = null;
    const lineup = ['friend', 'picnic'].includes(state.step);
    if (lineup) {
      const ids = state.step === 'friend' ? [...friends, 'play'] : ['again', 'home'];
      for (const id of ids) {
        const b = control(id);
        if (friends.includes(id)) b.setAttribute('aria-pressed', String(id === state.friend));
        dock.append(b);
      }
      if (state.step === 'picnic') {
        for (let i = 0; i < 26; i++) {
          const petal = element('span', 'sprout-petal', '🌸');
          petal.style.left = (i * 37 % 100) + '%';
          petal.style.animationDelay = -(i % 9) * .51 + 's';
          field.append(petal);
        }
      }
    } else {
      renderMeadow();
    }
    if (state.pending) {
      const spark = element('span', 'sprout-spark', '✦ ✧ ✦');
      field.append(anchor(spark, plotCenter(state), .4));
      narrate(state.feedback);
      return;
    }
    const line = prompt(state);
    const repeated = ['pat','water','goose-a','goose-b','basket','scarecrow', ...positions].includes(action);
    if (repeated || !line) {
      idle = true;
      scheduleHint();
    } else narrate([...state.feedback, line]);
    scheduleWeather();
  }

  function renderMeadow() {
    const buddy = control('dance', null, scene.dance);
    scene.move(buddy);
    draggable(buddy, () => {}, e => scene.move(buddy, e.clientX/root.clientWidth, e.clientY/root.clientHeight + .07));
    field.append(buddy);
    for (const x of [.13, .87]) {
      const bug = control('butterfly', 'butterfly', () => {
        bug.animate([{ translate: '0' }, { translate: '0 -65px', rotate: '35deg' }, { translate: '0' }], 900);
      });
      field.append(anchor(bug, x, .18));
    }
    const active = state.active ?? 0;
    const x = plotCenter(state);
    const holes = [];
    let tree;
    for (const index of state.open ? [active, 1-active] : [active]) {
      const selected = index === active;
      const plot = selected ? state : state.other;
      const cx = selected ? x : 1-x;
      const hole = plot.pats == null;
      const patch = control(hole ? 'hole' : 'soil', null, () => {
        if (!selected) switchPlot(index);
        else if (state.step === 'plant' && !hole) choose('pat', patch);
      });
      patch.plotIndex = index;
      patch.classList.add('sprout-patch');
      if (selected && state.open) patch.classList.add('selected');
      if (hole) holes.push(patch);
      if (!selected) patch.classList.add('other-plot');
      if (!selected && plot.step === 'wait') patch.append(weatherPicture(plot));
      field.append(anchor(patch, cx, .62));
      if (!hole) {
        const canopy = control('tree', null, () => {
          if (!selected) switchPlot(index);
          else if (state.step === 'water') choose('water', canopy);
          else if (state.step === 'plant') choose('pat', canopy);
        });
        field.append(anchor(canopy, cx, .62-treeSize(root, state)*.5/root.clientHeight));
        if (selected) tree = canopy;
      }
      if (selected && state.step === 'plant' && !hole) {
        patch.setAttribute('aria-label', safeText('Pat the dirt twice'));
        const dots = element('span', 'sprout-pats', state.pats === 0 ? '○ ○' : state.pats === 1 ? '● ○' : '● ●');
        patch.append(dots);
        patch.classList.add('pat');
        correct = patch;
        if (state.pats) patch.animate([{ scale: '.75' }, { scale: '1' }], 350);
      }
    }

    if (state.step === 'plant' && state.pats == null) {
      for (const id of state.offer) {
        const b = control(id, null);
        b.append(picture(id, true));
        const badge = element('span', 'sprout-fruit');
        badge.append(picture(id));
        b.append(badge);
        dragTo(b, id, holes, 'hole');
        if (id === state.fruit || state.open && !correct) correct = b;
        dock.append(b);
      }
      destination = holes[0];
    } else if (state.step === 'water') {
      correct = control('water');
      destination = tree;
      dragTo(correct, 'water', [tree], 'tree');
      dock.append(correct);
    } else if (state.step === 'wait') {
      const targets = remaining(state).map((id, i, all) => {
        const b = control(id, id.startsWith('goose') ? 'goose' : id);
        b.skyId = id;
        b.classList.add('sprout-sky');
        field.append(anchor(b, .5 + (i - (all.length-1)/2)*100/root.clientWidth, .25));
        return b;
      });
      correct = control(answer(state));
      destination = targets[0];
      dragTo(correct, answer(state), targets, 'sky');
      dock.append(correct);
    } else if (state.step === 'harvest') {
      const basket = control('basket');
      dock.append(basket);
      state.picked.forEach((_, i) => {
        const item = element('span', 'sprout-fill');
        item.append(picture(state.fruit));
        basket.append(anchor(item, .32+i*.18, i === 1 ? .12 : .24));
      });
      for (const id of remaining(state)) {
        const b = control(id, state.fruit);
        b.setAttribute('aria-label', safeText(state.fruit));
        b.classList.add('sprout-pick');
        const rise = treeSize(root, state)*.43 + (id === 'top' ? 90 : 0);
        field.append(anchor(b, x + (positions.indexOf(id)-1)*46/root.clientWidth, .62-rise/root.clientHeight));
        dragTo(b, id, [basket], 'basket');
        correct ||= b;
      }
      destination = basket;
    }
    if (prompt(state)) dock.append(control('listen'));
    if (state.pending) {
      correct = null;
      dock.inert = true;
    }
  }
  render();
}
