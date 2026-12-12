import { eventVerdict } from './engine.js';

export function eventRows(results) {
  return results.map(result => {
    const { playerId, charId, name, roll, eventDelta, receipt } = result;
    const verdict = eventVerdict(result);
    return {
      human: playerId === 'human', charId, name, roll, verdict,
      mark: verdict === 'hit' ? '✗' : '✓',
      delta: eventDelta + receipt.sunnyBonus,
    };
  }).sort((a, b) => Number(b.human) - Number(a.human));
}
