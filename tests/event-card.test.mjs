import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as engine from '../engine.js';
import { OrchardAudio } from '../audio.js';
import { ElevenLabsAudioBank } from '../audio-elevenlabs-bank.js';

function play(state, eventId) {
  state.eventDeck.push(engine.EVENT_TEMPLATES.find(e => e.id === eventId));
  for (const p of state.players) p.actedThisRound = true;
  return engine.resolveRound(state);
}

// Seed 8 rolls a three when no AI actions consume draws.
function lightning(overrides = {}) {
  const state = engine.createGame({ seed: 8, pace: 'endless' });
  Object.assign(state.players[0], {
    groves: [{ id: 'c', fruitId: 'cherry' }],
    ...overrides,
  });
  const outcome = play(state, 'lightning');
  const human = outcome.results[0];
  assert.equal(human.roll, 3);
  human.note = '';
  return { state, outcome, human };
}

test('hit even if the cash cap and work leave a profit', () => {
  const { human } = lightning({ bucks: 0, extraWork: true });
  assert.equal(human.totalDelta, 5);
  assert.equal(engine.eventVerdict(human), 'hit');
});

test('safe on a matching roll with no loss, even with a policy', () => {
  for (const overrides of [{ groves: [] }, { insured: true, structures: ['scarecrow'] }]) {
    const { human } = lightning(overrides);
    assert.equal(engine.eventVerdict(human), 'safe');
  }
});

test('insured on an actual loss with a payout', () => {
  const { human, state } = lightning({ insured: true });
  assert.equal(human.eventDelta, 5);
  assert.equal(engine.eventVerdict(human), 'insured');
  assert.equal(state.roundHistory[0].status, 'insured');
});

test('rows put the human first and separate storm cost from harvest', async () => {
  const { outcome } = lightning({ extraWork: true });
  const { eventRows } = await import('../event-card.js');
  const rows = eventRows(outcome.results.slice().reverse());
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[0], {
    human: true, charId: 'early-bird', name: outcome.results[0].name,
    roll: 3, verdict: 'hit', mark: '✗', delta: -5,
  });
  assert.equal(rows[1].mark, '✓');
  assert.equal(rows[1].human, false);
});

test('Sunny row shows the bonus without ordinary harvest or extra work', async () => {
  const { eventRows } = await import('../event-card.js');
  const state = engine.createGame({ seed: 8, pace: 'endless' });
  const player = state.players[0];
  player.groves = [{ id: 'c', fruitId: 'cherry' }];
  player.extraWork = true;
  const { results } = play(state, 'sunny');
  const bonus = results[0].receipt.sunnyBonus;
  assert.ok(bonus > 0);
  assert.equal(eventRows(results)[0].delta, bonus);
});

test('strip tracks settlements including spending, caps at eight and survives resume', () => {
  const { state } = lightning();
  assert.deepEqual(state.roundHistory, [{ round: 1, status: 'hit', delta: -5 }]);
  engine.advanceToNextRound(state);
  state.players[0].bucks -= 3;
  play(state, 'sunny');
  assert.deepEqual(state.roundHistory[1], { round: 2, status: 'none', delta: -3 });
  for (let i = 3; i <= 10; i++) {
    engine.advanceToNextRound(state);
    play(state, 'fire');
  }
  assert.deepEqual(state.roundHistory.map(r => r.round), [3,4,5,6,7,8,9,10]);
  assert.ok(state.roundHistory.every(r => r.status === 'safe'));
  const restored = engine.deserializeState(engine.serializeState(state));
  assert.deepEqual(restored.roundHistory, state.roundHistory);
});

test('all 18 reaction cues point to Ogg files', () => {
  const base = new URL('../assets/audio/', import.meta.url);
  const { reactions } = JSON.parse(readFileSync(new URL('manifest.json', base)));
  for (const { id } of engine.CHARACTERS) {
    for (const verdict of ['hit', 'safe', 'insured']) {
      const key = id + '-' + verdict;
      assert.equal(reactions?.[key], 'reactions/' + key + '.ogg');
      assert.equal(readFileSync(new URL(reactions[key], base)).toString('ascii', 0, 4), 'OggS');
    }
  }
});

test('reactions duck music, bypass banter cooldown and respect mute', async t => {
  const audio = new OrchardAudio();
  const calls = [];
  audio.unlock = () => {};
  audio.duckAmbience = () => calls.push('duck');
  const ctx = {
    createGain: () => ({ gain: {}, connect() {} }),
    createBufferSource: () => ({ connect() {}, start() { calls.push(this.buffer); } }),
  };
  const bank = audio.bank = new ElevenLabsAudioBank(ctx, { sfxBus: {} });
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, json: async () => ({ reactions: { 'wise-owl-hit': 'owl.ogg' } }),
  }));
  bank._decodeFile = async file => file;
  await bank.init();
  bank.lastVoiceAt = Date.now();
  audio.muted = true;
  audio.playReaction('wise-owl', 'hit');
  assert.deepEqual(calls, []);
  audio.muted = false;
  audio.playReaction('wise-owl', 'hit');
  assert.deepEqual(calls, ['duck', 'owl.ogg']);
});
