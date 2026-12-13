/**
 * Oh! My Orchard! — Persistent Valley Trophies & Save/Resume Storage Helpers.
 * Works cleanly in both browser (localStorage) and Node unit tests.
 */

import { CHAR_BY_ID } from './engine.js';

export const TROPHY_DEFS = [
  { id: 'first-sprout',        icon: '🌱', name: 'First Sprout',        desc: 'Plant your first fruit grove in the valley.' },
  { id: 'favorite-specialist', icon: '⭐', name: 'Grove Specialist',    desc: 'Own 4 or more groves of your Favorite fruit at once.' },
  { id: 'storm-survivor',      icon: '⛈️', name: 'Storm Survivor',      desc: 'Dodge 5 storms in a single valley session.' },
  { id: 'master-trader',       icon: '🤝', name: 'Valley Dealmaker',    desc: 'Complete three accepted swaps.' },
  { id: 'insurance-pro',       icon: '🛡️', name: 'Savvy Hedger',        desc: 'Collect an Orchard Insurance payout during a storm.' },
  { id: 'orchard-architect',   icon: '🏡', name: 'Master Architect',    desc: 'Build all 3 Cozy Orchard Structures in one orchard.' },
  { id: 'top-orchard',         icon: '🏆', name: 'Top Orchard Winner',  desc: 'Win a Quick, Tabletop, or Grand Orchard match.' },
  { id: 'endless-year2',       icon: '🌾', name: 'Seasoned Grower',     desc: 'Grow past Round 12 into Year 2+ of your valley.' },
];

export const TROPHY_BY_ID = Object.fromEntries(TROPHY_DEFS.map((t) => [t.id, t]));

/**
 * Pure check returning newly unlocked trophy IDs given current state & existing unlocked Set.
 */
export function evaluateTrophies(state, unlockedSet = new Set()) {
  const newlyUnlocked = [];
  const human = state?.players?.[0];
  if (!human) return newlyUnlocked;

  const ch = CHAR_BY_ID[human.charId];
  const favCount = human.groves.filter((g) => g.fruitId === ch.favoriteFruit).length;
  const structCount = (human.structures || []).length;

  const checks = [
    ['first-sprout',        human.groves.length >= 1],
    ['favorite-specialist', favCount >= 4],
    ['storm-survivor',      (state.stats?.stormsSurvived || 0) >= 5],
    ['master-trader',       (state.stats?.tradesDone || 0) >= 3],
    ['insurance-pro',       (state.stats?.insurancePayouts || 0) > 0],
    ['orchard-architect',   structCount >= 3],
    ['top-orchard',         state.winnerId === 'human'],
    ['endless-year2',       state.round >= 13],
  ];

  for (const [id, ok] of checks) {
    if (ok && !unlockedSet.has(id)) {
      newlyUnlocked.push(id);
    }
  }
  return newlyUnlocked;
}

const SAVE_KEY = 'omo_saved_game_v1';
const TROPHY_KEY = 'omo_trophies_v1';

// Accessing the browser getter can itself throw. Call only inside the storage try blocks.
function resolveStorage(storage) {
  return storage === undefined ? globalThis.localStorage : storage;
}

export function loadUnlockedTrophies(storage) {
  try {
    const raw = resolveStorage(storage)?.getItem(TROPHY_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.filter((id) => typeof id === 'string' && Object.hasOwn(TROPHY_BY_ID, id)) : []);
  } catch {
    return new Set();
  }
}

export function saveUnlockedTrophies(unlockedSet, storage) {
  try {
    resolveStorage(storage)?.setItem(TROPHY_KEY, JSON.stringify([...unlockedSet]));
  } catch {
    // Ignore private-browsing quota errors
  }
}

export function saveGameSnapshot(snapshot, storage) {
  try {
    const target = resolveStorage(storage);
    if (!target) return false;
    target.setItem(SAVE_KEY, JSON.stringify(snapshot));
    return true;
  } catch {
    return false;
  }
}

export function loadGameSnapshot(storage) {
  try {
    const raw = resolveStorage(storage)?.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearGameSnapshot(storage) {
  try {
    resolveStorage(storage)?.removeItem(SAVE_KEY);
  } catch {
    // Ignore
  }
}
