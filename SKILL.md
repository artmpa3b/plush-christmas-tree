---
name: plush-christmas-tree
description: Put a living, furry 3D Christmas tree on a web page - a plush green ribbon falls from above and coils into a spiral tree that visitors decorate by clicking, shake so the ornaments fall and roll on the floor, and light up with a garland (raw WebGL2, no libraries, no images). Use this skill whenever the user wants a Christmas tree, a New Year or holiday landing page, an interactive greeting card, a festive hero section, a fluffy or furry 3D object with hair that reacts to the cursor, or a tree that can be decorated or shaken, even if they never say WebGL. Also use it to restyle, retune or extend a page that was built from this template (colours, ornaments, garland, snow, podium, sounds, background, size, performance).
---

# Plush Christmas tree

A ready tree for a web page. It ships as plain files in `assets/template/`: no build step, no
packages, no images. Everything is generated in WebGL2.

What the template gives you:

- a furry ribbon that falls from above the page and coils into a spiral tree in about three seconds;
- fur that parts under the cursor and springs back;
- a click hangs an ornament: fluffy balls in four colours, and every third one a white felt mark;
- eight ornaments light a garland from bottom to top, and the bulbs warm the fur around them;
- hold and shake: ornaments and snow fall, balls bounce, roll, crumple and stay on the floor;
- a fallen ornament can be picked up and hung back;
- a white page with nothing on it but the tree and its shadow.

## Start from the template, do not rewrite it

Copy the files into the user's project and change that copy. The fur, the way the ribbon settles
and the way things fall were tuned by eye over many rounds; code written afresh from a
description will not look the same.

```
cp -R <this skill>/assets/template <project>/tree
cd <project>/tree
npx serve .        # or any static server: ES modules do not load from file://
```

| File | What it is |
| --- | --- |
| `index.html` | the page: a canvas and the box the tree is fitted into |
| `main.js` | starts the tree, reduced motion, recovery from a lost GPU context |
| `tree.js` | the whole scene: shape, physics, fur, ornaments, garland, snow |
| `tree.d.ts` | types for TypeScript projects |
| `sound.js` | optional synthesised sounds, off in the template |

## The work, in order

1. **Copy and run** the template. Look at the browser console: shader errors are printed there.
2. **Place the tree.** `createTree(canvas, stage, options)` draws into `canvas` and fits the tree
   into the box of the `stage` element, standing on its bottom edge. Move the tree by moving
   `stage` with CSS, never by shrinking the canvas (see below).
3. **Add the user's page** around it, if they want one: real words from the user, no invented
   brand names. Text goes in ordinary HTML above the canvas; give it `pointer-events: none`
   and turn them back on for links and buttons, so the tree still gets the clicks. On a phone
   the ribbon falls behind text that stands above the tree: for a second the words lie on
   green fur, so let the text fade in after about three seconds or give it a strong colour.
4. **Choose the options** (next section) and tune the look with `references/tuning.md`.
5. **Check it** as described under "Checking the result".
6. **Tell the user** how to run it and what a visitor can do. The gestures are not obvious:
   click to decorate, click an ornament to drop it, hold and shake, drag a fallen ornament
   back, drag from beside the tree to turn it.

For React, Next, Vue or a bundler read `references/integration.md`.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `podium` | `false` | `true` puts the tree on a two-tier red podium |
| `lightPage` | `true` | set `false` when the page behind the canvas is dark or saturated: the bulbs then add light instead of tinting the page, and the shadows get darker |
| `signEvery` | `3` | every n-th ornament is the white mark, `0` gives balls only |
| `lightsOn` | `8` | ornaments needed to light the garland; it goes out at 3 |
| `calm` | `false` | no falling ribbon and no flicker; pass `prefers-reduced-motion` here |
| `onGlow(level)` | | 0 to 1 while the garland lights up: dim or warm the page with it |
| `onSound(kind, force)` | | hook for sounds, `play` from `sound.js` fits it |
| `onLost()` | | the GPU context was lost: mount again on a fresh canvas |

`createTree` returns `null` without WebGL2, otherwise `{ destroy, replay, at, info }`.

The white mark is the logo of Libr, a design library, and is not part of a neutral tree. For
someone else's page set `signEvery: 0`, or draw their own shape (see `references/tuning.md`),
unless they ask to keep it.

## What is easy to break

- **The canvas must be larger than the tree.** The ribbon falls from above the canvas, and
  ornaments roll up to its side edges. A canvas cut to the size of the tree clips both. Let it
  cover the section and use `stage` for size and position.
- **Leave floor under `stage`.** Ornaments come to rest in front of the tree, lower on the
  screen than its base. Keep about 15 % of the height free below the box.
- **The canvas is transparent.** The background belongs to the page. If it is not light, pass
  `lightPage: false`, otherwise the halos look like orange smudges.
- **One canvas, one tree.** `destroy()` before mounting again. React's StrictMode mounts twice
  in development, which works only if the cleanup calls `destroy()`.
- **The shape is one curve.** `KEYS` and `TIP` in `tree.js` drive the fall, the coils and the
  collisions together. Change them in small steps and watch the whole intro each time.
- **Scrolling on phones.** The canvas uses `touch-action: pan-y`, so a page can scroll past the
  tree. Do not set it to `none` on a page that scrolls.
- **Sounds need a gesture and a switch.** Browsers allow audio only after a click, and visitors
  need a visible button to turn it off. `sound.js` has `setSound()` and `soundOn()` for that.

## Checking the result

- The console is clean, and the ribbon falls and coils without a jump.
- Click nine free places (a click on an ornament drops it): every third ornament is the mark (unless `signEvery` is changed) and the
  garland lights at the eighth.
- Hold the tree for a moment and move quickly left and right: everything falls, comes to rest
  and stays in view. Drag one ornament back onto the tree.
- Look at it in a wide window, in a square one and at 390 px width.
- `tree.info()` in the console of the template gives `ms` (frame time, about 16.7 on a 60 Hz
  screen), `floor`, `awake` (ornaments still moving) and `glow`. The intro is over when `F` reaches `L`.
  `toys[].at` is the place of each ornament on the canvas in CSS pixels, so a script can click
  and drag them. Trust `ms` only in a visible tab.

## Honest limits to pass on

- WebGL2 is needed, which every current browser has. Without it the canvas stays empty: put a
  still image behind it if that matters.
- About 290,000 hairs are drawn on a desktop and 125,000 on a phone. A slow device lowers the
  density and then the resolution by itself.
- It has been checked in Chrome on a Mac and in phone emulation, not on real phones.
