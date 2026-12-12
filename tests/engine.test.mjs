import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTERS,
  FRUITS,
  yieldForFruit,
  effectiveYieldForFruit,
  calcHarvestIncome,
  getStormUnit,
  formatEventDescription,
  getEventExposure,
  getOrchardSummary,
  getMatchStandings,
  evaluateTradeOffer,
  chooseAiAction,
  canFulfillStandOrder,
  fulfillStandOrder,
  getFarmStandTier,
  createGame,
  applyPlayerAction,
  executeTrade,
  resolveRound,
  advanceToNextRound,
  continueEndless,
  serializeState,
  deserializeState,
  getCalendarSeason,
  getSaplingCosts,
  getForecast,
  getResolvingForecastEvent,
  drawEventCard,
} from '../engine.js';
import {
  PLAYER_EMOJIS,
  generateRoundBanter,
  generateTradeBanter,
  generateEmojiReply,
} from '../banter.js';
import {
  TROPHY_DEFS,
  evaluateTrophies,
  loadUnlockedTrophies,
} from '../trophies.js';

test('6-way character x fruit economic wheel matches OMO manual exact math', () => {
  assert.equal(CHARACTERS.length, 6);
  assert.equal(FRUITS.length, 6);
  // Every character has exactly one $2 favorite, one $0 dud, and four $1 neutrals
  for (const ch of CHARACTERS) {
    const yields = FRUITS.map((f) => yieldForFruit(ch.id, f.id));
    assert.equal(yields.filter((y) => y === 2).length, 1, `${ch.id} favorite count`);
    assert.equal(yields.filter((y) => y === 0).length, 1, `${ch.id} dud count`);
    assert.equal(yields.filter((y) => y === 1).length, 4, `${ch.id} neutral count`);
  }
  // Exact manual example: Wise Owl with 3 Olive ($2), 1 Apple ($1), 1 Pear ($0) = $7
  const wiseOwl = {
    charId: 'wise-owl',
    extraWork: false,
    groves: [
      { fruitId: 'olive' }, { fruitId: 'olive' }, { fruitId: 'olive' },
      { fruitId: 'apple' },
      { fruitId: 'pear' },
    ],
  };
  assert.equal(calcHarvestIncome(wiseOwl).total, 7);
  assert.equal(calcHarvestIncome({ ...wiseOwl, extraWork: true }).total, 12);
  assert.equal(calcHarvestIncome(wiseOwl, { doubleHarvest: true }).total, 14);
});

test('seeded game setup is deterministic and enforces Round 1 orchard purchase', () => {
  const g1 = createGame({ humanCharId: 'early-bird', playerCount: 4, seed: 42 });
  const g2 = createGame({ humanCharId: 'early-bird', playerCount: 4, seed: 42 });
  assert.deepEqual(
    g1.nursery.map((c) => c.fruitId),
    g2.nursery.map((c) => c.fruitId),
  );
  assert.equal(g1.players[0].bucks, 10);
  assert.equal(getForecast(g1).length, 2);

  // Round 1 forbids insurance or extra work
  assert.throws(() => applyPlayerAction(g1, g1.players[0], { type: 'buy_insurance' }), /Round 1/);
  applyPlayerAction(g1, g1.players[0], { type: 'buy_nursery', nurseryIndex: 0 });
  assert.equal(g1.players[0].groves.length, 1);
  assert.equal(g1.players[0].bucks, 5);
});

test('insured disaster pays +$5 per lost grove while uninsured pays -$5', () => {
  const g = createGame({ humanCharId: 'trader-fox', playerCount: 2, seed: 99 });
  const human = g.players[0];
  const ai = g.players[1];

  // Put both in Round 2 with 2 Cherry groves each; human insured, AI uninsured
  g.round = 2;
  human.bucks = 20;
  ai.bucks = 20;
  human.groves = [{ id: 'c1', fruitId: 'cherry', slot: 0 }, { id: 'c2', fruitId: 'cherry', slot: 1 }];
  ai.groves = [{ id: 'c3', fruitId: 'cherry', slot: 0 }, { id: 'c4', fruitId: 'cherry', slot: 1 }];

  // Force top event to Lightning (#3 Cherry) and deterministic roll = 3 for both
  g.eventDeck.push({ id: 'lightning', kind: 'disaster', num: 3, fruit: 'cherry', name: 'Lightning!', icon: '⚡' });
  g._rng = () => 0.4; // floor(0.4 * 6) + 1 = 3

  applyPlayerAction(g, human, { type: 'buy_insurance' }); // bucks -> 15
  applyPlayerAction(g, ai, { type: 'extra_work' });       // bucks -> 20, +$5 at harvest
  const res = resolveRound(g);

  assert.equal(res.event.id, 'lightning');
  assert.equal(human.groves.length, 0);
  assert.equal(ai.groves.length, 0);
  // Human: 15 + 10 (insurance payout for 2 groves) + 0 harvest = 25
  assert.equal(human.bucks, 25);
  // AI: 20 - 10 (penalty for 2 groves) + 5 (extra work) = 15
  assert.equal(ai.bucks, 15);
});

test('win-win trade swaps groves and respects one-trade-per-round cap', () => {
  const g = createGame({ humanCharId: 'early-bird', playerCount: 2, seed: 7 });
  const human = g.players[0]; // Early Bird: likes Apple, dislikes Orange
  const ai = g.players[1];
  ai.charId = 'banker-cat';   // Banker Cat: likes Orange, dislikes Olive
  ai.name = 'Banker Cat';

  human.groves = [{ id: 'g1', fruitId: 'orange', slot: 0 }]; // dud for Early Bird, favorite for Banker Cat!
  ai.groves = [{ id: 'g2', fruitId: 'apple', slot: 0 }];     // favorite for Early Bird, neutral for Banker Cat!

  const res = executeTrade(g, human, ai, 'g1', 'g2');
  assert.equal(res.ok, true);
  assert.equal(human.groves[0].fruitId, 'apple');
  assert.equal(ai.groves[0].fruitId, 'orange');
  assert.throws(() => executeTrade(g, human, ai, 'g2', 'g1'), /Already traded/);
});

test('full multi-round simulation completes cleanly to a winner', () => {
  const g = createGame({ humanCharId: 'banker-cat', playerCount: 4, pace: 'sprint', seed: 12345 });
  for (let r = 0; r < 60 && g.phase !== 'gameover'; r++) {
    resolveRound(g);
    if (g.phase === 'event') advanceToNextRound(g);
  }
  assert.equal(g.phase, 'gameover');
  assert.ok(g.winnerId);
  const winner = g.players.find((p) => p.id === g.winnerId);
  assert.ok(winner.groves.length >= g.targets.groves);
  assert.ok(winner.bucks >= g.targets.bucks);
});

test('Grand Orchard and Endless Valley modes support long sessions and 10-round milestones', () => {
  const grand = createGame({ humanCharId: 'wise-owl', playerCount: 4, pace: 'grand', seed: 2027 });
  assert.equal(grand.targets.groves, 15);
  assert.equal(grand.targets.bucks, 180);
  assert.equal(grand.orchardDeck.length + grand.nursery.length, 84);

  const endless = createGame({ humanCharId: 'worker-bee', playerCount: 4, pace: 'endless', seed: 2028 });
  assert.equal(endless.targets.endless, true);
  let sawMilestone = false;
  for (let r = 0; r < 12; r++) {
    const out = resolveRound(endless);
    if (out.milestone) {
      sawMilestone = true;
      assert.equal(out.milestone.year, 1);
    }
    assert.equal(endless.phase, 'event');
    advanceToNextRound(endless);
  }
  assert.equal(sawMilestone, true);
  assert.equal(endless.winnerId, null);

  // Converting a finished sprint match into Endless Valley resumes cleanly
  const sprint = createGame({ humanCharId: 'banker-cat', playerCount: 4, pace: 'sprint', seed: 12345 });
  for (let r = 0; r < 60 && sprint.phase !== 'gameover'; r++) {
    resolveRound(sprint);
    if (sprint.phase === 'event') advanceToNextRound(sprint);
  }
  assert.equal(sprint.phase, 'gameover');
  continueEndless(sprint);
  assert.equal(sprint.phase, 'action');
  assert.equal(sprint.targets.endless, true);
  assert.equal(sprint.winnerId, null);
});

test('valley banter and emoji reactions produce wholesome back-and-forth and trade hints', () => {
  assert.equal(PLAYER_EMOJIS.length, 8);
  const g = createGame({ humanCharId: 'early-bird', playerCount: 4, pace: 'sprint', seed: 77 });
  const outcome = resolveRound(g);
  const lines = generateRoundBanter(g, outcome);
  assert.ok(lines.length >= 1 && lines.length <= 2);
  assert.ok(lines[0].text.length > 5);

  // Give human an Orange (Banker Cat's favorite) and test Trade emoji match
  const cat = g.players.find((p) => p.charId === 'banker-cat') || g.players[1];
  cat.charId = 'banker-cat';
  cat.name = 'Banker Cat';
  cat.groves = [{ id: 't1', fruitId: 'apple', slot: 0 }];
  g.players[0].groves = [{ id: 'h1', fruitId: 'orange', slot: 0 }];
  const reply = generateEmojiReply(g, 'trade');
  assert.ok(reply && reply.text.includes('Orange'));
});

test('3 cozy orchard structures, 4 rolling calendar seasons, trophies, and save/resume roundtrip', () => {
  // 4 calendar seasons cycle every 3 rounds
  assert.equal(getCalendarSeason(1).id, 'spring');
  assert.equal(getCalendarSeason(4).id, 'summer');
  assert.equal(getCalendarSeason(7).id, 'autumn');
  assert.equal(getCalendarSeason(10).id, 'winter');
  assert.equal(getCalendarSeason(13).year, 2);
  assert.equal(getCalendarSeason(13).id, 'spring');

  const g = createGame({ humanCharId: 'early-bird', playerCount: 2, pace: 'grand', seed: 555 });
  const human = g.players[0];
  g.round = 2; // Spring Round 2+ -> $4 nursery, $3 mystery
  assert.deepEqual(getSaplingCosts(g), { nursery: 4, mystery: 3 });

  // Build Weather Vane -> 3-season forecast
  human.bucks = 100;
  applyPlayerAction(g, human, { type: 'buy_structure', structureId: 'weather-vane' });
  assert.equal(getForecast(g).length, 3);

  // Build Cider Press + Scarecrow -> Cider Press adds +$1/fav, Scarecrow saves 1 grove from Fire
  human.actedThisRound = false;
  applyPlayerAction(g, human, { type: 'buy_structure', structureId: 'cider-press' });
  human.actedThisRound = false;
  applyPlayerAction(g, human, { type: 'buy_structure', structureId: 'scarecrow' });

  human.groves = [{ id: 'a1', fruitId: 'apple', slot: 0 }];
  g.round = 10; // Winter (±$6 storm)
  g.eventDeck.push({ id: 'fire', kind: 'disaster', num: 1, fruit: 'apple', name: 'Orchard Fire', icon: '🔥' });
  g._rng = () => 0.0; // roll = 1 -> hits Fire, but Scarecrow saves the single Apple grove!
  human.actedThisRound = true;
  const out = resolveRound(g);
  assert.equal(out.event.id, 'fire');
  assert.equal(human.groves.length, 1); // Saved by Scarecrow!
  // Harvest on 1 Apple with Cider Press: $2 base + $1 Cider = $3
  assert.equal(out.results[0].orchardPay, 3);

  // Trophies detect First Sprout + Master Architect (3 structures)
  assert.equal(TROPHY_DEFS.length, 8);
  const unlocked = evaluateTrophies(g, new Set());
  assert.ok(unlocked.includes('first-sprout'));
  assert.ok(unlocked.includes('orchard-architect'));

  // Save/Resume roundtrip preserves structures, round, endless targets cleanly
  const restored = deserializeState(serializeState(g));
  assert.equal(restored.round, 10);
  assert.deepEqual(restored.players[0].structures, ['weather-vane', 'cider-press', 'scarecrow']);
});

test('6-player standard mode never crashes on orchard deck exhaustion and rejects corrupt snapshots/trophies', () => {
  const g = createGame({ humanCharId: 'early-bird', playerCount: 6, pace: 'standard', seed: 9001 });
  // Empty both orchardDeck and orchardDiscard and verify draw/resolve still completes cleanly
  g.orchardDeck = [];
  g.orchardDiscard = [];
  for (let r = 0; r < 18 && g.phase !== 'gameover'; r++) {
    resolveRound(g);
    if (g.phase === 'event') advanceToNextRound(g);
  }
  assert.ok(g.round >= 10);

  // Prototype-key confusion blocked in loadUnlockedTrophies
  const fakeStorage = { getItem: () => JSON.stringify(['first-sprout', 'toString', 'constructor', '__proto__']) };
  const loaded = loadUnlockedTrophies(fakeStorage);
  assert.deepEqual([...loaded], ['first-sprout']);

  // Corrupt snapshots rejected cleanly by deserializeState
  assert.equal(deserializeState(null), null);
  assert.equal(deserializeState({ players: [{ charId: 'early-bird', bucks: 10, groves: [] }] }), null);
  assert.equal(deserializeState({ round: 1, phase: 'action', players: [{ charId: '../evil', bucks: 10, groves: [] }, { charId: 'wise-owl', bucks: 10, groves: [] }] }), null);
  assert.equal(deserializeState({ round: 1, phase: 'action', targets: { groves: -1, bucks: 10 }, players: [{ charId: 'early-bird', bucks: 10, groves: [] }, { charId: 'wise-owl', bucks: 10, groves: [] }] }), null);
});

test('RT-03 (OMO-03 & OMO-04 Option A): Cider Press $3 everywhere and Sunny Day doubles full orchard harvest', () => {
  // Fixture 1: 3 favorites ($3 w/ Press) + 3 neutrals ($1) = $12 ordinary -> $24 on Sunny Day
  const cat = {
    charId: 'banker-cat',
    structures: ['cider-press'],
    extraWork: false,
    groves: [
      { fruitId: 'orange' }, { fruitId: 'orange' }, { fruitId: 'orange' },
      { fruitId: 'apple' }, { fruitId: 'cherry' }, { fruitId: 'plum' },
    ],
  };
  assert.equal(effectiveYieldForFruit(cat, 'orange'), 3);
  assert.equal(effectiveYieldForFruit({ charId: 'banker-cat', structures: [] }, 'orange'), 2);
  const ord1 = calcHarvestIncome(cat, { doubleHarvest: false, seasonId: 'spring', isBoom: false });
  assert.equal(ord1.ordinaryOrchard, 12);
  assert.equal(ord1.total, 12);
  const sun1 = calcHarvestIncome(cat, { doubleHarvest: true, seasonId: 'spring', isBoom: true });
  assert.equal(sun1.orchardPay, 24);
  assert.equal(sun1.total, 24);

  // Fixture 2: 6 favorites ($18 w/ Press) + 13 neutrals ($13) + 1 dud ($0) = $31 ordinary -> $62 + $5 Extra Work = $67
  const catBig = {
    charId: 'banker-cat',
    structures: ['cider-press'],
    extraWork: true,
    groves: [
      ...Array.from({ length: 6 }, () => ({ fruitId: 'orange' })),
      ...Array.from({ length: 13 }, () => ({ fruitId: 'apple' })),
      { fruitId: 'olive' },
    ],
  };
  const ord2 = calcHarvestIncome(catBig, { doubleHarvest: false, seasonId: 'spring', isBoom: false });
  assert.equal(ord2.ordinaryOrchard, 31);
  const sun2 = calcHarvestIncome(catBig, { doubleHarvest: true, seasonId: 'spring', isBoom: true });
  assert.equal(sun2.orchardPay, 62);
  assert.equal(sun2.workPay, 5);
  assert.equal(sun2.total, 67);

  // Summer boom adds +$1 per favorite cleanly on top; Autumn adds +$2 flat cleanly on top
  const sunSummer = calcHarvestIncome(cat, { doubleHarvest: true, seasonId: 'summer', isBoom: true });
  assert.equal(sunSummer.summerBonus, 3);
  assert.equal(sunSummer.total, 27);
  const sunAutumn = calcHarvestIncome(cat, { doubleHarvest: true, seasonId: 'autumn', isBoom: true });
  assert.equal(sunAutumn.autumnBonus, 2);
  assert.equal(sunAutumn.total, 26);
});

test('RT-04 & RT-05 (OMO-02 / OMO-003): Winter ±$6 storm description, uninsured cash cap, and insured payout match', () => {
  const g = createGame({ humanCharId: 'early-bird', playerCount: 2, mode: 'living', seed: 404 });
  g.round = 10; // Winter Y1
  assert.equal(getStormUnit(g), 6);
  const fireEv = { id: 'fire', kind: 'disaster', num: 1, fruit: 'apple', name: 'Orchard Fire', icon: '🔥' };
  const desc = formatEventDescription(fireEv, g);
  assert.ok(desc.includes('$6'), `Expected $6 in winter event description, got: ${desc}`);

  const human = g.players[0];
  const ai = g.players[1];
  human.bucks = 10; // Insured: pays $5 premium -> $5 left; loses 3 apples -> +$18 -> $23
  ai.bucks = 10;    // Uninsured: loses 3 apples -> nominal -$18 capped at -$10 -> $0
  human.groves = [
    { id: 'a1', fruitId: 'apple', slot: 0 },
    { id: 'a2', fruitId: 'apple', slot: 1 },
    { id: 'a3', fruitId: 'apple', slot: 2 },
  ];
  ai.groves = [
    { id: 'b1', fruitId: 'apple', slot: 0 },
    { id: 'b2', fruitId: 'apple', slot: 1 },
    { id: 'b3', fruitId: 'apple', slot: 2 },
  ];
  g.eventDeck.push(fireEv);
  g._rng = () => 0.0; // roll 1

  applyPlayerAction(g, human, { type: 'buy_insurance' });
  applyPlayerAction(g, ai, { type: 'extra_work' });
  const out = resolveRound(g);
  assert.equal(out.results[0].eventDelta, 18);
  assert.equal(human.bucks, 23);
  assert.equal(out.results[1].eventDelta, -10);
  assert.equal(out.results[1].receipt.cashCapped, true);
  assert.equal(out.results[1].receipt.nominalPenalty, 18);
  assert.equal(ai.bucks, 5); // 10 - 10 capped + 5 extra work
});

test('RT-06 & RT-07 (OMO-09 / OMO-004): Simultaneous finish tiebreak and loss standings put winner #1', () => {
  // Case A: Cat 6/$67 vs Dog 10/$66 -> Cat wins on higher Bucks
  const g = createGame({ humanCharId: 'banker-cat', playerCount: 3, pace: 'sprint', seed: 606 });
  g.round = 11;
  const [cat, dog, owl] = g.players;
  dog.charId = 'lucky-dog'; dog.name = 'Lucky Dog';
  owl.charId = 'wise-owl'; owl.name = 'Wise Owl';
  cat.groves = Array.from({ length: 6 }, (_, i) => ({ id: `cg${i}`, fruitId: 'olive', slot: i })); // $0 yield
  cat.bucks = 67;
  dog.groves = Array.from({ length: 10 }, (_, i) => ({ id: `dg${i}`, fruitId: 'cherry', slot: i })); // $0 yield
  dog.bucks = 66;
  owl.groves = [{ id: 'og0', fruitId: 'pear', slot: 0 }]; // $0 yield, 1 grove
  owl.bucks = 90; // Highest cash, but only 1 grove — must NOT win or rank #1!
  for (const p of g.players) { p.actedThisRound = true; }
  g.eventDeck.push({ id: 'sunny', kind: 'boom', num: 0, fruit: null, name: 'Sunny Day!', icon: '☀️' });

  const out = resolveRound(g);
  assert.equal(out.winnerId, cat.id);
  assert.ok(out.tiebreakNote.includes('Orchard Bucks'));
  const standings = getMatchStandings(g);
  assert.equal(standings[0].player.id, cat.id);
  assert.equal(standings[0].isWinner, true);
  assert.equal(standings[1].player.id, dog.id);
  assert.equal(standings[2].player.id, owl.id);
  assert.equal(standings[2].qualified, false);

  // Case B: Exact tie on Bucks and Groves -> shared crown with both in winnerIds
  const gTie = createGame({ humanCharId: 'banker-cat', playerCount: 2, pace: 'sprint', seed: 607 });
  gTie.round = 8;
  gTie.players[0].groves = Array.from({ length: 6 }, (_, i) => ({ id: `t0-${i}`, fruitId: 'olive', slot: i }));
  gTie.players[0].bucks = 60;
  gTie.players[1].groves = Array.from({ length: 6 }, (_, i) => ({ id: `t1-${i}`, fruitId: 'pear', slot: i }));
  gTie.players[1].charId = 'wise-owl'; gTie.players[1].name = 'Wise Owl';
  gTie.players[1].bucks = 60;
  gTie.players[0].actedThisRound = true;
  gTie.players[1].actedThisRound = true;
  gTie.eventDeck.push({ id: 'sunny', kind: 'boom', num: 0, fruit: null, name: 'Sunny Day!', icon: '☀️' });
  const tieOut = resolveRound(gTie);
  assert.equal(tieOut.winnerIds.length, 2);
  assert.ok(tieOut.tiebreakNote.includes('shared Valley Crown'));
});

test('RT-10 (OMO-008 & OMO-12): Round 1 Living nursery never hands 3 zero-income duds or 3 identical cards', () => {
  for (let seed = 1; seed <= 80; seed++) {
    const g = createGame({ humanCharId: 'early-bird', playerCount: 2, mode: 'living', seed });
    const yields = g.nursery.map((c) => yieldForFruit('early-bird', c.fruitId));
    assert.ok(yields.some((y) => y >= 1), `Seed ${seed} had all-dud Round 1 nursery`);
    const uniqueFruits = new Set(g.nursery.map((c) => c.fruitId));
    assert.ok(uniqueFruits.size >= 2, `Seed ${seed} had 3 identical nursery cards`);
  }
});

test('RT-11 (OMO-05 / OMO-009): AI never buys insurance on known boom or zero exposed groves in Living Orchard', () => {
  const g = createGame({ humanCharId: 'banker-cat', playerCount: 4, mode: 'living', seed: 1111 });
  g.round = 4;
  const owl = g.players.find((p) => p.charId === 'wise-owl') || g.players[1];
  owl.charId = 'wise-owl';
  owl.bucks = 40;
  owl.groves = [
    { id: 'o1', fruitId: 'olive', slot: 0 },
    { id: 'o2', fruitId: 'olive', slot: 1 },
    { id: 'o3', fruitId: 'olive', slot: 2 },
  ];

  // Top event = Sunny Day -> cautious Owl must NOT insure across 30 trials
  g.eventDeck.push({ id: 'sunny', kind: 'boom', num: 0, fruit: null, name: 'Sunny Day!', icon: '☀️' });
  for (let i = 0; i < 30; i++) {
    const act = chooseAiAction(g, owl);
    assert.notEqual(act.type, 'buy_insurance', 'AI bought insurance on Sunny Day!');
  }

  // Top event = Orchard Fire (Apples), Owl owns 0 Apples -> must NOT insure
  g.eventDeck.push({ id: 'fire', kind: 'disaster', num: 1, fruit: 'apple', name: 'Orchard Fire', icon: '🔥' });
  for (let i = 0; i < 30; i++) {
    const act = chooseAiAction(g, owl);
    assert.notEqual(act.type, 'buy_insurance', 'AI bought insurance with 0 exposed matching groves!');
  }

  // Top event = Hard Frost (Olives), Owl has 1 Olive + Scarecrow -> 0 exposed -> must NOT insure
  owl.groves = [{ id: 'o1', fruitId: 'olive', slot: 0 }];
  owl.structures = ['scarecrow'];
  g.eventDeck.push({ id: 'frost', kind: 'disaster', num: 4, fruit: 'olive', name: 'Hard Frost', icon: '❄️' });
  for (let i = 0; i < 30; i++) {
    const act = chooseAiAction(g, owl);
    assert.notEqual(act.type, 'buy_insurance', 'AI bought insurance when Scarecrow already shields its only grove!');
  }

  // Top event = Hard Frost (Olives), Owl has 3 Olives (no Scarecrow) -> DOES insure when RNG allows
  owl.groves = [
    { id: 'o1', fruitId: 'olive', slot: 0 },
    { id: 'o2', fruitId: 'olive', slot: 1 },
    { id: 'o3', fruitId: 'olive', slot: 2 },
  ];
  owl.structures = [];
  g._rng = () => 0.1;
  assert.equal(chooseAiAction(g, owl).type, 'buy_insurance');
});

test('RT-09 & OMO-10 & OMO-14: Trade evaluation uses effective yield, risk reduction, overflow summary, and accurate banter', () => {
  const g = createGame({ humanCharId: 'banker-cat', playerCount: 2, mode: 'living', seed: 909 });
  const human = g.players[0];
  const ai = g.players[1];
  ai.charId = 'worker-bee'; ai.name = 'Worker Bee';
  human.structures = ['cider-press'];
  human.groves = [{ id: 'h1', fruitId: 'apple', slot: 0 }];
  ai.groves = [{ id: 'a1', fruitId: 'orange', slot: 0 }];

  // Incoming Orange is $3 for Banker Cat with Cider Press!
  const preview = evaluateTradeOffer(g, human, ai, 'h1', 'a1');
  assert.equal(preview.humanWantYield, 3);
  assert.equal(preview.humanDelta, 2);

  // Risk-reducing equal swap: Hard Frost (Olive) forecast, AI owns Olive ($1) and gets Cherry ($1) -> AI accepts!
  ai.groves = [{ id: 'a2', fruitId: 'olive', slot: 0 }];
  human.groves = [{ id: 'h2', fruitId: 'cherry', slot: 0 }];
  g.eventDeck.push({ id: 'frost', kind: 'disaster', num: 4, fruit: 'olive', name: 'Hard Frost', icon: '❄️' });
  const riskSwap = evaluateTradeOffer(g, human, ai, 'h2', 'a2');
  assert.equal(riskSwap.ok, true);
  assert.equal(riskSwap.aiRiskDelta, -1);

  // Trade banter mentions ONLY actual traded fruits (never Pears when trading Apple/Plum)
  const line = generateTradeBanter(ai, 'apple', 'plum');
  assert.ok(line.text.includes('Apple') && line.text.includes('Plum'));
  assert.ok(!line.text.includes('Pear'));

  // Overflow inventory summary (>16 groves) counts all 20 groves and exposure accurately
  human.groves = [
    ...Array.from({ length: 6 }, (_, i) => ({ id: `ov-${i}`, fruitId: 'orange', slot: i })),
    ...Array.from({ length: 13 }, (_, i) => ({ id: `ap-${i}`, fruitId: 'apple', slot: 6 + i })),
    { id: 'ol-0', fruitId: 'olive', slot: 19 },
  ];
  const summary = getOrchardSummary(human, g, { id: 'flood', kind: 'disaster', num: 2, fruit: 'orange', name: 'Valley Flood' });
  assert.equal(summary.totalGroves, 20);
  assert.equal(summary.ordinaryIncome, 31);
  assert.equal(summary.exposure.exposedCount, 6);
});

test('Wave 3 (OMO-15): Endless Roadside Farm Stand fulfills orders, upgrades stand tier, and roundtrips via save/resume', () => {
  const g = createGame({ humanCharId: 'early-bird', playerCount: 2, pace: 'endless', seed: 3030 });
  assert.ok(g.farmStand && g.farmStand.currentOrder);
  assert.equal(getFarmStandTier(0).tier, 1);

  const human = g.players[0];
  // Give human enough groves to fulfill the first 2 orders
  for (let orderIdx = 0; orderIdx < 2; orderIdx++) {
    const reqs = g.farmStand.currentOrder.items;
    for (const it of reqs) {
      const existing = human.groves.filter((gr) => gr.fruitId === it.fruitId).length;
      for (let k = existing; k < it.count; k++) {
        human.groves.push({ id: `fs-${orderIdx}-${it.fruitId}-${k}`, fruitId: it.fruitId, slot: human.groves.length });
      }
    }
    assert.equal(canFulfillStandOrder(g, human), true);
    const beforeBucks = human.bucks;
    const beforeGroves = human.groves.length;
    const res = fulfillStandOrder(g);
    assert.equal(res.ok, true);
    assert.equal(human.bucks, beforeBucks + res.rewardBucks);
    assert.equal(human.groves.length, beforeGroves); // Groves remain planted!
    assert.equal(canFulfillStandOrder(g, human), false); // 1 delivery per round
    if (orderIdx === 0) {
      resolveRound(g);
      advanceToNextRound(g);
    }
  }
  assert.equal(g.farmStand.completedOrders, 2);
  assert.equal(getFarmStandTier(g.farmStand.completedOrders).tier, 2);

  // Roundtrip save/resume preserves Farm Stand progress cleanly
  const restored = deserializeState(serializeState(g));
  assert.equal(restored.farmStand.completedOrders, 2);
  assert.equal(restored.farmStand.stars, 2);
  assert.ok(restored.farmStand.currentOrder.items.length >= 1);
});

test('Issues #4 & #9: wheel cross-check, trade risk/Cider AI rules, structure tiebreak, Classic blindness, stand flags, premiums & legacy save', () => {
  // 1. Cross-check FRUITS[].favorite/dud against CHARACTERS[].favoriteFruit/dudFruit (#4)
  for (const ch of CHARACTERS) {
    const fav = FRUITS.find((f) => f.id === ch.favoriteFruit);
    const dud = FRUITS.find((f) => f.id === ch.dudFruit);
    assert.equal(fav?.favorite, ch.id, `${ch.id} favorite mismatch`);
    assert.equal(dud?.dud, ch.id, `${ch.id} dud mismatch`);
  }

  // 2. Trade risk rules for non-Fox AIs AND Trader Fox, plus AI Cider Press effective yield (#9)
  const g = createGame({ humanCharId: 'banker-cat', playerCount: 3, mode: 'living', seed: 901 });
  const human = g.players[0];
  const fox = g.players[1];
  const owl = g.players[2];
  fox.charId = 'trader-fox'; fox.name = 'Trader Fox';
  owl.charId = 'wise-owl'; owl.name = 'Wise Owl';

  // Non-Fox AI (Wise Owl) rejects equal swap with no storm reduction, and rejects equal swap that ADDS storm risk
  human.groves = [{ id: 'h-ap', fruitId: 'apple', slot: 0 }, { id: 'h-pl', fruitId: 'plum', slot: 1 }];
  owl.groves = [{ id: 'o-ch', fruitId: 'cherry', slot: 0 }];
  g.eventDeck.push({ id: 'fire', kind: 'disaster', num: 1, fruit: 'apple', name: 'Orchard Fire', icon: '🔥' });
  const owlNoGain = evaluateTradeOffer(g, human, owl, 'h-pl', 'o-ch'); // neutral->neutral, 0 risk change
  assert.equal(owlNoGain.ok, false);
  const owlAddsRisk = evaluateTradeOffer(g, human, owl, 'h-ap', 'o-ch'); // apple is threatened!
  assert.equal(owlAddsRisk.ok, false);
  assert.equal(owlAddsRisk.aiRiskDelta, 1);
  assert.ok(owlAddsRisk.reason.includes('Orchard Fire'));

  // Trader Fox accepts equal non-dud swap when aiRiskDelta <= 0, but REJECTS when aiRiskDelta > 0!
  fox.groves = [{ id: 'f-ol', fruitId: 'olive', slot: 0 }];
  human.groves = [{ id: 'h-or', fruitId: 'orange', slot: 0 }, { id: 'h-pe', fruitId: 'pear', slot: 1 }];
  g.eventDeck.push({ id: 'flood', kind: 'disaster', num: 2, fruit: 'orange', name: 'Valley Flood', icon: '🌊' });
  const foxAcceptsSafe = evaluateTradeOffer(g, human, fox, 'h-pe', 'f-ol'); // pear ($1) for olive ($1), safe
  assert.equal(foxAcceptsSafe.ok, true);
  const foxRejectsRisk = evaluateTradeOffer(g, human, fox, 'h-or', 'f-ol'); // orange ($1) threatened by Flood!
  assert.equal(foxRejectsRisk.ok, false);
  assert.equal(foxRejectsRisk.aiRiskDelta, 1);

  // AI side of trade uses effective yield with Cider Press ($3 favorite vs $2 without)
  owl.structures = ['cider-press'];
  owl.groves = [{ id: 'o-ol', fruitId: 'olive', slot: 0 }];
  human.groves = [{ id: 'h-ol2', fruitId: 'olive', slot: 0 }, { id: 'h-ch', fruitId: 'cherry', slot: 1 }];
  const owlWithPress = evaluateTradeOffer(g, human, owl, 'h-ch', 'o-ol');
  assert.equal(owlWithPress.aiLoss, 3);
  assert.equal(owlWithPress.aiDelta, -2);
  assert.equal(owlWithPress.ok, false);

  // 3. Co-winner structures tiebreak (#9)
  const gTie = createGame({ humanCharId: 'banker-cat', playerCount: 2, pace: 'sprint', seed: 902 });
  gTie.round = 8;
  gTie.players[0].groves = Array.from({ length: 6 }, (_, i) => ({ id: `s0-${i}`, fruitId: 'olive', slot: i }));
  gTie.players[0].bucks = 60;
  gTie.players[0].structures = [];
  gTie.players[1].charId = 'wise-owl'; gTie.players[1].name = 'Wise Owl';
  gTie.players[1].groves = Array.from({ length: 6 }, (_, i) => ({ id: `s1-${i}`, fruitId: 'pear', slot: i }));
  gTie.players[1].bucks = 60;
  gTie.players[1].structures = ['weather-vane'];
  gTie.players[0].actedThisRound = true;
  gTie.players[1].actedThisRound = true;
  gTie.eventDeck.push({ id: 'sunny', kind: 'boom', num: 0, fruit: null, name: 'Sunny Day!', icon: '☀️' });
  const structOut = resolveRound(gTie);
  assert.equal(structOut.winnerId, gTie.players[1].id);
  assert.equal(structOut.winnerIds.length, 1);
  assert.ok(structOut.tiebreakNote.includes('structures'));

  // 4. Classic-mode AI never peeks at the event deck (#9)
  const makeClassicPair = (topEv) => {
    const gc = createGame({ humanCharId: 'banker-cat', playerCount: 2, mode: 'classic', seed: 903 });
    gc.round = 5;
    const ai = gc.players[1];
    ai.charId = 'wise-owl';
    ai.bucks = 30;
    ai.groves = [{ id: 'c1', fruitId: 'olive', slot: 0 }, { id: 'c2', fruitId: 'olive', slot: 1 }];
    gc.eventDeck.push(topEv);
    gc._rng = () => 0.1;
    return chooseAiAction(gc, ai);
  };
  const actStorm = makeClassicPair({ id: 'frost', kind: 'disaster', num: 4, fruit: 'olive', name: 'Hard Frost' });
  const actSunny = makeClassicPair({ id: 'sunny', kind: 'boom', num: 0, fruit: null, name: 'Sunny Day!' });
  assert.deepEqual(actStorm, actSunny);

  // 5. Stand-tier upgrade flag & canFulfill deliveredThisRound check (#9)
  const ge = createGame({ humanCharId: 'early-bird', playerCount: 2, pace: 'endless', seed: 904 });
  const he = ge.players[0];
  const stockOrder = () => {
    for (const it of ge.farmStand.currentOrder.items) {
      const have = he.groves.filter((gr) => gr.fruitId === it.fruitId).length;
      for (let k = have; k < it.count; k++) he.groves.push({ id: `st-${he.groves.length}`, fruitId: it.fruitId, slot: he.groves.length });
    }
  };
  stockOrder();
  assert.equal(canFulfillStandOrder(ge, he), true);
  const firstDel = fulfillStandOrder(ge);
  assert.equal(firstDel.ok, true);
  assert.equal(firstDel.upgraded, null);
  stockOrder(); // Even stocked for order #2, deliveredThisRound blocks a 2nd delivery this round!
  assert.equal(canFulfillStandOrder(ge, he), false);
  resolveRound(ge);
  advanceToNextRound(ge);
  stockOrder();
  assert.equal(canFulfillStandOrder(ge, he), true);
  const secondDel = fulfillStandOrder(ge);
  assert.equal(secondDel.ok, true);
  assert.equal(secondDel.upgraded?.tier, 2);

  // 6. Human-only insurancePremiums counter (#9)
  const gp = createGame({ humanCharId: 'early-bird', playerCount: 2, mode: 'living', seed: 905 });
  gp.round = 2;
  gp.players[0].bucks = 20;
  gp.players[1].bucks = 20;
  applyPlayerAction(gp, gp.players[1], { type: 'buy_insurance' });
  assert.equal(gp.stats.insurancePremiums, 0);
  applyPlayerAction(gp, gp.players[0], { type: 'buy_insurance' });
  assert.equal(gp.stats.insurancePremiums, 5);

  // 7. Pre-#8 main-shaped legacy save fixture loads & plays cleanly (#9)
  const legacyMainSave = {
    seed: 123456,
    mode: 'living',
    pace: 'sprint',
    targets: { groves: 6, bucks: 50, endless: false },
    round: 4,
    phase: 'action',
    players: [
      {
        id: 'human', isHuman: true, charId: 'banker-cat', name: 'Banker Cat',
        bucks: 22, groves: [{ id: 'g1', fruitId: 'orange', slot: 0, plantedRound: 1 }],
        structures: [], insured: false, extraWork: false, tradedThisRound: false, actedThisRound: false,
        lastAction: 'Planted Orange grove (-$5)', lastEventDelta: 2, lastRoll: 3,
      },
      {
        id: 'ai-wise-owl', isHuman: false, charId: 'wise-owl', name: 'Wise Owl',
        bucks: 19, groves: [{ id: 'g2', fruitId: 'olive', slot: 0, plantedRound: 1 }],
        structures: [], insured: false, extraWork: false, tradedThisRound: false, actedThisRound: false,
        lastAction: 'Planted Olive grove (-$5)', lastEventDelta: 2, lastRoll: 5,
      },
    ],
    orchardDeck: [{ id: 'd1', fruitId: 'apple' }, { id: 'd2', fruitId: 'cherry' }, { id: 'd3', fruitId: 'plum' }],
    orchardDiscard: [],
    nursery: [{ id: 'n1', fruitId: 'orange' }, { id: 'n2', fruitId: 'apple' }, { id: 'n3', fruitId: 'pear' }],
    eventDeck: [{ id: 'sunny', cardId: 'ev-1' }, { id: 'riches', cardId: 'ev-2' }],
    eventDiscard: [],
    nextCardSeq: 99,
    log: [{ round: 3, text: 'Old save log entry' }],
    stats: { stormsSurvived: 2, insurancePayouts: 0, tradesDone: 1 },
  };
  const loaded = deserializeState(legacyMainSave);
  assert.ok(loaded);
  assert.equal(loaded.players[0].roundStartBucks, 22);
  assert.equal(loaded.stats.insurancePremiums, 0);
  applyPlayerAction(loaded, loaded.players[0], { type: 'extra_work' });
  const legOut = resolveRound(loaded);
  assert.ok(Number.isFinite(legOut.results[0].bucksAfter));
  advanceToNextRound(loaded);
  assert.equal(loaded.round, 5);
});

// #8 vendor read, point 2: a Farm Stand delivery must show in the round's receipt. The receipt's start is taken when
// the player acts, so a delivery after acting would add money the receipt never shows.
const receiptSum = (line) => {
  const start = Number(/^Start \$(\d+)/.exec(line)[1]);
  const terms = [...line.matchAll(/([+−]) \$(\d+)/g)].reduce((s, [, sign, n]) => s + (sign === '+' ? 1 : -1) * Number(n), 0);
  return { total: start + terms, after: Number(/= \$(\d+)$/.exec(line)[1]) };
};
const ownOrder = (g, human) => {
  for (const it of g.farmStand.currentOrder.items) {
    const have = human.groves.filter((gr) => gr.fruitId === it.fruitId).length;
    for (let k = have; k < it.count; k++) human.groves.push({ id: `own-${it.fruitId}-${k}`, fruitId: it.fruitId, slot: human.groves.length });
  }
};
test('Farm Stand: no delivery after acting this round, and a delivery before acting adds up in the receipt (#8)', () => {
  const g = createGame({ humanCharId: 'early-bird', playerCount: 2, pace: 'endless', seed: 3030 });
  const human = g.players[0];
  ownOrder(g, human);
  applyPlayerAction(g, human, { type: 'buy_nursery', nurseryIndex: 0 });
  assert.equal(canFulfillStandOrder(g, human), false, 'the stand is closed once the player has acted');
  assert.equal(fulfillStandOrder(g).ok, false);
  const r1 = resolveRound(g).results?.[0] ?? g.lastResults?.[0];
  const s1 = receiptSum(r1.receiptLine);
  assert.equal(s1.total, s1.after, r1.receiptLine);
  advanceToNextRound(g);

  ownOrder(g, human);
  assert.equal(fulfillStandOrder(g).ok, true, 'delivering before acting still works');
  applyPlayerAction(g, human, { type: 'extra_work' });
  const r2 = resolveRound(g).results?.[0] ?? g.lastResults?.[0];
  const s2 = receiptSum(r2.receiptLine);
  assert.equal(s2.total, s2.after, r2.receiptLine);
  assert.equal(s2.after, human.bucks);
});

// #8 second read, point 3: a Scarecrow shields one grove from a disaster, so it changes the trade's storm risk too.
test('Trade risk counts the Scarecrow, as storm exposure does (#8)', () => {
  const g = createGame({ humanCharId: 'early-bird', playerCount: 2, mode: 'living', pace: 'standard', seed: 1 });
  const [human, ai] = g.players;
  ai.charId = 'trader-fox';
  human.groves = [{ id: 'h1', fruitId: 'olive', slot: 0 }];
  ai.groves = [{ id: 'a1', fruitId: 'apple', slot: 0 }];
  ai.structures = ['scarecrow'];
  g.eventDeck.push({ ...g.eventDeck.find((e) => e.id === 'frost') ?? { id: 'frost', kind: 'disaster', num: 4, fruit: 'olive', name: 'Hard Frost', icon: '❄️' } });
  const r = evaluateTradeOffer(g, human, ai, 'h1', 'a1');
  assert.equal(r.aiRiskDelta, 0, 'the olive the AI takes is shielded by its Scarecrow');
  assert.equal(r.humanRiskDelta, -1, 'the human gives up an exposed olive');
  human.structures = ['scarecrow'];
  assert.equal(evaluateTradeOffer(g, human, ai, 'h1', 'a1').humanRiskDelta, 0, "the human's olive was shielded");
});

// #8 third read, point 3: co-winners share first place; the next player ranks after all of them.
test('Co-winners all rank 1 in the standings (#8)', () => {
  const g = createGame({ humanCharId: 'early-bird', playerCount: 4, seed: 7 });
  g.winnerIds = [g.players[2].id, g.players[0].id];
  g.players[2].bucks = 60; g.players[0].bucks = 55; g.players[1].bucks = 90; g.players[3].bucks = 10;
  const s = getMatchStandings(g);
  assert.deepEqual(s.filter((r) => r.isWinner).map((r) => r.rank), [1, 1]);
  assert.deepEqual(s.filter((r) => !r.isWinner).map((r) => r.rank), [3, 4]);
});

test('each fruit points back to its favorite and dud farmers', () => {
  for (const f of FRUITS) {
    assert.equal(CHARACTERS.find(c => c.id === f.favorite)?.favoriteFruit, f.id);
    assert.equal(CHARACTERS.find(c => c.id === f.dud)?.dudFruit, f.id);
  }
});

test('insurance tracks every eligible premium separately from zero claims', () => {
  const g = createGame({ seed: 4, pace: 'endless' });
  const human = g.players[0];
  assert.throws(() => applyPlayerAction(g, human, { type: 'buy_insurance' }), /Round 1/);
  human.bucks = 4;
  g.round = 2;
  assert.throws(() => applyPlayerAction(g, human, { type: 'buy_insurance' }), /Need \$5/);
  assert.equal(g.stats.insurancePremiums, 0);
  human.bucks = 60;
  for (let round = 2; round <= 12; round++) {
    applyPlayerAction(g, human, { type: 'buy_insurance' });
    resolveRound(g);
    assert.equal(g.stats.insurancePremiums, (round - 1) * 5);
    assert.equal(g.stats.insurancePayouts, 0);
    advanceToNextRound(g);
  }
});

test('forecast depth follows the viewing farmer', () => {
  const g = createGame({ seed: 17 });
  const [human, ai] = g.players;
  for (const owner of [human, ai]) {
    for (const p of [human, ai]) p.structures = p === owner ? ['weather-vane'] : [];
    assert.equal(getForecast(g, ai).length, owner === ai ? 3 : 2);
    assert.equal(getForecast(g).length, owner === human ? 3 : 2);
  }
});

for (const depth of [2, 3]) {
  test('Endless forecasts ' + depth + ' actual draws across reshuffles', () => {
    let g = createGame({ seed: 5, pace: 'endless' });
    if (depth === 3) g.players[0].structures.push('weather-vane');
    const expected = new Map();
    for (let round = 1; round <= 39; round++) {
      const rng = g._rng.getState();
      const forecast = getForecast(g);
      assert.equal(forecast.length, depth, 'round ' + round);
      assert.equal(getResolvingForecastEvent(g).cardId, forecast[0].cardId);
      assert.equal(g._rng.getState(), rng);
      forecast.forEach((card, i) => {
        if (expected.has(round + i)) assert.equal(card.cardId, expected.get(round + i));
        expected.set(round + i, card.cardId);
      });
      if (round === 18) g = deserializeState(JSON.parse(JSON.stringify(serializeState(g))));
      if (round > 1) applyPlayerAction(g, g.players[0], { type: 'extra_work' });
      assert.equal(resolveRound(g).event.cardId, expected.get(round));
      assert.equal(getForecast(g)[0].cardId, expected.get(round + 1));
      advanceToNextRound(g);
    }
  });
}

test('Endless reshuffles keep the dice stream aligned and Classic blind', () => {
  const g = createGame({ seed: 9, pace: 'endless' });
  const blind = deserializeState(JSON.parse(JSON.stringify(serializeState(g))));
  blind.mode = 'classic';
  for (let i = 0; i < 40; i++) {
    assert.deepEqual(getForecast(blind), []);
    assert.equal(getResolvingForecastEvent(blind), null);
    drawEventCard(g);
    drawEventCard(blind);
    assert.equal(g._rng.getState(), blind._rng.getState());
  }
});
