# Orchard rc7 — The first five minutes

Tier: Low

Author: codex-build, desktop

T375 targets `main` from `rc7-first-five-minutes` at base `c5dc6705` (jam-rc6). Strategy rules, payouts and AI are unchanged.

## Codex playtest critique and coverage

Excerpts from the short critique supplied in T375 follow. Pure tests are in `tests/rc7.test.mjs`.

### 1. Phone layout

> Phone, 390x844: the header takes about 365 px and the first sapling sits below the fold.

At 640 px and below, Settings groups all seven secondary controls. Three equal columns put each tree above its price and yield. The phone layout test in `tests/layout.test.mjs` checks the collapsed controls, 44 px Settings target and card layout.

### 2. Round one

> Round one: replace repeated first-round instructions with one personal objective line from the real targets and the player's farmer

Objective tests cover Sprint, Standard with two farmers, Endless and Classic with Grand targets. The action dock test in `tests/rc5.test.mjs` checks the objective alongside the weather warning.

### 3. Receipt

> Event card: one always-visible receipt for the player above the rival rows from the existing receipt fields

The short receipt test checks planting, insurance, event gains and losses, harvest and work. Event rows label bonuses and penalties. Details retains the itemized receipt. The row tests in `tests/event-card.test.mjs` separate storm and Sunny Day changes from ordinary harvest.

### 4. Sapling risk

> Put forecast risk on each offered sapling card ("Frost on 4") from getEventExposure with the same parameters as the risk strip, Scarecrow included

The sapling test checks remaining cash, single and multiple matching groves, Scarecrow protection, Classic and absent forecasts. The action dock test checks the warning before focus and the corresponding strip on focus.

### 5. Planting

> Planting moment: a float "Apple planted! +$2/round" via showFloat and about 650 ms before the die starts

The planting test checks the recurring yield, Cider Press and the shorter reduced-motion delay. Both nursery and mystery purchases use the planted fruit.

### 6. Booms

> Boom events (Sunny Day, Rags to Riches and the like) get a gold verdict with the real result

Badge tests cover Sunny Day with and without a bonus, both windfalls, celebration and all three disaster reaction keys. The gold badge entrance runs only when motion is enabled.

### 8. Rival chatter

> Rival chatter: on narrow screens at most one meadow toast at a time, about 2.5 s each, and none during the die roll or the round result

The toast policy test covers action, roll, result, game over and desktop defaults. The phone chatter test in `tests/rc5.test.mjs` checks that suppressed lines still reach Valley Chatter.

## Verification

- `npm test` passed all nine test files. The detailed run passed 142 tests.
- `npm run build` passed CSP and asset checks for 158 files totaling 17.79 MB.
- [ ] Before merge, desktop verifies 1366×640 on a real GPU. Check the header, dock, planting, die, verdict animation, voices and Next Round.
- [ ] Before merge, desktop verifies 390×844 on a real GPU. Check the first saplings above the fold, Settings, 44 px targets, risk before tapping, receipt, reduced motion and chatter during rolls and results.
