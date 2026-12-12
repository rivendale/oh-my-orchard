#!/usr/bin/env node
/**
 * Deterministic asset sync helper for Oh! My Orchard! 2.0.
 * Copies zero-CDN vendored Three.js MIT ESM files, optimized Meshy GLBs from ~/review/omo2/opt/,
 * and mastered ElevenLabs OGG audio (plus confirmed character voices) from ~/review/omo2/audio/master/,
 * then writes zero-404 manifests (assets/models/manifest.json and assets/audio/manifest.json).
 *
 * Override source paths via env if needed:
 *   OMO2_OPT_DIR, OMO2_AUDIO_DIR, OMO2_THREE_DIR
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOME = os.homedir();
const OPT_DIR = process.env.OMO2_OPT_DIR || path.join(HOME, 'review', 'omo2', 'opt');
const AUDIO_DIR = process.env.OMO2_AUDIO_DIR || path.join(HOME, 'review', 'omo2', 'audio', 'master');

// Confirmed licensed ElevenLabs character voice picks (only owner-approved picks ship!)
const CONFIRMED_VOICES = {
  'banker-cat': ['voice-banker-cat-daniel.ogg'],
  // Nick 12-12 "you pick": desktop chose these from the auditions (morning-picks section 2).
  'wise-owl': ['voice-wise-owl-george.ogg'],
  'early-bird': ['voice-early-bird-jessica.ogg'],
  'trader-fox': ['voice-trader-fox-callum.ogg'],
  'lucky-dog': ['voice-lucky-dog-charlie.ogg'],
  'worker-bee': ['voice-worker-bee-laura.ogg'],
};

function findThreeRoot() {
  const candidates = [
    process.env.OMO2_THREE_DIR,
    path.join(HOME, 'projects', 'saltline', 'node_modules', 'three'),
    path.join(HOME, 'projects', 'gemini-prototypes', 'saltline-rc10-playtest', 'node_modules', 'three'),
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(path.join(c, 'build', 'three.module.js'))) return c;
  }
  return null;
}

function syncThreeVendor() {
  const dst = path.join(ROOT, 'vendor', 'three');
  fs.mkdirSync(dst, { recursive: true });
  const threeRoot = findThreeRoot();
  if (!threeRoot) {
    if (fs.existsSync(path.join(dst, 'three.module.js'))) {
      console.log('vendor/three already present; keeping existing local copy.');
      return;
    }
    throw new Error('Could not locate local three package. Set OMO2_THREE_DIR=<path-to-node_modules/three>.');
  }
  fs.copyFileSync(path.join(threeRoot, 'build', 'three.core.js'), path.join(dst, 'three.core.js'));
  fs.copyFileSync(path.join(threeRoot, 'build', 'three.module.js'), path.join(dst, 'three.module.js'));

  const gltfSrc = fs.readFileSync(path.join(threeRoot, 'examples', 'jsm', 'loaders', 'GLTFLoader.js'), 'utf8')
    .replaceAll("from 'three'", "from './three.module.js'")
    .replaceAll("from '../utils/BufferGeometryUtils.js'", "from './BufferGeometryUtils.js'")
    .replaceAll("from '../utils/SkeletonUtils.js'", "from './SkeletonUtils.js'");
  fs.writeFileSync(path.join(dst, 'GLTFLoader.js'), gltfSrc, 'utf8');

  const bguSrc = fs.readFileSync(path.join(threeRoot, 'examples', 'jsm', 'utils', 'BufferGeometryUtils.js'), 'utf8')
    .replaceAll("from 'three'", "from './three.module.js'");
  fs.writeFileSync(path.join(dst, 'BufferGeometryUtils.js'), bguSrc, 'utf8');

  const skelSrc = fs.readFileSync(path.join(threeRoot, 'examples', 'jsm', 'utils', 'SkeletonUtils.js'), 'utf8')
    .replaceAll("from 'three'", "from './three.module.js'");
  fs.writeFileSync(path.join(dst, 'SkeletonUtils.js'), skelSrc, 'utf8');
  console.log(`Synced vendored Three.js ESM from ${threeRoot}`);
}

function syncModels() {
  if (!fs.existsSync(OPT_DIR)) throw new Error(`Missing Meshy opt dir: ${OPT_DIR}`);
  const dstBase = path.join(ROOT, 'assets', 'models');
  const models = {};
  for (const name of fs.readdirSync(OPT_DIR).sort()) {
    if (!name.endsWith('.glb')) continue;
    let rel = null;
    if (name.startsWith('char-')) rel = `characters/${name.slice(5)}`;
    else if (name.startsWith('tree-')) rel = `trees/${name.slice(5)}`;
    else if (name.startsWith('structure-')) rel = `structures/${name.slice(10)}`;
    if (!rel) continue;
    const out = path.join(dstBase, rel);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.copyFileSync(path.join(OPT_DIR, name), out);
    models[rel] = fs.statSync(out).size;
  }
  fs.writeFileSync(path.join(dstBase, 'manifest.json'), JSON.stringify({ version: '2.0', models }, null, 2) + '\n', 'utf8');
  const mb = Object.values(models).reduce((a, b) => a + b, 0) / 1e6;
  console.log(`Synced ${Object.keys(models).length} Meshy GLBs (${mb.toFixed(2)} MB)`);
}

function syncAudio() {
  if (!fs.existsSync(AUDIO_DIR)) throw new Error(`Missing ElevenLabs master audio dir: ${AUDIO_DIR}`);
  const dstBase = path.join(ROOT, 'assets', 'audio');
  const sfx = {};
  const music = {};
  const voices = {};
  for (const name of fs.readdirSync(AUDIO_DIR).sort()) {
    if (!name.endsWith('.ogg')) continue;
    if (name.startsWith('voice-')) continue;
    if (name.startsWith('music-')) {
      const season = name.slice('music-'.length, -4);
      const rel = `music/${name}`;
      const out = path.join(dstBase, rel);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.copyFileSync(path.join(AUDIO_DIR, name), out);
      music[season] = rel;
    } else {
      const stem = name.slice(0, -4);
      const idx = stem.lastIndexOf('-');
      const cue = idx > 0 && /^\d+$/.test(stem.slice(idx + 1)) ? stem.slice(0, idx) : stem;
      const rel = `sfx/${name}`;
      const out = path.join(dstBase, rel);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.copyFileSync(path.join(AUDIO_DIR, name), out);
      (sfx[cue] ||= []).push(rel);
    }
  }
  for (const [charId, files] of Object.entries(CONFIRMED_VOICES)) {
    for (const f of files) {
      const src = path.join(AUDIO_DIR, f);
      if (!fs.existsSync(src)) continue;
      const rel = `voices/${f}`;
      const out = path.join(dstBase, rel);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.copyFileSync(src, out);
      (voices[charId] ||= []).push(rel);
    }
  }
  fs.writeFileSync(path.join(dstBase, 'manifest.json'), JSON.stringify({ version: '2.0', sfx, music, voices }, null, 2) + '\n', 'utf8');
  console.log(`Synced ${Object.values(sfx).flat().length} SFX (${Object.keys(sfx).length} cues), ${Object.keys(music).length} loops, ${Object.values(voices).flat().length} confirmed voice clips`);
}

syncThreeVendor();
syncModels();
syncAudio();
