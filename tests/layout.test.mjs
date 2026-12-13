// Layout rules read from styles.css (#13). The phone layout's fixed event banner and its stage filter must apply only
// by width: a short desktop window (OpenGame's embedded player can be under 620 px tall) keeps jam-rc1's layout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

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
  walk(text, '');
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
