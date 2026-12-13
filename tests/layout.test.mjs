// Layout rules read from styles.css (#13). The phone layout's fixed event banner and its stage filter must apply only
// by width: a short desktop window (OpenGame's embedded player can be under 620 px tall) keeps jam-rc1's layout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

// Every rule as { media, selector, body }, with media '' at the top level. One level of @media nesting, as styles.css uses.
function rules(text) {
  const out = [];
  const walk = (src, media) => {
    let i = 0;
    while (i < src.length) {
      const open = src.indexOf('{', i);
      if (open < 0) break;
      const head = src.slice(i, open).trim();
      let depth = 1, j = open + 1;
      while (j < src.length && depth) { if (src[j] === '{') depth++; else if (src[j] === '}') depth--; j++; }
      const body = src.slice(open + 1, j - 1);
      if (head.startsWith('@media')) walk(body, head.replace(/^@media\s*/, '').trim());
      else if (!head.startsWith('@')) out.push({ media, selector: head, body });
      i = j;
    }
  };
  walk(text.replace(/\/\*[\s\S]*?\*\//g, ''), '');
  return out;
}
const all = rules(css);
const where = (sel, decl) => all.filter(r => r.selector.split(',').map(s => s.trim()).includes(sel) && decl.test(r.body));

test('the fixed event banner applies by width only', () => {
  const fixed = where('.event-banner', /position:\s*fixed/);
  assert.ok(fixed.length >= 1, 'a phone rule fixes the event banner');
  for (const r of fixed) assert.equal(r.media, '(max-width: 960px)');
});

test('the stage filter is dropped by width only', () => {
  const none = where('.orchard-stage', /filter:\s*none/);
  assert.ok(none.length >= 1, 'a phone rule drops the stage filter');
  for (const r of none) assert.equal(r.media, '(max-width: 960px)');
});

test('the fixed banner has an opaque background, so the page under it does not show through', () => {
  for (const r of where('.event-banner', /position:\s*fixed/)) {
    const bg = /background(?:-color)?:\s*([^;]+);/.exec(r.body);
    assert.ok(bg, 'the fixed banner sets its own background');
    assert.doesNotMatch(bg[1], /rgba|hsla|var\(--panel-bg\)|transparent/);
  }
});

test('plot prices stack above every tree row', () => {
  const z = selector => Number(where(selector, /z-index/)[0]?.body.match(/z-index:\s*(\d+)/)?.[1] ?? 0);
  for (let row = 0; row < 4; row++) {
    const plot = '.farm-plot.row-' + row;
    assert.equal(z(plot), 0, 'plot traps the label in a stacking context');
    assert.ok(z('.tree-tag') > z(plot + ' .tree-sprite'));
  }
});

test('phone Settings collapses controls and saplings stack in equal columns', () => {
  const phone = (selector, declaration) => where(selector, declaration).some(r => r.media === '(max-width: 640px)');
  assert.ok(phone('#btn-settings', /min-height:\s*44px/), '44px Settings toggle');
  assert.ok(phone('#btn-settings[aria-expanded="false"] + .topbar-controls', /display:\s*none/));
  assert.ok(phone('.nursery-group', /grid-template-columns:\s*repeat\(3, minmax\(0, 1fr\)\)/));
  assert.ok(phone('.sapling-card', /flex-direction:\s*column/));
});

const sprouts = rules(readFileSync(new URL('../little-sprouts.css', import.meta.url), 'utf8'));

test('O01 seven controls fit in two rows at 360px with 88px tap targets', () => {
  const tray = sprouts.find(r => r.selector.includes('.sprout-dock:has(.sprout-fruit)'));
  const dock = sprouts.find(r => r.selector === '.sprout-dock');
  const buttons = sprouts.find(r => r.selector === '.sprout-dock button');
  const width = Number(buttons.body.match(/width:\s*(\d+)px/)[1]);
  const gap = Number((tray ?? dock).body.match(/gap:\s*(\d+)px/)[1]);
  assert.ok(width >= 88);
  assert.ok(4 * width + 3 * gap <= 360, `four buttons need ${4 * width + 3 * gap}px`);
});

test('O02 short landscape picker puts Early Bird in the first row', () => {
  assert.ok(where('#start-modal .char-grid', /grid-template-columns:\s*repeat\(3,/).length, 'need three farmer columns');
});

test('O05 short screens anchor the roll to the viewport', () => {
  assert.ok(where('.dice-overlay', /position:\s*fixed/).length, 'missing fixed roll panel');
});

test('O08 parent settings scroll independently of the footer', () => {
  assert.ok(sprouts.some(r => r.selector === '.sprout-settings' && /overflow-y:\s*auto/.test(r.body)),
    'missing settings scroller');
});

test('N3 slow-frame choices share a banner in the header flow', () => {
  assert.ok(where('#view-offer', /display:\s*flex/).length, 'missing view banner');
});
