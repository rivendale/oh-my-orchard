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

export function shortReceipt(r) {
  const parts = [`$${r.startBucks - (r.standPay || 0)}`];
  if (r.standPay) parts.push(`+$${r.standPay} stand`);
  if (r.actionCost) {
    let action = 'action';
    if (/planted/i.test(r.actionLabel)) action = 'planting';
    else if (/^Built/.test(r.actionLabel)) action = 'building';
    else if (/^Insured/.test(r.actionLabel)) action = 'insurance';
    parts.push(`− $${r.actionCost} ${action}`);
  }
  if (r.eventDelta) parts.push(`${r.eventDelta < 0 ? '−' : '+'} $${Math.abs(r.eventDelta)} event`);
  const harvest = r.harvestTotal - r.workPay;
  if (harvest) parts.push(`+ $${harvest} harvest`);
  if (r.workPay) parts.push(`+ $${r.workPay} work`);
  return parts.concat(`= $${r.bucksAfter}`).join(' ');
}

export function eventBadge(event, result) {
  if (event.kind === 'boom') {
    const bonus = result.eventDelta + result.receipt.sunnyBonus;
    const text = event.id === 'sunny' ? (bonus ? 'DOUBLE HARVEST' : 'SUNNY DAY') : `+$${bonus} WINDFALL`;
    return { tone: 'boom', text, celebrate: bonus > 0 };
  }
  const tone = eventVerdict(result);
  const text = { hit: '✗ HIT', safe: '✓ SAFE', insured: '🛡️ INSURED' }[tone];
  return { tone, text, celebrate: tone !== 'hit' && result.totalDelta >= 6 };
}
