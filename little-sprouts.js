// The listening game. All state transitions are independent of clocks, audio and rendering.
const fruits = ['apple', 'orange', 'cherry', 'plum', 'pear', 'olive'];
const friends = ['farmhand-bunny', 'early-bird', 'lucky-dog', 'worker-bee'];
const weather = ['sun', 'umbrella', 'scarecrow'];
const focuses = ['All Play', 'Listen & Plant', 'Plan Ahead', 'Rhymes & Colors'];

export function start() {
  return { step: 'friend', friend: friends[0], focus: focuses[0], baskets: 0,
    listened: 0, turns: 0, hint: false, feedback: [] };
}

function plant(s, random) {
  const pool = [...fruits];
  const draw = () => pool.splice(Math.floor(random() * pool.length), 1)[0];
  const fruit = draw();
  const offer = [draw(), draw()];
  offer.splice(Math.floor(random() * 3), 0, fruit);
  return { ...s, step: 'plant', fruit, offer };
}

export function prompt(s) {
  switch (s.step) {
    case 'friend': return 1;
    case 'plant':
      if (s.focus === 'Rhymes & Colors') {
        if (s.fruit === 'pear') return 18;
        if (s.fruit === 'orange') return 19;
      }
      return 4 + fruits.indexOf(s.fruit);
    case 'water': return 10;
    case 'wait': return 12 + s.baskets % weather.length;
    case 'harvest': return 16;
    case 'picnic': return 22;
  }
}

function answer(s) {
  return { plant: s.fruit, water: 'water', wait: weather[s.baskets % weather.length], harvest: 'basket' }[s.step];
}

export function tap(s, action, random = Math.random, listened = true) {
  if (s.step === 'friend') {
    if (friends.includes(action)) return { ...s, friend: action };
    return action === 'play' ? plant({ ...s, feedback: [2, 3] }, random) : s;
  }
  if (s.step === 'picnic') {
    const fresh = { ...start(), focus: s.focus, friend: s.friend };
    if (action === 'again') return plant(fresh, random);
    return action === 'home' ? fresh : s;
  }
  if (action !== answer(s)) {
    if (s.step !== 'plant' || !s.offer.includes(action)) return s;
    return { ...s, hint: true, feedback: action === 'plum' && s.fruit === 'apple' ? [20] : [] };
  }
  const next = { ...s, turns: s.turns + 1, listened: s.listened + Number(listened && !s.hint),
    hint: false, feedback: [] };
  if (s.step === 'plant' && s.focus !== 'Listen & Plant') return { ...next, step: 'water' };
  if (s.step === 'water') {
    return { ...next, step: s.focus === 'Plan Ahead' ? 'harvest' : 'wait', feedback: [11] };
  }
  if (s.step === 'wait') return { ...next, step: 'harvest', feedback: [15] };
  next.feedback = [s.fruit === 'apple' ? 17 : 21];
  next.baskets++;
  return next.baskets === 5 ? { ...next, step: 'picnic' } : plant(next, random);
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

const pictures = {
  'farmhand-bunny': '🐰', 'early-bird': '🐦', 'lucky-dog': '🐶', 'worker-bee': '🐝',
  play: '▶', apple: '🍎', orange: '🍊', cherry: '🍒', plum: '🟣', pear: '🍐', olive: '🫒',
  water: '💧', sun: '☀️', umbrella: '☂️', basket: '🧺', again: '🔄', home: '🏠', listen: '🔊',
};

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

function picture(id) {
  if (!fruits.includes(id) && id !== 'scarecrow') return element('span', '', pictures[id]);
  const img = element('img', '');
  img.alt = '';
  img.src = './assets/' + (id === 'scarecrow' ? 'structures' : 'trees') + '/' + id + '.png';
  return img;
}

// Each new action cancels the entire old queue, including pending decodes.
function narrator(audio) {
  let version = 0, source, finish;
  // unlock() already started bank.init(). Wait for its manifest without
  // starting a second preload of every strategy sound.
  async function waitForBank(request) {
    while (audio.bank && !audio.bank.manifestReady && version === request) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  }
  function stop(quiet) {
    version++;
    if (source) {
      source.onended = null;
      source.stop();
      source = null;
      finish();
    }
    background(audio, quiet ? 0 : 1);
  }
  async function say(lines, quiet, done) {
    const request = version;
    await waitForBank(request);
    for (const id of lines) {
      if (request !== version) return;
      const file = audio.bank?.manifest?.narrator?.[id];
      if (!file || audio.muted) continue;
      const buffer = await audio.bank._decodeFile(file);
      if (request !== version) return;
      if (!buffer) continue;
      await new Promise(resolve => {
        finish = resolve;
        source = speak(audio, buffer, quiet);
        const restore = source.onended;
        source.onended = () => {
          restore();
          source = null;
          resolve();
        };
      });
    }
    if (request === version) done();
  }
  return { say, stop };
}

function meadow(stage, host) {
  const models = new Map();
  let state = start(), listening = false, hopUntil = 0, plantedAt = 0, wateredAt = 0;
  const now = () => performance.now() / 1000;
  const plot = stage.sproutPlot(t => {
    const time = now();
    const picnic = state.step === 'picnic';
    for (const [i, id] of friends.entries()) {
      const model = models.get(id);
      if (!model) continue;
      const selected = id === state.friend;
      model.visible = picnic || state.step === 'friend' || selected;
      const hop = picnic || (selected && time < hopUntil);
      const x = picnic ? -4.6 + i * 1.36 : state.step === 'friend' ? (i - 1.5) * 1.65 : -1.62;
      model.position.set(x, hop ? Math.abs(Math.sin(t * 10 + i)) * .32 : 0, picnic ? -1.65 + i % 2 : .55);
      model.rotation.y = .22 + Math.sin(t * (hop ? 12 : 2)) * (hop ? .42 : .08);
      model.rotation.z = hop ? Math.sin(t * 11) * .15 : selected && listening ? -.13 : 0;
    }
    for (const fruit of fruits) {
      const tree = models.get(fruit);
      if (!tree) continue;
      tree.visible = fruit === state.fruit && ['water', 'wait', 'harvest'].includes(state.step);
      const age = Math.min(1, (time - plantedAt) * 2.5);
      const growth = state.step === 'water' ? 0 : Math.min(1, Math.max(0, time - wateredAt));
      tree.scale.setScalar((.36 + growth * .64) * (1 - (1 - age) ** 3));
      tree.rotation.z = Math.sin(t * 2) * .026;
    }
    const straw = models.get('scarecrow');
    if (straw) straw.visible = state.step === 'harvest' && state.feedback.includes(15) && state.baskets % 3 === 2;
  });
  if (plot) {
    async function add(id, folder, height) {
      const model = await plot.load(folder + '/' + id + '.glb', height);
      if (!model) return;
      model.visible = false;
      if (id === 'scarecrow') model.position.x = 1.65;
      models.set(id, model);
      plot.group.add(model);
    }
    friends.forEach(id => add(id, 'characters', 1.65));
    fruits.forEach(id => add(id, 'trees', 2.1));
    add('scarecrow', 'structures', 1.6);
  }
  const props = element('div', 'sprout-props');
  host.append(props);
  function show(next, action) {
    state = next;
    props.replaceChildren();
    if (action && !state.hint) hopUntil = now() + 1;
    if (state.step === 'water' && action) plantedAt = now();
    if (action === 'water') wateredAt = now();
    if (!plot) {
      props.append(element('span', '', pictures[state.friend]));
      if (['water', 'wait', 'harvest'].includes(state.step)) props.append(picture(state.fruit));
    }
    if (state.step === 'wait') {
      props.append(element('span', 'sprout-sky', ['☀️', '☁️', '🪿 🪿'][state.baskets % 3]));
    }
    if (state.step === 'picnic') {
      for (let i = 0; i < 26; i++) {
        const petal = element('span', 'sprout-petal', '🌸');
        petal.style.left = (i * 37 % 100) + '%';
        petal.style.animationDelay = -(i % 9) * .51 + 's';
        props.append(petal);
      }
    }
  }
  return { show, tilt: value => { listening = value; }, close: () => plot?.close() };
}

function burst(host, icon, target) {
  const bounds = host.getBoundingClientRect();
  const end = target?.getBoundingClientRect();
  for (let i = -2; i <= 2; i++) {
    const particle = element('span', 'sprout-particle', icon);
    host.append(particle);
    const dx = end ? end.left + end.width / 2 - bounds.width / 2 : 0;
    const dy = end ? end.top + end.height / 2 - bounds.height / 2 : 0;
    const transform = (x, y, scale) => 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
    particle.animate([
      { transform: transform(icon === '💧' ? 110 : 0, 0, .4) },
      { transform: transform(i * 34, -86 + Math.abs(i) * 12, 1) },
      { transform: transform(dx, dy, .65), offset: .8 },
      { transform: transform(dx, dy - 22, .2), opacity: 0 },
    ], { duration: 850, delay: (i + 2) * 75, fill: 'both' }).onfinish = () => particle.remove();
  }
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

function parentCorner(root, state, settings, setQuiet, resume, exit) {
  const card = element('dialog', 'sprout-parent');
  card.append(element('h2', '', 'Parent corner'));
  function choices(title, key, options, labels) {
    const group = element('fieldset', '');
    group.append(element('legend', '', title));
    const buttons = options.map((value, i) => {
      const b = button(labels[i], labels[i], () => {
        settings[key] = value;
        if (key === 'quiet') setQuiet(value);
        buttons.forEach(other => other.setAttribute('aria-pressed', String(other === b)));
      });
      b.setAttribute('aria-pressed', String(settings[key] === value));
      group.append(b);
      return b;
    });
    card.append(group);
  }
  choices('Quiet mode', 'quiet', [true, false], ['Speech only', 'Music & speech']);
  choices('Wait time', 'wait', [5, 8, 'manual'], ['Five seconds', 'Eight seconds', 'Manual']);
  choices('Focus', 'focus', focuses, focuses);
  card.append(element('p', '', 'Baskets · ' + counts[state.baskets] + '   •   Listened first on ' +
    counts[state.listened] + ' of ' + counts[state.turns] + ' turns'));
  card.append(button('Back to play', 'Back to play', () => card.close()),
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

  let state = start();
  const settings = { quiet: false, wait: 8, focus: state.focus };
  const scene = meadow(stage, root);
  const voice = narrator(audio);
  let timer, heard = false, firstListen = true, correct;
  function pause() {
    clearTimeout(timer);
    voice.stop(settings.quiet);
    scene.tilt(false);
  }
  function parent() {
    pause();
    parentCorner(root, state, settings, voice.stop, () => {
      state = { ...state, focus: settings.focus, feedback: [] };
      render();
    }, () => {
      voice.stop(false);
      slot.replaceWith(canvas);
      leaving = true;
      root.close();
      root.remove();
      scene.close();
      exit();
    });
  }

  function narrate(lines, repeat = true) {
    pause();
    heard = false;
    voice.say(lines, settings.quiet, () => {
      heard = firstListen;
      if (state.step === 'picnic' && !settings.quiet && audio.ctx && !audio.muted) audio.playWin();
      if (!correct) return;
      scene.tilt(true);
      if (state.hint) correct.classList.add('hint');
      if (!repeat || settings.wait === 'manual' || state.hint) return;
      const since = performance.now();
      function check() {
        const elapsed = performance.now() - since;
        const { hint, repeat } = timing(elapsed, settings.wait);
        if (hint) correct.classList.add('hint');
        if (repeat) {
          firstListen = false;
          narrate([prompt(state)], false);
        } else timer = setTimeout(check, settings.wait * 1000 - elapsed - (hint ? 0 : 1000));
      }
      timer = setTimeout(check, settings.wait * 1000 - 1000);
    });
  }

  function choose(id, target) {
    if (id === 'listen') {
      firstListen = false;
      correct?.classList.remove('hint');
      narrate([prompt(state)]);
      return;
    }
    root.querySelector('.sprout-pair')?.remove();
    const previous = state;
    state = tap(state, id, Math.random, heard);
    if (previous === state) return;
    if (state.hint) {
      // The supplied voice has just one named correction. For other pairs
      // show both pictures and repeat the correct recorded request.
      const pair = element('div', 'sprout-pair', pictures[id] + '  ·  ' + pictures[state.fruit]);
      root.append(pair);
      pair.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 1200, duration: 350 })
        .onfinish = () => pair.remove();
      correct.classList.add('hint');
      target.classList.add('recast');
      narrate(state.feedback.length ? state.feedback : [prompt(state)]);
      return;
    }
    if (answer(previous)) {
      burst(root, '✨');
      if (id === 'water') burst(root, '💧');
      if (state.baskets > previous.baskets) {
        const basket = element('span', 'sprout-catch', pictures.basket);
        root.append(basket);
        burst(root, pictures[previous.fruit], basket);
        basket.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 1100, duration: 250 })
          .onfinish = () => basket.remove();
      }
    }
    render(id);
  }

  function render(action) {
    firstListen = true;
    scene.show(state, action);
    stars.textContent = safeText(state.step === 'friend' ? '' : '⭐'.repeat(state.baskets) + '☆'.repeat(5 - state.baskets));
    dock.replaceChildren();
    correct = null;
    const ids = {
      friend: [...friends, 'play'], plant: state.offer?.slice(), water: ['water'],
      wait: [answer(state)], harvest: ['basket'], picnic: ['again', 'home'],
    }[state.step];
    if (answer(state)) ids.push('listen');
    for (const id of ids) {
      const label = { listen: 'Listen again', again: 'Play again', home: 'Switch friends' }[id] || id.replaceAll('-', ' ');
      const b = button(label, '', () => choose(id, b));
      b.className = 'sprout-' + id;
      b.append(picture(id));
      if (fruits.includes(id)) b.append(element('span', 'sprout-fruit', pictures[id]));
      if (friends.includes(id)) b.setAttribute('aria-pressed', String(id === state.friend));
      if (id === answer(state)) correct = b;
      dock.append(b);
    }
    (dock.querySelector('[aria-pressed="true"]') || dock.firstElementChild).focus({ preventScroll: true });
    narrate([...state.feedback, prompt(state)]);
  }
  render();
}
