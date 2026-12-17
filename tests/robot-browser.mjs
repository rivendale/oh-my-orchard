// Robot player for the page. Clicks only what a player can click, plays whole games, and reloads mid-game.
// Serve the worktree (python3 server.py), then run with an installed Playwright, as for rc11-browser.mjs:
//   BASE=http://127.0.0.1:8792/ GAMES=10 SIZE=390x844 MOTION=no-preference node --test tests/robot-browser.mjs
// CHROME can name a browser binary. No test hooks are shipped in the game.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { makeRng } from '../engine.js';

const { BASE = 'http://127.0.0.1:8792/', GAMES = '5', SIZE = '1280x800', MOTION = 'reduce', CHROME } = process.env;
const [width, height] = SIZE.split('x').map(Number);
const SETUPS = [
  ['living', 'sprint', '4'], ['living', 'sprint', '2'], ['classic', 'sprint', '4'],
  ['living', 'standard', '6'], ['living', 'endless', '2'],
];
const MAIN_MOVES = ['#nursery-group button', '#btn-mystery', '#btn-insure', '#btn-work', '#btn-build']
  .map((s) => `${s}:enabled`).join(', ');
const RESULT = '#event-banner.visible';
const GAME_OVER = '#gameover-modal:not(.hidden)';

const browser = await chromium.launch(CHROME ? { executablePath: CHROME } : {});
after(() => browser.close());

for (let n = 1; n <= Number(GAMES); n++) {
  const [mode, pace, farmers] = SETUPS[(n - 1) % SETUPS.length];
  test(`robot game ${n}: ${mode} ${pace}, ${farmers} farmers, ${SIZE}`, async (t) => {
    const rng = makeRng(n * 7919);
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: MOTION });
    t.after(() => context.close());
    const page = await context.newPage();
    page.setDefaultTimeout(15000); // a click that cannot land in 15 seconds is a stuck game
    const faults = [];
    page.on('pageerror', (e) => faults.push(e.message));
    page.on('console', (m) => m.type() === 'error' && faults.push(m.text()));
    page.on('response', (r) => r.status() >= 400 && faults.push(`${r.status()} ${r.url()}`));

    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('omo_saved_game_v1')));
    const any = async (locator) => locator.nth(Math.floor(rng() * await locator.count()));
    const resume = async () => {
      await page.reload();
      await page.click('#btn-resume-game');
    };

    // The game seeds itself from the clock, so a fixed date makes each robot game repeatable.
    await page.clock.setFixedTime(new Date(1765900000000 + n * 1000));
    await page.goto(BASE);
    await page.locator('.char-option.selected').waitFor();
    await page.locator('.char-option').nth(n % 6).click();
    await page.selectOption('#sel-mode', mode);
    await page.selectOption('#sel-pace', pace);
    await page.selectOption('#sel-players', farmers);
    await page.click('#btn-start-game');

    let rounds = 0;
    let finished = false;
    for (const cap = pace === 'endless' ? 14 : 60; rounds < cap && !finished;) {
      const turn = await saved();
      assert.equal(turn.phase, 'action');
      assert.ok((await page.locator('#hud-bucks').textContent()).startsWith(`$${turn.players[0].bucks}`), 'the HUD shows the wrong money');

      const deliver = page.locator('#farm-stand-widget button:enabled');
      if (pace === 'endless' && await deliver.count()) await deliver.first().click();
      if (rng() < 0.35 && await page.locator('#btn-trade').isEnabled()) {
        await page.click('#btn-trade');
        const give = page.locator('#trade-give-list button');
        const want = page.locator('#trade-want-list button');
        if (await give.count() && await want.count()) {
          await (await any(give)).click();
          await (await any(want)).click();
          const propose = page.locator('#btn-confirm-trade');
          if (await propose.isEnabled()) await propose.click();
        }
        if (await page.locator('#trade-modal:not(.hidden)').count()) await page.click('#btn-close-trade');
      }
      if (rng() < 0.15) await resume();

      await page.locator(MAIN_MOVES).first().waitFor();
      const move = await any(page.locator(MAIN_MOVES));
      const building = await move.getAttribute('id') === 'btn-build';
      await move.click();
      if (building) {
        const build = page.locator('#build-modal button:enabled:not(#btn-close-build)');
        if (!await build.count()) {
          await page.click('#btn-close-build');
          continue;
        }
        await build.first().click();
      }
      rounds++;
      if (rng() < 0.2) {
        // Close the page at once, before the round is settled, or a little later while the die is rolling.
        if (rng() < 0.5) await page.waitForTimeout(rng() * 1500);
        await resume();
        const back = await saved();
        assert.ok(back.round > turn.round || back.phase !== 'action', 'a reload gave the move back');
        if (back.phase === 'action') continue;
      }
      await page.locator(`${RESULT}, ${GAME_OVER}`).first().waitFor();
      finished = (await saved()).phase === 'gameover';
      if (finished) await page.locator(GAME_OVER).waitFor();
      else await page.click('#btn-next-round');
    }
    assert.ok(finished || pace === 'endless', `no winner after ${rounds} rounds`);

    if (finished && n % 2) {
      await page.click('#btn-keep-endless');
      await page.locator('#btn-work:enabled').click();
      await page.locator(RESULT).waitFor();
    }
    t.diagnostic(`${rounds} rounds`);
    assert.deepEqual([...new Set(faults)], []);
  });
}
