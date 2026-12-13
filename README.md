# Oh! My Orchard! — Living 2.5D Cozy Orchard-Builder

A zero-dependency browser strategy game built for **icf.games**, featuring custom Nano Banana 3 storybook art, 8 looping H.264 weather/event cinematics, a 3D tumbling Season Die, layered Web Audio foley & meadow ambience, wholesome AI farmer banter with 1-click emoji reactions, 3 Cozy Orchard Structures, 4 Rolling Calendar Seasons, Auto-Save/Resume, and 8 Valley Trophy Ribbons.

## Modes & Session Lengths
- **Living Orchard (Default):** Visible 3-Sapling Market Nursery (`$5`, `$4` in Spring Round 2+), Mystery Sapling (`$4`, `$3` in Spring), Weather Almanac forecast (2 rounds including this one, 3 with Weather Vane), 4 rolling Calendar Seasons, and 3 permanent Orchard Structures (`Cider Press`, `Weather Vane`, `Scarecrow & Sprinkler`).
- **Classic Manual Mode:** Faithful to the original physical tabletop rules — blind `$5` top-deck Orchard Card draw and blind Event Card draws.
- **4 Session Lengths (2–6 Farmers):** Quick Harvest (`6 Groves & $50`), Full Tabletop (`10–12 Groves & $100–$120`), Grand Orchard (`15 Groves & $180`, 16-plot terrace), and Endless Valley (`Grow Forever` with 10-round Harvest Festival milestones + `Keep Growing` from any victory screen).

## Exact 6-Way Character × Fruit Wheel
| Fruit | Die # | Favorite (`+$2/rd`) | Dud (`$0/rd`) |
|---|---|---|---|
| Apple | `#1` | Early Bird | Trader Fox |
| Orange | `#2` | Banker Cat | Early Bird |
| Cherry | `#3` | Trader Fox | Lucky Dog |
| Olive | `#4` | Wise Owl | Banker Cat |
| Plum | `#5` | Lucky Dog | Worker Bee |
| Pear | `#6` | Worker Bee | Wise Owl |

## Test, Build & Local Preview
```bash
npm run check          # Runs Node unit tests + builds dist/ with CSP & asset gates
python3 server.py --host 127.0.0.1 --port 8792
```
Deploy `dist/` to **Cloudflare Pages** (which enforces `dist/_headers` strict CSP and security headers).
