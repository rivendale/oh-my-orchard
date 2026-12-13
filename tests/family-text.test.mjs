// Nick 2026-12-13: "make sure our language, description, everything is fully up to date ... now that younger kids
// can play them". The page's own title and share text name the family audience and Little Sprouts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const meta = (attr, name) => (html.split(`${attr}="${name}"`)[1] || '').split('>')[0];
const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';

test('title names the whole family, not only strategy', () => {
  assert.ok(/whole family/i.test(title), title);
  assert.ok(!/—/.test(title), 'no em dash in the title');
});
for (const [label, text] of [['description', meta('name', 'description')], ['og:description', meta('property', 'og:description')]]) {
  test(`${label} mentions Little Sprouts for young children`, () => {
    assert.ok(text.includes('Little Sprouts'), text);
    assert.ok(/young children|little ones/i.test(text), text);
  });
}
test('og:title names the whole family', () => assert.ok(/whole family/i.test(meta('property', 'og:title')), meta('property', 'og:title')));
