// The shipped audio manifest (assets/audio/manifest.json) is what audio-elevenlabs-bank.js loads. Every character
// that banters has a voice, every season has a music loop, and every file the manifest names is in the tree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('assets/audio/manifest.json', root), 'utf8'));
const CHARACTERS = ['banker-cat', 'wise-owl', 'early-bird', 'trader-fox', 'lucky-dog', 'worker-bee'];
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];

test('every character has at least one voice clip', () => {
  for (const c of CHARACTERS) assert.ok(manifest.voices?.[c]?.length, `no voice for ${c}`);
});

test('every season has a music loop', () => {
  for (const s of SEASONS) assert.ok(manifest.music?.[s], `no music for ${s}`);
});

test('every file the manifest names exists', () => {
  const files = [
    ...Object.values(manifest.voices || {}).flat(),
    ...Object.values(manifest.music || {}),
    ...Object.values(manifest.sfx || {}).flat(),
    ...Object.values(manifest.chatter || {}),
    ...Object.values(manifest.reactions || {}),
    ...Object.values(manifest.narrator || {}),
  ];
  assert.ok(files.length > 0);
  for (const f of files) assert.ok(existsSync(new URL(`assets/audio/${f}`, root)), `missing ${f}`);
});
