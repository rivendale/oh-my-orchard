// rc15 (Nick 12-15: "yes proceed"): the farmers' fixed chatter lines are spoken in their own voices.
// Each farmer has 12 fixed lines in banter.js. A line posted to Valley Chatter that is one of them plays its clip;
// generic replies and lines built from live game state stay text only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { chatterCue, chatterCues, generateEmojiReply } from '../banter.js';
import { ElevenLabsAudioBank } from '../audio-elevenlabs-bank.js';
import { OrchardAudio } from '../audio.js';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('assets/audio/manifest.json', root), 'utf8'));
const CHARACTERS = ['banker-cat', 'wise-owl', 'early-bird', 'trader-fox', 'lucky-dog', 'worker-bee'];

test('every fixed chatter line has a clip in the manifest and on disk', () => {
  const cues = chatterCues();
  assert.equal(cues.length, 72);
  for (const c of CHARACTERS) assert.equal(cues.filter(([cue]) => cue.startsWith(c + '-')).length, 12, c);
  assert.deepEqual(Object.keys(manifest.chatter || {}).sort(), cues.map(([cue]) => cue).sort());
  for (const [cue] of cues) {
    assert.equal(manifest.chatter[cue], `chatter/${cue}.ogg`);
    assert.ok(existsSync(new URL(`assets/audio/chatter/${cue}.ogg`, root)), `missing ${cue}`);
  }
});

test('chatterCue names the clip for a farmer\'s own fixed line and nothing else', () => {
  for (const [cue, charId, text] of chatterCues()) assert.equal(chatterCue(charId, text), cue);
  const [, , owlLine] = chatterCues().find(([cue]) => cue === 'wise-owl-greet');
  assert.equal(chatterCue('banker-cat', owlLine), null);              // another farmer's line
  assert.equal(chatterCue('wise-owl', 'Hear, hear! Pass the cider! 🍎'), null);  // a generic reply
  assert.equal(chatterCue('wise-owl', owlLine + ' '), null);
  assert.equal(chatterCue('nobody', owlLine), null);
});

test('a real emoji reply from the game resolves to a clip', () => {
  const state = { seed: 7, round: 1, players: [{ id: 0, isHuman: true, charId: 'early-bird', name: 'You' },
    { id: 1, isHuman: false, charId: 'wise-owl', name: 'Wise Owl' }] };
  const reply = generateEmojiReply(state, 'wave');
  assert.ok(reply, 'the game produced no reply');
  assert.equal(chatterCue(reply.charId, reply.text), 'wise-owl-greet');
});

function room(chatter = { 'wise-owl-greet': 'chatter/wise-owl-greet.ogg', 'banker-cat-idle': 'chatter/banker-cat-idle.ogg' }) {
  const started = [];
  const ctx = {
    currentTime: 100,
    createGain: () => ({ gain: {}, connect() {} }),
    createBufferSource: () => ({ connect() {}, stopped: false,
      start(at) { started.push({ file: this.buffer.file, at, src: this }); }, stop() { this.stopped = true; } }),
  };
  const bank = new ElevenLabsAudioBank(ctx, { sfxBus: {} });
  bank.manifest = { chatter };
  bank.manifestReady = true;
  bank._decodeFile = async file => ({ file, duration: 3 });
  return { bank, ctx, started };
}

test('the bank plays a chatter clip, then holds the next one back for 12 seconds of audio time', async () => {
  const { bank, ctx, started } = room();
  assert.equal(await bank.playChatter('wise-owl-greet'), true);
  assert.deepEqual(started.map(s => s.file), ['chatter/wise-owl-greet.ogg']);
  assert.equal(await bank.playChatter('banker-cat-idle'), false);
  ctx.currentTime = 111.9;
  assert.equal(await bank.playChatter('banker-cat-idle'), false);
  assert.equal(started.length, 1);
  ctx.currentTime = 112.1;
  assert.equal(await bank.playChatter('banker-cat-idle'), true);
  assert.equal(started.length, 2);
});

test('the 12 seconds count from when a delayed clip starts speaking, not from when it was asked for', async () => {
  const { bank, ctx, started } = room();
  bank.voiceBags.set('r', { next: () => ({ file: 'r', duration: 4 }) });
  bank.playVoice('r', { force: true });
  assert.equal(await bank.playChatter('wise-owl-greet'), true);   // starts at 104.25
  assert.equal(bank.chatterStartsInSec, 4.25);   // what the music waits for before it dips
  ctx.currentTime = 115;
  assert.equal(await bank.playChatter('banker-cat-idle'), false);
  ctx.currentTime = 116.3;
  assert.equal(await bank.playChatter('banker-cat-idle'), true);
  assert.equal(started.length, 3);
});

test('a second request while the first is still decoding is refused', async () => {
  const { bank, started } = room();
  let finish;
  bank._decodeFile = file => new Promise(r => { finish = () => r({ file, duration: 3 }); });
  const first = bank.playChatter('wise-owl-greet');
  assert.equal(await bank.playChatter('banker-cat-idle'), false);
  finish();
  assert.equal(await first, true);
  assert.equal(started.length, 1);
});

test('a dropped line does not use up the 12 seconds', async () => {
  const { bank, started } = room();
  bank.voiceBusyUntil = 130;
  assert.equal(await bank.playChatter('wise-owl-greet'), false);
  bank.voiceBusyUntil = 0;
  assert.equal(await bank.playChatter('wise-owl-greet'), true);
  assert.equal(started.length, 1);
});

test('a short pick line after a long one does not let chatter start over the long one', async () => {
  const { bank, ctx, started } = room();
  bank.voiceBags.set('long', { next: () => ({ file: 'long', duration: 3.8 }) });
  bank.voiceBags.set('short', { next: () => ({ file: 'short', duration: 1.5 }) });
  bank.playVoice('long', { force: true });
  bank.playVoice('short', { force: true });
  assert.equal(await bank.playChatter('wise-owl-greet'), true);
  assert.ok(started.at(-1).at >= ctx.currentTime + 3.8, `chatter at ${started.at(-1).at}`);
});

test('stopChatter drops a clip that is still decoding and stops one that is scheduled', async () => {
  const { bank, started } = room();
  let finish;
  bank._decodeFile = file => new Promise(r => { finish = () => r({ file, duration: 3 }); });
  const pending = bank.playChatter('wise-owl-greet');
  bank.stopChatter();
  finish();
  assert.equal(await pending, false);
  assert.equal(started.length, 0);
  bank._decodeFile = async file => ({ file, duration: 3 });
  assert.equal(await bank.playChatter('wise-owl-greet'), true);
  bank.stopChatter();
  assert.equal(started[0].src.stopped, true);
});

test('a canceled decode that never settles does not keep later chatter silent (#48)', async () => {
  const { bank, started } = room();
  bank._decodeFile = () => new Promise(() => {});   // a stalled fetch
  bank.playChatter('wise-owl-greet');
  bank.stopChatter();
  bank._decodeFile = async file => ({ file, duration: 3 });
  assert.equal(await bank.playChatter('banker-cat-idle'), true);
  assert.deepEqual(started.map(s => s.file), ['chatter/banker-cat-idle.ogg']);
});

test('an old decode settling late does not release a newer request\'s guard (#48)', async () => {
  const { bank, started } = room();
  const finish = [];
  bank._decodeFile = file => new Promise(r => { finish.push(() => r({ file, duration: 3 })); });
  const first = bank.playChatter('wise-owl-greet');
  bank.stopChatter();
  const second = bank.playChatter('banker-cat-idle');
  finish[0]();
  assert.equal(await first, false);
  assert.equal(await bank.playChatter('wise-owl-greet'), false, 'the second request is still decoding');
  finish[1]();
  assert.equal(await second, true);
  assert.deepEqual(started.map(s => s.file), ['chatter/banker-cat-idle.ogg']);
});

test('a line canceled before it starts speaking does not use up the 12 seconds (#48)', async () => {
  const { bank, ctx, started } = room();
  bank.voiceBags.set('r', { next: () => ({ file: 'r', duration: 4 }) });
  bank.playVoice('r', { force: true });
  assert.equal(await bank.playChatter('wise-owl-greet'), true);   // scheduled for 104.25
  ctx.currentTime = 102;
  bank.stopChatter();                                             // nobody heard it
  ctx.currentTime = 104.5;
  assert.equal(await bank.playChatter('banker-cat-idle'), true);
  assert.equal(started.filter(s => s.file.startsWith('chatter/')).length, 2);
});

test('a line cut off after it started speaking still holds the next one back (#48)', async () => {
  const { bank, ctx } = room();
  assert.equal(await bank.playChatter('wise-owl-greet'), true);   // starts at 100
  ctx.currentTime = 101;
  bank.stopChatter();
  ctx.currentTime = 105;
  assert.equal(await bank.playChatter('banker-cat-idle'), false);
  ctx.currentTime = 111.9;
  assert.equal(await bank.playChatter('banker-cat-idle'), false);
  ctx.currentTime = 112.1;
  assert.equal(await bank.playChatter('banker-cat-idle'), true);
});

test('a delayed line ducks for its own length when it starts speaking (#48)', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const audio = new OrchardAudio();
  const ducks = [];
  audio.unlock = () => {};
  audio.duckAmbience = (level, sec) => ducks.push(sec);
  audio.bank = { chatterStartsInSec: 3, chatterSrc: {}, chatterDurationSec: 4.2, playChatter: async () => true };
  assert.equal(await audio.playChatter('wise-owl-greet'), true);
  assert.deepEqual(ducks, []);
  t.mock.timers.tick(3000);
  assert.equal(ducks.length, 1);
  assert.ok(ducks[0] >= 4.2, `ducked for ${ducks[0]} s under a delayed 4.2 s line`);
});

test('the music stays ducked for as long as the line runs (#48)', async () => {
  const audio = new OrchardAudio();
  const ducks = [];
  audio.unlock = () => {};
  audio.duckAmbience = (level, sec) => ducks.push(sec);
  audio.bank = { chatterSrc: {}, chatterDurationSec: 4.2, playChatter: async () => true };
  assert.equal(await audio.playChatter('wise-owl-greet'), true);
  assert.equal(ducks.length, 1);
  assert.ok(ducks[0] >= 4.2, `ducked for ${ducks[0]} s under a 4.2 s line`);
  audio.bank = { chatterSrc: {}, chatterDurationSec: 1.5, playChatter: async () => true };
  await audio.playChatter('wise-owl-greet');
  assert.ok(ducks[1] >= 1.5 && ducks[1] < 3.2, `a 1.5 s line ducked for ${ducks[1]} s`);
});

test('a reaction stops a chatter line that is already speaking', async () => {
  const { bank, ctx, started } = room();
  bank.voiceBags.set('r', { next: () => ({ file: 'r', duration: 2 }) });
  assert.equal(await bank.playChatter('wise-owl-greet'), true);   // starts at 100
  ctx.currentTime = 101;
  assert.equal(bank.playVoice('r', { force: true }), true);
  assert.equal(started[0].src.stopped, true);
});

test('a line longer than the 12 seconds is stopped when the next line starts', async () => {
  const { bank, ctx, started } = room();
  bank._decodeFile = async file => ({ file, duration: 20 });
  assert.equal(await bank.playChatter('wise-owl-greet'), true);
  ctx.currentTime = 112.1;
  assert.equal(await bank.playChatter('banker-cat-idle'), true);
  assert.equal(started[0].src.stopped, true);
  assert.equal(started[1].src.stopped, false);
});

test('the bank reports how long the line it just scheduled runs (#48)', async () => {
  const { bank } = room();
  bank._decodeFile = async file => ({ file, duration: 4.2 });
  await bank.playChatter('wise-owl-greet');
  assert.equal(bank.chatterDurationSec, 4.2);
});

test('an unknown cue, a missing manifest section and a failed decode all stay silent', async () => {
  const { bank, started } = room();
  assert.equal(await bank.playChatter('wise-owl-nope'), false);
  bank._decodeFile = async () => null;
  assert.equal(await bank.playChatter('wise-owl-greet'), false);
  const bare = room(undefined);
  bare.bank.manifest = {};
  assert.equal(await bare.bank.playChatter('wise-owl-greet'), false);
  assert.equal(started.length + bare.started.length, 0);
});

test('chatter waits for a reaction that is still speaking, and a new reaction cuts chatter off', async () => {
  const { bank, ctx, started } = room();
  bank.voiceBags.set('early-bird-safe', { next: () => ({ file: 'reaction', duration: 2 }) });
  assert.equal(bank.playVoice('early-bird-safe', { force: true }), true);
  assert.equal(await bank.playChatter('wise-owl-greet'), true);
  const chatter = started.find(s => s.file === 'chatter/wise-owl-greet.ogg');
  assert.ok(chatter.at >= ctx.currentTime + 2, `chatter started at ${chatter.at}, over the reaction`);
  bank.playVoice('early-bird-safe', { force: true });
  assert.equal(chatter.src.stopped, true);
});

test('chatter that would have to wait too long is dropped, not queued', async () => {
  const { bank, started } = room();
  bank.voiceBags.set('long', { next: () => ({ file: 'long', duration: 30 }) });
  bank.playVoice('long', { force: true });
  assert.equal(await bank.playChatter('wise-owl-greet'), false);
  assert.deepEqual(started.map(s => s.file), ['long']);
});

test('the audio layer respects mute and ducks the ambience for chatter', async () => {
  const audio = new OrchardAudio();
  const calls = [];
  audio.unlock = () => {};
  audio.duckAmbience = () => calls.push('duck');
  audio.bank = { playChatter: async cue => { calls.push(cue); return true; } };
  audio.muted = true;
  assert.equal(await audio.playChatter('wise-owl-greet'), false);
  assert.deepEqual(calls, []);
  audio.muted = false;
  assert.equal(await audio.playChatter('wise-owl-greet'), true);
  assert.deepEqual(calls, ['wise-owl-greet', 'duck']);
});

test('music ducks when a delayed clip starts speaking, not when it was asked for', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const audio = new OrchardAudio();
  let ducks = 0;
  audio.unlock = () => {};
  audio.duckAmbience = () => { ducks += 1; };
  audio.bank = { chatterStartsInSec: 3, chatterSrc: {}, playChatter: async () => true };
  assert.equal(await audio.playChatter('wise-owl-greet'), true);
  assert.equal(ducks, 0);
  t.mock.timers.tick(3000);
  assert.equal(ducks, 1);
});

test('a new game cancels a line that was waiting for the sound bank', async () => {
  const audio = new OrchardAudio();
  const calls = [];
  audio.unlock = () => {};
  audio.duckAmbience = () => {};
  audio.bank = { stopChatter: () => calls.push('stop'), playChatter: async cue => { calls.push(cue); return true; } };
  let ready;
  audio.bankReady = new Promise(r => { ready = r; });
  const pending = audio.playChatter('wise-owl-greet');
  audio.stopChatter();
  ready();
  assert.equal(await pending, false);
  assert.deepEqual(calls, ['stop']);
});

test('starting a new game or Little Sprouts stops chatter', () => {
  const app = readFileSync(new URL('app.js', root), 'utf8');
  for (const name of ['startSprouts', 'startNewGame']) {
    const body = app.slice(app.indexOf(`function ${name}(`));
    assert.match(body.slice(0, body.indexOf('\n}')), /audio\.stopChatter\(\);/, name);
  }
});

test('a line posted while the sound bank is still loading is spoken once it is ready', async () => {
  const audio = new OrchardAudio();
  const calls = [];
  audio.unlock = () => {};
  audio.duckAmbience = () => {};
  audio.bank = { manifestReady: false, playChatter: async cue => { calls.push([cue, audio.bank.manifestReady]); return true; } };
  audio.bankReady = Promise.resolve().then(() => { audio.bank.manifestReady = true; });
  assert.equal(await audio.playChatter('wise-owl-greet'), true);
  assert.deepEqual(calls, [['wise-owl-greet', true]]);
  audio.bankReady = Promise.reject(new Error('offline'));
  assert.equal(await audio.playChatter('wise-owl-greet'), true);   // a failed load must not throw
});

test('the Little Sprouts goose is a painted picture like the scarecrow, not a flat line icon', () => {
  const png = readFileSync(new URL('assets/structures/goose.png', root));
  assert.equal(png.readUInt32BE(16), 256);
  assert.equal(png.readUInt32BE(20), 256);
  assert.equal(png[25], 6, 'needs an alpha channel');
  const src = readFileSync(new URL('little-sprouts.js', root), 'utf8');
  const body = src.slice(src.indexOf('function picture('), src.indexOf('// Each new action cancels'));
  assert.match(src, /const painted = \['scarecrow', 'goose'\];/);
  assert.doesNotMatch(src, /\n  goose: \[/, 'the old line drawing is deleted');
});

test('wall time passing while the audio clock stands still never allows a second clip', async t => {
  const { bank, ctx, started } = room();
  assert.equal(await bank.playChatter('wise-owl-greet'), true);
  t.mock.timers.enable({ apis: ['Date'] });
  t.mock.timers.tick(20_000);                   // a hidden tab: 20 s of wall time, ctx.currentTime has not moved
  assert.equal(await bank.playChatter('banker-cat-idle'), false);
  ctx.state = 'suspended';
  ctx.currentTime = 200;
  assert.equal(await bank.playChatter('banker-cat-idle'), false);
  assert.equal(started.length, 1);
});

test('a new game stops chatter but the 12 seconds keep running', async () => {
  const { bank, ctx, started } = room();
  assert.equal(await bank.playChatter('wise-owl-greet'), true);
  bank.stopChatter();
  assert.equal(started[0].src.stopped, true);
  ctx.currentTime = 104.5;
  assert.equal(await bank.playChatter('banker-cat-idle'), false);
  ctx.currentTime = 112.1;
  assert.equal(await bank.playChatter('banker-cat-idle'), true);
});

test('the goose picture resolves to the file that exists, through the function the page uses', async () => {
  const { pictureSrc } = await import('../little-sprouts.js');
  assert.equal(pictureSrc('goose'), './assets/structures/goose.png');
  assert.equal(pictureSrc('scarecrow'), './assets/structures/scarecrow.png');
  assert.equal(pictureSrc('wise-owl'), './assets/characters/wise-owl.png');
  assert.equal(pictureSrc('apple', true), './assets/trees/apple.png');
  assert.equal(pictureSrc('cloud'), null);
  assert.ok(existsSync(new URL('assets/structures/goose.png', root)));
  const src = readFileSync(new URL('little-sprouts.js', root), 'utf8');
  const body = src.slice(src.indexOf('function picture('), src.indexOf('// Each new action cancels'));
  assert.match(body, /const file = pictureSrc\(id, tree\);\s*if \(file\) \{[^}]*img\.src = file;/);
});
