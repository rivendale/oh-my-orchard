import {
  CHAR_BY_ID, FRUIT_BY_ID, effectiveYieldForFruit, getEventExposure, getResolvingForecastEvent,
} from './engine.js';

export function objective({ targets, players: [human], mode }) {
  const goal = targets.endless
    ? 'Grow your orchard and fill stand orders.'
    : `Reach ${targets.groves} groves AND $${targets.bucks} first.`;
  const favorite = CHAR_BY_ID[human.charId].favoriteFruit;
  const firstMove = mode === 'classic' ? 'Buy the top orchard card' : 'Choose a sapling';
  return `${goal} ${FRUIT_BY_ID[favorite].name} earns you $${effectiveYieldForFruit(human, favorite)} every round. ${firstMove} to begin.`;
}

export function saplingPreview(state, fruitId, cost) {
  if (state.phase !== 'action') return null;
  const event = getResolvingForecastEvent(state);
  if (!event) return null;
  const human = state.players[0];
  const exposure = getEventExposure(state, human, event, {
    extraFruitId: fruitId,
    cashOverride: Math.max(0, human.bucks - cost),
  });
  // A different fruit can be safe to plant even if an existing grove is at risk.
  const threatened = exposure.fruitId === fruitId && exposure.exposedCount > 0;
  let label = 'Safe';
  if (threatened) label = `Roll ${exposure.rollNum} loses this grove and $${exposure.stormUnit}`;
  else if (exposure.fruitId === fruitId && exposure.protectedByScarecrow) label = 'Scarecrow shields';
  return { fruitId, exposure, label, threatened };
}

export function plantingFeedback(human, fruitId, reducedMotion) {
  return {
    text: `${FRUIT_BY_ID[fruitId].name} planted! +$${effectiveYieldForFruit(human, fruitId)}/round`,
    delay: reducedMotion ? 260 : 650,
  };
}
