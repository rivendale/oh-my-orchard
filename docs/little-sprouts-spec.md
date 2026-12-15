# Little Sprouts: a listen-first mode for about age 5

A second way to play Oh! My Orchard!, for young children. It reuses the 3D meadow, trees, barn, scarecrow and audio
bank. It adds no money, no numbers and almost no text: a calm narrator says one short thing at a time, and the
child taps a big picture.

## Where it lives

- `little-sprouts.js`, its own module. Strategy mode's rules, screens and tests stay unchanged.
- Entry: a large `🐰 Little Sprouts` button on the start screen next to `Start Growing!`, and a `Little Sprouts`
  option in the mode select.

## Screens

| Screen | What the child sees | Controls (icons at least 88 px) |
|---|---|---|
| 1. Pick your friend | The meadow with Farmhand Bunny (default) and three familiar friends: Early Bird, Lucky Dog, Worker Bee. No paragraphs. | Tap a friend: it waves and says hello. Tap a big green `▶`. |
| 2. Meadow play | The full 3D meadow. The sidebar, money, almanac and forecast are hidden. The top bar shows only 5 basket stars and a small parent gear `⚙`. The bottom bar shows one step at a time: 1 to 3 big picture buttons and a `🔊` Listen Again button. | Step 1 Plant: tap 1 of 3 fruit trees. Step 2 Water: tap the watering can `💧`. Step 3 Wait: tap the sun `☀️`, or the umbrella `☂️` when a cloud drifts in, or the scarecrow when geese come. Step 4 Harvest: tap the glowing basket `🧺` to fill a star. |
| 3. Picnic | After 5 baskets, the friends hop around the barn with petals and a short fanfare. | `🔄` Play Again, or `🏠` to switch friends. |

## The listening loop

1. **Duck first.** 150 ms before any spoken line, music and ambience duck by 30 dB (or stay off in Quiet mode).
2. **Listen first.** The line plays while the buttons stay calm: no flashing, no arrow.
3. **Wait.** The friend tilts its head. No countdown, no buzzer. Default wait 8 s.
4. **Gentle help only if needed.** After 7 s of quiet, or a tap on the wrong fruit, a soft golden ring glows around
   the right button. A wrong tap gets a kind recast ("That's a pear! Let's find apple!"), never a red X.
5. **Celebrate.** On the right tap the ring fades, the tree, water or harvest springs to life with sparkles, and the
   narrator says the matching happy line.

## Narrator lines

One voice, Matilda (ElevenLabs), mastered to -18 LUFS, peaks at or below -2 dBTP. The files are
`assets/audio/narrator/narrator-NN-name.ogg`:

| File | Line |
|---|---|
| 01-hi-friend | Hi friend! Let's grow our orchard! |
| 02-tap-a-fruit | Tap a fruit to plant! |
| 03-listen-closely | Listen closely, then tap! |
| 04-plant-apple | Let's plant a red apple tree! |
| 05-plant-orange | Let's plant a bright orange tree! |
| 06-plant-cherry | Let's plant a twin cherry tree! |
| 07-plant-plum | Let's plant a sweet plum tree! |
| 08-plant-pear | Let's plant a yellow pear tree! |
| 09-plant-olive | Let's plant a green olive tree! |
| 10-give-water | Now give your sprout water! |
| 11-splash-growing | Splash! Your little tree is growing! |
| 12-wait-sun | Wait and watch the sun shine! |
| 13-clouds-umbrella | Clouds coming! Tap the umbrella! |
| 14-geese-scarecrow | Silly geese! Tap the scarecrow! |
| 15-good-thinking | Good thinking! Our trees are safe! |
| 16-ripe-basket | Ripe fruit! Tap the basket! |
| 17-picked-apples | Yay! You picked shiny apples! |
| 18-rhymes-bear | Which fruit rhymes with bear? Pear! |
| 19-round-orange | Find the round orange fruit! |
| 20-oops-plum | Oops, that's a plum! Try apple! |
| 21-one-two-three | One, two, three! Basket full! |
| 22-hooray-picnic | Hooray! Time for our orchard picnic! |
| 23-pat-the-dirt | Pat the dirt twice! |

Line 17 names apples and line 20 names plum and apple: play them only when those are the fruits on screen.

## Effects

Sprout pops from the soil, water droplets arc onto the leaves, the sapling grows into a full fruit tree, fruit
bounces into the basket, and the friend hops and wiggles.

## Parent corner

Opened by a 1.5 s long-press on `⚙`, so a child does not open it by accident.

- **Quiet mode:** music off entirely, so speech is the only sound.
- **Wait time:** 5 s, 8 s (default), or Manual (wait as long as it takes).
- **Focus:** All Play, Listen & Plant, Plan Ahead (plant, water, harvest), Rhymes & Colors.
- **Session summary:** a plain card such as "Played 5 baskets · Listened first on 4 of 5 turns". Kept in memory
  only: nothing is stored or sent.
