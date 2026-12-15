import {
  CHARACTERS,
  CHAR_BY_ID,
  FRUIT_BY_ID,
  EVENT_TEMPLATES,
  STRUCTURES,
  STRUCTURE_BY_ID,
  FARM_STAND_TIERS,
  getCalendarSeason,
  getStormUnit,
  formatEventDescription,
  getSaplingCosts,
  yieldForFruit,
  effectiveYieldForFruit,
  calcHarvestIncome,
  getEventExposure,
  getOrchardSummary,
  getFarmStandTier,
  canFulfillStandOrder,
  fulfillStandOrder,
  getMatchStandings,
  createGame,
  applyPlayerAction,
  evaluateTradeOffer,
  executeTrade,
  eventVerdict,
  resolveRound,
  advanceToNextRound,
  continueEndless,
  serializeState,
  deserializeState,
  getForecast,
  getResolvingForecastEvent,
} from './engine.js';
import { eventBadge, eventRows, shortReceipt } from './event-card.js';
import { objective, plantingFeedback, saplingPreview } from './round-view.js';
import {
  toastPolicy,
  PLAYER_EMOJIS,
  generateRoundBanter,
  generateTradeBanter,
  generateEmojiReply,
  generateActionBanter,
  chatterCue,
} from './banter.js';
import {
  TROPHY_DEFS,
  TROPHY_BY_ID,
  evaluateTrophies,
  loadUnlockedTrophies,
  saveUnlockedTrophies,
  saveGameSnapshot,
  loadGameSnapshot,
} from './trophies.js';
import { openSprouts } from './little-sprouts.js';
import { OrchardAudio } from './audio.js';
import { WeatherVfx } from './vfx.js';
import { Orchard3DDiorama, Character3DTurntable } from './orchard-3d-stage.js';

const audio = new OrchardAudio();
const vfx = new WeatherVfx(document.getElementById('weather-canvas'));
const diorama = new Orchard3DDiorama(document.getElementById('orchard-3d-canvas'));
const turntable = new Character3DTurntable(document.getElementById('char-3d-canvas'));
let view3dEnabled = false;

const MODAL_IDS = [
  'start-modal',
  'trade-modal',
  'inventory-modal',
  'reel-modal',
  'build-modal',
  'trophy-modal',
  'gameover-modal',
];

let state = null;
let selectedCharId = 'early-bird';
let selectedGiveFruitId = null;
let selectedWantGroup = null; // { playerId, fruitId }
let lastPlantedId = null;
let activeTimers = [];
let diceRafId = null;
let isRolling = false;
const phone = window.matchMedia('(max-width: 640px)');
let chatHistory = [];
let lastEmojiSentAt = 0;
let unlockedTrophies = loadUnlockedTrophies();
let modalStack = []; // [{ id, opener }]
let floatQueue = [];
const trophyNotices = [];
let floatDrainTimer = null;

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
    const sprouts = $('little-sprouts');
    if (sprouts) sprouts.addEventListener('close', fn, { once: true });
    else fn();
  }, ms);
  activeTimers.push(id);
  return id;
}

function clearPendingTimers() {
  window.clearTimeout(floatDrainTimer);
  floatDrainTimer = null;
  floatQueue.length = 0;
  trophyNotices.length = 0;
  $('float-layer').replaceChildren();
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

/** Queues center float notifications cleanly so Trophy and Cash notices never overlap (OMO-14). */
function showFloat(text, { negative = false, gold = false } = {}) {
  floatQueue.push({ text, negative, gold });
  if (floatDrainTimer !== null) return;
  const drain = () => {
    const next = floatQueue.shift();
    if (!next) {
      floatDrainTimer = null;
      return;
    }
    const layer = $('float-layer');
    const pop = el('div', `float-pop${next.negative ? ' neg' : next.gold ? ' gold' : ''}`, next.text);
    layer.appendChild(pop);
    window.setTimeout(() => pop.remove(), 1550);
    floatDrainTimer = window.setTimeout(drain, 420);
  };
  drain();
}

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
}

function triggerStageShake() {
  const stage = $('orchard-stage');
  stage.classList.remove('shake');
  void stage.offsetWidth;
  stage.classList.add('shake');
}

/* ============================================================================
 * MODAL ACCESSIBILITY & FOCUS CONTAINMENT (OMO-01 / OMO-001 / RT-01 / RT-02)
 * ========================================================================== */

function getTopOpenModalId() {
  for (let i = modalStack.length - 1; i >= 0; i--) {
    const id = modalStack[i].id;
    const node = $(id);
    if (node && !node.classList.contains('hidden')) return id;
  }
  for (let i = MODAL_IDS.length - 1; i >= 0; i--) {
    const node = $(MODAL_IDS[i]);
    if (node && !node.classList.contains('hidden')) return MODAL_IDS[i];
  }
  return null;
}

function anyModalOpen() {
  return getTopOpenModalId() !== null;
}

function getFocusableElements(container) {
  if (!container) return [];
  const selector = [
    'button:not([disabled])',
    'select:not([disabled])',
    'input:not([disabled])',
    'textarea:not([disabled])',
    'a[href]',
    '[tabindex]:not([tabindex="-1"])',
  ].join(', ');
  return [...container.querySelectorAll(selector)].filter((node) => {
    if (node.closest('.hidden')) return false;
    const style = window.getComputedStyle(node);
    return style.display !== 'none' && style.visibility !== 'hidden';
  });
}

function syncBackgroundInert() {
  const open = anyModalOpen();
  const shell = $('app-shell');
  if (shell) {
    shell.inert = open;
    if (open) shell.setAttribute('aria-hidden', 'true');
    else shell.removeAttribute('aria-hidden');
  }
}

function openModal(modalId, opener = null) {
  const backdrop = $(modalId);
  if (!backdrop) return;
  const trigger = opener || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  modalStack = modalStack.filter((m) => m.id !== modalId);
  modalStack.push({ id: modalId, opener: trigger });
  backdrop.classList.remove('hidden');
  syncBackgroundInert();
  if (modalId === 'start-modal') {
    if (turntable.ready) diorama.setEnabled(false);
    turntable.setVisible(true);
    turntable.showCharacter(selectedCharId);
  }

  const card = backdrop.querySelector('.modal-card') || backdrop;
  const focusables = getFocusableElements(card);
  const target = focusables[0] || card;
  if (target && typeof target.focus === 'function') {
    target.focus({ preventScroll: true });
  }
}

function closeModal(modalId, { restoreFocus = true } = {}) {
  const backdrop = $(modalId);
  if (!backdrop) return;
  if (modalId === 'reel-modal') {
    $('reel-video').pause();
    applyWeatherTheme(state?.currentEvent?.id ?? 'calm');
  }
  const entry = modalStack.find((m) => m.id === modalId);
  modalStack = modalStack.filter((m) => m.id !== modalId);
  backdrop.classList.add('hidden');
  syncBackgroundInert();
  if (modalId === 'start-modal') {
    turntable.setVisible(false);
    if (turntable.ready) diorama.setEnabled(view3dEnabled);
  }

  const nextTop = getTopOpenModalId();
  if (nextTop) {
    const card = $(nextTop).querySelector('.modal-card') || $(nextTop);
    const focusables = getFocusableElements(card);
    (focusables[0] || card)?.focus?.({ preventScroll: true });
    return;
  }

  if (restoreFocus && entry?.opener && entry.opener.isConnected && !entry.opener.disabled) {
    entry.opener.focus({ preventScroll: true });
  }
}

function trapModalTab(e) {
  const topId = getTopOpenModalId();
  if (!topId) return;
  const backdrop = $(topId);
  const card = backdrop.querySelector('.modal-card') || backdrop;
  const focusables = getFocusableElements(card);
  if (focusables.length === 0) {
    e.preventDefault();
    card.focus({ preventScroll: true });
    return;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  if (!card.contains(active)) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
    return;
  }
  if (e.shiftKey && active === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && active === last) {
    e.preventDefault();
    first.focus();
  }
}

/* ============================================================================
 * TROPHIES & PERSISTENCE
 * ========================================================================== */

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
      trophyNotices.push(`🏆 Trophy: ${def.icon} ${def.name}!`);
    }
  }
  saveUnlockedTrophies(unlockedTrophies);
  updateTrophyBadge();
}

function persistLiveGame() {
  if (!state) return;
  $('save-warning').hidden = saveGameSnapshot(serializeState(state));
}

function refreshResumeButton() {
  const restored = deserializeState(loadGameSnapshot());
  const btn = $('btn-resume-game');
  if (restored && restored.players[0]) {
    const p0 = restored.players[0];
    const modeTag = restored.targets.endless ? 'Endless' : `R${restored.round}`;
    btn.textContent = restored.phase === 'gameover'
      ? `🏆 View Last Result · ${p0.name} (${modeTag})`
      : restored.phase === 'event'
        ? `💾 Start Round ${restored.round + 1} · ${p0.name} ($${p0.bucks})`
        : `💾 Resume ${p0.name} (${modeTag} · $${p0.bucks} · ${p0.groves.length}🌳)`;
    btn.classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
  }
}

/* ============================================================================
 * CHAT & EMOJI BANTER
 * ========================================================================== */

function postChatMessage({ charId, name, text, isHuman = false, toast = true, round = null }) {
  const msgRound = round ?? (state ? state.round : 1);
  chatHistory.unshift({ charId, name, text, isHuman, round: msgRound });
  if (chatHistory.length > 40) chatHistory.length = 40;
  renderChatList();
  if (!isHuman) {
    const cue = chatterCue(charId, text);
    if (cue) audio.playChatter(cue);
  }

  if (toast) {
    const stack = $('banter-toast-stack');
    const { limit, duration } = toastPolicy(phone.matches, isRolling, state?.phase);
    if (!limit || (phone.matches && stack.childElementCount)) return;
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

    while (stack.children.length > limit) stack.firstElementChild.remove();

    window.setTimeout(() => card.classList.add('fade-out'), duration - 350);
    window.setTimeout(() => card.remove(), duration);
  }
}

function queueBanterLines(lines, startDelayMs = 250) {
  const activeState = state;
  const originRound = state ? state.round : 1;
  lines.forEach((line, idx) => {
    scheduleTimer(() => {
      if (state !== activeState) return;
      audio.playPop();
      postChatMessage({ ...line, round: line.round ?? originRound, isHuman: false, toast: true });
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
  if (!state || anyModalOpen()) return;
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
    const originRound = state.round;
    scheduleTimer(() => {
      if (state !== activeState) return;
      audio.playPop();
      postChatMessage({ ...reply, round: originRound, isHuman: false, toast: true });
    }, 650);
  }
}

/* ============================================================================
 * WEATHER VFX, VIDEO & 3D DICE
 * ========================================================================== */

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

// A normal turn locks input during planting. The Events viewer rolls directly.
function beginRoll() {
  isRolling = true;
  if (phone.matches) $('banter-toast-stack').replaceChildren();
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

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const durationMs = reducedMotion ? 260 : 1280;
  const finalFace = `rotateX(${end.x}deg) rotateY(${end.y}deg) rotateZ(0deg)`;
  // Opacity on the cube would flatten its six faces. Fade the wrapper instead.
  wrap.style.opacity = reducedMotion ? '0' : '1';
  if (reducedMotion) cube.style.transform = finalFace;
  const startTs = performance.now();
  if (!isRolling) beginRoll();
  audio.playDiceRoll(durationMs);

  const step = (now) => {
    const sprouts = $('little-sprouts');
    if (sprouts) {
      sprouts.addEventListener('close', () => { diceRafId = window.requestAnimationFrame(step); }, { once: true });
      return;
    }
    const t = Math.min(1, (now - startTs) / durationMs);
    const ease = 1 - Math.pow(1 - t, 3);
    const rx = startX + (end.x - startX) * ease;
    const ry = startY + (end.y - startY) * ease;
    const rz = startZ * (1 - ease);

    const bounce = reducedMotion ? 0 : Math.abs(Math.sin(t * Math.PI * 3.5)) * Math.pow(1 - t, 1.45) * 92;
    const driftX = reducedMotion ? 0 : Math.sin(t * Math.PI * 2.0) * (1 - ease) * 44;
    const scale = 1 + (bounce / 92) * 0.14;

    wrap.style.transform = `translate3d(${driftX.toFixed(1)}px, ${(-bounce).toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
    if (reducedMotion) wrap.style.opacity = String(t);
    else cube.style.transform = `rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg) rotateZ(${rz.toFixed(1)}deg)`;

    const shScale = Math.max(0.48, 1 - (bounce / 130));
    shadow.style.transform = `translateX(${(driftX * 0.85).toFixed(1)}px) scale(${shScale.toFixed(2)})`;
    shadow.style.opacity = String((0.35 + shScale * 0.5).toFixed(2));

    if (t < 1) {
      diceRafId = window.requestAnimationFrame(step);
      return;
    }

    diceRafId = null;
    wrap.style.transform = 'translate3d(0, 0, 0) scale(1)';
    cube.style.transform = finalFace;
    shadow.style.transform = 'scale(1)';
    shadow.style.opacity = '0.85';

    const stamp = onLanded ? onLanded(face) : { text: `${DIE_GLYPHS[face]} Rolled ${face}!`, tone: 'safe' };
    verdict.textContent = stamp.text;
    verdict.className = `dice-verdict ${stamp.tone || 'safe'}`;

    scheduleTimer(() => {
      overlay.classList.remove('visible');
      isRolling = false;
      if (onComplete) onComplete();
    }, reducedMotion ? 280 : 820);
  };

  diceRafId = window.requestAnimationFrame(step);
}

/* ============================================================================
 * START / RESUME GAME
 * ========================================================================== */

function renderCharacterPicker() {
  const grid = $('char-grid');
  const gridFocus = document.activeElement?.dataset?.pickerKey;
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
      audio.playVoice(ch.id, { force: true });
      renderCharacterPicker();
    });
    btn.setAttribute('aria-pressed', String(ch.id === selectedCharId));
    btn.dataset.pickerKey = ch.id;
    grid.appendChild(btn);
    if (gridFocus === btn.dataset.pickerKey) btn.focus();
  }
  refreshResumeButton();
  const sel = CHAR_BY_ID[selectedCharId];
  if (sel) {
    const fav = FRUIT_BY_ID[sel.favoriteFruit];
    const dud = FRUIT_BY_ID[sel.dudFruit];
    $('spotlight-name').textContent = sel.name;
    $('spotlight-desc').textContent = sel.tagline;
    $('spotlight-wheel').textContent = `★ ${fav.name} ($2/rd) · ✕ ${dud.name} ($0 dud)`;
    turntable.showCharacter(sel.id);
  }
}

function startSprouts() {
  audio.cancelPendingReaction();
  audio.stopChatter();
  closeModal('start-modal', { restoreFocus: false });
  openSprouts(diorama, audio, () => openModal('start-modal'));
}

function startNewGame() {
  if ($('sel-mode').value === 'sprouts') return startSprouts();
  audio.cancelPendingReaction();
  audio.stopChatter();
  clearPendingTimers();
  audio.playPlant();
  const mode = $('sel-mode').value;
  const pace = $('sel-pace').value;
  const playerCount = Number($('sel-players').value) || 4;
  const seed = Date.now() & 0x7fffffff;
  state = createGame({ humanCharId: selectedCharId, playerCount, mode, pace, seed });
  lastPlantedId = null;
  chatHistory = [];
  $('btn-settings').setAttribute('aria-expanded', 'false');
  $('banter-toast-stack').replaceChildren();
  closeModal('start-modal', { restoreFocus: false });
  closeModal('gameover-modal', { restoreFocus: false });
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
        text: `Good luck, everyone! I've got my eye on ${fav} saplings this round! 🌱✨`,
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
  audio.playPlant();
  state = restored;

  // Handle interrupted mid-turn save (OMO-13 / RT-12): finish pending resolution without double charge or rollback!
  const pendingResolution = state.phase === 'action' && state.players[0]?.actedThisRound;
  if (state.phase === 'event') {
    advanceToNextRound(state);
  }

  lastPlantedId = null;
  chatHistory = [];
  $('btn-settings').setAttribute('aria-expanded', 'false');
  $('banter-toast-stack').replaceChildren();
  closeModal('start-modal', { restoreFocus: false });
  closeModal('gameover-modal', { restoreFocus: false });
  $('dice-overlay').classList.remove('visible');
  $('event-banner').classList.remove('visible');
  $('event-video').pause();
  applyWeatherTheme('calm');

  if (pendingResolution) {
    const outcome = resolveRound(state);
    persistLiveGame();
    presentEventOutcome(outcome);
    showFloat(`💾 Resumed Round ${state.round} result!`);
    return;
  }

  persistLiveGame();
  renderAll();
  if (state.phase === 'gameover') {
    checkAndUnlockTrophies();
    showGameOver();
    return;
  }
  showFloat(`💾 Welcome back to Round ${state.round}!`);
}

/* ============================================================================
 * RENDERING: HUD, RISK STRIP, MEADOW, FARM STAND, ACTION DOCK, SIDEBAR
 * ========================================================================== */

function renderRoundStrip(history) {
  const strip = $('round-strip');
  strip.replaceChildren();
  if (!history.length) return;
  for (const { round, status } of history) {
    const dot = el('span', `round-dot ${status}`);
    dot.title = `Round ${round}, ${status === 'none' ? 'no adverse event' : status}`;
    dot.setAttribute('role', 'img');
    dot.setAttribute('aria-label', dot.title);
    strip.append(dot);
  }
  const { delta } = history.at(-1);
  const arrow = delta > 0 ? '↑' : delta < 0 ? '↓' : '→';
  const trend = el('strong', 'cash-trend', `${arrow} $${Math.abs(delta)}`);
  const direction = delta > 0 ? 'up' : delta < 0 ? 'down' : 'unchanged';
  trend.title = `Cash since last round, ${direction} $${Math.abs(delta)}`;
  trend.setAttribute('role', 'img');
  trend.setAttribute('aria-label', trend.title);
  strip.append(trend);
}

function stormFreeRound() {
  if (state.mode !== 'living') return false;
  const event = state.phase === 'action' ? getResolvingForecastEvent(state) : state.currentEvent;
  return event?.kind === 'boom';
}

function renderHud() {
  renderRoundStrip(state.roundHistory);
  const human = state.players[0];
  const ch = CHAR_BY_ID[human.charId];
  const fav = FRUIT_BY_ID[ch.favoriteFruit].name;
  const dud = FRUIT_BY_ID[ch.dudFruit].name;
  const favYield = effectiveYieldForFruit(human, ch.favoriteFruit);
  const season = getCalendarSeason(state.round);
  const stormUnit = getStormUnit(state);
  const ordinary = calcHarvestIncome(human).ordinaryOrchard;

  $('hud-avatar').src = `./assets/characters/${human.charId}.png`;
  $('hud-avatar').alt = ch.name;
  $('hud-role').textContent = `${ch.name} · ★ ${fav} ($${favYield}${favYield > 2 ? ' w/ Press' : ''}) · ✕ ${dud} ($0)`;

  const stage = $('orchard-stage');
  stage.classList.remove('season-spring', 'season-summer', 'season-autumn', 'season-winter');
  stage.classList.add(`season-${season.id}`);
  stage.dataset.season = season.name.toLowerCase();
  audio.setSeason(season.id);
  diorama.setSeason(season.id);

  const seasonPill = $('hud-season');
  if (state.mode === 'classic') {
    seasonPill.textContent = `📜 Classic · Y${season.year}`;
    seasonPill.title = 'Classic Manual Mode: Calendar season bonuses do not apply.';
  } else {
    seasonPill.textContent = `${season.icon} ${season.name} · Y${season.year}`;
    seasonPill.title = `${season.name} (Year ${season.year}): ${season.bonus}`;
  }

  $('hud-round').textContent = `Round ${state.round}`;
  $('hud-income').textContent = `+$${ordinary}/rd`;
  $('hud-income').title = `Ordinary harvest income: $${ordinary}/round across ${human.groves.length} grove${human.groves.length === 1 ? '' : 's'}`;

  if (state.targets.endless) {
    $('hud-bucks').textContent = `$${human.bucks} (Endless)`;
    $('hud-groves').textContent = `${human.groves.length} Groves ▾`;
  } else {
    $('hud-bucks').textContent = `$${human.bucks} / $${state.targets.bucks}`;
    $('hud-groves').textContent = `${human.groves.length} / ${state.targets.groves} Groves ▾`;
  }

  const forecast = getForecast(state);
  if (state.mode === 'classic') {
    $('hud-forecast').textContent = 'Classic Mode (Blind Events)';
  } else if (forecast.length > 0) {
    // Clearly distinguish the resolving round vs upcoming rounds (OMO-06 / OMO-010)
    const offset = state.phase === 'action' ? 0 : 1; // between rounds and at game over the top card is next round's (#8 third read, point 2)
    const parts = forecast.map((e, idx) => {
      const rNum = state.round + offset + idx;
      const prefix = offset === 0 && idx === 0 ? `This rd (R${rNum})` : idx === 0 ? `Next (R${rNum})` : `R${rNum}`;
      return `${prefix}: ${e.icon} ${e.name}${e.num ? ` #${e.num}` : ''}`;
    });
    const usual = human.structures.includes('weather-vane') ? 3 : 2;
    if (!state.targets.endless && forecast.length < usual) parts.push('Deck reshuffles soon');
    $('hud-forecast').textContent = parts.join(' · ');
  } else {
    $('hud-forecast').textContent = 'Deck reshuffles soon: no forecast';
  }

  $('insurance-badge').textContent = human.insured && stormFreeRound()
    ? '🛡️ Insured · Pays nothing this round'
    : `🛡️ Orchard Insured This Round ($5 policy · Bank pays +$${stormUnit}/lost grove)`;
  $('insurance-dome').classList.toggle('active', Boolean(human.insured));
  updateTrophyBadge();
}

function renderTurnRiskStrip(preview = null) {
  const strip = $('turn-risk-strip');
  if (!state) {
    strip.textContent = '';
    return;
  }
  const human = state.players[0];
  const ordinary = calcHarvestIncome(human).ordinaryOrchard;
  const isRound1 = state.round === 1;
  const tradeStatus = isRound1
    ? objective(state)
    : human.tradedThisRound
      ? 'Free trade used this round · Pick 1 Main Action to roll Season Die.'
      : 'Free Trade available before Main Action (Sapling / Build / Insure / Work rolls Season Die).';

  strip.className = 'turn-risk-strip';
  strip.replaceChildren();

  // between rounds and at game over: no pre-action prompts and no forecast (#8 third read, point 1)
  if (state.phase !== 'action') {
    strip.appendChild(el('span', '', state.phase === 'gameover'
      ? `🏁 Game over · Ordinary harvest was +$${ordinary}/rd.`
      : `🎲 Season Die rolled · Ordinary harvest: +$${ordinary}/rd · Read the round result, then Next Round.`));
    return;
  }

  if (human.actedThisRound) {
    strip.appendChild(el('span', '', '🎲 Action complete · Rolling the Season Die…'));
    return;
  }

  if (state.mode === 'classic') {
    strip.appendChild(el('span', '', `🎲 Classic Mode · Ordinary harvest: +$${ordinary}/rd · Events hidden until die roll.`));
    strip.appendChild(el('span', 'turn-seq-note', tradeStatus));
    return;
  }

  const resolvingEv = getResolvingForecastEvent(state);
  if (!resolvingEv) {
    strip.appendChild(el('span', '', `📜 Ordinary harvest: +$${ordinary}/rd · Next event reshuffling.`));
    strip.appendChild(el('span', 'turn-seq-note', tradeStatus));
    return;
  }

  if (resolvingEv.kind === 'disaster') {
    const extraFruitId = preview?.fruitId || null;
    const exp = preview?.exposure ?? getEventExposure(state, human, resolvingEv);
    const nextIncome = ordinary + (extraFruitId ? effectiveYieldForFruit(human, extraFruitId) : 0);
    const previewTag = extraFruitId ? `If planting ${FRUIT_BY_ID[extraFruitId].name}: ` : 'Current groves · ';

    if (exp.exposedCount > 0) {
      strip.classList.add('hazard');
      const capText = exp.cashCappedPenalty < exp.nominalPenalty
        ? ` (capped at -$${exp.cashCappedPenalty} available cash)`
        : '';
      const scareText = exp.protectedByScarecrow ? ` · 🌾 1 saved by Scarecrow` : '';
      const insurance = extraFruitId ? 'Uninsured if planted this turn' : `Insured pays +$${exp.insuredPayout}`;
      const txt =
        `⚠️ ${previewTag}This rd: ${resolvingEv.icon} ${resolvingEv.name} (roll #${exp.rollNum}) threatens ${exp.exposedCount} ${exp.fruitName} grove${exp.exposedCount > 1 ? 's' : ''}` +
        ` ($${exp.incomeAtRisk}/rd income · -$${exp.nominalPenalty} penalty${capText}${scareText} · ${insurance})`;
      strip.appendChild(el('span', '', txt));
    } else if (exp.protectedByScarecrow > 0) {
      strip.classList.add('safe');
      strip.appendChild(
        el(
          'span',
          '',
          `🌾 ${previewTag}This rd: ${resolvingEv.icon} ${resolvingEv.name} (#${exp.rollNum}) — your 1 ${exp.fruitName} grove is auto-shielded by Scarecrow! (Next income: +$${nextIncome}/rd)`,
        ),
      );
    } else {
      strip.classList.add('safe');
      strip.appendChild(
        el(
          'span',
          '',
          `✅ ${previewTag}This rd: ${resolvingEv.icon} ${resolvingEv.name} (#${exp.rollNum}) — 0 ${exp.fruitName} groves exposed (safe without insurance · +$${nextIncome}/rd).`,
        ),
      );
    }
  } else if (resolvingEv.id === 'sunny') {
    strip.classList.add('boom');
    const extraFruitId = preview?.fruitId || null;
    const projected = extraFruitId ? { ...human, groves: [...human.groves, { fruitId: extraFruitId }] } : human;
    const season = getCalendarSeason(state.round);
    const pay = calcHarvestIncome(projected, { doubleHarvest: true, isBoom: true, seasonId: season.id });
    const bonus = pay.summerBonus + pay.autumnBonus;
    const adjustment = bonus ? ` + $${bonus} ${season.name}` : '';
    const previewTag = extraFruitId ? `If planting ${FRUIT_BY_ID[extraFruitId].name}: ` : '';
    strip.appendChild(
      el(
        'span',
        '',
        `☀️ ${previewTag}This rd: Sunny Day! Doubles orchard harvest ($${pay.ordinaryOrchard} × 2${adjustment} = $${pay.total} harvest; Extra Work stays +$5). No storm risk.`,
      ),
    );
  } else {
    strip.classList.add('boom');
    strip.appendChild(
      el(
        'span',
        '',
        `💰 This rd: Rags to Riches! Roll 4–6 for +$10 windfall (1–3 for +$4) + $${ordinary} harvest. No storm risk.`,
      ),
    );
  }

  strip.appendChild(el('span', 'turn-seq-note', tradeStatus));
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

/** Endless-mode Roadside Farm Stand by the fence (Wave 3 / OMO-15). */
function renderFarmStand() {
  const box = $('farm-stand-widget');
  if (!state || !state.targets.endless || !state.farmStand?.currentOrder) {
    box.classList.add('hidden');
    box.replaceChildren();
    return;
  }
  box.classList.remove('hidden');
  box.replaceChildren();

  const human = state.players[0];
  const stand = state.farmStand;
  const tier = getFarmStandTier(stand.completedOrders);
  const nextTier = FARM_STAND_TIERS.find((t) => t.tier === tier.tier + 1);
  const order = stand.currentOrder;
  const ready = canFulfillStandOrder(state, human) && !isRolling;

  const head = el('div', 'farm-stand-head');
  head.appendChild(el('span', '', `${tier.icon} ${tier.name}`));
  head.appendChild(el('span', 'farm-stand-tier', `★ ${stand.stars} · T${tier.tier}/4`));
  box.appendChild(head);

  box.appendChild(
    el(
      'div',
      'farm-stand-order',
      `${order.customerIcon} ${order.customerName}: "${order.blurb}"`,
    ),
  );

  const reqs = el('div', 'farm-stand-reqs');
  for (const it of order.items) {
    const owned = human.groves.filter((g) => g.fruitId === it.fruitId).length;
    const met = owned >= it.count;
    const fName = FRUIT_BY_ID[it.fruitId].name;
    reqs.appendChild(el('span', `stand-req-pill${met ? ' met' : ''}`, `${met ? '✓ ' : ''}${fName} ${owned}/${it.count}`));
  }
  box.appendChild(reqs);

  const foot = el('div', 'farm-stand-actions');
  const upgradeHint = nextTier
    ? `${nextTier.minOrders - stand.completedOrders} more for ${nextTier.icon}`
    : 'Max Village Tier!';
  foot.appendChild(el('span', 'turn-seq-note', upgradeHint));

  const btn = el(
    'button',
    ready ? 'btn primary' : 'btn',
    stand.deliveredThisRound ? 'Delivered ✓' : `🧺 Deliver (+$${order.rewardBucks})`,
  );
  btn.type = 'button';
  btn.disabled = !ready;
  btn.title = 'Free Endless bonus action (1/round): keeps all your groves planted!';
  btn.addEventListener('click', () => {
    if (anyModalOpen() || isRolling) return;
    const res = fulfillStandOrder(state);
    if (!res.ok) {
      showFloat(res.reason, { negative: true });
      return;
    }
    if (!prefersReducedMotion()) diorama.triggerCelebrate(1.4);
    if (res.upgraded) {
      if (!audio.muted) audio.playWin();
      showFloat(`${res.upgraded.icon} Stand Upgraded: ${res.upgraded.name}! +$${res.rewardBucks}`, { gold: true });
    } else {
      audio.playTrade();
      showFloat(`🧺 Stand Order: +$${res.rewardBucks}!`);
    }
    persistLiveGame();
    renderAll();
  });
  foot.appendChild(btn);
  box.appendChild(foot);
}

function renderOrchardPlots(threatenedIds) {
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

  const cols = 4;
  for (let slot = 0; slot < plotCount; slot++) {
    const rowIdx = Math.floor(slot / cols);
    const grove = slotMap.get(slot);
    const isThreatened = grove && threatenedIds.has(grove.id);
    const plot = el('div', `farm-plot row-${rowIdx}${grove ? ' planted' : ''}${isThreatened ? ' threatened' : ''}`);
    if (grove) {
      const fruit = FRUIT_BY_ID[grove.fruitId];
      const baseY = yieldForFruit(human.charId, grove.fruitId);
      const effectiveY = effectiveYieldForFruit(human, grove.fruitId);
      const img = document.createElement('img');
      img.src = `./assets/trees/${grove.fruitId}.png`;
      img.alt = `${fruit.name} tree`;
      img.className = `tree-sprite${grove.id === lastPlantedId ? ' just-planted' : ''}`;
      img.style.animationDelay = `${(slot % 4) * 0.45}s`;
      plot.appendChild(img);

      const tagClass = baseY === 2 ? 'tree-tag fav' : baseY === 0 ? 'tree-tag dud' : 'tree-tag';
      const warn = isThreatened ? '⚠️ ' : '';
      const price = baseY === 2 ? `★$${effectiveY}` : baseY === 0 ? '$0' : '$1';
      // The fruit name is its own span so a narrow 3D stage can drop it (the bold fruit already says which tree).
      const tag = el('span', tagClass);
      tag.append(`${warn}#${fruit.num} `, el('span', 'tag-name', `${fruit.name} `), price);
      tag.dataset.slot = String(slot);
      plot.appendChild(tag);
    }
    plot.appendChild(el('div', 'plot-soil'));
    layer.appendChild(plot);
  }

  if (extraCount > 0) {
    const moreBtn = el(
      'button',
      'extra-groves-pill',
      `+${extraCount} more grove${extraCount > 1 ? 's' : ''} in valley (Inspect all ${human.groves.length})`,
    );
    moreBtn.type = 'button';
    moreBtn.addEventListener('click', (e) => openInventoryModal(e.currentTarget));
    layer.appendChild(moreBtn);
  }
}

function renderActionDock() {
  const human = state.players[0];
  const canAct = state.phase === 'action' && !human.actedThisRound && !isRolling;
  const isRound1 = state.round === 1;
  const costs = getSaplingCosts(state);
  const season = getCalendarSeason(state.round);
  const ownedStructs = human.structures || [];

  renderTurnRiskStrip();

  $('nursery-label').textContent = isRound1 ? ''
    : state.mode === 'classic'
      ? 'Blind events · Buy a card, insure or work'
      : `${season.icon} ${season.name}: ${season.bonus} · Pick 1 Main Action to Roll Season Die`;

  const nurseryEl = $('nursery-group');
  nurseryEl.replaceChildren();

  if (state.mode === 'living') {
    state.nursery.forEach((card, idx) => {
      const fruit = FRUIT_BY_ID[card.fruitId];
      const baseY = yieldForFruit(human.charId, card.fruitId);
      const effY = effectiveYieldForFruit(human, card.fruitId);
      const cardClass = baseY === 2 ? 'sapling-card fav-card' : baseY === 0 ? 'sapling-card dud-card' : 'sapling-card';
      const btn = el('button', cardClass);
      btn.type = 'button';
      btn.disabled = !canAct || human.bucks < costs.nursery;

      const img = document.createElement('img');
      img.src = `./assets/trees/${card.fruitId}.png`;
      img.alt = fruit.name;
      btn.appendChild(img);

      const meta = el('div', 'sapling-meta');
      meta.appendChild(el('span', 'sapling-name', `#${fruit.num} ${fruit.name} ($${costs.nursery})`));
      const yText =
        baseY === 2
          ? `★ Favorite (+$${effY}/rd${effY > 2 ? ' w/ Press' : ''})`
          : baseY === 0
            ? '✕ Dud ($0 — trade!)'
            : '+$1/rd';
      meta.appendChild(el('span', `sapling-yield${baseY === 2 ? ' fav' : baseY === 0 ? ' dud' : ''}`, yText));
      const preview = canAct ? saplingPreview(state, card.fruitId, costs.nursery) : null;
      if (preview) {
        meta.appendChild(el('span', preview.threatened ? 'sapling-risk hazard' : 'sapling-risk', preview.label));
      }
      btn.appendChild(meta);

      btn.addEventListener('mouseenter', () => renderTurnRiskStrip(preview));
      btn.addEventListener('focus', () => renderTurnRiskStrip(preview));
      btn.addEventListener('mouseleave', () => renderTurnRiskStrip());
      btn.addEventListener('blur', () => renderTurnRiskStrip());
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
  const insurance = $('btn-insure');
  const noStorm = stormFreeRound();
  const payout = noStorm ? 'Pays nothing this round' : `+$${getStormUnit(state)}/lost grove`;
  insurance.disabled = !canAct || isRound1 || human.bucks < 5;
  if (human.insured) insurance.textContent = `🛡️ Insured · ${payout}`;
  else if (!canAct) insurance.textContent = '🛡️ Insurance · Action used';
  else if (isRound1) insurance.textContent = '🛡️ Insurance · Plant first';
  else if (human.bucks < 5) insurance.textContent = '🛡️ Insurance · Need $5';
  else if (noStorm) {
    insurance.textContent = '🛡️ Insure ($5) · Pays nothing this round · Uses your main action';
  } else insurance.textContent = `🛡️ Insure ($5 · ${payout})`;
  $('btn-work').disabled = !canAct || isRound1;
  const trade = $('btn-trade');
  trade.textContent = human.tradedThisRound ? '🤝 Traded ✓' : '🤝 Trade Stall (Free)';
  trade.disabled = !canAct || isRound1 || human.tradedThisRound || human.groves.length === 0 || !rivalsHaveGroves;
  if (!trade.disabled && hasProfitableTrade(human)) {
    trade.appendChild(el('span', 'trade-deal-badge', '+$ deal'));
  }
}

function renderRivalsAndLog() {
  $('sidebar-farmers-title').textContent = state.targets.endless
    ? 'Valley Farmers (Endless Valley Growth)'
    : 'Valley Farmers (Race to Top Orchard)';

  const list = $('rival-list');
  list.replaceChildren();
  const maxGroves = Math.max(1, ...state.players.map((p) => p.groves.length));
  for (const p of state.players) {
    const card = el('div', `rival-card${p.isHuman ? ' human' : ''}`);
    const img = document.createElement('img');
    img.src = `./assets/characters/${p.charId}.png`;
    img.alt = p.name;
    card.appendChild(img);

    const body = el('div');
    const top = el('div', 'rival-top');
    const sIcons = (p.structures || []).map((id) => STRUCTURE_BY_ID[id]?.icon || '').join('');
    const ordIncome = calcHarvestIncome(p).ordinaryOrchard;
    top.appendChild(el('span', '', `${p.name}${p.isHuman ? ' (You)' : ''}${p.insured ? ' 🛡️' : ''}${sIcons ? ` ${sIcons}` : ''}`));
    top.appendChild(el('span', '', `$${p.bucks} · ${p.groves.length}🌳`));
    body.appendChild(top);
    const subText = state.targets.endless
      ? `+$${ordIncome}/rd · ${p.lastAction}`
      : p.lastAction;
    body.appendChild(el('div', 'rival-sub', subText));

    const pct = state.targets.endless
      ? Math.min(100, Math.round((p.groves.length / maxGroves) * 100))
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
  for (const entry of state.log.slice(0, 30)) {
    logList.appendChild(el('li', '', `R${entry.round}: ${entry.text}`));
  }
  renderChatList();
}

function renderAll() {
  renderHud();
  renderStructuresYard();
  renderFarmStand();
  const human = state.players[0];
  const event = state.phase === 'action' ? getResolvingForecastEvent(state) : null;
  const exposure = getEventExposure(state, human, event);
  // Resolution saves the first matching grove in planting order.
  const threatenedIds = new Set(human.groves.filter(g => g.fruitId === exposure.fruitId)
    .slice(exposure.protectedByScarecrow).map(g => g.id));
  renderOrchardPlots(threatenedIds);
  renderActionDock();
  renderRivalsAndLog();
  if (state && diorama.ready) {
    const expanded = state.pace === 'grand' || state.pace === 'endless' || human.groves.length > 12;
    diorama.syncState({
      charId: human.charId,
      groves: human.groves,
      structures: human.structures || [],
      endless: Boolean(state.targets.endless),
      threatenedIds,
      expanded,
      lastPlantedId,
    });
  }
}

/* ============================================================================
 * MODALS: BUILD WORKSHOP, TROPHIES, FULL INVENTORY, TRADE STALL, REEL, GAMEOVER
 * ========================================================================== */

function structurePaybackNote(s, human) {
  const ch = CHAR_BY_ID[human.charId];
  if (s.id === 'cider-press') {
    const favCount = human.groves.filter((g) => g.fruitId === ch.favoriteFruit).length;
    if (favCount === 0) return `Currently +$0/rd (0 ${FRUIT_BY_ID[ch.favoriteFruit].name} groves yet) — best with 3+ favorites.`;
    const rds = Math.ceil(s.cost / favCount);
    return `Right now: +$${favCount}/rd (+$${favCount * 2} on Sunny Day) · ~${rds} rounds base payback.`;
  }
  if (s.id === 'weather-vane') {
    return 'Earn $1 whenever your storm roll misses.';
  }
  if (s.id === 'scarecrow') {
    const winter = getStormUnit(state, 10);
    return `Saves one matching grove and its penalty, including $${winter} in winter.`;
  }
  return '';
}

function openBuildModal(opener = null) {
  if (!state || isRolling) return;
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
    card.appendChild(el('div', 'struct-payback', structurePaybackNote(s, human)));

    const btn = el(
      'button',
      isOwned ? 'btn' : 'btn primary',
      isOwned ? 'Built ✓' : `Build for $${s.cost}`,
    );
    btn.type = 'button';
    btn.disabled = isOwned || human.bucks < s.cost || state.phase !== 'action' || isRolling || human.actedThisRound;
    btn.addEventListener('click', () => {
      closeModal('build-modal', { restoreFocus: false });
      handleHumanAction({ type: 'buy_structure', structureId: s.id });
    });
    card.appendChild(btn);
    grid.appendChild(card);
  }

  openModal('build-modal', opener);
}

function openTrophyModal(opener = null) {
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
  openModal('trophy-modal', opener);
}

function openInventoryModal(opener = null) {
  if (!state) return;
  audio.playClick();
  const human = state.players[0];
  // during the event phase the deck's top is next round's card, not this round's (#8 read, point 4)
  const resolvingEv = state.mode === 'living' && state.phase === 'action' ? getResolvingForecastEvent(state) : null;
  const summary = getOrchardSummary(human, state, resolvingEv);

  const pressNote = summary.ciderBonus > 0 ? ` ($${summary.baseIncome} base + $${summary.ciderBonus} Cider Press)` : '';
  $('inventory-summary-line').textContent =
    `${human.name} owns ${summary.totalGroves} grove${summary.totalGroves === 1 ? '' : 's'} producing $${summary.ordinaryIncome}/round${pressNote}.`;

  const grid = $('inventory-grid');
  grid.replaceChildren();
  for (const row of summary.rows) {
    const cls = [
      'inventory-row',
      row.isFavorite ? 'fav' : row.isDud ? 'dud' : '',
      row.isThreatened ? 'threatened' : '',
    ].filter(Boolean).join(' ');
    const card = el('div', cls);

    const left = el('div', 'inventory-row-left');
    const img = document.createElement('img');
    img.src = `./assets/trees/${row.fruitId}.png`;
    img.alt = row.name;
    left.appendChild(img);
    const meta = el('div');
    const roleTag = row.isFavorite ? ' ★ Favorite' : row.isDud ? ' ✕ Dud' : '';
    const warnTag = row.isThreatened ? ' ⚠️ Storm risk' : '';
    meta.appendChild(el('strong', '', `#${row.num} ${row.name}${roleTag}${warnTag}`));
    meta.appendChild(el('div', 'rival-sub', `$${row.unitYield}/grove · ${row.count} owned`));
    left.appendChild(meta);
    card.appendChild(left);

    card.appendChild(el('strong', '', `+$${row.subtotal}/rd`));
    grid.appendChild(card);
  }

  const exp = summary.exposure;
  if (exp && exp.isHazard) {
    const capText = exp.cashCappedPenalty < exp.nominalPenalty
      ? ` (capped at $${exp.cashCappedPenalty} available cash)`
      : '';
    const impact = human.insured ? `Insured claim +$${exp.insuredPayout}` : `-$${exp.nominalPenalty} penalty${capText}`;
    $('inventory-exposure-note').textContent =
      exp.exposedCount > 0
        ? `This round (${resolvingEv.name} #${exp.rollNum}): ${exp.exposedCount} ${exp.fruitName} grove(s) exposed · ${impact}${exp.protectedByScarecrow ? ' · 1 saved by Scarecrow' : ''}.`
        : `This round (${resolvingEv.name} #${exp.rollNum}): 0 exposed ${exp.fruitName} groves.`;
  } else {
    $('inventory-exposure-note').textContent =
      resolvingEv
        ? `This round: ${resolvingEv.icon} ${resolvingEv.name} — no storm exposure.`
        : 'All groves shown above count toward your harvest and trades (even beyond the 16 visible meadow plots).';
  }

  openModal('inventory-modal', opener);
}

/**
 * Grouped Trade Stall (OMO-07 / OMO-006 / OMO-007 / RT-08 / RT-09):
 * - Groups identical fruits per farmer with ×N badges
 * - Uses effective yields (Cider Press $3) on both sides
 * - Sorts mutually beneficial / accepted swaps first with ★ Deal badges
 * - Keeps Dual Payoff Preview + Close/Propose Swap pinned & reachable at all screen sizes
 */
function openTradeModal(opener = null) {
  if (!state || isRolling) return;
  audio.playClick();
  selectedGiveFruitId = null;
  selectedWantGroup = null;
  $('trade-feedback').textContent = '';
  renderTradeLists();
  openModal('trade-modal', opener);
  $('trade-give-list').scrollTop = 0;
  $('trade-want-list').scrollTop = 0;
}

function getGroupedGroves(player) {
  const map = new Map();
  for (const g of player.groves) {
    if (!map.has(g.fruitId)) {
      map.set(g.fruitId, { fruitId: g.fruitId, count: 0, sampleGroveId: g.id });
    }
    map.get(g.fruitId).count += 1;
  }
  return [...map.values()];
}

// Use the same representative groves and acceptance check as the modal.
function hasProfitableTrade(human) {
  const offers = getGroupedGroves(human);
  return state.players.slice(1).some(rival =>
    getGroupedGroves(rival).some(want => offers.some(give => {
      const preview = evaluateTradeOffer(state, human, rival, give.sampleGroveId, want.sampleGroveId);
      return preview.ok && preview.humanDelta > 0;
    })));
}

function renderTradeLists() {
  const human = state.players[0];
  const giveGroups = getGroupedGroves(human);
  // Sort player's groves so $0 Duds appear first, then neutrals, then favorites
  giveGroups.sort(
    (a, b) =>
      effectiveYieldForFruit(human, a.fruitId) - effectiveYieldForFruit(human, b.fruitId) ||
      FRUIT_BY_ID[a.fruitId].num - FRUIT_BY_ID[b.fruitId].num,
  );

  if (selectedGiveFruitId && !giveGroups.some((g) => g.fruitId === selectedGiveFruitId)) {
    selectedGiveFruitId = null;
  }

  const giveEl = $('trade-give-list');
  const giveElFocus = document.activeElement?.dataset?.pickerKey;
  giveEl.replaceChildren();
  for (const grp of giveGroups) {
    const f = FRUIT_BY_ID[grp.fruitId];
    const effY = effectiveYieldForFruit(human, grp.fruitId);
    const chip = el('button', `trade-chip${selectedGiveFruitId === grp.fruitId ? ' selected' : ''}`);
    chip.type = 'button';

    const left = el('span', 'trade-chip-left');
    const img = document.createElement('img');
    img.src = `./assets/trees/${grp.fruitId}.png`;
    img.alt = f.name;
    left.appendChild(img);
    left.appendChild(el('span', '', `#${f.num} ${f.name} ($${effY}/rd)`));
    chip.appendChild(left);
    chip.appendChild(el('span', 'trade-count-badge', `×${grp.count}`));

    chip.addEventListener('click', () => {
      audio.playClick();
      selectedGiveFruitId = grp.fruitId;
      $('trade-feedback').textContent = '';
      renderTradeLists();
    });
    chip.dataset.pickerKey = grp.fruitId;
    giveEl.appendChild(chip);
    if (giveElFocus === chip.dataset.pickerKey) chip.focus();
  }

  const giveSample = selectedGiveFruitId ? giveGroups.find((g) => g.fruitId === selectedGiveFruitId) : null;
  const wantItems = [];
  for (const ai of state.players.slice(1)) {
    for (const grp of getGroupedGroves(ai)) {
      const preview = giveSample
        ? evaluateTradeOffer(state, human, ai, giveSample.sampleGroveId, grp.sampleGroveId)
        : null;
      wantItems.push({
        ai,
        ...grp,
        yForYou: effectiveYieldForFruit(human, grp.fruitId),
        yForAi: effectiveYieldForFruit(ai, grp.fruitId),
        preview,
      });
    }
  }

  // Surface mutually beneficial / accepted swaps first when player has picked a grove to give
  wantItems.sort((a, b) => {
    const aOk = a.preview?.ok ? 1 : 0;
    const bOk = b.preview?.ok ? 1 : 0;
    if (aOk !== bOk) return bOk - aOk;
    const aGain = a.preview ? a.preview.humanDelta : a.yForYou;
    const bGain = b.preview ? b.preview.humanDelta : b.yForYou;
    if (aGain !== bGain) return bGain - aGain;
    return a.ai.name.localeCompare(b.ai.name) || FRUIT_BY_ID[a.fruitId].num - FRUIT_BY_ID[b.fruitId].num;
  });

  const wantEl = $('trade-want-list');
  const wantElFocus = document.activeElement?.dataset?.pickerKey;
  wantEl.replaceChildren();
  for (const item of wantItems) {
    const f = FRUIT_BY_ID[item.fruitId];
    const isSel =
      selectedWantGroup &&
      selectedWantGroup.playerId === item.ai.id &&
      selectedWantGroup.fruitId === item.fruitId;
    const isGoodDeal = Boolean(item.preview?.ok && (item.preview.humanDelta > 0 || item.preview.humanRiskDelta < 0));
    const chip = el('button', `trade-chip${isSel ? ' selected' : ''}${isGoodDeal ? ' good-deal' : ''}`);
    chip.type = 'button';

    const left = el('span', 'trade-chip-left');
    const img = document.createElement('img');
    img.src = `./assets/trees/${item.fruitId}.png`;
    img.alt = f.name;
    left.appendChild(img);
    left.appendChild(el('span', '', `${item.ai.name}: #${f.num} ${f.name} ($${item.yForYou} for you)`));
    chip.appendChild(left);

    const right = el('span', 'trade-chip-right');
    if (item.preview?.ok) {
      right.appendChild(el('span', 'trade-deal-badge', item.preview.humanDelta > 0 ? `★ +$${item.preview.humanDelta}/rd` : '✓ Accepts'));
    }
    right.appendChild(el('span', 'trade-count-badge', `×${item.count}`));
    chip.appendChild(right);

    chip.addEventListener('click', () => {
      audio.playClick();
      selectedWantGroup = { playerId: item.ai.id, fruitId: item.fruitId };
      $('trade-feedback').textContent = '';
      renderTradeLists();
    });
    chip.dataset.pickerKey = `${item.ai.id}:${item.fruitId}`;
    wantEl.appendChild(chip);
    if (wantElFocus === chip.dataset.pickerKey) chip.focus();
  }

  // Update pinned Dual Payoff & Exposure Summary + Propose Swap button state
  const summaryEl = $('trade-summary');
  const confirmBtn = $('btn-confirm-trade');
  summaryEl.className = 'trade-summary';

  if (!giveSample || !selectedWantGroup) {
    summaryEl.textContent = 'Pick 1 of your groves (left) and 1 rival grove (right) to preview both farmers\' income and storm-risk changes.';
    confirmBtn.disabled = true;
    return;
  }

  const ai = state.players.find((p) => p.id === selectedWantGroup.playerId);
  const wantSample = ai ? getGroupedGroves(ai).find((g) => g.fruitId === selectedWantGroup.fruitId) : null;
  if (!ai || !wantSample) {
    confirmBtn.disabled = true;
    return;
  }

  const v = evaluateTradeOffer(state, human, ai, giveSample.sampleGroveId, wantSample.sampleGroveId);
  const fmtDelta = (d) => (d > 0 ? `+$${d}/rd` : d < 0 ? `-$${Math.abs(d)}/rd` : '$0/rd');
  const riskTxt = (r) => (r < 0 ? ' · 🛡️ -1 storm risk' : r > 0 ? ' · ⚠️ +1 storm risk' : '');
  const sameFruit = giveSample.fruitId === wantSample.fruitId;

  summaryEl.classList.add(v.ok ? 'accepted' : 'declined');
  summaryEl.textContent =
    `You: Give ${v.giveName} ($${v.humanGiveYield}) → Get ${v.wantName} ($${v.humanWantYield}) [${fmtDelta(v.humanDelta)}${riskTxt(v.humanRiskDelta)}] · ` +
    `${ai.name}: Gets ${v.giveName} ($${v.aiGain}) / Gives ${v.wantName} ($${v.aiLoss}) [${fmtDelta(v.aiDelta)}${riskTxt(v.aiRiskDelta)}] — ` +
    (v.ok ? `Likely accepts: ${v.acceptReason}` : v.reason);

  confirmBtn.disabled = sameFruit;
}

function openWeatherReel(opener = null) {
  audio.unlock();
  audio.playClick();
  const grid = $('reel-grid');
  grid.replaceChildren();

  const selectEvent = (ev) => {
    setVideoSource($('reel-video'), ev.id);
    const desc = state ? formatEventDescription(ev, state) : ev.desc;
    $('reel-caption').textContent = `${ev.icon} ${ev.name} — ${desc}`;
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

  openModal('reel-modal', opener);
  selectEvent(EVENT_TEMPLATES[2]);
}

/* ============================================================================
 * TURN RESOLUTION & OUTCOME PRESENTATION
 * ========================================================================== */

function handleHumanAction(action) {
  // Hard guard against hidden/background activation while any modal is open (OMO-01 / OMO-001)
  if (!state || state.phase !== 'action' || isRolling || anyModalOpen()) return;
  const human = state.players[0];
  if (human.actedThisRound) return;

  const beforeIds = new Set(human.groves.map((g) => g.id));

  try {
    applyPlayerAction(state, human, action);
  } catch (err) {
    showFloat(err.message, { negative: true });
    return;
  }

  // Persist immediately once action/mystery card commits so page reload cannot undo or free-peek (OMO-13)
  persistLiveGame();

  let rollDelay = 360;
  if (action.type === 'buy_nursery' || action.type === 'buy_mystery') {
    const added = human.groves.find((g) => !beforeIds.has(g.id));
    lastPlantedId = added ? added.id : null;
    if (added) {
      const feedback = plantingFeedback(human, added.fruitId, window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      showFloat(feedback.text);
      rollDelay = feedback.delay;
    }
    audio.playPlant();
  } else if (action.type === 'buy_structure') {
    const s = STRUCTURE_BY_ID[action.structureId];
    audio.playWin();
    showFloat(`🏡 Built ${s.name}!`);
    const cheer = generateEmojiReply(state, 'party');
    if (cheer) postChatMessage({ ...cheer, isHuman: false, toast: true });
  } else if (action.type === 'buy_insurance') {
    audio.playShield();
    showFloat(stormFreeRound() ? '🛡️ Insured · Pays nothing this round' : `🛡️ Insured (+$${getStormUnit(state)}/lost grove)!`);
    const line = generateActionBanter(state, 'buy_insurance');
    if (line) postChatMessage({ ...line, isHuman: false, toast: true });
  } else if (action.type === 'extra_work') {
    audio.playWork();
    showFloat('🧰 Extra Work (+$5 at harvest)');
  }

  beginRoll();
  checkAndUnlockTrophies();
  renderAll();

  const activeState = state;
  scheduleTimer(() => {
    if (state !== activeState) return;
    const outcome = resolveRound(state);
    persistLiveGame();
    const { event, results } = outcome;
    const humanRes = results[0];
    const verdict = eventVerdict(humanRes);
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
        audio.playDiceResult({ isHit: verdict !== 'safe', isBoom, isInsured: verdict === 'insured' });
        audio.playEventSound(event.id);

        if (verdict === 'hit') {
          triggerStageShake();
          return { text: `${DIE_GLYPHS[face]} Rolled ${face} — DIRECT STORM HIT!`, tone: 'hit' };
        }
        if (humanRes.savedByScarecrow > 0 && humanRes.lostCount === 0) {
          return { text: `${DIE_GLYPHS[face]} Rolled ${face} — 🌾 SCARECROW SAVED IT!`, tone: 'safe' };
        }
        if (verdict === 'insured') {
          return { text: `${DIE_GLYPHS[face]} Rolled ${face} — 🛡️ INSURED PAYOUT (+$${humanRes.eventDelta})!`, tone: 'boom' };
        }
        if (event.id === 'riches') {
          return {
            text: `${DIE_GLYPHS[face]} Rolled ${face} — ${face >= 4 ? '+$10 WINDFALL!' : '+$4 BONUS!'}`,
            tone: 'boom',
          };
        }
        if (event.id === 'sunny') {
          return { text: `${DIE_GLYPHS[face]} Rolled ${face} — ${humanRes.receipt.sunnyBonus ? '2× DOUBLE HARVEST' : 'SUNNY DAY'}!`, tone: 'boom' };
        }
        return { text: `${DIE_GLYPHS[face]} Rolled ${face} — SAFE! Storm Dodged!`, tone: 'safe' };
      },
      onComplete: () => {
        if (state !== activeState) return;
        presentEventOutcome(outcome);
      },
    });
  }, rollDelay);
}

function renderEventRule(event, unit) {
  const rule = $('event-rule');
  if (event.id === 'sunny') {
    rule.textContent = `${event.icon} 🌳 ×2`;
  } else if (event.id === 'riches') {
    rule.textContent = `${event.icon} ⚀–⚂ +$4 · ⚃–⚅ +$10`;
  } else {
    const tree = el('img');
    tree.src = `./assets/trees/${event.fruit}.png`;
    tree.alt = FRUIT_BY_ID[event.fruit].name;
    tree.title = tree.alt;
    rule.replaceChildren(`${event.icon} ${DIE_GLYPHS[event.num]} → −`, tree, ` −$${unit} · 🛡️ +$${unit}`);
  }
  const description = formatEventDescription(event, state);
  rule.setAttribute('aria-label', description);
  return description;
}

function presentEventOutcome(outcome) {
  const { event, results, winnerId, milestone } = outcome;
  const humanRes = results[0];

  applyWeatherTheme(event.id);
  setVideoSource($('event-video'), event.id);

  const { tone, text, celebrate } = eventBadge(event, humanRes);
  const badge = $('event-verdict');
  badge.className = `event-verdict ${tone}`;
  badge.textContent = text;
  if (winnerId) audio.cancelPendingReaction();
  else audio.playReaction(humanRes.charId, tone === 'boom' ? 'safe' : tone);
  $('event-title').textContent = `Round ${outcome.round} · ${event.name}`;
  $('event-details').open = false;
  const activeDesc = renderEventRule(event, humanRes.receipt.stormUnit);
  $('event-desc').textContent = milestone
    ? `🌾 10-Round Valley Fair #${milestone.fairNumber}! Leader: ${milestone.leaderName} (${milestone.leaderGroves} groves, $${milestone.leaderBucks}). ${activeDesc}`
    : activeDesc;

  const { lostCount, lostFruit, eventDelta } = humanRes;
  const impact = eventDelta > 0 ? `+$${eventDelta} insurance` : `−$${Math.abs(eventDelta)}`;
  $('event-loss').textContent = lostCount && lostFruit
    ? `Lost ${lostCount} ${FRUIT_BY_ID[lostFruit].name} grove${lostCount === 1 ? '' : 's'} to ${event.name} (${impact})`
    : '';
  $('event-summary').textContent = shortReceipt(humanRes.receipt);
  const receiptEl = $('event-receipt');
  if (humanRes.receiptLine) {
    receiptEl.textContent = `Your Round ${state.round} Receipt: ${humanRes.receiptLine}`;
    receiptEl.className = `event-receipt${humanRes.totalDelta < 0 ? ' negative' : ''}`;
  } else {
    receiptEl.className = 'event-receipt hidden';
  }

  const rows = $('event-rows');
  rows.replaceChildren();
  for (const r of eventRows(results)) {
    const row = el('div', `event-row ${r.verdict}${r.human ? ' human' : ''}`);
    const face = el('img');
    face.src = `./assets/characters/${r.charId}.png`;
    face.alt = '';
    const amount = `${r.delta < 0 ? '−' : r.delta > 0 ? '+' : ''}$${Math.abs(r.delta)}`;
    const label = r.delta < 0 ? 'Event penalty' : r.delta > 0 ? 'Event bonus' : 'Event';
    const name = r.human ? 'You' : r.name;
    row.setAttribute('role', 'img');
    row.setAttribute('aria-label', `${name}, rolled ${r.roll}, ${event.kind === 'boom' ? 'boom' : r.verdict}, ${label} ${r.delta < 0 ? 'minus' : 'plus'} $${Math.abs(r.delta)}`);
    row.append(face, el('span', '', name), el('span', 'event-die', DIE_GLYPHS[r.roll]),
      el('strong', 'event-mark', r.verdict === 'insured' ? '🛡️✓' : r.mark),
      el('strong', r.delta < 0 ? 'loss' : 'gain', `${label} ${amount}`));
    rows.append(row);
  }
  $('event-notes').replaceChildren(...results.map(r =>
    el('p', '', `${r.name} · ${r.note} Balance $${r.bucksAfter}.`)));

  if (tone === 'hit') diorama.triggerStormShake(1.0);
  else if (!winnerId && celebrate) diorama.triggerCelebrate(1.3);

  $('btn-next-round').disabled = Boolean(winnerId);
  $('event-banner').classList.add('visible');
  $('event-banner').scrollTop = 0; // each round's result opens at its top; the scroll offset used to carry over
  checkAndUnlockTrophies();
  $('event-trophies').textContent = trophyNotices.splice(0).join(' · ');
  persistLiveGame();
  renderAll();

  const recentTexts = chatHistory.slice(0, 6).map((m) => m.text);
  const banterLines = generateRoundBanter(state, outcome, recentTexts);
  if (banterLines.length > 0) {
    queueBanterLines(banterLines, 420);
  }

  if (milestone) {
    audio.playWin();
    showFloat(`🌾 10-Round Valley Fair #${milestone.fairNumber}!`);
  }

  if (winnerId) {
    const won = state.winnerIds.includes(state.players[0].id);
    if (!prefersReducedMotion()) {
      if (won) diorama.triggerCelebrate();
      else diorama.triggerTilt();
    }
    if (won && !audio.muted) {
      audio.playReaction(humanRes.charId, 'safe');
      audio.playWin();
    }
    const activeState = state;
    scheduleTimer(() => {
      if (state !== activeState) return;
      showGameOver();
    }, 900);
  }
}

function showGameOver() {
  const standings = getMatchStandings(state);
  const winnerRow = standings.find((r) => r.isWinner) || standings[0];
  const winner = winnerRow.player;
  const humanRow = standings.find((r) => r.player.isHuman);
  const human = humanRow.player;
  const coWinners = standings.filter((r) => r.isWinner);

  if (coWinners.length > 1) {
    $('gameover-title').textContent = `🏆 Shared Top Orchard Crown: ${coWinners.map((r) => r.player.name).join(' & ')}!`;
  } else {
    $('gameover-title').textContent = winner.isHuman
      ? '🏆 You Grew the Top Orchard!'
      : `🏆 ${winner.name} Won Top Orchard!`;
  }

  const prem = state.stats.insurancePremiums || 0;
  const claims = state.stats.insurancePayouts || 0;
  $('gameover-summary').textContent =
    `Your orchard · Round ${state.round} · #${humanRow.rank} · ${human.groves.length} grove${human.groves.length === 1 ? '' : 's'} · $${human.bucks}. ` +
    `Storms dodged: ${state.stats.stormsSurvived} · Trades: ${state.stats.tradesDone}. ` +
    `Insurance premiums paid: $${prem} · Claims received: $${claims}.`;

  const tieEl = $('gameover-tiebreak');
  if (state.tiebreakNote) {
    tieEl.textContent = `Tiebreak rule: ${state.tiebreakNote}`;
    tieEl.classList.remove('hidden');
  } else {
    tieEl.textContent = '';
    tieEl.classList.add('hidden');
  }

  const standingsEl = $('gameover-standings');
  standingsEl.replaceChildren();
  for (const row of standings) {
    const p = row.player;
    const cardCls = [
      'rival-card',
      row.isWinner ? 'winner-card' : p.isHuman ? 'human-loss' : '',
    ].filter(Boolean).join(' ');
    const card = el('div', cardCls);
    const img = document.createElement('img');
    img.src = `./assets/characters/${p.charId}.png`;
    img.alt = p.name;
    card.appendChild(img);

    const body = el('div');
    const top = el('div', 'rival-top');
    const nameWrap = el('span');
    nameWrap.appendChild(document.createTextNode(`#${row.rank} ${p.name}`));
    if (row.isWinner) nameWrap.appendChild(el('span', 'standings-badge winner', '🏆 Winner'));
    if (p.isHuman) nameWrap.appendChild(el('span', 'standings-badge you', 'You'));
    if (row.qualified && !row.isWinner) nameWrap.appendChild(el('span', 'standings-badge qual', 'Qualified'));
    top.appendChild(nameWrap);
    top.appendChild(el('span', '', `$${p.bucks} · ${p.groves.length} Groves`));
    body.appendChild(top);
    if (!row.qualified) {
      const needG = Math.max(0, state.targets.groves - p.groves.length);
      const needB = Math.max(0, state.targets.bucks - p.bucks);
      const shortParts = [];
      if (needG > 0) shortParts.push(`${needG} more grove${needG > 1 ? 's' : ''}`);
      if (needB > 0) shortParts.push(`$${needB} more`);
      body.appendChild(el('div', 'rival-sub', `Did not reach both targets (${shortParts.join(' & ')} needed)`));
    } else {
      body.appendChild(el('div', 'rival-sub', `Met both targets (${state.targets.groves} groves & $${state.targets.bucks})`));
    }
    card.appendChild(body);
    standingsEl.appendChild(card);
  }
  openModal('gameover-modal');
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

/* ============================================================================
 * EVENT WIRING
 * ========================================================================== */

function wireEvents() {
  const settings = $('btn-settings');
  settings.addEventListener('click', () => {
    settings.setAttribute('aria-expanded', String(settings.getAttribute('aria-expanded') !== 'true'));
  });
  phone.addEventListener('change', () => {
    if (phone.matches) $('banter-toast-stack').replaceChildren();
  });
  $('btn-sprouts').addEventListener('click', startSprouts);
  $('btn-start-game').addEventListener('click', startNewGame);
  $('btn-resume-game').addEventListener('click', resumeSavedGame);
  $('btn-keep-endless').addEventListener('click', () => {
    if (!state) return;
    audio.playPlant();
    continueEndless(state);
    persistLiveGame();
    closeModal('gameover-modal', { restoreFocus: false });
    $('event-banner').classList.remove('visible');
    $('event-video').pause();
    applyWeatherTheme('calm');
    renderAll();
    showFloat('🌾 Endless Valley + Roadside Farm Stand Unlocked!');
    const cheer = generateEmojiReply(state, 'party');
    if (cheer) postChatMessage({ ...cheer, isHuman: false, toast: true });
  });
  $('btn-play-again').addEventListener('click', () => {
    audio.playClick();
    refreshResumeButton();
    closeModal('gameover-modal', { restoreFocus: false });
    openModal('start-modal');
  });
  $('btn-new').addEventListener('click', (e) => {
    audio.playClick();
    refreshResumeButton();
    openModal('start-modal', e.currentTarget);
  });

  $('hud-groves').addEventListener('click', (e) => openInventoryModal(e.currentTarget));
  $('btn-close-inventory').addEventListener('click', () => {
    audio.playClick();
    closeModal('inventory-modal');
  });

  $('tab-chat').addEventListener('click', () => {
    audio.playClick();
    setSidebarTab('chat');
  });
  $('tab-log').addEventListener('click', () => {
    audio.playClick();
    setSidebarTab('log');
  });

  $('btn-trophies').addEventListener('click', (e) => openTrophyModal(e.currentTarget));
  $('btn-close-trophies').addEventListener('click', () => {
    audio.playClick();
    closeModal('trophy-modal');
  });

  $('btn-build').addEventListener('click', (e) => openBuildModal(e.currentTarget));
  $('btn-close-build').addEventListener('click', () => {
    audio.playClick();
    closeModal('build-modal');
  });

  $('btn-mute').addEventListener('click', () => {
    const m = audio.toggleMute();
    $('btn-mute').textContent = m ? '🔇 Sound: OFF' : '🔊 Sound: ON';
  });

  $('btn-ambience').addEventListener('click', () => {
    const on = audio.toggleAmbience();
    $('btn-ambience').textContent = on ? '🌿 Meadow: ON' : '🌿 Meadow: OFF';
  });

  $('btn-music').addEventListener('click', () => {
    const on = audio.toggleMusic();
    $('btn-music').textContent = on ? '🎵 Music: ON' : '🎵 Music: OFF';
  });

  const viewKey = 'omo_board_view';
  function setView(enabled) {
    view3dEnabled = enabled;
    diorama.setEnabled(enabled);
    $('orchard-stage').classList.toggle('mode-3d', enabled);
    $('btn-view3d').textContent = enabled ? '🧊 3D: ON' : '🖼️ 2.5D: ON';
    $('btn-cam3d').classList.toggle('hidden', !enabled);
  }
  function chooseView(enabled) {
    $('view-offer').classList.add('hidden');
    if (!diorama.ready) return;
    audio.playClick();
    setView(enabled);
    diorama.onSlowFrames = undefined;
    try { localStorage.setItem(viewKey, enabled ? '3d' : 'light'); } catch { /* session only */ }
  }
  let savedView;
  try { savedView = localStorage.getItem(viewKey); } catch { /* storage disabled */ }
  if (savedView === 'light') setView(false);
  else if (savedView !== '3d') diorama.onSlowFrames = () => $('view-offer').classList.remove('hidden');
  $('use-lighter').addEventListener('click', () => chooseView(false));
  $('keep-3d').addEventListener('click', () => chooseView(true));
  $('btn-view3d').addEventListener('click', () => chooseView(!view3dEnabled));

  $('btn-cam3d').addEventListener('click', () => {
    if (!diorama.ready) return;
    audio.playClick();
    const preset = diorama.toggleCameraPreset();
    $('btn-cam3d').textContent = preset === 'closeup' ? '🎥 Close-Up' : '🎥 Meadow View';
  });

  window.addEventListener('resize', () => {
    diorama.resize();
    turntable.resize();
  });

  $('btn-reel').addEventListener('click', (e) => {
    if (isRolling) return;
    openWeatherReel(e.currentTarget);
  });
  $('reel-modal').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeModal('reel-modal');
  });
  $('btn-close-reel').addEventListener('click', () => {
    audio.playClick();
    closeModal('reel-modal');
  });
  $('btn-test-dice').addEventListener('click', () => {
    if (isRolling) return;
    closeModal('reel-modal', { restoreFocus: false });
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
  $('btn-trade').addEventListener('click', (e) => openTradeModal(e.currentTarget));
  $('btn-close-trade').addEventListener('click', () => {
    audio.playClick();
    closeModal('trade-modal');
  });

  $('btn-confirm-trade').addEventListener('click', () => {
    if (!selectedGiveFruitId || !selectedWantGroup) {
      $('trade-feedback').textContent = 'Pick one of your groves AND one rival grove first.';
      return;
    }
    const human = state.players[0];
    const ai = state.players.find((p) => p.id === selectedWantGroup.playerId);
    const giveGrove = human.groves.find((g) => g.fruitId === selectedGiveFruitId);
    const wantGrove = ai?.groves.find((g) => g.fruitId === selectedWantGroup.fruitId);
    if (!ai || !giveGrove || !wantGrove) {
      $('trade-feedback').textContent = 'Selected grove is no longer available.';
      return;
    }

    const res = executeTrade(state, human, ai, giveGrove.id, wantGrove.id);
    if (!res.ok) {
      audio.playClick();
      $('trade-feedback').textContent = `${ai.name}: "${res.reason}" (Your free trade is still available!)`;
      return;
    }
    audio.playTrade();
    diorama.triggerCelebrate(1.2);
    closeModal('trade-modal');
    showFloat(`🤝 Swapped ${res.giveName} for ${res.wantName}!`);
    const tradeLine = generateTradeBanter(ai, giveGrove.fruitId, wantGrove.fruitId);
    postChatMessage({
      ...tradeLine,
      isHuman: false,
      toast: true,
    });
    checkAndUnlockTrophies();
    persistLiveGame();
    renderAll();
  });

  $('btn-next-round').addEventListener('click', () => {
    if (!state || state.phase !== 'event' || isRolling || anyModalOpen()) return;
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
    if ($('little-sprouts')) return;
    const tag = (e.target && e.target.tagName) || '';
    const openId = getTopOpenModalId();

    if (e.key === 'Tab' && openId) {
      trapModalTab(e);
      return;
    }

    if (e.key === 'Escape' && openId) {
      e.preventDefault();
      if (openId === 'start-modal') {
        if (state) {
          closeModal('start-modal');
          if (state.phase === 'gameover') openModal('gameover-modal');
        }
      } else if (openId !== 'gameover-modal') {
        closeModal(openId);
      }
      return;
    }

    if (openId) {
      // Never allow background shortcuts while any modal is open
      return;
    }

    if (e.key === 'm' || e.key === 'M') {
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const m = audio.toggleMute();
      $('btn-mute').textContent = m ? '🔇 Sound: OFF' : '🔊 Sound: ON';
    } else if (e.key === ' ' && state && state.phase === 'event' && !isRolling) {
      if (tag === 'SUMMARY' || tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      $('btn-next-round').click();
    }
  });
}

view3dEnabled = diorama.init();
diorama.attachTagLayer($('plots-layer'));
if (view3dEnabled) {
  $('orchard-stage').classList.add('mode-3d');
  $('btn-cam3d').classList.remove('hidden');
} else {
  $('btn-view3d').classList.add('hidden');
}
if (!turntable.init()) {
  $('char-spotlight').classList.add('hidden');
}

updateTrophyBadge();
renderCharacterPicker();
renderEmojiBar();
wireEvents();
openModal('start-modal');
