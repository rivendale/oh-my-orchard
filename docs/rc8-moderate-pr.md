# Orchard rc8, part 2 — Moderate audit findings and rc7 notes

Tier: Low

Author: codex-build, desktop

T377 targets `main` from `rc8-audit-moderate` and stacks on #36 (`rc8-audit-serious` at `4c9645c3`). Rules, payouts, AI and gameplay RNG are unchanged from that base.

## Little Sprouts

The following quotes use the audit and issue wording supplied in T377.

> (M1) entering Sprouts with the strategy Sound muted leaves the narrator silent and the parent control cannot unmute; on entering Sprouts restore speech (remember the strategy preference and put it back on exit), and the parent control must make speech audible.

Sprouts temporarily enables sound. Both parent choices enable speech, and exiting restores the strategy mute setting.

> (M2) narrator.say calls done even when muted, missing or undecodable, and narrate credits listening by requested lines; return whether a line actually played and credit only real playback.

> (M3) bound every narration wait (manifest, decode, ended) at about 6 s, so the next step is always playable after a stall.

> (M4) capture listening status on the first interaction of each task, as planting already does, so Listen Again and repeated taps don't distort counts.

Listening credit requires the prompt to finish. Each wait has a six-second timeout. Interruptions cancel pending speech, and each plot remembers the first interaction until the task ends.

> (M13) save, hide and restore the farmer contact shadow with the other borrowed scene objects, and use a spring meadow in Sprouts, restoring the strategy season on exit.

The meadow restores the previous season and each object's original visibility.

## Strategy

> (M6) a Scarecrow-protected grove shows no storm warning in inventory, tree tag or 3D hazard ring; derive every warning from the same exposed-grove calculation as the risk strip.

> (M7) inventory during the pre-roll delay with insurance shows the insured claim (+$), not the uninsured penalty.

The first matching grove is protected, just as in round resolution. Tags and rings share the remaining grove IDs. Inventory uses the exposure summary and shows the insured payout when applicable.

> (M8) closing the Events reel by any path (Close, Test Dice, Escape, backdrop) restores the weather to state.currentEvent.

> (M9) reduced motion: the die shows its final face with a short fade, no multi-turn spin.

The reel restores the current event or calm weather on close. The reduced-motion die fades in over 260 ms.

> (M11) at 1366x640 and 1140x600 with six farmers, cap the farmer list height with its own scroll so both sidebar tabs and the chat stay reachable.

> (M14) when a finite Living match has fewer than the usual forecast cards left, say so in the forecast area (e.g. "Deck reshuffles soon: no forecast") rather than showing nothing; no rule change.

The short desktop layout caps the farmer list at 32vh. The HUD keeps available cards visible and explains the gap, including with a Weather Vane.

> (N1) floats never overlap: stack or offset them.

> (N2) a new game clears the float queue and any mounted floats.

> (N5) farmer picker buttons expose aria-pressed.

Notifications stack vertically. Starting or resuming clears the prior queue, timer and displayed notifications. Farmer selection updates the pressed state on every button.

## Issue #35

> (1) boom rounds (Sunny Day, Rags to Riches) play the farmer's existing safe line again, as main did before rc7

> (3) add tests that fail if app.js stops wiring the 650 ms planting delay, the safe/hit/insured reaction voices, or the receipt line render (laptop planted each fault and 142/142 still passed)

> (5) Sunny Day with a $0 bonus shows the gold verdict as "SUNNY DAY" rather than "DOUBLE HARVEST"

> (2) in reduced motion, keep the planting float above the die overlay.

Both boom events play the safe voice. The die and gold badge agree on a zero bonus. Planting feedback stays above the overlay. The app tests caught each deliberately disconnected timer, reaction and receipt render.

## Verification

- `npm test` passed. Running the suites together reported 204 passing tests.
- `npm run build` passed the CSP and asset gates with 158 files totaling 17.80 MB.
- The headless checks use simulated audio, DOM and animation clocks, Three.js objects and CSS assertions. Live audio, WebGL and the two six-farmer viewport checks still need browser verification.

## Follow-up issue

> Out of scope (leave for a follow-up issue, listed in the PR body): M5 resize realignment in Sprouts, M10 reduced motion everywhere, M12 trade modal on short landscape, N3, N4.
