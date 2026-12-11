import {
  CHARACTERS,
  CHAR_BY_ID,
  FRUIT_BY_ID,
  EVENT_TEMPLATES,
  STRUCTURES,
  STRUCTURE_BY_ID,
  getCalendarSeason,
  getSaplingCosts,
  yieldForFruit,
  createGame,
  applyPlayerAction,
  executeTrade,
  resolveRound,
  advanceToNextRound,
  continueEndless,
  serializeState,
  deserializeState,
  getForecast,
} from './engine.js';
import {
  PLAYER_EMOJIS,
  generateRoundBanter,
  generateEmojiReply,
  generateActionBanter,
} from './banter.js';
import {
  TROPHY_DEFS,
  TROPHY_BY_ID,
  evaluateTrophies,
  loadUnlockedTrophies,
  saveUnlockedTrophies,
  saveGameSnapshot,
  loadGameSnapshot,
  clearGameSnapshot,
} from './trophies.js';
import { OrchardAudio } from './audio.js';
import { WeatherVfx } from './vfx.js';

const audio = new OrchardAudio();
const vfx = new WeatherVfx(document.getElementById('weather-canvas'));

let state = null;
let selectedCharId = 'early-bird';
let selectedGiveId = null;
let selectedWant = null; // { playerId, groveId }
let lastPlantedId = null;
let activeTimers = [];
let diceRafId = null;
let isRolling = false;
let chatHistory = [];
let lastEmojiSentAt = 0;
let unlockedTrophies = loadUnlockedTrophies();

const DIE_GLYPHS = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const FACE_ANGLES = {
  1: { x: 0, y: 0 },
  2: { x: -90, y: 0 },
  3: { x: 0, y: -90 },
  4: { x: 0, y: 90 },
  5: { x: 90, y: 0 },
  6: { x: 0, y: 180 },
};

const $ = (id) => document.getElementById(id);

function scheduleTimer(fn, ms) {
  const id = window.setTimeout(() => {
    activeTimers = activeTimers.filter((t) => t !== id);
    fn();
  }, ms);
  activeTimers.push(id);
  return id;
}

function clearPendingTimers() {
  for (const id of activeTimers) window.clearTimeout(id);
  activeTimers = [];
  if (diceRafId !== null) {
    window.cancelAnimationFrame(diceRafId);
    diceRafId = null;
  }
  isRolling = false;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function showFloat(text, { negative = false } = {}) {
  const layer = $('float-layer');
  const pop = el('div', `float-pop${negative ? ' neg' : ''}`, text);
  layer.appendChild(pop);
  window.setTimeout(() => pop.remove(), 1550);
}

function triggerStageShake() {
  const stage = $('orchard-stage');
  stage.classList.remove('shake');
  void stage.offsetWidth;
  stage.classList.add('shake');
}

function updateTrophyBadge() {
  $('btn-trophies').textContent = `🏆 ${unlockedTrophies.size}/${TROPHY_DEFS.length}`;
}

function checkAndUnlockTrophies() {
  if (!state) return;
  const newly = evaluateTrophies(state, unlockedTrophies);
  if (newly.length === 0) return;
  for (const id of newly) {
    unlockedTrophies.add(id);
    const def = TROPHY_BY_ID[id];
    if (def) {
      showFloat(`🏆 Trophy: ${def.icon} ${def.name}!`);
    }
  }
  saveUnlockedTrophies(unlockedTrophies);
  updateTrophyBadge();
}

function persistLiveGame() {
  if (!state) return;
  if (state.phase === 'gameover') {
    clearGameSnapshot();
    return;
  }
  saveGameSnapshot(serializeState(state));
}

function refreshResumeButton() {
  const restored = deserializeState(loadGameSnapshot());
  const btn = $('btn-resume-game');
  if (restored && restored.players[0]) {
    const p0 = restored.players[0];
    const modeTag = restored.targets.endless ? 'Endless' : `R${restored.round}`;
    btn.textContent = `💾 Resume ${p0.name} (${modeTag} · $${p0.bucks} · ${p0.groves.length}🌳)`;
    btn.classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
  }
}

function anyModalOpen() {
  return ['start-modal', 'trade-modal', 'reel-modal', 'build-modal', 'trophy-modal', 'gameover-modal'].some(
    (id) => !$(id).classList.contains('hidden'),
  );
}

function postChatMessage({ charId, name, text, isHuman = false, toast = true }) {
  const round = state ? state.round : 1;
  chatHistory.unshift({ charId, name, text, isHuman, round });
  if (chatHistory.length > 40) chatHistory.length = 40;
  renderChatList();

  if (toast) {
    const stack = $('banter-toast-stack');
    const card = el('div', `banter-toast${isHuman ? ' human' : ''}`);
    const img = document.createElement('img');
    img.src = `./assets/characters/${charId}.png`;
    img.alt = name;
    card.appendChild(img);

    const body = el('div');
    body.appendChild(el('div', 'banter-toast-name', isHuman ? `${name} (You)` : name));
    body.appendChild(el('div', 'banter-toast-text', text));
    card.appendChild(body);
    stack.appendChild(card);

    while (stack.children.length > 2) stack.firstElementChild.remove();

    window.setTimeout(() => card.classList.add('fade-out'), 3900);
    window.setTimeout(() => card.remove(), 4250);
  }
}

function queueBanterLines(lines, startDelayMs = 250) {
  const activeState = state;
  lines.forEach((line, idx) => {
    scheduleTimer(() => {
      if (state !== activeState) return;
      audio.playPop();
      postChatMessage({ ...line, isHuman: false, toast: true });
    }, startDelayMs + idx * 1350);
  });
}

function renderChatList() {
  const list = $('chat-list');
  list.replaceChildren();
  for (const m of chatHistory) {
    const li = el('li', `chat-msg${m.isHuman ? ' human' : ''}`);
    const img = document.createElement('img');
    img.src = `./assets/characters/${m.charId}.png`;
    img.alt = m.name;
    li.appendChild(img);

    const body = el('div');
    body.appendChild(el('div', 'chat-who', `${m.name}${m.isHuman ? ' (You)' : ''} · R${m.round}`));
    body.appendChild(el('div', '', m.text));
    li.appendChild(body);
    list.appendChild(li);
  }
}

function renderEmojiBar() {
  const bar = $('emoji-bar');
  bar.replaceChildren();
  for (const em of PLAYER_EMOJIS) {
    const btn = el('button', 'emoji-btn', `${em.emoji} ${em.label}`);
    btn.type = 'button';
    btn.title = em.bubble;
    btn.addEventListener('click', () => handlePlayerEmoji(em));
    bar.appendChild(btn);
  }
}

function handlePlayerEmoji(em) {
  if (!state) return;
  const now = Date.now();
  if (now - lastEmojiSentAt < 350) return;
  lastEmojiSentAt = now;

  audio.unlock();
  audio.playPop();
  const human = state.players[0];
  postChatMessage({
    charId: human.charId,
    name: human.name,
    text: em.bubble,
    isHuman: true,
    toast: true,
  });

  const reply = generateEmojiReply(state, em.id);
  if (reply) {
    const activeState = state;
    scheduleTimer(() => {
      if (state !== activeState) return;
      audio.playPop();
      postChatMessage({ ...reply, isHuman: false, toast: true });
    }, 650);
  }
}

function applyWeatherTheme(eventId) {
  const fx = $('weather-fx');
  fx.className = 'weather-fx';
  if (!eventId || eventId === 'calm') {
    vfx.setMode('calm');
    return;
  }
  if (eventId === 'sunny' || eventId === 'riches') fx.classList.add('sunny');
  else if (eventId === 'frost') fx.classList.add('frost');
  else if (eventId === 'fire') fx.classList.add('fire');
  else if (eventId === 'swarm') fx.classList.add('swarm');
  else if (eventId === 'goose') fx.classList.add('goose');
  else fx.classList.add('storm');
  vfx.setMode(eventId);
}

function setVideoSource(videoEl, eventId) {
  const mp4 = `./assets/videos/${eventId}.mp4`;
  const poster = `./assets/events/${eventId}.jpg`;
  videoEl.poster = poster;
  if (videoEl.getAttribute('src') !== mp4) {
    videoEl.src = mp4;
  }
  if (videoEl.readyState >= 1) {
    try {
      videoEl.currentTime = 0;
    } catch {
      // Ignore WebKit seek error if metadata not ready
    }
  }
  videoEl.play().catch(() => {});
}

function animate3DDiceRoll({ targetFace, bannerText, onLanded, onComplete }) {
  if (diceRafId !== null) {
    window.cancelAnimationFrame(diceRafId);
    diceRafId = null;
  }
  const overlay = $('dice-overlay');
  const cube = $('dice-cube');
  const wrap = $('dice-cube-wrap');
  const shadow = $('dice-shadow');
  const verdict = $('dice-verdict');

  $('dice-banner-label').textContent = bannerText;
  verdict.className = 'dice-verdict';
  verdict.textContent = 'Tumbling across the orchard tray…';
  overlay.classList.add('visible');

  const face = Math.max(1, Math.min(6, Number(targetFace) || 1));
  const end = FACE_ANGLES[face];
  const extraX = (2 + Math.floor(Math.random() * 2)) * 360;
  const extraY = (2 + Math.floor(Math.random() * 2)) * 360;
  const startX = end.x - extraX - 110;
  const startY = end.y - extraY + 85;
  const startZ = (Math.random() > 0.5 ? 1 : -1) * 260;

  const durationMs = 1280;
  const startTs = performance.now();
  isRolling = true;
  audio.playDiceRoll(durationMs);

  const step = (now) => {
    const t = Math.min(1, (now - startTs) / durationMs);
    const ease = 1 - Math.pow(1 - t, 3);
    const rx = startX + (end.x - startX) * ease;
    const ry = startY + (end.y - startY) * ease;
    const rz = startZ * (1 - ease);

    const bounce = Math.abs(Math.sin(t * Math.PI * 3.5)) * Math.pow(1 - t, 1.45) * 92;
    const driftX = Math.sin(t * Math.PI * 2.0) * (1 - ease) * 44;
    const scale = 1 + (bounce / 92) * 0.14;

    wrap.style.transform = `translate3d(${driftX.toFixed(1)}px, ${(-bounce).toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
    cube.style.transform = `rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg) rotateZ(${rz.toFixed(1)}deg)`;

    const shScale = Math.max(0.48, 1 - (bounce / 130));
    shadow.style.transform = `translateX(${(driftX * 0.85).toFixed(1)}px) scale(${shScale.toFixed(2)})`;
    shadow.style.opacity = String((0.35 + shScale * 0.5).toFixed(2));

    if (t < 1) {
      diceRafId = window.requestAnimationFrame(step);
      return;
    }

    diceRafId = null;
    wrap.style.transform = 'translate3d(0, 0, 0) scale(1)';
    cube.style.transform = `rotateX(${end.x}deg) rotateY(${end.y}deg) rotateZ(0deg)`;
    shadow.style.transform = 'scale(1)';
    shadow.style.opacity = '0.85';

    const stamp = onLanded ? onLanded(face) : { text: `${DIE_GLYPHS[face]} Rolled ${face}!`, tone: 'safe' };
    verdict.textContent = stamp.text;
    verdict.className = `dice-verdict ${stamp.tone || 'safe'}`;

    scheduleTimer(() => {
      overlay.classList.remove('visible');
      isRolling = false;
      if (onComplete) onComplete();
    }, 820);
  };

  diceRafId = window.requestAnimationFrame(step);
}

function renderCharacterPicker() {
  const grid = $('char-grid');
  grid.replaceChildren();
  for (const ch of CHARACTERS) {
    const fav = FRUIT_BY_ID[ch.favoriteFruit];
    const dud = FRUIT_BY_ID[ch.dudFruit];
    const btn = el('button', `char-option${ch.id === selectedCharId ? ' selected' : ''}`);
    btn.type = 'button';

    const img = document.createElement('img');
    img.src = `./assets/characters/${ch.id}.png`;
    img.alt = ch.name;
    btn.appendChild(img);
    btn.appendChild(el('strong', '', ch.name));
    btn.appendChild(el('span', 'tag', ch.tagline));
    btn.appendChild(el('span', 'wheel-pill', `★ ${fav.name} ($2) · ✕ ${dud.name} ($0)`));

    btn.addEventListener('click', () => {
      selectedCharId = ch.id;
      audio.playClick();
      renderCharacterPicker();
    });
    grid.appendChild(btn);
  }
  refreshResumeButton();
}

function startNewGame() {
  clearPendingTimers();
  audio.unlock();
  audio.playPlant();
  const mode = $('sel-mode').value;
  const pace = $('sel-pace').value;
  const playerCount = Number($('sel-players').value) || 4;
  const seed = Date.now() & 0x7fffffff;
  state = createGame({ humanCharId: selectedCharId, playerCount, mode, pace, seed });
  lastPlantedId = null;
  chatHistory = [];
  $('banter-toast-stack').replaceChildren();
  $('start-modal').classList.add('hidden');
  $('gameover-modal').classList.add('hidden');
  $('dice-overlay').classList.remove('visible');
  $('event-banner').classList.remove('visible');
  $('event-video').pause();
  applyWeatherTheme('calm');
  persistLiveGame();
  renderAll();

  const ais = state.players.slice(1);
  if (ais.length > 0) {
    const first = generateEmojiReply(state, 'wave');
    const lines = first ? [first] : [];
    if (ais.length > 1) {
      const secondAi = ais.find((a) => a.charId !== first?.charId) || ais[1];
      const fav = FRUIT_BY_ID[CHAR_BY_ID[secondAi.charId].favoriteFruit].name;
      lines.push({
        charId: secondAi.charId,
        name: secondAi.name,
        text: `Good luck, everyone! I've got my eye on ${fav} saplings this season! 🌱✨`,
      });
    }
    queueBanterLines(lines, 550);
  }
}

function resumeSavedGame() {
  const snap = loadGameSnapshot();
  const restored = deserializeState(snap);
  if (!restored) return;
  clearPendingTimers();
  audio.unlock();
  audio.playPlant();
  state = restored;
  if (state.phase === 'event') advanceToNextRound(state);
  lastPlantedId = null;
  chatHistory = [];
  $('banter-toast-stack').replaceChildren();
  $('start-modal').classList.add('hidden');
  $('gameover-modal').classList.add('hidden');
  $('dice-overlay').classList.remove('visible');
  $('event-banner').classList.remove('visible');
  $('event-video').pause();
  applyWeatherTheme('calm');
  renderAll();
  showFloat(`💾 Welcome back to Round ${state.round}!`);
}

function renderHud() {
  const human = state.players[0];
  const ch = CHAR_BY_ID[human.charId];
  const fav = FRUIT_BY_ID[ch.favoriteFruit].name;
  const dud = FRUIT_BY_ID[ch.dudFruit].name;
  const season = getCalendarSeason(state.round);

  $('hud-avatar').src = `./assets/characters/${human.charId}.png`;
  $('hud-avatar').alt = ch.name;
  $('hud-role').textContent = `${ch.name} · ★ ${fav} ($2) · ✕ ${dud} ($0)`;

  const stage = $('orchard-stage');
  stage.classList.remove('season-spring', 'season-summer', 'season-autumn', 'season-winter');
  stage.classList.add(`season-${season.id}`);

  const seasonPill = $('hud-season');
  seasonPill.textContent = `${season.icon} ${season.name} · Y${season.year}`;
  seasonPill.title = `${season.name} (Year ${season.year}): ${season.bonus}`;

  if (state.targets.endless) {
    $('hud-round').textContent = `Round ${state.round}`;
    $('hud-bucks').textContent = `$${human.bucks} (Endless)`;
    $('hud-groves').textContent = `${human.groves.length} Groves`;
  } else {
    $('hud-round').textContent = `Round ${state.round}`;
    $('hud-bucks').textContent = `$${human.bucks} / $${state.targets.bucks}`;
    $('hud-groves').textContent = `${human.groves.length} / ${state.targets.groves} Groves`;
  }

  const forecast = getForecast(state);
  if (state.mode === 'classic') {
    $('hud-forecast').textContent = 'Classic Mode (Blind Events)';
  } else if (forecast.length > 0) {
    const names = forecast.map((e) => `${e.icon} ${e.name}${e.num ? ` #${e.num}` : ''}`).join(' · ');
    $('hud-forecast').textContent = `Forecast: ${names}`;
  } else {
    $('hud-forecast').textContent = 'Forecast: Reshuffling';
  }

  $('insurance-dome').classList.toggle('active', Boolean(human.insured));
  updateTrophyBadge();
}

function renderStructuresYard() {
  const human = state.players[0];
  const yard = $('structures-yard');
  yard.replaceChildren();
  for (const sid of human.structures || []) {
    const s = STRUCTURE_BY_ID[sid];
    if (!s) continue;
    const card = el('div', 'yard-prop');
    card.title = `${s.name}: ${s.desc}`;
    const img = document.createElement('img');
    img.src = `./assets/structures/${s.id}.png`;
    img.alt = s.name;
    card.appendChild(img);
    card.appendChild(el('span', '', s.name));
    yard.appendChild(card);
  }
}

function renderOrchardPlots() {
  const human = state.players[0];
  const layer = $('plots-layer');
  const needsExpanded = state.pace === 'grand' || state.pace === 'endless' || human.groves.length > 12;
  const plotCount = needsExpanded ? 16 : 12;
  layer.classList.toggle('expanded', needsExpanded);
  layer.replaceChildren();

  const slotMap = new Map();
  let extraCount = 0;
  for (const g of human.groves) {
    if (g.slot < plotCount && !slotMap.has(g.slot)) {
      slotMap.set(g.slot, g);
    } else {
      extraCount += 1;
    }
  }

  const hasCider = (human.structures || []).includes('cider-press');

  const cols = 4;
  for (let slot = 0; slot < plotCount; slot++) {
    const rowIdx = Math.floor(slot / cols);
    const grove = slotMap.get(slot);
    const plot = el('div', `farm-plot row-${rowIdx}${grove ? ' planted' : ''}`);
    if (grove) {
      const fruit = FRUIT_BY_ID[grove.fruitId];
      const y = yieldForFruit(human.charId, grove.fruitId);
      const effectiveY = y === 2 && hasCider ? 3 : y;
      const img = document.createElement('img');
      img.src = `./assets/trees/${grove.fruitId}.png`;
      img.alt = `${fruit.name} tree`;
      img.className = `tree-sprite${grove.id === lastPlantedId ? ' just-planted' : ''}`;
      img.style.animationDelay = `${(slot % 4) * 0.45}s`;
      plot.appendChild(img);

      const tagClass = y === 2 ? 'tree-tag fav' : y === 0 ? 'tree-tag dud' : 'tree-tag';
      const label =
        y === 2
          ? `#${fruit.num} ${fruit.name} ★$${effectiveY}`
          : y === 0
            ? `#${fruit.num} ${fruit.name} $0`
            : `#${fruit.num} ${fruit.name} $1`;
      plot.appendChild(el('span', tagClass, label));
    }
    plot.appendChild(el('div', 'plot-soil'));
    layer.appendChild(plot);
  }
  if (extraCount > 0) {
    layer.appendChild(el('div', 'extra-groves-pill', `+${extraCount} more grove${extraCount > 1 ? 's' : ''} in valley`));
  }
}

function renderActionDock() {
  const human = state.players[0];
  const canAct = state.phase === 'action' && !human.actedThisRound && !isRolling;
  const isRound1 = state.round === 1;
  const costs = getSaplingCosts(state);
  const season = getCalendarSeason(state.round);
  const ownedStructs = human.structures || [];
  const stageEl = $('orchard-stage');
  if (stageEl) stageEl.dataset.season = season.name.toLowerCase();

  $('nursery-label').textContent =
    state.mode === 'classic'
      ? 'Classic Manual Mode — Buy Top Orchard Card ($5) to Roll Season Die'
      : isRound1
        ? 'Round 1: Pick Your First Sapling ($5) — Planting Rolls the 3D Season Die!'
        : `${season.icon} ${season.name}: ${season.bonus} · Pick 1 Action to Roll Season Die`;

  const nurseryEl = $('nursery-group');
  nurseryEl.replaceChildren();

  if (state.mode === 'living') {
    state.nursery.forEach((card, idx) => {
      const fruit = FRUIT_BY_ID[card.fruitId];
      const y = yieldForFruit(human.charId, card.fruitId);
      const cardClass = y === 2 ? 'sapling-card fav-card' : y === 0 ? 'sapling-card dud-card' : 'sapling-card';
      const btn = el('button', cardClass);
      btn.type = 'button';
      btn.disabled = !canAct || human.bucks < costs.nursery;

      const img = document.createElement('img');
      img.src = `./assets/trees/${card.fruitId}.png`;
      img.alt = fruit.name;
      btn.appendChild(img);

      const meta = el('div', 'sapling-meta');
      meta.appendChild(el('span', 'sapling-name', `#${fruit.num} ${fruit.name} ($${costs.nursery})`));
      const yText = y === 2 ? '★ Favorite (+$2/rd)' : y === 0 ? '✕ Dud ($0 — trade!)' : '+$1/rd';
      meta.appendChild(el('span', `sapling-yield${y === 2 ? ' fav' : y === 0 ? ' dud' : ''}`, yText));
      btn.appendChild(meta);

      btn.addEventListener('click', () => handleHumanAction({ type: 'buy_nursery', nurseryIndex: idx }));
      nurseryEl.appendChild(btn);
    });
  }

  const rivalsHaveGroves = state.players.slice(1).some((p) => p.groves.length > 0);
  const canBuildAny =
    state.mode === 'living' &&
    !isRound1 &&
    STRUCTURES.some((s) => !ownedStructs.includes(s.id));

  $('btn-mystery').textContent =
    state.mode === 'classic' ? '🌱 Buy Top Orchard ($5)' : `🌱 Mystery Sapling ($${costs.mystery})`;
  $('btn-mystery').disabled = !canAct || human.bucks < costs.mystery;
  $('btn-build').textContent = `🏡 Build (${ownedStructs.length}/3)`;
  $('btn-build').disabled = !canAct || !canBuildAny;
  $('btn-insure').disabled = !canAct || isRound1 || human.bucks < 5;
  $('btn-work').disabled = !canAct || isRound1;
  $('btn-trade').disabled = !canAct || isRound1 || human.tradedThisRound || human.groves.length === 0 || !rivalsHaveGroves;
}

function renderRivalsAndLog() {
  const list = $('rival-list');
  list.replaceChildren();
  const maxBucks = Math.max(1, ...state.players.map((p) => p.bucks));
  for (const p of state.players) {
    const card = el('div', `rival-card${p.isHuman ? ' human' : ''}`);
    const img = document.createElement('img');
    img.src = `./assets/characters/${p.charId}.png`;
    img.alt = p.name;
    card.appendChild(img);

    const body = el('div');
    const top = el('div', 'rival-top');
    const sIcons = (p.structures || []).map((id) => STRUCTURE_BY_ID[id]?.icon || '').join('');
    top.appendChild(el('span', '', `${p.name}${p.isHuman ? ' (You)' : ''}${p.insured ? ' 🛡️' : ''}${sIcons ? ` ${sIcons}` : ''}`));
    top.appendChild(el('span', '', `$${p.bucks} · ${p.groves.length}🌳`));
    body.appendChild(top);
    body.appendChild(el('div', 'rival-sub', p.lastAction));

    const pct = state.targets.endless
      ? Math.min(100, Math.round((p.bucks / maxBucks) * 100))
      : Math.min(
          100,
          Math.round(
            50 * Math.min(1, p.groves.length / state.targets.groves) +
              50 * Math.min(1, p.bucks / state.targets.bucks),
          ),
        );
    const track = el('div', 'prog-track');
    const fill = el('div', 'prog-fill');
    fill.style.width = `${pct}%`;
    track.appendChild(fill);
    body.appendChild(track);
    card.appendChild(body);
    list.appendChild(card);
  }

  const logList = $('log-list');
  logList.replaceChildren();
  for (const entry of state.log.slice(0, 24)) {
    logList.appendChild(el('li', '', `R${entry.round}: ${entry.text}`));
  }
  renderChatList();
}

function renderAll() {
  renderHud();
  renderStructuresYard();
  renderOrchardPlots();
  renderActionDock();
  renderRivalsAndLog();
}

function openBuildModal() {
  if (!state) return;
  audio.playClick();
  const human = state.players[0];
  const owned = human.structures || [];
  const grid = $('struct-grid');
  grid.replaceChildren();

  for (const s of STRUCTURES) {
    const isOwned = owned.includes(s.id);
    const card = el('div', `struct-card${isOwned ? ' owned' : ''}`);
    const img = document.createElement('img');
    img.src = `./assets/structures/${s.id}.png`;
    img.alt = s.name;
    card.appendChild(img);
    card.appendChild(el('strong', '', `${s.icon} ${s.name}`));
    card.appendChild(el('p', '', s.desc));

    const btn = el(
      'button',
      isOwned ? 'btn' : 'btn primary',
      isOwned ? 'Built ✓' : `Build for $${s.cost}`,
    );
    btn.type = 'button';
    btn.disabled = isOwned || human.bucks < s.cost || state.phase !== 'action' || isRolling;
    btn.addEventListener('click', () => {
      $('build-modal').classList.add('hidden');
      handleHumanAction({ type: 'buy_structure', structureId: s.id });
    });
    card.appendChild(btn);
    grid.appendChild(card);
  }

  $('build-modal').classList.remove('hidden');
}

function openTrophyModal() {
  audio.playClick();
  const grid = $('trophy-grid');
  grid.replaceChildren();
  for (const t of TROPHY_DEFS) {
    const isUnlocked = unlockedTrophies.has(t.id);
    const card = el('div', `trophy-card${isUnlocked ? ' unlocked' : ''}`);
    card.appendChild(el('div', 'trophy-icon', isUnlocked ? t.icon : '🔒'));
    const body = el('div');
    body.appendChild(el('div', 'trophy-name', `${t.name}${isUnlocked ? ' ✓' : ''}`));
    body.appendChild(el('div', 'trophy-desc', t.desc));
    card.appendChild(body);
    grid.appendChild(card);
  }
  $('trophy-modal').classList.remove('hidden');
}

function handleHumanAction(action) {
  if (!state || state.phase !== 'action' || isRolling) return;
  const human = state.players[0];
  const wasInsuredBefore = human.insured;
  const beforeIds = new Set(human.groves.map((g) => g.id));

  try {
    applyPlayerAction(state, human, action);
  } catch (err) {
    showFloat(err.message, { negative: true });
    return;
  }

  const humanInsured = human.insured || wasInsuredBefore;

  if (action.type === 'buy_nursery' || action.type === 'buy_mystery') {
    const added = human.groves.find((g) => !beforeIds.has(g.id));
    lastPlantedId = added ? added.id : null;
    audio.playPlant();
  } else if (action.type === 'buy_structure') {
    const s = STRUCTURE_BY_ID[action.structureId];
    audio.playWin();
    showFloat(`🏡 Built ${s.name}!`);
    const cheer = generateEmojiReply(state, 'party');
    if (cheer) postChatMessage({ ...cheer, isHuman: false, toast: true });
  } else if (action.type === 'buy_insurance') {
    audio.playShield();
    showFloat('🛡️ Orchard Insured!');
    const line = generateActionBanter(state, 'buy_insurance');
    if (line) postChatMessage({ ...line, isHuman: false, toast: true });
  } else if (action.type === 'extra_work') {
    audio.playWork();
    showFloat('🧰 Extra Work (+$5 at harvest)');
  }

  isRolling = true;
  checkAndUnlockTrophies();
  renderAll();

  const activeState = state;
  scheduleTimer(() => {
    if (state !== activeState) return;
    const outcome = resolveRound(state);
    const { event, results } = outcome;
    const humanRes = results[0];
    const isHit = event.kind === 'disaster' && humanRes.roll === event.num;
    const isBoom = event.kind === 'boom';

    const bannerText =
      event.kind === 'disaster'
        ? `${event.icon} ${event.name} Approaches — Avoid Rolling #${event.num}!`
        : `${event.icon} ${event.name} — Rolling for Harvest Bonus!`;

    applyWeatherTheme(event.id);

    animate3DDiceRoll({
      targetFace: humanRes.roll,
      bannerText,
      onLanded: (face) => {
        audio.playDiceResult({ isHit, isBoom, isInsured: humanInsured });
        audio.playEventSound(event.id);

        if (isHit && !humanInsured) {
          triggerStageShake();
          return { text: `${DIE_GLYPHS[face]} Rolled ${face} — DIRECT STORM HIT!`, tone: 'hit' };
        }
        if (isHit && humanInsured) {
          return { text: `${DIE_GLYPHS[face]} Rolled ${face} — 🛡️ INSURED PAYOUT!`, tone: 'boom' };
        }
        if (event.id === 'riches') {
          return {
            text: `${DIE_GLYPHS[face]} Rolled ${face} — ${face >= 4 ? '+$10 WINDFALL!' : '+$4 BONUS!'}`,
            tone: 'boom',
          };
        }
        if (event.id === 'sunny') {
          return { text: `${DIE_GLYPHS[face]} Rolled ${face} — 2× DOUBLE HARVEST!`, tone: 'boom' };
        }
        return { text: `${DIE_GLYPHS[face]} Rolled ${face} — SAFE! Storm Dodged!`, tone: 'safe' };
      },
      onComplete: () => {
        if (state !== activeState) return;
        presentEventOutcome(outcome);
      },
    });
  }, 360);
}

function presentEventOutcome(outcome) {
  const { event, results, winnerId, milestone } = outcome;
  const humanRes = results[0];

  applyWeatherTheme(event.id);
  setVideoSource($('event-video'), event.id);

  $('event-title').textContent = `${event.icon} Round ${state.round}: ${event.name}${event.num ? ` (Hit on #${event.num})` : ''}`;
  $('die-face').textContent = `${DIE_GLYPHS[humanRes.roll]} ${humanRes.roll}`;
  $('event-desc').textContent = milestone
    ? `🌾 Year ${milestone.year} Harvest Festival! Valley Leader: ${milestone.leaderName} (${milestone.leaderGroves} groves, $${milestone.leaderBucks}). ${event.desc}`
    : event.desc;

  const rows = $('event-rows');
  rows.replaceChildren();
  for (const r of results) {
    const row = el('div', `event-row${r.playerId === 'human' ? ' human' : ''}`);
    row.appendChild(el('span', '', `${r.name} (${DIE_GLYPHS[r.roll]}${r.roll}): ${r.note}`));
    const sign = r.totalDelta >= 0 ? `+$${r.totalDelta}` : `-$${Math.abs(r.totalDelta)}`;
    row.appendChild(el('span', '', `${sign} → $${r.bucksAfter}`));
    rows.appendChild(row);
  }

  const humanSign = humanRes.totalDelta >= 0 ? `+$${humanRes.totalDelta} Harvest!` : `-$${Math.abs(humanRes.totalDelta)} Storm Hit!`;
  showFloat(humanSign, { negative: humanRes.totalDelta < 0 });

  $('btn-next-round').disabled = Boolean(winnerId);
  $('event-banner').classList.add('visible');
  checkAndUnlockTrophies();
  persistLiveGame();
  renderAll();

  const banterLines = generateRoundBanter(state, outcome);
  if (banterLines.length > 0) {
    queueBanterLines(banterLines, 420);
  }

  if (milestone) {
    audio.playWin();
    showFloat(`🌾 Year ${milestone.year} Harvest Festival!`);
  }

  if (winnerId) {
    clearGameSnapshot();
    audio.playWin();
    const activeState = state;
    scheduleTimer(() => {
      if (state !== activeState) return;
      showGameOver();
    }, 900);
  }
}

function showGameOver() {
  const winner = state.players.find((p) => p.id === state.winnerId);
  $('gameover-title').textContent = winner.isHuman ? '🏆 You Grew the Top Orchard!' : `🏆 ${winner.name} Won Top Orchard!`;
  $('gameover-summary').textContent =
    `Finished in ${state.round} seasons · ${winner.groves.length} groves & $${winner.bucks} Orchard Bucks · ` +
    `Storms dodged: ${state.stats.stormsSurvived} · Trades made: ${state.stats.tradesDone} · Insurance paid: $${state.stats.insurancePayouts}.`;

  const standings = $('gameover-standings');
  standings.replaceChildren();
  const sorted = state.players.slice().sort((a, b) => b.bucks - a.bucks || b.groves.length - a.groves.length);
  for (const p of sorted) {
    const card = el('div', `rival-card${p.isHuman ? ' human' : ''}`);
    const img = document.createElement('img');
    img.src = `./assets/characters/${p.charId}.png`;
    img.alt = p.name;
    card.appendChild(img);
    const body = el('div');
    const top = el('div', 'rival-top');
    top.appendChild(el('span', '', `${p.name}${p.isHuman ? ' (You)' : ''}`));
    top.appendChild(el('span', '', `$${p.bucks} · ${p.groves.length} Groves`));
    body.appendChild(top);
    card.appendChild(body);
    standings.appendChild(card);
  }
  $('gameover-modal').classList.remove('hidden');
}

function openTradeModal() {
  audio.playClick();
  selectedGiveId = null;
  selectedWant = null;
  $('trade-feedback').textContent = '';
  renderTradeLists();
  $('trade-modal').classList.remove('hidden');
}

function renderTradeLists() {
  const human = state.players[0];
  const giveEl = $('trade-give-list');
  giveEl.replaceChildren();
  for (const g of human.groves) {
    const f = FRUIT_BY_ID[g.fruitId];
    const y = yieldForFruit(human.charId, g.fruitId);
    const chip = el('button', `trade-chip${selectedGiveId === g.id ? ' selected' : ''}`);
    chip.type = 'button';
    const img = document.createElement('img');
    img.src = `./assets/trees/${g.fruitId}.png`;
    img.alt = f.name;
    chip.appendChild(img);
    chip.appendChild(el('span', '', `${f.name} ($${y})`));
    chip.addEventListener('click', () => {
      audio.playClick();
      selectedGiveId = g.id;
      renderTradeLists();
    });
    giveEl.appendChild(chip);
  }

  const wantEl = $('trade-want-list');
  wantEl.replaceChildren();
  for (const ai of state.players.slice(1)) {
    for (const g of ai.groves) {
      const f = FRUIT_BY_ID[g.fruitId];
      const yForYou = yieldForFruit(human.charId, g.fruitId);
      const isSel = selectedWant && selectedWant.groveId === g.id && selectedWant.playerId === ai.id;
      const chip = el('button', `trade-chip${isSel ? ' selected' : ''}`);
      chip.type = 'button';
      const img = document.createElement('img');
      img.src = `./assets/trees/${g.fruitId}.png`;
      img.alt = f.name;
      chip.appendChild(img);
      chip.appendChild(el('span', '', `${ai.name}: ${f.name} ($${yForYou} for you)`));
      chip.addEventListener('click', () => {
        audio.playClick();
        selectedWant = { playerId: ai.id, groveId: g.id };
        renderTradeLists();
      });
      wantEl.appendChild(chip);
    }
  }
}

function openWeatherReel() {
  audio.unlock();
  audio.playClick();
  const grid = $('reel-grid');
  grid.replaceChildren();

  const selectEvent = (ev) => {
    setVideoSource($('reel-video'), ev.id);
    $('reel-caption').textContent = `${ev.icon} ${ev.name} — ${ev.desc}`;
    applyWeatherTheme(ev.id);
    audio.playEventSound(ev.id);
    grid.querySelectorAll('.reel-btn').forEach((b) => b.classList.toggle('active', b.dataset.ev === ev.id));
  };

  for (const ev of EVENT_TEMPLATES) {
    const btn = el('button', 'reel-btn');
    btn.type = 'button';
    btn.dataset.ev = ev.id;
    const img = document.createElement('img');
    img.src = `./assets/events/${ev.id}.jpg`;
    img.alt = ev.name;
    btn.appendChild(img);
    btn.appendChild(el('span', '', `${ev.icon} ${ev.name}`));
    btn.addEventListener('click', () => selectEvent(ev));
    grid.appendChild(btn);
  }

  $('reel-modal').classList.remove('hidden');
  selectEvent(EVENT_TEMPLATES[2]);
}

function setSidebarTab(tab) {
  const isChat = tab === 'chat';
  $('tab-chat').classList.toggle('active', isChat);
  $('tab-chat').setAttribute('aria-selected', String(isChat));
  $('tab-log').classList.toggle('active', !isChat);
  $('tab-log').setAttribute('aria-selected', String(!isChat));
  $('pane-chat').classList.toggle('active', isChat);
  $('pane-log').classList.toggle('active', !isChat);
}

function wireEvents() {
  $('btn-start-game').addEventListener('click', startNewGame);
  $('btn-resume-game').addEventListener('click', resumeSavedGame);
  $('btn-keep-endless').addEventListener('click', () => {
    if (!state) return;
    audio.playPlant();
    continueEndless(state);
    persistLiveGame();
    $('gameover-modal').classList.add('hidden');
    $('event-banner').classList.remove('visible');
    $('event-video').pause();
    applyWeatherTheme('calm');
    renderAll();
    showFloat('🌾 Endless Valley Unlocked!');
    const cheer = generateEmojiReply(state, 'party');
    if (cheer) postChatMessage({ ...cheer, isHuman: false, toast: true });
  });
  $('btn-play-again').addEventListener('click', () => {
    audio.playClick();
    refreshResumeButton();
    $('gameover-modal').classList.add('hidden');
    $('start-modal').classList.remove('hidden');
  });
  $('btn-new').addEventListener('click', () => {
    audio.playClick();
    refreshResumeButton();
    $('start-modal').classList.remove('hidden');
  });

  $('tab-chat').addEventListener('click', () => {
    audio.playClick();
    setSidebarTab('chat');
  });
  $('tab-log').addEventListener('click', () => {
    audio.playClick();
    setSidebarTab('log');
  });

  $('btn-trophies').addEventListener('click', openTrophyModal);
  $('btn-close-trophies').addEventListener('click', () => {
    audio.playClick();
    $('trophy-modal').classList.add('hidden');
  });

  $('btn-build').addEventListener('click', openBuildModal);
  $('btn-close-build').addEventListener('click', () => {
    audio.playClick();
    $('build-modal').classList.add('hidden');
  });

  $('btn-mute').addEventListener('click', () => {
    const m = audio.toggleMute();
    $('btn-mute').textContent = m ? '🔇 Sound: OFF' : '🔊 Sound: ON';
  });

  $('btn-ambience').addEventListener('click', () => {
    const on = audio.toggleAmbience();
    $('btn-ambience').textContent = on ? '🌿 Meadow: ON' : '🌿 Meadow: OFF';
  });

  $('btn-reel').addEventListener('click', () => {
    if (isRolling) return;
    openWeatherReel();
  });
  $('btn-close-reel').addEventListener('click', () => {
    audio.playClick();
    $('reel-modal').classList.add('hidden');
    $('reel-video').pause();
    if (!state || state.phase === 'action') applyWeatherTheme('calm');
  });
  $('btn-test-dice').addEventListener('click', () => {
    if (isRolling) return;
    $('reel-modal').classList.add('hidden');
    $('reel-video').pause();
    const roll = 1 + Math.floor(Math.random() * 6);
    animate3DDiceRoll({
      targetFace: roll,
      bannerText: '🎲 Orchard Wooden Dice Tray Test Roll!',
      onLanded: (face) => {
        audio.playDiceResult({ isBoom: face >= 5, isHit: face === 1, isInsured: false });
        if (face === 1) triggerStageShake();
        return { text: `${DIE_GLYPHS[face]} Landed squarely on ${face}!`, tone: face === 1 ? 'hit' : face >= 5 ? 'boom' : 'safe' };
      },
    });
  });

  $('btn-mystery').addEventListener('click', () => handleHumanAction({ type: 'buy_mystery' }));
  $('btn-insure').addEventListener('click', () => handleHumanAction({ type: 'buy_insurance' }));
  $('btn-work').addEventListener('click', () => handleHumanAction({ type: 'extra_work' }));
  $('btn-trade').addEventListener('click', openTradeModal);
  $('btn-close-trade').addEventListener('click', () => {
    audio.playClick();
    $('trade-modal').classList.add('hidden');
  });

  $('btn-confirm-trade').addEventListener('click', () => {
    if (!selectedGiveId || !selectedWant) {
      $('trade-feedback').textContent = 'Pick one of your groves AND one rival grove first.';
      return;
    }
    const ai = state.players.find((p) => p.id === selectedWant.playerId);
    const res = executeTrade(state, state.players[0], ai, selectedGiveId, selectedWant.groveId);
    if (!res.ok) {
      audio.playClick();
      $('trade-feedback').textContent = `${ai.name}: "${res.reason}"`;
      return;
    }
    audio.playTrade();
    $('trade-modal').classList.add('hidden');
    showFloat(`🤝 Swapped for ${res.wantName}!`);
    postChatMessage({
      charId: ai.charId,
      name: ai.name,
      text: CHAR_BY_ID[ai.charId].quips.tradeAccept,
      isHuman: false,
      toast: true,
    });
    checkAndUnlockTrophies();
    persistLiveGame();
    renderAll();
  });

  $('btn-next-round').addEventListener('click', () => {
    if (!state || state.phase === 'gameover') return;
    audio.playClick();
    $('event-video').pause();
    advanceToNextRound(state);
    $('event-banner').classList.remove('visible');
    applyWeatherTheme('calm');
    checkAndUnlockTrophies();
    persistLiveGame();
    renderAll();
  });

  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (e.key === 'm' || e.key === 'M') {
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const m = audio.toggleMute();
      $('btn-mute').textContent = m ? '🔇 Sound: OFF' : '🔊 Sound: ON';
    } else if (e.key === ' ' && state && state.phase === 'event' && !isRolling && !anyModalOpen()) {
      if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      $('btn-next-round').click();
    } else if (e.key === 'Escape') {
      const reelWasOpen = !$('reel-modal').classList.contains('hidden');
      $('reel-modal').classList.add('hidden');
      $('reel-video').pause();
      if (reelWasOpen && (!state || state.phase === 'action')) {
        applyWeatherTheme('calm');
      }
      $('trade-modal').classList.add('hidden');
      $('build-modal').classList.add('hidden');
      $('trophy-modal').classList.add('hidden');
      if (state && !$('start-modal').classList.contains('hidden')) {
        $('start-modal').classList.add('hidden');
        if (state.phase === 'gameover') $('gameover-modal').classList.remove('hidden');
      }
    }
  });
}

updateTrophyBadge();
renderCharacterPicker();
renderEmojiBar();
wireEvents();
