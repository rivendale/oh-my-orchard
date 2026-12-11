# Asset & Code Provenance — Oh! My Orchard!

- **Game Design & Original Rules:** Original tabletop concept (`OMO! Manual.pdf`) by the owner (`icf.games` / ICF Games), adapted into a living 2.5D browser strategy game with Classic Manual mode toggle, 4 Calendar Seasons, 3 Cozy Orchard Structures, Valley Banter & Emoji Reactions, and Endless Valley mode.
- **Visual Artwork (`assets/`):**
  - Sunlit meadow backdrop, 6 animal farmer portraits, 6 fruit trees, 3 orchard structures, and 8 storybook event paintings generated natively with **Nano Banana 3** (`image-generator`, 2026-12-10), cleanly extracted to transparent RGBA PNGs via Python/Pillow connected-component masking.
  - 8 looping `640×360` H.264 `.mp4` event cinematics composited locally from the 8 Nano Banana 3 event paintings + procedural weather overlays via `ffmpeg` (`libx264`, `yuv420p`, `+faststart`).
  - Vector apple `favicon.svg` authored inline with zero external references.
- **Audio (`audio.js`):** 100% procedural Web Audio API synthesis (filtered white/pink/brown noise + oscillators + `DynamicsCompressorNode`), zero third-party audio samples.
- **Dependencies:** Zero runtime or build npm dependencies (`package.json` uses Node.js >=22 built-ins only). Zero external CDNs, trackers, analytics, or fonts.
