import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, EVENT_TEMPLATES, getEventExposure } from '../engine.js';
import { objective, plantingFeedback, saplingPreview } from '../round-view.js';
import * as card from '../event-card.js';
import * as banter from '../banter.js';

for (const [mode, options, expected] of [
  ['Sprint', {}, 'Reach 6 groves AND $50 first. Apple earns you $2 every round. Choose a sapling to begin.'],
  ['Standard', { pace: 'standard', playerCount: 2, humanCharId: 'wise-owl' },
    'Reach 12 groves AND $120 first. Olive earns you $2 every round. Choose a sapling to begin.'],
  ['Endless', { pace: 'endless' }, 'Grow your orchard and fill stand orders. Apple earns you $2 every round. Choose a sapling to begin.'],
  ['Classic', { mode: 'classic', pace: 'grand' },
    'Reach 15 groves AND $180 first. Apple earns you $2 every round. Buy the top orchard card to begin.'],
]) {
  test('round one objective for ' + mode, () => {
    assert.equal(objective(createGame(options)), expected);
  });
}

test('short receipt reconciles spending, events and all harvest pay', () => {
  const r = { startBucks: 10, actionCost: 5, actionLabel: 'Planted Apple grove (-$5)',
    eventDelta: 0, harvestTotal: 2, workPay: 0, bucksAfter: 7 };
  assert.equal(card.shortReceipt(r), '$10 − $5 planting + $2 harvest = $7');
  assert.equal(card.shortReceipt({ ...r, actionLabel: 'Insured all groves (-$5)', eventDelta: 5, bucksAfter: 12 }),
    '$10 − $5 insurance + $5 event + $2 harvest = $12');
  assert.equal(card.shortReceipt({ ...r, actionCost: 0, eventDelta: -5, harvestTotal: 9, workPay: 5, bucksAfter: 14 }),
    '$10 − $5 event + $4 harvest + $5 work = $14');
});

test('sapling risk matches strip after purchase, including one Scarecrow shield', () => {
  const state = createGame();
  const frost = EVENT_TEMPLATES.find(e => e.id === 'frost');
  state.eventDeck = [frost];
  const human = state.players[0];
  human.bucks = 6;
  const preview = () => saplingPreview(state, 'olive', 5);
  assert.equal(preview().label, 'Roll 4 loses this grove and $5');
  assert.deepEqual(preview().exposure, getEventExposure(state, human, frost, { extraFruitId: 'olive', cashOverride: 1 }));
  human.structures.push('scarecrow');
  assert.equal(preview().label, 'Scarecrow shields');
  human.groves.push({ fruitId: 'olive' });
  assert.equal(preview().label, 'Roll 4 loses this grove and $5');
  assert.equal(saplingPreview(state, 'apple', 5).label, 'Safe');
  state.phase = 'event';
  assert.equal(preview(), null);
  state.phase = 'action';
  state.eventDeck = [];
  assert.equal(preview(), null);
  state.eventDeck = [frost];
  state.mode = 'classic';
  assert.equal(preview(), null);
});

test('planting feedback uses recurring Press yield and shortens reduced motion', () => {
  const human = createGame().players[0];
  assert.deepEqual(plantingFeedback(human, 'apple', false), { text: 'Apple planted! +$2/round', delay: 650 });
  human.structures.push('cider-press');
  const reduced = plantingFeedback(human, 'apple', true);
  assert.equal(reduced.text, 'Apple planted! +$3/round');
  assert.ok(reduced.delay < 400);
});

test('boom badge uses actual payout and celebrates only a positive bonus', () => {
  for (const [id, amount, text] of [['sunny', 0, 'SUNNY DAY'], ['sunny', 2, 'DOUBLE HARVEST'],
    ['riches', 4, '+$4 WINDFALL'], ['riches', 10, '+$10 WINDFALL']]) {
    const result = { eventDelta: id === 'sunny' ? 0 : amount, receipt: { sunnyBonus: id === 'sunny' ? amount : 0 } };
    assert.deepEqual(card.eventBadge({ kind: 'boom', id }, result), { tone: 'boom', text, celebrate: amount > 0 });
  }
});

test('phone toast limits during action, roll and result preserve desktop defaults', () => {
  assert.deepEqual(banter.toastPolicy(true, false, 'action'), { limit: 1, duration: 2500 });
  assert.equal(banter.toastPolicy(true, true, 'action').limit, 0);
  assert.equal(banter.toastPolicy(true, false, 'event').limit, 0);
  assert.equal(banter.toastPolicy(true, false, 'gameover').limit, 0);
  assert.deepEqual(banter.toastPolicy(false, true, 'event'), { limit: 2, duration: 4250 });
});

test('disaster badges retain the three reaction keys and captions', () => {
  for (const [lostCount, insured, tone, text] of [
    [0, true, 'safe', '✓ SAFE'], [1, false, 'hit', '✗ HIT'], [1, true, 'insured', '🛡️ INSURED'],
  ]) {
    assert.deepEqual(card.eventBadge({ kind: 'disaster' }, { lostCount, insured, totalDelta: 7 }),
      { tone, text, celebrate: tone !== 'hit' });
  }
});
