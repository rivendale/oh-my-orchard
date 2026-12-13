#!/usr/bin/env node
/**
 * Zero-dependency static production builder for Oh! My Orchard! (icf.games).
 * Copies only public runtime files into dist/, generates strict Cloudflare Pages
 * _headers + robots.txt, and verifies zero inline scripts/styles and zero missing assets.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

const RUNTIME_FILES = [
  'index.html',
  'styles.css',
  'app.js',
  'event-card.js',
  'round-view.js',
  'little-sprouts.js',
  'little-sprouts.css',
  'engine.js',
  'banter.js',
  'trophies.js',
  'audio.js',
  'audio-elevenlabs-bank.js',
  'orchard-3d-stage.js',
  'orchard-post.js',
  'vfx.js',
  'favicon.svg',
];

const HEADERS = `/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self'; connect-src 'self' blob:; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'self' https://opengame.io https://*.opengame.io https://opengame.gg https://*.opengame.gg; frame-src 'none'; upgrade-insecure-requests
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()
`;

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDir(s, d);
    } else if (entry.isFile()) {
      fs.copyFileSync(s, d);
    }
  }
}

function walkFiles(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, base));
    else if (entry.isFile()) out.push(path.relative(base, full));
  }
  return out.sort();
}

function main() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  for (const rel of RUNTIME_FILES) {
    const src = path.join(ROOT, rel);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing required runtime file: ${rel}`);
    }
    fs.copyFileSync(src, path.join(DIST, rel));
  }

  copyDir(path.join(ROOT, 'assets'), path.join(DIST, 'assets'));
  // The 3D modules import vendor/three statically: a build without it would ship a broken page.
  if (!fs.existsSync(path.join(ROOT, 'vendor', 'three', 'three.module.js'))) {
    throw new Error('vendor/three is missing: run node scripts/sync-omo2-assets.mjs');
  }
  copyDir(path.join(ROOT, 'vendor'), path.join(DIST, 'vendor'));
  fs.writeFileSync(path.join(DIST, '_headers'), HEADERS, 'utf8');
  fs.writeFileSync(path.join(DIST, 'robots.txt'), 'User-agent: *\nAllow: /\n', 'utf8');

  // Security & integrity gates on built output
  const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  if (/\sstyle\s*=/i.test(html) || /<style[\s>]/i.test(html)) {
    throw new Error('Built index.html contains inline style (violates strict CSP)');
  }
  if (/\son[a-z]+\s*=/i.test(html)) {
    throw new Error('Built index.html contains inline event handler');
  }
  for (const m of html.matchAll(/<script\b([^>]*)>/gi)) {
    if (!/\bsrc\s*=/i.test(m[1])) {
      throw new Error('Built index.html contains inline <script>');
    }
  }
  if (html.includes('href="/') || html.includes('src="/')) {
    throw new Error('Built index.html has root-absolute asset path; use relative ./ paths');
  }

  // Verify every asset expected by the engine exists in dist/
  const requiredAssets = [
    'assets/valley-backdrop.jpg',
    ...['farmhand-bunny', 'banker-cat', 'wise-owl', 'early-bird', 'trader-fox', 'lucky-dog', 'worker-bee'].map((c) => `assets/characters/${c}.png`),
    ...['apple', 'orange', 'cherry', 'olive', 'plum', 'pear'].map((t) => `assets/trees/${t}.png`),
    ...['cider-press', 'weather-vane', 'scarecrow'].map((s) => `assets/structures/${s}.png`),
    ...['fire', 'flood', 'lightning', 'frost', 'swarm', 'goose', 'sunny', 'riches'].flatMap((e) => [
      `assets/events/${e}.jpg`,
      `assets/videos/${e}.mp4`,
    ]),
  ];
  for (const rel of requiredAssets) {
    const p = path.join(DIST, rel);
    if (!fs.existsSync(p) || fs.statSync(p).size === 0) {
      throw new Error(`Missing or empty required asset in dist/: ${rel}`);
    }
  }

  // Ensure no dev/server/test files, personal names, local paths, or unsafe sinks leaked into dist/
  const distFiles = walkFiles(DIST);
  const textExts = new Set(['.html', '.css', '.js', '.svg', '.txt']);
  for (const rel of distFiles) {
    if (rel.endsWith('.py') || rel.endsWith('.md') || rel.startsWith('tests/')) {
      throw new Error(`Unexpected dev file leaked into dist/: ${rel}`);
    }
    if (textExts.has(path.extname(rel))) {
      const txt = fs.readFileSync(path.join(DIST, rel), 'utf8');
      if (txt.includes('/home/') || txt.includes('/mnt/c/')) {
        throw new Error(`Local filesystem path leaked into dist/${rel}`);
      }
      if (/\bNick\b/.test(txt)) {
        throw new Error(`Personal name leaked into public dist/${rel}`);
      }
      if (rel.endsWith('.js') && /\binnerHTML\b|\bouterHTML\b|\beval\s*\(/.test(txt)) {
        throw new Error(`Unsafe HTML/eval sink found in dist/${rel}`);
      }
      if (rel.endsWith('.css') && /url\(\s*['"]?\/(?!\/)/.test(txt)) {
        throw new Error(`Root-absolute CSS url() found in dist/${rel}; use relative ./ paths`);
      }
    }
  }

  let totalBytes = 0;
  const manifestLines = [];
  for (const rel of distFiles) {
    const buf = fs.readFileSync(path.join(DIST, rel));
    totalBytes += buf.length;
    const hash = crypto.createHash('sha256').update(buf).digest('hex');
    manifestLines.push(`${hash}  ${rel}`);
  }
  fs.writeFileSync(path.join(DIST, 'build.sha256'), manifestLines.join('\n') + '\n', 'utf8');

  console.log(
    `Built Oh! My Orchard! -> dist/ (${distFiles.length} files, ${(totalBytes / (1024 * 1024)).toFixed(2)} MB, CSP & asset gates PASS)`,
  );
}

main();
