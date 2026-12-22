# Putting the tree into an existing site

`tree.js` is one ES module without imports. Copy it (and `tree.d.ts` in a TypeScript project)
next to your components.

The markup is always the same: a positioned section, the canvas over all of it, and an empty box
that says where the tree stands.

```html
<section class="hero">
  <canvas></canvas>
  <div class="stage"></div>
  <div class="copy">…</div>
</section>
```

```css
.hero { position: relative; min-height: 100svh; overflow: hidden; background: #fff; }
.hero canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; }
.stage { position: absolute; left: 50%; right: 4%; height: 76%; bottom: 17%; pointer-events: none; }
.copy { position: relative; pointer-events: none; }
.copy a, .copy button { pointer-events: auto; }
```

The size of the tree follows `.stage`: one unit is `min(width / 9.4, height / 10.2)` (with the
podium `min(width / 11.4, height / 12)`), and the tree stands on the bottom edge, in the middle.

On a phone, with the text above the tree, the width sets the size and extra height does nothing:

```css
@media (max-width: 767px) {
  .stage { left: 5%; right: 5%; height: 96vw; bottom: 13%; }
}
```

## React

```jsx
import { useEffect, useRef, useState } from 'react';
import { createTree } from './tree.js';

export function ChristmasTree() {
  const canvas = useRef(null);
  const stage = useRef(null);
  const [run, setRun] = useState(0); // a lost GPU context gets a fresh canvas

  useEffect(() => {
    const tree = createTree(canvas.current, stage.current, {
      calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
      onLost: () => setTimeout(() => setRun((n) => n + 1), 400),
    });
    return () => tree?.destroy();
  }, [run]);

  return (
    <>
      <canvas key={run} ref={canvas} tabIndex={0} role="img" aria-label="Christmas tree you can decorate" />
      <div ref={stage} className="stage" />
    </>
  );
}
```

`key={run}` matters: a canvas whose context was lost cannot be used again. In Next.js the
component needs `'use client'`.

## Vue, Svelte and others

Call `createTree` when the canvas is in the document (`onMounted`, `onMount`) and `destroy()`
when it leaves.

## Page and tree together

`onGlow` gives the brightness of the garland from 0 to 1:

```js
onGlow: (level) => section.style.setProperty('--glow', level)
```

```css
.hero::before { content: ''; position: absolute; inset: 0; background: #1a0508; opacity: calc(var(--glow, 0) * .5); }
```

Take a darker shade of your own page colour instead of `#1a0508`.

## Sounds

In the template set `SOUND = true` in `main.js`: it passes `play` to the tree and wakes the audio
on the first click. In your own code do the same where the tree is mounted, so that it also
happens again on a fresh canvas:

```js
import { play, wake } from './sound.js';

createTree(canvas, stage, { onSound: play });
for (const e of ['pointerdown', 'pointerup', 'keydown']) canvas.addEventListener(e, wake);
```

Then add the button, always visible:

```html
<button id="sound" type="button" aria-label="Sound"></button>
```

```js
import { setSound, soundOn } from './sound.js';

const button = document.getElementById('sound');
const show = () => {
  button.setAttribute('aria-pressed', soundOn());
  button.textContent = soundOn() ? 'Sound on' : 'Sound off';
};
button.onclick = () => { setSound(!soundOn()); show(); };
show();
```

The choice is kept in `localStorage`. Sound counts as on from the start, but nothing is heard
before the first click.

## Keyboard

With focus on the canvas: Enter or Space hangs an ornament, the left and right arrows turn the
tree, Backspace or Delete shakes everything off. Keep `tabindex="0"` and a visible focus outline.
