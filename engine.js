/**
 * Oh! My Orchard! — Deterministic Game Engine (ES Module, zero dependencies).
 * Implements the 6-character x 6-fruit economic wheel, Insurance, Extra Work,
 * 8 Weather/Farm Events, 3 Cozy Structures, 4 Calendar Seasons, Rival AI Farmers,
 * Live Trade Stall, Itemized Receipts, Endless Roadside Farm Stand, and Classic Manual mode.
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
      tradeAccept: 'Buzz-worthy swap! Fresh harvest coming right up!',
      tradeReject: 'No buzz on that deal — maybe next round!',
      insured: 'Hard work deserves a sturdy roof!',
    },
  },
];

export const CHAR_BY_ID = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));

export const EVENT_TEMPLATES = [
  { id: 'fire',      kind: 'disaster', num: 1, fruit: 'apple',  name: 'Orchard Fire',   icon: '🔥', desc: 'Roll a 1: lose Apple groves & pay $5 each (Insured: Bank pays +$5 each!).' },
  { id: 'flood',     kind: 'disaster', num: 2, fruit: 'orange', name: 'Valley Flood',   icon: '🌊', desc: 'Roll a 2: lose Orange groves & pay $5 each (Insured: Bank pays +$5 each!).' },
  { id: 'lightning', kind: 'disaster', num: 3, fruit: 'cherry', name: 'Lightning!',     icon: '⚡', desc: 'Roll a 3: lose Cherry groves & pay $5 each (Insured: Bank pays +$5 each!).' },
  { id: 'frost',     kind: 'disaster', num: 4, fruit: 'olive',  name: 'Hard Frost',     icon: '❄️', desc: 'Roll a 4: lose Olive groves & pay $5 each (Insured: Bank pays +$5 each!).' },
  { id: 'swarm',     kind: 'disaster', num: 5, fruit: 'plum',   name: 'Bug Swarm',      icon: '🐝', desc: 'Roll a 5: lose Plum groves & pay $5 each (Insured: Bank pays +$5 each!).' },
  { id: 'goose',     kind: 'disaster', num: 6, fruit: 'pear',   name: 'Goose Chase',    icon: '🪿', desc: 'Roll a 6: lose Pear groves & pay $5 each (Insured: Bank pays +$5 each!).' },
  { id: 'sunny',     kind: 'boom',     num: 0, fruit: null,     name: 'Sunny Day!',     icon: '☀️', desc: 'Golden sunshine! Every player earns DOUBLE orchard harvest income (including Cider Press; Extra Work stays +$5).' },
  { id: 'riches',    kind: 'boom',     num: 0, fruit: null,     name: 'Rags to Riches', icon: '💰', desc: 'Bumper market! Roll 4–6 for a +$10 windfall (roll 1–3 for +$4 bonus).' },
];

export const STRUCTURES = [
  {
    id: 'cider-press',
    name: 'Cider Press',
    icon: '🍎',
    cost: 18,
    short: '+$1 per Favorite grove each harvest',
    desc: 'Turns every grove of your Favorite fruit into a $3/round powerhouse (doubled on Sunny Day!).',
  },
  {
    id: 'weather-vane',
    name: 'Weather Vane',
    icon: '🐓',
    cost: 16,
    short: '3-round forecast + $1 per missed storm roll',
    desc: 'See this round and the next two events in the forecast.',
  },
  {
    id: 'scarecrow',
    name: 'Scarecrow & Sprinkler',
    icon: '🌾',
    cost: 20,
    short: 'Auto-shields 1 grove per storm',
    desc: 'Protects one matching grove from each direct hit.',
  },
];

export const STRUCTURE_BY_ID = Object.fromEntries(STRUCTURES.map((s) => [s.id, s]));

export const CALENDAR_SEASONS = [
  { id: 'spring', name: 'Spring', icon: '🌱', bonus: 'Planting Rush: saplings $1 off (Round 2+)' },
  { id: 'summer', name: 'Summer', icon: '☀️', bonus: 'Sun-Ripened: +$1 per Favorite grove on Boom events' },
  { id: 'autumn', name: 'Autumn', icon: '🍂', bonus: 'Harvest Fair: +$2 bonus income every harvest' },
  { id: 'winter', name: 'Winter', icon: '❄️', bonus: 'Frost Watch: storms swing ±$6/grove (Insurance shines!)' },
];

export const FARM_STAND_TIERS = [
  { tier: 1, minOrders: 0, name: 'Wooden Crate Stand',     icon: '🧺', desc: 'A cozy roadside table by the meadow fence.' },
  { tier: 2, minOrders: 2, name: 'Striped Awning Stall',   icon: '⛺', desc: 'Neighbors stroll up for fresh seasonal crates.' },
  { tier: 3, minOrders: 5, name: 'Orchard Cider & Pie Bar', icon: '🥧', desc: 'Warm cider draws travelers from across the valley.' },
  { tier: 4, minOrders: 9, name: 'Grand Harvest Pavilion', icon: '🏛️', desc: 'A landmark village market celebrating your valley!' },
];

const STAND_CUSTOMERS = [
  { id: 'baker',     name: 'Baker Barnaby',  icon: '🥐', blurb: 'Baking warm orchard tarts for the village square.' },
  { id: 'jam-maker', name: 'Pip the Jam-Maker', icon: '🫙', blurb: 'Simmering small-batch preserves for market day.' },
  { id: 'grocer',    name: 'Grocer Maple',   icon: '🧺', blurb: 'Stocking fresh fruit baskets for valley families.' },
  { id: 'tea-host',  name: 'Mrs. Clover',    icon: '🫖', blurb: 'Hosting a Sunday orchard tea party by the creek.' },
  { id: 'chef',      name: 'Chef Bramble',   icon: '🍲', blurb: 'Preparing a seasonal harvest feast for the town.' },
];

/** Mulberry32 deterministic PRNG so seeded/Daily runs and tests repeat identically. */
export function makeRng(seed) {
  return rngFromState((Number(seed) >>> 0) || 0x9e3779b9);
}

// A running generator can reach zero even though a zero seed uses the default.
function rngFromState(a) {
  const next = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.getState = () => a >>> 0;
  return next;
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

/**
 * Single source of truth for per-grove recurring yield, including Cider Press (+$1 on favorite).
 */
export function effectiveYieldForFruit(player, fruitId) {
  if (!player) return 0;
  const base = yieldForFruit(player.charId, fruitId);
  const hasPress = (player.structures || []).includes('cider-press');
  const ch = CHAR_BY_ID[player.charId];
  if (hasPress && ch && ch.favoriteFruit === fruitId) {
    return base + 1;
  }
  return base;
}

export function getCalendarSeason(round = 1) {
  const r = Math.max(1, Number(round) || 1);
  const year = Math.floor((r - 1) / 12) + 1;
  const idx = Math.floor(((r - 1) % 12) / 3);
  return { ...CALENDAR_SEASONS[idx], year };
}

/**
 * Single source of truth for disaster penalty & insurance payout per lost grove.
 * Winter in Living Orchard swings ±$6/grove; all other seasons and Classic use ±$5/grove.
 */
export function getStormUnit(state, roundOverride = null) {
  if (!state || state.mode === 'classic') return 5;
  const season = getCalendarSeason(roundOverride ?? state.round);
  return season.id === 'winter' ? 6 : 5;
}

export function formatEventDescription(ev, state, roundOverride = null) {
  if (!ev) return '';
  if (ev.kind === 'disaster') {
    const unit = getStormUnit(state, roundOverride);
    const fName = FRUIT_BY_ID[ev.fruit]?.name || 'matching';
    return `Roll a ${ev.num}: lose ${fName} groves & pay $${unit} each (Insured $5 policy: groves still lost, Bank pays +$${unit} each!).`;
  }
  if (ev.id === 'sunny') {
    return 'Golden sunshine! Every player earns DOUBLE orchard harvest income (including Cider Press; Extra Work stays +$5).';
  }
  return ev.desc;
}

export function getSaplingCosts(state) {
  if (state.mode === 'classic') return { nursery: 5, mystery: 5 };
  const season = getCalendarSeason(state.round);
  if (season.id === 'spring' && state.round >= 2) {
    return { nursery: 4, mystery: 3 };
  }
  return { nursery: 5, mystery: 4 };
}

/**
 * Calculates harvest income for a player.
 * Rule (Option A): Sunny Day doubles the full displayed orchard harvest (base + Cider Press).
 * Summer boom bonus (+$1/favorite), Autumn bonus (+$2), and Extra Work (+$5) remain separate line items.
 */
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
  const ordinaryOrchard = base + ciderBonus;
  const sunnyDoubledBonus = doubleHarvest ? ordinaryOrchard : 0;
  const orchardPay = ordinaryOrchard + sunnyDoubledBonus + summerBonus;
  const autumnBonus = seasonId === 'autumn' ? 2 : 0;
  const workPay = player.extraWork ? 5 : 0;
  return {
    base,
    ciderBonus,
    ordinaryOrchard,
    sunnyDoubledBonus,
    summerBonus,
    orchardPay,
    autumnBonus,
    workPay,
    total: orchardPay + autumnBonus + workPay,
  };
}

/**
 * Evaluates a player's exact current exposure to a given event card.
 */
export function getEventExposure(state, player, ev, { roundOverride = null, extraFruitId = null, cashOverride = null } = {}) {
  const stormUnit = getStormUnit(state, roundOverride);
  if (!ev || ev.kind !== 'disaster' || !ev.fruit) {
    return {
      isHazard: false,
      fruitId: null,
      fruitName: null,
      rollNum: null,
      matchingCount: 0,
      protectedByScarecrow: 0,
      exposedCount: 0,
      stormUnit,
      incomeAtRisk: 0,
      nominalPenalty: 0,
      cashCappedPenalty: 0,
      insuredPayout: 0,
    };
  }
  let matchingCount = player.groves.filter((g) => g.fruitId === ev.fruit).length;
  if (extraFruitId && extraFruitId === ev.fruit) matchingCount += 1;

  const hasScarecrow = (player.structures || []).includes('scarecrow');
  const protectedByScarecrow = matchingCount > 0 && hasScarecrow ? 1 : 0;
  const exposedCount = Math.max(0, matchingCount - protectedByScarecrow);
  const perTreeYield = effectiveYieldForFruit(player, ev.fruit);
  const nominalPenalty = exposedCount * stormUnit;
  const availableCash = cashOverride !== null ? Math.max(0, cashOverride) : Math.max(0, player.bucks);
  const cashCappedPenalty = Math.min(availableCash, nominalPenalty);

  return {
    isHazard: true,
    fruitId: ev.fruit,
    fruitName: FRUIT_BY_ID[ev.fruit]?.name || ev.fruit,
    rollNum: ev.num,
    matchingCount,
    protectedByScarecrow,
    exposedCount,
    stormUnit,
    incomeAtRisk: exposedCount * perTreeYield,
    nominalPenalty,
    cashCappedPenalty,
    insuredPayout: exposedCount * stormUnit,
  };
}

export function getOrchardSummary(player, state = null, resolvingEvent = null) {
  const counts = {};
  for (const f of FRUITS) counts[f.id] = 0;
  for (const g of player.groves) {
    if (Object.hasOwn(counts, g.fruitId)) counts[g.fruitId] += 1;
  }
  const exposure = resolvingEvent && state ? getEventExposure(state, player, resolvingEvent) : null;
  const rows = FRUITS.map((f) => {
    const count = counts[f.id];
    const unitYield = effectiveYieldForFruit(player, f.id);
    const isThreatened = exposure?.fruitId === f.id && exposure.exposedCount > 0;
    return {
      fruitId: f.id,
      num: f.num,
      name: f.name,
      count,
      unitYield,
      subtotal: count * unitYield,
      isFavorite: f.favorite === player.charId,
      isDud: f.dud === player.charId,
      isThreatened,
    };
  });
  const harvest = calcHarvestIncome(player);
  return {
    totalGroves: player.groves.length,
    ordinaryIncome: harvest.ordinaryOrchard,
    baseIncome: harvest.base,
    ciderBonus: harvest.ciderBonus,
    rows,
    exposure,
  };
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

export function getFarmStandTier(completedOrders = 0) {
  let current = FARM_STAND_TIERS[0];
  for (const t of FARM_STAND_TIERS) {
    if (completedOrders >= t.minOrders) current = t;
  }
  return current;
}

export function generateFarmStandOrder(state, orderSeq = 1) {
  const rng = state._rng || Math.random;
  const human = state.players?.[0];
  const ch = human ? CHAR_BY_ID[human.charId] : CHARACTERS[0];
  const customer = STAND_CUSTOMERS[(orderSeq - 1) % STAND_CUSTOMERS.length];

  // Pick 2 distinct non-dud fruits (favoring 1 favorite or neutral + 1 other) sized cleanly to orchard depth
  const nonDuds = FRUITS.filter((f) => f.id !== ch.dudFruit);
  const picked = shuffle(nonDuds, rng).slice(0, 2);
  const scale = orderSeq <= 2 ? 1 : orderSeq <= 5 ? 2 : 3;
  const items = [
    { fruitId: picked[0].id, count: scale + (orderSeq >= 4 ? 1 : 0) },
    { fruitId: picked[1].id, count: Math.max(1, scale) },
  ];
  const totalReq = items.reduce((sum, it) => sum + it.count, 0);
  const rewardBucks = 8 + totalReq * 3;
  return {
    id: `order-${orderSeq}`,
    seq: orderSeq,
    customerId: customer.id,
    customerName: customer.name,
    customerIcon: customer.icon,
    blurb: customer.blurb,
    items,
    rewardBucks,
  };
}

export function initFarmStand(state) {
  const stand = {
    completedOrders: 0,
    stars: 0,
    deliveredThisRound: false,
    currentOrder: null,
  };
  stand.currentOrder = generateFarmStandOrder(state, 1);
  return stand;
}

export function canFulfillStandOrder(state, player = state?.players?.[0]) {
  if (!state?.targets?.endless || !state.farmStand?.currentOrder || !player) return false;
  if (state.phase !== 'action' || state.farmStand.deliveredThisRound) return false;
  if (player.actedThisRound) return false; // the receipt's start is taken when the player acts (#8 read, point 2)
  for (const item of state.farmStand.currentOrder.items) {
    const owned = player.groves.filter((g) => g.fruitId === item.fruitId).length;
    if (owned < item.count) return false;
  }
  return true;
}

/**
 * Endless-mode Roadside Farm Stand delivery: free bonus once per round when your
 * orchard owns the requested fruit groves (groves stay planted; you deliver their harvest!).
 */
export function fulfillStandOrder(state) {
  if (!state?.targets?.endless || !state.farmStand?.currentOrder) {
    return { ok: false, reason: 'Roadside Farm Stand is open in Endless Valley mode.' };
  }
  if (state.phase !== 'action') {
    return { ok: false, reason: 'Deliver farm stand orders before rolling the Season Die.' };
  }
  if (state.farmStand.deliveredThisRound) {
    return { ok: false, reason: 'Already completed a Roadside Farm Stand order this round.' };
  }
  const human = state.players[0];
  if (human.actedThisRound) {
    return { ok: false, reason: 'Deliver to the Farm Stand before you plant or work this round.' };
  }
  if (!canFulfillStandOrder(state, human)) {
    return { ok: false, reason: 'Grow the requested fruit groves to fulfill this villager order.' };
  }

  const order = state.farmStand.currentOrder;
  const prevTier = getFarmStandTier(state.farmStand.completedOrders);
  human.bucks += order.rewardBucks;
  state.farmStand.completedOrders += 1;
  state.farmStand.stars += 1;
  state.farmStand.deliveredThisRound = true;
  state.farmStand.deliveryReward = order.rewardBucks;
  const nextTier = getFarmStandTier(state.farmStand.completedOrders);
  const upgraded = nextTier.tier > prevTier.tier ? nextTier : null;

  const itemsText = order.items.map((it) => `${it.count} ${FRUIT_BY_ID[it.fruitId].name}`).join(' + ');
  addLog(
    state,
    `🧺 Farm Stand: Delivered ${itemsText} to ${order.customerName} (+$${order.rewardBucks}${upgraded ? ` · Upgraded to ${upgraded.name}!` : ''}).`,
  );

  state.farmStand.currentOrder = generateFarmStandOrder(state, state.farmStand.completedOrders + 1);
  return {
    ok: true,
    order,
    rewardBucks: order.rewardBucks,
    upgraded,
    nextOrder: state.farmStand.currentOrder,
  };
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
    roundStartBucks: 10,
    actionCost: 0,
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
    lastOutcome: null,
    roundHistory: [],
    winnerId: null,
    winnerIds: [],
    tiebreakNote: '',
    nextCardSeq: orchardDeck.length + 1,
    log: [],
    stats: { stormsSurvived: 0, insurancePayouts: 0, insurancePremiums: 0, tradesDone: 0 },
    farmStand: null,
    _rng: rng,
  };

  refillNursery(state);
  ensureProductiveOpeningNursery(state);
  if (state.targets.endless) {
    state.farmStand = initFarmStand(state);
  }

  const goalDesc = state.targets.endless
    ? 'Endless Valley — grow forever, serve villagers at your Roadside Farm Stand, and celebrate 10-round Valley Fairs!'
    : `Goal: ${state.targets.groves} groves & $${state.targets.bucks}.`;
  addLog(state, `Welcome to Oh! My Orchard! You are ${CHAR_BY_ID[humanCharId].name}. ${goalDesc}`);
  return state;
}

function addLog(state, text) {
  state.log.unshift({ round: state.round, text });
  if (state.log.length > 50) state.log.length = 50;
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

/**
 * Prevents triple-identical dead markets (OMO-12) while keeping doubles for scarcity
 * and preserving exact deck card counts.
 */
function diversifyTripleNursery(state) {
  if (state.mode !== 'living' || state.nursery.length < 3) return;
  const f0 = state.nursery[0].fruitId;
  if (state.nursery[1].fruitId === f0 && state.nursery[2].fruitId === f0) {
    const swapIdx = state.orchardDeck.findIndex((c) => c.fruitId !== f0);
    if (swapIdx >= 0) {
      const displaced = state.nursery[2];
      state.nursery[2] = state.orchardDeck[swapIdx];
      state.orchardDeck[swapIdx] = displaced;
    }
  }
}

/**
 * Guarantees Round 1 Living Orchard opening always offers at least 1 income-producing (>= $1) sapling
 * for the human player (OMO-008 / RT-10), preserving deck counts.
 */
function ensureProductiveOpeningNursery(state) {
  if (state.mode !== 'living' || state.round !== 1 || !state.players?.[0] || state.nursery.length === 0) return;
  const humanCharId = state.players[0].charId;
  const allDuds = state.nursery.every((c) => yieldForFruit(humanCharId, c.fruitId) === 0);
  if (allDuds) {
    const swapIdx = state.orchardDeck.findIndex((c) => yieldForFruit(humanCharId, c.fruitId) >= 1);
    if (swapIdx >= 0) {
      const displaced = state.nursery[state.nursery.length - 1];
      state.nursery[state.nursery.length - 1] = state.orchardDeck[swapIdx];
      state.orchardDeck[swapIdx] = displaced;
    }
  }
}

export function refillNursery(state) {
  while (state.nursery.length < 3) {
    const card = drawOrchardCard(state);
    if (!card) break;
    state.nursery.push(card);
  }
  diversifyTripleNursery(state);
}

// The next cycle must be predictable before intervening actions and dice consume
// random numbers. The completed discard order is already known and survives saves.
function nextEndlessDeck(state) {
  const cycle = state.eventDiscard.concat(state.eventDeck.slice().reverse());
  const seed = cycle.reduce((n, card) => Math.imul(n, 31) + card.num, state.seed);
  return shuffle(cycle, makeRng(seed));
}

export function drawEventCard(state) {
  if (state.eventDeck.length === 0) {
    if (state.targets.endless && state.mode === 'living') {
      state.eventDeck = nextEndlessDeck(state);
      // Preserve the original Fisher-Yates draw count for subsequent dice and AI.
      for (let i = 1; i < state.eventDeck.length; i++) state._rng();
    } else {
      state.eventDeck = shuffle(state.eventDiscard, state._rng);
    }
    state.eventDiscard = [];
  }
  const ev = state.eventDeck.pop();
  state.eventDiscard.push(ev);
  return ev;
}

export function getForecast(state, viewer = state.players?.[0]) {
  if (state.mode === 'classic') return [];
  const count = viewer?.structures?.includes('weather-vane') ? 3 : 2;
  const out = state.eventDeck.slice(-count).reverse();
  if (state.targets.endless && out.length < count) {
    out.push(...nextEndlessDeck(state).slice(out.length - count).reverse());
  }
  return out;
}

/** The risk strip, trades and AI all see the same resolving event. */
export function getResolvingForecastEvent(state, viewer) {
  if (!state || state.mode === 'classic') return null;
  return state.eventDeck.at(-1) ?? getForecast(state, viewer)[0] ?? null;
}

function fruitWithArticle(name) {
  return (/^[aeiou]/i.test(name) ? 'an ' : 'a ') + name;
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

  player.roundStartBucks = player.bucks;
  player.actionCost = 0;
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
    player.actionCost = costs.nursery;
    player.groves.push({ ...card, slot: assignPlotSlot(player), plantedRound: state.round });
    refillNursery(state);
    const fName = FRUIT_BY_ID[card.fruitId].name;
    player.lastAction = `Planted ${fName} grove (-$${costs.nursery})`;
    addLog(state, `${player.name} planted ${fruitWithArticle(fName)} grove from the nursery (-$${costs.nursery}).`);
  } else if (action.type === 'buy_mystery') {
    const cost = costs.mystery;
    if (player.bucks < cost) throw new Error(`Need $${cost} for Mystery Sapling`);
    const card = drawOrchardCard(state);
    if (!card) throw new Error('Orchard deck is empty');
    player.bucks -= cost;
    player.actionCost = cost;
    player.groves.push({ ...card, slot: assignPlotSlot(player), plantedRound: state.round });
    const fName = FRUIT_BY_ID[card.fruitId].name;
    player.lastAction = `Mystery planted ${fName} (-$${cost})`;
    addLog(state, `${player.name} drew ${fruitWithArticle(fName)} grove (-$${cost}).`);
  } else if (action.type === 'buy_structure') {
    const s = STRUCTURE_BY_ID[action.structureId];
    if (!s) throw new Error(`Unknown structure: ${action.structureId}`);
    if (!player.structures) player.structures = [];
    if (player.structures.includes(s.id)) throw new Error(`${s.name} is already built`);
    if (player.bucks < s.cost) throw new Error(`Need $${s.cost} to build ${s.name}`);
    player.bucks -= s.cost;
    player.actionCost = s.cost;
    player.structures.push(s.id);
    player.lastAction = `Built ${s.icon} ${s.name} (-$${s.cost})`;
    addLog(state, `${player.name} built ${s.icon} ${s.name} (-$${s.cost})!`);
  } else if (action.type === 'buy_insurance') {
    if (player.bucks < 5) throw new Error('Need $5 to buy Insurance');
    player.bucks -= 5;
    player.actionCost = 5;
    player.insured = true;
    if (player.isHuman) state.stats.insurancePremiums = (state.stats.insurancePremiums || 0) + 5;
    player.lastAction = 'Insured all groves (-$5)';
    addLog(state, `${player.name} bought Orchard Insurance for Round ${state.round} (-$5 premium).`);
  } else if (action.type === 'extra_work') {
    player.extraWork = true;
    player.lastAction = 'Taking Extra Work (+$5 at harvest)';
    addLog(state, `${player.name} took Extra Work (+$5 at harvest).`);
  } else {
    throw new Error(`Unknown action type: ${action.type}`);
  }

  player.actedThisRound = true;
}

/**
 * Evaluates a trade offer using effective yields (including Cider Press) AND current-round forecast exposure.
 * Returns detailed payoff & exposure deltas for both farmers plus clear acceptance/rejection reasons.
 */
export function evaluateTradeOffer(state, fromPlayer, toPlayer, giveGroveId, wantGroveId) {
  const give = fromPlayer.groves.find((g) => g.id === giveGroveId);
  const want = toPlayer.groves.find((g) => g.id === wantGroveId);
  if (!give || !want) return { ok: false, reason: 'Selected grove not found.' };

  const giveFruit = FRUIT_BY_ID[give.fruitId];
  const wantFruit = FRUIT_BY_ID[want.fruitId];
  const humanGiveYield = effectiveYieldForFruit(fromPlayer, give.fruitId);
  const humanWantYield = effectiveYieldForFruit(fromPlayer, want.fruitId);
  const humanDelta = humanWantYield - humanGiveYield;

  const aiGain = effectiveYieldForFruit(toPlayer, give.fruitId);
  const aiLoss = effectiveYieldForFruit(toPlayer, want.fruitId);
  const aiDelta = aiGain - aiLoss;

  // Compute exposure change against the current-round forecast (in Living mode)
  const resolvingEv = state.mode === 'living' ? getResolvingForecastEvent(state, toPlayer) : null;
  let humanRiskDelta = 0;
  let aiRiskDelta = 0;
  if (resolvingEv && resolvingEv.kind === 'disaster') {
    // exposed groves before and after the swap; a Scarecrow shields one, as in getEventExposure (#8 read, point 3)
    const fRisk = resolvingEv.fruit;
    const exposed = (p, n) => Math.max(0, n - ((p.structures || []).includes('scarecrow') ? 1 : 0));
    const count = (p) => p.groves.filter((g) => g.fruitId === fRisk).length;
    const move = (give.fruitId === fRisk ? -1 : 0) + (want.fruitId === fRisk ? 1 : 0); // the human's change in fRisk groves
    humanRiskDelta = exposed(fromPlayer, count(fromPlayer) + move) - exposed(fromPlayer, count(fromPlayer));
    aiRiskDelta = exposed(toPlayer, count(toPlayer) - move) - exposed(toPlayer, count(toPlayer));
  }

  const metrics = {
    giveFruitId: give.fruitId,
    wantFruitId: want.fruitId,
    giveName: giveFruit.name,
    wantName: wantFruit.name,
    humanGiveYield,
    humanWantYield,
    humanDelta,
    aiGain,
    aiLoss,
    aiDelta,
    humanRiskDelta,
    aiRiskDelta,
  };

  if (give.fruitId === want.fruitId) {
    return { ok: false, ...metrics, reason: `Both groves are ${giveFruit.name} — pick two different fruits to swap.` };
  }

  const ch = CHAR_BY_ID[toPlayer.charId];
  const aiFavName = FRUIT_BY_ID[ch.favoriteFruit].name;

  // 1. AI gains recurring income (and doesn't walk into a huge storm trap unless upgrading a dud to favorite)
  if (aiDelta > 0) {
    return {
      ok: true,
      ...metrics,
      acceptReason: `${toPlayer.name} gains +$${aiDelta}/rd (${wantFruit.name} $${aiLoss} → ${giveFruit.name} $${aiGain}).`,
      quip: ch.quips.tradeAccept,
    };
  }

  // 2. Equal income swap that reduces AI's immediate storm exposure
  if (aiDelta === 0 && aiRiskDelta < 0) {
    return {
      ok: true,
      ...metrics,
      acceptReason: `${toPlayer.name} keeps $${aiGain}/rd and dodges ${resolvingEv.name} risk!`,
      quip: `Smart hedge — trading ${wantFruit.name} for ${giveFruit.name} before ${resolvingEv.name} makes sense!`,
    };
  }

  // 3. Trader Fox accepts equal non-dud swaps unless it adds immediate storm risk
  if (aiDelta === 0 && aiGain >= 1 && toPlayer.charId === 'trader-fox' && aiRiskDelta <= 0) {
    return {
      ok: true,
      ...metrics,
      acceptReason: `Trader Fox loves equal deals ($${aiLoss} → $${aiGain}/rd).`,
      quip: ch.quips.tradeAccept,
    };
  }

  // Clear, truthful refusal explanation
  let reason;
  if (aiDelta < 0) {
    reason = `${toPlayer.name} would lose $${Math.abs(aiDelta)}/rd (${wantFruit.name} is $${aiLoss}/rd for them vs ${giveFruit.name} at $${aiGain}/rd). Offer ${aiFavName} or a higher-value fruit!`;
  } else if (aiRiskDelta > 0) {
    reason = `${toPlayer.name} won't take ${giveFruit.name} at equal pay ($${aiGain}/rd) while ${resolvingEv.name} is forecast this round.`;
  } else {
    reason = `${toPlayer.name} gains $0/rd from swapping ${wantFruit.name} ($${aiLoss}) for ${giveFruit.name} ($${aiGain}). Offer ${aiFavName} (their favorite) or reduce their storm risk!`;
  }
  return { ok: false, ...metrics, reason };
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
  return { ...verdict, ok: true, giveName, wantName };
}

/**
 * AI action selector.
 * In Living Orchard, insurance is ONLY considered if the resolving current-round event
 * is a disaster AND the AI has >=1 exposed matching grove after Scarecrow protection (OMO-05 / OMO-009).
 * In Classic Mode (blind events), AI never peeks at eventDeck.
 */
export function chooseAiAction(state, ai) {
  const isRound1 = state.round === 1;
  const style = CHAR_BY_ID[ai.charId].aiStyle;

  if (!isRound1 && ai.bucks >= 5) {
    if (state.mode === 'living') {
      const resolvingEv = getResolvingForecastEvent(state, ai);
      if (resolvingEv && resolvingEv.kind === 'disaster') {
        const exposure = getEventExposure(state, ai, resolvingEv);
        if (exposure.exposedCount > 0) {
          const isWinter = exposure.stormUnit >= 6;
          const baseThreshold = style === 'cautious' ? 1 : style === 'bold' ? 3 : 2;
          const threshold = isWinter && baseThreshold > 1 ? baseThreshold - 1 : baseThreshold;
          if (exposure.exposedCount >= threshold && state._rng() < 0.78) {
            return { type: 'buy_insurance' };
          }
        }
      } else if (!resolvingEv && ai.groves.length >= 3 && style === 'cautious') {
        // Reshuffle turn with no visible forecast: cautious AI may hedge if heavily concentrated
        const counts = new Map();
        for (const g of ai.groves) counts.set(g.fruitId, (counts.get(g.fruitId) || 0) + 1);
        const maxStack = Math.max(0, ...counts.values()) - ((ai.structures || []).includes('scarecrow') ? 1 : 0);
        if (maxStack >= 2 && state._rng() < 0.35) {
          return { type: 'buy_insurance' };
        }
      }
    } else {
      // Classic blind mode: evaluate concentration strictly from own visible groves (no peeking!)
      const counts = new Map();
      for (const g of ai.groves) counts.set(g.fruitId, (counts.get(g.fruitId) || 0) + 1);
      const maxStack = Math.max(0, ...counts.values()) - ((ai.structures || []).includes('scarecrow') ? 1 : 0);
      const threshold = style === 'cautious' ? 2 : style === 'bold' ? 4 : 3;
      const prob = style === 'cautious' ? 0.3 : 0.14;
      if (maxStack >= threshold && state._rng() < prob) {
        return { type: 'buy_insurance' };
      }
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
      const y = effectiveYieldForFruit(ai, card.fruitId);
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
 * Formats an itemized settlement receipt into a concise, verifiable equation string.
 */
export function formatReceiptLine(r) {
  if (!r) return '';
  const parts = [`Start $${r.startBucks}`];
  if (r.actionCost > 0) {
    parts.push(`− $${r.actionCost} action`);
  }
  if (r.eventDelta > 0) {
    const label = r.insured && r.lostCount > 0
      ? `insurance (${r.lostCount}×$${r.stormUnit})`
      : r.eventId === 'riches'
        ? 'windfall'
        : 'vane dodge';
    parts.push(`+ $${r.eventDelta} ${label}`);
  } else if (r.eventDelta < 0) {
    const capNote = r.cashCapped ? ` (capped from $${r.nominalPenalty})` : '';
    parts.push(`− $${Math.abs(r.eventDelta)} storm${capNote}`);
  }
  if (r.ordinaryOrchard > 0 || r.sunnyBonus > 0) {
    if (r.sunnyBonus > 0) {
      const pressNote = r.ciderBonus > 0 ? ` [${r.baseHarvest} base + ${r.ciderBonus} Press]` : '';
      parts.push(`+ $${r.ordinaryOrchard + r.sunnyBonus} Sunny 2× ($${r.ordinaryOrchard}${pressNote}×2)`);
    } else {
      const pressNote = r.ciderBonus > 0 ? ` (${r.baseHarvest} base + ${r.ciderBonus} Press)` : '';
      parts.push(`+ $${r.ordinaryOrchard} harvest${pressNote}`);
    }
  }
  if (r.summerBonus > 0) parts.push(`+ $${r.summerBonus} Summer`);
  if (r.autumnBonus > 0) parts.push(`+ $${r.autumnBonus} Autumn`);
  if (r.workPay > 0) parts.push(`+ $${r.workPay} Extra Work`);
  return `${parts.join(' ')} = $${r.bucksAfter}`;
}

function compareOrchards(a, b) {
  return b.bucks - a.bucks ||
    b.groves.length - a.groves.length ||
    (b.structures?.length || 0) - (a.structures?.length || 0);
}

function matchFinish({ players, targets }) {
  const qualified = players.filter(p => p.groves.length >= targets.groves && p.bucks >= targets.bucks)
    .sort(compareOrchards);
  const coWinners = qualified.filter(p => compareOrchards(p, qualified[0]) === 0);
  return { qualified, coWinners };
}

/**
 * Computes unambiguous standings for game-over and leaderboard displays (OMO-09 / OMO-004).
 * Actual winner(s) ALWAYS rank #1, never displaced by a non-qualifying cash leader.
 */
export function getMatchStandings(state) {
  if (!state) return [];
  const winnerSet = new Set(state.winnerIds?.length ? state.winnerIds : state.winnerId ? [state.winnerId] : []);
  const targets = state.targets;
  const rows = state.players.map((p) => {
    const qualified = !targets.endless && p.groves.length >= targets.groves && p.bucks >= targets.bucks;
    const isWinner = winnerSet.has(p.id);
    return {
      player: p,
      isWinner,
      qualified,
    };
  });

  rows.sort((a, b) => {
    if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
    if (a.qualified !== b.qualified) return a.qualified ? -1 : 1;
    return compareOrchards(a.player, b.player);
  });

  // co-winners share first place; everyone after them ranks by position (#8 third read, point 3)
  return rows.map((r, idx) => ({ ...r, rank: r.isWinner ? 1 : idx + 1 }));
}

export function eventVerdict(result) {
  if (!result.lostCount) return 'safe';
  return result.insured ? 'insured' : 'hit';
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
  const stormUnit = getStormUnit(state);

  for (const p of state.players) {
    const roll = Math.floor(state._rng() * 6) + 1;
    p.lastRoll = roll;
    const bucksBeforeEvent = p.bucks;
    let eventDelta = 0;
    let nominalPenalty = 0;
    let actualPenalty = 0;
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
            note = `Insured! Lost ${toLose.length} ${FRUIT_BY_ID[ev.fruit].name} grove(s)${savedByScarecrow ? ' (1 saved by Scarecrow!)' : ''} → Bank paid +$${eventDelta} (${toLose.length}×$${stormUnit})!`;
          } else {
            nominalPenalty = toLose.length * stormUnit;
            actualPenalty = Math.min(p.bucks, nominalPenalty);
            p.bucks -= actualPenalty;
            eventDelta = -actualPenalty;
            const capNote = actualPenalty < nominalPenalty ? ` (capped from -$${nominalPenalty} at $0 cash)` : '';
            note = `Hit! Lost ${toLose.length} ${FRUIT_BY_ID[ev.fruit].name} grove(s)${savedByScarecrow ? ' (1 saved by Scarecrow!)' : ''} & paid -$${actualPenalty}${capNote}.`;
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

    const receipt = {
      round: state.round,
      seasonId: season.id,
      stormUnit,
      startBucks: Number.isFinite(p.roundStartBucks) ? p.roundStartBucks : bucksBeforeEvent,
      actionCost: p.actionCost || 0,
      actionLabel: p.lastAction,
      bucksBeforeEvent,
      eventId: ev.id,
      eventName: ev.name,
      roll,
      lostCount: lostGroves.length,
      lostFruit: lostGroves.length ? ev.fruit : null,
      savedByScarecrow,
      insured: p.insured,
      nominalPenalty,
      cashCapped: nominalPenalty > 0 && !p.insured && actualPenalty < nominalPenalty,
      eventDelta,
      baseHarvest: harvest.base,
      ciderBonus: harvest.ciderBonus,
      ordinaryOrchard: harvest.ordinaryOrchard,
      sunnyBonus: harvest.sunnyDoubledBonus,
      summerBonus: harvest.summerBonus,
      autumnBonus: harvest.autumnBonus,
      workPay: harvest.workPay,
      harvestTotal: harvest.total,
      totalDelta: eventDelta + harvest.total,
      bucksAfter: p.bucks,
      grovesAfter: p.groves.length,
    };

    results.push({
      playerId: p.id,
      name: p.name,
      charId: p.charId,
      roll,
      insured: p.insured,
      extraWork: p.extraWork,
      lostCount: lostGroves.length,
      lostFruit: lostGroves.length ? ev.fruit : null,
      savedByScarecrow,
      eventDelta,
      orchardPay: harvest.orchardPay,
      workPay: harvest.workPay,
      totalDelta: eventDelta + harvest.total,
      bucksAfter: p.bucks,
      grovesAfter: p.groves.length,
      note,
      receipt,
      receiptLine: formatReceiptLine(receipt),
    });
  }

  const humanRes = results[0];
  addLog(
    state,
    `Round ${state.round} Event: ${ev.icon} ${ev.name}${ev.num ? ` (#${ev.num})` : ''} — You rolled ${humanRes.roll}: ${humanRes.receiptLine}.`,
  );

  // Check Top Orchard winner (skipped in Endless mode, where 10-round Valley Fairs celebrate progress)
  let milestone = null;
  state.tiebreakNote = '';
  state.winnerIds = [];

  if (state.targets.endless) {
    if (state.round % 10 === 0) {
      const leader = state.players.slice().sort((a, b) => b.bucks - a.bucks || b.groves.length - a.groves.length)[0];
      milestone = {
        fairNumber: state.round / 10,
        year: state.round / 10, // preserved for backwards compatibility
        round: state.round,
        leaderName: leader.name,
        leaderBucks: leader.bucks,
        leaderGroves: leader.groves.length,
      };
      addLog(
        state,
        `🌾 10-Round Valley Fair #${milestone.fairNumber} (Round ${state.round})! Valley Leader: ${leader.name} (${leader.groves.length} groves, $${leader.bucks}).`,
      );
    }
    state.phase = 'event';
  } else {
    const { qualified, coWinners } = matchFinish(state);
    if (qualified.length > 0) {
      const top = qualified[0];
      state.winnerId = top.id;
      state.winnerIds = coWinners.map((p) => p.id);
      if (qualified.length > 1) {
        const runner = qualified[1];
        if (coWinners.length > 1) {
          state.tiebreakNote = `Simultaneous finish tie! ${coWinners.map((p) => p.name).join(' & ')} matched on $${top.bucks} and ${top.groves.length} groves — shared Valley Crown!`;
        } else if (top.bucks > runner.bucks) {
          state.tiebreakNote = `Simultaneous finish (${qualified.length} qualifiers): ${top.name} wins tiebreak on higher Orchard Bucks ($${top.bucks} vs $${runner.bucks}).`;
        } else if (top.groves.length > runner.groves.length) {
          state.tiebreakNote = `Simultaneous finish (${qualified.length} qualifiers): tied at $${top.bucks}, so ${top.name} wins tiebreak on more groves (${top.groves.length} vs ${runner.groves.length}).`;
        } else {
          state.tiebreakNote = `Simultaneous finish (${qualified.length} qualifiers): tied on Bucks & Groves, so ${top.name} wins on more built structures.`;
        }
      }
      state.phase = 'gameover';
      addLog(
        state,
        `🏆 ${top.name} wins Top Orchard with ${top.groves.length} groves and $${top.bucks}!${state.tiebreakNote ? ` ${state.tiebreakNote}` : ''}`,
      );
    } else {
      state.phase = 'event';
    }
  }

  const outcome = {
    round: state.round,
    event: ev,
    results,
    winnerId: state.winnerId,
    winnerIds: state.winnerIds,
    tiebreakNote: state.tiebreakNote,
    milestone,
  };
  // The detailed receipt starts at the main action. The short one also itemizes a prior stand sale.
  const previous = state.lastOutcome?.results?.[0]?.bucksAfter;
  const start = Number.isFinite(previous) ? previous : state.round === 1 ? 10 : humanRes.receipt.startBucks;
  if (state.farmStand?.deliveredThisRound) {
    // Pre-rc11 snapshots have only the previous settled balance.
    humanRes.receipt.standPay = state.farmStand.deliveryReward || Math.max(0, humanRes.receipt.startBucks - start);
  }
  state.roundHistory.push({
    round: state.round,
    status: ev.kind === 'boom' ? 'none' : eventVerdict(humanRes),
    delta: humanRes.bucksAfter - start,
  });
  if (state.roundHistory.length > 8) state.roundHistory.shift();
  state.lastOutcome = outcome;
  return outcome;
}

/** Converts a finished match into Endless Valley so players can keep growing their orchard! */
export function continueEndless(state) {
  state.pace = 'endless';
  state.targets = { groves: Infinity, bucks: Infinity, endless: true };
  state.winnerId = null;
  state.winnerIds = [];
  state.tiebreakNote = '';
  state.phase = 'event';
  if (!state.farmStand) {
    state.farmStand = initFarmStand(state);
  }
  addLog(state, '🌾 Continuing in Endless Valley mode — Roadside Farm Stand is now open by the fence!');
  return advanceToNextRound(state);
}

/** Pure JSON-safe snapshot of game state for localStorage Save/Resume. */
export function serializeState(state) {
  const { _rng, ...rest } = state;
  return {
    ...rest,
    rngState: _rng?.getState?.(),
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
  const phase = snap.phase;
  if (!['action', 'event', 'gameover'].includes(phase)) return null;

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
      roundStartBucks: Number.isFinite(Number(p.roundStartBucks)) ? Math.floor(Number(p.roundStartBucks)) : Math.floor(bucks),
      actionCost: Number.isFinite(Number(p.actionCost)) ? Math.max(0, Math.floor(Number(p.actionCost))) : 0,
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
  const rng = Number.isInteger(snap.rngState) && snap.rngState >= 0 && snap.rngState <= 0xffffffff
    ? rngFromState(snap.rngState)
    : makeRng((seed ^ (round * 2654435761)) >>> 0);
  const eventDeck = validEvents(snap.eventDeck);
  const eventDiscard = validEvents(snap.eventDiscard);
  const finalEventDeck = eventDeck.length + eventDiscard.length > 0 ? eventDeck : buildEventDeck(rng);

  let farmStand = null;
  if (endless) {
    const fs = snap.farmStand;
    if (fs && typeof fs === 'object' && fs.currentOrder && Array.isArray(fs.currentOrder.items)) {
      const validItems = fs.currentOrder.items
        .filter((it) => it && typeof it.fruitId === 'string' && Object.hasOwn(FRUIT_BY_ID, it.fruitId) && Number(it.count) >= 1)
        .map((it) => ({ fruitId: it.fruitId, count: Math.min(20, Math.floor(Number(it.count))) }));
      if (validItems.length > 0) {
        const completed = Math.max(0, Math.floor(Number(fs.completedOrders) || 0));
        farmStand = {
          completedOrders: completed,
          stars: Math.max(completed, Math.floor(Number(fs.stars) || 0)),
          deliveredThisRound: Boolean(fs.deliveredThisRound),
          deliveryReward: Number.isSafeInteger(fs.deliveryReward) ? fs.deliveryReward : 0,
          currentOrder: {
            id: typeof fs.currentOrder.id === 'string' ? fs.currentOrder.id : `order-${completed + 1}`,
            seq: Math.max(1, Math.floor(Number(fs.currentOrder.seq) || completed + 1)),
            customerId: typeof fs.currentOrder.customerId === 'string' ? fs.currentOrder.customerId : 'baker',
            customerName: typeof fs.currentOrder.customerName === 'string' ? fs.currentOrder.customerName.slice(0, 48) : 'Baker Barnaby',
            customerIcon: typeof fs.currentOrder.customerIcon === 'string' ? fs.currentOrder.customerIcon.slice(0, 8) : '🥐',
            blurb: typeof fs.currentOrder.blurb === 'string' ? fs.currentOrder.blurb.slice(0, 120) : 'Fresh harvest order.',
            items: validItems,
            rewardBucks: Math.max(5, Math.min(200, Math.floor(Number(fs.currentOrder.rewardBucks) || 14))),
          },
        };
      }
    }
  }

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
    roundHistory: Array.isArray(snap.roundHistory)
      ? snap.roundHistory.slice(-8).filter(r => Number.isInteger(r?.round) && r.round > 0 && r.round <= round
          && ['hit', 'safe', 'insured', 'none'].includes(r.status) && Number.isFinite(r.delta))
      : [],
    lastOutcome: snap.lastOutcome && typeof snap.lastOutcome === 'object' ? snap.lastOutcome : null,
    winnerId: null,
    winnerIds: [],
    tiebreakNote: typeof snap.tiebreakNote === 'string' ? snap.tiebreakNote.slice(0, 220) : '',
    nextCardSeq: Number.isInteger(snap.nextCardSeq) && snap.nextCardSeq > 0 ? snap.nextCardSeq : 500,
    log: Array.isArray(snap.log)
      ? snap.log
          .filter((e) => e && typeof e === 'object' && typeof e.text === 'string')
          .slice(0, 50)
          .map((e) => ({ round: Number.isInteger(e.round) ? e.round : round, text: e.text.slice(0, 280) }))
      : [],
    stats: {
      stormsSurvived: Math.max(0, Math.floor(Number(snap.stats?.stormsSurvived) || 0)),
      insurancePayouts: Math.max(0, Math.floor(Number(snap.stats?.insurancePayouts) || 0)),
      insurancePremiums: Math.max(0, Math.floor(Number(snap.stats?.insurancePremiums) || 0)),
      tradesDone: Math.max(0, Math.floor(Number(snap.stats?.tradesDone) || 0)),
    },
    farmStand,
    _rng: rng,
  };
  if (phase === 'gameover') {
    // Recompute winners from validated players instead of trusting saved IDs.
    const { coWinners } = matchFinish(restored);
    if (!coWinners.length) return null;
    restored.winnerIds = coWinners.map(p => p.id);
    restored.winnerId = restored.winnerIds[0];
  }
  if (endless && !restored.farmStand) {
    restored.farmStand = initFarmStand(restored);
  }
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
    p.actionCost = 0;
    p.roundStartBucks = p.bucks;
    p.lastRoll = null;
  }
  if (state.farmStand) {
    state.farmStand.deliveredThisRound = false;
    state.farmStand.deliveryReward = 0;
  }
  state.round += 1;
  state.currentEvent = null;
  state.phase = 'action';
  refillNursery(state);
  return state;
}
