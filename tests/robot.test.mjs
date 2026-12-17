// Robot player for the rules. Plays full seeded games with four kinds of player and checks every round.
// CI runs a few seeds of every mode. For a long run: SEEDS=60 node --test tests/robot.test.mjs
// Win rates by kind of player:                    SEEDS=600 WINRATES=1 node --test tests/robot.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, applyPlayerAction, resolveRound, advanceToNextRound, serializeState, deserializeState, executeTrade,
  fulfillStandOrder, canFulfillStandOrder, getMatchStandings, makeRng, shuffle, CHARACTERS, STRUCTURES, FRUITS,
} from '../engine.js';

const SEEDS = Number(process.env.SEEDS || 3);
const RESTOCK = FRUITS.length * 4; // an empty orchard deck is restocked with four of each fruit

// currentEvent is left out: a save drops it on purpose.
function snap(state) {
  const { savedAt, currentEvent, ...rest } = serializeState(state);
  return JSON.parse(JSON.stringify(rest));
}

// A refused move may restart the player's receipt fields, which the next move sets again. Nothing else may change.
function frozen(state) {
  const copy = snap(state);
  for (const p of copy.players) {
    delete p.roundStartBucks;
    delete p.actionCost;
  }
  return JSON.stringify(copy);
}

function reload(state) {
  const restored = deserializeState(JSON.parse(JSON.stringify(serializeState(state))));
  assert.ok(restored, 'the game refused its own save');
  return restored;
}

const pick = (rng, list) => list[Math.floor(rng() * list.length)];

const MOVES = [
  ...[0, 1, 2].map((nurseryIndex) => ({ type: 'buy_nursery', nurseryIndex })),
  { type: 'buy_mystery' },
  { type: 'buy_insurance' },
  { type: 'extra_work' },
  ...STRUCTURES.map((s) => ({ type: 'buy_structure', structureId: s.id })),
];
// 'ai' leaves the human seat to the game's own AI; 'random' has no favorite move.
const FAVORITE = { mystery: [{ type: 'buy_mystery' }], idle: [{ type: 'extra_work' }], random: [] };

const money = (state) => state.players.map((p) => p.bucks);

// The rules allow one trade, one delivery and one move a round. A repeat must be refused and change nothing.
function refused(state, what, repeat) {
  const before = JSON.stringify(snap(state));
  let ok;
  try {
    ok = repeat()?.ok ?? true;
  } catch {
    ok = false;
  }
  assert.ok(!ok, `a ${what} in one round was allowed`);
  assert.equal(JSON.stringify(snap(state)), before, `a refused ${what} changed the game`);
}

function humanTurn(state, rng, policy) {
  if (policy === 'ai') return;
  const me = state.players[0];
  if (canFulfillStandOrder(state) && rng() < 0.7) {
    const before = money(state);
    const { ok, rewardBucks } = fulfillStandOrder(state);
    assert.ok(ok);
    before[0] += rewardBucks;
    assert.deepEqual(money(state), before, 'a delivery paid the wrong amount');
    refused(state, 'second delivery', () => fulfillStandOrder(state));
  }
  const rival = pick(rng, state.players.slice(1));
  if (rng() < 0.4 && me.groves.length && rival.groves.length) {
    const before = frozen(state);
    const purses = money(state);
    const offer = () => executeTrade(state, me, rival, pick(rng, me.groves).id, pick(rng, rival.groves).id);
    if (offer().ok) {
      assert.deepEqual(money(state), purses, 'a trade moved money');
      refused(state, 'second trade', offer);
    } else {
      assert.equal(frozen(state), before, 'a refused trade changed the game');
    }
  }
  for (const move of [...FAVORITE[policy], ...shuffle(MOVES, rng)]) {
    const before = frozen(state);
    try {
      applyPlayerAction(state, me, move);
    } catch {
      assert.equal(frozen(state), before, `a refused ${move.type} changed the game`);
      continue;
    }
    refused(state, 'second move', () => applyPlayerAction(state, me, { type: 'extra_work' }));
    return;
  }
  assert.fail('the player has no legal move');
}

function checkTable(state, dealt) {
  const ids = [...state.orchardDeck, ...state.orchardDiscard, ...state.nursery, ...state.players.flatMap((p) => p.groves)]
    .map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, 'the same card is in two places');
  assert.ok(ids.length >= dealt && (ids.length - dealt) % RESTOCK === 0, `${dealt} cards dealt, ${ids.length} now`);
  for (const p of state.players) {
    assert.ok(Number.isInteger(p.bucks) && p.bucks >= 0, `${p.name} has $${p.bucks}`);
    assert.equal(new Set(p.groves.map((g) => g.slot)).size, p.groves.length, `${p.name} has two groves in one plot`);
  }
}

function play(opt, policy, { max, reloads = false }) {
  let g = createGame(opt);
  const rng = makeRng(opt.seed ^ 0x5bd1e995); // the player's own choices, apart from the game's dice
  const dealt = g.orchardDeck.length + g.nursery.length;
  const save = () => { if (reloads) g = reload(g); };
  for (let round = 0; round < max && g.phase !== 'gameover'; round++) {
    save();
    humanTurn(g, rng, policy);
    save(); // the player closed the page while the die was rolling
    const { results } = resolveRound(g);
    results.forEach(({ receipt: r }, i) => {
      assert.equal(r.startBucks - r.actionCost + r.totalDelta, r.bucksAfter, 'a receipt does not add up');
      assert.equal(r.bucksAfter, g.players[i].bucks, 'a receipt disagrees with the balance');
    });
    checkTable(g, dealt);
    save();
    if (g.phase === 'event') advanceToNextRound(g);
    checkTable(g, dealt);
  }
  if (g.phase === 'gameover') {
    const [first] = getMatchStandings(g);
    assert.ok(g.winnerIds.includes(first.player.id) && first.qualified, 'the top of the standings did not win');
  }
  return g;
}

for (const mode of ['living', 'classic']) for (const pace of ['sprint', 'standard', 'grand', 'endless']) {
  test(`robot: ${mode} ${pace}, ${SEEDS} seeds each, every game ends and survives reloads`, (t) => {
    const max = pace === 'endless' ? 60 : 400;
    for (const playerCount of [2, 4, 6]) for (const policy of ['ai', 'mystery', 'random', 'idle']) {
      let wins = 0;
      for (let seed = 1; seed <= SEEDS; seed++) {
        const opt = { mode, pace, playerCount, seed, humanCharId: CHARACTERS[seed % CHARACTERS.length].id };
        const where = `${mode}/${pace}/${playerCount}/${policy} seed ${seed}`;
        try {
          const straight = play(opt, policy, { max });
          if (pace !== 'endless') assert.equal(straight.phase, 'gameover', `no winner after ${max} rounds`);
          if (straight.winnerIds.includes('human')) wins++;
          assert.deepEqual(snap(play(opt, policy, { max, reloads: true })), snap(straight), 'a reload changed the game');
        } catch (e) {
          e.message = `${where}: ${e.message}`;
          throw e;
        }
      }
      if (process.env.WINRATES && pace !== 'endless') {
        t.diagnostic(`${playerCount} farmers, ${policy}: wins ${Math.round((100 * wins) / SEEDS)}% (even share ${Math.round(100 / playerCount)}%)`);
      }
    }
  });
}
