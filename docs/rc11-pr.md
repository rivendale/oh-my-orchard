# Orchard rc11 playtest fixes

Tier: Low

Author: codex-build, desktop

T380 targets `main` from `rc11-playtest`, based on jam-rc10 at `f9e023c`. The changes cover 13 reproduced findings. Strategy rules, payout calculations, AI decisions and RNG calls are unchanged.

## Reproductions

The quoted output comes from the Node engine, simulated DOM, narrator and frame sampler tests. The desktop playtest files were unavailable.

| Finding | Before the fix | Result |
| --- | --- | --- |
| O03 | Round two with Sunny Day or Rags to Riches offered “🛡️ Insure ($5 · +$5/lost grove)” and confirmed “🛡️ Insured · +$5/lost grove”. | The enabled action warns that it pays nothing and uses the main action. The charge and Classic wording stay the same. |
| O04 | A winter Olive sapling facing frost said “Hard Frost on 4”. | The card says “Roll 4 loses this grove and $6” using the seasonal rate. The strip distinguishes “Current groves” from a planting preview. |
| O06 | After Speech only, Manual, Plan Ahead and Start screen, the three pressed states in a fresh document were “false, false, false”. Totals began “Baskets · zero”. | Only the three preferences persist. Counts are labeled “This play session”. |
| O07 | After choosing the requested seed the prompt was “null” and the speech queue was “[]”. | “Pat the dirt twice” runs through the narrator with Replay and two progress dots. The 22 clips contain no suitable line. This uses the browser's built-in speech synthesis when available. No paid audio was added. |
| O09 | Saving the first settled result offered “💾 Resume Early Bird (R1 · $7 · 2🌳)” but opened round two. | The button explicitly says “Start Round 2”. Pending actions still settle once. |
| O10 | Four favorite Apple groves in both summer and autumn showed “$8 → +$16”. | The preview uses calcHarvestIncome, including hypothetical plantings. Autumn shows “$8 × 2 + $2 Autumn = $18 harvest”. |
| O11 | A $14 delivery at $10 followed by planting and reload showed “$24 − $5 planting + $3 harvest = $22”. | The short receipt starts “$10 +$14 stand” and ends at the same $22. |
| O12 | The parent report stopped at “Listened first on zero of zero turns”. | It explains listening to the first prompt before acting without a hint or replay. |
| O13 | With the die visible, the float layer contained “Cherry planted! +$1/round 🏆 Trophy: 🌱 First Sprout!” | Trophy notices wait for the result and appear in the text below the event title. |
| O14 | At tier three and ratio 0.75, 480 consecutive 32 ms frames produced “actual: 0” offers. | Two consecutive slow 120-frame samples at the floor trigger one offer. Both Use lighter view and Keep 3D persist. |
| O15 | Opening the workshop in spring showed “Saves 1 matching grove & $5 storm penalty on every direct hit automatically.” | The workshop names the winter penalty using getStormUnit. |
| O16 | The Almanac printed “planted a Apple”, “planted a Orange” and “planted a Olive”. | Nursery purchases and mystery draws use the correct article. |
| O18 | Seed 1, $6 and an Olive planted before Hard Frost showed “$6 − $5 planting − $1 event = $0”. | A visible line says “Lost 1 Olive grove to Hard Frost (−$1)” using the actual cash change. |

## Unchanged findings

O17 did not reproduce in the simulated DOM. All eight event handlers advanced on the first Next Round click. Actual video playback remains unverified.

No browser measurements were possible. Running `node tests/rc11-browser.mjs` printed “Cannot find package 'playwright'”. The Chrome executable was also absent. These layouts remain unchanged pending reproduction.

- O01 checks both soil centers and the farmer in the second garden at 360×740, 375×667, 390×844 and 844×390.
- O02 checks the selected farmer and first row of payouts above setup at 800×450.
- O05 checks the rolling tray after centering the dock at 800×450 and 844×390.
- O08 checks both parent actions before and after scrolling at 800×450 and 390×844.

The standalone Playwright script also checks one click after each video loops. Its syntax check passed.

## Gates

- `npm test` passed all ten test files. Running the Node tests without process isolation reported 256 passed and zero failed.
- `npm run build` passed the CSP and asset gates with 158 files totaling 17.80 MB.
- Existing seeded replay tests passed. A separate comparison with the base engine stopped at “spawnSync git EPERM”.
