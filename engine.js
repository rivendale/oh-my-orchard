/**
 * Oh! My Orchard! — Deterministic Game Engine (ES Module, zero dependencies).
 * Implements the 6-character x 6-fruit economic wheel, Insurance, Extra Work,
 * 8 Weather/Farm Events, 3 Cozy Structures, 4 Calendar Seasons, Rival AI Farmers,
 * and Live Trade Stall, plus Classic Manual mode.
 */

export const FRUITS = [
  { id: 'apple',  num: 1, name: 'Apple',  color: '#d9483b', accent: '#f7b2a8', favorite: 'early-bird', dud: 'trader-fox' },
  { id: 'orange', num: 2, name: 'Orange', color: '#e8821e', accent: '#ffd39b', favorite: 'banker-cat', dud: 'early-bird' },
  { id: 'cherry', num: 3, name: 'Cherry', color: '#b8284b', accent: '#f7a8bc', favorite: 'trader-fox', dud: 'lucky-dog' },
  { id: 'olive',  num: 4, name: 'Olive',  color: '#6b7d47', accent: '#cad6ae', favorite: 'wise-owl',   dud: 'banker-cat' },
  { id: 'plum',   num: 5, name: 'Plum',   color: '#734594', accent: '#d2bce6', favorite: 'lucky-dog',  dud: 'worker-bee' },
  { id: 'pear',   num: 6, name: 'Pear',   color: '#c4a42c', accent: '#f5e79e', favorite: 'worker-bee', dud: 'wise-owl' },
];

export const FRUIT_BY_ID = Object.fromEntries(FRUITS.map((f) => [f.id, f]));
export const FRUIT_BY_NUM = Object.fromEntries(FRUITS.map((f) => [f.num, f]));

export const CHARACTERS = [
  {
    id: 'banker-cat',
    name: 'Banker Cat',
    tagline: 'Steady bookkeeper who turns Oranges into gold.',
    favoriteFruit: 'orange',
    dudFruit: 'olive',
    aiStyle: 'steady',
    quips: {
      tradeAccept: 'A mutually profitable swap. Pleasure doing business!',
      tradeReject: 'My ledger says no — try offering Oranges!',
      insured: 'Always hedge before a storm.',
    },
  },
  {
    id: 'wise-owl',
    name: 'Wise Owl',
    tagline: 'Cautious strategist who insures Olive groves early.',
    favoriteFruit: 'olive',
    dudFruit: 'pear',
    aiStyle: 'cautious',
    quips: {
      tradeAccept: 'A wise exchange indeed — Olives for the win!',
      tradeReject: 'Hoo-hoo, I shall keep my groves for now.',
      insured: 'Foresight beats fortune every season.',
    },
  },
  {
    id: 'early-bird',
    name: 'Early Bird',
    tagline: 'Fast grower who plants Apple groves every sunrise.',
    favoriteFruit: 'apple',
    dudFruit: 'orange',
    aiStyle: 'aggressive',
    quips: {
      tradeAccept: 'Deal! Nothing beats crisp morning Apples!',
      tradeReject: 'Too slow! I need Apples, not Oranges!',
      insured: 'Better safe before the clouds roll in!',
    },
  },
  {
    id: 'trader-fox',
    name: 'Trader Fox',
    tagline: 'Clever deal-maker chasing glossy Cherry groves.',
    favoriteFruit: 'cherry',
    dudFruit: 'apple',
    aiStyle: 'trader',
    quips: {
      tradeAccept: 'Now you are speaking my language — deal!',
      tradeReject: 'Make it sweeter and we have a deal!',
      insured: 'Even a clever fox brings an umbrella.',
    },
  },
  {
    id: 'lucky-dog',
    name: 'Lucky Dog',
    tagline: 'Optimistic risk-taker who loves sweet Plum harvests.',
    favoriteFruit: 'plum',
    dudFruit: 'cherry',
    aiStyle: 'bold',
    quips: {
      tradeAccept: 'Woof! Best trade of the season!',
      tradeReject: 'Ruff offer — hang onto that one!',
      insured: 'Four-leaf clover plus insurance? Unstoppable!',
    },
  },
  {
    id: 'worker-bee',
    name: 'Worker Bee',
    tagline: 'Hardworking harvester stacking golden Pear groves.',
    favoriteFruit: 'pear',
    dudFruit: 'plum',
    aiStyle: 'worker',
    quips: {
      tradeAccept: 'Buzz-worthy swap! Fresh Pears coming right up!',
      tradeReject: 'No buzz on that deal — maybe next round!',
      insured: 'Hard work deserves a sturdy roof!',
    },
  },
];

export const CHAR_BY_ID = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));

export const EVENT_TEMPLATES = [
  { id: 'fire',      kind: 'disaster', num: 1, fruit: 'apple',  name: 'Orchard Fire',  icon: '🔥', desc: 'Roll a 1: lose Apple groves & pay $5 each (Insured: Bank pays +$5 each!).' },
  { id: 'flood',     kind: 'disaster', num: 2, fruit: 'orange', name: 'Valley Flood',  icon: '🌊', desc: 'Roll a 2: lose Orange groves & pay $5 each (Insured: Bank pays +$5 each!).' },
  { id: 'lightning', kind: 'disaster', num: 3, fruit: 'cherry', name: 'Lightning!',    icon: '⚡', desc: 'Roll a 3: lose Cherry groves & pay $5 each (Insured: Bank pays +$5 each!).' },
  { id: 'frost',     kind: 'disaster', num: 4, fruit: 'olive',  name: 'Hard Frost',    icon: '❄️', desc: 'Roll a 4: lose Olive groves & pay $5 each (Insured: Bank pays +$5 each!).' },
  { id: 'swarm',     kind: 'disaster', num: 5, fruit: 'plum',   name: 'Bug Swarm',     icon: '🐝', desc: 'Roll a 5: lose Plum groves & pay $5 each (Insured: Bank pays +$5 each!).' },
  { id: 'goose',     kind: 'disaster', num: 6, fruit: 'pear',   name: 'Goose Chase',   icon: '🪿', desc: 'Roll a 6: lose Pear groves & pay $5 each (Insured: Bank pays +$5 each!).' },
  { id: 'sunny',     kind: 'boom',     num: 0, fruit: null,     name: 'Sunny Day!',    icon: '☀️', desc: 'Golden sunshine! Every player earns DOUBLE harvest income this round!' },
  { id: 'riches',    kind: 'boom',     num: 0, fruit: null,     name: 'Rags to Riches',icon: '💰', desc: 'Bumper market! Roll 4–6 for a +$10 windfall (roll 1–3 for +$4 bonus).' },
];

/** Mulberry32 deterministic PRNG so seeded/Daily runs and tests repeat identically. */
export function makeRng(seed) {
  let a = (Number(seed) >>> 0) || 0x9e3779b9;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(arr, rng) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function yieldForFruit(charId, fruitId) {
  const fruit = FRUIT_BY_ID[fruitId];
  if (!fruit) return 0;
  if (fruit.favorite === charId) return 2;
  if (fruit.dud === charId) return 0;
  return 1;
}

export const STRUCTURES = [
  {
    id: 'cider-press',
    name: 'Cider Press',
    icon: '🍎',
    cost: 18,
    short: '+$1 per Favorite grove each harvest',
    desc: 'Turns every grove of your Favorite fruit into a $3/round powerhouse!',
  },
  {
    id: 'weather-vane',
    name: 'Weather Vane',
    icon: '🐓',
    cost: 16,
    short: '3-season forecast + $1 storm dodge bonus',
    desc: 'Reveals 3 upcoming seasons in the Almanac and awards +$1 whenever you dodge a storm.',
  },
  {
    id: 'scarecrow',
    name: 'Scarecrow & Sprinkler',
    icon: '🌾',
    cost: 20,
    short: 'Auto-shields 1 grove per storm',
    desc: 'Saves 1 matching grove automatically if a disaster hits your orchard (no penalty!).',
  },
];

export const STRUCTURE_BY_ID = Object.fromEntries(STRUCTURES.map((s) => [s.id, s]));

export const CALENDAR_SEASONS = [
  { id: 'spring', name: 'Spring', icon: '🌱', bonus: 'Planting Rush: saplings $1 off (Round 2+)' },
  { id: 'summer', name: 'Summer', icon: '☀️', bonus: 'Sun-Ripened: +$1 per Favorite grove on Boom events' },
  { id: 'autumn', name: 'Autumn', icon: '🍂', bonus: 'Harvest Fair: +$2 bonus income every harvest' },
  { id: 'winter', name: 'Winter', icon: '❄️', bonus: 'Frost Watch: storms swing ±$6/grove (Insurance shines!)' },
];

export function getCalendarSeason(round = 1) {
  const r = Math.max(1, Number(round) || 1);
  const year = Math.floor((r - 1) / 12) + 1;
  const idx = Math.floor(((r - 1) % 12) / 3);
  return { ...CALENDAR_SEASONS[idx], year };
}

export function getSaplingCosts(state) {
  if (state.mode === 'classic') return { nursery: 5, mystery: 5 };
  const season = getCalendarSeason(state.round);
  if (season.id === 'spring' && state.round >= 2) {
    return { nursery: 4, mystery: 3 };
  }
  return { nursery: 5, mystery: 4 };
}

export function calcHarvestIncome(player, { doubleHarvest = false, seasonId = null, isBoom = false } = {}) {
  const structures = player.structures || [];
  const hasCiderPress = structures.includes('cider-press');
  const ch = CHAR_BY_ID[player.charId];

  let base = 0;
  let ciderBonus = 0;
  let summerBonus = 0;
  for (const grove of player.groves) {
    const y = yieldForFruit(player.charId, grove.fruitId);
    base += y;
    if (ch && grove.fruitId === ch.favoriteFruit) {
      if (hasCiderPress) ciderBonus += 1;
      if (seasonId === 'summer' && isBoom) summerBonus += 1;
    }
  }
  const orchardPay = (doubleHarvest ? base * 2 : base) + ciderBonus + summerBonus;
  const autumnBonus = seasonId === 'autumn' ? 2 : 0;
  const workPay = player.extraWork ? 5 : 0;
  return { orchardPay, workPay, ciderBonus, summerBonus, autumnBonus, total: orchardPay + autumnBonus + workPay };
}

export function buildOrchardDeck(rng, copiesPerFruit = 7) {
  const deck = [];
  let seq = 1;
  for (const f of FRUITS) {
    for (let i = 0; i < copiesPerFruit; i++) {
      deck.push({ id: `grove-${seq++}`, fruitId: f.id });
    }
  }
  return shuffle(deck, rng);
}

export function buildEventDeck(rng) {
  const deck = [];
  let seq = 1;
  for (const tpl of EVENT_TEMPLATES) {
    const copies = tpl.kind === 'disaster' ? 2 : 3;
    for (let i = 0; i < copies; i++) {
      deck.push({ ...tpl, cardId: `ev-${seq++}` });
    }
  }
  return shuffle(deck, rng);
}

export function winTargetsFor(playerCount, pace = 'standard') {
  if (pace === 'sprint') {
    return { groves: 6, bucks: 50, endless: false };
  }
  if (pace === 'grand') {
    return { groves: 15, bucks: 180, endless: false };
  }
  if (pace === 'endless') {
    return { groves: Infinity, bucks: Infinity, endless: true };
  }
  return playerCount <= 3 ? { groves: 12, bucks: 120, endless: false } : { groves: 10, bucks: 100, endless: false };
}

export function createGame({
  humanCharId = 'early-bird',
  playerCount = 4,
  mode = 'living',
  pace = 'sprint',
  seed = 20261210,
} = {}) {
  if (!CHAR_BY_ID[humanCharId]) {
    throw new Error(`Unknown character: ${humanCharId}`);
  }
  const clampedCount = Math.max(2, Math.min(6, Number(playerCount) || 4));
  const rng = makeRng(seed);
  const others = shuffle(
    CHARACTERS.filter((c) => c.id !== humanCharId),
    rng,
  ).slice(0, clampedCount - 1);

  const normalizedPace = ['sprint', 'standard', 'grand', 'endless'].includes(pace) ? pace : 'sprint';
  const copiesPerFruit =
    normalizedPace === 'grand' || normalizedPace === 'endless' ? 14 : Math.max(7, clampedCount * 2 + 2);
  const roster = [CHAR_BY_ID[humanCharId], ...others];
  const orchardDeck = buildOrchardDeck(rng, copiesPerFruit);
  const eventDeck = buildEventDeck(rng);

  const players = roster.map((ch, idx) => ({
    id: idx === 0 ? 'human' : `ai-${ch.id}`,
    isHuman: idx === 0,
    charId: ch.id,
    name: ch.name,
    bucks: 10,
    groves: [],
    structures: [],
    insured: false,
    extraWork: false,
    tradedThisRound: false,
    actedThisRound: false,
    lastAction: 'Ready to plant!',
    lastEventDelta: 0,
    lastRoll: null,
  }));

  const state = {
    seed,
    mode: mode === 'classic' ? 'classic' : 'living',
    pace: normalizedPace,
    targets: winTargetsFor(clampedCount, normalizedPace),
    round: 1,
    phase: 'action', // 'action' | 'event' | 'gameover'
    players,
    orchardDeck,
    orchardDiscard: [],
    nursery: [],
    eventDeck,
    eventDiscard: [],
    currentEvent: null,
    winnerId: null,
    nextCardSeq: orchardDeck.length + 1,
    log: [],
    stats: { stormsSurvived: 0, insurancePayouts: 0, tradesDone: 0 },
    _rng: rng,
  };

  refillNursery(state);
  const goalDesc = state.targets.endless
    ? 'Endless Valley — grow forever & earn 10-round Harvest Milestones!'
    : `Goal: ${state.targets.groves} groves & $${state.targets.bucks}.`;
  addLog(state, `Welcome to Oh! My Orchard! You are ${CHAR_BY_ID[humanCharId].name}. ${goalDesc}`);
  return state;
}

function addLog(state, text) {
  state.log.unshift({ round: state.round, text });
  if (state.log.length > 40) state.log.length = 40;
}

export function drawOrchardCard(state) {
  if (state.orchardDeck.length === 0) {
    if (state.orchardDiscard.length > 0) {
      state.orchardDeck = shuffle(state.orchardDiscard, state._rng);
      state.orchardDiscard = [];
    } else {
      // Fresh spring nursery shipment so 6-player, Classic, Grand, and Endless runs never soft-lock!
      const fresh = [];
      for (const f of FRUITS) {
        for (let i = 0; i < 4; i++) {
          fresh.push({ id: `grove-${state.nextCardSeq++}`, fruitId: f.id });
        }
      }
      state.orchardDeck = shuffle(fresh, state._rng);
    }
  }
  return state.orchardDeck.pop() || null;
}

export function refillNursery(state) {
  while (state.nursery.length < 3) {
    const card = drawOrchardCard(state);
    if (!card) break;
    state.nursery.push(card);
  }
}

export function drawEventCard(state) {
  if (state.eventDeck.length === 0) {
    state.eventDeck = shuffle(state.eventDiscard, state._rng);
    state.eventDiscard = [];
  }
  const ev = state.eventDeck.pop();
  state.eventDiscard.push(ev);
  return ev;
}

export function getForecast(state) {
  if (state.mode === 'classic') return [];
  const humanHasVane = (state.players?.[0]?.structures || []).includes('weather-vane');
  const count = humanHasVane ? 3 : 2;
  const out = [];
  for (let i = 1; i <= count; i++) {
    const idx = state.eventDeck.length - i;
    if (idx >= 0) out.push(state.eventDeck[idx]);
  }
  return out;
}

function assignPlotSlot(player) {
  const used = new Set(player.groves.map((g) => g.slot));
  let s = 0;
  while (used.has(s)) s += 1;
  return s;
}

export function applyPlayerAction(state, player, action) {
  if (state.phase !== 'action') throw new Error('Actions only allowed during action phase');
  if (player.actedThisRound) throw new Error('Player already acted this round');

  const isRound1 = state.round === 1;
  if (isRound1 && action.type !== 'buy_nursery' && action.type !== 'buy_mystery') {
    throw new Error('Round 1 requires buying your first orchard');
  }

  const costs = getSaplingCosts(state);

  if (action.type === 'buy_nursery') {
    if (state.mode === 'classic') throw new Error('Nursery disabled in classic mode');
    if (player.bucks < costs.nursery) throw new Error(`Need $${costs.nursery} to buy a sapling`);
    const idx = Number(action.nurseryIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= state.nursery.length) {
      throw new Error('Invalid nursery slot');
    }
    const [card] = state.nursery.splice(idx, 1);
    player.bucks -= costs.nursery;
    player.groves.push({ ...card, slot: assignPlotSlot(player), plantedRound: state.round });
    refillNursery(state);
    const fName = FRUIT_BY_ID[card.fruitId].name;
    player.lastAction = `Planted ${fName} grove (-$${costs.nursery})`;
    addLog(state, `${player.name} planted a ${fName} grove from the nursery (-$${costs.nursery}).`);
  } else if (action.type === 'buy_mystery') {
    const cost = costs.mystery;
    if (player.bucks < cost) throw new Error(`Need $${cost} for Mystery Sapling`);
    const card = drawOrchardCard(state);
    if (!card) throw new Error('Orchard deck is empty');
    player.bucks -= cost;
    player.groves.push({ ...card, slot: assignPlotSlot(player), plantedRound: state.round });
    const fName = FRUIT_BY_ID[card.fruitId].name;
    player.lastAction = `Mystery planted ${fName} (-$${cost})`;
    addLog(state, `${player.name} drew a ${fName} grove (-$${cost}).`);
  } else if (action.type === 'buy_structure') {
    const s = STRUCTURE_BY_ID[action.structureId];
    if (!s) throw new Error(`Unknown structure: ${action.structureId}`);
    if (!player.structures) player.structures = [];
    if (player.structures.includes(s.id)) throw new Error(`${s.name} is already built`);
    if (player.bucks < s.cost) throw new Error(`Need $${s.cost} to build ${s.name}`);
    player.bucks -= s.cost;
    player.structures.push(s.id);
    player.lastAction = `Built ${s.icon} ${s.name} (-$${s.cost})`;
    addLog(state, `${player.name} built ${s.icon} ${s.name} (-$${s.cost})!`);
  } else if (action.type === 'buy_insurance') {
    if (player.bucks < 5) throw new Error('Need $5 to buy Insurance');
    player.bucks -= 5;
    player.insured = true;
    player.lastAction = 'Insured all groves (-$5)';
    addLog(state, `${player.name} bought Orchard Insurance for Round ${state.round} (-$5).`);
  } else if (action.type === 'extra_work') {
    player.extraWork = true;
    player.lastAction = 'Taking Extra Work (+$5 at harvest)';
    addLog(state, `${player.name} took Extra Work (+$5 at harvest).`);
  } else {
    throw new Error(`Unknown action type: ${action.type}`);
  }

  player.actedThisRound = true;
}

export function evaluateTradeOffer(state, fromPlayer, toPlayer, giveGroveId, wantGroveId) {
  const give = fromPlayer.groves.find((g) => g.id === giveGroveId);
  const want = toPlayer.groves.find((g) => g.id === wantGroveId);
  if (!give || !want) return { ok: false, reason: 'Selected grove not found.' };
  if (give.fruitId === want.fruitId) return { ok: false, reason: 'Both groves are the same fruit.' };

  const aiGain = yieldForFruit(toPlayer.charId, give.fruitId);
  const aiLoss = yieldForFruit(toPlayer.charId, want.fruitId);
  const ch = CHAR_BY_ID[toPlayer.charId];

  // AI accepts whenever it upgrades its yield, or equal yield if it gets its favorite
  if (aiGain > aiLoss || (aiGain === aiLoss && aiGain >= 1 && toPlayer.charId === 'trader-fox')) {
    return { ok: true, quip: ch.quips.tradeAccept };
  }
  return { ok: false, reason: ch.quips.tradeReject };
}

export function executeTrade(state, fromPlayer, toPlayer, giveGroveId, wantGroveId) {
  if (state.phase !== 'action') throw new Error('Trades happen before the Event rolls');
  if (fromPlayer.tradedThisRound) throw new Error('Already traded this round');
  const verdict = evaluateTradeOffer(state, fromPlayer, toPlayer, giveGroveId, wantGroveId);
  if (!verdict.ok) return verdict;

  const giveIdx = fromPlayer.groves.findIndex((g) => g.id === giveGroveId);
  const wantIdx = toPlayer.groves.findIndex((g) => g.id === wantGroveId);
  const give = fromPlayer.groves[giveIdx];
  const want = toPlayer.groves[wantIdx];

  const giveSlot = give.slot;
  const wantSlot = want.slot;
  fromPlayer.groves[giveIdx] = { ...want, slot: giveSlot };
  toPlayer.groves[wantIdx] = { ...give, slot: wantSlot };
  fromPlayer.tradedThisRound = true;
  state.stats.tradesDone += 1;

  const giveName = FRUIT_BY_ID[give.fruitId].name;
  const wantName = FRUIT_BY_ID[want.fruitId].name;
  addLog(state, `Trade! ${fromPlayer.name} swapped ${giveName} with ${toPlayer.name} for ${wantName}.`);
  return { ok: true, quip: verdict.quip, giveName, wantName };
}

export function chooseAiAction(state, ai) {
  const isRound1 = state.round === 1;
  const forecast = getForecast(state);

  // Check if a forecasted disaster threatens >=2 of this AI's groves
  const threatenedCounts = forecast
    .filter((ev) => ev.kind === 'disaster')
    .map((ev) => ai.groves.filter((g) => g.fruitId === ev.fruit).length);
  const maxThreatened = threatenedCounts.length ? Math.max(...threatenedCounts) : 0;

  if (!isRound1 && ai.bucks >= 5) {
    const style = CHAR_BY_ID[ai.charId].aiStyle;
    const insureThreshold = style === 'cautious' ? 1 : style === 'bold' ? 3 : 2;
    if (maxThreatened >= insureThreshold && state._rng() < 0.75) {
      return { type: 'buy_insurance' };
    }
  }

  // Consider building a Cozy Orchard Structure in longer living-mode runs
  const costs = getSaplingCosts(state);
  if (state.mode === 'living' && !isRound1 && state.round >= 6 && ai.groves.length >= 4) {
    const owned = ai.structures || [];
    const affordable = STRUCTURES.find((s) => !owned.includes(s.id) && ai.bucks >= s.cost + 6);
    if (affordable && state._rng() < 0.35) {
      return { type: 'buy_structure', structureId: affordable.id };
    }
  }

  // Buy from nursery if a favorite or neutral fruit is available
  if (state.mode === 'living' && ai.bucks >= costs.nursery && state.nursery.length > 0) {
    let bestIdx = -1;
    let bestYield = -1;
    state.nursery.forEach((card, i) => {
      const y = yieldForFruit(ai.charId, card.fruitId);
      if (y > bestYield) {
        bestYield = y;
        bestIdx = i;
      }
    });
    if (bestYield >= 2 || (isRound1 && bestIdx >= 0) || (bestYield >= 1 && ai.bucks >= costs.nursery + 4)) {
      return { type: 'buy_nursery', nurseryIndex: bestIdx };
    }
  }

  // Classic or cheap mystery draw
  if (isRound1 || (ai.bucks >= costs.mystery + 2 && ai.groves.length < state.targets.groves)) {
    return { type: 'buy_mystery' };
  }

  return { type: 'extra_work' };
}

/**
 * Resolve all remaining AI actions, flip the Event card, roll dice for all players,
 * apply Insurance / Disasters / Booms, pay harvest income, and check Top Orchard winner.
 */
export function resolveRound(state) {
  if (state.phase !== 'action') throw new Error('Not in action phase');

  for (const p of state.players) {
    if (!p.actedThisRound) {
      const act = chooseAiAction(state, p);
      applyPlayerAction(state, p, act);
    }
  }

  const ev = drawEventCard(state);
  state.currentEvent = ev;
  const results = [];

  const season = state.mode === 'living' ? getCalendarSeason(state.round) : { id: 'spring', name: 'Spring', icon: '🌱', year: 1 };
  const stormUnit = state.mode === 'living' && season.id === 'winter' ? 6 : 5;

  for (const p of state.players) {
    const roll = Math.floor(state._rng() * 6) + 1;
    p.lastRoll = roll;
    let eventDelta = 0;
    let lostGroves = [];
    let savedByScarecrow = 0;
    let note = '';
    const structs = p.structures || [];

    if (ev.kind === 'disaster') {
      if (roll === ev.num) {
        const matching = p.groves.filter((g) => g.fruitId === ev.fruit);
        if (matching.length > 0) {
          let toLose = matching;
          if (structs.includes('scarecrow')) {
            savedByScarecrow = 1;
            toLose = matching.slice(1);
          }
          const loseIds = new Set(toLose.map((g) => g.id));
          lostGroves = toLose;
          p.groves = p.groves.filter((g) => !loseIds.has(g.id));
          for (const g of toLose) {
            state.orchardDiscard.push({ id: g.id, fruitId: g.fruitId });
          }
          if (toLose.length === 0) {
            note = `🌾 Scarecrow shielded your ${FRUIT_BY_ID[ev.fruit].name} grove from ${ev.name}!`;
          } else if (p.insured) {
            eventDelta = toLose.length * stormUnit;
            p.bucks += eventDelta;
            if (p.isHuman) state.stats.insurancePayouts += eventDelta;
            note = `Insured! Lost ${toLose.length} ${FRUIT_BY_ID[ev.fruit].name} grove(s)${savedByScarecrow ? ' (1 saved by Scarecrow!)' : ''} → Bank paid +$${eventDelta}!`;
          } else {
            const penalty = toLose.length * stormUnit;
            const actual = Math.min(p.bucks, penalty);
            p.bucks -= actual;
            eventDelta = -actual;
            note = `Hit! Lost ${toLose.length} ${FRUIT_BY_ID[ev.fruit].name} grove(s)${savedByScarecrow ? ' (1 saved by Scarecrow!)' : ''} & paid -$${actual}.`;
          }
        } else {
          note = `Rolled ${roll}, but owns no ${FRUIT_BY_ID[ev.fruit].name} groves — safe!`;
        }
      } else {
        const vaneBonus = structs.includes('weather-vane') ? 1 : 0;
        if (vaneBonus) {
          p.bucks += vaneBonus;
          eventDelta += vaneBonus;
        }
        note = `Rolled ${roll} (safe from #${ev.num}${vaneBonus ? ' · 🐓+$1 Vane' : ''}).`;
        if (p.isHuman) state.stats.stormsSurvived += 1;
      }
    } else if (ev.id === 'sunny') {
      note = `Rolled ${roll} — Sunny Day doubles orchard harvest!`;
    } else if (ev.id === 'riches') {
      eventDelta = roll >= 4 ? 10 : 4;
      p.bucks += eventDelta;
      note = `Rolled ${roll} — Rags to Riches bonus +$${eventDelta}!`;
    }

    const harvest = calcHarvestIncome(p, {
      doubleHarvest: ev.id === 'sunny',
      seasonId: state.mode === 'living' ? season.id : null,
      isBoom: ev.kind === 'boom',
    });
    p.bucks += harvest.total;
    p.lastEventDelta = eventDelta + harvest.total;

    results.push({
      playerId: p.id,
      name: p.name,
      charId: p.charId,
      roll,
      insured: p.insured,
      extraWork: p.extraWork,
      lostCount: lostGroves.length,
      lostFruit: lostGroves.length ? ev.fruit : null,
      eventDelta,
      orchardPay: harvest.orchardPay,
      workPay: harvest.workPay,
      totalDelta: eventDelta + harvest.total,
      bucksAfter: p.bucks,
      grovesAfter: p.groves.length,
      note,
    });
  }

  addLog(state, `Round ${state.round} Event: ${ev.icon} ${ev.name}${ev.num ? ` (#${ev.num})` : ''}.`);

  // Check Top Orchard winner (skipped in Endless mode, where 10-round milestones celebrate progress)
  let milestone = null;
  if (state.targets.endless) {
    if (state.round % 10 === 0) {
      const leader = state.players.slice().sort((a, b) => b.bucks - a.bucks || b.groves.length - a.groves.length)[0];
      milestone = {
        year: state.round / 10,
        leaderName: leader.name,
        leaderBucks: leader.bucks,
        leaderGroves: leader.groves.length,
      };
      addLog(
        state,
        `🌾 Year ${milestone.year} Harvest Festival! Valley Leader: ${leader.name} (${leader.groves.length} groves, $${leader.bucks}).`,
      );
    }
    state.phase = 'event';
  } else {
    const qualified = state.players.filter(
      (p) => p.groves.length >= state.targets.groves && p.bucks >= state.targets.bucks,
    );
    if (qualified.length > 0) {
      qualified.sort((a, b) => b.bucks - a.bucks || b.groves.length - a.groves.length);
      state.winnerId = qualified[0].id;
      state.phase = 'gameover';
      addLog(
        state,
        `🏆 ${qualified[0].name} wins Top Orchard with ${qualified[0].groves.length} groves and $${qualified[0].bucks}!`,
      );
    } else {
      state.phase = 'event';
    }
  }

  return { event: ev, results, winnerId: state.winnerId, milestone };
}

/** Converts a finished match into Endless Valley so players can keep growing their orchard! */
export function continueEndless(state) {
  state.pace = 'endless';
  state.targets = { groves: Infinity, bucks: Infinity, endless: true };
  state.winnerId = null;
  state.phase = 'event';
  addLog(state, '🌾 Continuing in Endless Valley mode — keep growing as long as you like!');
  return advanceToNextRound(state);
}

/** Pure JSON-safe snapshot of game state for localStorage Save/Resume. */
export function serializeState(state) {
  const { _rng, ...rest } = state;
  return {
    ...rest,
    targets: {
      groves: Number.isFinite(state.targets.groves) ? state.targets.groves : null,
      bucks: Number.isFinite(state.targets.bucks) ? state.targets.bucks : null,
      endless: Boolean(state.targets.endless),
    },
    savedAt: Date.now(),
  };
}

/** Restores a serialized snapshot back into a live playable state with strict validation. */
export function deserializeState(snap) {
  if (!snap || typeof snap !== 'object' || Array.isArray(snap)) return null;
  if (!Array.isArray(snap.players) || snap.players.length < 2 || snap.players.length > 6) return null;

  const round = Number(snap.round);
  if (!Number.isInteger(round) || round < 1 || round > 100000) return null;
  const phase = snap.phase === 'event' ? 'event' : snap.phase === 'action' ? 'action' : null;
  if (!phase) return null;

  const mode = snap.mode === 'classic' ? 'classic' : 'living';
  const pace = ['sprint', 'standard', 'grand', 'endless'].includes(snap.pace) ? snap.pace : 'sprint';
  const endless = Boolean(snap.targets?.endless) || pace === 'endless';
  let targets;
  if (endless) {
    targets = { groves: Infinity, bucks: Infinity, endless: true };
  } else {
    const tg = Number(snap.targets?.groves);
    const tb = Number(snap.targets?.bucks);
    if (!Number.isFinite(tg) || tg < 1 || !Number.isFinite(tb) || tb < 1) return null;
    targets = { groves: Math.floor(tg), bucks: Math.floor(tb), endless: false };
  }

  const players = [];
  for (let idx = 0; idx < snap.players.length; idx++) {
    const p = snap.players[idx];
    if (!p || typeof p !== 'object') return null;
    if (typeof p.charId !== 'string' || !Object.hasOwn(CHAR_BY_ID, p.charId)) return null;
    const bucks = Number(p.bucks);
    if (!Number.isFinite(bucks) || bucks < 0) return null;
    if (!Array.isArray(p.groves)) return null;
    const groves = [];
    for (const g of p.groves) {
      if (!g || typeof g !== 'object' || typeof g.fruitId !== 'string' || !Object.hasOwn(FRUIT_BY_ID, g.fruitId)) {
        return null;
      }
      groves.push({
        id: typeof g.id === 'string' ? g.id : `grove-r-${idx}-${groves.length}`,
        fruitId: g.fruitId,
        slot: Number.isInteger(g.slot) && g.slot >= 0 ? g.slot : groves.length,
        plantedRound: Number.isInteger(g.plantedRound) && g.plantedRound >= 1 ? g.plantedRound : 1,
      });
    }
    const structures = Array.isArray(p.structures)
      ? [...new Set(p.structures.filter((sid) => typeof sid === 'string' && Object.hasOwn(STRUCTURE_BY_ID, sid)))]
      : [];
    const ch = CHAR_BY_ID[p.charId];
    players.push({
      id: idx === 0 ? 'human' : `ai-${p.charId}`,
      isHuman: idx === 0,
      charId: p.charId,
      name: ch.name,
      bucks: Math.floor(bucks),
      groves,
      structures,
      insured: Boolean(p.insured),
      extraWork: Boolean(p.extraWork),
      tradedThisRound: Boolean(p.tradedThisRound),
      actedThisRound: Boolean(p.actedThisRound),
      lastAction: typeof p.lastAction === 'string' ? p.lastAction.slice(0, 140) : 'Ready to plant!',
      lastEventDelta: Number.isFinite(Number(p.lastEventDelta)) ? Number(p.lastEventDelta) : 0,
      lastRoll: Number.isInteger(p.lastRoll) && p.lastRoll >= 1 && p.lastRoll <= 6 ? p.lastRoll : null,
    });
  }

  const validCards = (arr) =>
    Array.isArray(arr)
      ? arr
          .filter((c) => c && typeof c === 'object' && typeof c.fruitId === 'string' && Object.hasOwn(FRUIT_BY_ID, c.fruitId))
          .map((c, i) => ({ id: typeof c.id === 'string' ? c.id : `card-${i}`, fruitId: c.fruitId }))
      : [];

  const evById = Object.fromEntries(EVENT_TEMPLATES.map((e) => [e.id, e]));
  const validEvents = (arr) =>
    Array.isArray(arr)
      ? arr
          .filter((e) => e && typeof e === 'object' && typeof e.id === 'string' && Object.hasOwn(evById, e.id))
          .map((e, i) => ({ ...evById[e.id], cardId: typeof e.cardId === 'string' ? e.cardId : `ev-${i}` }))
      : [];

  const seed = Number.isFinite(Number(snap.seed)) ? (Number(snap.seed) >>> 0) : 20261210;
  const rng = makeRng((seed ^ (round * 2654435761)) >>> 0);
  const eventDeck = validEvents(snap.eventDeck);
  const eventDiscard = validEvents(snap.eventDiscard);
  const finalEventDeck = eventDeck.length + eventDiscard.length > 0 ? eventDeck : buildEventDeck(rng);

  const restored = {
    seed,
    mode,
    pace,
    targets,
    round,
    phase,
    players,
    orchardDeck: validCards(snap.orchardDeck),
    orchardDiscard: validCards(snap.orchardDiscard),
    nursery: validCards(snap.nursery).slice(0, 3),
    eventDeck: finalEventDeck,
    eventDiscard,
    currentEvent: null,
    winnerId: null,
    nextCardSeq: Number.isInteger(snap.nextCardSeq) && snap.nextCardSeq > 0 ? snap.nextCardSeq : 500,
    log: Array.isArray(snap.log)
      ? snap.log
          .filter((e) => e && typeof e === 'object' && typeof e.text === 'string')
          .slice(0, 40)
          .map((e) => ({ round: Number.isInteger(e.round) ? e.round : round, text: e.text.slice(0, 240) }))
      : [],
    stats: {
      stormsSurvived: Math.max(0, Math.floor(Number(snap.stats?.stormsSurvived) || 0)),
      insurancePayouts: Math.max(0, Math.floor(Number(snap.stats?.insurancePayouts) || 0)),
      tradesDone: Math.max(0, Math.floor(Number(snap.stats?.tradesDone) || 0)),
    },
    _rng: rng,
  };
  if (restored.nursery.length < 3) refillNursery(restored);
  return restored;
}

export function advanceToNextRound(state) {
  if (state.phase === 'gameover') return state;
  for (const p of state.players) {
    p.insured = false;
    p.extraWork = false;
    p.tradedThisRound = false;
    p.actedThisRound = false;
    p.lastRoll = null;
  }
  state.round += 1;
  state.currentEvent = null;
  state.phase = 'action';
  refillNursery(state);
  return state;
}
