/**
 * Oh! My Orchard! — Cozy Valley Banter & Emoji Reaction Engine.
 * Generates wholesome, in-character back-and-forth comments among the 6 animal
 * farmers reacting to storms, dodges, insurance payouts, trades, and player emojis,
 * while reflecting actual traded fruit and avoiding adjacent repeated replies.
 */

import { CHAR_BY_ID, FRUIT_BY_ID, effectiveYieldForFruit, makeRng } from './engine.js';

// Chatter may restart on resume without advancing the match's dice or AI.
const chatterStreams = new WeakMap();
function chatterRng(state) {
  if (!chatterStreams.has(state)) chatterStreams.set(state, makeRng(state.seed ^ 0x43484154));
  return chatterStreams.get(state);
}

export const PLAYER_EMOJIS = [
  { id: 'wave',   emoji: '👋', label: 'Hey!',      bubble: '👋 Howdy, neighbors!' },
  { id: 'party',  emoji: '🎉', label: 'Nice!',     bubble: '🎉 Sweet harvest!' },
  { id: 'whew',   emoji: '😅', label: 'Whew!',     bubble: '😅 That was close!' },
  { id: 'luck',   emoji: '🍀', label: 'Luck!',     bubble: '🍀 Good luck this round!' },
  { id: 'shield', emoji: '🛡️', label: 'Safe!',     bubble: '🛡️ Playing it safe!' },
  { id: 'trade',  emoji: '🤝', label: 'Trade?',    bubble: '🤝 Anyone up for a swap?' },
  { id: 'fruit',  emoji: '🍎', label: 'Yum!',      bubble: '🍎 Fresh orchard fruit!' },
  { id: 'whoa',   emoji: '🔥', label: 'Whoa!',     bubble: '🔥 Wild valley weather!' },
];

const CHAR_VOICE = {
  'banker-cat': {
    greet: 'Purr-fect morning to balance the orchard books! 🐱📒',
    party: 'Compound fruit interest is a beautiful thing! 🐱✨',
    whew: 'My whiskers nearly stood on end on that roll! 🐱😅',
    luck: 'Luck is lovely, though I still prefer a tidy reserve! 🐱🍀',
    shield: 'Smart move — I always hedge before storm clouds gather! 🐱🛡️',
    fruit: 'Nothing beats the sheen of ripe valley Oranges! 🐱🍊',
    whoa: 'Now THAT is market volatility! 🐱⚡',
    insuredWin: 'That $5 policy just paid for itself — purr-fect planning! 🐱🛡️',
    stormHit: 'Ouch, rough storm! Time to replant and diversify. 🐱💛',
    sunny: 'Double harvest! Let us tally up those Orchard Bucks! 🐱☀️',
    goose: 'Shoo, geese! Those pears are accounted for on my ledger! 🐱🪿',
    idle: 'Keeping an eye on any Orange saplings in the nursery! 🐱🍊',
  },
  'wise-owl': {
    greet: 'Hoo-hoo, welcome to another fine round in the valley! 🦉🌿',
    party: 'Well earned! Patience always yields the sweetest fruit. 🦉🎉',
    whew: 'A narrow escape — my feathers are still ruffled! 🦉💨',
    luck: 'May gentle winds favor every grove today! 🦉🍀',
    shield: 'Foresight beats fortune whenever thunder rumbles! 🦉🛡️',
    fruit: 'A quiet grove of silver Olives is pure peace. 🦉🫒',
    whoa: 'The valley Almanac warned us this round would be lively! 🦉🌦️',
    insuredWin: 'Aha! Insurance shines brightest when skies turn dark! 🦉✨',
    stormHit: 'Every sturdy orchard weathers a storm or two — chin up! 🦉💛',
    sunny: 'Splendid sunshine! Even the youngest saplings are beaming. 🦉☀️',
    goose: 'Hoo-hoo! The geese clearly did not read the valley rules! 🦉🪿',
    idle: 'Reading the forecast carefully before making my next move. 🦉📖',
  },
  'early-bird': {
    greet: 'Chirp-chirp! Up at dawn and ready to plant! 🐦🌅',
    party: 'Woohoo! That is what I call a blue-ribbon harvest! 🐦🎉',
    whew: 'Whew! Dodged that storm by a feather! 🐦😅',
    luck: 'Early birds make their own luck — wishing you great rolls! 🐦🍀',
    shield: 'Good thinking! Better safe before the clouds roll in! 🐦🛡️',
    fruit: 'Crisp red Apples are undefeated — fight me on it! 🐦🍎',
    whoa: 'Hold onto your sunhats, everybody! 🐦🌪️',
    insuredWin: 'Ka-ching! That insurance dome worked like magic! 🐦💰',
    stormHit: 'Shake off the raindrops — next sunrise will be brighter! 🐦🌈',
    sunny: 'Best weather in the valley! Double Apples all around! 🐦☀️',
    goose: 'Hey! As a fellow bird, I disavow these mischievous geese! 🐦🪿',
    idle: 'Always hunting for crisp Apple saplings — first come, first planted! 🐦🍎',
  },
  'trader-fox': {
    greet: 'Hey neighbor! Always open for a win-win grove swap! 🦊🤝',
    party: 'Look at that haul — save me a slice of pie! 🦊🥧',
    whew: 'Phew! My tail nearly got singed on that one! 🦊😅',
    luck: 'Here is to high rolls and sweeter deals! 🦊🍀',
    shield: 'Even a clever fox carries a sturdy umbrella! 🦊☔',
    fruit: 'Glossy red Cherries are worth their weight in gold! 🦊🍒',
    whoa: 'Spicy weather makes for spicy trading opportunities! 🦊✨',
    insuredWin: 'Now THAT is how you turn a storm into a payday! 🦊💵',
    stormHit: 'Tough break! Swing by the Trade Stall if you want to reshuffle. 🦊🤝',
    sunny: 'Sunbeams everywhere — everybody wins today! 🦊☀️',
    goose: 'Somebody tell those geese the pears are NOT free samples! 🦊🪿',
    idle: 'Psst — got any Cherry trees you do not need? Let us deal! 🦊🍒',
  },
  'lucky-dog': {
    greet: 'Woof! Best day ever to grow an orchard together! 🐶🌻',
    party: 'Tail wagging at maximum speed! Awesome round! 🐶🎉',
    whew: 'Ruff moment there — glad we made it through! 🐶😅',
    luck: 'Luck shared is luck doubled! Paws crossed for you! 🐶🍀',
    shield: 'Four-leaf clover plus insurance? Practically unstoppable! 🐶🛡️',
    fruit: 'Juicy purple Plums make the whole valley smell amazing! 🐶🫐',
    whoa: 'Whoa! That dice roll had me barking at the clouds! 🐶🎲',
    insuredWin: 'Woof-hoo! Insurance payouts feel like finding buried treasure! 🐶💰',
    stormHit: 'Aw, tough roll! Here is a lucky paw-bump for next round! 🐶🐾',
    sunny: 'Golden sunshine! Time to roll in the meadow! 🐶☀️',
    goose: 'I tried herding those geese and they chased ME back! 🐶🪿',
    idle: 'Feeling lucky about the Mystery Sapling stack today! 🐶🌱',
  },
  'worker-bee': {
    greet: 'Buzz-buzz! Sleeves rolled up and ready for harvest! 🐝🌾',
    party: 'Sweet as honey! What a terrific round! 🐝🍯',
    whew: 'Close call! My wings were buzzing overtime! 🐝😅',
    luck: 'Hard work plus a sprinkle of luck — you have got this! 🐝🍀',
    shield: 'Sturdy planning keeps the hive happy and dry! 🐝🛡️',
    fruit: 'Golden Pears are pure sunshine on a branch! 🐝🍐',
    whoa: 'Bzzz-whoa! Hold tight to the fruit crates! 🐝🌬️',
    insuredWin: 'Smart safety net! That payout keeps the orchard humming! 🐝🛡️',
    stormHit: 'Keep buzzing! One Sunny Day and you will bounce right back! 🐝🌻',
    sunny: 'Double harvest! The whole valley is humming! 🐝☀️',
    goose: 'Honk-honk! Those geese are chaos on two webbed feet! 🐝😂',
    idle: 'Stacking golden Pear groves one busy round at a time! 🐝🍐',
  },
};

/** Every fixed farmer line as [clip id, farmer, text]: the lines that have a recorded voice clip. */
export function chatterCues() {
  return Object.entries(CHAR_VOICE).flatMap(([charId, lines]) =>
    Object.entries(lines).map(([key, text]) => [`${charId}-${key}`, charId, text]));
}

/** The clip id for a line when it is one of that farmer's own fixed lines; null for replies and built lines. */
export function chatterCue(charId, text) {
  const lines = Object.hasOwn(CHAR_VOICE, charId) ? CHAR_VOICE[charId] : null;
  const key = lines && Object.keys(lines).find((k) => lines[k] === text);
  return key ? `${charId}-${key}` : null;
}

const REPLIES = {
  agree: [
    'Could not have said it better myself! ✨',
    'Haha, right on the money, neighbor! 😄',
    'That is the valley spirit right there! 🌿',
    'Hear, hear! Pass the cider! 🍎',
    'Every grove counts in this valley! 🌳',
    'Nothing beats a lively harvest together! 🧺',
  ],
  stormCheer: [
    'Hang in there — sunny skies are always around the corner! ☀️',
    'We will all pitch in to help replant! 🌱💛',
    'Next roll is bound to be a lucky one! 🎲🍀',
    'Shake off the storm — one good trade turns it around! 🤝',
  ],
  tradeHint: [
    'Do not forget you get one free swap at the Trade Stall each round! 🤝',
    'Trade away any $0 dud trees — someone in this valley loves them! ✨',
  ],
};

function pick(arr, rng, avoidSet = null) {
  if (!avoidSet || avoidSet.size === 0) {
    return arr[Math.floor(rng() * arr.length) % arr.length];
  }
  const fresh = arr.filter((item) => !avoidSet.has(item));
  const pool = fresh.length > 0 ? fresh : arr;
  return pool[Math.floor(rng() * pool.length) % pool.length];
}

function getAiPlayers(state) {
  return state.players.filter((p) => !p.isHuman);
}

/**
 * Generates 1-2 wholesome back-and-forth lines from AI farmers after a round resolves,
 * suppressing adjacent identical lines when recentTexts are provided (OMO-14).
 */
export function generateRoundBanter(state, outcome, recentTexts = []) {
  const ais = getAiPlayers(state);
  if (ais.length === 0) return [];
  const rng = chatterRng(state);
  const avoid = new Set(recentTexts.slice(0, 6));
  const { event, results } = outcome;
  const lines = [];

  const insuredWinner = results.find((r) => r.insured && r.lostCount > 0);
  const hitVictim = results.find((r) => !r.insured && r.lostCount > 0);
  const speaker1 =
    (insuredWinner && !state.players.find((p) => p.id === insuredWinner.playerId)?.isHuman
      ? state.players.find((p) => p.id === insuredWinner.playerId)
      : null) || pick(ais, rng);

  const otherAis = ais.filter((p) => p.id !== speaker1.id);
  const speaker2 = otherAis.length > 0 ? pick(otherAis, rng) : null;
  const v1 = CHAR_VOICE[speaker1.charId] || CHAR_VOICE['early-bird'];

  if (insuredWinner) {
    lines.push({ charId: speaker1.charId, name: speaker1.name, text: v1.insuredWin, round: state.round });
    if (speaker2) {
      lines.push({ charId: speaker2.charId, name: speaker2.name, text: pick(REPLIES.agree, rng, avoid), round: state.round });
    }
    return lines;
  }

  if (event.id === 'goose') {
    lines.push({ charId: speaker1.charId, name: speaker1.name, text: v1.goose, round: state.round });
    if (speaker2) {
      const v2 = CHAR_VOICE[speaker2.charId];
      lines.push({ charId: speaker2.charId, name: speaker2.name, text: v2.goose, round: state.round });
    }
    return lines;
  }

  if (event.id === 'sunny' || event.id === 'riches') {
    lines.push({ charId: speaker1.charId, name: speaker1.name, text: event.id === 'sunny' ? v1.sunny : v1.party, round: state.round });
    if (speaker2) {
      lines.push({ charId: speaker2.charId, name: speaker2.name, text: pick(REPLIES.agree, rng, avoid), round: state.round });
    }
    return lines;
  }

  if (hitVictim) {
    lines.push({ charId: speaker1.charId, name: speaker1.name, text: v1.stormHit, round: state.round });
    if (speaker2) {
      lines.push({ charId: speaker2.charId, name: speaker2.name, text: pick(REPLIES.stormCheer, rng, avoid), round: state.round });
    }
    return lines;
  }

  // Quiet / dodged round: playful character banter + subtle trade cue
  const useWhew = event.kind === 'disaster' && rng() < 0.55;
  const leadLine = useWhew ? v1.whew : v1.idle;
  lines.push({ charId: speaker1.charId, name: speaker1.name, text: leadLine, round: state.round });
  if (speaker2) {
    const ch2 = CHAR_BY_ID[speaker2.charId];
    const fav2 = FRUIT_BY_ID[ch2.favoriteFruit].name;
    const tradePitch = `I'm chasing ${fav2} groves over here — ping the Trade Stall anytime! 🤝`;
    const replyText =
      rng() < 0.5 && !avoid.has(tradePitch)
        ? tradePitch
        : pick(REPLIES.agree, rng, avoid);
    lines.push({ charId: speaker2.charId, name: speaker2.name, text: replyText, round: state.round });
  }
  return lines;
}

/**
 * Generates an accurate in-character trade confirmation naming ONLY the actual traded fruits (OMO-14).
 */
export function generateTradeBanter(ai, giveFruitId, wantFruitId) {
  const giveName = FRUIT_BY_ID[giveFruitId]?.name || 'grove';
  const wantName = FRUIT_BY_ID[wantFruitId]?.name || 'grove';
  const ch = CHAR_BY_ID[ai.charId];
  const isFav = ch && ch.favoriteFruit === giveFruitId;
  const text = isFav
    ? `Deal! Thrilled to add your ${giveName} grove in exchange for my ${wantName}! 🤝✨`
    : `Fair swap! Enjoy my ${wantName} grove — I will put your ${giveName} grove to good use! 🤝🌿`;
  return {
    charId: ai.charId,
    name: ai.name,
    text,
  };
}

/**
 * Generates an immediate friendly AI reply when the human clicks an emoji reaction.
 */
export function generateEmojiReply(state, emojiId) {
  const ais = getAiPlayers(state);
  if (ais.length === 0) return null;
  const rng = chatterRng(state);
  const human = state.players[0];

  // Special smart trade-match reaction when player clicks 🤝 Trade?
  if (emojiId === 'trade' && human && human.groves.length > 0) {
    for (const ai of ais) {
      const wantFromHuman = human.groves.find((g) => effectiveYieldForFruit(ai, g.fruitId) >= 2);
      if (wantFromHuman && ai.groves.length > 0) {
        const fruitName = FRUIT_BY_ID[wantFromHuman.fruitId].name;
        return {
          charId: ai.charId,
          name: ai.name,
          text: `Ooh! I spotted a ${fruitName} grove in your orchard — let's swap at the Trade Stall! 🤝✨`,
        };
      }
    }
    const ai = pick(ais, rng);
    const fav = FRUIT_BY_ID[CHAR_BY_ID[ai.charId].favoriteFruit].name;
    return {
      charId: ai.charId,
      name: ai.name,
      text: `Always happy to trade! Bring me ${fav} groves and we've got a deal! 🤝`,
    };
  }

  const ai = pick(ais, rng);
  const voice = CHAR_VOICE[ai.charId] || CHAR_VOICE['early-bird'];
  const keyMap = {
    wave: 'greet',
    party: 'party',
    whew: 'whew',
    luck: 'luck',
    shield: 'shield',
    fruit: 'fruit',
    whoa: 'whoa',
  };
  const key = keyMap[emojiId] || 'greet';
  return {
    charId: ai.charId,
    name: ai.name,
    text: voice[key] || voice.greet,
  };
}

/**
 * Generates an optional warm 1-liner when the human buys Insurance or completes a Trade.
 */
export function generateActionBanter(state, actionType) {
  const ais = getAiPlayers(state);
  if (ais.length === 0) return null;
  const rng = chatterRng(state);
  const ai = pick(ais, rng);
  const v = CHAR_VOICE[ai.charId];
  if (actionType === 'buy_insurance') {
    return { charId: ai.charId, name: ai.name, text: v.shield };
  }
  if (actionType === 'trade') {
    return { charId: ai.charId, name: ai.name, text: 'Pleasure trading with you, neighbor! 🤝🌿' };
  }
  return null;
}

export function toastPolicy(narrow, rolling, phase) {
  if (!narrow) return { limit: 2, duration: 4250 };
  return { limit: !rolling && phase === 'action' ? 1 : 0, duration: 2500 };
}
