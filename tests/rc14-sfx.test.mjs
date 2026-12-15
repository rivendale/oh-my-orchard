// rc14 (Nick 12-15: "yes"): the four sounds that were still synthesized tones are recorded cues now.
// The win fanfare, the pop, the insurance shield and the three dice results come from the bank when it has them,
// and fall back to the old tones only when it does not (a manifest that failed to load must not go silent).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OrchardAudio } from '../audio.js';

const manifest = JSON.parse(readFileSync(new URL('../assets/audio/manifest.json', import.meta.url), 'utf8'));
const CUES = ['win-fanfare', 'ui-pop', 'insurance-shield', 'dice-safe', 'dice-hit', 'dice-insured'];

test('the manifest lists at least one take of every new cue', () => {
  for (const cue of CUES) {
    assert.ok(Array.isArray(manifest.sfx?.[cue]) && manifest.sfx[cue].length > 0, `no take for ${cue}`);
    for (const file of manifest.sfx[cue]) assert.match(file, new RegExp(`^sfx/${cue}-\\d\\.ogg$`));
  }
});

function room(hasCue) {
  const audio = new OrchardAudio();
  const played = [], tones = [];
  audio.unlock = () => {};
  audio.duckAmbience = () => {};
  audio._tone = (...args) => tones.push(args);
  audio._noise = (...args) => tones.push(args);
  audio.bank = { playSfx(cue) { played.push(cue); return hasCue(cue); } };
  return { audio, played, tones };
}

const CALLS = [
  ['win-fanfare', a => a.playWin()],
  ['ui-pop', a => a.playPop()],
  ['insurance-shield', a => a.playShield()],
  ['dice-safe', a => a.playDiceResult({})],
  ['dice-hit', a => a.playDiceResult({ isHit: true })],
  ['dice-insured', a => a.playDiceResult({ isHit: true, isInsured: true })],
  ['harvest-coins', a => a.playDiceResult({ isBoom: true })],
];

for (const [cue, call] of CALLS) {
  test(`${cue}: the recorded cue plays and no tone is synthesized`, () => {
    const { audio, played, tones } = room(() => true);
    call(audio);
    assert.deepEqual(played, [cue]);
    assert.equal(tones.length, 0);
  });

  test(`${cue}: with no recording in the bank the old tones still play`, () => {
    const { audio, played, tones } = room(() => false);
    call(audio);
    assert.deepEqual(played, [cue]);
    assert.ok(tones.length > 0);
  });
}
