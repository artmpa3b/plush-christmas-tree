import { createTree } from './tree.js';
import { play, wake } from './sound.js';

const SOUND = false; // true: soft puffs, bells and chimes. Give visitors a button that calls setSound() then

const stage = document.getElementById('stage');
let canvas = document.getElementById('tree');

function mount() {
  const tree = createTree(canvas, stage, {
    calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
    onSound: SOUND ? play : undefined,
    onLost: () => setTimeout(() => { // a lost GPU context needs a fresh canvas
      tree?.destroy();
      const next = canvas.cloneNode();
      canvas.replaceWith(next);
      canvas = next;
      mount();
    }, 400),
  });
  if (!tree) console.warn('Plush tree: this browser has no WebGL2.');
  if (SOUND) for (const e of ['pointerdown', 'pointerup', 'keydown']) canvas.addEventListener(e, wake);
  window.tree = tree; // for a look from the console: tree.info(), tree.replay()
}
mount();
