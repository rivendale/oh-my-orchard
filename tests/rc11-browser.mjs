// Serve the worktree locally, then run with Node and an installed Playwright.
// Every case has fresh storage. No test hooks are shipped in the game.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { test, after } from 'node:test';

const browser = await chromium.launch();
after(() => browser.close());

function viewport(id, width, height, measure) {
  test(`${id} ${width}×${height}`, async t => {
    const page = await browser.newPage({ viewport: { width, height } });
    t.after(() => page.close());
    if (id === 'O01') {
      // Skip the first five baskets, then use the normal Play handler.
      await page.route('**/little-sprouts.js', async route => {
        const response = await route.fetch();
        const body = (await response.text()).replace("step: 'friend', friend: friends[0]",
          "step: 'friend', unlocked: true, friend: friends[0]");
        await route.fulfill({ response, body });
      });
    }
    await page.goto('http://127.0.0.1:8000/');
    await page.locator('.char-option.selected').waitFor();
    // Set SCREENSHOTS to separate before/after directories when comparing revisions.
    const capture = async () => {
      if (process.env.SCREENSHOTS) {
        await page.screenshot({ path: `${process.env.SCREENSHOTS}/${id}-${width}x${height}.png` });
      }
    };
    await measure(page, capture);
  });
}

for (const [w, h] of [[360,740], [375,667], [390,844], [844,390]]) {
  viewport('O01', w, h, async (page, capture) => {
    await page.click('#btn-sprouts');
    await page.click('.sprout-play');
    assert.equal(await page.locator('.sprout-dock .sprout-fruit').count(), 6);
    const hits = await page.locator('.sprout-patch, .sprout-dance').evaluateAll(nodes =>
      nodes.map(node => {
        const { x, y, width, height } = node.getBoundingClientRect();
        const hit = document.elementFromPoint(x + width / 2, y + height / 2);
        return node.contains(hit) ? 'hit' : hit?.className ?? 'outside';
      }));
    await capture();
    assert.deepEqual(hits, ['hit', 'hit', 'hit']);
  });
}

viewport('O02', 800, 450, async (page, capture) => {
  const rows = await page.evaluate(() => {
    const limit = document.querySelector('#start-modal .setup-bar').getBoundingClientRect().top;
    const cards = [...document.querySelectorAll('.char-option')];
    const first = cards[0].offsetTop;
    return cards.filter(c => c.offsetTop === first || c.matches('.selected')).map(c => {
      const box = c.getBoundingClientRect();
      const payout = c.querySelector('.wheel-pill').getBoundingClientRect();
      return { name: c.innerText, top: box.top, bottom: Math.max(box.bottom, payout.bottom), limit, height: payout.height };
    });
  });
  await capture();
  assert.ok(rows.length && rows.every(r => r.top >= 0 && r.bottom <= r.limit && r.height > 0), JSON.stringify(rows));
});

for (const [w, h] of [[800,450], [844,390]]) {
  viewport('O05', w, h, async (page, capture) => {
    await page.click('#btn-start-game');
    await page.locator('.action-dock').evaluate(n => n.scrollIntoView({ block: 'center' }));
    await page.locator('.sapling-card').first().evaluate(n => n.click());
    await page.waitForSelector('.dice-overlay.visible');
    const box = await page.locator('.dice-tray').boundingBox();
    await capture();
    assert.ok(box && box.y >= 0 && box.y + box.height <= h, JSON.stringify(box));
  });
}

for (const [w, h] of [[800,450], [390,844]]) {
  viewport('O08', w, h, async (page, capture) => {
    await page.click('#btn-sprouts');
    await page.locator('.sprout-gear').click({ delay: 1800 });
    await page.waitForSelector('.sprout-parent');
    const footer = () => page.locator('.sprout-parent button').evaluateAll(buttons =>
      buttons.filter(b => ['Start screen', 'Back to play'].includes(b.textContent))
        .map(b => b.getBoundingClientRect().toJSON()));
    const initial = await footer();
    await capture();
    assert.equal(initial.length, 2);
    assert.ok(initial.every(b => b.top >= 0 && b.bottom <= h), JSON.stringify(initial));
    await page.locator('.sprout-parent fieldset').last().evaluate(n => n.scrollIntoView({ block: 'end' }));
    assert.deepEqual(await footer(), initial);
    await page.locator('.sprout-parent p').last().evaluate(n => n.scrollIntoView({ block: 'end' }));
    assert.deepEqual(await footer(), initial);
  });
}

for (const [w, h] of [[360,740], [800,450], [1440,900]]) {
  viewport('N3', w, h, async (page, capture) => {
    await page.click('#btn-start-game');
    // Trigger the slow-frame offer without depending on GPU speed.
    const offer = page.locator('#view-offer');
    await offer.evaluate(n => n.classList.remove('hidden'));
    await capture();
    const problems = await offer.evaluate(n => {
      const box = n.getBoundingClientRect();
      const issues = [];
      if (box.left < 0 || box.right > innerWidth || box.top < 0 || box.bottom > innerHeight)
        issues.push('banner outside viewport');
      if (getComputedStyle(n).display !== 'flex' || box.height > 60)
        issues.push('expected compact button row');
      for (const item of document.querySelectorAll('.brand-title, button, select, summary')) {
        if (n.contains(item)) continue;
        const r = item.getBoundingClientRect();
        if (r.width && r.height && r.left < box.right && r.right > box.left &&
            r.top < box.bottom && r.bottom > box.top) issues.push(item.id || item.className);
      }
      return issues;
    });
    assert.deepEqual(problems, []);
    await page.click('#keep-3d');
    assert.equal(await offer.isVisible(), false);
  });
}

viewport('Insure', 800, 450, async page => {
  await page.evaluate(async () => {
    const engine = await import('/engine.js');
    const saves = await import('/trophies.js');
    const game = engine.createGame({ seed: 22, mode: 'living' });
    engine.resolveRound(game);
    engine.advanceToNextRound(game);
    game.players[0].bucks = 10;
    game.eventDeck = [engine.EVENT_TEMPLATES.find(e => e.kind === 'boom')];
    saves.saveGameSnapshot(engine.serializeState(game));
  });
  await page.reload();
  await page.click('#btn-resume-game');
  const insure = page.locator('#btn-insure');
  assert.match(await insure.innerText(), /Pays nothing this round/);
  assert.equal(await insure.isEnabled(), true);
});

// Videos loop. Wait for a real playback wrap before issuing exactly one click.
viewport('O17', 1280, 800, async page => {
  const ids = await page.evaluate(async () => (await import('/engine.js')).EVENT_TEMPLATES.map(e => e.id));
  for (const id of ids) {
    await page.evaluate(async id => {
      const engine = await import('/engine.js');
      const saves = await import('/trophies.js');
      const g = engine.createGame({ seed: 22 });
      g.eventDeck = [engine.EVENT_TEMPLATES.find(e => e.id === id)];
      saves.saveGameSnapshot(engine.serializeState(g));
    }, id);
    await page.reload();
    await page.click('#btn-resume-game');
    await page.click('#btn-mystery');
    await page.waitForSelector('#event-banner.visible');
    await page.waitForFunction(id => {
      const video = document.querySelector('#event-video');
      if (video.error) throw Error(id + ' video failed to load');
      if (!video.currentSrc.endsWith('/' + id + '.mp4') || video.paused) return false;
      const previous = Number(video.dataset.previousTime);
      video.dataset.previousTime = video.currentTime;
      return video.currentTime < previous;
    }, id);
    await page.click('#btn-next-round');
    assert.equal(await page.isVisible('#event-banner'), false, id);
    assert.equal(await page.isEnabled('#btn-work'), true, id);
  }
});
