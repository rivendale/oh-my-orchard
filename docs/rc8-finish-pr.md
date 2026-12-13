# Orchard rc8, part 3 — Review notes and audit improvements

Tier: Low

Author: codex-build, desktop

T378 targets `main` from `rc8-finish` and stacks on #37 (`rc8-audit-moderate` at `31ca107d`). The changes leave rules, payouts, AI acceptance and gameplay RNG unchanged.

> (a) Laptop on #36: a finished match's saved snapshot is offered on the start screen as Resume; label it so the player knows it's over (e.g. "🏆 View Last Result") and keep Keep Growing working from it.

View Last Result opens the saved standings. Keep Growing continues into Endless and the next save offers Resume again.

> (b) _headers frame-ancestors also lists the bare `https://opengame.gg`.

The generated policy allows both the root domain and its subdomains.

> (c) The farmer reacts to the end of a match: on a human win, the existing celebrate animation and the farmer's happy/safe voice line; on a rival win, a gentle existing reaction (tilt or nod) and no fanfare. Respect reduced motion and Sound off.

The final result takes precedence over the weather reaction. Human winners, including co-winners, celebrate and say their safe line. A rival win uses the gentle listening tilt from Little Sprouts. Motion and audio follow their separate settings.

> (d) Endless Farm Stand tier-up gets a clear moment: a gold float naming the new tier, the existing celebrate animation and an existing chime.

A single gold notification shows the tier name and delivery payout together. The existing win chime plays once.

> (e) Trade Stall shows a small "+$ deal" badge when at least one swap a rival would accept raises the player's income per round; no change to AI acceptance.

The enabled button checks the same grouped fruit offers and acceptance function as the modal.

> (f) Audit M12: the trade modal scrolls on short landscape screens (844x390), so both lists, Close and Propose Swap stay reachable.

At heights up to 520 pixels the card scrolls as a whole and the lists expand to fit their contents.

> (g) Audit M10, decorative parts only: under prefers-reduced-motion, stop the infinite moving guidance hand and petal drift in Little Sprouts and the 3D storm camera shudder; keep static cues.

The hand stays at the highlighted source, petals stay visible, and storms leave the 3D grove warnings in place without the shudder.

## Verification

The local checkout was at #36 (`7a12f17`). The read-only Git index prevented preparing the requested #37 base. The following results cover the local changes on #36. Integration with #37 still needs verification before publication.

- All 14 regression cases failed before the fixes. The app tests exercise the actual match presentation and delivery callbacks.
- `npm test` passed all 10 suites. Running the tests together reported 176 passing tests.
- `npm run build` passed the CSP and asset gates with 158 files totaling 17.80 MB.
- Browser checks remain for 844×390 scrolling, WebGL animation and audible playback.
