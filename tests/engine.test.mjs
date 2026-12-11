import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTERS,
  FRUITS,
  yieldForFruit,
  calcHarvestIncome,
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
} from '../engine.js';
import {
  PLAYER_EMOJIS,
  generateRoundBanter,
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
