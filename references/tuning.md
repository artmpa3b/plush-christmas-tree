# Tuning

Most settings are at the top of `tree.js`; `G`, `lamps` and `SHADE` are further down, search for
their names. Lengths are in scene units: the tree is about 8 wide.

| Setting | Default | What it does |
| --- | --- | --- |
| `HAIRS` | 290000, phone 125000 | hairs on the ribbon. Fewer hairs are drawn thicker, so the fur stays closed |
| `BALL_HAIRS`, `SIGN_HAIRS` | 7000, 12000 (phone 4000, 6000) | hairs on one ornament |
| `BALL_SIZE`, `SIGN_SIZE` | .47, .76 | size of the ornaments |
| `COLORS` | orange, yellow, red, blue | ball colours in order, **linear** RGB |
| `SIGN_COLOR` | ivory | colour of the white mark, linear RGB |
| `MAX_BALLS`, `MAX_FLOOR` | 60, 45 (phone 24) | limits on the tree and on the floor; the oldest one goes first |
| `SNOW` | 1500, phone 620 | snow specks on the branches, `0` for none |
| `FALL_SPEED` | 22 | how fast the ribbon coils |
| `G` | 34 | gravity for the ornaments |

"Phone" means that the shorter side of the window is under 600 px when the tree is created.

## Linear colours

CSS colours are sRGB. To turn a channel from 0 to 1 into linear, raise it to the power 2.2:
`#ff6a00` is `[1, .416, 0]` in sRGB and `[1, .145, 0]` in linear. In the browser console:

```js
const linear = (hex) => hex.match(/\w\w/g).map((v) => +((parseInt(v, 16) / 255) ** 2.2).toFixed(3));
linear('#c47a35');
```

The light in the scene is warm and strong: pale colours come out close to white and browns close
to orange. Start darker and less saturated than the brand colour, then compare on screen.

## Recipes

- **Another colour of fur.** In the shader function `green()` the line `vec3 alb=mix(...)` holds
  the colour at the root and at the tip. For a white tree try
  `mix(vec3(.25,.28,.32), vec3(.8,.85,.9), ...)`; the two `vec3` added in the `return` line are
  highlights with a green tint and need the same shift.
- **Brand colours on the balls.** Replace the entries of `COLORS`. Any number works.
- **Your own mark in place of the white one.** `SHAPE` is a list of convex polygons in units of
  the ornament's size, all points in the same order around the outline. Build a letter or a logo
  from several overlapping convex pieces. `TOUCH` (the points it lands on) and `RAYS` (the
  capsules used between ornaments) describe the same shape for the physics: update them too,
  or it will sink into the floor or float.
- **Garland colour.** The halo is in `sparkle()` and in `FS_DOT`, the light on the fur in the
  shader function `warm()`. Change all three together.
- **More or fewer bulbs.** `lamps` is filled every `.86` units along the ribbon.
- **Calmer or bouncier falls.** In `ballWorld` the call `strike(..., .38, .55)` holds bounce and
  friction.
- **A dark page.** Pass `lightPage: false`, set the page colour in CSS, and fade a darker shade
  of the same colour in with `onGlow` so the garland has something to shine against. On a nearly
  black page the shadows cannot be seen; a slightly lighter floor in CSS brings them back.

## Performance

`slow` in `frame()` follows the frame time. Above 30 ms the hair density goes down in steps, then
the pixel ratio to 1.25. To start lighter, lower `HAIRS` first: it costs the most.
The tree stops drawing while its canvas is off screen.
