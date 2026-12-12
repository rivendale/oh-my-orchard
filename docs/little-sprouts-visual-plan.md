# Little Sprouts round two

Ranked by how much each change helps a five-year-old play without reading.

1. In `little-sprouts.css`, give `.sprout-dock` eight 88px squares with 8px gaps in four columns below 800px and one row at desktop width. A child can reach Play without scrolling past a friend.
2. In `little-sprouts.js`, use seven matching character PNGs in `picture`, including a 256px bunny still. A child can match the face to the model.
3. In `little-sprouts.js`, use seven equal lanes with 3% side margins in `meadow` and two rows of four and three below 800px. In `orchard-3d-stage.js`, remove the cloned soil pad from `sproutPlot`. Each silhouette stands alone with no misleading planting target.
4. In `little-sprouts.css`, give `.sprout-hole` an 88px target and a dark #673922 hollow. Two pats let little hands finish planting deliberately.
5. In `little-sprouts.js`, use rounded illustrated tools in `picture` with #633b28 outlines and the existing scarecrow PNG. Consistent shapes help a child recognize the same tool in every browser.
6. In `little-sprouts.js`, show three drops in `meadow` with growth from 40% to 100% in 20 percentage point increments. Each splash has a visible result.
7. In `little-sprouts.js`, show three separate fruit targets in `render` and add each to the basket before awarding a star. The child can see what remains without counting.
8. In `little-sprouts.js`, animate a hand along the actual path for 1600ms in `showHint`. A child who pauses can imitate the gesture.
9. In `little-sprouts.js`, give the friend a 1000ms hop and full turn in `meadow`. A tap gets a playful response without a long interruption.
10. In `little-sprouts.js`, place two open plots at 26% and 74% width in `render` after the first picnic. A child can return to either tree without losing progress.

## Portrait build

Run `npm run build:bunny` after changing the bunny GLB. The asset build uses Python, NumPy and libwebp.so.7 to render a front view. The PNG ships with the source so local play and the standard Node build can use it directly.
